# sky visibility per direction, sun shadow height, light bounced off sunlit facades; 1 m raster for the whole area
import pickle,math,numpy as np,cv2,tifffile,time
from scipy import ndimage as nd
from numba import njit,prange
import basis as B
t0=time.time();D=pickle.load(open('snap.pkl','rb'));B.setup(D);X0,Y0,X1,Y1=B.X0,B.Y0,B.X1,B.Y1
nx,ny=X1-X0,Y1-Y0 # rows north -> south
g=cv2.resize(D['G'].astype(np.float32),(nx,ny),interpolation=cv2.INTER_AREA)
RF=B.RF;rf=RF.reshape(ny,4,nx,4);frac=(rf>-50).mean((1,3));rh=np.where(rf>-50,rf,0).sum((1,3))/np.maximum((rf>-50).sum((1,3)),1);bh=np.where(frac>.45,rh,-50.).astype(np.float32) # building height (abs)
half=RF.reshape(ny*2,2,nx*2,2);f2=(half>-50).mean((1,3));h2=np.where(f2>.45,np.where(half>-50,half,0).sum((1,3))/np.maximum((half>-50).sum((1,3)),1),-50.).astype(np.float32)
dsm=tifffile.imread('dsm.tif').astype(np.float32);dsm[~(np.abs(dsm)<500)]=-99;G2=D['G'].astype(np.float32);th2=dsm-B.GEO if np.median(dsm[dsm>-50])>20 else dsm
r=th2-G2;print('dsm rel',np.percentile(r[r>-20],[5,50,90,99]))
bm=nd.binary_dilation(h2>-40,iterations=2);tr2=np.where((r>2.6)&(r<32)&~bm,th2,-50.).astype(np.float32);tr2=np.where(nd.uniform_filter((tr2>-40).astype(np.float32),5)>.45,tr2,-50.).astype(np.float32)
th=np.where((tr2.reshape(ny,2,nx,2)>-40).mean((1,3))>.5,tr2.reshape(ny,2,nx,2).max((1,3)),-50.).astype(np.float32)
SA=math.radians(278);SE=math.radians(14.5);sx,sy=math.sin(SA),-math.cos(SA);tE=math.tan(SE) # image axes: x east, y south
@njit(parallel=True,fastmath=True)
def sun(h2,tr2,G2,sx,sy,tE):
    H,W=h2.shape;sh=np.zeros((H,W),np.float32);T=np.ones((H,W),np.float32)
    for j in prange(H):
        for i in range(W):
            m=-50.;ln=0.;z=G2[j,i]+.3
            for k in range(1,230):
                x=int(i+sx*k+.5);y=int(j+sy*k+.5)
                if x<0 or y<0 or x>=W or y>=H:break
                d=k*.5;v=h2[y,x]-d*tE
                if v>m:m=v
                zz=z+d*tE;c=tr2[y,x]
                if c>-40 and zz<c-.3 and zz>G2[y,x]+2.4+.18*(c-G2[y,x]-2.4):ln+=.5
            sh[j,i]=m;T[j,i]=.10+.90*math.exp(-.28*ln)
    return sh,T
sh2,T2=sun(h2,tr2,G2,sx,sy,tE);print('sun',time.time()-t0)
sh=np.clip(sh2.reshape(ny,2,nx,2).mean((1,3))-g,0,25.5);T=T2.reshape(ny,2,nx,2).mean((1,3))
@njit(parallel=True,fastmath=True)
def sky(bh,th,g,sh,sx,sy,NA):
    H,W=bh.shape;o=np.zeros((H,W,4),np.float32);st=np.array([.9,1.6,2.4,3.3,4.3,5.5,7.,8.7,10.7,13.,15.8,19.,23.,28.,34.,41.,50.,62.,78.]);ns=len(st)
    for j in prange(H):
        for i in range(W):
            if bh[j,i]>-40:continue
            z=g[j,i]+1.2;s0=0.;s1=0.;s2=0.;b=0.
            for a in range(NA):
                ph=(a+.5)/NA*2*math.pi;dx=math.cos(ph);dy=math.sin(ph);hb=0.;ht=0.;hit=-1;hd=0.
                for k in range(ns):
                    x=int(i+.5+dx*st[k]);y=int(j+.5+dy*st[k])
                    if x<0 or y<0 or x>=W or y>=H:break
                    q=(bh[y,x]-z)/st[k]
                    if q>hb:
                        hb=q
                        if hit<0:hit=k;hd=bh[y,x]
                    q=(th[y,x]-z)/st[k]
                    if q>ht:ht=q
                e=math.atan(hb);ob=1.-(e*.5+math.sin(2*e)*.25)*4/math.pi;e=math.atan(max(hb,ht));ot=1.-(e*.5+math.sin(2*e)*.25)*4/math.pi;v=ob*.42+ot*.58
                s0+=v;s1+=v*dx;s2+=v*dy
                if hit>0:
                    c=-(dx*sx+dy*sy) # facade looks back at us; sun must stand on our side
                    if c>0.:
                        x=int(i+.5+dx*st[hit-1]);y=int(j+.5+dy*st[hit-1]);f=(hd-(g[y,x]+sh[y,x]))/max(hd-g[y,x],1.)
                        b+=min(max(f,0.),1.)*c*(1.-ob)
            o[j,i,0]=s0/NA;o[j,i,1]=2*s1/NA;o[j,i,2]=2*s2/NA;o[j,i,3]=b/NA
    return o
O=sky(bh,th,g.astype(np.float32),sh.astype(np.float32),sx,sy,20);print('sky',time.time()-t0)
ins=bh>-40;ix=nd.distance_transform_edt(ins,return_distances=False,return_indices=True)
O=O[tuple(ix)];sh_=np.where(ins,sh[tuple(ix)],sh);T_=T[tuple(ix)]
O=cv2.GaussianBlur(O,(0,0),.6);print('a0',np.percentile(O[...,0],[1,10,50,90]),'a1',O[...,1].min(),O[...,1].max(),'b',np.percentile(O[...,3],[50,90,99]))
q=lambda a:np.clip(a*255+.5,0,255).astype(np.uint8)
A=np.dstack([q(O[...,0]),q(O[...,1]*.8+.5),q(O[...,2]*.8+.5)]);C=np.dstack([q(O[...,3]*2.5),q(sh_/25.5),q(T_)])
f=[1,88,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]
cv2.imwrite('../gi_a.jpg',A[:,:,::-1],f);cv2.imwrite('../gi_b.jpg',C[:,:,::-1],f);print('done',time.time()-t0)
