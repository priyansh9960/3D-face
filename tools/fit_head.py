"""Fit the ICT-FaceKit (MIT) identity space to the face landmarks of one photo.
usage: fit_head.py <ict folder> <work folder>   (work folder holds lm.npy and crop.png from landmarks.py)"""
import sys, os, json, glob, numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as R
ict, work = sys.argv[1:3]
cache = os.path.join(work, 'ict.npz')
def verts(f):
    t = open(f).read()
    a = t.index('\nv ') + 1
    L = [l[2:] for l in t[a:].split('\n') if l.startswith('v ')]
    return np.array(' '.join(L).split(), dtype=np.float32).reshape(-1, 3)
if not os.path.exists(cache):
    N = verts(f'{ict}/generic_neutral_mesh.obj')
    ids = sorted(glob.glob(f'{ict}/identity*.obj'))
    ex = [f for f in sorted(glob.glob(f'{ict}/*.obj')) if 'identity' not in f and 'generic' not in f and 'Pupil' not in f]
    np.savez(cache, N=N, I=np.stack([verts(f) - N for f in ids]), E=np.stack([verts(f) - N for f in ex]),
             names=[os.path.basename(f)[:-4] for f in ex])
Z = np.load(cache); N, I, E, names = Z['N'], Z['I'], Z['E'], list(Z['names'])
print(N.shape, I.shape, E.shape, N.min(0), N.max(0))
lmv = np.array(json.load(open(f'{ict}/vertex_indices.json'))['idx_to_landmark_verts'])
MP = [127,234,93,132,58,136,150,176,152,400,379,365,288,361,323,454,356, 70,63,105,66,107, 336,296,334,293,300,
      168,197,5,4, 75,97,2,326,305, 33,160,158,133,153,144, 362,385,387,263,373,380,
      61,39,37,0,267,269,291,405,314,17,84,181, 78,82,13,312,308,317,14,87]
L = np.load(f'{work}/lm.npy')[MP]
P = L[:, :2] * [1, -1]
w = np.ones(68); w[:17] = .5; w[9:17] = .15; w[8] = .8; w[27:36] = 1.6; w[36:48] = 1.4; w[48:] = 1.2; w[17:27] = .7
exn = [n for n in names if n in ('browInnerUp_L','browInnerUp_R','browOuterUp_L','browOuterUp_R','browDown_L','browDown_R','mouthPress_L','mouthPress_R','jawOpen','eyeSquint_L','eyeSquint_R')]
Ei = [names.index(n) for n in exn]
Nl, Il, El = N[lmv], I[:, lmv], E[Ei][:, lmv]
k, m = len(I), len(Ei)
def shape(c, e): return Nl + np.tensordot(c, Il, 1) + np.tensordot(e, El, 1)
REG = float(sys.argv[3]) if len(sys.argv) > 3 else 9.
def res(x, reg=REG):
    r, s, t, c, e = x[:3], x[3], x[4:6], x[6:6+k], x[6+k:]
    q = R.from_rotvec(r).apply(shape(c, e)) * s
    return np.concatenate([((q[:, :2] + t - P) * w[:, None]).ravel(), c * reg, e * 14, np.minimum(e, 0) * 60])
c0 = P.mean(0)
x = np.concatenate([[0, .65, 0], [25.], c0, np.zeros(k + m)])
A = least_squares(lambda y: res(np.concatenate([y, x[6:]])), x[:6]).x
x = np.concatenate([A, x[6:]])
x = least_squares(res, x, max_nfev=60).x
c, e = x[6:6+k], x[6+k:]
q = R.from_rotvec(x[:3]).apply(shape(c, e))*x[3]
print('pose', R.from_rotvec(x[:3]).as_euler('yxz', degrees=True), 'scale', x[3], 'rms px(4x crop)', np.sqrt((((q[:, :2]+x[4:6]-P)**2).sum(1)).mean()))
print('id', np.round(c, 1)); print({n: round(float(v), 2) for n, v in zip(exn, e)})
np.savez(f'{work}/{sys.argv[4] if len(sys.argv) > 4 else "fit"}.npz', x=x, c=c, e=e, exn=exn, V=N + np.tensordot(c, I, 1), VE=N + np.tensordot(c, I, 1) + np.tensordot(e, E[Ei], 1))
