// Checks the planner against today's data. node tests/planner.js
const fs = require('fs'), Nav = require('../app/engine.js'), r = f => fs.readFileSync(__dirname + '/../app/' + f, 'utf8');
const S = Nav.load({streets: r('streets.csv'), names: r('names.csv'), areas: r('areas.json'), places: r('places.json'), subway: r('subway.json'), bus: r('bus.json'), notices: r('notices.json')}), T = S.T;
let bad = 0, seed = 7; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; }, rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, F = q => Nav.find(q, {x: -7395000, y: 4070000}, 3);
for (const q of ["Trader Joe's", "Katz's", "Roberta's", 'Union Square', 'JFK', '350 5th ave', 'w 34 st & broadway', 'MoMA PS1', 'Bedford Av']) { const h = F(q); ok(h.length, q + ' -> ' + (h[0] ? h[0].name + ', ' + h[0].sub : 'nothing')); }
const P = S.places.filter(p => p[2] >= 1 && p[2] <= 4), day0 = Date.parse(T.planned[0].replace(/(....)(..)(..)/, '$1-$2-$3') + 'T12:00:00-05:00');
let none = 0, stop = 0, avoid = 0, slow = 0; const n = 210;
for (let i = 0; i < n; i++) { const a = P[Math.floor(rnd() * P.length)], b = P[Math.floor(rnd() * P.length)], ms = day0 + (i % 7) * 864e5 + (rnd() * 14 - 6) * 36e5, A = {x: a[3], y: a[4], name: ''}, B = {x: b[3], y: b[4], name: 'B'}, t0 = Date.now(), j = Nav.plan(A, B, ms).trips[0]; slow = Math.max(slow, Date.now() - t0);
  if (!j) { none++; continue; } for (const l of j.legs) if (l.type === 'ride' && (l.arr < l.dep || l.stops[0] !== l.from || l.stops[l.stops.length - 1] !== l.to)) stop++;
  const ride = j.legs.find(l => l.type === 'ride'); if (ride && Nav.plan(A, B, ms, ride.also).trips.some(t => t.legs.some(l => l.type === 'ride' && ride.also.includes(l.line)))) avoid++; }
ok(none <= n * .04, `${n - none} of ${n} random trips over the next 7 days have a plan`); ok(!stop, 'every ride starts, ends and runs forward in time'); ok(!avoid, "a line that isn't running is never suggested again"); console.log('     slowest plan', slow, 'ms');
ok(T.planned && T.special[T.planned[0]] === 'D' + T.planned[0], 'planned subway changes loaded ' + T.planned.join(' to ')); ok(T.busValid, 'bus timetable valid ' + (T.busValid || []).join(' to ')); for (const w of Nav.freshness(day0)) console.log('     people will see:', w);
process.exit(bad ? 1 : 0);
