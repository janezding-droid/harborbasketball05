// Online 5-on-5 over Firebase Realtime Database (the shared coin-6c184 project, under /harborleague).
// The host runs the only simulation. Everyone else sends their stick, view and button presses,
// and draws the host's snapshots ten times a second, a little behind real time so motion stays smooth.
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, connectAuthEmulator } from "firebase/auth";
import { getDatabase, ref, set, update, remove, get, push, onValue, onChildAdded, onDisconnect, serverTimestamp, query, orderByChild, limitToLast, connectDatabaseEmulator } from "firebase/database";
import { Game } from "./sim.mjs";

const CFG = { apiKey: "AIzaSyA3kY53g7QE4fAv-cLS0wBJvDGnTcvkf0c", authDomain: "coin-6c184.firebaseapp.com", databaseURL: "https://coin-6c184-default-rtdb.firebaseio.com", projectId: "coin-6c184", appId: "1:685647386425:web:d8bd65e83dca71b1c83ae8" };
export const ROOT = "harborleague", VER = "4.0";
const MODES = ["free", "dribble", "post", "hold", "guard", "box", "screen", "rebound", "cut", "dead"], ACTS = new Map(), KINDS = ["pass", "shot", "bounce", "loose", "ft"];
let db = null, uid = "", off = [];
export const net = { evN: 0, mode: null, code: "", uid: "", name: "", meta: null, seats: {}, who: {}, err: "" };

export async function connect() {
  if (db) return uid;
  const app = initializeApp(CFG, "harbor"), auth = getAuth(app), emu = new URLSearchParams(location.search).get("emu"); // ?emu=1 talks to local emulators (tests only)
  if (emu) connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const cred = await signInAnonymously(auth);
  db = getDatabase(app); if (emu) connectDatabaseEmulator(db, "127.0.0.1", 9000); uid = net.uid = cred.user.uid; return uid;
}
const R = (p) => ref(db, ROOT + "/" + p);
const code6 = () => String(100000 + Math.floor(Math.random() * 900000));

// ---------------------------------------------------------------- lobby
export async function listRooms() {
  const s = await get(query(R("open"), orderByChild("created"), limitToLast(20))), out = [];
  s.forEach((x) => { const v = x.val(); if (v && Date.now() - (v.created || 0) < 3 * 3600e3) out.push({ code: x.key, ...v }); });
  return out.reverse();
}
export async function createRoom(name, len) {
  await connect();
  for (let i = 0; i < 6; i++) {
    const code = code6(), m = await get(R("rooms/" + code + "/meta"));
    if (m.exists()) continue;
    await set(R("rooms/" + code + "/meta"), { host: uid, name, len, status: "lobby", ver: VER, created: serverTimestamp() });
    await set(R("open/" + code), { host: uid, name, n: 1, len, created: serverTimestamp() });
    onDisconnect(R("rooms/" + code)).remove(); onDisconnect(R("open/" + code)).remove();
    net.code = code; net.name = name; net.mode = "lobby-host"; net.meta = { host: uid, name, len, status: "lobby", ver: VER }; await sit(0); return code;
  }
  throw Error("建立房間失敗，請再試一次");
}
export async function joinRoom(code, name) {
  await connect();
  const m = await get(R("rooms/" + code + "/meta")); if (!m.exists()) throw Error("找不到房間 " + code);
  const meta = m.val(); if (meta.status !== "lobby") throw Error("比賽已經開始");
  if (meta.ver !== VER) throw Error("版本不同（房主 " + meta.ver + "，你 " + VER + "），請重新整理頁面");
  net.code = code; net.name = name; net.mode = "lobby"; net.meta = meta; const s = (await get(R("rooms/" + code + "/seats"))).val() || {};
  const free = [0, 5, 1, 6, 2, 7, 3, 8, 4, 9].find((i) => !s[i]); if (free === undefined) throw Error("房間已滿");
  await sit(free); return code;
}
export async function sit(seat) {
  const s = (await get(R("rooms/" + net.code + "/seats"))).val() || {};
  if (s[seat] && s[seat].uid !== uid) return false;
  for (const [k, v] of Object.entries(s)) if (v && v.uid === uid && +k !== seat) await remove(R("rooms/" + net.code + "/seats/" + k));
  const r = R("rooms/" + net.code + "/seats/" + seat); await set(r, { uid, name: net.name }); onDisconnect(r).remove(); net.seat = seat; return true;
}
export function watchRoom(fn) {
  stopWatch();
  off.push(onValue(R("rooms/" + net.code + "/meta"), (s) => { net.meta = s.val(); fn(); }));
  off.push(onValue(R("rooms/" + net.code + "/seats"), (s) => { net.seats = s.val() || {}; if (net.meta?.host === uid) update(R("open/" + net.code), { n: Object.keys(net.seats).length }).catch(() => {}); fn(); }));
}
export function stopWatch() { off.forEach((f) => f()); off = []; }
export async function setLen(len) { await update(R("rooms/" + net.code + "/meta"), { len }); await update(R("open/" + net.code), { len }); }
export async function leave() {
  stopWatch(); clearInterval(net.timer); const code = net.code; if (!code || !db) return;
  if (net.meta?.host === uid) { await remove(R("rooms/" + code)).catch(() => {}); await remove(R("open/" + code)).catch(() => {}); }
  else for (const [k, v] of Object.entries(net.seats || {})) if (v?.uid === uid) await remove(R("rooms/" + code + "/seats/" + k)).catch(() => {});
  Object.assign(net, { mode: null, code: "", meta: null, seats: {}, who: {}, seat: undefined });
}
export const seatPlayer = (seat) => (seat < 5 ? seat : 5 + seat); // seats 0-4 Tide starters, 5-9 the visitors' starters (players 10-14)

