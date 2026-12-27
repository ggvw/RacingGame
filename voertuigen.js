// The other vehicles: city bike, fat bike, quad, fire engine and kart. All of them are own designs, without brands.
// Each vehicle is one skinned mesh: riders bend, wheels, cranks and handlebars turn on bones, so it costs one draw call.
// Riders and bodywork are sculpted by tools/13_voertuigen.py and stored in voertuigen.json; tubes, wheels and panels are built here.
// Local axes: x = left, y = up, z = forward, metres, origin on the road.
import*as T from'three';
const{PI,sin,cos,abs,min,max,hypot,atan2,sqrt,floor,round}=Math,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,sst=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const M4=(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),V(sx,sy,sz));
const box=(w,h,d)=>new T.BoxGeometry(w,h,d),cyl=(a,b,h,s=12,o=false)=>new T.CylinderGeometry(a,b,h,s,1,o);
export function rbox(w,h,d,r=.02,n=3){const x=w/2-r,y=h/2-r,q=new T.Shape();q.absarc(x,y,r,0,PI/2);q.absarc(-x,y,r,PI/2,PI);q.absarc(-x,-y,r,PI,1.5*PI);q.absarc(x,-y,r,1.5*PI,2*PI);const g=new T.ExtrudeGeometry(q,{depth:max(.001,d-2*r),bevelEnabled:true,bevelSize:r*.9,bevelThickness:r,bevelSegments:n,curveSegments:4});g.translate(0,0,-(d-2*r)/2);return g}

// ---------------------------------------------------------------- sculpted parts
let DATA=null,busy=null;
export function laad(get){return busy??=(async()=>{const d=JSON.parse(await(await get()).text()),b=Uint8Array.from(atob(d.join('')),c=>c.charCodeAt(0)),buf=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(),n=new DataView(buf).getUint32(0,true);
 DATA={...JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))),U:new Uint8Array(buf,4+n),c:{}}})().catch(e=>{busy=null;throw e})}
function deel(k){if(DATA.c[k])return DATA.c[k];const U=DATA.U,[o,n,ni]=DATA.m[k],g=new T.BufferGeometry,p3=new Float32Array(n*3),N=new Int8Array(n*4),C=new Uint8Array(n*4),R=new Uint8Array(n*4),I=new Uint8Array(n*4),G=new Uint8Array(n*4);let p=o;
 for(let c=0;c<3;c++){let a=0;for(let i=0;i<n;i++){const z=U[p+i]|U[p+n+i]<<8;a=((a+((z>>>1)^-(z&1)))<<16)>>16;p3[i*3+c]=a/5000}p+=2*n}
 for(const[A,c]of[[N,0],[N,1],[N,2],[C,0],[C,1],[C,2],[R,0],[R,1],[R,2],[R,3],[I,0],[I,1],[G,0]]){let a=0;for(let i=0;i<n;i++)A[i*4+c]=a=(a+U[p+i])&255;p+=n}
 for(let i=0;i<n;i++){G[i*4+1]=255-G[i*4];C[i*4+3]=255}
 const x=new Uint32Array(ni);let h=0;for(let i=0;i<ni;i++){const v=h-(U[p+i]|U[p+ni+i]<<8);x[i]=v;if(v===h)h++}
 return DATA.c[k]=attrs(g,p3,N,C,R,I,G,x)}
function attrs(g,p,N,C,R,I,G,x){const s=(k,a,n=true)=>g.setAttribute(k,new T.BufferAttribute(a,4,n));g.setAttribute('position',new T.BufferAttribute(p,3));s('normal',N);s('kl',C);s('prm',R);s('skinIndex',I,false);s('skinWeight',G);g.setIndex(new T.BufferAttribute(x,1));return g}
// parts: [geometry, matrix, colour, roughness, metalness, flag, bone], or the name of a sculpted part with the bone it belongs to (riders bring their own)
function bouw(list){const L=list.map(q=>typeof q[0]==='string'?{g:deel(q[0]),b:q[1]}:{g:q[1]?q[0].clone().applyMatrix4(q[1]):q[0],q});let n=0,k=0;for(const{g}of L){n+=g.attributes.position.count;k+=g.index?g.index.count:g.attributes.position.count}
 const p=new Float32Array(n*3),N=new Int8Array(n*4),C=new Uint8Array(n*4),R=new Uint8Array(n*4),I=new Uint8Array(n*4),G=new Uint8Array(n*4),x=new Uint32Array(k);let o=0,j=0;
 for(const{g,q,b}of L){const A=g.attributes,m=A.position.count;p.set(A.position.array,o*3);
  if(!q){N.set(A.normal.array,o*4);C.set(A.kl.array,o*4);R.set(A.prm.array,o*4);G.set(A.skinWeight.array,o*4);I.set(A.skinIndex.array,o*4);if(b!==undefined)for(let i=0;i<m;i++){I[(o+i)*4]=b;G[(o+i)*4]=255;G[(o+i)*4+1]=0}}
  else{const c=q[2]??0xffffff,r=round(clamp(q[3]??.5,0,1)*255),mt=round((q[4]??0)*255),a=A.normal.array;for(let i=0;i<m;i++){const e=(o+i)*4;for(let d=0;d<3;d++)N[e+d]=round(clamp(a[i*3+d],-1,1)*127);C[e]=c>>16;C[e+1]=c>>8&255;C[e+2]=c&255;C[e+3]=255;R[e]=r;R[e+1]=mt;R[e+3]=q[5]??0;I[e]=q[6]??15;G[e]=255}}
  if(g.index)for(const i of g.index.array)x[j++]=i+o;else for(let i=0;i<m;i++)x[j++]=i+o;o+=m}
 return attrs(new T.BufferGeometry,p,N,C,R,I,G,x)}

// ---------------------------------------------------------------- one material for everything
// flags: 0 plain 1 paint 2 glass 4 softshell 5 down jacket 6 denim 7 knit 8 reflective 9 skin 10 jersey 11 rubber 12 head light 13 tail light
//        14/15 blue flash 16 orange 19 hair 20 backpack 21 quad panels 22 helmet 23 number plate 24 hood 25 plain cloth
//        26 crystal 27/28 racing suit, top and legs 29 kart panels 30 fire engine sheet 31 boost jets
const GL0=`varying vec4 vR,vK;varying vec3 vB,vM;uniform sampler2D nzT;uniform vec3 pc,hc,kc;uniform vec4 ta;uniform float brk,glow,oog,bst;uniform vec2 fls;float vrg,vmt,vbh;vec3 vem;
vec3 bmp(vec3 N,float h){vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),r=cross(b,N),t=cross(N,a);float d=dot(a,r);return normalize(abs(d)*N-sign(d)*(dFdx(h)*r+dFdy(h)*t));}
#ifdef WAGEN
uniform sampler2D tK,tH;uniform vec2 tS;
#endif
float ln(float d,float w,float f){return 1.-smoothstep(w,w+f,abs(d));}
`,GL1=`{int F=int(vR.w*255.+.5);if(oog>.5&&(F==20||F==24||F==25||F==22||F==7||F==19||F==2||(F==4||F==5||F==10||F==27)&&vR.z<.985))discard; // from the rider's own eyes: only arms and legs
 vec3 c=pow(vK.rgb,vec3(2.2)),B=vB,N=normalize(vM);vrg=vR.x;vmt=F>=4&&F<=10||F==20||F==25||F==27||F==28?0.:vR.y;vbh=0.;vem=vec3(0.);
 float fw=length(fwidth(B)),nb=texture2D(nzT,B.xy*.13+B.z*.09).r,nf=texture2D(nzT,B.xy*.9+B.z*.37).r,ng=texture2D(nzT,B.zy*4.3+B.x*2.1).r,near=1.-smoothstep(.0008,.005,fw);
 float s=vR.y;bool L=vR.z>.5;
 #ifdef WAGEN
 bool zij=abs(N.x)>abs(N.z);vec2 q0=vec2(B.x,-B.y),q1=vec2(-B.z,-B.y);float fz=N.z>0.?1.:-1.;vec2 sg=zij?vec2(1.):vec2(fz,1.),uw=((zij?q1:q0)*sg+(zij?vec2(3.40,3.05):N.z>0.?vec2(1.22,5.74):vec2(3.69,5.74)))*tS,dx=(zij?dFdx(q1):dFdx(q0))*sg*tS,dy=(zij?dFdy(q1):dFdy(q0))*sg*tS;
 vec4 tk=textureGrad(tK,uw,dx,dy),th=textureGrad(tH,uw,dx,dy);vec2 ut=vec2((B.x>0.?.52-B.z:B.z+3.62)/3.10,(2.845-B.y)/.30);vec2 uq=(vec2(4.94,2.69)+ut*vec2(2.46,.36))*tS,ds=vec2(B.x>0.?-1.:1.,-1.)*vec2(2.46/3.10,.36/.30)*tS;float tt=textureGrad(tK,uq,dFdx(B.zy)*ds,dFdy(B.zy)*ds).r;
 #endif
 vec3 dk=vec3(.011,.0115,.013);
 if(F==0||F==25){c*=.90+.2*nf;vrg=clamp(vrg+(ng-.5)*.16,.03,1.);}
 else if(F==1){c*=pc;vrg+=(nf-.5)*.08;}
 else if(F==4){c*=pc;c*=.86+.28*nf;float h=dot(B.yz-ta.xy,ta.zw),e=h-.375;bool d=e>0.||(vR.z>.97?s>.905:vR.z<.03&&s<.105);if(d)c=mix(c,dk*1.6,.86);{float k=ln(e,.0042,fw);c=mix(c,vec3(.50,.52,.50),k);vrg=mix(vrg,.32,k);}
  if(!L&&N.z>.15&&s>.05){float z=ln(B.x,.0035,fw);c=mix(c,vec3(.012),z);vbh+=ln(B.x,.006,.004)*.002;}vbh+=ng*.0007*near;}
 else if(F==5||F==24){c*=pc;c*=.84+.26*nf;if(F==5){float q=L?s*.557/.058:(s*.664-.08)/.066,g=abs(fract(q)-.5)*2.;float w=fwidth(q)*2.;c*=1.-.55*smoothstep(.93-w,1.-w*.3,g)*(1.-smoothstep(.3,1.,w));if(!L&&N.z>.15){float z=ln(B.x,.004,fw);c=mix(c,vec3(.010),z);}if(L&&s>.93||!L&&s<.085)c*=.45;}vrg=.44+.25*nf;vbh+=nf*.0022*near;}
 else if(F==6){float a=exp(-pow((s-.30)/.17,2.))*max(N.z*.6+N.y*.8,0.)+exp(-pow((s-.53)/.06,2.))*max(N.z,0.)*.8;c*=.66+.62*nb;c=mix(c,vec3(.15,.20,.28),a*.55);float k=abs(N.x)>.6&&N.x*B.x>0.?ln(N.z*.065,.0016,fw):0.;c*=1.-.45*k;vbh+=(texture2D(nzT,vec2(B.x+B.z,B.y)*vec2(7.,3.)).r*.0009+k*.0010)*near;}
 else if(F==7){float a=atan(B.x-hc.x,B.z-hc.z),k=cos(a*52.),f=1.-smoothstep(.002,.009,fw);c*=1.-(.5-.5*k)*.5*f-.15*(1.-f);c*=.8+.4*nf;vbh+=(k*.0014+ng*.0008)*f;}
 else if(F==8){vem=c*.10;vrg=.35;}
 else if(F==9){c*=.93+.14*nf;}
 else if(F==10){c*=pc;{float h=dot(B.yz-ta.xy,ta.zw),ax=abs(B.x);if(vR.z>.97){if(s>.40)c=dk;else if(s>.335)c=vec3(.55);}else if(ax<.205){if(abs(N.x)>.80&&h<.27||h>.452)c=dk;float d=h-.300+ax*.55;if(d>0.&&d<.115&&ax<.165)c=d<.030?vec3(.55):d<.042?c:dk;}}c*=.85+.3*nf;vbh+=ng*.0006*near;}
 else if(F==11){c*=.75+.55*nf;c=mix(c,vec3(.085,.070,.052),smoothstep(.52,.80,nb*.5+ng*.5)*.55);vrg=.90;}
 else if(F==12){vem=vec3(1.,.97,.90)*2.6*glow;c=vec3(.8);vrg=.2;}
 else if(F==13){vem=c*(.35*glow+2.6*brk)+vec3(1.,.02,.012)*(.30*glow+2.4*brk);vrg=.25;}
 else if(F==14){vem=vec3(.03,.16,1.)*(.05+7.*fls.x);c=vec3(.01,.05,.30);vrg=.12;}
 else if(F==15){vem=vec3(.03,.16,1.)*(.05+7.*fls.y);c=vec3(.01,.05,.30);vrg=.12;}
 else if(F==16){vem=c*.12;vrg=.25;}
 else if(F==19){float t=texture2D(nzT,vec2(atan(B.x-hc.x,B.z-hc.z)*2.3,B.y*.8)).r;c*=.45+1.1*t;vbh+=t*.0022*near;vrg=.55;}
 else if(F==20){vec2 q=vec2((vR.z-.5)*.4,(vR.y-.5)*.5);c*=.8+.4*nf;if(N.z<-.2){float z=max(ln(q.y-.150+2.4*q.x*q.x,.0035,fw),ln(q.y-.022,.0032,fw)*step(abs(q.x),.105));c=mix(c,vec3(.008),z);vbh+=z*.0015;if(abs(q.y+.060)<.010&&abs(q.x)<.080){c=vec3(.55,.58,.55);vem=c*.10;vrg=.30;}if(abs(q.x)<.020&&abs(q.y-.062)<.007)c=vec3(.35,.34,.31);}vbh+=(texture2D(nzT,q*16.).r+ng)*.0005*near;}
 else if(F==21){c*=pc;float ax=abs(B.x);float g=B.y>.70?max(ln(ax-.205-.03*(B.z-.6),.0024,fw)*step(.28,B.z)*step(B.z,.86),ln(ax-.222,.0024,fw)*step(B.z,-.44)):0.;
  bool k=ax>.538||B.y<.60&&ax>.18||B.z>.80&&B.y<.700&&ax<.175||B.z<-.93&&B.y<.79;if(k){c=dk*1.5;vrg=.62;vbh+=ng*.0008*near;}
  else{float d=(B.z-.34)*.55+(ax-.02)*.8;if(B.z>.30&&B.z<.80&&ax<.19&&d>.0){float f=fract(d/.085);if(d>.155&&d<.235)c=f<.5?vec3(.62):dk;}if(ax>.14&&B.y<.76&&B.z>-.16&&B.z<.27){float f=(B.z+B.y*.7);if(f>.45&&f<.50)c=vec3(.62);else if(f>.515&&f<.545)c=dk;}}
  c*=1.-.8*g;vbh-=g*.002;vrg+=(nf-.5)*.10;}
 else if(F==22){vec3 q=B-hc;c*=pc;float d=q.y*.82-q.z*.42;if(abs(q.x)>.030){if(d>.020&&d<.050)c=vec3(.66);else if(d>.056&&d<.074)c=dk;else if(d<-.052)c=dk;}else c=mix(vec3(.66),c,step(.018,abs(q.x)));vrg=.20;}
 else if(F==26){float k=.45+.75*pow(abs(N.x),2.)+.5*max(N.y,0.);vem=kc*k*2.4;c=kc*.25;vrg=.08;}
 else if(F==27){vec3 p=c*pc;float h=dot(B.yz-ta.xy,ta.zw),ax=abs(B.x);c=dk*1.4;if(vR.z>.97)c=s<.40?p:s<.445?vec3(.55):c;else{float e=h-.215-ax*.42;if(e>0.)c=p;c=mix(c,vec3(.55),ln(e,.0065,fw));if(N.z>.1&&ax<.03){float z=ln(B.x,.003,fw);c=mix(c,vec3(.01),z);}}c*=.84+.32*nf;vbh+=ng*.0006*near;vrg=.78;}
 else if(F==28){vec3 p=c*pc;c=dk*1.4;float o=vR.z*2.-1.,e=o-.60;if(s>.10){c=e>.10?p:c;c=mix(c,vec3(.55),ln(e-.06,.05,fwidth(o)));}if(s>.46&&s<.60&&N.y>.15)c=dk*.7;c*=.84+.32*nf;vbh+=ng*.0006*near;vrg=.80;}
 else if(F==29){vec3 p=c*pc,w=vec3(.62);c=p;float ax=abs(B.x);if(B.z>.55&&B.y<.27){float f=ax-.190;c=f>0.&&f<.020?w:f>.034&&f<.110?dk:p;if(B.y<.108){c=dk*1.6;vrg=.55;}}
  else if(ax>.42&&B.z<.42){float f=B.z+B.y*.9-.055;c=f>0.&&f<.022?w:f>.036&&f<.110?dk:p;if(B.y<.122){c=dk*1.6;vrg=.55;}}
  else{vec2 q=vec2(B.x,(B.y-.425)/.81);float k=sqrt(abs(q.x))+sqrt(abs(q.y)),e=fwidth(k);if(N.z>0.){c=mix(c,w,1.-smoothstep(.315-e,.315+e,k));float d=length(q)-.112;c=mix(c,w,ln(d,.0035,fw));}}vrg+=(nf-.5)*.08;}
 else if(F==31){vem=vec3(.22,.62,1.)*(.03+7.*bst);c=vec3(.02);}
 else if(F==23){vec2 q=vec2(B.x,B.y-.665);c=vec3(.85,.56,.03);float cx=fract((q.x+.24)*22.);if(abs(q.x)<.075&&abs(q.y)<.022&&cx>.22&&cx<.78)c=mix(c,vec3(.02),step(.42,fract(sin(floor((q.x+.24)*22.)*7.+floor(q.y*90.))*43.)));if(abs(q.y)>.054||abs(q.x)>.092)c=vec3(.02);}

 #ifdef WAGEN
 else if(F==30){float ar=min(length(vec2(B.z-1.95,B.y-.50)),length(vec2(B.z+1.95,B.y-.50)));if(ar<.615&&abs(B.x)>.70&&B.y<1.15)discard;
  c=tk.rgb;vrg=th.g;vmt=th.b>.3&&th.b<.7?.85:0.;vbh=(th.r-.5)*.030;if(zij&&ut.x>0.&&ut.x<1.&&ut.y>0.&&ut.y<1.)c=mix(c,vec3(.80,.81,.80),tt);
  if(th.b>.75){vrg=.035;}else{vrg+=(nf-.5)*.06;c*=.93+.14*nb;}
  if(N.y>.70){c=B.z>.9?vec3(.70,.71,.70)*(.9+.2*nb):vec3(.30,.31,.32)*(.85+.3*nb);vrg=B.z>.9?.35:.5;vmt=B.z>.9?0.:.75;vbh=0.;if(B.z<.9){vec2 g=B.xz*22.;float k=max(ln(abs(fract(g.x+g.y)-.5)-.0,.10,.12)*step(.5,fract(g.x-g.y)),ln(abs(fract(g.x-g.y)-.5),.10,.12)*step(.5,fract(g.x+g.y)));vbh=k*.0022*near;}}
  c*=mix(.70,1.,smoothstep(.45,1.0,B.y));}
 #endif
 float md=smoothstep(.62,.12,B.y)*smoothstep(.35,.75,nb*.6+ng*.4);c=mix(c,vec3(.075,.060,.045),md*(F==2||F==12||F==13?.12:F==6||F==4?.0:.40));vrg=mix(vrg,.9,md*.5);
 diffuseColor.rgb=c;}`;
