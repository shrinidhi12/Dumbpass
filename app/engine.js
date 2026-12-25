// Trip planner for New York: walking on the city's street network, plus subway and bus timetables with the MTA's planned changes.
// Coordinates are integers in units of 0.00001 degree. Works offline once its files are loaded.
const Nav = (() => {
const KX = 0.8434, KY = 1.1105, WALK = 1.3;            // metres per unit; walking speed in m/s
const ALIAS = {GS:'S', FS:'S', H:'S', SI:'SIR', '6X':'6', '7X':'7', FX:'F'};
const label = r => ALIAS[r] || r;
const dist = (a, b, c, d) => Math.hypot((a - c) * KX, (b - d) * KY);
let S = null;

function decode(str) {
  const out = []; let i = 0, x = 0, y = 0;
  const num = () => { let r = 0, s = 0, b; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << s; s += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < str.length) { y += num(); x += num(); out.push(x, y); }
  return out;
}
const SMALL = {AVE:'Av', AV:'Av', ST:'St', BLVD:'Blvd', PKWY:'Pkwy', PL:'Pl', RD:'Rd', DR:'Dr', LN:'Ln', CT:'Ct', SQ:'Sq', BRG:'Bridge', BRDG:'Bridge', EXPY:'Expwy', EXPWY:'Expwy', TER:'Ter', HTS:'Hts', CONC:'Concourse', PED:'Pedestrian'};
const pretty = n => n.split(' ').map(w => SMALL[w] || (/^(PS|IS|JHS|HS|MS|NYU|NYC|CUNY|YMCA|YWCA|UN|US|FDR|JFK|BAM|II|III|IV)$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(' ').replace(/([-/])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/ (Of|The|And|At|For|In) /g, m => m.toLowerCase());

// ---------- loading ----------
function load(f) {                                       // f: {streets, names, areas, places, subway} as text
  const names = f.names.trim().split('\n').slice(1).map(l => { const i = l.lastIndexOf(','); return {raw: l.slice(0, i), boro: +l.slice(i + 1), show: pretty(l.slice(0, i))}; });
  const lines = f.streets.trim().split('\n'), N = lines.length - 1;
  const segName = new Uint16Array(N), kind = new Uint8Array(N), walk = new Uint8Array(N), off = new Uint32Array(N + 1), hn = new Array(N);
  const xy = []; const nodeOf = new Map(), nx = [], ny = [], A = new Uint32Array(N), B = new Uint32Array(N), len = new Float32Array(N);
  const node = (x, y, l) => { const k = ((x + 7440000) * 80000 + (y - 4040000)) * 32 + l; let n = nodeOf.get(k); if (n === undefined) { n = nx.length; nodeOf.set(k, n); nx.push(x); ny.push(y); } return n; };
  for (let s = 0; s < N; s++) {
    const c = lines[s + 1].split(','), p = decode(c[9]);
    segName[s] = +c[0]; kind[s] = +c[1]; walk[s] = +c[2];
    hn[s] = c[5] || c[7] ? [c[5], c[6], c[7], c[8]] : null;
    off[s] = xy.length / 2; let L = 0;
    for (let i = 0; i < p.length; i += 2) { xy.push(p[i], p[i + 1]); if (i) L += dist(p[i], p[i + 1], p[i - 2], p[i - 1]); }
    len[s] = L; A[s] = node(p[0], p[1], +(c[3] || 13)); B[s] = node(p[p.length - 2], p[p.length - 1], +(c[4] || 13));
  }
  off[N] = xy.length / 2;
  const V = nx.length, deg = new Uint32Array(V + 1);
  for (let s = 0; s < N; s++) if (walk[s]) { deg[A[s] + 1]++; deg[B[s] + 1]++; }
  for (let i = 0; i < V; i++) deg[i + 1] += deg[i];
  const adj = new Uint32Array(deg[V]), fill = deg.slice();
  for (let s = 0; s < N; s++) if (walk[s]) { adj[fill[A[s]]++] = s; adj[fill[B[s]]++] = s; }
  // Only snap people to well-connected streets, not to stray paths.
  const comp = new Int32Array(V).fill(-1), size = [];
  for (let v = 0; v < V; v++) if (comp[v] < 0) { const id = size.length, st = [v]; comp[v] = id; let n = 0; while (st.length) { const u = st.pop(); n++; for (let e = deg[u]; e < deg[u + 1]; e++) { const w = A[adj[e]] === u ? B[adj[e]] : A[adj[e]]; if (comp[w] < 0) { comp[w] = id; st.push(w); } } } size.push(n); }
  const main = new Uint8Array(N); for (let s = 0; s < N; s++) main[s] = walk[s] && size[comp[A[s]]] > 1500 ? 1 : 0;
  const CELL = 400, grid = new Map(), gk = (i, j) => i * 100000 + j;
  for (let s = 0; s < N; s++) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = off[s]; i < off[s + 1]; i++) { const x = xy[2 * i], y = xy[2 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) { const k = gk(i, j); let g = grid.get(k); if (!g) grid.set(k, g = []); g.push(s); } }
  S = {names, N, segName, kind, walk, off, hn, xy: Int32Array.from(xy), nx: Int32Array.from(nx), ny: Int32Array.from(ny), A, B, len, deg, adj, main, comp, CELL, grid, gk};
  S.slow = new Float32Array(N); for (let s = 0; s < N; s++) S.slow[s] = /TRANSVERSE|SERVICE R/.test(names[segName[s]].raw) ? 2.5 : kind[s] === 4 ? 1.3 : 1;
  S.areas = JSON.parse(f.areas).map(a => ({kind: a[0], p: decode(a[1])}));
  S.places = JSON.parse(f.places);
  const T = JSON.parse(f.subway); S.T = T; const nSub = T.nSub = T.stations.length;
  S.notices = f.notices ? JSON.parse(f.notices) : [];
  if (f.bus) { const B = JSON.parse(f.bus), _ = T.busValid = B.valid, po = T.profiles.length, so = T.shapes.length;
    for (const b of B.stops) T.stations.push(['', pretty(b[0].toUpperCase()).replace(/\s*\/\s*/g, ' & '), b[1], b[2]]);
    for (const p of B.profiles) T.profiles.push(p.map(x => x * 5)); for (const g of B.shapes) T.shapes.push(g);
    for (const p of B.patterns) { for (const d in p.t) for (let i = 1; i < p.t[d].length; i += 2) p.t[d][i] += po; T.patterns.push({...p, h: pretty(p.h.toUpperCase()), s: p.s.map(x => x + nSub), sh: p.sh + so, bus: true}); } }
  T.cum = T.profiles.map(p => { const c = new Int32Array(p.length + 1); for (let i = 0; i < p.length; i++) c[i + 1] = c[i] + p[i]; return c; });
  T.byStation = T.stations.map(() => []);
  T.patterns.forEach((p, i) => p.s.forEach((s, k) => T.byStation[s].push([i, k])));
  T.tr = T.stations.map(() => []); T.transfers.forEach(([a, b, t]) => T.tr[a].push([b, t]));
  const own = T.stations.map(() => []); T.entrances.forEach(e => own[e[0]].push(e));
  T.doors = T.stations.slice(0, nSub).map((s, i) => { let d = own[i]; if (!d.length) T.tr[i].forEach(([b]) => d = d.concat(own[b])); if (!d.length) d = [[i, s[2], s[3], 0]]; return d.map(e => ({x: e[1], y: e[2], lift: e[3], sn: snap(e[1], e[2])})).filter(e => e.sn); });
  foot(T);
  T.lines = T.stations.slice(0, nSub).map((s, i) => [...new Set(T.byStation[i].filter(([p]) => ['Weekday', 'Saturday', 'Sunday'].some(d => T.patterns[p].t[d])).map(([p]) => label(T.patterns[p].r)))].sort());
  T.shape = T.shapes.map(decode); T.active = {};
  return S;
}

// Short walks between bus stops, and between bus stops and subway entrances.
function foot(T) {
  if (T.stations.length === T.nSub) return; const g = new Map(), C = 260, pts = [];
  T.stations.forEach((s, i) => { if (i < T.nSub) T.doors[i].forEach(d => pts.push([i, d.x, d.y])); else pts.push([i, s[2], s[3]]); });
  pts.forEach((p, k) => { const c = Math.floor(p[1] / C) * 1e5 + Math.floor(p[2] / C); if (!g.has(c)) g.set(c, []); g.get(c).push(k); });
  T.stations.forEach((s, i) => { const near = new Map(), from = i < T.nSub ? T.doors[i].map(d => [d.x, d.y]) : [[s[2], s[3]]];
    for (const [x, y] of from) { const ci = Math.floor(x / C), cj = Math.floor(y / C); for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) for (const k of g.get(a * 1e5 + b) || []) { const q = pts[k]; if (q[0] === i || (i < T.nSub && q[0] < T.nSub)) continue; const d = dist(x, y, q[1], q[2]); if (d <= 200 && d < (near.get(q[0]) ?? 1e9)) near.set(q[0], d); } }
    for (const [b, d] of near) T.tr[i].push([b, Math.round(d * 1.25 / WALK) + (i < T.nSub ? OUTS : 5) + (b < T.nSub ? INS : 30)]); });
}
const INS = 75, OUTS = 60, IN = s => s < S.T.nSub ? INS : 45, OUT = s => s < S.T.nSub ? OUTS : 10;   // seconds between street and platform, or slack at a bus stop
const doors = s => S.T.doors[s] || (S.T.doors[s] = (sn => sn ? [{x: S.T.stations[s][2], y: S.T.stations[s][3], sn}] : [])(snap(S.T.stations[s][2], S.T.stations[s][3])));

// ---------- walking ----------
function snap(x, y) {
  let best = null, bd = 1e9; const C = S.CELL, ci = Math.floor(x / C), cj = Math.floor(y / C);
  for (let r = 1; r <= 3 && !(best && bd < (r - 1) * C * KX); r++) for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
    if (r > 1 && Math.max(Math.abs(i - ci), Math.abs(j - cj)) < r) continue;
    const g = S.grid.get(S.gk(i, j)); if (!g) continue;
    for (const s of g) { if (!S.main[s]) continue; let run = 0;
      for (let k = S.off[s]; k < S.off[s + 1] - 1; k++) { const ax = S.xy[2 * k], ay = S.xy[2 * k + 1], bx = S.xy[2 * k + 2], by = S.xy[2 * k + 3], dx = (bx - ax) * KX, dy = (by - ay) * KY, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * KX * dx + (y - ay) * KY * dy) / L2)) : 0, px = ax + t * (bx - ax), py = ay + t * (by - ay), d = dist(x, y, px, py), L = Math.sqrt(L2);
        if (d < bd) { bd = d; best = {seg: s, k, x: px, y: py, d, a: run + t * L}; } run += L; } } }
  if (best) best.b = S.len[best.seg] - best.a; return best;
}
function flood(sn, max) {
  const V = S.nx.length, D = new Float32Array(V).fill(Infinity), P = new Int32Array(V).fill(-1), hd = [], hn = [];
  const push = (d, n) => { let i = hd.length; hd.push(d); hn.push(n); while (i) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hd[i] = hd[p]; hn[i] = hn[p]; i = p; } hd[i] = d; hn[i] = n; };
  const pop = () => { const n = hn[0], d = hd.pop(), m = hn.pop(); const L = hd.length; if (L) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && hd[c + 1] < hd[c]) c++; if (hd[c] >= d) break; hd[i] = hd[c]; hn[i] = hn[c]; i = c; } hd[i] = d; hn[i] = m; } return n; };
  const rel = (n, d) => { if (d < D[n]) { D[n] = d; push(d, n); return true; } };
  rel(S.A[sn.seg], sn.a + sn.d); rel(S.B[sn.seg], sn.b + sn.d);
  const done = new Uint8Array(V);
  while (hd.length) { const u = pop(); if (done[u]) continue; done[u] = 1; const du = D[u]; if (du > max) break;
    for (let e = S.deg[u]; e < S.deg[u + 1]; e++) { const s = S.adj[e], w = S.A[s] === u ? S.B[s] : S.A[s]; if (rel(w, du + S.len[s] * S.slow[s])) P[w] = s; } }
  return {sn, D, P};
}
function reach(F, t) {                                   // distance from the flood's start to a snapped point
  if (F.sn.seg === t.seg) return {d: Math.abs(F.sn.a - t.a) + F.sn.d + t.d, via: -1};
  const a = F.D[S.A[t.seg]] + t.a, b = F.D[S.B[t.seg]] + t.b; return a <= b ? {d: a + t.d, via: 0} : {d: b + t.d, via: 1};
}
function segPts(s, from) { const o = []; for (let i = S.off[s]; i < S.off[s + 1]; i++) o.push([S.xy[2 * i], S.xy[2 * i + 1]]); return from === S.B[s] && S.A[s] !== S.B[s] ? o.reverse() : o; }
function partial(s, a0, a1) {                            // points of segment s between two distances along it
  const p = segPts(s, S.A[s]), rev = a0 > a1, lo = Math.min(a0, a1), hi = Math.max(a0, a1), o = []; let run = 0; const at = (i, d) => { const L = dist(...p[i], ...p[i + 1]) || 1, t = d / L; return [p[i][0] + t * (p[i + 1][0] - p[i][0]), p[i][1] + t * (p[i + 1][1] - p[i][1])]; };
  for (let i = 0; i < p.length - 1; i++) { const L = dist(...p[i], ...p[i + 1]); if (run <= lo && lo <= run + L && !o.length) o.push(at(i, lo - run)); if (o.length && run + L < hi) o.push(p[i + 1]); if (hi <= run + L) { o.push(at(i, hi - run)); break; } run += L; }
  return rev ? o.reverse() : o;
}
function trace(F, t, tx, ty) {                           // path with street names, start -> target
  const r = reach(F, t), parts = []; if (!isFinite(r.d)) return null;
  if (r.via < 0) parts.push([t.seg, partial(t.seg, F.sn.a, t.a)]);
  else { parts.push([t.seg, r.via ? partial(t.seg, S.len[t.seg], t.a) : partial(t.seg, 0, t.a)]);
    let v = r.via ? S.B[t.seg] : S.A[t.seg]; while (F.P[v] >= 0) { const s = F.P[v], u = S.A[s] === v ? S.B[s] : S.A[s]; parts.push([s, segPts(s, u)]); v = u; }
    parts.push([F.sn.seg, partial(F.sn.seg, F.sn.a, v === S.A[F.sn.seg] ? 0 : S.len[F.sn.seg])]); parts.reverse(); }
  const pts = [], turns = []; let cur = null;
  for (const [s, p] of parts) { if (p.length < 2) continue; let L = 0; for (let i = 1; i < p.length; i++) L += dist(...p[i - 1], ...p[i]); if (L < 1 && parts.length > 1) continue;
    const nm = S.names[S.segName[s]].show, br = (a, b) => Math.atan2((b[0] - a[0]) * KX, (b[1] - a[1]) * KY);
    const inB = br(p[0], p[1]), outB = br(p[p.length - 2], p[p.length - 1]);
    if (!cur || cur.name !== nm) { const d = cur ? ((inB - cur.out) * 180 / Math.PI + 540) % 360 - 180 : 0; cur = {name: nm, m: 0, at: p[0], turn: !turns.length ? 'Start' : Math.abs(d) < 30 ? 'Continue' : d > 0 ? 'Right' : 'Left', dir: ['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round(((inB * 180 / Math.PI) + 360) % 360 / 45) % 8]}; turns.push(cur); }
    cur.m += L; cur.out = outB; for (const q of p) { const z = pts[pts.length - 1]; if (!z || z[0] !== q[0] || z[1] !== q[1]) pts.push(q); } }
  for (let i = turns.length - 2; i > 0; i--) if (turns[i].m < 14) { turns[i + 1].at = turns[i].at; turns.splice(i, 1); }
  for (let i = turns.length - 1; i > 0; i--) if (turns[i].name === turns[i - 1].name) { turns[i - 1].m += turns[i].m; turns.splice(i, 1); }
  return {d: r.d, sec: r.d / WALK, pts, turns: turns.map(t => ({...t, text: t.turn === 'Start' ? `Head ${t.dir} on ${t.name}` : t.turn === 'Continue' ? `Continue on ${t.name}` : `Turn ${t.turn.toLowerCase()} on ${t.name}`}))};
}

// ---------- subway ----------
function clock(ms) {                                     // New York date and seconds since midnight
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit'}).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return {date: p.year + p.month + p.day, wd: p.weekday, sec: +p.hour * 3600 + +p.minute * 60 + +p.second, ms};
}
const service = c => S.T.special[c.date] || (c.wd === 'Sat' ? 'Saturday' : c.wd === 'Sun' ? 'Sunday' : 'Weekday');
const busDay = c => (S.T.holiday || S.T.special)[c.date] || (c.wd === 'Sat' ? 'Saturday' : c.wd === 'Sun' ? 'Sunday' : 'Weekday');
const times = (p, d) => { const v = p.t[d]; return typeof v === 'string' ? p.t[v] : v || []; };       // a planned day may point at a regular one
function trips(c) {
  const yc = clock(c.ms - 864e5), today = service(c), y = service(yc), bt = busDay(c), by = busDay(yc), key = [today, y, bt, by].join('|'); if (S.T.active[key]) return S.T.active[key];
  const un = (a, o, out) => { let t = 0; for (let i = 0; i < a.length; i += 2) { t += a[i]; out.push([t + o, a[i + 1]]); } };
  return S.T.active[key] = S.T.patterns.map(p => { const o = []; un(times(p, p.bus ? by : y), -86400, o); un(times(p, p.bus ? bt : today), 0, o); return o.sort((a, b) => a[0] - b[0]); });
}
function ride(tp, p, k, t) {                             // earliest trip of pattern p leaving its stop k at or after t
  const cum = S.T.cum; let lo = 0, hi = tp.length; const from = t - 9000; while (lo < hi) { const m = (lo + hi) >> 1; if (tp[m][0] < from) lo = m + 1; else hi = m; }
  let best = null, bt = Infinity; for (let i = lo; i < tp.length; i++) { const a = tp[i][0] + cum[tp[i][1]][k]; if (a >= t && a < bt) { bt = a; best = tp[i]; } if (tp[i][0] > bt) break; } return best;
}
function search(F, G, t0, act, ban, A, B) {
  const T = S.T, n = T.stations.length, best = new Float64Array(n).fill(Infinity), rounds = [], acc = [], egr = [];
  for (let s = 0; s < n; s++) { let a = Infinity, ad = null, e = Infinity, ed = null; const Q = T.stations[s]; if (s < T.nSub || dist(Q[2], Q[3], A.x, A.y) < 1500 || dist(Q[2], Q[3], B.x, B.y) < 1500) for (const d of doors(s)) { const x = reach(F, d.sn).d; if (x < a) { a = x; ad = d; } const y = reach(G, d.sn).d; if (y < e) { e = y; ed = d; } } acc[s] = [a / WALK, ad]; egr[s] = [e / WALK, ed]; }
  let tau = new Float64Array(n).fill(Infinity), from = new Array(n).fill(null), marked = new Set();
  for (let s = 0; s < n; s++) if (isFinite(acc[s][0])) { tau[s] = best[s] = t0 + acc[s][0] + IN(s); marked.add(s); }
  let limit = Infinity; const found = [];
  for (let r = 1; r <= 4 && marked.size; r++) {
    const q = new Map(); for (const s of marked) for (const [p, k] of T.byStation[s]) if (!ban.has(T.patterns[p].r) && !(T.patterns[p].bus && ban.has('BUS')) && (!q.has(p) || q.get(p) > k)) q.set(p, k);
    const nt = new Float64Array(n).fill(Infinity), nf = new Array(n).fill(null), nm = new Set();
    for (const [p, k0] of q) { const P = T.patterns[p]; let trip = null, bk = -1;
      for (let k = k0; k < P.s.length; k++) { const s = P.s[k];
        if (trip) { const a = trip[0] + T.cum[trip[1]][k]; if (a < best[s] && a < limit) { best[s] = nt[s] = a; nf[s] = {p, trip, b: bk, a: k}; nm.add(s); } }
        if (tau[s] < Infinity && (!trip || tau[s] <= trip[0] + T.cum[trip[1]][k])) { const c = ride(act[p], p, k, tau[s]); if (c && c !== trip && (!trip || c[0] + T.cum[c[1]][k] < trip[0] + T.cum[trip[1]][k])) { trip = c; bk = k; } } } }
    // arrivals by train, then transfers on foot inside the station
    const arr = nt.slice(), arf = nf.slice(); const nxt = new Float64Array(n).fill(Infinity), nxf = new Array(n).fill(null), mk = new Set();
    for (const s of nm) { const tot = arr[s] + OUT(s) + egr[s][0]; if (tot < limit) { limit = tot; found[r] = {s, tot}; }
      for (const [b, w] of T.tr[s]) { const t = arr[s] + (b === s ? 60 : w); if (t < nxt[b]) { nxt[b] = t; nxf[b] = s; mk.add(b); } } if (arr[s] + 60 < nxt[s]) { nxt[s] = arr[s] + 60; nxf[s] = s; mk.add(s); } }
    rounds[r] = {arf, board: from}; tau = nxt; from = nxf; marked = mk;
  }
  return found.map((f, r) => { if (!f) return null; const legs = []; let s = f.s; for (let k = r; k > 0; k--) { const l = rounds[k].arf[s]; if (!l) return null; const P = T.patterns[l.p]; const b = P.s[l.b]; legs.unshift({...l, from: b, to: s}); s = k > 1 ? rounds[k].board[b] : b; } return {legs, acc: acc[legs[0].from], egr: egr[f.s]}; }).filter(Boolean);
}
const at = (l, k) => l.trip[0] + S.T.cum[l.trip[1]][k];
function shapeSlice(P, a, b) {
  const g = P.sh >= 0 ? S.T.shape[P.sh] : null, st = P.s.slice(a, b + 1).map(i => [S.T.stations[i][2], S.T.stations[i][3]]); if (!g || g.length < 4) return st;
  const near = (x, y, i0) => { let bi = i0, bd = 1e9; for (let i = i0; i < g.length / 2; i++) { const d = dist(x, y, g[2 * i], g[2 * i + 1]); if (d < bd) { bd = d; bi = i; } } return [bi, bd]; };
  const [i, di] = near(...st[0], 0), [j, dj] = near(...st[st.length - 1], i); const o = [st[0]]; for (let k = i + 1; k < j; k++) o.push([g[2 * k], g[2 * k + 1]]); o.push(st[st.length - 1]); return o;
}
// a, b: {x, y, name}; returns up to three trips, best first. avoid: lines the person says aren't running
function plan(a, b, ms, avoid = []) {
  const no = new Set(S.T.patterns.map(p => p.r).filter(r => avoid.includes(label(r))));
  const c = clock(ms), sa = snap(a.x, a.y), sb = snap(b.x, b.y); if (!sa || !sb) return {error: 'One of those points is too far from a mapped street.', trips: []};
  const crow = dist(a.x, a.y, b.x, b.y), R = Math.min(2600, Math.max(1500, crow)); const F = flood(sa, crow < 4500 ? Math.max(R, crow * 1.7) : R), G = flood(sb, R), act = trips(c), out = [], seen = new Set();
  const T = S.T; const direct = crow < 4500 ? trace(F, sb) : null;
  const add = j => { const L = j.legs;
    for (let i = L.length - 1; i >= 0; i--) { if (i < L.length - 1) { const nb = L[i + 1], tt = nb.from === L[i].to ? 60 : (T.tr[L[i].to].find(x => x[0] === nb.from) || [0, 180])[1], cap = at(nb, nb.b) - tt; for (const t of act[L[i].p]) { if (t[0] > cap) break; const e = t[0] + T.cum[t[1]][L[i].a]; if (e <= cap && t[0] + T.cum[t[1]][L[i].b] > at(L[i], L[i].b)) L[i].trip = t; } } }
    const key = L.map(l => l.from + '-' + l.to).join(); if (seen.has(key)) return; seen.add(key);
    const w1 = trace(F, j.acc[1].sn), w2r = trace(G, j.egr[1].sn); if (!w1 || !w2r) return; const w2 = flip(w2r, b);
    const legs = [{type: 'walk', ...w1, to: T.stations[L[0].from][1], station: L[0].from}];
    L.forEach((l, i) => { const P = T.patterns[l.p]; if (i && l.from !== L[i - 1].to) { const x = l.from < T.nSub && L[i - 1].to < T.nSub ? null : hop(L[i - 1].to, l.from); legs.push(x ? {type: 'walk', ...x, to: T.stations[l.from][1], station: l.from} : {type: 'change', to: T.stations[l.from][1], station: l.from, sec: 180, pts: []}); }
      legs.push({type: 'ride', bus: !!P.bus, r: P.r, line: label(P.r), head: P.h, dir: P.d, from: l.from, to: l.to, n: l.a - l.b, dep: at(l, l.b), arr: at(l, l.a), stops: P.s.slice(l.b, l.a + 1), pts: shapeSlice(P, l.b, l.a), also: sameRide(l, act).filter(x => !avoid.includes(x)), next: P.s[l.a + 1] ?? null}); });
    legs.push({type: 'walk', ...w2, to: b.name}); const dep = at(L[0], L[0].b), leave = dep - IN(L[0].from) - w1.sec, arrive = at(L[L.length - 1], L[L.length - 1].a) + OUT(L[L.length - 1].to) + w2.sec;
    out.push({legs, leave, arrive, rides: L.length, dur: arrive - leave, walk: legs.reduce((z, l) => z + (l.type === 'walk' ? l.d : 0), 0), bus: L.some(l => T.patterns[l.p].bus), lines: L.map(l => label(T.patterns[l.p].r))}); };
  const run = ban => search(F, G, c.sec, act, no.size ? new Set([...ban, ...no]) : ban, a, b).forEach(add);
  run(new Set()); if (out.length) { const first = out.slice().sort(rank)[0], big = first.legs.filter(l => l.type === 'ride').sort((x, y) => y.n - x.n)[0]; run(new Set([big.r])); if (out.some(t => t.bus)) run(new Set(['BUS'])); }
  if (direct && isFinite(direct.d)) out.push({legs: [{type: 'walk', ...direct, to: b.name}], leave: c.sec, arrive: c.sec + direct.sec, rides: 0, dur: direct.sec, walk: direct.d, lines: []});
  out.forEach(t => t.legs.forEach(l => { if (l.type === 'walk') cues(l); }));
  out.sort(rank); const lim = out.length ? cost(out[0]) + 1500 : 0; const same = new Set(); return {clock: c, service: service(c), trips: out.filter(t => { const k = t.legs.filter(l => l.type === 'ride').map(l => l.also[0]).join('>'); if (cost(t) > lim || same.has(k)) return false; same.add(k); return true; }).slice(0, 3)};
}
const cost = t => t.arrive + 200 * t.rides + (t.rides ? t.walk * .15 : 0), rank = (x, y) => cost(x) - cost(y);
function hop(a, b) { const d = doors(a), e = doors(b); let best = null; for (const x of d) { const F = flood(x.sn, 600); for (const y of e) { const r = reach(F, y.sn).d; if (!best || r < best.r) best = {r, F, y}; } } return best && isFinite(best.r) ? trace(best.F, best.y.sn) : null; }
function sameRide(l, act) { const T = S.T, o = new Set(); T.byStation[l.from].forEach(([p, k]) => { const P = T.patterns[p]; const j = P.s.indexOf(l.to, k + 1); if (j > 0 && j - k <= l.a - l.b + 1) { const t0 = at(l, l.b), c = ride(act[p], p, k, t0 - 60); if (label(P.r) === label(T.patterns[l.p].r) || (c && c[0] + T.cum[c[1]][k] < t0 + 1200)) o.add(label(P.r)); } }); return [...o].sort(); }
function flip(w, b) {                                    // turn a path measured from the destination into one leading to it
  const p = w.pts.slice().reverse(); if (p.length < 2) return {d: w.d, sec: w.sec, pts: p, turns: []}; const t = w.turns, o = []; for (let i = t.length - 1; i >= 0; i--) o.push({name: t[i].name, m: t[i].m, at: i === t.length - 1 ? p[0] : t[i + 1].at});
  for (let i = o.length - 1; i > 0; i--) if (o[i].name === o[i - 1].name) { o[i - 1].m += o[i].m; o.splice(i, 1); }
  const idx = q => { let bi = 0, bd = 1e9; p.forEach((z, i) => { const d = dist(...z, ...q); if (d < bd) { bd = d; bi = i; } }); return bi; };
  o.forEach((x, i) => { const k = Math.min(idx(x.at), p.length - 2), h = Math.atan2((p[k + 1][0] - p[k][0]) * KX, (p[k + 1][1] - p[k][1]) * KY) * 180 / Math.PI;
    if (!i || !k) x.text = `Head ${['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round((h + 360) % 360 / 45) % 8]} on ${x.name}`;
    else { const g = Math.atan2((p[k][0] - p[k - 1][0]) * KX, (p[k][1] - p[k - 1][1]) * KY) * 180 / Math.PI, d = (h - g + 540) % 360 - 180; x.text = Math.abs(d) < 30 ? `Continue on ${x.name}` : `Turn ${d > 0 ? 'right' : 'left'} on ${x.name}`; } });
  return {d: w.d, sec: w.sec, pts: p, turns: o};
}

// ---------- finding places ----------
const BORO = ['', 'Manhattan', 'Bronx', 'Brooklyn', 'Queens', 'Staten Island'];
const WORD = {STREET:'ST', STR:'ST', AVENUE:'AVE', AV:'AVE', BOULEVARD:'BLVD', PLACE:'PL', ROAD:'RD', PARKWAY:'PKWY', DRIVE:'DR', LANE:'LN', COURT:'CT', SQUARE:'SQ', BRIDGE:'BRG', TERRACE:'TER', WEST:'W', EAST:'E', NORTH:'N', SOUTH:'S', FIRST:'1', SECOND:'2', THIRD:'3', FOURTH:'4', FIFTH:'5', SIXTH:'6', SEVENTH:'7', EIGHTH:'8', NINTH:'9', TENTH:'10', AMERICAS:'AMERICAS'};
const norm = q => q.toUpperCase().replace(/['’.]/g, '').replace(/[^A-Z0-9&-]+/g, ' ').trim().split(' ').filter(Boolean).flatMap(w => /^PS\d+$/.test(w) ? ['PS', w.slice(2)] : [w]).map(w => WORD[w] || w.replace(/^(\d+)(ST|ND|RD|TH)$/, '$1'));
let IX = null;
function index() {
  if (IX) return IX; const bySt = S.names.map(() => []); for (let s = 0; s < S.N; s++) if (S.walk[s]) bySt[S.segName[s]].push(s);
  return IX = {bySt, st: S.names.map(n => norm(n.raw)), pl: S.places.map(p => norm(p[0])), sn: S.T.stations.slice(0, S.T.nSub).map(s => norm(s[1].replace(/[-/]/g, ' '))), sp: S.T.stations.slice(0, S.T.nSub).map(s => s[1].split(/[-/]/).map(norm))};
}
const has = (hay, need) => { let u = 0; const used = new Set(); for (const w of need) { const i = hay.findIndex((h, k) => !used.has(k) && (h === w || (w.length > 1 && !/^\d+$/.test(w) && h.startsWith(w)))); if (i < 0) return -1; used.add(i); u += hay[i] === w ? 1 : .6; } return u / hay.length; };
function hnum(s) { const m = /^(\d+)(?:-(\d+))?/.exec(s); return m ? (m[2] !== undefined ? +m[1] * 1000 + +m[2] : +m[1]) : null; }
function find(q, near, max = 7) {
  const X = index(); let w = norm(q), boro = 0; const res = []; if (!w.length) return res;
  const bm = {MANHATTAN:1, BRONX:2, BROOKLYN:3, QUEENS:4}; w = w.filter(t => !(['NY', 'NYC', 'AT'].includes(t) || /^1[01]\d{3}$/.test(t))); const full = w; if (w.length > 1) w = w.filter(t => { if (bm[t]) { boro = bm[t]; return false; } return true; }); if (!w.length) w = full;
  const name = h => { const f = has(h, full); if (f > 0) return f + (full.every((t, i) => h[i] && h[i].startsWith(t)) ? .35 : 0); return boro ? has(h, w) * .8 : -1; };
  const nearD = (x, y) => near ? dist(x, y, near.x, near.y) : 0, push = (o, sc) => res.push({...o, sc: sc - nearD(o.x, o.y) / 40000 + (boro && o.boro === boro ? .3 : 0)});
  // street corner: "34 st & broadway"
  const cut = w.findIndex(t => t === '&' || t === 'AND'); if (cut > 0 && cut < w.length - 1) {
    const hit = p => X.st.map((h, i) => has(h, p) > .45 ? i : -1).filter(i => i >= 0), a = hit(w.slice(0, cut)), b = new Set(hit(w.slice(cut + 1)).map(i => i)), nodes = new Map();
    for (const i of a) for (const s of X.bySt[i]) { nodes.set(S.A[s], i); nodes.set(S.B[s], i); } const got = new Set();
    for (const i of b) for (const s of X.bySt[i]) for (const n of [S.A[s], S.B[s]]) { const j = nodes.get(n); if (j !== undefined && j !== i) { const k = i + '|' + j; if (!got.has(k)) { got.add(k); push({x: S.nx[n], y: S.ny[n], name: `${S.names[j].show} & ${S.names[i].show}`, sub: 'Corner, ' + BORO[S.names[i].boro], boro: S.names[i].boro, t: 'corner'}, 1.6); } } }
  }
  // address: "350 5 ave"
  if (/^\d/.test(w[0]) && w.length > 1) { const want = hnum(w[0]), rest = w.slice(1); X.st.forEach((h, i) => { if (boro && S.names[i].boro !== boro) return; const f = has(h, rest); if (f < .55) return; let bestS = null, tight = Infinity;
      for (const s of X.bySt[i]) { const H = S.hn[s]; if (!H) continue; for (const o of [0, 2]) { const lo = hnum(H[o]), hi = hnum(H[o + 1]); if (lo === null || hi === null) continue; const a = Math.min(lo, hi), b = Math.max(lo, hi); if (want >= a && want <= b && (want % 2 === lo % 2) && b - a < tight) { tight = b - a; bestS = [s, b === a ? .5 : (want - lo) / (hi - lo)]; } } }
      if (bestS) { const p = partial(bestS[0], 0, Math.max(.5, S.len[bestS[0]] * Math.min(1, Math.max(0, bestS[1])))), e = p[p.length - 1]; push({x: Math.round(e[0]), y: Math.round(e[1]), name: `${w[0]} ${S.names[i].show}`, sub: 'Address, ' + BORO[S.names[i].boro], boro: S.names[i].boro, t: 'address'}, 1.1 + f); } }); }
  const ql = q.toLowerCase();
  S.T.stations.slice(0, S.T.nSub).forEach((s, i) => { const f = Math.max(name(X.sn[i]), ...X.sp[i].map(h => name(h) * .95)); if (f > 0) push({x: s[2], y: s[3], name: s[1], sub: 'Subway: ' + S.T.lines[i].join(' '), t: 'station', id: i}, .75 + f); });
  S.places.forEach((p, i) => { const f = name(X.pl[i]); if (f > 0) push({x: p[3], y: p[4], name: pretty(p[0]), sub: BORO[p[2]] || '', boro: p[2], t: p[1] >= 20 ? 'shop' : 'place'}, .55 + f + ([3, 4, 6].includes(p[1]) ? .22 : p[1] === 2 ? -.1 : p[1] >= 20 && f < 1.2 ? -.25 : 0)); });
  const o = [], k = new Set(); res.sort((a, b) => b.sc - a.sc); for (const r of res) { const id = r.name + '|' + Math.round(r.x / 250) + '|' + Math.round(r.y / 250); if (k.has(id)) continue; k.add(id); if (r.t === 'shop') { const w = nearestStreet(r.x, r.y); r.sub = w + (r.sub ? ', ' + r.sub : ''); } o.push(r); if (o.length >= max) break; } return o;
}
const nearestStreet = (x, y) => { const s = snap(x, y); return s ? S.names[S.segName[s.seg]].show : ''; };

// ---------- street names a person can look for ----------
const twin = (a, b) => (a || '').replace(/^[EWNS] /, '') === (b || '').replace(/^[EWNS] /, '');
const PLAIN = /^(Pedestrian|Driveway|Alley|Bike|Unnamed|Connector|Ramp|.*(Ped|Overpass|Greenway)\b)/;
function spots() { if (S.spots) return S.spots; const m = new Map(); for (let v = 0; v < S.nx.length; v++) { const k = S.nx[v] * 1e8 + S.ny[v]; m.has(k) ? m.get(k).push(v) : m.set(k, [v]); } return S.spots = m; }
function namesAt(x, y) { const o = new Set(); for (const v of spots().get(x * 1e8 + y) || []) for (let e = S.deg[v]; e < S.deg[v + 1]; e++) { const s = S.adj[e], n = S.names[S.segName[s]].show; if ((S.kind[s] === 1 || S.kind[s] === 2) && n && !PLAIN.test(n)) o.add(n); } return [...o]; }
function cues(leg) {                                     // "toward X" for the first stretch, "after X" for each later turn
  const T = leg.turns, p = leg.pts; if (!T.length || p.length < 2) return; const at = []; let k = 0;
  for (const t of T) { let b = k, bd = Infinity; for (let i = k; i < p.length; i++) { const d = dist(...p[i], ...t.at); if (d < bd) { bd = d; b = i; if (!d) break; } } at.push(k = b); }
  T.forEach((t, i) => { const end = i + 1 < T.length ? at[i + 1] : p.length - 1; let run = 0; const seen = [];
    for (let j = at[i] + 1; j < end; j++) { run += dist(...p[j - 1], ...p[j]); if (run < 12) continue; const n = namesAt(...p[j]).filter(x => !twin(x, t.name) && (i + 1 >= T.length || !twin(x, T[i + 1].name))); if (n.length) seen.push(n[0]); }
    const last = i + 1 < T.length ? T[i + 1].name : namesAt(...p[end]).find(x => x !== t.name); if (i === 0) t.toward = seen[0] || (!twin(last, t.name) && !PLAIN.test(last || 'Unnamed') ? last : undefined);
    if (i + 1 < T.length && seen.length) T[i + 1].after = seen[seen.length - 1]; });
}
function corner(x, y) {                                  // the street corner nearest a point, such as a subway entrance
  let best = null, bd = 130; const C = S.CELL, ci = Math.floor(x / C), cj = Math.floor(y / C), done = new Set();
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const s of S.grid.get(S.gk(i, j)) || []) for (const v of [S.A[s], S.B[s]]) { if (done.has(v)) continue; done.add(v); const d = dist(x, y, S.nx[v], S.ny[v]); if (d >= bd) continue; const n = namesAt(S.nx[v], S.ny[v]); if (n.length > 1) { bd = d; best = n; } }
  return best ? best.slice(0, 2).join(' & ') : nearestStreet(x, y);
}
function exits(s, near) {                                // a station's exits by street corner, nearest first
  const m = new Map(); for (const d of doors(s)) { const n = corner(d.x, d.y), e = {name: n, x: d.x, y: d.y, d: dist(d.x, d.y, near.x, near.y)}; if (!m.has(n) || m.get(n).d > e.d) m.set(n, e); } return [...m.values()].sort((a, b) => a.d - b.d);
}

// ---------- following a walk ----------
// Trusts the route over raw GPS: between tall buildings the nearest street is often the wrong one.
function follower(pts) {
  const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + dist(...pts[i - 1], ...pts[i])); const L = c[c.length - 1]; let est = 0, off = 0, last = null, far = false, n = 0;
  const proj = (x, y, lo, hi) => { let b = [Infinity, lo]; for (let i = 1; i < pts.length; i++) { if (c[i] < lo || c[i - 1] > hi) continue; const dx = (pts[i][0] - pts[i - 1][0]) * KX, dy = (pts[i][1] - pts[i - 1][1]) * KY, l2 = dx * dx + dy * dy || 1; let t = ((x - pts[i - 1][0]) * KX * dx + (y - pts[i - 1][1]) * KY * dy) / l2; const s = Math.max(lo, Math.min(hi, c[i - 1] + Math.max(0, Math.min(1, t)) * Math.sqrt(l2))); const q = at(s), d = dist(x, y, q.x, q.y); if (d < b[0]) b = [d, s]; } return b; };
  const at = s => { let i = 1; while (i < c.length - 1 && c[i] < s) i++; const t = Math.max(0, Math.min(1, (s - c[i - 1]) / ((c[i] - c[i - 1]) || 1))); return {x: pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), y: pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1])}; };
  const along = q => proj(q[0], q[1], 0, L)[1];
  return {length: L, along, update(x, y, acc, sec, moving = true) {   // acc: the GPS's own error estimate in metres
    const dt = last === null ? 0 : Math.max(0, Math.min(30, sec - last)); last = sec; if (!n++) { est = proj(x, y, 0, Math.min(L, 150))[1]; off = 0; return this.now(at(est)); }
    if (moving) est = Math.min(L, est + WALK * dt); const reach = Math.max(40, 3 * acc), [d, s] = proj(x, y, Math.max(0, est - reach), Math.min(L, est + reach)); const g = 1 - Math.exp(-dt / Math.max(4, acc)); est += (s - est) * g; const k = 1 - Math.exp(-dt / 18); off += (d - off) * k; far = off > Math.max(15, 1.85 * acc); return this.now(at(est)); },
    now(q) { return {...q, along: est, left: L - est, off, lost: far}; }};
}

