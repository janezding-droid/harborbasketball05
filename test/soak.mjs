import { Game } from "../src/sim.mjs";
for (let i = 0; i < 25; i++) {
  let g = new Game(i ? 2 : 12, null, true);
  for (let n = 0; n < 300000 && g.phase !== "end"; n++) g.step(1 / 60);
  console.log(
    g.phase,
    g.score,
    g.now | 0,
    g.q,
    ...["fga", "fta", "to", "pf"].map((k) =>
      g.P.reduce((s, p) => s + p.s[k], 0),
    ),
    g.events.slice(-3),
  );
}
