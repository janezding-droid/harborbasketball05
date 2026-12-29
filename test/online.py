"""Two browsers, one room: host and guest over the local Firebase emulators. python3 test/online.py"""
import os, glob, json, time, subprocess, sys
from playwright.sync_api import sync_playwright
exe = (glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome') + [None])[0]
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '--bind', '127.0.0.1', '-d', 'docs'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
URL = 'http://127.0.0.1:8765/index.html?emu=1&q=0'
def click(p, id): p.evaluate('(i)=>document.getElementById(i).click()', id)
try:
  with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=exe, args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pages, errs = [], []
    for name in ['host', 'guest']:
        c = b.new_context(viewport=dict(width=800, height=450)); p = c.new_page()
        p.on('pageerror', lambda e, n=name: errs.append(n + ' PAGEERR ' + str(e)[:300]))
        p.on('console', lambda m, n=name: errs.append(n + ' ' + m.text[:300]) if m.type == 'error' else None)
        p.goto(URL); p.wait_for_function('window.__five && __five.gfx.ready && document.getElementById("online")', timeout=180000); pages.append(p)
    H, G = pages
    click(H, 'online'); H.wait_for_selector('#nick', timeout=30000); H.fill('#nick', '房主'); H.select_option('#length', '2'); click(H, 'make')
    H.wait_for_selector('#roomcode', timeout=30000); code = H.inner_text('#roomcode').strip(); print('room', code)
    click(G, 'online'); G.wait_for_selector('#nick', timeout=30000); G.fill('#nick', '客人'); G.fill('#code', code); click(G, 'join')
    G.wait_for_selector('#roomcode', timeout=30000); time.sleep(1.5)
    print('seats', H.evaluate('JSON.stringify(__five.net.seats)'))
    click(H, 'go'); time.sleep(6)
    print('guest mode', G.evaluate('__five.net.mode'), 'host mode', H.evaluate('__five.net.mode'))
    st = lambda p: json.loads(p.evaluate('JSON.stringify({now:__five.g.now, u:__five.g.u.i, on:__five.g.u.on, ph:__five.g.phase, score:__five.g.score, ux:+__five.g.P[10].x.toFixed(2), uy:+__five.g.P[10].y.toFixed(2), buf:(__five.net.buf||[]).length})'))
    print('host ', st(H)); print('guest', st(G))
    for i in range(90):
        if H.evaluate('__five.g.phase') == 'live' and H.evaluate('__five.g.P[10].on'): break
        time.sleep(1)
    print('live after', i, 's', st(H))
    # guest walks: hold W for 1.5 s with the view along +x
    G.evaluate('__five.look.yaw = Math.PI/2'); a = st(H)
    G.keyboard.down('KeyW'); time.sleep(0.8); print('mid-hold host inp', H.evaluate('JSON.stringify(__five.g.P[10].inp)'), 'guest yaw', G.evaluate('__five.look.yaw'), 'guest look.on', G.evaluate('__five.look.on')); time.sleep(0.8); G.keyboard.up('KeyW'); time.sleep(0.6); b2 = st(H)
    print('host sees guest player moved', round(b2['ux'] - a['ux'], 2), round(b2['uy'] - a['uy'], 2), 'inp', H.evaluate('JSON.stringify(__five.g.P[10].inp)'))
    G.keyboard.press('KeyE'); G.keyboard.down('Space'); time.sleep(0.5); G.keyboard.up('Space'); time.sleep(1.2)
    print('events reached host', H.evaluate('__five.net.evN'))
    G.screenshot(path='/tmp/o/online_guest.jpg', type='jpeg', quality=80); H.screenshot(path='/tmp/o/online_host.jpg', type='jpeg', quality=80)
    # play it out fast on the host and check the guest gets the final
    H.evaluate('__five.g.time = 0.05; __five.g.q = 4; __five.g.score = [12, 9]')
    for i in range(90):
        if G.evaluate('__five.state.done'): break
        time.sleep(1)
    print('host at end', H.evaluate('JSON.stringify({ph:__five.g.phase,t:__five.g.time,q:__five.g.q,st:__five.state,len:__five.g.len})'))
    print('guest after end', G.evaluate('JSON.stringify({done: __five.state.done, meta: __five.net.meta && __five.net.meta.status, score: __five.g.score})'))
    print('errors', [e for e in dict.fromkeys(errs) if 'GPU stall' not in e][:10])
finally:
    srv.terminate()
