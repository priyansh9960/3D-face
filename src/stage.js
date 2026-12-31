import * as T from 'three';
export const LIGHTS = {
  studio: { key: [34, 24, 0xfff1e2, 3.1], fill: [-52, 6, 0xbfd6e4, .75], rimL: [-148, 24, 0xcfe6ff, 2.4], rimR: [142, 30, 0xffe2c4, 2.0], env: .62 },
  golden: { key: [-38, 14, 0xffbd6b, 3.7], fill: [46, 4, 0x8fa2c8, .55], rimL: [-140, 26, 0xffa850, 2.2], rimR: [140, 20, 0x7f9bd8, 1.5], env: .42 },
  soft: { key: [18, 30, 0xffffff, 1.7], fill: [-40, 10, 0xffffff, 1.0], rimL: [-150, 20, 0xffffff, 1.0], rimR: [150, 20, 0xffffff, 1.0], env: 1.05 },
  night: { key: [58, 12, 0x86a8ff, 2.3], fill: [-60, 4, 0xff6a8a, 1.3], rimL: [-140, 20, 0xff4f86, 3.0], rimR: [140, 24, 0x4f8dff, 3.2], env: .20 },
  drama: { key: [74, 26, 0xffeedd, 4.3], fill: [-60, 0, 0x90a8b8, .12], rimL: [-140, 26, 0xdfeaff, 1.8], rimR: [150, 20, 0xffffff, .3], env: .14 } };
export const BACK = { teal: ['#3f6066', '#12242a'], slate: ['#4b5158', '#15181c'], sand: ['#b79f83', '#5a4736'], dusk: ['#4c5a8c', '#171a33'], forest: ['#48593a', '#121a10'], white: ['#f4f4f2', '#c9cccd'] };
// Shadows that are sharp where things touch and wider the further the blocker is away
const S0 = T.ShaderChunk.shadowmap_pars_fragment, a0 = S0.indexOf('shadow = (\n'), a1 = S0.indexOf(') * 0.2;', a0); if (a0 < 0 || a1 < 0) throw new Error('shadow hook missing');
T.ShaderChunk.shadowmap_pars_fragment = S0.slice(0, a0) + `float near=0.,far=0.; for(int i=0;i<4;i++){ vec2 o=vogelDiskSample(i,4,phi)*radius*2.2; near+=1.-texture(shadowMap,vec3(shadowCoord.xy+o,shadowCoord.z-.010)); far+=1.-texture(shadowMap,vec3(shadowCoord.xy+o,shadowCoord.z-.050)); }
  radius*=.35+near*.22+far*.36; shadow=0.; for(int i=0;i<9;i++) shadow+=texture(shadowMap,vec3(shadowCoord.xy+vogelDiskSample(i,9,phi)*radius,shadowCoord.z)); shadow/=9.;` + S0.slice(a1 + 8);
export class Stage {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); r.toneMapping = T.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1, 5, 1400); this.light = {};
    for (const k of ['key', 'fill', 'rimL', 'rimR']) { const l = this.light[k] = new T.DirectionalLight(); l.target.position.set(0, 0, 2); this.scene.add(l, l.target); }
    const K = this.light.key; K.castShadow = true; K.shadow.mapSize.set(2048, 2048); Object.assign(K.shadow.camera, { left: -25, right: 25, top: 22, bottom: -28, near: 10, far: 140 }); K.shadow.bias = -.0006; K.shadow.normalBias = .16; K.shadow.radius = 3.2;
    this.bu = { a: { value: new T.Color() }, b: { value: new T.Color() }, asp: { value: 1 } };
    const bg = this.bg = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: this.bu, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: `varying vec2 u;uniform vec3 a,b;uniform float asp;void main(){vec2 p=(u-vec2(.5,.56))*vec2(asp,1.);float d=length(p);float g=exp(-d*d*3.1);vec3 c=mix(b*mix(.72,1.05,u.y),a,g);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\ngl_FragColor.rgb*=1.12;}` })); bg.renderOrder = -10; bg.frustumCulled = false; this.scene.add(bg);
  }
  aim(k, az, el) { const l = this.light[k], a = az * Math.PI / 180, e = el * Math.PI / 180; l.position.set(Math.sin(a) * Math.cos(e) * 70, Math.sin(e) * 70, Math.cos(a) * Math.cos(e) * 70 + 2); }
  apply(s) { const L = LIGHTS[s.preset]; for (const k in this.light) { const [az, el, c, i] = L[k]; this.aim(k, k === 'key' ? s.az : az, k === 'key' ? s.el : el); const l = this.light[k]; l.color.set(c); const w = s.warm / 100; l.color.r *= 1 + .25 * Math.max(0, w); l.color.b *= 1 - .45 * w; l.intensity = i * (k === 'key' ? s.key : k === 'fill' ? s.fill : s.rim) / 100; }
    this.scene.environmentIntensity = L.env * s.env / 100; this.r.toneMappingExposure = 1.08 * 2 ** (s.expo / 50); this.r.shadowMap.needsUpdate = true; }
  back(k) { const [a, b] = BACK[k]; this.bu.a.value.set(a); this.bu.b.value.set(b); }
  size(w, h, dpr) { this.dpr = dpr; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.bu.asp.value = w / h; this.cam.updateProjectionMatrix(); }
}
