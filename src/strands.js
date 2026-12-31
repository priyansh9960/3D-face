import * as T from 'three';
import { swap, rng, smooth, clamp, mix } from './load.js';
const TW = 2048, C = [0, 5, 0];

/** How far the scalp reaches from the middle of the head in every direction; keeps hair and cap outside it. */
export class Scalp {
  constructor(a) {
    this.W = 96; this.H = 48; const r = this.r = new Float32Array(this.W * this.H), b = a.base;
    for (const g of ['face', 'head']) for (const i of new Set(a[g + '_src'])) { const x = b[i * 3] - C[0], y = b[i * 3 + 1] - C[1], z = b[i * 3 + 2] - C[2]; if (y < -9 || (Math.abs(x) > 7.9 && y < 0)) continue; const R = Math.hypot(x, y, z), [u, v] = this.uv(x / R, y / R, z / R); const k = Math.min(this.H - 1, Math.round(v)) * this.W + Math.round(u) % this.W; r[k] = Math.max(r[k], R); }
    for (let it = 0; it < 60; it++) { const c = r.slice(); for (let j = 0; j < this.H; j++) for (let i = 0; i < this.W; i++) { const k = j * this.W + i; if (c[k] && it < 56) continue; let s = 0, n = 0; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const jj = clamp(j + q, 0, this.H - 1), v = c[jj * this.W + (i + p + this.W) % this.W]; if (v) { s += v; n++; } } if (n) r[k] = c[k] ? (c[k] + s / n) / 2 : s / n; } }
  }
  uv(x, y, z) { return [(Math.atan2(x, z) / (2 * Math.PI) + .5) * this.W, Math.acos(clamp(y, -1, 1)) / Math.PI * (this.H - 1)]; }
  at(x, y, z) { const [u, v] = this.uv(x, y, z), i = Math.floor(u), j = Math.min(this.H - 2, Math.floor(v)), f = u - i, g = v - j, W = this.W, r = this.r, a = i % W, b = (i + 1) % W; return (r[j * W + a] * (1 - f) + r[j * W + b] * f) * (1 - g) + (r[(j + 1) * W + a] * (1 - f) + r[(j + 1) * W + b] * f) * g; }
}

const VERT = `
uniform highp sampler2D uPts,uDisp; uniform float uW,uTaper,uPx; uniform int uP; uniform mat4 uHead;
attribute vec3 aT,aB; attribute vec4 aR;
varying vec3 vTan; varying vec4 vS; varying float vCapY;
vec4 pt(int k){int i=gl_InstanceID*uP+k; return texelFetch(uPts,ivec2(i%${TW},i/${TW}),0);}
vec3 dsp(float f){int i=int(f+.5); return texelFetch(uDisp,ivec2(i%256,i/256),0).xyz;}`;
const BODY = `
int k=int(position.y+.5); vec4 c=pt(k); vec3 p0=pt(max(k-1,0)).xyz,p1=pt(min(k+1,uP-1)).xyz; float t=position.y/float(uP-1);
vec3 off=dsp(aT.x)*aB.x+dsp(aT.y)*aB.y+dsp(aT.z)*aB.z; vCapY=c.y+.17*(8.-c.z)+max(0.,c.z-9.2)*2.5;
vec3 ctr=(uHead*vec4(c.xyz+off,1.)).xyz, tn=normalize(mat3(uHead)*(p1-p0)+1e-5);
vec4 mv0=modelViewMatrix*vec4(ctr,1.); vec3 tv=normalize(mat3(modelViewMatrix)*tn); vec3 look=isOrthographic?vec3(0.,0.,1.):normalize(-mv0.xyz);
vec3 sv=normalize(cross(tv,look)+1e-5); float wd=uW*aR.y*mix(1.,uTaper,t*t); if(!isOrthographic) wd=max(wd,-mv0.z*uPx); else wd=max(wd*2.6,.085);
vec3 sd=normalize(transpose(mat3(modelViewMatrix))*sv);
vTan=tv; vS=vec4(t,aR.x,position.x,c.w);`;