// ---------------------------------------------------------------- host
export async function hostStart(g) {
  await remove(R("open/" + net.code)).catch(() => {});
  net.mode = "host"; net.who = {}; net.inputs = {}; net.subs = [];
  for (const p of g.P) { p.ctl = false; p.inp = { x: 0, y: 0 }; }
  for (const [k, v] of Object.entries(net.seats)) {
    const p = g.P[seatPlayer(+k)]; p.ctl = true; net.who[v.uid] = p.i;
    if (v.uid === uid) { g.u = p; g.slot = p.i; continue; }
    net.subs.push(onValue(R("rooms/" + net.code + "/inp/" + v.uid), (s) => { const d = s.val(); if (d) Object.assign(p.inp, { x: d.x || 0, y: d.y || 0, run: !!d.r, guard: !!d.g, ...(d.w !== undefined && d.w !== null ? { yaw: d.w, ax: Math.sin(d.w), ay: Math.cos(d.w) } : {}) }); }));
    net.subs.push(onChildAdded(R("rooms/" + net.code + "/ev/" + v.uid), (s) => { const e = s.val(); remove(s.ref).catch(() => {}); const q = g.P[net.who[v.uid]]; if (e && q?.on) applyRemote(g, q, e); }));
  }
  g.u.inp = g.input; // the host is a person too, steering through the same input the single-player game uses
  await update(R("rooms/" + net.code + "/meta"), { status: "play", who: net.who });
  net.sent = -1; net.k = 0;
}
// a person can only steer someone on the floor: after a foul-out the seat moves to the replacement
export function hostKeep(g) {
  for (const [u, i] of Object.entries(net.who)) {
    const p = g.P[i]; if (p.on) continue;
    const q = g.A.find((m) => m.t === p.t && m.j === p.j && !m.ctl) || g.A.find((m) => m.t === p.t && !m.ctl); if (!q) continue;
    p.ctl = false; q.ctl = true; q.inp = p.inp; net.who[u] = q.i; if (g.u === p) { g.u = q; g.slot = q.i; q.inp = g.input; }
  }
  // seats that emptied mid-game go back to the AI
  const live = new Set(Object.values(net.seats || {}).map((v) => v.uid));
  for (const [u, i] of Object.entries(net.who)) if (!live.has(u) && u !== uid) { g.P[i].ctl = false; delete net.who[u]; }
}
function applyRemote(g, p, e) {
  net.evN = (net.evN || 0) + 1;
  if (e.k === "run") { if (e.on) g.action("cross", p); return; }
  if (e.k === "shoot") {
    if (e.on) {
      if (g.phase === "live" && g.off === p.t && g.owner !== p) return g.action("cut", p);
      if (g.phase === "free" && (g.ft !== p || g.wait <= 0.2)) return;
      if (g.owner === p || (g.ft === p && g.phase === "free")) { if (p.act?.shot) return; p.charging = true; g.gather({ x: p.inp.x, y: p.inp.y }, p); return; }
      return g.action("shoot", p);
    }
    if (!p.charging) return; p.charging = false;
    if (e.fake && g.phase === "live" && g.owner === p) return g.action("pump", p);
    g.greenAt = g.now; g.green = !!e.gr; g.early = !!e.ea; g.timing = +e.tm || 0;
    if (g.owner === p || g.phase === "free") g.action("shoot", p);
    return;
  }
  if (e.on) g.action(e.k, p);
}
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
export function encode(g, stats) {
  const f = g.fly, d = {
    n: r3(g.now), q: g.q, tm: r2(g.time), o: g.off, sc: r2(g.shot), s: g.score, ph: g.phase, b: [r2(g.ball.x), r2(g.ball.y), r2(g.ball.z)], ow: g.owner ? g.owner.i : -1, ft: g.ft ? g.ft.i : -1, ib: g.inbound ? g.inbound.i : -1, tk: g.taken ? 1 : 0, w: r2(g.wait || 0),
    fl: f ? [KINDS.indexOf(f.kind), f.p ? f.p.i : -1, r3(f.f), r2(f.start?.x || 0), f.block ? 1 : 0] : 0,
    nt: g.net ? [r3(g.net.time), g.net.side, g.net.dunk ? 1 : 0] : 0, wh: g.whistle ? [r3(g.whistle.time), g.whistle.k] : 0, fo: g.fouls, hy: r2(g.hype || 0),
    m: g.until > g.now ? g.note : "", who: net.who,
    P: g.A.map((p) => [p.i, r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), r3(p.face), r3(p.ph), MODES.indexOf(p.mode), p.hand ? 1 : 0, r2(p.lift || 0), p.hot > 0 ? 1 : 0, p.post > 0 ? 1 : 0, p.act ? [p.act.k, r3(p.act.t), r3(p.act.d ?? 9), p.act.m ? 1 : 0, r3(p.act.rel ?? 0), p.act.gone ? 1 : 0, p.act.shot ? 1 : 0] : 0, Math.round(p.e)]),
  };
  if (stats) d.st = g.P.map((p) => [p.s.pts, p.s.ore + p.s.dre, p.s.ast, p.s.fg, p.s.fga, p.s.stl, p.s.blk, p.s.to, Math.round(p.s.sec), p.on ? 1 : 0]);
  return JSON.stringify(d);
}
export function hostSend(g, force) {
  if (!force && performance.now() - net.sent < 95) return;
  net.sent = performance.now(); net.k++;
  set(R("rooms/" + net.code + "/snap"), { d: encode(g, net.k % 10 === 0 || force), at: serverTimestamp() }).catch(() => {});
  if (net.k % 10 === 0) hostKeep(g);
}
export async function hostEnd(g) {
  hostSend(g, true); await update(R("rooms/" + net.code + "/meta"), { status: "end" }).catch(() => {});
  net.subs?.forEach((f) => f());
  setTimeout(() => remove(R("rooms/" + net.code)).catch(() => {}), 60000);
}

