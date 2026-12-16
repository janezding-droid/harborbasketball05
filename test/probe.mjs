// node test/probe.mjs <path-to-sim> <games>: measures spacing, stalls, dead-clock play and how possessions end.
const path = process.argv[2] || "../src/sim.mjs", n = +(process.argv[3] || 4); let seed = 4411;
Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const { Game } = await import(path);
let crowd = [0, 0, 0], T = 0, worst = 0, stalls = 0, zero = 0, why = {}, acts = {}, fin = {}, arcs = [], jump = 0, n2 = 0;
for (let i = 0; i < n; i++) {
  const g = new Game(12, null, true), dead = g.dead; g.dead = function (t, w, ...a) { why[w] = (why[w] || 0) + 1; return dead.call(this, t, w, ...a); };
  let hx = 0, hy = 0, held = 0, who = null, s0 = [0, 0], seen = new Set(), px = [];
  for (let k = 0; k < 4e5 && g.phase !== "end"; k++) {
    const t0 = g.time, sc = g.score[0] + g.score[1], ph = g.phase, ft = g.left; g.step(1 / 60);
    if (t0 === 0 && ["dead", "inbound", "live"].includes(ph)) zero++;
    if (g.phase === "live" && g.front) {
      const s = g.dir(g.off), c = g.A.filter((p) => p.x * s > 8.2 && Math.abs(p.y) < 2.45).length; T++; if (c >= 5) crowd[0]++; if (c >= 6) crowd[1]++; if (c >= 7) crowd[2]++;
      const o = g.owner; if (o && o === who && Math.hypot(o.x - hx, o.y - hy) < 1.25) { held += 1 / 60; if (held > worst) worst = held; if (held > 4 && held < 4 + 1 / 59) { stalls++; if (process.argv[4]) console.log(+g.shot.toFixed(1), o.mode, o.stall.toFixed(1), o.act?.k, 'pick', !!g.pick, 'drive', g.drive.toFixed(1), 'x', (o.x * g.dir(g.off)).toFixed(1), o.y.toFixed(1), 'age', g.age.toFixed(1)); } } else { who = o; hx = o?.x; hy = o?.y; held = 0; }
    } else held = 0;
    for (const p of g.A) if (p.act && !seen.has(p.act)) { seen.add(p.act); acts[p.act.k] = (acts[p.act.k] || 0) + 1 / n; }
    if (seen.size > 400) seen = new Set(g.A.map((p) => p.act));
    if (g.fly?.kind === "shot" && g.fly !== n2) { n2 = g.fly; if (g.fly.far > 4 && !g.fly.block) { const f = g.fly, H = f.start.z + 0; arcs.push(f.tz ? 0.125 * 9.81 * f.d ** 2 + (f.start.z + 3.05) / 2 : 1.55 + (f.start.z + 3.05) / 2); } }
  }
}
for (const k in why) why[k] = +(why[k] / n).toFixed(1); for (const k in acts) acts[k] = +acts[k].toFixed(1);
console.log({ paint5: (100 * crowd[0] / T).toFixed(1) + "%", paint6: (100 * crowd[1] / T).toFixed(1) + "%", paint7: (100 * crowd[2] / T).toFixed(2) + "%", longestStall: worst.toFixed(1) + "s", stallsOver4s: (stalls / n).toFixed(1), stepsAtZeroClock: zero, apexAvg: (arcs.reduce((a, b) => a + b, 0) / arcs.length).toFixed(2) + "m" }); console.log(why); console.log(acts);
