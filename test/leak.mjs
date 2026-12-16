let seed = 1651;
Math.random = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
let { Game } = await import("../src/" + process.argv[2] + ".mjs");
let n = +(process.argv[3] || 4),
  avg = {};
for (let k = 0; k < n; k++) {
  let g = new Game(12, {
      slot: 0,
      a: [72, 73, 74, 73, 67],
      bench: true,
      build: 0,
      trust: 20,
      chem: 65,
    }),
    p = g.u,
    calls = 0,
    long = 0,
    catchLong = 0,
    hold = 0,
    last = null;
  for (let i = 0; i < 200000 && g.phase !== "end"; i++) {
    if (p.on) {
      let x = g.dir(0) * 11.6 - p.x,
        y = 0.6 - p.y;
      g.input = { x, y, run: Math.hypot(x, y) > 1 };
      if (g.owner === p) {
        if (++hold === 16) {
          g.greenAt = g.now;
          g.green = g.window() > 0;
          g.timing = 0.125;
          g.action("shoot");
          hold = 0;
        }
      } else {
        hold = 0;
        if (!g.off && g.phase === "live" && i % 12 === 0) {
          g.action("pass");
          calls++;
        }
      }
      if (g.fly?.kind === "pass" && g.fly.b === p && g.fly !== last) {
        last = g.fly;
        last.tracked = Math.hypot(last.start.x - p.x, last.start.y - p.y) > 12;
        if (last.tracked) long++;
      }
      if (last && g.fly !== last) {
        if (last.tracked && g.owner === p) catchLong++;
        last = null;
      }
    }
    g.step(1 / 30);
  }
  if (g.phase !== "end") throw Error(g.phase);
  let line = {
    min: p.s.sec / 60,
    pts: p.s.pts,
    fga: p.s.fga,
    grade: g.grade,
    calls,
    long,
    catchLong,
    home: g.score[0],
    away: g.score[1],
    pace: g.P.slice(0, 10).reduce(
      (a, { s }) => a + s.fga + 0.44 * s.fta - s.ore + s.to,
      0,
    ),
  };
  console.log(JSON.stringify(line));
  for (let key in line) avg[key] = (avg[key] || 0) + line[key] / n;
}
console.log("mean", JSON.stringify(avg));
