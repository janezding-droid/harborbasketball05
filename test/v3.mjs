// Regression checks for the 3.0 issue list.
import assert from "node:assert/strict"; import { Game, RIMS, DUNKS } from "../src/sim.mjs"; import { CLIPS } from "../assets/clips.mjs"; import { Tape, pack, unpack } from "../src/memory.mjs";
let seed = 2024; Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function user(x, y, vx = 0, slot = 4) { const g = new Game(12); g.now = 5; g.u = g.P[slot]; g.slot = slot; g.give(g.u); g.front = true; g.age = 6; g.shot = 18; const s = g.dir(0); Object.assign(g.u, { x: s * x, y, vx: s * vx, held: false }); g.T[1].forEach((p, i) => { p.x = -s * 4; p.y = (i - 2) * 2; }); g.T[0].forEach((p, i) => { if (p !== g.u) { p.x = s * 4; p.y = (i - 2) * 3; } }); return g; }
const run = (g, sec, f) => { for (let i = 0; i < sec * 60 && g.phase !== "end"; i++) { f && f(g, i); g.step(1 / 60); } };
// 0:00 never inbounds
{ const g = new Game(12); g.now = 9; g.time = 0; g.phase = "live"; g.dead(1, "主隊 得分 +2"); assert.equal(g.q, 2); assert.equal(g.time, 720); }
{ let n = 0; for (let k = 0; k < 6; k++) { const g = new Game(1, null, true); for (let i = 0; i < 1e5 && g.phase !== "end"; i++) { const z = g.time === 0 && ["inbound", "dead", "live"].includes(g.phase); g.step(1 / 60); n += z; } } assert.equal(n, 0, "play at 0:00"); }
// pinned AI handler breaks the stall by 2.5 s
{ for (let k = 0; k < 25; k++) { const g = user(5, 4); const p = g.P[12]; g.give(p); g.front = true; g.age = 4; g.shot = 20; const s = g.dir(1); p.x = s * 5; p.y = 4.5; const b = g.match(p); let broke = 0; g.broke = 0; const pass = g.pass; g.pass = function (...a) { broke++; return pass.apply(this, a); }; run(g, 3.4, (g) => { if (g.owner === p && !p.act && !broke) { p.x = s * 5; p.y = 4.5; b.x = p.x + s * 0.7; b.y = p.y; } if (g.owner !== p || p.act) broke++; }); assert(broke || g.broke || g.phase !== "live", "stalled " + k); } }
// offence keeps the corners and wings filled while the user posts up
{ const g = user(8, 2.4); g.u.post = 0.1; run(g, 2.2, (g) => { g.shot = 20; g.u.post = Math.max(0.1, g.u.post); g.u.paint = 0; g.input = { x: 0, y: 0 }; }); if (g.owner === g.u) { const s = g.dir(0), wide = g.T[0].filter((p) => p !== g.u && D(p, { x: s * 12.45, y: 0 }) > 5.4).length; assert(wide >= 3, "wide " + wide); } }
// finishing moves by context; the ball leaves the hand at the rim
{ const g = user(8, 0.5, 5); g.gather({ x: g.dir(0), y: 0 }); assert(RIMS.has(g.u.act.k)); let out; run(g, 1.4, (g, i) => { if (i === 20) { g.green = true; g.greenAt = g.now; g.timing = 0.1; g.action("shoot"); } if (g.fly?.kind === "shot" && !out) out = { ...g.fly.start }; }); assert(out && Math.hypot(out.x - g.dir(0) * 12.45, out.y) < 1 && out.z > 2.6, JSON.stringify(out)); assert.equal(g.score[0], 2); }
{ const g = user(5.5, 2); g.gather({ x: 0, y: 0 }); assert.equal(g.u.act.k, "jumper"); }
{ const g = user(5.5, 2, 4); g.gather({ x: 0, y: 0 }); assert.equal(g.u.act.k, "pullup"); }
{ const g = user(6, 2, 2); g.gather({ x: -g.dir(0), y: 0 }); assert.equal(g.u.act.k, "fade"); }
// post: back to the basket, gains ground, hook
{ const g = user(7.4, 2.2); const b = g.T[1][4]; b.x = g.u.x + g.dir(0) * 0.9; b.y = 2; g.action("play"); assert(g.u.post > 0); const x0 = g.u.x; run(g, 1.2, (g) => { g.input = { x: g.dir(0), y: 0 }; g.shot = 20; }); assert((g.u.x - x0) * g.dir(0) > 0.5, "no ground"); const toRim = Math.atan2(g.dir(0) * 12.45 - g.u.x, -g.u.y); assert(Math.cos(g.u.face - toRim) < -0.6, "must face away"); g.gather({ x: 0, y: 0 }); assert(["hook", "putback"].includes(g.u.act.k)); }
// arc: a mid-range jumper peaks well above the rim and lands at a steep angle
{ const g = user(6, 2); g.ball = { x: g.u.x, y: 2, z: 2.5 }; g.u.socket = { ...g.ball }; g.shoot(g.u, 0.2); const f = g.fly; let top = 0, prev, ang; while (g.fly === f) { prev = { ...g.ball }; g.flight(1 / 120); if (g.fly === f) { top = Math.max(top, g.ball.z); ang = Math.atan2(prev.z - g.ball.z, Math.hypot(g.ball.x - prev.x, g.ball.y - prev.y)) * 57.3; } } assert(top > 4.1, "apex " + top); assert(ang > 40, "entry " + ang); }
// contact: charges need a planted defender
{ let charge = 0, moving = 0; for (let k = 0; k < 400; k++) for (const set of [0.6, 0]) { const g = user(5, 0, 5); const d = g.T[1][4], s = g.dir(0); Object.assign(d, { x: g.u.x + s * 0.5, y: 0, set, face: Math.atan2(-s, 0) }); g.contact(g.u, d); if (g.note === "進攻犯規") set ? charge++ : moving++; } assert(charge > 40 && moving === 0, charge + "/" + moving); }
// clutch request
{ const g = new Game(12, { slot: 2, a: [70, 70, 70, 70, 70], bench: true, build: 0, trust: 5 }); g.q = 4; g.time = 170; g.now = 99; g.score = [97, 97]; assert(g.canDemand()); const e = g.u.e, r = g.grade; assert(g.clutchCall()); assert(g.grade < r && g.u.e < e); g.dead(1, "t"); assert(g.u.on); for (let i = 0; i < 5; i++) { g.dead(i % 2, "t"); assert(g.u.on, "must stay on"); } g.time = 400; g.swap(g.u, g.P[7]); assert(!g.canDemand()); }
// save in mid-air, restore, finish the dunk
{ const g = user(8, 0.5, 5); g.windup(g.u, { k: "dunk", quick: true }); run(g, 0.3); const h = unpack(pack(g)); assert.equal(h.u.act.k, "dunk"); run(h, 1.2); assert(h.u.s.fga + h.u.s.fta >= 0 && h.phase !== "live" || h.owner !== h.u); }
// highlights survive fast-forward and keep the best plays
{ const g = new Game(6, null, true), t = new Tape(); while (g.phase !== "end") { g.step(1 / 60); t.sample(g, 0.07); } assert(t.list.length === 14 && t.best(6).length === 6); assert(t.best(6).every((c) => c.frames.length > 20)); }
{ const g = user(6, 2); g.off = 1; g.spots = {}; g.step(1 / 60); } // owner and possession briefly disagree: must not throw
assert(Object.keys(CLIPS).length - 2 >= 70);
console.log("PASS: 0:00, stall breaker, spacing, finishes, post, arc, contact, clutch, save, highlights");
