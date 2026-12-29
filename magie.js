// Magic Kart: crystals to pick up, spells to shoot and boosts on the road. Own designs and own rules.
// Everything lives in route coordinates: distance driven since the start (prog) and metres to the right of the line.
import*as T from'three';
import{kristal}from'./voertuigen.js';
const{PI,sin,cos,abs,min,max,hypot,atan2,sqrt,floor,round,random,sign,exp}=Math;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

// the spells: name, colour, icon (24 x 24, lines), number of shots
export const SPR={
 vonk:{nm:'Vonk',kl:0xffa51f,css:'#ffb84a',ic:'<circle cx="15.500" cy="8.500" r="4.200"/><path d="M12 12 3 21M10 8 4 12M16 14l-4 6M15.500 6v5M13 8.500h5"/>'},
 ijs:{nm:'IJspegels',kl:0x5fd0ff,css:'#8fdcff',ic:'<path d="M12 2l2.600 9L12 22 9.400 11zM5 5l2 6-2 7-1.700-7zM19 5l1.700 6L19 18l-2-7z"/>',n:3},
 stroop:{nm:'Stroop',kl:0xd9780f,css:'#f0a045',ic:'<path d="M12 3c3.500 5 5 7.500 5 10a5 5 0 0 1-10 0c0-2.500 1.500-5 5-10zM4 20.500h16M9.500 13.500a2.500 2.500 0 0 0 2 2.300"/>'},
 schild:{nm:'Schild',kl:0x58f0a0,css:'#86f5bd',ic:'<path d="M12 3l7.500 2.800v5.700c0 4.500-3 7.700-7.500 9.500-4.500-1.800-7.500-5-7.500-9.500V5.800zM12 7.500v9M8 11h8"/>'},
 turbo:{nm:'Turbo',kl:0xff58d0,css:'#ff93e2',ic:'<path d="M5 19l7-6 7 6M5 13l7-6 7 6M9 6l3-3 3 3"/>'}};
const KEUS=[ // chance per place: first, middle, last
 [['stroop',36],['schild',34],['ijs',20],['vonk',10]],[['vonk',32],['ijs',26],['turbo',18],['stroop',14],['schild',10]],[['turbo',40],['vonk',34],['ijs',20],['schild',6]]];
// crystals: rows of three; boosts: [distance, metres to the right, half width]. The two at 821 lie on the bridge in the Prinses Irenelaan.
const RIJEN=[150,258,452,560,700,905,1045,1250,1350,1588,1712,1848,2085,2255];
const VAKKEN=[[190,.95,.85],[412,-.95,.85],[612,.95,.85],[821,-1.18,1.0],[821,1.18,1.0],[985,-.95,.85],[1300,.95,.85],[1652,-.95,.85],[1775,.95,.85],[2010,-.95,.85],[2175,.95,.85]];
const VL=6.6;

