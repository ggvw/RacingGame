# Facades near the circuit: walls with real openings, laid out per building from open data.
# Which wall is the front, how many doors: addresses (BAG) and house-number labels (BGT).
# How a street looks: photographs of Het Utrechts Archief (CC0 / CC BY), used as reference only.
import math,random,numpy as np,shapely,mapbox_earcut as ec
from shapely.geometry import Polygon,Point,box
from shapely.ops import unary_union
import basis as B
OX,OY=B.OX,B.OY
PLAIN,PLAS,WOOD,HEDGE=12,23,14,15
BRA,BRM,PAN,CONC=20,21,22,23            # aged brick, modern brick, roof tiles, concrete
TB=1.76,1.75                              # metres per brick tile
# frame colours (index -> used by the window shader too)
WIT,CREME,GROEN,ANTR,TURQ,HOUT,ZWART,GRIJS,BLAUW,ROOD,OKER=range(11)
OPS=[]            # openings for the game: windows, doors, shop fronts
class Mesh:
    def __init__(s):s.P=[];s.N=[];s.A=[];s.H=[]
    def add(s,P,N,A,H=None):
        P=np.asarray(P,float);s.P.append(P);s.N.append(np.asarray(N,float));s.A.append(np.asarray(A,int));s.H.append(np.full(len(P),12.7) if H is None else np.asarray(H,float))
WM=Mesh();DM=Mesh()
def tri2(p):
    rings=[np.array(p.exterior.coords)[:-1]]+[np.array(r.coords)[:-1] for r in p.interiors];v=np.concatenate(rings)
    if len(v)<3:return v,np.zeros(0,int)
    return v,ec.triangulate_float64(v,np.cumsum([len(r) for r in rings]).astype(np.uint32)).astype(int)
def wallpoly(W,p,layer,tint,gz,M=None,off=0.):
    for q in getattr(p,'geoms',[p]):
        if q.is_empty or q.geom_type!='Polygon' or q.area<.004:continue
        v,ix=tri2(q)
        if not len(ix):continue
        P=W.u[None]*v[:,:1]+W.n[None]*(W.o+off)+[OX,OY];P=np.c_[P,v[:,1]]
        a=P[ix[::3]];b=P[ix[1::3]];c=P[ix[2::3]];fl=(np.cross(b-a,c-a)[:,:2]@W.n)<0;ix=ix.reshape(-1,3);ix[fl]=ix[fl][:,::-1];ix=ix.reshape(-1)
        if layer in(BRA,BRM):uu=v[:,0]/TB[0];vv=v[:,1]/TB[1]
        elif layer==WOOD:uu=v[:,0]/2.6;vv=(v[:,1]-gz)/2.85
        else:uu=v[:,0]/2.6;vv=(v[:,1]-gz)/2.6
        uu=uu-math.floor(uu.min());vv=vv-math.floor(vv.min()) if layer in(BRA,BRM) else vv
        A=np.c_[np.round(uu*256),np.round(vv*256),np.full(len(v),layer),np.tile(tint,(len(v),1))]
        (M or WM).add(P[ix],np.tile([*W.n,0],(len(ix),1)),A[ix],(v[:,1]-gz)[ix])
def bx(o,ux,uy,uz,layer,tint,faces='xyzXYZ',uvs=1/2.6,h=None,M=None):
    """box; faces to draw: x/X = at uy=0/1 side ... (y0,y1 along uy), z top/bottom"""
    o,ux,uy,uz=map(lambda a:np.array(a,float),(o,ux,uy,uz));P=[];N=[];A=[]
    ctr=o+(ux+uy+uz)/2
    for f,(a,b,cc,s) in dict(b=(ux,uy,uz,0),t=(ux,uy,uz,1),w=(uy,uz,ux,0),e=(uy,uz,ux,1),k=(ux,uz,uy,0),f=(ux,uz,uy,1)).items():
        if f not in faces:continue
        n=np.cross(a,b);n/=np.linalg.norm(n)+1e-9;q=o+cc*s
        if np.dot(n,q+(a+b)/2-ctr)<0:n=-n;a,b=b,a
        la,lb=np.linalg.norm(a),np.linalg.norm(b);V=[q,q+a,q+a+b,q,q+a+b,q+b];uv=[(0,0),(la,0),(la,lb),(0,0),(la,lb),(0,lb)]
        if abs(a[2])>.5*la:uv=[(y,x) for x,y in uv]
        P+=V;N+=[n]*6;A+=[(round(x*uvs*256),round(y*uvs*256),layer,*tint) for x,y in uv]
    (M or DM).add(np.array(P),np.array(N),np.array(A),None if h is None else np.clip(np.array(P)[:,2]-h,0,12.7))
def op(W,x,z,w,h,gz,kind=0,nx=1,ny=1,tr=0,tn=0,fc=WIT,lc=0,dep=.11,sill=1,lin=1,seed=None,lay=BRA,tint=(130,90,72),arch=0):
    if kind in(1,2) and z<.02:z=.09
    OPS.append(dict(W=W,x=x,z=z+gz,w=w,h=h,kind=kind,nx=nx,ny=ny,tr=tr,tn=tn,fc=fc,lc=lc,dep=dep,sill=sill,lin=lin,seed=random.randrange(256) if seed is None else seed,lay=lay,tint=tint,arch=arch,gz=gz))
    return OPS[-1]
def hole(o):
    x,z,w,h=o['x'],o['z'],o['w'],o['h']
    if not o['arch']:return box(x-w/2,z,x+w/2,z+h)
    r=w/2;return Polygon([(x-r,z),(x+r,z)]+[(x+r*math.cos(a),z+h-r+r*math.sin(a)) for a in np.linspace(0,math.pi,11)])
def cut(p,q):
    try:return shapely.difference(shapely.set_precision(p.buffer(0),.001),shapely.set_precision(q,.001),grid_size=.001)
    except Exception:return p