export function stof(GU,tx){const U={pc:{value:new T.Color(1,0,0)},brk:{value:0},glow:{value:1},oog:{value:0},fls:{value:new T.Vector2},hc:{value:V(0,1.7,-.15)},kc:{value:new T.Color(.05,.07,.10)},bst:{value:0},ta:{value:new T.Vector4(1.03,-.335,.971,.238)}},m=new T.MeshStandardMaterial({color:0xffffff,roughness:.5,metalness:0});m.userData.u=U;if(tx){Object.assign(U,tx);m.defines={...m.defines,WAGEN:1}}
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,GU,U);s.vertexShader='attribute vec4 prm,kl;varying vec4 vR,vK;varying vec3 vB,vM;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvR=prm;vK=kl;vB=position;vM=normal;');
  s.fragmentShader=s.fragmentShader.replace('void main() {',GL0+'void main() {').replace('#include <map_fragment>',GL1).replace('#include <roughnessmap_fragment>','float roughnessFactor=vrg;').replace('#include <metalnessmap_fragment>','float metalnessFactor=vmt;').replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nif(vbh!=0.)normal=bmp(normal,vbh);').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vem;')};m.customProgramCacheKey=()=>tx?'voertuig-w':'voertuig';return m}

// ---------------------------------------------------------------- bones and riders
const _a=V(),_b=V(),_c=V(),_d=V(),_m=new T.Matrix4,_n=new T.Matrix4,_q=new T.Quaternion,_e=new T.Euler,X1=V(1,0,0);
function fr(m,a,b,ref){_b.subVectors(b,a).normalize();_c.copy(ref).addScaledVector(_b,-ref.dot(_b)).normalize();_a.crossVectors(_b,_c);return m.makeBasis(_a,_b,_c).setPosition(a)}
function ik(o,H,G,l1,l2,pole){_a.subVectors(G,H);let L=_a.length();const mx=(l1+l2)*.996;if(L>mx){G.copy(H).addScaledVector(_a,mx/L);L=mx}_a.normalize();const a=(l1*l1-l2*l2+L*L)/(2*L),h=sqrt(max(l1*l1-a*a,0));_b.copy(pole).addScaledVector(_a,-pole.dot(_a)).normalize();return o.copy(H).addScaledVector(_a,a).addScaledVector(_b,h)}
const L_=[.445,.43,.295,.262]; // thigh, shin, upper arm, fore arm
class Rijder{ // bones 0 pelvis 1 chest 2 head | 3 4 5 left arm 6 7 8 right arm | 9 10 11 left leg 12 13 14 right leg
 constructor(j,gx,foot){this.r=[1,-1].map(s=>{const o={};for(const k in j)o[k]=V(j[k][0]*s,j[k][1],j[k][2]);o.gx=V(gx[0]*s,gx[1],gx[2]).normalize();o.fz=V(foot[0]*s,foot[1],foot[2]).normalize();o.fu=V().crossVectors(o.fz,X1).normalize();return o});const r=this.r[0];this.R=r;
  this.rest=[M4(...r.pel),M4(...r.chest),M4(...r.head)];for(const q of this.r){const f=(a,b,z)=>fr(new T.Matrix4,a,b,z);this.rest.push(f(q.sho,q.elb,V().subVectors(q.wri,q.elb)),f(q.elb,q.wri,V().subVectors(q.sho,q.elb)),f(q.wri,q.grip,q.gx))}
  for(const q of this.r){const f=(a,b,z)=>fr(new T.Matrix4,a,b,z);this.rest.push(f(q.hip,q.knee,V().subVectors(q.ank,q.knee)),f(q.knee,q.ank,V().subVectors(q.hip,q.knee)),f(q.ank,V().addVectors(q.ank,q.fu),q.fz))}
  this.t=Array.from({length:12},()=>V())}
 // s: off, lean, side, twist, hy/hp/hr head, wri/grip/gx [left,right], ank/fz/fu [left,right], kp/ep poles
 pose(B,M,s){const R=this.R,[pel,che,nek,hea,k1,k2,h1,h2]=this.t,set=(i,m)=>{B[i].matrix.multiplyMatrices(M,m)};
  const qp=_q.setFromEuler(_e.set(s.lean*.35,s.twist*.3,s.side*.4,'YXZ')).clone(),qc=new T.Quaternion().setFromEuler(_e.set(s.lean,s.twist,s.side,'YXZ')),sub=(o,a,b,q,c)=>o.subVectors(a,b).applyQuaternion(q).add(c);
  pel.addVectors(R.pel,s.off);sub(che,R.chest,R.pel,qp,pel);sub(nek,R.neck,R.chest,qc,che);sub(hea,R.head,R.neck,qc,nek);const one=V(1,1,1);
  set(0,_n.compose(pel,qp,one));set(1,_n.compose(che,qc,one));set(2,_n.compose(hea,_q.setFromEuler(_e.set(s.hp,s.hy,s.hr,'YXZ')),V(1,1,1).multiplyScalar(s.kop??1)));
  for(let i=0;i<2;i++){const r=this.r[i],o=3+i*3,l=9+i*3;sub(h1,r.sho,R.chest,qc,che);h2.copy(s.wri[i]);ik(k1,h1,h2,L_[2],L_[3],s.ep[i]);set(o,fr(_n,h1,k1,_d.subVectors(h2,k1)));set(o+1,fr(_n,k1,h2,_d.subVectors(h1,k1)));set(o+2,fr(_n,h2,_d.copy(s.grip[i]).sub(s.wri[i]).add(h2),s.gx[i]));
   sub(h1,r.hip,R.pel,qp,pel);h2.copy(s.ank[i]);ik(k2,h1,h2,L_[0],L_[1],s.kp[i]);set(l,fr(_n,h1,k2,_d.subVectors(h2,k2)));set(l+1,fr(_n,k2,h2,_d.subVectors(h1,k2)));set(l+2,fr(_n,h2,_d.addVectors(h2,s.fu[i]),s.fz[i]))}}}
const stand=()=>({off:V(),lean:0,side:0,twist:0,hy:0,hp:0,hr:0,kop:1,wri:[V(),V()],grip:[V(),V()],gx:[V(),V()],ank:[V(),V()],fz:[V(),V()],fu:[V(),V()],kp:[V(),V()],ep:[V(),V()]});
function skelet(rest){const bones=rest.map(m=>{const b=new T.Bone;b.matrixAutoUpdate=false;b.matrix.copy(m);return b});return new T.Skeleton(bones,rest.map(m=>m.clone().invert()))}

