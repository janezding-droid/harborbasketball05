import { Game } from "./sim.mjs";
// Encode roster references, including a moving pass target, by stable player ID.
export function pack(g) {
  const { P, A, T, ...state } = g;
  return JSON.stringify(
    { version: 22, roster: P, state },
    function (key, value) {
      if (
        value &&
        typeof value === "object" &&
        Number.isInteger(value.i) &&
        P[value.i] === value &&
        this !== P
      )
        return { $player: value.i };
      return value;
    },
  );
}
export function unpack(raw) {
  const data = JSON.parse(raw);
  if (
    data.version !== 22 ||
    data.roster.length !== 20 ||
    data.roster.some((p, i) => p.i !== i)
  )
    throw Error("存檔版本不相容");
  const state = JSON.parse(JSON.stringify(data.state), (key, v) =>
    v && Number.isInteger(v.$player) ? data.roster[v.$player] : v,
  );
  let g = Object.assign(Object.create(Game.prototype), state, {
    P: data.roster,
  });
  for (const p of g.P) {
    p.face ??= 0;
    p.ph ??= 0;
    p.act ??= null;
    for (const k of ["lift", "post", "set", "stall", "ax", "ay"]) p[k] ??= 0;
    p.bumpAt ??= -9;
    p.held ??= false;
    p.mode ??= "free";
  }
  g.hype ??= 0;
  g.drive ??= 0;
  g.pick ??= null;
  g.spots ??= {};
  g.active();
  if (
    g.T.some((a) => a.length !== 5) ||
    g.u !== g.P[g.slot] ||
    !Number.isFinite(g.time)
  )
    throw Error("存檔資料不完整");
  g.skip = false;
  g.speed = 1;
  g.charging = false;
  g.input = { x: 0, y: 0 };
  return g;
}
const poseKeys = [
  "on",
  "x",
  "y",
  "vx",
  "vy",
  "jump",
  "arm",
  "hot",
  "brace",
  "releaseAt",
  "finish",
  "untilStop",
  "hitUntil",
  "crossUntil",
  "hand",
  "face",
  "ph",
  "mode",
  "lift",
  "post",
  "act",
];
const snap = (p, k) => (k === "act" ? p.act && { k: p.act.k, t: p.act.t, m: p.act.m, d: p.act.d, rel: p.act.rel, gone: p.act.gone } : p[k]);
function frame(g) {
  return {
    now: g.now,
    q: g.q,
    time: g.time,
    off: g.off,
    shot: g.shot,
    ball: { ...g.ball },
    score: [...g.score],
    net: g.net,
    phase: g.phase,
    charging: g.charging,
    input: { ...g.input },
    taken: g.taken,
    screen: g.screen,
    release: g.release,
    owner: g.owner?.i,
    ft: g.ft?.i,
    inbound: g.inbound?.i,
    flight: g.fly && [g.fly.kind, g.fly.p.i, g.fly.f],
    drop: g.drop,
    hype: g.hype,
    poses: g.P.map((p) => poseKeys.map((k) => snap(p, k))),
  };
}
export class Tape {
  constructor() {
    this.ring = [];
    this.list = [];
    this.at = -1;
    this.id = 0;
    this.pending = [];
  }
  sample(g, gap = 0.032) {
    if (g.now - this.at < gap) return;
    if (g.now - this.at > 0.6) this.ring = [];
    this.at = g.now;
    const f = frame(g);
    this.ring.push(f);
    while (this.ring.length > 4 && f.now - this.ring[0].now > 4.4) this.ring.shift();
    for (let c of this.pending) c.frames.push(f);
    this.pending = this.pending.filter((c) => g.now < c.time + 1.5 || (c.done = false));
    if (g.clip && g.clip.id !== this.id) {
      this.id = g.clip.id;
      if (g.now - g.clip.time > 0.3 || g.clip.rank < 1) return;
      const c = { ...g.clip, frames: this.ring.slice() };
      this.list.unshift(c);
      this.pending.push(c);
      // keep the best plays, not merely the latest
      if (this.list.length > 14) {
        let worst = this.list.length - 1;
        for (let i = this.list.length - 1; i > 0; i--) if (this.worth(this.list[i]) < this.worth(this.list[worst])) worst = i;
        this.list.splice(worst, 1);
      }
    }
  }
  worth(c) {
    return c.rank * 10 + (c.mine ? 14 : 0) + (c.clutch ? 8 : 0) + c.time * 0.001;
  }
  best(n = 6) {
    return this.list.filter((c) => c.frames.length > 20).sort((a, b) => this.worth(b) - this.worth(a)).slice(0, n).sort((a, b) => a.time - b.time);
  }
}
export function playback(source, frames, seconds) {
  let idx = Math.max(
    0,
    frames.findLastIndex
      ? frames.findLastIndex((f) => f.now <= seconds)
      : frames.filter((f) => f.now <= seconds).length - 1,
  );
  let a = frames[idx],
    b = frames[idx + 1] || a,
    t = Math.min(1, Math.max(0, (seconds - a.now) / (b.now - a.now || 1)));
  let g = Object.assign(Object.create(Game.prototype), a);
  g.P = source.P.map((p, i) => {
    let q = { ...p };
    poseKeys.forEach((k, j) => {
      q[k] = a.poses[i][j];
      if (["x", "y", "jump", "lift"].includes(k) && q.on === b.poses[i][0])
        q[k] += (b.poses[i][j] - q[k]) * t;
      else if (k === "face") q[k] += Math.atan2(Math.sin(b.poses[i][j] - q[k]), Math.cos(b.poses[i][j] - q[k])) * t;
      else if (k === "ph") q[k] = (q[k] + (((b.poses[i][j] - q[k]) % 1) + 1) % 1 * t) % 1;
      else if (k === "act" && q.act && b.poses[i][j]?.k === q.act.k) q.act = { ...q.act, t: q.act.t + Math.max(0, b.poses[i][j].t - q.act.t) * t };
    });
    return q;
  });
  g.ball = { ...a.ball };
  for (let k of ["x", "y", "z"]) g.ball[k] += (b.ball[k] - a.ball[k]) * t;
  g.replaying = true;
  g.now = seconds;
  g.u = g.P[source.slot];
  g.active();
  for (let k of ["owner", "ft", "inbound"]) g[k] = g.P[a[k]];
  if (a.flight)
    g.fly = { kind: a.flight[0], p: g.P[a.flight[1]], f: a.flight[2] };
  return g;
}
