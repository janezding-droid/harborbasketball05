// Lineups are ordered by natural position. A neighboring role has a small cost.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sets = [];
function build(start, ids) {
  if (ids.length === 5) {
    sets.push(ids);
    return;
  }
  for (let i = start; i <= 5 + ids.length; i++) build(i + 1, [...ids, i]);
}
build(0, []);
export function plan(g, t, lock) {
  const roster = g.P.filter((p) => p.t === t).sort(
    (a, b) => a.j - b.j || a.i - b.i,
  );
  const elapsed = roster.reduce((n, p) => n + p.s.sec, 0) / 5;
  const scale = g.len / 720,
    margin = Math.abs(g.score[0] - g.score[1]);
  const late = g.q > 4 || (g.q === 4 && g.time <= Math.min(300, g.len * 0.45));
  const close = late && margin <= 12,
    garbage = late && margin >= 22 && g.time < Math.min(155, g.len * 0.28);
  const eligible = roster.filter((p) => p.s.pf < 6);
  const requested = g.rest && !t && g.u.on && eligible.length > 5;
  const scores = roster.map((p) => {
    let s = p.s,
      ratio = p.e / p.cap,
      hero = p === g.u && !g.auto && late && margin <= 12 && (g.grade >= 60 || (s.pts - s.fga * 0.6 + s.ast + s.dre) / (3 + s.sec / 130) > 1.2),
      star = p.starter || hero;
    let form = clamp(
      (s.pts -
        0.95 * s.fga +
        0.65 * s.ast +
        0.45 * (s.dre + s.ore) +
        s.stl +
        s.blk -
        1.15 * s.to +
        0.12 * s.pm) /
        (3 + s.sec / 130),
      -2,
      2.6,
    );
    let budget = (star ? [34, 32, 33, 30, 29] : [16, 12, 17, 19, 18])[p.j];
    if (p === g.u && g.c && g.c.role !== undefined && !g.c.dev)
      budget = [0, 6, 15, 23, 30, 35][g.c.role] + clamp(g.c.form || 0, -1.5, 1.5) * 1.5;
    else if (p === g.u && g.c?.dev) budget = 32;
    else if (p === g.u && g.c?.bench) budget = 12 + Math.min(6, (g.c.trust || 0) * 0.12);
    let target = clamp(budget + form * 1.85, 9, 39) / 48;
    let debt = clamp(
      (elapsed * target - s.sec) / (Math.max(0.12, scale) * 24),
      -14,
      14,
    );
    let foul = late ? 0 : Math.max(0, s.pf - [0, 1, 2, 3, 4][g.q]);
    let tired = ratio < 0.22 ? 23 : ratio < 0.38 ? 8 : 0;
    let ability = (p.a.reduce((n, x) => n + x, 0) / 5 - 70) * 0.28;
    let value =
      debt * (close ? 0.08 : 1) +
      ability +
      (star ? (close ? 10 : 2) : 0) +
      form * (close ? 3 : 1.45) +
      ratio * 4 -
      tired -
      Math.min(12, foul * 6);
    if (garbage && star) value -= 13;
    if (hero && g.time <= 180 && ratio > 0.3) value += 14;
    if (p === g.u && (g.demand || (g.trusted && late)) && s.pf < 6) value += 1e4;
    if (
      !star &&
      margin > 6 &&
      g.q >= 3 &&
      g.score[t] < g.score[1 - t] &&
      p.j < 2
    )
      value += 2;
    if (p.on) value += close ? 1 : 6.4;
    if (
      !close &&
      p.stint < Math.min(60, g.len * 0.18) &&
      elapsed > 0 &&
      ratio > 0.35 &&
      foul === 0
    )
      value += p.on ? 12 : -12;
    if (!p.on && p.restUntil > elapsed) value -= 50;
    if (p === lock) value += 1e5;
    if (p.ctl) value += 1e5; // people online never get subbed off
    if (s.pf >= 6) value -= 1e6;
    if (requested && p === g.u && p !== lock) value -= 1e4;
    return value;
  });
  let best = -Infinity,
    line;
  for (let lineup of sets) {
    let v = 0;
    for (let j = 0; j < 5; j++) {
      let i = lineup[j],
        delta = Math.abs(roster[i].j - j);
      v += scores[i] - (delta === 0 ? 0 : delta === 1 ? 1.4 : 42 * delta);
    }
    if (v > best) {
      best = v;
      line = lineup;
    }
  }
  const next = line.map((i) => roster[i]);
  let out = roster.filter((p) => p.on && !next.includes(p)),
    enter = next.filter((p) => !p.on);
  for (let p of out) {
    const b = enter.shift();
    let reason =
      p.s.pf >= 6
        ? "六犯離場"
        : p === g.u && requested
          ? "自請休息"
          : p.e / p.cap < 0.38
            ? "體力恢復"
            : !late && p.s.pf >= g.q + 1
              ? "犯規保護"
              : garbage
                ? "大比分輪休"
                : "陣容調整";
    if (p === g.u && requested)
      p.restUntil = elapsed + Math.min(60, g.len * 0.22);
    g.swap(p, b, reason);
  }
}
// Largest remainders preserve the five-player court time, including overtime.
export function displaySeconds(team) {
  const seconds = team.map((p) => Math.floor(p.s.sec));
  const total = 5 * Math.round(team.reduce((n, p) => n + p.s.sec, 0) / 5);
  const ids = team
    .map((_, i) => i)
    .sort((a, b) => team[b].s.sec - seconds[b] - (team[a].s.sec - seconds[a]));
  let left = total - seconds.reduce((a, b) => a + b, 0);
  if (left < 0) ids.reverse();
  for (let i of ids)
    if (left && (left > 0 || seconds[i] > 0)) {
      seconds[i] += Math.sign(left);
      left -= Math.sign(left);
    }
  return new Map(team.map((p, i) => [p, seconds[i]]));
}