function material(u, opt) {
  const m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: opt.rough ?? .5, side: T.DoubleSide, specularIntensity: .6 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    let v = swap(s.vertexShader, '#include <common>', '#include <common>\n' + VERT);
    v = swap(v, '#include <beginnormal_vertex>', BODY + `\nvec3 vol=normalize(c.xyz-vec3(0.,${opt.bound ? '1.' : '4.'},${opt.bound ? '2.' : '0.'})); vol=mat3(uHead)*vol; vec3 ov=normalize(transpose(mat3(modelViewMatrix))*look); vec3 rn=normalize(ov-tn*dot(ov,tn)); vec3 objectNormal=normalize(vol*.8+rn*.45+sd*position.x*.35);`);
    s.vertexShader = swap(v, '#include <begin_vertex>', 'vec3 transformed=ctr+sd*position.x*wd*.5;');
    let f = swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vTan; varying vec4 vS; varying float vCapY; uniform vec3 uCol; uniform float uCap,uGrey,uSpec;');
    f = swap(f, '#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
    f = swap(f, '#include <map_fragment>', `if(vCapY>uCap) discard;
      vec3 hc=uCol*mix(.62,1.5,vS.y)*mix(.75,1.25,vS.x); hc=mix(hc,vec3(.42,.41,.40),step(1.-uGrey,fract(vS.y*17.3))); diffuseColor.rgb=hc;`);
    let L = T.ShaderChunk.lights_physical_pars_fragment; const i0 = L.indexOf('void RE_Direct_Physical('), i1 = L.indexOf('{', i0), i2 = L.indexOf('\nvoid ', i1); if (i0 < 0 || i2 < 0) throw new Error('hair hook missing');
    // two highlights as on a real fibre: a white one on the surface, a coloured one from inside, shifted against each other
    L = L.slice(0, i1) + `{
      vec3 tt=normalize(vTan+geometryNormal*(vS.y-.5)*.22), l=directLight.direction, vv=geometryViewDir; float occ=vS.w;
      float tl=dot(tt,l), tvv=dot(tt,vv), sl=sqrt(max(0.,1.-tl*tl)); float nl=dot(geometryNormal,l); float w=clamp((nl+.42)/1.42,0.,1.);
      float a=asin(clamp(tl,-1.,1.))+asin(clamp(tvv,-1.,1.)); float r1=exp(-pow((a+.14)/.17,2.)), r2=exp(-pow((a-.20)/.30,2.)); float back=pow(clamp(dot(vv,-l),0.,1.),6.);
      vec3 li=directLight.color*w*occ; reflectedLight.directDiffuse+=li*sl*material.diffuseColor*.36;
      reflectedLight.directSpecular+=li*uSpec*(r1*.055*(.4+.9*fract(vS.y*7.1))+r2*.42*sqrt(material.diffuseColor)*.42)*sl;
      reflectedLight.directSpecular+=directLight.color*occ*back*sqrt(material.diffuseColor)*.35*(1.-abs(tl));
    }\n` + L.slice(i2);
    f = swap(f, '#include <lights_physical_pars_fragment>', L);
    f = swap(f, '#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vS.w*.9; reflectedLight.indirectSpecular*=vS.w*vS.w*.42*uSpec*mix(.5,1.3,vS.y);');
    s.fragmentShader = f;
  };
  return m;
}
function depth(u) {
  const m = new T.MeshDepthMaterial({ side: T.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\n' + VERT), '#include <begin_vertex>', BODY + '\nvec3 transformed=ctr+sd*position.x*wd*.5;');
    s.fragmentShader = swap(swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying float vCapY; uniform float uCap;'), '#include <map_fragment>', 'if(vCapY>uCap) discard;'); };
  return m;
}

export class Strands {
  constructor(head, key, P, opt) {
    this.head = head; this.P = P; this.key = key; const a = head.a, tri = a[`r_${key}_t`], b = a[`r_${key}_b`]; this.N = tri.length / 3; this.dir = a[`r_${key}_d`];
    const r = this.root = new Float32Array(this.N * 3), n = this.nrm = new Float32Array(this.N * 3), B = head.base, Q = head.nor;
    for (let i = 0; i < this.N; i++) for (let k = 0; k < 3; k++) { const v = tri[i * 3 + k] * 3, w = b[i * 3 + k]; for (let c = 0; c < 3; c++) { r[i * 3 + c] += B[v + c] * w; n[i * 3 + c] += Q[v + c] * w; } }
    const G = this.G = new T.InstancedBufferGeometry(), p = [], id = []; for (let k = 0; k < P; k++) { p.push(-1, k, 0, 1, k, 0); if (k) { const o = k * 2; id.push(o - 2, o - 1, o, o - 1, o + 1, o); } }
    G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 2 ? 1 : 0), 3)); G.setIndex(id);
    const R = rng(91), rnd = this.rnd = new Float32Array(this.N * 4); for (let i = 0; i < rnd.length; i++) rnd[i] = R(); for (let i = 1; i < rnd.length; i += 4) rnd[i] = .75 + .5 * rnd[i];
    G.setAttribute('aT', new T.InstancedBufferAttribute(Float32Array.from(tri), 3)); G.setAttribute('aB', new T.InstancedBufferAttribute(b, 3)); G.setAttribute('aR', new T.InstancedBufferAttribute(rnd, 4));
    const H = Math.ceil(this.N * P / TW); this.data = new Float32Array(TW * H * 4); this.tex = new T.DataTexture(this.data, TW, H, T.RGBAFormat, T.FloatType);
    this.u = { uPts: { value: this.tex }, uDisp: { value: head.disp }, uW: { value: opt.width }, uTaper: { value: opt.taper ?? .3 }, uPx: { value: .0004 }, uP: { value: P }, uHead: { value: head.matrix }, uCol: { value: new T.Color(0x17100c) }, uCap: { value: 1e3 }, uGrey: { value: 0 }, uSpec: { value: opt.spec ?? 1 } };
    this.mesh = new T.Mesh(G, material(this.u, opt)); this.mesh.customDepthMaterial = depth(this.u); this.mesh.frustumCulled = false; this.mesh.castShadow = opt.cast ?? true; this.mesh.receiveShadow = opt.receive ?? true; this.density(1);
    // a third of the hairs, drawn wider, throws the same shadow
    this.mesh.onBeforeShadow = () => { this.full = G.instanceCount; G.instanceCount = Math.ceil(this.full * .3); }; this.mesh.onAfterShadow = () => { G.instanceCount = this.full; };
  }
  density(f) { this.G.instanceCount = Math.round(this.N * clamp(f)); this.mesh.visible = f > .004; }
  put(i, k, x, y, z, w) { const o = (i * this.P + k) * 4, d = this.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = w; }
  done() { this.tex.needsUpdate = true; }
}

