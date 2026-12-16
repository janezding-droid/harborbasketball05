// Skinned players: wardrobe, clip blending, foot planting, fingers.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { CLIPS } from "../assets/clips.mjs";
import { gait } from "./gait.mjs";
import { canvasTex, normalTex, MINT, CREAM } from "./arena.js";
import playerData from "../assets/Player.glb";
import afr from "../assets/skin_yafr.webp"; import cau from "../assets/skin_ycau.webp"; import asi from "../assets/skin_yasi.webp"; import mid from "../assets/skin_mafr.webp";
export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const A = "mixamorig", V3 = T.Vector3, Q4 = T.Quaternion, v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), q1 = new Q4(), q2 = new Q4(), q3 = new Q4(), m1 = new T.Matrix4();
let src, clips = {}, skins = [], rest = {}, cloth, curls, knit;
const swapName = (n) => (/Left/.test(n) ? n.replace("Left", "Right") : n.replace("Right", "Left"));
export async function loadPlayers() {
  const g = await loader.parseAsync(playerData.buffer, "");
  src = g.scene; src.updateMatrixWorld(true);
  src.traverse((o) => { if (o.isBone || o.name === "Ball") rest[o.name] = { q: o.quaternion.clone(), g: new T.Matrix4().extractRotation(o.matrixWorld) }; });
  for (const c of g.animations) clips[c.name] = [c, mirror(c)];
  const tl = new T.TextureLoader();
  skins = await Promise.all([afr, mid, cau, asi].map(async (u) => { const t = await tl.loadAsync(u); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }));
  const n = (x, y, s) => { const a = Math.sin(x * 12.9898 + y * 78.233 + s) * 43758.5453; return a - Math.floor(a); };
  cloth = normalTex(256, 256, (x, y) => { const u = (x / 256) * 6.2832, v = (y / 256) * 6.2832; return 0.9 * Math.sin(u * 3 + Math.sin(v * 2) * 1.3) * Math.sin(v * 1 + u) + 0.5 * Math.sin(v * 4 + Math.sin(u * 3) * 1.1) + 0.12 * ((x + y) % 2); }, 1.1);
  curls = normalTex(128, 128, (x, y) => Math.sin(x * 0.98) * Math.cos(y * 0.98 + Math.sin(x * 0.39) * 2) + 0.8 * n(x >> 1, y >> 1, 3), 1.6);
  knit = normalTex(64, 64, (x, y) => ((x % 4 < 2) ^ (y % 4 < 2) ? 1 : 0), 0.35);
}
// Left-handed versions: conjugate each joint's local rotation through the body's symmetry plane.
function mirror(c) {
  const M = new T.Matrix4().makeScale(-1, 1, 1), tr = [];
  for (const t of c.tracks) {
    const [n, prop] = t.name.split("."), to = n === "Ball" ? n : swapName(n), o = t.clone(); o.name = to + "." + prop;
    if (prop === "position") for (let i = 0; i < o.values.length; i += 3) o.values[i] *= -1;
    else {
      const C = new T.Matrix4().copy(rest[to].g).transpose().multiply(M).multiply(rest[n].g), e = C.elements; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] *= -1;
      const k = new Q4().setFromRotationMatrix(C), ki = k.clone().invert(), ri = rest[n].q.clone().invert();
      for (let i = 0; i < o.values.length; i += 4) { q1.fromArray(t.values, i); q2.copy(ri).multiply(q1); q3.copy(rest[to].q).multiply(k).multiply(q2).multiply(ki).toArray(o.values, i); }
    }
    tr.push(o);
  }
  return new T.AnimationClip(c.name + "~", c.duration, tr);
}
// ---------------------------------------------------------------- wardrobe
const geoCache = new Map();
function shaped(mesh, w) {      // bake body and face morphs once per build, so the GPU never blends them
  const d = mesh.morphTargetDictionary; if (!d) return mesh.geometry;
  const act = Object.entries(w).filter(([k, a]) => a && d[k] !== undefined), key = mesh.geometry.uuid + JSON.stringify(act);
  if (geoCache.has(key)) return geoCache.get(key);
  const g = new T.BufferGeometry(); g.setIndex(mesh.geometry.index);
  for (const [k, a] of Object.entries(mesh.geometry.attributes)) g.setAttribute(k, a);
  for (const an of ["position", "normal"]) {
    const base = mesh.geometry.attributes[an], M = mesh.geometry.morphAttributes[an]; if (!M || !act.length) continue;
    const out = new Float32Array(base.count * 3);
    for (let i = 0; i < base.count; i++) { v1.fromBufferAttribute(base, i); for (const [k, a] of act) { v2.fromBufferAttribute(M[d[k]], i); v1.addScaledVector(v2, a); } if (an === "normal") v1.normalize(); v1.toArray(out, i * 3); }
    g.setAttribute(an, new T.BufferAttribute(out, 3));
  }
  geoCache.set(key, g); return g;
}
export const TEAM = [
  { main: "#0b3550", dark: "#062338", trim: MINT, num: CREAM, name: "TIDE", shoe: ["#f4f4f1", "#f4f4f1", "#0c2c42", MINT], band: "#f4f4f1", sleeve: "#0a2436" },
  { main: "#e2401f", dark: "#a82a10", trim: "#ffe6bd", num: "#fff6e4", name: "HELIOS", shoe: ["#20181a", "#f4f1ea", "#1b1517", "#ff6a3a"], band: "#1c1516", sleeve: "#1a1214" },
];
const PAL = ["sole", "mid", "upper", "accent", "lace", "sock", "trim", "band", "white", "iris", "pupil", "dark", "sleeve", "cloth", "sockline", "gum"];
const palCache = {};
function palette(t, alt) {
  const k = t.main + alt; if (palCache[k]) return palCache[k];
  const c = { sole: t.shoe[0], mid: t.shoe[1], upper: alt ? t.shoe[1] : t.shoe[2], accent: t.shoe[3], lace: alt ? t.shoe[2] : "#f2f2ee", sock: "#f0f0ec", trim: t.trim, band: t.band, white: "#e9e6df", iris: "#3a2012", pupil: "#050505", dark: "#0c0c0f", sleeve: t.sleeve, cloth: t.main, sockline: t.trim, gum: "#b07b45" };
  const x = canvasTex(16, 1, (g) => PAL.forEach((n, i) => { g.fillStyle = c[n]; g.fillRect(i, 0, 1, 1); })); x.magFilter = x.minFilter = T.NearestFilter; x.generateMipmaps = false; return (palCache[k] = x);
}
function kitTex(t, no, shorts) {
  const x = canvasTex(1024, 512, (g, W, H) => {
    g.fillStyle = t.main; g.fillRect(0, 0, W, H);
    // side panels run down the flanks and continue on the shorts
    for (const c of [0, 512, 1024]) { const gr = g.createLinearGradient(c - 70, 0, c + 70, 0); gr.addColorStop(0, t.dark + "00"); gr.addColorStop(0.18, t.dark); gr.addColorStop(0.82, t.dark); gr.addColorStop(1, t.dark + "00"); g.fillStyle = gr; g.fillRect(c - 70, 0, 140, H); g.fillStyle = t.trim; g.fillRect(c - 46, 0, 7, H); g.fillRect(c + 39, 0, 7, H); }
    // woven mesh
    g.globalAlpha = 0.05; g.fillStyle = "#000"; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1); for (let a = 0; a < W; a += 4) g.fillRect(a, 0, 1, H); g.globalAlpha = 1;
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    const num = (cx, cy, s) => { g.font = `900 ${s}px Arial`; g.strokeStyle = t.dark; g.lineWidth = s * 0.11; g.strokeText(no, cx, cy); g.fillStyle = t.num; g.fillText(no, cx, cy); };
    if (shorts) { num(332, 330, 62); g.fillStyle = t.trim; g.font = "italic 900 30px Arial"; g.fillText("05", 176, 330); g.fillStyle = t.dark; g.fillRect(0, 14, W, 34); }
    else { g.font = "italic 900 50px Arial"; g.fillStyle = t.trim; g.fillText(t.name, 256, 158); num(256, 250, 112); num(768, 226, 156); g.font = "800 30px Arial"; g.fillStyle = t.trim; g.fillText("HARBOR", 768, 118); }
    g.fillStyle = t.trim; g.fillRect(0, 0, W, 14);
  });
  x.flipY = false; x.wrapS = x.wrapT = T.ClampToEdgeWrapping; return x;
}
const std = (o) => new T.MeshStandardMaterial(o), shared = {};
const HAIR = ["HairFade", "HairBuzz", "HairTop", "HairAfro", "HairRows", "HairLocs", "Bald"];
const BUILD = [{ Lean: 0.75 }, { Lean: 0.3 }, {}, { Big: 0.45 }, { Big: 0.9 }];
export function look(i, t, j) {       // stable appearance per roster spot
  const r = (n) => { const a = Math.sin((i + 1) * 127.1 + n * 311.7 + t * 74.7) * 43758.5453; return a - Math.floor(a); };
  const s = [0, 1, 0, 2, 0, 3, 1, 0, 2, 0][(i * 7 + t * 3) % 10], tone = { 0: ["#ffffff", "#e8d4c8", "#c9aa98"], 1: ["#ffffff", "#f3e2d8"], 2: ["#ffffff", "#ffe9d8", "#f1d3bd"], 3: ["#ffffff", "#fbe6cf"] }[s];
  const face = s === 2 ? { FaceB: 1 } : s === 3 ? { FaceC: 1 } : { FaceB: r(1) * 0.35, FaceC: r(2) * 0.3 };
  return { skin: s, tint: tone[Math.floor(r(3) * tone.length)], body: { ...BUILD[j], ...face }, hair: HAIR[(i * 3 + t * 2 + (s > 1 ? 0 : 1)) % (s > 1 ? 3 : 7)], hairCol: s === 2 ? ["#2c1a0e", "#553519", "#17100b"][i % 3] : "#0d0a09", beard: r(4) < 0.42, headband: r(5) < 0.24, sleeve: r(6) < 0.2 ? "R" : r(6) > 0.86 ? "L" : "", wrist: r(7) < 0.35, knee: r(8) < 0.22 ? "L" : r(8) > 0.84 ? "R" : "", alt: r(9) < 0.5 };
}
const bonesOf = (root) => { const b = {}; root.traverse((o) => { if (o.isBone || o.name === "Ball") b[o.name.replace(A, "")] = o; }); return b; };
export class Actor {
  constructor({ look: L, team, number, staff, height = 2, far = false }) {
    this.root = new T.Group(); this.k = height / 2; const m = clone(src); this.model = m; m.scale.setScalar(this.k); this.root.add(m);
    const want = new Set(staff ? ["Skin", "Polo", "Pants", "Gear", L.hair, L.beard && "Beard"] : ["Skin", "Jersey", "Shorts", "Gear", "Brow", L.hair, L.beard && "Beard", L.headband && "Headband", L.sleeve && "Sleeve" + L.sleeve, L.wrist && "WristL", L.knee && "Knee" + L.knee]);
    const t = staff ? { ...TEAM[0], main: staff.shirt, shoe: ["#1a1a1c", "#2a2a2e", "#131316", "#222226"], trim: "#222" } : TEAM[team], mats = {};
    mats.Skin = (shared["s" + L.skin + L.tint] ??= std({ map: skins[L.skin], color: L.tint, roughness: 0.46, envMapIntensity: 0.62 }));
    mats.Gear = (shared["g" + t.main + L.alt] ??= std({ map: palette(t, L.alt), roughness: 0.55, envMapIntensity: 0.6, side: T.DoubleSide }));
    mats.Hair = (shared["h" + L.hairCol] ??= std({ color: L.hairCol, roughness: 0.96, normalMap: curls, normalScale: new T.Vector2(1.5, 1.5), envMapIntensity: 0.22, side: T.DoubleSide }));
    if (L.hair === "HairBuzz") {   // cropped hair sits a few millimetres off the scalp: lift it so skin never pokes through
      const h = shared["z" + L.hairCol] ??= mats.Hair.clone();
      h.onBeforeCompile = (x) => { x.vertexShader = x.vertexShader.replace("#include <skinning_vertex>", "#include <skinning_vertex>\n\ttransformed += normalize(objectNormal) * 0.0035;"); };
      h.customProgramCacheKey = () => "buzz"; mats.HairBuzz = h;
    }
    if (staff) { mats.Polo = std({ color: staff.shirt, roughness: 0.85, side: T.DoubleSide, envMapIntensity: 0.4 }); mats.Pants = std({ color: staff.pants || "#14161c", roughness: 0.85, side: T.DoubleSide, envMapIntensity: 0.4 }); }
    else {
      const sc = new T.Vector2(0.5, 0.5);
      this.own = [(mats.Jersey = std({ map: kitTex(t, number, false), roughness: 0.78, normalMap: cloth, normalScale: sc, side: T.DoubleSide, envMapIntensity: 0.45 })), (mats.Shorts = std({ map: kitTex(t, number, true), roughness: 0.74, normalMap: cloth, normalScale: new T.Vector2(0.7, 0.7), side: T.DoubleSide, envMapIntensity: 0.5 }))];
    }
    this.lod = [[], []]; let sk; const drop = [];
    m.traverse((o) => {
      if (!o.isMesh) return; const n = (o.name || o.parent.name).match(/^L([01])_([A-Za-z]+)/); const part = n && n[2];
      if (!n || !want.has(part) || (far && n[1] === "0") || (staff && n[1] === "0")) return drop.push(o);
      o.geometry = shaped(o, L.body); o.morphTargetInfluences = undefined; o.morphTargetDictionary = undefined; o.material = mats[part] || (/^(Hair|Beard|Brow)/.test(part) ? mats.Hair : mats.Gear);
      if (!sk) sk = o.skeleton; else o.bind(sk, o.bindMatrix); o.frustumCulled = false; o.castShadow = true; o.receiveShadow = n[1] === "0"; this.lod[+n[1]].push(o);
    });
    for (const o of drop) o.parent.remove(o);
    this.b = bonesOf(m); this.hasL0 = this.lod[0].length > 0; this.setLod(this.hasL0 ? 0 : 1);
    this.mixer = new T.AnimationMixer(m); this.acts = new Map(); this.grip = { Left: "", Right: "" }; this.lock = {}; this.seed = Math.random() * 9; this.clock = this.seed; this.ball = new V3(); this.hasBall = false;
  }
  setLod(n) { if (!this.hasL0) n = 1; if (this.cur === n) return; this.cur = n; this.lod[0].forEach((o) => (o.visible = n === 0)); this.lod[1].forEach((o) => (o.visible = n === 1)); }
  dispose() { this.own?.forEach((m) => { m.map.dispose(); m.dispose(); }); this.lod.flat()[0]?.skeleton.dispose(); this.mixer.stopAllAction(); }
  // want: [[clip, weight, seconds, mirrored]]
  blend(want, dt, snap, rate = 15) {
    const f = snap ? 1 : 1 - Math.exp(-dt * rate); let sum = 0;
    for (const [k, w, t, m] of want) {
      const id = k + (m ? "~" : ""); let a = this.acts.get(id);
      if (!a) { const c = clips[k]?.[m ? 1 : 0]; if (!c) continue; const x = this.mixer.clipAction(c); x.play(); x.paused = true; a = { x, w: 0, dur: c.duration }; this.acts.set(id, a); }
      a.to = w; a.x.time = Math.min(a.dur - 1e-4, Math.max(0, t)); a.mark = true; if (!a.x.enabled) a.x.enabled = true;
    }
    for (const a of this.acts.values()) { if (!a.mark) a.to = 0; a.mark = false; a.w += (a.to - a.w) * f; if (a.w < 0.004 && !a.to) a.w = 0; sum += a.w; }
    for (const a of this.acts.values()) { const w = sum ? a.w / sum : 0; a.x.enabled = w > 0; a.x.setEffectiveWeight(w); }
    this.mixer.update(0);
  }
  locomote(mode, f, s, ph, left, dt) {
    this.clock += dt; const m = left && (mode === "dribble" || mode === "post"), g = gait(mode, f, m ? -s : s);
    return g.clips.map(([k, w]) => { const d = CLIPS[k].dur, own = /^(idle|guard|hold|boxout|screen|tired)$/.test(k); return [k, w, own ? this.clock % d : ph * d, m]; });
  }
  fingers(side, name, dt) {
    if (this.cur && this.grip[side] === name) return; const set = CLIPS._fingers[name] || CLIPS._fingers.relax, f = this.grip[side] === name ? Math.min(1, dt * 14) : 0.35; this.grip[side] = name;
    for (const k of ["Thumb", "Index", "Middle", "Ring", "Pinky"]) for (let i = 1; i <= 3; i++) { const n = side + "Hand" + k + i, b = this.b[n]; if (b) b.quaternion.slerp(q1.copy(rest[A + n].q).multiply(q2.fromArray(set[n])), f); }
  }
  turnHead(target, amount) {
    const h = this.b.Head, n = this.b.Neck; if (!h) return; h.getWorldPosition(v1); v2.copy(target).sub(v1); n.parent.matrixWorld.extractBasis(v3, v4, v4); m1.extractRotation(this.root.matrixWorld);
    const fwd = v3.set(0, 0, 1).applyMatrix4(m1), yaw = Math.atan2(v2.x, v2.z) - Math.atan2(fwd.x, fwd.z), y = Math.max(-1.05, Math.min(1.05, Math.atan2(Math.sin(yaw), Math.cos(yaw)))) * amount, p = Math.max(-0.5, Math.min(0.55, -Math.atan2(v2.y, Math.hypot(v2.x, v2.z)))) * amount * 0.6;
    this.hy = (this.hy || 0) + (y - (this.hy || 0)) * 0.14; this.hp = (this.hp || 0) + (p - (this.hp || 0)) * 0.14;
    for (const [b, k] of [[n, 0.4], [h, 0.6]]) { b.parent.getWorldQuaternion(q1); q2.setFromAxisAngle(v4.set(0, 1, 0), this.hy * k); q3.setFromAxisAngle(v4.set(Math.cos(Math.atan2(fwd.x, fwd.z) + this.hy), 0, -Math.sin(Math.atan2(fwd.x, fwd.z) + this.hy)), this.hp * k); q2.premultiply(q3); b.quaternion.premultiply(q3.copy(q1).invert().multiply(q2).multiply(q1)); b.updateWorldMatrix(false, true); }
  }
  // Planted feet stay where they landed until the stride picks them up.
  plant(dt, on) {
    for (const S of ["Left", "Right"]) {
      const U = this.b[S + "UpLeg"], L = this.b[S + "Leg"], F = this.b[S + "Foot"], K = (this.lock[S] ??= { p: new V3(), on: false, w: 0, off: new V3() }), a = F.getWorldPosition(new V3()), low = a.y < this.k * 0.135;
      if (on && low && !K.on) { if (!K.was) { K.on = true; K.p.copy(a).add(K.off); } } else if (K.on && (!on || !low || Math.hypot(K.p.x - a.x, K.p.z - a.z) > 0.24 * this.k)) { K.on = false; K.was = low; K.off.set(K.p.x - a.x, 0, K.p.z - a.z); }
      if (!low) K.was = false;
      if (K.on) K.off.set(K.p.x - a.x, 0, K.p.z - a.z); else K.off.multiplyScalar(Math.exp(-dt * 13));
      if (K.off.lengthSq() < 1e-6) continue; if (K.off.length() > 0.36 * this.k) K.off.setLength(0.36 * this.k); const T0 = a.clone().add(K.off), u = U.getWorldPosition(v1.clone()), l = L.getWorldPosition(v2.clone()), l1 = u.distanceTo(l), l2 = l.distanceTo(a), d = T0.clone().sub(u), D = Math.min(d.length(), (l1 + l2) * 0.998); d.normalize();
      const fq = F.getWorldQuaternion(new Q4()), bend = l.clone().sub(u); bend.addScaledVector(d, -bend.dot(d)).normalize(); const c = Math.max(-1, Math.min(1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D))), knee = u.clone().addScaledVector(d, l1 * c).addScaledVector(bend, l1 * Math.sqrt(1 - c * c)), tip = u.clone().addScaledVector(d, D);
      aimBone(U, l.clone().sub(u), knee.clone().sub(u)); U.updateWorldMatrix(false, true); aimBone(L, F.getWorldPosition(new V3()).sub(knee), tip.sub(knee)); L.updateWorldMatrix(false, true); F.parent.getWorldQuaternion(q1); F.quaternion.copy(q1.invert().multiply(fq)); F.updateWorldMatrix(false, true);
    }
  }
  foot(S, out) { return this.b[S + "ToeBase"].getWorldPosition(out); }
}
function aimBone(b, from, to) { q1.setFromUnitVectors(from.normalize(), to.normalize()); b.parent.getWorldQuaternion(q2); q3.copy(q2).invert().multiply(q1).multiply(q2); b.quaternion.premultiply(q3); }
