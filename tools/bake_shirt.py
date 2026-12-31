"""Shirt as a distance field, meshed, plus placket and collar.  usage: bake_shirt.py <work> <out>"""
import sys, os, numpy as np
from scipy.spatial import cKDTree
from scipy.interpolate import PchipInterpolator as PI, RegularGridInterpolator as RG
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack
work, out = sys.argv[1:3]; V = np.load(f'{work}/fit.npz')['V']; h = .33
gx, gy, gz = np.arange(0, 31, h), np.arange(-47, -5, h), np.arange(-17, 13, h); X, Y, Z = np.meshgrid(gx, gy, gz, indexing='ij')
ys = [-47, -36, -28, -22, -18, -15.5, -13.5, -11.5, -9, -5]
hx = PI(ys, [16.4, 16.8, 17.6, 18.2, 17.6, 16.2, 12.9, 7.7, 6.1, 5.3]); hz = PI(ys, [10, 10.6, 10.8, 9.8, 8.8, 8, 7.4, 7, 6.4, 5.6]); cz = PI(ys, [-2, -2, -2, -2.3, -2.9, -3.2, -3.4, -3.3, -2.4, -1.4])
yy = np.clip(Y, -47, -5); a, b, c = hx(yy), hz(yy), cz(yy); d = ((np.abs(X/a)**2.5 + np.abs((Z - c)/b)**2.5 + 1e-9)**(1/2.5) - 1)*np.minimum(a, b)*.9
def smin(a, b, k): t = np.clip(.5 + .5*(b - a)/k, 0, 1); return b + (a - b)*t - k*t*(1 - t)
A, Bb = np.array([16.6, -20.9, -3.2]), np.array([23., -48, -3.4]); p = np.stack([X, Y, Z], -1) - A; ba = Bb - A; t = np.clip(p@ba/(ba@ba), 0, 1)
arm = np.linalg.norm(p - t[..., None]*ba, axis=-1) - (5.3 - .4*t); d = smin(d, arm, 3.4)
sk = V[:11248]; sk = sk[(sk[:, 1] < -9.5)]; near = (Y < -9) & (Y > -23); sd = np.full(X.shape, 9.); sd[near] = cKDTree(sk).query(np.stack([X, Y, Z], -1)[near], workers=-1, distance_upper_bound=6.)[0].clip(0, 9)
q2 = cKDTree(sk[:, ::2]).query(np.stack([X[:, 0], Z[:, 0]], -1).reshape(-1, 2), k=6, distance_upper_bound=1.1); ytop = np.where(np.isfinite(q2[0]), np.r_[sk[:, 1], -99][q2[1]], -99).max(1).reshape(X[:, 0].shape)[:, None, :]
sd = np.where(Y < ytop, -sd, sd) - .6
d = np.where(Y < -9.5, smin(d, sd, 3.0), d)
# both halves, each with folds of its own
X2 = np.concatenate([-X[:0:-1], X]); Yf, Zf = [np.concatenate([q[:0:-1], q]) for q in (Y, Z)]; D = np.concatenate([d[:0:-1], d]); r = np.random.default_rng(5)
W = np.zeros_like(D)
def fold(p0, p1, amp, wid, curve=0):                          # one soft crease from p0 to p1 (front plane coordinates + side)
    p0, p1 = np.array(p0, float), np.array(p1, float); e = p1 - p0; L2 = e@e; q = np.stack([X2, Yf], -1) - p0; t = (q@e)/L2; n = (q[..., 0]*e[1] - q[..., 1]*e[0])/np.sqrt(L2) + curve*np.sin(np.clip(t, 0, 1)*np.pi)
    s = np.clip(t, 0, 1); env = np.where((t > 0) & (t < 1), np.sin(s*np.pi)**.7, 0); return amp*env*(np.exp(-(n/wid)**2) - .55*np.exp(-((n - 1.7*wid)/wid)**2))
