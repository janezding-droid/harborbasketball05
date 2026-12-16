let [name = "sim", count = 6, hz = 30] = process.argv.slice(2),
  seed = 58391;
Math.random = () =>
  (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
let { Game } = await import("../src/" + name + ".mjs");
let sum = {},
  n = 0,
  minutes = Array(10).fill(0);
for (let i = 0; i < count; i++) {
  let g = new Game(12, null, true),
    multi = 0,
    swaps = 0,
    old = g.swap;
  g.swap = function (...a) {
    swaps++;
    return old.apply(this, a);
  };
  for (let k = 0; k < 6000 * hz && g.phase !== "end"; k++) {
    g.step(1 / hz);
    if (k % hz === 0 && g.T[0].some((p, j) => p.j !== j)) multi++;
  }
  if (g.phase !== "end") throw Error(g.phase);
  let scale = 2880 / (2880 + 300 * (g.q - 4));
  let v = {
    pts: 0,
    fg: 0,
    fga: 0,
    three: 0,
    ta: 0,
    fta: 0,
    ore: 0,
    stl: 0,
    to: 0,
    pf: 0,
    pgReb: 0,
    swaps: swaps / 2,
  };
  for (let p of g.P) {
    for (let k of Object.keys(p.s)) if (k in v) v[k] += p.s[k] / 2;
    if (!p.j) v.pgReb += (p.s.ore + p.s.dre) / 2;
    minutes[p.i % 10] += (p.s.sec / 120) * scale;
  }
  v.pace = v.fga + 0.44 * v.fta - v.ore + v.to;
  for (let k in v) sum[k] = (sum[k] || 0) + v[k] * scale;
  console.log(
    i,
    g.score,
    g.q,
    multi,
    g.P.slice(0, 10)
      .map((p) => Math.round(p.s.sec / 60))
      .join("/"),
  );
  n++;
}
console.log(
  JSON.stringify({
    name,
    n,
    hz,
    minutes: minutes.map((v) => +(v / n).toFixed(1)),
    fgPct: (100 * sum.fg) / sum.fga,
    tpPct: (100 * sum.three) / sum.ta,
    ...Object.fromEntries(
      Object.entries(sum).map(([k, v]) => [k, +(v / n).toFixed(2)]),
    ),
  }),
);
