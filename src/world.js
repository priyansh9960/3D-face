import * as T from 'three';
import { NOISE } from './noise.js';
export const SKIES = ['studio', 'golden', 'soft', 'night', 'drama'];
/** High dynamic range surroundings, computed rather than photographed: light the head, reflect in eyes and lenses, and can be the backdrop. */
const SKY = NOISE + `
uniform float uKind; uniform vec3 uSun;
float win(vec3 d,vec3 c,vec2 s){vec3 z=normalize(c),x=normalize(cross(vec3(0,1,0),z)),y=cross(z,x);float k=dot(d,z);if(k<.05)return 0.;vec2 q=abs(vec2(dot(d,x),dot(d,y))/k)/s;return (1.-smoothstep(.82,1.08,q.x))*(1.-smoothstep(.82,1.08,q.y));}
vec3 sky(vec3 d){ vec3 c=vec3(0.); float y=d.y, s=max(dot(d,uSun),0.); vec2 cp=d.xz/(abs(y)+.22);
 if(uKind<.5){ c=mix(vec3(.055,.052,.05),vec3(.24,.27,.29),smoothstep(-.6,.9,y)); c+=vec3(1.,.93,.86)*6.5*win(d,uSun+vec3(0,.12,0),vec2(.27,.4)); c+=vec3(.8,.9,1.)*2.2*win(d,vec3(-1.,.25,.45),vec2(.2,.42)); c+=vec3(1)*3.5*win(d,vec3(0,1,.12),vec2(.4,.18)); c+=vec3(.85,.93,1.)*4.*win(d,vec3(-.8,.35,-.9),vec2(.11,.5)); c=c+vec3(1.,.92,.82)*4.*win(d,vec3(.9,.35,-.85),vec2(.11,.5)); }
 else if(uKind<1.5){ float cl=smoothstep(.42,.8,fbm2(cp*1.5+3.)); c=mix(vec3(1.25,.52,.17),vec3(.17,.24,.44),smoothstep(-.02,.55,y)); c=mix(c,mix(vec3(1.5,.62,.30),vec3(.30,.26,.36),smoothstep(0.,.6,y)),cl*.75*smoothstep(-.02,.12,y)); c+=vec3(1.6,.75,.25)*pow(s,7.)*.9+vec3(2.2,1.5,.8)*pow(s,60.)+vec3(42.,26.,12.)*smoothstep(.9965,.9985,s); c=mix(vec3(.10,.065,.045),c,smoothstep(-.10,.0,y)); }
 else if(uKind<2.5){ float cl=fbm2(cp*1.2); c=mix(vec3(.78,.82,.86),vec3(.95,1.02,1.12),smoothstep(0.,.8,y))*(.72+.62*cl)+pow(s,5.)*.7; c=mix(vec3(.24,.25,.24),c,smoothstep(-.12,.03,y)); }
 else if(uKind<3.5){ c=mix(vec3(.075,.03,.10),vec3(.008,.012,.035),smoothstep(-.05,.6,y)); float az=atan(d.x,d.z); vec2 g=vec2(az*14.0056,y*14.),i=vec2(mod(floor(g.x),88.),floor(g.y)),f=fract(g)-.5; float r=hh2(i+3.); vec3 hue=.5+.5*cos(6.283*(hh2(i+9.)+vec3(0.,.33,.67))); hue=mix(hue,vec3(1.,.62,.3),.4); vec2 o=(vec2(hh2(i+1.),hh2(i+2.))-.5)*.4; c+=hue*4.*(.3+r)*step(.45,r)*(1.-smoothstep(.22,.27,length(f-o)))*(1.-smoothstep(.08,.26,abs(y+.04))); c+=vec3(.3,.45,1.)*5.*win(d,uSun,vec2(.12,.42))+vec3(1.,.16,.42)*4.*win(d,vec3(-1.,.1,.3),vec2(.09,.55)); c=c; }
 else { c=mix(vec3(.006),vec3(.035,.04,.048),smoothstep(-.4,.9,y)); c=c+vec3(1.,.95,.88)*9.*win(d,uSun,vec2(.12,.5)); } return c; }`;
