import json,numpy as np,pickle,shapely
from shapely.geometry import shape,LineString,Point
from shapely.ops import unary_union
from scipy.ndimage import gaussian_filter1d as gf,median_filter
W=[]
for f in json.load(open('bgt_wegdeel.json')):
    if f['properties']['functie']=='rijbaan lokale weg':
        g=shapely.force_2d(shape(f['geometry']));W.append(g if g.is_valid else g.buffer(0))
ways=[[(134808,458060),(134808,458068),(134853,458165),(134920,458307),(134919,458325),(134905,458343),(134890,458357),(134766,458475),(134637,458595),(134617,458641),(134596,458717),(134580,458777),(134564,458802),(134550,458815.5),(134530,458827),(134500,458835.5),(134440,458841.5),(134370,458846.7),(134345,458847.7),(134334,458848.5)],
[(134296,458828),(134286,458814),(134260,458786),(134234,458762),(134208,458736),(134180,458710),(134156,458683),(134142,458665)],
[(134142.6,458620),(134156,458607),(134172,458590),(134185,458574),(134196,458562),(134403,458363),(134427.5,458340),(134455,458315),(134555,458220),(134620,458156),(134692.5,458090),(134766,458021)]]
def resample(p,d):
    l=LineString(p);n=max(2,int(round(l.length/d))+1);return np.array([l.interpolate(t,normalized=True).coords[0] for t in np.linspace(0,1,n)])
def smooth(p,k):
    q=np.c_[gf(p[:,0],k,mode='nearest'),gf(p[:,1],k,mode='nearest')];q[0]=p[0];q[-1]=p[-1];return q
out=[]
for wi,way in enumerate(ways):
    c=resample(way,2.)
    for it in range(5):
        L=LineString(c);B=L.buffer(4.4);tp=[g for g in W if g.distance(L)<6 and (g.intersection(B).area>.8*g.area or g.intersection(L).length>8)]
        U=unary_union(tp).buffer(.05);t=np.gradient(c,axis=0);t/=np.linalg.norm(t,axis=1)[:,None];n=np.c_[t[:,1],-t[:,0]];o=np.zeros(len(c));w=[]
        for i,(p,m) in enumerate(zip(c,n)):
            s=LineString([p-9*m,p+9*m]).intersection(U);gs=[x for x in ([s] if s.geom_type=='LineString' else getattr(s,'geoms',[])) if x.geom_type=='LineString' and 2.4<x.length<10.5]
            if gs:
                x=min(gs,key=lambda x:x.distance(Point(p)))
                if x.distance(Point(p))<3:o[i]=(np.array(x.centroid.coords[0])-p)@m;w.append(x.length)
        o=median_filter(o,5);c=resample(smooth(c+n*o[:,None],2.5),2.)
    print(wi,LineString(c).length,abs(o).mean(),np.percentile(w,[5,50,95]).round(2),len(w),len(c));out.append(c)
pickle.dump(out,open('route.pkl','wb'))
