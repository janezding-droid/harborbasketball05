import { plan } from "./coach.mjs";
import { gait } from "./gait.mjs";
import { CLIPS } from "../assets/clips.mjs";
const ZERO = Object.freeze({ x: 0, y: 0 });
export const teams = [
    "臺北潮汐",
    "高雄日曜",
    "臺中山貓",
    "新北霹靂",
    "桃園飛行",
    "臺南銀狐",
  ],
  pos = ["PG", "SG", "SF", "PF", "C"];
const G = 9.81,
  HANDLES = new Set(["cross", "legs", "behind", "spin", "hesi", "stepback", "dropstep"]),
  DUNKS = new Set(["dunk", "dunk2", "tomahawk", "windmill", "putback"]),
  RIMS = new Set(["layup", "euro", "spinlay", "reverse", ...DUNKS]),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (t) => t * t * (3 - 2 * t);
export { DUNKS, RIMS, HANDLES };
const R = Math.random,
  D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  cl = (v, l, h) => Math.min(h, Math.max(l, v)),
  pt = (x, y) => ({ x, y }),
  rim = (s) => pt(s * 12.45, 0);
function lane(a, b, c) {
  let x = b.x - a.x,
    y = b.y - a.y,
    t = cl(((c.x - a.x) * x + (c.y - a.y) * y) / (x * x + y * y || 1), 0, 1);
  return D(c, pt(a.x + x * t, a.y + y * t));
}
export class Game {
  constructor(minutes, career = null, auto = false, strength = [0, 0]) {
    this.len = minutes * 60;
    this.c = career;
    this.auto = auto;
    this.slot = career?.slot || 0;
    this.P = Array.from({ length: 20 }, (_, i) => {
      let t = +(i >= 10),
        j = i % 5,
        res = i % 10 >= 5,
        me = i === this.slot;
      let a = Array.from({ length: 5 }, (_, k) =>
        cl(
          76 +
            strength[t] +
            ((i * 13 + k * 7) % 11) -
            5 -
            10 * res +
            (k === 2 ? 5 - j * 3 : k === 0 ? 3 - j * 2 : 0),
          48,
          95,
        ),
      );
      return {
        i,
        t,
        j,
        a: me && career ? career.a.slice() : a,
        h:
          [1.82, 1.9, 1.98, 2.05, 2.13][j] +
          (me && career ? career.build * 0.04 : 0),
        on:
          me && career
            ? !career.bench
            : i === this.slot + 5 && career
              ? career.bench
              : !res,
        x: (t ? 1 : -1) * (2 + j),
        y: (j - 2) * 2,
        vx: 0,
        vy: 0,
        e: 100,
        cap: 100,
        stint: 0,
        paint: 0,
        jump: 0,
        arm: 0,
        cool: 0,
        s: {
          pts: 0,
          ore: 0,
          dre: 0,
          ast: 0,
          stl: 0,
          blk: 0,
          to: 0,
          pf: 0,
          fg: 0,
          fga: 0,
          three: 0,
          ta: 0,
          ft: 0,
          fta: 0,
          sec: 0,
          pm: 0,
        },
      };
    });
    this.u = this.P[this.slot];
    for (let p of this.P) {
      p.starter = p.on;
      p.restUntil = 0;
      p.attempts = 0;
    }
    this.subs = [];
    this.active();
    this.score = [0, 0];
    this.fouls = [0, 0];
    this.timeouts = [3, 3];
    this.run = [0, 0];
    this.q = 1;
    this.time = this.len;
    this.now = 0;
    this.grade = 65;
    this.neglect = 0;
    this.strikes = 0;
    this.ignoreUntil = 0;
    this.lastPenalty = -100;
    this.clipId = 0;
    for (let p of this.P) {
      p.burst = 1;
      p.untilStop = 0;
      p.hitUntil = 0;
      p.lastSpeed = 0;
      p.sprints = 0;
      p.hand = -1;
      Object.assign(p, { face: p.t ? Math.PI / 2 : -Math.PI / 2, ph: 0, act: null, lift: 0, post: 0, held: false, set: 0, stall: 0, ax: p.x, ay: p.y, bumpAt: -9, mode: "idle" });
    }
    this.chem = career?.chem ?? 52;
    this.press = 0;
    this.cut = 0;
    this.feedback = {};
    this.lastAsk = -5;
    for (let p of this.P) {
      p.hot = 0;
      p.chain = 0;
      p.lunge = 0;
      p.reach = 0;
      p.brace = 0;
    }
    this.input = pt(0, 0);
    this.play = 0;
    this.def = 0;
    this.speed = 1;
    this.call = this.screen = this.boost = this.help = 0;
    this.note = "";
    this.until = 0;
    this.ball = { x: 0, y: 0, z: 1 };
    this.events = [];
    this.demand = false;
    this.drive = 0;
    this.pick = null;
    this.spots = {};
    this.hype = 0;
    this.dead(0, "開場發球", pt(-14.3, 1));
  }
  active() {
    this.A = this.P.filter((p) => p.on);
    this.T = [0, 1].map((t) =>
      this.A.filter((p) => p.t === t).sort((a, b) => a.j - b.j),
    );
  }
  dir(t) {
    return (t ? -1 : 1) * (this.q >= 3 ? -1 : 1);
  }
  msg(s) {
    if (/犯規|違例|超時|暫停|撞人|出界|回場|三秒/.test(s))
      this.flash("notice", s);
    this.note = s;
    this.until = this.now + 2;
    this.events.push(s);
    if (this.events.length > 30) this.events.shift();
  }
  flash(key, text, seconds = 1.7) {
    this.feedback[key] = { text, end: this.now + seconds };
  }
  mark(n, why) {
    if (why) {
      this.flash("grade", (n > 0 ? "+" : "") + Math.round(n * 10) / 10 + "　" + why);
      this.chem = cl(this.chem + n * 1.4, 0, 100);
    }
    this.grade = cl(this.grade + n, 0, Math.max(28, 100 - 4 * this.strikes));
  }
  swap(p, b, reason = "陣容調整") {
    this.subs.push({ q: this.q, time: this.time, out: p.i, into: b.i, reason });
    b.jump = b.arm = b.reach = b.lunge = b.cool = 0;
    b.socket = null;
    b.act = p.act = null;
    b.post = b.lift = 0;
    b.face = 0;
    if (b === this.u) this.demand = false;
    p.on = false;
    b.on = true;
    b.x = (b.t ? 1 : -1) * (3 + b.j);
    b.y = -7.3;
    b.vx = b.vy = 0;
    p.stint = b.stint = p.paint = b.paint = 0;
    if (p === this.u || b === this.u) {
      this.speed = 1;
      this.skip = false;
      this.flash("notice", b === this.u ? "教練派你上場" : reason, 3);
      this.rest = false;
    }
    this.active();
  }
  rotate(lock) {
    for (let t = 0; t < 2; t++) plan(this, t, lock);
  }
  reset(t, n = 24) {
    this.cut = this.press = 0;
    this.charging = false;
    this.help = null;
    this.off = t;
    this.shot = n;
    this.back = 0;
    this.front = false;
    this.last = null;
    this.age = 0;
    this.call = this.screen = 0;
    for (let p of this.A) {
      p.paint = p.post = p.stall = 0;
    }
    this.drive = 0;
    this.pick = null;
  }
  dead(t, why, spot, n = 24) {
    // The horn has gone: nothing may be inbounded at 0:00.
    if (this.time <= 0 && this.now > 0 && this.phase !== "end" && !this.turning) {
      this.msg(why);
      return this.period();
    }
    this.msg(why);
    this.reset(t, n);
    this.phase = "dead";
    this.owner = this.fly = null;
    for (let p of this.A) if (p.act && (p.act.shot || p.act.charge) && !p.act.gone) p.act = null;
    this.spot =
      spot || pt(cl(this.ball.x, -13, 13), this.ball.y > 0 ? 7.85 : -7.85);
    this.front = this.spot.x * this.dir(t) > 0;
    this.delay = 0.45;
    this.drop = this.net?.time === this.now;
    this.deadSince = this.now;
    this.taken = false;
    this.rotate();
    this.inbound = this.near(this.T[t], this.ball);
    if (
      (this.run[1 - t] >= 8 ||
        (this.T[1 - t].some((p) => p.hot > 0) && this.run[1 - t] >= 6)) &&
      this.timeouts[t]
    )
      this.timeout(t);
  }
  timeout(t) {
    if (
      !this.timeouts[t] ||
      !(this.phase === "dead" || (this.phase === "live" && this.owner?.t === t))
    )
      return;
    this.run = [0, 0];
    for (let p of this.P) {
      p.hot = p.chain = 0;
    }
    this.timeouts[t]--;
    if (this.phase === "live") this.dead(t, "暫停", null, this.shot);
    for (let p of this.P) p.e = Math.min(p.cap, p.e + 19);
    this.delay = this.auto ? 0 : 5;
    this.msg((t ? "客隊" : "主隊") + "暫停");
    this.breakTime = true;
  }
  near(L, a) {
    return L.reduce((b, p) => (D(p, a) < D(b, a) ? p : b));
  }
  give(p) {
    if (p.t !== this.off) this.reset(p.t);
    this.press = 0;
    this.cut = 0;
    this.call = 0;
    this.owner = p;
    this.fly = null;
    this.phase = "live";
    this.hold = 0;
    this.gotAt = this.now;
    p.held = true;
    p.post = p.stall = 0;
    p.ax = p.x;
    p.ay = p.y;
    for (let m of this.A) if (m !== p && (m.act?.shot || m.act?.charge) && !m.act.gone) m.act = null;
    this.breakTime = false;
  }
  turnover(why, p = this.owner) {
    if (p) {
      p.s.to++;
      if (p === this.u) this.mark(-5, "失誤 · " + why);
    }
    this.dead(1 - this.off, why);
  }
  event(name, p, rank = 1) {
    const clutch = this.q >= 4 && this.time < 120 && Math.abs(this.score[0] - this.score[1]) <= 5;
    if (clutch) rank++;
    if (rank >= 3) this.hype = Math.max(this.hype, 3.2);
    else if (rank === 2) this.hype = Math.max(this.hype, 1.8);
    this.clip = {
      rank,
      clutch,
      team: p.t,
      mine: p === this.u,
      id: ++this.clipId,
      time: this.now,
      q: this.q,
      clock: this.time,
      title: name,
      number: p.i + 1,
      by: p.i,
    };
  }
  pass(p, b) {
    this.owner = null;
    this.last = p;
    this.lastAt = this.now;
    if (p.socket && !this.auto && this.phase !== "inbound")
      this.ball = { ...p.socket };
    const l = D(p, b),
      deep = l > 10 && this.phase !== "inbound",
      dur = l / (deep ? 13.7 : 15) + 0.11;
    let target = b;
    if (deep) {
      let error =
        (l - 10) *
        (0.092 +
          (100 - p.e) * 0.0008 +
          (85 - p.a[1]) * 0.0018 +
          (this.open(p) < 1 ? 0.05 : 0));
      let lead = cl(dur * 0.52, 0, 0.9);
      target = pt(
        cl(b.x + b.vx * lead, -13.5, 13.5) + error * (R() * 2 - 1),
        cl(b.y + b.vy * lead, -7, 7) + error * (R() * 2 - 1),
      );
    }
    const tight = !deep && Math.min(...this.T[1 - p.t].map((x) => lane(p, b, x))) < 0.8;
    this.launch("pass", target, dur, { p, b, deep, l, low: tight && this.phase !== "inbound" });
    p.arm = 0.28;
    p.post = 0;
    const k = deep || this.phase === "inbound" ? "passOver" : tight ? "passBounce" : "pass";
    this.begin(p, k, { t: CLIPS[k].release - 0.05, face: Math.atan2(b.x - p.x, b.y - p.y), gone: true, slow: 0.45 });
  }
  launch(kind, target, d, extra) {
    this.fly = { kind, start: { ...this.ball }, target, d, f: 0, ...extra };
  }
  open(p) {
    return D(p, this.near(this.T[1 - p.t], p));
  }
  best(p, manual = false) {
    const q = this.inp(p);
    let val = -Infinity,
      b;
    for (let m of this.T[p.t])
      if (m !== p) {
        let gap = Math.min(...this.T[1 - p.t].map((x) => lane(p, m, x))),
          l = D(m, p);
        let v =
          Math.min(4, this.open(m)) +
          Math.min(2, gap) * 2 -
          0.31 * D(m, rim(this.dir(p.t))) -
          0.15 * l +
          (m === this.u &&
          this.call > 0 &&
          this.ignoreUntil <= this.now &&
          l < 15.5 &&
          gap > 0.8 - this.chem * 0.004 &&
          this.open(m) > 0.8
            ? 1 + this.chem * 0.079
            : 0);
        if (!manual) {
          let distance = Math.max(0, l - 9);
          v -= distance * 0.44 + Math.max(0, l - 15) * 0.49;
          if (l > 10 && gap < 0.94) v -= 4;
          if (m === this.u && this.ignoreUntil > this.now && l > 8) v -= 10;
          if (l > 12 && this.open(m) > 3.5 && gap > 1.3 && this.open(p) > 1.3)
            v += 3.8;
        }
        if (manual)
          v +=
            (q.ax !== undefined ? 9 * Math.max(-0.6, ((m.x - p.x) * q.ax + (m.y - p.y) * q.ay) / l) ** 3 : (6 * ((m.x - p.x) * q.x + (m.y - p.y) * q.y)) / l);
        if (v > val) {
          val = v;
          b = m;
        }
      }
    return b;
  }
  heat(p) {
    if (this.now - (p.lastPositive ?? this.now) > 80) p.chain = 0;
    p.lastPositive = this.now;
    if (++p.chain >= 2) {
      p.hot = 22;
      if (p === this.u) this.flash("notice", "熱手啟動 · 22 秒");
    }
  }
  window(p = this.u) {
    let       l = D(p, rim(this.dir(p.t))),
      ft = this.phase === "free";
    if (
      !ft &&
      (l > 10.5 ||
        this.open(p) < 0.98 ||
        this.T[1 - p.t].filter((x) => D(x, p) < 1.65).length > 1 ||
        p.e < 12)
    )
      return 0;
    let crowd = ft ? 0 : this.T[1 - p.t].filter((m) => D(m, p) < 1.6).length;
    return cl(
      (crowd > 1 ? 0.5 : crowd ? 0.77 : 1) *
        (ft
          ? 0.065
          : 0.014 +
            0.024 * cl(this.open(p) - 0.65, 0, 2) +
            0.0004 * (p.a[0] - 70) -
            Math.max(l - 7, 0) * 0.007) *
        (p.hot > 0 ? 1.23 : 1) *
        (0.65 + p.e * 0.0035),
      0.006,
      0.084,
    );
  }
  shoot(p, timing = 0, ft = false) {
    let hoop = rim(this.dir(p.t)),
      l = D(p, hoop),
      three = !ft && (l > 7.24 || Math.abs(p.y) > 6.7),
      b = this.near(this.T[1 - p.t], p),
      gap = D(p, b),
      contest = ft
        ? 0
        : cl(
            (2.12 - gap) / 1.66 +
              (b.jump > 0 && gap < 2 ? 0.38 : 0) +
              (b.a[4] - 73) * 0.004 +
              (b.h - p.h) * 0.32 +
              (this.T[1 - p.t].some((x) => x !== b && D(x, p) < 1.68)
                ? 0.24
                : 0),
            0,
            1,
          );
    const speed = Math.hypot(p.vx, p.vy),
      approach = (hoop.x - p.x) * p.vx - p.y * p.vy;
    const act = p.act?.shot || p.act?.charge ? p.act : null;
    const dunk = act?.shot && DUNKS.has(act.k) && !ft && l < 1.9 ? true :
      !ft &&
      l < 1.72 &&
      p.e > 37 &&
      contest < 0.57 &&
      (p.h >= 2.03 || (speed > 2.6 && approach > 0 && p.h >= 1.86)) &&
      (!act || DUNKS.has(act.k));
    p.finish = ft
      ? "shoot"
      : dunk
        ? "dunk"
        : act && !RIMS.has(act.k)
          ? "shoot"
          : l < 2.86
            ? "layup"
            : "shoot";
    let foul =
      !ft && gap < 1.2 && R() < 0.109 + (100 - b.e) * 0.001 + b.jump * 0.2;
    let prob =
      (ft ? 0.77 : l < 2 ? 0.85 : l < 5 ? 0.645 : three ? 0.492 : 0.585) +
      (p.a[0] - 75) * 0.006 -
      (100 - p.e) * 0.0016 -
      contest * (three ? 0.19 : 0.302) -
      (act?.k === "fade" ? 0.035 : act?.k === "hook" ? -0.02 : 0) +
      (dunk ? 0.095 : 0) -
      Math.max(0, contest - 0.65) * 0.22 -
      Math.max(0, l - 7.85) * 0.095 +
      timing * (timing > 0 ? 1 - contest * 0.85 : 1) +
      Math.min(8, this.run[p.t]) * 0.003;
    let block =
      !foul && contest > 0.62 && R() < 0.082 + (b.jump > 0 ? 0.27 : 0);
    let green =
      this.man(p) && !!this.green && this.greenAt === this.now;
    if (green) block = false;
    if (!ft && speed > 4.2 && l > 3) prob -= 0.09;
    if (!ft && this.press >= 2 && p.t === 1) prob -= 0.25;
    let made =
      green ||
      (!block && R() < cl(prob + (p.hot > 0 ? 0.045 : 0), 0.008, 0.97));
    if (p === this.u) {
      this.green = false;
      this.release = green ? this.now + 1 : 0;
      this.flash(
        "quality",
        (green ? "完美釋放 ✦" : this.early ? "偏早" : "偏晚") +
          "　" +
          (ft
            ? "罰球"
            : contest < 0.16
              ? "空檔"
              : contest < 0.62
                ? "輕微干擾"
                : "嚴重干擾"),
      );
    } else if (
      p.t &&
      this.u.on &&
      !this.auto &&
      this.match() === p &&
      D(p, this.u) > 3.2 &&
      l < 8 &&
      !ft &&
      this.def !== 2
    )
      this.mark(-2, "漏防對位者");
    if (!made && !ft) {
      p.chain = 0;
      if (p === this.u && contest > 0.65)
        this.chem = Math.max(0, this.chem - 4);
    }
    if (block) {
      b.s.blk++;
      this.heat(b);
      b.jump = 0.42;
      if (b === this.u) this.mark(5, "成功防守");
    }
    if (p === this.u && contest > 0.75 && !ft) this.mark(-2, "強行出手");
    if (!ft) {
      p.jump = 0.58;
      p.e = Math.max(0, p.e - (dunk ? 6 : 3));
    }
    p.arm = 0.8;
    p.releaseAt = this.now;
    p.post = 0;
    if (act) {
      act.gone = true;
      act.charge = false;
      act.t = Math.max(act.t, act.rel);
    } else {
      const k = ft ? "ft" : dunk ? "dunk" : p.finish === "layup" ? "layup" : "jumper";
      this.begin(p, k, { t: CLIPS[k].release, gone: true, shot: true, face: Math.atan2(hoop.x - p.x, -p.y), slow: 0 });
    }
    if (!ft) {
      const d = b.act ? 0 : gap;
      if (block || (d && d < 1.95 && R() < 0.75))
        this.begin(b, block ? "block" : "contest", { t: block ? CLIPS.block.release - 0.08 : 0.2, face: Math.atan2(p.x - b.x, p.y - b.y), slow: 0.3 });
    }
    this.owner = null;
    this.ball =
      p.socket && !this.auto
        ? { ...p.socket, z: Math.max(p.h * 0.86, p.socket.z) }
        : { x: p.x, y: p.y, z: act && CLIPS[act.k].at ? (CLIPS[act.k].at[1] * p.h) / 2 + (p.lift || 0) : p.h + 0.18 };
    this.phase = ft ? "freeAir" : "air";
    // Real ballistics: choose a launch angle, the flight time follows from gravity.
    const from = this.ball,
      flat = Math.hypot(hoop.x - from.x, from.y);
    let aim = hoop,
      tz = 3.05,
      via = null,
      dur;
    if (dunk) {
      dur = act ? 0.11 : 0.3;
      tz = 2.93;
    } else if (p.finish === "layup") {
      dur = 0.46 + 0.05 * Math.min(2, flat);
      if (Math.abs(from.y) > 0.22 && Math.abs(from.x) < 12.5)
        via = { x: this.dir(p.t) * 12.72, y: from.y * 0.35, z: 3.42, k: 0.58 };
    } else {
      const ang = ((act?.k === "floater" ? 60 : act?.k === "hook" ? 56 : 53.5) - Math.max(0, flat - 7) * 0.9 + (R() - 0.5) * 2.4) * (Math.PI / 180);
      dur = Math.sqrt(Math.max(0.3, (2 * (flat * Math.tan(ang) - (3.05 - from.z))) / G));
    }
    if (!made && !dunk) {
      const a = R() * 6.283,
        wide = R() < 0.05 + contest * 0.08 ? 0.5 : 0.2;
      aim = pt(hoop.x - this.dir(p.t) * Math.cos(a) * wide, Math.sin(a) * wide);
      tz = 3.1;
      if (via) via.y += (R() - 0.5) * 0.3;
    }
    if (block) {
      const k = Math.min(1, 0.55 / (gap || 1));
      aim = pt(p.x + (b.x - p.x) * k, p.y + (b.y - p.y) * k);
      tz = Math.min(3.3, from.z + 0.12);
      dur = 0.09;
      via = null;
    }
    this.launch("shot", aim, dur, {
      p,
      b,
      made,
      three,
      ft,
      foul,
      block,
      tz,
      via,
      dunk,
      far: l,
    });
  }
  points(p, n) {
    this.score[p.t] += n;
    p.s.pts += n;
    this.net = {
      time: this.now,
      side: this.dir(p.t),
      green: p === this.u && this.release > this.now - 1.6,
      dunk: p.finish === "dunk",
    };
    if (n > 1) this.heat(p);
    this.run[p.t] += n;
    this.run[1 - p.t] = 0;
    this.hype = Math.max(this.hype, n === 3 ? 1.5 : n === 2 ? 0.8 : 0);
    for (let m of this.A) m.s.pm += m.t === p.t ? n : -n;
    if (p === this.u)
      this.mark(this.now < this.ignoreUntil ? 0.5 : n * 0.8, "得分");
    if (
      this.last &&
      this.last !== p &&
      this.last.t === p.t &&
      this.now - this.lastAt < 3 &&
      n > 1
    ) {
      this.last.s.ast++;
      if (this.last === this.u) this.mark(4, "助攻");
    }
  }
  foul(b, p, n = 0) {
    b.s.pf++;
    p.hitUntil = this.now + 0.58;
    b.hitUntil = this.now + 0.39;
    if (!n) this.event("犯規", b, 0);
    this.whistle = { time: this.now, k: "foul" };
    if (!p.act || p.act.gone) this.begin(p, "recoil", { slow: 0.2 });
    this.flash("notice", "#" + (b.i + 1) + (n ? " 投籃犯規" : " 防守犯規"));
    this.fouls[b.t]++;
    if (b === this.u) this.mark(-3, "防守犯規");
    if (!n && this.fouls[b.t] >= 5) n = 2;
    if (!n) {
      this.dead(
        p.t,
        "防守犯規",
        null,
        this.front ? Math.max(14, this.shot) : 24,
      );
      return;
    }
    this.rotate(p);
    this.ft = p;
    this.left = n;
    this.free();
  }
  free() {
    this.phase = "free";
    this.owner = this.fly = null;
    this.wait = 0;
    this.msg("罰球 · 剩 " + this.left + " 球");
  }
  resolve(f) {
    let { p, b, three, ft, made, foul, block } = f,
      s = p.s,
      t = p.t;
    if (ft) {
      s.fta++;
      this.left--;
      if (made) s.ft++;
    } else if (!foul || made) {
      s.fga++;
      if (three) s.ta++;
      if (made) {
        s.fg++;
        if (three) s.three++;
      }
    }
    if (made) this.points(p, ft ? 1 : three ? 3 : 2);
    if (block) this.event("封阻", b, 3);
    else if (made && !ft)
      this.event(
        (p.finish === "dunk"
          ? "灌籃"
          : p.finish === "layup"
            ? "上籃"
            : three
              ? "三分"
              : "跳投") + (foul ? " ＋ 加罰" : ""),
        p,
        p.finish === "dunk" ? 3 : foul ? 2 : three && f.far > 8.6 ? 2 : 1,
      );
    if (!this.time && !foul && !this.left) {
      this.msg(made ? "壓哨進球！" : "時間到");
      this.tech = false;
      return this.period();
    }
    if (foul) return this.foul(b, p, made ? 1 : three ? 3 : 2);
    if (ft && this.left) return this.free();
    if (ft && this.tech) {
      this.tech = false;
      return this.dead(t, "技術罰球結束", null, 14);
    }
    if (made)
      return this.dead(
        1 - t,
        (t ? "客隊" : "主隊") + " 得分 +" + (ft ? 1 : three ? 3 : 2),
        pt(this.dir(t) * 14.4, 1.3),
      );
    if (!block) this.shot = 14;
    this.phase = "board";
    this.msg(block ? "封阻" : "籃板球");
    const long = !block && !ft && R() < (three ? 0.58 : 0.16);
    let point = long
      ? pt(this.dir(t) * (4.4 + R() * 3.2), R() * 10 - 5)
      : pt(this.dir(t) * (10.1 + R() * 1.7), R() * 5.8 - 2.9);
    // Off the rim the ball pops up, then comes down into waiting hands.
    this.launch("bounce", point, (long ? 1.08 : 0.86) + (block ? 0.05 : R() * 0.12), { p, block, tz: block ? 1.5 : 2.35 });
  }
  flight(dt) {
    let f = this.fly,
      k = Math.min(1, (f.f += dt / f.d)),
      a = f.start,
      b = f.target,
      z = f.tz ?? 1.35,
      T = f.d;
    let x = a.x + (b.x - a.x) * k,
      y = a.y + (b.y - a.y) * k,
      h = a.z + (z - a.z) * k + 0.5 * G * T * T * k * (1 - k);
    if (f.kind === "pass") {
      h = a.z + (z - a.z) * k + (f.deep ? 0.5 * G * T * T * 0.62 : 0.28) * 4 * k * (1 - k) * (f.deep ? 0.25 : 1);
      if (f.low) h = k < 0.62 ? a.z + (0.12 - a.z) * (k / 0.62) ** 1.25 : 0.12 + (1.1 - 0.12) * Math.sin((((k - 0.62) / 0.38) * Math.PI) / 2);
    } else if (f.via) {
      // off the glass, then down through the ring
      const v = f.via, q = k < v.k ? k / v.k : (k - v.k) / (1 - v.k), A = k < v.k ? a : v, B = k < v.k ? v : { x: b.x, y: b.y, z };
      x = A.x + (B.x - A.x) * q;
      y = A.y + (B.y - A.y) * q;
      h = A.z + (B.z - A.z) * q + (k < v.k ? 0.34 : 0.10) * 4 * q * (1 - q);
    }
    this.ball = { x, y, z: Math.max(0.12, h) };
    if (f.kind === "bounce") this.crash(f, (1 - k) * T);
    if (f.kind === "pass" && (1 - k) * T < 0.2 && !f.caught && !f.b.act) {
      f.caught = true;
      this.begin(f.b, "catch", { face: Math.atan2(a.x - f.b.x, a.y - f.b.y), slow: 0.8, soft: true });
    }
    if (f.kind === "pass" && k > 0.12 && k < 0.96) {
      let d = this.near(this.T[1 - this.off], this.ball);
      let timed = false;
      if (d.reach > 0 && D(d, this.ball) < 0.79 && this.ball.z < d.h + 0.22) {
        d.reach = 0;
        timed =
          D(d, this.ball) < 0.32 ||
          R() < cl(0.43 + (d.a[4] - f.p.a[1]) * 0.006, 0.25, 0.8);
      }
      if (
        timed ||
        (D(d, this.ball) < 0.62 &&
          R() < dt * (0.8 + (d.a[4] - f.p.a[1]) * 0.035))
      ) {
        d.s.stl++;
        this.event("傳球攔截", d);
        this.heat(d);
        d.lunge = 0;
        f.p.s.to++;
        if (f.p === this.u) this.mark(-4, "傳球被攔截");
        if (d === this.u) this.mark(5, "成功防守");
        this.give(d);
        this.msg("攔截");
        return;
      }
    }
    if (k < 1) return;
    this.fly = null;
    if (f.kind === "shot") this.resolve(f);
    else if (f.kind === "pass") {
      if (f.deep) {
        let miss = D(f.b, b),
          d = this.near(this.T[1 - f.p.t], b);
        if (D(d, b) < Math.min(1.4, miss + 0.22) && D(d, b) < miss) {
          f.p.s.to++;
          d.s.stl++;
          this.event("長傳攔截", d);
          this.heat(d);
          this.give(d);
          if (d === this.u) this.mark(4, "攔截");
          if (f.p === this.u) this.mark(-4, "傳球失誤");
          return;
        }
        if (miss > 1.55 || Math.abs(b.x) > 14.32 || Math.abs(b.y) > 7.62)
          return this.turnover("長傳失誤", f.p);
      }
      this.give(f.b);
      if (f.p === this.u && this.open(f.b) > 2) this.mark(1, "好球傳導");
    } else {
      let pick = this.A.map((p) => [
        p,
        D(p, b) -
          p.h * 1.42 -
          (p.jump > 0 ? 0.85 : 0) +
          R() * 0.61 +
          (p.t === this.off ? 0.33 : 0) -
          p.e * 0.002,
      ]).sort((a, b) => a[1] - b[1])[0][0];
      if (!f.block) pick.s[pick.t === this.off ? "ore" : "dre"]++;
      if (pick === this.u) this.mark(3, "保護籃板");
      this.reset(
        pick.t,
        pick.t === this.off && !f.block
          ? 14
          : pick.t === this.off
            ? this.shot
            : 24,
      );
      this.give(pick);
      const c = pick.act;
      if (c?.k === "rebound") {
        c.slow = 0.25;
      } else
        this.begin(pick, "rebound", { t: CLIPS.rebound.release - 0.06, slow: 0.25 });
    }
  }
  // Box out early, then time the jump so the hands meet the ball at its catch height.
  crash(f, left) {
    const lead = CLIPS.rebound.release - 0.02;
    if (f.jumped || left > lead) return;
    f.jumped = true;
    const L = this.A.map((p) => [p, D(p, f.target) - p.h * 0.5]).sort((a, b) => a[1] - b[1]);
    L.slice(0, 3).forEach(([p], i) => {
      if (D(p, f.target) < (i ? 1.5 : 2.4) && (!p.act || p.act.soft) && !(this.man(p) && i))
        this.begin(p, "rebound", { t: i * 0.05, slow: 0.55, face: Math.atan2(f.target.x - p.x, f.target.y - p.y) });
    });
  }
  // ------------------------------------------------------------ action layer
  begin(p, k, o = {}) {
    const c = CLIPS[k], rate = o.rate || 1;
    p.act = { k, t: 0, d: c.dur, rel: c.release ?? null, rate, slow: 1, m: p.hand === 1, ...o };
    if (!HANDLES.has(k) && !["catch", "bump"].includes(k) && !o.shot && !o.charge) p.act.m = !!o.m;
    return p.act;
  }
  // Which finish suits the spot, the speed, the stick and the defender?
  finishFor(p, stick = null) {
    const h = rim(this.dir(p.t)), s = this.dir(p.t), l = D(p, h), v = Math.hypot(p.vx, p.vy), to = ((h.x - p.x) * p.vx - p.y * p.vy) / (l || 1), b = this.near(this.T[1 - p.t], p), gap = D(p, b), big = p.h >= 2.03, away = stick && stick.l > 0.35 ? ((h.x - p.x) * stick.x - p.y * stick.y) / (l * stick.l) : 0, r = R(), me = this.man(p);
    const flush = me ? 1 : cl(0.1 + (gap - 0.9) * 0.16 + (p.h - 1.98) * 0.5 + (p.a[2] - 74) * 0.012, 0.05, 0.6);
    if (p.post > 0 && l < 6.4) {
      if (l < 1.75 && p.e > 37 && big && gap > 0.62 && R() < flush + 0.15) return "putback";
      if (away < -0.35 || (!stick && r < 0.34)) return "fade";
      return l < 5.2 ? "hook" : "fade";
    }
    if (l < 2.86 || (l < 4.5 && to > 2.5)) {
      const run = l > 1.5 || v > 2.2, air = p.e > 37 && gap > 0.7 && (big || (to > 2.4 && p.h >= 1.86));
      if (air && !run && R() < flush) return "putback";
      if (air && run && R() < flush) return gap > 2.4 && r < 0.3 ? "windmill" : r < 0.5 ? "dunk" : r < 0.78 ? "dunk2" : "tomahawk";
      const wall = gap < 1.9 && lane(p, h, b) < 0.85;
      if (!run && !me && l > 1.2 && r < 0.3) return "hook";
      if (p.x * s > 12 && Math.abs(p.y) > 0.5 && Math.abs(p.y) < 2.4) return "reverse";
      if (wall && l > 2.4 && l < 4.5) return r < 0.42 ? "euro" : r < 0.66 ? "spinlay" : r < 0.8 && l > 3 ? "floater" : "layup";
      return "layup";
    }
    if (away < -0.45) return v > 1.2 || gap < 1.6 ? "fade" : "jumper";
    if (!stick && gap < 1.05 && r < 0.45) return "fade";
    return v > 2.2 ? "pullup" : "jumper";
  }
  // Start a shot animation. The ball only leaves the hand on the clip's release frame.
  windup(p, o = {}) {
    const k = o.k || this.finishFor(p, o.stick), c = CLIPS[k], h = rim(this.dir(p.t)), s = p.h / 2, l = D(p, h), m = p.hand === 1;
    const a = this.begin(p, k, { shot: true, slow: 0, m, ...o, stick: undefined });
    const fx = h.x - p.x, fy = -p.y, u = pt(fx / (l || 1), fy / (l || 1));
    a.face = Math.atan2(fx, fy) + (k === "hook" ? Math.PI : 0);
    if (RIMS.has(k) || k === "floater") {
      // Land the hand exactly on the target: root = target - hand offset (clip space, scaled to this player's size)
      const at = c.at, lx = (m ? -1 : 1) * at[0] * s, lz = at[2] * s, dunk = DUNKS.has(k);
      const tgt = dunk ? pt(h.x - u.x * 0.04, h.y - u.y * 0.04) : k === "floater" ? pt(p.x + u.x * Math.min(1.6, l * 0.4), p.y + u.y * Math.min(1.6, l * 0.4)) : pt(h.x - u.x * 0.34, h.y - u.y * 0.34);
      a.x1 = cl(tgt.x - (u.x * lz + u.y * lx), -13.9, 13.9);
      a.y1 = tgt.y - (u.y * lz - u.x * lx);
      a.x0 = p.x;
      a.y0 = p.y;
      const need = Math.hypot(a.x1 - p.x, a.y1 - p.y) / s, rest = (t) => this.along(c, c.release) - this.along(c, t);
      let t = 0;
      const lo = Math.max(0, c.release - (dunk ? 0.72 : 0.78)) ;
      while (t < c.release - 0.42 && (rest(t) > need + 0.15 || (o.quick && t < lo))) t += 1 / 60;
      a.t = Math.max(a.t, t);
      a.t0 = a.t;
      a.side = k === "euro" ? (m ? -1 : 1) * 0.5 : 0;
      a.up = cl((dunk ? 3.2 : k === "floater" ? 0 : 2.98) - at[1] * s, 0, dunk ? 0.75 : 0.3);
    } else if (k === "fade") {
      a.x0 = p.x;
      a.y0 = p.y;
      a.x1 = p.x - u.x * 0.62;
      a.y1 = p.y - u.y * 0.62;
      a.t0 = a.t;
      a.back = true;
    }
    p.held = false;
    return a;
  }
  along(c, t) {
    const P = c.path, e = P.at(-1), L = Math.hypot(e[0], e[1]) || 1, q = cl((t / c.dur) * 12, 0, 12), i = Math.min(11, q | 0), f = q - i;
    return ((P[i][0] + (P[i + 1][0] - P[i][0]) * f) * e[0] + (P[i][1] + (P[i + 1][1] - P[i][1]) * f) * e[1]) / L;
  }
  // Advance a player's action; returns true while it owns the player's movement.
  perform(p, dt) {
    const a = p.act;
    p.lift = 0;
    if (!a) return false;
    const c = CLIPS[a.k];
    a.t += dt * a.rate;
    if (a.charge && a.t > a.rel - 0.02) a.t = a.rel - 0.02;
    if (a.shot && !a.gone) {
      if (this.owner !== p && this.phase !== "free") {
        p.act = null;
        return false;
      }
      if (a.t >= a.rel) {
        a.t = a.rel;
        this.place(p, a, c, dt);
        if (a.green !== undefined) {
          this.green = a.green;
          this.greenAt = this.now;
          this.early = a.early;
        }
        this.shoot(p, a.timing ?? (this.man(p) ? -0.16 : 0), this.phase === "free");
        return true;
      }
    }
    if (a.t >= a.d) {
      p.act = null;
      return false;
    }
    return this.place(p, a, c, dt);
  }
  place(p, a, c, dt) {
    if (a.face !== undefined) p.face += wrap(a.face - p.face) * Math.min(1, dt * 13);
    if (a.up) {
      const r = a.rel, hang = (c.hang || 0) / 30, up = ease(cl((a.t - r + 0.3) / 0.28, 0, 1)), dn = ease(cl((a.t - r - hang) / 0.34, 0, 1));
      p.lift = a.up * up * (1 - dn);
    }
    if (a.x1 === undefined) return false;
    let k, side = 0;
    if (a.back) k = ease(cl((a.t - 0.28) / 0.55, 0, 1));
    else {
      const s0 = this.along(c, a.t0), s1 = this.along(c, a.rel) - s0;
      k = (this.along(c, Math.min(a.t, a.rel)) - s0) / (Math.abs(s1) > 0.05 ? s1 : 1);
      if (Math.abs(s1) <= 0.05) k = cl((a.t - a.t0) / (a.rel - a.t0 || 1), 0, 1);
      if (a.side) side = a.side * Math.sin(cl((a.t - a.t0) / (a.rel - a.t0), 0, 1) * Math.PI) * -1;
    }
    const dx = a.x1 - a.x0, dy = a.y1 - a.y0, l = Math.hypot(dx, dy) || 1, after = a.back || DUNKS.has(a.k) ? 0 : ease(cl((a.t - a.rel) / 0.45, 0, 1)) * 0.45, s = this.dir(p.t);
    const x = a.x0 + dx * k + (dy / l) * side, y = a.y0 + dy * k - (dx / l) * side + Math.sign(a.y1 || 1) * after * 0.6;
    const nx = cl(x + s * after * 0.25, -13.95, 13.95), ny = cl(y, -7.4, 7.4);
    p.vx += ((nx - p.x) / (dt || 1) - p.vx) * 0.5;
    p.vy += ((ny - p.y) / (dt || 1) - p.vy) * 0.5;
    p.vx = cl(p.vx, -7.5, 7.5);
    p.vy = cl(p.vy, -7.5, 7.5);
    p.x = nx;
    p.y = ny;
    return true;
  }
  // Press: begin gathering so the meter and the body rise together.
  gather(stick, p = this.u) {
    if (this.phase === "free") {
      if (p === this.ft) this.begin(p, "ft", { charge: true, rate: CLIPS.ft.release / 0.53, slow: 0, m: false, face: Math.atan2(this.dir(p.t) * 12.45 - p.x, -p.y) });
      return;
    }
    if (this.owner !== p || (p.act && !p.act.soft && !HANDLES.has(p.act.k))) return;
    const st = { ...stick, l: Math.hypot(stick.x, stick.y) }, k = this.finishFor(p, st);
    if (RIMS.has(k) || k === "floater" || k === "hook") {
      const a = this.windup(p, { k, stick: st, quick: true });
      const left = a.rel - a.t;
      a.rate = cl(left / 0.56, 0.8, 1.5);
      a.wait = true;
    } else {
      const a = this.windup(p, { k, stick: st });
      a.shot = false;
      a.charge = true;
      a.rate = (a.rel - a.t) / 0.53;
      if (k === "pullup") a.slow = 0.12;
    }
  }
  canDemand() {
    const u = this.u;
    return !u.on && !this.auto && u.s.pf < 6 && u.e > 18 && (this.q > 4 || (this.q === 4 && this.time <= Math.max(60, Math.min(180, this.len * 0.5))));
  }
  clutchCall() {
    if (!this.canDemand() || this.demand) return false;
    this.demand = this.trusted = true;
    this.mark(-4);
    this.u.e = Math.max(10, this.u.e - 8);
    this.msg("主動請戰 · 下次死球上場");
    this.flash("notice", "請戰獲准　評價 −4　體力 −8", 2.6);
    // With the clock running the coach burns a timeout if one is left and we have the ball.
    if (this.phase === "dead") this.rotate();
    else if (this.phase === "live" && !this.off && this.timeouts[0] && this.time < 75) this.timeout(0);
    return true;
  }
  // Body contact: staggers, shoves and the charge / block decision.
  contact(a, b) {
    const o = this.owner;
    if (this.phase !== "live" || (a !== o && b !== o) || a.t === b.t) return;
    const d = a === o ? b : a, v = Math.hypot(o.vx, o.vy);
    if (this.now - o.bumpAt < 1.1 || o.act?.shot || v < 2.7) return;
    const nx = d.x - o.x, ny = d.y - o.y, l = Math.hypot(nx, ny) || 1, into = (o.vx * nx + o.vy * ny) / l;
    if (into < 2.5) return;
    o.bumpAt = this.now;
    const h = rim(this.dir(o.t)), square = Math.cos(wrap(d.face - Math.atan2(-nx, -ny))) > 0.45, legal = d.set > 0.34 && square && D(d, h) > 1.3, hard = into > 3.5;
    if (hard && legal && into > 3.7 && R() < 0.34) {
      // defender had both feet down first: offensive foul, and he goes down
      this.begin(d, "fall", { slow: 0, face: Math.atan2(-nx, -ny) });
      o.s.pf++;
      this.fouls[o.t]++;
      this.whistle = { time: this.now, k: "charge" };
      this.flash("notice", "#" + (o.i + 1) + " 進攻犯規 · 防守者已站定", 2.4);
      this.event("製造進攻犯規", d, 2);
      if (d === this.u) this.mark(4, "製造進攻犯規");
      return this.turnover("進攻犯規", o);
    }
    if (hard && !legal && R() < 0.05) {
      this.flash("notice", "阻擋犯規 · 防守者未站定", 2.2);
      return this.foul(d, o);
    }
    const power = o.h + o.a[2] * 0.004 - d.h - d.a[4] * 0.004;
    if (R() < 0.5 + power) {
      this.begin(d, "recoil", { slow: 0.25, face: Math.atan2(-nx, -ny) });
      d.vx += (nx / l) * 1.6;
      d.vy += (ny / l) * 1.6;
      o.vx *= 0.72;
      o.vy *= 0.72;
    } else {
      if (!o.act) this.begin(o, "bump", { slow: 0.5 });
      o.vx *= 0.4;
      o.vy *= 0.4;
      o.e = Math.max(0, o.e - 1.5);
      this.begin(d, "recoil", { slow: 0.5, rate: 1.3, face: Math.atan2(-nx, -ny) });
    }
  }
  // AI ball handler pinned for 2.5 s: something has to happen.
  unlock(p) {
    const mates = this.T[p.t].filter((m) => m !== p), weak = mates.filter((m) => this.open(m) > 1.5 && D(m, p) < 11 && Math.min(...this.T[1 - p.t].map((x) => lane(p, m, x))) > 0.62).sort((a, b) => Math.abs(b.y - p.y) + this.open(b) - Math.abs(a.y - p.y) - this.open(a));
    p.stall = 0;
    p.ax = p.x;
    p.ay = p.y;
    this.broke = (this.broke || 0) + 1;
    const r = R();
    if (weak.length && r < 0.5) return this.pass(p, weak[0]);
    if (this.front && !this.pick && r < 0.78 && this.shot > 5) {
      const big = mates.reduce((a, b) => (b.h > a.h ? b : a));
      this.pick = { i: big.i, until: this.now + 1.7, at: this.now };
      this.say(p, "擋拆");
      return;
    }
    this.handle(p, ["cross", "legs", "behind", "spin"][Math.floor(R() * 4)]);
    this.drive = 1.7;
  }
  say(p, text) {
    this.talk = { i: p.i, text, end: this.now + 1.1 };
  }
  handle(p, k) {
    const b = this.near(this.T[1 - p.t], p), h = rim(this.dir(p.t)), gap = D(p, b), fwd = Math.atan2(h.x - p.x, -p.y), m = p.hand === 1;
    if (p.post > 0) k = "dropstep";
    this.begin(p, k, { m, slow: k === "hesi" ? 0.25 : 0.9 });
    p.held = false;
    p.crossUntil = this.now + CLIPS[k].dur;
    if (k !== "hesi" && k !== "stepback") p.hand *= -1;
    p.e = Math.max(0, p.e - 2.6);
    this.cross = p.crossUntil;
    // the move carries the body: sideways, around, or back
    const side = m ? 1 : -1, v = k === "stepback" ? [0, -4.4] : k === "spin" || k === "dropstep" ? [-side * 2.6, 2.8] : k === "hesi" ? [0, 0.4] : k === "behind" ? [-side * 1.9, 1.4] : [-side * 2.5, 0.7];
    p.act.ix = Math.sin(fwd) * v[1] + Math.cos(fwd) * v[0];
    p.act.iy = Math.cos(fwd) * v[1] - Math.sin(fwd) * v[0];
    if (p.post > 0) p.post = 0;
    if (gap < 1.75 && b.act?.k !== "fall") {
      const edge = cl(0.23 + (p.a[1] - b.a[4]) * 0.009 + (k === "spin" ? 0.04 : 0) + (b.lunge > 0 ? 0.14 : 0), 0.04, 0.5), r = R();
      if (r < edge * 0.02 && !b.post) {
        this.begin(b, "crash", { slow: 0 });
        b.lunge = 1.7;
        this.event("晃倒防守者", p, 3);
        this.flash("notice", "腳踝終結！", 1.6);
      } else if (r < edge * 0.12) {
        this.begin(b, "stumble", { slow: 0.1 });
        b.lunge = 0.95;
        this.hype = Math.max(this.hype, 1.2);
      } else if (r < edge * 0.8) {
        b.lunge = 0.34;
        if (!b.act) this.begin(b, "recoil", { slow: 0.4, rate: 1.4 });
      }
    }
  }
  match(p = this.u) {
    return this.T[1 - p.t][this.T[p.t].indexOf(p)];
  }
  // Four players around the ball: both corners and both 45s stay filled, one big lurks on the weak-side dunker spot.
  space() {
    const t = this.off, s = this.dir(t), o = this.owner || (this.fly?.kind === "pass" ? this.fly.b : null);
    if (!o || o.t !== t || !o.on || !this.front) return;
    const key = o.i + (o.post > 0 ? 100 : 0) + (Math.abs(o.y) > 2.6 ? Math.sign(o.y) * 1000 : 0) + (o.x * s > 8 ? 3000 : 0);
    if (key === this.spots.key && this.now < this.spots.until) return;
    const mates = this.T[t].filter((m) => m !== o), inside = o.post > 0 || o.x * s > 7.6, sd = Math.sign(o.y) || 1, plan = t ? 0 : this.play;
    const big = mates.reduce((a, b) => (b.h > a.h ? b : a)), five = inside || plan === 2;
    const C = (q) => [12.1, q * 6.95], W = (q) => [6.7, q * 5.2], top = [4.1, 0.6 * -sd];
    let pts;
    if (five) pts = Math.abs(o.y) > 5.4 && o.x * s > 10 ? [C(-sd), W(sd), W(-sd), top] : [C(sd), C(-sd), W(-sd), Math.abs(o.y) > 1.5 && o.x * s < 7.2 ? top : [5.0, sd * 4.1]];
    else pts = [C(sd), C(-sd), Math.abs(o.y) > 2.6 ? W(-sd) : W(1), Math.abs(o.y) > 2.6 ? top : W(-1)];
    if (!five) {
      // the big takes the weak-side short corner, outside the lane
      pts = pts.filter((q) => !(q[0] === 12.1 && q[1] * sd < 0));
      this.spots = { dunk: [12.35, -sd * 3.25] };
    } else this.spots = {};
    const rest = five ? mates : mates.filter((m) => m !== big);
    if (!five) this.spots[big.i] = this.spots.dunk;
    let best = 1e9, pick;
    const go = (i, left, sum, acc) => {
      if (sum >= best) return;
      if (i === rest.length) {
        best = sum;
        pick = acc;
        return;
      }
      for (const q of left) go(i + 1, left.filter((x) => x !== q), sum + Math.hypot(rest[i].x - s * q[0], rest[i].y - q[1]) ** 1.4, [...acc, q]);
    };
    go(0, pts, 0, []);
    if (pick) rest.forEach((m, i) => (this.spots[m.i] = pick[i]));
    this.spots.key = key;
    this.spots.until = this.now + 2.2;
  }
  rotation() {
    this.space();
    let p = this.owner;
    this.help = null;
    this.safety = null;
    this.trailer = null;
    let Df = this.T[1 - this.off],
      goal = rim(this.dir(this.off));
    if (["live", "inbound"].includes(this.phase)) {
      const pivot = this.near(Df, goal);
      if (!this.front || this.age < 3.6) this.safety = pivot;
      else if (p && D(p, goal) < 6.6) {
        let big = Df.filter((x) => x !== this.match(p) && x.h > 1.96);
        if (big.length) this.safety = this.near(big, goal);
      }
    }
    if (!p || !this.front) return;
    let h = rim(this.dir(p.t)),
      m = this.match(p);
    if (
      (p.hot > 0 ||
        (p.s.pts >= 20 && p.s.fga > 0 && p.s.pts / p.s.fga > 1.24)) &&
      D(p, h) < 9.2 &&
      this.hold > 0.18
    ) {
      let options = this.T[1 - p.t].filter(
        (q) =>
          q !== m && D(q, p) < 6.6 && (D(this.match(q), h) > 2 || D(p, h) < 3),
      );
      if (options.length) {
        this.help = this.near(options, p);
        return;
      }
    }
    if (D(p, h) < 5.2 && (D(p, h) < D(m, h) + 0.18 || D(m, p) > 2.2)) {
      let candidates = this.T[1 - p.t].filter((q) => q !== m && D(q, h) < 6.6);
      if (candidates.length) this.help = this.near(candidates, h);
    }
  }
  target(p) {
    let t = this.off,
      s = this.dir(t),
      j = this.T[p.t].indexOf(p),
      o = this.owner || this.fly?.b || this.ball,
      at = p.t === t,
      h = rim(s);
    if (this.phase === "free" || this.phase === "freeAir") {
      if (p === this.ft) return pt(s * 8.2, 0);
      return pt(
        s * (j === 0 ? 5 : 13.15 - Math.ceil(j / 2) * 1.74 + (at ? -0.85 : 0)),
        (j % 2 ? 1 : -1) * (j ? 2.85 : at ? 4 : -4),
      );
    }
    if (this.phase === "dead") {
      if (p === this.inbound) return this.taken ? this.spot : this.ball;
      let a = this.spot;
      let deep = a.x * s > 6;
      return pt(
        deep
          ? s * (11 - j * 1.52 + (at ? 0 : 0.95))
          : cl(a.x + s * (3 + j * 1.55 + (at ? 0 : 1.7)), -11, 11),
        (j - 2) * 2.65,
      );
    }
    if (this.fly?.deep && this.fly.b === p) return this.fly.target;
    if (this.phase === "board" || this.phase === "air") {
      if (at) {
        let threat = this.T[1 - t].find((x) => x.x * s < -1.6);
        if (threat && p === this.match(threat))
          return pt(threat.x - s * 1.4, threat.y * 0.72);
      }
      let b = this.phase === "board" ? this.fly.target : h;
      let cost = (m) => D(m, b) - m.e * 0.004 - m.a[2] * 0.009;
      let rank = this.T[p.t].filter((m) => cost(m) < cost(p)).length;
      if (rank === 0)
        return pt(b.x + (at ? -0.24 : 0.36) * s, b.y + (at ? -0.34 : 0.34));
      if (rank === 1) return pt(b.x - 1.9 * s, b.y + (at ? -2 : 2));
      return pt(s * [4.2, 6.1, 6.1, 9.5, 9.5][j], [0, -5, 5, -6, 6][j]);
    }
    if (at) {
      let plan = t ? 0 : this.play;
      if (p !== o && this.match(p).x * s < -1.5 && this.front)
        return pt(this.match(p).x - s * 1.35, this.match(p).y * 0.68);
      if (p === o) {
        if (p.post > 0) return pt(h.x - s * 1.1, p.y * 0.4);
        let drive = this.drive > 0 || this.shot < 6 || this.age > (plan === 1 ? 8 : 15) || D(p, h) < 4;
        if (this.pick && this.now < this.pick.until && this.drive <= 0) {
          // wait for the screen, then turn the corner off it
          const q = this.P[this.pick.i];
          if (D(q, p) < 1.5 || this.now - (this.pick.at ?? 0) > 1.1) {
            this.drive = 1.8;
            this.pick.until = this.now + 0.7;
          }
          return pt(p.x, p.y);
        }
        return pt(
          s * (drive ? 12 : 5 + 0.7 * Math.sin(this.age * 0.8)),
          drive ? (this.drive > 0 ? Math.sign(p.y - this.match(p).y || 1) * (D(p, h) > 3.4 ? 1.7 : 0.2) : 0) : Math.sin(this.age * 0.72 + j) * 2.4,
        );
      }
      if (p.paint > 1.6) return pt(s * 11.6, (p.y > 0 ? 1 : -1) * 4.2);
      const spot = this.spots[p.i] || [[4.1, 0], [6.7, -5.2], [6.7, 5.2], [12.1, -6.95], [12.1, 6.95]][j];
      let [x, y] = spot;
      let partner = this.screen > 0 && !t && this.u.on ? this.u : o;
      let screener = this.T[t].indexOf(partner) === 4 ? 3 : 4;
      const posting = o.post > 0 || o.x * s > 8.2;
      let screen =
        this.front &&
        p !== partner &&
        !posting &&
        ((this.pick && this.now < this.pick.until && this.pick.i === p.i) ||
          (j === screener &&
            ((this.screen > 0 && !t) || (!this.pick && this.age % 13 > 8 && this.age % 13 < 10 && plan !== 2))));
      if (
        !t &&
        this.chem >= 70 &&
        this.u.on &&
        this.u !== o &&
        this.call > 0 &&
        j === screener &&
        p !== this.u
      ) {
        partner = this.u;
        screen = true;
      }
      p.screening = false;
      if (screen && D(partner, h) > 3.4) {
        const g = this.match(partner), l = D(g, partner) || 1;
        p.screening = D(p, partner) < 1.7;
        // stand on the defender's path, beside the ball
        return pt(partner.x + s * 0.75 + ((g.x - partner.x) / l) * 0.35, partner.y + (partner.y > 0 ? -1 : 1) * 0.72);
      }
      // one cutter at a time, and only into an empty lane
      const laneFree = !posting && !this.T[t].some((m) => m !== p && m.x * s > 8.2 && Math.abs(m.y) < 2.45);
      if (
        this.front &&
        this.age > 5 &&
        this.age % 5 < 1.3 &&
        Math.floor(this.age / 5) % 4 === j &&
        p.paint < 1.2 &&
        (laneFree || p.paint > 0) &&
        D(o, h) > 5 &&
        !this.cut &&
        this.screen <= 0 &&
        this.drive <= 0 &&
        plan !== 2
      ) {
        p.cutting = this.now + 0.3;
        return pt(s * 10.6, (y > 0 ? 1 : -1) * 1.5);
      }
      return pt(
        s * Math.min(x + 0.28 * Math.sin(this.now + j), this.front ? 13 : o.x * s + 6 + j),
        y + 0.25 * Math.cos(this.now + j),
      );
    }
    if (p.paint > 1.55) return pt(s * 7.15, p.y);
    let m = this.match(p),
      press = (!p.t && this.def === 1) || m.hot > 0 || m.s.pts >= 20;
    if (p === this.help)
      return pt(o.x + s * 0.54, o.y + (o.y > 0 ? -1 : 1) * 0.86);
    if (p === this.safety && m !== o && D(m, h) > 3.2) {
      if (!this.front || this.age < 3.6)
        return pt(10.6 * s, cl(o.y * 0.21, -1.5, 1.5));
      return pt(9.85 * s, Math.sign(m.y || 1) * 2.75);
    }
    if (this.fly?.kind === "pass" && this.fly.b === m && this.fly.deep)
      return pt(this.fly.target.x + 0.35 * s, this.fly.target.y);
    if (m === o && m.vx * s > 2.7 && D(m, h) > 2)
      return pt(m.x + 1.48 * s, m.y * 0.82);
    if (
      this.help &&
      m !== o &&
      D(m, h) > 6 &&
      this.near(
        this.T[p.t].filter((q) => q !== this.help && this.match(q) !== o),
        this.match(this.help),
      ) === p
    ) {
      let w = this.match(this.help);
      return pt(m.x * 0.56 + w.x * 0.44, m.y * 0.56 + w.y * 0.44);
    }
    if (!p.t && this.def === 2 && m !== o && this.front)
      return pt(s * [6, 7, 8, 10, 11][j], [-2, 2, -4, 4, 0][j] + o.y * 0.2);
    let l = Math.max(0.1, D(m, h)),
      // sag towards the lane only as far as the man is from the ball; shooters in the corners are not abandoned
      off = Math.min(l, m === o ? (m.post > 0 ? 0.6 : press ? 0.71 : 1.13) : press ? 0.95 : 1.3 + Math.min(1.1, D(m, o) * 0.09));
    return pt(m.x + ((h.x - m.x) * off) / l, m.y + ((h.y - m.y) * off) / l);
  }
  // Where a player wants to look.
  aim(p, v) {
    const s = this.dir(this.off), h = rim(this.dir(p.t)), at = (q) => Math.atan2(q.x - p.x, q.y - p.y), run = Math.atan2(p.vx, p.vy), o = this.owner;
    if (this.phase.startsWith("free")) return this.ft === p ? at(h) : at(rim(s));
    if (this.phase === "dead") return p === this.inbound ? (this.taken && D(p, this.spot) < 1.2 ? Math.atan2(-p.x, -p.y * 1.5) : at(this.taken ? this.spot : this.ball)) : v > 0.8 ? run : at(this.inbound || this.ball);
    if (p === o) {
      if (p.post > 0) return at(h) + Math.PI;
      const f = at(h);
      if (v < 2.6 && this.front && D(p, h) < 11) return f;
      return v > 0.6 ? run : f;
    }
    if (this.phase === "board" || this.phase === "air") return v > 3.2 ? run : at(this.fly?.target || h);
    if (p.t !== this.off) {
      const m = this.match(p);
      if (v > 4.3 && Math.cos(wrap(run - at(m))) < 0.5) return run;
      return at(m === o || D(p, m) < 2.2 ? m : pt((m.x + this.ball.x) / 2, (m.y + this.ball.y) / 2));
    }
    return v > 2.1 ? run : at(this.ball);
  }
  settle(p, dt) {
    const v = Math.hypot(p.vx, p.vy), o = this.owner, live = this.phase === "live";
    const yaw = this.man(p) ? this.inp(p).yaw : undefined, look = yaw !== undefined && !this.phase.startsWith("free") && !(p === o && p.post > 0) ? yaw : this.aim(p, v);
    if (!(p.act && p.act.face !== undefined)) p.face = wrap(p.face + cl(wrap(look - p.face), -dt * (yaw !== undefined ? 16 : 10.5), dt * (yaw !== undefined ? 16 : 10.5)));
    p.set = v < 1.15 && !p.act ? p.set + dt : 0;
    if (p === o) {
      if (p.held && (v > 0.75 || this.hold > 0.9 || HANDLES.has(p.act?.k))) p.held = false;
      if (p.post > 0) p.post += dt;
    }
    const opp = this.A.some((m) => m.t !== p.t && Math.abs(m.x - p.x) < 1.6 && Math.abs(m.y - p.y) < 1.6);
    p.mode =
      p === o ? (p.post > 0 ? "post" : p.held ? "hold" : "dribble")
      : (this.phase === "dead" && p === this.inbound && this.taken) || (this.phase === "free" && p === this.ft) ? "hold"
      : (this.phase === "air" || this.phase === "board") && opp && D(p, rim(this.dir(this.off))) < 5.4 ? "box"
      : live && p.t !== this.off && (!this.man(p) || this.inp(p).guard || D(p, this.match(p)) < 3.2) ? "guard"
      : p.screening && live ? "screen"
      : this.phase === "dead" && p.e < 34 && v < 0.4 ? "tired" : "free";
    const k = p.h / 2, c = Math.cos(p.face), q = Math.sin(p.face);
    p.ph = (p.ph + dt * gait(p.mode, (p.vx * q + p.vy * c) / k, (p.vx * c - p.vy * q) / k).rate) % 1;
  }
  move(p, dt) {
    if (this.perform(p, dt)) {
      p.jump = Math.max(0, p.jump - dt);
      p.arm = Math.max(0, p.arm - dt);
      p.cool -= dt;
      p.set = 0;
      return;
    }
    let dead = this.phase === "dead",
      manual =
        this.man(p) && !dead && !this.phase.startsWith("free"),
      a = this.target(p),
      x = manual ? this.inp(p).x : a.x - p.x,
      y = manual ? this.inp(p).y : a.y - p.y,
      l = Math.hypot(x, y),
      def = p.t !== this.off;
    if (manual && this.cut > 0 && this.off === 0 && p !== this.owner) {
      if (l > 0.15) this.cut = 0;
      else {
        x = this.dir(0) * 11 - p.x;
        y = -p.y;
        l = Math.hypot(x, y);
        if (l < 1) this.cut = 0;
      }
    }
    let urgency =
      def &&
      (p === this.safety ||
        p === this.help ||
        !this.front ||
        D(p, this.match(p)) > 2.4 ||
        this.match(p).hot > 0);
    let transition = !def && this.age < 4 && p !== this.owner;
    let rush =
        (manual
          ? this.inp(p).run || this.cut > 0
          : !dead &&
            !this.phase.startsWith("free") &&
            ((urgency && l > 1.55) ||
              (transition && l > 3.1) ||
              (p === this.owner && this.front && l > 3) ||
              (this.phase === "board" && l > 1.25))) &&
        p.e > 12 &&
        l > 0.12,
      hard = manual && this.inp(p).guard && def;
    let running = rush && p.burst > 0.04 && !p.winded;
    if (p.burst <= 0.04) p.winded = true;
    else if (p.burst > 0.32) p.winded = false;
    p.burst = cl(
      p.burst + dt * (running ? -0.173 : !rush || dead ? 0.136 : 0.067),
      0,
      1,
    );
    if (running) p.sprints += dt;
    let speed =
      (3.98 + (p.a[2] - 70) * 0.042) *
      (running ? 1 + 0.36 * Math.min(1, p.burst * 2.3) : 1) *
      (p === this.owner ? (this.front ? 0.94 : 0.84) : 1) *
      (hard ? 0.89 : 1) *
      (0.63 + 0.0037 * p.e) *
      (def ? 1.025 : 1) *
      (p.hot > 0 ? 1.028 : 1) *
      (p.lunge > 0 ? 0.36 : 1) *
      (p.act?.slow ?? 1) *
      (manual && this.charged(p) && this.owner === p ? 0.3 : 1);
    if (p.post > 0) {
      // Backing down: strength against strength decides the pace.
      const m = this.near(this.T[1 - p.t], p);
      speed *= 0.34 * cl(1 + (p.h - m.h) * 1.6 + (p.a[2] + p.a[3] - m.a[4] * 2) * 0.006, 0.45, 1.45);
    }
    let scale = manual ? speed / Math.max(1, l) : Math.min(speed / (l || 1), 5);
    x *= scale;
    y *= scale;
    if (p.act?.ix !== undefined) {
      const w = 1 - 0.45 * (p.act.t / p.act.d);
      x = x * 0.4 + p.act.ix * w;
      y = y * 0.4 + p.act.iy * w;
    }
    for (let m of this.A)
      if (m !== p && !(p.post > 0 && m.t !== p.t)) {
        let d = D(m, p);
        // spacing between teammates is an AI habit: a person steering is only held off by bodies, and slides along them
        let radius =
          p.t === m.t && !dead && !this.phase.startsWith("free") && !manual ? 2.05 : manual ? 0.7 : 0.86;
        if (d < radius && d > 0.001) {
          if (d < 0.76) p.brace = 0.23;
          if (manual) {
            const nx = (p.x - m.x) / d, ny = (p.y - m.y) / d, into = x * nx + y * ny;
            if (into < 0) { x -= into * nx * 0.9; y -= into * ny * 0.9; if (into < -1.2) { p.blockBy = m.i; p.blockAt = this.now; } }
            const f = (radius - d) * 4; x += nx * f; y += ny * f;
            continue;
          }
          let f = ((radius - d) * (d < 0.8 ? 10 : 2.65)) / d;
          x += (p.x - m.x) * f;
          y += (p.y - m.y) * f;
          if (p === this.owner) p.e = Math.max(0, p.e - dt * 0.5);
        }
      }
    let r = Math.min(1, dt * (manual ? 19 : 10) * (0.64 + p.e * 0.0036));
    // Bodies have mass: limited acceleration, harder braking, so cuts need a plant step.
    let ax = (x - p.vx) * r,
      ay = (y - p.vy) * r,
      al = Math.hypot(ax, ay),
      most = dt * (Math.hypot(x, y) < Math.hypot(p.vx, p.vy) ? 19 : 14) * (0.8 + p.a[2] * 0.0026);
    if (al > most) {
      ax *= most / al;
      ay *= most / al;
    }
    p.vx += ax;
    p.vy += ay;
    let out = (dead && p === this.inbound) || (manual && p === this.owner);
    p.x = cl(p.x + p.vx * dt, out ? -14.6 : -13.8, out ? 14.6 : 13.8);
    p.y = cl(p.y + p.vy * dt, out ? -8 : -7.32, out ? 8 : 7.32);
    p.jump = Math.max(0, p.jump - dt);
    p.arm = Math.max(0, p.arm - dt);
    p.cool -= dt;
    let effort = Math.hypot(p.vx, p.vy);
    if (p.lastSpeed > 3.12 && l < 0.22 && p.jump <= 0)
      p.untilStop = this.now + 0.31;
    p.lastSpeed = effort;
    p.e = cl(
      p.e +
        dt *
          (dead
            ? 1.5
            : (((effort < 2 ? 1.05 : running ? -1.58 : -0.24) -
                (hard ? 0.43 : 0)) *
                (115 - p.a[3] * 0.4)) /
              85),
      0,
      p.cap,
    );
    this.settle(p, dt);
  }
  // who steers a player: a person (local or online) or the AI
  man(p) { return p.ctl ?? (p === this.u && !this.auto); }
  inp(p) { return p.ctl === undefined ? (p === this.u ? this.input : ZERO) : p.inp || ZERO; }
  charged(p) { return p.ctl === undefined ? p === this.u && this.charging : !!p.charging; }
  action(k, p = this.u) {
    if (!p.on || this.phase === "end") return;
    if (
      k === "cross" &&
      p === this.owner &&
      this.now >= (p.crossUntil || 0) &&
      p.e > 9 &&
      !(p.act && (p.act.shot || p.act.charge || p.act.slow === 0))
    ) {
      const h = rim(this.dir(p.t)), l = D(p, h) || 1, me = p === this.u && !this.auto, ix = me ? this.input.x : 0, iy = me ? this.input.y : 0, il = Math.hypot(ix, iy), f = il > 0.3 ? ((h.x - p.x) * ix - p.y * iy) / (l * il) : 0, close = D(p, this.near(this.T[1 - p.t], p)) < 1.9, v = Math.hypot(p.vx, p.vy);
      const left = (-p.y * -ix - (h.x - p.x) * iy) * (p.hand === 1 ? 1 : -1) > 0;
      return this.handle(p, il < 0.3 ? (R() < 0.5 ? "cross" : "legs") : f < -0.6 ? "stepback" : f > 0.72 ? (close && v > 2 ? "spin" : v > 2.4 ? "hesi" : "legs") : left ? "behind" : "cross");
    }
    if (k === "pump" && p === this.owner && !p.act?.gone) {
      this.begin(p, "pump", { slow: 0.1, face: Math.atan2(this.dir(p.t) * 12.45 - p.x, -p.y) });
      p.held = true;
      this.hold = 0;
      const b = this.near(this.T[1 - p.t], p);
      if (D(p, b) < 2.1 && b !== this.u && !b.act && R() < cl(0.42 + (p.a[0] - b.a[4]) * 0.008, 0.15, 0.7)) {
        this.begin(b, "contest", { slow: 0.15 });
        b.lunge = 0.75;
        if (p === this.u) this.flash("quality", "騙起來了");
      }
      return;
    }
    if (k === "rest") {
      this.rest = !this.rest;
      this.msg(this.rest ? "下次死球換下" : "取消休息");
      return;
    }
    if (k === "time") return this.timeout(p.t);
    if (
      k === "shoot" &&
      this.phase === "free" &&
      p === this.ft &&
      this.wait > 0.2
    )
      return this.shoot(p, this.timing || 0, true);
    if (k === "shoot" && this.owner === p) {
      const a = p.act;
      if (a?.shot && !a.gone) {
        // committed to a finish at the rim: remember how good the release was, the clip decides when
        a.timing = this.timing || 0;
        a.green = !!this.green;
        a.early = this.early;
        a.wait = false;
        return;
      }
      return this.shoot(p, this.timing || 0);
    }
    if (k === "pass" && this.owner === p && p.act?.shot && p.act.rel - p.act.t < 0.12) return;
    if (k === "pass" && this.owner === p)
      return this.pass(p, this.best(p, true));
    if (k === "play" && this.owner === p && this.postable(p)) {
      p.post = p.post > 0 ? 0 : 0.01;
      p.held = false;
      this.msg(p.post > 0 ? "背身單打 · 推向籃框頂人" : "面框");
      return;
    }
    if (k === "play" && this.off === p.t) {
      this.screen = 3;
      this.msg("高位掩護");
      return;
    }
    if (k === "pass" && this.off === p.t) {
      if (this.now - this.lastAsk < 1.25) return;
      this.lastAsk = this.now;
      if (this.now < this.ignoreUntil) {
        this.msg("先完成退防 · 隊友改走短傳");
        return;
      }
      this.call = 1.55;
      this.msg("要球");
      return;
    }
    if (k === "shoot" && p.jump <= 0 && p.cool <= 0) {
      p.jump = 0.58;
      p.cool = 0.72;
      p.e = Math.max(0, p.e - 3.5);
      const o = this.owner || (this.phase === "air" ? this.fly.p : null), loose = this.phase === "board" || (this.phase === "air" && D(p, rim(this.dir(this.off))) < 3.4);
      this.begin(p, loose && !this.owner ? "rebound" : o && D(p, o) < 2.3 ? "block" : "contest", { t: 0.06, slow: 0.5, face: o ? Math.atan2(o.x - p.x, o.y - p.y) : undefined });
      return;
    }
    if (k === "cut" && this.off === p.t && this.owner !== p) {
      this.cut = 1.45;
      this.msg("空切 · 移動可取消");
      return;
    }
    if (
      k === "play" &&
      p.t !== this.off &&
      p.cool <= 0 &&
      !this.owner &&
      this.fly?.kind === "pass"
    ) {
      p.reach = 0.2;
      p.cool = 1.85;
      p.arm = 0.34;
      p.e = Math.max(0, p.e - 3.5);
      p.lunge = 0.55;
      this.begin(p, "steal", { t: 0.1, slow: 0.6 });
      return;
    }
    if (k === "play" && this.owner && this.off !== p.t && p.cool <= 0) {
      let o = this.owner,
        d = D(p, o);
      p.cool = 2.4;
      p.attempts++;
      this.begin(p, "steal", { slow: 0.5, face: Math.atan2(o.x - p.x, o.y - p.y) });
      // Ball shielded by the body: a post-up, a live dribble move, or a reach from behind rarely gets home.
      const shield = (o.post > 0 ? 0.3 : 1) * (o.act && HANDLES.has(o.act.k) ? 0.45 : 1) * (o.act?.shot ? 0.2 : 1) * (Math.cos(wrap(o.face - Math.atan2(p.x - o.x, p.y - o.y))) < -0.2 ? 0.35 : 1);
      p.lunge = 0.68;
      p.arm = 0.35;
      p.e = Math.max(0, p.e - 3.5);
      if (d < 1.65) {
        if (
          R() <
          0.074 +
            (100 - p.e) * 0.0012 +
            (this.now - o.protect < 3.2 ? 0.045 : 0)
        )
          return this.foul(p, o);
        if (
          R() <
          cl(
            0.224 -
              d * 0.14 +
              (p.a[4] - o.a[1]) * 0.003 +
              (p.e - o.e) * 0.0007 -
              (this.now - o.protect < 3.2 ? 0.11 : 0),
            0.008,
            0.25,
          ) * shield
        ) {
          o.s.to++;
          p.s.stl++;
          this.event("抄截快攻", p, 2);
          this.heat(p);
          p.lunge = 0;
          this.give(p);
          this.msg("抄截");
          if (p === this.u) this.mark(5, "成功防守");
          if (o === this.u) this.mark(-5, "失誤 · 被抄截");
        } else o.protect = this.now;
      }
    }
  }
  // Off-ball coaching for the user: the cut if the lane is open, the screen spot if one was called, otherwise the floor-spacing spot.
  hint() {
    const u = this.u, o = this.owner, s = this.dir(0), h = rim(s);
    if (!o || o === u || o.t) return null;
    if (this.pick?.i === u.i) return { x: o.x + s * 0.8, y: o.y + (o.y > 0 ? -0.72 : 0.72), kind: "screen" };
    const lanes = this.T[1].filter((q) => lane(u, pt(h.x - s * 0.9, 0), q) < 1.15).length;
    if (!lanes && D(u, h) > 3 && D(u, h) < 9 && D(o, u) < 10 && o.post <= 0) return { x: h.x - s * 1.1, y: u.y > 0 ? 0.5 : -0.5, kind: "cut" };
    const q = this.spots[u.i];
    return q && { x: s * q[0], y: q[1], kind: "space" };
  }
  // After the horn: winners mob each other at mid-court, losers trail off.
  celebrate(dt) {
    const w = +(this.score[1] > this.score[0]);
    if (!this.party) {
      this.party = 0;
      const rate = (p) => p.s.pts + p.s.ast * 1.5 + (p.s.ore + p.s.dre) * 1.2 + (p.s.stl + p.s.blk) * 2 - p.s.to;
      this.mvp = this.P.filter((p) => p.t === w).reduce((a, b) => (rate(b) > rate(a) ? b : a)).i;
      this.P.forEach((p) => {
        p.act = null;
        p.post = p.lift = 0;
        if (!p.on) {
          p.x = (p.t ? 1 : -1) * (3.2 + (p.i % 5));
          p.y = -6.6;
        }
        p.mode = "free";
      });
    }
    this.party += dt;
    this.now += dt;
    this.hype = 3;
    const M = this.P[this.mvp];
    this.P.forEach((p) => {
      const win = p.t === w, n = p.i % 10, me = p === M, a = me ? 0 : Math.atan2(Math.cos(0.35), Math.sin(0.35)) + 1.4 + ((n - (n > M.i % 10 ? 1 : 0)) / 8) * 3, R0 = me ? 0 : 1.6 + (n % 3) * 0.8;
      const tx = win ? Math.cos(a) * R0 : (p.t ? 1 : -1) * (6 + n * 0.8), ty = win ? 1 + Math.sin(a) * R0 * 0.85 : -5.6 + (n % 4) * 0.7, dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), v = p.act ? 0 : d > 0.25 ? Math.min(win ? 4.6 : 1.5, d * 1.5) : 0;
      p.vx += ((dx / (d || 1)) * v - p.vx) * Math.min(1, dt * 5);
      p.vy += ((dy / (d || 1)) * v - p.vy) * Math.min(1, dt * 5);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const sp = Math.hypot(p.vx, p.vy), face = sp > 0.7 ? Math.atan2(p.vx, p.vy) : me ? 0.35 : win ? Math.atan2(M.x - p.x, M.y - p.y) : p.face;
      p.face += wrap(face - p.face) * Math.min(1, dt * 7);
      const k = p.h / 2, c = Math.cos(p.face), q = Math.sin(p.face);
      p.ph = (p.ph + dt * gait("free", (p.vx * q + p.vy * c) / k, (p.vx * c - p.vy * q) / k).rate) % 1;
      if (p.act) {
        p.act.t += dt;
        if (p.act.t >= p.act.d) p.act = null;
      } else if (sp < 0.5 && d < 0.6) this.begin(p, win ? (me ? ["raise", "fist", "leap"] : ["leap", "clap", "high5", "fist", "clap"])[Math.floor(R() * (me ? 3 : 5))] : "dejected", { t: win ? 0 : R() * 0.5 });
    });
    this.ball = { x: -1.4, y: 2.6, z: 0.12 };
  }
  postable(p) {
    const l = D(p, rim(this.dir(p.t)));
    return this.front && this.phase === "live" && l > 1.2 && l < 6.9;
  }
  think(dt) {
    let p = this.owner,
      t = p.t,
      h = rim(this.dir(t)),
      l = D(p, h),
      b = this.near(this.T[1 - t], p),
      gap = D(b, p);
    if (!this.man(b))
      if (gap < 1.2 && R() < dt * 0.046 && !b.act) this.action("play", b);
    if (p !== this.owner) return;
    if (this.man(p)) return;
    const a = p.act;
    if (a && (a.shot || a.charge || a.k === "rebound" || (HANDLES.has(a.k) && a.t < a.d * 0.7))) return;
    // stall clock: no ground gained while the defence leans on him
    if (Math.hypot(p.x - p.ax, p.y - p.ay) > 1.25) {
      p.ax = p.x;
      p.ay = p.y;
      p.stall = 0;
    } else p.stall += dt;
    this.longest = Math.max(this.longest || 0, p.stall);
    const urgent = this.shot < 0.95 || this.time < 0.8;
    if (urgent) return void this.windup(p, { rate: this.shot < 0.6 || this.time < 0.6 ? 1.6 : 1.25 });
    if (p.post > 0) {
      const dbl = this.T[1 - t].filter((q) => D(q, p) < 1.9).length > 1, out = this.best(p);
      if (dbl && p.post > 0.45 && this.open(out) > 1.6 && R() < dt * 3) return this.pass(p, out);
      if (l < 1.7 || p.paint > 1.5 || p.post > 1.1 + (p.i % 5) * 0.3) {
        if (R() < 0.24 && l > 1.9 && l < 4.6) return this.handle(p, "dropstep");
        if (R() < 0.2 && this.open(out) > 2 && this.shot > 4) return this.pass(p, out);
        return void this.windup(p);
      }
      return;
    }
    if (this.postable(p) && l < 5.6 && l > 1.9 && p.h >= 2.03 && this.hold > 0.25 && this.hold < 1.2 && gap < 2.2 && R() < dt * 2.4) {
      p.post = 0.01;
      p.held = false;
      return;
    }
    if (p.stall > 2.5) return this.unlock(p);
    if (gap < 1.32 && this.hold > 0.65 && R() < dt * 0.17)
      this.handle(p, ["cross", "legs", "behind", "hesi", "spin", "stepback"][Math.floor(R() * 6)]);
    if (p !== this.owner) return;
    if (p.paint > 1.7 && l < 5) return void this.windup(p);
    let m = this.best(p);
    const to = ((h.x - p.x) * p.vx - p.y * p.vy) / (l || 1);
    if (this.hold > 0.48 && l > 1.4 && l < 4.1 && to > 2.7 && R() < dt * (this.age > 7 ? 4 : 1.8)) return void this.windup(p);
    if (
      this.hold > 0.48 &&
      l < 8.5 &&
      ((l < 1.95 && (this.age > 5 || p.paint > 1.1)) ||
        R() <
          dt *
            (l > 7.24
              ? gap > 1.48
                ? 1.05
                : 0.105
              : gap > 2
                ? 0.21
                : 0.035) *
            (this.age > 8.6 ? 1 : l > 7.24 ? 0.1 : 0.05))
    )
      return void this.windup(p);
    if (
      this.hold > 0.48 &&
      ((this.call > 0 &&
        m === this.u &&
        !t &&
        this.open(m) > 1.52 - this.chem * 0.009 &&
        this.T[1].every((q) => lane(p, m, q) > 0.73 - this.chem * 0.003)) ||
        (R() < dt * (this.front ? 0.3 : 0.07) &&
          m.x * this.dir(t) > (this.front ? 0.6 : p.x * this.dir(t) - 0.5)))
    )
      this.pass(p, m);
  }
  period() {
    if (this.q >= 4 && this.score[0] !== this.score[1]) {
      this.phase = "end";
      this.skip = false;
      this.owner = this.fly = null;
      for (let p of this.P) p.act = null;
      return;
    }
    this.q++;
    this.tech = false;
    this.left = 0;
    for (let p of this.P) p.act = null;
    this.time = this.q > 4 ? 300 : this.len;
    this.fouls = [0, 0];
    if (this.q >= 3)
      this.timeouts =
        this.q === 3 ? [3, 3] : this.q > 4 ? [2, 2] : this.timeouts;
    for (let p of this.P) p.e = Math.min(p.cap, p.e + 25);
    let t = [0, 0, 1, 1, 0][this.q] ?? this.q % 2;
    this.dead(t, "節間休息", pt(-14.4 * this.dir(t), 1));
  }
  step(dt) {
    if (this.phase === "end") return;
    this.now += dt;
    this.cut = Math.max(0, this.cut - dt);
    if (
      this.u.on &&
      !this.auto &&
      this.off === 1 &&
      ["live", "board", "air"].includes(this.phase)
    ) {
      let u = this.u,
        s = this.dir(0),
        m = this.match(),
        away =
          u.x * s > 1 &&
          s * (u.x - this.ball.x) > 8 &&
          (D(u, m) > 5.8 || (u.x * s > 5.5 && m !== this.owner)) &&
          this.front;
      this.neglect = away
        ? this.neglect + dt
        : Math.max(0, this.neglect - dt * 1.6);
      if (this.neglect > 0.84 && this.now - this.lastPenalty > 8) {
        this.strikes++;
        this.mark(-5, "提前偷跑 · 漏防");
        this.ignoreUntil = this.now + 9;
        this.lastPenalty = this.now;
        this.neglect = 0;
      }
    } else this.neglect = 0;
    this.rotation();
    this.call -= dt;
    this.screen -= dt;
    this.drive -= dt;
    this.hype = Math.max(0, this.hype - dt * 0.55);
    if (this.pick && this.now > this.pick.until) this.pick = null;
    let live = ["live", "air", "board"].includes(this.phase);
    for (let p of this.P) {
      if (live) {
        p.stint += dt;
        p.hot = Math.max(0, p.hot - dt);
      }
      p.reach -= dt;
      p.lunge -= dt;
      p.brace -= dt;
      if (!p.on) {
        p.burst = Math.min(1, p.burst + dt * 0.2);
        p.cap = Math.min(100, p.cap + dt * 0.036);
        p.e = Math.min(p.cap, p.e + dt * 1.04);
        continue;
      }
      if (live) {
        p.s.sec += Math.min(dt, this.time);
        p.cap = Math.max(55, p.cap - dt * (0.024 - p.a[3] * 0.000145));
      }
      this.move(p, dt);
      if (this.phase === "end") return;
    }
    if (live) {
      // Resolve remaining body overlap symmetrically after steering.
      for (let i = 0; i < this.A.length; i++)
        for (let j = 0; j < i; j++) {
          let a = this.A[i],
            b = this.A[j],
            dx = a.x - b.x,
            dy = a.y - b.y,
            r2 = dx * dx + dy * dy;
          if (r2 >= 0.64 * 0.64) continue;
          let l = Math.sqrt(r2),
            f = ((0.64 - l) * 0.5) / (l || 1);
          dx = (l ? dx : 1) * f;
          dy *= f;
          // heavier, planted or backing-down bodies give less ground
          const w = a.post > 0 ? 0.35 : b.post > 0 ? 1.65 : a.act?.x1 !== undefined ? 0.2 : b.act?.x1 !== undefined ? 1.8 : 1;
          a.x += dx * w;
          b.x -= dx * (2 - w);
          a.y += dy * w;
          b.y -= dy * (2 - w);
          a.brace = b.brace = 0.2;
          this.contact(a, b);
          if (this.phase !== "live" && !live) return;
        }
    }
    if (this.phase === "dead") {
      let p = this.inbound;
      this.delay -= dt;
      if (!this.taken) {
        // through the net, then a couple of natural bounces
        const b = this.ball;
        b.vz = (b.vz ?? (this.drop ? -2.2 : 0)) - G * dt;
        b.z += b.vz * dt;
        if (b.z < 0.12) {
          b.z = 0.12;
          b.vz = b.vz < -0.9 ? -b.vz * 0.6 : 0;
          if (b.vz) this.bounced = this.now;
        }
      }
      if ((D(p, this.ball) < 0.85 && this.ball.z < 1.5) || this.now - this.deadSince > 9)
        this.taken = true;
      if (this.taken) {
        this.ball = { x: p.x, y: p.y, z: 1.2 };
        if (
          (D(p, this.spot) < 0.72 || this.now - this.deadSince > 14) &&
          this.delay <= 0
        ) {
          let m = this.near(
            this.T[this.off].filter((x) => x !== p),
            p,
          );
          this.phase = "inbound";
          this.breakTime = false;
          this.pass(p, m);
          this.last = null;
        }
      }
      return;
    }
    if (this.phase === "free") {
      let p = this.ft,
        a = this.target(p);
      for (let k of ["x", "y"])
        this.ball[k] += (p[k] - this.ball[k]) * Math.min(1, dt * 4);
      this.ball.z = 1.5;
      if (D(p, a) < 0.65) {
        this.wait += dt;
        const me = this.man(p);
        if (this.wait > (me ? 5 : this.auto ? 0.5 : 1.9) && !p.act && !(me && this.charged(p)))
          this.begin(p, "ft", { shot: true, slow: 0, m: false, timing: 0, face: Math.atan2(this.dir(p.t) * 12.45 - p.x, -p.y) });
      }
      return;
    }
    if (live) {
      this.age += dt;
      this.time = Math.max(0, this.time - dt);
      if (this.time === 0 && this.phase !== "air") return this.period();
      if (this.phase === "live") {
        this.shot = Math.max(0, this.shot - dt);
        if (!this.shot && !(this.owner?.act?.shot && this.owner.act.rel - this.owner.act.t < 0.4))
          return this.turnover("進攻超時", this.owner || this.last);
      }
    }
    if (this.fly) return this.flight(dt);
    let p = this.owner,
      s = this.dir(this.off);
    this.hold += dt;
    this.ball = {
      x: p.x + s * 0.31,
      y: p.y + 0.33,
      z: 0.15 + Math.abs(Math.sin(this.now * 10)) * 0.94,
    };
    if (Math.abs(p.x) > 14.32 || Math.abs(p.y) > 7.62)
      return this.turnover("出界");
    if (p.x * s > 0) this.front = true;
    else if (this.front && p.x * s < -0.15) return this.turnover("回場");
    else if ((this.back += dt) > 8) return this.turnover("八秒違例");
    for (let m of this.A) {
      let att = m.t === this.off,
        inside = m.x * s > 8.2 && Math.abs(m.y) < 2.45;
      // Three seconds: the count stops while a player is shooting or making his move to the rim.
      const busy = m === p && (m.act?.shot || m.act?.charge || HANDLES.has(m.act?.k));
      m.paint =
        this.front && inside && (att || this.open(m) > 1.55) ? (busy ? m.paint : m.paint + dt) : 0;
      if (m === this.u && att && !this.auto && m.paint > 2 && !this.warned) {
        this.warned = true;
        this.flash("notice", "三秒區警告 · 快出手或離開", 1);
      } else if (m === this.u && m.paint < 0.1) this.warned = false;
      if (m.paint >= (m === p && this.man(m) ? 4.5 : 3)) {
        if (att) return this.turnover("進攻三秒", m);
        this.tech = true;
        this.ft = p;
        this.left = 1;
        this.free();
        this.msg("防守三秒");
        return;
      }
    }
    if (this.u.on && !this.auto) {
      let u = this.u,
        d = D(p, u),
        h = rim(s);
      if (this.off) {
        let front =
          this.input.guard &&
          p === this.match() &&
          d < 1.62 &&
          D(u, h) < D(p, h) &&
          lane(p, h, u) < 0.91;
        if (front) {
          if (this.press < 2 && (this.press += dt) >= 2)
            this.mark(3, "成功施壓");
        } else this.press = 0;
        if (this.help === u && d < 1.46 && this.now > (this.nextHelp || 0)) {
          this.mark(2, "成功協防");
          this.nextHelp = this.now + 6;
        }
      } else if (u !== p && this.front) {
        if (this.open(u) > 2.4 && D(u, h) < 8) {
          this.chem = Math.min(100, this.chem + dt * 0.42);
          if (this.ignoreUntil <= this.now) this.mark(0.075 * dt);
        }
        if (
          d < 2.6 &&
          D(u, this.match(p)) < 1 &&
          Math.hypot(u.vx, u.vy) < 0.65 &&
          this.now > (this.nextPick || 0)
        ) {
          this.mark(2, "有效掩護");
          this.nextPick = this.now + 6;
          this.match(p).lunge = 0.46;
        }
      }
    }
    this.think(dt);
  }
}