/** Head hair: about a thousand locks are grown first, every hair then follows its lock. */
export function growHair(S, scalp, o) {
  const { root, nrm, rnd, P, N } = S, R = rng(17), K = 1000, cr = [], G = new Float32Array(K * P * 3), info = [];
  const kind = (x, y, z) => { const top = smooth(2.2, 8.5, y + .10 * z), front = smooth(3, 9.5, z) * smooth(6, 9, y), side = Math.sign(x) || 1, low = smooth(-3.5, 5.5, y), temple = smooth(1.5, 5, z) * (1 - smooth(4.6, 8, y)); return { top, front, side, low, temple }; };
  for (let c = 0; c < K; c++) {
    const i = Math.floor(c * N / K), x = root[i * 3], y = root[i * 3 + 1], z = root[i * 3 + 2], q = kind(x, y, z); cr.push(x, y, z);
    let nx = x - C[0], ny = y - C[1], nz = z - C[2]; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const fwd = smooth(-6.5, -2, z), full = mix(mix(.45, 2.7, q.low) * (1 - .66 * q.temple), (6.2 + 1.2 * q.front) * (1 - .25 * Math.min(1, Math.abs(x) / 6.5)), q.top) * (.8 + .4 * R());
    // the fringe ends on the upper forehead, the sides end above the ears
    const fringe = mix(99, Math.max(0, 8.4 - z) * 1.2 + 1.7 + 2.6 * R(), smooth(0, 3, z) * q.top), ear = Math.abs(x) > 5 && z > -3.5 ? Math.max(.3, (y - 3.4) * .85 + .5 * R()) : 99, L = Math.min(full, fringe, ear) * o.length;
    // flow: from the crown forward and a little to his left on top, down and back on the sides
    const j = (R() - .5) * .7, fx = mix(q.side * .05, .42 + .45 * q.front + j, q.top), fy = mix(-1, mix(-.7, -.15, fwd), q.top), fz = mix(-.30 + j * .25, mix(-.5, .95, fwd), q.top);
    // height over the scalp: up within the first centimetre or two, along the head, tips turning back in
    const lay = (mix(.10 + .30 * R(), .8 + 1.9 * R() + 1.1 * q.front, q.top) * (.25 + .75 * o.volume) + .08) * mix(Math.min(1, .25 + L / 4), Math.min(1, L / 6.5), q.top), rise = mix(.9, 2.0, q.top);
    const wl = mix(6.5, 9, R()), ph = x * .55 + z * .35 + y * .3 + R() * 1.8, amp = o.curl ** 1.9 * mix(.02, .20, q.top) * (.6 + .8 * R()), ds = L / (P - 1); let r = nl;
    for (let k = 0; k < P; k++) {
      const t = k / (P - 1), s = t * L, gy = fy - .6 * smooth(.5, .9, nz) * q.top - .8 * smooth(.6, .95, Math.abs(nx)) * q.top, d = fx * nx + gy * ny + fz * nz; let tx = fx - nx * d, ty = gy - ny * d, tz = fz - nz * d; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      if (k) { const g = ds / r * mix(.45, 1, smooth(0, rise, s)); nx += tx * g; ny += ty * g; nz += tz * g; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
      const env = smooth(.08, .6, t) * amp, w1 = Math.sin(s / wl * 6.283 + ph) * env, w2 = Math.cos(s / wl * 6.283 + ph) * env * .8, h = k ? lay * (1 - Math.exp(-s / rise * 1.6)) * (1 - .12 * t * t * q.top) + w2 : 0; r = k ? Math.max(.03, h) + scalp.at(nx, ny, nz) : nl;
      const ax = ny * tz - nz * ty, ay = nz * tx - nx * tz, az = nx * ty - ny * tx, e = (c * P + k) * 3; G[e] = C[0] + nx * r + ax * w1; G[e + 1] = C[1] + ny * r + ay * w1; G[e + 2] = C[2] + nz * r + az * w1;
    }
  }
  // nearest lock, found through a coarse grid
  const cell = new Map(), ky = (x, y, z) => Math.floor(x / 2) * 73856093 ^ Math.floor(y / 2) * 19349663 ^ Math.floor(z / 2) * 83492791; for (let c = 0; c < K; c++) { const k = ky(cr[c * 3], cr[c * 3 + 1], cr[c * 3 + 2]); cell.has(k) ? cell.get(k).push(c) : cell.set(k, [c]); }
  for (let i = 0; i < N; i++) {
    const x = root[i * 3], y = root[i * 3 + 1], z = root[i * 3 + 2], jx = x + (rnd[i * 4 + 2] - .5) * .5, jz = z + (rnd[i * 4 + 3] - .5) * .5; let best = 0, bd = 1e9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) for (const c of cell.get(ky(x + a * 2, y + b * 2, z + d * 2)) || []) { const q = (cr[c * 3] - jx) ** 2 + (cr[c * 3 + 1] - y) ** 2 + (cr[c * 3 + 2] - jz) ** 2; if (q < bd) { bd = q; best = c; } }
    if (bd > 9) { for (let k = 0; k < P; k++) S.put(i, k, x, y, z, 0); continue; }
    const c = best, ox = x - cr[c * 3], oy = y - cr[c * 3 + 1], oz = z - cr[c * 3 + 2], r0 = rnd[i * 4], r2 = rnd[i * 4 + 2], r3 = rnd[i * 4 + 3], len = .5 + .5 * r0, stray = r3 > .96 ? 2.4 : 1, q = kind(x, y, z), cl = o.clump * mix(.2, .48, q.top), a1 = r2 * 6.283, f1 = 1.5 + 1.5 * r3;
    for (let k = 0; k < P; k++) {
      const t = k / (P - 1), u = t * len * (P - 1), k0 = Math.min(P - 2, Math.floor(u)), f = u - k0, e = (c * P + k0) * 3, keep = 1 - cl * smooth(.1, .75, t) * (1 - .35 * smooth(.6, 1, t)), fz = stray * t * mix(.03, .10, q.top), s1 = Math.sin(t * f1 + a1) * fz, s2 = Math.cos(t * f1 * 1.3 + a1 * 2) * fz;
      let px = G[e] * (1 - f) + G[e + 3] * f + ox * keep + s1, py = G[e + 1] * (1 - f) + G[e + 4] * f + oy * keep + s2, pz = G[e + 2] * (1 - f) + G[e + 5] * f + oz * keep + s1 * .6 - s2 * .6;
      if (!k) { px = x; py = y; pz = z; } const rx = px - C[0], ry = py - C[1], rz = pz - C[2], rl = Math.hypot(rx, ry, rz), sr = scalp.at(rx / rl, ry / rl, rz / rl), min = sr + .02 + .16 * smooth(0, .3, t); if (k && rl < min) { const m = min / rl; px = C[0] + rx * m; py = C[1] + ry * m; pz = C[2] + rz * m; }
      S.put(i, k, px, py, pz, mix(.16, 1, smooth(.05, mix(.9, 2.5, q.top), Math.max(rl, min) - sr + t * .5)));
    }
  }
  S.done();
}
export function growBeard(S, o) {
  const { root, nrm, dir, rnd, P, N } = S;
  for (let i = 0; i < N; i++) {
    const v = i * 3, [r0, , r2, r3] = [rnd[i * 4], 0, rnd[i * 4 + 2], rnd[i * 4 + 3]], x = root[v], y = root[v + 1], z = root[v + 2], chin = smooth(-4.6, -7, y) * smooth(5, 9, z), must = smooth(-4, -2.9, y) * smooth(9.2, 10.2, z), burn = smooth(-2.5, 1.5, y) * (1 - must), under = smooth(-7, -9, y);
    const L = o.length * (mix(mix(.46, .92, chin), .55, must) * (1 - .62 * burn) * (1 - .4 * under)) * (.55 + .6 * r0), nx = nrm[v], ny = nrm[v + 1], nz = nrm[v + 2]; let dx = nx * .62 + dir[v] * .8 + (r2 - .5) * .55, dy = ny * .62 + dir[v + 1] * .8 + (r3 - .5) * .35, dz = nz * .62 + dir[v + 2] * .8 + (r0 - .5) * .4, px = x - nx * .03, py = y - ny * .03, pz = z - nz * .03; const cu = (r3 - .5) * 1.5, cv = (r2 - .5) * 1.5;
    for (let k = 0; k < P; k++) { const t = k / (P - 1); if (k) { const l = L / (P - 1) / Math.hypot(dx, dy, dz); px += dx * l; py += dy * l; pz += dz * l; dx += dir[v] * .34 - nx * .1 + cu * .16; dy += dir[v + 1] * .34 - .06; dz += dir[v + 2] * .34 - nz * .1 + cv * .16; } S.put(i, k, px, py, pz, mix(.32, 1, t * (.55 + .45 * r0))); }
  } S.done();
}
export function growBrow(S, o) {
  const { root, nrm, dir, rnd, P, N } = S;
  for (let i = 0; i < N; i++) { const v = i * 3, r0 = rnd[i * 4], r2 = rnd[i * 4 + 2], r3 = rnd[i * 4 + 3], L = o.length * (.36 + .36 * r0), nx = nrm[v], ny = nrm[v + 1], nz = nrm[v + 2]; let dx = dir[v] + nx * .2 + (r2 - .5) * .15, dy = dir[v + 1] + ny * .2 + (r3 - .5) * .22, dz = dir[v + 2] + nz * .2, px = root[v] - nx * .02, py = root[v + 1] - ny * .02, pz = root[v + 2] - nz * .02;
    for (let k = 0; k < P; k++) { const t = k / (P - 1); if (k) { const l = L / (P - 1) / Math.hypot(dx, dy, dz); px += dx * l; py += dy * l; pz += dz * l; dx -= nx * .13; dy -= ny * .13 + .02; dz -= nz * .13; } S.put(i, k, px, py, pz, mix(.55, 1, t)); } } S.done();
}
export function growLash(S, up, eye) {
  const { root, rnd, P, N } = S;
  for (let i = 0; i < N; i++) { const v = i * 3, x = root[v], y = root[v + 1], z = root[v + 2], s = Math.sign(x), r0 = rnd[i * 4], r2 = rnd[i * 4 + 2], a = (Math.abs(x) - eye[0]) / 1.4, L = (up ? .44 + .16 * Math.max(0, a) : .24) * (.7 + .4 * r0); let dx = s * a * .62 + (r2 - .5) * .22, dy = up ? -.12 : -.30, dz = 1, px = x, py = y, pz = z;
    for (let k = 0; k < P; k++) { const t = k / (P - 1); if (k) { const l = L / (P - 1) / Math.hypot(dx, dy, dz); px += dx * l; py += dy * l; pz += dz * l; dy += up ? .26 : -.07; } S.put(i, k, px, py, pz, .8); } } S.done();
}
