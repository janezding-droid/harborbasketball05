// Harbor League: two divisions with promotion and relegation, a playoff, and a playing-time ladder for the player.
// Pure data in, data out, so it can be saved as JSON and tested without a browser.

export const ROLES = [
  { k: "dev", name: "發展聯盟", min: 0, note: "下放發展聯盟，表現好才會被叫上來" },
  { k: "deep", name: "板凳末段", min: 6, note: "垃圾時間與犯規麻煩時上場" },
  { k: "rot", name: "輪替", min: 15, note: "固定輪替，每節都有機會" },
  { k: "sixth", name: "第六人", min: 23, note: "替補第一人，關鍵時刻也在場上" },
  { k: "start", name: "先發", min: 30, note: "先發五人之一" },
  { k: "core", name: "球隊核心", min: 35, note: "戰術圍繞你，決勝時刻一定在場上" },
];

// id 0 is always the player's club
export const CLUBS = [
  { name: "臺北潮汐", en: "TIDE", r: 0, main: "#0b3550", dark: "#062338", trim: "#45f5cd" },
  { name: "高雄日曜", en: "HELIOS", r: 3, main: "#e2401f", dark: "#a82a10", trim: "#ffe6bd" },
  { name: "臺中山貓", en: "LYNX", r: -1, main: "#4a2a7a", dark: "#2e1650", trim: "#f2c94c" },
  { name: "新北霹靂", en: "THUNDER", r: 4, main: "#1f2a36", dark: "#10161d", trim: "#ffd400" },
  { name: "桃園飛行", en: "PILOTS", r: -1, main: "#1d6fd8", dark: "#0f4a99", trim: "#ffffff" },
  { name: "臺南銀狐", en: "FOXES", r: 2, main: "#8a8f98", dark: "#5c6068", trim: "#d93a2b" },
  { name: "基隆海鷗", en: "GULLS", r: 1, main: "#f2f2ee", dark: "#c9cbc6", trim: "#0f5fa8" },
  { name: "新竹風城", en: "GALE", r: 0, main: "#11806a", dark: "#0a5446", trim: "#f6f1df" },
  { name: "嘉義火車", en: "EXPRESS", r: -2, main: "#7c1d1d", dark: "#541212", trim: "#f4c27a" },
  { name: "花蓮浪人", en: "SURFERS", r: -3, main: "#16a3c9", dark: "#0c7090", trim: "#fff2b8" },
  { name: "宜蘭蘭陽", en: "ORCHIDS", r: -4, main: "#b0287c", dark: "#7a1856", trim: "#ffe4f2" },
  { name: "苗栗山城", en: "HILLS", r: -5, main: "#5a6b2e", dark: "#3b471d", trim: "#f0e6c0" },
  { name: "彰化鹿港", en: "DEER", r: -4, main: "#b7772a", dark: "#7f5019", trim: "#2b1a0b" },
  { name: "屏東黑鮪", en: "TUNA", r: -3, main: "#13182b", dark: "#090c17", trim: "#3fc1ff" },
  { name: "雲林大地", en: "EARTH", r: -6, main: "#6b4a2b", dark: "#46301b", trim: "#c7e38a" },
  { name: "臺東飛魚", en: "FLYERS", r: -5, main: "#ff8a1f", dark: "#c25f07", trim: "#123a5c" },
];
const DEV = { name: "潮汐發展隊", en: "TIDE B" }, DEVOPP = ["海港新秀", "南區聯隊", "北區菁英", "東岸新星", "中部青年", "離島聯隊"];

// small seeded random, so a saved league replays the same way
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const gauss = (R) => (R() + R() + R() + R() - 2) * 1.73;

