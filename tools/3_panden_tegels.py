import json,urllib.request,math,os
base="https://api.pdok.nl/kadaster/3d-basisvoorziening/ogc/v1/collections/gebouwen/3dtiles/"
r=math.radians
Q=(r(5.0825),r(52.1095),r(5.0965),r(52.1185))
def J(u):
    return json.load(urllib.request.urlopen(base+u,timeout=60))
rootT=[]
n=0
def walk(node,pre,T):
    global n
    T=T+([node['transform']] if 'transform' in node else [])
    b=node['boundingVolume'].get('region')
    if b and (b[0]>Q[2] or b[2]<Q[0] or b[1]>Q[3] or b[3]<Q[1]): return
    for c in node.get('children',[]): walk(c,pre,T)
    c=node.get('content')
    if c:
        u=c['uri']; full=os.path.normpath(os.path.join(pre,u))
        if u.endswith('.json'):
            t=J(full); walk(t['root'],os.path.dirname(full),T)
        elif not node.get('children') or 1:
            fn='tiles/%03d.glb'%n; d=urllib.request.urlopen(base+full,timeout=60).read(); open(fn,'wb').write(d); n+=1
            print(fn,full,len(d),node['geometricError'],len(T),b)
            L.append((fn,T))
L=[]
os.makedirs('tiles',exist_ok=True)
t=json.load(urllib.request.urlopen(base.rstrip('/')+'?f=json'))
walk(t['root'],'',[])
json.dump(L,open('tiles/list.json','w'))