export function magie(X){
 const{scene,cam,noRefl,GU,uT,MOB,CALM,W,P,LN,idx,baan,gnd,sky,blip,zoef,ruis,thump,boost,meld,schud}=X,LL=W.ll,s0=W.start,grp=new T.Group;grp.visible=false;scene.add(grp);
 const wrap=d=>d-round(d/LL)*LL,q0={},HAZE='float hz=exp(-length(vW-cameraPosition)*.0042);';
 const voeg=(m,refl)=>{m.frustumCulled=false;m.castShadow=m.receiveShadow=false;grp.add(m);if(!refl)noRefl.push(m);return m};
 const add={transparent:true,depthWrite:false,blending:T.AdditiveBlending},dek={polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-8};
 const U={uT,nzT:GU.nzT,sunD:GU.sunD},inst=(g,m,n,refl,at)=>{const q=new T.InstancedMesh(g,m,n);if(at)for(const k in at)g.setAttribute(k,at[k]);q.count=n;return voeg(q,refl)},ia=(n,s)=>new T.InstancedBufferAttribute(new Float32Array(n*s),s);
 const M=new T.Matrix4,Q=new T.Quaternion,E=new T.Euler,S1=V(1,1,1),p3=V(),c3=new T.Color;

 // ---------------------------------------------------------------- crystals over a circle of light
 const kr=[];for(const s of RIJEN)for(const o of[-1.55,0,1.55]){baan(s,o,q0);kr.push({s,o,x:q0.x,y:q0.y,z:q0.z,t:0,g:1,f:kr.length*1.37})}
 const kA=ia(kr.length,2),kM=new T.ShaderMaterial({uniforms:U,vertexShader:`attribute vec2 st;uniform float uT;varying vec3 vN,vW;varying float vH,vK;
 void main(){float a=uT*1.3+st.y,c=cos(a),s=sin(a);mat3 r=mat3(c,0.,-s,0.,1.,0.,s,0.,c);vec3 p=r*position*st.x;p.y+=.92+sin(uT*1.9+st.y)*.07;vN=r*normal;vH=position.y;vK=st.y;vec4 w=instanceMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform vec3 sunD;uniform float uT;uniform sampler2D nzT;varying vec3 vN,vW;varying float vH,vK;void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);${HAZE}
  float d=abs(dot(N,V)),f=pow(1.-d,2.);float h=fract(vK*.137);vec3 a=mix(vec3(.20,.03,.85),vec3(.01,.30,.90),smoothstep(.35,.65,h)),b=mix(vec3(.80,.08,.75),vec3(.04,.80,.85),smoothstep(.35,.65,h));
  float in1=texture2D(nzT,vW.xy*.5+N.xz*.21+vec2(0.,uT*.03)).r,in2=texture2D(nzT,vW.zy*.8-N.xy*.33).r;vec3 c=mix(a,b,smoothstep(-.45,.45,vH))*(.20+.55*mix(.5,in1*in2*2.2,.55)+.75*pow(d,3.));c+=mix(b,vec3(1.),.30)*f*.55;float fr=.05+.95*pow(1.-d,5.);
  vec3 R=reflect(-V,N);c+=vec3(1.,.82,.60)*pow(max(dot(R,sunD),0.),60.)*5.+mix(vec3(.26,.15,.10),vec3(.55,.70,1.10),smoothstep(-.25,.5,R.y))*fr*1.3;gl_FragColor=vec4(c*(1.05+.30*sin(uT*3.+vK)),1.);}`});
 const kMesh=inst(kristal(.25,.92),kM,kr.length,true,{st:kA});
 const cA=ia(kr.length,2),cM=new T.ShaderMaterial({...add,...dek,uniforms:U,vertexShader:'attribute vec2 st;varying vec2 u;varying vec3 vW;varying vec2 vS;void main(){u=position.xz;vS=st;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:`uniform float uT;varying vec2 u;varying vec3 vW;varying vec2 vS;float ln(float d,float w){float f=fwidth(d);return 1.-smoothstep(w,w+f*1.5,abs(d));}
  void main(){${HAZE}float a=uT*.35+vS.y,c=cos(a),s=sin(a);vec2 p=mat2(c,-s,s,c)*u;float r=length(p),l=ln(r-.86,.012)+ln(r-.70,.007);float an=atan(p.y,p.x);l+=step(.70,r)*step(r,.86)*step(.86,fract(an*21./6.2832))*.8;
  if(r<.70)for(int i=0;i<7;i++){float q=float(i)*.8976;l+=ln(dot(p,vec2(cos(q),sin(q)))-.436,.006)*.55;}
  float e=exp(-r*r*3.2)*.30*smoothstep(1.25,.6,r);vec3 k=mix(vec3(.35,.16,1.),vec3(.10,.70,1.),.5+.5*sin(uT*.8+vS.y));gl_FragColor=vec4(k*(l*.85+e*.8)*vS.x*hz,1.);}`});
 const cMesh=inst(new T.PlaneGeometry(2.6,2.6).rotateX(-PI/2),cM,kr.length,false,{st:cA});kr.forEach((k,i)=>{M.makeTranslation(k.x,k.y,k.z);kMesh.setMatrixAt(i,M);M.makeTranslation(k.x,k.y+.03,k.z);cMesh.setMatrixAt(i,M);kA.setXY(i,1,k.f);cA.setXY(i,1,k.f)});

 // ---------------------------------------------------------------- boosts: panels of light in the road
 const vak=VAKKEN.map(([s,o,w])=>({s,o,w,fl:0})),fA=[];{const p=[],u=[],f=[],ix=[],nz=16,nx=4;vak.forEach((v,n)=>{const b=p.length/3;for(let i=0;i<=nz;i++)for(let j=0;j<=nx;j++){const a=(j/nx*2-1)*v.w;baan(v.s+(i/nz-.5)*VL,v.o+a,q0);p.push(q0.x,q0.y+.030,q0.z);u.push(a,(i/nz-.5)*VL,v.w,n);f.push(0)}for(let i=0;i<nz;i++)for(let j=0;j<nx;j++){const a=b+i*(nx+1)+j;ix.push(a,a+nx+1,a+1,a+1,a+nx+1,a+nx+2)}});
  const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('u4',new T.Float32BufferAttribute(u,4));fA[0]=new T.Float32BufferAttribute(f,1);g.setAttribute('fl',fA[0]);g.setIndex(ix);fA[1]=(nz+1)*(nx+1);
  const m=voeg(new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,side:T.DoubleSide,...dek,uniforms:U,vertexShader:'attribute vec4 u4;attribute float fl;varying vec4 u;varying float f;varying vec3 vW;void main(){u=u4;f=fl;vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
   // lines of equal y lie further ahead in the middle: the whole panel is an arrowhead that points the way you drive, with a sharp front and a fading tail
   fragmentShader:`uniform float uT;uniform sampler2D nzT;varying vec4 u;varying float f;varying vec3 vW;void main(){${HAZE}float L=${(VL/2).toFixed(2)},K=1.05,X=abs(u.x),y=u.y+X*K,e=min(u.z-X,min(y+L-u.z*K,L-y)*.69),w=fwidth(e),in_=smoothstep(0.,w*1.5,e);
   float p=y/1.85,aw=fwidth(p),k=fract(p-uT*1.3),ch=smoothstep(.02,.58,k)*(1.-smoothstep(.62,.62+max(.03,aw*1.5),k));ch=mix(ch,.30,smoothstep(.35,1.,aw));float t=clamp((u.y+L)/(2.*L),0.,1.),n=texture2D(nzT,vW.xz*.45+vec2(0.,uT*.05)).r,g=.78+.22*sin(vW.x*90.)*sin(vW.z*90.);
   vec3 a=mix(vec3(.46,.12,1.),vec3(.05,.80,1.),t),c=(a*ch*(1.7+1.2*t)+pow(ch,5.)*.30)*g*smoothstep(0.,.10,e-.10);float fr=(1.-smoothstep(.032,.032+w,abs(e-.05)));c+=mix(a,vec3(1.),.35)*fr*1.5;c+=a*.10*(.6+n);c+=mix(a,vec3(1.),.35)*f*(ch*1.6+.35);
   float al=in_*(.84-.15*n);gl_FragColor=vec4(c*in_*hz,al*hz);}`})));m.renderOrder=1;
  // the same arrow upright above the panel, so you can see from afar where the boost lies; it fades as you get close. The bridge has its gate for that.
  const los=vak.filter(v=>v.w<1),h=inst(new T.PlaneGeometry(1.7,1.7),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,uniforms:U,vertexShader:'varying vec2 u;varying vec3 vW;void main(){u=position.xy/.85;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
   fragmentShader:`uniform float uT;varying vec2 u;varying vec3 vW;void main(){float X=abs(u.x),y=u.y+X*.72,p=y*1.25,aw=fwidth(p),k=fract(p-uT*1.1),d=length(vW-cameraPosition),ch=smoothstep(.06,.52,k)*(1.-smoothstep(.56,.56+max(.04,aw*1.5),k));
   ch*=(1.-smoothstep(.70,.70+fwidth(X)*1.5+.02,X))*smoothstep(-.62,-.10,y)*(1.-smoothstep(.55,1.02,y))*smoothstep(6.,13.,d)*exp(-d*.0045);vec3 a=mix(vec3(.55,.16,1.),vec3(.08,.82,1.),clamp(u.y*.6+.5,0.,1.));gl_FragColor=vec4(a*ch*1.9+pow(ch,4.)*.25,ch*.55);}`}),los.length);
  los.forEach((v,i)=>{baan(v.s,v.o,q0);Q.setFromEuler(E.set(0,atan2(q0.tx,q0.tz)+PI,0));M.compose(p3.set(q0.x,q0.y+1.55,q0.z),Q,S1);h.setMatrixAt(i,M)})}

 // ---------------------------------------------------------------- the gate on the bridge
 const poort=new T.Group;{const s=821;baan(s,0,q0);poort.position.set(q0.x,q0.y+1.55,q0.z);poort.rotation.y=atan2(q0.tx,q0.tz);const R=3.62,br=new T.MeshStandardMaterial({color:0xb48a3a,metalness:.92,roughness:.30}),dk=new T.MeshStandardMaterial({color:0x3a2c18,metalness:.8,roughness:.45});
  const put=(g,m,x=0,y=0,z=0,rz=0)=>{const q=new T.Mesh(g,m);q.position.set(x,y,z);q.rotation.z=rz;q.castShadow=q.receiveShadow=true;poort.add(q);return q};const pr=[[-.17,-.17],[.13,-.20],[.17,-.10],[.12,-.05],[.12,.05],[.17,.10],[.13,.20],[-.17,.17],[-.20,0],[-.17,-.17]].map(a=>new T.Vector2(R+a[0],a[1]));put(new T.LatheGeometry(pr,MOB?64:120).rotateX(PI/2),br);
  put(new T.TorusGeometry(R-.30,.030,8,MOB?64:120),br);for(let i=0;i<24;i++){const a=i/24*2*PI;put(new T.CylinderGeometry(.013,.013,.20,6),br,cos(a)*(R-.24),sin(a)*(R-.24),0,a-PI/2)}
  for(let i=0;i<12;i++){const a=(i+.5)/12*2*PI;if(sin(a)<-.42)continue;const c=put(new T.CylinderGeometry(.115,.14,.12,10),dk,cos(a)*(R+.17),sin(a)*(R+.17),0,a-PI/2);c.castShadow=false}
  const st=[];for(let i=0;i<12;i++){const a=(i+.5)/12*2*PI;if(sin(a)<-.42)continue;st.push(a)}const gA=ia(st.length,2),g=new T.InstancedMesh(kristal(.085,.36),new T.ShaderMaterial({uniforms:U,vertexShader:'attribute vec2 st;varying vec3 vN,vW;varying float k;void main(){k=st.x;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix*instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
   fragmentShader:`uniform float uT;varying vec3 vN,vW;varying float k;void main(){${HAZE}vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float f=abs(dot(N,V)),p=.5+.5*sin(uT*3.5-k*1.4);vec3 a=mix(vec3(.45,.15,1.),vec3(.08,.80,1.),.5+.5*sin(k*.9));gl_FragColor=vec4(a*(.5+1.3*f+2.4*p*p)+.35*pow(1.-f,2.),1.);}`}),st.length);g.geometry.setAttribute('st',gA);st.forEach((a,i)=>{g.setMatrixAt(i,M.compose(p3.set(cos(a)*(R+.36),sin(a)*(R+.36),0),Q.setFromEuler(E.set(0,0,a-PI/2)),S1));gA.setXY(i,i,0)});g.frustumCulled=false;poort.add(g);
  const sw=new T.Mesh(new T.CircleGeometry(R-.31,MOB?48:80),new T.ShaderMaterial({...add,side:T.DoubleSide,uniforms:U,vertexShader:'varying vec2 u;varying vec3 vW;void main(){u=position.xy;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
   fragmentShader:`uniform float uT;uniform sampler2D nzT;varying vec2 u;varying vec3 vW;void main(){${HAZE}float r=length(u)/${(R-.31).toFixed(2)},a=atan(u.y,u.x);float sp=a+4.2*log(r+.10)-uT*.55;vec2 q1=vec2(cos(sp),sin(sp))*(.35+r)*.045,q2=vec2(cos(a*1.+r*3.+uT*.8),sin(a*1.+r*3.+uT*.8))*r*.085+uT*.004;float n=textureLod(nzT,q1+.3,0.).r,m=textureLod(nzT,q2,0.).r;
   float s=smoothstep(.42,.88,n*.62+m*.55);s*=.55+.45*sin(sp*3.);vec3 c=mix(vec3(.28,.08,.95),vec3(.10,.72,1.),n);float ed=pow(r,5.);float d=length(vW-cameraPosition),nr=smoothstep(.6,5.,d);gl_FragColor=vec4(c*(max(s,0.)*(.10+.62*r)+ed*.75+.030)*hz*nr,1.);}`}));sw.renderOrder=4;sw.frustumCulled=false;poort.add(sw);
  grp.add(poort)}

 // ---------------------------------------------------------------- sparks: one cloud of points for all light effects
 const N=MOB?520:1100,dP=new Float32Array(N*3),dC=new Float32Array(N*4),dS=new Float32Array(N*2),dl=Array.from({length:N},()=>({l:0,m:1,x:0,y:-99,z:0,vx:0,vy:0,vz:0,s:0,g:0,w:0,r:0,G:0,b:0,h:0}));let dn=0;
 const dG=new T.BufferGeometry;dG.setAttribute('position',new T.BufferAttribute(dP,3));dG.setAttribute('kl',new T.BufferAttribute(dC,4));dG.setAttribute('sz',new T.BufferAttribute(dS,2));
 const dM=new T.ShaderMaterial({...add,uniforms:{h:{value:800}},vertexShader:'attribute vec4 kl;attribute vec2 sz;varying vec4 c;varying float k;uniform float h;void main(){c=kl;k=sz.y;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=c.a>0.?clamp(sz.x*h/-m.z,1.,h*.11):0.;}',
  fragmentShader:'varying vec4 c;varying float k;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),g;if(k<.5)g=exp(-r*r*5.)-.0067;else if(k<1.5){vec2 q=abs(p);g=exp(-r*r*9.)*.8+max(0.,1.-r)*(exp(-q.x*22.)+exp(-q.y*22.))*.8;}else{float d=abs(r-.78);g=exp(-d*d*260.)*.9+(1.-smoothstep(.0,.8,r))*.10;}if(g<=0.)discard;gl_FragColor=vec4(c.rgb*max(g,0.)*c.a,1.);}'});
 const dMesh=voeg(new T.Points(dG,dM),true);dMesh.renderOrder=5;
 // a spark: place, speed, life, size, colour x strength, kind (0 glow 1 star 2 ring), fall, growth
 function vonkje(x,y,z,vx,vy,vz,l,s,kl,k=1,h=0,g=0,w=0){const d=dl[dn=(dn+1)%N];c3.set(kl);d.l=d.m=l;d.x=x;d.y=y;d.z=z;d.vx=vx;d.vy=vy;d.vz=vz;d.s=s;d.r=c3.r*k;d.G=c3.g*k;d.b=c3.b*k;d.h=h;d.g=g;d.w=w}
 const rn=a=>(random()-.5)*2*a,ver=(x,z)=>hypot(x-cam.position.x,z-cam.position.z);
 function knal(x,y,z,kl,n=26,v=5){if(ver(x,z)>130)return;vonkje(x,y,z,0,0,0,.34,.35,kl,.55,2,0,2.6);vonkje(x,y,z,0,0,0,.20,.85,kl,1.1,0,0,1.5);for(let i=0;i<n*(MOB?.6:1);i++){const a=random()*2*PI,b=rn(1),q=v*(.35+random()),r=sqrt(max(0,1-b*b));vonkje(x,y,z,cos(a)*r*q,b*q+1.6,sin(a)*r*q,.40+random()*.45,.06+random()*.10,random()<.2?0xffffff:kl,2.4,random()<.6?1:0,7)}}

 // ---------------------------------------------------------------- shots, syrup, shields, ice, light under the karts
 const bolM=new T.ShaderMaterial({uniforms:U,vertexShader:'varying vec3 vN,vW;varying vec3 p;void main(){p=position;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'uniform float uT;uniform sampler2D nzT;varying vec3 vN,vW,p;void main(){float n=texture2D(nzT,p.xy*.5+vec2(uT*.5,uT*.3)).r;float f=abs(dot(normalize(vN),normalize(cameraPosition-vW)));gl_FragColor=vec4(mix(vec3(1.,.28,.02),vec3(1.,.86,.50),smoothstep(.25,.75,n*.6+f*.6))*(1.9+1.8*f),1.);}'});
 const bol=inst(new T.IcosahedronGeometry(.17,2),bolM,24,true),ijsM=()=>new T.ShaderMaterial({uniforms:U,vertexShader:'varying vec3 vN,vW;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'uniform vec3 sunD;varying vec3 vN,vW;void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float d=abs(dot(N,V)),f=pow(1.-d,2.);vec3 R=reflect(-V,N);vec3 c=vec3(.16,.52,.95)*(.35+.6*d)+vec3(.65,.92,1.)*f*1.3+vec3(1.,.85,.65)*pow(max(dot(R,sunD),0.),30.)*4.+vec3(.45,.6,.8)*max(R.y,0.)*.5;gl_FragColor=vec4(c,1.);}'});
 const peg=inst(kristal(.075,.85),ijsM(),72,true);
 const korst=(()=>{const L=[];let q=5;const r=()=>(q=(q*16807)%2147483647)/2147483647;for(let i=0;i<15;i++){const a=i/15*2*PI+r()*.3,g=kristal(.075+r()*.06,.42+r()*.42).applyMatrix4(new T.Matrix4().compose(V(cos(a)*.62,.17+r()*.12,sin(a)*.72),new T.Quaternion().setFromEuler(new T.Euler(sin(a)*(.45+r()*.4),r()*3,-cos(a)*(.45+r()*.4),'YXZ')),S1));L.push(g)}let n=0;for(const g of L)n+=g.attributes.position.count;const p=new Float32Array(n*3),N_=new Float32Array(n*3);let o=0;for(const g of L){p.set(g.attributes.position.array,o);N_.set(g.attributes.normal.array,o);o+=g.attributes.position.array.length}const g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(N_,3));return inst(g,ijsM(),24,true)})();
 const bel=inst(new T.SphereGeometry(1.16,MOB?24:36,MOB?14:22).scale(.98,.86,1.12),new T.ShaderMaterial({...add,side:T.DoubleSide,uniforms:U,vertexShader:'varying vec3 vN,vW,p;void main(){p=position;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:'uniform float uT;uniform sampler2D nzT;varying vec3 vN,vW,p;void main(){float d=abs(dot(normalize(vN),normalize(cameraPosition-vW))),f=pow(1.-d,3.);float n=texture2D(nzT,vec2(atan(p.x,p.z)*.12,p.y*.10+uT*.03)).r,b=smoothstep(.46,.50,n)*(1.-smoothstep(.50,.54,n));gl_FragColor=vec4(mix(vec3(.10,1.,.50),vec3(.35,.95,1.),n)*(f*1.1+b*.30*(.3+f*2.)+.015),1.);}'}),24,true);bel.renderOrder=4;
 const gl=inst(new T.PlaneGeometry(3.4,3.8).rotateX(-PI/2),new T.ShaderMaterial({...add,...dek,uniforms:U,vertexShader:'attribute vec4 kl;varying vec4 c;varying vec2 u;void main(){c=kl;u=position.xz/vec2(1.7,1.9);gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}',fragmentShader:'varying vec4 c;varying vec2 u;void main(){float r=length(u);gl_FragColor=vec4(c.rgb*c.a*pow(max(0.,1.-r),1.8),1.);}'}),24,false,{kl:ia(24,4)}),glA=gl.geometry.attributes.kl;
 const strM=new T.MeshStandardMaterial({color:0xffffff,roughness:.07,metalness:0,transparent:true,depthWrite:false,...dek});{const b=strM.onBeforeCompile;strM.onBeforeCompile=s=>{Object.assign(s.uniforms,GU,{uT,nzT:U.nzT});s.vertexShader='varying vec2 vU;varying float vG;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvU=position.xz/1.2;vG=instanceMatrix[3].x*3.1+instanceMatrix[3].z;');
  s.fragmentShader=s.fragmentShader.replace('void main() {',`varying vec2 vU;varying float vG;uniform sampler2D nzT;uniform float uT;float sB,sH;vec3 sN;\nvoid main() {`).replace('#include <map_fragment>',`{float a=atan(vU.y,vU.x),r=length(vU);float q=.92+.13*sin(a*3.+vG)+.09*sin(a*5.-vG*2.)+.05*sin(a*9.+vG*3.);sB=q-r;if(sB<0.)discard;sH=smoothstep(0.,.22,sB);float w1=texture2D(nzT,vU*.10+vG*.1+vec2(uT*.002,0.)).r,w2=texture2D(nzT,vU*.10+vec2(.02,.0)+vG*.1+vec2(uT*.002,0.)).r,w3=texture2D(nzT,vU*.10+vec2(.0,.02)+vG*.1+vec2(uT*.002,0.)).r;sN=vec3(w1-w2,0.,w1-w3)*.55;
   diffuseColor.rgb=mix(vec3(.40,.125,.005),vec3(.150,.036,.0012),sH)*mix(1.,.50,smoothstep(.15,.85,sB))*(.80+w1*.4);vec2 gb=vU*5.5,ce=floor(gb);float hb=fract(sin(dot(ce,vec2(127.1,311.7))+vG)*43758.5),br=.09+.15*fract(hb*7.3);vec2 ob=fract(gb)-.5-(vec2(fract(hb*13.),fract(hb*17.))-.5)*.42;float lb=length(ob),bb=step(.66,hb)*(1.-smoothstep(br*.88,br,lb))*step(.16,sB);sN.xz+=ob/br*bb*.55;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.15,.012),bb*(.25+.6*smoothstep(br*.6,br*.9,lb)));
   diffuseColor.a=smoothstep(0.,.05,sB)*(.88+.10*sH);}`).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{float k=(1.-sH)*sH*2.6;vec2 d=normalize(vU+1e-4);normal=normalize(normal+(viewMatrix*vec4(d.x*k,0.,d.y*k,0.)).xyz+(viewMatrix*vec4(sN,0.)).xyz);}').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.55,.19,.004)*(.05+.30*(1.-sH));').replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=vec3(.74,.56,.38);')};strM.customProgramCacheKey=()=>'stroop'}
 const plM=inst(new T.PlaneGeometry(3,3).rotateX(-PI/2),strM,12,false);plM.renderOrder=1;

 // ---------------------------------------------------------------- northern lights
 let lucht=null;if(sky){lucht=new T.Mesh(new T.SphereGeometry(820,40,16,0,2*PI,.12,1.32),new T.ShaderMaterial({...add,side:T.BackSide,depthTest:true,fog:false,uniforms:U,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform float uT;uniform sampler2D nzT;varying vec3 d;void main(){vec3 v=normalize(d);float y=max(v.y,.02);vec2 p=v.xz/(y+.30);float t=uT*.0016;vec3 c=vec3(0.);for(int i=0;i<3;i++){float f=float(i);vec2 q=p*vec2(.012,.030)*(1.+f*.3)+vec2(t*(1.+f*.5),f*.37);float m=textureLod(nzT,p*.055+vec2(-t*2.5,f*.21),0.).r,n=textureLod(nzT,q+(m-.5)*.006,0.).r,e=abs(n-.5),b=(1.-smoothstep(0.,.10,e))+.35*(1.-smoothstep(0.,.32,e));c+=mix(vec3(.05,.95,.50),vec3(.50,.14,1.),clamp(y*1.9+f*.25-.25,0.,1.))*b*(.35+.75*m);}float w=smoothstep(.05,.22,y)*(1.-smoothstep(.70,.98,y));gl_FragColor=vec4(c*w*.26,1.);}'}));lucht.renderOrder=-1;lucht.frustumCulled=false;lucht.visible=false;sky.add(lucht)}

 // ---------------------------------------------------------------- rules
 let A=[P],aan=false,schot=[],plas=[],tijd=0,opP=0,waar=0,stof=0;
 const lat=a=>a===P?P.off:a.o+a.kick,vz=a=>a===P?P.u:a.v,plek=a=>1+A.filter(b=>b!==a&&b.prog>a.prog).length,naam=a=>a===P?'jou':a.n;
 function start(rv){A=[P,...rv];for(const a of A)Object.assign(a,{it:null,nn:0,rol:0,inv:2,sh:0,bst:0,spin:0,draai:0,ice:0,slow:0,wt:0,doel:null,dir:1,ijt:0,vk:0});schot=[];plas=[];tijd=0;opP=6;for(const k of kr){k.t=0;k.g=1}for(const v of vak)v.fl=0;zicht(true)}
 function zicht(v){aan=v;grp.visible=v;if(lucht)lucht.visible=v;if(!v){for(const d of dl)d.l=0;for(const a of A)Object.assign(a,{it:null,rol:0,sh:0,spin:0,draai:0,ice:0,slow:0});schot=[];plas=[]}}
 const kies=a=>{const p=plek(a),n=A.length,t=KEUS[p===1?0:p>n-2?2:1];let q=random()*t.reduce((s,x)=>s+x[1],0);for(const[k,w]of t)if((q-=w)<0)return k;return t[0][0]};
 const mee=()=>{const n=LN[P.i];return sin(P.yaw)*n.tx+cos(P.yaw)*n.tz>.2};
 const wereld=(prog,o)=>baan(prog+s0,o,q0),mond=a=>{const f=.95;return[a.x+sin(a.yaw)*f,a.y+.45,a.z+cos(a.yaw)*f]};
 function gebruik(a){const k=a.it;if(!k||a.spin>0)return false;const ik=a===P,p=mond(a);
  if(k==='vonk'){schot.push({k,van:a,prog:a.prog+1.2,o:lat(a),v:max(vz(a),6)+15,l:7,y:.5});a.it=null;if(ik||ver(a.x,a.z)<40){zoef(340,1500,.34,.10,'sawtooth');ruis(700,3200,.35,.16)}knal(p[0],p[1],p[2],SPR.vonk.kl,8,2.5)}
  else if(k==='ijs'){const n=LN[idx(a.prog+s0)],h=ik?clamp(atan2(cos(P.yaw)*n.tx-sin(P.yaw)*n.tz,sin(P.yaw)*n.tx+cos(P.yaw)*n.tz),-.12,.12):0;const v=max(vz(a),6)+24;schot.push({k,van:a,prog:a.prog+1.2,o:lat(a),vo:h*v,v,l:3.2,y:.42,b:0});if(--a.nn<=0)a.it=null;if(ik||ver(a.x,a.z)<40){blip(2450,.24,.13);blip(3680,.18,.08);ruis(5200,2600,.24,.20)}for(let i=0;i<5;i++)vonkje(p[0],p[1],p[2],rn(2),random()*2,rn(2),.35,.14,SPR.ijs.kl,2.4,1,4)}
  else if(k==='stroop'){const o=lat(a);wereld(a.prog-1.7,o);plas.push({van:a,prog:a.prog-1.7,o,x:q0.x,y:q0.y,z:q0.z,l:32,g:0});if(plas.length>12)plas.shift();a.it=null;if(ik||ver(a.x,a.z)<30){zoef(210,85,.22,.15);setTimeout(()=>zoef(170,70,.26,.14),110)}}
  else if(k==='schild'){a.sh=9;a.it=null;if(ik){blip(330,.7,.07,'triangle');blip(495,.8,.06,'triangle');blip(660,.9,.05,'triangle')}}
  else{a.ice=a.slow=0;boost(a,2.1,3.2);a.it=null}
  return true}
 function raak(a,k,van,x,y,z){if(a.inv>0||a.spin>0)return false;if(a.sh>0){a.sh=0;a.inv=.8;knal(a.x,a.y+.6,a.z,SPR.schild.kl,30,4);if(a===P||van===P){zoef(900,2600,.18,.09);if(a===P)meld('Schild hield het tegen')}return true}
  const f={vonk:.38,ijs:.72,stroop:.62}[k];a.bst=0;if(a===P){opP=max(opP,X.sport()?6:12);P.u*=f;P.v*=.4;schud(k==='vonk'?1:.5);thump(k==='vonk'?7:3);if(k==='vonk')zoef(620,90,.55,.12,'sawtooth')}else{a.v*=f;if(ver(a.x,a.z)<45)thump(k==='vonk'?4:2)}
  a.dir=random()<.5?1:-1;if(k==='vonk'){a.spin=1.15;a.inv=3.4}else if(k==='ijs'){a.ice=1.7;a.inv=3.2}else{a.slow=1.7;a.inv=2.8}knal(x,y,z,SPR[k].kl,k==='stroop'?10:34,k==='stroop'?2.5:5.5);
  if(a===P)meld(van===P?'Je eigen stroop!':`${{vonk:'Vonk',ijs:'IJspegel',stroop:'Stroop'}[k]} van ${van.n}`,k);else if(van===P){meld(`Raak! ${a.n}`,'raak');blip(988,.12,.10,'triangle');setTimeout(()=>blip(1319,.22,.10,'triangle'),90)}return true}
 // which kart lies in front of a shot
 const voor=(q,r)=>{let b=null,d=r;for(const a of A){if(a===q.van)continue;const e=a.prog-q.prog;if(e>-1&&e<d){d=e;b=a}}return b};
 function tick(h,go){if(!aan)return;tijd+=h;opP=max(0,opP-h);
  for(const a of A){a.inv=max(0,a.inv-h);a.sh=max(0,a.sh-h);a.ice=max(0,a.ice-h);a.slow=max(0,a.slow-h);a.ijt=max(0,a.ijt-h);if(a.spin>0){a.spin=max(0,a.spin-h);const p=1-a.spin/1.15;a.draai=a.dir*4*PI*(1-(1-p)**2.2);if(!a.spin)a.draai=0}
   if(a.rol>0&&(a.rol-=h)<=0){a.it=kies(a);a.nn=SPR[a.it].n||1;a.wt=1.2+random()*2.6;if(a===P){blip(1175,.10,.10,'triangle');setTimeout(()=>blip(1568,.24,.10,'triangle'),80)}}
   const o=lat(a);
   {let q=null;for(const v of vak)if(abs(wrap(a.prog+s0-v.s))<VL/2+.9&&abs(o-v.o)<v.w+.74&&(!q||abs(o-v.o)<abs(o-q.o)))q=v; // touching the panel with one wheel is enough, once per pass, and it melts ice and syrup
    if(!q)a.vk=0;else if(a.vk!==q.s&&!(a.spin>0)&&(a!==P||mee())){a.vk=q.s;a.ice=a.slow=0;boost(a,1.5,3.2);q.fl=1}}
   for(const k of kr){if(k.t>0)continue;const d=wrap(a.prog+s0-k.s);if(abs(d)<1.15&&abs(o-k.o)<1.0){k.t=a===P?3.2:.8;if(!a.it&&!(a.rol>0))a.rol=a===P?.95:.6;knal(k.x,k.y+.9,k.z,k.f%2<1?0x8a5cff:0x48c8ff,MOB?12:20,3.2);if(a===P)[784,988,1175,1568].forEach((f,i)=>setTimeout(()=>blip(f,.16,.075,'triangle'),i*48))}}
   if(a!==P&&go){ // rivals steer towards crystals and boosts and use what they have
    let b=99,doel=null;for(const v of vak){const d=wrap(v.s-a.prog-s0);if(d>2&&d<34&&d<b&&(v.s*7+a.i*3|0)%10<7){b=d;doel=v.o}}if(!a.it)for(const k of kr){if(k.t>0)continue;const d=wrap(k.s-a.prog-s0);if(d>2&&d<30&&d<b&&(floor(k.s)+a.i)%3===round(k.o/1.55)+1){b=d;doel=k.o}}a.doel=doel;
    if(a.it&&(a.wt-=h)<=0&&a.ijt<=0&&!(a.spin>0)&&!(a.ice>0)){let ja=false;const k=a.it;if(k==='vonk'||k==='ijs'){const t=voor({van:a,prog:a.prog},k==='vonk'?75:42);if(t&&t.prog-a.prog>5&&(k==='vonk'||abs(lat(t)-o)<1.5)&&(t!==P||P.inv<=0&&(opP<=0||tijd<(a.mag||0)))){ja=true;if(t===P&&opP<=0){opP=X.sport()?7:13;a.mag=tijd+1.1}}}else if(k==='stroop'){const t=A.find(b=>b!==a&&a.prog-b.prog>2.5&&a.prog-b.prog<20);ja=!!t&&(t!==P||opP<=0);if(ja&&t===P)opP=X.sport()?5:9}else if(k==='schild')ja=schot.some(q=>q.doel===a)||a.wt<-3;else ja=LN[idx(a.prog+s0+18)].k2<.012;
     if(ja){gebruik(a);a.ijt=k==='ijs'?.34:.5;if(k==='ijs'&&a.it)a.wt=.1}else if(a.wt<-14){a.it=null}}}}
  waar=0;for(const q of schot){q.l-=h;q.prog+=q.v*h;const t=voor(q,k_(q));q.doel=t;if(q.k==='vonk'){if(t){const e=t.prog-q.prog;q.v=max(q.v,vz(t)+12);q.o+=clamp(lat(t)-q.o,-h*4.5,h*4.5)*(e<30?1:.35);if(t===P&&q.van!==P)waar=max(waar,1-e/55)}else q.o+=clamp(-q.o,-h,h)*.5}else{if(t&&abs(lat(t)-q.o)<2.1){const w=t===P?1.1:2.6;q.o+=clamp(lat(t)-q.o,-h*w,h*w)}q.o+=q.vo*h;if(abs(q.o)>3.3){q.o=sign(q.o)*3.3;q.vo*=-.9;if(++q.b>2)q.l=0;wereld(q.prog,q.o);knal(q0.x,q0.y+.4,q0.z,SPR.ijs.kl,6,2);if(ver(q0.x,q0.z)<40)blip(3100,.10,.05)}}
   wereld(q.prog,q.o);q.x=q0.x;q.z=q0.z;q.yy=q0.y+q.y;q.yaw=atan2(q0.tx,q0.tz)-(q.vo||0)/q.v;
   for(const a of A){if(a===q.van)continue;if(abs(a.prog-q.prog)<1.1&&abs(lat(a)-q.o)<.92&&(a.inv<=0||a.sh>0)){if(raak(a,q.k,q.van,q.x,q.yy,q.z)){q.l=0;break}}}
   if(q.l<=0&&!q.weg){q.weg=1;knal(q.x,q.yy,q.z,SPR[q.k].kl,8,2)}}
  schot=schot.filter(q=>q.l>0);
  for(const p of plas){p.l-=h;p.g=min(1,p.g+h*3.5);for(const a of A){if(p.l<=0||a===p.van&&p.l>30.4)continue;if(abs(a.prog-p.prog-round((a.prog-p.prog)/LL)*LL)<1.15&&abs(lat(a)-p.o)<1.25&&raak(a,'stroop',p.van,p.x,p.y+.2,p.z))p.l=min(p.l,.25)}}plas=plas.filter(p=>p.l>0);
  for(const k of kr)if(k.t>0)k.t-=h}
 const k_=q=>q.k==='vonk'?95:26;

 // ---------------------------------------------------------------- picture
 const nul=()=>M.makeScale(0,0,0);
 function beeld(dt){if(!aan)return;stof+=dt;dM.uniforms.h.value=X.hoog();
  kr.forEach((k,i)=>{k.g=k.t>0?max(0,k.g-dt*9):min(1,k.g+dt*2.2);const g=k.g<1&&k.t<=0?k.g*(1+.5*sin(k.g*PI)):k.g;kA.setXY(i,g,k.f);cA.setXY(i,.25+.75*k.g,k.f)});kA.needsUpdate=cA.needsUpdate=true;
  {let ch=false;vak.forEach((v,n)=>{if(v.fl>0||v.f0){v.f0=v.fl>0;v.fl=max(0,v.fl-dt*2.6);fA[0].array.fill(v.fl,n*fA[1],(n+1)*fA[1]);ch=true}});if(ch)fA[0].needsUpdate=true}
  A.forEach((a,i)=>{const n=i,fx=sin(a.yaw),fz=cos(a.yaw),b=a.bst>0,it=a.rol>0?SPR[Object.keys(SPR)[floor(tijd*11+i)%5]]:a.it?SPR[a.it]:null,d=ver(a.x,a.z);a.licht=it?it.kl:0x1a2230;
   Q.setFromEuler(E.set(0,a.yaw,0));M.compose(p3.set(a.x,a.y+.05,a.z),Q,S1);gl.setMatrixAt(n,M);c3.set(b?0x40b4ff:it?it.kl:0x6a48ff);glA.setXYZW(n,c3.r,c3.g,c3.b,b?1.5:it?.55:.20);
   const s=a.sh>0?min(1,(9-a.sh)*5)*(a.sh<1.2?.94+.06*sin(tijd*26):1):0;if(s>0){Q.setFromEuler(E.set(0,a.yaw+tijd*.4,0));M.compose(p3.set(a.x,a.y+.52,a.z),Q,V(s,s,s))}else nul();bel.setMatrixAt(n,M);
   const k=a.ice>0?min(1,(1.7-a.ice)*9)*min(1,a.ice*5):0;if(k>0){Q.setFromEuler(E.set(0,a.yaw,0));M.compose(p3.set(a.x,a.y,a.z),Q,V(k,k,k))}else nul();korst.setMatrixAt(n,M);
   if(d<70){if(b&&!CALM)for(let j=0;j<(MOB?2:3);j++){const o=(j%2?1:-1)*.15,r=random()*.5;vonkje(a.x-fx*(.75+r)+fz*o,a.y+.27+rn(.04),a.z-fz*(.75+r)-fx*o,fx*vz(a)*.72+rn(.5),.15+random()*.6,fz*vz(a)*.72+rn(.5),.16+random()*.16,.08+random()*.10,j?0x3f9cff:0xff5ad6,1.15,random()<.3?1:0,0,.5)}
    if(a.spin>0&&random()<.7)vonkje(a.x+rn(.6),a.y+.5+random()*.5,a.z+rn(.6),rn(1.5),1.5,rn(1.5),.5,.22,0xffc860,2.6,1,2);if(a.slow>0&&random()<.6)vonkje(a.x+rn(.6),a.y+.2,a.z+rn(.6),rn(1),1.4,rn(1),.5,.16,0xe08a1a,1.6,0,6);if(a.ice>0&&random()<.6)vonkje(a.x+rn(.7),a.y+.3+random()*.6,a.z+rn(.7),rn(.4),.5,rn(.4),.7,.16,0x9fe6ff,2.2,1,.5);
    if(it&&random()<.35)vonkje(a.x-fx*.575+rn(.05),a.y+.78,a.z-fz*.575+rn(.05),fx*vz(a)*.9+rn(.3),.4,fz*vz(a)*.9+rn(.3),.45,.10,it.kl,2.4,1,0)}
   if(a.licht!==undefined)(a===P?X.pcar():a.g)?.userData.licht?.(a.licht,b?1:0)});
  for(let i=A.length;i<24;i++){nul();bel.setMatrixAt(i,M);korst.setMatrixAt(i,M);gl.setMatrixAt(i,M)}bel.instanceMatrix.needsUpdate=korst.instanceMatrix.needsUpdate=gl.instanceMatrix.needsUpdate=glA.needsUpdate=true;
  let nb=0,np=0;for(const q of schot){const d=ver(q.x,q.z);if(q.k==='vonk'&&nb<24){const s=1+.12*sin(tijd*31);Q.setFromEuler(E.set(tijd*9,tijd*7,0));M.compose(p3.set(q.x,q.yy,q.z),Q,V(s,s,s));bol.setMatrixAt(nb++,M);if(d<90){const fx=sin(q.yaw),fz=cos(q.yaw);for(let j=0;j<(MOB?2:4);j++){const r=random()*.5;vonkje(q.x-fx*r+rn(.06),q.yy+rn(.06),q.z-fz*r+rn(.06),fx*q.v*.25+rn(1.1),rn(.8)+.3,fz*q.v*.25+rn(1.1),.25+random()*.30,.07+random()*.13,random()<.3?0xffd080:0xff7a10,1.7,random()<.45?1:0,1.5)}vonkje(q.x,q.yy,q.z,fx*q.v,0,fz*q.v,.05,.75,0xff8420,.7,0)}}
   else if(q.k==='ijs'&&np<72){Q.setFromEuler(E.set(PI/2,q.yaw,0,'YXZ')).multiply(new T.Quaternion().setFromAxisAngle(V(0,1,0),tijd*14));M.compose(p3.set(q.x,q.yy,q.z),Q,S1);peg.setMatrixAt(np++,M);if(d<90&&random()<.8)vonkje(q.x+rn(.05),q.yy,q.z+rn(.05),rn(.5),.2,rn(.5),.4,.13,0xa8ecff,2.0,1,1)}}
  bol.count=nb;peg.count=np;bol.instanceMatrix.needsUpdate=peg.instanceMatrix.needsUpdate=true;
  let n=0;for(const p of plas){const g=min(p.g,p.l*4,1);M.compose(p3.set(p.x,p.y+.024,p.z),Q.identity(),V(g,1,g));plM.setMatrixAt(n++,M)}plM.count=n;plM.instanceMatrix.needsUpdate=true;
  // motes of light drifting past
  if(!CALM&&stof>.05){stof=0;const a=random()*2*PI,r=3+random()*22;const fx=sin(P.yaw)*min(22,abs(P.u)*.9),fz=cos(P.yaw)*min(22,abs(P.u)*.9),x=P.x+fx+cos(a)*r,z=P.z+fz+sin(a)*r;vonkje(x,gnd(x,z)+.4+random()*3.4,z,rn(.35),.10+random()*.25,rn(.35),2.4+random()*1.6,.055+random()*.05,random()<.5?0x9a7bff:0x6fe0ff,1.8,1)}
  if(random()<dt*14){const a=random()*2*PI;poort.updateMatrixWorld();p3.set(cos(a)*3.5,sin(a)*3.5,0).applyMatrix4(poort.matrixWorld);if(ver(p3.x,p3.z)<90)vonkje(p3.x,p3.y,p3.z,rn(.5),.5,rn(.5),1.1,.16,random()<.5?0x8a6bff:0x58d8ff,2.2,1)}
  for(let i=0;i<N;i++){const d=dl[i];if(d.l>0){d.l-=dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;d.vy-=d.g*dt;d.s+=d.w*dt}const k=d.l>0?d.l/d.m:0,j=i*3,e=i*4;dP[j]=d.x;dP[j+1]=d.l>0?d.y:-99;dP[j+2]=d.z;dC[e]=d.r;dC[e+1]=d.G;dC[e+2]=d.b;dC[e+3]=d.m>2?min(1,k*3)*min(1,(1-k)*4):k*k*(3-2*k);dS[i*2]=d.s*2;dS[i*2+1]=d.h}
  dG.attributes.position.needsUpdate=dG.attributes.kl.needsUpdate=dG.attributes.sz.needsUpdate=true}
 function applyOnlineWorld(drivers,world,renderTick){
  A=drivers;tijd=renderTick/60
  for(let i=0;i<kr.length;i++)kr[i].t=max(0,(world.pickups[i]-renderTick)/60)
  schot=[];plas=[];waar=0
  for(const shot of world.projectiles){
   const prog=shot.distance+shot.speed*clamp((renderTick-world.tick)/60,-.25,.12),o=shot.offset
   const point=wereld(prog,o),l=(shot.end-renderTick)/60
   if(shot.spell==='stroop'){
    plas.push({x:point.x,y:point.y,z:point.z,g:clamp((renderTick-shot.begin)/18,0,1),l})
   }else{
    schot.push({k:shot.spell,x:point.x,z:point.z,yy:point.y+(shot.spell==='vonk'?.5:.42),v:shot.speed,yaw:atan2(point.tx,point.tz),l})
    if(shot.owner!==P.id&&prog<P.prog)waar=max(waar,1-(P.prog-prog)/55)
   }
  }
 }
 return{applyOnlineWorld,start,stop:()=>zicht(false),tick,beeld,gebruik:()=>gebruik(P),aan:()=>aan,waar:()=>waar,tijd:()=>tijd,grp,vonkje,knal,kr,vak,schot:()=>schot,plas:()=>plas,A:()=>A,raak}}
