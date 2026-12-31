"""Regions of the face in the 1024 px face UV square, read off the unwrapped photo (his right half), mirrored."""
import numpy as np, cv2
POLY = dict(
 hair=[(0,0),(512,0),(512,58),(430,62),(370,57),(300,60),(230,84),(178,122),(158,170),(150,240),(150,300),(155,335),(125,335),(100,322),(60,322),(0,200)],
 side=[(104,315),(156,315),(163,400),(160,450),(135,440),(120,380)],
 beard=[(146,425),(176,470),(205,530),(255,585),(300,618),(335,645),(350,664),(420,672),(512,674),(512,835),(430,830),(330,800),(250,760),(190,700),(150,620)],
 must=[(512,466),(470,464),(420,478),(375,508),(345,556),(332,640),(368,660),(368,605),(384,560),(420,514),(470,489),(512,492)],
 brow=[(457,214),(400,201),(340,195),(290,200),(246,224),(243,232),(290,219),(340,223),(400,234),(453,242)],
 lips=[(512,506),(482,497),(440,508),(402,543),(366,588),(400,628),(450,653),(512,662)])
def mask(name, S=1024, blur=0):
    m = np.zeros((S, S), np.uint8); p = np.array(POLY[name], float) * S / 1024
    for q in (p, p * [-1, 1] + [S - 1, 0]): cv2.fillPoly(m, [np.int32(np.round(q * 16))], 255, cv2.LINE_AA, 4)
    m = m.astype(np.float32) / 255
    return cv2.GaussianBlur(m, (0, 0), blur * S / 1024) if blur else m
def beard(S):
    b = mask('beard', S, 13); y, x = np.mgrid[0:S, 0:S] * 1024 / S; x = np.minimum(x, 1023 - x)
    b *= 1 - .6 * np.exp(-(((x - 402) / 34) ** 2 + ((y - 690) / 18) ** 2))      # the thin places beside the soul patch
    b = np.maximum(b, mask('must', S, 5) * .95)
    return np.maximum(b, mask('side', S, 9) * .45)
