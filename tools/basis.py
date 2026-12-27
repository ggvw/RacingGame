# shared: load snapshot, wall clusters per building, role of each wall (front/back/side)
import json,pickle,math,numpy as np,shapely,cv2
from shapely.geometry import Polygon,Point,LineString,box
from shapely.ops import unary_union
from scipy import ndimage as nd
OX,OY=134620.,458440.;X0,Y0,X1,Y1=133960,457930,135060,459000;GEO=43.448
def setup(D):
    global G,S,core,net,KH,RF,BL,BAG,fps,VBO,NUM,sel
    G=D['G'];S=D['S'];core=D['core'];net=D['net'];KH=D['KH'];shapely.prepare(core)
    BL=pickle.load(open('bld.pkl','rb'));BAG=json.load(open('bag.json'));fps={k:g for g,k in D['panden']}
    VBO={}
    for f in json.load(open('bag_vbo.json')):
        p=f['properties'];VBO.setdefault(p['pandidentificatie'],[]).append((p['openbare_ruimte'],p['huisnummer'],p['huisletter'] or '',p['toevoeging'] or '',p['oppervlakte'],p['gebruiksdoel'],f['geometry']['coordinates']))
    tr=shapely.STRtree([g for g,_ in D['panden']]);ks=[k for _,k in D['panden']];NUM={}
    for f in json.load(open('bgt_pand_nummeraanduiding.json')):
        q=Point(f['geometry']['coordinates'][:2]);i=tr.nearest(q);NUM.setdefault(ks[i],[]).append((q.x,q.y,f['properties']['tekst'],f['properties']['hoek']))
    RF=np.full(((Y1-Y0)*4,(X1-X0)*4),-99.,np.float32);sel={};bz=core.buffer(230);shapely.prepare(bz)
    for k,v in BL.items():
        v=v.copy();v[:,:,2]-=GEO;ce=v.reshape(-1,3).mean(0)
        if not bz.contains(Point(ce[:2])):continue
        n=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]);l=np.linalg.norm(n,axis=1);ok=(l>1e-6)&~((np.abs(n[:,2])>.95*l)&(v[:,:,2].max(1)<v[:,:,2].min()+.35));v,n=v[ok],n[ok]/l[ok][:,None]
        if not len(v):continue
        m=(n[:,2]<-.15)&(v[:,:,2].mean(1)>v[:,:,2].min()+2.5);n[m]*=-1;v[m]=v[m][:,::-1] # roof parts stored upside down
        sel[k]=(v,n,fps.get(k))
        for t in v[n[:,2]>.15]:cv2.fillConvexPoly(RF,((t[:,:2]-[X0,Y1])*[4,-4]).astype(np.int32),float(t[:,2].max()))
def Hg(x,y):
    x=np.atleast_1d(np.asarray(x,float));y=np.atleast_1d(np.asarray(y,float));return nd.map_coordinates(G,[(Y1-y)*2-.5,(x-X0)*2-.5],order=1,mode='nearest')
def rf(x,y):
    r=((Y1-y)*4).astype(int).clip(0,RF.shape[0]-1);q=((x-X0)*4).astype(int).clip(0,RF.shape[1]-1);return RF[r,q]
def sf(x,y):
    r=((y-Y0)*2).astype(int).clip(0,S.shape[0]-1);q=((x-X0)*2).astype(int).clip(0,S.shape[1]-1);return S[r,q]
