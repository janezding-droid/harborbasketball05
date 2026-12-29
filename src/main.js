import { displaySeconds } from "./coach.mjs";
import { Game, teams, pos } from "./sim.mjs";
import { newLeague, fixture, devFixture, advance, rollover, table, divOf, DIVNAME, ROLES, ladder, quickLine, rival, ovr, rng, devName } from "./league.mjs";
import { TEAM } from "./actors.js";
import { net, connect, listRooms, createRoom, joinRoom, sit, watchRoom, stopWatch, setLen, leave, hostStart, hostSend, hostEnd, clientStart, clientFrame, sendInput, sendEvent, clientStop, seatPlayer, VER } from "./net.js";
import { render, clear, replace, project, gfx, shake, cut, boards, ready, stats as gpu, debug, fpv as look, screenAt } from "./view.js";
import { sfx, unlock, crowd as murmur, setMuted } from "./audio.js";
const $ = (id) => document.getElementById(id),
  ov = $("overlay"),
  hud = $("hud"),
  touch = navigator.maxTouchPoints > 0,
  keys = {},
  attrs = ["投射", "控球", "速度", "耐力", "防守"],
  fmt = (t) =>
    Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
let g = new Game(12, null, true),
  c,
  menu = true,
  frozen = true,
  minutes = 12,
  charge = null,
  joy = [0, 0],
  held = false,
  acc = 0,
  done = false;
try {
  c = JSON.parse(localStorage.five05 || "null");
} catch {}
function save() {
  try {
    localStorage.five05 = JSON.stringify(c);
  } catch {
    alert("裝置無法儲存生涯");
  }
}
const button = (id, s, main = false) =>
  '<button id="' +
  id +
  '" class="' +
  (main ? "main" : "") +
  '">' +
  s +
  "</button>";
function page(s, handlers, wide = false) {
  frozen = true;
  reset();
  ov.classList.toggle("matchstats", s.includes("scroll boxscore"));
  ov.classList.toggle("boxpage", wide);
  ov.hidden = false;
  hud.hidden = true;
  ov.innerHTML =
    '<div class="' +
    (wide ? "wide" : "page") +
    '"><small>05　/　HARBOR LEAGUE　4.0</small>' +
    s +
    "</div>";
  for (let k in handlers) ($(k) || {}).onclick = handlers[k];
  ov.scrollTop = 0;
}
function length() {
  return (
    "<select id=length>" +
    [1, 2, 3, 5, 6, 8, 10, 12]
      .map(
        (m) =>
          "<option " +
          (m === minutes ? "selected" : "") +
          " value=" +
          m +
          ">每節 " +
          m +
          " 分鐘</option>",
      )
      .join("") +
    "</select>"
  );
}
import { pack, unpack, Tape, playback } from "./memory.mjs";
let tape = new Tape(),
  review = null,
  checkpointAt = -1;
const matchKey = (career) =>
  career ? "five05.match.career.22" : "five05.match.quick.22";
function saved(career) {
  try {
    const raw = localStorage.getItem(matchKey(career));
    if (!raw) return null;
    let m = unpack(raw);
    if (
      career &&
      (!c ||
        m.c.season !== c.season ||
        m.c.round !== c.round ||
        m.u.j !== c.slot)
    )
      return null;
    return m;
  } catch {
    return null;
  }
}
function removeMatch(career) {
  try {
    localStorage.removeItem(matchKey(career));
  } catch {}
}
function checkpoint() {
  if (menu || done || g.phase === "end" || net.mode) return false;
  try {
    localStorage.setItem(matchKey(g.c), pack(g));
    checkpointAt = g.now;
    return true;
  } catch {
    g.flash("notice", "儲存空間不足，未能續存");
    return false;
  }
}
function restore(m) {
  if (!m) return home();
  g = m;
  minutes = g.len / 60;
  menu = done = false;
  clear();
  tape = new Tape();
  tape.id = g.clipId;
  if (g.c) g.c = c;
  heard = g.net;
  checkpointAt = g.now;
  reset();
  g.flash("notice", "已接回比賽");
  resume();
}
// ------------------------------------------------------------------ the director: slow motion, replays, reels
const cine = $("cine"), prefs = { replay: true, slow: true, mute: false, follow: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem("five05.prefs") || "{}")); } catch {}
setMuted(prefs.mute);
const savePrefs = () => { try { localStorage.setItem("five05.prefs", JSON.stringify(prefs)); } catch {} };
let fx = null, slowT = 0, queued = null, lastCut = -99, reelList = null, finale = null;
const rimPlay = (c) => (/灌籃|上籃|補扣/.test(c.title) ? 1 : /封阻/.test(c.title) ? -1 : 0);
const jersey = (p) => (p.i % 10) + 1 + (p.t ? 10 : 0);
const statLine = (p) => { const x = p.s; return x.pts + " 分　" + (x.ore + x.dre) + " 板　" + x.ast + " 助　" + x.stl + " 抄　" + x.blk + " 帽　投籃 " + x.fg + "/" + x.fga; };
function third(c, src) {
  const p = src.P[c.by], el = $("third"); el.className = "t" + p.t;
  el.innerHTML = "<div class=no>" + jersey(p) + "</div><div class=tx><b>" + (p.t ? src.away || teams[1] : teams[0]) + "　" + pos[p.j] + "　" + c.title + "</b><span>" + (c.q > 4 ? "OT" + (c.q - 4) : "Q" + c.q) + " " + fmt(Math.ceil(c.clock)) + "　" + statLine(p) + "</span></div>";
  el.hidden = false; el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
}
function wipe() { const w = $("wipe"); cine.hidden = false; w.classList.remove("go"); void w.offsetWidth; w.classList.add("go"); sfx.whoosh(); }
function big(t) { const b = $("big"); cine.hidden = false; b.textContent = t; b.classList.remove("go"); void b.offsetWidth; b.classList.add("go"); }
function buzz(pattern, strong = 0.6) { try { navigator.vibrate?.(pattern); const gp = navigator.getGamepads?.()[0]; gp?.vibrationActuator?.playEffect?.("dual-rumble", { duration: 180, strongMagnitude: strong, weakMagnitude: strong }); } catch {} }
// Called once per new highlight while the match runs at normal speed.
function onPlay(c) {
  const hot = c.rank >= 3;
  if (/灌籃/.test(c.title)) { sfx.slam(); shake(1); boards("SLAM DUNK"); }
  else if (/封阻/.test(c.title)) { sfx.slap(); sfx.roar(0.8); shake(0.55); boards("BLOCKED"); }
  else if (/晃倒/.test(c.title)) { sfx.thud(); sfx.roar(0.9); boards("ANKLES"); }
  else if (/進攻犯規/.test(c.title)) sfx.thud();
  else if (c.rank >= 2) sfx.roar(0.55);
  if (hot || (c.rank >= 2 && c.mine)) {
    if (prefs.slow && !net.mode) { slowT = hot ? 0.46 : 0.32; fx = { punch: { by: c.by, t: 0, d: hot ? 1.15 : 0.9 } }; }
    buzz(hot ? [30, 40, 90] : 35, hot ? 1 : 0.5);
    const word = /灌籃/.test(c.title) ? (c.clutch ? "關鍵暴扣" : "暴扣！") : /封阻/.test(c.title) ? "大火鍋！" : /晃倒/.test(c.title) ? "腳踝終結" : c.clutch ? "大心臟！" : "";
    if (word) big(word);
  }
  if (prefs.replay && !net.mode && (hot || (c.rank >= 2 && (c.mine || c.clutch)))) queued = { id: c.id, at: g.now };
}
function directorTick() {
  if (!queued || g.skip || frozen) return;
  if (g.now - queued.at > 16) return void (queued = null);
  const c = tape.list.find((x) => x.id === queued.id);
  // only on a dead ball, once the clip has its ending, and not back to back
  if (c && g.phase === "dead" && g.now > c.time + 1.45 && g.now - lastCut > (c.mine || c.clutch ? 9 : 26)) { queued = null; lastCut = g.now; playClip(c, { done: () => {} }); }
}
function playClip(c, o) {
  const f = c.frames; if (f.length < 8) return o.done();
  reset(); wipe(); const a = Math.max(f[0].now, c.time - 2.5), b = Math.min(f.at(-1).now, c.time + 1.25), side = f[Math.floor(f.length / 2)].ball.y > 0 ? 1 : -1;
  review = { frames: f, clip: c, auto: true, from: a, to: b, time: a, rate: 0.62, view: 0, views: rimPlay(c) ? [0, 1] : [0, 2], shot: 0, wait: 0.34, side, done: o.done };
  hud.hidden = true; ov.hidden = true;
  setTimeout(() => { if (review?.clip !== c) return; cine.classList.add("box"); $("tagR").hidden = false; $("tagR").textContent = o.tag || "INSTANT REPLAY"; $("skipcut").hidden = false; third(c, g); }, 330);
}
function endClip(skip) {
  const v = review; if (!v?.auto) return; review = null; cine.classList.remove("box"); for (const k of ["tagR", "third", "skipcut"]) $(k).hidden = true;
  if (reelList && !skip && reelList.length) { playClip(reelList.shift(), { done: v.done, tag: "精彩集錦" }); return; }
  reelList = null; wipe(); cut(); last = performance.now(); hud.hidden = frozen; v.done(skip);
}
$("skipcut").onclick = () => (finale ? (finale.t = 99) : endClip(true));
function playReel(back) {
  const L = tape.best(6); if (!L.length) return; ov.hidden = true; reelList = L.slice(1); playClip(L[0], { done: () => archivePlays(back), tag: "精彩集錦" });
}
function archivePlays(back) {
  let rows = tape.list.map((v, i) => '<button id="play' + i + '" class="' + (v.rank >= 3 ? "hot" : "") + '"><b>' + (v.q > 4 ? "OT" + (v.q - 4) : "Q" + v.q) + "　" + fmt(Math.ceil(v.clock)) + "</b>　" + (v.team ? "客" : "主") + " #" + jersey(g.P[v.by]) + "　" + v.title + (v.clutch ? "　★關鍵" : "") + "</button>").join("");
  page(
    "<h2>精彩回合</h2><p>自動保留本場最精彩的 14 球。集錦會連續播放前六名，附轉播字卡與多角度慢動作。</p><div class=row>" + (rows ? button("reelAll", "▶　播放集錦", true) : "") + button("back", "返回", !rows) + '</div><div class="choices">' + (rows || "<p>還沒有可重播的回合。打出灌籃、火鍋或關鍵球後就會出現在這裡。</p>") + "</div>",
    { back, ...(rows ? { reelAll: () => playReel(back) } : {}) },
  );
  tape.list.forEach((v, i) => ($("play" + i).onclick = () => {
    let frames = v.frames; if (frames.length < 2) return;
    review = { frames, clip: v, time: frames[0].now, rate: 0.5, view: 0, back, side: frames[Math.floor(frames.length / 2)].ball.y > 0 ? 1 : -1 };
    ov.hidden = true; cut(); $("reel").hidden = false; $("playtitle").textContent = "#" + jersey(g.P[v.by]) + " · " + v.title; $("seek").value = 0; $("rate").textContent = "0.5×"; $("freeze").textContent = "暫停";
  }));
}
function closePlay() {
  if (!review) return; if (review.auto) return endClip(true);
  let cb = review.back; review = null; cut(); $("reel").hidden = true; archivePlays(cb);
}
$("leavePlay").onclick = closePlay;
$("angle").onclick = () => { if (review) { review.view = (review.view + 1) % 4; cut(); } };
$("rate").onclick = () => { if (!review) return; review.rate = review.rate === 1 ? 0.25 : review.rate * 2; $("rate").textContent = review.rate + "×"; };
$("freeze").onclick = () => { if (!review) return; review.paused = !review.paused; $("freeze").textContent = review.paused ? "播放" : "暫停"; };
$("seek").oninput = () => { if (!review) return; let f = review.frames; review.time = f[0].now + ((f.at(-1).now - f[0].now) * $("seek").value) / 1000; };
function showPlay(dt) {
  let r = review, f = r.frames, start = r.auto ? r.from : f[0].now, end = r.auto ? r.to : f.at(-1).now;
  if (r.auto) {
    if ((r.wait -= dt) > 0) return render(g, 0, false, null, dt);
    if (!r.began) { r.began = true; cut(); }
    // ramp down through the decisive moment
    r.rate = Math.abs(r.time - r.clip.time + 0.12) < 0.5 ? 0.26 : 0.85; r.time += dt * r.rate;
    if (r.time >= end) { if (++r.shot < r.views.length) { r.view = r.views[r.shot]; r.time = Math.max(start, r.clip.time - 1.25); cut(); } else return endClip(false); }
  } else { if (!r.paused) r.time += dt * r.rate; if (r.time > end) r.time = start; }
  let view = playback(g, f, r.time);
  render(view, r.paused ? 0 : dt * r.rate, false, { by: r.clip.by, rim: rimPlay(r.clip), view: r.view, side: r.side }, dt);
  const b = view.ball.z < 0.2 && !!view.owner; if (b && !r.hit) sfx.dribble(0.5); r.hit = b;
  if (view.net && r.net !== view.net.time && Math.abs(view.now - view.net.time) < 0.1) { r.net = view.net.time; if (view.net.dunk) { sfx.slam(); shake(0.6); } else sfx.swish(false); }
  if (!r.auto) { $("seek").value = ((r.time - start) * 1000) / (end - start); $("reelClock").textContent = fmt(Math.ceil(view.time)) + "　" + view.score.join(" : "); }
}
window.addEventListener("pagehide", checkpoint);

