// What happens to a body's surface. Two things, both worked out on the graphics card for every point of the model:
//  - movement: breathing, and cloth that swings and lags behind the man wearing it (faces have real blend shapes, made with the models);
//  - damage: cuts, blood that soaks and runs, plate that is driven in and scratched, shields that splinter, a blade that is no longer clean.
// Wounds are kept in the model's rest pose, so they stay on the same spot of skin or steel however he moves.
import * as THREE from 'three';
import type { Rest } from './rig';

/** Wood that has been hacked: straight cuts take pieces off a shield (chop), and in the end it bursts into boards. The breaks run ragged, and splinter along the grain. */
const SPLIT = `
uniform vec4 chop[4]; uniform int iPiece; uniform vec4 board; float gEdge=9.;
float edgeOf(vec2 p,int i){ vec2 n=chop[i].xy; float al=dot(p,vec2(-n.y,n.x)), sp=abs(fract(p.x*31.+float(i)*.3)-.5)*2.; return dot(p,n)-chop[i].z+(texture2D(nt,vec2(al*2.3+float(i)*.37,.21)).r-.5)*.085+(texture2D(nt,vec2(al*13.,.63)).g-.5)*.030+(sp*sp-.4)*.030*abs(n.y); }
bool splitOff(vec2 p){ for(int i=0;i<4;i++){ if(chop[i].w<.5) continue; if(iPiece>=0&&i>iPiece) continue; float e=edgeOf(p,i); if(i==iPiece){ if(e<0.) return true; gEdge=min(gEdge,e); } else { if(e>0.) return true; gEdge=min(gEdge,-e); } }
 if(board.y>board.x){ float u=p.x+(texture2D(nt,vec2(.41,p.y*1.7)).r-.5)*.075+(texture2D(nt,vec2(.17,p.y*11.)).g-.5)*.016, sp=abs(fract(p.x*27.)-.5)*2., w=p.y+(texture2D(nt,vec2(p.x*2.9,.83)).r-.5)*.11+(sp*sp-.4)*.055; if(u<board.x||u>board.y||w<board.z||w>board.w) return true; gEdge=min(gEdge,min(min(u-board.x,board.y-u),min(w-board.z,board.w-w))); } return false; }
`;
const N = 10, v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export interface Surface { dq: THREE.Matrix4; dqi: THREE.Matrix3; pos: Float32Array; nor: Float32Array }
/** Read a model's points in its rest pose, so that a wound can be put on the nearest real surface. */
export function surfaceOf(mesh: THREE.Mesh, matrix: THREE.Matrix4): Surface {
  const p = mesh.geometry.attributes.position, n = mesh.geometry.attributes.normal, c = p.count, pos = new Float32Array(c * 3), nor = new Float32Array(c * 3), a = v(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < c; i++) { a.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(pos, i * 3); a.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(nor, i * 3); } return { dq: matrix.clone(), dqi: new THREE.Matrix3().setFromMatrix4(matrix).invert(), pos, nor };
}
export function restMatrix(m: THREE.SkinnedMesh) { return new THREE.Matrix4().multiplyMatrices(m.skeleton.bones[0].matrixWorld, m.skeleton.boneInverses[0]).multiply(m.bindMatrix); }