function roundRobin(ids, legs) {
  const t = ids.length % 2 ? [...ids, -1] : [...ids], n = t.length, out = [];
  for (let leg = 0; leg < legs; leg++)
    for (let r = 0; r < n - 1; r++) {
      const games = [];
      for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; if (a >= 0 && b >= 0) games.push((r + leg) % 2 ? [b, a] : [a, b]); }
      out.push(games); t.splice(1, 0, t.pop());
    }
  return out;
}
function freshTable(L) { for (const c of L.clubs) Object.assign(c, { w: 0, l: 0, pf: 0, pa: 0, streak: 0 }); }
function schedule(L) {
  L.sched = { A: roundRobin(L.div.A, 2), B: roundRobin(L.div.B, 3) };
  L.rounds = L.sched.A.length; L.round = 0; L.phase = "regular"; L.po = null; L.log = []; freshTable(L);
}
export function newLeague(seed = Date.now() % 1e9) {
  const L = { v: 1, seed, season: 1, clubs: CLUBS.map((c, id) => ({ id, ...c })), div: { A: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], B: [10, 11, 12, 13, 14, 15] }, history: [] };
  schedule(L); return L;
}
export const divOf = (L, id) => (L.div.A.includes(id) ? "A" : "B");
export const DIVNAME = { A: "甲級", B: "乙級" };
export function table(L, d) {
  return L.div[d].map((id) => L.clubs[id]).sort((a, b) => b.w - a.w || a.l - b.l || b.pf - b.pa - (a.pf - a.pa) || a.id - b.id);
}

// one game between two clubs that nobody is watching
export function simGame(L, h, a, R) {
  const ch = L.clubs[h], ca = L.clubs[a], pace = 100 + gauss(R) * 4, m = Math.round(ch.r - ca.r + 2.2 + gauss(R) * 11);
  let hs = Math.round(pace + m / 2 + gauss(R) * 3), as = hs - m; if (hs === as) hs += R() < 0.5 ? 1 : -1;
  return [hs, as];
}
function record(L, h, a, hs, as) {
  const H = L.clubs[h], A = L.clubs[a], hw = hs > as;
  H.pf += hs; H.pa += as; A.pf += as; A.pa += hs;
  if (hw) { H.w++; A.l++; H.streak = H.streak > 0 ? H.streak + 1 : 1; A.streak = A.streak < 0 ? A.streak - 1 : -1; }
  else { A.w++; H.l++; A.streak = A.streak > 0 ? A.streak + 1 : 1; H.streak = H.streak < 0 ? H.streak - 1 : -1; }
}

// What the player's club plays next. home is the side in white on the scoreboard (team 0 in the sim is always us).
export function fixture(L) {
  if (L.phase === "regular") {
    const d = divOf(L, 0), rounds = L.sched[d], g = rounds[L.round % rounds.length]?.find((x) => x.includes(0));
    if (L.round >= rounds.length || !g) return { kind: "bye", label: "本輪輪空" };
    const opp = g[0] === 0 ? g[1] : g[0];
    return { kind: "league", opp, home: g[0] === 0, label: DIVNAME[d] + "例行賽 第 " + (L.round + 1) + " / " + L.rounds + " 輪" };
  }
  if (L.phase === "playoff") {
    const s = L.po.series.find((x) => !x.win && x.ids.includes(0));
    if (!s) return { kind: "watch", label: "季後賽進行中" };
    const opp = s.ids[0] === 0 ? s.ids[1] : s.ids[0], n = s.g.length;
    return { kind: "playoff", opp, home: s.ids[0] === 0 ? n !== 1 : n === 1, label: s.name + " 第 " + (n + 1) + " 戰（三戰兩勝） " + s.wins[0] + "–" + s.wins[1] };
  }
  if (L.phase === "promo") {
    const p = L.promo; if (!p.done && p.ids.includes(0)) return { kind: "promo", opp: p.ids[0] === 0 ? p.ids[1] : p.ids[0], home: p.ids[0] === 0, label: "升降級附加賽（一戰定生死）" };
    return { kind: "watch", label: "升降級附加賽" };
  }
  return { kind: "offseason", label: "休賽季" };
}
// a game for the development squad: weaker, younger, and the player starts
export function devFixture(L) { const R = rng(L.seed + L.season * 97 + L.round * 13); return { kind: "dev", name: DEVOPP[Math.floor(R() * DEVOPP.length)], label: "發展聯盟 · " + DEV.name }; }