// ---------------------------------------------------------------- building blocks
class Werk{ // collects the parts of one vehicle
 constructor(lo){this.l=[];this.lo=lo}
 a(g,m,c,r,mt,f,b){this.l.push([g,m,c,r,mt,f,b]);return this}
 st(p,q,r0,r1,c,r,mt,f,b,s=10){const a=V(...p),e=V(...q),d=V().subVectors(e,a),g=new T.CylinderGeometry(r1,r0,d.length(),this.lo?max(5,s>>1):s,1);return this.a(g,new T.Matrix4().compose(V().addVectors(a,e).multiplyScalar(.5),new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()),V(1,1,1)),c,r,mt,f,b)}
 bo(pts,rad,c,r,mt,f,b,n=24,s=8){return this.a(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>V(...p)),false,'centripetal'),this.lo?max(4,n>>1):n,rad,this.lo?5:s),null,c,r,mt,f,b)}
 lr(f){f(1);f(-1);return this} // left and right
 ring(prof,seg,c,col,r,mt,f,b){return this.a(new T.LatheGeometry(prof.map(p=>new T.Vector2(p[0],p[1])),this.lo?seg>>1:seg).rotateZ(PI/2),M4(...c),col,r,mt,f,b)}
 band(R,w,h,t,a0,a1,c,col,r,mt,f,b,n=22){ // mudguard: arched strip around a wheel; angle 0 = back, 90 = top, 180 = front
  if(this.lo)n=n>>1;const k=6,p=[],ix=[],m=2*(k+1);for(let i=0;i<=n;i++){const a=lerp(a0,a1,i/n)*PI/180;for(let j=0;j<m;j++){const o=j<=k,e=(o?j:m-1-j)/k*2-1,q=R+h*(1-e*e)-(o?0:t),x=-e*w;p.push(c[0]+x,c[1]+sin(a)*q,c[2]-cos(a)*q)}}
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=i*m+j,e=i*m+(j+1)%m;ix.push(a,e,a+m,e,e+m,a+m)}for(const[i,s]of[[0,1],[n,-1]])for(let j=0;j<k;j++){const a=i*m+j,e=a+1,g=i*m+m-1-j,h2=g-1;s>0?ix.push(a,g,e,e,g,h2):ix.push(a,e,g,e,h2,g)}
  const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return this.a(g,null,col,r,mt,f,b)}}
const ZW=0x131416,GR=0x26282b,ST=0xb6babe,AL=0x8f9498;
class Veer extends T.Curve{constructor(a,b,r,n){super();this.a=a;this.d=V().subVectors(b,a);this.r=r;this.n=n;this.u=V().crossVectors(this.d,V(0,0,1)).normalize();this.w=V().crossVectors(this.d,this.u).normalize()}getPoint(t,o=V()){const q=t*this.n*2*PI;return o.copy(this.a).addScaledVector(this.d,t).addScaledVector(this.u,cos(q)*this.r).addScaledVector(this.w,sin(q)*this.r)}}

// ---------------------------------------------------------------- city bike
const FI={r:.35,A:[0,.35,-.51],F:[0,.35,.55],BB:[0,.285,-.05],kr:.17,P0:V(0,.334,.508),d:V(0,.934,-.358),px:[.134,-.150]};
function fietsDelen(lo,kop){const w=new Werk(lo),{A,F,BB}=FI,H=t=>[0,FI.P0.y+FI.d.y*t,FI.P0.z+FI.d.z*t],L=lo?'_lo':'_hi',P=[0xffffff,.28,.15,1,15];
 w.l.push(['fietser'+L],[kop+L],['zadel'+L,15]);
 for(const[c,b]of[[A,18],[F,17]]){const R=FI.r;w.a(new T.TorusGeometry(R-.019,.019,lo?6:10,lo?26:52).rotateY(PI/2),M4(...c),0x18191b,.88,0,11,b);
  w.ring([[R-.056,0],[R-.050,-.011],[R-.035,-.012],[R-.034,0],[R-.035,.012],[R-.050,.011],[R-.056,0]],52,c,0x9aa3ab,.36,.72,0,b);if(!lo)w.lr(s=>w.a(new T.RingGeometry(R-.031,R-.0235,52).rotateY(s*PI/2),M4(c[0]+s*.0170,c[1],c[2]),0xc9ccc6,.35,0,8,b));
  const n=lo?14:32;for(let i=0;i<n;i++){const t=i/n*2*PI,s=i%2?1:-1,k=t+(i%4<2?.95:-.95);w.st([c[0]+s*.028,c[1]+cos(k)*.022,c[2]+sin(k)*.022],[c[0],c[1]+cos(t)*(R-.052),c[2]+sin(t)*(R-.052)],lo?.0016:.0011,lo?.0016:.0011,0xaab2b9,.40,.65,0,b,lo?6:4)}
  w.ring([[.012,-.048],[.024,-.034],[.024,-.028],[.015,-.024],[.015,.024],[.024,.028],[.024,.034],[.012,.048]],14,c,AL,.35,.85,0,b)}
 // frame
 w.st(BB,[0,.80,-.270],.0165,.0165,...P);w.st([0,.79,-.266],[0,.90,-.313],.0135,.0135,ST,.25,.9,0,15);w.st(H(.60),[0,.70,-.227],.0165,.0165,...P);w.st(H(.50),BB,.0215,.0215,...P);w.st(H(.46),H(.645),.0215,.0215,...P,14);w.a(cyl(.026,.026,.085,14),M4(...BB,0,0,PI/2),0x8a8f93,.4,.8,0,15);w.a(cyl(.0195,.0195,.022,12),M4(0,.795,-.268,-.40),GR,.4,.6,0,15);
 w.lr(s=>{w.st([s*.030,.285,-.075],[s*.058,.35,-.51],.0095,.0085,...P,8);w.st([s*.016,.752,-.250],[s*.058,.35,-.51],.0085,.0070,...P,8);w.a(rbox(.008,.05,.05,.003,1),M4(s*.060,.352,-.508),ST,.35,.8,0,15);
  w.bo([[s*.040,.742,.352],[s*.052,.56,.424],[s*.055,.35,.55]],.0110,0xffffff,.28,.15,1,16,12)});
 w.a(rbox(.115,.030,.044,.012,2),M4(...H(.44),-.366),0xffffff,.28,.15,1,16);w.st(H(.42),H(.80),.0140,.0140,ST,.25,.9,0,16,12);w.bo([[0,1.045,.236],[0,1.060,.252],[0,1.064,.268]],.017,GR,.35,.7,0,16,6);
 // handlebar, grips, levers, bell, cables
 w.bo([[-.232,1.098,.122],[-.155,1.092,.182],[-.07,1.068,.256],[0,1.063,.268],[.07,1.068,.256],[.155,1.092,.182],[.232,1.098,.122]],.0112,ST,.22,.9,0,16,34);
 w.lr(s=>{w.st([s*.218,1.098,.133],[s*.330,1.098,.049],.0165,.0175,ZW,.85,0,0,16,12);w.bo([[s*.205,1.092,.150],[s*.225,1.083,.172],[s*.300,1.072,.112]],.0050,GR,.4,.6,0,16,8,6);if(!lo)w.bo([[s*.205,1.088,.155],[s*.12,1.06,.345],[s*.03,.96,.375],[s*.012,.84,.335]],.0028,ZW,.6,0,0,16,16,5)});
 w.a(new T.SphereGeometry(.024,14,8,0,2*PI,0,PI/2),M4(.128,1.096,.205),ST,.14,.95,0,16);
 // mudguards, rack, lamps
 w.band(.362,.027,.014,.004,-24,142,A,0x1b1d1f,.35,0,0,15,30);w.band(.362,.027,.014,.004,-38,118,F,0x1b1d1f,.35,0,0,16,30);w.lr(s=>{w.st([s*.050,.352,-.52],[s*.026,.30,-.868],.0025,.0025,ST,.3,.9,0,15,5);w.st([s*.052,.352,.545],[s*.026,.13,.245],.0025,.0025,ST,.3,.9,0,16,5)});
 w.lr(s=>{w.bo([[s*.020,.748,-.262],[s*.055,.752,-.36],[s*.058,.752,-.62],[s*.055,.752,-.86],[s*.018,.752,-.885]],.0065,GR,.4,.6,0,15,20);w.st([s*.058,.750,-.69],[s*.060,.368,-.525],.0055,.0055,GR,.4,.6,0,15,6)});for(const z of[-.40,-.53,-.66,-.79])w.st([-.056,.752,z],[.056,.752,z],.0050,.0050,GR,.4,.6,0,15,6);
 w.a(rbox(.105,.034,.022,.008,2),M4(0,.728,-.888),0x2a0506,.3,0,0,15);w.a(rbox(.092,.022,.010,.004,1),M4(0,.728,-.897),0x9c0d10,.2,0,13,15);w.a(cyl(.030,.024,.058,16),M4(0,.800,.418,PI/2),ZW,.4,0,0,16);w.a(cyl(.026,.026,.006,16),M4(0,.800,.447,PI/2),0xffffff,.2,0,12,16);
 // closed chain case on the right, kick stand, ring lock
 {const q=new T.Shape,R=.108,r=.052,D=.462,al=Math.asin((R-r)/D);q.absarc(-.05,0,R,-PI/2+al+0,PI/2-al,false);q.absarc(-.05-D,.065,r,PI/2-al,1.5*PI+al,false);const g=new T.ExtrudeGeometry(q,{depth:.026,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:2,curveSegments:lo?8:18}).rotateY(-PI/2);w.a(g,M4(-.050,.285,0),0x1a1c1e,.38,0,0,15)}
 w.st([.045,.278,-.115],[.085,.292,-.395],.0085,.0075,GR,.45,.6,0,15,8);if(!lo)w.a(new T.TorusGeometry(.058,.009,6,18,4.4).rotateZ(2.5).rotateX(-1.15),M4(0,.655,-.318),ZW,.4,.2,0,15);
 w.lr(s=>w.a(new T.TorusGeometry(.014,.0032,5,30,2*PI).rotateX(PI/2),M4(s*.052,.890,-.395,0,0,0,1,4,1),ST,.3,.9,0,15));
 // cranks and pedals
 const kr=FI.kr;w.a(rbox(.013,kr+.026,.027,.006,2),M4(.080,BB[1]-kr/2,BB[2]),ST,.3,.85,0,19);w.a(rbox(.013,kr+.026,.027,.006,2),M4(-.098,BB[1]+kr/2,BB[2]),ST,.3,.85,0,19);w.a(cyl(.015,.015,.20,10),M4(-.008,BB[1],BB[2],0,0,PI/2),AL,.35,.8,0,19);
 [[1,20,-1],[-1,21,1]].forEach(([s,b,d],i)=>{const x=FI.px[i],y=BB[1]+d*kr;w.a(rbox(.092,.020,.088,.006,2),M4(x,y,BB[2]),ZW,.7,0,0,b);w.a(box(.060,.010,.002),M4(x,y,BB[2]-.0445),0xd87808,.3,0,16,b);w.a(box(.060,.010,.002),M4(x,y,BB[2]+.0445),0xd87808,.3,0,16,b)});
 return w.l}

