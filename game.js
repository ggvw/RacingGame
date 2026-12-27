import * as T from 'three';
const $=i=>document.getElementById(i),{PI,sin,cos,abs,min,max,hypot,atan2,sqrt,floor,round,random,sign,exp}=Math;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,sst=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const TOUCH=matchMedia('(pointer:coarse)').matches||/touch=1/.test(location.search)||location.hash==='#touch',MOB=TOUCH,CALM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const store={get(k,d){try{return JSON.parse(localStorage.getItem('zuilen-'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('zuilen-'+k,JSON.stringify(v))}catch{}}};
const opt=Object.assign({laps:1,steer:'duim',rij:'rust',nat:.36,auto:MOB,col:0,snd:true},store.get('opt',{}));
let seedv=7;const rnd=()=>{seedv=(seedv*16807)%2147483647;return seedv/2147483647};

// ---------------------------------------------------------------- loading
const prog={};function step(){let a=0,b=0;for(const k in prog){a+=prog[k][0];b+=prog[k][1]}$('bar').firstElementChild.style.width=(100*a/b)+'%'}
async function get(url,size){prog[url]=[0,size];const r=await fetch(url);if(!r.ok)throw Error(url);const rd=r.body.getReader(),p=[];for(;;){const{done,value}=await rd.read();if(done)break;p.push(value);prog[url][0]=min(size,prog[url][0]+value.length);step()}prog[url][0]=size;return new Blob(p)}
async function img(url,size){const b=await get(url,size);if(self.createImageBitmap)try{return await createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'})}catch{}
 const im=new Image;im.src=URL.createObjectURL(b);await im.decode();return im}
const FILES={w:['world.json',8.33e6],fa:['fac_a.jpg',.94e6],fn:['fac_n.jpg',1.09e6],ga:['gnd_a.jpg',.66e6],gn:['gnd_n.jpg',.88e6],or:['ortho.jpg',3.7e6],sky:['sky.jpg',.3e6],env:['env.jpg',.05e6],leaf:['leaf.webp',.8e6],bark:['bark.jpg',.012e6]};

const canvas=$('c');
const ren=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
ren.toneMapping=T.NoToneMapping;ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFShadowMap;ren.shadowMap.autoUpdate=false;
let PR=min(devicePixelRatio||1,MOB?1.6:2);ren.setPixelRatio(PR);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.12,1500);
scene.fog=new T.Fog(0xffffff,1,2);
{const g=v=>v.toFixed(4),C=T.ShaderChunk,sa=278/57.2958,se=14.5/57.2958;const sv=`vec3(${g(cos(se)*sin(sa))},${g(sin(se))},${g(-cos(se)*cos(sa))})`;
C.fog_pars_vertex='#ifdef USE_FOG\nvarying vec3 vFP;\n#endif';C.fog_vertex='#ifdef USE_FOG\nvFP=mvPosition.xyz;\n#endif';C.fog_pars_fragment='#ifdef USE_FOG\nvarying vec3 vFP;\n#endif';
C.fog_fragment=`#ifdef USE_FOG
 {float d=length(vFP),k=1.-exp(-pow(d*.00235,1.25));float c=max(dot(vFP/d,(viewMatrix*vec4(${sv},0.)).xyz),0.);vec3 h=mix(vec3(.40,.45,.52),vec3(.92,.66,.42),.25+.75*pow(c,2.5))+vec3(1.,.55,.2)*pow(c,14.)*.55;gl_FragColor.rgb=mix(gl_FragColor.rgb,h,min(k,.93));}
 #endif`}
const ANI=min(MOB?4:8,ren.capabilities.getMaxAnisotropy());

function arr(im,cols,rows,srgb,size=512){
 const s=(im.width/cols)|0,cv=document.createElement('canvas');cv.width=cv.height=size;const x=cv.getContext('2d',{willReadFrequently:true}),n=cols*rows,d=new Uint8Array(size*size*4*n);
 for(let i=0;i<n;i++){x.drawImage(im,(i%cols)*s,floor(i/cols)*s,s,s,0,0,size,size);d.set(x.getImageData(0,0,size,size).data,i*size*size*4)}
 const t=new T.DataArrayTexture(d,size,size,n);t.format=T.RGBAFormat;t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=ANI;if(srgb)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t}
function tex(im,srgb,maxs){let s=im;if(maxs&&im.width>maxs){s=document.createElement('canvas');s.width=maxs;s.height=round(im.height*maxs/im.width);s.getContext('2d').drawImage(im,0,0,s.width,s.height)}
 const t=new T.Texture(s);t.flipY=false;if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=ANI;t.needsUpdate=true;return t}

// ---------------------------------------------------------------- world state
let W,B,H,S,LAP,RT,SEG,TREES,SHR,LN,cum,grid=new Map(),circ=[],nLap;
const SE=14.5/57.2958,SA=278/57.2958,SUN=new T.Vector3(cos(SE)*sin(SA),sin(SE),-cos(SE)*cos(SA));
const uT={value:0},RU={rT:{value:null},rM:{value:new T.Matrix4},rOn:{value:0},uW:{value:.36}};
const f32=a=>new Float32Array(B,W._b+a[0],a[1]);
function hAt(x,z){ // world x,z -> smoothed terrain height
 const fx=clamp((x-H.x)/H.s,0,H.w-1.001),fy=clamp((-z-H.y)/H.s,0,H.h-1.001),i=fx|0,j=fy|0,u=fx-i,v=fy-j,k=j*H.w+i,d=H.d;
 return((d[k]*(1-u)+d[k+1]*u)*(1-v)+(d[k+H.w]*(1-u)+d[k+H.w+1]*u)*v)/500-10}
function surf(x,z){const i=((x-S.x)/S.s)|0,j=((-z-S.y)/S.s)|0;return i<0||j<0||i>=S.w||j>=S.h?9:S.d[j*S.w+i]}
function raised(x,z){const fx=(x-S.x)/S.s-.5,fy=(-z-S.y)/S.s-.5,i=floor(fx),j=floor(fy),u=fx-i,v=fy-j;if(i<0||j<0||i>S.w-2||j>S.h-2)return 1;const g=(a,b)=>S.d[b*S.w+a]&8?1:0;return(g(i,j)*(1-u)+g(i+1,j)*u)*(1-v)+(g(i,j+1)*(1-u)+g(i+1,j+1)*u)*v}
let RC;function humpAt(x,z){const n=RT.length/2;let b=1e9,k=0;const c=RC??0;for(let i=0;i<n;i+=1){const dx=RT[i*2]-x,dz=-RT[i*2+1]-z,d=dx*dx+dz*dz;if(d<b){b=d;k=i}}
 if(b>40)return 0;const ds=W.rl/(n-1);let i=min(max(k,1),n-2),tx=(RT[i*2+2]-RT[i*2-2]),tz=-(RT[i*2+3]-RT[i*2-1]),l=hypot(tx,tz);const s=k*ds+((x-RT[k*2])*tx+(z+RT[k*2+1])*tz)/l;
 for(const[a,e]of W.hump)if(s>a&&s<e){const r=min(1.1,(e-a)/2);return .10*clamp(min(s-a,e-s)/r,0,1)}return 0}
const gnd=(x,z,h)=>hAt(x,z)+raised(x,z)*.11+(h||0);

function chunkGeo(c,bld){const st=bld?20:16;const g=new T.BufferGeometry(),ab=new Uint8Array(B,W._b+c.v[0],c.v[1]),ib=new T.InterleavedBuffer(new Int16Array(ab.buffer,ab.byteOffset,ab.byteLength/2),st/2);
 g.setAttribute('position',new T.InterleavedBufferAttribute(ib,3,0));
 const i8=new T.InterleavedBuffer(new Int8Array(ab.buffer,ab.byteOffset,ab.byteLength),st);g.setAttribute('normal',new T.InterleavedBufferAttribute(i8,3,8,true));
 const u8=new T.InterleavedBuffer(new Uint8Array(ab.buffer,ab.byteOffset,ab.byteLength),st);
 if(bld)g.setAttribute('aU',new T.InterleavedBufferAttribute(ib,2,6));g.setAttribute('aD',new T.InterleavedBufferAttribute(u8,4,bld?16:12));
 g.setIndex(new T.BufferAttribute(new Uint32Array(B,W._b+c.i[0],c.i[1]),1));return g}

function patch(m,v0,v1,f0,fcol,frough,fnorm,extra){m.onBeforeCompile=s=>{Object.assign(s.uniforms,extra||{});
 s.vertexShader=v0+'\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+v1);
 s.fragmentShader=f0+'\n'+s.fragmentShader.replace('#include <map_fragment>',fcol).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+frough).replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+(m.userData.metal||'')).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(fnorm||'')).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+(m.userData.emis||''))};m.customProgramCacheKey=()=>m.uuid;return m}

