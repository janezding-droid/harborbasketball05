import { displaySeconds } from "./coach.mjs";
import { Game, teams, pos } from "./sim.mjs";
import { render, clear, replace, project, gfx, shake, cut, boards, ready, stats as gpu, debug } from "./view.js";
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
    '"><small>05　/　HARBOR LEAGUE　3.0</small>' +
    s +
    "</div>";
  for (let k in handlers) $(k).onclick = handlers[k];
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
  if (menu || done || g.phase === "end") return false;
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
const cine = $("cine"), prefs = { replay: true, slow: true, mute: false };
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
    if (prefs.slow) { slowT = hot ? 0.46 : 0.32; fx = { punch: { by: c.by, t: 0, d: hot ? 1.15 : 0.9 } }; }
    buzz(hot ? [30, 40, 90] : 35, hot ? 1 : 0.5);
    const word = /灌籃/.test(c.title) ? (c.clutch ? "關鍵暴扣" : "暴扣！") : /封阻/.test(c.title) ? "大火鍋！" : /晃倒/.test(c.title) ? "腳踝終結" : c.clutch ? "大心臟！" : "";
    if (word) big(word);
  }
  if (prefs.replay && (hot || (c.rank >= 2 && (c.mine || c.clutch)))) queued = { id: c.id, at: g.now };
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

  menu = true;
  clear();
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
      button("guide", "操作說明") +
      button("model", "模型工坊") +
      button("setup", "設定") +
      "</div>",
    {
      ...(quick ? { quickSave: () => restore(quick) } : {}),
      ...(career ? { careerSave: () => restore(career) } : {}),
      start: () => start(null),
      career: () => (career ? restore(career) : c ? hub() : create()),
      guide: () => guide(home),
      model: models,
      setup: () => settings(home),
    },
  );
}
function settings(back) {
  const opt = (id, on, t) => button(id, t + "　" + (on ? "開" : "關"), on), q = gfx.fixed ? gfx.q : "auto", set = (v) => { gfx.fixed = v !== "auto"; if (gfx.fixed) gfx.q = v; try { localStorage.setItem("five05.gfx", v); } catch {} settings(back); };
  page("<h2>設定</h2><div class=panel>畫質<div class=row>" + [["auto", "自動"], [2, "高"], [1, "中"], [0, "省電"]].map(([v, n]) => button("q" + v, n, q === v)).join("") + "</div><p>高畫質含地板倒影與近景模型。自動模式在持續低於 30 fps 時會降一級。</p></div><div class=panel>演出<div class=row>" + opt("sReplay", prefs.replay, "死球自動重播") + opt("sSlow", prefs.slow, "關鍵慢動作") + opt("sSound", !prefs.mute, "音效") + "</div></div>" + button("back", "返回", true), {
    back, qauto: () => set("auto"), q2: () => set(2), q1: () => set(1), q0: () => set(0),
    sReplay: () => { prefs.replay = !prefs.replay; savePrefs(); settings(back); }, sSlow: () => { prefs.slow = !prefs.slow; savePrefs(); settings(back); }, sSound: () => { prefs.mute = !prefs.mute; setMuted(prefs.mute); savePrefs(); settings(back); },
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
    "<h2>新人報到</h2><p>加入臺北潮汐，從替補開始。每季五場循環賽。</p><div class=row><select id=slot>" +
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
          trust: 0,
          season: 1,
          round: 0,
          w: Array(6).fill(0),
          history: [],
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
function hub() {
  let next = c.round + 1;
  page(
    "<h2>第 " +
      c.season +
      " 季　·　" +
      pos[c.slot] +
      "　" +
      (c.bench ? "替補" : "先發") +
      "</h2><p>教練信任 " +
      c.trust +
      " / 100　 ·　 50 取得先發　 ·　 <b>" +
      c.xp +
      " 成長點</b></p><div class=row>" +
      attrs.map((n, i) => button("up" + i, n + " " + c.a[i] + " ＋")).join("") +
      "</div><p>提升一級消耗 2 點，最高 99。</p><div class=panel>" +
      teams
        .map((n, i) => [n, c.w[i]])
        .sort((a, b) => b[1] - a[1])
        .map(
          ([n, w], i) =>
            "<div>" +
            (i + 1) +
            "　" +
            n +
            "　　 " +
            w +
            " 勝　" +
            (c.round - w) +
            " 敗</div>",
        )
        .join("") +
      "</div>" +
      c.history.slice(-5).join("　") +
      "<div class=row>" +
      length() +
      button("go", "迎戰 " + teams[next], true) +
      button("back", "返回") +
      button("archive", "賽季數據") +
      button("new", "重建") +
      "</div>",
    {
      go: () => start(c),
      archive: () => archive(),
      back: home,
      new: () => {
        if (confirm("簽約後會覆蓋生涯，繼續？")) create();
      },
    },
  );
  c.a.forEach((v, i) => {
    let b = $("up" + i);
    b.disabled = c.xp < 2 || v >= 99;
    b.onclick = () => {
      c.xp -= 2;
      c.a[i]++;
      save();
      hub();
    };
  });
}
const power = [0, 1, -3, 4, -1, 3];
function start(career) {
  if (saved(career) && !confirm("開始新比賽會覆蓋同模式的場中進度，繼續？"))
    return;
  tape = new Tape();
  checkpointAt = -1;
  minutes = +$("length").value;
  menu = false;
  done = false;
  clear();
  g = new Game(minutes, career, false, [
    0,
    power[career ? career.round + 1 : 1],
  ]);
  g.away = teams[career ? career.round + 1 : 1];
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
  done = true; queued = null; fx = null; slowT = 0; reset(); frozen = true;
  const won = g.score[0] > g.score[1]; hud.hidden = true; ov.hidden = true;
  sfx.horn(); sfx.roar(won ? 1 : 0.6); setTimeout(() => sfx.roar(0.9), 900); boards(won ? "TIDE WINS" : "FINAL"); g.celebrate(0); cut();
  finale = { t: 0, mvp: g.mvp, won, work: g.c ? seasonRound(c.round + 1) : null };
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
  let n = c.round + 1, u = g.u.s, xp = Math.max(1, Math.floor((g.grade - 45) / 8 + (u.pts + 2 * u.ast + u.dre + u.ore) / 6));
  c.w[g.score[0] > g.score[1] ? 0 : n]++;
  for (const w of f.res) c.w[w]++;
  c.trust = Math.min(100, Math.max(0, c.trust + (u.sec > 0 ? Math.round((g.grade - 52) * 0.85) : 0)));
  c.bench = c.trust < 50; c.xp += xp; c.chem = Math.round(g.chem);
  (c.games ??= []).push({ season: c.season, name: g.away, score: g.score.join("–"), grade: g.grade, s: { ...u, sec: displaySeconds(g.P.filter((p) => !p.t)).get(g.u) } });
  c.history.push(g.away + " " + g.score.join("–"));
  g.reward = "成長點 +" + xp + "　信任 " + c.trust;
  if (++c.round === 5) { g.reward += "　季末第 " + (1 + c.w.filter((v) => v > c.w[0]).length) + " 名"; c.season++; c.round = 0; c.w.fill(0); }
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
$("cam").onclick = () => {
  g.rear = !g.rear;
  cut();
  reset();
  g.flash("notice", g.rear ? "背後視角 · 向上進攻" : "轉播視角");
};
function press(k, on) {
  if (frozen || !g.u.on) return;
  if (k === "run") {
    held = on;
    if (on) g.action("cross");
    return;
  }
  if (k === "shoot" && on && g.phase === "live" && !g.off && g.owner !== g.u)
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
  if (g.rear) { const d = g.dir(0); [x, y] = [-d * y, d * x]; }
  return { x, y };
}
function gamepad() {
  const p = navigator.getGamepads?.()[0]; if (!p) { pad.x = pad.y = 0; return; }
  const z = (v) => (Math.abs(v) > 0.18 ? v : 0); pad.x = z(p.axes[0] || 0); pad.y = z(p.axes[1] || 0);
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
  if (!frozen && !review) pause();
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
    att = !g.off,
    own = g.owner === u || (g.phase === "free" && g.ft === u);
  const tm = (t) => '<div class="tm ' + (t ? "a" : "h") + (g.off === t ? " on" : "") + '">' + (t ? "<strong>" + g.score[1] + "</strong>" + g.away.slice(0, 2) + "<i></i>" : "<i></i>" + teams[0].slice(0, 2) + "<strong>" + g.score[0] + "</strong>") + "</div>",
    clock = g.time < 60 ? g.time.toFixed(1) : fmt(Math.ceil(g.time));
  $("score").innerHTML = tm(0) + "<div class=ck>" + clock + "<span>" + (g.q > 4 ? "OT" + (g.q - 4) : "Q" + g.q) + "　犯 " + g.fouls.join("–") + "</span></div>" + '<div class="sc' + (g.shot <= 5 && g.phase === "live" ? " hot" : "") + '">' + Math.ceil(g.shot) + "</div>" + tm(1);
  $("restBtn").textContent = g.rest ? "取消休息" : "休息"; $("restBtn").hidden = !u.on; $("demand").hidden = !g.canDemand() || g.demand;
  const tk = $("talk"); tk.hidden = !(g.talk && g.talk.end > g.now); if (!tk.hidden) { const [x, y] = project(g.P[g.talk.i]); tk.style.left = x + "px"; tk.style.top = y - 46 + "px"; tk.textContent = g.talk.text; }
  $("toast").textContent =
    (g.rear ? "進攻 ↑" : g.dir(0) > 0 ? "進攻 →" : "← 進攻") +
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
  $("bench").hidden = u.on;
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
      let [x, y] = project(u),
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
  let scale = 1;
  if (!frozen && !document.hidden && !(touch && portrait)) {
    const st = stickNow();
    g.input = { x: st.x, y: st.y, run: held || keys.ShiftLeft, guard: keys.KeyF || pad.guard || (pads[1].classList.contains("active") && g.off === 1) };
    // hit-stop: time nearly freezes, then eases back to full speed
    if (slowT > 0) { slowT -= dt; scale = slowT > 0.14 ? 0.14 : slowT > 0 ? 0.14 + 0.86 * (1 - slowT / 0.14) : 1; }
    if (fx?.punch && (fx.punch.t += dt) > fx.punch.d) fx = null;
    acc += g.skip ? 6 : dt * g.speed * scale;
    while (acc >= 1 / 60) {
      let was = g.u.on; g.step(1 / 60); tape.sample(g, g.skip ? 0.07 : 0.032); acc -= 1 / 60;
      if (g.clip && g.clip.id !== seenClip) { seenClip = g.clip.id; if (!g.skip && g.speed === 1 && g.phase !== "end") onPlay(g.clip); }
      if (g.phase === "end") { finish(); break; }
      if (was !== g.u.on) { reset(); acc = 0; break; }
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
window.__five = { get g() { return g; }, set g(v) { g = v; }, tick, gfx, gpu, debug, render, get tape() { return tape; }, get state() { return { menu, frozen, done, review: !!review, finale: finale && finale.t, queued }; }, finish, playReel, resume, stop() { halted = true; }, go() { if (halted) { halted = false; last = performance.now(); requestAnimationFrame(loop); } } };