// ---------------------------------------------------------------- fat bike
const FA={r:.255,A:[0,.255,-.52],F:[0,.255,.60],BB:[0,.300,.06],kr:.15,P0:V(0,.241,.568),d:V(0,.915,-.403),px:[.152,-.158]};
function fatDelen(lo){const w=new Werk(lo),{A,F,BB}=FA,H=(t,o=0,x=0)=>[x,FA.P0.y+FA.d.y*t+.403*o,FA.P0.z+FA.d.z*t+.915*o],L=lo?'_lo':'_hi',P=[0xffffff,.34,.10,1,15];
 w.l.push(['fatbiker'+L],['bank'+L,15]);
 for(const[c,b]of[[A,18],[F,17]]){w.a(new T.TorusGeometry(.203,.0475,lo?8:14,lo?26:52).rotateY(PI/2),M4(...c),0x17181a,.92,0,11,b);
  const n=lo?18:34;for(let i=0;i<n;i++){const t=i/n*2*PI,k=(x,o,wd,l,a)=>{const e=t+o*2*PI/n,R=.203+sqrt(max(.0475**2-x*x,0))+.0005;w.a(box(wd,.007,l),new T.Matrix4().makeTranslation(...c).multiply(new T.Matrix4().makeRotationX(e)).multiply(M4(x,R,0,0,a,-x*17)),0x1c1d1f,.92,0,11,b)};k(0,0,.022,.020,.35);if(!lo){k(.024,.5,.018,.018,-.3);k(-.024,.5,.018,.018,.3);k(.039,0,.014,.022,0);k(-.039,0,.014,.022,0)}}
  w.ring([[.135,-.030],[.160,-.040],[.170,-.041],[.170,.041],[.160,.040],[.135,.030],[.142,0],[.135,-.030]],48,c,0x17191b,.35,.4,0,b);w.lr(s=>w.a(new T.TorusGeometry(.166,.0022,5,lo?24:48).rotateY(PI/2),M4(c[0]+s*.0415,c[1],c[2]),0xffffff,.3,.1,1,b));
  for(let i=0;i<6;i++){const t=i/6*2*PI;for(const s of[1,-1])w.a(rbox(.016,.118,.024,.006,1),new T.Matrix4().makeTranslation(...c).multiply(new T.Matrix4().makeRotationX(t+s*.10)).multiply(M4(s*.020,.092,0,0,0,s*.10)),0x1b1d20,.35,.45,0,b)}
  w.a(cyl(b===18?.078:.036,b===18?.078:.036,b===18?.092:.085,lo?14:28),M4(...c,0,0,PI/2),b===18?0x232629:0x1b1d20,.4,.6,0,b);w.a(cyl(.082,.082,.0025,lo?16:32),M4(c[0]+.052,c[1],c[2],0,0,PI/2),ST,.3,.9,0,b);w.a(cyl(.010,.010,.17,8),M4(...c,0,0,PI/2),AL,.35,.8,0,b)}
 // frame: a rail under the bench, a down tube and a box with the battery in between
 w.bo([[0,.806,.318],[0,.755,.16],[0,.718,-.06],[0,.703,-.30],[0,.708,-.50],[0,.722,-.612]],.0215,...P,30,12);w.bo([[0,.715,.362],[0,.575,.310],[0,.400,.190],BB],.0265,...P,22,12);w.bo([[0,.706,-.235],[0,.52,-.115],[0,.330,.030]],.0205,...P,14,10);w.st(H(.485),H(.675),.031,.031,...P,18);
 w.lr(s=>{w.bo([[s*.032,.300,.030],[s*.062,.285,-.16],[s*.078,.258,-.50]],.0140,...P,12);w.bo([[s*.020,.704,-.40],[s*.062,.52,-.455],[s*.078,.270,-.515]],.0110,...P,12);w.a(rbox(.010,.062,.070,.004,1),M4(s*.080,.257,-.520),GR,.4,.6,0,15)});
 w.a(rbox(.088,.190,.285,.022,3),M4(0,.565,.092,.12),0x1c1e21,.42,.2,0,15);w.lr(s=>{w.a(rbox(.006,.120,.200,.003,1),M4(s*.0455,.572,.090,.12),0xffffff,.32,.1,1,15);w.a(box(.002,.010,.150),M4(s*.0495,.532,.090,.12),0xd8dadc,.4,0,0,15)});w.a(cyl(.046,.046,.105,18),M4(...BB,0,0,PI/2),0x232629,.4,.6,0,15);
 // double crown fork, lamp, high bar
 w.lr(s=>{w.st(H(-.02,.035,s*.086),H(.33,.035,s*.086),.0245,.0235,0x1a1c1e,.35,.4,0,16,14);w.st(H(.32,.035,s*.086),H(.735,.035,s*.086),.0165,.0165,0xcfd3d6,.10,1,0,16,14);w.a(cyl(.0265,.0265,.020,14),M4(...H(.33,.035,s*.086),-.415),ZW,.6,0,0,16)});
 for(const t of[.462,.700])w.a(rbox(.222,.024,.070,.010,2),M4(...H(t,.022),-.415),0x1a1c1e,.35,.5,0,16);
 w.bo([[-.30,1.054,.158],[-.20,1.058,.200],[-.125,1.020,.248],[-.062,.920,.276],[0,.910,.280],[.062,.920,.276],[.125,1.020,.248],[.20,1.058,.200],[.30,1.054,.158]],.0125,0x1a1c1e,.35,.5,0,16,46);w.a(rbox(.075,.050,.055,.012,2),M4(...H(.735,.008),-.415),0x1a1c1e,.35,.5,0,16);
 w.lr(s=>{w.st([s*.250,1.055,.171],[s*.392,1.055,.138],.0170,.0180,0x3a2415,.75,0,0,16,12);w.bo([[s*.235,1.050,.186],[s*.262,1.046,.216],[s*.350,1.036,.190]],.0055,GR,.35,.7,0,16,8,6);if(!lo)w.bo([[s*.23,1.045,.190],[s*.14,.99,.36],[s*.05,.86,.385],[s*.03,.72,.40]],.0032,ZW,.6,0,0,16,16,5)});w.a(rbox(.062,.040,.014,.005,1),M4(.045,.952,.262,-.7),0x0a0c10,.10,0,2,16);
 w.a(cyl(.068,.052,.075,lo?14:28),M4(0,.800,.425,PI/2),0x1a1c1e,.35,.4,0,16);w.a(new T.TorusGeometry(.064,.006,6,lo?16:32),M4(0,.800,.463),0xcfd3d6,.12,1,0,16);w.a(cyl(.060,.060,.006,lo?14:28),M4(0,.800,.462,PI/2),0xffffff,.2,0,12,16);
 w.band(.268,.058,.020,.005,28,142,F,0x17191b,.42,0,0,16,20);w.band(.268,.058,.020,.005,-8,112,A,0x17191b,.42,0,0,15,22);w.lr(s=>{w.st([s*.070,.258,-.525],[s*.050,.33,-.790],.0035,.0035,GR,.4,.6,0,15,5)});
 w.a(rbox(.098,.030,.026,.008,2),M4(0,.728,-.622),0x260506,.3,0,0,15);w.a(rbox(.084,.018,.010,.004,1),M4(0,.728,-.634),0xa00d10,.2,0,13,15);
 // chain side, stand, cranks
 w.a(cyl(.074,.074,.004,lo?16:30),M4(-.070,BB[1],BB[2],0,0,PI/2),0x2a2d30,.35,.8,0,19);w.st([-.071,.371,.070],[-.071,.296,-.515],.0042,.0042,0x3a3632,.45,.8,0,15,5);w.st([-.071,.229,.050],[-.071,.214,-.515],.0042,.0042,0x3a3632,.45,.8,0,15,5);w.bo([[-.080,.40,.12],[-.080,.392,-.02],[-.080,.36,-.22]],.0115,0x17191b,.4,0,0,15,10);
 w.st([.060,.262,-.060],[.118,.215,-.300],.0100,.0085,GR,.45,.6,0,15,8);const kr=FA.kr;w.a(rbox(.014,kr+.028,.030,.006,2),M4(.094,BB[1]-kr/2,BB[2]),0x1d1f22,.35,.6,0,19);w.a(rbox(.014,kr+.028,.030,.006,2),M4(-.098,BB[1]+kr/2,BB[2]),0x1d1f22,.35,.6,0,19);
 [[1,20,-1],[-1,21,1]].forEach(([s,b,d],i)=>{const x=FA.px[i],y=BB[1]+d*kr;w.a(rbox(.100,.018,.098,.006,2),M4(x,y,BB[2]),ZW,.7,.1,0,b);w.a(box(.060,.009,.002),M4(x,y,BB[2]-.0495),0xd87808,.3,0,16,b)});
 return w.l}

// ---------------------------------------------------------------- quad
const QU={r:.305,w:[[.43,.305,.62],[-.43,.305,.62],[.43,.305,-.62],[-.43,.305,-.62]],S0:V(0,.900,.200),d:V(0,.906,-.423)};
function quadDelen(lo){const w=new Werk(lo),L=lo?'_lo':'_hi',B=15,S=16;w.l.push(['quadrijder'+L],['quad'+L,B]);
 QU.w.forEach((c,k)=>{const b=17+k,s=k%2?-1:1,W=k<2?.100:.122,R=QU.r-.012,seg=lo?18:40;w.ring([[.150,-W*.86],[.185,-W*1.02],[.235,-W*1.04],[R-.022,-W*.93],[R-.004,-W*.70],[R,-W*.3],[R,W*.3],[R-.004,W*.70],[R-.022,W*.93],[.235,W*1.04],[.185,W*1.02],[.150,W*.86]],seg,c,0x16171a,.94,0,11,b);
  const n=lo?12:18;for(let i=0;i<n;i++){const t=i/n*2*PI,k2=(x,o,wd,l,h,a,rz,rr)=>w.a(box(wd,h,l),new T.Matrix4().makeTranslation(...c).multiply(new T.Matrix4().makeRotationX(t+o*2*PI/n)).multiply(M4(x,rr,0,0,a,rz)),0x1a1b1e,.94,0,11,b);k2(W*.30,0,W*.56,.026,.022,.42,0,R+.002);k2(-W*.30,.5,W*.56,.026,.022,-.42,0,R+.002);k2(W*.80,.5,W*.34,.034,.022,0,-.35,R-.010);k2(-W*.80,0,W*.34,.034,.022,0,.35,R-.010)}
  w.ring([[.030,s*W*.22],[.120,s*W*.10],[.138,s*W*.62],[.152,s*W*.88],[.160,s*W*.90],[.156,s*W*.70],[.146,s*W*.2],[.146,-s*W*.8]].map(p=>[p[0],-p[1]]).slice(0)[s>0?'slice':'reverse'](),lo?18:36,c,0x9ba0a4,.32,.85,0,b);w.a(cyl(.150,.150,W*1.1,lo?14:24),M4(...c,0,0,PI/2),0x0d0e0f,.8,0,0,b);
  for(let i=0;i<5;i++){const t=i/5*2*PI;w.a(rbox(.018,.105,.040,.007,1),new T.Matrix4().makeTranslation(...c).multiply(new T.Matrix4().makeRotationX(t)).multiply(M4(s*W*.62,.082,0,0,0,s*-.18)),0xa4a9ad,.32,.85,0,b)}w.a(cyl(.034,.042,.030,12),M4(c[0]+s*W*.66,c[1],c[2],0,0,PI/2),0x1b1d1f,.5,.3,0,b);
  // arms, brake, damper with a coloured spring
  const f=k<2?1:-1,x=s*.115,o=s*(.43-W-.015);for(const dz of[-.10,.10]){w.st([x,.300,c[2]+dz],[o,.275,c[2]+dz*.15],.0125,.0125,GR,.5,.5,0,B,8);w.st([x,.410,c[2]+dz*.8],[o,.375,c[2]+dz*.12],.0105,.0105,GR,.5,.5,0,B,8)}w.a(rbox(.030,.150,.050,.010,1),M4(o,.325,c[2]),GR,.5,.5,0,B);w.a(cyl(.088,.088,.004,lo?14:26),M4(o-s*.022,.305,c[2],0,0,PI/2),ST,.35,.9,0,B);w.st([0,.33,c[2]],[o,.31,c[2]],.013,.013,GR,.5,.6,0,B,8);
  const a=V(s*.150,.655,c[2]-f*.055),e=V(o-s*.060,.345,c[2]-f*.02);w.st([a.x,a.y,a.z],[e.x,e.y,e.z],.0115,.0115,0xc9cdd0,.15,1,0,B,8);w.st([a.x,a.y,a.z],[lerp(a.x,e.x,.42),lerp(a.y,e.y,.42),lerp(a.z,e.z,.42)],.022,.022,0x1b1d1f,.4,.4,0,B,10);if(!lo)w.a(new T.TubeGeometry(new Veer(V().lerpVectors(a,e,.08),V().lerpVectors(a,e,.92),.031,7),84,.0052,5),null,0xffffff,.35,.1,1,B);else w.st([lerp(a.x,e.x,.08),lerp(a.y,e.y,.08),lerp(a.z,e.z,.08)],[lerp(a.x,e.x,.92),lerp(a.y,e.y,.92),lerp(a.z,e.z,.92)],.031,.031,0xffffff,.5,.1,1,B,8)});
 // handlebar with hand guards
 w.bo([[-.40,1.018,.239],[-.23,1.026,.274],[-.15,1.005,.275],[-.07,.958,.244],[0,.955,.240],[.07,.958,.244],[.15,1.005,.275],[.23,1.026,.274],[.40,1.018,.239]],.0125,0x1b1d1f,.35,.5,0,S,44);w.st([0,.80,.250],[0,.955,.238],.022,.020,0x1b1d1f,.5,.4,0,S,12);w.a(cyl(.017,.017,.17,10),M4(0,1.000,.268,0,0,PI/2),0xffffff,.8,0,1,S);
 w.lr(s=>{w.st([s*.285,1.024,.264],[s*.412,1.017,.237],.0175,.0180,ZW,.85,0,0,S,12);w.bo([[s*.262,1.020,.285],[s*.300,1.012,.318],[s*.395,1.004,.292]],.0060,0xa0a5a9,.3,.85,0,S,8,6);w.a(rbox(.175,.105,.012,.005,2),M4(s*.345,1.015,.345,-.22,s*.30,s*-.06),0xffffff,.30,0,1,S);w.bo([[s*.24,1.024,.28],[s*.255,1.022,.335],[s*.30,1.015,.352]],.0065,ZW,.6,0,0,S,8,6);w.a(rbox(.046,.050,.046,.012,1),M4(s*.268,1.030,.262),ZW,.6,0,0,S)});
 // bull bar, racks, lamps, plate, exhaust
 w.lr(s=>{w.bo([[s*.150,.400,.86],[s*.165,.415,1.010],[s*.160,.560,1.035],[s*.135,.655,1.000],[s*.120,.700,.93]],.0135,0x1b1d1f,.45,.4,0,B,18);w.bo([[s*.215,.800,.250],[s*.235,.880,.300],[s*.240,.885,.60],[s*.225,.882,.830],[s*.10,.882,.865]],.0105,0x1b1d1f,.45,.4,0,B,22);w.bo([[s*.225,.790,-.500],[s*.245,.872,-.560],[s*.250,.878,-.78],[s*.235,.878,-.975],[s*.10,.878,-1.005]],.0105,0x1b1d1f,.45,.4,0,B,22);
  w.a(rbox(.108,.066,.030,.014,2),M4(s*.234,.701,.905,-.12,s*.10),0x101214,.3,.2,0,B);w.a(rbox(.090,.026,.012,.006,1),M4(s*.236,.712,.920,-.12,s*.10),0xffffff,.2,0,12,B);w.a(cyl(.013,.013,.010,12),M4(s*.215,.682,.920,PI/2),0xb9bec2,.1,.6,0,B);w.a(rbox(.105,.040,.018,.008,2),M4(s*.165,.768,-.972),0x5a0709,.2,0,13,B);w.a(rbox(.030,.022,.014,.005,1),M4(s*.258,.770,-.965),0xb05a06,.25,0,16,B)});
 w.st([-.165,.560,1.034],[.165,.560,1.034],.0120,.0120,0x1b1d1f,.45,.4,0,B);w.st([-.165,.425,1.012],[.165,.425,1.012],.0120,.0120,0x1b1d1f,.45,.4,0,B);for(const z of[.36,.48,.60,.72])w.st([-.238,.884,z],[.238,.884,z],.0085,.0085,0x1b1d1f,.45,.4,0,B,8);w.st([-.105,.882,.865],[.105,.882,.865],.0105,.0105,0x1b1d1f,.45,.4,0,B,8);for(const z of[-.60,-.70,-.80,-.90])w.st([-.248,.878,z],[.248,.878,z],.0085,.0085,0x1b1d1f,.45,.4,0,B,8);w.st([-.105,.878,-1.005],[.105,.878,-1.005],.0105,.0105,0x1b1d1f,.45,.4,0,B,8);
 w.a(rbox(.196,.120,.006,.003,1),M4(0,.665,-.968,-.10),0xd8a010,.4,0,23,B);w.a(rbox(.060,.016,.030,.005,1),M4(0,.738,-.968),0x1b1d1f,.4,0,0,B);
 w.st([-.205,.560,-.62],[-.205,.640,-.985],.046,.052,0x8c9195,.30,.9,0,B,lo?12:24);w.st([-.205,.640,-.985],[-.205,.644,-1.004],.052,.040,0x1b1d1f,.4,.6,0,B,18);w.st([-.205,.643,-1.000],[-.205,.6442,-1.0055],.020,.020,0x050505,.9,0,0,B,12);w.bo([[-.10,.50,.10],[-.19,.42,.02],[-.20,.46,-.25],[-.205,.560,-.62]],.019,0x6d6259,.45,.85,0,B,18);
 w.a(cyl(.034,.038,.020,16),M4(0,.918,.055,.15),0x1b1d1f,.5,.2,0,B);w.a(rbox(.105,.045,.004,.002,1),M4(0,.966,.288,-1.05),0x0b1218,.08,0,2,S);
 return w.l}

