# solar panels that are visible on the aerial photo, per roof plane
import numpy as np,cv2,math,shapely
from scipy import ndimage as nd
X0,Y0,X1,Y1=133960,457930,135060,459000;PW,PH=1.03,1.70;SUN=np.array([.422,-.656,.624]) # sun in the photo, from the shadow of the 15.7 m church tower
def find(M,v,n):
    """v,n: roof triangles (RD, up). returns list of (corner, ax, up, normal, w, h) for panels"""
    out=[];used=np.zeros(len(v),bool);ar=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)/2
    for i in np.argsort(-ar):
        if used[i] or not(.45<n[i,2]<.985) or n[i]@SUN<.52:continue
        d=(v.mean(1)-v[i].mean(0))@n[i];m=(n@n[i]>.995)&(np.abs(d)<.18)&~used;used|=m
        if ar[m].sum()<9:continue
        N=n[i];ax=np.cross([0,0,1.],N);ax/=np.linalg.norm(ax);up=np.cross(N,ax);o=v[i].mean(0);T=v[m];A=((T-o)@ax);Bb=((T-o)@up);a0,a1,b0,b1=A.min(),A.max(),Bb.min(),Bb.max()
        if a1-a0<2 or b1-b0<2 or a1-a0>90:continue
        W,H=int((a1-a0)/.1)+1,int((b1-b0)/.1)+1;ms=np.zeros((H,W),np.uint8)
        for p,q in zip(A,Bb):cv2.fillConvexPoly(ms,(np.c_[p-a0,q-b0]*10).round().astype(np.int32),1)
        g=np.stack(np.meshgrid(a0+(np.arange(W)+.5)*.1,b0+(np.arange(H)+.5)*.1),-1);P=o+g[...,:1]*ax+g[...,1:]*up
        im=cv2.remap(M,((P[...,0]-X0)*10-.5).astype(np.float32),((Y1-P[...,1])*10-.5).astype(np.float32),cv2.INTER_LINEAR).astype(np.float32);L=im@np.array([.114,.587,.299],np.float32)
        core=cv2.erode(ms,np.ones((3,3),np.uint8));px=L[core>0]
        if len(px)<700:continue
        hi=np.percentile(px,72);lo=np.percentile(px,12)
        if hi<70:continue # shaded side, nothing to see
        dk=((L<min(.64*hi,84))&(L>37)&(im[...,0]-im[...,2]>-9)&(core>0)).astype(np.uint8);dk=cv2.morphologyEx(cv2.morphologyEx(dk,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8)),cv2.MORPH_OPEN,np.ones((8,8),np.uint8))
        nl,lb,st,_=cv2.connectedComponentsWithStats(dk,connectivity=4)
        for c in range(1,nl):
            x,y,w,h,a=st[c]
            if a<300 or a/(w*h)<.62 or w<14 or h<14:continue
            sub=L[lb==c];tch=(cv2.dilate((lb==c).astype(np.uint8),np.ones((3,3),np.uint8))>0)&(core==0)&(ms>0)
            if tch.sum()>.35*max(w,h):continue # runs along the ridge or edge: the shaded neighbour, not a panel
            if sub.std()>13 or sub.mean()<43:continue
            xs=np.arange(x+1,x+w-1);tp=[np.flatnonzero(ms[:,X]).max()-np.flatnonzero(lb[:,X]==c).max() for X in xs if (lb[:,X]==c).any() and ms[:,X].any()]
            if tp and np.median(tp)<5:continue
            best=None
            for pw,ph in((PW,PH),(PH,PW)):
                nx,ny=max(1,round(w*.1/pw)),max(1,round(h*.1/ph));e=abs(nx*pw-w*.1)/nx+abs(ny*ph-h*.1)/ny
                if best is None or e<best[0]:best=(e,pw,ph,nx,ny)
            _,pw,ph,nx,ny=best;cx,cy=a0+(x+w/2)*.1,b0+(y+h/2)*.1
            for ix in range(nx):
                for iy in range(ny):
                    u,q=cx+(ix-nx/2)*pw,cy+(iy-ny/2)*ph;X,Y=int((u-a0)*10),int((q-b0)*10);s=(lb==c)[max(Y,0):Y+int(ph*10),max(X,0):X+int(pw*10)]
                    if s.size and s.mean()>.55:out.append((o+ax*(u+.015)+up*(q+.015)+N*.09,ax*(pw-.03),up*(ph-.03),N))
    return out