let sun;const chunks=[],worldU={};
async function build(){
 const L={},[wb,...ims]=await Promise.all(Object.entries(FILES).map(([k,[u,s]])=>k==='w'?get(u,s):img(u,s)));
 ['fa','fn','ga','gn','or','sky','env','leaf','bark'].forEach((k,i)=>L[k]=ims[i]);
 $('lt').textContent='Huizen, bomen en klinkers worden neergezet';await new Promise(r=>setTimeout(r,30));
 const bs=JSON.parse(await wb.text()).map(q=>atob(q)),u8=new Uint8Array(bs.reduce((a,q)=>a+q.length,0));{let o=0;for(const q of bs)for(let i=0;i<q.length;i++)u8[o++]=q.charCodeAt(i)}
 B=await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
 const jl=new Uint32Array(B,0,1)[0];W=JSON.parse(new TextDecoder().decode(new Uint8Array(B,4,jl)));W._b=4+jl;
 H={...W.H,d:new Uint16Array(B,W._b+W.H.o[0],W.H.o[1])};S={...W.S,d:new Uint8Array(B,W._b+W.S.o[0],W.S.o[1])};
 LAP=f32(W.lap);RT=f32(W.route);SEG=f32(W.segs);TREES=f32(W.trees);SHR=f32(W.shrubs);
 W.rl=0;for(let i=1;i<RT.length/2;i++)W.rl+=hypot(RT[i*2]-RT[i*2-2],RT[i*2+1]-RT[i*2-1]);
 // sky + light
 {const E=L.env,c=document.createElement('canvas');c.width=E.width;c.height=E.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(E,0,0);const q=x.getImageData(0,0,c.width,c.height).data,w=c.width,h=c.height,o=new Uint16Array(w*h*4),lut=[...Array(256)].map((_,i)=>T.DataUtils.toHalfFloat((i/255)**2.2*1.6)),one=T.DataUtils.toHalfFloat(1);for(let j=0;j<h;j++)for(let i=0;i<w;i++){const k=(j*w+i)*4,m=((h-1-j)*w+i)*4;o[m]=lut[q[k]];o[m+1]=lut[q[k+1]];o[m+2]=lut[q[k+2]];o[m+3]=one}
 const et=new T.DataTexture(o,w,h,T.RGBAFormat,T.HalfFloatType);et.mapping=T.EquirectangularReflectionMapping;et.minFilter=et.magFilter=T.LinearFilter;et.wrapS=T.RepeatWrapping;et.needsUpdate=true;const pm=new T.PMREMGenerator(ren);scene.environment=pm.fromEquirectangular(et).texture;scene.environmentIntensity=.95;pm.dispose()}
 const st=tex(L.sky,false);st.wrapS=T.RepeatWrapping;
 const skyM=new T.Mesh(new T.SphereGeometry(1200,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{t:{value:st},sd:{value:SUN}},vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 d;uniform sampler2D t;uniform vec3 sd;
 void main(){vec3 n=normalize(d);vec2 uv=vec2(atan(n.x,-n.z)/6.2831853+.5,.5-asin(clamp(n.y,-1.,1.))/3.14159265);vec3 c=pow(textureGrad(t,uv,vec2(.0003,0.),vec2(0.,.0003)).rgb,vec3(2.2))*1.6;float s=max(dot(n,sd),0.);c+=vec3(1.,.74,.42)*(smoothstep(.99985,.99994,s)*26.+pow(s,900.)*3.+pow(s,90.)*.45);gl_FragColor=vec4(c,1.);}`}));skyM.renderOrder=-1;skyM.frustumCulled=false;scene.add(skyM);worldU.sky=skyM;
 sun=new T.DirectionalLight(0xffb877,6.4);sun.castShadow=true;const ss=MOB?1536:3072,sr=MOB?46:64;sun.shadow.mapSize.set(ss,ss);Object.assign(sun.shadow.camera,{left:-sr,right:sr,top:sr,bottom:-sr,near:1,far:330});sun.shadow.bias=-.0004;sun.shadow.normalBias=.05;sun.shadow.radius=1.6;sun.userData.r=sr;scene.add(sun,sun.target);
 const gA=arr(L.ga,4,3,true),gN=arr(L.gn,4,3,false),fA=arr(L.fa,4,5,true),fN=arr(L.fn,4,5,false),or=tex(L.or,true,MOB?2048:3840);
 const bb=W.bbox,oU={oT:{value:or},bb:{value:new T.Vector4(bb[0],bb[1],bb[2]-bb[0],bb[3]-bb[1])}};
 const noise=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
 vec3 ortho(vec2 w){return texture2D(oT,vec2((w.x-bb.x)/bb.z,1.-(-w.y-bb.y)/bb.w)).rgb;}`;
 // ground
 const gm=patch(new T.MeshStandardMaterial({roughness:1}),'attribute vec4 aD;varying vec3 vW;varying vec4 vD;','vW=(modelMatrix*vec4(transformed,1.)).xyz;vD=aD;',
 `precision highp sampler2DArray;uniform sampler2DArray gA,gN;uniform sampler2D oT;uniform vec4 bb;varying vec3 vW;varying vec4 vD;${noise}
 uniform sampler2D rT;uniform mat4 rM;uniform float rOn,uW;float pud,dmp;const float SC[12]=float[12](.42,.36,.62,.6,.83,.4,.45,.5,.4,1.,.3,.35);vec3 gn;float gr;vec2 gax;`,
 `int L=int(vD.x+.5);float an=vD.y*3.14159265/255.;vec2 ax=vec2(cos(an),-sin(an));gax=ax;vec2 bx=vec2(ax.y,-ax.x);
 vec2 p=vW.xz;vec2 uv=vec2(dot(p,bx),dot(p,ax))*SC[L];
 if(L==9){vec3 c=ortho(p);diffuseColor.rgb=c*1.05;gn=vec3(.5,.5,.95);}
 else{vec3 c=texture(gA,vec3(uv,float(L))).rgb;gn=texture(gN,vec3(uv,float(L))).rgb;float n=vn(p*.16)*.6+vn(p*.9)*.4;c*=.86+.28*n;c*=vD.z/128.;
  if(L==5){c*=vec3(1.45,1.28,1.25);c=mix(c,c*vec3(1.25,1.12,.8),smoothstep(.5,.85,vn(p*.07+9.)));}
  if(L<4){float g=vn(p*.35+3.);c*=mix(1.,.9,smoothstep(.55,.9,g));}
  if(L==0||L==2)c*=1.06;
  if(L<5||L==11||L==7){float q=vn(p*.21+4.)*.5+vn(p*.83)*.32+vn(p*3.1)*.18;float road=L<4?1.:.55;float on=step(.01,uW);pud=smoothstep(.715,.745,q)*step(float(L),3.5)*on*.85;dmp=road*smoothstep(.34,.66,q+.10*(1.-gn.z))*uW;float cr=0.;if(L<2){vec2 g=p*.55+vec2(vn(p*1.7),vn(p*1.7+7.))*.9;cr=1.-smoothstep(.0,.028,abs(vn(g)-.5));cr*=smoothstep(.45,.7,vn(p*.09+2.));}c*=1.-.5*cr;c*=mix(1.,.50,dmp);c*=mix(1.,.62,pud);}
  diffuseColor.rgb=c;}`,'roughnessFactor=mix(clamp(gn.z,.3,1.),.36,dmp*.9);roughnessFactor=mix(roughnessFactor,.07,pud);',`{vec2 q=(gn.xy*2.-1.);vec3 wn=vec3(gax.y*q.x+gax.x*q.y,0.,-gax.x*q.x+gax.y*q.y);normal=normalize(normal+(viewMatrix*vec4(wn,0.)).xyz*.9*(1.-.97*pud));}`,{gA:{value:gA},gN:{value:gN},...oU,...RU});
 {const f=gm.onBeforeCompile;gm.onBeforeCompile=q=>{f(q);q.fragmentShader=q.fragmentShader.replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nif(rOn>.5)reflectedLight.indirectSpecular*=1.-max(pud,dmp*.7);').replace('#include <opaque_fragment>',`if(rOn>.5&&dmp>.02){vec3 V=normalize(cameraPosition-vW);vec2 rp=(vec2(vn(vW.xz*5.),vn(vW.xz*5.+9.))-.5)*.012+(gn.xy*2.-1.)*.10*(1.-pud);vec4 q=rM*vec4(vW,1.);vec2 u=q.xy/q.w+rp;float ld=mix(3.4,.6,pud);vec3 r=textureLod(rT,u,ld).rgb;if(pud<.9)r=(r+textureLod(rT,u+vec2(0.,.03),ld).rgb+textureLod(rT,u+vec2(0.,-.03),ld).rgb+textureLod(rT,u+vec2(0.,.065),ld).rgb)*.25;
  float F=.025+.975*pow(1.-clamp(V.y,0.,1.),5.);float am=mix(dmp*.55,.9,pud)*F;am*=smoothstep(140.,70.,length(cameraPosition-vW));outgoingLight=outgoingLight*(1.-am)+min(r,vec3(6.))*am;}
 #include <opaque_fragment>`)}}
 // buildings
 const bmat=new T.MeshStandardMaterial({roughness:1,metalness:0,side:T.DoubleSide});bmat.userData.metal='metalnessFactor=glass*.5;';bmat.userData.emis='totalEmissiveRadiance+=winL;';
 patch(bmat,'attribute vec2 aU;attribute vec4 aD;varying vec2 vU;varying vec3 vW;varying vec3 vNw;varying vec4 vD;','vU=aU/256.;vW=(modelMatrix*vec4(transformed,1.)).xyz;vD=aD;vNw=normal;',
 `precision highp sampler2DArray;uniform sampler2DArray fA,fN;uniform sampler2D oT;uniform vec4 bb;varying vec2 vU;varying vec3 vW;varying vec3 vNw;varying vec4 vD;${noise}
 float glass,rgh;vec2 fnn;vec3 winL;`,
 `glass=0.;winL=vec3(0.);rgh=.88;fnn=vec2(0.);vec3 tint=vD.yzw/255.;tint*=tint;float L=vD.x;
 if(L>250.){vec3 c=ortho(vW.xz);float sl=1.-abs(vNw.y);float w=vU.y;if(w>.01){float l0=pow(max(vU.x*256./255.,.05),2.2);float rel=clamp(dot(c,vec3(.33))/l0,.45,1.7);c=mix(c,tint*sqrt(rel),clamp(w,0.,1.));}float lum=dot(c,vec3(.33));
  c=max(mix(vec3(lum),c,1.35),0.)*mix(1.,.86,step(.12,sl))*1.05;if(sl>.08){vec2 hd=normalize(vNw.xz+1e-4);float a=vW.y/max(sqrt(1.-vNw.y*vNw.y),.2)*3.1;float b=dot(vW.xz,vec2(-hd.y,hd.x))*4.4;float fa=1.-smoothstep(.15,.6,fwidth(a));float wv=sin(b*6.2832)*.5+.5;c*=mix(1.,(.72+.36*smoothstep(0.,.35,fract(a)))*(.86+.2*wv),fa);fnn=vec2(cos(b*6.2832)*.22,(.5-fract(a))*.35)*fa;}
  diffuseColor.rgb=c;rgh=.82;}
 else{float lay=L+.5;lay=floor(lay);vec2 u=vU;if(lay<11.5&&u.y>=1.)lay+=1.;else if(lay>15.5&&lay<16.5&&u.y>=1.)lay=7.;
  vec2 dx=dFdx(vU),dy=dFdy(vU);if(lay<11.5&&h21(vec2(floor(u.x),floor(u.y)+floor(vW.x*.03)))>.5&&u.y>=1.){u.x=1.-fract(u.x);dx.x=-dx.x;dy.x=-dy.x;}
  vec3 c=textureGrad(fA,vec3(u,lay),dx,dy).rgb,n=textureGrad(fN,vec3(u,lay),dx,dy).rgb;float m=n.z;fnn=(n.xy*2.-1.);
  float br=smoothstep(.7,.9,m);glass=1.-smoothstep(.12,.3,m);
  float solid=step(11.5,lay)*step(lay,14.5);vec3 tc=c*tint*1.75;c=mix(c,tc,max(br,solid));
  if(lay<11.5&&glass<.5&&br<.5&&h21(floor(vU*vec2(1.,.5))+floor(vW.xz*.12))>.62&&c.b<c.r+.02)c*=vec3(.92,.94,.97);
  float hgt=vU.y*2.85;c*=mix(.62,1.,smoothstep(0.,1.1,hgt));c*=.9+.2*vn(vec2(vU.x*1.7+vW.x*.1,vU.y*.8));
  diffuseColor.rgb=c;rgh=mix(mix(.55,.92,br),.04,glass);if(lay<11.5||lay>15.5){float hh=h21(floor(vU)+floor(vW.xz*.09)*3.);if(hh>.80)winL=glass*c*vec3(3.4,1.9,.8)*(1.+(hh-.8)*4.)+glass*vec3(.10,.05,.015);}}`,
 'roughnessFactor=rgh;',`{vec3 wn=normalize(vNw);vec3 tx=normalize(vec3(wn.z,0.,-wn.x)+1e-5);vec3 ty=vec3(0.,1.,0.);normal=normalize(normal+(viewMatrix*vec4(tx*fnn.x+ty*fnn.y,0.)).xyz*(gl_FrontFacing?1.:-1.)*.95);if(glass>.5){normal=normalize(normal+(viewMatrix*vec4(tx*(vn(vU*3.)-.5)+ty*(vn(vU*3.+7.)-.5),0.)).xyz*.06);}}`,{fA:{value:fA},fN:{value:fN},...oU});
 const pmA=new T.MeshStandardMaterial({color:0xe2e0d8,roughness:.6,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
 patch(pmA,'varying vec3 vW;','vW=(modelMatrix*vec4(transformed,1.)).xyz;',`varying vec3 vW;uniform sampler2D oT;uniform vec4 bb;${noise}`,'{float w=vn(vW.xz*9.)*.6+vn(vW.xz*31.)*.4;diffuseColor.rgb*=.62+.5*w;}','','',oU);
 const wm=new T.MeshStandardMaterial({color:0x223328,roughness:.07,metalness:.25});
 patch(wm,'varying vec3 vW;','vW=(modelMatrix*vec4(transformed,1.)).xyz;',`varying vec3 vW;uniform float uT;uniform sampler2D oT;uniform vec4 bb;${noise}`,'','',`{vec2 p=vW.xz;float t=uT;vec2 g=vec2(vn(p*1.3+t*.5)-vn(p*1.3+vec2(.3,0.)+t*.5),vn(p*1.3+t*.4)-vn(p*1.3+vec2(0.,.3)+t*.4))+.5*vec2(vn(p*3.7-t*.8)-vn(p*3.7+vec2(.3,0.)-t*.8),vn(p*3.7-t)-vn(p*3.7+vec2(0.,.3)-t));normal=normalize(normal+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz*.35);}`,{...oU,uT});
 const add=(list,mat,bld,cast,ord)=>{for(const c of list){const m=new T.Mesh(chunkGeo(c,bld),mat);m.scale.setScalar(1/200);m.position.set(...c.o);m.castShadow=cast;m.receiveShadow=true;m.matrixAutoUpdate=false;m.updateMatrix();m.updateMatrixWorld();m.geometry.computeBoundingSphere();m.renderOrder=ord||0;scene.add(m);chunks.push(m);if(!bld)noRefl.push(m)}};
 add(W.ground,gm,0,false);add(W.bld,bmat,1,true);add(W.paint,pmA,0,false,1);add(W.water,wm,0,false);
 // colliders
 const put=(s)=>{const x0=floor(min(s[0],s[2])/8),x1=floor(max(s[0],s[2])/8),y0=floor(min(s[1],s[3])/8),y1=floor(max(s[1],s[3])/8);for(let i=x0;i<=x1;i++)for(let j=y0;j<=y1;j++){const k=i*4096+j;(grid.get(k)||grid.set(k,[]).get(k)).push(s)}};W.put=put;
 for(let i=0;i<SEG.length;i+=4)put([SEG[i],-SEG[i+1],SEG[i+2],-SEG[i+3]]);
 const pc=(x,z,r,t)=>put([x,z,x,z,r,t||0]);
 for(let i=0;i<TREES.length;i+=7)if(TREES[i+6])pc(TREES[i],-TREES[i+1],.14+TREES[i+3]*.016);
 for(const l of W.lamps)pc(l[0],-l[1],.12);for(const l of W.bol)pc(l[0],-l[1],.12);for(const l of W.bins)pc(l[0],-l[1],.6);for(const l of W.bench)pc(l[0],-l[1],.6);
 for(const c of W.cars){const L_=c[4]===2?1.5:1.25;for(const k of[-1,0,1])pc(c[0]+cos(c[3])*k*L_,-(c[1]+sin(c[3])*k*L_),.9)}
 pc(W.cs[0],-W.cs[1],9.6);pc(W.cw[0],-W.cw[1],0.1);
 // lap
 nLap=LAP.length/2;LN=[];cum=[0];for(let i=0;i<nLap;i++)LN.push({x:LAP[i*2],z:-LAP[i*2+1]});
 for(let i=0;i<nLap;i++){const a=LN[(i+nLap-1)%nLap],b=LN[(i+1)%nLap],l=hypot(b.x-a.x,b.z-a.z);LN[i].tx=(b.x-a.x)/l;LN[i].tz=(b.z-a.z)/l}
 for(let i=0;i<nLap;i++){const a=LN[i],b=LN[(i+1)%nLap];cum.push(cum[i]+hypot(b.x-a.x,b.z-a.z));a.k=abs(a.tx*b.tz-a.tz*b.tx)/2}
 W.ll=cum[nLap];for(let i=0;i<nLap;i++){let k=0;for(let j=-2;j<3;j++)k+=LN[(i+j+nLap)%nLap].k;LN[i].k2=k/5}profile();
 nature(L);furniture();cars();
}
// ---------------------------------------------------------------- merge helper
function merge(list){let n=0,k=0;for(const[g]of list){n+=g.attributes.position.count;k+=g.index?g.index.count:g.attributes.position.count}
 const p=new Float32Array(n*3),q=new Float32Array(n*3),u=new Float32Array(n*2),c=new Float32Array(n*3),ix=new Uint32Array(k);let o=0,oi=0;
 for(const[g,m,col]of list){const G=g.clone();if(m)G.applyMatrix4(m);const N=G.attributes.position.count;p.set(G.attributes.position.array,o*3);q.set(G.attributes.normal.array,o*3);if(G.attributes.uv)u.set(G.attributes.uv.array,o*2);const cc=new T.Color(col??0xffffff);for(let i=0;i<N;i++)cc.toArray(c,(o+i)*3);if(G.index)for(let i=0;i<G.index.count;i++)ix[oi++]=G.index.array[i]+o;else for(let i=0;i<N;i++)ix[oi++]=i+o;o+=N}
 const r=new T.BufferGeometry();r.setAttribute('position',new T.BufferAttribute(p,3));r.setAttribute('normal',new T.BufferAttribute(q,3));r.setAttribute('uv',new T.BufferAttribute(u,2));r.setAttribute('color',new T.BufferAttribute(c,3));r.setIndex(new T.BufferAttribute(ix,1));return r}
const M4=(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new T.Vector3(sx,sy,sz));
const box=(w,h,d)=>new T.BoxGeometry(w,h,d),cyl=(a,b,h,s=8,o=false)=>new T.CylinderGeometry(a,b,h,s,1,o);

// ---------------------------------------------------------------- trees and shrubs
const veg={};
function tube(a,b,ra,rb,s=6){const d=new T.Vector3().subVectors(b,a),g=new T.CylinderGeometry(rb,ra,d.length(),s,1,true);const m=new T.Matrix4().compose(new T.Vector3().addVectors(a,b).multiplyScalar(.5),new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()),new T.Vector3(1,1,1));return[g,m]}
function leaves(n,size,f,half){ // cards on an ellipsoid shell, normals point outwards for soft light
 const p=[],q=[],u=[],ix=[],c=[];let o=0;for(let i=0;i<n;i++){const[ctr,nrm,s,sh]=f(i,n);const a=new T.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).normalize(),e=new T.Vector3().crossVectors(a,nrm).normalize(),g=new T.Vector3().crossVectors(e,a).normalize(),R=size*s;
  for(const[x,y]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const v=ctr.clone().addScaledVector(e,x*R).addScaledVector(g,y*R*(half?1:.85));if(!half)v.y=ctr.y+(v.y-ctr.y)*.42;p.push(v.x,v.y,v.z);const w=nrm.clone().multiplyScalar(1).add(new T.Vector3(0,.25,0)).normalize();q.push(w.x,w.y,w.z);u.push(half*.5+(x*.5+.5)*.5,y*.5+.5);c.push(sh,sh,sh)}ix.push(o,o+1,o+2,o,o+2,o+3);o+=4}
 const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(p,3));G.setAttribute('normal',new T.Float32BufferAttribute(q,3));G.setAttribute('uv',new T.Float32BufferAttribute(u,2));G.setAttribute('color',new T.Float32BufferAttribute(c,3));G.setIndex(ix);return G}
function nature(L){
 const lt=tex(L.leaf,true);lt.wrapS=lt.wrapT=T.ClampToEdgeWrapping;const bt=tex(L.bark,true);bt.wrapS=bt.wrapT=T.RepeatWrapping;bt.repeat.set(3,8);
 const lm=new T.MeshStandardMaterial({map:lt,alphaTest:.42,side:T.DoubleSide,roughness:.72,vertexColors:true,alphaToCoverage:true});
 lm.onBeforeCompile=s=>{s.uniforms.uT=uT;s.uniforms.sd={value:SUN};s.vertexShader='uniform float uT;varying vec3 vP;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 #ifdef USE_INSTANCING
 vec3 ip=vec3(instanceMatrix[3]);float sw=sin(uT*1.3+ip.x*.4+position.y*3.)*.012+sin(uT*3.7+position.x*9.+ip.z)*.006;transformed.x+=sw;transformed.z+=sw*.7;
 #endif`);
 s.fragmentShader='uniform vec3 sd;\n'+s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;').replace('#include <emissivemap_fragment>','{vec3 ls=(viewMatrix*vec4(sd,0.)).xyz;float b=max(0.,dot(normalize(vViewPosition),-ls));totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.4,1.12,.42)*(.05+.60*pow(b,2.5));}')};
 const bm=new T.MeshStandardMaterial({map:bt,roughness:.95});
 const kinds=[];for(let k=0;k<3;k++){const V=(x,y,z)=>new T.Vector3(x,y,z),parts=[],trunkR=.055;const top=V((rnd()-.5)*.1,.42,(rnd()-.5)*.1);parts.push(tube(V(0,-.02,0),top,trunkR*1.25,trunkR*.85,8));parts.push(tube(top,V(top.x*2,.82,top.z*2),trunkR*.8,.012,6));
  const blobs=[];for(let i=0;i<8;i++){const a=i*2.4+k,r=.45+rnd()*.2,y=.52+rnd()*.3,e=V(cos(a)*r,y,sin(a)*r);parts.push(tube(V(top.x,.3+i*.03,top.z),e,trunkR*.45,.01,5));blobs.push([e,.36+rnd()*.12])}
  blobs.push([V(0,.84,0),.42],[V(.1,.66,0),.5]);
  const f=(i,n)=>{const[b,r]=blobs[i%blobs.length],d=V(rnd()-.5,(rnd()-.42),rnd()-.5).normalize(),rr=r*(.55+.45*sqrt(rnd()));const c=V(b.x+d.x*rr,b.y+d.y*rr*.40,b.z+d.z*rr);const o=V(c.x,(c.y-.62)*2.2,c.z);const l=o.length();const nn=o.clone().normalize();return[c,nn,.8+rnd()*.5,clamp(.42+.62*l+(c.y-.62)*.5,.34,1.15)*(.9+rnd()*.2)]};
  const s0=seedv;const hi=leaves(MOB?170:300,MOB?.25:.205,f,0);const lo=leaves(MOB?44:66,.42,f,0);
  const tb=merge(parts);const tl=merge([tube(V(0,0,0),V(top.x,.6,top.z),trunkR*1.2,trunkR*.5,5)]);
  const N=MOB?90:160,mk=(g,m,n,cs)=>{const q=new T.InstancedMesh(g,m,n);q.instanceMatrix.setUsage(T.DynamicDrawUsage);q.setColorAt(0,new T.Color(1,1,1));q.instanceColor.setUsage(T.DynamicDrawUsage);q.count=0;q.frustumCulled=false;q.castShadow=cs;q.receiveShadow=true;scene.add(q);return q};
  kinds.push({hl:mk(hi,lm,N,true),hb:mk(tb,bm,N,true),ll:mk(lo,lm,900,false),lb:mk(tl,bm,900,false)})}
 veg.kinds=kinds;
 veg.list=[];for(let i=0;i<TREES.length;i+=7){const x=TREES[i],z=-TREES[i+1],h=TREES[i+3],r=TREES[i+4],g=.85+rnd()*.3;veg.list.push({x,z,h,r,k:TREES[i+5],m:M4(x,TREES[i+2]-.1,z,0,rnd()*6.28,0,r/.9,h/1.02,r/.9),c:new T.Color(g*(.88+rnd()*.3),g,g*(.85+rnd()*.3))})}
 const sg=leaves(MOB?26:40,.42,()=>{const d=new T.Vector3(rnd()-.5,rnd()*.55,rnd()-.5).normalize();return[new T.Vector3(d.x*.5,.12+d.y*.55,d.z*.5),d,.8+rnd()*.4,.5+d.y*.55+rnd()*.1]},1);
 veg.sh=new T.InstancedMesh(sg,lm,600);veg.sh.setColorAt(0,new T.Color(1,1,1));veg.sh.count=0;veg.sh.frustumCulled=false;veg.sh.receiveShadow=true;veg.sh.castShadow=!MOB;scene.add(veg.sh);
 veg.shl=[];for(let i=0;i<SHR.length;i+=4){const s=SHR[i+3];veg.shl.push({x:SHR[i],z:-SHR[i+1],m:M4(SHR[i],SHR[i+2]-.05,-SHR[i+1],0,rnd()*6.28,0,s*1.15,s*1.05,s*1.15),c:new T.Color().setHSL(.2+rnd()*.1,.35,.62+rnd()*.25)})}
}
const dyn=[];// {list,mesh[],r}
let lodT=0;
function lod(force){const cx=cam.position.x,cz=cam.position.z,d=new T.Vector3();cam.getWorldDirection(d);const hr=MOB?48:80,far=MOB?330:620;
 for(const k of veg.kinds)k.a=k.b=0;
 for(const t of veg.list){const dx=t.x-cx,dz=t.z-cz,q=hypot(dx,dz);if(q>far)continue;const f=dx*d.x+dz*d.z;const k=veg.kinds[t.k];if(q<hr&&(f>-30)){if(k.a<k.hl.instanceMatrix.count){k.hl.setMatrixAt(k.a,t.m);k.hl.setColorAt(k.a,t.c);k.hb.setMatrixAt(k.a++,t.m)}}else if(f>q*.25&&k.b<900){k.ll.setMatrixAt(k.b,t.m);k.ll.setColorAt(k.b,t.c);k.lb.setMatrixAt(k.b++,t.m)}}
 for(const k of veg.kinds){k.hl.count=k.hb.count=k.a;k.ll.count=k.lb.count=k.b;for(const m of[k.hl,k.hb,k.ll,k.lb]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}
 let n=0;const sr=MOB?70:120;for(const t of veg.shl){const dx=t.x-cx,dz=t.z-cz;if(n<600&&dx*dx+dz*dz<sr*sr&&dx*d.x+dz*d.z>-12){veg.sh.setMatrixAt(n,t.m);veg.sh.setColorAt(n++,t.c)}}veg.sh.count=n;veg.sh.instanceMatrix.needsUpdate=true;veg.sh.instanceColor.needsUpdate=true;
 for(const e of dyn){let n=0;for(const t of e.list){const dx=t.x-cx,dz=t.z-cz;if(n<e.max&&dx*dx+dz*dz<e.r*e.r&&dx*d.x+dz*d.z>-14){for(const m of e.mesh)m.setMatrixAt(n,t.m);if(t.c)e.mesh[0].setColorAt(n,t.c);n++}}for(const m of e.mesh){m.count=n;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}
}
function inst(geos,list,r,maxn,cast=true){const mesh=geos.map(([g,m],i)=>{const q=new T.InstancedMesh(g,m,min(maxn,list.length)||1);q.frustumCulled=false;q.castShadow=cast;q.receiveShadow=true;q.count=0;if(list[0]&&list[0].c&&i===0)q.setColorAt(0,new T.Color(1,1,1));scene.add(q);return q});dyn.push({list,mesh,r,max:maxn})}

// ---------------------------------------------------------------- mirror pass for the wet road
const VC=new T.PerspectiveCamera();VC.matrixAutoUpdate=true;let RT_,A_,BL_=[],TIER=0;
function mirror(){const d=new T.Vector3;cam.getWorldDirection(d);const f=hypot(d.x,d.z)||1,h=hAt(cam.position.x+d.x/f*11,cam.position.z+d.z/f*11)+.01;VC.position.set(cam.position.x,2*h-cam.position.y,cam.position.z);const up=new T.Vector3(0,1,0).applyQuaternion(cam.quaternion);VC.up.set(up.x,-up.y,up.z);VC.lookAt(cam.position.x+d.x,2*h-(cam.position.y+d.y),cam.position.z+d.z);VC.projectionMatrix.copy(cam.projectionMatrix);VC.projectionMatrixInverse.copy(cam.projectionMatrixInverse);VC.updateMatrixWorld();VC.matrixWorldInverse.copy(VC.matrixWorld).invert();
 RU.rM.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(VC.projectionMatrix).multiply(VC.matrixWorldInverse);
 const off=[];for(const m of noRefl)if(m.visible){m.visible=false;off.push(m)}const su=ren.shadowMap.needsUpdate;ren.shadowMap.needsUpdate=false;const y=worldU.sky.position.y;worldU.sky.position.copy(VC.position);
 RU.rOn.value=0;ren.setRenderTarget(RT_);ren.clear();ren.render(scene,VC);ren.setRenderTarget(null);worldU.sky.position.copy(cam.position);for(const m of off)m.visible=true;ren.shadowMap.needsUpdate=su}
const noRefl=[];
// ---------------------------------------------------------------- film look: bloom, haze, grade, grain, speed blur
const fsG=new T.BufferGeometry;fsG.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));const fsC=new T.OrthographicCamera(-1,1,1,-1,0,1),fsM=new T.Mesh(fsG);fsM.frustumCulled=false;const fsS=new T.Scene;fsS.add(fsM);
const pass=(f,u)=>new T.ShaderMaterial({depthTest:false,depthWrite:false,fog:false,uniforms:u,vertexShader:'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;\n'+f});
const pB=pass(`uniform sampler2D t;uniform vec2 p;uniform float th;void main(){vec3 c=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)<.5?-1.:1.);vec3 s=min(texture2D(t,u+o*p).rgb,vec3(20.));float l=max(s.r,max(s.g,s.b));float k=1./(1.+l*.25);s*=th>0.?smoothstep(th,th*2.2,l):1.;c+=s*k;w+=k;}gl_FragColor=vec4(c/w,1.);}`,{t:{value:null},p:{value:new T.Vector2},th:{value:0}});
const pU=pass(`uniform sampler2D t,b;uniform vec2 p;void main(){vec3 c=texture2D(t,u).rgb*4.;c+=(texture2D(t,u+vec2(p.x,0.)).rgb+texture2D(t,u-vec2(p.x,0.)).rgb+texture2D(t,u+vec2(0.,p.y)).rgb+texture2D(t,u-vec2(0.,p.y)).rgb)*2.;c+=texture2D(t,u+p).rgb+texture2D(t,u-p).rgb+texture2D(t,u+vec2(p.x,-p.y)).rgb+texture2D(t,u+vec2(-p.x,p.y)).rgb;gl_FragColor=vec4(c/16.+texture2D(b,u).rgb,1.);}`,{t:{value:null},b:{value:null},p:{value:new T.Vector2}});
const pF=pass(`uniform sampler2D t,b;uniform vec4 k;uniform vec2 r;uniform vec3 sp;
 vec3 film(vec3 x){x*=1.02;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
 float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract(p.x*p.y);}
 void main(){vec2 c=u-vec2(.5,.52);float a=r.x/r.y;vec2 q=c*vec2(a,1.);float d=length(q);vec3 o;float m=k.x*smoothstep(.20,.75,d);
  if(m>.0008){vec2 cp=(u-vec2(.5,.33))*vec2(a,1.)*vec2(1.,.9);m*=smoothstep(.16,.34,length(cp));o=vec3(0.);float j=h(u*r+k.y);for(int i=0;i<7;i++){o+=min(texture2D(t,u-c*m*(float(i)+j)/7.).rgb,vec3(12.));}o/=7.;}else o=texture2D(t,u).rgb;
  vec3 g=texture2D(b,u).rgb;o+=g*.16;
  if(sp.z>0.){vec2 s=(u-sp.xy)*vec2(a,1.);o+=vec3(1.,.62,.30)*exp(-dot(s,s)*5.)*.16*sp.z;}
  o*=k.z;o=film(o);float l=dot(o,vec3(.27,.6,.13));o=mix(vec3(l),o,.88);o=mix(o*vec3(.955,.99,1.055)+vec3(.004,.007,.013),o*vec3(1.035,1.0,.945),smoothstep(.10,.62,l));
  o=pow(max(o,0.),vec3(1./2.2));o=mix(o,o*o*(3.-2.*o),.22);o*=1.-.30*smoothstep(.45,1.15,d);o+=(h(u*r+k.y*7.)-.5)*.026;gl_FragColor=vec4(o,1.);}`,{t:{value:null},b:{value:null},k:{value:new T.Vector4(0,0,1,0)},r:{value:new T.Vector2},sp:{value:new T.Vector3}});
function targets(){const w=floor(innerWidth*PR),h=floor(innerHeight*PR);A_?.dispose();RT_?.dispose();BL_.forEach(r=>r.dispose());const o={type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false};A_=new T.WebGLRenderTarget(w,h,{...o,depthBuffer:true,samples:4});const k=(MOB?.42:.6);RT_=new T.WebGLRenderTarget(max(64,floor(w*k)),max(64,floor(h*k)),{...o,depthBuffer:true,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});RU.rT.value=RT_.texture;BL_=[4,8,16,32].map(d=>new T.WebGLRenderTarget(max(2,floor(w/d)),max(2,floor(h/d)),o));BL_.push(...[8,4,2].map((_,i)=>new T.WebGLRenderTarget(BL_[2-i].width,BL_[2-i].height,o)))}
function blit(m,to){fsM.material=m;ren.setRenderTarget(to);ren.render(fsS,fsC)}
function post(dt){ren.setRenderTarget(A_);ren.render(scene,cam);let src=A_;for(let i=0;i<4;i++){pB.uniforms.t.value=src.texture;pB.uniforms.p.value.set(.5/src.width*(i?1:2),.5/src.height*(i?1:2));pB.uniforms.th.value=i?0:.95;blit(pB,BL_[i]);src=BL_[i]}
 for(let i=0;i<3;i++){pU.uniforms.t.value=src.texture;pU.uniforms.b.value=BL_[2-i].texture;pU.uniforms.p.value.set(1/src.width,1/src.height);blit(pU,BL_[4+i]);src=BL_[4+i]}
 const U=pF.uniforms;U.t.value=A_.texture;U.b.value=src.texture;U.k.value.set(CALM||state!=='play'?0:min(.034,max(0,abs(P.u)-9)*.0019),uT.value%7,1.12,0);U.r.value.set(A_.width,A_.height);const v=v3.copy(cam.position).addScaledVector(SUN,500).project(cam);U.sp.value.set(v.x*.5+.5,v.y*.5+.5,v.z<1&&abs(v.x)<1.6&&abs(v.y)<1.6?1:0);blit(pF,null)}
// ---------------------------------------------------------------- life in the street
const FL=[];let pig;
function life(){
 // pigeons
 {const el=(rx,ry,rz,x,y,z,c)=>[new T.SphereGeometry(1,9,7),M4(x,y,z,0,0,0,rx,ry,rz),c];const g=merge([el(.062,.062,.125,0,.115,0,0x6f7a86),el(.034,.036,.04,0,.205,.115,0x3e5a58),el(.03,.05,.035,0,.165,.095,0x4a5f66),[box(.07,.012,.12),M4(0,.115,-.17,.12),0x434c57],[box(.009,.012,.03),M4(0,.203,.165),0x2a2420],[box(.01,.07,.01),M4(.022,.035,0),0xa8544a],[box(.01,.07,.01),M4(-.022,.035,0),0xa8544a]]);
  const wing=s=>{const w=new T.BufferGeometry,p=[0,.14,.07, 0,.14,-.09, .17*s,.145,-.07, .17*s,.145,.08, .34*s,.145,-.06];w.setAttribute('position',new T.Float32BufferAttribute(p,3));w.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0,0,1,0],3));w.setIndex(s>0?[0,3,1,1,3,2,2,3,4]:[0,1,3,1,2,3,2,4,3]);return w};const wg=merge([[wing(1),null,0x848e99],[wing(-1),null,0x848e99]]);
  const mb=new T.MeshStandardMaterial({vertexColors:true,roughness:.7}),mw=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,side:T.DoubleSide});mw.onBeforeCompile=q=>{q.uniforms.uT=uT;q.vertexShader='uniform float uT;attribute float fl;\n'+q.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position;{float a=fl>0.?sin(uT*32.+fl*9.)*1.05+.15:0.;float x=abs(position.x);if(fl>0.){transformed.x=sign(position.x)*x*cos(a);transformed.y=.14+x*sin(a);}else{transformed.x=sign(position.x)*min(x,.06);transformed.y=.125-min(x,.06)*.3;transformed.z=position.z-x*.35;}}')};
  const N=12*14;pig={b:new T.InstancedMesh(g,mb,N),w:new T.InstancedMesh(wg,mw,N),fl:new T.InstancedBufferAttribute(new Float32Array(N),1),d:[]};wg.setAttribute('fl',pig.fl);for(const m of[pig.b,pig.w]){m.frustumCulled=false;m.castShadow=true;scene.add(m)}
  const S0=[150,330,455,610,770,930,1090,1330,1510,1690,1900,2180];S0.forEach((s,f)=>{const F={s,on:0,t:0,b:[]};const q=lapPt(s,0);F.x=q.x;F.z=q.z;for(let i=0;i<14;i++){const a=lapPt(s+(rnd()-.5)*7,(rnd()-.5)*4.6);F.b.push({x0:a.x,z0:a.z,x:a.x,z:a.z,y:gnd(a.x,a.z),y0:gnd(a.x,a.z),yaw:rnd()*6.28,vx:0,vy:0,vz:0,ph:.1+rnd(),k:f*14+i,dl:rnd()*.22})}FL.push(F)})}
 // spectators behind the barriers
 const skin=[0xe2b594,0xc98f6b,0x8b5a3c,0xf0c8a8],jk=[0xb23a2c,0x2f4a66,0xd9b44a,0x3e5b45,0x23262b,0xd8d3c6,0x7a4a6a,0xe07a34];const mk=(k,up)=>{const V=(x,y,z)=>new T.Vector3(x,y,z),t=(a,b,r,q,c)=>[...tube(a,b,r,q,8),c],e=(x,y,z,a,b,c,col)=>[new T.SphereGeometry(1,12,9),M4(x,y,z,0,0,0,a,b,c),col],tr=[0x2a3342,0x3a342d,0x1f2226][k],sk=skin[k+(up?1:0)],pr=[],tp=[];
  for(const s of[1,-1]){pr.push(t(V(s*.095,.92,0),V(s*.11,.49,.02),.088,.062,tr),t(V(s*.11,.50,.02),V(s*.115,.08,-.01),.062,.045,tr),e(s*.118,.045,.05,.048,.045,.125,0x1a1a1c));const h=up?V(s*.30,1.86,.10):V(s*.12,1.06,.24),l=up?V(s*.36,1.56,.02):V(s*.29,1.13,.02);tp.push(t(V(s*.19,1.41,0),l,.058,.048,0xffffff),t(l,h,.048,.036,0xffffff));pr.push(e(h.x,h.y,h.z,.04,.05,.035,sk));tp.push(e(s*.185,1.40,0,.07,.065,.07,0xffffff))}
  const pf=[[0,.86],[.155,.88],[.165,1.0],[.15,1.12],[.175,1.28],[.185,1.38],[.13,1.46],[.06,1.50],[0,1.51]].map(a=>new T.Vector2(...a));const L=new T.LatheGeometry(pf,16);tp.push([L,M4(0,0,0,0,0,0,1.08,1,.66),0xffffff]);pr.push(t(V(0,1.47,.0),V(0,1.58,.015),.052,.05,sk),e(0,1.665,.02,.076,.104,.092,sk),e(0,1.655,.108,.012,.018,.016,sk),e(0,1.70,-.008,.085,.092,.095,[0x3a2718,0x6b4a2a,0x17130f][k]));return[merge(tp),merge(pr)]};
 const ms=new T.MeshStandardMaterial({vertexColors:true,roughness:.82});ms.onBeforeCompile=q=>{q.uniforms.uT=uT;q.vertexShader='uniform float uT;\n'+q.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float ph=instanceMatrix[3].x*1.7+instanceMatrix[3].z;float h=max(position.y-.9,0.);transformed.x+=sin(uT*1.1+ph)*.035*h;transformed.z+=sin(uT*.8+ph*2.)*.03*h;if(position.y>1.52&&abs(position.x)>.2)transformed.xy+=vec2(sin(uT*7.+ph)*.05,cos(uT*7.+ph)*.03);}\n#endif')};
 const lists=[[],[],[],[]];for(const b of W.bars){if(rnd()>.5)continue;const n=near(b[0],-b[1]),p=LN[n.i],dx=b[0]-p.x,dz=-b[1]-p.z,l=hypot(dx,dz);for(let j=0;j<1+floor(rnd()*2);j++){const o=.75+rnd()*1.1,side=(rnd()-.5)*2,x=b[0]+dx/l*o-dz/l*side,z=-b[1]+dz/l*o+dx/l*side,q=lists[floor(rnd()*4)];const h=.92+rnd()*.14;q.push({x,z,m:M4(x,gnd(x,z)-.01,z,0,atan2(-dx,-dz)+(rnd()-.5)*.8,0,h,h,h),c:new T.Color(jk[floor(rnd()*jk.length)])})}}
 lists.forEach((q,i)=>{if(!q.length)return;const[a,b]=mk(i%3,i===3);inst([[a,ms],[b,ms]],q,95,40)});
 // fallen leaves along the kerbs
 const lf=new T.BufferGeometry;lf.setAttribute('position',new T.Float32BufferAttribute([0,.012,-.06,.032,.02,0,0,.008,.06,-.032,.022,0],3));lf.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));lf.setIndex([0,2,1,0,3,2]);const lm=new T.MeshStandardMaterial({roughness:.6,side:T.DoubleSide}),ll=[];for(let s=0;s<W.ll;s+=.55){const w=rnd()<.5?1:-1,o=w*(1.9+abs(rnd()-.5)*4.5),a=lapPt(s,o),x=a.x+(rnd()-.5),z=a.z+(rnd()-.5);const k=.7+rnd()*.7;ll.push({x,z,m:M4(x,gnd(x,z)+.006,z,(rnd()-.5)*.3,rnd()*6.28,(rnd()-.5)*.3,k,k,k),c:new T.Color().setHSL(.075+rnd()*.06,.65,.16+rnd()*.2)})}inst([[lf,lm]],ll,42,300,false);
}
const pM=new T.Matrix4,pQ=new T.Quaternion,pE=new T.Euler,pP=new T.Vector3,pS=new T.Vector3(1,1,1);
function flocks(dt){if(!pig)return;let any=false;for(const F of FL){const D=(a,u)=>{const d=hypot(a.x-F.x,a.z-F.z);return d<9+u*.62};if(!F.on){if(D(P,abs(P.u))&&abs(P.u)>1.5||rivals.some(a=>a.v>2&&D(a,a.v))){F.on=1;F.t=0;const c=abs(P.u)>1?P:rivals[0]||P;for(const b of F.b){const s=random()<.5?1:-1;b.vx=sin(P.yaw)*(3+random()*5)-cos(P.yaw)*s*(2+random()*4);b.vz=cos(P.yaw)*(3+random()*5)+sin(P.yaw)*s*(2+random()*4);b.vy=2.6+random()*3.4}if(AC)for(let i=0;i<5;i++)setTimeout(()=>thump(.9+random()),i*55)}}
  else{F.t+=dt;if(F.t>16&&hypot(P.x-F.x,P.z-F.z)>90){F.on=0;for(const b of F.b){b.x=b.x0;b.z=b.z0;b.y=b.y0;b.vx=b.vy=b.vz=0}}}
  const far=hypot(cam.position.x-F.x,cam.position.z-F.z)>150;for(const b of F.b){let fl=0,p=0;if(F.on&&F.t>b.dl){fl=b.ph;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vy=lerp(b.vy,1.6,dt*.7);b.vx*=1+dt*.18;b.vz*=1+dt*.18;b.yaw=atan2(b.vx,b.vz);p=-.45}else if(!F.on&&random()<dt*.6)b.yaw+=(random()-.5)*1.4;const pk=fl?0:max(0,sin(uT.value*2.1+b.ph*40)-.72)*1.9;pE.set(p+pk,b.yaw,0,'YXZ');const nc=fl&&hypot(cam.position.x-b.x,cam.position.y-b.y,cam.position.z-b.z)<4.2;pM.compose(pP.set(b.x,nc||far||F.t>14&&F.on?-60:b.y,b.z),pQ.setFromEuler(pE),pS);pig.b.setMatrixAt(b.k,pM);pig.w.setMatrixAt(b.k,pM);pig.fl.array[b.k]=fl}}
 pig.b.instanceMatrix.needsUpdate=pig.w.instanceMatrix.needsUpdate=pig.fl.needsUpdate=true}

