import numpy as np,cv2,math
from scipy import ndimage as nd
rng=np.random.default_rng(7);S=512
def noise(sig,s=S,seed=None):
    r=np.random.default_rng(seed) if seed is not None else rng
    n=nd.gaussian_filter(r.standard_normal((s,s)),sig,mode='wrap');return n/n.std()
def fbm(s0,s=S,o=4):
    return sum(noise(s0/2**i,s)*.6**i for i in range(o))/1.6
YY,XX=np.mgrid[0:S,0:S]
def normal(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k
    n=np.dstack([-dx,-dy,np.ones_like(h)]);n/=np.linalg.norm(n,axis=2)[:,:,None];return n*.5+.5
def pack(alb,h,third,k):  # arrays with row0=v0 ; third=rough/mask 0..1
    n=normal(h,k);return np.clip(alb,0,255).astype(np.uint8),(np.dstack([n[:,:,0],n[:,:,1],third])*255).clip(0,255).astype(np.uint8)
def brickid(nx,ny,bond=.5,jx=1.1,jy=1.3,soft=1.):
    v=(YY+.5)/S*ny;r=np.floor(v).astype(int);u=(XX+.5)/S*nx+(r%2)*bond;c=np.floor(u).astype(int)%nx
    fx=(u%1)*S/nx;fy=(v%1)*S/ny;d=np.minimum(np.minimum(fx,S/nx-fx)-jx,np.minimum(fy,S/ny-fy)-jy)
    m=np.clip(d/soft+.5,0,1);rv=rng.random((ny+1,nx+1));return m,rv[r%ny,c],r,c
# ================= facades
def brick(W,contrast=.16):
    nx=int(round(W/.22/2)*2);m,rv,r,c=brickid(nx,46);v2=rng.random((47,nx+1))[r%46,c]
    g=205*(1+(rv-.5)*contrast*2)*np.where(v2>.93,.74,1)*(1+noise(1.2)*.035+fbm(60)*.035)
    j=150*(1+noise(1)*.05);a=g*m+j*(1-m);alb=np.dstack([a]*3);h=m*1.+noise(1.1)*.05
    return alb,h,np.ones((S,S))
def px(W,x):return int(round(x/W*S))
def py(y):return int(round(y/2.85*S))
class F:
    def __init__(s,W,base=None):s.W=W;s.a,s.h,s.m=base if base else brick(W)
    def rect(s,x0,y0,x1,y1,col,mask,h,n=0):
        X0,X1,Y0,Y1=px(s.W,x0),px(s.W,x1),py(y0),py(y1);s.a[Y0:Y1,X0:X1]=np.array(col)+(rng.standard_normal((Y1-Y0,X1-X0,1))*n);s.m[Y0:Y1,X0:X1]=mask;s.h[Y0:Y1,X0:X1]=h
    def shade(s,x0,y0,x1,y1,k):
        s.a[py(y0):py(y1),px(s.W,x0):px(s.W,x1)]*=k
    def glass(s,x0,y0,x1,y1,style):
        X0,X1,Y0,Y1=px(s.W,x0),px(s.W,x1),py(y0),py(y1);H,Wd=Y1-Y0,X1-X0
        if H<2 or Wd<2:return
        t=np.linspace(0,1,H)[:,None,None];g=np.array([34,38,42])*(1-t)+np.array([62,70,78])*t;g=np.repeat(g,Wd,1)
        xx=np.linspace(0,1,Wd)
        if style=='curtain':
            w=.2+rng.random()*.1
            for e in(xx<w,xx>1-w):g[:,e]=(176+14*np.sin(xx[e]*Wd*.55))[None,:,None]*np.array([1,.97,.9])*(.72+.2*t)
        if style=='vitrage':g[:int(H*.95)]=g[:int(H*.95)]*.35+(150+10*np.sin(xx*Wd*.5))[None,:,None]*.62
        if style=='blind':
            k=int(H*(.45));g[k:]=(184+18*np.sin(np.arange(H-k)*1.3))[:,None,None]*np.array([.98,.97,.93])
        if style=='plant':
            for _ in range(int(Wd/7)):
                cx,cy=rng.integers(0,Wd),rng.integers(0,max(2,int(H*.3)));cv2.circle(g,(int(cx),int(cy)),int(rng.integers(3,8)),(int(rng.integers(38,70)),int(rng.integers(74,110)),int(rng.integers(34,52))),-1)
        s.a[Y0:Y1,X0:X1]=g;s.m[Y0:Y1,X0:X1]=0;s.h[Y0:Y1,X0:X1]=-1.5
    def win(s,x0,y0,x1,y1,cols=1,frame=(232,230,222),top=0,style='curtain',sill=True,sash=None,fr=.07):
        s.rect(x0-.02,y1,x1+.02,y1+.09,(122,84,70),1 if False else .5,1.1,4)  # lintel soldier course
        s.rect(x0,y0,x1,y1,frame,.5,-.2,2)
        w=(x1-x0-fr)/cols
        for i in range(cols):
            a=x0+fr+i*w;b=a+w-fr;yy=y1-fr
            if top:
                s.glass(a,y1-top,b,y1-fr,'none');yy=y1-top-fr
            if sash and i in sash:s.rect(a,y0+fr,b,yy,sash[i],.5,0,2);s.glass(a+.06,y0+fr+.06,b-.06,yy-.06,style)
            else:s.glass(a,y0+fr,b,yy,style)
        s.shade(x0+fr,y1-.16,x1-fr,y1,.62);s.shade(x0,y0,x0+.05,y1,.8)
        if sill:s.rect(x0-.06,y0-.08,x1+.06,y0,(120,112,104),.5,2.2,4);s.shade(x0-.06,y0-.16,x1+.06,y0-.08,.68)
    def door(s,x0,x1,col,top=2.05,light=True,frame=(232,230,222),glass=True):
        s.rect(x0-.07,0,x1+.07,top+(.45 if light else .07),frame,.5,-.2,2)
        if light:s.glass(x0,top+.07,x1,top+.38,'none')
        s.rect(x0,.04,x1,top,col,.5,-1.2,2)
        if glass:s.glass(x0+.2,top-.85,x1-.2,top-.2,'vitrage')
        s.rect(x0+.13,.25,x1-.13,.85,np.array(col)*.86,.5,-1.5,2);s.rect(x1-.14,1.0,x1-.08,1.12,(200,196,180),.5,0)
        s.shade(x0,top-.12,x1,top,.6);s.rect(x0-.1,0,x1+.1,.04,(130,126,120),.5,2)
L=[]
W=(236,233,224)
f=F(5.2);f.rect(0,0,5.2,.32,(118,84,72),1,.8,5) # plinth
f.door(.45,1.35,(44,66,58));f.win(1.62,1.05,2.12,2.4,1,style='vitrage');f.win(2.65,.62,4.75,2.42,3,W,top=.42,style='curtain');f.rect(2.5,2.5,4.9,2.66,(238,236,230),.5,3,2);L.append(f)
f=F(5.2);f.win(.55,.95,1.55,2.15,1,W,style='blind');f.win(2.5,.85,4.7,2.2,3,W,top=.36,style='curtain');L.append(f)
f=F(3.5);f.rect(0,0,3.5,.4,(110,90,78),1,.8,5);f.win(.5,.75,2.2,2.3,2,W,style='vitrage');f.door(2.5,3.25,(226,224,216),glass=True);L.append(f)
f=F(3.5);f.win(.45,.8,1.55,2.3,1,W,top=.38,style='curtain');f.win(1.95,.8,3.05,2.3,1,W,top=.38,style='curtain');L.append(f)
f=F(5.4);f.rect(0,0,5.4,.25,(100,84,76),1,.8,4);f.door(.4,1.3,(140,34,40));f.win(1.6,1.2,2.1,2.35,1,W,style='none');f.win(2.6,.55,4.95,2.35,3,W,top=.4,style='plant');f.rect(.2,2.55,1.5,2.68,(225,222,214),.5,3.5,2);L.append(f)
f=F(5.4);f.win(.6,.9,1.5,2.2,1,W,style='blind');f.win(2.7,.85,4.9,2.2,3,W,style='curtain');L.append(f)
f=F(3.7);f.rect(0,0,3.7,.5,(120,112,104),1,.9,4);f.win(.4,1.15,3.3,2.2,3,(214,216,214),style='none');L.append(f)
f=F(3.7);f.rect(0,2.62,3.7,2.85,(186,182,172),.5,2.4,4);f.win(.35,.12,1.15,2.3,1,W,style='vitrage',sill=False);f.win(1.15,.85,3.4,2.3,2,W,top=.4,style='curtain');f.rect(1.15,.12,3.4,.8,(92,120,132),.5,-.4,2);L.append(f)
f=F(5.4);f.door(.45,1.35,(28,64,150),light=False,frame=(40,72,156));f.rect(.2,2.25,1.8,2.4,(214,212,204),.5,4,2);f.win(1.55,.5,2.0,2.2,1,(40,72,156),style='none');f.win(2.9,.9,4.7,2.15,2,(40,72,156),style='plant');L.append(f)
f=F(5.4);f.win(.6,1.0,1.7,2.15,2,(40,72,156),style='blind');f.win(2.9,1.0,4.7,2.15,2,(40,72,156),style='curtain');L.append(f)
f=F(3.6);f.rect(0,0,3.6,.3,(80,76,74),1,.7,3);f.win(.4,.3,3.1,2.4,2,(58,60,64),style='vitrage',sill=False);L.append(f)
f=F(3.6);f.win(.5,.35,2.0,2.4,2,(58,60,64),style='curtain',sill=False);f.win(2.5,1.1,3.2,2.4,1,(58,60,64),style='none');L.append(f)
f=F(2.6);L.append(f) # plain
a=228+noise(1)*4+fbm(50)*5;f=F(2.6,(np.dstack([a]*3),noise(1.5)*.12,np.ones((S,S))));L.append(f)
b=(XX//32);u=(XX%32)/32.;g=(196*(1+(rng.random(17)[b]-.5)*.18)+nd.gaussian_filter(rng.standard_normal((S,S)),(26,.8),mode='wrap')*60);g=g*np.where((XX%32)<3,.35,1);f=F(2.6,(np.dstack([g,g*.93,g*.84]),np.where((XX%32)<3,0,1.),np.ones((S,S))));L.append(f)
# hedge
a=np.zeros((S,S,3));a[:]=(26,38,18);h=np.zeros((S,S))
for i in range(6500):
    x,y=rng.integers(0,S,2);k=i/6500;c=np.array([48,78,30])*(.45+.95*k)*(1+rng.normal(0,.14,3))
    r=int(rng.integers(5,11));an=float(rng.uniform(0,180))
    for ox in(-S,0,S):
        for oy in(-S,0,S):
            if -20<x+ox<S+20 and -20<y+oy<S+20:cv2.ellipse(a,(int(x+ox),int(y+oy)),(r,max(2,r//2)),an,0,360,c.tolist(),-1);cv2.ellipse(h,(int(x+ox),int(y+oy)),(r,max(2,r//2)),an,0,360,k*3,-1)
f=F(2.6,(a,h,np.full((S,S),.5)));L.append(f)
# shop / plinth
f=F(3.7);f.rect(0,0,3.7,2.85,(150,142,130),.5,.5,3);f.win(.15,.35,2.5,2.25,1,(60,64,66),style='plant',sill=False);f.door(2.75,3.5,(70,74,78),top=2.2,light=False,frame=(60,64,66));f.rect(0,2.4,3.7,2.75,(84,104,96),.5,2,2);L.append(f)
f=F(2.6,(np.full((S,S,3),200.),np.zeros((S,S)),np.ones((S,S))));L.append(f)
C,R_=4,5;A=np.zeros((R_*S,C*S,3),np.uint8);B=A.copy()
for i,f in enumerate(L):
    # contact grime near the ground handled in shader
    a,b=pack(f.a,f.h,f.m,.55);r,c=divmod(i,C);A[r*S:(r+1)*S,c*S:(c+1)*S]=a;B[r*S:(r+1)*S,c*S:(c+1)*S]=b
print('facade layers',len(L))
cv2.imwrite('../fac_a.jpg',A[:,:,::-1],[1,86]);cv2.imwrite('../fac_n.jpg',B[:,:,::-1],[1,88])
# ================= ground (row0=v0)
G=[]
def rgb(g,c):return np.dstack([g*c[0],g*c[1],g*c[2]])
def asphalt(col,contrast):
    st=np.clip(noise(1.0)*.6+noise(.6)*.5,-2.4,3);g=1+st*contrast+fbm(70)*.05
    a=rgb(g,col);sp=noise(1.1)>2.1;a[sp]=a[sp]*1.35+16
    cr=np.abs(fbm(90,o=5));e=np.clip(1-cr/.012,0,1)*(noise(70)>.9);a*=(1-.45*e)[:,:,None]
    return pack(a,st*.35-e*2,np.clip(.86-.05*st,0,1),.55)
G.append(asphalt((92,92,94),.10));G.append(asphalt((132,70,60),.085))
def pave(nx,ny,cols,jx,jy,jc,bond=.5,var=.12,rough=.85):
    m,rv,r,c=brickid(nx,ny,bond,jx,jy,1.4);cv=rng.integers(0,len(cols),(ny+1,nx+1))[r%ny,c];cc=np.array(cols,float)[cv]
    g=(1+(rv-.5)*2*var+noise(1.1)*.045+fbm(50)*.05);a=cc*g[:,:,None];j=np.array(jc)*(1+noise(1.2)*.1)[:,:,None]
    a=a*m[:,:,None]+j*(1-m)[:,:,None];return pack(a,m*2.2+noise(1.2)*.12+(rv-.5)*.5,np.clip(rough+noise(2)*.03,0,1),.5)
G.append(pave(8,16,[(128,122,114),(118,114,108),(138,130,120),(124,112,104)],1.6,1.6,(72,68,62)))
G.append(pave(8,24,[(136,82,68),(120,74,62),(146,96,78),(112,76,68),(128,88,76)],1.4,1.3,(66,56,50),var=.16))
G.append(pave(4,4,[(158,154,146),(150,146,138),(166,161,152)],1.8,1.8,(92,88,80),bond=.5,var=.07))
# grass
a=np.zeros((S,S,3));a[:]=(46,58,26);h=np.zeros((S,S))
for i in range(26000):
    x,y=rng.integers(0,S,2);k=i/26000;l=rng.uniform(5,14);t=rng.uniform(0,2*math.pi);dry=rng.random()<.10
    c=(np.array([118,112,62]) if dry else np.array([74,98,38]))*(.5+.75*k)*(1+rng.normal(0,.1))
    for ox in(-S,0,S):
        for oy in(-S,0,S):
            if -16<x+ox<S+16 and -16<y+oy<S+16:
                p,q=(int(x+ox),int(y+oy)),(int(x+ox+l*math.cos(t)),int(y+oy+l*math.sin(t)));cv2.line(a,p,q,c.tolist(),1,cv2.LINE_AA);cv2.line(h,p,q,k*2,1)
a*=(1+fbm(60)*.07)[:,:,None];G.append(pack(a,h,np.full((S,S),.95),.4))
g=1+noise(1.2)*.16+fbm(26)*.14;a=rgb(g,(88,72,54));lv=noise(2.2)>1.7;a[lv]=a[lv]*.5+np.array([58,70,30])*.6;G.append(pack(a,noise(2)*1.2,np.full((S,S),.97),.5))
def conc(col,j):
    g=1+noise(.9)*.03+fbm(40)*.05;a=rgb(g,col);h=noise(1.2)*.15
    if j:e=np.minimum(XX%256,256-XX%256)<2;a[e]*=.5;h[e]-=2
    return pack(a,h,np.full((S,S),.85),.5)
G.append(conc((164,160,152),1))
st=noise(2.);a=rgb(1+st*.16+noise(.8)*.08,(150,142,126));G.append(pack(a,st*1.2,np.full((S,S),.95),.5))
G.append(conc((200,200,200),0));G.append(conc((236,236,232),0));G.append(conc((178,172,160),0))
C,R_=4,3;A=np.zeros((R_*S,C*S,3),np.uint8);B=A.copy()
for i,(a,b) in enumerate(G):r,c=divmod(i,C);A[r*S:(r+1)*S,c*S:(c+1)*S]=a;B[r*S:(r+1)*S,c*S:(c+1)*S]=b
cv2.imwrite('../gnd_a.jpg',A[:,:,::-1],[1,84]);cv2.imwrite('../gnd_n.jpg',B[:,:,::-1],[1,84])
# ================= leaves (2x1: tree cluster, shrub cluster)
import cairocffi as cairo
def cluster(n,cols,sz,leafl,stem,seed):
    r=np.random.default_rng(seed);s=cairo.ImageSurface(cairo.FORMAT_ARGB32,sz,sz);c=cairo.Context(s);tips=[]
    for k in range(9):
        an=(k+r.uniform(-.2,.2))*2*math.pi/9;x,y=sz/2,sz/2;c.move_to(x,y);
        for j in range(7):
            an+=r.normal(0,.28);x+=math.cos(an)*sz*.056;y+=math.sin(an)*sz*.056;c.line_to(x,y);tips+=[(x,y,an)]*(1+j//2)
        c.set_source_rgb(*stem);c.set_line_width(3.4);c.stroke()
    for i in range(n):
        x,y,an=tips[r.integers(len(tips))];x+=r.normal(0,sz*.06);y+=r.normal(0,sz*.06)
        if math.hypot(x-sz/2,y-sz/2)>sz*.455:continue
        a=an+r.normal(0,.9);l=leafl*r.uniform(.7,1.25);w=l*r.uniform(.42,.6);k=.55+.6*i/n;co=np.array(cols[r.integers(len(cols))])*k*(1+r.normal(0,.07))
        c.save();c.translate(x,y);c.rotate(a);c.move_to(0,0);c.curve_to(l*.25,-w,l*.75,-w*.8,l,0);c.curve_to(l*.75,w*.8,l*.25,w,0,0)
        gr=cairo.LinearGradient(0,-w,0,w);gr.add_color_stop_rgb(0,*np.clip(co*1.15,0,1));gr.add_color_stop_rgb(.5,*np.clip(co,0,1));gr.add_color_stop_rgb(.52,*np.clip(co*.8,0,1));gr.add_color_stop_rgb(1,*np.clip(co*.9,0,1));c.set_source(gr);c.fill()
        c.move_to(0,0);c.line_to(l*.9,0);c.set_source_rgba(*np.clip(co*1.4,0,1),.5);c.set_line_width(.8);c.stroke();c.restore()
    b=np.frombuffer(s.get_data(),np.uint8).reshape(sz,sz,4).astype(float);al=b[:,:,3:]/255;rgbv=b[:,:,:3]/np.maximum(al,1e-3)
    m=al[:,:,0]>.5;ix=nd.distance_transform_edt(~m,return_distances=False,return_indices=True);rgbv=rgbv[tuple(ix)]
    return np.dstack([rgbv,b[:,:,3]]).clip(0,255).astype(np.uint8)
t=cluster(5200,[(.27,.37,.15),(.23,.33,.13),(.33,.40,.17),(.36,.36,.15)],1024,27,(.25,.2,.14),3);u=cluster(4200,[(.25,.34,.16),(.31,.37,.18),(.20,.30,.14)],1024,30,(.25,.2,.14),5)
cv2.imwrite('../leaf.webp',np.hstack([t,u]),[cv2.IMWRITE_WEBP_QUALITY,82])
# bark
r=nd.gaussian_filter(rng.standard_normal((256,256)),(9,2),mode='wrap');r/=r.std();a=rgb2=np.dstack([(104+r*20)*k for k in(1,.93,.82)]);a=a[:,:,:]*(1+noise(1.,256)*.06)[:,:,None];cv2.imwrite('../bark.jpg',a.clip(0,255).astype(np.uint8)[:,:,::-1],[1,82])