// ---------------------------------------------------------------- client
export function clientStart(len, away) {
  const cg = new Game(len, null, true); cg.away = away; cg.phase = "dead"; cg.remote = true;
  net.mode = "client"; net.buf = []; net.view = null; net.cg = cg; net.stats = null;
  net.subs = [onValue(R("rooms/" + net.code + "/snap"), (s) => { const v = s.val(); if (!v?.d) return; try { const d = JSON.parse(v.d); if (d.st) net.stats = d.st; const last = net.buf.at(-1); if (!last || d.n > last.n) net.buf.push(d); while (net.buf.length > 30) net.buf.shift(); } catch {} })];
  net.lastIn = ""; net.inAt = 0;
  return cg;
}
const lerp = (a, b, t) => a + (b - a) * t, wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// rebuild a drawable game ~0.15 s behind the newest snapshot
export function clientFrame(dt) {
  const B = net.buf, cg = net.cg; if (!B.length) return cg;
  const newest = B.at(-1).n; if (net.view === null || Math.abs(net.view - (newest - 0.15)) > 1) net.view = newest - 0.15;
  net.view += dt; net.view += (newest - 0.15 - net.view) * Math.min(1, dt * 1.5);
  let i = B.findIndex((x) => x.n > net.view); if (i < 0) i = B.length - 1; const a = B[Math.max(0, i - 1)], b = B[i], t = b.n > a.n ? Math.max(0, Math.min(1, (net.view - a.n) / (b.n - a.n))) : 1;
  cg.now = lerp(a.n, b.n, t); cg.q = b.q; cg.time = lerp(a.tm, b.tm, t); cg.off = b.o; cg.shot = b.sc; cg.score = b.s; cg.phase = b.ph; cg.fouls = b.fo; cg.hype = b.hy; cg.wait = b.w; cg.taken = !!b.tk;
  cg.ball = { x: lerp(a.b[0], b.b[0], t), y: lerp(a.b[1], b.b[1], t), z: lerp(a.b[2], b.b[2], t) };
  if (b.m && b.m !== cg.note) { cg.note = b.m; cg.until = cg.now + 2; }
  const seen = new Set(), A = new Map(a.P.map((x) => [x[0], x]));
  for (const x of b.P) {
    const p = cg.P[x[0]], y = A.get(x[0]) || x; seen.add(p.i); p.on = true;
    p.x = lerp(y[1], x[1], t); p.y = lerp(y[2], x[2], t); p.vx = lerp(y[3], x[3], t); p.vy = lerp(y[4], x[4], t); p.face = y[5] + wrapA(x[5] - y[5]) * t;
    p.ph = (y[6] + ((((x[6] - y[6]) % 1) + 1) % 1) * t) % 1; p.mode = MODES[x[7]] || "free"; p.hand = x[8]; p.lift = lerp(y[9], x[9], t); p.hot = x[10]; p.post = x[11]; p.e = x[13] ?? 100;
    const q = x[12]; if (q) { const pa = y[12] && y[12][0] === q[0] ? y[12] : null, at = pa ? lerp(pa[1], q[1], t) : q[1]; if (!p.act || p.act.k !== q[0] || Math.abs(p.act.t - at) > 0.25) p.act = { k: q[0] }; Object.assign(p.act, { t: at, d: q[2], m: !!q[3], rel: q[4], gone: !!q[5], shot: !!q[6] }); } else p.act = null;
  }
  for (const p of cg.P) if (!seen.has(p.i)) { p.on = false; p.act = null; }
  cg.active();
  cg.owner = b.ow >= 0 ? cg.P[b.ow] : null; cg.ft = b.ft >= 0 ? cg.P[b.ft] : null; cg.inbound = b.ib >= 0 ? cg.P[b.ib] : null;
  if (b.fl) { const k = KINDS[b.fl[0]]; if (!cg.fly || cg.fly.kind !== k || cg.fly.f > b.fl[2] + 0.3) cg.fly = { kind: k, start: { x: b.fl[3], y: 0, z: 0 } }; Object.assign(cg.fly, { p: cg.P[b.fl[1]] || null, f: b.fl[2], block: !!b.fl[4] }); } else cg.fly = null;
  if (b.nt && (!cg.net || cg.net.time !== b.nt[0])) cg.net = { time: b.nt[0], side: b.nt[1], dunk: !!b.nt[2], green: false };
  if (b.wh && (!cg.whistle || cg.whistle.time !== b.wh[0])) cg.whistle = { time: b.wh[0], k: b.wh[1] };
  const me = b.who?.[uid]; if (me !== undefined) { cg.u = cg.P[me]; cg.slot = me; }
  if (net.stats) net.stats.forEach((v, i) => Object.assign(cg.P[i].s, { pts: v[0], dre: v[1], ore: 0, ast: v[2], fg: v[3], fga: v[4], stl: v[5], blk: v[6], to: v[7], sec: v[8] }));
  return cg;
}
export function sendInput(inp, yaw) {
  const d = { x: r2(inp.x), y: r2(inp.y), r: inp.run ? 1 : 0, g: inp.guard ? 1 : 0, ...(yaw !== undefined ? { w: r3(yaw) } : {}) }, k = JSON.stringify(d), now = performance.now();
  if (k === net.lastIn && now - net.inAt < 600) return; if (now - net.inAt < 60) return;
  net.lastIn = k; net.inAt = now; set(R("rooms/" + net.code + "/inp/" + uid), d).catch(() => {});
}
export function sendEvent(e) { push(R("rooms/" + net.code + "/ev/" + uid), e).catch(() => {}); }
export function clientStop() { net.subs?.forEach((f) => f()); net.subs = []; }