// ---------------------------------------------------------------- street furniture
function label(lines,w,h,bg,fg,border=true){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,w,h);if(border){x.strokeStyle=fg;x.lineWidth=h*.04;x.strokeRect(h*.06,h*.06,w-h*.12,h-h*.12)}x.fillStyle=fg;x.textAlign='center';x.textBaseline='middle';lines.forEach((l,i)=>{let s=h*.52/lines.length;x.font=`700 ${s}px Overpass,Arial`;while(x.measureText(l).width>w*.88){s*=.95;x.font=`700 ${s}px Overpass,Arial`}x.fillText(l,w/2,h*(i+.54)/lines.length)});const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=ANI;return t}
function routePt(s,o){const n=RT.length/2,ds=W.rl/(n-1),i=clamp(floor(s/ds),0,n-2),f=s/ds-i;const ax=RT[i*2],ay=RT[i*2+1],bx=RT[i*2+2],by=RT[i*2+3],l=hypot(bx-ax,by-ay),tx=(bx-ax)/l,ty=(by-ay)/l;return{x:lerp(ax,bx,f)+ty*o,z:-(lerp(ay,by,f)-tx*o),yaw:atan2(tx,-ty),tx,tz:-ty}}
const lapPt=(s,o)=>{const a=LN[idx(s)];return{x:a.x-a.tz*o,z:a.z+a.tx*o,tx:a.tx,tz:a.tz}};
function furniture(){life();
 const std=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.35}),matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.85});
 const at=l=>({x:l[0],z:-l[1]}),big=[],small=[];
 for(const l of W.lamps)(l[4]?big:small).push({...at(l),m:M4(l[0],l[2],-l[1],0,l[3],0)});
 const z=0xa9aeb0,arm=[[cyl(.06,.095,7.6,8),M4(0,3.8,0),z],[cyl(.11,.11,.9,8),M4(0,.45,0),0x9a9fa1]];let p=new T.Vector3(0,7.6,0);for(let i=1;i<=6;i++){const a=i/6*PI/2,q=new T.Vector3((1-cos(a))*.75,7.6+sin(a)*.6,0);const[g,m]=tube(p,q,.055,.05,6);arm.push([g,m,z]);p=q}arm.push([box(.72,.09,.26),M4(1.15,8.2,0,0,0,.06),0x8d9396],[box(.5,.02,.2),M4(1.18,8.15,0,0,0,.06),0xf4f2e6]);
 inst([[merge(arm),std]],big,260,80);
 inst([[merge([[cyl(.045,.07,4,7),M4(0,2,0),z],[cyl(.30,.12,.12,12),M4(0,4.12,0),0x8c9194],[cyl(.12,.12,.2,10),M4(0,4.0,0),0xf0eee2]]),std]],small,140,70);
 inst([[merge([[cyl(.075,.085,.9,10),M4(0,.45,0),0x4a3c33],[cyl(.078,.078,.07,10),M4(0,.8,0),0xc8432f]]),matte]],W.bol.map(l=>({...at(l),m:M4(l[0],l[2],-l[1])})),120,60);
 const wood=0x8a6a48,be=[];for(let i=0;i<4;i++)be.push([box(1.9,.045,.09),M4(0,.45,-.18+i*.115),wood]);for(let i=0;i<3;i++)be.push([box(1.9,.09,.04),M4(0,.6+i*.13,.24+i*.03,.18),wood]);for(const s of[-.75,.75])be.push([box(.08,.45,.45),M4(s,.22,0),0x77756f],[box(.06,.5,.06),M4(s,.65,.27,.18),0x55585a]);
 inst([[merge(be),matte]],W.bench.map(l=>({...at(l),m:M4(l[0],l[2],-l[1],0,l[3],0)})),120,40);
 inst([[merge([[box(1.15,1.25,1.15),M4(0,.62,0),0x5c6468],[box(1.2,.1,1.2),M4(0,1.28,0),0x3b4144],[box(.6,.35,.05),M4(0,.95,.59),0x2b2f31]]),std]],W.bins.map(l=>({...at(l),m:M4(l[0],l[2],-l[1],0,l[3],0)})),120,30);
 // crowd barriers at the side streets
 const bg=[],tb=(a,b,r=.018)=>{const[g,m]=tube(new T.Vector3(...a),new T.Vector3(...b),r,r,5);bg.push([g,m,0xb9bec0])};tb([-1.1,1.1,0],[1.1,1.1,0]);tb([-1.1,.22,0],[1.1,.22,0]);tb([-1.1,.05,0],[-1.1,1.1,0]);tb([1.1,.05,0],[1.1,1.1,0]);for(let i=1;i<14;i++)tb([-1.1+i*.157,.22,0],[-1.1+i*.157,1.1,0],.009);for(const s of[-.8,.8])tb([s,.03,-.3],[s,.03,.3]);
 bg.push([box(1.7,.26,.02),M4(0,.72,.02),0xffffff]);for(let i=0;i<4;i++)bg.push([box(.2,.262,.024),M4(-.62+i*.42,.72,.02),0xc8332a]);
 inst([[merge(bg),std]],W.bars.map(l=>({...at(l),m:M4(l[0],l[2]+.02,-l[1],0,l[3],0)})),200,90);
 // bicycles along the fronts
 const bk=[],fr=0x20262b,t2=(a,b,r=.016,c=fr)=>{const[g,m]=tube(new T.Vector3(...a),new T.Vector3(...b),r,r,5);bk.push([g,m,c])};for(const x of[-.52,.52]){bk.push([new T.TorusGeometry(.33,.02,5,18),M4(x,.35,0),0x17181a]);bk.push([new T.TorusGeometry(.335,.03,3,10,PI),M4(x,.36,0),fr]);for(let i=0;i<5;i++)t2([x-cos(i*.628)*.32,.35-sin(i*.628)*.32,0],[x+cos(i*.628)*.32,.35+sin(i*.628)*.32,0],.004,0xa0a0a0)}
 t2([-.52,.35,0],[-.12,.33,0]);t2([-.12,.33,0],[-.27,.86,0]);t2([-.52,.35,0],[-.22,.7,0]);t2([-.12,.33,0],[.38,.78,0],.02);t2([.52,.35,0],[.35,.95,0],.018);t2([.35,.95,0],[.3,1.06,0]);t2([.3,1.06,-.27],[.3,1.06,.27],.013);bk.push([box(.25,.06,.17),M4(-.29,.92,0),0x3a2a20],[box(.38,.02,.14),M4(-.58,.76,0),fr],[box(.32,.24,.36),M4(.68,.86,0),0x6e5638]);
 const bl=[];for(let i=0;i<SEG.length&&bl.length<300;i+=4){const ax=SEG[i],az=-SEG[i+1],bx=SEG[i+2],bz=-SEG[i+3],l=hypot(bx-ax,bz-az);if(l<3.5||l>70)continue;const nx=(bz-az)/l,nz=-(bx-ax)/l;for(let k=0;k<l/6;k++){if(rnd()>.42)continue;const u=(k+.3+rnd()*.4)/(l/6);if(u>1)continue;for(const s of[1,-1]){const x=lerp(ax,bx,u)+nx*s*.6,zz=lerp(az,bz,u)+nz*s*.6;const e=near(x,zz);if(e.d>4.5&&e.d<13&&((LN[e.i].x-x)*nx+(LN[e.i].z-zz)*nz)*s>0&&(surf(x,zz)&7)===2){const y=hAt(x,zz)+.11;for(let j=0,m=1+floor(rnd()*3);j<m;j++)bl.push({x,z:zz,m:M4(x+nx*s*j*.42,y,zz+nz*s*j*.42,0,atan2(-(bz-az),bx-ax)+(rnd()<.5?PI:0)+(rnd()-.5)*.25,.0,1,1,1).multiply(M4(0,0,0,-.10*(rnd()<.5?1:-1)))});break}}}}
 inst([[merge(bk),std]],bl,80,70);
 // street name signs
 const names=['Adriaan van Bergenstraat','Pionstraat','Pr. Irenelaan'],post=merge([[cyl(.035,.035,2.7,8),M4(0,1.35,0),0x9fa4a6]]);
 for(const[s,o,n]of[[14,5.2,0],[150,-5.4,0],[245,4.6,0],[392,4.4,1],[560,4.6,1],[715,-5,2],[905,5,2],[1100,-5.6,2],...W.names.filter((n,i)=>i>3&&i!==5&&i!==8).map((n,i)=>[-n[0]-26,0,n[1]])]){const p=s<0?lapPt(-s,5.2):routePt(s,o),y=gnd(p.x,p.z);const g=new T.Group;g.add(new T.Mesh(post,std));const t=label([names[n]??n],512,96,'#0a4a9c','#fff');const pl=new T.Mesh(box(1.25,.235,.02),[0,0,0,0,1,1].map(k=>new T.MeshStandardMaterial(k?{map:t,roughness:.35}:{color:0xffffff})));pl.position.y=2.5;g.add(pl);g.position.set(p.x,y,p.z);g.rotation.y=atan2(p.tx,p.tz)+PI/2*.0;g.traverse(o=>o.castShadow=true);scene.add(g);W.put([p.x,p.z,p.x,p.z,.06,0])}
 // start gantry
 {const s=104,g=new T.Group,tr=0x2b2f33,ps=[];for(const x of[-4.6,4.6]){for(const[a,b]of[[-.15,-.15],[.15,-.15],[.15,.15],[-.15,.15]])ps.push([cyl(.025,.025,5.6,6),M4(x+a,2.8,b),0xb9bec0]);for(let i=0;i<12;i++)ps.push([cyl(.012,.012,.5,4),M4(x,.3+i*.46,.15,0,0,i%2?.65:-.65),0xb9bec0],[cyl(.012,.012,.5,4),M4(x,.3+i*.46,-.15,0,0,i%2?-.65:.65),0xb9bec0]);ps.push([box(1,.12,1),M4(x,.06,0),tr])}
  g.add(new T.Mesh(merge(ps),std));const t=label(['Rondje Zuilen'],1024,104,'#0a4a9c','#fff',false),bn=new T.Mesh(box(9.6,.95,.3),[0,0,0,0,1,1].map(k=>new T.MeshStandardMaterial(k?{map:t,roughness:.6}:{color:0x0a4a9c})));bn.position.y=5.2;g.add(bn);const p=routePt(s,0);g.position.set(p.x,hAt(p.x,p.z),p.z);g.rotation.y=atan2(p.tx,p.tz);g.traverse(o=>o.castShadow=true);scene.add(g);for(const o of[-4.6,4.6]){const q=routePt(s,o);W.put([q.x,q.z,q.x,q.z,.35,0])}}
 // Berlageplein ring wall
 {const y=hAt(W.cs[0],-W.cs[1]),pr=[[6.1,.1],[6.1,.62],[6.9,.62],[6.9,.4],[8.6,.4],[8.6,.72],[9.5,.72],[9.5,.0]].map(a=>new T.Vector2(...a));const m=new T.Mesh(new T.LatheGeometry(pr,64),new T.MeshStandardMaterial({color:0xcfc8b6,roughness:.85,flatShading:true,side:T.DoubleSide}));m.position.set(W.cs[0],y+.05,-W.cs[1]);m.castShadow=m.receiveShadow=true;scene.add(m)}
}
const CF={rust:{F:5300,P:112e3,vm:25,lat:5.4,cap:.80,rate:.72},sport:{F:8400,P:195e3,vm:37,lat:8.,cap:1.02,rate:1}};let G_=CF.rust;
function profile(){G_=CF[opt.rij]||CF.rust;for(const p of LN)p.v=min(G_.vm,sqrt(G_.lat/max(p.k2,1e-4)));for(let i=2*nLap;i>=0;i--){const a=LN[i%nLap],b=LN[(i+1)%nLap];a.v=min(a.v,sqrt(b.v*b.v+2*(opt.rij==='sport'?6.5:4.2)*2))}}
function near(x,z,i0,w){let b=1e9,k=0;if(i0===undefined)for(let i=0;i<nLap;i++){const p=LN[i],d=(p.x-x)**2+(p.z-z)**2;if(d<b){b=d;k=i}}else for(let j=-w;j<=w;j++){const i=(i0+j+nLap)%nLap,p=LN[i],d=(p.x-x)**2+(p.z-z)**2;if(d<b){b=d;k=i}}return{i:k,d:sqrt(b)}}