// ---------------------------------------------------------------- assembling and moving
// soft shadow where a vehicle blocks the light of the sky: half width, front, back, darkness, soft edge, wheels [x, z, size]
export function schaduw(w,z0,z1,k,e,wl=[]){const W=w+e+.4,L=(z0-z1)/2+e+.4,c=(z0+z1)/2,f=v=>Number(v).toFixed(3),m=new T.Mesh(new T.PlaneGeometry(W*2,L*2).rotateX(-PI/2).translate(0,0,c),new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,vertexShader:'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 p;void main(){vec2 q=max(abs(p-vec2(0.,${f(c)}))-vec2(${f(w-e*.5)},${f((z0-z1)/2-e*.5)}),0.);float a=${f(k)}*pow(1.-smoothstep(0.,${f(e*1.5)},length(q)),1.4);${wl.map(([x,z,s])=>`{vec2 d=(p-vec2(${f(x)},${f(z)}))/vec2(${f(s)},${f(s*1.7)});a=1.-(1.-a)*(1.-.62*exp(-dot(d,d)*2.2));}`).join('')}gl_FragColor=vec4(0.,0.,0.,a);}`}));m.position.y=.022;m.renderOrder=1;return m}
const SCH={fiets:[.10,.62,-.58,.26,.22,[[0,.55,.10],[0,-.51,.10]]],fatbike:[.13,.66,-.58,.32,.24,[[0,.60,.13],[0,-.52,.13]]],kart:[.54,.86,-.70,.58,.24,[[.50,.545,.13],[-.50,.545,.13],[.555,-.475,.17],[-.555,-.475,.17]]],quad:[.48,.80,-.88,.52,.34,[[.43,.62,.20],[-.43,.62,.20],[.43,-.62,.22],[-.43,-.62,.22]]],brandweer:[1.12,3.30,-3.90,.70,.55,[[1.,1.95,.30],[-1.,1.95,.30],[.95,-1.95,.40],[-.95,-1.95,.40]]]};
const GEO={};const cache=(k,f)=>GEO[k]??=f();
const KOP=['muts','helm','haar','muts'];
const bound=(y,r)=>new T.Sphere(V(0,y,0),r);
function groep(K,naam,rest,hi,lo,hc,y,r,tx){const g=new T.Group,m=stof(K.GU,tx),sk=skelet(rest),mesh=q=>{const e=new T.SkinnedMesh(q,m);e.castShadow=true;e.bind(sk,new T.Matrix4);e.boundingSphere=bound(y,r);g.add(e);return e};for(const b of sk.bones)g.add(b);const a=hi&&mesh(hi),b=lo&&mesh(lo);m.userData.u.hc.value.copy(hc);{const j=DATA?.j[naam];if(j){const y=j.neck[1]-j.pel[1],z=j.neck[2]-j.pel[2],l=hypot(y,z);m.userData.u.ta.value.set(j.pel[1],j.pel[2],y/l,z/l)}}const sd=schaduw(...SCH[naam]);g.add(sd);
 g.userData={naam,m,los:[sd],kl:new T.Color,B:sk.bones,verf(c){m.userData.u.pc.value.set(c);this.kl.set(c)},rem(v){m.userData.u.brk.value=v},get oog(){return m.userData.u.oog.value>0},set oog(v){m.userData.u.oog.value=v?1:0},lod(d){if(a&&b){a.visible=d<K.ver;b.visible=!a.visible}}};return g}
const id=new T.Matrix4,RT=(m,c,a)=>m.makeRotationX(a).setPosition(...c);
function rijwiel(K,naam,i,lod){ // city bike and fat bike
 const fat=naam==='fatbike',C=fat?FA:FI,J=DATA.j[naam],R=new Rijder(J,fat?[1,0,-.22]:[1,0,-.75],fat?[.04,-.08,1]:[0,-.10,1]),kop=KOP[i%4],mk=l=>cache(naam+(fat?'':kop)+l,()=>bouw(fat?fatDelen(l):fietsDelen(l,kop)));
 const pb=[-1,1].map((d,k)=>[C.px[k],C.BB[1]+d*C.kr,C.BB[2]]),rest=[...R.rest,id,id,M4(...C.F),M4(...C.A),M4(...C.BB),M4(...pb[0]),M4(...pb[1])];
 const g=groep(K,naam,rest,lod!=='lo'&&mk(false),lod!=='hi'&&mk(true),V(...J.head),.95,1.5),u=g.userData,s=stand(),B=u.B,Mb=new T.Matrix4,Mf=new T.Matrix4,Q=new T.Quaternion,ax=C.d.clone().normalize();let f=PI/4,neer=1,le=0,hy=0,tr=0;
 const kp=fat?[.30,.42,1]:[.07,.25,1],ep=fat?[.75,-.30,-.6]:[.55,-.35,-.8];for(const k of[0,1]){const z=k?-1:1;s.kp[k].set(kp[0]*z,kp[1],kp[2]);s.ep[k].set(ep[0]*z,ep[1],ep[2])}
 const draai=(o,p)=>o.copy(p).sub(C.P0).applyQuaternion(Q).add(C.P0),q=V();
 u.pose=(p,st,dt,oog)=>{const v=abs(p.u??p.v??0),thr=p.thr??0;tr=lerp(tr,clamp(thr,0,1),min(1,dt*6));neer=clamp(neer+(v<.7?dt*3.2:-dt*3.8),0,1);const dn=neer*neer*(3-2*neer);
  if(v>=.7){const om=fat?min(v*.75,4.2)*(.35+.65*tr):v*2*PI/(naam==='fiets'?6.9:7);f+=om*dt*sst(.04,.35,tr)}else{let d=PI/4-f;d-=round(d/2/PI)*2*PI;f+=d*min(1,dt*4)}
  const wieg=(1-sst(3,9,v))*tr*.045*(1-dn)*(fat?.3:1),roll=(p.roll||0)-dn*.085+sin(f)*wieg;Mb.makeRotationFromEuler(_e.set(p.pitch||0,0,roll,'XYZ'));Q.setFromAxisAngle(ax,-st*1.0+dn*.10);Mf.makeRotationFromQuaternion(Q).setPosition(q.copy(C.P0).applyQuaternion(Q).negate().add(C.P0));
  const zet=(b,m)=>B[b].matrix.multiplyMatrices(Mb,m);zet(15,id);zet(16,Mf);zet(17,_m.multiplyMatrices(Mf,RT(_n,C.F,p.wheel)));zet(18,RT(_n,C.A,p.wheel));zet(19,RT(_n,C.BB,f));
  le=lerp(le,(fat?.02:.05)+(fat?.10:.24)*sst(3,13,v)*(.35+.65*tr),min(1,dt*2.5));hy=lerp(hy,clamp(-st*1.5,-.6,.6),min(1,dt*5));s.lean=le*(1-dn*.6);s.side=-roll*.18-dn*.03;s.twist=sin(f)*.035*(1-dn);s.off.set(cos(f)*.006*(1-dn)+dn*.012,-dn*.004,0);s.hy=hy;s.hp=.02-s.lean*.25;s.hr=-roll*.45;s.kop=u.oog?.001:1;
  for(const k of[0,1]){const r=R.r[k];draai(s.wri[k],r.wri);draai(s.grip[k],r.grip);s.gx[k].copy(r.gx).applyQuaternion(Q);const a=f+k*PI,y=C.BB[1]-C.kr*cos(a),z=C.BB[2]-C.kr*sin(a);let t=fat?.10+.10*sin(a+.3):.20+.17*sin(a+.35),x=C.px[k]*.95,Y=y+.011,Z=z;zet(20+k,RT(_n,[C.px[k],y,z],t));
   if(!k&&dn>0){const h=fat?.27:.29,Zg=fat?.06:-.09,w=sin(dn*PI)*.05,gy=h*sin(roll)*-1*0;q.set(h,0,Zg);const cr=cos(roll),sr=sin(roll);x=lerp(x,h*cr,dn);Y=lerp(Y,-h*sr+gy,dn)+w;Z=lerp(Z,Zg,dn);t=lerp(t,fat?.12:.36,dn)}
   s.fz[k].set((k?-1:1)*(fat?.10:.04),-sin(t),cos(t)).normalize();s.fu[k].crossVectors(s.fz[k],X1).normalize();s.ank[k].set(x,Y,Z).addScaledVector(s.fu[k],.1035).addScaledVector(s.fz[k],-.115)}
  R.pose(B,Mb,s);if(oog)u.lod(oog)};
 return g}
function quad(K,i,lod){const J=DATA.j.quad,R=new Rijder(J,[1,0,-.20],[.12,-.06,1]),mk=l=>cache('quad'+l,()=>bouw(quadDelen(l))),rest=[...R.rest,id,id,...QU.w.map(c=>M4(...c))],g=groep(K,'quad',rest,lod!=='lo'&&mk(false),lod!=='hi'&&mk(true),V(...J.head),.8,1.7),u=g.userData,s=stand(),B=u.B,Mb=new T.Matrix4,Mf=new T.Matrix4,Q=new T.Quaternion,ax=QU.d.clone().normalize(),q=V();let sd=0,le=0,hy=0;
 for(const k of[0,1]){const z=k?-1:1;s.kp[k].set(.55*z,.8,.9);s.ep[k].set(.9*z,-.1,-.5)}const draai=(o,p)=>o.copy(p).sub(QU.S0).applyQuaternion(Q).add(QU.S0);
 u.pose=(p,st,dt,oog)=>{const v=p.u??p.v??0,lat=clamp((p.r||0)*v,-9,9);Mb.makeRotationFromEuler(_e.set(p.pitch||0,0,p.roll||0,'XYZ'));const y=.012*sin((p.wheel||0)*1.7)*min(1,abs(v)/9);Mb.setPosition(0,y,0);Q.setFromAxisAngle(ax,-st*1.15);Mf.makeRotationFromQuaternion(Q).setPosition(q.copy(QU.S0).applyQuaternion(Q).negate().add(QU.S0));
  B[15].matrix.copy(Mb);B[16].matrix.multiplyMatrices(Mb,Mf);QU.w.forEach((c,k)=>{const m=B[17+k].matrix;m.makeRotationX(p.wheel||0);if(k<2)m.premultiply(_n.makeRotationY(-st));m.setPosition(...c)});
  sd=lerp(sd,lat*.034,min(1,dt*5));le=lerp(le,.03+.10*sst(4,20,abs(v))+(p.brk>0?-.05:0),min(1,dt*3));hy=lerp(hy,clamp(-st*1.3,-.6,.6),min(1,dt*5));s.lean=le;s.side=sd;s.twist=-st*.12;s.off.set(-sd*.18,y*-1.2,0);s.hy=hy;s.hp=.02-le*.2;s.hr=-sd*.2;s.kop=u.oog?.001:1;
  for(const k of[0,1]){const r=R.r[k];draai(s.wri[k],r.wri);draai(s.grip[k],r.grip);s.gx[k].copy(r.gx).applyQuaternion(Q);s.ank[k].copy(r.ank);s.fz[k].copy(r.fz);s.fu[k].copy(r.fu)}
  R.pose(B,Mb,s);if(oog)u.lod(oog)};
 return g}

// ---------------------------------------------------------------- kart, with a crystal on a brass stand that shows the spell you carry
const KA={f:[.50,.142,.545],a:[0,.158,-.475],S:V(0,.545,.115),n:V(0,.55,-.835).normalize(),K:[0,.775,-.575]};
export const kristal=(r,h,n=6)=>{const p=[],q=[[-h*.5,0],[-h*.20,r],[h*.16,r*.92],[h*.5,0]],P=(i,j)=>{const a=(j+(i===2?.5:0))/n*2*PI;return[cos(a)*q[i][1],q[i][0],sin(a)*q[i][1]]};for(let j=0;j<n;j++){p.push(...P(0,0),...P(1,j),...P(1,j+1));p.push(...P(1,j),...P(2,j),...P(1,j+1),...P(1,j+1),...P(2,j),...P(2,j+1));p.push(...P(3,0),...P(2,j+1),...P(2,j))}const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();return g};
function kartDelen(lo){const w=new Werk(lo),L=lo?'_lo':'_hi',B=15,BR=0xb08a3e,FR=0x1d2024,br=[BR,.28,.95,0],fr=[FR,.42,.45,0,B];w.l.push(['coureur'+L],['kart'+L,B]);
 // wheels: slick tyres on brass coloured rims; the back pair turns with the axle
 const wiel=(c,W,R,b,s)=>{const q=[c[0],c[1],c[2]];w.ring([[.070,-W],[.105,-W-.004],[R-.010,-W+.006],[R,-W*.6],[R,W*.6],[R-.010,W-.006],[.105,W+.004],[.070,W]],lo?22:44,q,0x141517,.88,0,11,b);
  w.ring([[.018,s*W*.30],[.045,s*W*.34],[.058,s*W*.86],[.070,s*W*.96],[.076,s*W*.90],[.068,s*W*.2],[.068,-s*W*.8]].map(a=>[a[0],-a[1]])[s>0?'slice':'reverse'](),lo?16:32,q,...br,b);w.a(cyl(.062,.062,W*1.3,lo?12:22),M4(...q,0,0,PI/2),0x0c0d0e,.8,0,0,b);
  for(let i=0;i<3;i++){const t=i*2.094;w.a(cyl(.0065,.0065,.014,6),M4(c[0]+s*W*.40,c[1]+cos(t)*.030,c[2]+sin(t)*.030,0,0,PI/2),0xc9cdd0,.25,.9,0,b)}w.a(cyl(.014,.016,.030,10),M4(c[0]+s*W*.46,c[1],c[2],0,0,PI/2),0xc9cdd0,.25,.9,0,b)};
 for(const s of[1,-1]){wiel([s*KA.f[0],KA.f[1],KA.f[2]],.062,.142,s>0?17:18,s);wiel([s*.555,KA.a[1],KA.a[2]],.098,.158,19,s)}w.st([-.50,.158,-.475],[.50,.158,-.475],.0165,.0165,0xaeb3b7,.22,.95,0,19,14);w.a(cyl(.078,.078,.005,lo?14:28),M4(.205,.158,-.475,0,0,PI/2),0x9aa0a5,.35,.9,0,19);w.a(cyl(.086,.086,.004,lo?14:30),M4(-.235,.158,-.475,0,0,PI/2),0x5e6469,.35,.9,0,19);
 // frame, floor, bumpers
 w.lr(s=>{w.bo([[s*.30,.088,-.575],[s*.31,.088,-.30],[s*.255,.088,.08],[s*.225,.088,.42],[s*.27,.088,.585]],.0155,...fr,24);w.bo([[s*.285,.092,.29],[s*.44,.13,.285],[s*.52,.14,.18],[s*.52,.14,-.16],[s*.44,.13,-.27],[s*.30,.092,-.28]],.0115,...fr,24);w.st([s*.27,.092,.545],[s*.44,.142,.545],.0125,.0115,...fr,8);w.a(rbox(.038,.085,.036,.008,1),M4(s*.432,.142,.545),0x2a2d31,.4,.7,0,B);w.a(rbox(.030,.085,.075,.010,1),M4(s*.302,.150,-.475),0x2a2d31,.4,.7,0,B);w.bo([[s*.23,.088,.50],[s*.21,.115,.66],[s*.18,.13,.76]],.0125,...fr,10);w.st([s*.055,.205,.655],[s*.055,.300,.590],.007,.007,...fr,6);
  w.a(rbox(.070,.120,.010,.004,1),M4(s*.165,.235,.590,-.55),0x9aa0a5,.35,.85,0,B);w.st([s*.165,.10,.555],[s*.165,.19,.590],.007,.007,...fr,6);w.st([s*.10,.135,.500],[s*.42,.135,.530],.0065,.0065,0xb9bec2,.25,.9,0,B,6)});
 for(const z of[-.56,-.24,.06,.40])w.st([-.29,.088,z],[.29,.088,z],.0145,.0145,...fr,8);w.a(rbox(.47,.008,.66,.003,1),M4(0,.070,.270),0x8b9095,.42,.85,0,B);
 w.a(rbox(1.16,.085,.050,.022,2),M4(0,.175,-.690),0x17191b,.6,0,0,B);w.lr(s=>{w.st([s*.29,.095,-.56],[s*.30,.165,-.675],.012,.012,...fr,8);w.a(rbox(.105,.026,.012,.005,1),M4(s*.46,.188,-.716),0x9c0d10,.2,0,13,B);
  w.st([s*.140,.255,-.600],[s*.150,.262,-.712],.034,.044,...br,B,18);w.a(cyl(.036,.036,.004,18),M4(s*.150,.262,-.713,PI/2),0x05060a,.5,0,31,B)});
 // engine, exhaust, tank, pedals
 w.a(rbox(.150,.140,.175,.022,2),M4(-.375,.175,-.235),0x6d7277,.42,.75,0,B);w.a(cyl(.054,.056,.115,lo?10:20),M4(-.375,.300,-.215),0x55595e,.5,.7,0,B);for(let i=0;i<(lo?4:8);i++)w.a(rbox(.142,.0055,.142,.002,1),M4(-.375,.262+i*(lo?.026:.013),-.215),0x8b9095,.4,.8,0,B);w.a(cyl(.012,.014,.040,8),M4(-.375,.385,-.215),0xe4e0d4,.4,0,0,B);w.a(cyl(.050,.050,.075,lo?10:20),M4(-.440,.245,-.060,PI/2),0x8f1d16,.7,0,0,B);w.st([-.430,.235,-.105],[-.390,.225,-.165],.022,.026,0x55595e,.5,.7,0,B,10);
 w.bo([[-.415,.285,-.275],[-.470,.280,-.360],[-.455,.300,-.470],[-.400,.310,-.560]],.024,0x8d7c6c,.32,.95,0,B,16,10);w.st([-.400,.310,-.555],[-.300,.318,-.665],.024,.050,0x8d7c6c,.32,.95,0,B,16);w.st([-.300,.318,-.665],[-.215,.322,-.735],.050,.026,0x8d7c6c,.32,.95,0,B,16);w.a(rbox(.030,.150,.240,.010,1),M4(-.262,.180,-.355),0x17191b,.45,0,0,B);
 w.a(rbox(.165,.130,.210,.035,3),M4(0,.150,.190),0xcfcab4,.32,0,0,B);w.a(cyl(.026,.028,.020,14),M4(0,.222,.215),0x17191b,.5,0,0,B);
 // steering wheel
 w.st([0,.105,.520],[KA.S.x,KA.S.y-.012,KA.S.z+.018],.0095,.0095,0xaeb3b7,.25,.9,0,B,10);const q=M4(KA.S.x,KA.S.y,KA.S.z,.5824),m=(...a)=>q.clone().multiply(M4(...a));w.a(new T.TorusGeometry(.155,.0145,lo?6:10,lo?22:46),q,0x141517,.88,0,0,16);for(let i=0;i<3;i++)w.a(rbox(.030,.140,.006,.002,1),m(0,0,0,0,0,PI+i*2.094).multiply(M4(0,.075,0)),0x24272b,.35,.7,0,16);w.a(cyl(.032,.036,.024,18),m(0,0,-.006,PI/2),...br,16);w.a(rbox(.062,.040,.010,.005,1),m(0,.052,-.012),0x070a0e,.10,0,2,16);
 // stand with the crystal
 w.bo([[-.10,.10,-.565],[-.09,.40,-.590],[-.035,.615,-.585],[0,.655,-.578]],.0095,...br,B,18);w.bo([[.10,.10,-.565],[.09,.40,-.590],[.035,.615,-.585],[0,.655,-.578]],.0095,...br,B,18);w.a(new T.TorusGeometry(.098,.0085,lo?6:10,lo?22:44),M4(...KA.K),...br,B);w.a(new T.TorusGeometry(.098,.0045,6,lo?18:36),M4(...KA.K,0,PI/2),...br,B);w.a(cyl(.018,.026,.034,14),M4(KA.K[0],KA.K[1]-.112,KA.K[2]),...br,B);w.a(cyl(.004,.014,.030,12),M4(KA.K[0],KA.K[1]+.116,KA.K[2]),...br,B);
 w.a(kristal(.043,.150),M4(...KA.K),0xffffff,.1,0,26,20);
 return w.l}
function kart(K,i,lod){const J=DATA.j.kart,R=new Rijder(J,[0,.835,.55],[.06,.78,.62]),mk=l=>cache('kart'+l,()=>bouw(kartDelen(l))),rest=[...R.rest,id,id,M4(...KA.f),M4(-KA.f[0],KA.f[1],KA.f[2]),M4(...KA.a),M4(...KA.K)],g=groep(K,'kart',rest,lod!=='lo'&&mk(false),lod!=='hi'&&mk(true),V(...J.head),.5,1.5),u=g.userData,s=stand(),B=u.B,U=u.m.userData.u,Mb=new T.Matrix4,Mf=new T.Matrix4,Q=new T.Quaternion,q=V();let sd=0,hy=0,t=i*1.7,le=0;
 for(const k of[0,1]){const z=k?-1:1;s.kp[k].set(.30*z,1,.1);s.ep[k].set(.85*z,-.62,-.25)}const draai=(o,p)=>o.copy(p).sub(KA.S).applyQuaternion(Q).add(KA.S);
 u.licht=(kl,b)=>{U.kc.value.set(kl);U.bst.value=b};
 u.pose=(p,st,dt,oog)=>{const v=p.u??p.v??0,lat=clamp((p.r||0)*v,-10,10);t+=dt;Mb.makeRotationFromEuler(_e.set(p.pitch||0,0,p.roll||0,'XYZ'));const y=.0016*sin(t*71)+.006*sin((p.wheel||0)*.45)*min(1,abs(v)/8);Mb.setPosition(0,y,0);Q.setFromAxisAngle(KA.n,-st*2.1);Mf.makeRotationFromQuaternion(Q).setPosition(q.copy(KA.S).applyQuaternion(Q).negate().add(KA.S));
  B[15].matrix.copy(Mb);B[16].matrix.multiplyMatrices(Mb,Mf);for(const k of[0,1]){const m=B[17+k].matrix;m.makeRotationX(p.wheel||0).premultiply(_n.makeRotationY(-st*1.1)).setPosition(k?-KA.f[0]:KA.f[0],KA.f[1],KA.f[2])}B[19].matrix.makeRotationX((p.wheel||0)*.899).setPosition(...KA.a);
  B[20].matrix.multiplyMatrices(Mb,_m.makeRotationY(t*1.5).setPosition(KA.K[0],KA.K[1]+.010*sin(t*2.3),KA.K[2]));
  sd=lerp(sd,-lat*.014,min(1,dt*6));hy=lerp(hy,clamp(-st*1.3,-.65,.65),min(1,dt*6));le=lerp(le,(p.brk>0?.05:0)-.02*(p.thr>0?1:0),min(1,dt*5));s.lean=le;s.side=sd;s.twist=-st*.10;s.off.set(sd*.05,y*-.6,0);s.hy=hy;s.hp=.03-le;s.hr=-sd*1.6+st*.10;s.kop=u.oog?.001:1;
  for(const k of[0,1]){const r=R.r[k];draai(s.wri[k],r.wri);draai(s.grip[k],r.grip);s.gx[k].copy(r.gx).applyQuaternion(Q);s.ank[k].copy(r.ank);if(k)s.ank[k].z+=.012*(p.thr>0?1:0);s.fz[k].copy(r.fz);s.fu[k].copy(r.fu)}
  R.pose(B,Mb,s);if(oog)u.lod(oog)};
 return g}

// ---------------------------------------------------------------- fire engine: a compact pumper, 7.4 m, painted on one sheet
// side view (front at the left), front, back and lettering; second sheet: height, roughness, kind (0 paint .5 metal 1 glass)
function verf(mob){const S=mob?138:276,w=round(7.42*S),h=round(5.40*S),mk=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')},k=mk(),d=mk();let ox=0,oy=0,fx=x=>x;
 const X=x=>(ox+fx(x))*S,Y=y=>(oy-y)*S,hx=(a,r,m)=>`rgb(${round(a*255)},${round(r*255)},${round(m*255)})`;
 const poly=(p,c,H=.5,r=.28,m=0)=>{for(const[g,s]of[[k,c],[d,hx(H,r,m)]]){if(!s)continue;g.fillStyle=s;g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(X(x),Y(y)):g.moveTo(X(x),Y(y)));g.closePath();g.fill()}},R=(x0,y0,x1,y1,...o)=>poly([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],...o);
 const rr=(x0,y0,x1,y1,q,c,H,r,m)=>{const a=min(X(x0),X(x1)),b=min(Y(y0),Y(y1)),e=abs(X(x1)-X(x0)),f=abs(Y(y1)-Y(y0));for(const[g,s]of[[k,c],[d,hx(H??.5,r??.28,m??0)]]){g.fillStyle=s;g.beginPath();g.roundRect(a,b,e,f,q*S);g.fill()}};
 const lijn=(p,t,c,H=.36,r=.6)=>{for(const[g,s]of[[k,c],[d,hx(H,r,0)]]){g.strokeStyle=s;g.lineWidth=t*S;g.lineJoin='round';g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(X(x),Y(y)):g.moveTo(X(x),Y(y)));g.stroke()}};
 const tekst=(t,x,y,hh,c,wd=0,mid=true)=>{k.fillStyle=c;k.font=`900 ${hh*1.36*S}px Overpass,Arial`;k.textAlign=mid?'center':'left';k.textBaseline='middle';if(wd){k.save();k.translate(X(x),Y(y));k.scale(wd*S/k.measureText(t).width,1);k.fillText(t,0,hh*.06*S);k.restore()}else k.fillText(t,X(x),Y(y)+hh*.06*S)};
 const RD='#b30f14',WT='#e6e7e3',GE='#d3e01c',ZW='#0b0c0e',AA='#a6abaf';
 const luik=(x0,y0,x1,y1)=>{R(x0-.018,y0-.018,x1+.018,y1+.018,ZW,.36,.6);R(x0,y0,x1,y1,AA,.5,.36,.5);const n=round((y1-y0)/.043);for(let i=0;i<n;i++){const a=y0+(y1-y0)*i/n,b=(y1-y0)/n;R(x0,a,x1,a+b*.16,'#5d6266',.40,.5,.5);R(x0,a+b*.16,x1,a+b*.30,'#8f9599',.49,.4,.5);R(x0,a+b*.62,x1,a+b*.86,'#b9bec1',.545,.34,.5)}R(x0,y0,x1,y0+.075,'#8b9094',.56,.38,.5);rr((x0+x1)/2-.32,y0+.018,(x0+x1)/2+.32,y0+.054,.015,'#1a1c1f',.68,.6);R(x0,y0,x0+.022,y1,'#74797d',.56,.4,.5);R(x1-.022,y0,x1,y1,'#74797d',.56,.4,.5)};
 // side
 oy=3.05;ox=0;fx=z=>3.40-z;R(3.6,.3,-4.2,3.2,RD);R(3.6,.3,-4.2,.60,'#17191b',.5,.7);R(3.6,.595,-4.2,.610,ZW,.4,.7);R(3.6,1.02,-4.2,1.27,WT);R(3.6,.955,-4.2,1.005,GE);
 R(3.6,2.415,.93,2.43,WT);const deur=(a,b)=>{lijn([[a,.68],[a,2.50],[b,2.50],[b,.68],[a,.68]],.011,ZW)};deur(3.07,2.085);deur(1.985,1.06);
 const ruit=(p,q)=>{poly(p,ZW,.46,.5);poly(q,'#07090b',.44,.04,1)};ruit([[3.065,1.57],[2.93,2.45],[2.13,2.45],[2.13,1.57]],[[3.03,1.60],[2.90,2.42],[2.16,2.42],[2.16,1.60]]);ruit([[1.95,1.57],[1.95,2.45],[1.10,2.45],[1.10,1.57]],[[1.92,1.60],[1.92,2.42],[1.13,2.42],[1.13,1.60]]);
 for(const z of[2.42,1.70,1.32]){k.fillStyle='#14171a';for(const[a,b,c,e]of[[z+.20,1.60,z-.20,2.05],[z+.11,2.08,z-.11,2.30]]){k.beginPath();k.roundRect(X(a),Y(e),(a-c)*S,(e-b)*S,.05*S);k.fill()}}{const g=k.createLinearGradient(0,Y(2.42),0,Y(1.60));g.addColorStop(0,'rgba(120,140,160,.20)');g.addColorStop(.5,'rgba(120,140,160,.03)');g.addColorStop(1,'rgba(0,0,0,0)');k.fillStyle=g;k.fillRect(X(3.0),Y(2.42),.86*S,.82*S);k.fillRect(X(1.92),Y(2.42),.79*S,.82*S)}
 for(const z of[2.20,1.17]){rr(z+.10,1.42,z-.08,1.475,.02,ZW,.40,.6);rr(z+.085,1.432,z-.065,1.462,.012,'#24272a',.62,.5)}
 for(const[a,b]of[[3.03,2.60],[1.36,1.09]])for(const y of[.70,.84]){rr(a,y,b,y+.085,.02,ZW,.32,.8);R(a-.02,y+.010,b+.02,y+.030,'#7c8286',.55,.45,.5)}
 // compartments along the body
 R(.93,2.40,-4.2,2.424,WT);luik(-.78,.72,.74,2.36);luik(-2.90,1.30,-.90,2.36);luik(-3.86,.72,-3.02,2.36);lijn([[.80,.62],[.80,2.94]],.008,ZW,.42);lijn([[-3.95,.62],[-3.95,2.94]],.008,ZW,.42);
 for(const z of[.77,-.84,-2.96,-3.89])for(let y=.75;y<2.35;y+=.20){k.fillStyle='rgba(0,0,0,.35)';k.beginPath();k.arc(X(z),Y(y),.006*S,0,7);k.fill()}
 rr(-1.02,1.09,-1.22,1.24,.02,'#c9cac6',.47,.4);R(.70,2.885,-3.85,2.915,'#dfe3e6',.56,.3);for(const z of[.6,-.55,-1.25,-2.65,-3.7])rr(z+.055,.632,z-.055,.668,.01,'#e07a08',.62,.25);
 // front
 ox=0;oy=5.74;fx=x=>x+1.22;R(-1.22,.36,1.22,3.05,RD);R(-1.22,1.02,1.22,1.27,WT);R(-1.22,.955,1.22,1.005,GE);
 poly([[-1.13,1.60],[1.13,1.60],[1.05,2.66],[-1.05,2.66]],ZW,.45,.45);poly([[-1.07,1.665],[1.07,1.665],[.995,2.585],[-.995,2.585]],'#06080a',.43,.035,1);
 {k.save();k.beginPath();k.moveTo(X(-1.07),Y(1.665));k.lineTo(X(1.07),Y(1.665));k.lineTo(X(.995),Y(2.585));k.lineTo(X(-.995),Y(2.585));k.clip();k.fillStyle='#0f1113';k.fillRect(X(-1.1),Y(1.80),2.2*S,.2*S);for(const x of[-.58,.05,.60]){k.fillStyle='#13161a';k.beginPath();k.roundRect(X(x-.23),Y(2.12),.46*S,.42*S,.07*S);k.fill();k.beginPath();k.roundRect(X(x-.12),Y(2.33),.24*S,.19*S,.05*S);k.fill()}k.strokeStyle='#1d2125';k.lineWidth=.028*S;k.beginPath();k.ellipse(X(.60),Y(1.84),.22*S,.13*S,0,0,7);k.stroke();const g=k.createLinearGradient(0,Y(2.585),0,Y(1.9));g.addColorStop(0,'rgba(130,150,170,.22)');g.addColorStop(1,'rgba(0,0,0,0)');k.fillStyle=g;k.fillRect(X(-1.1),Y(2.585),2.2*S,.7*S);k.restore()}
 lijn([[-1.0,1.585],[1.0,1.585]],.010,ZW);tekst('BRANDWEER',0,1.468,.135,WT,1.42);rr(-.74,.955,.74,1.375,.04,ZW,.36,.6);for(let i=0;i<6;i++){R(-.70,.985+i*.063,.70,1.020+i*.063,'#1e2124',.55,.42);R(-.70,1.014+i*.063,.70,1.020+i*.063,'#6d7378',.60,.3,.5)}for(const x of[-.35,0,.35])R(x-.006,.96,x+.006,1.37,ZW,.42,.6);
 R(-1.22,.36,1.22,.915,'#d9dad6');R(-1.22,.905,1.22,.920,ZW,.36,.6);rr(-.60,.44,.60,.60,.03,ZW,.36,.7);for(let i=0;i<4;i++)R(-.57,.462+i*.034,.57,.474+i*.034,'#26292c',.52,.6);rr(-.27,.665,.27,.785,.012,'#d9a514',.58,.35);lijn([[-.262,.672],[.262,.672],[.262,.778],[-.262,.778],[-.262,.672]],.006,ZW,.58);tekst('ZUILEN',0,.724,.066,ZW,.38);
 for(const s of[-1,1])rr(s*1.12,.66,s*.66,.89,.05,ZW,.40,.35);
 // back
 ox=2.47;fx=x=>1.22-x;R(-1.22,.36,1.22,3.05,RD);const strepen=(a,b)=>{for(const g of[k,d]){g.save();g.beginPath();g.rect(min(X(a),X(b)),Y(2.36),abs(X(a)-X(b)),1.50*S);g.clip()}R(a,.86,b,2.36,GE,.5,.35);const s=a>0?1:-1;for(let y=.2;y<3.2;y+=.30)poly([[a,y],[b,y+(abs(b)-abs(a))*.9*-1],[b,y+.15-(abs(b)-abs(a))*.9],[a,y+.15]],RD,.5,.35);k.restore();d.restore()};strepen(.80,1.20);strepen(-.80,-1.20);
 luik(-.72,.98,.72,2.30);R(-1.22,2.40,1.22,2.424,WT);tekst('BRANDWEER',0,2.62,.215,WT,1.86);R(-1.0,2.885,1.0,2.915,'#dfe3e6',.56,.3);R(-.80,.86,.80,.945,WT,.5,.4);tekst('HOUD AFSTAND',0,.900,.052,ZW,.92);R(-1.22,.36,1.22,.80,'#17191b',.5,.7);rr(-.27,.655,.27,.770,.012,'#d9a514',.58,.35);tekst('ZUILEN',0,.710,.062,ZW,.38);
 // lettering for both sides
 k.fillStyle='#000';k.fillRect(4.94*S,2.69*S,2.48*S,.40*S);ox=4.94;oy=2.69;fx=x=>x;tekst('BRANDWEER',1.23,-.18,.262,'#fff',2.40);
 const t=(c,s)=>{const q=new T.CanvasTexture(c.canvas);q.flipY=false;q.colorSpace=s?T.SRGBColorSpace:T.NoColorSpace;q.anisotropy=mob?4:8;return q};return{tK:{value:t(k,1)},tH:{value:t(d,0)},tS:{value:new T.Vector2(S/w,S/h)}}}
