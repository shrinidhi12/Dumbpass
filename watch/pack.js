// Packs the city into one read-only file, laid out so a small chip can read it straight from flash.
const fs=require('fs');const Nav=require('../app/engine.js');const r=f=>fs.readFileSync('../app/'+f,'utf8');
const S=Nav.load({streets:r('streets.csv'),names:r('names.csv'),areas:r('areas.json'),places:r('places.json'),subway:r('subway.json'),bus:r('bus.json'),notices:r('notices.json')}),T=S.T;
const parts=[];let at=0;const idx=[];const rep={};const add=(name,buf)=>{while(at%4){parts.push(Buffer.alloc(1));at++}idx.push(at);rep[name]=buf.byteLength;parts.push(Buffer.from(buf.buffer,buf.byteOffset,buf.byteLength));at+=buf.byteLength};
const V=S.nx.length,N=S.N,X0=-7428000,Y0=4040000;
// nodes: 3 bytes each axis is plenty, 2x u16 is enough (city < 65536 units)
const nodes=new Uint16Array(2*V);let bad=0;for(let i=0;i<V;i++){const x=S.nx[i]-X0,y=S.ny[i]-Y0;if(x<0||x>65535||y<0||y>65535)bad++;nodes[2*i]=x;nodes[2*i+1]=y}
const seg=new Uint32Array(3*N);  // A(17) kind(3) walk main | B(17) npts-2 (15) | cost dm(16) name(16)
const shoff=new Uint32Array(N+1),sh=[];
for(let s=0;s<N;s++){const np=S.off[s+1]-S.off[s],cost=Math.round(S.len[s]*S.slow[s]*10);if(S.walk[s]&&cost>65535)bad++;seg[3*s]=S.A[s]|S.kind[s]<<17|S.walk[s]<<20|S.main[s]<<21;seg[3*s+1]=S.B[s]|(np-2)<<17;seg[3*s+2]=(Math.min(65535,cost)<<16|S.segName[s])>>>0;shoff[s]=sh.length;
 for(let i=S.off[s]+1;i<S.off[s+1]-1;i++){const x=S.xy[2*i]-X0,y=S.xy[2*i+1]-Y0;sh.push(x,y)}}shoff[N]=sh.length;
