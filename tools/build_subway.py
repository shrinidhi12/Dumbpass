"""The regular subway week, stations, transfers and street entrances -> app/subway.json. Run build_changes.py after it."""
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
# timetable
G=R+'gtfs_subway/'
rd=lambda f:csv.DictReader(open(G+f,encoding='utf-8-sig'))
st={};ST=[]
for s in rd('stops.txt'):
    if s['location_type']=='1':
        st[s['stop_id']]=len(ST);ST.append([s['stop_id'],s['stop_name'],round(float(s['stop_lon'])*1e5),round(float(s['stop_lat'])*1e5)])
par=lambda i:st[i[:-1]]
sec=lambda t:sum(int(a)*b for a,b in zip(t.split(':'),(3600,60,1)))
tr={t['trip_id']:t for t in rd('trips.txt')}
tt=collections.defaultdict(list)
for r in rd('stop_times.txt'): tt[r['trip_id']].append((int(r['stop_sequence']),r['stop_id'],sec(r['arrival_time']),sec(r['departure_time'])))
pat={};P=[];prof={};PF=[];sh={};SH=[]
dw=0
for tid,s in tt.items():
    s.sort();t=tr[tid]
    dw+=any(a!=d for _,_,a,d in s)
    k=(t['route_id'],t['trip_headsign'],tuple(x[1] for x in s))
    if k not in pat:
        si=sh.setdefault(t['shape_id'],len(sh)) if t['shape_id'] else -1
        pat[k]=len(P);P.append(dict(r=t['route_id'],h=t['trip_headsign'],d=s[0][1][-1],s=[par(x[1]) for x in s],sh=si,t={'Weekday':[],'Saturday':[],'Sunday':[]}))
    o=[];last=s[0][3]
    for _,_,a,d in s[1:]: o+= [a-last];last=a   # arrival to arrival; dwell folded in
    pk_=tuple(o);pi=prof.setdefault(pk_,len(prof))
    P[pat[k]]['t'][t['service_id']].append((s[0][3],pi))
for p in P:
    for d,l in p['t'].items():
        l.sort();fl=[];q=0
        for a,b in l: fl+=[a-q,b];q=a
        p['t'][d]=fl
print('patterns',len(P),'profiles',len(prof),'trips',len(tt),'with dwell',dw)
pts=collections.defaultdict(list)
for r in rd('shapes.txt'):
    if r['shape_id'] in sh: pts[r['shape_id']].append((int(r['shape_pt_sequence']),float(r['shape_pt_lon']),float(r['shape_pt_lat'])))
from shapely.geometry import LineString
SH=[None]*len(sh)
for k,i in sh.items():
    c=[(x,y) for _,x,y in sorted(pts[k])]
    SH[i]=enc(I(LineString(c).simplify(3e-5).coords)) if len(c)>1 else ''
TF=[]
for r in rd('transfers.txt'):
    a,b=r['from_stop_id'],r['to_stop_id']
    if a in st and b in st: TF.append([st[a],st[b],int(r['min_transfer_time'] or 180)])
EN=[];bad=0
for e in json.load(open(R+'ent.json')):
    if e.get('entry_allowed')!='YES': continue
    for g in re.split(r'[;,/ ]+',e.get('gtfs_stop_id','')):
        if g in st: EN.append([st[g],round(float(e['entrance_longitude'])*1e5),round(float(e['entrance_latitude'])*1e5),1 if e['entrance_type'] in('Elevator','Ramp') else 0])
        else: bad+=1
has={e[0] for e in EN}
print('stations',len(ST),'no entrance',[s[1] for i,s in enumerate(ST) if i not in has][:8],len([1 for i in range(len(ST)) if i not in has]),'bad',bad)
cd={}
for r in rd('calendar_dates.txt'):
    if r['exception_type']=='1': cd[r['date']]=r['service_id']
fi=next(rd('feed_info.txt'))
obj=dict(valid=[fi['feed_start_date'],fi['feed_end_date']],special=cd,stations=ST,transfers=TF,entrances=EN,profiles=[list(k) for k in prof],shapes=SH,patterns=P)
open(A+'subway.json','w').write('{'+',\n'.join(json.dumps(k)+':'+json.dumps(v,separators=(',',':')) for k,v in obj.items())+'}')
