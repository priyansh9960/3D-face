// GLSL shared by skin, cloth, frames, sky and ground
import * as T from 'three';
export const DEBUG = { value: 0 };
const bytes = new Uint8Array(65536); let seed = 12345; for (let i = 0; i < 65536; i++) { seed = Math.imul(seed, 1103515245) + 12345 >>> 0; bytes[i] = seed >>> 16 & 255; }
const tab = new T.DataTexture(bytes, 256, 256, T.RedFormat); tab.wrapS = tab.wrapT = T.RepeatWrapping; tab.minFilter = tab.magFilter = T.LinearFilter; tab.needsUpdate = true;
/** The same noise read from a small table: one look-up instead of four hashes. */
export const TABLE = { value: tab };
export const NOISE = `
float hh2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh2(i),hh2(i+vec2(1,0)),f.x),mix(hh2(i+vec2(0,1)),hh2(i+vec2(1,1)),f.x),f.y);}
float fbm2(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float cell2(vec2 p){vec2 i=floor(p),f=fract(p);float d=1.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y);vec2 o=vec2(hh2(i+g),hh2(i+g+57.1));d=min(d,length(g+o-f));}return d;}
`;
export const NOISE_T = 'uniform sampler2D uTab;' + NOISE.replace(/float vn2\(vec2 p\)\{.*\}\n/, 'float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(uTab,(i+f+.5)/256.).r;}\n');
export const BUMP = `
vec3 reliefNormal(vec3 pos,vec3 n,vec2 dh){vec3 sx=dFdx(pos),sy=dFdy(pos),r1=cross(sy,n),r2=cross(n,sx);float d=dot(sx,r1);vec3 g=sign(d)*(dh.x*r1+dh.y*r2);return normalize(abs(d)*n-g);}`;
// what the maps look like on their own (View, Maps)
export const MAPS = `if(uDebug>.5){ outgoingLight=uDebug<1.5?diffuseColor.rgb:uDebug<2.5?pow(normal*.5+.5,vec3(2.2)):uDebug<3.5?vec3(pow(roughnessFactor,2.2)):vec3(pow(dbgAo,2.2)); }`;