// Move the league one step: our result (or null to simulate it) plus every other game of the round.
export function advance(L, mine) {
  const R = rng(L.seed + L.season * 7919 + L.round * 31 + (L.phase === "playoff" ? 500 : L.phase === "promo" ? 900 : 0) + (L.po?.series.reduce((n, s) => n + s.g.length, 0) || 0) * 3);
  const f = fixture(L);
  if (L.phase === "regular") {
    for (const d of ["A", "B"]) {
      const games = L.sched[d][L.round]; if (!games) continue;
      for (const [h, a] of games) {
        let s; if ((h === 0 || a === 0) && mine) s = h === 0 ? [mine[0], mine[1]] : [mine[1], mine[0]]; else s = simGame(L, h, a, R);
        record(L, h, a, s[0], s[1]); if (h === 0 || a === 0) L.log.push({ round: L.round + 1, opp: h === 0 ? a : h, us: h === 0 ? s[0] : s[1], them: h === 0 ? s[1] : s[0], kind: "league" });
      }
    }
    if (++L.round >= L.rounds) startPlayoff(L, R);
    return f;
  }
  if (L.phase === "playoff") {
    // every open series plays one game
    for (const s of L.po.series.filter((x) => !x.win && x.ids.every((i) => i >= 0))) {
      const n = s.g.length, h = n === 1 ? s.ids[1] : s.ids[0], a = n === 1 ? s.ids[0] : s.ids[1];
      let sc; if (s.ids.includes(0) && mine) sc = h === 0 ? [mine[0], mine[1]] : [mine[1], mine[0]]; else sc = simGame(L, h, a, R);
      const w = sc[0] > sc[1] ? h : a; s.g.push({ h, a, sc }); s.wins[s.ids.indexOf(w)]++;
      if (s.ids.includes(0)) L.log.push({ round: s.name, opp: s.ids[0] === 0 ? s.ids[1] : s.ids[0], us: h === 0 ? sc[0] : sc[1], them: h === 0 ? sc[1] : sc[0], kind: "playoff" });
      if (s.wins[0] === 2 || s.wins[1] === 2) { s.win = s.ids[s.wins[0] === 2 ? 0 : 1]; if (s.next) { const t = L.po.series[s.next[0]]; t.ids[s.next[1]] = s.win; } }
    }
    const fin = L.po.series[2]; if (fin.win !== undefined) { L.po.champ = fin.win; startPromo(L, R); }
    return f;
  }
  if (L.phase === "promo") {
    const p = L.promo; if (!p.done) { const [h, a] = p.ids; let sc = p.ids.includes(0) && mine ? (h === 0 ? [mine[0], mine[1]] : [mine[1], mine[0]]) : simGame(L, h, a, R); p.sc = sc; p.win = sc[0] > sc[1] ? h : a; p.done = true; if (p.ids.includes(0)) L.log.push({ round: "附加賽", opp: h === 0 ? a : h, us: h === 0 ? sc[0] : sc[1], them: h === 0 ? sc[1] : sc[0], kind: "promo" }); }
    L.phase = "offseason"; return f;
  }
  return f;
}
function startPlayoff(L, R) {
  const t = table(L, "A").map((c) => c.id);
  L.final = { A: t, B: table(L, "B").map((c) => c.id) };
  L.phase = "playoff";
  L.po = { seeds: t.slice(0, 4), series: [
    { name: "準決賽", ids: [t[0], t[3]], wins: [0, 0], g: [], next: [2, 0] },
    { name: "準決賽", ids: [t[1], t[2]], wins: [0, 0], g: [], next: [2, 1] },
    { name: "總冠軍賽", ids: [-1, -1], wins: [0, 0], g: [] },
  ] };
}
function startPromo(L) {
  L.phase = "promo";
  const a = L.final.A, b = L.final.B;
  L.promo = { down: a[a.length - 1], up: b[0], ids: [a[a.length - 2], b[1]], done: false };
}
// Close the season: swap divisions, let every club drift a little, then lay out the next schedule.
export function rollover(L) {
  const R = rng(L.seed + L.season * 104729), p = L.promo, A = L.div.A, B = L.div.B, swap = (x, y) => { const i = A.indexOf(x), j = B.indexOf(y); A[i] = y; B[j] = x; };
  const notes = [];
  swap(p.down, p.up); notes.push(L.clubs[p.up].name + " 升上甲級", L.clubs[p.down].name + " 降入乙級");
  if (p.win !== p.ids[0]) { swap(p.ids[0], p.ids[1]); notes.push(L.clubs[p.ids[1]].name + " 附加賽勝出升級", L.clubs[p.ids[0]].name + " 附加賽落敗降級"); }
  L.history.push({ season: L.season, champ: L.po.champ, notes, finalA: L.final.A, finalB: L.final.B });
  for (const c of L.clubs) if (c.id) { const div = A.includes(c.id) ? 0.5 : -0.8; c.r = Math.round((c.r * 0.82 + div + gauss(R) * 1.4) * 10) / 10; }
  L.season++; schedule(L); return notes;
}

