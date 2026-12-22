// What happens to a body's surface. Two things, both worked out on the graphics card for every point of the model:
//  - movement: breathing, and cloth that swings and lags behind the man wearing it (faces have real blend shapes, made with the models);
//  - damage: cuts, blood that soaks and runs, plate that is driven in and scratched, shields that splinter, a blade that is no longer clean.
// Wounds are kept in the model's rest pose, so they stay on the same spot of skin or steel however he moves.
import * as THREE from 'three';
import type { Rest } from './rig';

const N = 10, v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export interface Surface { dq: THREE.Matrix4; dqi: THREE.Matrix3; pos: Float32Array; nor: Float32Array }
/** Read a model's points in its rest pose, so that a wound can be put on the nearest real surface. */
export function surfaceOf(mesh: THREE.Mesh, matrix: THREE.Matrix4): Surface {
  const p = mesh.geometry.attributes.position, n = mesh.geometry.attributes.normal, c = p.count, pos = new Float32Array(c * 3), nor = new Float32Array(c * 3), a = v(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < c; i++) { a.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(pos, i * 3); a.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(nor, i * 3); } return { dq: matrix.clone(), dqi: new THREE.Matrix3().setFromMatrix4(matrix).invert(), pos, nor };
}
export function restMatrix(m: THREE.SkinnedMesh) { return new THREE.Matrix4().multiplyMatrices(m.skeleton.bones[0].matrixWorld, m.skeleton.boneInverses[0]).multiply(m.bindMatrix); }

