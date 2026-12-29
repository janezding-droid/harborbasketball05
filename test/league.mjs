import { newLeague, fixture, advance, rollover, table, ladder, quickLine, rng, ROLES, divOf } from "../src/league.mjs";
const ok = (c, m) => { if (!c) { console.error("FAIL", m); process.exit(1); } };
const L = newLeague(42);
let seasons = 0, guard = 0, tideDivs = [];
while (seasons < 6 && guard++ < 2000) {
  const f = fixture(L);
  if (f.kind === "offseason") {
    const games = L.div.A.map((i) => L.clubs[i].w + L.clubs[i].l);
    ok(games.every((g) => g === 18), "A plays 18 " + games);
    ok(L.div.B.every((i) => L.clubs[i].w + L.clubs[i].l === 15), "B plays 15");
    const wins = L.clubs.reduce((n, c) => n + c.w, 0), losses = L.clubs.reduce((n, c) => n + c.l, 0); ok(wins === losses, "wins = losses");
    ok(L.po.champ !== undefined && L.div.A.includes(L.po.champ), "champion from A");
    const before = [...L.div.A]; const notes = rollover(L); ok(notes.length >= 2, "promotion notes"); ok(L.div.A.length === 10 && L.div.B.length === 6, "sizes");
    ok(before.some((i) => !L.div.A.includes(i)), "someone went down");
    tideDivs.push(divOf(L, 0)); seasons++; continue;
  }
  const mine = ["league", "playoff", "promo"].includes(f.kind) ? (Math.random() < 0.5 ? [101, 99] : [95, 104]) : null;
  advance(L, mine);
}
ok(seasons === 6, "6 seasons ran");
console.log("seasons ok, Tide divisions:", tideDivs.join(""), "log", L.log.length, "champ", L.history.map((h) => h.champ).join(","));
// ladder: steady good play climbs, steady bad play falls
const c = { a: [80, 80, 80, 80, 80], slot: 0, role: 2 }, R = rng(3);
for (let i = 0; i < 12; i++) ladder(c, L, { grade: 82, sec: 1500, pts: 22, ast: 6, reb: 5, to: 1, pm: 8 });
ok(c.role >= 4, "good play climbs to " + c.role);
for (let i = 0; i < 20; i++) ladder(c, L, { grade: 30, sec: 600, pts: 2, ast: 0, reb: 1, to: 4, pm: -9 });
ok(c.role <= 1, "bad play falls to " + c.role);
const q = quickLine({ a: [75, 75, 75, 75, 75], slot: 1, role: 4 }, R); ok(q.sec > 900 && q.pts >= 0, "quick line " + JSON.stringify(q));
console.log("PASS: league, playoffs, promotion, ladder (" + ROLES.map((r) => r.name).join(" < ") + ")");