// ---------------------------------------------------------------- cars: own designs, lofted
const spl=(pts)=>x=>{let i=0;while(i<pts.length-2&&x>pts[i+1][0])i++;const p0=pts[max(i-1,0)],p1=pts[i],p2=pts[i+1],p3=pts[min(i+2,pts.length-1)],h=p2[0]-p1[0],t=clamp((x-p1[0])/h,0,1),m=(a,b)=>b[0]===a[0]?0:(b[1]-a[1])/(b[0]-a[0]);const s=m(p1,p2),l=i?m(p0,p1):s,r=i<pts.length-2?m(p2,p3):s,m1=l*s<=0?0:2*l*s/(l+s),m2=r*s<=0?0:2*r*s/(r+s),t2=t*t,t3=t2*t;return p1[1]*(2*t3-3*t2+1)+m1*h*(t3-2*t2+t)+p2[1]*(3*t2-2*t3)+m2*h*(t3-t2)};
const D={ // z: rear(-) .. front(+)
 cross:{L:4.74,w:.955,top:[[-2.37,.80],[-2.34,1.0],[-2.27,1.07],[-2.18,1.10],[-1.86,1.35],[-1.55,1.485],[-.9,1.60],[-.2,1.625],[.25,1.555],[.75,1.31],[1.12,1.10],[1.6,1.00],[2.05,.885],[2.28,.75],[2.37,.56]],belt:[[-2.37,.76],[-2.32,.97],[-2.1,1.03],[-1,.995],[.9,.94],[1.6,.875],[2.1,.775],[2.37,.53]],roof:.60,ax:[1.44,-1.45],r:.365,win:[-1.92,.98],pil:[-.22,-1.18],ws:[.22,1.1],rw:[-2.18,-1.62]},
 hatch:{L:4.0,w:.87,top:[[-2.0,.6],[-1.97,.95],[-1.85,1.2],[-1.6,1.40],[-.9,1.48],[-.1,1.47],[.25,1.38],[.72,1.14],[1.0,1.0],[1.5,.9],[1.85,.76],[2.0,.5]],belt:[[-2,.58],[-1.93,.88],[-1,.95],[.8,.9],[1.5,.8],[2,.46]],roof:.55,ax:[1.24,-1.25],r:.31,win:[-1.62,.86],pil:[-.22,-1.04],ws:[.2,.98],rw:[-1.93,-1.58]},
 estate:{L:4.55,w:.90,top:[[-2.27,.6],[-2.24,.95],[-2.1,1.22],[-1.85,1.40],[-1,1.465],[-.1,1.45],[.25,1.36],[.8,1.10],[1.1,.97],[1.7,.88],[2.1,.74],[2.27,.48]],belt:[[-2.27,.58],[-2.2,.86],[-1,.92],[.9,.87],[1.7,.78],[2.27,.44]],roof:.56,ax:[1.36,-1.32],r:.32,win:[-1.95,.95],pil:[-.2,-1.12],ws:[.2,1.05],rw:[-2.18,-1.85]},
 van:{L:4.7,w:.95,top:[[-2.35,.6],[-2.33,1.5],[-2.25,1.86],[-1.9,1.92],[0,1.92],[.55,1.86],[.95,1.62],[1.42,1.2],[1.75,1.06],[2.15,.88],[2.35,.5]],belt:[[-2.35,.58],[-2.3,1.0],[0,1.06],[1.3,1.0],[2.0,.8],[2.35,.46]],roof:.78,ax:[1.42,-1.42],r:.33,win:[.12,1.28],pil:[-9,-9],ws:[.66,1.36],rw:[-9,-9]}};
