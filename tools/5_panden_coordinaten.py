import json,base64,numpy as np,pickle,math,glob
from pyproj import Transformer
tr=Transformer.from_crs(4978,4979,always_xy=True);t2=Transformer.from_crs(4258,28992,always_xy=True)
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC3':3}
out={}
for fn,T in json.load(open('tiles/list.json')):
    d=json.load(open(fn+'.json'));j=d['j'];b=[base64.b64decode(x) for x in d['b']]
    def acc(i):
        a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']];dt=np.dtype(CT[a['componentType']]);n=NC[a['type']]
        st=bv.get('byteStride') or dt.itemsize*n
        raw=np.frombuffer(b[a['bufferView']],np.uint8)[a.get('byteOffset',0):]
        r=np.lib.stride_tricks.as_strided(raw,(a['count'],dt.itemsize*n),(st,1)).copy().view(dt).reshape(-1,n)
        if a.get('normalized'):r=np.maximum(r/np.iinfo(dt).max,-1)
        return r
    pt=j['ext']['EXT_structural_metadata']['propertyTables'][0]
    def strs(name):
        p=pt['properties'][name];of=np.frombuffer(b[p['stringOffsets']],np.uint32);v=b[p['values']]
        return [v[of[i]:of[i+1]].decode() for i in range(pt['count'])]
    ids=strs('identificatie')
    TT=np.eye(4)
    for t in T:TT=TT@np.array(t).reshape(4,4).T
    for nd in j['nodes']:
        if 'mesh' not in nd:continue
        m=np.array(nd['matrix']).reshape(4,4).T
        for pr in j['meshes'][nd['mesh']]['primitives']:
            P=acc(pr['attributes']['POSITION']).astype(float);F=acc(pr['attributes']['_FEATURE_ID_0'])[:,0];I=acc(pr['indices'])[:,0].reshape(-1,3)
            q=np.c_[P,np.ones(len(P))]@m.T
            q=np.c_[q[:,0],-q[:,2],q[:,1],q[:,3]]@TT.T
            lo,la,h=tr.transform(q[:,0],q[:,1],q[:,2]);x,y=t2.transform(lo,la)
            X=np.c_[x,y,h]
            fi=F[I[:,0]]
            for f in np.unique(fi):
                out.setdefault(ids[f].split('.')[-1],[]).append(X[I[fi==f]])
out={k:np.concatenate(v) for k,v in out.items()}
pickle.dump(out,open('bld.pkl','wb'))
print(len(out),'panden')
