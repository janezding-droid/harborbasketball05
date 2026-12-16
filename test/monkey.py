"""Random input through whole matches (drawing stubbed). Fails on any exception or NaN."""
import os, glob, sys
from playwright.sync_api import sync_playwright
exe = (glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome') + [None])[0]
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=exe, args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); p = b.new_page(viewport=dict(width=500, height=300)); err = []
    p.on('pageerror', lambda e: err.append(str(e)[:700])); p.on('console', lambda m: err.append(m.text[:500]) if m.type == 'error' else None); p.on('dialog', lambda d: d.accept())
    p.goto('file://' + os.path.abspath('docs/index.html') + '?q=0'); p.wait_for_function('window.__five && __five.gfx.ready && document.getElementById("start")', timeout=180000)
    r = p.evaluate('''async (seed) => { const F = __five, $ = (i) => document.getElementById(i); F.stop(); F.debug.r.render = () => {}; let s = seed; const R = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296; const out = []; let clock = performance.now();
      const key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c, bubbles: true }));
      const K = ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyE", "KeyQ", "ShiftLeft", "KeyF"]; const seen = {}; let nan = 0;
      for (const mode of ["quick", "career", "career", "career", "career", "career"]) { if (mode === "career") { if (!$("go")) $("career").click(); if ($("ok")) { $("slot").value = "4"; $("ok").click(); } $("length").value = "1"; $("go").click(); } else { $("length").value = "2"; $("start").click(); }
        let reviews = 0, inReview = false, steps = 0, played = 0, dem = 0;
        while (!(F.state.done && F.state.finale === null && $("back")) && steps++ < 60000) { clock += 33; if (steps % 5 === 0) { const k = K[Math.floor(R() * K.length)]; key(k, R() < 0.6); } if (steps % 41 === 0 && F.g.u.on && F.g.owner === F.g.u) { key("Space", true); } if (!F.g.u.on && !F.state.done) { if (!$("demand").hidden && R() < 0.05) { $("demand").click(); dem++; } else if (steps % 60 === 0) $("sp" + (R() < 0.5 ? 0 : 8)).click(); } 
          const before = F.g.u.on; F.tick(clock); if (F.state.review && !inReview) reviews++; inReview = F.state.review; if (before) played++; const a = F.g.u.act?.k; if (a) seen[a] = (seen[a] || 0) + 1; if (F.g.P.some((q) => !isFinite(q.x + q.y + q.face + q.ph))) nan++; if (!isFinite(F.g.ball.x + F.g.ball.z)) nan++; if (steps % 300 === 0) await new Promise((r) => setTimeout(r)); }
        K.forEach((k) => key(k, false)); out.push({ mode, steps, score: F.g.score.join("-"), q: F.g.q, reviews, dem, films: F.tape.list.length, title: document.querySelector("#overlay h2")?.innerText, reward: F.g.reward }); $("back").click(); }
      return { out, nan, seen }; }''', int(sys.argv[1]) if len(sys.argv) > 1 else 7)
    print(r); print('errors', list(dict.fromkeys(err))[:8]); sys.exit(bool(err) or r['nan'] > 0)