/** How a man is built: bulk.x puts weight on him (or takes it off), bulk.y makes arms and shoulders thicker. */
const BULK = `float tr=smoothstep(.93,1.06,rp.y)*(1.-smoothstep(1.36,1.46,rp.y))*(1.-smoothstep(.17,.25,abs(rp.x))), be=smoothstep(.95,1.08,rp.y)*(1.-smoothstep(1.13,1.32,rp.y)), ar=smoothstep(.20,.31,abs(rp.x))*(1.-smoothstep(.60,.71,abs(rp.x)))*step(1.2,rp.y), le=smoothstep(.16,.36,rp.y)*(1.-smoothstep(.80,.96,rp.y))*(1.-step(.24,abs(rp.x))); BK+=vec3(rp.x*(bulk.x*.55+bulk.y*.30),0.,(rp.z+.015)*bulk.x*.6+max(0.,rp.z)*be*bulk.x*1.5)*tr; BK.yz+=(rp.yz-vec2(1.441,-.067))*bulk.y*ar; if(color.r<.01) BK.xz+=(rp.xz-vec2(sign(rp.x)*.089,0.))*bulk.y*.55*le;`;
const VERT = `
uniform mat4 dq; uniform mat3 dqi; uniform vec4 wP[${N}]; uniform vec4 wD[${N}]; varying vec3 vR; varying vec3 vRn; varying float vFace; varying float vMade; varying float vSw;
#ifdef PIECE
attribute vec3 aRest, aRestN;
#endif
#ifdef BODY
attribute vec4 color; uniform vec3 sway; uniform float breath, puff, tm; uniform vec2 bulk;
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
 if(fc<.5){ vec3 BK=vec3(0.); ${BULK} gOff+=BK; }
 float th=smoothstep(1.12,1.30,rp.y)*(1.-smoothstep(1.44,1.54,rp.y))*(1.-smoothstep(.20,.27,abs(rp.x))); gOff+=vec3(rp.x*.05,.004,rp.z*.10)*th*breath; gOff.y+=.009*breath*smoothstep(1.36,1.48,rp.y);
#endif
 for(int i=0;i<${N};i++){ float dp=wD[i].w; if(dp<=0.) continue; vec3 d=rp-wP[i].xyz; float al=clamp(dot(d,wD[i].xyz),-wP[i].w,wP[i].w); d-=wD[i].xyz*al; float R=.055+dp*1.4, l=length(d); if(l<R){ float k=1.-l/R; k=k*k*(3.-2.*k); gOff-=rn*dp*k; rn=normalize(rn-d/max(l,1e-4)*(dp/R)*1.35*k*(1.-k)*4.); } }
 objectNormal=normalize(dqi*rn); }
#endif
`;
/** Where a body can be parted, in its rest pose with the arms held out: the neck, either arm, either leg, the waist. cutAt: right arm, left arm, right leg, waist. cutB: neck, slope of the waist cut, left leg. cutTo: for a loose piece, where an earlier cut had already taken the rest: arm, leg, head. */
const PARTS = `
uniform int iLost, iKeep; uniform vec4 cutAt, cutB, cutTo;
uniform vec4 slit[6]; uniform vec4 hole[5];
float wob(vec3 p){ return .006*sin(p.x*71.+p.z*53.)+.005*sin(p.y*83.+p.z*37.+1.3)+.004*sin(p.x*131.-p.y*97.); }
float toCut(vec3 p,int b){ float w=wob(p); if(b==1) return p.y+p.z*.25-cutB.x+w; if(b==2) return -p.x-cutAt.x+w; if(b==4) return p.x-cutAt.y+w; if(b==32) return p.y+clamp(p.x,-.19,.19)*cutB.y-cutAt.w+w; return (b==8?cutB.z:cutAt.z)-p.y+w; }
float toFar(vec3 p,int b){ float w=wob(p); if(b==1) return cutTo.z-p.y-p.z*.25+w; if(b==2||b==4) return cutTo.x-abs(p.x)+w; if(b==8||b==16) return p.y-cutTo.y+w; return 9.; }
/** How far inside a tear of the skirt this point is: above nought there is no cloth. */
float torn(vec3 p,float sw){ if(sw<.012) return -1.; float t=-1., a=atan(p.x,p.z), R=length(p.xz), n=.0055*sin(p.y*140.+a*31.)+.004*sin(p.y*331.+a*57.); for(int i=0;i<6;i++){ if(slit[i].z<=0.) continue; float da=abs(mod(a-slit[i].x+.35*(slit[i].y-p.y)*slit[i].w+9.4247780,6.2831853)-3.1415927)*R; float up=clamp((slit[i].y-p.y)/.34,0.,1.25); up=up*up*(1.6-.5*up); t=max(t,p.y<slit[i].y?slit[i].z*up+n*min(1.,up*3.)-da:-1.); } for(int i=0;i<5;i++){ if(hole[i].w<=0.) continue; vec3 d=p-hole[i].xyz; float an=atan(d.y,d.x+d.z); t=max(t,hole[i].w*(.72+.22*sin(an*3.+p.y*9.)+.16*sin(an*7.+1.7))+n-length(d)); } return t; }
bool limb(vec3 p,float sw,int b){ if(b==1) return abs(p.x)<.2&&p.y>1.40; if(b==2) return p.x<-.16&&p.y>1.18; if(b==4) return p.x>.16&&p.y>1.18; if(b==32) return true; return sw<.01&&p.y<.64&&p.z>-.21&&abs(p.x)<.21&&(b==8?p.x>0.:p.x<0.); }
bool off(vec3 p,float sw,int b){ return limb(p,sw,b)&&toCut(p,b)>0.; }
bool unseen(vec3 p,float sw){ if(torn(p,sw)>0.) return true; if(iLost==0&&iKeep==0) return false; if(iKeep==0||iKeep==32){ for(int b=1;b<64;b*=2) if((iLost&b)!=0&&b!=iKeep&&off(p,sw,b)) return true; return iKeep==32&&!off(p,sw,32); } return !off(p,sw,iKeep)||toFar(p,iKeep)<0.; }
float rim(vec3 p,float sw){ float d=9.; if(iKeep!=0) return min(abs(toCut(p,iKeep)),abs(toFar(p,iKeep))); for(int b=1;b<64;b*=2) if((iLost&b)!=0&&limb(p,sw,b)) d=min(d,abs(toCut(p,b))); return d; }
`, FRAG = `
uniform vec4 wP[${N}]; uniform vec4 wD[${N}]; uniform vec4 wK[${N}]; uniform sampler2D nt; uniform float bladeBlood; varying vec3 vR; varying vec3 vRn; varying float vFace; varying float vMade; varying float vSw; float gFine=0., gMail=0.; uniform float soak;
#ifdef WOOD
${SPLIT}
#endif
#ifdef BODY
${PARTS}
uniform float dye;
float ring(vec2 p){ float row=mod(floor(p.y),2.); vec2 c=vec2(fract(p.x+.5*row)-.5,fract(p.y)-.5); c.y*=.80; float l=1.-row*2.; return (1.-smoothstep(.06,.15,abs(length(c)-.37)))*(.70+.62*c.x*l+.30*c.y); }
vec3 bumped(vec3 N,float h){ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); vec3 q=abs(det)*N-sign(det)*(dFdx(h)*r1+dFdy(h)*r2); float l=dot(q,q); return l>1e-24?q/sqrt(l):N; }
#endif`, MADE = `
#ifdef BODY
{ vec3 an=abs(vRn); vec2 q=an.y>.72?vR.xz:an.x>an.z*1.15?vR.zy:vR.xy; float isMail=smoothstep(.13,.20,vMade)*(1.-smoothstep(.40,.60,vMade)), isCloth=smoothstep(.03,.06,vMade)*(1.-smoothstep(.11,.15,vMade)), isSteel=smoothstep(.75,.95,vMade);
 if(isMail>.01){ vec2 p=q/vec2(.0098,.0072); float px=max(fwidth(q.x),fwidth(q.y))/.0072, near=clamp(1.35-px*2.1,0.,1.), a=max(ring(p),ring(p+vec2(.5,.5))*.8), mid=clamp(1.5-px*.75,0.,1.); a=mix(.40+.16*mid*sin(q.y/.0072*3.14159),a,near); gMail=isMail; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.045,.043,.041),vec3(.37,.375,.385),a)*(.74+.22*texture2D(nt,q*3.1).g+.30*texture2D(nt,q*.9).r)*mix(.60,1.,near),isMail); metalnessFactor=mix(metalnessFactor,mix(.72,.25+.70*a,near),isMail); roughnessFactor=mix(roughnessFactor,mix(.50,.62-.26*a,near),isMail); gFine+=a*.0008*isMail*near; }
 if(isCloth>.01){ vec3 w=texture2D(nt,q*vec2(11.,8.)).rgb, w2=texture2D(nt,q.yx*vec2(31.,27.)).rgb; float t=w.r*.6+w2.g*.4; diffuseColor.rgb*=mix(1.,.74+.52*t,isCloth); gFine+=(w.r*.0016+w2.g*.0009)*isCloth; }
 if(dye>.001){ vec3 c=diffuseColor.rgb; float bl=smoothstep(1.10,1.45,c.b/max(c.r,.004))*smoothstep(.012,.03,c.b), w=smoothstep(0.,.16,dye*1.75-(1.72-vR.y)+(texture2D(nt,vR.xy*2.1).r-.5)*.22); diffuseColor.rgb=mix(c,vec3(c.b*1.75+.035,c.g*.16,c.r*.22),bl*w); }
 if(isSteel>.01){ vec3 w=texture2D(nt,q*vec2(5.,3.6)).rgb, w2=texture2D(nt,q*vec2(3.,41.)).rgb; roughnessFactor=clamp(roughnessFactor+isSteel*((w.r-.5)*.34+(w2.g-.5)*.16),.14,.8); diffuseColor.rgb*=mix(1.,.78+.40*w.g,isSteel); } }
#endif
`, HURT = `
{ vec4 n1=texture2D(nt,vec2(vR.x+vR.z*.7,vR.y)*1.9), n2=texture2D(nt,vec2(vR.x-vR.z,vR.y)*6.1); float metal=step(.45,metalnessFactor), Bl=0., Cu=0., Rm=0., Sc=0., Tr=0., Ed=0., clo=0.;
#ifdef BODY
 clo=smoothstep(.03,.06,vMade)*(1.-smoothstep(.11,.15,vMade));
#endif

 for(int i=0;i<${N};i++){ if(wK[i].w<=0.) continue; vec3 d=vR-wP[i].xyz; float ld=length(d); if(ld>.42) continue; float L=wP[i].w, al=dot(d,wD[i].xyz), q=length(d-wD[i].xyz*clamp(al,-L,L)); float tp=1.-.8*smoothstep(.25,1.,abs(al)/(L+.004)); float wd=(.0030+.0075*wK[i].y)*tp*(.55+1.1*n2.g); Cu=max(Cu,wK[i].y*(1.-smoothstep(wd*.55,wd,q))); Rm=max(Rm,wK[i].y*(1.-smoothstep(wd,wd*2.4+.002,q))); if(clo>.01){ float gp=(.006+.024*wK[i].y*wK[i].y)*(1.-.9*smoothstep(.1,1.1,abs(al)/(L*1.25+.004)))+(n2.r-.5)*.014+(n1.g-.5)*.010, q2=length(d-wD[i].xyz*clamp(al,-L*1.25,L*1.25)); Tr=max(Tr,step(.15,wK[i].y)*(1.-smoothstep(gp-.0022,gp,q2))); Ed=max(Ed,step(.15,wK[i].y)*(1.-smoothstep(gp,gp+.0075,q2))); }
  vec3 b=d; b.y*=b.y<0.?.40:1.15; float rb=wK[i].x*(.060+.85*L)*(.50+1.05*n1.r); Bl=max(Bl,(1.-smoothstep(rb*.55,rb+.001,length(b)))*step(.02,wK[i].x)); float run=smoothstep(.62,.70,texture2D(nt,vec2((vR.x+vR.z)*9.+wK[i].w,.31)).g)*step(d.y,0.)*(1.-smoothstep(.0,.05+L*.5,abs(d.x)+abs(d.z)*.5))*(1.-smoothstep(.10,.34*wK[i].x+.001,-d.y)); Bl=max(Bl,run*.9); Bl=max(Bl,smoothstep(.70,.76,n2.b*.65+n1.g*.35)*(1.-smoothstep(.04,.05+.17*wK[i].x,ld))*step(.05,wK[i].x));
  vec3 cr=normalize(cross(wD[i].xyz,vRn)+1e-4); float s=dot(d,cr); float ln=1.-smoothstep(.10,.24,abs(fract(s*62.+wK[i].w*3.)-.5)); Sc=max(Sc,wK[i].z*ln*(1.-smoothstep(.014,.030,abs(s)))*(1.-smoothstep(L*.7,L*1.5+.02,abs(al)+(n2.r-.5)*.08))); }
#ifdef BODY
 if(clo>.01){ Ed=clamp(Ed-Tr,0.,1.); float th=step(.42,texture2D(nt,vec2(vR.x-vR.z,vR.y)*27.).r); vec3 shirt=vec3(.40,.35,.27)*(.55+.7*texture2D(nt,vR.xy*31.+vR.z*17.).g); diffuseColor.rgb=mix(diffuseColor.rgb,shirt*.62,Tr*clo); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+vec3(.10,.09,.075),Ed*clo*th*.85); gFine-=Tr*clo*.0045; gFine+=Ed*clo*.0022; float hem=torn(vR,vSw); if(hem>-.013&&hem<=0.) diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.6+vec3(.09,.08,.065),(.35+.65*th)*(1.+hem/.013)); Cu*=1.-.35*Tr*clo; }
#endif
#ifdef WOOD
 vec3 pale=mix(vec3(.50,.36,.21),vec3(.72,.56,.36),n2.g); { float gr=texture2D(nt,vec2(vR.x*21.,vR.y*1.3)).g, fresh=1.-smoothstep(.004,.021,gEdge); if(!gl_FrontFacing) fresh=max(fresh,.9); diffuseColor.rgb=mix(diffuseColor.rgb,pale*(.55+.75*gr),fresh); roughnessFactor=mix(roughnessFactor,.95,fresh); metalnessFactor*=1.-fresh; } diffuseColor.rgb=mix(diffuseColor.rgb,pale,clamp(Rm*1.1,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.06,.035),Cu*.85); roughnessFactor=mix(roughnessFactor,.95,Rm); metalnessFactor*=1.-Rm;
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
if(splitOff(vR.xy)) discard;
#endif
`;
export const BIT: Record<string, number> = { head: 1, armR: 2, armL: 4, legL: 8, legR: 16, waist: 32 };
interface U { [k: string]: { value: any } }
/** Where a loose piece was cut. It keeps its own, so that a later cut on the same limb does not change it. */
export interface Cuts { cutAt: { value: THREE.Vector4 }; cutB: { value: THREE.Vector4 }; cutTo: { value: THREE.Vector4 }; [k: string]: { value: any } }
/** A piece of a shield: the one that cut number `piece` took off (-1: none), or a board between two ragged lines (left, right, low, high). */
export interface Wood { piece: number; board: THREE.Vector4 | null }
export class Hide {
  u: U; private n = 0; private grow: number[] = new Array(N).fill(0); mats: THREE.MeshStandardMaterial[] = [];
  constructor(public surfs: Surface[], noise: THREE.Texture, kind: 'BODY' | 'WOOD' | 'BLADE') {
    const arr = () => Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 0)); this.u = { wP: { value: arr() }, wD: { value: arr() }, wK: { value: arr() }, nt: { value: noise }, sway: { value: v() }, breath: { value: 0 }, puff: { value: 0 }, bulk: { value: new THREE.Vector2() }, tm: { value: Math.random() * 50 }, bladeBlood: { value: 0 }, iLost: { value: 0 }, cutAt: { value: new THREE.Vector4(0.3, 0.3, 0.46, 1.09) }, cutB: { value: new THREE.Vector4(1.518, 0, 0.46, 0) }, cutTo: { value: new THREE.Vector4(9, -9, 9, 0) }, slit: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, hole: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) }, soak: { value: 0 }, dye: { value: 0 }, chop: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 9, 0)) } }; this.kind = kind;
  }
  private kind: string; /** For each part of him, what goes over the plain surface (skin, on his face). */ over: ((m: THREE.MeshStandardMaterial) => void)[] = [];
  /** The cuts a shield has taken so far. */
  hewn(chips: number[][]) { const c = this.u.chop.value as THREE.Vector4[]; for (let i = 0; i < 4; i++) { const q = chips[i]; c[i].set(q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 9, q ? 1 : 0); } }
  /** Give a material this body's damage. Every fighter needs his own copy of the material. */
  wear(m: THREE.MeshStandardMaterial, part = 0, keep = 0, wood: Wood | null = null, cut: Cuts | null = null) {
    const k = this.kind, own = { dq: { value: this.surfs[part].dq }, dqi: { value: this.surfs[part].dqi }, iKeep: { value: keep }, iPiece: { value: wood ? wood.piece : -1 }, board: { value: wood?.board || new THREE.Vector4() }, ...(cut || {}) }; m.vertexColors = false; m.defines = { ...(m.defines || {}), [k]: '' }; if (keep) m.defines.PIECE = '';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u, own); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <beginnormal_vertex>', NORMAL).replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifndef PIECE\ntransformed+=dqi*gOff;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + GONE).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + MADE + HURT + FLESH).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef BODY\nif(gMail>0.) normal=normalize(mix(normal,nonPerturbedNormal,gMail*.82));\nif(gFine!=0.) normal=bumped(normal,gFine);\n#endif');
    }; m.customProgramCacheKey = () => 'hide-' + k + (keep ? '-piece' : ''); m.needsUpdate = true; this.over[part]?.(m); this.mats.push(m); return m;
  }
  /** The shadow of a hacked shield, or of a piece of it. */
  woodShade(part = 0, wood: Wood | null = null) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), own = { dq: { value: this.surfs[part].dq }, iPiece: { value: wood ? wood.piece : -1 }, board: { value: wood?.board || new THREE.Vector4() } }; m.onBeforeCompile = s => { Object.assign(s.uniforms, { chop: this.u.chop, nt: this.u.nt }, own); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; uniform mat4 dq;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=(dq*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; uniform sampler2D nt;' + SPLIT).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(splitOff(vR.xy)) discard;'); }; m.customProgramCacheKey = () => 'wood-shade'; return m; }
  /** The same cuts for the shadow. */
  shade(part = 0, keep = 0, cut: Cuts | null = null) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), own = { dq: { value: this.surfs[part].dq }, iKeep: { value: keep } }; if (keep) m.defines = { ...(m.defines || {}), PIECE: '' };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, { bulk: this.u.bulk, iLost: this.u.iLost, cutAt: this.u.cutAt, cutB: this.u.cutB, cutTo: this.u.cutTo, slit: this.u.slit, hole: this.u.hole }, own, cut || {}); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color; varying vec4 vP; uniform mat4 dq; uniform vec2 bulk;\n#ifdef PIECE\nattribute vec3 aRest;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef PIECE\nvP=vec4(aRest,color.r);\n#else\nvP=vec4((dq*vec4(position,1.)).xyz,color.r); if(color.g<.5){ vec3 rp=vP.xyz, BK=vec3(0.); ' + BULK + ' transformed+=inverse(mat3(dq))*BK; }\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vP;\n' + PARTS).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(unseen(vP.xyz,vP.w)) discard;'); }; m.customProgramCacheKey = () => 'shade' + (keep ? '-piece' : ''); return m;
  }
  /** The point of the real surface nearest to `p` (in the rest pose) that faces `toward`. */
  nearest(p: THREE.Vector3, toward: THREE.Vector3, o: THREE.Vector3, nOut: THREE.Vector3) { let bd = 1e9, S: Surface | null = null, b = 0; for (const s of this.surfs) { const P = s.pos, Q = s.nor; for (let i = 0; i < P.length; i += 3) { const f = Q[i] * toward.x + Q[i + 1] * toward.y + Q[i + 2] * toward.z; if (f < 0.25) continue; const d = (P[i] - p.x) ** 2 + (P[i + 1] - p.y) ** 2 + (P[i + 2] - p.z) ** 2 - f * 0.002; if (d < bd) { bd = d; b = i; S = s; } } } if (!S) { o.copy(p); nOut.copy(toward); return false; } o.fromArray(S.pos, b); nOut.fromArray(S.nor, b); return true; }
  /** blood 0..1, cut 0..1, scrape 0..1, dent in metres. Old damage is only replaced when there is no room left. */
  mark(at: THREE.Vector3, dir: THREE.Vector3, len: number, dent: number, blood: number, cut: number, scrape: number) { const i = this.n++ % N; this.u.wP.value[i].set(at.x, at.y, at.z, len); this.u.wD.value[i].set(dir.x, dir.y, dir.z, dent); this.u.wK.value[i].set(blood * 0.35, cut, scrape, 0.2 + Math.random()); this.grow[i] = blood; return i; }
  private s = 0; private h = 0;
  /** Rip the skirt from the hem up to `top`, at this angle round him. `w`: half as wide as it gapes at the hem. */
  slit(angle: number, top: number, w: number, lean = 0) { this.u.slit.value[this.s++ % 6].set(angle, top, w, lean); } get slits() { return this.s; }
  hole(at: THREE.Vector3, r: number) { this.u.hole.value[this.h++ % 5].set(at.x, at.y, at.z, r); }
  clean() { this.s = this.h = 0; for (const q of [...this.u.slit.value, ...this.u.hole.value]) q.set(0, 0, 0, 0); this.n = 0; for (let i = 0; i < N; i++) { this.u.wP.value[i].set(0, 0, 0, 0); this.u.wD.value[i].set(0, 0, 0, 0); this.u.wK.value[i].set(0, 0, 0, 0); this.grow[i] = 0; } this.u.bladeBlood.value = 0; }
  step(dt: number) { this.u.tm.value += dt; for (let i = 0; i < N; i++) { const k = this.u.wK.value[i]; if (k.x < this.grow[i]) k.x = Math.min(this.grow[i], k.x + dt * 0.16 * this.grow[i]); } }
  get count() { return this.n; }
}
/** From a point in the world to the same point of the body in its rest pose, by way of one bone. */
const M = new THREE.Matrix4(), R = new THREE.Matrix4(); export function toRest(p: THREE.Vector3, bone: THREE.Bone, rest: Rest, name: string, o: THREE.Vector3) { M.copy(bone.matrixWorld).invert(); R.compose(rest.p[name], rest.q[name], new THREE.Vector3(1, 1, 1)); return o.copy(p).applyMatrix4(M).applyMatrix4(R); }