function loft(d,nz,ns){const top=spl(d.top),belt=spl(d.belt),L=d.L/2,p=[],u=[],ix=[];
 for(let i=0;i<=nz;i++){const t=i/nz,z=-L+d.L*(t+(-sin(t*2*PI))*.09),e=abs(z)/L,Y=top(z),b=min(belt(z),Y-.03),en=pow4(e),wd=d.w*(1-.13*en*(z>0?1.25:.8))*(e>.93?sqrt(1-((e-.93)/.074)**2*.33):1),yb=lerp(.2,.27,en),gh=sst(.05,.30,Y-b),rw=lerp(wd*.80,d.roof,gh);
  const c=[[0,yb],[wd*.80,yb],[wd*.955,yb+.045],[wd*.985,yb+.16],[wd,lerp(yb,b,.55)],[wd*.985,lerp(yb,b,.85)],[wd*.945,b],[lerp(wd*.90,rw,.52),lerp(b,Y,lerp(.6,.52,gh))],[rw,lerp(b,Y,.90)],[rw*.80,lerp(b,Y,.975)],[rw*.4,Y-.004],[0,Y]];
  for(let j=0;j<=ns;j++){const s=j/ns*(c.length-1),k=min(floor(s),c.length-2),f=s-k,a=c[max(k-1,0)],q=c[k],r=c[k+1],w=c[min(k+2,c.length-1)];const cr=m=>{const t1=(r[m]-a[m])*.32,t2=(w[m]-q[m])*.32;return q[m]*(2*f**3-3*f*f+1)+t1*(f**3-2*f*f+f)+r[m]*(3*f*f-2*f**3)+t2*(f**3-f*f)};p.push(max(0,cr(0)),cr(1),z);u.push(s,z)}}
 const m=ns+1,half=p.length/3;for(let i=0;i<half;i++){p.push(-p[i*3],p[i*3+1],p[i*3+2]);u.push(u[i*2],u[i*2+1])}
 for(let i=0;i<nz;i++)for(let j=0;j<ns;j++){const a=i*m+j,b=a+1,c=a+m,e=c+1;ix.push(a,b,c,b,e,c);ix.push(a+half,c+half,b+half,b+half,c+half,e+half)}
 for(const[i,f]of[[0,0],[nz,1]])for(let j=1;j<ns;j++){const a=i*m,b=a+j,c=b+1;f?ix.push(a,b,c,a+half,c+half,b+half):ix.push(a,c,b,a+half,b+half,c+half)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);g.computeVertexNormals();const n=g.attributes.normal;for(let i=0;i<=nz;i++)for(const j of[0,ns]){const a=i*m+j;n.setX(a,0);n.setX(a+half,0)}
 return g}
const pow4=e=>e*e*e*e;
function bodyMat(d,o={}){const P=MOB||o.lo?T.MeshStandardMaterial:T.MeshPhysicalMaterial,m=new P({color:o.color??0xffffff,roughness:.34,metalness:.25});if(!(MOB||o.lo)){m.clearcoat=1;m.clearcoatRoughness=.04}
 const U={brk:{value:0},glow:{value:o.lo?0:1}};m.userData.u=U;m.userData.metal='if(mk>.5&&mk<1.5)metalnessFactor=.0;if(mk>1.5)metalnessFactor=0.;';m.userData.emis='totalEmissiveRadiance+=em;';
 const f=v=>'('+Number(v).toFixed(4)+')',be=d.belt.map(a=>a);
 patch(m,'varying vec3 vL;varying float vS;varying vec3 vLn;','vL=position;vS=uv.x;vLn=normal;',`varying vec3 vL;varying float vS;varying vec3 vLn;uniform float brk,glow;float mk;vec3 em;float bx(vec2 p,vec2 c,vec2 h,float r){vec2 q=abs(p-c)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}`,
 `mk=0.;em=vec3(0.);vec3 L=vL;float ax=abs(L.x);vec3 paint=diffuseColor.rgb;
 float ar=min(length(L.zy-vec2(${f(d.ax[0])},${f(d.r)})),length(L.zy-vec2(${f(d.ax[1])},${f(d.r)})));
 if(ar<${f(d.r+.055)}&&ax>.5&&L.y<${f(d.r*2+.12)})discard;
 float aw=fwidth(L.z)+fwidth(L.y);
 bool side=vS>6.02&&vS<8.15;bool gz=L.z>${f(d.win[0])}&&L.z<${f(d.win[1])};
 if(ar<${f(d.r+.10)}&&ax>.5&&L.y<${f(d.r*2+.2)}||vS<2.6){mk=2.;paint=vec3(.009);}
 if(vS>6.&&vS<8.2&&gz){float e=min(min(vS-6.02,8.12-vS)*.35,min(L.z-${f(d.win[0])},${f(d.win[1])}-L.z));if(e>0.){float pl=min(abs(L.z-(${f(d.pil[0])})),abs(L.z-(${f(d.pil[1])})));mk=(pl<.035||e<.018)?2.:1.;}}
 if(L.z>${f(d.ws[0])}&&L.z<${f(d.ws[1])}&&vS>8.2&&ax<${f(d.roof+.06)})mk=1.;
 if(L.z>${f(d.rw[0])}&&L.z<${f(d.rw[1])}&&vS>8.2&&ax<${f(d.roof-.03)})mk=1.;
 ${o.pano?`if(L.z>-1.2&&L.z<${f(d.ws[0])}&&vS>9.6)mk=1.;`:''}
 if(vS>2.9&&vS<6.0&&ax>.6){float s=min(min(abs(L.z-(${f(d.win[1]-.05)})),abs(L.z-(${f(d.pil[0])}))),abs(L.z-(${f(max(d.pil[1],-1.2)+(d.pil[1]<-5?1.2:0))})));float k=1.-smoothstep(.004,.004+aw*.7,s);paint*=1.-.8*k;
  float hd=min(bx(L.zy,vec2(${f(d.pil[0]+.16)},.80),vec2(.09,.011),.01),bx(L.zy,vec2(${f(d.pil[1]<-5?-1:d.pil[1]+.16)},.82),vec2(.09,.011),.01));if(hd<0.)paint*=.45;}
 float hood=1.-smoothstep(.004,.004+aw*.6,abs(ax-(${f(d.w*.74)}+.05*(L.z-1.8))));if(L.z>${f(d.ws[1]+.05)}&&vS>6.6&&L.z<${f(d.L/2-.22)})paint*=1.-.7*hood;
 float F=${f(d.L/2)};
 if(L.z>F-.62){float y=L.y-(${f(o.van?.80:.735)}+.07*(ax-.6)-.10*(L.z-F+.3));if(ax>${f(d.w*.42)}&&abs(y)<.055&&L.z<F-.045){mk=2.;paint=vec3(.05);if(abs(y-.02)<.014){em=vec3(1.,.98,.92)*2.2*glow;paint=vec3(.9);}else if(length(vec2((fract(ax*9.)-.5)/9.,y+.018))<.022){paint=vec3(.75);em=vec3(.5)*glow;}}
  if(L.y<.44&&L.y>.27&&ax<.62&&L.z>F-.30){mk=2.;paint=vec3(.02)*(.6+step(.5,fract(L.y*28.)));}}
 if(L.z<-F+.34&&L.y>.4){float y=L.y-${f(o.van?1.0:.955)};if(abs(y)<.052&&ax>${o.bar?'0.':'.42'}){mk=2.;paint=vec3(.30,.01,.012);float ln=step(abs(y),.016);em=vec3(1.,.03,.02)*(ln*.7*glow+brk*1.8);}}
 if(L.z<-F+.4&&L.y<.45){mk=2.;paint=vec3(.010)*(ax<.5&&fract(ax*6.)<.16&&L.y<.36?2.2:1.);}if(L.z<-F+.34&&abs(ax-(.46+.10*(L.y-.4)))<.006&&L.y>.82)paint*=.2;
 if(ax<.26&&abs(L.y-${f(o.van?.62:.60)})<.056&&abs(L.z)>F-.2){mk=2.;paint=vec3(.85,.56,.03);if(abs(abs(ax)-.252)<.006||abs(abs(L.y-${f(o.van?.62:.60)})-.052)<.003)paint=vec3(.02);float cx=fract((L.x+.24)*14.5);if(ax<.2&&abs(L.y-${f(o.van?.62:.60)})<.032&&cx>.25&&cx<.75&&abs(L.x)<.2)paint=mix(paint,vec3(.02),step(.45,fract(sin(floor((L.x+.24)*14.5)*7.+floor(L.y*60.))*43.)));}
 if(mk>.5&&mk<1.5)paint=vec3(.012,.015,.017);
 diffuseColor.rgb=paint;`,'if(mk>.5&&mk<1.5)roughnessFactor=.03;if(mk>1.5)roughnessFactor=.5;'+(MOB||o.lo?'':''),'',U);return m}
function wheelGeo(r,lo){const w=.12,g=[],seg=lo?14:36,pr=[[r*.66,-w],[r*.9,-w],[r*.985,-w*.75],[r,-w*.4],[r,w*.4],[r*.985,w*.75],[r*.9,w],[r*.66,w]].map(a=>new T.Vector2(...a));g.push([new T.LatheGeometry(pr,seg),M4(0,0,0,0,0,PI/2),0x141516]);
 g.push([cyl(r*.67,r*.67,.16,seg),M4(0,0,0,0,0,PI/2),0x101112]);const sp=lo?5:10;for(let i=0;i<sp;i++){const a=i/sp*2*PI+(lo?0:(i%2?.10:-.10));g.push([box(.03,r*.62,lo?.11:.045),new T.Matrix4().makeRotationX(a).multiply(M4(.095,r*.35,0,0,0,-.06)),0xa9adb2],[box(.03,r*.62,lo?.11:.045),new T.Matrix4().makeRotationX(a).multiply(M4(-.095,r*.35,0,0,0,.06)),0xa9adb2])}
 if(!lo)for(const s of[1,-1])g.push([new T.TorusGeometry(r*.655,.014,6,seg),M4(.1*s,0,0,0,PI/2,0),0xc2c5c9],[cyl(.05,.05,.03,12),M4(.1*s,0,0,0,0,PI/2),0x8a8e92]);return merge(g)}
