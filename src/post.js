import * as T from 'three';
import { NOISE } from './noise.js';
export const LOOKS = { none: { n: 'Neutral' }, cinema: { n: 'Teal & orange', sh: [-.012, .003, .018], hi: [1.05, 1.0, .93], c: 1.06, s: .94 }, film: { n: 'Warm film', sh: [.022, .010, .004], hi: [1.05, 1.0, .88], c: .96, s: .92 }, cold: { n: 'Cold steel', sh: [-.012, .0, .026], hi: [.93, .99, 1.07], c: 1.14, s: .72 }, bleach: { n: 'Silver', sh: [0, 0, 0], hi: [1.02, 1.01, .98], c: 1.32, s: .42 }, noir: { n: 'Black & white', sh: [0, 0, 0], hi: [1, 1, 1], c: 1.22, s: 0 } };
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const POS = 'uniform sampler2D tDepth;uniform vec3 r0,rx,ry,uEye;uniform vec2 uZ;vec3 at(vec2 u){return uEye+(r0+rx*u.x+ry*u.y)/(texture2D(tDepth,u).r*uZ.x+uZ.y);}';
export class Post {
  constructor(stage) {
    this.s = stage; this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad); this.cam = new T.Camera(); this.samples = 4; this.first = true;
    const V = v => ({ value: v }), U = this.U = { tCol: V(null), tDepth: V(null), tAir: V(null), tGlow: V(null), tShadow: V(null), r0: V(new T.Vector3()), rx: V(new T.Vector3()), ry: V(new T.Vector3()), uEye: V(new T.Vector3()), uZ: V(new T.Vector2()), prevPV: V(new T.Matrix4()), headBack: V(new T.Matrix4()), uSM: V(new T.Matrix4()), uCam: V(new T.Vector3()), uSun: V(new T.Vector3()), uSunCol: V(new T.Color()), uPx: V(new T.Vector2()), uTime: V(0), uAo: V(1), uAir: V(0), uBlur: V(.5), uGlow: V(.3), uExpo: V(1), uSh: V(new T.Vector3()), uHi: V(new T.Vector3(1, 1, 1)), uCS: V(new T.Vector2(1, 1)), uGrain: V(.2), uVig: V(.3), uDir: V(new T.Vector2()), uMaps: V(0) };
    const M = f => new T.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: 'varying vec2 u;\n' + f, depthTest: false, depthWrite: false, toneMapped: false });
    // half size: how closed in a place is (a) and the light scattered on the way to it (rgb)
    this.air = M(`precision highp sampler2DShadow;${POS}${NOISE}
      uniform sampler2DShadow tShadow;uniform mat4 uSM;uniform vec3 uCam,uSun,uSunCol;uniform vec2 uPx;uniform float uTime,uAo,uAir;
      void main(){ float z=texture2D(tDepth,u).r; vec3 p=at(u); float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float ao=1.; float dist=length(p-uCam);
        if(uAo>0.&&z<1.&&dist<260.){ vec2 e=uPx*2.; vec3 r=at(u+vec2(e.x,0.)),l=at(u-vec2(e.x,0.)),t=at(u+vec2(0.,e.y)),b=at(u-vec2(0.,e.y)); vec3 dx=length(r-p)<length(l-p)?r-p:p-l, dy=length(t-p)<length(b-p)?t-p:p-b; vec3 n=normalize(cross(dx,dy)); float R=3.2, sr=clamp(R/dist*1.9,.004,.16),o=0.;
          for(int i=0;i<8;i++){ float f=(float(i)+ig)/8., a=(float(i)*2.399963+ig*6.283); vec3 q=at(u+vec2(cos(a)*uPx.x/uPx.y,sin(a))*sr*sqrt(f)*.6)-p; float d=length(q); o+=max(dot(q,n)/(d+.001)-.12,0.)*(1.-smoothstep(R*.6,R*1.6,d)); }
          ao=clamp(1.-o/8.*2.1,0.,1.); }
        vec3 S=vec3(0.); if(uAir>0.){ vec3 d=normalize(p-uCam); float b=dot(-uCam+vec3(0.,-3.,0.),d), c=dot(uCam+vec3(0.,3.,0.),uCam+vec3(0.,3.,0.))-52.*52., h=b*b-c; if(h>0.){ h=sqrt(h); float t0=max(b-h,0.),t1=min(b+h,dist); if(t1>t0){ const int N=22; float dt=(t1-t0)/float(N),s=0.; vec3 side=normalize(cross(vec3(0.,1.,0.),uSun)),up=cross(uSun,side);
          for(int i=0;i<N;i++){ vec3 q=uCam+d*(t0+(float(i)+ig)*dt); vec4 c4=uSM*vec4(q,1.); vec3 k=c4.xyz; float lit=(k.x>0.&&k.x<1.&&k.y>0.&&k.y<1.)?texture(tShadow,vec3(k.xy,k.z-.002)):1.; vec2 w=vec2(dot(q,side),dot(q,up)+2.); float beam=exp(-dot(w,w)/760.)*(.35+.65*smoothstep(.30,.72,vn2(w*.17+3.)*.6+vn2(w*.45+9.)*.4)); float fog=.45+1.1*vn2(q.xy*.07+vec2(uTime*.12,q.z*.05))*vn2(q.zy*.10-uTime*.07+4.)*2.; float edge=1.-smoothstep(30.,52.,length(q+vec3(0.,3.,0.))); s+=lit*beam*fog*edge; }
          float g=.45,mu=dot(d,uSun),ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5); S=uSunCol*s*dt*uAir*.00085*(.55+ph*.6); } } }
        gl_FragColor=vec4(S,ao); }`);
    this.bright = M(`uniform sampler2D tCol;uniform vec2 uPx;void main(){vec3 c=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++)c+=min(texture2D(tCol,u+(vec2(x,y)-.5)*uPx*2.).rgb,vec3(12.));c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.75,2.2,l),1.);}`);
    this.blur = M(`uniform sampler2D tGlow;uniform vec2 uDir;void main(){vec3 c=texture2D(tGlow,u).rgb*.16;float w=.16;for(int i=1;i<8;i++){float k=exp(-float(i*i)/20.)*.16;c+=(texture2D(tGlow,u+uDir*float(i)).rgb+texture2D(tGlow,u-uDir*float(i)).rgb)*k;w+=2.*k;}gl_FragColor=vec4(c/w,1.);}`);
    this.final = M(`${POS}${NOISE}
      uniform sampler2D tCol,tAir,tGlow;uniform mat4 prevPV,headBack;uniform vec2 uPx,uCS;uniform vec3 uSh,uHi;uniform float uTime,uAo,uAir,uBlur,uGlow,uExpo,uGrain,uVig,uMaps;
      vec3 aces(vec3 c){c*=uExpo/.6;c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
      vec4 airAt(vec2 q){vec2 e=uPx*1.7;vec4 s=texture2D(tAir,q)*2.;s+=texture2D(tAir,q+vec2(e.x,e.y))+texture2D(tAir,q+vec2(-e.x,e.y))+texture2D(tAir,q+vec2(e.x,-e.y))+texture2D(tAir,q-e);return s/6.;}
      void main(){ vec3 c=texture2D(tCol,u).rgb; float z=texture2D(tDepth,u).r;
        if(uBlur>0.){ vec3 p=at(u); vec3 q=p; if(z<1.){float w=smoothstep(-13.,-6.,p.y+.35*(p.z-2.))*step(length(p-vec3(0.,4.,1.)),24.); q=mix(p,(headBack*vec4(p,1.)).xyz,w);} vec4 o=prevPV*vec4(q,1.); vec2 v=(u-(o.xy/o.w*.5+.5))*uBlur; float l=length(v/uPx); v*=min(1.,46./max(l,1e-3)); if(l>.75){ float j=hh2(gl_FragCoord.xy)-.5,w=1.; for(int i=0;i<10;i++){ c+=texture2D(tCol,u+v*((float(i)+.5+j)/10.-.5)).rgb; w++; } c/=w; } }
        if(uMaps<.5){ vec4 a=airAt(u); if(uAo>0.){float k=mix(1.,a.a,uAo*(z<1.?1.:0.)); c*=pow(vec3(k),vec3(.82,1.05,1.12));} c=c*(1.-min(.35,uAir*.10))+a.rgb; c+=texture2D(tGlow,u).rgb*uGlow; }
        vec2 v=u-.5; c=uMaps>.5?clamp(c,0.,1.):aces(c*(1.-uVig*smoothstep(.12,.85,dot(v,v)*2.2)*.85));
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
        if(uMaps<.5){ float l=dot(c,vec3(.2126,.7152,.0722)); c+=uSh*(1.-smoothstep(0.,.6,l)); c*=mix(vec3(1.),uHi,smoothstep(.18,.85,l)); c=mix(c,c*c*(3.-2.*c),(uCS.x-1.)*1.6); l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uCS.y);
          float g=hh2(gl_FragCoord.xy+fract(uTime*7.13)*917.)+hh2(gl_FragCoord.yx+fract(uTime*3.71)*613.)-1.; c+=g*uGrain*.085*(1.-.65*l); }
        c+=(hh2(gl_FragCoord.xy+.5)-.5)/255.; gl_FragColor=vec4(clamp(c,0.,1.),1.); }`);
  }
  size(w, h) {
    for (const k of ['main', 'half', 'g1', 'g2']) this[k]?.dispose(); const o = { type: T.HalfFloatType, depthBuffer: false };
    this.main = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: this.samples, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) }); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = T.NearestFilter;
    this.half = new T.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), o); this.g1 = new T.WebGLRenderTarget(Math.ceil(w / 6), Math.ceil(h / 6), o); this.g2 = this.g1.clone(); this.U.uPx.value.set(1 / w, 1 / h);
  }
  look(k, amt, contrast, sat) { const L = LOOKS[k], a = amt / 100, U = this.U; U.uSh.value.set(...(L.sh || [0, 0, 0])).multiplyScalar(a); U.uHi.value.set(...(L.hi || [1, 1, 1])).addScalar(-1).multiplyScalar(a).addScalar(1); U.uCS.value.set(1 + ((L.c ?? 1) - 1) * a + contrast / 200, (1 + ((L.s ?? 1) - 1) * a) * (1 + sat / 100)); }
  pass(m, to) { this.quad.material = m; this.s.r.setRenderTarget(to); this.s.r.render(this.qs, this.cam); }
  render(scene, cam, dt, headM) {
    const r = this.s.r, U = this.U, K = this.s.light.key; r.setRenderTarget(this.main); r.render(scene, cam); const auto = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    const pv = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.first) { this.prev = pv.clone(); this.prevHead = headM.clone(); this.first = false; }
    const P = cam.projectionMatrix.elements, W = cam.matrixWorld.elements, ray = (x, y, o) => { const a = (x + P[8]) / P[0], b = (y + P[9]) / P[5]; return o.set(W[0] * a + W[4] * b - W[8], W[1] * a + W[5] * b - W[9], W[2] * a + W[6] * b - W[10]); };
    ray(-1, -1, U.r0.value); ray(1, -1, U.rx.value).sub(U.r0.value); ray(-1, 1, U.ry.value).sub(U.r0.value); U.uEye.value.setFromMatrixPosition(cam.matrixWorld); U.uZ.value.set((cam.near - cam.far) / (cam.near * cam.far), 1 / cam.near); U.prevPV.value.copy(this.prev); U.headBack.value.copy(this.prevHead).multiply(new T.Matrix4().copy(headM).invert()); U.uCam.value.setFromMatrixPosition(cam.matrixWorld); U.tCol.value = this.main.texture; U.tDepth.value = this.main.depthTexture; U.uTime.value += dt; U.uExpo.value = r.toneMappingExposure;
    U.uSun.value.copy(K.position).sub(K.target.position).normalize(); U.uSunCol.value.copy(K.color).multiplyScalar(K.intensity); U.tShadow.value = K.shadow.map?.depthTexture ?? null; U.uSM.value.copy(K.shadow.matrix); U.uMaps.value = this.maps ? 1 : 0;
    if ((U.uAo.value > 0 || U.uAir.value > 0) && U.tShadow.value) { this.pass(this.air, this.half); U.tAir.value = this.half.texture; } else { U.tAir.value = this.blank ??= (() => { const t = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })(); }
    if (U.uGlow.value > 0) { this.pass(this.bright, this.g1); U.tGlow.value = this.g1.texture; U.uDir.value.set(1 / this.g1.width, 0); this.pass(this.blur, this.g2); U.tGlow.value = this.g2.texture; U.uDir.value.set(0, 1 / this.g1.height); this.pass(this.blur, this.g1); U.tGlow.value = this.g1.texture; }
    this.pass(this.final, null); r.shadowMap.needsUpdate = auto && false; this.prev.copy(pv); this.prevHead.copy(headM);
  }
}
