(() => {
  const F = window.__five, $ = (i) => document.getElementById(i); let clock = performance.now();
  const go = (sec, hz = 30) => { for (let i = 0; i < sec * hz; i++) { clock += 1000 / hz; F.tick(clock); if (i % 8 === 7) { const gl = F.debug.r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } } };
  // simulate without drawing, then settle the picture with a few real frames
  const sim = (sec, f) => { const g = F.g; for (let i = 0; i < sec * 60; i++) { f && f(g, i); g.step(1 / 60); F.tape.sample(g); } };
  const draw = (n = 10, dt = 1 / 30, fx = null) => { for (let i = 0; i < n; i++) F.render(F.g, dt, false, fx, dt); };
  const start = () => { $("length").value = "5"; $("start").click(); };
  const set = (o) => { const g = F.g, s = g.dir(0); g.give(g.u); g.front = true; g.age = 6; g.shot = 17; g.u.x = s * o.x; g.u.y = o.y; g.u.vx = s * (o.vx || 0); g.u.face = Math.atan2(s * 12.45 - g.u.x, -g.u.y); g.T[0].forEach((p, i) => { if (p !== g.u) { const q = [[4.1, 0], [6.7, -5.2], [6.7, 5.2], [12.1, -6.8], [12.1, 6.8]][i]; p.x = s * q[0]; p.y = q[1]; } }); g.T[1].forEach((p, i) => { const m = g.T[0][i]; p.x = m.x + s * 1.1; p.y = m.y * 0.86; p.face = Math.atan2(m.x - p.x, m.y - p.y); }); return g; };
  window.S = {
    menu() { F.render(F.g, 0.03, true, null, 0.03); go(0.6, 10); return F.gpu(); },
    play() { start(); sim(9); draw(8); go(0.15); return JSON.stringify({ gpu: F.gpu(), phase: F.g.phase }); },
    play2() { sim(3); draw(8); return F.g.phase; },
    front() { const g = F.g, D = F.debug, p = g.A[1]; draw(2); const a = D.actors()[p.i]; a.setLod(0); D.cam.position.set(p.x + Math.sin(p.face + 0.35) * 3.1, 1.2, p.y + Math.cos(p.face + 0.35) * 3.1); D.cam.lookAt(p.x, 1.05, p.y); D.cam.updateMatrixWorld(); D.r.render(D.scene, D.cam); return p.mode; },
    close() { const g = F.g, D = F.debug, p = g.owner || g.A[2]; draw(3); const a = D.actors()[p.i]; a.setLod(0); D.cam.position.set(p.x + Math.sin(p.face + 0.5) * 2.6, 1.5, p.y + Math.cos(p.face + 0.5) * 2.6); D.cam.lookAt(p.x, 1.15, p.y); D.cam.updateMatrixWorld(); D.r.render(D.scene, D.cam); return p.mode + (p.act?.k || ""); },
    hoop() { const D = F.debug; D.cam.position.set(9.6, 2.2, 3.4); D.cam.lookAt(13, 3.1, 0); D.cam.updateMatrixWorld(); D.r.render(D.scene, D.cam); return ""; },
  };
  Object.assign(window.S, {
    playtv() { start(); F.setView("tv", true); window.PT = { inView: 0, frames: 0, want: 0, stuck: 0, s: 7, dirKey: null, until: 0, shoot: -1, i: 0 }; return "ok"; },
    playtest() { start(); F.setView("fp", true); window.PT = { inView: 0, frames: 0, want: 0, stuck: 0, s: 7, dirKey: null, until: 0, shoot: -1, i: 0 }; return "ok"; },
    progs() { const r = F.debug.r, out = []; for (let k = 0; k < 4; k++) { go(1); out.push(r.info.programs.length + "/" + r.info.memory.geometries + "/" + r.info.memory.textures); } return out.join(" "); },
    pt2() { return S.pt(); },
    pt() {
      const g = F.g, K = F.keys, P = window.PT, R = () => ((P.s = (P.s * 16807) % 2147483647) / 2147483647);
      for (let n = 0; n < 30 * 8; n++, P.i++) {
        const i = P.i, t = i / 30; if (t > P.until) { if (P.dirKey) K[P.dirKey] = false; P.dirKey = ["KeyW", "KeyW", "KeyA", "KeyD", null, "KeyW"][Math.floor(R() * 6)]; if (P.dirKey) K[P.dirKey] = true; P.until = t + 0.6 + R() * 1.4; }
        if (g.owner === g.u && P.shoot < 0 && R() < 0.02) { F.press("shoot", true); P.shoot = i; } if (P.shoot >= 0 && i - P.shoot === 16) { F.press("shoot", false); P.shoot = -1; }
        if (g.owner !== g.u && g.off === g.u.t && R() < 0.004) { F.press("pass", true); F.press("pass", false); }
        go(1 / 30);
        if (g.u.on && g.phase === "live") { P.frames++; const b = g.ball, sc = F.screenAt(b.x, Math.max(0.3, b.z), b.y); if (g.owner === g.u || (!sc.behind && sc.x > 0 && sc.x < innerWidth && sc.y > 0 && sc.y < innerHeight)) P.inView++; if (P.dirKey) { P.want++; if (Math.hypot(g.u.vx, g.u.vy) < 0.8) P.stuck++; } }
      }
      return JSON.stringify({ frames: P.frames, ballInView: (P.inView / Math.max(1, P.frames)).toFixed(2), stuck: (P.stuck / Math.max(1, P.want)).toFixed(2), score: g.score, phase: g.phase, own: g.owner === g.u });
    },
    hudshot() { const g = F.g; document.getElementById("film")?.remove(); F.look.yaw += 2.4; F.look.live = true; go(0.3); return ""; },
    hub() { localStorage.removeItem("five05"); document.getElementById("career").click(); document.getElementById("ok").click(); return document.getElementById("overlay").innerText.slice(0, 160).replace(/\n/g, " "); },
    hubsim() { for (let i = 0; i < 6; i++) document.getElementById("sim").click(), document.getElementById("ok")?.click(); return document.getElementById("overlay").innerText.slice(0, 200).replace(/\n/g, " "); },
    hubplay() { document.getElementById("length").value = "1"; document.getElementById("go").click(); go(0.5); return JSON.stringify({ away: F.g.away, on: F.g.u.on, c: F.g.c.role }); },
    tvview() { F.setView("tv", true); go(0.6); return ""; },
    fp1() { start(); F.setView("fp", true); sim(6); go(1.2); return JSON.stringify({ on: F.look.on, yaw: F.look.yaw.toFixed(2), u: F.g.u.on, ph: F.g.phase, owner: F.g.owner?.i }); },
    fp2() { const g = set({ x: 7, y: 2 }); g.T[1].forEach((p, i) => { p.x = -g.dir(0) * 3; p.y = (i - 2) * 2; }); F.look.yaw = Math.atan2(g.dir(0) * 12.45 - g.u.x, -g.u.y); F.look.pitch = -0.3; go(0.8); return g.u.mode; },
    fp3() { const g = F.g; F.look.pitch = -0.5; for (let i = 0; i < 15; i++) { g.input = { x: 0, y: 0 }; go(1 / 30); } return g.u.mode; },
    dbg() { const g = F.g, D = F.debug, a = D.actors()[g.u.i], h = new D.cam.position.constructor(); a.b.Head.getWorldPosition(h); const hips = new D.cam.position.constructor(); a.b.Hips.getWorldPosition(hips); return JSON.stringify({ u: [g.u.x, g.u.y].map((v) => v.toFixed(2)), cam: D.cam.position.toArray().map((v) => v.toFixed(2)), head: h.toArray().map((v) => v.toFixed(2)), hips: hips.toArray().map((v) => v.toFixed(2)), root: a.root.position.toArray().map((v) => v.toFixed(2)), vis: a.root.visible, lod: a.cur, n0: a.lod[0].length, near: D.cam.near, yaw: F.look.yaw.toFixed(2), face: g.u.face.toFixed(2) }); },
    dbg2() { const g = F.g, D = F.debug, a = D.actors()[g.u.i], V = D.cam.position.constructor, w = (b) => { const v = new V(); a.b[b].getWorldPosition(v); return v; }, c = D.cam.position, ball = D.scene.children.find((o) => o.isMesh && o.geometry?.type === "SphereGeometry" && o.position.y < 3) , o = {}; for (const b of ["Neck", "Hips", "RightHand", "LeftHand", "Spine2"]) { const v = w(b).sub(c); v.applyQuaternion(D.cam.quaternion.clone().invert()); o[b] = v.toArray().map((x) => x.toFixed(2)); } o.pitch = F.look.pitch; o.mode = g.u.mode; o.act = g.u.act?.k; return JSON.stringify(o); },
    side3() { const g = F.g, D = F.debug, a = D.actors()[g.u.i]; D.cam.fov = 40; D.cam.updateProjectionMatrix(); D.cam.position.set(g.u.x - Math.cos(g.u.face) * 2.6, 1.6, g.u.y + Math.sin(g.u.face) * 2.6); D.cam.lookAt(g.u.x, 0.9, g.u.y); D.cam.updateMatrixWorld(); D.r.render(D.scene, D.cam); const x = document.createElement("canvas"); x.width = 1280; x.height = 720; x.getContext("2d").drawImage(D.r.domElement, 0, 0, 1280, 720); x.id = "film"; document.body.append(x); const b = D.scene.getObjectByName ? 0 : 0; return ""; },
    fp5() { const g = F.g; F.look.pitch = -0.45; for (let i = 0; i < 25; i++) { g.input = { x: g.dir(0) * 0.7, y: 0, yaw: F.look.yaw }; go(1 / 30); } return g.u.mode + " " + Math.hypot(g.u.vx, g.u.vy).toFixed(1); },
    fp4() { const g = set({ x: 6, y: 1 }); g.T[1].forEach((p, i) => { p.x = -g.dir(0) * 3; p.y = (i - 2) * 2; }); F.look.pitch = -0.1; let k = 0; for (let i = 0; i < 40; i++) { if (i === 3) { g.charging = true; g.gather({ x: 0, y: 0 }); } if (i === 19) { g.greenAt = g.now; g.green = true; g.charging = false; g.timing = 0.1; g.action("shoot"); } go(1 / 30); } return g.u.act?.k + " " + g.phase; },
  });
  window.H = { F, go, sim, draw, set, start };
})();
(() => {
  const { F, sim, draw, set } = window.H, T0 = {};
  // film a moment: step the match, draw with a chase camera, paste frames into one sheet
  function film(steps, { cols = 5, every = 4, w = 400, h = 300, cam, before } = {}) {
    const D = F.debug, n = Math.floor(steps / every), rows = Math.ceil(n / cols), c = document.createElement("canvas"); c.width = cols * w; c.height = rows * h; const x = c.getContext("2d"); let k = 0;
    const old = document.getElementById("film"); if (old) old.remove();
    for (let i = 0; i < steps; i++) { before && before(F.g, i); F.g.step(1 / 60); if (i % 2 === 0) F.render(F.g, 1 / 30, false, null, 1 / 30); if (i % every === 0 && k < n) { const g = F.g, p = cam ? cam(g) : g.u; D.cam.fov = p.fov || 34; D.cam.updateProjectionMatrix(); D.cam.position.set(p.cx, p.cy, p.cz); D.cam.lookAt(p.x, p.y, p.z); D.cam.updateMatrixWorld(); D.r.render(D.scene, D.cam); const S = D.r.domElement, a = w / h, sw = Math.min(S.width, S.height * a); x.drawImage(S, (S.width - sw) / 2, 0, sw, S.height, (k % cols) * w, Math.floor(k / cols) * h, w, h); x.fillStyle = "#fff"; x.font = "14px monospace"; x.fillText((i / 60).toFixed(2) + " " + (g.u.act?.k || g.u.mode), (k % cols) * w + 6, Math.floor(k / cols) * h + 16); k++; } }
    c.id = "film"; c.style.cssText = "position:fixed;inset:0;z-index:99;width:100%;height:100%;object-fit:contain;background:#000"; document.body.append(c); return F.g.score + " " + F.g.phase;
  }
  const side = (d = 4.6, y = 1.5, back = 0) => (g) => ({ x: g.u.x, y: 1.3, z: g.u.y, cx: g.u.x - g.dir(0) * back, cy: y, cz: g.u.y + d, fov: 36 });
  const rim = (g) => { const s = g.dir(0); return { x: s * 11.5, y: 1.9, z: 0, cx: s * 8.4, cy: 1.5, cz: 4.7, fov: 46 }; };
  const open = (g) => g.T[1].forEach((p, i) => { p.x = -g.dir(0) * 3; p.y = (i - 2) * 2; });
  const shoot = (st, at = 32, green = true) => (g, i) => { const s = g.dir(0); g.input = { x: st[0] * s, y: st[1], run: st[2] }; if (i === 10) { g.charging = true; g.gather(g.input); } if (i === 10 + at) { g.greenAt = g.now; g.green = green; g.charging = false; g.timing = 0.1; g.action("shoot"); } };
  Object.assign(window.S, {
    jumper() { set({ x: 5.4, y: 2 }); open(F.g); return film(80, { before: shoot([0, 0]), cam: side(4.4, 1.5) }); },
    drive() { const g = set({ x: 6.5, y: 1.2, vx: 4 }); open(g); g.u.a[2] = 90; return film(110, { every: 5, cols: 6, before: shoot([1, -0.1, true], 30), cam: rim }); },
    dunkc() { const g = set({ x: 7.6, y: 0.8, vx: 5.5 }); g.u.h = 2.06; open(g); return film(100, { every: 4, cols: 6, before: shoot([1, -0.05, true], 30), cam: rim }); },
    dribble() { const g = set({ x: 3, y: 0 }); open(g); return film(80, { before: (g, i) => { g.input = { x: i < 40 ? 0 : g.dir(0), y: 0 }; g.shot = 20; }, cam: side(3.4, 1.2) }); },
    moves() { const g = set({ x: 4, y: 0 }); g.T[1][g.T[0].indexOf(g.u)].x = g.u.x + g.dir(0) * 1.3; return film(120, { every: 5, cols: 6, before: (g, i) => { g.input = { x: 0, y: i > 60 ? 1 : 0 }; g.shot = 20; if (i === 8 || i === 62) g.action("cross"); }, cam: side(3.8, 1.4) }); },
    post() { const g = set({ x: 7.4, y: 2.2 }); g.u.h = 2.13; const d = g.T[1][g.T[0].indexOf(g.u)]; d.x = g.u.x + g.dir(0) * 0.9; d.y = g.u.y * 0.8; g.action("play"); return film(140, { every: 6, cols: 6, before: (g, i) => { g.shot = 20; if (i < 70) g.input = { x: g.dir(0), y: -0.2 }; else if (i === 72) { g.input = { x: 0, y: 0 }; g.charging = true; g.gather(g.input); } else if (i === 100) { g.green = true; g.greenAt = g.now; g.charging = false; g.timing = 0.1; g.action("shoot"); } }, cam: side(4.6, 1.6, -1) }); },
    replayD() { return 0; },
    unfilm() { document.getElementById("film")?.remove(); return 0; },
  });
})();
(() => {
  const { F, go, sim, draw, set } = window.H, $ = (i) => document.getElementById(i);
  const dunkNow = () => { const g = set({ x: 7.6, y: 0.8, vx: 5.5 }); g.u.a[2] = 99; g.u.h = 2.06; g.T[1].forEach((p, i) => { p.x = -g.dir(0) * 3; p.y = (i - 2) * 2; }); return g; };
  Object.assign(window.S, {
    cinema() { const g = dunkNow(), s = g.dir(0); const realStick = g.input; for (let i = 0; i < 12; i++) go(1 / 30); g.u.x = s * 8; g.u.vx = s * 5; g.windup(g.u, { k: "tomahawk", quick: true }); let n = 0; while (!(g.clip && /灌籃/.test(g.clip.title)) && n++ < 90) go(1 / 30); go(0.3); return JSON.stringify([F.state, g.clip?.title, n]); },
    replay1() { let n = 0; while (!F.state.review && n++ < 260) go(1 / 30); go(2.1); return JSON.stringify([F.state, n]); },
    replay2() { go(2.4); return JSON.stringify(F.state); },
    clutch() { let n = 0; const g = F.g; if (g.u.on) g.swap(g.u, g.P[5]); g.q = 4; g.time = 130; g.score = [97, 97]; g.u.e = 80; draw(2); go(0.3); return JSON.stringify([g.canDemand(), n]); },
    space() { const g = F.g; sim(0.1); for (let i = 0; i < 40 * 60 && !(g.phase === "live" && g.front && g.age > 6); i++) g.step(1 / 60); draw(14); go(0.1); return JSON.stringify({ age: g.age, spots: g.spots, pos: g.T[g.off].map((p) => [(p.x * g.dir(g.off)).toFixed(1), p.y.toFixed(1), p.mode]) }); },
    final1() { const g = F.g; g.time = 0.01; g.score = [112, 108]; g.owner = g.A[0]; g.phase = "live"; go(0.2, 20); go(2.6, 12); return JSON.stringify([F.state, F.gpu()]); },
    final2() { go(3.6, 12); return JSON.stringify(F.state); },
    stats() { go(6, 5); return JSON.stringify(F.state); },
    films() { $("films").click(); return $("overlay").innerText.slice(0, 200); },
  });
})();
(() => { const { F, go, sim, draw, set } = window.H; Object.assign(window.S, { touch() { const g = set({ x: 6, y: 2 }); draw(10); go(0.4, 10); return JSON.stringify([F.state, F.gpu(), innerWidth, innerHeight]); }, box() { const g = F.g; document.getElementById("pause").click(); return ""; }, setup() { document.getElementById("setup").click(); return ""; } }); })();
(() => { const { F, go, draw } = window.H; window.S.restore = async () => { const x = F.debug.r.getContext().getExtension("WEBGL_lose_context"); x.loseContext(); await new Promise((r) => setTimeout(r, 400)); x.restoreContext(); await new Promise((r) => setTimeout(r, 800)); draw(6); go(0.2, 10); return JSON.stringify(F.gpu()); }; })();