const under=(d)=>merge([[box(d.w*1.62,.5,d.L*.80),M4(0,.52,0),0x050505]]);
function mirrors(d){const g=new T.SphereGeometry(1,10,8);const y=spl(d.belt)(d.win[1]-.18)+.09;return merge([1,-1].map(s=>[g,M4(s*(d.w+.075),y,d.win[1]-.20,0,0,0,.10,.065,.075),0xffffff]))}
let WM,DK;
const COLS=[0x86100f,0xc9cbcd,0x173a70,0x101214,0x53595e,0x204a36];
function makeCar(color,d=D.cross,o={}){const g=new T.Group,b=new T.Group,m=bodyMat(d,{color,pano:true,bar:true,...o});const body=new T.Mesh(loft(d,MOB?90:150,MOB?44:66),m);body.castShadow=true;b.add(body);const un=new T.Mesh(under(d),DK);b.add(un);const mi=new T.Mesh(mirrors(d),new T.MeshStandardMaterial({color,roughness:.3,metalness:.2}));b.add(mi);
 g.add(b);const wg=wheelGeo(d.r,false),wh=[];for(const[z,x]of[[d.ax[0],1],[d.ax[0],-1],[d.ax[1],1],[d.ax[1],-1]]){const p=new T.Group,q=new T.Mesh(wg,WM);q.castShadow=true;p.add(q);p.position.set(x*(d.w-.125),d.r,z);g.add(p);wh.push(p)}
 // soft contact shadow
 g.userData={b,wh,m,mi,d};scene.add(g);return g}
function cars(){WM=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.45});DK=new T.MeshStandardMaterial({vertexColors:true,roughness:.95});
 const ty=[['hatch',{}],['estate',{}],['van',{van:1}]];ty.forEach(([n,o],k)=>{const d=D[n],list=W.cars.filter(c=>c[4]===k).map(c=>{const col=new T.Color().setRGB(c[5]/255,c[6]/255,c[7]/255,T.SRGBColorSpace),h={};col.getHSL(h);col.setHSL(h.h,min(1,h.s*1.35),clamp(h.l*(h.l>.45?1.25:.7),.012,.85));const y=hAt(c[0],-c[1]);return{x:c[0],z:-c[1],m:M4(c[0],y,-c[1],0,c[3]+PI/2,0),c:col}});
  const w=wheelGeo(d.r,true),ws=[];for(const z of d.ax)for(const s of[1,-1])ws.push([w,M4(s*(d.w-.12),d.r,z)]);const wm=merge(ws.map(a=>a));{const c=wm.attributes.color.array,s=w.attributes.color.array;for(let i=0;i<4;i++)c.set(s,i*s.length)}
  inst([[loft(d,MOB?30:46,MOB?22:33),bodyMat(d,{...o,lo:1})],[wm,WM],[under(d),DK]],list,MOB?110:190,MOB?46:90)})}

// ---------------------------------------------------------------- audio
let AC,au;function audio(){if(AC||!opt.snd)return;try{AC=new(self.AudioContext||self.webkitAudioContext)}catch{return}
 const g=AC.createGain();g.gain.value=.7;const cp=AC.createDynamicsCompressor();g.connect(cp).connect(AC.destination);const nb=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=random()*2-1;
 const ns=(type,f,q)=>{const s=AC.createBufferSource();s.buffer=nb;s.loop=true;const b=AC.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;const v=AC.createGain();v.gain.value=0;s.connect(b).connect(v).connect(g);s.start(0,random());return{b,v}};
 const os=(type,k)=>{const o=AC.createOscillator();o.type=type;const v=AC.createGain();v.gain.value=0;o.connect(v).connect(g);o.start();return{o,v,k}};
 au={g,ns,road:ns('lowpass',420,.4),wind:ns('bandpass',900,.5),skid:ns('bandpass',1500,3.5),rum:ns('bandpass',95,1.6),m:[os('sine',1),os('triangle',2.01),os('sine',5.03)],riv:os('triangle',1)};
}
function blip(f,t=.12,v=.25,type='sine'){if(!AC)return;const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(v,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+t);o.connect(g).connect(au.g);o.start();o.stop(AC.currentTime+t)}
function thump(v){if(!AC)return;const s=AC.createBufferSource(),b=AC.createBiquadFilter(),g=AC.createGain();const n=AC.createBuffer(1,AC.sampleRate*.25,AC.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(random()*2-1)*exp(-i/d.length*7);s.buffer=n;b.type='lowpass';b.frequency.value=300+v*90;g.gain.value=min(1.2,v*.14);s.connect(b).connect(g).connect(au.g);s.start()}
function sound(p,dt){if(!AC)return;const t=AC.currentTime,on=state==='play'&&opt.snd?1:0,v=abs(p.u),set=(a,x)=>a.setTargetAtTime(x,t,.05);
 set(au.g.gain,on?.7:0);const f=70+v*21;au.m.forEach((m,i)=>{set(m.o.frequency,f*m.k);set(m.v.gain,[.05,.016,.012][i]*min(1,v/6)*(.35+abs(p.thr)*.9))});
 set(au.road.v.gain,min(.34,v*.0095)*(p.air?0:1));set(au.road.b.frequency,260+v*17);set(au.wind.v.gain,min(.16,v*v*.0001));set(au.skid.v.gain,p.air?0:clamp((p.slip-.13)*1.3,0,.28)*(p.sf===1?.25:1));set(au.skid.b.frequency,1150+p.slip*900);
 const r=p.sf===3||p.sf===2?.26:p.sf===1?.32:.02;set(au.rum.v.gain,p.air?0:r*min(1,v/9));set(au.rum.b.frequency,40+v*5.5);
 let b=99;for(const a of rivals)b=min(b,hypot(a.x-p.x,a.z-p.z));set(au.riv.o.frequency,240+v*14);set(au.riv.v.gain,clamp(.05*(1-b/18),0,.04))}

// ---------------------------------------------------------------- physics
const P={x:0,z:0,y:0,vy:0,yaw:0,u:0,v:0,r:0,st:0,thr:0,brk:0,hb:0,pitch:0,roll:0,slip:0,sf:0,air:false,i:0,s:0,lap:0,cp:0,bump:0,wheel:0,hp:0,sp:0,pv:0,rv:0};
const M_=1980,IZ=3100,LA=1.44,LB=1.45,G=9.81;
function place(p,s,off=0){const i=idx(s),a=LN[i];p.x=a.x-a.tz*off;p.z=a.z+a.tx*off;p.yaw=atan2(a.tx,a.tz);p.u=p.v=p.r=p.vy=p.st=0;p.y=gnd(p.x,p.z);p.i=i;p.pitch=p.roll=p.pv=p.rv=0}
const idx=s=>{s=((s%W.ll)+W.ll)%W.ll;let i=floor(s/W.ll*nLap);while(i<nLap-1&&cum[i+1]<s)i++;while(i>0&&cum[i]>s)i--;return i};
const MU=[1.02,.66,.98,.97,.4];
function phys(p,inp,dt){
 const fx=sin(p.yaw),fz=cos(p.yaw),rx=-fz,rz=fx; // forward, and right-hand side
 const sf=surf(p.x,p.z)&7;p.sf=sf;const sp=abs(p.u);
 // steering: limited by available grip so a thumb is enough
 const mu=MU[sf]??.6,cap=min(.56,atan2((LA+LB)*mu*G*G_.cap,max(p.u*p.u,14))),sr=(2.4-min(1.5,sp*.045))*G_.rate;const tgt=inp.st*cap;p.st+=clamp(tgt-p.st,-dt*sr,dt*sr);
 const load=p.air?0:clamp(1+p.sp*1.2,.2,1.6);
 let F=0;const dir=p.u>=-.3;if(inp.th>0)F+=min(G_.F*(.55+.45*min(1,sp/5)),G_.P/max(sp,4))*inp.th*clamp((G_.vm*1.02-p.u)*.6,0,1);if(inp.br>0){if(p.u>.6)F-=inp.br*M_*9.6;else F-=inp.br*5200*(p.u>-9?1:0)}
 if(inp.th<=0&&inp.br<=0&&p.u>.5)F-=M_*1.15;const Fm=mu*M_*G*load;F=clamp(F,-Fm,Fm);
 const drag=.5*1.22*.62*p.u*abs(p.u)+(sf===1?620:210)*sign(p.u)*min(1,sp)+(sf===1?34*p.u:0);
 const long=F/Fm||0,lat=sqrt(max(.12,1-long*long*.72));
 const ud=max(sp,2.5),af=atan2(p.v+LA*p.r,ud)-p.st*sign(p.u||1),ar=atan2(p.v-LB*p.r,ud);
 const pac=(a,D)=>-D*sin(1.38*atan2(a*10.5,1));const Ff=pac(af,Fm*.5*lat),hb=inp.hb&&sp>3?.42:1,Fr=pac(ar,Fm*.5*(inp.th>.5&&long>0?lerp(1,lat,.7):lat)*hb*1.04);
 if(inp.hb&&sp>1)F-=M_*2.2*sign(p.u);
 p.slip=p.air?0:max(abs(ar),abs(af)*.7)*min(1,sp/6);
 if(!p.air){const cs=cos(p.st),sn=sin(p.st);p.u+=dt*((F-drag-Ff*sn)/M_+p.r*p.v);p.v+=dt*((Ff*cs+Fr)/M_-p.r*p.u);p.r+=dt*((LA*Ff*cs-LB*Fr)/IZ);
  const esc=inp.hb?.25:opt.rij==='sport'?1.7:2.9;p.r-=p.r*esc*dt*(abs(ar)>.09?2.2:.45);if(sp<2.5){const k=exp(-dt*9*(1-sp/2.5));p.v*=k;const rk=p.u*Math.tan(p.st)/(LA+LB);p.r=lerp(p.r,rk,min(1,dt*14*(1-sp/2.5)))}
  if(inp.th<=0&&sp<.25&&inp.br<=0)p.u*=.9}
 p.thr=inp.th-(inp.br>0?.3:0);p.brk=inp.br;
 p.yaw+=0;const vx=fx*p.u+rx*p.v,vz=fz*p.u+rz*p.v;p.yaw-=p.r*dt;const f2x=sin(p.yaw),f2z=cos(p.yaw);
 // keep world velocity when the body turns
 p.x+=vx*dt;p.z+=vz*dt;
 // suspension
 const hu=p.hp,g=(a,b)=>{const x=p.x+f2x*a-f2z*b,z=p.z+f2z*a+f2x*b;return gnd(x,z)+humpAtFast(x,z)};
 const h0=g(LA,.8),h1=g(LA,-.8),h2=g(-LB,.8),h3=g(-LB,-.8),hm=(h0+h1+h2+h3)/4;let d=hm-p.y;p.air=d<-.13;
 const a=p.air?-G:d*170-p.vy*15+0;p.vy+=a*dt;p.y+=p.vy*dt;if(p.y<hm-.12){if(p.vy<-1.4)p.bump=max(p.bump,-p.vy);p.y=hm-.12;if(p.vy<0)p.vy*=-.05}p.sp=clamp(d*6,-1,1);
 const tp=atan2(((h2+h3)-(h0+h1))/2,LA+LB)-(p.air?0:clamp((F-drag)/M_,-10,10)*.0032),tr=atan2((h1+h3)-(h0+h2),3.2)*-1+clamp(p.r*p.u,-11,11)*.0046;
 p.pv+=((tp-p.pitch)*150-p.pv*15)*dt;p.pitch+=p.pv*dt;p.rv+=((tr-p.roll)*130-p.rv*13)*dt;p.roll+=p.rv*dt;p.wheel+=p.u*dt/.365;
}
let HB=null;function humpAtFast(x,z){ // cached raster of speed tables
 if(!HB)return 0;const i=((x-HB.x)*4)|0,j=((z-HB.z)*4)|0;return i<0||j<0||i>=HB.w||j>=HB.h?0:HB.d[j*HB.w+i]/1000}
function makeHB(){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<RT.length;i+=2){x0=min(x0,RT[i]);x1=max(x1,RT[i]);z0=min(z0,-RT[i+1]);z1=max(z1,-RT[i+1])}x0-=6;z0-=6;x1+=6;z1+=6;const w=((x1-x0)*4)|0,h=((z1-z0)*4)|0,d=new Uint8Array(w*h);for(const[a,b]of W.hump)for(let s=a-.1;s<b+.1;s+=.12)for(let o=-3.8;o<3.8;o+=.15){const p=routePt(s,o),i=((p.x-x0)*4)|0,j=((p.z-z0)*4)|0,r=min(1.1,(b-a)/2);d[j*w+i]=max(d[j*w+i],100*clamp(min(s-a,b-s)/r,0,1))}HB={x:x0,z:z0,w,h,d}}
function hitSeg(p,off,R,s){const cx=p.x+sin(p.yaw)*off,cz=p.z+cos(p.yaw)*off;let dx=s[2]-s[0],dz=s[3]-s[1];const l=dx*dx+dz*dz,t=l?clamp(((cx-s[0])*dx+(cz-s[1])*dz)/l,0,1):0;let nx=cx-(s[0]+dx*t),nz=cz-(s[1]+dz*t);const d=hypot(nx,nz),rr=R+(s[4]||0);if(d>=rr||d<1e-5)return;nx/=d;nz/=d;resolve(p,off,nx,nz,rr-d,.18)}
function resolve(p,off,nx,nz,pen,e,wv=0){p.x+=nx*pen;p.z+=nz*pen;const fx=sin(p.yaw),fz=cos(p.yaw),rx=-fz,rz=fx;let vx=fx*p.u+rx*p.v,vz=fz*p.u+rz*p.v; // contact velocity incl. yaw
 const lat=off,px=vx+rx*p.r*lat,pz=vz+rz*p.r*lat,vn=px*nx+pz*nz-wv;if(vn<0){const arm=(rx*nx+rz*nz)*off,im=-(1+e)*vn/(1+arm*arm*M_/IZ);vx+=nx*im;vz+=nz*im;p.r+=arm*im*M_/IZ;const tv=(px*-nz+pz*nx)*.06;vx-=-nz*tv;vz-=nx*tv;p.u=vx*fx+vz*fz;p.v=vx*rx+vz*rz;p.r=clamp(p.r,-3.2,3.2);if(-vn>1){p.bump=max(p.bump,-vn);p.hit=max(p.hit||0,-vn)}}return vn}
function collide(p){const i=floor(p.x/8),j=floor(p.z/8);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const L=grid.get((i+a)*4096+j+b);if(L)for(const s of L)for(const o of[1.42,0,-1.42])hitSeg(p,o,.93,s)}}

