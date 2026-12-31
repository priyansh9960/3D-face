import json, os, numpy as np
class Pack:
    """One .bin plus one .json listing the arrays in it."""
    def __init__(s, out, name): s.p, s.n, s.b, s.m = out, name, bytearray(), {}
    def add(s, k, a):
        while len(s.b) % 4: s.b.append(0)
        s.m[k] = dict(off=len(s.b), type=str(a.dtype), n=int(a.size)); s.b += a.tobytes()
    def save(s, **extra):
        open(os.path.join(s.p, s.n + '.bin'), 'wb').write(s.b)
        json.dump(dict(arrays=s.m, **extra), open(os.path.join(s.p, s.n + '.json'), 'w'), separators=(',', ':'))
        print(s.n, len(s.b) // 1024, 'KB', {k: v['n'] for k, v in s.m.items() if len(s.m) < 40})
