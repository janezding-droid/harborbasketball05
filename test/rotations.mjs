import { Game } from "../src/sim.mjs";
import { displaySeconds } from "../src/coach.mjs";
import assert from "node:assert/strict";
for (let margin of [0, 9, 15, 31]) {
  let g = new Game(12),
    u = g.u;
  g.swap(u, g.P[5]);
  g.q = 4;
  g.time = 240;
  g.score = [100 + margin, 100];
  for (let p of g.P) {
    p.s.sec = p.on ? 1620 : 1020;
    p.stint = 120;
  }
  u.s.sec = 744;
  g.P[5].s.sec = 1896;
  Object.assign(u.s, { pts: 46, fga: 32, pf: 5, pm: 29 });
  u.e = 54;
  u.cap = 72;
  g.rotate();
  assert(u.on, "Recovered star must play in Q4");
  u.s.pf = 6;
  g.rotate();
  assert(!u.on);
  for (let k = 0; k < 3; k++) {
    g.rotate();
    assert(!u.on);
  }
}
let g = new Game(12);
g.u.e = 4;
g.u.stint = 190;
g.rotate();
assert(!g.u.on);
g = new Game(12);
g.action("rest");
g.rotate();
assert(!g.u.on);
g.rotate();
assert(!g.u.on);
g = new Game(12);
g.P[0].s.pf = 6;
g.P[5].s.pf = 6;
g.rotate();
assert.equal(g.T[0].length, 5);
assert(g.T[0].every((p) => p.j !== 0));
for (let t of [0, 1]) {
  let team = g.P.filter((p) => p.t === t);
  for (let i = 0; i < 5; i++) {
    team[i].s.sec = 744.1 + i * 0.19;
    team[i + 5].s.sec = 2880 - team[i].s.sec;
  }
  assert.equal(
    [...displaySeconds(team).values()].reduce((a, b) => a + b),
    14400,
  );
}
console.log("rotation PASS");