const VERT = `
uniform mat4 dq; uniform mat3 dqi; uniform vec4 wP[${N}]; uniform vec4 wD[${N}]; varying vec3 vR; varying vec3 vRn; varying float vFace; varying float vMade; varying float vSw;
#ifdef PIECE
attribute vec3 aRest, aRestN;
#endif
#ifdef BODY
attribute vec4 color; uniform vec3 sway; uniform float breath, puff, tm;
#endif
vec3 gOff;`, NORMAL = `
vec3 objectNormal=vec3(normal);
#ifdef PIECE
 vR=aRest; vRn=aRestN; gOff=vec3(0.); vFace=step(.5,color.g); vMade=color.b; vSw=color.r;
#else
{ vec3 rp=(dq*vec4(position,1.)).xyz, rn=normalize(mat3(dq)*normal); vR=rp; vRn=rn; gOff=vec3(0.); vFace=0.; vMade=0.; vSw=0.;
#ifdef BODY
 float sw=color.r, fc=step(.5,color.g); vFace=fc; vMade=color.b; vSw=color.r;
 gOff+=sway*sw*(.82+.18*sin(rp.x*10.+tm*1.7)); vec2 rd=normalize(rp.xz+vec2(1e-4)); gOff.xz+=rd*sw*(puff+.010*sin(tm*3.3+rp.x*17.+rp.z*11.+rp.y*7.)); rn=normalize(rn+vec3(sin(rp.x*22.+tm*2.+rp.y*6.),0.,cos(rp.z*20.-tm*1.6))*sw*.16);
 if(sw<.01){ vec2 lx=rp.xz-vec2(sign(rp.x)*.089,0.); float lg=smoothstep(.57,.66,rp.y)*(1.-smoothstep(.90,.98,rp.y))*(1.-smoothstep(.19,.24,abs(rp.x))); gOff.xz-=lx*.42*lg; }
 float th=smoothstep(1.12,1.30,rp.y)*(1.-smoothstep(1.44,1.54,rp.y))*(1.-smoothstep(.20,.27,abs(rp.x))); gOff+=vec3(rp.x*.05,.004,rp.z*.10)*th*breath; gOff.y+=.009*breath*smoothstep(1.36,1.48,rp.y);
#endif
 for(int i=0;i<${N};i++){ float dp=wD[i].w; if(dp<=0.) continue; vec3 d=rp-wP[i].xyz; float al=clamp(dot(d,wD[i].xyz),-wP[i].w,wP[i].w); d-=wD[i].xyz*al; float R=.055+dp*1.4, l=length(d); if(l<R){ float k=1.-l/R; k=k*k*(3.-2.*k); gOff-=rn*dp*k; rn=normalize(rn-d/max(l,1e-4)*(dp/R)*1.35*k*(1.-k)*4.); } }
 objectNormal=normalize(dqi*rn); }
#endif
`;
/** Where a body can be parted, in its rest pose with the arms held out: the neck, either arm, either leg, the waist. cutAt: right arm, left arm, legs, waist. */
const PARTS = `
uniform int iLost, iKeep; uniform vec4 cutAt;
float wob(vec3 p){ return .006*sin(p.x*71.+p.z*53.)+.005*sin(p.y*83.+p.z*37.+1.3)+.004*sin(p.x*131.-p.y*97.); }
float toCut(vec3 p,int b){ float w=wob(p); if(b==1) return p.y+p.z*.25-1.518+w; if(b==2) return -p.x-cutAt.x+w; if(b==4) return p.x-cutAt.y+w; if(b==32) return p.y-cutAt.w+w; return cutAt.z-p.y+w; }
bool limb(vec3 p,float sw,int b){ if(b==1) return abs(p.x)<.2&&p.y>1.40; if(b==2) return p.x<-.16&&p.y>1.18; if(b==4) return p.x>.16&&p.y>1.18; if(b==32) return true; return sw<.01&&p.y<.64&&p.z>-.21&&abs(p.x)<.21&&(b==8?p.x>0.:p.x<0.); }
bool off(vec3 p,float sw,int b){ return limb(p,sw,b)&&toCut(p,b)>0.; }
bool unseen(vec3 p,float sw){ if(iLost==0&&iKeep==0) return false; if(iKeep==0||iKeep==32){ for(int b=1;b<64;b*=2) if((iLost&b)!=0&&b!=iKeep&&off(p,sw,b)) return true; return iKeep==32&&!off(p,sw,32); } return !off(p,sw,iKeep); }
float rim(vec3 p,float sw){ float d=9.; if(iKeep!=0) return abs(toCut(p,iKeep)); for(int b=1;b<64;b*=2) if((iLost&b)!=0&&limb(p,sw,b)) d=min(d,abs(toCut(p,b))); return d; }
`, FRAG = `
uniform vec4 wP[${N}]; uniform vec4 wD[${N}]; uniform vec4 wK[${N}]; uniform sampler2D nt; uniform float bladeBlood; varying vec3 vR; varying vec3 vRn; varying float vFace; varying float vMade; varying float vSw; float gFine=0.; uniform float soak, half2;
#ifdef BODY
${PARTS}
float ring(vec2 p){ vec2 c=vec2(fract(p.x+.5*mod(floor(p.y),2.))-.5,fract(p.y)-.5); c.y*=.86; return (1.-smoothstep(.07,.17,abs(length(c)-.36)))*(.72+.56*c.x); }
vec3 bumped(vec3 N,float h){ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); return normalize(abs(det)*N-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)); }
#endif`, MADE = `
#ifdef BODY
{ vec3 an=abs(vRn); vec2 q=an.y>.72?vR.xz:an.x>an.z*1.15?vR.zy:vR.xy; float isMail=smoothstep(.13,.20,vMade)*(1.-smoothstep(.40,.60,vMade)), isCloth=smoothstep(.03,.06,vMade)*(1.-smoothstep(.11,.15,vMade)), isSteel=smoothstep(.75,.95,vMade);
 if(isMail>.01){ vec2 p=q/vec2(.0125,.0102); float px=max(fwidth(q.x),fwidth(q.y))/.0102, near=clamp(1.35-px*2.1,0.,1.), a=max(ring(p),ring(p+vec2(.5,.5))*.8); a=mix(.52,a,near); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.022,.021,.020),vec3(.40,.41,.43),a)*(.70+.6*texture2D(nt,q*3.1).g),isMail); metalnessFactor=mix(metalnessFactor,.25+.70*a,isMail); roughnessFactor=mix(roughnessFactor,.62-.26*a,isMail); gFine+=a*.0011*isMail*near; }
 if(isCloth>.01){ vec3 w=texture2D(nt,q*vec2(11.,8.)).rgb, w2=texture2D(nt,q.yx*vec2(31.,27.)).rgb; float t=w.r*.6+w2.g*.4; diffuseColor.rgb*=mix(1.,.74+.52*t,isCloth); gFine+=(w.r*.0016+w2.g*.0009)*isCloth; }
 if(isSteel>.01){ vec3 w=texture2D(nt,q*vec2(5.,3.6)).rgb, w2=texture2D(nt,q*vec2(3.,41.)).rgb; roughnessFactor=clamp(roughnessFactor+isSteel*((w.r-.5)*.34+(w2.g-.5)*.16),.14,.8); diffuseColor.rgb*=mix(1.,.78+.40*w.g,isSteel); } }
#endif
`, HURT = `
{ vec4 n1=texture2D(nt,vec2(vR.x+vR.z*.7,vR.y)*1.9), n2=texture2D(nt,vec2(vR.x-vR.z,vR.y)*6.1); float metal=step(.45,metalnessFactor), Bl=0., Cu=0., Rm=0., Sc=0.;
 for(int i=0;i<${N};i++){ if(wK[i].w<=0.) continue; vec3 d=vR-wP[i].xyz; float ld=length(d); if(ld>.42) continue; float L=wP[i].w, al=dot(d,wD[i].xyz), q=length(d-wD[i].xyz*clamp(al,-L,L)); float tp=1.-.8*smoothstep(.25,1.,abs(al)/(L+.004)); float wd=(.0030+.0075*wK[i].y)*tp*(.55+1.1*n2.g); Cu=max(Cu,wK[i].y*(1.-smoothstep(wd*.55,wd,q))); Rm=max(Rm,wK[i].y*(1.-smoothstep(wd,wd*2.4+.002,q)));
  vec3 b=d; b.y*=b.y<0.?.40:1.15; float rb=wK[i].x*(.060+.85*L)*(.50+1.05*n1.r); Bl=max(Bl,(1.-smoothstep(rb*.55,rb+.001,length(b)))*step(.02,wK[i].x)); float run=smoothstep(.62,.70,texture2D(nt,vec2((vR.x+vR.z)*9.+wK[i].w,.31)).g)*step(d.y,0.)*(1.-smoothstep(.0,.05+L*.5,abs(d.x)+abs(d.z)*.5))*(1.-smoothstep(.10,.34*wK[i].x+.001,-d.y)); Bl=max(Bl,run*.9); Bl=max(Bl,smoothstep(.70,.76,n2.b*.65+n1.g*.35)*(1.-smoothstep(.04,.05+.17*wK[i].x,ld))*step(.05,wK[i].x));
  vec3 cr=normalize(cross(wD[i].xyz,vRn)+1e-4); float s=dot(d,cr); float ln=1.-smoothstep(.10,.24,abs(fract(s*62.+wK[i].w*3.)-.5)); Sc=max(Sc,wK[i].z*ln*(1.-smoothstep(.014,.030,abs(s)))*(1.-smoothstep(L*.7,L*1.5+.02,abs(al)+(n2.r-.5)*.08))); }
#ifdef WOOD
 vec3 pale=mix(vec3(.50,.36,.21),vec3(.72,.56,.36),n2.g); diffuseColor.rgb=mix(diffuseColor.rgb,pale,clamp(Rm*1.1,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.06,.035),Cu*.85); roughnessFactor=mix(roughnessFactor,.95,Rm); metalnessFactor*=1.-Rm;
#else
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.81,.82),Sc*metal*.85); roughnessFactor=mix(roughnessFactor,.22,Sc*metal); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86),clamp(Rm-Cu,0.,1.)*metal*.8); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.030,.020),clamp(Rm-Cu,0.,1.)*(1.-metal)*.8);
 vec3 bc=mix(vec3(.17,.004,.004),vec3(.40,.016,.012),n2.r*n1.a*1.5); float k=Bl*mix(.96,.80,metal); diffuseColor.rgb=mix(diffuseColor.rgb,bc,k); metalnessFactor*=1.-k*.92; roughnessFactor=mix(roughnessFactor,.30+.25*n1.g,k); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.30,.012,.010),vec3(.03,.012,.010),metal*.5),Cu); metalnessFactor*=1.-Cu; roughnessFactor=mix(roughnessFactor,.26,Cu);
#endif
#ifdef BLADE
 float bb=smoothstep(.22,.42,vR.y)*bladeBlood*smoothstep(.62-.42*bladeBlood,.74-.30*bladeBlood,n1.r*.6+n2.g*.4); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.006,.005),bb); metalnessFactor*=1.-bb*.9; roughnessFactor=mix(roughnessFactor,.34,bb);
#endif
}`;
/** Where he has been cut through: what is inside shows, and cloth and steel near the edge are soaked. Blood of others spatters whoever stands close. */
const FLESH = `
#ifdef BODY
{ vec2 q=abs(vRn.y)>.7?vR.xz:abs(vRn.x)>abs(vRn.z)?vR.zy:vR.xy; vec4 a=texture2D(nt,q*2.3), c=texture2D(nt,q*9.);
 if(soak>.001){ float k=smoothstep(1.02-soak*.62,1.10-soak*.62,a.r*.62+c.g*.42+(vR.y>1.2?.06:0.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.008,.007)*(.5+c.r),k*.92); metalnessFactor*=1.-k*.9; roughnessFactor=mix(roughnessFactor,.28,k); }
 if(iLost!=0||iKeep!=0){ float d=rim(vR,vSw); float w=(1.-smoothstep(.0,.035+.11*a.r,d))*.95; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.006,.006)*(.45+c.r),w); metalnessFactor*=1.-w; roughnessFactor=mix(roughnessFactor,.22,w); if(!gl_FrontFacing&&d<.17){ diffuseColor.rgb=mix(vec3(.30,.018,.016),vec3(.12,.004,.005),c.g)*(1.1-d*4.); metalnessFactor=0.; roughnessFactor=.3; } } }
#endif
`, GONE = `
#ifdef BODY
if(unseen(vR,vSw)) discard;
#endif
#ifdef WOOD
if(half2!=0.){ float j=vR.x+vR.y*.30+(texture2D(nt,vec2(vR.y*1.7,.37)).r-.5)*.16; if(j*half2<0.) discard; }
#endif
`;
export const BIT: Record<string, number> = { head: 1, armR: 2, armL: 4, legL: 8, legR: 16, waist: 32 };
interface U { [k: string]: { value: any } }
export class Hide {
  u: U; private n = 0; private grow: number[] = new Array(N).fill(0); mats: THREE.MeshStandardMaterial[] = [];
  constructor(public surfs: Surface[], noise: THREE.Texture, kind: 'BODY' | 'WOOD' | 'BLADE') {
    const arr = () => Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 0)); this.u = { wP: { value: arr() }, wD: { value: arr() }, wK: { value: arr() }, nt: { value: noise }, sway: { value: v() }, breath: { value: 0 }, puff: { value: 0 }, tm: { value: Math.random() * 50 }, bladeBlood: { value: 0 }, iLost: { value: 0 }, cutAt: { value: new THREE.Vector4(0.3, 0.3, 0.46, 1.09) }, soak: { value: 0 } }; this.kind = kind;
  }
  private kind: string;
  /** Give a material this body's damage. Every fighter needs his own copy of the material. */
  wear(m: THREE.MeshStandardMaterial, part = 0, keep = 0, half = 0) {
    const k = this.kind, own = { dq: { value: this.surfs[part].dq }, dqi: { value: this.surfs[part].dqi }, iKeep: { value: keep }, half2: { value: half } }; m.vertexColors = false; m.defines = { ...(m.defines || {}), [k]: '' }; if (keep) m.defines.PIECE = '';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u, own); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <beginnormal_vertex>', NORMAL).replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifndef PIECE\ntransformed+=dqi*gOff;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + GONE).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + MADE + HURT + FLESH).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef BODY\nif(gFine!=0.) normal=bumped(normal,gFine);\n#endif');
    }; m.customProgramCacheKey = () => 'hide-' + k + (keep ? '-piece' : ''); m.needsUpdate = true; this.mats.push(m); return m;
  }
  /** The same cuts for the shadow. */
  shade(part = 0, keep = 0) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), own = { dq: { value: this.surfs[part].dq }, iKeep: { value: keep } }; if (keep) m.defines = { ...(m.defines || {}), PIECE: '' };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, { iLost: this.u.iLost, cutAt: this.u.cutAt }, own); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color; varying vec4 vP; uniform mat4 dq;\n#ifdef PIECE\nattribute vec3 aRest;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef PIECE\nvP=vec4(aRest,color.r);\n#else\nvP=vec4((dq*vec4(position,1.)).xyz,color.r);\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vP;\n' + PARTS).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(unseen(vP.xyz,vP.w)) discard;'); }; m.customProgramCacheKey = () => 'shade' + (keep ? '-piece' : ''); return m;
  }
  /** The point of the real surface nearest to `p` (in the rest pose) that faces `toward`. */
  nearest(p: THREE.Vector3, toward: THREE.Vector3, o: THREE.Vector3, nOut: THREE.Vector3) { let bd = 1e9, S: Surface | null = null, b = 0; for (const s of this.surfs) { const P = s.pos, Q = s.nor; for (let i = 0; i < P.length; i += 3) { const f = Q[i] * toward.x + Q[i + 1] * toward.y + Q[i + 2] * toward.z; if (f < 0.25) continue; const d = (P[i] - p.x) ** 2 + (P[i + 1] - p.y) ** 2 + (P[i + 2] - p.z) ** 2 - f * 0.002; if (d < bd) { bd = d; b = i; S = s; } } } if (!S) { o.copy(p); nOut.copy(toward); return false; } o.fromArray(S.pos, b); nOut.fromArray(S.nor, b); return true; }
  /** blood 0..1, cut 0..1, scrape 0..1, dent in metres. Old damage is only replaced when there is no room left. */
  mark(at: THREE.Vector3, dir: THREE.Vector3, len: number, dent: number, blood: number, cut: number, scrape: number) { const i = this.n++ % N; this.u.wP.value[i].set(at.x, at.y, at.z, len); this.u.wD.value[i].set(dir.x, dir.y, dir.z, dent); this.u.wK.value[i].set(blood * 0.35, cut, scrape, 0.2 + Math.random()); this.grow[i] = blood; return i; }
  clean() { this.n = 0; for (let i = 0; i < N; i++) { this.u.wP.value[i].set(0, 0, 0, 0); this.u.wD.value[i].set(0, 0, 0, 0); this.u.wK.value[i].set(0, 0, 0, 0); this.grow[i] = 0; } this.u.bladeBlood.value = 0; }
  step(dt: number) { this.u.tm.value += dt; for (let i = 0; i < N; i++) { const k = this.u.wK.value[i]; if (k.x < this.grow[i]) k.x = Math.min(this.grow[i], k.x + dt * 0.16 * this.grow[i]); } }
  get count() { return this.n; }
}
/** From a point in the world to the same point of the body in its rest pose, by way of one bone. */
const M = new THREE.Matrix4(), R = new THREE.Matrix4(); export function toRest(p: THREE.Vector3, bone: THREE.Bone, rest: Rest, name: string, o: THREE.Vector3) { M.copy(bone.matrixWorld).invert(); R.compose(rest.p[name], rest.q[name], new THREE.Vector3(1, 1, 1)); return o.copy(p).applyMatrix4(M).applyMatrix4(R); }

