import assert from "node:assert/strict";
import { Game } from "../src/sim.mjs";
import { pack, unpack, Tape, playback } from "../src/memory.mjs";
let g = new Game(12);
function round() {
  let q = unpack(pack(g));
  for (let k of ["u", "owner", "ft", "inbound", "safety", "help", "last"])
    if (g[k]) assert.equal(q[k], q.P[g[k].i], k);
  if (g.fly) {
    assert.equal(q.fly.p, q.P[g.fly.p.i]);
    if (g.fly.target === g.fly.b) assert.equal(q.fly.b, q.fly.target);
  }
  assert.deepEqual(g.score, q.score);
  assert.equal(q.time, g.time);
  assert.deepEqual(q.ball, g.ball);
  assert.equal(g.shot, q.shot);
  return q;
}
round();
g.give(g.u);
g.pass(g.u, g.P[2]);
g.step(0.01);
round().step(0.02);
g.give(g.u);
g.foul(g.P[12], g.u, 2);
round().step(0.02);
g.shoot(g.u, 0, true);
round().step(0.1);
g = new Game(12);
g.action("rest");
g.rotate();
assert(!round().u.on);
g = new Game(12);
g.give(g.P[1]);
g.front = true;
g.P[1].x = 0;
g.u.x = 12.2;
g.u.y = 0;
g.P[1].y = 0;
for (let q of g.T[1]) {
  q.x = -4;
  q.y = 5;
}
g.call = 1.5;
assert.equal(g.best(g.owner), g.u);
g.pass(g.owner, g.u);
assert(g.fly.deep);
assert.notEqual(g.fly.target, g.u);
g = round();
g.u.y = 6;
g.flight(2);
assert.equal(g.P[1].s.to, 1);
g = new Game(12);
g.give(g.P[10]);
g.P[10].x = -5;
g.front = true;
g.u.x = 10;
g.u.y = 0;
for (let k = 0; k < 55; k++) g.step(1 / 60);
assert(g.strikes);
assert(g.grade < 65);
g = new Game(12);
g.give(g.P[1]);
g.P[1].x = 0;
g.P[1].y = 0;
g.u.x = 12.2;
g.u.y = 0;
for (let p of g.T[1]) {
  p.x = -4;
  p.y = 5;
}
g.pass(g.owner, g.u);
g.flight(2);
assert.equal(g.owner, g.u);
g = new Game(12);
g.give(g.u);
g.action("cross");
assert.equal(g.u.hand, 1);
g.u.x = 11;
g.u.y = 0;
g.shoot(g.u);
assert.equal(g.u.finish, "layup");
g = new Game(12);
g.give(g.P[4]);
g.owner.x = 11.5;
g.owner.y = 0;
g.shoot(g.owner);
assert.equal(g.P[4].finish, "dunk");
let tape = new Tape();
g.fly.made = true;
g.fly.block = false;
for (let k = 0; k < 44; k++) {
  g.step(1 / 60);
  tape.sample(g);
}
let saved = pack(g),
  frames = tape.list[0].frames;
playback(g, frames, 0.22);
assert.equal(pack(g), saved);
console.log("PASS: state, passes, leak, cross, layup, dunk, replay");