class Wall:pass
def walls(k):
    v,n,g=sel[k];w=np.abs(n[:,2])<=.15;t=v[w].copy();nn=n[w].copy()
    if not len(t):return []
    cen=t.mean(1)
    if g is not None:
        ins=shapely.contains_xy(g,cen[:,0]+nn[:,0]*.12,cen[:,1]+nn[:,1]*.12)&~shapely.contains_xy(g,cen[:,0]-nn[:,0]*.12,cen[:,1]-nn[:,1]*.12);nn[ins]*=-1
    def expo(sg):
        e_=np.zeros(len(t),bool)
        for wgt in((1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7)):
            q=(t*np.array(wgt)[None,:,None]).sum(1)+nn*.8*sg;e_|=rf(q[:,0],q[:,1])<q[:,2]-.15
        return e_
    e1=expo(1);e2=expo(-1)&~e1;nn[e2]*=-1;ex=e1|e2;t,nn=t[ex],nn[ex]
    if not len(t):return []
    tar=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1);key=np.zeros(len(t),int);cl=[]
    for i in np.argsort(-tar):
        m=t[i].mean(0)[:2]-[OX,OY]
        for ci,(n0,o0) in enumerate(cl):
            if nn[i][:2]@n0>.985 and abs(m@n0-o0)<.35:key[i]=ci;break
        else:cl.append((nn[i][:2]/np.linalg.norm(nn[i][:2]),m@(nn[i][:2]/np.linalg.norm(nn[i][:2]))));key[i]=len(cl)-1
    out=[]
    for ci,(n0,o0) in enumerate(cl):
        q=t[key==ci];u=np.array([-n0[1],n0[0]]);U=((q[:,:,:2]-[OX,OY])@u);Z=q[:,:,2]
        ps=[Polygon(np.c_[a,b]) for a,b in zip(U,Z)];ps=[p.buffer(0) for p in ps if p.area>1e-4]
        if not ps:continue
        P=unary_union([p.buffer(.03,join_style=2) for p in ps]).buffer(-.03,join_style=2).simplify(.04)
        for p in getattr(P,'geoms',[P]):
            if p.is_empty or p.area<.15:continue
            W=Wall();W.n=n0;W.u=u;W.o=((q[:,:,:2]-[OX,OY])@n0).mean();W.p=p;W.u0,W.z0,W.u1,W.z1=p.bounds;W.L=W.u1-W.u0;W.H=W.z1-W.z0;W.k=k;out.append(W)
    return out
def xy(W,u,off=0.):return W.u*u+W.n*(W.o+off)+[OX,OY]
def streetscore(W): # distance along the normal to the first road/pavement cell, and the open depth
    um=(W.u0+W.u1)/2;d=np.arange(.6,24,.4);best=None
    for uu in(um,W.u0*.75+W.u1*.25,W.u0*.25+W.u1*.75):
        q=xy(W,uu)[None]+W.n[None]*d[:,None];s=sf(q[:,0],q[:,1]);h=rf(q[:,0],q[:,1])>-50
        lim=np.argmax(h) if h.any() else len(d);rd=np.isin(s[:lim],(0,3));r=d[np.argmax(rd)] if rd.any() else 99.
        best=min(best,r) if best is not None else r
    return best

def party(W,gz): # wall shared with a neighbour of about the same height
    u=np.linspace(W.u0,W.u1,7)[1:-1];q=W.u[None]*u[:,None]+W.n[None]*(W.o+.8)+[OX,OY];return float((rf(q[:,0],q[:,1])>gz+2.9).mean())
def ownz(k,x,y): # height of this building's own roof at a point
    v,n,g=sel[k];t=v[n[:,2]>.15];b=-99.
    for a in t:
        d=(a[1,0]-a[0,0])*(a[2,1]-a[0,1])-(a[2,0]-a[0,0])*(a[1,1]-a[0,1])
        if abs(d)<1e-6:continue
        s=((x-a[0,0])*(a[2,1]-a[0,1])-(a[2,0]-a[0,0])*(y-a[0,1]))/d;r=((a[1,0]-a[0,0])*(y-a[0,1])-(x-a[0,0])*(a[1,1]-a[0,1]))/d
        if s>=-.02 and r>=-.02 and s+r<=1.04:b=max(b,a[0,2]+s*(a[1,2]-a[0,2])+r*(a[2,2]-a[0,2]))
    return b
