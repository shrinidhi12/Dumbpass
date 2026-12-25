"""Streets, addresses, water and parks -> app/. Landmarks -> raw/landmarks.json (build_places.py finishes them). Run rarely."""
import csv,json,re,collections
from shapely import wkt
from shapely.geometry import shape
from shapely.ops import unary_union
R='raw/';A='app/'
def enc(pts):
    out='';px=py=0
    for x,y in pts:   # lon,lat ints 1e-5
        for v in (y-py,x-px):
            v=~(v<<1) if v<0 else v<<1
            while v>=32: out+=chr((32|(v&31))+63); v>>=5
            out+=chr(v+63)
        px,py=x,y
    return out
def I(c):
    o=[]
    for p in c:
        q=(round(p[0]*1e5),round(p[1]*1e5))
        if not o or o[-1]!=q:o.append(q)
    return o
S5=1.4e-5
names={};rows=[];drop=0
for r in csv.DictReader(open(R+'cl.csv')):
    t=r['rw_type']
    if t in('14','13','12','11') or not r['the_geom']: continue
    g=wkt.loads(r['the_geom'])
    for ln in (g.geoms if g.geom_type.startswith('Multi') else [g]):
        p=I(ln.simplify(S5).coords)
        if len(p)<2: continue
        nm=re.sub(r'\s+',' ',r['full_street_name']).strip()
        walk=0 if r['nonped']=='V' or t in('2','9','4') or (t=='3' and 'EXPY' in nm) else 1
        if t=='4' and 'PEDESTRIAN' in nm: walk=1
        # kind 0 highway/ramp,1 street,2 wide street,3 path,4 alley/driveway
        try: lanes=int(r['number_travel_lanes'] or 0)
        except: lanes=0
        k=0 if (not walk and t in('2','3','9','4')) else 3 if t in('5','6','7') or r['nonped']=='D' else 4 if t in('8','10') else 2 if lanes>=4 else 1
        ni=names.setdefault((nm,r['boroughcode']),len(names))
        hn=[r[x].strip() for x in('l_low_hn','l_high_hn','r_low_hn','r_high_hn')]
        a=r['from_level_code'] or '13'; b=r['to_level_code'] or '13'
        rows.append((ni,k,walk,'' if a=='13' else a,'' if b=='13' else b,*hn,enc(p)))
with open(A+'streets.csv','w') as f:
    f.write('name,kind,walk,lvlA,lvlB,lLow,lHigh,rLow,rHigh,line\n')
    for r in rows:f.write(','.join(map(str,r))+'\n')
with open(A+'names.csv','w') as f:
    f.write('name,boro\n')
    for (n,b) in names:f.write(n.replace(',',' ')+','+b+'\n')
print('streets',len(rows),'names',len(names))
# areas
ar=[]
b=json.load(open(R+'boro.json'))
for ft in b['features']:
    g=shape(ft['geometry']).simplify(5e-5)
    for p in g.geoms:
        if p.area>2e-7: ar.append(['land',enc(I(p.exterior.coords))])
pk=0
for q in json.load(open(R+'parks.json')):
    if not q.get('multipolygon') or float(q.get('acres') or 0)<.8: continue
    g=shape(q['multipolygon']).buffer(0).simplify(4e-5)
    for p in (g.geoms if g.geom_type=='MultiPolygon' else [g]):
        if p.is_empty or p.area<1e-7: continue
        ar.append(['park',enc(I(p.exterior.coords))]);pk+=1
open(A+'areas.json','w').write('[\n'+',\n'.join(json.dumps(x) for x in ar)+'\n]')
print('areas',len(ar),pk)
# places
seen=set();pl=[]
for p in json.load(open(R+'poi.json')):
    n=re.sub(r'\s+',' ',p.get('feature_name','')).strip()
    t=p.get('facility_type')
    if t in('12','1','6') and not(t=='6' and re.search('TERMINAL|STATION|AIRPORT|HELIPORT|FERRY',n)): continue
    if not p.get('the_geom') or len(n)<3 or 'COMFORT STATION' in n: continue
    x,y=p['the_geom']['coordinates'];k=(n,round(x,3),round(y,3))
    if k in seen: continue
    seen.add(k);pl.append([n,int(t),int(p['boroughcode'][0]) if p.get('boroughcode') else 0,round(x*1e5),round(y*1e5)])
open(R+'landmarks.json','w').write('[\n'+',\n'.join(json.dumps(x) for x in pl)+'\n]');print('places',len(pl))