function schil(ys,zr,rf,rb,lo){ // closed shell from rounded outlines; ys: [height, half width, front z, inset]
 const o=[],q=lo?3:7,p=[],ix=[];const edge=(a,b,n)=>{for(let i=0;i<n;i++)o.push([a,b,i/n])};const ring=(w,zf,zb,r1,r2)=>{const P=[],arc=(cx,cz,r,a0)=>{for(let i=0;i<=q;i++){const a=a0+i/q*PI/2;P.push([cx+cos(a)*r,cz+sin(a)*r])}},line=(x0,z0,x1,z1,n)=>{for(let i=1;i<n;i++)P.push([lerp(x0,x1,i/n),lerp(z0,z1,i/n)])};
  arc(w-r1,zf-r1,r1,0);line(w-r1,zf,-(w-r1),zf,4);arc(-(w-r1),zf-r1,r1,PI/2);line(-w,zf-r1,-w,zb+r2,6);arc(-(w-r2),zb+r2,r2,PI);line(-(w-r2),zb,w-r2,zb,3);arc(w-r2,zb+r2,r2,1.5*PI);line(w,zb+r2,w,zf-r1,6);return P};
 const R=ys.map(([y,w,zf,e])=>ring(w-(e||0),zf-(e||0),zr+(e||0),max(.02,rf-(e||0)*.4),max(.015,rb-(e||0)*.2)).map(a=>[a[0],y,a[1]])),n=R[0].length;for(const r of R)for(const a of r)p.push(...a);for(let i=0;i<R.length-1;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n;ix.push(a,a+n,b,b,a+n,b+n)}
 const c=p.length/3,t=R.length-1;p.push(0,ys[t][0]+.012,(ys[t][2]+zr)/2);for(let j=0;j<n;j++)ix.push(c,t*n+(j+1)%n,t*n+j);const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return g}
