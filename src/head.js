import * as T from 'three';
import { swap, smooth } from './load.js';
import { TABLE, NOISE_T as NOISE, BUMP, MAPS, DEBUG } from './noise.js';
const PIVOT = new T.Vector3(0, -4.5, -1.2), DW = 256;

/** The fitted head: expressions are blended on the CPU, then handed to the skin meshes and (as a texture) to the hairs. */
export class Head {
  constructor(pack, tex) {
    const a = this.a = pack.a; this.names = pack.names; this.base = a.base; this.n = a.base.length / 3;
    this.pos = new Float32Array(a.base); this.delta = new Float32Array(this.n * 3); this.nor = new Float32Array(this.n * 3);
    this.rows = Math.ceil(this.n / DW); this.disp = new T.DataTexture(new Float32Array(DW * this.rows * 4), DW, this.rows, T.RGBAFormat, T.FloatType); this.disp.needsUpdate = true;
    this.weights = {}; this.group = new T.Group(); this.matrix = new T.Matrix4(); this.euler = new T.Euler(0, 0, 0, 'YXZ'); this.gaze = [0, 0];
    this.neck = new Float32Array(this.n); for (let i = 0; i < this.n; i++) this.neck[i] = smooth(-14, -6.5, a.base[i * 3 + 1] + .35 * (a.base[i * 3 + 2] - 2));
    this.uni = { uHairCol: { value: new T.Color(0x17100c) }, uBeard: { value: .55 }, uDetail: { value: 1 }, uGloss: { value: 0 }, uTone: { value: 1 }, uDebug: DEBUG, uTab: TABLE };
    const M = this.materials = { face: this.skin(tex, 'face'), head: this.skin(tex, 'head'),
      socket: new T.MeshStandardMaterial({ color: 0x5c1f1c, roughness: .55, side: T.DoubleSide }),
      gums: new T.MeshPhysicalMaterial({ color: 0xa8504c, roughness: .38, clearcoat: .5, clearcoatRoughness: .3 }),
      teeth: new T.MeshPhysicalMaterial({ color: 0xd9ccb4, roughness: .28, clearcoat: .6, clearcoatRoughness: .15 }) };
    for (const k of ['socket', 'gums', 'teeth']) M[k].onBeforeCompile = s => { s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nattribute float ao; varying float vAo;'), '#include <begin_vertex>', '#include <begin_vertex>\nvAo=ao;');
      s.fragmentShader = swap(swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying float vAo;'), '#include <opaque_fragment>', (k === 'socket' ? 'outgoingLight*=mix(.03,1.,smoothstep(.02,.55,vAo));' : k === 'gums' ? 'outgoingLight*=mix(.3,1.,smoothstep(.0,.3,vAo));' : 'outgoingLight*=mix(.62,1.,smoothstep(.0,.3,vAo));') + '\n#include <opaque_fragment>'); };
    this.parts = [];
    for (const g of ['face', 'head', 'socket', 'gums', 'teeth']) {
      const src = a[g + '_src'], G = new T.BufferGeometry(), n = src.length;
      G.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); G.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
      G.setAttribute('uv', new T.BufferAttribute(a[g + '_uv'], 2)); const ao = new Float32Array(n); for (let i = 0; i < n; i++) ao[i] = a.ao[src[i]] / 255; G.setAttribute('ao', new T.BufferAttribute(ao, 1));
      G.setIndex(new T.BufferAttribute(a[g + '_idx'], 1)); const m = new T.Mesh(G, M[g]); m.frustumCulled = false; m.receiveShadow = g !== 'teeth' && g !== 'gums'; m.castShadow = g === 'face' || g === 'head'; M[g].shadowSide = T.FrontSide; this.group.add(m);
      const idx = a[g + '_idx'], tri = new Uint16Array(idx.length); for (let i = 0; i < idx.length; i++) tri[i] = src[idx[i]]; this.parts.push({ g, src, G, tri });
    }
    this.eyes(pack.eye); this.update();
  }
  skin(tex, k) {
    const m = new T.MeshPhysicalMaterial({ map: tex[k + '_color'], normalMap: tex[k + '_normal'], roughness: 1, ior: 1.42, specularIntensity: .9, clearcoat: .16, clearcoatRoughness: .36 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.uni, { uAux: { value: tex[k + '_aux'] } });
      s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nattribute float ao; varying float vAo;'), '#include <begin_vertex>', '#include <begin_vertex>\nvAo=ao;');
      let f = s.fragmentShader;
      f = swap(f, '#include <common>', `#include <common>\nvarying float vAo; uniform sampler2D uAux; uniform vec3 uHairCol; uniform float uBeard,uDetail,uGloss,uTone,uDebug; vec3 gAux; float dbgAo;
${NOISE}${BUMP}
float skinH(vec2 q){float c=cell2(q*330.);return -(1.-smoothstep(.0,.42,c))*.0032+(vn2(q*900.)-.5)*.0016+(fbm2(q*150.)-.5)*.0030;}`);
      f = swap(f, '#include <map_fragment>', `#include <map_fragment>
        gAux=texture2D(uAux,vMapUv).rgb;
        { float red=fbm2(vMapUv*15.+2.)-.47, mel=fbm2(vMapUv*42.+8.)-.47, fine=vn2(vMapUv*420.)-.5; // blood under the skin, pigment, grain of the surface
          diffuseColor.rgb*=1.+uTone*(red*vec3(.10,-.16,-.20)+mel*vec3(.22,.27,.30)+fine*.07); }
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*vec3(.42,.40,.42),uHairCol*2.,.45),gAux.g*uBeard);
        diffuseColor.rgb=mix(diffuseColor.rgb,uHairCol*1.6+diffuseColor.rgb*.12,gAux.b*.86);`);
      // the scalp under the hair does not shine
      f = swap(f, '#include <lights_fragment_begin>', 'float scalpK=1.-.95*smoothstep(.84,.97,gAux.b); material.clearcoat*=scalpK; material.specularColorBlended*=scalpK; material.specularF90*=scalpK;\n#include <lights_fragment_begin>');
      f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(gAux.r,.7,max(gAux.b,gAux.g*.6))-uGloss*.22,.18,1.); roughnessFactor=clamp(roughnessFactor+(fbm2(vMapUv*95.)-.47)*.30*uDetail,.2,1.);');
      f = swap(f, '#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale*uDetail;') + `
 { vec2 q=vMapUv; float w=1.-smoothstep(.0012,.0045,max(length(dFdx(q)),length(dFdy(q)))); if(w>0.){ float h=skinH(q); normal=reliefNormal(-vViewPosition,normal,vec2(skinH(q+dFdx(q))-h,skinH(q+dFdy(q))-h)*w*uDetail*(1.-gAux.b)); } }`);
      // light that enters the skin and leaves it again further on: red travels furthest
      let L = T.ShaderChunk.lights_physical_pars_fragment;
      L = swap(L, 'vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color;
        float sN=dot(normalize(mix(geometryNormal,normalize(vNormal),.45)),directLight.direction); vec3 wr=vec3(.38,.15,.08);
        vec3 skinIrr=pow(clamp((vec3(sN)+wr)/(1.+wr),0.,1.),vec3(1.25,1.12,1.05))*directLight.color;`);
      const before = L; L = L.replace(/reflectedLight\.directDiffuse \+= irradiance/, 'reflectedLight.directDiffuse += skinIrr'); if (L === before) throw new Error('skin hook missing');
      f = swap(f, '#include <lights_physical_pars_fragment>', L);
      f = swap(f, '#include <aomap_fragment>', `float ao1=smoothstep(.0,.95,vAo)*mix(1.,.6,gAux.b); vec3 aoC=pow(vec3(max(ao1,.02)),vec3(.72,1.05,1.15));
        reflectedLight.indirectDiffuse*=aoC; reflectedLight.indirectSpecular*=ao1*ao1; reflectedLight.directSpecular*=smoothstep(.1,.6,vAo); reflectedLight.directDiffuse*=mix(vec3(1.),aoC,.55); dbgAo=ao1;`);
      f = swap(f, '#include <opaque_fragment>', MAPS + '\n#include <opaque_fragment>');
      s.fragmentShader = f;
    };
    return m;
  }
  eyes([x, y, z, r]) {
    this.eyeUni = { uIris: { value: new T.Color(0x2b1a10) }, uPupil: { value: .135 } }; this.eyeball = [];
    for (const s of [-1, 1]) {
      const G = new T.SphereGeometry(1, 96, 64); G.rotateX(Math.PI / 2);
      const m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: .32, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.1 }), rot = { value: new T.Matrix3() };
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, this.eyeUni, { uRot: rot, uSide: { value: s } });
        sh.vertexShader = swap(swap(sh.vertexShader, '#include <common>', '#include <common>\nuniform mat3 uRot; varying vec3 vP,vD,vEV;'), '#include <begin_vertex>', `
          vec3 d0=position; vD=d0*uRot; float rr=length(vD.xy); float bulge=vD.z>0.?.062*(1.-smoothstep(.0,.46,rr)):0.;
          vec3 transformed=d0*(1.+bulge); vP=d0; vEV=(transpose(mat3(modelMatrix))*(cameraPosition-(modelMatrix*vec4(d0,1.)).xyz))*uRot;`);
        sh.fragmentShader = swap(sh.fragmentShader, '#include <common>', `#include <common>
          uniform vec3 uIris; uniform float uPupil,uSide; varying vec3 vP,vD,vEV;
          float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}`);
        sh.fragmentShader = swap(sh.fragmentShader, '#include <map_fragment>', `
          vec3 D=normalize(vD),EV=normalize(vEV); float R=.372, r0=length(D.xy);
          vec2 q=D.xy; if(D.z>0.) q-=EV.xy/max(EV.z,.35)*.085*(1.-smoothstep(0.,R,r0)); float r=length(q), an=atan(q.y,q.x);
          float fib=n2(vec2(an*22.,r*9.))*.6+n2(vec2(an*55.,r*16.))*.4; float edge=smoothstep(R+.012,R-.022,r);
          vec3 ir=uIris*(.55+1.1*fib)*mix(1.5,.75,smoothstep(uPupil,R,r)); ir*=1.-.72*smoothstep(R-.085,R,r); ir=mix(vec3(.004),ir,smoothstep(uPupil-.012,uPupil+.018,r));
          float vein=smoothstep(.62,.9,1.-abs(n2(vec2(D.y*9.+n2(D.xy*7.)*2.,D.x*3.))*2.-1.))*smoothstep(.5,.95,r0);
          vec3 sc=mix(vec3(.60,.545,.50),vec3(.54,.30,.25),smoothstep(.42,.98,abs(D.x))*.55); sc=mix(sc,vec3(.62,.24,.2),vein*.16);
          float up=smoothstep(.62,.02,vP.y+.12*abs(vP.x)), dn=smoothstep(-.62,-.22,vP.y);
          diffuseColor.rgb=mix(sc,ir,D.z>0.?edge:0.)*mix(.22,1.,up)*mix(.6,1.,dn)*mix(1.,.55,smoothstep(.5,.85,abs(vP.x)));`);
        sh.fragmentShader = swap(sh.fragmentShader, '#include <opaque_fragment>', 'outgoingLight*=mix(.45,1.,smoothstep(.60,.2,vP.y)); vec3 rf=reflect(-normalize(vViewPosition),normalize(vNormal)); vec3 wl=normalize(vec3(-.05,.62,1.)); vec2 cw=abs(rf.xy/max(rf.z,.1)-vec2(.26,.20)); if(rf.z>0.&&D.z>0.) outgoingLight+=vec3(1.,.97,.92)*.85*(1.-smoothstep(.10,.15,cw.x))*(1.-smoothstep(.12,.17,cw.y))*(1.-smoothstep(.42,.52,r0));\n#include <opaque_fragment>');
      };
      const e = new T.Mesh(G, m); e.scale.setScalar(r); e.position.set(s * x, y, z); e.receiveShadow = true; e.frustumCulled = false; e.userData.rot = rot; this.eyeball.push(e);
    }
    this.rigid = new T.Group(); this.rigid.matrixAutoUpdate = false; this.rigid.add(...this.eyeball); this.group.add(this.rigid);
  }
  update() {
    const { base, delta, pos, nor, neck, n, a } = this; delta.fill(0);
    for (const k in this.weights) { const w = this.weights[k]; if (Math.abs(w) < .002 || !a['x_' + k]) continue; const I = a['x_' + k + '_i'], D = a['x_' + k], q = w / 4000; for (let i = 0, j = 0; i < I.length; i++) { const v = I[i] * 3; delta[v] += D[j++] * q; delta[v + 1] += D[j++] * q; delta[v + 2] += D[j++] * q; } }
    const M = this.matrix.makeRotationFromEuler(this.euler); M.premultiply(new T.Matrix4().makeTranslation(PIVOT)).multiply(new T.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z)); const e = M.elements, dt = this.disp.image.data;
    for (let i = 0, v = 0; i < n; i++, v += 3) {
      const x = base[v] + delta[v], y = base[v + 1] + delta[v + 1], z = base[v + 2] + delta[v + 2], w = neck[i], u = 1 - w;
      dt[i * 4] = delta[v]; dt[i * 4 + 1] = delta[v + 1]; dt[i * 4 + 2] = delta[v + 2];
      pos[v] = x * u + w * (e[0] * x + e[4] * y + e[8] * z + e[12]); pos[v + 1] = y * u + w * (e[1] * x + e[5] * y + e[9] * z + e[13]); pos[v + 2] = z * u + w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
    this.disp.needsUpdate = true; nor.fill(0);
    for (const { tri } of this.parts) for (let i = 0; i < tri.length; i += 3) {
      const A = tri[i] * 3, B = tri[i + 1] * 3, C = tri[i + 2] * 3, ax = pos[A], ay = pos[A + 1], az = pos[A + 2], ux = pos[B] - ax, uy = pos[B + 1] - ay, uz = pos[B + 2] - az, vx = pos[C] - ax, vy = pos[C + 1] - ay, vz = pos[C + 2] - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      nor[A] += x; nor[A + 1] += y; nor[A + 2] += z; nor[B] += x; nor[B + 1] += y; nor[B + 2] += z; nor[C] += x; nor[C + 1] += y; nor[C + 2] += z;
    }
    for (let v = 0; v < nor.length; v += 3) { const l = 1 / (Math.hypot(nor[v], nor[v + 1], nor[v + 2]) || 1); nor[v] *= l; nor[v + 1] *= l; nor[v + 2] *= l; }
    for (const { src, G } of this.parts) { const P = G.attributes.position, N = G.attributes.normal, p = P.array, q = N.array; for (let i = 0, j = 0; i < src.length; i++) { const v = src[i] * 3; p[j] = pos[v]; q[j++] = nor[v]; p[j] = pos[v + 1]; q[j++] = nor[v + 1]; p[j] = pos[v + 2]; q[j++] = nor[v + 2]; } P.needsUpdate = N.needsUpdate = true; }
    this.rigid.matrix.copy(M); this.rigid.matrixWorldNeedsUpdate = true;
    const R = new T.Matrix4(); this.eyeball.forEach((b, i) => { R.makeRotationFromEuler(new T.Euler(-this.gaze[1], this.gaze[0] + (i ? -.012 : .012), 0, 'YXZ')); b.userData.rot.value.setFromMatrix4(R); });
  }
}
