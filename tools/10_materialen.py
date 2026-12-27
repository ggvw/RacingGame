# material layers 20-23: aged brick, modern brick, clay roof tiles, concrete. rgb = relative colour (mean .35 linear), tinted per building; n.b = brick/mortar mask
import numpy as np,cv2
from scipy import ndimage as nd
S=512;rng=np.random.default_rng(11);YY,XX=np.mgrid[0:S,0:S]
def noise(sig,s=S):n=nd.gaussian_filter(rng.standard_normal((s,s)),sig,mode='wrap');return n/n.std()
def enc(l):l=np.clip(l,0,1);return np.where(l<.0031308,l*12.92,1.055*l**(1/2.4)-.055)*255
def normal(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k;n=np.dstack([-dx,-dy,np.ones_like(h)]);n/=np.linalg.norm(n,axis=2)[:,:,None];return n*.5+.5
def bricks(cross,sig,dark,jx,jy,rough):
    ny=28;v=(YY+.5)/S*ny+noise(26)*.03;r=np.floor(v).astype(int)%ny;hd=(r%2==1)&cross # header courses alternate with stretchers
    nx=np.where(hd,16,8);off=np.where(cross,np.where(hd,.25,np.where(r%4==0,0,.5)),np.where(r%2,.5,0));u=(XX+.5)/S*nx+off+noise(30)*.02;c=np.floor(u).astype(int)%nx
    W,H=S/nx,S/ny;fx=(u%1)*W;fy=(v%1)*H;wob=noise(3)*.35;d=np.minimum(np.minimum(fx,W-fx)-jx,np.minimum(fy,H-fy)-jy)+wob*rough;m=np.clip(d/1.1+.5,0,1);edge=np.clip(d/2.6,0,1)
    idx=r*16+c;q=lambda:rng.standard_normal(ny*16)[idx]
    L=np.exp(q()*sig);dk=rng.random(ny*16)[idx]<dark;L=np.where(dk,L*rng.uniform(.56,.78,ny*16)[idx],L);hue=q()*.055;rgb=np.dstack([L*(1+hue),L*(1+hue*.1-np.where(dk,.03,0)),L*(1-hue*1.1+np.where(dk,.14,0))])
    rgb*=(1+noise(.8)*.07+noise(5)*.05+noise(70)*.05)[:,:,None]*(.86+.14*edge)[:,:,None]
    j=.95*(1+noise(.9)*.10+noise(18)*.10);rgb=rgb*m[:,:,None]+np.dstack([j]*3)*(1-m[:,:,None]);mm=m[:,:,None];b=rgb[m>.6].mean(0);rgb=np.where(mm>.5,rgb/b.mean(),rgb)
    tilt=(rng.random(ny*16)[idx]-.5)*(fx/W-.5)*.5+(rng.random(ny*16)[idx]-.5)*(fy/H-.5)*.35
    h=np.sqrt(edge)*1.25*m+tilt*m+noise(1.0)*.10+noise(2.5)*.07*rough;return rgb*.35,h,m,1.15
def pan():
    nx,ny=8,6;u=(XX+.5)/S*nx;v=(YY+.5)/S*ny;r=np.floor(v).astype(int)%ny;c=np.floor(u).astype(int)%nx;fx=u%1;fy=v%1;idx=r*nx+c
    prof=np.where(fx<.62,np.cos((fx/.62-.5)*np.pi)*-.55+.30,.30+.75*np.sin((fx-.62)/.38*np.pi)) # hollow + roll
    lap=np.clip((1-fy)*1.,0,1)*.55 ;h=(prof*9+lap*9)*1.+rng.standard_normal(48)[idx]*.5
    L=np.exp(rng.standard_normal(48)*.15)[idx];sh=np.where(fy>.93,.40,1.)*np.where(fy<.05,1.10,1);sh=nd.gaussian_filter(sh,.8,mode='wrap');ao=.62+.38*np.clip((prof+.25)/.9,0,1)
    rgb=np.dstack([L*(1+rng.standard_normal(48)[idx]*.014)*k for k in(1,1,1)])*(sh*ao)[:,:,None]*(1+noise(1.2)*.06+noise(9)*.07)[:,:,None]
    li=nd.gaussian_filter((rng.random((S,S))>.9985).astype(float),2.2,mode='wrap');li=np.clip(li/li.max()*2.2-.35,0,1)*np.clip(noise(40)*.6+.4,0,1);rgb=rgb*(1-li[:,:,None])+np.array([1.5,1.55,1.2])*li[:,:,None]
    mo=np.clip(noise(5)*.5+noise(24)*.8-1.15,0,1)*np.clip(1.25-fy,0,1);rgb=rgb*(1-mo[:,:,None]*.8)+np.array([.55,.72,.30])*mo[:,:,None]*.8
    return rgb/rgb.mean()*.35,h,np.ones((S,S)),.42
def conc():
    a=1+noise(.8)*.05+noise(7)*.05+noise(50)*.06;p=nd.gaussian_filter((rng.random((S,S))>.9994).astype(float),1.1,mode='wrap');p/=p.max();rgb=np.dstack([a,a*.995,a*.97])*(1-.45*p)[:,:,None];return rgb*.35,noise(1.5)*.25-p*2,np.ones((S,S)),.5
A=[];N=[]
for rgb,h,m,k in(bricks(True,.125,.055,1.25,1.45,1.),bricks(False,.095,.03,1.15,1.35,.35),pan(),conc()):
    n=normal(h,k);A.append(enc(rgb).astype(np.uint8));N.append((np.dstack([n[:,:,0],n[:,:,1],m])*255).clip(0,255).astype(np.uint8));print(rgb.mean((0,1)).round(3),n[:,:,0].std().round(3))
cv2.imwrite('../mat_a.jpg',np.hstack(A)[:,:,::-1],[1,88]);cv2.imwrite('../mat_n.jpg',np.hstack(N)[:,:,::-1],[1,90,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