function home() {
  let quick = saved(false),
    career = saved(true);
  let link = (m, id, label) =>
    m
      ? button(
          id,
          "繼續" +
            label +
            "　Q" +
            m.q +
            "　" +
            fmt(Math.ceil(m.time)) +
            "　" +
            m.score.join(" : "),
          true,
        )
      : "";

  if (net.mode) { clientStop(); leave(); }
  menu = true;
  clear();
  Object.assign(TEAM[1], CLUBS0[1]);
  g = new Game(12, null, true);
  g.phase = "live";
  g.give(g.P[2]);
  g.ball = { x: -4, y: 2, z: 1 };
  page(
    "<h1>FIVE <b>/ 05</b></h1><h2>港灣籃球聯盟</h2><p>全場 5 對 5　 ·　 單人鎖定　 ·　 3D</p><div class=row>" +
      link(quick, "quickSave", "快速賽") +
      link(career, "careerSave", "生涯賽") +
      "</div><div class=panel>立即上場　<b>臺北潮汐　vs　高雄日曜</b><div class=row>" +
      length() +
      button("start", "快速比賽　→", true) +
      "</div></div><div class=row>" +
      button("career", c ? "繼續生涯　#" + (c.slot + 1) : "建立球員生涯") +
      button("online", "線上對戰", true) +
      button("guide", "操作說明") +
      button("model", "模型工坊") +
      button("setup", "設定") +
      "</div>",
    {
      ...(quick ? { quickSave: () => restore(quick) } : {}),
      ...(career ? { careerSave: () => restore(career) } : {}),
      start: () => start(null),
      career: () => (career ? restore(career) : c ? hub() : create()),
      online: () => online(),
      guide: () => guide(home),
      model: models,
      setup: () => settings(home),
    },
  );
}
// ---------------------------------------------------------------- online
let nick = ""; try { nick = localStorage.five05nick || ""; } catch {}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
async function online(msg = "") {
  page("<small>線上對戰 · 5 對 5</small><h2>連線中…</h2>", {});
  try { await connect(); } catch (e) { return page("<h2>連不上伺服器</h2><p>" + esc(e.message) + "</p>" + button("back", "返回", true), { back: home }); }
  let rooms = []; try { rooms = await listRooms(); } catch (e) { msg = msg || "讀取房間列表失敗：" + e.message; }
  page(
    "<small>線上對戰 · 5 對 5 · 第一人稱</small><h2>港灣籃球 線上</h2>" + (msg ? "<p><em>" + esc(msg) + "</em></p>" : "") +
      "<div class=row><input id=nick maxlength=12 placeholder=暱稱 value=\"" + esc(nick) + "\" style=\"flex:2;padding:10px;border-radius:8px;border:1px solid #ffffff2a;background:#0b1d2e;color:#fff;font:inherit\"></div>" +
      "<div class=panel><b>建立房間</b>　每隊 5 個位置，空位由 AI 補上<div class=row>" + length() + button("make", "建立", true) + "</div></div>" +
      "<div class=panel><b>輸入房號加入</b><div class=row><input id=code inputmode=numeric maxlength=6 placeholder=6 位數房號 style=\"padding:10px;border-radius:8px;border:1px solid #ffffff2a;background:#0b1d2e;color:#fff;font:inherit\">" + button("join", "加入") + "</div></div>" +
      "<div class=panel><b>開放中的房間</b>" + (rooms.length ? rooms.map((r) => "<div class=row>" + button("r" + r.code, esc(r.name) + " 的房間　" + r.code + "　" + (r.n || 1) + "/10 人　" + r.len + " 分鐘節") + "</div>").join("") : "<p>目前沒有房間，建立一個邀朋友吧。</p>") + "</div>" +
      "<div class=row>" + button("refresh", "重新整理") + button("back", "返回") + "</div>",
    {
      back: home, refresh: () => online(),
      make: async () => { const n = takeNick(); if (!n) return; try { await createRoom(n, +$("length").value); room(); } catch (e) { online(e.message); } },
      join: async () => { const n = takeNick(); if (!n) return; try { await joinRoom($("code").value.trim(), n); room(); } catch (e) { online(e.message); } },
      ...Object.fromEntries(rooms.map((r) => ["r" + r.code, async () => { const n = takeNick(); if (!n) return; try { await joinRoom(r.code, n); room(); } catch (e) { online(e.message); } }])),
    },
  );
}
function takeNick() { const v = $("nick").value.trim().slice(0, 12); if (!v) { $("nick").focus(); $("nick").placeholder = "請先輸入暱稱"; return ""; } nick = v; try { localStorage.five05nick = v; } catch {} return v; }
function room() {
  const draw = () => {
    const m = net.meta; if (!m) { stopWatch(); return online("房間已關閉（房主離開）"); }
    if (m.status === "play" && net.mode === "lobby") return joinMatch();
    if (m.status !== "lobby" || !ov.querySelector("#roomcode") && !ov.hidden && $("roomcode") === null && false) return;
    const host = m.host === net.uid, col = (t) => "<div style=flex:1><b>" + (t ? "高雄日曜（客）" : "臺北潮汐（主）") + "</b>" + [0, 1, 2, 3, 4].map((j) => { const k = t * 5 + j, v = net.seats[k]; return "<div class=row>" + button("s" + k, pos[j] + "　" + (v ? esc(v.name) + (v.uid === net.uid ? "（你）" : "") + (v.uid === m.host ? " ★" : "") : "AI 補位 · 點選入座")) + "</div>"; }).join("") + "</div>";
    page("<small>房號</small><h1 id=roomcode style=font-size:72px>" + net.code + "</h1><p>把房號給朋友，從「線上對戰」輸入即可加入。每節 " + m.len + " 分鐘，版本 " + VER + "。</p><div class=row style=align-items:flex-start>" + col(0) + col(1) + "</div><div class=row>" + (host ? length() + button("go", "開始比賽", true) : "<p>等待房主開始…</p>") + button("out", "離開房間") + "</div>",
      { out: () => { leave(); online(); }, go: () => hostGo(), ...Object.fromEntries([...Array(10)].map((_, k) => ["s" + k, () => sit(k)])) });
    if (host) { $("length").value = String(m.len); $("length").onchange = () => setLen(+$("length").value); }
  };
  let first = true; watchRoom(() => { if (first && !net.meta) return; first = false; draw(); });
}
async function hostGo() {
  stopWatch(); tape = new Tape(); minutes = net.meta.len; menu = false; done = false; clear(); Object.assign(TEAM[1], CLUBS0[1]);
  g = new Game(minutes, null, false); g.away = teams[1]; await hostStart(g);
  watchRoom(() => {}); queued = fx = null; boards("HARBOR LEAGUE"); cut(); resume(); g.flash("notice", "線上比賽開始 · 你是 #" + (g.u.i + 1));
}
function joinMatch() {
  stopWatch(); minutes = net.meta.len; menu = false; done = false; clear(); Object.assign(TEAM[1], CLUBS0[1]);
  g = clientStart(minutes, teams[1]); watchRoom(() => { if (!net.meta) clientLost("房主離開了，比賽中止"); else if (net.meta.status === "end" && !done) clientDone(); });
  boards("HARBOR LEAGUE"); cut(); resume(); g.flash("notice", "已加入線上比賽");
}
function clientDone() { done = true; frozen = true; hud.hidden = true; sfx.horn(); setTimeout(() => { if (net.buf?.length) { net.view = net.buf.at(-1).n + 5; clientFrame(0); } clientStop(); g.reward = "線上比賽結束"; stats(true); }, 900); }
function clientLost(t) { if (done) return; done = true; clientStop(); page("<h2>" + t + "</h2>" + button("back", "主畫面", true), { back: home }); }
function netPress(k, on) { // a guest only reports buttons; the host decides what they do
  if (frozen || !g.u.on) return;
  if (k === "shoot" && on) { charge = g.now; g.charging = true; sendEvent({ k, on: true }); return; }
  if (k === "shoot" && !on) { if (charge === null) return; const held = g.now - charge, w = g.window ? g.window() : 0.04, offset = held - 0.53; charge = null; g.charging = false; sendEvent({ k, on: false, fake: held < 0.15 ? 1 : 0, tm: Math.round((0.125 - Math.min(0.46, Math.abs(offset) * 0.8)) * 1000) / 1000, gr: Math.abs(offset) <= w && w > 0 ? 1 : 0, ea: offset < 0 ? 1 : 0 }); return; }
  sendEvent({ k, on: !!on });
}
function settings(back) {
  const opt = (id, on, t) => button(id, t + "　" + (on ? "開" : "關"), on), q = gfx.fixed ? gfx.q : "auto", set = (v) => { gfx.fixed = v !== "auto"; if (gfx.fixed) gfx.q = v; try { localStorage.setItem("five05.gfx", v); } catch {} settings(back); };
  page("<h2>設定</h2><div class=panel>畫質<div class=row>" + [["auto", "自動"], [2, "高"], [1, "中"], [0, "省電"]].map(([v, n]) => button("q" + v, n, q === v)).join("") + "</div><p>高畫質含地板倒影與近景模型。自動模式在持續低於 30 fps 時會降一級。</p></div><div class=panel>演出<div class=row>" + opt("sReplay", prefs.replay, "死球自動重播") + opt("sFollow", prefs.follow, "第一人稱自動追球") + opt("sSlow", prefs.slow, "關鍵慢動作") + opt("sSound", !prefs.mute, "音效") + "</div></div>" + button("back", "返回", true), {
    back, qauto: () => set("auto"), q2: () => set(2), q1: () => set(1), q0: () => set(0),
    sReplay: () => { prefs.replay = !prefs.replay; savePrefs(); settings(back); }, sFollow: () => { prefs.follow = !prefs.follow; savePrefs(); settings(back); }, sSlow: () => { prefs.slow = !prefs.slow; savePrefs(); settings(back); }, sSound: () => { prefs.mute = !prefs.mute; setMuted(prefs.mute); savePrefs(); settings(back); },
  });
}
function models() {
  page(
    "<h2>模型工坊</h2><p>載入自含材質 GLB 或 FBX。本次開啟期間有效。球場含籃架，長邊 X、寬 32 公尺。球員朝 +Z，動作需共用骨架。</p><div class=row>" +
      ["主隊", "客隊", "籃球", "球場", "動作"]
        .map(
          (n, i) =>
            "<label class=file>" +
            n +
            '<input type=file accept=".glb,.fbx" data-type="' +
            ["home", "away", "ball", "court", "motion"][i] +
            '"></label>',
        )
        .join("") +
      "</div><p id=status>Idle / Run / Guard / Dribble / Jump / Shoot</p>" +
      button("back", "返回"),
    { back: home },
  );
  ov.querySelectorAll("input").forEach(
    (el) =>
      (el.onchange = async () => {
        try {
          await replace(el.dataset.type, el.files[0]);
          $("status").textContent = el.files[0].name + " 載入完成";
        } catch (e) {
          $("status").textContent = "讀取失敗 " + e.message;
        }
      }),
  );
}
function guide(back) {
  page(
    "<h2>操作手冊</h2><div class=panel><p><b>WASD</b> 移動　<b>Shift</b> 衝刺／運球花式　<b>F</b> 壓低防守　<b>C</b> 視角<br><b>空白鍵</b> 按住投籃、綠區放開　<b>E</b> 傳球／要球　<b>Q</b> 掩護／背打／抄截<br><b>R</b> 換下　<b>T</b> 暫停　<b>Esc</b> 戰術板　支援手把（A 投籃　B 傳球　X 掩護背打　RB 花式）</p><p><b>終結</b>　帶球衝向籃框再按投籃，會依距離、身高與防守者選擇灌籃、歐洲步、轉身上籃、反手或拋投。跑動中停球是急停跳投；搖桿往籃框反方向拉是後仰。<b>輕點</b>投籃是假動作。</p><p><b>花式</b>　搖桿中立為換手或胯下，往側邊是變向或背後，往後是撤步，壓迫下往前是轉身。晃得開會讓防守者踉蹌甚至跌倒。</p><p><b>背打</b>　離框 6.9 公尺內持球按 Q 背身，推向籃框頂人；按投籃勾射，反方向後仰，按花式轉身過人。</p><p><b>地面指引</b>　綠色箭頭是拉開空間的站位，橘色箭頭代表切入路線有空檔，紅線連向你的對位。防守者雙腳先站定才會吹進攻犯規。</p><p><b>請戰</b>　第四節最後三分鐘或延長賽坐在板凳時，可主動請戰，代價是評價 4 與體力 8。</p></div>" +
      button("back", "返回", true),
    { back },
  );
}
function create() {
  page(
    "<h2>新人報到</h2><p>加入甲級的臺北潮汐，從輪替球員開始。甲級 10 隊打 18 輪雙循環，前四名進季後賽，最後一名降入乙級。上場時間由教練依你的表現和同位置的競爭決定，打不好會被下放發展聯盟。</p><div class=row><select id=slot>" +
      pos
        .map(
          (n, j) =>
            "<option value=" +
            j +
            ">" +
            n +
            " · " +
            [182, 190, 198, 205, 213][j] +
            " cm</option>",
        )
        .join("") +
      "</select><select id=build><option value=0>均衡型</option><option value=-1>靈巧型 −4cm</option><option value=1>高大型 +4cm</option></select></div><div class=row>" +
      button("ok", "簽約", true) +
      button("back", "取消") +
      "</div>",
    {
      back: home,
      ok: () => {
        let slot = +$("slot").value,
          build = +$("build").value;
        c = {
          slot,
          build,
          a: [
            72 - slot,
            73 - slot * 2,
            74 - slot * 2 - build * 5,
            73 - build * 2,
            67 + slot * 2 + build * 4,
          ],
          bench: true,
          xp: 0,
          role: 2,
          form: 0,
          season: 1,
          round: 0,
          history: [],
          league: newLeague(),
        };
        save();
        hub();
      },
    },
  );
}
function archive(season = c.season) {
  let rows = (c.games || []).filter((r) => r.season === season);
  let total = {};
  for (let r of rows)
    for (let [k, v] of Object.entries(r.s)) total[k] = (total[k] || 0) + v;
  let table = rows.length
    ? "<div class=scroll><table><tr>" +
      [
        "對戰",
        "比分",
        "分鐘",
        "分",
        "進板",
        "防板",
        "助",
        "抄",
        "帽",
        "失",
        "犯",
        "投籃",
        "三分",
        "罰球",
        "±",
        "評價",
      ]
        .map((k) => "<th>" + k + "</th>")
        .join("") +
      "</tr>" +
      [
        ...rows,
        {
          s: total,
          name: "合計",
          score: "—",
          grade: Math.round(
            rows.reduce((v, r) => v + r.grade, 0) / rows.length,
          ),
        },
      ]
        .map(
          ({ s, name, score, grade }) =>
            "<tr>" +
            [
              name,
              score,
              fmt(Math.round(s.sec)),
              s.pts,
              s.ore,
              s.dre,
              s.ast,
              s.stl,
              s.blk,
              s.to,
              s.pf,
              ...[
                ["fg", "fga"],
                ["three", "ta"],
                ["ft", "fta"],
              ].map(
                ([a, b]) =>
                  s[a] +
                  "/" +
                  s[b] +
                  " " +
                  (s[b] ? Math.round((100 * s[a]) / s[b]) + "%" : "–"),
              ),
              s.pm,
              Math.round(grade),
            ]
              .map((k) => "<td>" + k + "</td>")
              .join("") +
            "</tr>",
        )
        .join("") +
      "</table></div><p>場均 " +
      (total.pts / rows.length).toFixed(1) +
      " 分　" +
      ((total.ore + total.dre) / rows.length).toFixed(1) +
      " 籃板　" +
      (total.ast / rows.length).toFixed(1) +
      " 助攻</p>"
    : "<p>本季尚無新版比賽紀錄</p>";
  page(
    "<h2>第 " +
      season +
      " 季　個人技術統計</h2>" +
      table +
      "<div class=row>" +
      button("prev", "上一季") +
      button("next", "下一季") +
      button("return", "生涯中心", true) +
      "</div>",
    {
      prev: () => archive(season - 1),
      next: () => archive(season + 1),
      return: hub,
    },
    true,
  );
  $("prev").disabled = season <= 1;
  $("next").disabled = season >= c.season;
}
function migrate() { // older careers had six clubs and a trust meter
  if (!c || c.league) return;
  c.league = newLeague(); c.role = c.bench === false ? 4 : 2; c.form = 0; c.season = 1; delete c.w; delete c.trust; save();
}
const roleOf = () => ROLES[c.role ?? 2];
function standings(L, d) {
  const t = table(L, d), lead = t[0];
  return "<div class=scroll><table><tr><th>#</th><th style=text-align:left>" + DIVNAME[d] + "</th><th>勝</th><th>敗</th><th>勝差</th><th>得失分</th><th>連</th></tr>" + t.map((x, i) => "<tr" + (x.id === 0 ? " class=mint" : "") + "><td>" + (i + 1) + (d === "A" && i < 4 ? "<b>•</b>" : "") + "</td><td style=text-align:left>" + x.name + (d === "A" && i === t.length - 1 ? " <em>↓</em>" : d === "A" && i === t.length - 2 ? " <em>?</em>" : d === "B" && i === 0 ? " <b>↑</b>" : d === "B" && i === 1 ? " <b>?</b>" : "") + "</td><td>" + x.w + "</td><td>" + x.l + "</td><td>" + (((lead.w - x.w) + (x.l - lead.l)) / 2 || "–") + "</td><td>" + (x.pf - x.pa > 0 ? "+" : "") + (x.pf - x.pa) + "</td><td>" + (x.streak > 0 ? "連勝" + x.streak : x.streak < 0 ? "連敗" + -x.streak : "") + "</td></tr>").join("") + "</table></div><p style=font-size:12px>• 季後賽　↓ 降級　↑ 升級　? 升降級附加賽（甲級第 9 對乙級第 2）</p>";
}
function hub() {
  migrate(); const L = c.league; c.season = L.season;
  if (L.phase === "offseason") return offseason();
  const f = fixture(L), role = roleOf(), dev = c.role === 0, opp = f.opp !== undefined ? L.clubs[f.opp] : null, rv = rival(c, L), last = (c.games || []).filter((x) => x.season === c.season).slice(-5);
  const mins = last.length ? Math.round(last.reduce((n, x) => n + (x.s.sec || 0), 0) / last.length / 60) : 0;
  const play = dev ? devFixture(L) : null, canPlay = dev || ["league", "playoff", "promo"].includes(f.kind);
  const po = L.po ? "<div class=panel><b>季後賽</b>　" + L.po.series.map((x) => x.name + "：" + x.ids.map((i) => (i >= 0 ? L.clubs[i].name : "待定")).join(" vs ") + "（" + x.wins.join("–") + "）" + (x.win !== undefined ? " → " + L.clubs[x.win].name : "")).join("　") + "</div>" : "";
  page(
    "<small>第 " + L.season + " 季　" + DIVNAME[divOf(L, 0)] + "</small><h2>" + pos[c.slot] + "　·　" + role.name + "<span style=font-size:15px;color:#9fb6ca>　預計 " + role.min + " 分鐘</span></h2>" +
      "<p>" + role.note + "。近 5 場平均上場 " + mins + " 分鐘　·　狀態 " + (c.form > 0 ? "+" : "") + (c.form || 0).toFixed(2) + "<br>同位置競爭：你 OVR <b>" + ovr(c.a) + "</b>　vs　" + rv.name + " OVR " + rv.ovr + "</p>" +
      (c.coach ? "<div class=panel>" + c.coach + "</div>" : "") +
      "<div class=panel><b>下一場</b>　" + (dev ? play.label + "　vs　" + play.name + "<br><span style=font-size:13px>一軍本輪：" + f.label + (opp ? "　vs　" + opp.name : "") + "（自動模擬）</span>" : f.label + (opp ? "　" + (f.home ? "主場" : "客場") + "　vs　<b>" + opp.name + "</b>" : "")) + "</div>" +
      standings(L, divOf(L, 0)) + po +
      "<div class=row>" + attrs.map((n, i) => button("up" + i, n + " " + c.a[i] + " ＋")).join("") + "</div><p>成長點 <b>" + c.xp + "</b>，提升一級消耗 2 點，最高 99。</p>" +
      "<div class=row>" + length() + (canPlay ? button("go", dev ? "出戰發展聯盟" : "迎戰 " + opp.name, true) + button("sim", "快速模擬本場") : button("sim", f.kind === "bye" ? "本輪輪空 · 繼續" : "模擬到下一階段", true)) + "</div><div class=row>" + button("back", "返回") + button("archive", "賽季數據") + button("other", DIVNAME[divOf(L, 0) === "A" ? "B" : "A"] + "戰績") + button("new", "重建") + "</div>",
    {
      go: () => start(c), sim: quickSim, archive: () => archive(), back: home,
      other: () => page("<h2>" + DIVNAME[divOf(L, 0) === "A" ? "B" : "A"] + "</h2>" + standings(L, divOf(L, 0) === "A" ? "B" : "A") + button("back", "返回", true), { back: hub }),
      new: () => { if (confirm("簽約後會覆蓋生涯，繼續？")) create(); },
    },
  );
  c.a.forEach((v, i) => { const b = $("up" + i); b.disabled = c.xp < 2 || v >= 99; b.onclick = () => { c.xp -= 2; c.a[i]++; save(); hub(); }; });
}
function offseason() {
  const L = c.league, champ = L.clubs[L.po.champ], p = L.promo, tideRank = L.final[divOf(L, 0)].indexOf(0) + 1, rows = (c.games || []).filter((x) => x.season === L.season && !x.dev), avg = (k) => (rows.length ? (rows.reduce((n, x) => n + (k === "reb" ? x.s.ore + x.s.dre : x.s[k] || 0), 0) / rows.length).toFixed(1) : "0");
  const award = rows.length >= 8 && +avg("pts") >= 20 ? "年度第一隊" : c.role === 3 && rows.length >= 8 && +avg("pts") >= 11 ? "年度最佳第六人" : L.season === 1 && rows.length >= 8 && +avg("pts") >= 10 ? "年度最佳新秀" : "";
  page("<small>第 " + L.season + " 季結束</small><h2>總冠軍：" + champ.name + (L.po.champ === 0 ? "　🏆" : "") + "</h2><p>臺北潮汐 " + DIVNAME[divOf(L, 0)] + "第 " + tideRank + " 名。附加賽：" + L.clubs[p.ids[0]].name + " " + (p.sc ? p.sc.join("–") : "") + " " + L.clubs[p.ids[1]].name + "</p><div class=panel>你的賽季：" + rows.length + " 場　" + avg("pts") + " 分　" + avg("reb") + " 板　" + avg("ast") + " 助　角色 " + roleOf().name + (award ? "<br><b>獲獎：" + award + "</b>" : "") + "</div>" + button("next", "進入第 " + (L.season + 1) + " 季", true),
    { next: () => { const notes = rollover(L); if (award) c.xp += 6; c.xp += 4; c.season = L.season; c.coach = "新賽季：" + notes.join("，") + "。"; save(); hub(); } });
}
// the player's line goes into the record and the coach takes another look at the depth chart
function book(line, us, them, name, dev) {
  const L = c.league, xp = Math.max(1, Math.floor((line.grade - 45) / 8 + (line.pts + 2 * line.ast + line.reb) / 6));
  c.xp += xp; c.round++;
  (c.games ??= []).push({ season: L.season, name: (dev ? "發展 · " : "") + name, score: us + "–" + them, grade: line.grade, dev, s: { pts: line.pts, ast: line.ast, ore: 0, dre: line.reb, stl: line.stl || 0, blk: line.blk || 0, to: line.to, fg: line.fg, fga: line.fga, three: line.three || 0, ta: line.ta || 0, ft: line.ft || 0, fta: line.fta || 0, pf: line.pf || 0, pm: line.pm, sec: line.sec } });
  c.history.push((dev ? "[發展] " : "") + name + " " + us + "–" + them);
  const r = ladder(c, L, { ...line, dev }); return { xp, ...r };
}
function quickSim() {
  const L = c.league, f = fixture(L), R = rng(Date.now() % 1e9), dev = c.role === 0;
  if (!dev && !["league", "playoff", "promo"].includes(f.kind)) { advance(L, null); save(); return hub(); }
  const line = quickLine(c, R, dev), them = Math.round(100 + (R() - 0.5) * 24), us = Math.round(them + (R() - 0.48) * 26 + (line.grade - 55) * 0.25) || them + 1;
  const res = [us === them ? us + 1 : us, them];
  let name;
  if (dev) { name = devFixture(L).name; advance(L, null); } else { name = L.clubs[f.opp].name; advance(L, res); }
  const b = book(line, res[0], res[1], name, dev); g.reward = "模擬 " + name + " " + res.join("–") + "　" + Math.round(line.sec / 60) + " 分鐘 " + line.pts + " 分";
  save(); page("<h2>" + (res[0] > res[1] ? "勝" : "敗") + "　" + res.join(" – ") + "</h2><p>vs " + name + "　你上場 " + Math.round(line.sec / 60) + " 分鐘：" + line.pts + " 分 " + line.reb + " 板 " + line.ast + " 助，評分 " + line.grade + "　成長點 +" + b.xp + "</p><div class=panel>" + b.msg + (b.moved ? "<br><b>角色變動：" + roleOf().name + "</b>" : "") + "</div>" + button("ok", "回生涯中心", true), { ok: hub });
}
const power = [0, 1, -3, 4, -1, 3], CLUBS0 = [null, { ...TEAM[1] }];
function start(career) {
  if (saved(career) && !confirm("開始新比賽會覆蓋同模式的場中進度，繼續？"))
    return;
  tape = new Tape();
  checkpointAt = -1;
  minutes = +$("length").value;
  menu = false;
  done = false;
  clear();
  let st = [0, power[1]], away = teams[1], kit = CLUBS0[1];
  if (career) {
    const L = career.league, f = fixture(L), dev = career.role === 0;
    career.bench = !dev && career.role < 4; career.dev = dev;
    if (dev) { const d = devFixture(L); st = [-4, -6]; away = d.name; kit = { name: "RISE", main: "#3b3f46", dark: "#24272c", trim: "#f2b33d" }; }
    else { const o = L.clubs[f.opp]; st = [L.clubs[0].r, o.r]; away = o.name; kit = { name: o.en, main: o.main, dark: o.dark, trim: o.trim }; career.fix = { opp: f.opp, kind: f.kind }; }
  }
  Object.assign(TEAM[1], kit, { num: "#fff6e4" });
  g = new Game(minutes, career, false, st);
  g.away = away;
  queued = fx = null;
  lastCut = -99;
  seenClip = 0;
  boards("HARBOR LEAGUE");
  cut();
  checkpoint();
  resume();
}
function* seasonRound(n) { // the other four clubs play out possession by possession, a slice per frame
  const res = [];
  for (let k of [1, 2]) {
    let a = 1 + ((n - 1 + k) % 5), b = 1 + ((n + 4 - k) % 5), m = new Game(minutes, null, true, [power[a], power[b]]), i = 0;
    while (m.phase !== "end") { m.step(1 / 30); if (++i % 160 === 0) yield; }
    res.push(m.score[0] > m.score[1] ? a : b);
  }
  return res;
}
function finish() {
  if (done) return;
  if (net.mode === "host") hostEnd(g);
  done = true; queued = null; fx = null; slowT = 0; reset(); frozen = true;
  const won = g.score[0] > g.score[1]; hud.hidden = true; ov.hidden = true;
  sfx.horn(); sfx.roar(won ? 1 : 0.6); setTimeout(() => sfx.roar(0.9), 900); boards(won ? "TIDE WINS" : "FINAL"); g.celebrate(0); cut();
  finale = { t: 0, mvp: g.mvp, won, work: null };
  cine.hidden = false; cine.classList.add("box"); $("final").innerHTML = (won ? "勝利" : "終場") + "　" + g.score.join(" – ") + "<small>" + teams[0] + "　vs　" + g.away + (g.q > 4 ? "　延長 " + (g.q - 4) : "") + "</small>"; $("final").hidden = false; $("skipcut").hidden = false;
}
function finaleTick(dt) {
  const f = finale; f.t += dt; g.celebrate(Math.min(dt, 0.05)); murmur(1.1, dt);
  if (f.work && !f.res) { const t0 = performance.now(); while (performance.now() - t0 < 7) { const x = f.work.next(); if (x.done) { f.res = x.value; break; } } }
  if (f.t > 3.6 && f.t < 90 && !f.card) { f.card = true; const p = g.P[f.mvp], x = p.s, el = $("mvp"); el.className = "t" + p.t; el.innerHTML = "<small>本場最佳球員</small><h3>#" + jersey(p) + "　" + pos[p.j] + (p === g.u ? "　你" : "") + "</h3><dl>" + [["得分", x.pts], ["籃板", x.ore + x.dre], ["助攻", x.ast], ["投籃", x.fg + "/" + x.fga], ["三分", x.three + "/" + x.ta], ["正負值", (x.pm > 0 ? "+" : "") + x.pm]].map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>").join("") + "</dl>"; el.hidden = false; $("final").hidden = true; sfx.whoosh(); }
  render(g, Math.min(dt, 0.05), false, { finale: f }, dt);
  if (f.t > 10.5) { if (!f.work || f.res) return settleUp(); $("skipcut").textContent = "結算同輪賽事…"; }
}
function settleUp() {
  const f = finale; finale = null; cine.classList.remove("box"); for (const k of ["mvp", "final", "skipcut"]) $(k).hidden = true; $("skipcut").textContent = "略過　▸"; $("big").classList.remove("go"); $("big").textContent = ""; wipe();
  if (!g.c) { removeMatch(false); return stats(true); }
  const u = g.u.s, L = c.league, sec = displaySeconds(g.P.filter((p) => !p.t)).get(g.u), dev = !!c.dev;
  if (!dev) advance(L, [g.score[0], g.score[1]]); else advance(L, null);
  const b = book({ grade: Math.round(g.grade), sec, pts: u.pts, ast: u.ast, reb: u.ore + u.dre, to: u.to, pm: u.pm, fg: u.fg, fga: u.fga, three: u.three, ta: u.ta, stl: u.stl, blk: u.blk, ft: u.ft, fta: u.fta, pf: u.pf }, g.score[0], g.score[1], g.away, dev);
  c.chem = Math.round(g.chem);
  g.reward = "成長點 +" + b.xp + "　" + (b.moved ? "角色變動：" + roleOf().name : roleOf().name) + "　" + b.msg;
  save(); removeMatch(true); stats(true);
}
function stats(end = false) {
  let both = [0, 1].map((t) => g.P.filter((p) => p.t === t));
  let seconds = new Map(both.flatMap((team) => [...displaySeconds(team)]));
  let totals = both.map((team) => {
    let sum = {};
    for (let p of team)
      for (let [k, v] of Object.entries(p.s)) sum[k] = (sum[k] || 0) + v;
    return sum;
  });
  let report = totals.map((s, t) => {
    let sum = both[t].reduce((n, p) => n + seconds.get(p), 0);
    return (
      '<div class="summary">' +
      (t ? g.away : teams[0]) +
      "　<b>" +
      s.pts +
      " 分</b>　" +
      fmt(sum) +
      " 累計上場　投籃 " +
      s.fg +
      "/" +
      s.fga +
      "　抄截 " +
      s.stl +
      "　估計回合 " +
      (s.fga + 0.44 * s.fta - s.ore + s.to).toFixed(1) +
      "</div>"
    );
  });
  let log = g.subs
    .filter((m) => m.out === g.u.i || m.into === g.u.i)
    .map(
      (m) =>
        "<div>" +
        (m.q > 4 ? "OT" + (m.q - 4) : "Q" + m.q) +
        "　" +
        fmt(Math.ceil(m.time)) +
        "　" +
        (m.out === g.u.i
          ? m.reason + " ↓　由 #" + (m.into + 1) + " 接替"
          : "上場 ↑　換下 #" + (m.out + 1)) +
        "</div>",
    )
    .join("");

  let pct = (a, b) =>
    a + "/" + b + " " + (b ? Math.round((100 * a) / b) + "%" : "–");
  page(
    "<h2>" +
      (end ? "終場" : "技術統計") +
      "　" +
      g.score.join(" : ") +
      "　<b>評價 " +
      Math.round(g.grade) +
      "</b></h2>" +
      (g.reward || "") +
      "<details><summary>我的輪換紀錄　·　" +
      fmt(seconds.get(g.u)) +
      " 上場　" +
      g.u.s.pf +
      " 犯</summary>" +
      (log || "尚未換人") +
      "</details>" +
      '<div class="scroll boxscore"><table><thead><tr>' +
      [
        "球員",
        "時間",
        "得分",
        "進板",
        "防板",
        "助",
        "抄",
        "帽",
        "失",
        "犯",
        "投籃",
        "三分",
        "罰球",
        "±",
        "效率",
      ]
        .map((x) => "<th>" + x + "</th>")
        .join("") +
      "</tr></thead><tbody>" +
      both
        .map(
          (team, t) =>
            '<tr><td colspan=15 class="teamrow">' +
            report[t] +
            "</td></tr>" +
            team
              .map((p) => {
                let s = p.s;
                return (
                  '<tr class="' +
                  (p === g.u ? "mint" : "") +
                  '">' +
                  [
                    (p.on ? "● " : "") + pos[p.j] + " #" + (p.i + 1),
                    fmt(seconds.get(p)),
                    s.pts,
                    s.ore,
                    s.dre,
                    s.ast,
                    s.stl,
                    s.blk,
                    s.to,
                    s.pf,
                    pct(s.fg, s.fga),
                    pct(s.three, s.ta),
                    pct(s.ft, s.fta),
                    s.pm,
                    s.pts +
                      s.ore +
                      s.dre +
                      s.ast +
                      s.stl +
                      s.blk -
                      s.to -
                      s.fga +
                      s.fg -
                      s.fta +
                      s.ft,
                  ]
                    .map((v) => "<td>" + v + "</td>")
                    .join("") +
                  "</tr>"
                );
              })
              .join(""),
        )
        .join("") +
      "</tbody></table></div>" +
      "<p>" +
      g.events.slice(-7).join("　·　") +
      "</p>" +
      '<div class=row style="margin:0;flex:none">' +
      button("films", "精彩回合") +
      button("back", end ? (g.c ? "生涯中心" : "主畫面") : "返回", true) +
      "</div>",
    {
      films: () => archivePlays(() => stats(end)),
      back: end ? (g.c ? hub : home) : pause,
    },
    true,
  );
}
function pause() {
  if (finale || review) return;
  if (net.mode) { if (net.mode === "host") reset(); return page("<small>線上比賽進行中 · 房號 " + net.code + "</small><h2>" + g.score.join(" : ") + "</h2><p>線上比賽不會暫停" + (net.mode === "host" ? "。你是房主，離開會讓比賽結束；分頁切到背景時瀏覽器可能讓比賽變慢，請保持在前景。" : "。離開後由 AI 接手你的球員。") + "</p>" + button("cont", "回到比賽", true) + button("quit", "離開比賽"), { cont: resume, quit: () => { if (net.mode === "host") hostEnd(g); home(); } }); }
  if (menu || g.phase === "end") return;
  checkpoint();
  page(
    "<h2>戰術板　" +
      g.score.join(" : ") +
      "</h2><p>主隊暫停 " +
      g.timeouts[0] +
      "　客隊暫停 " +
      g.timeouts[1] +
      "　團犯 " +
      g.fouls.join(" / ") +
      "</p><div class=row>" +
      ["均衡", "快速切入", "五外拉開"]
        .map((n, i) => button("a" + i, n, g.play === i))
        .join("") +
      "</div><div class=row>" +
      ["盯人", "緊迫", "區域"]
        .map((n, i) => button("d" + i, n, g.def === i))
        .join("") +
      "</div><div class=row>" +
      button("continue", "回到比賽", true) +
      button("box", "數據") +
      button("rest", g.rest ? "取消換下" : "申請下場") +
      button("help", "操作") +
      button("films", "精彩回合") +
      button("setup", "設定") +
      button("saveLeave", "儲存並離場") +
      button("exit", "放棄比賽") +
      "</div>",
    {
      continue: resume,
      box: () => stats(),
      rest: () => {
        g.action("rest");
        resume();
      },
      help: () => guide(pause),
      films: () => archivePlays(pause),
      setup: () => settings(pause),
      saveLeave: () => {
        if (checkpoint()) home();
        else alert("儲存失敗，請檢查瀏覽器空間。比賽仍保留。");
      },
      exit: () => {
        if (confirm("放棄這場比賽並移除場中進度？")) {
          removeMatch(g.c);
          home();
        }
      },
    },
  );
  for (let i = 0; i < 3; i++) {
    $("a" + i).onclick = () => {
      g.play = i;
      pause();
    };
    $("d" + i).onclick = () => {
      g.def = i;
      pause();
    };
  }
}
function resume() {
  frozen = false;
  ov.hidden = true;
  hud.hidden = false;
  setView(view, true); if (!look.live) faceCourt();
  last = performance.now();
  acc = 0;
  update();
}
function reset() {
  charge = null;
  g.charging = false;
  if (g.u.act?.charge) g.u.act = null;
  pointer = null;
  for (let b of pads) b.pid = null;
  held = false;
  joy = [0, 0];
  $("knob").style.transform = "";
  for (let k in keys) keys[k] = false;
  document
    .querySelectorAll(".active")
    .forEach((e) => e.classList.remove("active"));
}
let heard, heardF, heardW, heardB, heardQ, stepAt = 0, beat = 0;
for (let k of ["pointerdown", "keydown"])
  window.addEventListener(k, unlock, { passive: true });
function listen(dt) { // one-shot sounds come from state changes, so fast-forward stays quiet
  const f = g.fly, o = g.owner;
  if (g.net && heard !== g.net) { heard = g.net; if (!g.net.dunk) { sfx.swish(g.net.green); sfx.roar(g.net.side === g.dir(0) ? 0.4 : 0.18); } buzz(g.net.green ? [18, 30, 18] : 14, 0.35); if (!g.net.dunk) boards("HARBOR LEAGUE"); }
  if (f !== heardF) { if (f?.kind === "bounce" && !f.block) sfx.rim(); heardF = f; }
  if (g.whistle && heardW !== g.whistle) { heardW = g.whistle; sfx.whistle(); }
  if (g.bounced && heardB !== g.bounced) { heardB = g.bounced; sfx.dribble(0.5); }
  if (heardQ !== undefined && heardQ !== g.q) sfx.horn(); heardQ = g.q;
  if (o && (o.mode === "dribble" || o.mode === "post")) { const x = o.ph; if (beat < 0.5 && x >= 0.5) sfx.dribble(0.75); beat = x; } else beat = 0;
  if ((stepAt -= dt) < 0) { stepAt = 0.16 + Math.random() * 0.3; if (g.A.some((p) => Math.abs((p.lastSpeed || 0) - Math.hypot(p.vx, p.vy)) > 0.12 && p.lastSpeed > 2)) sfx.squeak(); }
  murmur(Math.min(1, 0.12 + g.hype * 0.3 + (g.q >= 4 && g.time < 60 ? 0.25 : 0)), dt);
}
// ---------------------------------------------------------------- first person
const VIEWS = ["fp", "tv", "rear"], VIEWNAME = { fp: "第一人稱", tv: "轉播視角", rear: "背後視角" };
let view = "fp", lookAt = 0, sens = 0.0024;
try { view = VIEWS.includes(localStorage.five05view) ? localStorage.five05view : "fp"; sens = +localStorage.five05sens || sens; } catch {}
function setView(v, quiet) {
  view = v; g.rear = v === "rear"; look.fp = v === "fp"; try { localStorage.five05view = v; } catch {}
  if (v !== "fp" && document.pointerLockElement) document.exitPointerLock?.();
  cut(); reset(); if (!quiet) g.flash("notice", VIEWNAME[v] + (v === "fp" ? (touch ? " · 右半邊拖曳轉頭" : " · 點畫面鎖定滑鼠轉頭") : ""));
  $("aim").hidden = $("radar").hidden = v !== "fp"; $("cam").textContent = VIEWNAME[v];
}
function faceCourt(to) { // turn the head toward the play: the ball, or our basket when we have it
  const u = g.u, b = to || (g.owner === u ? { x: g.dir(u.t) * 12.45, y: 0 } : g.ball);
  look.yaw = Math.atan2(b.x - u.x, b.y - u.y); look.pitch = -0.14;
}
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const anyKey = () => ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown"].some((k) => keys[k]) || Math.hypot(joy[0], joy[1]) > 0.2 || Math.hypot(pad.x, pad.y) > 0.2;
function turn(dx, dy) { look.yaw = wrapA(look.yaw - dx); look.pitch = Math.max(-1.25, Math.min(0.95, look.pitch - dy)); lookAt = g.now; }
function steer(dt) { // the view follows the play by itself; a hand on the mouse or screen pauses it for a moment
  const u = g.u; if (view !== "fp" || !u.on || frozen) return;
  const rimP = { x: g.dir(u.t) * 12.45, y: 0 }, mine = g.owner === u, shooting = u.act?.shot || (g.phase === "free" && g.ft === u) || (charge !== null && mine);
  const idle = g.now - lookAt > (shooting ? 0 : 1.1);
  if (!shooting && (!prefs.follow || !idle)) return;
  let to, rate;
  if (shooting) { to = rimP; rate = 8; }
  else if (g.phase === "dead" && g.inbound === u) { to = { x: 0, y: 0 }; rate = 3; }
  else if (mine) { // with the ball: face your basket, but keep the closest defender in the corner of the eye
    to = rimP; rate = 2.4;
  } else if (g.fly?.kind === "shot" || g.phase === "air" || g.phase === "board") { to = g.ball; rate = 4.5; }
  else { // without it: the ball, nudged toward your own man on defense so you see both
    const m = g.off !== u.t && g.match ? g.match(u) : null, b = g.ball; to = m && D2(m, u) < 7 ? { x: b.x * 0.7 + m.x * 0.3, y: b.y * 0.7 + m.y * 0.3 } : b; rate = 3.4;
  }
  const want = Math.atan2(to.x - u.x, to.y - u.y), k = Math.min(1, dt * rate); look.yaw = wrapA(look.yaw + wrapA(want - look.yaw) * k);
  const d = Math.hypot(to.x - u.x, to.y - u.y) || 1, high = shooting ? Math.atan2(3.05 - u.h * 0.94, d) * 0.8 : g.ball.z > 2.6 && !mine ? Math.atan2(g.ball.z - u.h * 0.94, d) * 0.6 : -0.2;
  look.pitch += (high - look.pitch) * Math.min(1, dt * (shooting ? 8 : 2.5));
}
const D2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// ---------------------------------------------------------------- first-person HUD: who is where, where the ball is, what to press
const marks = [...Array(10)].map(() => { const e = document.createElement("div"); e.className = "mk"; e.hidden = true; $("hud").append(e); return e; }), ballMark = (() => { const e = document.createElement("div"); e.id = "ballmk"; e.hidden = true; $("hud").append(e); return e; })(), bumpMark = (() => { const e = document.createElement("div"); e.id = "bumpmk"; e.hidden = true; $("hud").append(e); return e; })();
function edge(sc, el, text) { // put a marker on screen, or pin it to the edge with an arrow when it is out of view
  const W = innerWidth, H = innerHeight, m = 46; let x = sc.x, y = sc.y, out = sc.behind || x < m || x > W - m || y < m || y > H - m;
  if (out) { let dx = sc.cx, dy = -sc.cy; if (sc.behind) { dx = -dx; dy = -dy; if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) dy = 1; } const a = Math.atan2(dy, dx), cx = W / 2, cy = H / 2, s = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6)); x = cx + Math.cos(a) * s; y = cy + Math.sin(a) * s; el.style.setProperty("--a", a + "rad"); }
  el.classList.toggle("out", out); el.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)"; if (el.textContent !== text) el.textContent = text; el.hidden = false;
}
function fpHud() {
  const on = view === "fp" && look.on && !frozen, u = g.u;
  if (!on) { marks.forEach((e) => (e.hidden = true)); ballMark.hidden = bumpMark.hidden = true; $("prompt").hidden = true; return; }
  const guard = g.off !== u.t && g.match ? g.match(u) : null;
  g.A.filter((p) => p !== u).slice(0, 10).forEach((p, i) => { const e = marks[i], sc = screenAt(p.x, p.h + 0.32 + (p.lift || 0), p.y); e.className = "mk t" + (p.t === u.t ? "m" : "o") + (p === g.owner ? " ball" : "") + (p === guard ? " man" : ""); edge(sc, e, "#" + jersey(p)); if (sc.behind && p.t === u.t && p !== g.owner) e.hidden = true; });
  for (let i = g.A.length - 1; i < 10; i++) marks[i].hidden = true;
  const b = g.ball, held = g.owner === u, bs = screenAt(b.x, Math.max(0.3, b.z), b.y); if (held) ballMark.hidden = true; else edge(bs, ballMark, g.owner ? "球 · #" + jersey(g.owner) : "球");
  const bump = u.blockAt > g.now - 0.6 ? g.P[u.blockBy] : null; if (bump) { edge(screenAt(bump.x, 1.2, bump.y), bumpMark, "被 #" + jersey(bump) + " 擋住"); } else bumpMark.hidden = true;
  const T = touch, own = held || (g.phase === "free" && g.ft === u), att = g.off === u.t;
  $("prompt").hidden = false;
  $("prompt").innerHTML = own ? (T ? "按住<b>投籃</b>到綠區放開　<b>傳球</b> 給準星附近隊友　<b>花式</b> 運球過人" : "按住 <b>空白</b> 投籃、綠區放開　<b>E</b> 傳給準星附近隊友　<b>Shift</b> 運球花式　<b>Q</b> 背打")
    : att ? (T ? "<b>要球</b> 跟持球隊友要球　<b>空切</b> 衝向籃下" : "<b>E</b> 要球　<b>空白</b> 空切　<b>Q</b> 幫隊友掩護")
    : (T ? "<b>防守</b> 壓低貼人　<b>抄截</b>　<b>封阻</b>" : "<b>F</b> 壓低貼防（" + (guard ? "你的人 #" + jersey(guard) : "盯人") + "）　<b>Q</b> 抄截　<b>空白</b> 封阻");
}

