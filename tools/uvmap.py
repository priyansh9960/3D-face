"""Shared helpers: OBJ topology, UV-space position maps, photo projection."""
import numpy as np
def topo(objfile):
    vt, f, ft = [], [], []
    for l in open(objfile):
        if l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('f '):
            q = [t.split('/') for t in l.split()[1:]]
            f.append([int(t[0]) - 1 for t in q]); ft.append([int(t[1]) - 1 for t in q])
    return np.array(vt), f, ft
def tris(f, ft, a, b):
    T, U = [], []
    for q, u in zip(f[a:b], ft[a:b]):
        for i in range(1, len(q) - 1):
            T.append([q[0], q[i], q[i+1]]); U.append([u[0], u[i], u[i+1]])
    return np.array(T), np.array(U)
def raster(uvt, vals, S):
    """uvt (n,3,2) in 0..1, vals (n,3,c) -> image (S,S,c), mask. Row 0 is v=1."""
    out = np.zeros((S, S, vals.shape[2]), np.float32); m = np.zeros((S, S), bool)
    P = uvt * [S, -S] + [-.5, S - .5]
    for p, v in zip(P, vals):
        lo = np.maximum(np.floor(p.min(0) - .6).astype(int), 0); hi = np.minimum(np.ceil(p.max(0) + .6).astype(int), S - 1)
        if (hi < lo).any(): continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0]+1), np.arange(lo[1], hi[1]+1))
        d = (p[1,0]-p[0,0])*(p[2,1]-p[0,1]) - (p[2,0]-p[0,0])*(p[1,1]-p[0,1])
        if abs(d) < 1e-9: continue
        b = ((x-p[0,0])*(p[2,1]-p[0,1]) - (p[2,0]-p[0,0])*(y-p[0,1])) / d
        c = ((p[1,0]-p[0,0])*(y-p[0,1]) - (x-p[0,0])*(p[1,1]-p[0,1])) / d
        a = 1 - b - c; e = -.02
        k = (a >= e) & (b >= e) & (c >= e)
        yy, xx = y[k], x[k]
        out[yy, xx] = a[k][:, None]*v[0] + b[k][:, None]*v[1] + c[k][:, None]*v[2]; m[yy, xx] = True
    return out, m
def normals(V, T):
    n = np.zeros_like(V); g = np.cross(V[T[:,1]]-V[T[:,0]], V[T[:,2]]-V[T[:,0]])
    for i in range(3): np.add.at(n, T[:, i], g)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