def inrect(p):
    x0,z0,x1,z1=p.bounds;best=None
    for a in(0,.08,.16,.26):
        for b in(0,.08,.16,.26):
            u0,u1=x0+(x1-x0)*a+.02,x1-(x1-x0)*b-.02;lo,hi=z0,z1
            for t in np.linspace(0,1,7):
                q=p.intersection(shapely.LineString([(u0+(u1-u0)*t,z0-1),(u0+(u1-u0)*t,z1+1)]))
                if q.is_empty:lo,hi=1,0;break
                q=max(getattr(q,'geoms',[q]),key=lambda g:g.length).bounds;lo=max(lo,q[1]);hi=min(hi,q[3])
            if hi>lo and (best is None or (u1-u0)*(hi-lo)>best[0]):best=((u1-u0)*(hi-lo),(u0,lo,u1,hi))
    return best and best[1]
class Style:pass
def jit(t,r,a=.05):f=1+r.uniform(-a,a);return tuple(int(np.clip(c*f*(1+r.uniform(-.015,.015)),0,255)) for c in t)
def style(k,yr,h,area,vb,street,nr):
    s=Style();r=random.Random(f'{street}|{yr//6}|{round(h/3)}');s.lay=BRA;s.fc=WIT;s.dep=.11;s.sill=1;s.lin=1;s.tn=0;s.arch=False;s.kind='rij';s.door=[GROEN,BLAUW,ROOD,WIT,HOUT,ZWART];s.gut=(232,230,222);s.can=0;s.band=None;s.fh=2.85
    st=street.lower()
    if yr<1948:
        s.tint=r.choice([(130,88,72),(122,84,70),(137,94,76)]);s.tn=3;s.lin=1;s.pre=True
        if 'tuyll' in st or 'bernhard' in st or 'norbruis' in st:s.tint=(117,81,67);s.lin=2;s.pair=True
        if 'irenelaan' in st:s.arch=True;s.tint=(128,86,71);s.can=2
        if 'bergen' in st:s.tint=(141,95,77)
    elif yr<1966:
        s.tint=r.choice([(170,132,106),(158,112,88),(176,142,112)]);s.lin=2;s.sill=2;s.dep=.09;s.can=1;s.door=[GROEN,BLAUW,OKER,WIT,GRIJS,ROOD]
        if 'pion' in st or 'hof' in st:s.tint=(181,152,121);s.strip=True
    elif yr<1977:s.tint=(172,140,108);s.fc=r.choice([WIT,HOUT,BLAUW]);s.lin=0;s.sill=2;s.dep=.08;s.can=1
    elif yr<1995:s.tint=(124,74,60) if yr<1986 else (150,92,74);s.fc=TURQ if yr<1986 else WIT;s.lin=0;s.sill=1;s.dep=.09;s.lay=BRM;s.door=[TURQ,GROEN,WIT,BLAUW]
    else:
        s.lay=BRM;s.tint=r.choice([(142,86,68),(116,92,80),(196,170,134),(104,82,74)]);s.fc=r.choice([ANTR,WIT,GRIJS]);s.lin=1;s.sill=2;s.dep=.14;s.door=[ANTR,ZWART,GRIJS,ROOD,BLAUW]
        if 1998<=yr<=2000 and h<10:s.tint=(204,184,150);s.fc=WIT
    for a in('pre','pair','strip'):
        if not hasattr(s,a):setattr(s,a,False)
    fl=h/3.
    if len(vb)>=5 and h>7.5 or (area>230 and h>8.6 and len(vb)>2):s.kind='flat'
    use=' '.join(v[5] for v in vb)
    if 'woon' not in use and area>150:s.kind='zaal'
    if 'onderwijs' in use:s.kind='school'
    if 'winkel' in use or ('industrie' in use and 'woon' not in use and area<330):s.shop=True
    else:s.shop=False
    return s
def fit(W,p,o,done,gz):
    """keep an opening only where the wall has room for it; narrow it if that helps"""
    inn=p.buffer(-.09,join_style=2)
    for f in(1,.88,.74,.6):
        o['w']=o['_w']*f
        if o['w']<.42:break
        q=box(o['x']-o['w']/2,max(o['z'],gz+.0),o['x']+o['w']/2,o['z']+o['h']+(.12 if o['lin'] else .03))
        if o['kind'] in(1,2,4) and o['z']<gz+.4:q=box(q.bounds[0],W.z0+.1,q.bounds[2],q.bounds[3])
        if inn.contains(q) and all(not q.buffer(.10).intersects(d) for d in done):done.append(q);return True
    return False