// ---------- planned changes ----------
function notices(legs, a, b) {                           // MTA planned-work notices that touch these rides between two times (ms)
  const o = new Set(); for (const [ln, per, text, sp] of S.notices || []) if (ln.length < 12 && per.some(p => p[0] * 1000 < b && p[1] * 1000 > a) && legs.some(l => l.also.some(x => ln.includes(x)) && (!sp.length || l.stops.some(x => sp.includes(x))))) o.add(text); return [...o].slice(0, 4);
}
function freshness(ms) {                                 // what the person should be warned about, if anything
  const d = clock(ms).date, T = S.T, o = [], nice = x => new Date(+x.slice(0, 4), +x.slice(4, 6) - 1, +x.slice(6)).toLocaleDateString('en-US', {month: 'long', day: 'numeric'});
  if (d > T.valid[1]) o.push(`The subway timetable ran out on ${nice(T.valid[1])}.`); else if (!T.planned || d > T.planned[1]) o.push(`Planned subway changes ${T.planned ? 'after ' + nice(T.planned[1]) + ' ' : ''}aren't loaded. Check station signs.`);
  if (T.busValid && d > T.busValid[1]) o.push(`The bus timetable ran out on ${nice(T.busValid[1])}. Bus times may be wrong.`); return o;
}
return {doors, load, plan, find, snap, nearestStreet, corner, exits, follower, notices, freshness, clock, dist, pretty, label, KX, KY, get data() { return S; }};
})();
if (typeof module !== 'undefined') module.exports = Nav;
