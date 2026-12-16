"""Headless visual check. python3 test/shots.py out_dir scene..."""
import sys, os, asyncio, json, glob
from playwright.sync_api import sync_playwright
out = sys.argv[1]; names = sys.argv[2:]; Q = os.environ.get('Q', '2'); VW, VH = map(int, os.environ.get('VP', '1280x720').split('x'))
exe = (glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome') + [None])[0]
JS = open(os.path.join(os.path.dirname(__file__), 'scenes.js')).read()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=exe, args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    c = b.new_context(viewport=dict(width=VW, height=VH), has_touch=bool(os.environ.get('TOUCH')), is_mobile=bool(os.environ.get('TOUCH'))); p = c.new_page(); err = []
    p.on('console', lambda m: err.append(m.text[:400]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text and 'swiftshader' not in m.text.lower() else None); p.on('pageerror', lambda e: err.append('PAGEERR ' + str(e)[:600]))
    p.goto('file://' + os.path.abspath('docs/index.html') + '?q=' + Q); p.wait_for_function('window.__five && __five.gfx.ready && document.getElementById("start")', timeout=180000); p.evaluate('__five.stop()'); p.evaluate(JS)
    for n in names:
        r = p.evaluate('(n)=>S[n]()', n)
        F = p.query_selector('#film')
        if F:
            import base64; d = p.evaluate('document.getElementById("film").toDataURL("image/jpeg",.86)'); open(f'{out}/{n}.jpg', 'wb').write(base64.b64decode(d.split(',')[1])); p.evaluate('document.getElementById("film").remove()'); print(n, r, flush=True); continue
        p.wait_for_timeout(900); p.screenshot(path=f'{out}/{n}.jpg', type='jpeg', quality=86); print(n, r, flush=True)
    print('errors', list(dict.fromkeys(err))[:12])