fr, bk = 1/(1 + np.exp(-(Zf + 2)*1.2)), 1/(1 + np.exp((Zf + 4)*1.2))
for s in (-1, 1):
    for i in range(9):
        y0 = -21 - i*1.1 - r.random(); W += fr*fold((s*(17 - .2*i), y0), (s*(3 + r.random()*7), y0 - 1.5 - i*1.6 - r.random()*3), .34 + .3*r.random(), .42 + .35*r.random(), r.normal()*1.2)
    for i in range(6): W += fr*fold((s*(9 + 2*r.random()), -13.5 - .5*i), (s*(6 + 9*r.random()), -24 - 9*r.random()), .26 + .2*r.random(), .5 + .4*r.random(), r.normal())
    for i in range(10): y0 = -22 - i*2.6 - r.random(); W += fold((s*16.5, y0 - 2), (s*28, y0 + r.normal()*2), .42*r.random() + .15, .7, r.normal())
    for i in range(7): W += bk*fold((s*15, -20 - i*2), (s*2, -26 - 3*i), .3, .9, r.normal())
for i in range(5): W += fr*fold((-1, -24 - 4*i), (r.choice([-1, 1])*(8 + 4*r.random()), -21 - 4.6*i), .22, .6, r.normal())
N = sum(gaussian_filter(r.normal(size=D.shape), s)*k for s, k in ((6, 30), (3.4, 4)))
D = D - (W + N*.07)*np.clip((-11.5 - Yf)/4, 0, 1)
gx2 = np.concatenate([-gx[:0:-1], gx]); v, F, n, _ = marching_cubes(gaussian_filter(D, 1.15), 0, spacing=(h, h, h)); v += [gx2[0], gy[0], gz[0]]
F = F[:, ::-1] if (np.cross(v[F[:,1]] - v[F[:,0]], v[F[:,2]] - v[F[:,0]])*(v[F[:,0]] - [0, -30, -2])).sum() < 0 else F
top = lambda z: -10.7 - .36*z
keep = (v[F][:, :, 1].min(1) < top(v[F][:, :, 2].min(1)) + 1) & (v[F][:, :, 1].min(1) > -46.4); F = F[keep]; u, inv = np.unique(F, return_inverse=True); v = v[u]; F = inv.reshape(-1, 3)
fld = RG((gx2, gy, gz), gaussian_filter(D, 1.15), bounds_error=False, fill_value=5.); G = lambda p: float(fld(np.asarray(p, float).reshape(1, 3))[0])
def march(o, dr, far=30., near=0.):                           # last crossing seen from outside
    ts = np.linspace(far, near, 500); val = fld(np.asarray(o) + ts[:, None]*np.asarray(dr)); i = np.argmax(val < 0); return ts[i] if (val < 0).any() else near
def zf(x, y): return -4 + march([x, y, -4], [0, 0, 1], 16)
P = Pack(out, 'shirt'); P.add('body', v.astype(np.float32)); P.add('body_i', F.astype(np.uint32)); print('body', len(v), len(F))
VY0, VY1, VW = -18.9, -11.4, 3.5
wv = lambda y: VW*np.clip((y - VY0)/(VY1 - VY0), 0, 1)**.8
def strip(name, side, y0, y1, width, lift):
    ys = np.linspace(y0, y1, 90); prof = [(0, -.10), (.0, lift), (.10, lift + .03), (.24, lift - .02), (width*.5, lift), (width - .24, lift - .02), (width - .10, lift + .03), (width, lift), (width, -.10)]
    P_, uv = [], []
    for y in ys:
        for o, l in prof: x = side*(wv(y) - (0 if y > VY0 else 0) + o) - (side*.85 if 1 else 0)*np.clip((VY0 + 2 - y)/2, 0, 1); P_.append([x, y, zf(x, y) + l]); uv.append([o/width, y])
    m = len(prof); I = [[i*m + j, i*m + j + 1, (i+1)*m + j, i*m + j + 1, (i+1)*m + j + 1, (i+1)*m + j] for i in range(len(ys) - 1) for j in range(m - 1)]
    P.add(name, np.array(P_, np.float32)); P.add(name + '_i', np.array(I, np.uint32).ravel()); P.add(name + '_uv', np.array(uv, np.float32))
