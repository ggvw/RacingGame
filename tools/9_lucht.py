import numpy as np,cv2,math
from scipy import ndimage as nd
w,hh,n=3072,1536,2048
def field(seed,s0,p,o=8):
    z=0
    for i in range(o):
        s=s0/2**i
        if s<.5:break
        z=z+nd.gaussian_filter(np.random.default_rng(seed+i).standard_normal((n,n)).astype(np.float32),s,mode='wrap')*s*(p**i)*1.0
    return ((z-z.mean())/z.std()).astype(np.float32)
z=field(40,130,.72);z2=field(80,60,.8);cir=nd.gaussian_filter(np.random.default_rng(9).standard_normal((n,n)).astype(np.float32),(3,46),mode='wrap');cir=(cir/cir.std()).astype(np.float32)
az=(np.arange(w)+.5)/w*2*np.pi-np.pi;el=np.pi/2-(np.arange(hh)+.5)/hh*np.pi;AZ,EL=np.meshgrid(az,el)
dx,dy,dz=np.cos(EL)*np.sin(AZ),np.sin(EL),-np.cos(EL)*np.cos(AZ)
sa,se=math.radians(278),math.radians(14);sd=np.array([math.cos(se)*math.sin(sa),math.sin(se),-math.cos(se)*math.cos(sa)])
cs=np.clip(dx*sd[0]+dy*sd[1]+dz*sd[2],-1,1);c0=np.clip(cs,0,1)
e=np.clip(dy,0,1)[...,None]
# linear light
zen=np.array([.085,.17,.36]);mid=np.array([.27,.39,.56]);hor=np.array([.98,.70,.44]);ho2=np.array([.52,.56,.62])
toward=(.5+.5*(dx*sd[0]+dz*sd[2])/np.maximum(np.hypot(dx,dz),1e-3))[...,None]**1.6
H=ho2*(1-toward)+hor*toward;sky=zen+(mid-zen)*np.exp(-e*3.2)+(H-mid)*np.exp(-e*9.5)
sky+=np.array([1.,.62,.28])*(c0**4*.30+c0**30*.75+c0**350*1.2)[...,None]
def layer(f,h,sc,th,sf,off):
    k=sc/np.maximum(dy+h,.012);mx=dx*k+off;my=dz*k+off*.7
    g=lambda ox,oy:cv2.remap(f,((mx+ox)%n).astype(np.float32),((my+oy)%n).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
    d=g(0,0);c=np.clip((d-th)/sf,0,1);c=c*c*(3-2*c);sh=0
    for q in(8,20,42):sh=sh+np.clip((g(sd[0]*q,sd[2]*q)-th+.15)/sf,0,1)
    return c,np.exp(-sh*.62),d
c,l,d=layer(z,.075,190,.35,.95,700)
sun=np.array([1.45,.98,.60]);sh=np.array([.27,.29,.37]);col=sh+(sun-sh)*(l*(.55+.45*(1-c)))[...,None]
rim=(c0**5*(1-c)*c*4)[...,None]*np.array([1.6,1.0,.5]);col=col*(0.8+.35*toward)+rim
a=(c*np.clip(dy/.05,0,1)**.7*.95)[...,None]
c2,l2,_=layer(cir,.10,150,.3,2.2,300);a2=(c2*.17*np.clip(dy/.12,0,1))[...,None];sky=sky*(1-a2)+(np.array([.95,.84,.74])*(.55+.5*toward))*a2
sky=sky*(1-a)+col*a
hz=(np.exp(-np.clip(dy,0,1)/.05)*.8)[...,None];sky=sky*(1-hz)+H*1.02*hz
b=dy<0;sky[b]=np.array([.15,.135,.115])
enc=np.clip(sky/1.6,0,1)**(1/2.2)   # stored with headroom, decoded in the shader
cv2.imwrite('../sky.jpg',(enc*255+np.random.default_rng(1).normal(0,.5,(hh,w,1)))[:,:,::-1].clip(0,255).astype(np.uint8),[1,92])
ev=cv2.resize(sky.astype(np.float32),(1024,512),interpolation=cv2.INTER_AREA);lu=(ev@np.array([.25,.6,.15],np.float32))[...,None];ev=ev*.75+lu*.25;cv2.imwrite('../env.jpg',((np.clip(ev/1.6,0,1)**(1/2.2))*255)[:,:,::-1].astype(np.uint8),[1,94])
v=np.clip(sky*1.1,0,None);v=np.clip((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0,1)**(1/2.2);0 and cv2.imwrite('/tmp/sky.jpg',cv2.resize((v[:hh//2+40]*255).astype(np.uint8)[:,:,::-1],(1536,404)))
