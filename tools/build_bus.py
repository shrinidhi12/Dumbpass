"""Every MTA bus route -> app/bus.json. python3 tools/build_bus.py [YYYYMMDD first day] [out]
Uses the next Tuesday, Saturday and Sunday. If the MTA's timetable has already run out, uses its last ones; the app then warns people."""
import csv,collections,datetime,json,sys,zoneinfo
from shapely.geometry import LineString
FE=('gtfs_b','gtfs_bx','gtfs_m','gtfs_q','gtfs_si','gtfs_busco')
OUT=sys.argv[2] if len(sys.argv)>2 else 'app/bus.json'
END=min(next(csv.DictReader(open('raw/'+f+'/feed_info.txt',encoding='utf-8-sig')))['feed_end_date'] for f in FE)
D0=datetime.datetime.strptime(sys.argv[1],'%Y%m%d').date() if len(sys.argv)>1 else datetime.datetime.now(zoneinfo.ZoneInfo('America/New_York')).date()
def on(wd):
    d=D0+datetime.timedelta((wd-D0.weekday())%7)
    while d.strftime('%Y%m%d')>END:d-=datetime.timedelta(7)
    return d.strftime('%Y%m%d')
DAYS={'Weekday':on(1),'Saturday':on(5),'Sunday':on(6)};WK=DAYS['Weekday']
def enc(v):
    v=~(v<<1) if v<0 else v<<1;o=''
    while v>=32:o+=chr((32|v&31)+63);v>>=5
    return o+chr(v+63)
def poly(p):
    o='';a=b=0
    for x,y in p:o+=enc(y-b)+enc(x-a);a,b=x,y
    return o
sec=lambda t:int(t[:-6])*3600+int(t[-5:-3])*60+int(t[-2:])
stops={};order=[];pat={};prof={};plist=[];shape={};shl=[];names={};tot=collections.Counter()
for f in FE:
    d='raw/'+f+'/';cal=list(csv.DictReader(open(d+'calendar.txt')));cd=list(csv.DictReader(open(d+'calendar_dates.txt')));act=collections.defaultdict(set)
    for n,day in DAYS.items():
        wd=datetime.datetime.strptime(day,'%Y%m%d').strftime('%A').lower();s={c['service_id'] for c in cal if c[wd]=='1' and c['start_date']<=day<=c['end_date']}
        for c in cd:
            if c['date']==day:(s.add if c['exception_type']=='1' else s.discard)(c['service_id'])
        for x in s:act[x].add(n)
    rn={r['route_id']:r['route_short_name'] or r['route_id'] for r in csv.DictReader(open(d+'routes.txt'))}
    st={r['stop_id']:(r['stop_name'],round(float(r['stop_lon'])*1e5),round(float(r['stop_lat'])*1e5)) for r in csv.DictReader(open(d+'stops.txt'))}
    tr={r['trip_id']:r for r in csv.DictReader(open(d+'trips.txt')) if act.get(r['service_id'])}
    sh=collections.defaultdict(list)
    for r in csv.DictReader(open(d+'shapes.txt')):sh[r['shape_id']].append((int(r['shape_pt_sequence']),float(r['shape_pt_lon'])*1e5,float(r['shape_pt_lat'])*1e5))
    cur=None;rows=[]
    def flush(tid,rows):
        t=tr[tid];rows.sort();S=[]
        for q,sid,a in rows:
            if sid not in stops:stops[sid]=len(order);order.append(st[sid])
            S.append(stops[sid])
        times=[a for *_,a in rows];p=tuple(max(0,round((b-a)/5)) for a,b in zip([times[0]+5*round((x-times[0])/5) for x in times],[times[0]+5*round((x-times[0])/5) for x in times[1:]]))
        if p not in prof:prof[p]=len(plist);plist.append(p)
        k=(rn[t['route_id']],t['direction_id'],tuple(S))
        if k not in pat:
            sk=f+t['shape_id']
            if sk not in shape:
                g=[(x,y) for _,x,y in sorted(sh[t['shape_id']])];g=list(LineString(g).simplify(7).coords) if len(g)>1 else g;shape[sk]=len(shl);shl.append(poly([(round(x),round(y)) for x,y in g]))
            pat[k]={'r':k[0],'h':t['trip_headsign'],'d':'N','s':S,'sh':shape[sk],'t':{n:[] for n in DAYS}}
        for n in act[t['service_id']]:pat[k]['t'][n].append((times[0],prof[p]));tot[n]+=1
    for r in csv.reader(open(d+'stop_times.txt')):
        if r[0] not in tr:continue
        if r[0]!=cur:
            if cur:flush(cur,rows)
            cur=r[0];rows=[]
        rows.append((int(r[4]),r[3],sec(r[2])))
    if cur:flush(cur,rows)
P=list(pat.values())
for p in P:
    for n in DAYS:
        o=[];l=0
        for a,b in sorted(p['t'][n]):o+=[a-l,b];l=a
        p['t'][n]=o
VALID=[max(next(csv.DictReader(open('raw/'+f+'/feed_info.txt',encoding='utf-8-sig')))['feed_start_date'] for f in FE),min(next(csv.DictReader(open('raw/'+f+'/feed_info.txt',encoding='utf-8-sig')))['feed_end_date'] for f in FE)]
json.dump({'valid':VALID,'stops':[list(s) for s in order],'profiles':plist,'shapes':shl,'patterns':P},open(OUT,'w'),separators=(',',':'))
import os
print(WK,len(order),'stops',len(P),'patterns',len(plist),'profiles',sum(map(len,plist)),'run times',len(shl),'shapes',sum(map(len,shl)),dict(tot),os.path.getsize(OUT)/1e6,'MB; pattern stops',sum(len(p['s']) for p in P))