add('nodes',nodes);add('segments',seg);add('shape index',shoff);add('shapes',Uint16Array.from(sh));add('links index',S.deg);
add('links',S.adj);
// grid for "which street am I on"
const cells=new Map();let gx=0,gy=0;for(const [k,g] of S.grid){const i=Math.floor(k/100000+0.5),j=k-i*100000;cells.set([i,j].join(),g)}
let i0=1e9,i1=-1e9,j0=1e9,j1=-1e9;for(const k of cells.keys()){const [i,j]=k.split(',').map(Number);i0=Math.min(i0,i);i1=Math.max(i1,i);j0=Math.min(j0,j);j1=Math.max(j1,j)}
const W=i1-i0+1,H=j1-j0+1,co=new Uint32Array(W*H+1),ce=[];for(let i=0;i<W;i++)for(let j=0;j<H;j++){co[i*H+j]=ce.length;const g=cells.get([i+i0,j+j0].join());if(g)for(const s of g)ce.push(s)}co[W*H]=ce.length;
add('grid index',co);add('grid',Uint32Array.from(ce));
// house numbers and names, for search
const hn=[];S.hn.forEach((h,s)=>{if(h){hn.push(s+'|'+h.join('|'))}});add('house numbers',Buffer.from(hn.map(x=>x.split('|').slice(1).join(',')).join('\n')));
add('street names',Buffer.from(S.names.map(n=>n.raw+'\t'+n.boro).join('\n')));add('places',Buffer.alloc(0));fs.writeFileSync('places.tsv',S.places.map(p=>p.join('\t')).join('\n'));   // the place list goes on the memory card: search reads it start to end, so it needn't be in flash
add('land and parks',Int16Array.from(S.areas.flatMap(a=>[a.p.length/2].concat(a.p.map((v,i)=>i<2?0:v-a.p[i-2]).map(v=>Math.max(-32768,Math.min(32767,v)))))));
// subway
const nS=T.stations.length;add('stations',Int32Array.from(T.stations.flatMap(s=>[s[2]-X0,s[3]-Y0])));add('station names',Buffer.from(T.stations.map(s=>s[1]).join('\n')));
const dn=[],di=[0];T.stations.map((_,i)=>Nav.doors(i)).forEach(d=>{d.forEach(e=>dn.push(e.sn.seg,Math.round(e.sn.a*10),Math.round(e.sn.b*10),Math.round(e.sn.d*10)));di.push(dn.length/4)});add('entrance index',Uint32Array.from(di));add('entrances',Uint32Array.from(dn));
const ti=[0],tr=[];T.tr.forEach(a=>{a.forEach(x=>tr.push(...x));ti.push(tr.length/2)});add('transfer index',Uint32Array.from(ti));add('transfers',Uint16Array.from(tr));
const pi=[0],pc=[];T.cum.forEach(c=>{pc.push(...c);pi.push(pc.length)});add('run times index',Uint32Array.from(pi));add('run times',Uint16Array.from(pc));
const ps=[],po=[0];T.patterns.forEach(p=>{ps.push(...p.s);po.push(ps.length)});add('pattern index',Uint32Array.from(po));add('pattern stops',Uint16Array.from(ps));
const bs=[],bo=[0];T.byStation.forEach(b=>{b.forEach(x=>bs.push(...x));bo.push(bs.length/2)});add('stops index',Uint32Array.from(bo));add('stops',Uint16Array.from(bs));
const tl=[],to=[];const REG=['Weekday','Saturday','Sunday'],DAYS=REG.slice(),nxt=[];for(let i=0;i<7;i++){const c=Nav.clock(Date.parse(T.planned[0].replace(/(....)(..)(..)/,'$1-$2-$3')+'T12:00:00-05:00')+i*864e5);nxt.push(c);DAYS.push(c)}   // 0-2: a regular week, 3-9: the next seven dates with planned changes
const list=(p,d)=>{let k=d;if(typeof d!=='string')k=p.bus?((T.holiday||{})[d.date]||(d.wd==='Sat'?'Saturday':d.wd==='Sun'?'Sunday':'Weekday')):T.special[d.date];const v=p.t[k];return typeof v==='string'?p.t[v]:v||[]};
const known=new Map();for(const d of DAYS)T.patterns.forEach((p,n)=>{const a=list(p,d),k=n+':'+a.join();let q=known.get(k);if(!q){const b=tl.length/2;let t=0;for(let i=0;i<a.length;i+=2){t+=a[i];tl.push(t,a[i+1])}known.set(k,q=[b,tl.length/2])}to.push(...q)});   // first and last trip for each day and pattern; identical days share one list
add('trips index',Uint32Array.from(to));add('trips',Uint32Array.from(tl));
add('track shapes',Uint16Array.from(T.shape.flatMap(g=>[g.length/2,...g.map((v,i)=>v-(i%2?Y0:X0))])));
const head=Int32Array.from([V,N,W,H,i0*S.CELL-X0,j0*S.CELL-Y0,S.CELL,nS,T.patterns.length,idx.length,...idx]);const hb=Buffer.alloc(256);Buffer.from(head.buffer).copy(hb);hb.writeInt32LE(T.nSub,240);hb.writeInt32LE(+T.planned[0],244);hb.writeInt32LE(7,248);
fs.writeFileSync('city.bin',Buffer.concat([hb,...parts]));console.log('overflows',bad);for(const k in rep)console.log(k.padEnd(18),(rep[k]/1024).toFixed(0)+' KB');console.log('TOTAL',(fs.statSync('city.bin').size/1048576).toFixed(2)+' MB');
// test trips and the prototype's own answers
let sd=11;const rnd=()=>(sd=(sd*48271)%2147483647)/2147483647;const pick=()=>S.places[Math.floor(rnd()*S.places.length)];const out=[],ans=[];
const pd=T.planned[0].replace(/(....)(..)(..)/,'$1-$2-$3'),base=Date.parse(pd+'T00:00:00-05:00');while(out.length<400){const a=pick(),b=pick();if(a[2]===5||b[2]===5)continue;const day=1+out.length%6,sec=Math.floor(6*3600+rnd()*17*3600),p=Nav.plan({x:a[3],y:a[4]},{x:b[3],y:b[4],name:''},base+day*864e5+sec*1000);const j=p.trips[0];out.push([a[3]-X0,a[4]-Y0,b[3]-X0,b[4]-Y0,sec,3+day,2+day].join(' '));ans.push(j?[Math.round(j.arrive),j.rides,j.lines.join('>')]:null)}
fs.writeFileSync('trips.txt',out.join('\n')+'\n');fs.writeFileSync('answers.json',JSON.stringify(ans));
