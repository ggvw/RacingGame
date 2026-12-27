import json,urllib.request,concurrent.futures as cf
B="133960,457930,135060,459000"
crs="http://www.opengis.net/def/crs/EPSG/0/28992"
def get(c):
    u=f"https://api.pdok.nl/kadaster/bgt/ogc/v1/collections/{c}/items?f=json&limit=1000&bbox={B}&bbox-crs={crs}&crs={crs}"
    out=[]
    while u:
        d=json.load(urllib.request.urlopen(u,timeout=60)); out+=d['features']
        u=next((l['href'] for l in d['links'] if l['rel']=='next'),None)
    out=[f for f in out if not f['properties'].get('eind_registratie') and f['properties'].get('status','bestaand')!='historie']
    json.dump(out,open(f'bgt_{c}.json','w')); 
    return c,len(out),(out[0]['properties'] if out else None)
import sys
cs="begroeidterreindeel bord kast kunstwerkdeel_vlak mast onbegroeidterreindeel ondersteunendwegdeel ondersteunendwaterdeel overbruggingsdeel overigbouwwerk paal pand pand_nummeraanduiding scheiding_lijn scheiding_vlak straatmeubilair vegetatieobject_punt vegetatieobject_lijn vegetatieobject_vlak waterdeel wegdeel weginrichtingselement_lijn weginrichtingselement_vlak bak put openbareruimtelabel".split()
def g(c):
    for k in range(4):
        try:return get(c)
        except Exception as e:er=str(e)
    return c,'ERR',er
if len(sys.argv)>1:cs=sys.argv[1:]
with cf.ThreadPoolExecutor(5) as ex:
    for r in ex.map(g,cs): print(r[0],r[1],str(r[2])[:420])