/** A cloak: a small sheet of points held at the shoulders, pulled by its weight, by the wind and by the man inside it. */
export class Cape {
  mesh: THREE.Mesh; private W = 12; private H = 14; private p: THREE.Vector3[] = []; private o: THREE.Vector3[] = []; private g = new THREE.BufferGeometry(); private ready = false; gone = false; private was = v(); private a = v(); private b = v();
  constructor(color: string, sign: string, cross: boolean, private len = 1.02) {
    const W = this.W, H = this.H, ix: number[] = [], uv: number[] = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { this.p.push(v()); this.o.push(v()); uv.push(i / (W - 1), 1 - j / (H - 1)); if (i < W - 1 && j < H - 1) { const k = j * W + i; ix.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); } } this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W * H * 3), 3)); this.g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.g.setIndex(ix);
    const c = document.createElement('canvas'); c.width = 512; c.height = 768; const q = c.getContext('2d')!; q.scale(2, 2); q.fillStyle = color; q.fillRect(0, 0, 256, 384); q.fillStyle = sign; if (cross) { q.fillRect(112, 60, 32, 210); q.fillRect(52, 118, 152, 30); } else { q.save(); q.translate(128, 180); q.rotate(-0.95); q.fillRect(-260, -18, 520, 36); q.restore(); } q.fillRect(0, 366, 256, 8); for (let i = 0; i < 2600; i++) { q.globalAlpha = 0.05; q.fillStyle = Math.random() < 0.6 ? '#000' : '#fff'; q.fillRect(Math.random() * 256, Math.random() * 384, 1 + Math.random() * 2, 4 + Math.random() * 26); } const gr = q.createLinearGradient(0, 250, 0, 384); gr.addColorStop(0, 'rgba(40,28,16,0)'); gr.addColorStop(1, 'rgba(40,28,16,.62)'); q.globalAlpha = 1; q.fillStyle = gr; q.fillRect(0, 0, 256, 384);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.mesh = new THREE.Mesh(this.g, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.7 })); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  /** L and R are the shoulders in the world, `back` points behind him, `body` are balls (centre and radius) the cloth may not pass through. */
  step(dt: number, L: THREE.Vector3, Rr: THREE.Vector3, back: THREE.Vector3, body: [THREE.Vector3, number][], ground: number, wind: number) {
    const { W, H, p, o, a, b } = this, dy = this.len / (H - 1), top = (i: number, out: THREE.Vector3) => { const u = i / (W - 1), k = u * 2 - 1; out.copy(L).lerp(Rr, u).addScaledVector(back, 0.108 + 0.040 * (1 - k * k)); out.y += 0.030 - 0.018 * k * k; return out; };
    if (!this.ready || p[0].distanceTo(L) > 2.5) { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { top(i, p[j * W + i]); p[j * W + i].y -= j * dy; p[j * W + i].addScaledVector(back, j * 0.012); o[j * W + i].copy(p[j * W + i]); } this.ready = true; }
    { // heavy wool goes along with the man: most of his movement is handed to the cloth, more near the shoulders, and only the rest makes it swing
      b.copy(L).add(Rr).multiplyScalar(0.5); a.copy(b).sub(this.was); this.was.copy(b); if (a.length() < 0.6) for (let j = 1; j < H; j++) { const k = 0.97 - 0.22 * j / (H - 1); for (let i = 0; i < W; i++) for (const q of [p[j * W + i], o[j * W + i]]) { q.x += a.x * k; q.y += a.y; q.z += a.z * k; } }
    }
    const n = Math.max(1, Math.min(4, Math.ceil(dt / 0.0085))), h = Math.min(0.05, dt) / n, t = performance.now() / 1000, dx0 = L.distanceTo(Rr) / (W - 1); if (h <= 0) return; for (let s = 0; s < n; s++) {
      for (let k = W; k < p.length; k++) { const q = p[k]; a.copy(q).sub(o[k]).multiplyScalar(0.968); const l = a.length(); if (l > 0.07) a.multiplyScalar(0.07 / l); o[k].copy(q); q.add(a); q.y -= 9.2 * h * h; const g = wind * (0.6 + 0.4 * Math.sin(t * 2.3 + q.x * 2.1 + q.y * 3)); q.x += g * 0.9 * h * h; q.z += g * 0.35 * h * h; }
      for (let i = 0; i < W; i++) top(i, p[i]);
      for (let it = 0; it < 4; it++) {
        const link = (i: number, j: number, r: number) => { const A = p[i], B = p[j]; b.copy(B).sub(A); const d = b.length() || 1e-5, f = (d - r) / d; if (i < W && j < W) return; if (i < W) B.addScaledVector(b, -f); else { A.addScaledVector(b, f * 0.5); B.addScaledVector(b, -f * 0.5); } };
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, wide = dx0 * (1 + j * 0.075 * 9 / (H - 1) + 0.10 * Math.min(1, j / 4)); if (j < H - 1) link(k, k + W, dy); if (i < W - 1) link(k, k + 1, wide); if (j < H - 2 && it === 0) link(k, k + 2 * W, dy * 2); }
        for (let k = W; k < p.length; k++) { const q = p[k]; for (const [c, r] of body) { b.copy(q).sub(c); const d = b.length(); if (d < r) q.addScaledVector(b, (r - d) / (d || 1)); } const j = Math.floor(k / W), roof = p[k % W].y - j * dy * 0.42; if (q.y > roof) { q.y = roof; o[k].y = Math.min(o[k].y, q.y + 0.004); } if (q.y < ground + 0.03) { q.y = ground + 0.03; o[k].lerp(q, 0.4); } }
      }
    }
    const P = this.g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.length; k++) P.setXYZ(k, p[k].x, p[k].y, p[k].z); P.needsUpdate = true; this.g.computeVertexNormals();
  }
}
