"""Skin colour, relief and gloss for both UV squares.  usage: bake_skin.py <ict> <work> <out>"""
import sys, os, numpy as np, cv2
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from uvmap import *; import masks
ict, work, out = sys.argv[1:4]; rng = np.random.default_rng(3)
vt, f, ft = topo(f'{ict}/generic_neutral_mesh.obj'); V = np.load(f'{work}/fit.npz')['V'].astype(np.float32)
def g(p, c, r): return np.exp(-(((np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1) - c)/r)**2).sum(-1))
def noise(p, s, seed):                                     # smooth 3D value noise
    q = p/s; i = np.floor(q).astype(np.int64); t = q - i; t = t*t*(3 - 2*t); r = 0
    for k in range(8):
        o = np.array([k & 1, k >> 1 & 1, k >> 2]); c = i + o; h = (c[..., 0]*73856093 ^ c[..., 1]*19349663 ^ c[..., 2]*83492791 ^ seed*2654435) & 0xffffff
        h = ((h*1103515245 + 12345) >> 7 & 0xffff)/65535.; r = r + h*np.prod(np.where(o, t, 1 - t), -1)
    return r.astype(np.float32)*2 - 1
for name, a, b, off, S in (('face', 0, 9230, 0, 2048), ('head', 9230, 11144, 1, 1024)):
    T, U = tris(f, ft, a, b); im, m = raster(vt[U] - [off, 0], V[T], S); p = im
    if name == 'face': lip = masks.mask('lips', S, 6); bd = masks.beard(S); brow = masks.mask('brow', S, 5); hr = masks.mask('hair', S, 9)
    else: lip = bd = brow = np.zeros((S, S), np.float32); hr = 1/(1 + np.exp(-(p[..., 1] + 3.2 + .25*np.abs(p[..., 0]))*2.))*((p[..., 2] < 3) | (p[..., 1] > 4))
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)*1024/S; xm = np.minimum(xx, 1023 - xx)
    P = p[m]; full = lambda v, d=0.: (lambda o: (o.__setitem__(m, v), o)[1])(np.full((S, S), d, np.float32))
    n1, n2, n3 = full(noise(P, 2.6, 1)), full(noise(P, .7, 2)), full(noise(P, .16, 3))
    # colour, sRGB
    C = np.zeros((S, S, 3), np.float32) + [178, 127, 94]
    def mix(col, w): C[:] = C + (np.array(col) - C)*w[..., None]
    mix([188, 138, 100], g(p, [0, 9, 9], [6, 3, 6])*.5)
    mix([178, 113, 84], g(p, [4.6, -.3, 8.5], [2.6, 2.2, 4])*.4)
    mix([176, 112, 84], g(p, [0, .2, 12.6], [1.7, 1.5, 2.2])*.5)
    mix([186, 114, 86], np.clip((np.abs(p[..., 0]) - 7.6)/1., 0, 1)*(p[..., 1] > -2)*.45)
    mix([128, 84, 64], g(p, [3.1, 3.4, 9], [2.5, 1.15, 3])*.55)
    mix([122, 80, 64], g(p, [2.7, 2.1, 9.6], [1.5, .7, 3])*.35)
    mix([166, 116, 88], np.clip((-p[..., 1] - 8.5)/4, 0, 1)*.35)
    mix([160, 104, 80], g(p, [1.9, -1.2, 11], [.5, .6, 2])*.4)
    if name == 'face':
        mix([158, 96, 84], lip*.92); low = lip*np.clip((yy - 585)/30, 0, 1); mix([178, 110, 96], low*.55)
        mix([118, 66, 58], lip*np.exp(-((yy - 582)/24)**2)*np.clip((xm - 380)/60, 0, 1)*.6)
        rim = lip*(1 - lip)*4; mix([150, 98, 80], rim*.25)
        lid = np.exp(-((yy - 289)/7)**2)*np.clip((xm - 300)/20, 0, 1)*np.clip((430 - xm)/20, 0, 1); mix([150, 88, 78], lid*.6)
    C *= (1 + n1*.035 + n2*.03 + n3*.028)[..., None]; C[..., 0] *= 1 + n2*.012; C[..., 2] *= 1 - n1*.02
    # small moles and marks
    k = np.where(m.ravel() & (lip.ravel() < .1))[0]; q = p.reshape(-1, 3)[rng.choice(k, 90)]; d, _ = cKDTree(q).query(P, workers=-1); r = .05 + .03*rng.random()
    mix([118, 76, 56], full(np.exp(-(d/r)**2))*.35)
    # relief in cm: pores, the fine net between them, lip lines
    k = np.where(m.ravel())[0]; ar = np.linalg.norm(np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)), axis=2).ravel()[k].clip(0, .01)
    def cells(den, n):
        s = p.reshape(-1, 3)[rng.choice(k, den, p=ar/ar.sum())]; return cKDTree(s).query(P, k=n, workers=-1, distance_upper_bound=1.)[0].astype(np.float32)
    big = cells(26000 if name == 'face' else 14000, 1); fine = cells(150000 if name == 'face' else 60000, 2)
    pore = full(np.exp(-(big/.028)**2)); net = full(np.clip((fine[:, 1] - fine[:, 0])/.035, 0, 1), 1.)
    zone = .45 + .9*g(p, [1.2, 1, 12], [3.2, 3, 4]) + .5*g(p, [0, 8, 10], [5, 3, 5]); zone *= (1 - lip)
    H = -pore*.0075*zone + net*.0022*(1 - lip) + n3*.0016 + n2*.004
    if name == 'face':
        ll = noise(np.stack([xx*.11 + n2*.6, yy*.008, xx*0], -1), 1., 5); H += lip*(np.abs(ll)*.02 - .006)
        for yk, amp in ((118, .5), (146, .4), (172, .3)):       # very faint forehead lines
            H -= .006*amp*np.exp(-((yy - yk - 5*np.sin(xx*.012 + yk) - n1*6)/3.2)**2)*np.clip((xm - 260)/120, 0, 1)
    H += hr*n3*.004
    inp = lambda q: cv2.inpaint(q, (~m).astype(np.uint8), 3, cv2.INPAINT_TELEA)
    pu, pv = np.gradient(p, axis=1), np.gradient(p, axis=0); lu = np.maximum(np.linalg.norm(pu, axis=2), .004); lv = np.maximum(np.linalg.norm(pv, axis=2), .004)
    lu, lv = cv2.GaussianBlur(lu, (0, 0), 3), cv2.GaussianBlur(lv, (0, 0), 3)
    sx, sy = np.gradient(H, axis=1)/lu, -np.gradient(H, axis=0)/lv; e = cv2.erode(m.astype(np.uint8), np.ones((5, 5))) > 0; sx, sy = np.where(e, sx, 0).clip(-1.2, 1.2), np.where(e, sy, 0).clip(-1.2, 1.2)
    L = np.sqrt(sx*sx + sy*sy + 1); nm = np.stack([-sx/L, -sy/L, 1/L], -1)*127.5 + 127.5
    rough = .56 - .13*g(p, [0, 1.5, 12], [1.8, 5, 4]) - .09*g(p, [0, 8.5, 10], [4.5, 2.4, 5]) - .05*g(p, [4, 1, 9.5], [1.6, 1.2, 3]) + .07*n2*.6 + pore*.12 - lip*.16
    dens = np.clip(bd, 0, 1); aux = np.stack([rough.clip(0, 1), dens, np.maximum(hr, brow*.8).clip(0, 1)], -1)*255
    def fill(x):                                               # bleed colours beyond the seams
        x = x.astype(np.float32); w = m.astype(np.float32); y = x*w[..., None]
        for s in (2, 6, 20, 80):
            bw = cv2.GaussianBlur(w, (0, 0), s); by = cv2.GaussianBlur(y, (0, 0), s); z = (bw > .02) & (w == 0); x[z] = by[z]/bw[z][:, None]; y[z] = x[z]; w[z] = 1
        return x.clip(0, 255).astype(np.uint8)
    wr = lambda n, x, q: cv2.imwrite(f'{out}/{name}_{n}.webp', fill(x)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, q])
    wr('color', C, 90); wr('normal', nm, 92); wr('aux', cv2.resize(aux.astype(np.float32), (S//2, S//2), interpolation=cv2.INTER_AREA) if 0 else aux, 85)
    print(name, 'ok')