// ---------------------------------------------------------------- rivals
let rivals=[],pcar,ghost,ghostRec=[],ghostBest=null;
const RN=[['Vecht',0x2f7fb5,.90],['Pion',0xe3b125,.945],['Irene',0x2c8a5d,.985]];
function rivalStep(a,dt,go){const i=idx(a.s),n=LN[i],n2=LN[(i+4)%nLap];let v=min(n.v,n2.v)*a.k;if(!go)v=0;
 // rubber band, gentle
 const gap=a.prog-P.prog;v*=clamp(1-gap*.0011,.86,1.07);
 let to=a.lane;const chk=(o,os,oo)=>{let d=os-a.s;d-=round(d/W.ll)*W.ll;if(d>0&&d<14+a.v*.5&&abs(oo-a.o)<2.05){if(o.v<a.v+1){to=oo>0?oo-2.15:oo+2.15;if(d<6.2)v=min(v,max(o.v-.5,0))}}};
 for(const b of rivals)if(b!==a)chk(b,b.s,b.o);if(P.near<7&&!(P.gh>0))chk({v:P.u},P.s,P.off);
 to=clamp(to,-1.75,1.75);a.o+=clamp(to-a.o,-dt*2.4,dt*2.4)*min(1,a.v/5);
 const acc=v>a.v?min(G_.F/M_*(.6+.4*min(1,a.v/5)),G_.P/M_/max(a.v,4))*1.02:-7;a.v=v>a.v?min(v,a.v+acc*dt):max(v,a.v+acc*dt);a.kick*=exp(-dt*2.5);a.s+=a.v*dt;a.prog+=a.v*dt;
 const k=idx(a.s),q=LN[k],r=LN[(k+1)%nLap],f=((a.s%W.ll+W.ll)%W.ll-cum[k])/(cum[k+1]-cum[k]),tx=lerp(q.tx,r.tx,f),tz=lerp(q.tz,r.tz,f),o=a.o+a.kick;const X=lerp(q.x,r.x,f)-tz*o,Z=lerp(q.z,r.z,f)+tx*o;
 const yaw=atan2(tx,tz)-clamp((to-a.o)*.05,-.1,.1)*(a.v>3?1:0)*1;let dy=yaw-a.yaw;dy-=round(dy/2/PI)*2*PI;a.yaw+=dy*min(1,dt*9);a.x=X;a.z=Z;const y=(gnd(X+tx*1.4,Z+tz*1.4)+gnd(X-tx*1.4,Z-tz*1.4))/2+(humpAtFast(X+tx*1.4,Z+tz*1.4)+humpAtFast(X-tx*1.4,Z-tz*1.4))/2;a.y=lerp(a.y,y,min(1,dt*14));a.pitch=lerp(a.pitch,-(v>a.v+.3?.02:v<a.v-.3?-.03:0)-atan2(gnd(X+tx*1.4,Z+tz*1.4)+humpAtFast(X+tx*1.4,Z+tz*1.4)-gnd(X-tx*1.4,Z-tz*1.4)-humpAtFast(X-tx*1.4,Z-tz*1.4),2.8)*.8,min(1,dt*10));a.wheel+=a.v*dt/.365;a.brake=v<a.v-.4;
 // contact with player
 const dx=P.x-a.x,dz=P.z-a.z;if(a===rivals[0])P.gh=max(0,(P.gh||0)-dt);if(abs(P.u)<1.6&&go&&dx*dx+dz*dz<30&&(P.jm=(P.jm||0)+dt)>.9){P.gh=3;P.jm=0}else if(abs(P.u)>3)P.jm=0;if(!(P.gh>0)&&dx*dx+dz*dz<30)for(const oa of[1.35,-1.35])for(const op of[1.35,-1.35]){const cx=a.x+sin(a.yaw)*oa,cz=a.z+cos(a.yaw)*oa,px=P.x+sin(P.yaw)*op,pz=P.z+cos(P.yaw)*op;let nx=px-cx,nz=pz-cz;const d=hypot(nx,nz);if(d<1.88&&d>.01){nx/=d;nz/=d;const wv=(sin(a.yaw)*nx+cos(a.yaw)*nz)*a.v,vn=resolve(P,op,nx,nz,(1.88-d)*.7,.25,wv);const side=(nx*-cos(a.yaw)+nz*sin(a.yaw));a.kick=clamp(a.kick-side*(1.88-d)*.8,-.7,.7);if(vn<0)a.v=max(0,a.v+vn*.35*(sin(a.yaw)*nx+cos(a.yaw)*nz>0?1:-.4))}}
}

// ---------------------------------------------------------------- input
const K={},I={st:0,th:0,br:0,hb:0};let tst=0,tg=0,tb=0,th_=0;
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey)return;K[e.code]=1;if(/Arrow|Space/.test(e.code)&&state==='play')e.preventDefault();if(e.repeat)return;if(e.code==='KeyC')nextCam();if(e.code==='KeyR')reset();if(e.code==='Escape'||e.code==='KeyP')state==='play'?pause():paused&&resume()});
addEventListener('keyup',e=>K[e.code]=0);addEventListener('blur',()=>{for(const k in K)K[k]=0});
function hold(id,f){const e=$(id),ids=new Set;e.addEventListener('pointerdown',v=>{v.preventDefault();ids.add(v.pointerId);try{e.setPointerCapture(v.pointerId)}catch{}e.classList.add('on');f(1)});const u=v=>{ids.delete(v.pointerId);if(!ids.size){e.classList.remove('on');f(0)}};for(const t of['pointerup','pointercancel','lostpointercapture'])e.addEventListener(t,u)}
hold('gas',v=>tg=v);hold('brk',v=>tb=v);hold('drf',v=>th_=v);let bl=0,br=0;hold('aL',v=>{bl=v;tst=br-bl});hold('aR',v=>{br=v;tst=br-bl});
{const e=$('steer'),k=$('knob').firstElementChild;let id=null,x0=0;const mv=x=>{const d=clamp((x-x0)/80,-1,1);if(abs(x-x0)>80)x0=x-sign(d)*80;tst=sign(d)*abs(d)**1.55;k.style.transform=`translateX(${d*52}px)`};
 e.addEventListener('pointerdown',v=>{v.preventDefault();if(id!==null)return;id=v.pointerId;x0=v.clientX;try{e.setPointerCapture(id)}catch{}});e.addEventListener('pointermove',v=>{if(v.pointerId===id)mv(v.clientX)});const u=v=>{if(v.pointerId===id){id=null;tst=0;k.style.transform=''}};e.addEventListener('pointerup',u);e.addEventListener('pointercancel',u);e.addEventListener('lostpointercapture',u)}
for(const t of['touchmove','gesturestart','contextmenu','dblclick'])document.addEventListener(t,e=>{if(state==='play'||t!=='touchmove')e.preventDefault()},{passive:false});
let kst=0;function input(dt){const l=(K.ArrowLeft||K.KeyA?1:0),r=(K.ArrowRight||K.KeyD?1:0),t=r-l;kst+=clamp(t-kst,-dt*(t?4.2:7),dt*(t?4.2:7));let gp=null;try{gp=[...(navigator.getGamepads?.()||[])].find(g=>g&&g.connected)}catch{}
 I.st=clamp(kst+tst,-1,1);I.br=max(K.ArrowDown||K.KeyS?1:0,tb);I.th=max(K.ArrowUp||K.KeyW?1:0,tg,MOB&&opt.auto&&!tb&&state==='play'?1:0);I.hb=K.Space||th_?1:0;
 if(gp){const a=gp.axes[0]||0;if(abs(a)>.1)I.st=clamp(a*abs(a),-1,1);I.th=max(I.th,gp.buttons[7]?.value||0);I.br=max(I.br,gp.buttons[6]?.value||0);if(gp.buttons[0]?.pressed)I.hb=1}}

// ---------------------------------------------------------------- game flow
let state='load',paused=false,mode='race',clock=0,cd=0,fin=false,wrong=0,camM=0,steps=0,msgT=0;
const fmt=t=>`${floor(t/60)}:${(t%60).toFixed(1).padStart(4,'0')}`;
function msg(t,d=1.2){$('msg').textContent=t;$('msg').style.opacity=1;msgT=d}
function start(m){mode=m;profile();audio();AC?.resume?.();paused=false;fin=false;clock=0;for(const a of rivals)scene.remove(a.g);rivals=[];
 paint();const s0=W.start-3.5;let ps=s0,po=0;
 if(m==='race'){RN.forEach(([n,c,k],i)=>{const g=makeCar(c),s=s0-i*8,o=i%2?-1.35:1.35;const a={n,g,s,o,lane:[.95,-.95,.8][i],k,v:0,yaw:0,prog:-i*8,x:0,z:0,y:0,kick:0,wheel:0,pitch:0};const q=LN[idx(s)];a.yaw=atan2(q.tx,q.tz);a.y=gnd(q.x,q.z);rivals.push(a)});ps=s0-24;po=-1.35}
 place(P,ps,po);P.s=ps;P.prog=ps-s0;P.lap=0;P.gi=P.i;stuck=0;P.near=0;P.off=po;P.best=0;P.maxp=P.prog;P.done=0;steps=0;ghostRec=[];lapT=0;
 ghostBest=m==='time'?store.get('ghost3-'+opt.rij,null):null;if(ghostBest&&!ghost){ghost=makeCar(0xffffff);const gm=new T.MeshBasicMaterial({color:0xcfe6ff,transparent:true,opacity:.28,depthWrite:false});ghost.traverse(o=>{if(o.isMesh){o.material=gm;o.castShadow=false}})}if(ghost)ghost.visible=!!ghostBest;
 for(const a of rivals){a.v=0;rivalStep(a,.001,false);a.v=0}
 $('menu').hidden=true;$('hud').hidden=false;state='play';cd=m==='free'?0:3.6;hudMode();camSnap=true;lodT=0;if(MOB){const d=document.documentElement;try{d.requestFullscreen?.({navigationUI:'hide'})?.then(()=>screen.orientation?.lock?.('landscape').catch(()=>{})).catch(()=>{})}catch{}}
 if(MOB&&innerHeight>innerWidth&&!store.get('rot',0)){msg('Draai je telefoon voor meer zicht',2.5);store.set('rot',1)}}
let lapT=0,camSnap=true,stuck=0;
function hudMode(){$('touch').hidden=!TOUCH;$('hud').classList.toggle('auto',opt.auto);$('knob').parentElement.style.display=opt.steer==='duim'?'':'none';$('aL').style.display=$('aR').style.display=opt.steer==='duim'?'none':''}
function pause(){if(state!=='play')return;state='menu';paused=true;$('mt').textContent='Pauze';$('res').hidden=true;$('mGo').hidden=false;$('menu').hidden=false}
function resume(){audio();AC?.resume?.();paused=false;$('menu').hidden=true;state='play';hudMode()}
function finish(){fin=true;const t=clock;let r='';if(mode==='race'){const pl=1+rivals.filter(a=>a.fin).length;const nm=['Gewonnen!','Tweede!','Derde','Vierde'][pl-1];msg(nm,3);r=`${nm} Je reed ${opt.laps} ${opt.laps>1?'rondes':'ronde'} in ${fmt(t)}.`}
 setTimeout(()=>{if(state!=='play'||!fin)return;state='menu';paused=false;$('mt').textContent='Rondje Zuilen';$('mGo').hidden=true;$('res').textContent=r;$('res').hidden=!r;$('menu').hidden=false},3200)}
function reset(){if(state!=='play')return;const j=mode==='free'?near(P.x,P.z).i:P.gi??P.i,pr=P.prog;let d=cum[j]-P.s;d-=round(d/W.ll)*W.ll;place(P,cum[j],0);P.prog=pr+d;P.s=cum[j];P.near=0;stuck=0;P.gh=3;camSnap=true}
function lapLogic(dt){const e=near(P.x,P.z,P.i,14),n=LN[e.i];P.i=e.i;P.near=e.d;const ds=(P.x-n.x)*n.tx+(P.z-n.z)*n.tz;P.off=(P.x-n.x)*-n.tz+(P.z-n.z)*n.tx;const s=cum[e.i]+ds;let d=s-P.s;d-=round(d/W.ll)*W.ll;P.s=s;if(abs(d)<30)P.prog+=d;
 if(e.d<5&&sin(P.yaw)*n.tx+cos(P.yaw)*n.tz>.3)P.gi=e.i;stuck=abs(P.u)<.8&&(I.th>0||I.br>0)&&cd<=0&&!fin?stuck+dt:0;if(stuck>2.6){reset();msg('Terug op de weg',1);return}

 const dot=sin(P.yaw)*n.tx+cos(P.yaw)*n.tz;wrong=mode!=='free'&&dot<-.5&&P.u>4&&e.d<9?wrong+dt:0;if(wrong>1.1&&msgT<=0){const g=near(P.x,P.z);/* on the other lane we may simply be out of window */if(g.d<e.d-1.2&&mode!=='race'&&false)P.i=g.i;msg('Verkeerde kant op',.6)}
 if(e.d>48&&mode!=='free'){reset();msg('Terug op de weg',1)}
 if(mode==='free'){const g=near(P.x,P.z);P.i=g.i;if(g.d>62){reset();msg('Terug op de weg',1)}return}
 if(P.prog>=(P.lap+1)*W.ll+3.5&&!fin){P.lap++;const t=lapT;lapT=0;blip(880,.25);if(mode==='time'){const b=store.get('best3-'+opt.rij,0);if(!b||t<b){store.set('best3-'+opt.rij,+t.toFixed(2));store.set('ghost3-'+opt.rij,ghostRec);ghostBest=ghostRec;if(!ghost){ghost=makeCar(0xffffff);const gm=new T.MeshBasicMaterial({color:0xcfe6ff,transparent:true,opacity:.28,depthWrite:false});ghost.traverse(o=>{if(o.isMesh){o.material=gm;o.castShadow=false}})}ghost.visible=true;msg(b?`Record ${fmt(t)}`:fmt(t),2.2)}else msg(`${fmt(t)}  +${(t-b).toFixed(1)}`,2.2);ghostRec=[];bests()}else if(P.lap>=opt.laps)finish();else msg(`Ronde ${P.lap+1}`,1.2)}
 for(const a of rivals)if(!a.fin&&a.prog>=opt.laps*W.ll+3.5){a.fin=true}}
function bests(){const b=store.get('best3-'+opt.rij,0);$('best').textContent=b?`Je record: ${fmt(b)}`:'Rijd tegen je eigen schim'}
let acc=0;
function sim(dt){acc=min(acc+dt,.1);const h=1/120;while(acc>=h){acc-=h;tick(h)}}
function tick(h){input(h);const go=cd<=.6||mode==='free';let inp=I;if(cd>0){const b=Math.ceil(cd-.6);cd-=h;const a=Math.ceil(cd-.6);if(a!==b){if(a>0){msg(a,.9);blip(440,.15)}else{msg('Rijden!',.9);blip(880,.4)}}}
 if(!go)inp={st:I.st,th:0,br:0,hb:0};if(go&&!fin)inp=assist(I);if(fin)inp={st:auto(),th:0,br:.35*(P.u>1?1:0),hb:0};
 phys(P,inp,h);collide(P);if(go&&mode!=='free'&&!fin){clock+=h;lapT+=h}else if(mode==='free')clock+=h;for(const a of rivals)rivalStep(a,h,go);
 if(++steps%4===0){lapLogic(h*4);if(mode==='time'&&go&&steps%12===0)ghostRec.push(+P.x.toFixed(2),+P.y.toFixed(2),+P.z.toFixed(2),+P.yaw.toFixed(3))}
 if(P.hit>1.5){thump(P.hit);shake=min(1,P.hit*.09);if(MOB)navigator.vibrate?.(min(60,P.hit*6))}else if(P.bump>1.2){thump(P.bump*.5);shake=max(shake,min(.35,P.bump*.07))}P.hit=0;P.bump=0;marks()}
const AI_={st:0,th:0,br:0,hb:0};function assist(q){AI_.st=q.st;AI_.th=q.th;AI_.br=q.br;AI_.hb=q.hb;const n=LN[P.i];if(P.near>7||q.hb||P.u<2)return AI_;const dot=sin(P.yaw)*n.tx+cos(P.yaw)*n.tz;if(dot<.45)return AI_;
 const rust=opt.rij!=='sport';let vt=min(LN[(P.i+2)%nLap].v,LN[(P.i+4)%nLap].v);if(rust&&!(P.gh>0))for(const a of rivals){let d=a.s-P.s;d-=round(d/W.ll)*W.ll;if(d>0&&d<5.5+P.u*.45&&abs(a.o-P.off)<1.75)vt=min(vt,max(2.5,a.v+(d-6)*.5))}
 if(MOB&&opt.auto&&!q.br){AI_.th=clamp((vt*(rust?1:1.02)-P.u)*.6,0,1);if(P.u>vt+1.2)AI_.br=clamp((P.u-vt)*.14,0,.6)}else if(rust&&P.u>vt*1.10&&!q.br){AI_.th=0;AI_.br=clamp((P.u-vt*1.06)*.12,0,.5)}
 if(rust){const la=(P.i+round((4+P.u*.62)/2))%nLap,t=LN[la],o=clamp(P.off,-1.5,1.5)*.8,x=t.x-t.tz*o,z=t.z+t.tx*o;let d=P.yaw-atan2(x-P.x,z-P.z);d-=round(d/2/PI)*2*PI;const a=clamp(d*(1+P.u*.12)*2.6-P.r*.30,-1,1);AI_.st=clamp(q.st*.85+a*(.72-.5*abs(q.st)),-1,1)}
 return AI_}
let shake=0;function auto(){const n=LN[(P.i+5)%nLap],a=atan2(n.x-P.x,n.z-P.z);let d=P.yaw-a;d-=round(d/2/PI)*2*PI;return clamp(d*2.5,-1,1)}

