import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { swap, smooth } from './load.js';
import { TABLE, NOISE_T as NOISE, BUMP, MAPS, DEBUG } from './noise.js';
const geo = (p, i, uv) => { const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(p, 3)); if (uv) G.setAttribute('uv', new T.BufferAttribute(uv, 2)); G.setIndex(new T.BufferAttribute(i, 1)); G.computeVertexNormals(); return G; };

export class Shirt {
  constructor(pack) {
    const a = pack.a; this.group = new T.Group(); this.u = { uKind: { value: 0 }, uWeave: { value: 0 }, uRelief: { value: 1 }, uDebug: DEBUG, uTab: TABLE, uVee: { value: new T.Vector3(...pack.vee) }, uNeck: { value: new T.Vector2(...pack.neck) } };
    this.mat = this.cloth(true); this.trim = this.cloth(false);
    const add = (G, m = this.trim) => { const x = new T.Mesh(G, m); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; this.group.add(x); return x; };
    this.body = add(geo(a.body, a.body_i), this.mat);
    this.body.customDepthMaterial = this.depth();
    this.only = { shirt: [add(geo(a.plackR, a.plackR_i, a.plackR_uv)), add(geo(a.plackL, a.plackL_i, a.plackL_uv)), add(geo(a.collar, a.collar_i, a.collar_uv))], tee: [] };
    const bG = mergeGeometries([new T.CylinderGeometry(.5, .52, .13, 40), new T.TorusGeometry(.45, .07, 10, 40).rotateX(Math.PI / 2).translate(0, .06, 0)]); bG.rotateX(Math.PI / 2);
    this.btn = new T.MeshPhysicalMaterial({ color: 0x0c0b0b, roughness: .25, clearcoat: .7 }); const hole = new T.CylinderGeometry(.055, .055, .16, 10).rotateX(Math.PI / 2), dark = new T.MeshStandardMaterial({ color: 0x3a3633, roughness: .9 });
    for (const [x, y, z] of pack.buttons) { const b = add(bG, this.btn); b.position.set(x + .02, y, z); for (const [p, q] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const h = new T.Mesh(hole, dark); h.position.set(p * .13, q * .13, .01); b.add(h); } this.only.shirt.push(b); }
    const R = a.crew, n = R.length / 3, p = [], uv = [], id = [], pr = [[-.05, -.35], [.24, -.3], [.36, .25], [.26, .95], [.02, 1.35], [-.22, 1.3], [-.28, .6], [-.3, -.2]], m = pr.length;
    for (let i = 0; i <= n; i++) { const j = i % n * 3, l = Math.hypot(R[j], R[j + 2] + 2.2), ox = R[j] / l, oz = (R[j + 2] + 2.2) / l; pr.forEach(([o, u], k) => { const inw = -.42 * Math.max(0, u); p.push(R[j] + ox * (o + inw), R[j + 1] + u * .95, R[j + 2] + oz * (o + inw) + u * .16); uv.push(i / n, k / (m - 1)); if (i < n) { const A = i * m + k, B = i * m + (k + 1) % m; id.push(A, B, A + m, B, B + m, A + m); } }); }
    this.only.tee.push(add(geo(new Float32Array(p), new Uint32Array(id), new Float32Array(uv)))); this.style('shirt');
  }
  cloth(body) {
    const m = new T.MeshPhysicalMaterial({ color: 0x141314, roughness: .58, sheen: .1, sheenRoughness: .45, sheenColor: new T.Color(0x57514c), side: T.DoubleSide, specularIntensity: .42 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u); s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vON; varying vec2 vU2;'), '#include <begin_vertex>', `#include <begin_vertex>\nvO=position; vON=normal; vU2=${body ? 'vec2(0.)' : 'uv'};`);
      let f = swap(s.fragmentShader, '#include <common>', `#include <common>
        varying vec3 vO,vON; varying vec2 vU2; uniform float uKind,uWeave,uRelief,uDebug; float dbgAo; vec2 gQ; ${NOISE}${BUMP}
        float yarn(vec2 q){ if(uWeave<.5){ return (sin(q.x*70.)*.5+sin(q.y*70.)*.5)*.0010; } if(uWeave<1.5){ float r=abs(sin(q.x*22.)); return (r*.8+.2*sin(q.y*62.+r*3.))*.0065; } float a=(q.x+q.y)*31.; return (abs(sin(a))*.75+.25*sin((q.x-q.y)*90.))*.0085+(vn2(q*28.)-.5)*.006; }
        float crease(vec2 q){ vec2 a=vec2(q.x*.82+abs(q.y)*.18,q.y+q.x*.35), b=vec2(q.x-q.y*.5,q.y*.9+q.x*.2); return (vn2(a*vec2(.62,.17))-.5)*.20+(vn2(b*vec2(1.25,.38)+7.)-.5)*.065+(vn2(q*3.1)-.5)*.007; } uniform vec3 uVee; uniform vec2 uNeck; float gW;
        float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`);
      f = swap(f, '#include <map_fragment>', `${body ? `
        float top=uNeck.x+uNeck.y*vO.z; if(vO.y>top-.05) discard;
        if(uKind<.5&&vO.z>0.&&vO.y>uVee.x&&abs(vO.x)<uVee.z*pow(clamp((vO.y-uVee.x)/(uVee.y-uVee.x),0.,1.),.8)) discard;` : ''}
        vec2 q=abs(vON.x)>.7?vO.zy:(abs(vON.y)>.75?vO.xz:vO.xy); float ph=(q.x+q.y)*62., tw=.5+.5*sin(ph)*clamp(1.4-fwidth(ph)*.8,0.,1.); float th=nn(q*vec2(46.,11.))*.5+nn(q*vec2(11.,46.))*.5; float jersey=.5+.5*sin(q.x*44.)*clamp(1.4-fwidth(q.x*44.)*.8,0.,1.);
        gQ=q; gW=uWeave<.5?1.:(uWeave<1.5?mix(.92,1.06,jersey)*(.92+.16*th):mix(.72,1.18,tw)*(.72+.56*th)); diffuseColor.rgb*=gW;
        ${body ? '' : 'if(uKind<.5&&(vU2.y<=1.&&vU2.y>=0.)){float st=smoothstep(.016,.006,abs(vU2.y-.955))*step(.35,fract(vU2.x*170.)); diffuseColor.rgb*=1.+st*.8;} if(uKind>.5) diffuseColor.rgb*=.8+.34*smoothstep(-.5,.6,sin(vU2.x*6.2832*150.));'}`);
      f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness+(gW-1.)*.35+(vn2(gQ*.5)-.5)*.10*uRelief+(vn2(gQ*24.)-.5)*.07,.25,1.); if(uWeave>.5) roughnessFactor=max(roughnessFactor,.78);');
      f = swap(f, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 q=gQ,qx=dFdx(q),qy=dFdy(q); float fw=max(length(qx),length(qy)); if(fw<.6){ float far=1.-smoothstep(.018,.05,fw), c=crease(q); vec2 d=vec2(crease(q+qx)-c,crease(q+qy)-c)*${body ? '1.' : '.4'}; if(far>0.){ float y=yarn(q); d+=vec2(yarn(q+qx)-y,yarn(q+qy)-y)*far; } normal=reliefNormal(-vViewPosition,normal,d*uRelief*faceDirection); } }`);
      f = swap(f, '#include <aomap_fragment>', `{ float cv=clamp(.90+crease(gQ)*1.3+yarn(gQ)*9.,.6,1.); dbgAo=mix(1.,cv,uRelief*.8); reflectedLight.indirectDiffuse*=dbgAo; reflectedLight.indirectSpecular*=dbgAo*dbgAo; reflectedLight.directDiffuse*=mix(1.,dbgAo,.5); }`);
      f = swap(f, '#include <opaque_fragment>', MAPS + '\n#include <opaque_fragment>'); s.fragmentShader = f;
    };
    return m;
  }
  depth() { // the cut-out neck must not throw a shadow either
    const m = new T.MeshDepthMaterial({ side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, this.u); s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vO;'), '#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
      s.fragmentShader = swap(swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vO; uniform float uKind; uniform vec3 uVee; uniform vec2 uNeck;'), '#include <map_fragment>', 'if(vO.y>uNeck.x+uNeck.y*vO.z-.05) discard; if(uKind<.5&&vO.z>0.&&vO.y>uVee.x&&abs(vO.x)<uVee.z*pow(clamp((vO.y-uVee.x)/(uVee.y-uVee.x),0.,1.),.8)) discard;'); }; return m;
  }
  style(k) { this.u.uKind.value = k === 'tee' ? 1 : 0; for (const g in this.only) for (const m of this.only[g]) m.visible = g === k; }
  fabric(hex, weave) { this.u.uWeave.value = { satin: 0, jersey: 1, denim: 2 }[weave]; for (const m of [this.mat, this.trim]) { m.color.set(hex); m.roughness = weave === 'satin' ? .62 : .9; m.sheen = weave === 'satin' ? .1 : .12; m.sheenColor.set(hex).lerp(new T.Color(0xffffff), .28); } this.btn.color.set(hex).multiplyScalar(.7); }
}

const FRAMES = {
  square: { w: 2.52, h: 2.0, n: 2.75, taper: .13, rim: .14, drop: -.32 }, round: { w: 2.25, h: 2.15, n: 2.05, taper: 0, rim: .16, drop: -.2 }, slim: { w: 2.5, h: 1.5, n: 3.8, taper: .06, rim: .15, drop: 0 }, bold: { w: 2.55, h: 1.9, n: 4.2, taper: .1, rim: .33, drop: -.15 } };
export class Glasses {
  constructor() {
    this.group = new T.Group(); this.frame = new T.MeshPhysicalMaterial({ color: 0x84583c, roughness: .34, clearcoat: .8, clearcoatRoughness: .06, transparent: true, opacity: .86, side: T.DoubleSide });
    this.fu = { uMarble: { value: .5 }, uTab: TABLE }; this.frame.onBeforeCompile = s => { Object.assign(s.uniforms, this.fu); s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vO;'), '#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
      s.fragmentShader = swap(swap(swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vO; uniform float uMarble;' + NOISE), '#include <map_fragment>', 'float mb=fbm2(vO.xy*1.5+vO.z*.8+fbm2(vO.yx*2.2)*2.5); diffuseColor.rgb*=mix(1.,mix(.16,1.55,smoothstep(.34,.60,mb)),uMarble); diffuseColor.a=mix(diffuseColor.a,1.,uMarble*(1.-smoothstep(.36,.56,mb))*.8);'), '#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness+(fbm2(vO.xy*6.+vO.z*5.)-.47)*.35,.12,1.);'); };
    this.metal = new T.MeshStandardMaterial({ color: 0xc9a45c, metalness: 1, roughness: .28 });
    this.lens = new T.MeshPhysicalMaterial({ color: 0, roughness: .02, blending: T.AdditiveBlending, transparent: true, depthWrite: false, specularIntensity: .3, envMapIntensity: .5 });
    this.tint = new T.MeshBasicMaterial({ color: 0xffffff, blending: T.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false }); this.shape('square');
  }
  shape(k) {
    this.group.traverse(o => o.geometry?.dispose()); this.group.clear(); const F = FRAMES[k], cx = F.w + .66;
    const pts = (g, s) => Array.from({ length: 96 }, (_, i) => { const t = i / 96 * 2 * Math.PI, c = Math.cos(t), q = Math.sin(t), y = Math.sign(q) * Math.abs(q) ** (2 / F.n) * (F.h + g), x = Math.sign(c) * Math.abs(c) ** (2 / F.n) * (F.w + g) * (1 + F.taper * y / F.h); return new T.Vector2(x * s, y); });
    const add = (G, m, ord = 0) => { const x = new T.Mesh(G, m); x.renderOrder = ord; x.castShadow = m === this.frame || m === this.metal; x.frustumCulled = false; this.group.add(x); return x; };
    for (const s of [-1, 1]) {
      const sh = new T.Shape(pts(F.rim, s)); sh.holes.push(new T.Path(pts(-F.rim * .55, s))); const place = m => { m.position.set(s * cx, 3.25 + F.drop, 11.45); m.rotation.set(-.10, s * .10, 0); return m; };
      place(add(new T.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: true, bevelThickness: .07, bevelSize: .06, bevelSegments: 4, curveSegments: 1 }), this.frame, 5));
      const lg = new T.ShapeGeometry(new T.Shape(pts(-F.rim * .4, s))), P = lg.attributes.position, N = lg.attributes.normal; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); N.setXYZ(i, x * .07, y * .07, 1); P.setZ(i, .16 - (x * x + y * y) * .012); } place(add(lg, this.tint, 3)); place(add(lg.clone(), this.lens, 4));
      const X = s * (cx + F.w * .985), Y = 3.25 + F.drop + F.h * .52, tube = (v, r, sx = 1) => { const c = new T.CatmullRomCurve3(v.map(p => new T.Vector3(...p))), G = new T.TubeGeometry(c, 70, r, 12), p = G.attributes.position, q = new T.Vector3(); if (sx !== 1) for (let i = 0; i < p.count; i++) { c.getPointAt(Math.floor(i / 13) / 70, q); p.setX(i, q.x + (p.getX(i) - q.x) * sx); } G.computeVertexNormals(); return G; };
      add(tube([[X - s * .1, Y, 11.1], [X + s * .5, Y, 10.75], [s * 7.0, Y - .02, 8.9], [s * 7.75, Y - .12, 5], [s * 7.95, Y - .3, 1.2], [s * 7.95, Y - 1.1, -1.1], [s * 7.75, Y - 3.4, -2.6]], .2, .55), this.frame, 5);
      const hinge = add(new T.BoxGeometry(.10, .16, .42), this.metal, 5); hinge.position.set(X + s * .34, Y, 10.6); hinge.rotation.y = s * .4;
      const pad = add(new T.SphereGeometry(.34, 20, 14).scale(.45, 1, .7), this.frame, 5); pad.position.set(s * .98, 2.0, 11.0); pad.rotation.set(.1, s * .5, s * .22);
    }
    const c = new T.CatmullRomCurve3([[-.92, 3.2, 11.62], [-.42, 3.62, 11.78], [.42, 3.62, 11.78], [.92, 3.2, 11.62]].map(p => new T.Vector3(...p))); add(new T.TubeGeometry(c, 40, F.rim * .62 + .08, 14), this.frame, 5);
  }
}
export class Cap {
  constructor(scalp) {
    this.group = new T.Group(); this.mat = new T.MeshPhysicalMaterial({ color: 0x17181a, roughness: .92, sheen: .4, sheenRoughness: .6, sheenColor: new T.Color(0x55585c), side: T.DoubleSide });
    this.mat.onBeforeCompile = s => { s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vO;'), '#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
      s.fragmentShader = swap(swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vO;'), '#include <map_fragment>', 'float tw=.5+.5*sin((vO.x+vO.y+vO.z*.6)*50.); float a=atan(vO.x,vO.z)/6.2832*6.; float seam=smoothstep(.028,.0,abs(fract(a+.5)-.5))*step(7.5,vO.y); diffuseColor.rgb*=mix(.86,1.12,tw)*(1.-.55*seam);'); };
    const edge = c => c > 0 ? .10 + .20 * smooth(0, .8, c) : .10 + .20 * c; const p = [], id = [], A = 120, B = 40; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const az = i / A * 2 * Math.PI, ca = Math.cos(az), sa = Math.sin(az), lo = edge(ca), el = lo + (Math.PI / 2 - lo) * j / B, x = Math.cos(el) * sa, y = Math.sin(el), z = Math.cos(el) * ca, r = (scalp.at(x, y, z) + .75 + .35 * smooth(0, .6, j / B)) * (1 + .03 * smooth(.2, .7, j / B) * Math.max(0, ca)); p.push(x * r, 5 + y * r, z * r); if (i < A && j < B) { const k = j * (A + 1) + i; id.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); } }
    const add = (P, I) => { const m = new T.Mesh(geo(new Float32Array(P), new Uint32Array(I)), this.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); }; add(p, id);
    const q = [], qi = [], M = 60, D = 16, prof = []; for (let j = 0; j <= D; j++) prof.push([j / D, 0]); for (let j = D; j >= 0; j--) prof.push([j / D, -.22]); const m = prof.length;
    for (let i = 0; i <= M; i++) { const az = (i / M - .5) * 2.35, lo = edge(Math.cos(az)) + .02, x = Math.sin(az) * Math.cos(lo), y = Math.sin(lo), z = Math.cos(az) * Math.cos(lo), r = scalp.at(x, y, z) + .72, bx = x * r, by = 5 + y * r + .08, bz = z * r, reach = 7. * Math.sqrt(Math.max(0, 1 - (az / 1.18) ** 2)); prof.forEach(([t, h], k) => { const X = bx * (1 + .03 * t); q.push(X, by + h - t * 1.0 - (X / 6.8) ** 2 * 1.3 * t, bz + reach * t); if (i < M) { const a = i * m + k, b = i * m + (k + 1) % m; qi.push(a, a + m, b, b, a + m, b + m); } }); }
    add(q, qi); const b = new T.Mesh(new T.SphereGeometry(.45, 20, 12).scale(1, .5, 1), this.mat); b.position.set(0, 5 + scalp.at(0, 1, 0) + 1.12, 0); this.group.add(b);
  }
}