const VS = 'varying vec3 vD;void main(){vec4 w=modelMatrix*vec4(position,1.);vD=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;gl_Position.z=gl_Position.w*.999999;}';

export class World {
  constructor(stage) {
    this.stage = stage; const u = this.u = { uKind: { value: 0 }, uSun: { value: new T.Vector3(0, .3, 1) }, uTime: { value: 0 }, uHigh: { value: 1 }, uRough: { value: 1 }, uFlow: { value: 0 }, uTouch: { value: new T.Vector4(0, 0, 0, 0) }, uKey: { value: new T.Color() } };
    // light map scene
    this.envScene = new T.Scene(); this.envScene.add(new T.Mesh(new T.SphereGeometry(50, 48, 32), new T.ShaderMaterial({ side: T.BackSide, uniforms: u, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 vD;${SKY}void main(){gl_FragColor=vec4(sky(normalize(vD)),1.);}` })));
    this.pm = new T.PMREMGenerator(stage.r);
    this.sky = new T.Mesh(new T.SphereGeometry(900, 48, 32), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: u, vertexShader: VS, fragmentShader: `varying vec3 vD;${SKY}void main(){vec3 d=normalize(vD);vec3 c=sky(d);if(uKind<.5||uKind>3.5){c=min(c,vec3(1.3));}gl_FragColor=vec4(min(c,vec3(9.)),1.);\n#include <colorspace_fragment>\n}` })); this.sky.renderOrder = -9; this.sky.frustumCulled = false;
    // ground: rings that get wider outwards, raised by layered noise on the graphics card
    const R = 150, S = 288, p = [], id = []; for (let j = 0; j <= R; j++) { const r = 20 * (820 / 20) ** (j / R); for (let i = 0; i <= S; i++) { const a = i / S * 2 * Math.PI; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); if (i < S && j < R) { const k = j * (S + 1) + i; id.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2); } } }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setIndex(id);
    this.ground = new T.Mesh(G, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: u, vertexShader: NOISE + `
      uniform float uTime,uHigh,uRough,uFlow; uniform vec4 uTouch; varying vec3 vW,vN; varying float vH;
      float land(vec2 p){ float r=length(p); vec2 q=p*.0040+vec2(uTime*.05*uFlow,uTime*.02*uFlow); q+=.55*vec2(vn2(q*1.7+3.),vn2(q*1.7+9.)); float a=1.,h=0.,w=1.; for(int i=0;i<6;i++){ float n=1.-abs(vn2(q)*2.-1.); n*=n; h+=n*a*w; w=clamp(n*1.4,0.,1.); a*=.30+.14*uRough; q=mat2(1.6,1.2,-1.2,1.6)*q+4.1; }
        float far=smoothstep(130.,520.,r); h=h*(8.+88.*far)*uHigh; h+=sin(r*.045-uTime*1.3)*7.*uFlow*smoothstep(60.,200.,r); float d=length(p-uTouch.xy); return h+uTouch.z*exp(-d*d/3200.); }
      void main(){ vec2 p=position.xz; vH=land(p); float e=max(1.5,length(p)*.012); vN=normalize(vec3(vH-land(p+vec2(e,0.)),e,vH-land(p+vec2(0.,e)))); vW=vec3(p.x,-78.+vH,p.y); vec4 mv=viewMatrix*vec4(vW,1.); gl_Position=projectionMatrix*mv; }`, fragmentShader: SKY + `
      varying vec3 vW,vN; varying float vH; uniform vec3 uKey;
      void main(){ float far=length(vW-cameraPosition); float dt=fbm2(vW.xz*.12)*.6+vn2(vW.xz*.55)*.4; float e=.5; vec3 n=normalize(normalize(vN)+vec3(fbm2(vW.xz*.09+e)-fbm2(vW.xz*.09-e),0.,fbm2(vW.zx*.09+e)-fbm2(vW.zx*.09-e))*.9);
        vec3 rock=vec3(.17,.145,.125),grass=vec3(.075,.10,.045),snow=vec3(.42,.45,.50); float st=n.y+(dt-.5)*.35; vec3 a=mix(rock,grass,smoothstep(.62,.84,st)); a=mix(a,snow,smoothstep(50.,68.,vH+dt*22.)*smoothstep(.4,.75,st)); a*=.62+.75*dt;
        vec3 amb=min(sky(vec3(0.,.8,.3)),vec3(1.1))*.55+min(sky(normalize(vec3(n.x,.15,n.z))),vec3(1.1))*.28; vec3 L=normalize(vec3(uSun.x,max(uSun.y,.16),uSun.z)); vec3 c=a*(amb+min(uKey,vec3(2.2))*max(dot(n,L),0.)*.62); vec3 d=normalize(vW-cameraPosition); d.y=max(d.y,.015); vec3 hz=min(sky(d),vec3(1.6)); c=mix(c,hz,1.-exp(-pow(far/980.,1.9)));
        gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })); this.ground.frustumCulled = false;
    this.sky.visible = this.ground.visible = false; stage.scene.add(this.sky, this.ground);
  }
  light(kind) { const k = this.stage.light.key; this.u.uKind.value = SKIES.indexOf(kind); this.u.uSun.value.copy(k.position).sub(k.target.position).normalize(); this.u.uKey.value.copy(k.color).multiplyScalar(k.intensity); clearTimeout(this.t); if (kind !== this.kind) { this.kind = kind; this.bake(); } else this.t = setTimeout(() => this.bake(), 160); }
  bake() { const old = this.rt; this.rt = this.pm.fromScene(this.envScene, .012, .1, 100); this.stage.scene.environment = this.rt.texture; old?.dispose(); }
  show(k) { this.sky.visible = k === 'sky' || k === 'land'; this.ground.visible = k === 'land'; this.stage.bg.visible = !this.sky.visible; }
}

const KIND = { // fall speed, wander, size, colour, brightness, shape, glow
  dust: [-.35, 2.2, .20, 0xffe8c8, .55, 0], snow: [-7, 3.4, .62, 0xffffff, .8, 0], rain: [-88, .6, 1.7, 0xbcd0e0, .30, 1], embers: [6.5, 5, .30, 0xff7a24, 5.5, 0], petals: [-5.5, 5.5, .85, 0xf3a9bd, .75, 2] };
/** Particles carried by a swirling wind; they run into head and shoulders and slide off. */
export class Particles {
  constructor(scene) {
    const N = this.N = 2600; this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.s = new Float32Array(N * 2); for (let i = 0; i < N; i++) { this.s[i * 2] = Math.random(); this.s[i * 2 + 1] = Math.random(); this.birth(i, true); }
    const G = this.G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage)); G.setAttribute('aS', new T.BufferAttribute(this.s, 2)); this.u = { uSize: { value: 1 }, uPxH: { value: 800 }, uCol: { value: new T.Color() }, uShape: { value: 0 }, uTime: { value: 0 }, uLight: { value: new T.Color(1, 1, 1) } };
    this.mesh = new T.Points(G, new T.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute vec2 aS;uniform float uSize,uPxH,uTime;varying float vA,vR;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;float px=uSize*(.45+aS.x)*uPxH/-m.z;gl_PointSize=max(px,1.6);vA=min(1.,px/1.6)*(.45+.55*sin(uTime*(1.+aS.y*2.)+aS.x*40.)*.5+.27)*smoothstep(8.,30.,-m.z);vR=aS.y*6.283+uTime*(aS.x-.5)*3.;}`,
      fragmentShader: `varying float vA,vR;uniform vec3 uCol,uLight;uniform float uShape;void main(){vec2 q=gl_PointCoord*2.-1.;float a;if(uShape<.5)a=exp(-dot(q,q)*4.);else if(uShape<1.5)a=exp(-q.x*q.x*900.)*(1.-q.y*q.y);else{q=mat2(cos(vR),-sin(vR),sin(vR),cos(vR))*q;q.y*=1.5+.9*sin(vR*2.);a=1.-smoothstep(.5,.62,length(q+vec2(.18*q.y*q.y,0.)));}if(a*vA<.01)discard;gl_FragColor=vec4(uCol*uLight,a*vA);\n#include <colorspace_fragment>\n}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; scene.add(this.mesh);
  }
  birth(i, any) { const j = i * 3; this.p[j] = (Math.random() - .5) * 96; this.p[j + 1] = any ? (Math.random() - .5) * 90 : (this.fall > 0 ? -45 : 45); this.p[j + 2] = (Math.random() - .5) * 110; this.v[j] = this.v[j + 1] = this.v[j + 2] = 0; }
  kind(k) { this.k = k; this.mesh.visible = k in KIND; if (!this.mesh.visible) return; const [f, w, z, c, b, s] = KIND[k]; this.fall = f; this.wander = w; this.u.uSize.value = z; this.u.uCol.value.set(c).multiplyScalar(b); this.u.uShape.value = s; this.mesh.material.blending = k === 'embers' || k === 'dust' ? T.AdditiveBlending : T.NormalBlending; for (let i = 0; i < this.N; i++) this.birth(i, true); }
  amount(f) { this.G.setDrawRange(0, Math.round(this.N * f)); this.n = Math.round(this.N * f); }
  step(dt, t, wind, head) {
    if (!this.mesh.visible) return; const { p, v, s, fall, wander } = this, hx = head[12], k = 1 - Math.exp(-dt * 2.6); this.u.uTime.value = t;
    // middle of the head after its rotation
    const cx = head[4] * 5 + head[8] * 1 + hx, cy = head[5] * 5 + head[9] * 1 + head[13], cz = head[6] * 5 + head[10] * 1 + head[14], B = [[cx, cy, cz, 10.2, 12.6, 11.4], [0, -31, -2.5, 21.5, 17, 11.5]];
    for (let i = 0, j = 0; i < this.n; i++, j += 3) {
      const x = p[j], y = p[j + 1], z = p[j + 2], a = x * .062 + t * .31, b = y * .058 - t * .23, c = z * .066 + t * .19, q = .6 + s[i * 2] * .8; // the curl of three sine potentials: a flow that never piles up
      const wx = (Math.cos(b + 1.7) - Math.sin(c * 1.3)) * wander + wind * (1 + .4 * Math.sin(t * .7 + y * .05)), wy = (Math.cos(c + .6) - Math.sin(a * 1.2)) * wander + fall * q, wz = (Math.cos(a + 2.9) - Math.sin(b * 1.1)) * wander;
      v[j] += (wx - v[j]) * k; v[j + 1] += (wy - v[j + 1]) * k; v[j + 2] += (wz - v[j + 2]) * k; p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      for (const e of B) { const dx = (p[j] - e[0]) / e[3], dy = (p[j + 1] - e[1]) / e[4], dz = (p[j + 2] - e[2]) / e[5], d = dx * dx + dy * dy + dz * dz; if (d < 1) { const l = 1 / Math.sqrt(d + 1e-6); p[j] = e[0] + dx * l * e[3]; p[j + 1] = e[1] + dy * l * e[4]; p[j + 2] = e[2] + dz * l * e[5]; const nx = dx * l, ny = dy * l, nz = dz * l, vn = v[j] * nx + v[j + 1] * ny + v[j + 2] * nz; if (vn < 0) { v[j] -= 1.25 * vn * nx; v[j + 1] -= 1.25 * vn * ny; v[j + 2] -= 1.25 * vn * nz; } } }
      if (p[j + 1] < -46 || p[j + 1] > 46) this.birth(i); if (p[j] > 48) p[j] -= 96; else if (p[j] < -48) p[j] += 96; if (Math.abs(p[j + 2]) > 56) p[j + 2] *= -.98;
    } this.G.attributes.position.needsUpdate = true;
  }
}
