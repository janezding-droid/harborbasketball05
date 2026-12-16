import assert from "node:assert/strict";
import { Game } from "../src/sim.mjs";
let g = new Game(1),
  p = g.u;
g.give(p);
g.step(0.02);
g.action("rest");
g.dead(1, "test");
assert(!p.on);
g = new Game(1);
p = g.u;
g.give(p);
p.x = -5;
g.back = 7.999;
g.step(0.02);
assert.equal(g.note, "八秒違例");
g.give(g.P[10]);
g.shot = 0.01;
g.step(0.02);
assert.equal(g.note, "進攻超時");
g.give(p);
g.front = true;
g.step(0.02);
assert.equal(g.note, "回場");
g.give(g.P[10]);
g.fouls[0] = 4;
g.foul(p, g.P[10]);
assert.equal(g.left, 2);
g = new Game(1);
g.q = 4;
g.period();
assert.equal(g.q, 5);
let c = { slot: 2, a: [70, 70, 70, 70, 70], bench: true, build: 1 };
for (let i = 0; i < 10; i++) {
  let g = new Game(1, c, true);
  assert(!g.u.on);
  for (let n = 0; n < 100000 && g.phase !== "end"; n++) g.step(1 / 60);
  assert.equal(g.phase, "end");
  assert(g.u.s.sec > 0);
  for (let t of [0, 1]) {
    let team = g.P.filter((p) => p.t === t);
    assert.equal(
      team.reduce((n, p) => n + p.s.pts, 0),
      g.score[t],
    );
    assert.equal(
      team.reduce((n, p) => n + p.s.pm, 0),
      5 * (g.score[t] - g.score[1 - t]),
    );
    assert(team.every((p) => p.s.pts === 2 * p.s.fg + p.s.three + p.s.ft));
  }
}
console.log("PASS");
