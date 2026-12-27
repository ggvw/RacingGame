# evening sky, upper hemisphere down to 8 degrees below the horizon; layered clouds with soft, eroded edges lit from the sun side
import numpy as np,cv2,math
from scipy import ndimage as nd
w,hh,n=4096,1120,2048;BOT=8.4375
def noise(seed,s):f=nd.gaussian_filter(np.random.default_rng(seed).standard_normal((n,n)).astype(np.float32),s,mode='wrap') if s<40 else cv2.resize(nd.gaussian_filter(np.random.default_rng(seed).standard_normal((n//8,n//8)).astype(np.float32),s/8,mode='wrap'),(n,n),interpolation=cv2.INTER_CUBIC);return (f/f.std()).astype(np.float32)
def fbm(seed,s0,p,o):
    z=0;a=1.
    for i in range(o):
        s=s0/2**i
        if s<.6:break
        z=z+noise(seed+i,s)*a;a*=p
    return ((z-z.mean())/z.std()).astype(np.float32)
az=(np.arange(w)+.5)/w*2*np.pi-np.pi;el=np.radians(90-(np.arange(hh)+.5)/hh*(90+BOT));AZ,EL=np.meshgrid(az.astype(np.float32),el.astype(np.float32))
dx,dy,dz=np.cos(EL)*np.sin(AZ),np.sin(EL),-np.cos(EL)*np.cos(AZ)
sa,se=math.radians(278),math.radians(14.5);sd=np.array([math.cos(se)*math.sin(sa),math.sin(se),-math.cos(se)*math.cos(sa)])
cs=np.clip(dx*sd[0]+dy*sd[1]+dz*sd[2],-1,1);c0=np.clip(cs,0,1);e=np.clip(dy,0,1)[...,None]
zen=np.array([.090,.175,.350]);mid=np.array([.285,.405,.560]);hor=np.array([1.0,.735,.480]);ho2=np.array([.55,.585,.640])
tw=(.5+.5*(dx*sd[0]+dz*sd[2])/np.maximum(np.hypot(dx,dz),1e-3))[...,None]**1.5
H=ho2*(1-tw)+hor*tw;sky=zen+(mid-zen)*np.exp(-e*3.0)+(H-mid)*np.exp(-e*8.5);sky+=np.array([1.,.64,.30])*(c0**4*.26+c0**24*.55+c0**260*1.1)[...,None]
warpx,warpy=fbm(300,90,.55,4),fbm(320,90,.55,4)
def proj(h,sc,ox,oy):k=sc/np.maximum(dy+h,.010);return dx*k+ox,dz*k+oy
def smp(f,x,y):return cv2.remap(f,(x%n).astype(np.float32),(y%n).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
sunc=np.array([1.55,1.10,.72]);shc=np.array([.30,.325,.405])
# high veil of thin cirrus, torn by wind
cx=fbm(60,60,.62,6);x,y=proj(.16,210,900,200);wx,wy=smp(warpx,x*.6,y*.6)*26,smp(warpy,x*.6,y*.6)*26;u=(x+wx)*.42+(y+wy)*.18;v=-(x+wx)*.30+(y+wy)*1.05
ci=smp(cx,u,v)*.6+smp(cx,u*2.7+300,v*2.7)*.3+smp(warpx,x*.35,y*.35)*.5;a=(sst(.15,2.3,ci)*.42*sst(.02,.22,dy))[...,None];sky=sky*(1-a)+(np.array([1.02,.90,.78])*(.62+.55*tw)+np.array([.9,.55,.25])*(c0**10)[...,None]*.5)*a
# scattered fair-weather clouds
base=fbm(40,120,.52,4);det=fbm(140,17,.66,5)
x,y=proj(.085,205,640,430)
def dens(ox,oy):
    xx,yy=x+ox,y+oy;b=smp(base,xx,yy)+.42*smp(warpx,xx*.37+50,yy*.37);d=smp(det,xx*1.3,yy*1.3);r=b-.62+.30*d;return r-(.26*np.abs(smp(det,xx*3.1+99,yy*3.1)))*(1-sst(.0,.9,r))
d=dens(0,0);far=sst(.02,.20,dy);al=sst(.0,.42+.25*(1-far),d);thick=sst(.0,1.5,d)
sh=0
for q,k in((5,.9),(12,.8),(26,.6),(48,.4)):sh=sh+np.clip(dens(sd[0]*q,sd[2]*q),0,1.4)*k
L=np.exp(-sh*.95);pw=1-.55*np.exp(-thick*3.0);lit=(L*pw*1.25+.10*(1-thick))[...,None]
col=shc*(1.05-.30*thick[...,None])+(sunc-shc)*np.clip(lit,0,1.15);col=col*(.82+.32*tw)+np.array([1.9,1.2,.62])*(c0**7*(1-thick)**2*al)[...,None]*1.3
aa=(al*sst(.0,.07,dy)*.97)[...,None];col=col*(1-.45*np.exp(-e*9))+H*.45*np.exp(-e*9);sky=sky*(1-aa)+col*aa
hz=(np.exp(-np.clip(dy,0,1)/.045)*.82)[...,None];sky=sky*(1-hz)+H*1.02*hz;b=dy<0;t=np.clip(-dy/.05,0,1)[...,None];sky=np.where(b[...,None],H*1.02*(1-t)+np.array([.30,.275,.24])*t,sky)
enc=np.clip(sky/1.6,0,1)**(1/2.2);cv2.imwrite('../sky.jpg',(enc*255+np.random.default_rng(1).normal(0,.6,(hh,w,1)))[:,:,::-1].clip(0,255).astype(np.uint8),[1,90])
full=np.zeros((2048,4096,3),np.float32);full[:hh]=sky;full[hh:]=np.array([.15,.135,.115]);full[1024:]=np.array([.16,.142,.12])
ev=cv2.resize(full,(1024,512),interpolation=cv2.INTER_AREA);lu=(ev@np.array([.25,.6,.15],np.float32))[...,None];ev=ev*.75+lu*.25;cv2.imwrite('../env.jpg',((np.clip(ev/1.6,0,1)**(1/2.2))*255)[:,:,::-1].astype(np.uint8),[1,94])