/** A cloak: a sheet of points held at the shoulders, pulled by its weight, by the wind and by the man inside it. A blade can part it:
 *  the threads along the cut are doubled, and whatever no longer hangs from the shoulders falls. */
export class Cape {
  mesh: THREE.Mesh; private W = 12; private H = 14; private p: THREE.Vector3[] = []; private o: THREE.Vector3[] = []; private col: number[] = []; private row: number[] = []; private free: boolean[] = []; private quads: { i: number; j: number; v: [number, number, number, number] }[] = []; private links: { a: number; b: number; r: number; k: 0 | 1 | 2; j: number }[] = []; private g = new THREE.BufferGeometry(); private ready = false; gone = false; tears = 0; private was = v(); private yaw = 0; private a = v(); private b = v(); private CAP = 12 * 14 + 200;
  constructor(color: string, sign: string, cross: boolean, private len = 1.02, /** Woven cloth: its picture (hem up, ragged where it is clear) and its relief. Without it the cape is painted. */ cloth?: { pic: CanvasImageSource; relief: THREE.Texture }) {
    const W = this.W, H = this.H, uv = new Float32Array(this.CAP * 2); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { this.add(i, j); uv[(j * W + i) * 2] = i / (W - 1); uv[(j * W + i) * 2 + 1] = 1 - j / (H - 1); if (i < W - 1 && j < H - 1) { const k = j * W + i; this.quads.push({ i, j, v: [k, k + 1, k + W, k + W + 1] }); } } this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.CAP * 3), 3)); this.g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.weave();
    const c = document.createElement('canvas'); c.width = cloth ? 1024 : 512; c.height = cloth ? 1024 : 768; const q = c.getContext('2d')!; if (cloth) { q.translate(0, 1024); q.scale(1, -1); q.drawImage(cloth.pic, 0, 0, 1024, 1024); q.setTransform(4, 0, 0, 1024 / 384, 0, 0); } else { q.scale(2, 2); q.fillStyle = color; q.fillRect(0, 0, 256, 384); q.fillStyle = sign; if (cross) { q.fillRect(112, 60, 32, 210); q.fillRect(52, 118, 152, 30); } else { q.save(); q.translate(128, 180); q.rotate(-0.95); q.fillRect(-260, -18, 520, 36); q.restore(); } q.fillRect(0, 366, 256, 8); for (let i = 0; i < 2600; i++) { q.globalAlpha = 0.05; q.fillStyle = Math.random() < 0.6 ? '#000' : '#fff'; q.fillRect(Math.random() * 256, Math.random() * 384, 1 + Math.random() * 2, 4 + Math.random() * 26); } const gr = q.createLinearGradient(0, 250, 0, 384); gr.addColorStop(0, 'rgba(40,28,16,0)'); gr.addColorStop(1, 'rgba(40,28,16,.62)'); q.globalAlpha = 1; q.fillStyle = gr; q.fillRect(0, 0, 256, 384); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.paint = q; this.tex = t; this.mesh = new THREE.Mesh(this.g, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.7, ...(cloth ? { alphaTest: 0.5, normalMap: cloth.relief, normalScale: new THREE.Vector2(1, -1) } : {}) })); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  } private paint: CanvasRenderingContext2D; private tex: THREE.CanvasTexture;
  private add(i: number, j: number) { this.p.push(v()); this.o.push(v()); this.col.push(i); this.row.push(j); this.free.push(false); return this.p.length - 1; }
  /** Work out again which threads hold which, and what still hangs from the shoulders. */
  private weave() {
    const dy = this.len / (this.H - 1), seen = new Set<string>(), L: typeof this.links = (this.links = []), put = (a: number, b: number, r: number, k: 0 | 1 | 2, j: number) => { const s = a < b ? a + '_' + b : b + '_' + a; if (!seen.has(s)) { seen.add(s); L.push({ a, b, r, k, j }); } }, below = new Map<number, number[]>(); const ix: number[] = [];
    for (const { j, v: [a, b, c, d] } of this.quads) { put(a, b, 0, 1, j); put(c, d, 0, 1, j + 1); put(a, c, dy, 0, j); put(b, d, dy, 0, j); for (const [x, y] of [[a, c], [b, d]]) below.set(x, [...(below.get(x) || []), y]); ix.push(a, c, b, b, c, d); } for (const [x, l] of below) for (const y of l) for (const z of below.get(y) || []) put(x, z, dy * 2, 2, 0); this.g.setIndex(ix);
    const next = new Map<number, number[]>(); for (const l of L) { next.set(l.a, [...(next.get(l.a) || []), l.b]); next.set(l.b, [...(next.get(l.b) || []), l.a]); } const held = new Uint8Array(this.p.length), q: number[] = []; for (let i = 0; i < this.W; i++) { held[i] = 1; q.push(i); } while (q.length) for (const n of next.get(q.pop()!) || []) if (!held[n]) { held[n] = 1; q.push(n); } for (let k = 0; k < this.p.length; k++) this.free[k] = !held[k];
  }
  /** Cut the cloth from (i0,j0) to (i1,j1), counted in threads: across from his left, down from the shoulders. */
  tear(i0: number, j0: number, i1: number, j1: number) {
    const W = this.W, H = this.H, c = (t: number, m: number) => Math.max(0, Math.min(m, Math.round(t))); let i = c(i0, W - 1), j = Math.max(1, c(j0, H - 1)); const I = c(i1, W - 1), J = Math.max(1, c(j1, H - 1)), path: [number, number][] = [[i, j]], dx = I - i, dy = J - j; let guard = 0; while ((i !== I || j !== J) && guard++ < 60) { const ex = Math.abs(I - i) / Math.max(1, Math.abs(dx)), ey = Math.abs(J - j) / Math.max(1, Math.abs(dy)); if (i !== I && (ex >= ey || j === J)) i += Math.sign(dx); else j += Math.sign(dy); path.push([i, j]); } if (path.length < 2) return 0;
    // the cells on one side of the line get threads of their own; the two ends stay joined unless they lie on the edge of the cloth
    const nx = -dy, ny = dx, edge = ([x, y]: [number, number]) => x === 0 || x === W - 1 || y === H - 1; let n = 0; path.forEach((q, k) => { if ((k === 0 || k === path.length - 1) && !edge(q)) return; if (this.p.length >= this.CAP) return; const [x, y] = q, A = path[Math.max(0, k - 1)], B = path[Math.min(path.length - 1, k + 1)], lx = B[0] - A[0], ly = B[1] - A[1], twins = new Map<number, number>(); for (const Q of this.quads) { if (Math.abs(Q.i + 0.5 - x) > 0.6 || Math.abs(Q.j + 0.5 - y) > 0.6) continue; const ux = Q.i + 0.5 - x, uy = Q.j + 0.5 - y; let s = -ly * ux + lx * uy; if (Math.abs(s) < 1e-3) s = nx * ux + ny * uy; if (s <= 0) continue; const w = (Q.i === x ? 0 : 1) + (Q.j === y ? 0 : 2), id = Q.v[w]; let t = twins.get(id); if (t === undefined) { t = this.add(x, y); this.p[t].copy(this.p[id]); this.o[t].copy(this.o[id]); const U = this.g.attributes.uv as THREE.BufferAttribute; U.setXY(t, U.getX(id), U.getY(id)); U.needsUpdate = true; twins.set(id, t); n++; } Q.v[w] = t; } });
    if (n) { this.weave(); this.tears++; const q = this.paint; q.globalAlpha = 0.8; q.strokeStyle = 'rgba(226,210,180,.7)'; q.lineWidth = 2.2; q.beginPath(); path.forEach(([x, y], k) => { const X = x / (W - 1) * 256, Y = y / (H - 1) * 384; if (k) q.lineTo(X, Y); else q.moveTo(X, Y); }); q.stroke(); q.globalAlpha = 1; this.tex.needsUpdate = true; } return n;
  }
  /** Blood on it, at the same place. */
  stain(i: number, j: number, r: number) { const q = this.paint, X = i / (this.W - 1) * 256, Y = j / (this.H - 1) * 384; q.fillStyle = 'rgba(70,5,5,.75)'; for (let k = 0; k < 9; k++) { const a = Math.random() * 6.3, d = Math.random() * r * 16; q.beginPath(); q.ellipse(X + Math.cos(a) * d, Y + Math.sin(a) * d, r * (3 + Math.random() * 8), r * (4 + Math.random() * 12), 0, 0, 6.3); q.fill(); } this.tex.needsUpdate = true; }
  /** L and R are the shoulders in the world, `back` points behind him, `body` are balls (centre and radius) the cloth may not pass through. */
  step(dt: number, L: THREE.Vector3, Rr: THREE.Vector3, back: THREE.Vector3, body: [THREE.Vector3, number][], ground: number, wind: number, /** How the ground rises, for a man lying on a slope. */ gx = 0, gz = 0) {
    const { W, H, p, o, a, b, col, row, free } = this, dy = this.len / (H - 1), top = (i: number, out: THREE.Vector3) => { const u = i / (W - 1), k = u * 2 - 1; out.copy(L).lerp(Rr, u).addScaledVector(back, 0.108 + 0.040 * (1 - k * k)); out.y += 0.030 - 0.018 * k * k; return out; };
    if (!this.ready || p[0].distanceTo(L) > 2.5) { for (let k = 0; k < p.length; k++) { top(col[k], p[k]); p[k].y -= row[k] * dy; p[k].addScaledVector(back, row[k] * 0.012); o[k].copy(p[k]); } this.ready = true; }
    { // heavy wool goes along with the man: most of his movement is handed to the cloth, more near the shoulders, and only the rest makes it swing
      b.copy(L).add(Rr).multiplyScalar(0.5); a.copy(b).sub(this.was); this.was.copy(b); if (a.length() < 0.6) for (let k = W; k < p.length; k++) { if (free[k] || !row[k]) continue; const f = (0.97 - 0.22 * row[k] / (H - 1)) * (this.tears ? 0.93 : 1); for (let i = 0; i < 2; i++) { const q = i ? o[k] : p[k]; q.x += a.x * f; q.y += a.y; q.z += a.z * f; } }
    }
    { // and it turns with him, or a quick turn would wrap it round his front
      const yaw = Math.atan2(back.x, back.z), da = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)); this.yaw = yaw; if (Math.abs(da) > 0.002 && Math.abs(da) < 1.2) { b.copy(L).add(Rr).multiplyScalar(0.5); for (let k = W; k < p.length; k++) { if (free[k] || !row[k]) continue; const t = da * (0.94 - 0.24 * row[k] / (H - 1)), c = Math.cos(t), s = Math.sin(t); for (let i = 0; i < 2; i++) { const q = i ? o[k] : p[k], x = q.x - b.x, z = q.z - b.z; q.x = b.x + x * c + z * s; q.z = b.z + z * c - x * s; } } }
    }
    const n = Math.max(1, Math.min(4, Math.ceil(dt / 0.0085))), h = Math.min(0.05, dt) / n, t = performance.now() / 1000, dx0 = L.distanceTo(Rr) / (W - 1); if (h <= 0) return; for (let s = 0; s < n; s++) {
      for (let k = W; k < p.length; k++) { const q = p[k]; a.copy(q).sub(o[k]).multiplyScalar(free[k] ? 0.955 : 0.968); const l = a.length(); if (l > 0.07) a.multiplyScalar(0.07 / l); o[k].copy(q); q.add(a); q.y -= (free[k] ? 6.5 : 9.2) * h * h; const g = wind * (0.6 + 0.4 * Math.sin(t * 2.3 + q.x * 2.1 + q.y * 3)); q.x += g * 0.9 * h * h; q.z += g * 0.35 * h * h; }
      for (let i = 0; i < W; i++) top(i, p[i]);
      for (let it = 0; it < 4; it++) {
        for (let li = 0; li < this.links.length; li++) { const l = this.links[li]; if (l.k === 2 && it) continue; const A = p[l.a], B = p[l.b], pa = l.a < W, pb = l.b < W; if (pa && pb) continue; const r = l.k === 1 ? dx0 * (1 + l.j * 0.075 * 9 / (H - 1) + 0.10 * Math.min(1, l.j / 4)) : l.r; b.copy(B).sub(A); const d = b.length() || 1e-5, f = (d - r) / d; if (pa) B.addScaledVector(b, -f); else if (pb) A.addScaledVector(b, f); else { A.addScaledVector(b, f * 0.5); B.addScaledVector(b, -f * 0.5); } }
        for (let k = W; k < p.length; k++) { const q = p[k]; for (let bi = 0; bi < body.length; bi++) { const c = body[bi][0], r = body[bi][1]; b.copy(q).sub(c); const d = b.length(); if (d < r) q.addScaledVector(b, (r - d) / (d || 1)); } if (!free[k]) { const roof = p[col[k]].y - row[k] * dy * 0.42; if (q.y > roof) { q.y = roof; o[k].y = Math.min(o[k].y, q.y + 0.004); } } const low = ground + gx * q.x + gz * q.z + 0.03; if (q.y < low) { q.y = low; o[k].lerp(q, free[k] ? 0.7 : 0.4); } }
      }
    }
    const P = this.g.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.length; k++) P.setXYZ(k, p[k].x, p[k].y, p[k].z); P.needsUpdate = true; this.g.computeVertexNormals();
  }
}
