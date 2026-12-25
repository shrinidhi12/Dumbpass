"""Drives the prototype in a real browser: planning, the Oops button, GPS following, old-timetable warnings.
pip install playwright; needs Chrome.  python3 tests/screens.py [app folder] [picture folder]"""
import threading,http.server,functools,sys,os,shutil
from playwright.sync_api import sync_playwright
app=sys.argv[1] if len(sys.argv)>1 else 'app';pics=sys.argv[2] if len(sys.argv)>2 else None
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=app));threading.Thread(target=srv.serve_forever,daemon=True).start();U=f'http://127.0.0.1:{srv.server_port}/'
chrome=shutil.which('google-chrome') or shutil.which('chromium');n=0;bad=[]
def ok(c,what):
    print('ok  ' if c else 'FAIL',what);c or bad.append(what)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=chrome,args=['--no-sandbox'])
    def page(when,**k):
        c=b.new_context(viewport={'width':390,'height':780},device_scale_factor=2,has_touch=True,**k);g=c.new_page();g.er=[];g.ext=[];g.on('pageerror',lambda e:g.er.append(str(e)));g.on('request',lambda r:g.ext.append(r.url) if not r.url.startswith(U) else None)
        g.clock.install(time=when);g.goto(U);g.wait_for_function("document.querySelector('#main').textContent=='Start'",timeout=60000);return g
    def shot(g,name):
        g.clock.run_for(900)
        if pics:os.makedirs(pics,exist_ok=True);g.screenshot(path=f'{pics}/{name}.png')
    def goto(g,a,z):
        for w,q in(('from',a),('to',z)):g.fill('#'+w,q);g.clock.run_for(300);g.click('#hits button >> nth=0');g.clock.run_for(900)
    T=lambda g:g.inner_text('#band').replace('\n',' / ')
    def until(g,s,m=20):
        for _ in range(m):
            if s in T(g):return True
            if g.is_disabled('#next'):return False
            g.click('#next');g.clock.run_for(100)
        return False
    g=page('2026-12-29T14:00:00Z');goto(g,'grand army plaza','metropolitan museum of art');first=T(g);shot(g,'plan');g.click('#main');g.clock.run_for(500)
    ok(until(g,'Due'),'reaches a train step: '+T(g));dep=T(g);shot(g,'board');g.click('#oops');shot(g,'oops');g.click('#menu button >> nth=0');g.clock.run_for(900);until(g,'Due');ok(T(g)!=dep,'missed the train gives a later one: '+dep+' -> '+T(g));print('     note:',g.inner_text('#note'))
    line=T(g).split(' ')[0];g.click('#oops');g.click('#menu button >> nth=1');g.clock.run_for(900);until(g,'Due');ok(T(g).split(' ')[0]!=line,'line not running is avoided: '+T(g))
    ok(until(g,'Off at'),'riding: '+T(g));old=T(g);g.click('#oops');print('     choices:',g.inner_text('#menu').replace('\n',' | '));g.click('#menu button >> nth=0');g.clock.run_for(900);ok('Off at' not in T(g) or T(g)!=old,'missed my stop: '+T(g)+' ('+g.inner_text('#note')+')')
    g.click('#oops');g.click('#menu button:has-text("lost")');g.clock.run_for(300);ok('corner' in g.inner_text('#note'),"I'm lost asks for a corner");ok(not g.er and not g.ext,f'no errors, nothing sent elsewhere {g.er[:2]} {g.ext[:2]}')
    g=page('2026-12-29T14:00:00Z');goto(g,'14 st union sq','domino park');g.click('#main');g.clock.run_for(300);e=until(g,'Exit at');ok(e,'exit step: '+T(g))
    if e:shot(g,'exit');g.click('#oops');print('     choices:',g.inner_text('#menu').replace('\n',' | '));shot(g,'exits');g.click('#menu button >> nth=0');g.clock.run_for(900);ok('New plan from' in g.inner_text('#note'),'other exit replans: '+g.inner_text('#note')+' / '+T(g))
    ok(not g.er,'no errors '+str(g.er[:2]))
    # GPS: follow a walk correctly, then miss a turn
    g=page('2026-12-29T14:00:00Z',permissions=['geolocation'],geolocation={'longitude':-73.9836,'latitude':40.7536,'accuracy':12});g.click('#gps');g.clock.run_for(1500);g.fill('#to','350 5 ave manhattan');g.clock.run_for(300);g.click('#hits button >> nth=0');g.clock.run_for(900)
    pts=g.evaluate("(()=>{const f=q=>Nav.find(q,{x:-7398360,y:4075360},1)[0];const p=Nav.plan({x:-7398360,y:4075360,name:''},f('350 5 ave manhattan'),Date.now()).trips.find(t=>!t.rides).legs[0];return p.pts})()")
    for _ in range(3):
        if 'walk' in T(g):break
        if not g.is_disabled('#next'):g.click('#next');g.clock.run_for(600)
    g.click('#main');g.clock.run_for(300);seen=[T(g)];t=0
    import math
    KX,KY=.8434,1.1105;path=[]
    for a,z in zip(pts,pts[1:]):
        d=math.hypot((z[0]-a[0])*KX,(z[1]-a[1])*KY);k=max(1,int(d/8))
        path+=[(a[0]+(z[0]-a[0])*i/k,a[1]+(z[1]-a[1])*i/k) for i in range(k)]
    path.append(tuple(pts[-1]))
    def walk(q):
        for x,y in q:
            g.context.set_geolocation({'longitude':x/1e5,'latitude':y/1e5,'accuracy':12});g.wait_for_timeout(25);g.clock.run_for(6000)
            if T(g)!=seen[-1]:seen.append(T(g))
    walk(path);print('     walk:',' > '.join(seen));ok(any("You're here" in s for s in seen),'GPS walk advances to the destination by itself');ok(not any('Off the route' in s for s in seen),'no false alarm on the right route')
    g.click('#main');g.clock.run_for(400);g.context.set_geolocation({'longitude':path[0][0]/1e5,'latitude':path[0][1]/1e5,'accuracy':12});g.clock.run_for(500);g.click('#main');g.clock.run_for(300);seen=[T(g)];x0,y0=path[0];walk([(x0-i*7,y0+i*5) for i in range(40)]);ok(any('Off the route' in s for s in seen),'walking the wrong way is noticed');shot(g,'lost')
    if any('Off the route' in s for s in seen):g.click('#oops');g.click('#menu button:has-text("lost")');g.clock.run_for(900);ok('New plan from Near' in g.inner_text('#note'),"I'm lost replans from GPS: "+g.inner_text('#note'))
    ok(not g.er,'no errors '+str(g.er[:2]))
    g=page('2027-01-05T14:00:00Z');goto(g,'kings plaza','brooklyn museum');a=g.inner_text('#alerts');ok('ran out' in a or "aren't loaded" in a,'old timetable warning: '+a.replace('\n',' | '));shot(g,'old')
    g.set_viewport_size({'width':320,'height':700});g.clock.run_for(200);w=g.evaluate("[document.documentElement.scrollWidth,[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>321).map(e=>e.tagName+'#'+e.id).slice(0,8)]");ok(w[0]<=320,'fits a small phone '+str(w));b.close()
print('\n%d failed'%len(bad));sys.exit(bool(bad))