const canvasEl = () => document.querySelector("canvas");
document.addEventListener("mousemove", (e) => { if (document.pointerLockElement && view === "fp" && !frozen) turn(e.movementX * sens, e.movementY * sens); });
document.addEventListener("pointerdown", (e) => { if (e.target === canvasEl() && e.pointerType === "mouse" && view === "fp" && !frozen && !menu && !document.pointerLockElement) canvasEl().requestPointerLock?.(); });
let lookTouch = null;
window.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" || view !== "fp" || frozen || lookTouch || e.target !== canvasEl() || e.clientX < innerWidth * 0.38) return; lookTouch = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
window.addEventListener("pointermove", (e) => { if (!lookTouch || e.pointerId !== lookTouch.id) return; turn((e.clientX - lookTouch.x) * 0.0065, (e.clientY - lookTouch.y) * 0.0055); lookTouch.x = e.clientX; lookTouch.y = e.clientY; });
for (const k of ["pointerup", "pointercancel"]) window.addEventListener(k, (e) => { if (lookTouch?.id === e.pointerId) lookTouch = null; });
function radar() {
  const cv = $("radar"); if (cv.hidden) return; const x = cv.getContext("2d"), W = cv.width, H = cv.height, u = g.u, s = W / 32;
  x.clearRect(0, 0, W, H); x.save(); x.translate(W / 2, H / 2); x.beginPath(); x.arc(0, 0, W / 2 - 1, 0, 7); x.fillStyle = "#04101ccc"; x.fill(); x.clip(); x.rotate(look.yaw + Math.PI);
  x.translate(-u.x * s, -u.y * s); x.strokeStyle = "#ffffff55"; x.lineWidth = 1.2; x.strokeRect(-14 * s, -7.5 * s, 28 * s, 15 * s); x.beginPath(); x.moveTo(0, -7.5 * s); x.lineTo(0, 7.5 * s); x.stroke();
  for (const sd of [-1, 1]) { x.beginPath(); x.arc(sd * 12.45 * s, 0, 6.75 * s, sd > 0 ? Math.PI / 2 : -Math.PI / 2, sd > 0 ? Math.PI * 1.5 : Math.PI / 2); x.stroke(); x.fillStyle = sd === g.dir(u.t) ? "#45f5cd" : "#ff7a52"; x.beginPath(); x.arc(sd * 12.45 * s, 0, 3, 0, 7); x.fill(); }
  for (const p of g.A) { x.fillStyle = p === u ? "#ffffff" : p.t === u.t ? "#45f5cd" : "#ff6a3d"; x.beginPath(); x.arc(p.x * s, p.y * s, p === u ? 4.2 : 3.4, 0, 7); x.fill(); }
  x.fillStyle = "#ffb03a"; x.beginPath(); x.arc(g.ball.x * s, g.ball.y * s, 2.4, 0, 7); x.fill(); x.restore();
  x.fillStyle = "#fff"; x.beginPath(); x.moveTo(W / 2, H / 2 - 9); x.lineTo(W / 2 - 5, H / 2 + 1); x.lineTo(W / 2 + 5, H / 2 + 1); x.fill();
}
$("cam").onclick = () => setView(VIEWS[(VIEWS.indexOf(view) + 1) % 3]);
function press(k, on) {
  if (net.mode === "client") return netPress(k, on);
  if (frozen || !g.u.on) return;
  if (k === "run") {
    held = on;
    if (on) g.action("cross");
    return;
  }
  if (k === "shoot" && on && g.phase === "live" && g.off === g.u.t && g.owner !== g.u)
    return g.action("cut");
  if (k === "shoot") {
    if (on && g.phase === "free" && (g.ft !== g.u || g.wait <= 0.2)) return;
    if (on && (g.owner === g.u || (g.ft === g.u && g.phase === "free"))) {
      if (g.u.act?.shot) return;
      charge = g.now; g.charging = true; g.gather(stickNow()); return;
    }
    if (!on && charge !== null) {
      const held = g.now - charge, rim = g.u.act?.shot;
      // a tap is a fake, unless he is already on his way up to the rim
      if (held < 0.15 && !rim && g.phase === "live" && g.owner === g.u) { charge = null; g.charging = false; return g.action("pump"); }
      let offset = held - 0.53;
      g.greenAt = g.now; g.green = Math.abs(offset) <= g.window() && g.window() > 0; g.early = offset < 0; g.charging = false; g.timing = 0.125 - Math.min(0.46, Math.abs(offset) * 0.8); charge = null;
      if (g.owner === g.u || g.phase === "free") g.action(k);
      return;
    }
  }
  if (on) g.action(k);
}
const pad = { x: 0, y: 0, b: [] };
function stickNow() {
  let k = (code) => +!!keys[code], x = joy[0] + pad.x + k("KeyD") - k("KeyA") + k("ArrowRight") - k("ArrowLeft"), y = joy[1] + pad.y + k("KeyS") - k("KeyW") + k("ArrowDown") - k("ArrowUp");
  if (view === "fp" && look.on) { // forward is where you look
    x -= k("ArrowRight") - k("ArrowLeft"); const f = -y, r = x, a = look.yaw; x = f * Math.sin(a) - r * Math.cos(a); y = f * Math.cos(a) + r * Math.sin(a);
  } else if (g.rear) { const d = g.dir(0); [x, y] = [-d * y, d * x]; }
  return { x, y };
}
function gamepad() {
  const p = navigator.getGamepads?.()[0]; if (!p) { pad.x = pad.y = 0; return; }
  const z = (v) => (Math.abs(v) > 0.18 ? v : 0); pad.x = z(p.axes[0] || 0); pad.y = z(p.axes[1] || 0); if (view === "fp" && (z(p.axes[2] || 0) || z(p.axes[3] || 0))) turn(z(p.axes[2]) * 0.05, z(p.axes[3]) * 0.035);
  [[0, "shoot"], [1, "pass"], [2, "play"], [5, "run"], [3, "time"]].forEach(([i, k]) => { const on = !!p.buttons[i]?.pressed; if (on !== !!pad.b[i]) { pad.b[i] = on; if (on) unlock(); press(k, on); } });
  const st = !!p.buttons[9]?.pressed; if (st && !pad.b[9]) frozen ? $("continue") && resume() : pause(); pad.b[9] = st; pad.guard = !!p.buttons[4]?.pressed || !!p.buttons[6]?.pressed;
}
let map = {
  Space: "shoot",
  KeyE: "pass",
  KeyQ: "play",
  KeyR: "rest",
  KeyT: "time",
};
window.onkeydown = window.onkeyup = (e) => {
  let on = e.type === "keydown";
  if (e.repeat) return;
  if (finale) {
    if (on && /Escape|Space|Enter/.test(e.code)) finale.t = 99;
    return;
  }
  if (review) {
    if (on && (e.code === "Escape" || (review.auto && /Space|Enter/.test(e.code)))) closePlay();
    return;
  }
  if (!frozen && on && e.code === "ShiftLeft") g.action("cross");
  if (!frozen && on && e.code === "KeyC") $("cam").click();
  if (e.code === "Escape" && on && !menu) {
    if (!frozen) pause();
    else if ($("continue")) resume();
    return;
  }
  if (frozen) return;
  keys[e.code] = on;
  if (map[e.code]) {
    e.preventDefault();
    press(map[e.code], on);
  }
};
window.onblur = () => {
  if (!frozen && !review && !net.mode) pause();
};
$("pause").onclick = pause;
$("timeout").onclick = () => g.timeout(0);
$("restBtn").onclick = () => g.action("rest");
let stick = $("stick"),
  pointer;