// ---------------------------------------------------------------- skid marks + smoke
let SK,sp,sn=0,sl=[null,null];function fx(){const N=900,g=new T.BufferGeometry;SK={g,p:new Float32Array(N*12),a:new Float32Array(N*4),N,k:0};g.setAttribute('position',new T.BufferAttribute(SK.p,3));g.setAttribute('al',new T.BufferAttribute(SK.a,1));const ix=[];for(let i=0;i<N;i++)ix.push(i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2);g.setIndex(ix);const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6,vertexShader:'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float a;void main(){gl_FragColor=vec4(.02,.02,.022,a);}'}));m.frustumCulled=false;m.renderOrder=2;scene.add(m);noRefl.push(m);
 const n=MOB?90:170,q=new T.BufferGeometry;sp={p:new Float32Array(n*3),a:new Float32Array(n*2),d:Array.from({length:n},()=>({l:0})),n,g:q};q.setAttribute('position',new T.BufferAttribute(sp.p,3));q.setAttribute('a',new T.BufferAttribute(sp.a,2));const pm=new T.Points(q,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:800}},vertexShader:'attribute vec2 a;varying float v;uniform float h;void main(){v=a.x;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(a.y*h/-m.z,420.);}',fragmentShader:'varying float v;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.80,.66,.50)*.62,v*pow(max(0.,1.-d),1.5));}'}));pm.frustumCulled=false;pm.renderOrder=3;scene.add(pm);sp.m=pm}
function puff(x,z,u,yaw){const s=sp.d[sn=(sn+1)%sp.n];Object.assign(s,{l:.62,x:x+(random()-.5)*.3,y:gnd(x,z)+.18,z:z+(random()-.5)*.3,vx:sin(yaw)*u*.42+(random()-.5)*1.1,vy:.7+random()*.9,vz:cos(yaw)*u*.42+(random()-.5)*1.1,s:.35})}
function marks(){if(opt.nat>0&&steps%14===0)for(const a of[P,...rivals]){const u=a===P?P.u:a.v;if(u>7&&(a!==P||!P.air&&P.sf!==1)){const o=random()<.5?.75:-.75;puff(a.x-sin(a.yaw)*1.9-cos(a.yaw)*o,a.z-cos(a.yaw)*1.9+sin(a.yaw)*o,u,a.yaw)}}
 if(steps%5)return;const on=P.slip>.16&&!P.air&&P.sf!==1&&abs(P.u)>3;const rx=-cos(P.yaw),rz=sin(P.yaw);[.8,-.8].forEach((o,w)=>{const x=P.x-sin(P.yaw)*LB+rx*o,z=P.z-cos(P.yaw)*LB+rz*o,y=gnd(x,z)+humpAtFast(x,z)+.018,c=[x-rx*.1,y,z-rz*.1,x+rx*.1,y,z+rz*.1];if(on&&sl[w]){const k=SK.k;SK.p.set(sl[w],k*12);SK.p.set(c,k*12+6);const a=min(.55,(P.slip-.12)*2.2);SK.a.fill(a,k*4,k*4+4);SK.k=(k+1)%SK.N;SK.g.attributes.position.needsUpdate=SK.g.attributes.al.needsUpdate=true}sl[w]=on?c:null;if(on&&P.slip>.24&&random()<.5){const s=sp.d[sn=(sn+1)%sp.n];Object.assign(s,{l:1,x,y:y+.15,z,vx:(random()-.5)*1.2,vy:.5+random()*.5,vz:(random()-.5)*1.2,s:.5})}})}

// ---------------------------------------------------------------- view
function nextCam(){camM=(camM+1)%3;camSnap=true}
const cp=new T.Vector3,ct=new T.Vector3,v3=new T.Vector3;let cy=0,fov=60;
function pose(g,p,st){g.position.set(p.x,p.y,p.z);g.rotation.set(0,p.yaw,0);const u=g.userData;u.b.rotation.set(p.pitch,0,p.roll||0);u.wh.forEach((w,i)=>{w.rotation.y=i<2?-st:0;w.children[0].rotation.x=p.wheel})}
function camera(dt){const f=P.u>=-1?1:-1,asp=cam.aspect,pt=asp<.8;const sx=sin(P.yaw),sz=cos(P.yaw);shake*=exp(-dt*5);const sk=CALM?0:shake+min(.05,abs(P.u)*.0007);
 if(camM===0){let dy=P.yaw-cy;dy-=round(dy/2/PI)*2*PI;cy=camSnap?P.yaw:cy+dy*min(1,dt*(4.4+abs(P.u)*.06));const D_=(pt?7.6:6.3)+abs(P.u)*.024,h=(pt?2.8:2.15);v3.set(P.x-sin(cy)*D_,0,P.z-cos(cy)*D_);const y=P.y+h;cp.set(v3.x,camSnap?y:lerp(cp.y,y,min(1,dt*9)),v3.z);cp.y=max(cp.y,gnd(cp.x,cp.z)+.6);ct.set(P.x+sin(cy)*4,P.y+(pt?1.0:1.12),P.z+cos(cy)*4)}
 else{const a=camM===1?.55:-.12,h=camM===1?1.32:1.24,o=camM===1?0:.36;v3.set(sx*a+cos(P.yaw)*o,h,sz*a-sin(P.yaw)*o);cp.set(P.x+v3.x,P.y+v3.y,P.z+v3.z);ct.set(cp.x+sx*10,cp.y-Math.tan(P.pitch)*10-.25,cp.z+sz*10)}
 pcar.visible=camM===0;cam.position.copy(cp);if(sk>.001){cam.position.x+=(random()-.5)*sk*.16;cam.position.y+=(random()-.5)*sk*.16}cam.lookAt(ct);if(!CALM){const t=uT.value,q=min(1,abs(P.u)/20)*(P.sf===0?.35:1);cam.rotateZ((camM?-P.roll*.6:-P.roll*.45)+(sin(t*7.3)+sin(t*11.7+1))*.0011*q);cam.rotateX((sin(t*8.9)+sin(t*13.1+2))*.0010*q)}
 const F=(pt?74:54)+min(14,abs(P.u)*.38)+(camM?10:0);fov=camSnap?F:lerp(fov,F,min(1,dt*3));if(abs(cam.fov-fov)>.05){cam.fov=fov;cam.updateProjectionMatrix()}camSnap=false}
let ma=0;function menuCam(dt){ma+=CALM?0:dt*.07;const a=P.yaw+2.55+sin(ma)*.5,pt=cam.aspect<.8,r=pt?8.6:6.2;cam.position.set(P.x+sin(a)*r*-1*-1,P.y+1.35,P.z+cos(a)*r);cam.position.y=max(cam.position.y,gnd(cam.position.x,cam.position.z)+.9);const sh=innerHeight<480?-1.15:pt?-1.9:-.35;ct.set(P.x,P.y+sh,P.z);cam.lookAt(ct);const f=pt?60:46;if(cam.fov!==f){cam.fov=f;cam.updateProjectionMatrix()}pcar.visible=true}
function sunUpdate(){const d=v3;cam.getWorldDirection(d);const r=sun.userData.r,o=r*.72,ts=2*r/sun.shadow.mapSize.x;let x=cam.position.x+d.x*o,z=cam.position.z+d.z*o;const y=2;// snap to texels in light space
 const right=new T.Vector3(0,1,0).cross(SUN).normalize(),up=new T.Vector3().crossVectors(SUN,right);const c=new T.Vector3(x,y,z),a=c.dot(right),b=c.dot(up);c.addScaledVector(right,round(a/ts)*ts-a).addScaledVector(up,round(b/ts)*ts-b);sun.target.position.copy(c);sun.position.copy(c).addScaledVector(SUN,170);sun.target.updateMatrixWorld()}
// minimap
let mp;function mapInit(){const c=$('map'),r=c.getBoundingClientRect(),k=min(devicePixelRatio||1,2),w=(r.width||104)*k,h=(r.height||128)*k;c.width=w;c.height=h;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const p of LN){x0=min(x0,p.x);x1=max(x1,p.x);z0=min(z0,p.z);z1=max(z1,p.z)}const s=min((w-16*k)/(x1-x0),(h-16*k)/(z1-z0));mp={c:c.getContext('2d'),k,w,h,f:(x,z)=>[w/2+(x-(x0+x1)/2)*s,h/2+(z-(z0+z1)/2)*s]}}
function map(){const{c,k,w,h,f}=mp;c.clearRect(0,0,w,h);c.lineJoin='round';for(const[l,s]of[[7,'#0006'],[3.4,'#fff']]){c.beginPath();for(let i=0;i<nLap;i+=4){const p=f(LN[i].x,LN[i].z);i?c.lineTo(...p):c.moveTo(...p)}c.closePath();c.lineWidth=l*k;c.strokeStyle=s;c.stroke()}const dot=(x,z,col,r)=>{const p=f(x,z);c.beginPath();c.arc(p[0],p[1],r*k,0,7);c.fillStyle=col;c.fill();c.lineWidth=1.5*k;c.strokeStyle='#fff';c.stroke()};for(const a of rivals)dot(a.x,a.z,'#'+new T.Color(a.g.userData.m.color).getHexString(),4);dot(P.x,P.z,'#c8432f',5.5)}
let ht=0,lastSt='';function hud(dt){if(msgT>0&&(msgT-=dt)<=0)$('msg').style.opacity=0;ht-=dt;if(ht>0)return;ht=.066;$('kmh').textContent=round(abs(P.u)*3.6);const pw=$('pw').firstElementChild,q=clamp(P.thr>0?P.thr:P.brk?-.9*P.brk:P.u>1?-.3:0,-1,1);pw.style.left=(q<0?30+q*30:30)+'%';pw.style.width=abs(q)*(q<0?30:70)+'%';pw.style.background=q<0?'#7fd48a':'#fff';
 if(mode==='race'){const pl=1+rivals.filter(a=>a.prog>P.prog).length;$('pos').innerHTML=`${pl}<small>e van ${rivals.length+1}</small>`;$('time').textContent=fmt(clock);$('sub').textContent=opt.laps>1?`Ronde ${min(P.lap+1,opt.laps)} van ${opt.laps}`:''}
 else if(mode==='time'){const b=store.get('best3-'+opt.rij,0);$('pos').textContent='';$('time').textContent=fmt(lapT);$('sub').textContent=b?`Record ${fmt(b)}`:'Eerste ronde'}else{$('pos').textContent='';$('time').textContent='Vrij rijden';$('sub').textContent=''}
 let st='';for(const n of W.names)if(cum[P.i]>=n[0])st=n[1];if(st!==lastSt)$('street').textContent=lastSt=st;map()}
// menu options
function seg(id,items,key,cb){const e=$(id);for(const[v,t,css]of items){const b=document.createElement('button');if(css){b.className='col';b.style.background=css;b.setAttribute('aria-label',t)}else b.textContent=t;b.dataset.v=JSON.stringify(v);b.onclick=()=>{opt[key]=v;store.set('opt',opt);segs();cb&&cb()};e.append(b)}e.dataset.k=key}
function segs(){for(const e of document.querySelectorAll('.seg'))for(const b of e.querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.v===JSON.stringify(opt[e.dataset.k]))}
function paint(){const c=COLS[opt.col]??COLS[0];pcar.userData.m.color.set(c);pcar.userData.mi.material.color.set(c)}
seg('oL',[[1,'1'],[2,'2'],[3,'3']],'laps');seg('oR',[['rust','Rustig'],['sport','Sport']],'rij',()=>bests());seg('oW',[[0,'Droog'],[.36,'Vochtig'],[.8,'Nat']],'nat');seg('oS',[['duim','Schuif'],['knop','Knoppen']],'steer');seg('oA',[[true,'Automatisch'],[false,'Pedaal']],'auto');seg('oC',[['Rood','#b51f1c'],['Wit','#e9ebee'],['Blauw','#1f4c8f'],['Zwart','#16181b'],['Grijs','#6d7479'],['Groen','#2f6b4d']].map((a,i)=>[i,a[0],a[1]]),'col',paint);seg('oM',[[true,'Aan'],[false,'Uit']],'snd');segs();
if(!TOUCH){$('oS').hidden=$('oA').hidden=true;$('help').textContent='Pijltjes of WASD rijden, spatie handrem, C camera, R terug op de weg, Esc pauze. Een gamepad werkt ook.'}else $('help').textContent='Links schuif je om te sturen, rechts zitten rem en drift.';
$('mRace').onclick=()=>start('race');$('mTime').onclick=()=>start('time');$('mFree').onclick=()=>start('free');$('mGo').onclick=resume;$('bP').onclick=pause;$('bC').onclick=nextCam;$('bR').onclick=reset;
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();AC?.suspend?.()}});
function size(){const w=innerWidth,h=innerHeight;ren.setPixelRatio(PR);ren.setSize(w,h,false);targets();cam.aspect=w/h;cam.updateProjectionMatrix();if(sp)sp.m.material.uniforms.h.value=h*PR*.9;if(mp)mapInit()}addEventListener('resize',size);
let last=0,fr=0,ft=0,fc=0,warm=0;
function render(dt){uT.value+=dt;const g=state==='play';if(g)camera(dt);else menuCam(dt);pose(pcar,P,P.st);pcar.userData.m.userData.u.brk.value=I.br>0&&g?1:0;for(const a of rivals){pose(a.g,a,0);a.g.userData.m.userData.u.brk.value=a.brake?1:0}
 if(ghost&&ghost.visible&&ghostBest){const k=lapT*10,i=floor(k)*4,f=k%1;if(i+7<ghostBest.length&&mode==='time'){const b=ghostBest;let dy=b[i+7]-b[i+3];ghost.position.set(lerp(b[i],b[i+4],f),lerp(b[i+1],b[i+5],f),lerp(b[i+2],b[i+6],f));ghost.rotation.y=b[i+3]+dy*f;ghost.scale.setScalar(1)}else ghost.scale.setScalar(.0001)}
 if(sp){sp.d.forEach((s,i)=>{if(s.l>0){s.l-=dt*1.1;s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.s+=dt*2.2}sp.p[i*3]=s.x||0;sp.p[i*3+1]=s.y||-50;sp.p[i*3+2]=s.z||0;sp.a[i*2]=max(0,s.l)*.20;sp.a[i*2+1]=s.s||0});sp.g.attributes.position.needsUpdate=sp.g.attributes.a.needsUpdate=true}
 worldU.sky.position.copy(cam.position);lodT-=dt;if(lodT<=0){lodT=.22;lod()}
 flocks(dt);if(!MOB||fr%2===0){sunUpdate();ren.shadowMap.needsUpdate=true}const cr=MOB?420:900;for(const m of chunks){m.visible=hypot(m.position.x-cam.position.x,m.position.z-cam.position.z)<cr}
 cam.updateMatrixWorld();{const m=TIER<3&&opt.nat>0;if(m&&(TIER<1||fr%2===0))mirror();RU.rOn.value=m?1:0;RU.uW.value=opt.nat}fr++;
 post(dt)}
function loop(t){requestAnimationFrame(loop);const dt=min(.1,(t-last)/1000||.016);last=t;if(state==='play'){sim(dt);hud(dt)}render(dt);sound(P,dt);
 // keep it smooth: trade resolution for frame rate
 if(warm++>40&&dt<.12){ft+=dt;if(++fc===45){const a=ft/45;if(a>1/47){if(PR>1.15)PR=max(1.15,PR*.85);else if(TIER<1)TIER=1;else if(PR>.95)PR=.95;else if(TIER<2)TIER=2;else if(PR>.75)PR=.75;else if(TIER<3)TIER=3;else if(sun.shadow.mapSize.x>1024){sun.shadow.mapSize.set(1024,1024);sun.shadow.map?.dispose();sun.shadow.map=null}size()}ft=fc=0}}}
build().then(()=>{makeHB();pcar=makeCar(COLS[opt.col]);fx();size();place(P,W.start+34,0);P.s=P.prog=0;mapInit();bests();ren.compile(scene,cam);lod();state='menu';$('menu').hidden=false;$('load').style.opacity=0;setTimeout(()=>$('load').remove(),700);
 self.__g={P,I,K,LN,TREES,SEG,life:flocks,W,ren,scene,cam,start,tick,render,rivals:()=>rivals,opt,set:(k,v)=>{if(k==='camM')camM=v;if(k==='state')state=v},hud,place,cum,lod,surf,gnd,snap:()=>{camSnap=true;lodT=0},auto,get:()=>({state,clock,cd,fin,PR,lapT})};
 if(!self.__noloop)requestAnimationFrame(loop)}).catch(e=>{console.error(e);$('lt').textContent='Laden lukt niet. Ververs de pagina of probeer een recente browser. ('+e.message+')'});