const BW={r:.50,w:[[1.00,.5,1.95],[-1.00,.5,1.95],[.99,.5,-1.95],[-.99,.5,-1.95]]};
function brandDelen(lo){const w=new Werk(lo),B=15,Z=ZW,T3=(g,m)=>w.a(g,m,0xffffff,.3,0,30,B);
 T3(schil([[.62,1.19,3.27],[.80,1.19,3.285],[1.10,1.19,3.30],[1.50,1.19,3.30],[1.62,1.188,3.28],[2.10,1.172,3.175],[2.45,1.155,3.095],[2.66,1.14,3.035],[2.74,1.13,2.995,.012],[2.80,1.12,2.96,.045],[2.84,1.11,2.93,.11],[2.86,1.10,2.90,.22]],.985,.15,.05,lo));
 T3(schil([[.40,1.20,3.395],[.44,1.20,3.41],[.66,1.20,3.42],[.88,1.20,3.415],[.925,1.19,3.40,.02],[.94,1.18,3.38,.06]],2.62,.16,.03,lo));
 T3(schil([[.42,1.19,.87],[.62,1.19,.87],[1.3,1.19,.87],[2.2,1.19,.87],[2.86,1.19,.87],[2.92,1.19,.87,.012],[2.945,1.19,.87,.035],[2.955,1.19,.87,.07]],-3.98,.05,.05,lo));
 w.a(box(1.40,.62,7.0),M4(0,.72,-.30),0x08090a,.95,0,0,B);w.a(box(2.0,2.0,.16),M4(0,1.75,.925),0x0a0b0c,.9,0,0,B);w.a(box(2.10,.10,2.0),M4(0,.60,2.0),0x08090a,.95,0,0,B);
 // wheels, arches
 BW.w.forEach((c,k)=>{const s=k%2?-1:1,b=17+k,rear=k>1,seg=lo?20:44,W=rear?.285:.150,X0=rear?-.13*s:0,R=BW.r;w.ring([[.285,-W],[.33,-W-.012],[.44,-W-.006],[.485,-W+.02],[.497,-W+.055],[.4985,0],[.497,W-.055],[.485,W-.02],[.44,W+.006],[.33,W+.012],[.285,W]].map(a=>[a[0],a[1]]),seg,[c[0]+X0,c[1],c[2]],0x17181a,.92,0,11,b);
  if(!lo)for(const gx of[-.62,-.22,.22,.62])w.ring([[.4965,-.0075],[.5000,-.0060],[.5000,.0060],[.4965,.0075]],44,[c[0]+X0+gx*W,c[1],c[2]],0x060607,.95,0,0,b);
  const o=c[0]+s*(rear?.085:.10);w.a(cyl(.29,.29,W*1.7,lo?18:32),M4(c[0]+X0,c[1],c[2],0,0,PI/2),0x0b0c0d,.9,0,0,b);const pr=rear?[[.02,.10],[.105,.10],[.120,.02],[.125,-.06],[.235,-.085],[.262,.045],[.290,.055],[.296,.02]]:[[.02,.075],[.090,.075],[.100,.050],[.215,.040],[.255,.000],[.268,.040],[.290,.050],[.296,.02]];w.ring(pr.map(a=>[a[0],-a[1]*s])[s>0?'slice':'reverse'](),lo?20:40,[o,c[1],c[2]],0xc4c7c8,.42,.35,0,b);
  for(let i=0;i<10;i++){const t=i/10*2*PI;if(!lo||i%2)w.a(cyl(.0165,.0165,.045,6),M4(o+s*(rear?-.040:.058),c[1]+cos(t)*.165,c[2]+sin(t)*.165,0,0,PI/2),0x7b8084,.4,.8,0,b);if(!lo)w.a(cyl(.024,.024,.004,10),M4(o+s*(rear?-.066:.042),c[1]+cos(t+.31)*.215,c[2]+sin(t+.31)*.215,0,0,PI/2),0x060607,.95,0,0,b)}w.a(cyl(.075,.085,.05,16),M4(o+s*(rear?.115:.09),c[1],c[2],0,0,PI/2),0x8d9296,.4,.7,0,b);
  if(k%2===0)for(const q of[1,-1])w.band(.600,.150,.0,.030,-6,186,[q*1.075,.5,c[2]],Z,.72,0,0,B,26)});
 // roof: ladder, boxes, rails
 w.lr(s=>{w.st([s*1.10,3.045,.72],[s*1.10,3.045,-3.86],.0165,.0165,0xb3b8bc,.3,.85,0,B,8);for(const z of[.70,-.45,-1.6,-2.75,-3.84])w.st([s*1.10,2.945,z],[s*1.10,3.045,z],.013,.013,0xb3b8bc,.3,.85,0,B,6)});
 for(const[y,x0,x1,z0,z1]of[[3.115,-.78,-.34,.62,-3.72],[3.185,-.74,-.38,.50,-3.30]]){for(const x of[x0,x1])w.a(box(.030,.066,z0-z1),M4(x,y,(z0+z1)/2),0xb9bec1,.32,.85,0,B);for(let z=z0-.14;z>z1;z-=.28)w.st([x0,y,z],[x1,y,z],.0145,.0145,0xb9bec1,.32,.85,0,B,6)}for(const z of[.30,-1.55,-3.35])w.a(box(.58,.030,.05),M4(-.56,3.065,z),Z,.6,0,0,B);
 w.a(rbox(.66,.30,2.45,.03,1),M4(.52,3.105,-.80),0xa9aeb2,.40,.75,0,B);w.a(box(.68,.014,2.47),M4(.52,3.225,-.80),0x777c80,.45,.7,0,B);for(const z of[-.05,-1.55])w.a(rbox(.10,.050,.030,.01,1),M4(.86,3.13,z,0,PI/2),Z,.6,0,0,B);w.a(rbox(.66,.24,1.20,.03,1),M4(.52,3.075,-2.90),0x8c1114,.35,.1,0,B);
 // light bars, beacons, lamps
 w.lr(s=>{const f=s>0?14:15;w.a(rbox(.70,.045,.26,.02,1),M4(s*.66,2.885,2.52),Z,.5,0,0,B);w.a(rbox(.66,.115,.235,.045,2),M4(s*.66,2.955,2.52),0x0a2a90,.1,0,f,B);w.a(rbox(.115,.052,.030,.012,1),M4(s*.50,1.18,3.312),0x0a2a90,.1,0,s>0?15:14,B);w.a(cyl(.062,.066,.12,lo?10:20),M4(s*1.02,3.02,-3.80),0x0a2a90,.1,0,s>0?15:14,B);w.a(cyl(.072,.072,.025,16),M4(s*1.02,2.965,-3.80),Z,.5,0,0,B);
  w.a(rbox(.385,.165,.040,.012,2),M4(s*.885,.775,3.412),0x0b0d10,.08,0,2,B);for(const x of[.80,.955]){w.a(cyl(.058,.058,.010,20),M4(s*x,.787,3.431,PI/2),0xb9c0c6,.12,.8,0,B);w.a(cyl(.042,.042,.012,18),M4(s*x,.787,3.4325,PI/2),0xffffff,.2,0,12,B)}w.a(rbox(.335,.016,.010,.004,1),M4(s*.885,.710,3.433),0xffffff,.2,0,12,B);w.st([s*1.115,1.60,3.215],[s*1.055,2.68,2.985],.030,.030,0x101214,.8,0,0,B,8);w.a(cyl(.045,.045,.02,16),M4(s*.86,.520,3.415,PI/2),0xcfd6dc,.12,.6,0,B);
  w.a(rbox(.12,.40,.030,.012,1),M4(s*1.085,.60,-3.985),0x120506,.25,0,0,B);w.a(rbox(.096,.15,.012,.008,1),M4(s*1.085,.70,-4.004),0xa80c10,.2,0,13,B);w.a(rbox(.096,.085,.012,.008,1),M4(s*1.085,.572,-4.004),0xd07408,.2,0,16,B);w.a(rbox(.096,.085,.012,.008,1),M4(s*1.085,.478,-4.004),0xd9dcdf,.2,0,0,B);w.a(rbox(.20,.055,.020,.008,1),M4(s*1.02,2.80,-3.99),0xa80c10,.2,0,13,B);
  // mirrors, rails, steps
  w.bo([[s*1.15,2.36,3.03],[s*1.31,2.40,3.13],[s*1.335,2.20,3.14]],.014,Z,.5,.2,0,B,10);w.bo([[s*1.17,1.74,3.10],[s*1.30,1.74,3.15],[s*1.335,1.90,3.14]],.014,Z,.5,.2,0,B,10);w.a(rbox(.225,.36,.095,.035,2),M4(s*1.335,2.14,3.14,0,s*-.10),Z,.45,.1,0,B);w.a(rbox(.215,.155,.090,.03,2),M4(s*1.335,1.86,3.14,0,s*-.10),Z,.45,.1,0,B);w.a(box(.185,.315,.003),M4(s*1.335,2.14,3.090,0,s*-.10),0xc9d2da,.03,1,0,B);w.a(box(.175,.115,.003),M4(s*1.335,1.86,3.092,0,s*-.10),0xc9d2da,.03,1,0,B);
  for(const z of[2.035,1.018])w.bo([[s*1.185,1.00,z],[s*1.232,1.03,z],[s*1.232,1.98,z],[s*1.185,2.01,z]],.0145,0xd8c21a,.45,0,0,B,18);w.a(box(.30,.030,.90),M4(s*1.05,.46,.42),0x6e7478,.5,.7,0,B);w.a(cyl(.045,.045,.06,14),M4(s*1.205,.86,-1.12,0,0,PI/2),0xb5babd,.3,.9,0,B)});
 w.a(rbox(2.20,.24,.46,.06,2),M4(0,1.485,2.985),0x131517,.75,0,0,B);w.a(rbox(.46,.15,.16,.03,2),M4(.60,1.670,3.02,.30),0x0c0d0f,.6,0,0,B);for(const x of[.49,.71]){w.a(cyl(.056,.056,.004,22),M4(x,1.695,2.9425,.30-PI/2),0x15181c,.4,0,0,B);w.a(new T.TorusGeometry(.053,.0028,5,24),M4(x,1.6956,2.9405,.30),0xdfe3e6,.5,0,8,B);w.a(box(.004,.044,.002),M4(x,1.6956,2.9390,.30).multiply(M4(0,0,0,0,0,x<.6?.9:-.7)).multiply(M4(0,.018,0)),0xff5a30,.4,0,8,B)}w.a(rbox(.17,.11,.014,.01,1),M4(.20,1.665,2.90,.25),0x0a0c10,.15,0,2,B);w.a(box(.145,.085,.002),M4(.20,1.6668,2.8925,.25),0x2f6f9c,.3,0,8,B);w.a(new T.TorusGeometry(.225,.0165,8,lo?18:36),M4(.60,1.660,2.62,-1.02),0x111214,.6,0,0,16);for(let i=0;i<3;i++){const a=i*2.094+PI/2;w.a(rbox(.034,.205,.014,.006,1),M4(.60,1.660,2.62,-1.02).multiply(new T.Matrix4().makeRotationZ(a)).multiply(M4(0,.11,0)),0x1a1c1e,.6,0,0,16)}w.a(cyl(.050,.050,.03,16),M4(.60,1.660,2.62,-1.02+PI/2),0x1a1c1e,.6,0,0,16);
 // back: ladder up, couplings, bumper; front: wipers
 for(const x of[.80,1.06])w.st([x,.98,-4.030],[x,2.96,-4.030],.0135,.0135,0xb3b8bc,.3,.85,0,B,8);for(let y=1.10;y<2.9;y+=.27)w.st([.80,y,-4.030],[1.06,y,-4.030],.0125,.0125,0xb3b8bc,.3,.85,0,B,6);w.a(rbox(2.32,.13,.16,.03,1),M4(0,.455,-4.03),0x1a1c1e,.6,.1,0,B);w.lr(s=>w.a(cyl(.040,.040,.05,14),M4(s*.42,.56,-4.0,PI/2),0xb5babd,.3,.9,0,B));
 w.bo([[.12,1.66,3.315],[.50,1.70,3.312],[.94,1.78,3.292]],.010,Z,.6,0,0,B,8);w.bo([[-.86,1.66,3.300],[-.48,1.70,3.312],[-.04,1.78,3.312]],.010,Z,.6,0,0,B,8);
 return w.l}