function drag(e) {
  if (e.pointerId !== pointer) return;
  let b = stick.getBoundingClientRect(),
    r = b.width / 2,
    x = (e.clientX - b.x - r) / r,
    y = (e.clientY - b.y - r) / r,
    l = Math.max(1, Math.hypot(x, y));
  joy = [x / l, y / l];
  $("knob").style.transform =
    "translate(" + joy[0] * r * 0.7 + "px," + joy[1] * r * 0.7 + "px)";
}
stick.onpointerdown = (e) => {
  if (pointer != null) return;
  pointer = e.pointerId;
  try {
    stick.setPointerCapture(pointer);
  } catch {}
  drag(e);
};
stick.onpointermove = drag;
stick.onpointerup =
  stick.onpointercancel =
  stick.onlostpointercapture =
    (e) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      joy = [0, 0];
      $("knob").style.transform = "";
    };
let pads = [...document.querySelectorAll(".pad button")];
pads.forEach((b) => {
  b.onpointerdown = (e) => {
    if (b.pid != null) return;
    b.pid = e.pointerId;
    try {
      b.setPointerCapture(e.pointerId);
    } catch {}
    b.classList.add("active");
    press(b.dataset.k, true);
  };
  b.onpointerup =
    b.onpointercancel =
    b.onlostpointercapture =
      (e) => {
        if (e.pointerId !== b.pid) return;
        b.pid = null;
        if (e.type !== "pointerup" && b.dataset.k === "shoot") {
          charge = null;
          g.charging = false;
        }
        b.classList.remove("active");
        press(b.dataset.k, false);
      };
});
$("bench").innerHTML =
  "板凳　" +
  [1, 2, 4, 8, 0]
    .map((n) => button("sp" + n, n ? n + "×" : "跳至上場"))
    .join(" ") +
  button("demand", "請戰上場");