// ---------------------------------------------------------------- the playing-time ladder
// form: running average of how the coach saw your games; rival: the teammate who plays your position.
export const ovr = (a) => Math.round(a.reduce((n, x) => n + x, 0) / a.length);
export function rival(c, L) { // the club's other option at your position, who also grows a little each season
  const base = 72 + (L ? L.clubs[0].r : 0) + Math.min(6, (L?.season || 1) - 1) * 0.6, j = c.slot;
  return { name: ["王柏翔", "林冠宇", "陳彥廷", "張書豪", "黃子軒"][j], ovr: Math.round(base + [1, 0, 2, 1, 3][j] + (c.rivalBoost || 0)) };
}
export function ladder(c, L, game) {
  // game: { grade 0..100, sec, pts, ast, reb, to, pm, dev }
  const role = c.role ?? 2, perf = (game.grade - 55) / 14 + (game.sec > 120 ? (game.pts + game.ast * 1.5 + game.reb - game.to * 1.5) / Math.max(4, game.sec / 60) * 0.35 - 0.25 : 0);
  c.form = Math.round(((c.form ?? 0) * 0.62 + Math.max(-2.5, Math.min(2.5, perf)) * 0.38 * (game.dev ? 0.8 : 1)) * 100) / 100;
  const gap = (ovr(c.a) - rival(c, L).ovr) / 5, score = c.form + gap * 0.7;
  const up = [0.35, 0.3, 0.45, 0.6, 0.85][role] ?? 9, down = [-9, -0.85, -0.7, -0.5, -0.35, -0.15][role];
  c.up = score > up ? (c.up || 0) + 1 : 0; c.down = score < down ? (c.down || 0) + 1 : 0;
  let msg = "", moved = 0;
  if (c.up >= 2 && role < 5) { c.role = role + 1; c.up = c.down = 0; moved = 1; msg = ["教練把你叫回一軍：「準備好了就給我上。」", "教練：「你練得不錯，開始給你固定輪替。」", "教練：「從今天起你是第六人，替補第一個就是你。」", "教練：「你進先發了，別讓我後悔。」", "教練：「這支球隊現在是你的。」"][role]; }
  else if (c.down >= 2 && role > 0) { c.role = role - 1; c.up = c.down = 0; moved = -1; msg = ["", "教練：「去發展聯盟找回手感，打好了再回來。」", "教練：「先在板凳等機會，練習時讓我看到東西。」", "教練：「先回到輪替，第六人要更穩定。」", "教練：「先回替補，你最近太掙扎了。」", "教練：「先發還是你的，但戰術要重新分配。」"][role]; }
  else msg = score > up - 0.2 && role < 5 ? "教練：「再維持這個表現，你的時間會更多。」" : score < down + 0.2 && role > 0 ? "教練：「最近不太對勁，再這樣下去要減少你的時間。」" : "教練：「照這樣打就好。」";
  c.coach = msg; return { moved, score: Math.round(score * 100) / 100, msg };
}
// a believable line for a game the player chooses to skip through
export function quickLine(c, R, dev = false) {
  const role = dev ? 4 : c.role ?? 2, m = Math.max(0, ROLES[role].min + gauss(R) * 3.5), a = c.a, k = m / 36;
  if (m < 1) return { sec: 0, pts: 0, ast: 0, reb: 0, to: 0, pm: 0, grade: 52, fga: 0, fg: 0 };
  const fga = Math.round(k * (7 + (a[0] - 60) * 0.18 + gauss(R) * 2)), fg = Math.max(0, Math.min(fga, Math.round(fga * (0.38 + (a[0] - 70) * 0.006 + gauss(R) * 0.08)))), three = Math.round(fg * 0.3 * (a[0] / 80));
  const pts = fg * 2 + three + Math.max(0, Math.round(k * (2 + gauss(R))));
  const ast = Math.max(0, Math.round(k * (2 + (a[1] - 65) * 0.12 + gauss(R)))), reb = Math.max(0, Math.round(k * (3 + c.slot * 1.4 + gauss(R)))), to = Math.max(0, Math.round(k * (1.6 + gauss(R) * 0.8)));
  return { sec: Math.round(m * 60), pts, ast, reb, to, pm: Math.round(gauss(R) * 6), fga, fg, grade: Math.max(20, Math.min(95, Math.round(55 + (pts - fga * 0.9 + ast + reb * 0.5 - to) * 1.6 + gauss(R) * 6))) };
}
export const devName = DEV.name;
