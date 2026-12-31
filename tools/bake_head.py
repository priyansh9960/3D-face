"""Geometry, expression deltas, ambient occlusion and hair roots.  usage: bake_head.py <ict> <work> <out>"""
import sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from uvmap import *; from pack import Pack; import masks
ict, work, out = sys.argv[1:4]; rng = np.random.default_rng(7)
vt, f, ft = topo(f'{ict}/generic_neutral_mesh.obj'); V = np.load(f'{work}/fit.npz')['V'].astype(np.float32)
NV = 21451; B = V[:NV]; eye = [3.058, 3.528, 7.96]; P = Pack(out, 'head'); P.add('base', B.astype(np.float32))
groups = dict(face=(0, 9230), head=(9230, 11144), socket=(11144, 14034), gums=(14034, 17006), teeth=(17006, 21496)); allT = []
for g, (a, b) in groups.items():
    T, U = tris(f, ft, a, b); key = T.astype(np.int64) * 100000 + U
    u, inv = np.unique(key, return_inverse=True); allT.append(T)
    P.add(g + '_src', (u // 100000).astype(np.uint16)); P.add(g + '_idx', inv.reshape(-1).astype(np.uint16))
    uv = vt[u % 100000]; P.add(g + '_uv', (uv - np.floor(uv.mean(0))).astype(np.float32))
Z = np.load(f'{work}/ict.npz'); names = [str(n) for n in Z['names']]; E = Z['E'][:, :NV]
for n, d in zip(names, E):
    k = np.where(np.abs(d).max(1) > .003)[0]
    P.add('x_' + n + '_i', k.astype(np.uint16)); P.add('x_' + n, np.round(d[k] * 4000).clip(-32767, 32767).astype(np.int16))
T0 = np.concatenate(allT); N = normals(B, np.concatenate(allT[:2]))
# occlusion: depth maps of a dense point set from many sides
def pts(T, n):
    a, b, c = B[T[:,0]], B[T[:,1]], B[T[:,2]]; A = np.linalg.norm(np.cross(b-a, c-a), axis=1); i = rng.choice(len(T), n, p=A/A.sum())
    r = rng.random((n, 2)); s = np.sqrt(r[:, :1]); return a[i]*(1-s) + b[i]*s*(1-r[:, 1:]) + c[i]*s*r[:, 1:]
sph = rng.normal(size=(30000, 3)); sph /= np.linalg.norm(sph, axis=1, keepdims=True)
Q = np.concatenate([pts(np.concatenate(allT[:2]), 500000), pts(allT[4], 60000)] + [sph*1.55 + [s*eye[0], eye[1], eye[2]] for s in (-1, 1)]).astype(np.float32)
D = rng.normal(size=(72, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); D[:, 1] = np.where(D[:, 1] < -.5, -D[:, 1], D[:, 1])
Nn = normals(B, T0); occ = np.zeros(NV); tot = np.zeros(NV); G = 300; h = .16
for d in D:
    u = np.cross(d, [.3, .9, .2]); u /= np.linalg.norm(u); v = np.cross(d, u)
    def cell(X): return np.clip(((X@u + 24)/h).astype(int), 0, G-1)*G + np.clip(((X@v + 24)/h).astype(int), 0, G-1)
    z = np.full(G*G, -99., np.float32); c = cell(Q); o = np.argsort(Q@d, kind='stable'); z[c[o]] = (Q@d)[o]
    X = B + Nn*.22; w = np.maximum(Nn@d, 0); tot += w; occ += w*(z[cell(X)] < X@d + .28)
ao = occ/np.maximum(tot, 1e-6); nb = np.zeros(NV); cnt = np.zeros(NV)
for _ in range(3):
    nb[:] = 0; cnt[:] = 0
    for i, j in ((0,1),(1,2),(2,0)): np.add.at(nb, T0[:,i], ao[T0[:,j]]); np.add.at(cnt, T0[:,i], 1); np.add.at(nb, T0[:,j], ao[T0[:,i]]); np.add.at(cnt, T0[:,j], 1)
    ao = .5*ao + .5*nb/np.maximum(cnt, 1)
P.add('ao', (ao.clip(0, 1)*255).astype(np.uint8))
# roots
S = 1024
def field(T, U, off):
    n = len(T); val = np.zeros((n, 3, 7), np.float32); val[:, :, 0] = np.arange(n)[:, None]; val[:, :, 1:4] = np.eye(3); val[:, :, 4:7] = B[T]
    im, m = raster(vt[U] - [off, 0], val, S); p = im[..., 4:7]
    gu = np.gradient(p, axis=1); gv = np.gradient(p, axis=0); area = np.linalg.norm(np.cross(gu, gv), axis=2)
    ok = cv2.erode(m.astype(np.uint8), np.ones((5, 5))) > 0; return im, gu, gv, np.where(ok, np.minimum(area, .02), 0)
face = field(*tris(f, ft, *groups['face']), 0); head = field(*tris(f, ft, *groups['head']), 1)
Tf, Th = tris(f, ft, *groups['face'])[0], tris(f, ft, *groups['head'])[0]
def sample(F, T, w, n, dirfn=None):
    im, gu, gv, area = F; p = (w*area).ravel(); i = rng.choice(S*S, n, p=p/p.sum()); y, x = np.divmod(i, S)
    t = T[np.round(im[y, x, 0]).astype(int)]; b = im[y, x, 1:4].copy(); j = rng.normal(0, .03, (n, 2)); b[:, 0] += j[:, 0]; b[:, 1] += j[:, 1]; b[:, 2] = 1 - b[:, 0] - b[:, 1]
    d = np.zeros((n, 3), np.float32)
    if dirfn:
        du, dv = dirfn(np.minimum(x, 1023 - x).astype(float), y.astype(float)); du = np.where(x > 511, -du, du)
        d = gu[y, x]*du[:, None] + gv[y, x]*dv[:, None]; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    return t, b, d
def put(name, parts):
    t, b, d = [np.concatenate(q) for q in zip(*parts)]; o = rng.permutation(len(t))
    P.add('r_' + name + '_t', t[o].astype(np.uint16)); P.add('r_' + name + '_b', b[o].astype(np.float32)); P.add('r_' + name + '_d', d[o].astype(np.float32))
hm = masks.mask('hair', S, 5); side = masks.mask('side', S, 10)*.35
fw = np.maximum(hm, side); hp = head[0][..., 4:7]
hw = 1/(1 + np.exp(-(hp[..., 1] + 3.2 + .25*np.abs(hp[..., 0]))*2.2)); hw[(hp[..., 2] > 3) & (hp[..., 1] < 4)] *= 0
af, ah = (fw*face[3]).sum(), (hw*head[3]).sum(); n = 46000; nf = int(n*af/(af + ah)); print('scalp cm2', af, ah)
put('hair', [sample(face, Tf, fw, nf), sample(head, Th, hw, n - nf)])
def bd(x, y):
    a = np.clip((x - 330)/182, 0, 1); m = (y < 670) & (x > 325)
    return np.where(m, -.55 - .5*a, -.25*(1 - a)), np.where(m, .75, 1.)
put('beard', [sample(face, Tf, masks.beard(S), 15000, bd)])
def br(x, y):
    a = np.clip((x - 243)/212, 0, 1); return -np.ones_like(x)*(1 - .55*a**3), np.where(y > 232 - 14*np.sin(a*3), -.42, .05) - .55*a**4 + .35*(1 - a)
put('brow', [sample(face, Tf, masks.mask('brow', S, 3.5)**1.3, 1900, br)])
yy, xx = np.mgrid[0:S, 0:S]; xm = np.minimum(xx, 1023 - xx); mid = 289
row = lambda y0: ((np.abs(yy - y0) < 1.2) & (xm > 318) & (xm < 402)).astype(np.float32)
fan = lambda s: lambda x, y: ((x - 366)/70, np.full_like(x, s))
im = face[0]; hole = [ (r, im[r, 360, 4:7].round(2).tolist()) for r in range(272, 306, 3)]; print('lid rows', hole)
up, lo = 281, 296
put('lashU', [sample(face, Tf, row(up), 300, fan(-1.))]); put('lashL', [sample(face, Tf, row(lo), 150, fan(1.))])
P.save(names=names, eye=eye + [1.565])
