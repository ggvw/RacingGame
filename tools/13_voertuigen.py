# Beeldhouwt de rijders, zadels en de kap van quad en kart als vloeiende afstandsvelden en zet ze om in driehoeken met botten.
# Assen: x = links, y = omhoog, z = vooruit, in meters, met de oorsprong op de weg onder het zwaartepunt. Uitvoer: ../voertuigen.json
import numpy as np,json,zlib,base64,sys
from skimage import measure
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
import fast_simplification as fs
F=np.float32
# ---------------------------------------------------------------- distance fields
def V(*a):return np.array(a,F)
def dot(a,b):return (a*b).sum(-1)
def ln(a):return np.sqrt((a*a).sum(-1))
def cap(p,a,b,ra,rb=None): # capsule with changing radius
    rb=ra if rb is None else rb;ba=b-a;t=np.clip(dot(p-a,ba)/dot(ba,ba),0,1);return ln(p-a-ba*t[...,None])-(ra+(rb-ra)*t)
def ell(p,c,r):q=p-c;r=V(*r);k0=ln(q/r);k1=ln(q/(r*r));return k0*(k0-1)/np.maximum(k1,1e-6)
def rot(ax,an):
    c,s=np.cos(an),np.sin(an);return np.array({'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax],F)
def rbx(p,c,h,r,R=None):
    q=p-c
    if R is not None:q=q@R
    q=np.abs(q)-(V(*h)-r);return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def smin(a,b,k):h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k):return -smin(-a,-b,k)
class Noise:
    def __init__(s,seed,n=32):s.g=np.random.default_rng(seed).standard_normal((n,n,n)).astype(F);s.g=nd.gaussian_filter(s.g,.6,mode='wrap');s.g/=s.g.std()
    def __call__(s,q):return nd.map_coordinates(s.g,np.moveaxis(q,-1,0),order=1,mode='grid-wrap')
N1,N2,N3=Noise(1),Noise(2),Noise(3)
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def ik(H,T,l1,l2,pole):
    d=T-H;L=min(np.linalg.norm(d),(l1+l2)*.999);u=d/np.linalg.norm(d);a=(l1*l1-l2*l2+L*L)/(2*L);h=np.sqrt(max(l1*l1-a*a,0));q=pole-u*(pole@u);q/=np.linalg.norm(q);return H+u*a+q*h
L_TH,L_SH,L_UA,L_FA=.445,.43,.295,.262
# ---------------------------------------------------------------- mesh of one part
# flags for the shader: 0 plain 1 paint 2 glass 4 softshell 5 puffer 6 denim 7 knit 8 reflective 9 skin 10 jersey 19 hair
PC=lambda xs,ys:(lambda f:lambda z:f(np.clip(z,xs[0],xs[-1])).astype(F))(PchipInterpolator(xs,ys))
def mesh(f,lo,hi,h,tris,col,rough=.85,metal=0.,flag=0,skin=None,colf=None,cs=None):
    lo,hi=np.array(lo,F),np.array(hi,F);n=np.ceil((hi-lo)/h).astype(int)+1;ax=[lo[i]+np.arange(n[i])*h for i in range(3)];D=np.empty(n,F)
    for i in range(0,n[0],16):
        X,Y,Z=np.meshgrid(ax[0][i:i+16],ax[1],ax[2],indexing='ij');D[i:i+16]=f(np.stack([X,Y,Z],-1).astype(F))
    v,t,_,_=measure.marching_cubes(D,0.);v=v*h+lo;t=t[:,::-1]
    out=[]
    for tr in tris:
        if len(t)>tr:vv,tt=fs.simplify(v.astype(F),t.astype(np.int32),target_count=int(tr),agg=4)
        else:vv,tt=v.astype(F),t
        vv=vv.astype(F);e=.0025;g=np.stack([f(vv+V(e,0,0))-f(vv-V(e,0,0)),f(vv+V(0,e,0))-f(vv-V(0,e,0)),f(vv+V(0,0,e))-f(vv-V(0,0,e))],-1);g/=np.maximum(ln(g),1e-9)[:,None]
        a,b,c=vv[tt[:,0]],vv[tt[:,1]],vv[tt[:,2]];fn=np.cross(b-a,c-a)
        if (dot(fn,g[tt[:,0]])>0).mean()<.5:tt=tt[:,::-1]
        k=len(vv);C=np.tile(np.array(col,F),(k,1)) if colf is None else colf(vv,g)
        B=np.zeros((k,2),np.uint8);W=np.full(k,255,np.uint8);m=np.full(k,metal,F);a4=np.zeros(k,F)
        if skin is not None:B[:,0],B[:,1],w=skin(vv);W=np.round(np.clip(w,0,1)*255).astype(np.uint8)
        if cs is not None:m,a4=cs(vv) # cloth: place along the body or limb, and how much limb
        out.append(dict(p=vv,n=g,c=C,r=np.full(k,rough),m=np.clip(m,0,1),a=np.clip(a4,0,1),f=np.full(k,flag),b=B,w=W,t=tt.astype(np.int64)))
    return out
KEYS='pncrmafbw'
def join(L):
    o=0;T=[];R={k:np.concatenate([m[k] for m in L]) for k in KEYS}
    for m in L:T.append(m['t']+o);o+=len(m['p'])
    R['t']=np.concatenate(T);return R
SW=PC([-.069,-.066,-.055,-.03,.02,.06,.10,.135,.165,.185,.198,.203],[.004,.016,.026,.033,.034,.036,.043,.0465,.043,.034,.018,.004]) # half width of a shoe
ST=PC([-.069,-.05,-.02,.02,.05,.09,.13,.17,.203],[.058,.074,.080,.078,.066,.046,.034,.027,.012]) # height above the sole
# bones: 0 pelvis 1 chest 2 head | left 3 upper arm 4 fore arm 5 hand | right 6 7 8 | left 9 thigh 10 shin 11 foot | right 12 13 14
def rider(J,kind,SC):
    """J: joints for the left side (x>0); mirrored for the right"""
    hip,ank,sho,wri,neck,head,pel=[np.array(J[k],F) for k in('hip','ank','sho','wri','neck','head','pel')];knee=ik(hip,ank,L_TH,L_SH,np.array(J['kp'],F));elb=ik(sho,wri,L_UA,L_FA,np.array(J['ep'],F))
    up=(neck-pel)/np.linalg.norm(neck-pel);fw=np.array(np.cross([1,0,0],up),F) # torso axes
    T=lambda s,f:pel+up*s+fw*f # point in the torso frame
    TL=np.linalg.norm(neck-pel);ab=lambda p:np.concatenate([np.abs(p[...,:1]),p[...,1:]],-1)
    rs=lambda p:dot(p-pel,up) # height along the spine
    quad,fat,fiets,kart=kind in('quad','kart'),kind=='fat',kind=='fiets',kind=='kart';dU,dF=(elb-sho)/L_UA,(wri-elb)/L_FA
    def side(l,r):return lambda v:np.where(v[:,0]>=0,l,r).astype(np.uint8)
    # ---- skin weights
    def armw(v):
        a=ab(v);da=cap(a,sho,elb,.0);df=cap(a,elb,wri,.0);dt=cap(v,pel,neck,.0)*.62;return a,sst(.0,1.,np.clip((dt-np.minimum(da,df)+.012)/.055,0,1))*sst(-.05,.05,a[:,0]-.10)
    def sk_top(v):
        a,arm=armw(v);s=np.clip(rs(v)/TL,0,1);w0=1-sst(.18,.52,s);ua=side(3,6)(v);fa=side(4,7)(v);k=dot(a-elb,(wri-sho)/np.linalg.norm(wri-sho));f=sst(-.045,.045,k)
        isarm=arm>.5;low=isarm&(f>.02);B0=np.where(isarm,np.where(low,fa,ua),np.where(arm>.01,1,0));B1=np.where(isarm,np.where(low,ua,1),np.where(arm>.01,ua,1));W=np.where(isarm,np.where(low,f,arm),np.where(arm>.01,1-arm,w0));return B0.astype(np.uint8),B1.astype(np.uint8),W
    def along(a):t=np.where(dot(a-elb,dU+dF)<0,dot(a-sho,dU),L_UA+dot(a-elb,dF));return t
    def cs_top(v):a,arm=armw(v);t=along(a)/(L_UA+L_FA);s=(rs(v)+.08)/(TL+.16);return np.where(arm>.5,t,s),(arm>.5).astype(F)
    def sk_leg(v):
        a=ab(v);t=dot(a-hip,knee-hip)/L_TH;w=sst(-.02,.15,t)*sst(-.02,.05,a[:,0]);k=dot(a-knee,(ank-hip)/np.linalg.norm(ank-hip));f=sst(-.055,.055,k);th=side(9,12)(v);sh=side(10,13)(v);low=(f>.01)&(w>.9)
        return np.where(low,sh,th).astype(np.uint8),np.where(low,th,0).astype(np.uint8),np.where(low,f,w)
    def cs_leg(v):a=ab(v);t=np.where(dot(a-knee,ank-hip)<0,dot(a-hip,(knee-hip)/L_TH),L_TH+dot(a-knee,(ank-knee)/L_SH));ax=np.interp(t,[0,L_TH,L_TH+L_SH],[hip[0],knee[0],ank[0]]);rd=np.interp(t,[0,L_TH,L_TH+L_SH],[.105,.078,.058]);return t/(L_TH+L_SH),.5+.5*np.clip((a[:,0]-ax)/rd,-1,1)
    one=lambda l,r=None:(lambda v:(side(l,l if r is None else r)(v),np.zeros(len(v),np.uint8),np.ones(len(v))))
    P=[]
    # ---- jacket
    puff=.012 if quad else .014 if fiets else .020
    def torso(p):
        a=ab(p);d=ell(p,T(.02,0),(.172,.115,.128));d=smin(d,ell(p,T(.17,.004),(.150,.135,.115)),.07);d=smin(d,ell(p,T(.335,.012),(.176,.16,.128)),.07);d=smin(d,cap(a,T(TL-.055,-.01)+V(.05,0,0),sho+V(-.005,-.004,0),.078,.066),.06);return d
    bul=lambda x,per:(np.sin(np.pi*x/per)**2+.035)**.3
    def jack(p):
        a=ab(p);t0=torso(p);d=t0-puff;s=rs(p)
        arm=smin(cap(a,sho,elb,.066,.054),cap(a,elb,wri+(elb-wri)*.10,.055,.041),.03)-puff*(1.15 if fat else .55)
        if fat: # quilted down jacket
            n=N2(p*V(20,20,20));d=d-.020*bul(s+.0015*n,.066)+.0016*n;arm=arm-.015*bul(along(a)+.0015*n,.058)+.0014*n
        d=smin(d,arm,.045 if not fat else .03)
        q=p*V(6.5,17,8);w=N1(q)*.0042+N2(p*V(13,30,15))*.0022;ke=np.exp(-(ln(a-elb)/.10)**2)
        if not fat:
            w=w*(1+1.2*ke)+ke*.0035*np.sin(dot(a-elb,(wri-sho)/np.linalg.norm(wri-sho))*150+3*N3(p*V(9,9,9)));wa=np.exp(-((s-.10)/.07)**2);w=w+wa*.0045*np.sin(s*120+2.5*N3(p*V(5,9,5)))
            fo=np.exp(-(ln(a-sho-V(0,-.05,.02))/.10)**2);w=w+fo*.004*np.sin((a[...,0]-a[...,1])*110+2*N3(p*V(7,7,7)));d=d+w
        hem=-(s+.045+.02*np.sign(dot(p-pel,fw)));d=smax(d,hem,.012);d=smin(d,np.abs(t0-puff*.7)-.010+np.maximum(np.abs(s+.030)-.018,0),.010) # hem band
        d=smax(d,dot(p-T(TL-.005,.0),up)-.030,.02) # neck opening
        if not quad:col=np.maximum(np.abs(cap(p,T(TL-.05,-.012),T(TL+.055,.014),.072,.068))-.009,np.maximum(dot(p-T(TL+.046,.014),up),-dot(p-T(TL-.07,0),up)));d=smin(d,col,.018)
        if fiets:hd=ell(p,T(TL-.055,-.135),(.115,.085,.052))+N1(p*V(14,20,14))*.004;d=smin(d,hd,.045) # hood on the back
        cf=np.abs(cap(a,wri+(elb-wri)*.20,wri+(elb-wri)*.06,.044,.041))-.008;return smin(d,cf,.008)
    lo,hi=((-.56,.60,-.66),(.56,1.72,.56)) if not kart else ((-.58,.02,-.78),(.58,.86,.30));P.append(mesh(jack,lo,hi,.0085,SC['jack'],J['jc'],.80 if not fat else .52,0,4 if fiets else 5 if fat else 27 if kart else 10,sk_top,None,cs_top))
    # ---- trousers
    def leg(p):
        a=ab(p);d=smin(ell(p,T(.0,-.004),(.168,.115,.128)),cap(a,hip+V(.012,0,0),knee,.094,.069),.07);d=smin(d,cap(a,knee,ank+(knee-ank)*.10,.068,.053 if not fat else .046),.028);cv=knee+(ank-knee)*.32;bk=np.cross(ank-hip,V(1,0,0));bk=bk/np.linalg.norm(bk)*(-1 if np.dot(bk,knee-hip)>0 else 1);d=smin(d,ell(a,cv+bk*.012,(.055,.115,.058)),.04)
        kn=np.exp(-(ln(a-knee)/.12)**2);ax=(ank-hip)/np.linalg.norm(ank-hip);w=N1(p*V(9,12,12))*.0040+N2(p*V(17,26,20))*.0022+kn*.0050*np.sin(dot(a-knee,ax)*135+3*N3(p*V(8,8,8)));an=np.exp(-(ln(a-ank)/.09)**2);w=w+an*.004*np.sin(dot(a-ank,(ank-knee)/L_SH)*190+2*N3(p*V(10,10,10)))
        hp=np.exp(-(ln(a-hip-V(0,0,.05))/.10)**2);w=w+hp*.004*np.sin(dot(a-hip,up)*140+2*N3(p*V(7,7,7)));d=d+w
        d=smax(d,dot(a-ank,(ank-knee)/L_SH)+.022,.010);d=smax(d,rs(p)-.09,.02);return d
    P.append(mesh(leg,(-.56,.10 if not kart else -.02,-.62),(.56,1.18 if not kart else .72,.62),.0085,SC['leg'],J['lc'],.90,0,6 if fiets else 28 if kart else 0,sk_leg,None,cs_leg if fiets or kart else None))
    # ---- shoes
    fz=np.array(J.get('foot',(0,0,1)),F);fz/=np.linalg.norm(fz);fu=np.array(np.cross(fz,[1,0,0]),F);fu/=np.linalg.norm(fu);R=np.stack([V(1,0,0),fu,fz],1).astype(F);toe=ank+fz*.10-fu*.055;sy=-.078
    def shoe(p):
        a=ab(p);q=(a-ank)@R;z=q[...,2];x=np.abs(q[...,0]-.004*np.sin(np.clip(z,0,.2)*15));y=q[...,1]-sy;d=smax(x-SW(z)*.97,y-ST(z)*(1-.35*(x/.045)**2),.030);d=smax(d,-y,.004);d=smax(d,np.abs(z-.067)-.134,.012);tg=ell(q,V(0,-.012,.040),(.026,.030,.050));d=smin(d,tg,.012)
        la=np.abs(((z-.045)/.0165)%1-.5)*.0165-.0035;d=smin(d,np.maximum(np.maximum(la,x-.021),np.abs(y-ST(z)*.98)-.004)+np.where((z>.045)&(z<.122),0,.05),.003) # laces
        return d+N2(p*V(30,30,30))*.0008
    def sole(p):a=ab(p);q=(a-ank)@R;z=q[...,2];x=np.abs(q[...,0]-.004*np.sin(np.clip(z,0,.2)*15));y=q[...,1]-sy+.012;d=smax(x-SW(z)-.0035,np.abs(y-.004*np.clip((z-.14)/.06,0,1)**2*4)-.0135,.007);return smax(d,np.abs(z-.067)-.139,.012)
    lo=np.minimum(ank,toe)-.17;hi=np.maximum(ank,toe)+.18;lo[0],hi[0]=-ank[0]-.09,ank[0]+.09
    P.append(mesh(shoe,lo,hi,.0055,SC['shoe'],J['sc'],.7,0,0,one(11,14)));P.append(mesh(sole,lo,hi,.0055,SC['sole'],J['so'],.75,0,0,one(11,14)))
    # ---- hands around the grip (grip runs sideways)
    g=np.array(J['grip'],F);fd=(g-wri)/np.linalg.norm(g-wri);gx=np.array(J.get('gx',(1,0,0)),F);gx=gx/np.linalg.norm(gx)
    ez=fd-gx*np.dot(fd,gx);ez=(ez/np.linalg.norm(ez)).astype(F);ey=np.cross(ez,gx).astype(F);ey=ey*(1 if (ey[0] if kart else ey[1])>0 else -1);HR=np.stack([gx,ey,ez],1).astype(F)
    def hand(p):
        if kart:
            a=ab(p);q=(a-g)@HR;pr=np.sqrt(q[...,1]**2+q[...,2]**2);d=cap(a,wri-(g-wri)*.15,g-ez*.026+ey*.010,.030,.030);d=smin(d,rbx(q,V(0,.017,-.012),(.043,.021,.034),.018),.02)
            for i in range(4):
                o=(i-1.5)*.0205;an=np.arctan2(q[...,1],q[...,2]);fi=np.sqrt((pr-.0225)**2+(q[...,0]-o)**2)-.0102;d=smin(d,np.where(an>-2.6,fi,np.maximum(fi,.01)),.006)
            return smin(d,cap(q,V(.036,.010,-.018),V(.046,-.012,.014),.0130,.0110),.010)
        a=ab(p);q=a-g;al=dot(q,gx);rd=q-gx*al[...,None];pr=ln(rd);d=cap(a,wri-(g-wri)*.15,g-fd*.030,.027,.031);d=smin(d,rbx(a,g-fd*.012+V(0,.020,0),(.044,.022,.036),.018),.02)
        for i in range(4):
            o=(i-1.5)*.0205;ang=np.arctan2(dot(rd,V(0,1,0)),dot(rd,fd-V(0,fd[1],0)));fi=np.sqrt((pr-.0245)**2+(al-o)**2)-.0098;fi=np.where((ang>-2.4),fi,np.maximum(fi,.01));d=smin(d,fi,.006)
        return smin(d,cap(a,g+gx*-.040-fd*.02,g+gx*-.048+fd*.022-V(0,.012,0),.0125,.0105),.010)
    lo=np.minimum(wri,g)-.08;hi=np.maximum(wri,g)+.08;lo[0],hi[0]=-g[0]-.10,g[0]+.10
    P.append(mesh(hand,lo,hi,.005,SC['hand'],J['hc'],.75 if quad else .55,0,0 if quad else 9,one(5,8)))
    # ---- head
    hc=head;R2=rot('x',J.get('tilt',.0));hq=lambda p:(p-hc)@R2;X={}
    def crane(q):return ell(q,V(0,.030,-.012),(.0765,.092,.098))
    def headf(p):
        q=hq(p);a=ab(q);d=smin(crane(q),ell(q,V(0,-.045,.022),(.060,.075,.070)),.05);d=smin(d,ell(q,V(0,-.098,.052),(.030,.020,.028)),.03);d=smin(d,cap(q,V(0,.018,.088),V(0,-.026,.105),.009,.0135),.014);d=smin(d,ell(a,V(.079,-.012,-.008),(.009,.030,.018)),.006)
        d=smin(d,ell(a,V(.034,.026,.083),(.022,.007,.012)),.012);d=smax(d,-ell(a,V(.032,.006,.094),(.017,.010,.010)),.012);d=smin(d,ell(q,V(0,-.060,.088),(.024,.008,.010)),.010)
        n=cap(p,T(TL-.05,-.006),hc-V(0,.055,.022),.056,.053);return smin(d,n,.030)
    def hcol(v,g):
        q=hq(v);c=np.tile(np.array(J['skin'],F),(len(v),1));lip=(np.abs(q[:,1]+.060)<.009)&(np.abs(q[:,0])<.024)&(q[:,2]>.075);c[lip]=c[lip]*V(.92,.66,.64);return c*(1+.05*N1(v*40))[:,None]
    if not quad:
        P.append(mesh(headf,hc-.17,hc+.17,.0055,SC['head'],J['skin'],.55,0,9,one(2),hcol))
        def glas(p):q=hq(p);a=ab(q);d=ell(a,V(.033,.006,.093),(.027,.019,.011));d=smin(d,cap(a,V(.0,.011,.102),V(.02,.011,.101),.0026),.004);return smin(d,cap(a,V(.060,.012,.080),V(.083,.008,-.01),.0028),.004)
        P.append(mesh(glas,hc-.12,hc+.13,.004,SC['glas'],(14,15,17),.08,0,2,one(2)))
        def hair(p):
            q=hq(p);st=N1(q*V(70,14,40))*.0032+N2(q*V(130,30,80))*.0016;d=crane(q)-.010-.013*sst(.02,.10,q[...,1])-.004*N3(q*V(18,18,18))*sst(.04,.1,q[...,1])+st;d=smax(d,-(q[...,1]*.85-q[...,2]*.53-.006-.006*N1(q*V(40,10,40))),.007)
            return smax(d,-(crane(q)-.001),.002)
        X['haar']=mesh(hair,hc-.16,hc+.16,.005,SC['hair'],J['hair'],.62,0,19,one(2))
        def helm(p):
            q=hq(p);d=np.abs(crane(q-V(0,.006,-.004))-.030)-.011;d=smax(d,-(q[...,1]-.026+q[...,2]*.10),.008)
            for x in(-.040,0,.040):d=smax(d,-(np.maximum(np.abs(q[...,0]-x)-.0095,np.abs(q[...,2]+.012)-.075+np.abs(x)*.4)-.004),.006)
            return d
        nape=lambda p:smax(hair(p),(hq(p)[...,1]-.012),.004) # the hair that shows below a hat
        hat=lambda f,sc,c,r,fl:[join([a,b]) for a,b in zip(mesh(f,hc-.18,hc+.20,.0055,sc,c,r,0,fl,one(2)),mesh(nape,hc-.16,hc+.16,.005,[700,260],J['hair'],.62,0,19,one(2)))]
        def muts(p): # knitted hat with a folded edge
            q=hq(p);b=smin(crane(q)-.014,ell(q,V(0,.105,-.040),(.066,.052,.074)),.05)+N1(q*V(16,16,16))*.0022;ed=q[...,1]-.030+q[...,2]*-.33;d=smax(b,-ed,.006);d=smin(d,smax(crane(q)-.022,np.abs(ed-.026)-.026,.010),.006);return smax(d,-(crane(q)-.002),.002)
        if fiets:X['helm']=hat(helm,SC['helm'],(236,238,240),.32,0);X['muts']=hat(muts,SC['helm'],(40,44,54),.95,7)
        if fat:
            def capp(p): # hood over a cap
                q=hq(p);y=q[...,1]-(-.55*q[...,0]**2*2);return smax(np.abs(y-.052+.18*(q[...,2]-.09))-.0035,ell(q,V(0,.05,.095),(.076,.2,.080)),.004)
            P.append(mesh(capp,hc-.1,hc+.2,.0045,[420,160],(24,24,27),.8,0,0,one(2)))
            def hood(p):
                q=hq(p);y=q[...,1];o=smin(ell(q,V(0,.018,-.022),(.116,.142,.138)),cap(p,T(TL-.03,-.012),hc-V(0,.02,.02),.092,.098),.05);n=N2(q*V(16,16,16));o=o-.008*bul(y+.02+.0015*n,.062)+.0015*n;i=smin(ell(q,V(0,.018,-.022),(.103,.128,.126)),cap(p,T(TL-.08,-.012),hc-V(0,.02,.02),.078,.084),.05);d=smax(o,-i,.008)
                op=ell(q,V(0,-.012,.150),(.082,.112,.108));d=smax(d,-op,.018);return smax(d,-dot(p-T(TL-.055,0),up),.012)
            def sk_hood(v):w=sst(neck[1]-.005,hc[1]-.045,v[:,1]);return np.full(len(v),2,np.uint8),np.ones(len(v),np.uint8),w
            P.append(mesh(hood,hc-V(.2,.27,.22),hc+V(.2,.2,.18),.0065,SC['hood'],J['jc'],.52,0,24,sk_hood))
    else:
        def helm(p):
            q=hq(p);d=ell(q,V(0,.018,-.004),(.128,.140,.150));d=smin(d,ell(q,V(0,-.070,.060),(.100,.066,.112)),.06);d=smax(d,-(q[...,1]+.130-q[...,2]*.12),.015);op=np.maximum(np.abs(q[...,1]-.010+q[...,2]*.06)-.047,-(q[...,2]-.045));d=smax(d,-(op-.0),.008);r=cap(q,V(0,.150,.04),V(0,.128,-.10),.012,.018);d=smin(d,r,.03)
            if kart:
                sp=smax(ell(q,V(0,.018,-.004),(.133,.145,.158)),ell(q,V(0,.095,-.135),(.080,.028,.060)),.012);return smin(d,sp,.02)
            pk=smax(np.abs(q[...,1]-.128+.30*(q[...,2]-.10)+1.4*q[...,0]**2)-.0045,ell(q,V(0,.12,.115),(.098,.2,.108)),.006);pk=smax(pk,-(q[...,2]-.045),.01);d=smin(d,pk,.018) # peak
            for x in(-1,1):d=smax(d,-cap(q,V(x*.030,-.082,.12),V(x*.052,-.080,.2),.013),.006)
            return d
        P.append(mesh(helm,hc-.21,hc+V(.21,.21,.28),.0065,SC['helm'],J['hel'],.22,0,22,one(2)))
        def vis(p):q=hq(p);d=np.maximum(ell(q,V(0,.018,-.004),(.1225,.1345,.1445)),-(q[...,2]-.035));return np.maximum(d,np.abs(q[...,1]-.010+q[...,2]*.06)-.038)
        P.append(mesh(vis,hc-.2,hc+.2,.0065,SC['glas'],(10,12,15),.05,0,2,one(2)))
        def gog(p):
            q=hq(p);e=ell(q,V(0,.018,-.004),(.1295,.1415,.1515));d=np.maximum(np.maximum(np.abs(e)-.004,np.abs(q[...,1]-.012)-.018),q[...,2]-.05);fr=np.maximum(np.abs(e+.004)-.009,np.abs(np.maximum(np.abs(q[...,1]-.010+q[...,2]*.06)-.040,-(q[...,2]-.060)))-.006);return np.minimum(d,fr)
        if not kart:P.append(mesh(gog,hc-.2,hc+.2,.0055,SC['goggle'],(18,18,20),.7,0,0,one(2)))
        else:
            def brace(p):q=p-T(TL-.012,.006);y=dot(q,up);rd=np.sqrt(q[...,0]**2+dot(q,fw)**2);return np.sqrt((rd-.098-.012*np.clip(-dot(q,fw)/.1,0,1))**2+(y*.85)**2)-.034+.0012*N2(p*V(20,20,20))
            P.append(mesh(brace,T(TL-.012,.0)-.19,T(TL-.012,.0)+.19,.0065,SC['bag'],(22,22,24),.85,0,25,one(1)))
        def nek(p):d=cap(p,T(TL-.06,-.008),hc-V(0,.05,.018),.070,.064);return d+.0035*np.sin(dot(p-T(TL,0),up)*170+2*N3(p*V(9,9,9)))
        def sk_n(v):w=sst(neck[1]-.02,hc[1]-.09,v[:,1]);return np.full(len(v),2,np.uint8),np.ones(len(v),np.uint8),w
        P.append(mesh(nek,hc-V(.12,.3,.16),hc+V(.12,.05,.12),.0065,[900,360],(24,24,27),.9,0,25,sk_n))
    # ---- backpack with straps
    if J.get('bag'):
        bc=T(.285,-.215);Rb=np.stack([V(1,0,0),up.astype(F),fw],1).astype(F)
        def bag(p):
            q=(p-bc)@Rb;d=rbx(q,V(0,-.01,0),(.150,.215,.072),.052)+N1(p*V(10,14,10))*.005+N2(p*V(24,24,24))*.0012;d=smin(d,rbx(q,V(0,-.075,-.070),(.115,.110,.034),.030),.012);d=smin(d,cap(q,V(-.045,.207,.0),V(.045,.207,.0),.022),.02)
            for x in(-1,1):d=smin(d,rbx(q,V(x*.148,-.10,.0),(.018,.085,.045),.016),.012)
            return d
        P.append(mesh(bag,bc-.32,bc+.32,.008,SC['bag'],J['bagc'],.82,0,20,lambda v:(np.ones(len(v),np.uint8),np.zeros(len(v),np.uint8),np.full(len(v),.9)),None,lambda v:(((v-bc)@Rb)[:,1]/.5+.5,((v-bc)@Rb)[:,0]/.4+.5)))
        def strap(p):
            a=ab(p);d=9.;pts=[T(.45,-.155)+V(.085,0,0),T(.505,-.06)+V(.105,0,0),T(.475,.075)+V(.115,0,0),T(.36,.142)+V(.120,0,0),T(.22,.120)+V(.140,0,0),T(.13,.0)+V(.168,0,0),T(.12,-.13)+V(.130,0,0)]
            for x,y in zip(pts[:-1],pts[1:]):d=np.minimum(d,cap(a,x.astype(F),y.astype(F),.026))
            return smax(d,np.abs(torso(p)-puff-.004)-.016,.006)
        P.append(mesh(strap,(-.3,.9,-.6),(.3,1.65,.15),.0075,SC['strap'],J['bagc'],.85,0,25,sk_top))
    J2=dict(hip=hip,knee=knee,ank=ank,sho=sho,elb=elb,wri=wri,neck=T(TL-.03,0),head=head,pel=pel,chest=T(.2,0),grip=g)
    return P,X,{k:[round(float(x),4) for x in v] for k,v in J2.items()}
# ---------------------------------------------------------------- quad bodywork
def quadbody():
    P=[];FX,FZ,RZ,WR=.43,.62,-.62,.305
    aa=lambda p:np.concatenate([np.abs(p[...,:1]),p[...,1:]],-1)
    def arch(p,z,r,x0,x1,a0,a1,t,flat): # mudguard: shell around the wheel, between two angles
        a=aa(p);dy=a[...,1]-WR;dz=a[...,2]-z;rr=np.sqrt(dy*dy+dz*dz);an=np.arctan2(dy,dz);xm=(a[...,0]-(x0+x1)/2)/((x1-x0)/2);R=r+flat*np.clip(np.sin(an),0,1)**3-.030*np.clip(xm,0,1)**3;d=smax(np.abs(rr-R)-t,np.abs(a[...,0]-(x0+x1)/2)-(x1-x0)/2,.018)
        lip=np.sqrt((rr-R+.012)**2+(a[...,0]-x1+.010)**2)-.014;d=smin(d,lip,.016);am,ah=(a0+a1)/2,(a1-a0)/2;return smax(d,(np.abs(an-am)-ah)*r,.045)
    def paint(p):
        a=aa(p);d=arch(p,FZ,.400,.10,.585,.50,2.72,.013,.030);h=ell(p,V(0,.765,.50),(.215,.105,.42));h=smin(h,rbx(p,V(0,.745,.66),(.175,.062,.25),.055,rot('x',.20)),.05);d=smin(d,h,.085)
        no=rbx(p,V(0,.655,.905),(.150,.090,.050),.045,rot('x',-.42));d=smin(d,no,.07);d=smin(d,rbx(a,V(.225,.70,.84),(.075,.052,.075),.045,rot('x',-.25)),.06)
        rr=arch(p,RZ,.408,.10,.60,.42,2.66,.013,.030);tail=rbx(p,V(0,.765,-.70),(.225,.040,.27),.035,rot('x',-.05));rr=smin(rr,tail,.085);d=np.minimum(d,rr)
        tank=ell(p,V(0,.800,.10),(.145,.115,.23));sd=rbx(a,V(.172,.63,.06),(.026,.105,.20),.024,rot('z',.16));tank=smin(tank,sd,.06);d=smin(d,tank,.05);d=smin(d,rbx(a,V(.170,.665,-.36),(.030,.075,.24),.028,rot('z',.10)),.06)
        d=smax(d,-ell(p,V(0,.655,.985),(.095,.052,.05)),.012) # grille
        for x in(.235,):d=smax(d,-ell(a,V(x,.700,.930),(.062,.040,.055)),.010) # lamp recess
        return d
    P.append(mesh(paint,(-.66,.28,-1.12),(.66,1.0,1.08),.0095,[11000,4600],(255,255,255),.26,0,21))
    def seat(p):
        a=aa(p);y=.040*np.exp(-((p[...,2]+.20)/.17)**2);q=np.stack([p[...,0],p[...,1]+y,p[...,2]],-1);d=rbx(q,V(0,.800,-.30),(.160,.072,.43),.055);n=np.clip((p[...,2]+.05)/.25,0,1);d=d+.055*n*np.clip(a[...,0]/.12,0,1);d=d+N1(p*V(9,9,9))*.0014;st=np.abs(a[...,0]-.112)-.0025;d=smax(d,-(st+np.where(a[...,1]>.80,0,.03)),.004);return smax(d,-(np.abs(p[...,2]+.36)-.003+np.where(a[...,1]>.80,0,.03)),.004)
    P.append(mesh(seat,(-.2,.62,-.8),(.2,.95,.2),.008,[3400,1500],(24,24,26),.62,0,0))
    def dark(p):
        a=aa(p);d=rbx(a,V(.335,.315,-.01),(.115,.018,.255),.014);d=smin(d,rbx(a,V(.335,.375,.235),(.115,.075,.014),.012,rot('x',-.35)),.03);d=smin(d,rbx(a,V(.335,.36,-.265),(.115,.055,.014),.012,rot('x',.3)),.03)
        d=np.minimum(d,rbx(p,V(0,.44,0.),(.150,.150,.40),.04));cylk=rbx(p,V(0,.50,-.02),(.10,.15,.10),.03,rot('x',.25));d=np.minimum(d,cylk);d=smin(d,rbx(p,V(0,.50,.84),(.18,.10,.05),.035),.03)
        d=np.minimum(d,rbx(p,V(0,.945,.285),(.075,.028,.055),.022,rot('x',-.5)));d=np.minimum(d,rbx(a,V(.095,.44,-.04),(.075,.085,.115),.04)) # dash, crank case
        d=np.minimum(d,rbx(p,V(0,.630,-.90),(.16,.030,.04),.02));d=smax(d,-(np.abs(((a[...,2]*22)%1)-.5)/22-.010+np.where((a[...,1]<.336)&(a[...,1]>.325)&(a[...,0]>.23),0.,.05)),.003);return d
    P.append(mesh(dark,(-.5,.24,-1.0),(.5,1.02,.95),.0095,[6000,2400],(26,27,29),.72,0,0));return P
def kartbody():
    P=[];aa=lambda p:np.concatenate([np.abs(p[...,:1]),p[...,1:]],-1)
    def paint(p):
        a=aa(p);x=a[...,0];q=np.stack([p[...,0],p[...,1],p[...,2]+.36*x*x],-1);n=rbx(q,V(0,.150,.800),(.545,.056,.100),.050,rot('x',-.16));n=smin(n,rbx(q,V(0,.088,.855),(.520,.017,.090),.015),.035)
        w=rbx(a,V(.500,.200,.640),(.055,.085,.075),.045,rot('z',-.18));n=smin(n,w,.06)
        qs=p-V(0,.402,.505);qs=qs@rot('x',-.62);qs=np.stack([qs[...,0],qs[...,1],qs[...,2]+.9*qs[...,0]**2],-1);w2=.150-.10*np.clip(qs[...,1]+.02,0,1);sh=smax(np.abs(qs[...,2])-.014,smax(np.abs(qs[...,0])-w2,np.abs(qs[...,1])-.245,.05),.012);d=smin(n,sh,.075)
        z=a[...,2];b=np.stack([a[...,0],a[...,1]+.060*sst(.02,.36,z)-.020*sst(.05,-.32,z),z],-1);pod=rbx(b,V(.560,.190,.020),(.108-.0,.098,.345),.062);pod=smax(pod,-(rbx(b,V(.560,.250,-.340),(.070,.028,.060),.02)),.012);d=np.minimum(d,pod)
        d=smax(d,-ell(p,V(0,.158,.930),(.155,.026,.10)),.010);return d # mouth in the nose
    P.append(mesh(paint,(-.76,.04,-.42),(.76,.72,1.02),.0088,[7600,3000],(255,255,255),.24,0,29))
    A,B=V(0,.205,-.275),V(0,.480,-.365)
    def seat(p):
        q=p*V(.88,1,1);S=smin(cap(q,A,B,.196,.182),ell(p,V(0,.175,-.200),(.205,.118,.215)),.06);d=np.abs(S)-.0085;d=smax(d,(p[...,1]-.215)*.45+(p[...,2]+.095)*.893,.012);d=smax(d,-(p[...,1]-.052),.01);return smax(d,(p[...,1]-.515)*.95-np.abs(p[...,0])*-.25-(p[...,2]+.4)*.2,.03)
    P.append(mesh(seat,(-.27,.02,-.66),(.27,.72,.06),.0075,[3400,1300],(20,21,23),.34,.1,0));return P
def saddles():
    def fiets(p): # city saddle
        q=p-V(0,.925,-.335);z=q[...,2];w=np.interp(z,[-.13,-.10,-.05,.02,.08,.15],[.055,.085,.088,.052,.026,.018]).astype(F);d=smax(np.abs(q[...,0])-w,np.abs(q[...,1]-.012*np.clip((-z-.02)/.1,0,1)-.10*q[...,0]**2*-6)-.026,.030);return smax(d,np.abs(z-.01)-.142,.03)
    def fat(p): # long bench
        q=p-V(0,.775,-.30);z=q[...,2];y=q[...,1]-.030*np.exp(-((z+.24)/.10)**2)+.012*np.exp(-((z-.02)/.14)**2);w=np.interp(z,[-.30,-.05,.15,.30],[.105,.108,.092,.070]).astype(F);d=smax(np.abs(q[...,0])-w,np.abs(y)-.037,.030);d=smax(d,np.abs(z)-.298,.035);gr=np.abs(((z+.3)*15)%1-.5)/15-.0022;d=smax(d,-(gr+np.where((y>.028)&(z<.12)&(np.abs(q[...,0])<.075),0,.03)),.003);return d+N1(p*V(12,12,12))*.0010
    return mesh(fiets,(-.12,.85,-.52),(.12,1.0,-.15),.0045,[900,380],(30,28,27),.55,0,0),mesh(fat,(-.14,.68,-.64),(.14,.88,.04),.0055,[2200,800],(92,58,34),.58,0,0)
# ---------------------------------------------------------------- packing: byte planes with differences, like world.json
def planes16(a):
    a=a.astype(np.int64);d=np.diff(a,axis=0,prepend=np.zeros((1,a.shape[1]),np.int64));z=((d<<1)^(d>>63)).astype(np.uint64)&0xffff;return b''.join((z[:,c]&255).astype(np.uint8).tobytes()+(z[:,c]>>np.uint64(8)).astype(np.uint8).tobytes() for c in range(a.shape[1]))
def planes8(a):
    a=a.astype(np.int64)&255;d=np.diff(a,axis=0,prepend=np.zeros((1,a.shape[1]),np.int64))&255;return b''.join(d[:,c].astype(np.uint8).tobytes() for c in range(a.shape[1]))
def order(M): # vertices in order of first use
    t=M['t'].reshape(-1);k=len(M['p']);first=np.full(k,len(t));np.minimum.at(first,t,np.arange(len(t)));od=np.argsort(first,kind='stable');od=od[first[od]<len(t)];rk=np.full(k,-1);rk[od]=np.arange(len(od));return {**{q:M[q][od] for q in KEYS},'t':rk[M['t']]}
blob=bytearray();meta={}
def add(name,M):
    M=order(M);n=len(M['p']);o=len(blob);P_=np.round(M['p']*5000);assert np.abs(P_).max()<32767
    a8=np.c_[np.round(M['n']*127),np.clip(np.round(M['c']),0,255),np.round(M['r']*255),np.round(M['m']*255),np.round(M['a']*255),M['f'],M['b'],M['w']]
    blob.extend(planes16(P_));blob.extend(planes8(a8));t=M['t'].reshape(-1);hi=np.maximum.accumulate(np.r_[0,t[:-1]+1]);r=(hi-t).astype(np.int64);assert r.min()>=0;blob.extend(((r&255).astype(np.uint8)).tobytes()+((r>>8).astype(np.uint8)).tobytes());meta[name]=[o,n,len(t)];print(name,'verts',n,'tris',len(t)//3)
def main():
    SC=dict(jack=[7000,2400],leg=[5200,1700],shoe=[1700,460],sole=[700,240],hand=[2200,640],head=[2600,760],glas=[420,150],goggle=[900,300],hair=[2400,700],helm=[2800,860],bag=[2200,760],strap=[1000,360],hood=[3000,900])
    sk=(204,152,122)
    fiets=dict(pel=(0,1.030,-.335),neck=(0,1.520,-.215),head=(0,1.700,-.150),hip=(.090,1.000,-.310),ank=(.125,.300,-.030),kp=(.10,.2,1),sho=(.180,1.468,-.222),wri=(.268,1.140,.030),ep=(.55,-.35,-.8),grip=(.272,1.098,.092),gx=(1,.0,-.75),foot=(0,-.10,1),
        jc=(255,255,255),lc=(44,56,80),sc=(70,72,76),so=(222,220,212),hc=sk,skin=sk,hair=(66,44,30),bag=True,bagc=(48,52,57),tilt=.05)
    fat=dict(pel=(0,.905,-.275),neck=(0,1.404,-.205),head=(0,1.585,-.145),hip=(.092,.875,-.250),ank=(.135,.420,.010),kp=(.30,.35,1),sho=(.184,1.352,-.212),wri=(.309,1.095,.089),ep=(.75,-.30,-.6),grip=(.315,1.055,.155),gx=(1,.0,-.22),foot=(.04,-.08,1),
        jc=(255,255,255),lc=(40,42,47),sc=(232,232,230),so=(236,236,232),hc=sk,skin=(188,136,106),hair=(30,24,22),bag=False,tilt=.02)
    qr=dict(pel=(0,.945,-.300),neck=(0,1.405,-.120),head=(0,1.590,-.055),hip=(.105,.925,-.270),ank=(.350,.442,.060),kp=(.55,.8,.9),sho=(.190,1.355,-.130),wri=(.330,1.055,.185),ep=(.9,-.1,-.5),grip=(.345,1.022,.250),gx=(1,.0,-.20),foot=(.12,-.06,1),
        jc=(255,255,255),lc=(44,46,50),sc=(30,28,26),so=(20,20,20),hc=(24,24,26),skin=sk,hel=(235,235,235),bag=False,tilt=.10)
    kr=dict(pel=(0,.205,-.265),neck=(0,.684,-.421),head=(0,.862,-.392),hip=(.100,.190,-.235),ank=(.165,.175,.470),kp=(.30,1,.1),sho=(.186,.634,-.412),wri=(.171,.527,.046),ep=(.85,-.62,-.25),grip=(.155,.545,.115),gx=(0,.835,.55),foot=(.06,.78,.62),
        jc=(255,255,255),lc=(255,255,255),sc=(28,28,31),so=(22,22,24),hc=(26,27,30),skin=sk,hel=(235,235,235),bag=False,tilt=-.02)
    D,_,jd=rider(kr,'kart',SC);KB=kartbody()
    A,XA,ja=rider(fiets,'fiets',SC);C,_,jc=rider(fat,'fat',SC);B,_,jb=rider(qr,'quad',SC);Q=quadbody();s1,s2=saddles()
    for i,s in enumerate(('hi','lo')):
        add('fietser_'+s,join([p[i] for p in A]));add('fatbiker_'+s,join([p[i] for p in C]));add('quadrijder_'+s,join([p[i] for p in B]));add('quad_'+s,join([p[i] for p in Q]));add('coureur_'+s,join([p[i] for p in D]));add('kart_'+s,join([p[i] for p in KB]));add('zadel_'+s,s1[i]);add('bank_'+s,s2[i])
        for k,x in XA.items():add(k+'_'+s,x[i])
    j=json.dumps(dict(m=meta,j=dict(fiets=ja,fatbike=jc,quad=jb,kart=jd)),separators=(',',':')).encode();j+=b' '*(-len(j)%4);raw=np.uint32(len(j)).tobytes()+j+bytes(blob);c=zlib.compressobj(9,8,-15);b=base64.b64encode(c.compress(raw)+c.flush()).decode()
    json.dump([b[i:i+60000] for i in range(0,len(b),60000)],open(sys.argv[1] if len(sys.argv)>1 else '../voertuigen.json','w'),indent=0);print('voertuigen.json',len(b))
if __name__=='__main__':main()