def roof_top(k):v,n,g=B.sel[k];up=n[:,2]>.15;return v[up],n[up]
def facade(k,dist):
    """walls + openings of one building"""
    v,n,g=B.sel[k];ce=v.reshape(-1,3).mean(0);gz=float(B.Hg(ce[0],ce[1])[0])+B.KH;info=B.BAG.get(k) or (1960,None,0);yr=info[0] or 1960
    vb=B.VBO.get(k,[]);h=v[:,:,2].max()-gz;area=g.area if g is not None else 50.;ws=B.walls(k)
    if not ws:return
    street=max(sorted(set(x[0] for x in vb)),key=[x[0] for x in vb].count) if vb else '';nr=min([x[1] or 0 for x in vb] or [0]);R=random.Random(k)
    shed=(h<4.4 and area<60) or (not vb and h<5.2);s=style(k,yr,h,area,vb,street,nr);tint=jit(s.tint,R,.03)
    # ---- role of each wall
    lab=B.NUM.get(k,[])
    for W in ws:
        W.low=W.z0<gz+1.3;W.st=B.streetscore(W) if W.low and W.L>.8 and W.H>2 else 99.;W.nd=99.
        for q in lab:
            m=np.array(q[:2])-[OX,OY]
            if W.u0-1.<m@W.u<W.u1+1.:W.nd=min(W.nd,abs(m@W.n-W.o))
        W.pty=B.party(W,gz)>.55
        W.c=B.xy(W,(W.u0+W.u1)/2);W.score=min(W.st,26)+1.3*min(W.nd,12)-min(W.L,6)*.5+(0 if W.low else 40)+(30 if W.pty else 0)
    big=[W for W in ws if W.low and W.L>1.6 and W.H>2] or [W for W in ws if W.low] or ws;F=min(big,key=lambda W:W.score);fn=F.n
    v_,n_=roof_top(k);pitched=bool(len(n_) and (n_[:,2]<.95).mean()>.3)
    eave=np.median([W.z1 for W in ws if W.low and abs(W.n@fn)>.8] or [F.z1])-gz
    if shed:
        for W in ws:
            la=WOOD if R.random()<.45 and area<30 else s.lay;tt=jit((112,98,82) if la==WOOD else s.tint,R,.12);p=W.p
            if W.low and W.L>1.7 and W.H>1.9 and W.st<14 or (W.L>2.2 and W is F):
                o=op(W,(W.u0+W.u1)/2,0,min(W.L-.5,2.3 if area>12 else .9),2.02,gz,kind=1,nx=1,fc=WIT,lc=R.choice([GROEN,GRIJS,WIT,HOUT]),dep=.06,sill=0,lin=0,lay=la,tint=tt);o['_w']=o['w'];o['kind']=1 if o['w']<1.2 else 5
                if fit(W,p,o,[],gz):p=cut(p,hole(o))
                else:OPS.pop()
            wallpoly(W,p,la,tt,gz)
        return
    ndoor=0;flr=max(1,round((eave-.25)/2.85));fhs=(eave-.15)/flr if eave/flr>2.5 else 2.7
    if s.kind=='rij':fhs=min(fhs,2.95)
    want=1 if s.kind!='rij' else (2 if len(vb)==2 and yr<1950 else 1 if len(vb)<=1 else min(len(vb),3))
    par=(nr//2)%2;cen=lambda W:(W.u0+W.u1)/2
    fr=[W for W in ws if W.low and W.n@fn>.62 and W.H>2.1];fr.sort(key=lambda W:B.xy(W,cen(W))@F.u);wide=max((W.L for W in fr),default=0)
    dw=None
    if s.kind=='rij' and fr and wide<4.3:
        c=[W for W in fr if 1.0<=W.L<=3.4 and W.n@fn>.93] or fr;dw=min(c,key=lambda W:abs(W.L-1.7)+W.nd*.15)
    sp=special(k,ws,s,R,gz,F,dist)
    for W in ws:
        W.ops=[];d=W.n@fn;zt=W.z1-gz;zb=W.z0-gz;p=W.p;x0,x1=W.u0,W.u1;L=W.L;kw=dict(gz=gz,lay=s.lay,tint=tint,fc=s.fc,dep=s.dep,sill=s.sill,lin=s.lin)
        def A(x,z,w,hh,**q):
            o=op(W,x,z,w,hh,**{**kw,**q});o['_w']=w
            if fit(W,W.p,o,W.done,gz):o['gz']=gz;W.ops.append(o);return o
            OPS.pop();return None
        W.done=[];la,tt=s.lay,tint
        if sp is not None:
            la,tt=sp(W,A,d,zt,zb) or (la,tt)
            for o in W.ops:p=cut(p,hole(o))
            wallpoly(W,p,la,tt,gz);trim(W,s,R,d,gz,dist,yr,pitched,eave,par,W in fr,area);continue
        if W.pty or W.p.area<.5:wallpoly(W,p,la,tt,gz);continue
        # ---- dormers, roof steps, parapets
        if not W.low and zb>3.4:
            rect=W.p.area/(W.L*W.H+1e-6)
            if W.H<.75 or rect<.62:la,tt=(PLAS,(92,95,99)) if yr<1995 else (PLAS,(120,122,124));wallpoly(W,p,la,tt,gz);continue
            if W.H<2.9 and L<7.5 and (pitched or L<4.5):
                if abs(d)>.7 and L>.8:
                    r=inrect(W.p)
                    if r and r[2]-r[0]>.7 and r[3]-r[1]>.62:
                        n_l=max(1,round((r[2]-r[0])/.75));A((r[0]+r[2])/2,r[1]+.13-gz,r[2]-r[0]-.24,min(r[3]-r[1]-.27,1.5),nx=n_l,tr=0,fc=WIT if yr<1996 else s.fc,dep=.05,sill=3,lin=0)
                    la,tt=PLAS,(214,212,204) if yr<1996 else (110,112,114)
                else:la,tt=PLAS,(206,205,198) if R.random()<.4 else (98,101,105)
                for o in W.ops:p=cut(p,hole(o))
                wallpoly(W,p,la,tt,gz)
                if abs(d)>.7 and L>.8 and dist<70:bx([*(W.u*(x0-.08)+W.n*(W.o-.02)+[OX,OY]),W.z1-.02],[*(W.u*(L+.16)),0],[*(W.n*.2),0],[0,0,.12],PLAS,(226,224,216),'tbwef')
                continue
        nfl=max(1,min(round((zt-.2)/fhs),7)) if W.low else max(1,round(W.H/2.9))
        if not W.low:zt=W.H;kw['gz']=gz+zb;W.base=gz
        gable=pitched and shapely.get_num_points(W.p.exterior)>4 and W.p.area/(L*W.H)<.93
        if s.kind=='rij':row(W,A,s,R,d,nfl,fhs,want if (dw is None or W is dw) and W in fr and (dw is W or W is max(fr,key=lambda q:q.L)) else 0,par,zt,gz,dist,yr,gable,W in fr)
        elif s.kind in('flat',):flat(W,A,s,R,d,max(1,round((zt-.2)/2.9)),zt,gz,dist,yr,len(vb),W in fr,F)
        else:hall(W,A,s,R,d,max(1,round((zt-.2)/3.2)),zt,gz,dist,yr,W is F,s.kind)
        for o in W.ops:p=cut(p,hole(o))
        for o in W.ops:
            if o['arch']: # white painted band around the arched door
                r0=o['w']/2;C=(o['x'],o['z']+o['h']-r0);t=np.linspace(0,math.pi,13);ring=Polygon([(C[0]+(r0+.13)*math.cos(a),C[1]+(r0+.13)*math.sin(a)) for a in t]+[(C[0]+r0*math.cos(a),C[1]+r0*math.sin(a)) for a in t[::-1]]);p=cut(p,ring);wallpoly(W,ring,PLAS,(228,226,216),gz)
        if d>.5 or d<-.5:
            e=[(q[0]+(-.03 if q[0]<W.u0+.015 else .03 if q[0]>W.u1-.015 else 0),q[1]) for q in p.exterior.coords] if p.geom_type=='Polygon' else None
            if e:
                p2=Polygon(e,[r.coords for r in p.interiors])
                if p2.is_valid:p=p2
        wallpoly(W,p,la,tt,gz)
        trim(W,s,R,d,gz,dist,yr,pitched,eave,par,W in fr,area)
    if pitched and yr<1972 and h>6 and dist<75:chimney(k,F,v_,s,R,par,yr,area)
def gx_(W,z,m=.12): # clear horizontal range of the wall at height z
    q=W.p.intersection(shapely.LineString([(W.u0-1,z),(W.u1+1,z)]))
    if q.is_empty:return None
    b=max(getattr(q,'geoms',[q]),key=lambda a:a.length).bounds;return b[0]+m,b[2]-m
def row(W,A,s,R,d,nf,fh,doors,par,zt,gz,dist,yr,gable,front):
    L=W.L;x0,x1=W.u0,W.u1;c=(x0+x1)/2;tr=30 if s.pre else 0;tn=s.tn if s.pre and R.random()<.72 else 0;fc=s.fc if R.random()<.86 else R.choice([WIT,CREME,ANTR]);ho=lambda f,zs:f*fh+zs
    lite=lambda w:max(1,min(5,round(w/.78)))
    if front and abs(d)>.62:
        if doors and L>1.0:
            dwid=.92;gap=.10;zone=doors*(dwid+.02)+(doors-1)*gap;dh=2.42 if s.pre else 2.12
            if L<4.2:
                xs=[c-zone/2+(i+.5)*(dwid+.02)+i*gap for i in range(doors)] if L>zone+.3 else [c];side=0
            else:side=1 if par else -1;e=x1-.32 if side>0 else x0+.32;xs=[e-side*((i+.5)*(dwid+.02)+i*gap) for i in range(doors)]
            for i,x in enumerate(xs):
                ar=s.arch and yr<1948
                if ar:A(x,0,.98,2.3,kind=1,nx=1,fc=WIT,lc=R.choice([GROEN,HOUT,ROOD,BLAUW,ZWART]),dep=.2,sill=4,lin=0,arch=1,seed=R.randrange(64))
                else:A(x,0,dwid,dh,kind=1,nx=1,tr=18 if s.pre else 0,tn=2 if tn else 0,fc=fc if fc!=ANTR else WIT,lc=R.choice(s.door),dep=.16,sill=4,lin=s.lin,seed=R.randrange(256))
            if L>=4.2:
                a=x0+.35 if side>0 else xs[-1]+dwid/2+.3;b=xs[-1]-dwid/2-.3 if side>0 else x1-.35
                if ar and s.arch:b2=0
                if s.shop and b-a>1.4:
                    A((a+b)/2,.32,b-a,2.2,kind=4,nx=max(2,round((b-a)/1.2)),tr=22,fc=R.choice([GROEN,WIT,ANTR]),dep=.12,sill=2,lin=0);awn(W,(a+b)/2,b-a+.3,gz+2.62,R);w=0
                else:w=b-a
                zs=.62 if s.pre else (.55 if yr>1995 else .72);top=2.42 if s.pre else 2.38
                if w>1.1:
                    ww=min(w,3.1);A((a+b)/2,zs,ww,top-zs,nx=lite(ww) if s.pre else max(2,round(ww/1.05)),tr=tr if s.pre else (0 if R.random()<.6 else 24),tn=tn,fc=fc,lin=0 if s.can==2 else s.lin)
                    if s.strip and nf>1:A((a+b)/2,2.52,ww,.42,kind=6,nx=lite(ww),fc=fc,lc=R.choice([ZWART,BLAUW,GRIJS]),sill=0,lin=0,dep=.06)
        elif W.H>2.1:
            if L>4.4:n=max(1,round(L/3.));[A(x0+(i+.5)*L/n,.72,min(2.4,L/n-.7),1.68,nx=lite(min(2.4,L/n-.7)),tr=tr,tn=tn,fc=fc) for i in range(n)]
            elif L>.62:w=min(L-.28,3.);A(c,.66 if s.pre else .7,w,2.42-.66,nx=lite(w),tr=tr,tn=tn,fc=fc,lin=s.lin if L>1.4 else 0)
        for f in range(1,nf):
            zs=ho(f,.92 if s.pre else .88);hh=min(1.42,zt-zs-.32)
            if hh<.6:continue
            if doors and L>=4.2:
                side=1 if par else -1;xb=(x0+.35+x1-.35-side*1.45*max(1,doors*.8))/2 if True else c
                w=min(2.5,L-2.6 if doors<2 else L-3.1);w=max(1.3,w)
                if s.strip:A(xb if False else ((x0+.35)+(xs[-1]-dwid/2-.3) if side>0 else (xs[-1]+dwid/2+.3)+(x1-.35))/2,2.98,min(3.1,L-1.95),zt-2.98-.3,nx=lite(min(3.1,L-1.95)),fc=fc,lin=0)
                else:A(xb,zs,w,hh,nx=lite(w),tr=tr if s.pre and R.random()<.8 else 0,tn=tn,fc=fc)
                xs2=np.mean(xs);A(xs2,zs+(.25 if hh>1.1 else 0),.62 if doors<2 else .8,hh-(.25 if hh>1.1 else 0),nx=1,tr=0,fc=fc)
            elif L>2.9:n=max(1,round(L/2.7));[A(x0+(i+.5)*L/n,zs,min(1.9,L/n-.8),hh,nx=lite(min(1.9,L/n-.8)),tr=tr,tn=tn,fc=fc) for i in range(n)]
            elif L>.62:A(c,zs,min(L-.3,2.2),hh,nx=lite(min(L-.3,2.2)),tr=tr,tn=tn,fc=fc,lin=s.lin if L>1.4 else 0)
        if gable and zt>nf*fh+1.6:
            r=gx_(W,gz+nf*fh+1.5)
            if r and r[1]-r[0]>1.1:A(sum(r)/2,nf*fh+.45,min(1.5,r[1]-r[0]-.3),1.05,nx=2,fc=fc)
        return
    if d<-.62: # garden side
        if L>3.2:
            sd=1 if par else -1;xd=x1-.9 if sd>0 else x0+.9
            if W.low:A(xd,0,.9,2.12,kind=2,nx=1,fc=fc,lc=WIT,dep=.09,sill=4,lin=s.lin);w=min(2.6,L-2.2);A((x0+x1)/2-sd*.75,.55,w,1.8,nx=max(2,round(w/1.1)),fc=fc)
            for f in range(1 if W.low else 0,nf):
                hh=min(1.35,zt-ho(f,.9)-.3)
                if hh>.6:A(x0+L*.3,ho(f,.9),min(1.7,L*.36),hh,nx=2,fc=fc);A(x0+L*.77,ho(f,1.1),.7,hh-.2,nx=1,fc=fc)
        elif L>1.1:
            for f in range(nf):
                hh=min(1.3,zt-ho(f,.95)-.3)
                if hh>.6:A(c,ho(f,.95),min(1.6,L-.5),hh,nx=max(1,round((L-.5)/.8)),fc=fc)
        return
    # side walls: mostly closed, with a few small windows and one in the top of the gable
    if L<2.2 or W.st>18 and R.random()<.35:return
    xx=x0+L*R.choice([.24,.3,.7,.76])
    if W.low and R.random()<.6:A(xx,1.0,R.choice([.6,.9,1.2]),1.25,nx=1 if s.pre else 2,fc=fc)
    for f in range(1,min(nf,3)):
        if R.random()<.75:A(x0+L*R.choice([.26,.5,.72]),ho(f,1.05),R.choice([.55,.8]),1.1,nx=1,fc=fc)
    if gable:
        z=min(zt-2.2,nf*fh+.4) if nf*fh+.4>zt-2.4 else nf*fh+.45
        r=gx_(W,gz+z+1.15)
        if r and r[1]-r[0]>.9 and z>3:
            m=(r[0]+r[1])/2;w=min(1.3,(r[1]-r[0])*.5);A(m,z,w,1.0,nx=2 if w>.9 else 1,fc=fc)
def flat(W,A,s,R,d,nf,zt,gz,dist,yr,nv,front,F):
    L=W.L;x0,x1=W.u0,W.u1;fh=(zt-.35)/nf if zt/nf>2.4 else 2.85;fc=s.fc;old=yr<1975
    if L<1.0:return
    q=random.Random(f'{round(W.o)}{yr}')
    if front and 1.9<L<4.4 and W.nd<9 or (front and L<3.6 and W.st<9 and W.nd<6): # stairwell
        A((x0+x1)/2,0,min(L-.5,2.0),2.35,kind=2,nx=2,fc=ANTR if yr>1990 else WIT,lc=GRIJS,sill=4,lin=0,dep=.2);bx([*(W.u*((x0+x1)/2-1.2)+W.n*W.o+[OX,OY]),gz+2.5],[*(W.u*2.4),0],[*(W.n*1.1),0],[0,0,.14],PLAS,(206,204,198),'tbwef',h=gz)
        for f in range(1,nf):A((x0+x1)/2,f*fh-.45,min(L-.7,1.8),min(1.9,fh-.5),kind=3,nx=2,ny=3,fc=WIT if old else ANTR,dep=.08,sill=2,lin=0)
        return
    if abs(d)<.5 and L<13 and not front: # end walls
        if L>5 and R.random()<.9:
            for f in range(nf):
                for t in((.28,.72) if L>8 else (.5,)):A(x0+L*t,f*fh+1.0,.9 if old else 1.0,1.25 if old else 1.5,nx=1 if L<8 else 2,fc=fc)
        return
    n=max(1,round(L/(3.55 if old else 3.3)));b=L/n;bal=dist<95 and L>5.5 and ((d<-.5) if old else (W.st>8 or R.random()<.6));col=q.choice([(212,214,212),(86,108,124),(196,196,186),(128,70,56)]) if old else q.choice([(66,70,74),(150,154,156),(40,42,44)])
    fw=1.9<L and q.random()<.5
    for i in range(n):
        x=x0+(i+.5)*b
        for f in range(nf):
            z=f*fh
            if f==0 and not old and front and s.shop:A(x,.12,b-.45,2.55,kind=4,nx=max(2,round(b/1.4)),fc=ANTR,dep=.16,sill=0,lin=0);continue
            if f==0 and old and front and i%4==1 and L>9:A(x,0,1.9,2.3,kind=2,nx=2,fc=WIT,lc=GRIJS,sill=4,lin=2,dep=.18);continue
            if old:
                w=min(2.55,b-.75)
                if bal and f>0 and i%2==0:
                    A(x-b*.17,z+.06,.9,2.15,kind=2,nx=1,fc=fc,lc=WIT,sill=0,lin=0,dep=.09);A(x+b*.17,z+.82,b*.36,1.4,nx=1,fc=fc,dep=.09,lin=0);balcony(W,x-b*.46,b*.92,gz+z,1.25,col,False)
                else:A(x,z+.82,w,min(1.5,zt-z-1.15),nx=3 if w>2 else 2,tr=0 if R.random()<.7 else 25,fc=fc,lin=2)
            else:
                if i%2==0 or not fw:
                    A(x,z+(.1 if f or not front else .5),min(1.9,b-.9),2.25 if f or not front else 1.85,kind=2 if f else 0,nx=2,fc=fc,lc=fc,sill=2,lin=s.lin,dep=.16)
                    if bal and f and i%2==0:balcony(W,x-b*.47,b*.94,gz+z,1.4,col,True)
                    elif f:rail(W,x-min(1.9,b-.9)/2-.05,min(1.9,b-.9)+.1,gz+z+.12,col)
                else:A(x,z+.55,1.0,1.75,nx=1,fc=fc,sill=2,lin=s.lin,dep=.16)
def balcony(W,u,w,z,dp,col,mod):
    o=W.u*u+W.n*W.o+[OX,OY];bx([*o,z-.16],[*(W.u*w),0],[*(W.n*dp),0],[0,0,.18],CONC,(176,174,168),'tbwef')
    a=o+W.n*(dp-.05)
    if mod:
        for i in range(int(w/.42)+1):bx([*(a+W.u*(i*.42)),z+.02],[*(W.u*.025),0],[*(W.n*.025),0],[0,0,1.05],PLAS,col,'wef')
        bx([*a,z+1.04],[*(W.u*w),0],[*(W.n*.05),0],[0,0,.05],PLAS,col,'tbwefk')
    else:bx([*a,z+.14],[*(W.u*w),0],[*(W.n*.04),0],[0,0,.86],PLAS,col,'twefk')
    for e in(0,w-.04):bx([*(o+W.u*e),z+.14],[*(W.u*.04),0],[*(W.n*(dp-.05)),0],[0,0,.86],PLAS,col,'twe') if not mod else bx([*(o+W.u*e),z+1.04],[*(W.u*.04),0],[*(W.n*(dp-.05)),0],[0,0,.05],PLAS,col,'tbwe')
def rail(W,u,w,z,col):
    o=W.u*u+W.n*(W.o+.05)+[OX,OY];NB=.13 if B.core.distance(Point(o))<26 else .5
    for zz in(0,.96):bx([*o,z+zz],[*(W.u*w),0],[*(W.n*.03),0],[0,0,.04],PLAS,col,'tbf')
    for i in range(int(w/NB)+1):bx([*(o+W.u*(i*NB)),z],[*(W.u*.018),0],[*(W.n*.018),0],[0,0,.96],PLAS,col,'wef')
def hall(W,A,s,R,d,nf,zt,gz,dist,yr,front,kind):
    L=W.L;x0,x1=W.u0,W.u1;fh=(zt-.4)/nf
    if L<2 or W.H<2.2:return
    n=max(1,round(L/3.4));b=L/n
    for i in range(n):
        x=x0+(i+.5)*b
        for f in range(nf):
            z=f*fh
            if f==0 and front and i==n//2:A(x,0,min(2.4,b-.5),2.5,kind=2,nx=2,fc=ANTR if yr>1985 else WIT,lc=GRIJS,sill=4,lin=2,dep=.2);bx([*(W.u*(x-1.7)+W.n*W.o+[OX,OY]),gz+2.72],[*(W.u*3.4),0],[*(W.n*1.6),0],[0,0,.18],PLAS,(214,212,206),'tbwef',h=gz);continue
            if abs(d)<.5 and R.random()<.35:continue
            A(x,z+.85,b-.55,min(1.75,zt-z-1.2),nx=max(2,round(b/1.1)),tr=28,fc=s.fc,lin=2,sill=2)
def trim(W,s,R,d,gz,dist,yr,pitched,eave,par,front,area):
    """gutters, verge boards, down pipes, canopies"""
    if dist>95 or W.pty:return
    c=np.array(W.p.exterior.coords);x0,x1=W.u0,W.u1;o=W.n*W.o+[OX,OY];mx=W.z1
    if W.low and W.H>2.2:
        for a,b in zip(c[:-1],c[1:]):
            l=abs(b[0]-a[0]);zt=max(a[1],b[1])
            if l<.45 or min(a[1],b[1])<gz+2.1:continue
            sl=(b[1]-a[1])/(b[0]-a[0]) if l>1e-6 else 9
            if abs(sl)<.06 and zt>mx-1.2:
                u=min(a[0],b[0]);q=o+W.u*u
                if pitched and abs(d)>.6:
                    ov=.36 if s.pre else .24;bx([*q,zt-.10],[*(W.u*l),0],[*(W.n*ov),0],[0,0,.15],PLAS,s.gut,'tbwef')
                    bx([*(q+W.n*(ov-.13)),zt+.045],[*(W.u*l),0],[*(W.n*.14),0],[0,0,.05],PLAS,(118,122,124),'tfwek')
                    if s.pre and dist<34 and front:
                        m=max(1,round(l/.95))
                        for i in range(m):bx([*(q+W.u*((i+.5)*l/m-.04)),zt-.24],[*(W.u*.08),0],[*(W.n*(ov-.06)),0],[0,0,.14],PLAS,s.gut,'bwef')
                elif not pitched:bx([*(q-W.n*.05),zt-.16],[*(W.u*l),0],[*(W.n*.10),0],[0,0,.22],PLAS,(224,223,217) if yr<1980 else (92,95,98),'tbwefk')
            elif .2<abs(sl)<2.4 and l>.8 and dist<70 and W.p.area>9 and W.L>2.6: # verge
                A_,B_=(a,b) if a[0]<b[0] else (b,a);p0=o+W.u*A_[0];v3=np.array([*(W.u*(B_[0]-A_[0])),B_[1]-A_[1]]);bx([*(p0-W.n*.03),A_[1]-.14],v3,[*(W.n*.08),0],[0,0,.2],PLAS,(222,220,212) if yr<1996 else (96,98,100),'tbwef')
        if front and pitched and W.L>1.2 and dist<62 and (par or W.L>7):
            q=o+W.u*(x1-.16 if par else x0+.08);bx([*(q+W.n*.03),gz],[*(W.u*.075),0],[*(W.n*.075),0],[0,0,mx-gz-.1],PLAS,(168,170,168) if not s.pre else (206,204,196),'wef',h=gz)
        if dist<70:
            for op_ in W.ops:
                if op_['kind']!=1 or op_['z']>gz+.3:continue
                x,w=op_['x'],op_['w'];q=o+W.u*(x-w/2-.22)
                if s.can==1 or (s.pre and not s.arch and not s.pair and R.random()<.55):bx([*q,gz+op_['h']+.1],[*(W.u*(w+.44)),0],[*(W.n*.72),0],[0,0,.10],PLAS,(224,222,214),'tbwef',h=gz)
                if dist<40:bx([*(o+W.u*(x+w/2+.13)+W.n*.0),gz+1.55],[*(W.u*.15),0],[*(W.n*.018),0],[0,0,.11],PLAS,(30,40,72) if R.random()<.5 else (236,234,226),'tbwef')
            if s.can==2 and front: # white box lintel over the living room window
                for op_ in W.ops:
                    if op_['kind']==0 and op_['z']<gz+1.2 and op_['w']>1.1:bx([*(o+W.u*(op_['x']-op_['w']/2-.16)),op_['z']+op_['h']],[*(W.u*(op_['w']+.32)),0],[*(W.n*.30),0],[0,0,.17],PLAS,(230,228,220),'tbwef',h=gz)
def chimney(k,F,v,s,R,par,yr,area):
    q=v.reshape(-1,3);top=q[:,2].max();t=q[q[:,2]>top-.25];n0=float(np.median((t[:,:2]-[OX,OY])@F.n));U=(q[:,:2]-[OX,OY])@F.u;u0,u1=U.min(),U.max()
    if u1-u0<3:return
    for e in((u1-.32,) if par else (u0+.32,)) if u1-u0<8 else (u0+.32,u1-.32):
        c=F.u*e+F.n*n0+[OX,OY];tt=jit((124,78,62) if yr<1950 else (150,112,92),R,.06);w,dp=.62,.72;o=c-F.u*w/2-F.n*dp/2
        zr=max(B.ownz(k,*(c+F.n*f_+F.u*e_)) for f_ in(-.3,0,.3) for e_ in(-.25,.25))
        if zr<-50:continue
        bx([*o,zr-.7],[*(F.u*w),0],[*(F.n*dp),0],[0,0,1.62],BRA,tt,'wefk',uvs=1/1.76)
        bx([*(o-F.u*.05-F.n*.05),zr+.9],[*(F.u*(w+.1)),0],[*(F.n*(dp+.1)),0],[0,0,.09],CONC,(150,146,138),'tbwefk')
        for i in(-.17,.17):bx([*(c-F.u*.08+F.n*(i-.08)),zr+.98],[*(F.u*.16),0],[*(F.n*.16),0],[0,0,.24+.1*R.random()],PLAS,(156,84,58),'twefk')
        bx([*(o-F.u*.03-F.n*.03),zr-.5],[*(F.u*(w+.06)),0],[*(F.n*(dp+.06)),0],[0,0,.34],PLAS,(96,99,103),'wefk')

def awn(W,x,w,z,R):
    o=W.u*(x-w/2)+W.n*W.o+[OX,OY];col=R.choice([(120,34,30),(34,58,48),(38,52,84),(196,186,160),(150,92,40)]);a=np.array([*(W.n*1.25),-.62]);bx([*o,z],[*(W.u*w),0],a,[0,0,.03],PLAS,col,'tbwef');bx([*(o+W.n*1.25),z-.80],[*(W.u*w),0],[*(W.n*.02),0],[0,0,.2],PLAS,col,'wekf');bx([*o,z],[*(W.u*w),0],[*(W.n*.16),0],[0,0,.16],PLAS,(214,212,204),'tbwef')
def disc(W,x,z,r,off,layer,tint,n=28,M=None):
    c=W.u*x+W.n*(W.o+off)+[OX,OY];P=[];t=np.linspace(0,2*math.pi,n+1);f=lambda a:[*(c+W.u*(r*math.cos(a))),z+r*math.sin(a)]
    for a,b in zip(t[:-1],t[1:]):
        v=[[*c,z],f(a),f(b)];v=v if np.cross(np.array(v[1])-v[0],np.array(v[2])-v[0])[:2]@W.n>0 else [v[0],v[2],v[1]];P+=v
    (M or DM).add(np.array(P),np.tile([*W.n,0],(len(P),1)),np.tile([0,0,layer,*tint],(len(P),1)))
def special(k,ws,s,R,gz,F,dist):
    """buildings with a face of their own"""
    i=k[-6:]
    if i=='063701': # Bethelkerk: nave with tall windows between buttresses, square tower with bell openings and a clock
        s.tint=(152,96,74);s.can=0;s.arch=False;t=s.tint
        def f(W,A,d,zt,zb):
            x0,x1=W.u0,W.u1;c=(x0+x1)/2;L=W.L;q=dict(lay=BRA,tint=t,fc=WIT,lin=0,sill=2,dep=.22)
            if zt>15 and L<6.6 or zb>9: # tower
                if L<3:return BRA,t
                for j in(-1,0,1):A(c+j*.98,zt-3.0,.56,1.95,kind=7,nx=1,ny=1,**{**q,'fc':ANTR,'dep':.3})
                if L>3.8:
                    z=gz+zt-4.6;disc(W,c,z,.86,.03,PLAS,(224,220,208));disc(W,c,z,.76,.05,PLAS,(40,44,50))
                    for a,l,w in((math.radians(60),.42,.05),(math.radians(-30),.62,.035)):v=W.u*math.cos(a)*l;bx([*(W.u*c+W.n*(W.o+.06)+[OX,OY]),z],[*v,math.sin(a)*l],[*(W.n*.015),0],[*(-W.u*math.sin(a)*w),math.cos(a)*w],PLAS,(226,206,140),'fbtwe')
                    for h in range(12):a=h*math.pi/6;p=W.u*(c+math.cos(a)*.64-.02)+W.n*(W.o+.055)+[OX,OY];bx([*p,z+math.sin(a)*.64-.03],[*(W.u*.045),0],[*(W.n*.012),0],[0,0,.07],PLAS,(226,206,140),'f')
                if zb<1:
                    for z in(5.4,8.6):A(c,z,.42,1.5,ny=3,**q)
                    if W.st<30:A(c,0,1.9,2.7,kind=2,nx=2,lc=HOUT,**{**q,'sill':4,'dep':.4,'fc':HOUT});bx([*(W.u*(c-1.5)+W.n*W.o+[OX,OY]),gz+2.95],[*(W.u*3.),0],[*(W.n*1.1),0],[0,0,.16],PLAS,(200,196,186),'tbwef')
                return BRA,t
            if L<3.8 and zt>7: # bays of the nave
                for j in(-.78,.78):A(c+j,2.1,.92,5.3,nx=2,ny=7,**q)
                for e in(x0-.02,x1-.30):bx([*(W.u*e+W.n*W.o+[OX,OY]),gz],[*(W.u*.34),0],[*(W.n*.42),0],[0,0,zt-1.5],BRA,t,'twef',uvs=1/1.76,h=gz)
                return BRA,t
            if L>9: # gable
                A(c,6.6,1.9,4.6,nx=3,ny=6,**q)
                for j in(-3.9,3.9):A(c+j,2.0,1.1,3.4,nx=2,ny=5,**q)
                A(c,1.9,1.9,3.2,nx=3,ny=4,**q);A(c,13.0,.5,1.7,nx=1,ny=3,**q);return BRA,t
            if L>2:A(c,1.2,min(1.,L-1),1.5,nx=2,ny=2,**q)
            return BRA,t
        return f
    if i=='056044': # parish hall: steep gable with rows of slit windows that climb like organ pipes
        s.tint=(128,80,64);s.can=0;s.arch=False;s.tn=0;t=s.tint
        def f(W,A,d,zt,zb):
            L=W.L;c=(W.u0+W.u1)/2;q=dict(lay=BRA,tint=t,fc=WIT,lin=0,sill=2,dep=.2)
            if W.pty:return BRA,t
            if L>12 and zt>14 and W.st<10:
                r=B.shapely.LineString([(W.u0-1,gz+13.5),(W.u1+1,gz+13.5)]).intersection(W.p).bounds;c=(r[0]+r[2])/2
                for j in range(7):
                    x=c+(j-3)*.98;A(x,4.0,.44,2.0,ny=3,**q);A(x,6.5,.44,2.0,ny=3,**q);h=1.15+.62*(3-abs(j-3));A(x,9.0,.44,h,ny=max(2,round(h/.7)),**q)
                A(c,0,2.3,2.45,kind=2,nx=2,lc=HOUT,**{**q,'fc':HOUT,'sill':4,'dep':.35});o=W.n*W.o+[OX,OY];bx([*(o+W.u*(c-3.4)),gz+2.78],[*(W.u*6.8),0],[*(W.n*1.35),0],[0,0,.2],PLAS,(226,224,216),'tbwef',h=gz)
                for g_ in(-1,1):
                    for j in(2.35,3.45,4.55):A(c+g_*j,1.25,.78,1.05,nx=1,ny=2,**q)
                    for j in(4.6,5.2):A(c+g_*j,5.9,.34,1.5,ny=2,**q)
                return BRA,t
            if L>9:
                n=max(2,round(L/3.2));b=L/n
                for j in range(n):
                    x=W.u0+(j+.5)*b
                    if zb<1:A(x,.9,b-.8,1.75,nx=4,ny=3,**q);A(x,3.5,b-.8,1.85,nx=4,ny=3,**q)
                    elif W.H>2.4:A(x,zb+.7,b-.9,min(1.6,W.H-1.2),nx=4,ny=3,**q)
            elif L>2.2 and W.H>2.4:
                for z in np.arange(1.2 if zb<1 else zb+.8,zt-2.,3.):A(c,z,min(1.3,L-.8),1.4,nx=2,ny=2,**q)
            return BRA,t
        return f
    if i=='082193': # low church, dark fascia, pale brick panels between full height windows
        s.can=0;t=(198,182,154);s.gut=(48,42,38)
        def f(W,A,d,zt,zb):
            L=W.L
            if L<1.5 or W.H<1.2:return PLAS,(52,46,42)
            o=W.n*W.o+[OX,OY];bx([*(o+W.u*W.u0),W.z1-.95],[*(W.u*L),0],[*(W.n*.32),0],[0,0,1.05],WOOD,(78,64,54),'tbwef')
            if zb<1:
                n=max(1,round(L/3.1));b=L/n
                for j in range(n):A(W.u0+(j+.5)*b,.12,.95,min(2.35,zt-1.25),nx=1,ny=1,tr=25,fc=HOUT,lay=BRM,tint=t,lin=0,sill=0,dep=.1)
                if zt>5:
                    for j in range(n):A(W.u0+(j+.5)*b,zt-1.75,b-.4,.62,nx=3,fc=HOUT,lay=BRM,tint=t,lin=0,sill=0,dep=.08)
            return BRM,t
        c=np.array([134570.1,458813.9]);a=F.u;b=F.n;w=1.25;o=c-a*w/2-b*w/2;z=float(B.Hg(*c)[0])
        for e in((0,0),(w-.36,0),(0,w-.36),(w-.36,w-.36)):bx([*(o+a*e[0]+b*e[1]),z],[*(a*.36),0],[*(b*.36),0],[0,0,15.7-(.0 if e[0]==0 else .35)],BRM,t,'twefk',uvs=1/1.76,h=z)
        bx([*(o+a*.1+b*.1),z],[*(a*(w-.2)),0],[*(b*(w-.2)),0],[0,0,10.6],BRM,t,'twefk',uvs=1/1.76,h=z);bx([*(o+a*.2+b*.2),z+10.6],[*(a*(w-.4)),0],[*(b*(w-.4)),0],[0,0,4.6],PLAS,(44,42,42),'twefk');bx([*(c-a*.03),z+15],[*(a*.06),0],[*(b*.06),0],[0,0,3.1],PLAS,(150,152,150),'twefk')
        return f
    if i=='039022': # shops with homes above
        s.tint=(164,122,98);s.can=0;s.lin=2;t=s.tint;G=random.Random(7)
        def f(W,A,d,zt,zb):
            L=W.L;q=dict(lay=BRA,tint=t,fc=WIT)
            if W.pty or L<2.4 or W.H<2.2:return BRA,t
            o=W.n*W.o+[OX,OY];n=max(1,round(L/5.4));b=L/n;st=W.st<20 and zb<1
            for j in range(n):
                x=W.u0+(j+.5)*b
                if st:
                    A(x-.55,.28,b-1.75,2.45,kind=4,nx=max(2,round((b-1.5)/1.5)),fc=ANTR,lin=0,sill=2,dep=.14,lay=BRA,tint=t);A(x+b/2-.75,0,.98,2.5,kind=2,nx=1,fc=ANTR,lc=ANTR,sill=4,lin=0,dep=.2,lay=BRA,tint=t)
                    col=G.choice([(30,62,96),(140,40,34),(34,74,58),(212,170,60),(230,228,220),(70,72,76)]);bx([*(o+W.u*(x-b/2+.25)+W.n*.02),gz+2.92],[*(W.u*(b-.5)),0],[*(W.n*.16),0],[0,0,.55],PLAS,col,'tbwef')
                    if G.random()<.6:awn(W,x-.4,b-1.2,gz+2.9,G)
                elif zb<1:A(x,1.2,min(1.6,b-1),1.3,nx=2,**q)
                for z in((3.95,6.75) if zb<1 else (zb+.75,zb+3.5)):
                    if z+1.6<zt:A(x-b*.2,z,b*.40,1.55,nx=3,tr=26,sill=2,lin=2,**q);A(x+b*.24,z,b*.30,1.55,nx=2,sill=2,lin=2,**q);A(x-b*.2,z-.62,b*.40,.56,kind=6,nx=3,lc=G.choice([BLAUW,GRIJS]),sill=0,lin=0,dep=.05,lay=BRA,tint=t,fc=WIT) if z>4.2 or zb>1 else None
            if st:bx([*(o+W.u*W.u0),gz+3.5],[*(W.u*L),0],[*(W.n*.14),0],[0,0,.3],PLAS,(186,184,176),'tbwef')
            return BRA,t
        return f
    return None
