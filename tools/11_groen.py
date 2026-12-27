# foliage: two leafy sprays (1 m wide), a grass clump and a hedge sprig, true leaf size
import numpy as np,cairocffi as cairo,math,cv2
from scipy import ndimage as nd
def surf(w,h):s=cairo.ImageSurface(cairo.FORMAT_ARGB32,w,h);return s,cairo.Context(s)
def out(s,w,h):
    b=np.frombuffer(s.get_data(),np.uint8).reshape(h,w,4).astype(float);al=b[:,:,3:]/255;c=b[:,:,:3]/np.maximum(al,1e-3);m=al[:,:,0]>.5
    ix=nd.distance_transform_edt(~m,return_distances=False,return_indices=True);return np.dstack([c[tuple(ix)],b[:,:,3]]).clip(0,255).astype(np.uint8)
def leaf(c,x,y,a,l,w,co,k):
    c.save();c.translate(x,y);c.rotate(a);p=lambda:(c.move_to(0,0),c.curve_to(l*.10,-w*1.05,l*.62,-w*1.0,l,0),c.curve_to(l*.62,w*1.0,l*.10,w*1.05,0,0))
    p();g=cairo.LinearGradient(0,-w,0,w);q=lambda f:np.clip(np.array(co)*k*f,0,1)
    g.add_color_stop_rgb(0,*q(1.10));g.add_color_stop_rgb(.49,*q(1.0));g.add_color_stop_rgb(.51,*q(.80));g.add_color_stop_rgb(1,*q(.90));c.set_source(g);c.fill()
    c.set_line_width(max(.9,l*.016));c.set_source_rgba(*q(1.45),.55);c.move_to(0,0);c.line_to(l*.94,0)
    for t in(.22,.42,.62):
        for s in(-1,1):c.move_to(l*t,0);c.line_to(l*(t+.17),s*w*.62*(1.05-t*.6))
    c.stroke();c.restore()
def spray(seed,cols,n,L,sz=1024):
    r=np.random.default_rng(seed);s,c=surf(sz,sz);seg=[]
    def tw(x,y,a,l,d):
        for j in range(int(l/22)):
            x2,y2=x+math.cos(a)*22,y+math.sin(a)*22;seg.append((x,y,x2,y2,a,d));x,y=x2,y2;a+=r.normal(0,.10)
            if d<2 and j>0 and r.random()<(.42 if d==0 else .22):tw(x,y,a+r.choice([-1,1])*r.uniform(.5,1.0),l*r.uniform(.42,.68)*(1-j*22/l*.45),d+1)
    for k in range(7):tw(sz/2+r.normal(0,20),sz/2+r.normal(0,20),k*2*math.pi/7+r.normal(0,.25),sz*r.uniform(.30,.44),0)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    for x,y,x2,y2,a,d in seg:c.set_source_rgb(.20,.15,.10);c.set_line_width((5.5,3.4,2.2)[d]);c.move_to(x,y);c.line_to(x2,y2);c.stroke()
    q=[g for g in seg for _ in range(1+g[5])];ord_=r.integers(len(q),size=n)
    for i,j in enumerate(ord_):
        x,y,x2,y2,a,d=q[j];t=r.random();px,py=x+(x2-x)*t,y+(y2-y)*t;l=L*r.uniform(.62,1.15);an=a+r.choice([-1,1])*r.uniform(.35,1.15)
        if math.hypot(px+math.cos(an)*l-sz/2,py+math.sin(an)*l-sz/2)>sz*.49:continue
        leaf(c,px,py,an,l,l*r.uniform(.26,.40)*r.choice([1,1,.55]),cols[r.integers(len(cols))],(.50+.62*(i/n)**1.2)*(1+r.normal(0,.08)))
    return out(s,sz,sz)
G=[(.26,.37,.13),(.22,.33,.12),(.31,.40,.15),(.35,.38,.14),(.24,.35,.16)];H=[(.23,.33,.14),(.29,.37,.16),(.19,.29,.12),(.33,.40,.19)]
a=spray(3,G,640,82);b=spray(8,H,760,74)
print('coverage',(a[:,:,3]>110).mean().round(2),(b[:,:,3]>110).mean().round(2))
cv2.imwrite('../leaf.webp',np.hstack([a,b]),[cv2.IMWRITE_WEBP_QUALITY,80])
# grass clump (left) and hedge sprig (right), 512 px each
def grass(seed,sz=512):
    r=np.random.default_rng(seed);s,c=surf(sz,sz);c.set_line_cap(cairo.LINE_CAP_ROUND)
    for i in range(170):
        x=sz/2+r.normal(0,sz*.15);h=sz*r.uniform(.30,.93)*(1-abs(x-sz/2)/sz*1.1);b=r.normal(0,.22)+(x-sz/2)/sz*.9;k=.45+.65*i/170;co=np.array([(.30,.38,.13),(.24,.34,.12),(.42,.43,.20),(.36,.41,.15)][r.integers(4)])*k;w=r.uniform(3.5,7.5)
        x1,y1=x+b*h*.45,sz-h*.6;x2,y2=x+b*h*1.15,sz-h;c.move_to(x-w/2,sz);c.curve_to(x-w/2,sz-h*.3,x1-w*.4,y1,x2,y2);c.curve_to(x1+w*.4,y1,x+w/2,sz-h*.3,x+w/2,sz);c.set_source_rgb(*np.clip(co,0,1));c.fill()
    return out(s,sz,sz)
def sprig(seed,sz=512):
    r=np.random.default_rng(seed);s,c=surf(sz,sz)
    for i in range(520):
        a=r.uniform(0,2*math.pi);d=sz*.44*math.sqrt(r.random())*(1+r.normal(0,.05));leaf(c,sz/2+math.cos(a)*d,sz/2+math.sin(a)*d,r.uniform(0,2*math.pi),r.uniform(26,42),r.uniform(8,13),[(.17,.27,.11),(.22,.32,.13),(.26,.36,.15),(.14,.23,.10)][r.integers(4)],.45+.7*i/520)
    return out(s,sz,sz)
cv2.imwrite('../gras.webp',np.hstack([grass(4),sprig(6)]),[cv2.IMWRITE_WEBP_QUALITY,80])
