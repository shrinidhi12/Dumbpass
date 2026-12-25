"""Adds the MTA's planned subway changes for the next 7 days to app/subway.json, and writes app/notices.json.
Needs raw/gtfs_subway/, raw/gtfs_supplemented/, raw/alerts.json and an app/subway.json made by build_subway.py.
python3 tools/build_changes.py [YYYYMMDD first day]"""
import csv,json,sys,collections,datetime,zoneinfo
R='raw/';A='app/';NY=zoneinfo.ZoneInfo('America/New_York')
base=json.load(open(A+'subway.json'));st={s[0]:i for i,s in enumerate(base['stations'])}
d0=datetime.datetime.strptime(sys.argv[1],'%Y%m%d').date() if len(sys.argv)>1 else datetime.datetime.now(NY).date()
days=[(d0+datetime.timedelta(i)).strftime('%Y%m%d') for i in range(7)]
rd=lambda f:csv.DictReader(open(f,encoding='utf-8-sig'))
def services(g,day):
    wd=datetime.datetime.strptime(day,'%Y%m%d').strftime('%A').lower()
    s={c['service_id'] for c in rd(R+g+'/calendar.txt') if c[wd]=='1' and c['start_date']<=day<=c['end_date']}
    for c in rd(R+g+'/calendar_dates.txt'):
        if c['date']==day:(s.add if c['exception_type']=='1' else s.discard)(c['service_id'])
    return s
sec=lambda t:sum(int(a)*b for a,b in zip(t.split(':'),(3600,60,1)))
def trips(g,keep):
    tr={t['trip_id']:t for t in rd(R+g+'/trips.txt') if t['service_id'] in keep};tt=collections.defaultdict(list)
    f=csv.reader(open(R+g+'/stop_times.txt',encoding='utf-8-sig'));h=next(f);ix=[h.index(x) for x in('trip_id','stop_sequence','stop_id','arrival_time','departure_time')]
    for r in f:
        if r[ix[0]] in tr:tt[r[ix[0]]].append((int(r[ix[1]]),r[ix[2]],sec(r[ix[3]]),sec(r[ix[4]])))
    for tid,s in tt.items():
        s.sort()
        if len(s)>1 and all(x[1][:-1] in st for x in s):yield tr[tid],s
# start again from the regular week, so this can run every night
P=base['patterns'];reg={'Weekday','Saturday','Sunday'}
for p in P:p['t']={k:v for k,v in p['t'].items() if k in reg}
P[:]=[p for p in P if any(p['t'].values())];base.setdefault('holiday',{k:v for k,v in base['special'].items() if v in reg});base['special']=dict(base['holiday'])
prof={tuple(p):i for i,p in enumerate(base['profiles'])}
def key(p):return (p['r'],p['h'],p['d'],tuple(p['s']))
pat={}
for i,p in enumerate(P):pat.setdefault(key(p),i)
sv={d:services('gtfs_supplemented',d) for d in days};allsv=set().union(*sv.values());by=collections.defaultdict(list)
for t,s in trips('gtfs_supplemented',allsv):
    k=(t['route_id'],t['trip_headsign'],s[0][1][-1],tuple(st[x[1][:-1]] for x in s))
    if k not in pat:pat[k]=len(P);P.append(dict(r=k[0],h=k[1],d=k[2],s=list(k[3]),sh=-1,t={}))
    o=[];last=s[0][3]
    for _,_,a,_ in s[1:]:o.append(a-last);last=a
    by[t['service_id']].append((pat[k],s[0][3],prof.setdefault(tuple(o),len(prof))))
def pack(l):
    o=[];q=0
    for a,b in sorted(set(l)):o+=[a-q,b];q=a
    return o
same=0;tot=0;names={}
for d in days:
    sig=tuple(sorted(sv[d]))
    if sig in names:base['special'][d]=names[sig];continue
    n=names[sig]='D'+d;base['special'][d]=n;L=collections.defaultdict(list)
    for v in sv[d]:
        for p,a,b in by[v]:L[p].append((a,b))
    for p,l in L.items():
        q=pack(l);tot+=1;r=next((k for k,v in P[p]['t'].items() if v==q),None)
        P[p]['t'][n]=r if r else q;same+=bool(r)
base['profiles']=[list(p) for p in prof];base['planned']=[days[0],days[-1]];base['built']=datetime.datetime.now(NY).strftime('%Y%m%d')
open(A+'subway.json','w').write('{'+',\n'.join(json.dumps(k)+':'+json.dumps(v,separators=(',',':')) for k,v in base.items())+'}')
# notices: planned work only, next 7 days
lo=datetime.datetime.combine(d0,datetime.time(),NY).timestamp();hi=lo+8*86400;N=[]
AL={'GS':'S','FS':'S','H':'S','SI':'SIR','6X':'6','7X':'7','FX':'F'}
for e in json.load(open(R+'alerts.json'))['entity']:
    a=e['alert'];m=a.get('transit_realtime.mercury_alert',{});ty=m.get('alert_type','')
    if not(ty.startswith('Planned') or ty in('No Scheduled Service','Reduced Service','Saturday Schedule','Sunday Schedule','Boarding Change','Station Notice','Extra Service','Special Schedule')):continue
    per=[[int(q['start']),int(q.get('end') or hi)] for q in a.get('active_period',[]) if q.get('start') and q['start']<hi and (q.get('end') or hi)>lo]
    if not per:continue
    ln=sorted({AL.get(x['route_id'],x['route_id']) for x in a.get('informed_entity',[]) if x.get('route_id')});tx=next((t['text'] for t in a.get('header_text',{}).get('translation',[]) if t.get('language')=='en'),'')
    sp=sorted({st[i] for x in a.get('informed_entity',[]) for i in [str(x.get('stop_id') or '')] if i in st}|{st[i[:-1]] for x in a.get('informed_entity',[]) for i in [str(x.get('stop_id') or '')] if i[:-1] in st and i[-1:] in 'NS'})
    if ln and tx:N.append([ln,per,' '.join(tx.split()),sp])
json.dump(N,open(A+'notices.json','w'),ensure_ascii=False,separators=(',',':'))
import os;print('days',days[0],'to',days[-1],'day timetables',len(names),'patterns',len(P),'lists reused',same,'of',tot,os.path.getsize(A+'subway.json')/1e6,'MB; notices',len(N))