$("demand").onclick = () => {
  if (g.clutchCall()) {
    g.skip = false;
    g.speed = 1;
    sfx.roar(0.6);
    buzz(30);
  }
};
for (let n of [1, 2, 4, 8, 0])
  $("sp" + n).onclick = () => {
    g.speed = n || 1;
    g.skip = !n;
  };
function update() {
  let u = g.u,
    s = u.s,
    att = g.off === u.t,
    own = g.owner === u || (g.phase === "free" && g.ft === u);
  const tm = (t) => '<div class="tm ' + (t ? "a" : "h") + (g.off === t ? " on" : "") + '">' + (t ? "<strong>" + g.score[1] + "</strong>" + g.away.slice(0, 2) + "<i></i>" : "<i></i>" + teams[0].slice(0, 2) + "<strong>" + g.score[0] + "</strong>") + "</div>",
    clock = g.time < 60 ? g.time.toFixed(1) : fmt(Math.ceil(g.time));
  $("score").innerHTML = tm(0) + "<div class=ck>" + clock + "<span>" + (g.q > 4 ? "OT" + (g.q - 4) : "Q" + g.q) + "　犯 " + g.fouls.join("–") + "</span></div>" + '<div class="sc' + (g.shot <= 5 && g.phase === "live" ? " hot" : "") + '">' + Math.ceil(g.shot) + "</div>" + tm(1);
  $("restBtn").textContent = g.rest ? "取消休息" : "休息"; $("restBtn").hidden = !u.on; $("demand").hidden = !g.canDemand() || g.demand;
  const tk = $("talk"); tk.hidden = !(g.talk && g.talk.end > g.now); if (!tk.hidden) { const [x, y] = project(g.P[g.talk.i]); tk.style.left = x + "px"; tk.style.top = y - 46 + "px"; tk.textContent = g.talk.text; }
  $("toast").textContent =
    (view === "fp" ? "" : g.rear ? "進攻 ↑" : g.dir(0) > 0 ? "進攻 →" : "← 進攻") +
    "　" +
    (g.until > g.now
      ? g.note
      : g.phase === "dead"
        ? "發球準備"
        : g.phase === "free"
          ? g.wait > 0.2
            ? "罰球 · 可以出手"
            : "罰球就位中"
          : !u.on
            ? "觀戰 " + (g.skip ? "快轉" : g.speed + "×") + (g.demand ? "　已請戰，等待死球" : "")
            : own
              ? u.post > 0
                ? "背打中 · 推向籃框頂人"
                : g.postable(u)
                  ? "持球 · 可背打"
                  : "持球 · 按住投籃"
              : att
                ? "無球"
                : "防守");
  $("bar").innerHTML =
    "<b>#" +
    (u.i + 1) +
    " " +
    pos[u.j] +
    "</b>　" +
    s.pts +
    " 分　" +
    (s.ore + s.dre) +
    " 板　" +
    s.ast +
    " 助　評 " +
    Math.round(g.grade) +
    "　默契 " +
    Math.round(g.chem) +
    "　體 " +
    Math.round(u.e) +
    "/" +
    Math.round(u.cap) +
    '<i><span style="width:' +
    u.e +
    '%"></span></i>';
  $("bar").innerHTML +=
    '<i style="height:3px;margin-top:3px"><span style="background:' +
    (u.winded ? "#ff8554" : "#ffdc76") +
    ";width:" +
    u.burst * 100 +
    '%"></span></i>';
  $("bench").hidden = u.on || !!net.mode; $("timeout").hidden = !!net.mode; if (net.mode) $("restBtn").hidden = true; radar(); $("aim").hidden = view !== "fp" || !look.on;
  $("touch").hidden = !touch || !u.on;
  let names = [
    own ? "投籃" : att ? (g.phase === "live" ? "空切" : "爭板") : "封阻",
    own ? "傳球" : att ? "要球" : "防守",
    own && g.phase === "live" && g.postable(u) ? (u.post > 0 ? "面框" : "背打") : att ? "掩護" : "抄截",
    u.winded ? "緩速" : own && g.phase === "live" ? "花式" : "衝刺",
  ];
  pads.forEach((b, i) => {
    if (b.textContent !== names[i]) b.textContent = names[i];
  });
  for (let key of ["grade", "quality", "notice"]) {
    let f = g.feedback[key],
      el = $(key);
    el.textContent = f && f.end > g.now ? f.text : "";
    el.style.color = f?.text.startsWith("-")
      ? "#ff926b"
      : key === "quality" && g.release <= g.now
        ? "#ffe397"
        : "#61ffcc";
  }
  if (!own || !g.charging) {
    charge = null;
    g.charging = false;
  }
  let ft = g.phase === "free";
  $("meter").hidden = charge === null || !ft;
  $("arc").toggleAttribute("hidden", charge === null || ft);
  if (charge !== null) {
    let t = Math.min(1, g.now - charge),
      width = 100 * g.window();
    if (ft) {
      $("meter").style.background =
        "linear-gradient(90deg,#16273b " +
        (53 - width) +
        "%,#54ffc6 " +
        (53 - width) +
        "% " +
        (53 + width) +
        "%,#16273b " +
        (53 + width) +
        "%)";
      $("needle").style.marginLeft = Math.min(98, 100 * t) + "%";
    } else {
      let [x, y] = view === "fp" && look.on ? [innerWidth * 0.5 + 40, innerHeight * 0.55] : project(u),
        el = $("arc");
      el.style.left = Math.max(30, Math.min(innerWidth - 30, x + 43)) + "px";
      el.style.top = Math.max(48, Math.min(innerHeight - 49, y - 18)) + "px";
      let zone = $("zone");
      zone.setAttribute(
        "stroke-dasharray",
        "0 " + (53 - width) + " " + width * 2 + " 100",
      );
      let v = zone.getPointAtLength(t * zone.getTotalLength());
      $("dot").setAttribute("cx", v.x);
      $("dot").setAttribute("cy", v.y);
    }
  }
}
let last = performance.now(), paint = 0, seenClip = 0, halted = false;
function loop(now) { if (halted) return; requestAnimationFrame(loop); tick(now); }
function tick(now) {
  let dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; gamepad();
  if (review) return showPlay(dt);
  if (finale) return finaleTick(dt);
  if (net.mode === "client") return guestTick(now, dt);
  let scale = 1;
  if ((!frozen || net.mode === "host") && !document.hidden && !(touch && portrait)) {
    if (view === "fp") { const t = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); if (t) turn(t * dt * 2.6, 0); steer(dt); }
    const st = stickNow(), fp = view === "fp" && look.on;
    g.input = { x: st.x, y: st.y, run: held || keys.ShiftLeft, guard: keys.KeyF || pad.guard || (pads[1].classList.contains("active") && g.off === 1), ...(fp ? { yaw: look.yaw, ax: Math.sin(look.yaw), ay: Math.cos(look.yaw) } : {}) };
    // hit-stop: time nearly freezes, then eases back to full speed
    if (slowT > 0) { slowT -= dt; scale = slowT > 0.14 ? 0.14 : slowT > 0 ? 0.14 + 0.86 * (1 - slowT / 0.14) : 1; }
    if (fx?.punch && (fx.punch.t += dt) > fx.punch.d) fx = null;
    acc += g.skip ? 6 : dt * g.speed * scale;
    while (acc >= 1 / 60) {
      let was = g.u.on; if (net.mode === "host") g.u.charging = g.charging; g.step(1 / 60); tape.sample(g, g.skip ? 0.07 : 0.032); acc -= 1 / 60; if (net.mode === "host") hostSend(g);
      if (g.clip && g.clip.id !== seenClip) { seenClip = g.clip.id; if (!g.skip && g.speed === 1 && g.phase !== "end") onPlay(g.clip); }
      if (g.phase === "end") { finish(); break; }
      if (was !== g.u.on) { reset(); acc = 0; if (g.u.on) faceCourt(); break; }
      // Benched with the game on the line: stop the fast-forward so the player can ask back in.
      if (g.skip && !g.critical && g.q >= 4 && g.canDemand() && Math.abs(g.score[0] - g.score[1]) <= 10) { g.critical = true; g.skip = false; g.speed = 1; g.msg("決勝時刻 · 可請戰上場"); acc = 0; break; }
    }
    if (done) return;
    if (g.now - checkpointAt >= 5) checkpoint();
    if (!g.skip && g.speed === 1) { listen(dt); directorTick(); } else { heard = g.net; heardF = g.fly; heardW = g.whistle; heardQ = g.q; heardB = g.bounced; }
    if (review) return;
    if (now - paint > 80 || charge !== null) { update(); paint = now; }
  }
  if (!frozen || menu) render(g, dt * (menu ? 1 : g.speed) * scale, menu, fx, dt);
  if (!menu) fpHud();
}