strip('plackL', 1, -11.2, -46, 1.7, .22); strip('plackR', -1, -11.2, VY0 - 1.5, 1.5, .12)
btn = [[0., y, zf(0, y) + .30] for y in (-20.6, -28.4, -36.2, -44)]
# collar
c0 = np.array([0, 0, -2.2]); ns, S_ = 121, np.linspace(-1, 1, 121); prof_n = 26; Pc, uvc = [], []
def cat(P0, n):
    P0 = np.array(P0); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P0, axis=0), axis=1) + 1e-6)]; q = np.linspace(0, t[-1], n); return np.stack([PI(t, P0[:, k])(q) for k in range(3)], 1)
for s in S_:
    th = np.pi/2*3 + s*2.52; dr = np.array([np.cos(th), 0, np.sin(th)]); dr = dr*[1, 0, 1] + [0, -.36*dr[2], 0]; o = c0 + [0, top(c0[2]) - .15, 0]
    base = o + dr*march(o, dr, 16); fw = np.clip((abs(s) - .55)/.45, 0, 1)**1.5; sg = np.sign(s) or 1.; sg = np.sign(np.cos(th)) if abs(np.cos(th)) > 1e-6 else 1.
    outd = np.array([np.cos(th), 0, np.sin(th)]); up = np.array([0, 1, 0]) - outd*.24; hs = 3.1 - 1.0*fw
    p1 = base + up*hs*.55; p2 = base + up*hs; p3 = p2 + outd*.42 + [0, .16, 0]; p4 = p2 + outd*.95 - [0, .25, 0]
    ld = outd*(1 - fw) + fw*np.array([sg*.80, -.0, .35]); ld /= np.linalg.norm(ld); reach = 2.2 + 3.6*fw
    e = base + ld*reach; e[1] = base[1] - .9 - 4.6*fw
    n_ = np.array([outd[0]*(1 - fw), .5*(1 - fw) + .12, outd[2]*(1 - fw) + fw]); n_ /= np.linalg.norm(n_); k = march(e - n_*6, n_, 14); e = e - n_*6 + n_*(k + .32)
    mid = (p4 + e)/2; k = march(mid - n_*6, n_, 14); m2 = mid - n_*6 + n_*max(k + .45, 6.0); m2 = m2 + n_*.12
    L = cat([base - up*.4, base, p1, p2, p3, p4, m2, e], prof_n); Pc.append(L); uvc.append(np.stack([np.full(prof_n, s), np.linspace(0, 1, prof_n)], 1))
Pc = np.array(Pc); from scipy.ndimage import gaussian_filter1d; Pc = gaussian_filter1d(Pc, 1.6, axis=0, mode='nearest')
du, dv = np.gradient(Pc, axis=0), np.gradient(Pc, axis=1); nn = np.cross(du, dv); nn /= np.linalg.norm(nn, axis=2, keepdims=True) + 1e-9
mid = Pc[60, -4]; nn *= np.sign((nn[60, -4]*np.array([0, .3, -1])).sum()); inner = Pc - nn*.13
loop = np.concatenate([Pc, inner[:, ::-1]], 1); m = loop.shape[1]; uvl = np.concatenate([np.array(uvc), np.array(uvc)[:, ::-1]], 1)
I = [[i*m + j, (i+1)*m + j, i*m + (j+1) % m, i*m + (j+1) % m, (i+1)*m + j, (i+1)*m + (j+1) % m] for i in range(ns - 1) for j in range(m)]
for i, fl in ((0, 0), (ns - 1, 1)):
    for j in range(prof_n - 1): q = [i*m + j, i*m + j + 1, i*m + m - 1 - j, i*m + j + 1, i*m + m - 2 - j, i*m + m - 1 - j]; I.append(q)
P.add('collar', loop.reshape(-1, 3).astype(np.float32)); P.add('collar_i', np.array(I, np.uint32).ravel()); P.add('collar_uv', uvl.reshape(-1, 2).astype(np.float32))
# crew neck band for the T-shirt
R = []; 
for th in np.linspace(0, 2*np.pi, 161)[:-1]:
    dr = np.array([np.cos(th), -.36*np.sin(th), np.sin(th)]); o = c0 + [0, top(c0[2]) - .3, 0]; q = o + dr*march(o, dr, 16); R.append(q)
R = gaussian_filter1d(np.array(R), 2, axis=0, mode='wrap'); P.add('crew', R.astype(np.float32))
P.save(buttons=btn, vee=[VY0, VY1, VW], neck=[-10.7, -.36])
