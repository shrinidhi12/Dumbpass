"""places.json = city landmarks (NYC Open Data) + shops, bars, venues (OpenStreetMap) + restaurants (NYC health inspections).
Run build_city.py first.  python3 tools/build_places.py"""
import json,re,sys,osmium,collections
from shapely.geometry import shape,Point
from shapely.prepared import prep
base=sys.argv[1] if len(sys.argv)>1 else 'raw/landmarks.json';out=sys.argv[2] if len(sys.argv)>2 else 'app/places.json'
P=[p for p in json.load(open(base)) if p[1]<20]
B={'Manhattan':1,'Bronx':2,'Brooklyn':3,'Queens':4,'Staten Island':5}
bo=[]
for f in json.load(open('raw/boro.json'))['features']:
    pr={k.lower():v for k,v in f['properties'].items()};n=pr.get('boroname') or pr.get('boro_name');g=shape(f['geometry']);bo.append((B[n],g.bounds,prep(g)))
def boro(x,y):
    for b,(a,c,d,e),g in bo:
        if a<=x<=d and c<=y<=e and g.contains(Point(x,y)):return b
    return 0
KEYS={'amenity':{'restaurant','cafe','bar','pub','fast_food','ice_cream','cinema','theatre','nightclub','arts_centre','library','hospital','clinic','pharmacy','bank','post_office','college','university','school','community_centre','marketplace','place_of_worship','food_court','events_venue','music_venue','social_centre','studio','townhall','courthouse','police','biergarten','veterinary','dentist','doctors'},
 'tourism':{'museum','gallery','attraction','hotel','hostel','zoo','aquarium','viewpoint','artwork'},'leisure':{'park','garden','sports_centre','fitness_centre','bowling_alley','stadium','pitch','playground','marina','ice_rink','swimming_pool','dance','escape_game','amusement_arcade','nature_reserve'},
 'shop':None,'craft':{'brewery','distillery','winery'},'office':{'coworking','government','ngo'},'railway':set()}
got=[]
class H(osmium.SimpleHandler):
    def take(s,t,x,y):
        n=t.get('name')
        if not n or len(n)<2:return
        for k,v in KEYS.items():
            q=t.get(k)
            if q and (v is None or q in v) and q not in('vacant','no'):
                if q in('artwork','pitch','playground','swimming_pool') :return
                got.append((n,x,y,k+'='+q));return
    def node(s,n):s.take(n.tags,n.location.lon,n.location.lat)
    def area(s,a):
        if 'name' not in a.tags:return
        try:
            r=next(iter(a.outer_rings()));xs=[n.lon for n in r];ys=[n.lat for n in r]
        except Exception:return
        s.take(a.tags,(min(xs)+max(xs))/2,(min(ys)+max(ys))/2)
H().apply_file('raw/NewYork.osm.pbf',locations=True)
print('osm',len(got),collections.Counter(g[3].split('=')[0] for g in got))
key=lambda n:re.sub(r'[^A-Z0-9]','',re.sub(r'^THE |( INC| LLC| CORP)\.?$','',n.upper().replace('&','AND')))
seen=collections.defaultdict(list)
for p in P:seen[key(p[0])].append((p[3],p[4]))
def add(n,t,x,y):
    n=re.sub(r'\s+',' ',n).strip();k=key(n)
    if not k:return 0
    X,Y=round(x*1e5),round(y*1e5)
    if any(abs(X-a)<140 and abs(Y-b)<110 for a,b in seen[k]):return 0
    b=boro(x,y)
    if not b:return 0
    seen[k].append((X,Y));P.append([n,t,b,X,Y]);return 1
print('added from OpenStreetMap',sum(add(n,20,x,y) for n,x,y,_ in got))
c=0
for r in json.load(open('raw/rest.json')):
    try:x,y=float(r['longitude']),float(r['latitude'])
    except(KeyError,ValueError):continue
    if x>-73 or not r.get('dba'):continue
    c+=add(r['dba'],21,x,y)
print('added from restaurant inspections',c)
open(out,'w').write('[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in P)+'\n]');import os;print(len(P),os.path.getsize(out)/1e6,'MB')