function guestTick(now, dt) {
  if (!frozen && !document.hidden) {
    if (view === "fp") { const t = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); if (t) turn(t * dt * 2.6, 0); steer(dt); }
    const st = stickNow(), fp = view === "fp" && look.on, inp = { x: st.x, y: st.y, run: held || keys.ShiftLeft, guard: keys.KeyF || pad.guard || (pads[1].classList.contains("active") && g.off !== g.u.t) };
    sendInput(inp, fp ? look.yaw : undefined); const was = g.u.on; clientFrame(dt); if (was !== g.u.on && g.u.on) faceCourt();
    listen(dt); if (now - paint > 80 || charge !== null) { update(); paint = now; }
  }
  render(g, dt, false, null, dt); fpHud();
}
let portrait = false;
function viewport() {
  const vp = window.visualViewport,
    w = Math.round(vp?.width || innerWidth),
    h = Math.round(vp?.height || innerHeight);
  if (w < 2 || h < 2) return;
  let style = document.documentElement.style;
  for (let [k, v] of Object.entries({
    w,
    h,
    left: vp?.offsetLeft || 0,
    top: vp?.offsetTop || 0,
  }))
    if (style.getPropertyValue("--" + k) !== v + "px")
      style.setProperty("--" + k, v + "px");
  if (portrait !== h > w) {
    portrait = h > w;
    reset();
    acc = 0;
  }
}
function settle() {
  viewport();
  requestAnimationFrame(viewport);
  setTimeout(viewport, 280);
}
window.addEventListener("orientationchange", () => {
  reset();
  settle();
});
window.visualViewport?.addEventListener("resize", settle);
window.visualViewport?.addEventListener("scroll", viewport);
window.addEventListener("resize", settle);
if (window.ResizeObserver)
  new ResizeObserver(viewport).observe(document.documentElement);
for (let name of ["gesturestart", "gesturechange", "dblclick", "contextmenu"])
  document.addEventListener(
    name,
    (e) => {
      if (!frozen) e.preventDefault();
    },
    { passive: false },
  );
document.addEventListener("visibilitychange", () => {
  if (document.hidden) checkpoint();
  reset();
  last = performance.now();
});
viewport();
ready.catch(() => {}).then(() => { home(); requestAnimationFrame(loop); });
// Hooks for automated checks; harmless in play.
window.__five = { get g() { return g; }, set g(v) { g = v; }, tick, gfx, gpu, debug, render, get tape() { return tape; }, get state() { return { menu, frozen, done, review: !!review, finale: finale && finale.t, queued }; }, finish, playReel, resume, setView, look, net, keys, press, screenAt, stop() { halted = true; }, go() { if (halted) { halted = false; last = performance.now(); requestAnimationFrame(loop); } } };