const gloed=()=>{const m=new T.Mesh(new T.PlaneGeometry(13,16).rotateX(-PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-8,uniforms:{f:{value:new T.Vector2}},vertexShader:'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 p;uniform vec2 f;float g(vec2 c){float d=length((p-c)/vec2(1.,1.15));return max(0.,1.-d/5.2)/(1.+d*d*.35);}void main(){float e=smoothstep(6.4,4.,abs(p.x))*smoothstep(7.9,5.5,abs(p.y));gl_FragColor=vec4(vec3(.05,.20,1.)*(f.x*(g(vec2(1.9,3.4))+g(vec2(-1.8,-4.2)))+f.y*(g(vec2(-1.9,3.4))+g(vec2(1.8,-4.2))))*e*.24,1.);}'}));m.position.y=.07;m.renderOrder=2;return m};
let BTX=null;
function brandweer(K,i,lod){const mk=l=>cache('brandweer'+l,()=>bouw(brandDelen(l)));BTX??=verf(K.MOB);const rest=Array.from({length:21},(_,k)=>k>16?M4(...BW.w[k-17]):new T.Matrix4),g=groep(K,'brandweer',rest,lod!=='lo'&&mk(false),lod!=='hi'&&mk(true),V(),1.6,4.6,BTX),u=g.userData,B=u.B,Mb=new T.Matrix4,gl=gloed();let t=i*.37;gl.material.uniforms.f.value=u.m.userData.u.fls.value;g.add(gl);u.los.push(gl);
 u.sir=false;u.verf=function(){this.kl.set(0xc0161b)};u.verf();
 u.pose=(p,st,dt,oog)=>{Mb.makeRotationFromEuler(_e.set(p.pitch||0,0,p.roll||0,'XYZ'));const v=abs(p.u??p.v??0);Mb.setPosition(0,.006*sin((p.wheel||0)*1.3)*min(1,v/6),0);B[15].matrix.copy(Mb);B[16].matrix.multiplyMatrices(Mb,_m.makeTranslation(.60,1.660,2.62).multiply(_n.makeRotationX(-1.02)).multiply(new T.Matrix4().makeRotationZ(st*6)).multiply(new T.Matrix4().makeRotationX(1.02)).multiply(new T.Matrix4().makeTranslation(-.60,-1.660,-2.62)));BW.w.forEach((c,k)=>{const m=B[17+k].matrix;m.makeRotationX(p.wheel||0);if(k<2)m.premultiply(_n.makeRotationY(-st));m.setPosition(...c)});
  t+=dt;const f=u.m.userData.u.fls.value;if(u.sir){const c=t%.62/.62,q=x=>x>=0&&x<.15||x>=.21&&x<.36?1:0;f.set(q(c),q(c-.5))}else f.set(0,0);gl.visible=f.x+f.y>0;if(oog)u.lod(oog)};
 return g}
export function maak(K,naam,i=0,lod=''){return naam==='quad'?quad(K,i,lod):naam==='kart'?kart(K,i,lod):naam==='brandweer'?brandweer(K,i,lod):rijwiel(K,naam,i,lod)}
