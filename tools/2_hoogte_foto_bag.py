"""Haalt AHN-hoogte, de luchtfoto en BAG-bouwjaren op bij PDOK."""
import urllib.request,concurrent.futures as cf,json,numpy as np,cv2
X0,Y0,X1,Y1=133960,457930,135060,459000
get=lambda u:urllib.request.urlopen(u,timeout=120).read()
for k in('dsm','dtm'):
    open(k+'.tif','wb').write(get(f'https://service.pdok.nl/rws/ahn/wcs/v1_0?service=WCS&version=2.0.1&request=GetCoverage&format=image/tiff&coverageId={k}_05m&subset=x({X0},{X1})&subset=y({Y0},{Y1})'))
def foto(t):
    i,j=t;a,b=X0+i*220,Y0+j*214
    return t,get(f'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?service=WMS&version=1.3.0&request=GetMap&layers=Actueel_orthoHR&styles=&crs=EPSG:28992&bbox={a},{b},{a+220},{b+214}&width=2200&height=2140&format=image/jpeg')
M=np.zeros((10700,11000,3),np.uint8)
with cf.ThreadPoolExecutor(4) as e:
    for (i,j),d in e.map(foto,[(i,j) for i in range(5) for j in range(5)]):M[(4-j)*2140:(5-j)*2140,i*2200:(i+1)*2200]=cv2.imdecode(np.frombuffer(d,np.uint8),1)
cv2.imwrite('ortho.png',M)
r={};i=0
while True:
    f=json.loads(get(f'https://service.pdok.nl/lv/bag/wfs/v2_0?service=WFS&version=2.0.0&request=GetFeature&typeNames=bag:pand&srsName=EPSG:28992&outputFormat=application/json&count=1000&bbox={X0},{Y0},{X1},{Y1}&startIndex={i}'))['features']
    for x in f:p=x['properties'];r[p['identificatie']]=(p['bouwjaar'],p.get('gebruiksdoel'),p.get('aantal_verblijfsobjecten'))
    i+=1000
    if len(f)<1000:break
json.dump(r,open('bag.json','w'));print(len(r),'bouwjaren')

# addresses: street, number and use per dwelling, tells which side is the front and how many doors a building has
out=[];i=0
while True:
    u="https://service.pdok.nl/lv/bag/wfs/v2_0?service=WFS&version=2.0.0&request=GetFeature&typeNames=bag:verblijfsobject&outputFormat=application/json&srsName=EPSG:28992&count=1000&bbox=133960,457930,135060,459000&startIndex=%d"%i
    f=json.load(urllib.request.urlopen(u,timeout=90))['features'];out+=f;i+=1000
    if len(f)<1000:break
json.dump(out,open('bag_vbo.json','w'));print('adressen',len(out))
