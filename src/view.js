// Renderer: turns simulation state into the broadcast picture. It never changes the rules, only reads them.
import * as T from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { CLIPS } from "../assets/clips.mjs";
import { pi, MINT, NAVY, CREAM, RED, canvasTex, normalTex, environment, courtTexture, Net, crowd, paintLED, ledTexture } from "./arena.js";
import { loader, loadPlayers, Actor, look, TEAM } from "./actors.js";
import hoopData from "../assets/Hoop.glb"; import ballData from "../assets/Ball.glb"; import fanData from "../assets/Fan.glb";

const V3 = T.Vector3, scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.08, 160), r = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
document.body.prepend(r.domElement);
r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.02; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
scene.background = new T.Color("#05090f"); scene.fog = new T.Fog("#05090f", 40, 105);
const param = new URLSearchParams(location.search), mobile = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900;
export const gfx = { q: param.has("q") ? +param.get("q") : mobile ? 1 : 2, fixed: param.has("q"), ms: 16, slow: 0, ready: false };
try { const s = localStorage.getItem("five05.gfx"); if (!param.has("q") && s !== null && s !== "auto") { gfx.q = +s; gfx.fixed = true; } } catch {}
scene.environment = environment(r); scene.environmentIntensity = 0.95;
scene.add(new T.HemisphereLight(0xeaf2ff, 0xa8835a, 0.85));
const key = new T.DirectionalLight(0xfff3df, 2.35), fill = new T.DirectionalLight(0xcfe2ff, 0.65), back = new T.DirectionalLight(0xffe6c4, 0.8);
fill.position.set(8, 12, 12); back.position.set(4, 9, -14); scene.add(key, key.target, fill, back);
key.castShadow = true; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.022; key.shadow.radius = 3.2; Object.assign(key.shadow.camera, { left: -11, right: 11, top: 9.5, bottom: -9.5, near: 4, far: 34 });
const group = (p = scene, x = 0, y = 0, z = 0) => { const g = new T.Group(); p.add(g); g.position.set(x, y, z); return g; };
const mat = (color, rough = 0.6, metal = 0, o = {}) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...o });
function mesh(p, g, m, x = 0, y = 0, z = 0) { const o = new T.Mesh(g, m); p.add(o); o.position.set(x, y, z); return o; }
const box = (p, m, x, y, z, w, h, d) => mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z);
const glow = (c, k = 1) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), toneMapped: false });

// ------------------------------------------------------------------ floor with planar reflection
const floor = group(), world = group(floor), mirror = { rt: null, cam: new T.PerspectiveCamera(), m: new T.Matrix4(), on: { value: 0 }, tex: { value: null } };
let court, grain;
{
  grain = normalTex(256, 256, (x, y) => Math.sin(y * 0.36 + Math.sin(x * 0.05) * 1.4) * 0.5 + Math.sin(x * 0.11 + y * 1.1) * 0.22, 0.5); grain.repeat.set(26, 15);
  const m = new T.MeshPhysicalMaterial({ map: courtTexture(gfx.q > 1), color: 0xbdb5ab, roughness: 0.5, metalness: 0, clearcoat: 0.42, clearcoatRoughness: 0.34, normalMap: grain, normalScale: new T.Vector2(0.10, 0.10), envMapIntensity: 0.85 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tMirror = mirror.tex; s.uniforms.mMirror = { value: mirror.m }; s.uniforms.uMirror = mirror.on;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 mMirror; varying vec4 vMir;").replace("#include <project_vertex>", "#include <project_vertex>\nvMir = mMirror * modelMatrix * vec4(transformed, 1.);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tMirror; uniform float uMirror; varying vec4 vMir;")
      .replace("#include <opaque_fragment>", `if (uMirror > 0.) { vec2 uvm = vMir.xy / vMir.w + normal.xy * .012; float fr = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 3.2);
        vec3 a = texture2D(tMirror, uvm, 1.2).rgb * .5 + texture2D(tMirror, uvm + vec2(0., .006), 2.6).rgb * .3 + texture2D(tMirror, uvm - vec2(0., .010), 3.4).rgb * .2; outgoingLight += a * mix(.085, .46, fr) * uMirror; }
      #include <opaque_fragment>`);
  };
  court = mesh(world, new T.PlaneGeometry(32, 18), m); court.rotation.x = -pi / 2; court.receiveShadow = true;
  const slab = mesh(world, new T.PlaneGeometry(90, 70), mat(0x0a121c, 0.9), 0, -0.012, 0); slab.rotation.x = -pi / 2; slab.receiveShadow = true;
}
// ------------------------------------------------------------------ stands, boards, lamps
const uni = { t: { value: 0 }, hype: { value: 0.12 } }, stands = [], led = ledTexture(), ledMat = new T.MeshBasicMaterial({ map: led, toneMapped: false }); led.wrapS = T.RepeatWrapping;
const steps = [mat(0x142433, 0.92), mat(0x101c29, 0.92)], seatMat = mat(0x0f3d55, 0.7), seatsFar = [], seatsNear = [], seatsEnd = [[], []];
{
  const rows = 11, chairs = [];
  for (const side of [-1, 1]) for (let i = 0; i < rows; i++) { const y = 0.36 + i * 0.5, z = side * (11.3 + i * 0.92); box(world, steps[i % 2], 0, y / 2 - 0.1, z + side * 0.1, 46, y + 0.2, 0.92); for (let x = -22; x <= 22; x += 0.66) { if (Math.abs(Math.abs(x) - 7.5) < 0.5 || Math.abs(x) < 0.01) continue; (side < 0 ? seatsFar : seatsNear).push({ x: x + (i % 2) * 0.2, y: y - 0.02, z: z - side * 0.12, r: side < 0 ? 0 : pi }); chairs.push([x + (i % 2) * 0.2, y + 0.42, z + side * 0.24, 0]); } }
  for (const e of [-1, 1]) for (let i = 0; i < 9; i++) { const y = 0.36 + i * 0.5, x = e * (19.6 + i * 0.92); box(world, steps[i % 2], x + e * 0.1, y / 2 - 0.1, 0, 0.92, y + 0.2, 21); for (let z = -9.6; z <= 9.6; z += 0.66) { if (Math.abs(z) < 0.5) continue; seatsEnd[e > 0 ? 1 : 0].push({ x: x - e * 0.12, y: y - 0.02, z, r: -e * pi / 2 }); chairs.push([x + e * 0.24, y + 0.42, z, pi / 2]); } }
  const b = new T.InstancedMesh(new T.BoxGeometry(0.5, 0.62, 0.07), seatMat, chairs.length), d = new T.Object3D(); chairs.forEach((c, i) => { d.position.set(c[0], c[1], c[2]); d.rotation.y = c[3]; d.updateMatrix(); b.setMatrixAt(i, d.matrix); }); world.add(b);
  // upper bowl in the dark, with phone lights
  for (const s of [-1, 1]) { const u = mesh(world, new T.PlaneGeometry(74, 13), mat(0x070c13, 1), 0, 13.5, s * 27.5); u.rotation.x = s * 0.62; u.rotation.y = s > 0 ? pi : 0; const v = mesh(world, new T.PlaneGeometry(52, 13), mat(0x070c13, 1), s * 35, 13.5, 0); v.rotation.y = -s * pi / 2; }
  const n = 420, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = Math.random() < 0.6, s = Math.random() < 0.5 ? -1 : 1, h = Math.random(); P.set(a ? [(Math.random() - 0.5) * 70, 8.5 + h * 9, s * (23.5 + h * 6)] : [s * 33.8, 8 + h * 10, (Math.random() - 0.5) * 48], i * 3); } const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(P, 3)); world.add(new T.Points(g, new T.PointsMaterial({ color: 0xbfd4ee, size: 0.085, transparent: true, opacity: 0.75, fog: false })));
  // ribbon board round the bowl and courtside LED panels
  for (const [w, x, z, ry] of [[52, 0, -22.2, 0], [52, 0, 22.2, pi], [44, -29.4, 0, pi / 2], [44, 29.4, 0, -pi / 2]]) { const g2 = new T.PlaneGeometry(w, 0.95), u = g2.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * w / 26); const o = mesh(world, g2, ledMat, x, 7.0, z); o.rotation.y = ry; }
  const panel = (w, x, z, ry) => { const g2 = new T.PlaneGeometry(w, 0.72), u = g2.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * w / 19 + x * 0.05); const o = mesh(world, g2, ledMat, x, 0.5, z); o.rotation.y = ry; const c = box(world, steps[1], x - Math.sin(ry) * 0.12, 0.45, z - Math.cos(ry) * 0.12, w, 0.9, 0.2); c.rotation.y = ry; };
  panel(13, -15.5, -10.25, 0); panel(13, 15.5, -10.25, 0); panel(17.6, 0, -10.25, 0); for (const e of [-1, 1]) for (const s of [-1, 1]) panel(6.4, e * 18.1, s * 5.4, -e * pi / 2);
  // truss and lamp banks
  const truss = mat(0x1a222c, 0.5, 0.7); for (const z of [-7, 0, 7]) box(world, truss, 0, 16.4, z, 40, 0.25, 0.25); for (const x of [-16, -8, 0, 8, 16]) box(world, truss, x, 16.5, 0, 0.25, 0.25, 22);
  const lamp = glow("#fff6e6", 3.2); for (const x of [-14, -7, 0, 7, 14]) for (const z of [-7, 7]) { box(world, lamp, x, 16.15, z, 1.7, 0.06, 0.62); const c = mesh(world, new T.ConeGeometry(3.4, 11, 20, 1, true), new T.MeshBasicMaterial({ color: 0xfff1d8, transparent: true, opacity: 0.011, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false }), x, 10.6, z); c.renderOrder = 3; }
}
// centre-hung scoreboard
const jumbo = canvasTex(1024, 512, () => {}); { const j = group(world, 0, 11.3, 0), m = new T.MeshBasicMaterial({ map: jumbo, toneMapped: false }); box(j, mat(0x0a0f15, 0.5, 0.6), 0, 0, 0, 5.5, 2.9, 4.1); for (const [x, z, ry, w] of [[0, 2.06, 0, 5.2], [0, -2.06, pi, 5.2], [2.76, 0, pi / 2, 3.9], [-2.76, 0, -pi / 2, 3.9]]) mesh(j, new T.PlaneGeometry(w, 2.55), m, x, 0, z).rotation.y = ry; for (const y of [-1.65, 1.65]) { const o = mesh(j, new T.CylinderGeometry(3.4, 3.4, 0.32, 40, 1, true), ledMat, 0, y, 0); o.scale.z = 0.8; } for (const x of [-2, 2]) box(j, mat(0x222, 0.5, 0.8), x, 3.4, 0, 0.06, 4, 0.06); }
// sideline furniture: scorer's table, benches
const benchMat = mat(0x10425c, 0.62), metal = mat(0x8a98a4, 0.35, 0.85);
{
  box(world, mat(0x0b1c2b, 0.5), 0, 0.38, -8.95, 6.2, 0.76, 0.7); const g2 = new T.PlaneGeometry(6.1, 0.66), u = g2.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 0.5); mesh(world, g2, ledMat, 0, 0.39, -8.59);
  for (const x of [-2.2, -0.75, 0.75, 2.2]) { box(world, mat(0x11161c, 0.4, 0.4), x, 0.9, -8.95, 0.46, 0.28, 0.03).rotation.x = -0.25; const s = box(world, glow("#5fd8ff", 0.6), x, 0.9, -8.968, 0.42, 0.24, 0.005); s.rotation.x = -0.25; s.rotation.y = pi; }
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const x = s * (4.6 + i * 0.86); box(world, benchMat, x, 0.44, -8.72, 0.62, 0.09, 0.56); const b = box(world, benchMat, x, 0.86, -9.02, 0.62, 0.62, 0.07); b.rotation.x = -0.1; for (const q of [-0.25, 0.25]) box(world, metal, x + q, 0.2, -8.74, 0.035, 0.42, 0.46); }
}
// ------------------------------------------------------------------ hoops
const hoops = [], faceTex = canvasTex(256, 160, () => {}), _ = (faceTex.flipY = false), faceMat = new T.MeshBasicMaterial({ map: faceTex, toneMapped: false });
async function buildHoops() {
  const g = (await loader.parseAsync(hoopData.buffer, "")).scene; g.updateMatrixWorld(true);
  const led0 = mat(0x2a0505, 0.4), M = { Pad: mat(0x0d3a52, 0.58, 0, { envMapIntensity: 0.9 }), PadTrim: mat(MINT, 0.5), Steel: mat(0x9eabb5, 0.26, 1), Dark: mat(0x15191f, 0.45, 0.5), Frame: mat(0xe3e8ec, 0.18, 1), Rim: mat(0xff3a0c, 0.3, 0.2, { emissive: 0x3a0900 }), Line: mat(0xffffff, 0.35, 0, { emissive: 0x777777 }), ClockBody: mat(0x08090c, 0.42), Hose: mat(0x060606, 0.7) };
  for (const s of [-1, 1]) {
    const h = group(world), o = g.clone(true); h.position.x = s * 12.45; h.rotation.y = s < 0 ? pi : 0; h.add(o);
    const item = { s, root: h, parts: [], red: led0.clone(), rim: null, shake: 0 }; const glass = new T.MeshPhysicalMaterial({ color: 0xcfeaf5, transparent: true, opacity: 0.17, roughness: 0.03, metalness: 0, envMapIntensity: 2.2, side: T.DoubleSide, depthWrite: false });
    o.traverse((m) => { if (!m.isMesh) return; const n = m.name.replace(/_\d+$|\.\d+$/, ""), mn = m.material.name; m.material = /^ClockFace/.test(n) || mn === "ClockFace" ? faceMat : mn === "RedLight" ? item.red : mn === "Glass" ? glass : M[mn] || M.Steel; m.castShadow = mn !== "Glass" && mn !== "ClockFace"; m.receiveShadow = true; if (mn === "Rim") item.rim = m; item.parts.push(m); });
    item.net = new Net(world, s * 12.45, 3.045, 0); hoops.push(item);
  }
}
// ------------------------------------------------------------------ ball
const ball = group(), trail = []; let pebble;
async function buildBall() {
  const g = (await loader.parseAsync(ballData.buffer, "")).scene; pebble = normalTex(256, 256, (x, y) => { const a = Math.sin(x * 0.785) * Math.sin(y * 0.785 + (Math.floor(x / 8) % 2) * 3.14); return Math.max(0, a); }, 1.2); pebble.repeat.set(9, 5);
  g.traverse((m) => { if (m.isMesh) { m.material = new T.MeshStandardMaterial({ color: 0xd9672a, vertexColors: true, roughness: 0.6, normalMap: pebble, normalScale: new T.Vector2(0.5, 0.5), envMapIntensity: 0.6 }); m.castShadow = true; } });
  if (!ball.children.length) ball.add(g);
  for (let i = 0; i < 16; i++) { const t = mesh(scene, new T.SphereGeometry(0.1 * (1 - i / 18), 10, 8), new T.MeshBasicMaterial({ color: MINT, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); t.visible = false; trail.push(t); }
}
// ------------------------------------------------------------------ contact shadows: one soft blob per foot and body
const BL = 80, blobG = new T.PlaneGeometry(1, 1); blobG.rotateX(-pi / 2); const aA = new T.InstancedBufferAttribute(new Float32Array(BL), 1); blobG.setAttribute("aA", aA);
const blobM = new T.MeshBasicMaterial({ color: 0x120800, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: canvasTex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(0.45, "rgba(255,255,255,.55)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }) });
blobM.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aA; varying float vA;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvA = aA;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vA;").replace("#include <opaque_fragment>", "diffuseColor.a *= vA;\n#include <opaque_fragment>"); };
const blobs = new T.InstancedMesh(blobG, blobM, BL); blobs.frustumCulled = false; blobs.renderOrder = 1; scene.add(blobs); let nb = 0; const bd = new T.Object3D();
function blob(x, z, w, d, rot, a, y = 0.012) { if (nb >= BL || a <= 0.01) return; bd.position.set(x, y + nb * 2e-5, z); bd.rotation.y = rot; bd.scale.set(w, 1, d); bd.updateMatrix(); blobs.setMatrixAt(nb, bd.matrix); aA.array[nb++] = a; }
// ------------------------------------------------------------------ guides painted on the floor
const chev = canvasTex(64, 32, (g) => { g.clearRect(0, 0, 64, 32); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(8, 2); g.lineTo(30, 2); g.lineTo(50, 16); g.lineTo(30, 30); g.lineTo(8, 30); g.lineTo(28, 16); g.fill(); }); chev.wrapS = T.RepeatWrapping;
class Ribbon {
  constructor(color, w, tex) { this.n = 24; this.w = w; const g = new T.BufferGeometry(), N = this.n + 1, id = []; this.p = new Float32Array(N * 6); this.u = new Float32Array(N * 4); for (let i = 0; i < this.n; i++) id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(id); g.setAttribute("position", new T.BufferAttribute(this.p, 3)); g.setAttribute("uv", new T.BufferAttribute(this.u, 2)); this.m = mesh(scene, g, new T.MeshBasicMaterial({ color, map: tex, transparent: true, depthWrite: false, side: T.DoubleSide, opacity: 0.9, toneMapped: false })); this.m.frustumCulled = false; this.m.renderOrder = 2; this.a = 0; }
  set(on, A, B, bend, t, dt) {
    this.a += ((on ? 1 : 0) - this.a) * Math.min(1, dt * 8); this.m.visible = this.a > 0.02; this.m.material.opacity = this.a * 0.8; if (!on || !this.m.visible) return;
    const dx = B.x - A.x, dz = B.y - A.y, L = Math.hypot(dx, dz) || 1, cx = (A.x + B.x) / 2 - (dz / L) * bend, cz = (A.y + B.y) / 2 + (dx / L) * bend; let px = A.x, pz = A.y, run = 0;
    for (let i = 0; i <= this.n; i++) { const k = i / this.n, x = A.x * (1 - k) ** 2 + 2 * cx * k * (1 - k) + B.x * k * k, z = A.y * (1 - k) ** 2 + 2 * cz * k * (1 - k) + B.y * k * k, tx = 2 * (1 - k) * (cx - A.x) + 2 * k * (B.x - cx), tz = 2 * (1 - k) * (cz - A.y) + 2 * k * (B.y - cz), l = Math.hypot(tx, tz) || 1; run += Math.hypot(x - px, z - pz); px = x; pz = z; const w = this.w * Math.min(1, k * 8, (1 - k) * 8 + 0.3); this.p.set([x - (tz / l) * w, 0.022, z + (tx / l) * w, x + (tz / l) * w, 0.022, z - (tx / l) * w], i * 6); this.u.set([run / 0.55 - t * 2.2, 0, run / 0.55 - t * 2.2, 1], i * 4); }
    this.m.geometry.attributes.position.needsUpdate = this.m.geometry.attributes.uv.needsUpdate = true;
  }
}
const route = new Ribbon("#00a98a", 0.21, chev), cutway = new Ribbon("#ff7a1a", 0.21, chev), guardline = new Ribbon("#e8321c", 0.075, canvasTex(16, 4, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 16, 4); }));
const GO = "#00a98a", ringT = (inner) => canvasTex(128, 128, (g) => { g.translate(64, 64); g.strokeStyle = "#fff"; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, inner, 0, 7); g.stroke(); g.lineWidth = 3; g.globalAlpha = 0.6; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, inner + 9, i * 1.57 + 0.2, i * 1.57 + 1.1); g.stroke(); } });
const disc = (c, s) => { const o = mesh(scene, new T.PlaneGeometry(s, s), new T.MeshBasicMaterial({ map: ringT(48), color: c, transparent: true, depthWrite: false, toneMapped: false })); o.rotation.x = -pi / 2; o.renderOrder = 2; o.visible = false; return o; };
const meRing = disc(GO, 1.45), manRing = disc("#e8321c", 1.25), spotRing = disc(GO, 1.1), hotRings = [disc("#ff8a26", 1.35), disc("#ff8a26", 1.35)], arrow = mesh(scene, new T.ConeGeometry(0.075, 0.14, 4), glow(MINT, 1.2)); arrow.rotation.x = pi; arrow.visible = false;
// ------------------------------------------------------------------ people
let actors = [], extras = [], refs = [], assets = {}, fansReady = false; const ext = {};
function staffLook(i) { const l = look(i + 31, i % 2, 2); return { ...l, hair: ["HairBuzz", "HairFade", "HairTop"][i % 3], beard: i % 3 === 1, body: { Big: i % 2 ? 0.5 : 0, FaceB: l.skin === 2 ? 1 : 0 } }; }
function person(i, x, z, ry, clip, o) { const a = new Actor({ look: staffLook(i), staff: { shirt: "#1c2733", pants: "#101318", ...o }, height: o?.h || 1.82, far: true }); world.add(a.root); a.root.position.set(x, 0, z); a.root.rotation.y = ry; a.clip = clip; a.tick = i; extras.push(a); return a; }
async function buildPeople() {
  await loadPlayers();
  for (let i = 0; i < 3; i++) { const a = person(i, [0, -11, 11][i], [-7.95, 7.9, -7.9][i], 0, "idle", { shirt: "#8f979f", pants: "#111317", h: 1.86 }); a.ref = i; a.x = a.root.position.x; a.z = a.root.position.z; a.vx = a.vz = 0; a.ph = 0; a.face = i === 1 ? pi : 0; refs.push(a); }
  for (const s of [-1, 1]) { const c = person(5 + s, s * 3.7, -8.25, 0, "dejected", { shirt: s < 0 ? "#12374d" : "#5a1f16", h: 1.88 }); c.coach = s; person(8 + s, s * 9.95, -8.6, 0, "sit", { shirt: s < 0 ? "#1b4c66" : "#7a2a1b" }); person(11 + s, s * 1.45, -9.5, 0, "sit", { shirt: "#e8e4da" }); }
  const camM = mat(0x0b0c0e, 0.4, 0.4), lens = mat(0x1b1d22, 0.25, 0.7);
  for (const e of [-1, 1]) for (const z of [-4.6, -3.2, 3.4, 4.8]) { const i = 20 + e * 3 + z | 0, a = person(Math.abs(i), e * 16.9, z, -e * pi / 2 + (z > 0 ? -e : e) * -0.16, "kneel", { shirt: ["#262b33", "#3c2f2a", "#2f3a33"][Math.abs(i) % 3] }); const c = group(a.root, 0, 1.04 * a.k * 1.02, 0.52 * a.k); box(c, camM, 0, 0, 0, 0.15, 0.11, 0.08); const l = mesh(c, new T.CylinderGeometry(0.045, 0.05, 0.2, 16), lens, 0, 0, 0.13); l.rotation.x = pi / 2; a.flash = mesh(c, new T.PlaneGeometry(0.7, 0.7), new T.MeshBasicMaterial({ map: blobM.map, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), 0, 0.1, 0.1); a.snap = Math.random() * 5; a.photo = true; }
}
async function buildCrowd() {
  const g = (await loader.parseAsync(fanData.buffer, "")).scene; g.updateMatrixWorld(true); let fan; g.traverse((o) => { if (o.isMesh) fan = o; });
  const keep = [0.42, 0.72, 0.94][gfx.q]; for (const s of [seatsFar, seatsNear, ...seatsEnd]) { const m = crowd(fan, s.filter(() => Math.random() < keep), uni); world.add(m); stands.push(m); } fansReady = true;
}
export const ready = (async () => { await Promise.all([buildHoops(), buildBall(), buildCrowd()]); await buildPeople(); clear(); gfx.ready = true; })();
ready.catch((e) => console.error("FIVE assets", e));
// ---- user supplied models (model workshop)
async function load(buf, fbx) { if (fbx) { const o = new FBXLoader().parse(buf, ""); return { scene: o, animations: o.animations }; } return loader.parseAsync(buf, ""); }
function fit(root, h, axis = "y") { const b = new T.Box3().setFromObject(root), s = b.getSize(new V3()), c = b.getCenter(new V3()), k = h / s[axis]; if (!isFinite(k)) throw Error("模型尺寸無效"); const g = new T.Group(); g.add(root); root.position.sub(new V3(c.x, axis === "r" ? c.y : axis === "y" && h < 1 ? c.y : b.min.y, c.z)); g.scale.setScalar(k); return g; }
export async function replace(k, file) {
  const a = await load(await file.arrayBuffer(), /fbx$/i.test(file.name));
  if (k === "ball") { const o = fit(a.scene, 0.24); ball.clear(); ball.add(o); } else if (k === "court") { const o = fit(a.scene, 32, "x"); floor.clear(); floor.add(o); hoops.length = 0; } else { if (k === "motion" && !a.animations.length) throw Error("無動畫軌"); assets[k] = a; clear(); }
}
const LEGACY = [[/drib|cross|legs|behind|spin|hesi|stepback|post/i, ["dribble"]], [/jumper|pullup|fade|ft|hook|floater/i, ["shoot"]], [/layup|euro|reverse/i, ["layup", "shoot"]], [/dunk|tomahawk|windmill|putback/i, ["dunk", "layup", "shoot"]], [/guard|slide|box|steal/i, ["guard"]], [/rebound|block|contest|leap/i, ["jump"]], [/pass|catch/i, ["pass"]], [/run|jog|walk|back/i, ["run", "walk"]], [/sit/i, ["sit"]]];
class Guest { // external rig with its own clips
  constructor(a, p) { this.root = new T.Group(); const m = clone(a.scene); this.root.add(fit(m, p.h)); this.mixer = new T.AnimationMixer(m); this.clips = [...(assets.motion?.animations || []), ...a.animations]; this.b = { RightHand: m.getObjectByName("mixamorigRightHand"), LeftHand: m.getObjectByName("mixamorigLeftHand") }; this.guest = true; this.ball = new V3(); this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); }
  blend(want, dt) { const k = want.reduce((a, b) => (b[1] > a[1] ? b : a), ["idle", 0])[0], L = LEGACY.find(([r]) => r.test(k))?.[1] || ["idle"], find = (n) => this.clips.find((c) => c.name.toLowerCase().includes(n)), c = [k.toLowerCase(), ...L, "idle"].map(find).find(Boolean) || this.clips[0]; if (c) { const x = this.mixer.clipAction(c); if (x !== this.now) { x.reset().play(); this.now && this.now.crossFadeTo(x, 0.14, false); this.now = x; } } this.mixer.update(Math.min(0.1, dt)); }
  locomote(mode, f, s) { return [[mode === "dribble" || mode === "post" ? "dribble" : Math.hypot(f, s) > 0.4 ? "run" : mode === "guard" ? "guard" : "idle", 1, 0]]; }
  setLod() {} fingers() {} turnHead() {} plant() {} dispose() {}
}
export function clear() { for (const a of actors) if (a) { scene.remove(a.root); a.dispose(); } actors = []; last.t = -1; }
const last = { t: -1, own: null, off: new V3(), pos: new V3(0, 1, 0), key: "", n: -1 };
function actorFor(p) { const e = assets[p.t ? "away" : "home"], a = e ? new Guest(e, p) : new Actor({ look: look(p.i, p.t, p.j), team: p.t, number: (p.i % 10) + 1 + (p.t ? 10 : 0), height: p.h }); scene.add(a.root); return a; }
const tmp = new V3(), tmp2 = new V3(), want = [];
const FULL = new Set(["fall", "stumble", "crash", "sit", "sitclap"]);
function pose(a, p, game, dt, snap, far) {
  if (Math.hypot(a.root.position.x - p.x, a.root.position.z - p.y) > 1.1) { a.lock = {}; snap = true; }
  const k = p.h / 2, c = Math.cos(p.face), s = Math.sin(p.face), f = (p.vx * s + p.vy * c) / k, l = (p.vx * c - p.vy * s) / k, act = p.act;
  want.length = 0; let w = 0;
  if (act && CLIPS[act.k]) { w = 1; want.push([act.k, 1, Math.min(act.t, CLIPS[act.k].dur), act.m]); if (act.k === "catch" || act.k === "bump" || act.k === "recoil") { w = act.k === "catch" ? 0.8 : 0.9; want[0][1] = w; } const left = (act.d ?? 9) - act.t; if (left < 0.16 && !a.guest) { w *= Math.max(0, left / 0.16); want[0][1] = w; } }
  if (w < 1) for (const q of a.locomote(p.mode || "free", f, l, p.ph, p.hand === 1, dt)) want.push([q[0], q[1] * (1 - w), q[2], q[3]]);
  a.root.position.set(p.x, p.lift || 0, p.y); a.root.rotation.y = p.face; a.blend(want, dt, snap, act ? 19 : 13); a.root.updateMatrixWorld(true);
  if (a.guest) return;
  const still = !act || (act.k !== "fall" && !act.gone && !(p.lift > 0) && !["rebound", "block", "contest", "leap", "dunk", "dunk2", "tomahawk", "windmill", "putback", "layup", "euro", "reverse", "spinlay", "floater"].includes(act.k));
  if (!far && !FULL.has(act?.k)) { if (!snap) a.plant(dt, still && !(p.lift > 0)); else a.lock = {}; a.turnHead(last.pos, act ? (act.shot || act.charge ? 0.25 : 0.35) : 0.85); }
}
const sock = new V3();
function ballOf(a, game, p) { // the hand that owns the ball decides where it is
  if (!a) return false; const B = a.b.Ball, has = p.act ? CLIPS[p.act.k]?.ball : /dribble|post|hold/.test(p.mode);
  if (B && has) { B.getWorldPosition(sock); sock.y = Math.max(0.12, sock.y); return true; }
  const R = a.b.RightHand, L = a.b.LeftHand; if (!R || !L) return false; R.getWorldPosition(sock); L.getWorldPosition(tmp2); if (a.guest && p.mode === "dribble") { if (p.hand === 1) sock.copy(tmp2); sock.y = 0.13 + Math.abs(Math.cos(p.ph * pi)) * Math.max(0.1, sock.y - 0.2); } else sock.lerp(tmp2, 0.5); return true;
}
// ------------------------------------------------------------------ camera
const C = { p: new V3(16, 8, 14), l: new V3(3, 1, 0), fov: 40, shake: 0, cut: true }, cp = new V3(), cl = new V3();
// first person: main.js steers yaw and pitch, the camera rides the player's own head
export const fpv = { fp: false, yaw: 0, pitch: -0.14, eye: new V3(), live: false, bob: 1 };
let headless = null; const fpq = new T.Quaternion(), fpq2 = new T.Quaternion(), fpq3 = new T.Quaternion(), fpa = new V3();
function firstPerson(game, dt, aspect) {
  const u = game.u, a = actors[u.i]; if (!a || a.guest || !a.b.Head) return false;
  // head-up handling: straighten the hunch for the eyes' sake, so the hands and the ball come out in front instead of under the chin
  const S = a.b.Spine, hp = a.b.Hips.getWorldPosition(tmp2), nk = a.b.Neck.getWorldPosition(tmp), fx = Math.sin(u.face), fz = Math.cos(u.face), lean = Math.atan2((nk.x - hp.x) * fx + (nk.z - hp.z) * fz, nk.y - hp.y);
  if (S && lean > 0.12) { const th = Math.min(0.95, (lean - 0.05) * 1.05); fpq.setFromAxisAngle(fpa.set(-fz, 0, fx), th); S.parent.getWorldQuaternion(fpq2); S.quaternion.premultiply(fpq3.copy(fpq2).invert().multiply(fpq).multiply(fpq2)); S.updateWorldMatrix(false, true); }
  const H = a.b.Neck; H.scale.setScalar(1); H.updateWorldMatrix(false, true);
  // a steady eye: it rides the body, not the swaying head, so the picture never wobbles; jumps still lift it
  const k = a.k, cy = Math.cos(fpv.yaw), sy = Math.sin(fpv.yaw), tall = u.h * 0.935 + (u.lift || 0) + (u.act?.gone ? 0.25 : 0);
  tmp.set(u.x + sy * 0.06, tall, u.y + cy * 0.06);
  if (!fpv.live || tmp.distanceTo(fpv.eye) > 1.2) fpv.eye.copy(tmp); else { const f = 1 - Math.exp(-dt * 22), fy = 1 - Math.exp(-dt * 10); fpv.eye.x += (tmp.x - fpv.eye.x) * f; fpv.eye.z += (tmp.z - fpv.eye.z) * f; fpv.eye.y += (tmp.y - fpv.eye.y) * fy; }
  fpv.live = true; H.scale.setScalar(0.001); H.updateWorldMatrix(false, true); headless = a;
  const cp2 = Math.cos(fpv.pitch); cam.position.copy(fpv.eye); tmp2.set(fpv.eye.x + sy * cp2, fpv.eye.y + Math.sin(fpv.pitch), fpv.eye.z + cy * cp2); cam.lookAt(tmp2);
  C.shake *= Math.exp(-dt * 5.5); // no camera shake in first person: it only makes you lose the floor
  // lens shift: the horizon sits in the upper third, so the floor, the hands and the ball fill the lower frame
  const fov = aspect < 1 ? 98 : aspect < 1.5 ? 92 : 88, W = r.lastW, Hh = r.lastH; if (Math.abs(cam.fov - fov) > 0.01 || cam.near !== 0.04 || !cam.view || cam.view.fullHeight !== Math.round(Hh * 1.32)) { cam.fov = fov; cam.near = 0.04; cam.aspect = W / Math.round(Hh * 1.32); cam.setViewOffset(W, Math.round(Hh * 1.32), 0, Math.round(Hh * 0.32), W, Hh); cam.updateProjectionMatrix(); }
  C.p.copy(cam.position); C.l.copy(tmp2); C.fov = fov; C.cut = true; cam.updateMatrixWorld(); return true;
}
export function shake(a) { C.shake = Math.max(C.shake, a); }
export function cut() { C.cut = true; }
const focus = { x: 0, z: 0 };
function direct(game, dt, menu, fx, aspect) {
  const b = game.ball, u = game.u; let fov = 34, ease = 5, w = C.w || 0;
  if (menu) { const a = performance.now() * 0.00004; cp.set(Math.cos(a + 0.75) * 15, 4.6 + Math.sin(a * 3) * 0.8, Math.sin(a + 0.75) * 12.5); cl.set(-2.2, 1.6, 0); fov = 38; ease = 2; }
  else if (fx?.finale) {
    const m = game.P[fx.finale.mvp], t = fx.finale.t, q = m.face; if (t < 3.4) { const a = 0.9 + t * 0.22; cp.set(m.x * 0.4 + Math.sin(a) * 7.8, 1.5 + t * 0.35, 1 + Math.cos(a) * 7.8); cl.set(m.x * 0.5, 1.35, m.y * 0.5); fov = 40; } else { const a = q + 0.5 - (t - 3.4) * 0.11, d = aspect < 1 ? 3.6 : 2.5; cp.set(m.x + Math.sin(a) * d, 1.45, m.y + Math.cos(a) * d); cl.set(m.x + Math.cos(a) * 0.52, m.h * 0.83, m.y - Math.sin(a) * 0.52); fov = 30; if (!fx.finale.cut) { fx.finale.cut = true; C.cut = true; } }
  } else if (game.replaying) {
    const by = game.P[fx.by], s = game.dir(by.t) * (fx.rim === -1 ? -1 : 1), rx = s * 12.45, v = fx.view || 0, side = fx.side || 1, px = by.x, pz = by.y;
    if (v === 0) { if (fx.rim) { cp.set(rx - s * 3.9, 0.75, side * 3.7); cl.set(px * 0.55 + rx * 0.45, 1.5 + Math.max(0, game.ball.z - 1.4) * 0.5, pz * 0.6); fov = 44; } else { const dx = rx - px, dz = -pz, L = Math.hypot(dx, dz) || 1; cp.set(px + (dx / L) * 3.1 - (dz / L) * 2.6 * side, 0.85, pz + (dz / L) * 3.1 + (dx / L) * 2.6 * side); cl.set(px * 0.86 + game.ball.x * 0.14, 1.35 + Math.max(0, game.ball.z - 2) * 0.22, pz * 0.86 + game.ball.y * 0.14); fov = 42; } ease = 7; }
    else if (v === 1) { cp.set(rx + s * 1.9, 3.75, side * 1.6); cl.set(px * 0.7 + rx * 0.3, 1.5, pz * 0.8); fov = 52; ease = 7; }
    else if (v === 2) { cp.set(px - s * 4.6, 2.3, pz * 0.7 + side * 2.2); cl.set(px + s * 2.2, 1.5, pz * 0.5); fov = 44; ease = 4; }
    else { cp.set(b.x * 0.75, 7.2, 12); cl.set(b.x * 0.88, 1.1, b.y * 0.4); fov = 32; ease = 4; }
  } else {
    const f = u.on ? 0.5 : 1, gx = u.x * (1 - f) + b.x * f, gz = u.y * (1 - f) + b.y * f, k = Math.min(1, dt * 3.4); focus.x += (gx - focus.x) * k; focus.z += (gz - focus.z) * k;
    const spread = u.on ? Math.abs(b.x - u.x) : 0, zoom = Math.max(1, 1.62 / aspect, 0.62 + spread * 0.062 / Math.min(1.3, aspect / 1.4));
    if (game.rear) { const s = game.dir(0), q = u.on ? u : b, bx = s > 0 ? Math.min(q.x, b.x) : Math.max(q.x, b.x); cp.set(bx - s * 7.6 * zoom, 4.7 * zoom, focus.z * 0.72); cl.set(bx + s * 3.6, 1.15, focus.z * 0.66); fov = 42; }
    else { cp.set(focus.x * 0.80, 6.9 * zoom, focus.z * 0.42 + 12.9 * zoom); cl.set(focus.x * 0.92, 0.95, focus.z * 0.5 - 0.15); fov = 34; }
    ease = 9;
    if (fx?.punch) { // push in on the moment, then hand the picture back
      const p = game.P[fx.punch.by], q = Math.sin(Math.min(1, fx.punch.t / fx.punch.d) * pi) ** 0.8 * 0.62, s = game.dir(p.t); tmp.set(p.x - s * 4.4, 1.15, p.y + 4.8); cp.lerp(tmp, q); tmp.set(p.x + s * 0.4, 1.75 + (p.lift || 0), p.y * 0.8); cl.lerp(tmp, Math.min(1, q * 1.4)); fov += 6 * q; ease = 14;
    }
  }
  if (C.cut) { C.p.copy(cp); C.l.copy(cl); C.fov = fov; C.cut = false; } else { const k = 1 - Math.exp(-dt * ease); C.p.lerp(cp, k); C.l.lerp(cl, k); C.fov += (fov - C.fov) * k; }
  cam.position.copy(C.p); cam.lookAt(C.l); if (C.shake > 0.002) { const n = performance.now() * 0.05; cam.position.x += Math.sin(n * 1.7) * C.shake * 0.12; cam.position.y += Math.sin(n * 2.3) * C.shake * 0.10; cam.rotation.z += Math.sin(n * 1.9) * C.shake * 0.012; C.shake *= Math.exp(-dt * 5.5); }
  if (Math.abs(cam.fov - C.fov) > 0.01 || cam.near !== 0.08 || cam.view?.enabled) { cam.fov = C.fov; cam.near = 0.08; cam.aspect = r.lastW / r.lastH; cam.clearViewOffset(); cam.updateProjectionMatrix(); }
  cam.updateMatrixWorld();
}
export function screenAt(x, y, z) { const v = new V3(x, y, z).applyMatrix4(cam.matrixWorldInverse), behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix); return { x: (v.x + 1) * 0.5 * r.lastW, y: (1 - v.y) * 0.5 * r.lastH, behind, cx: v.x, cy: v.y }; }
export function project(p) { const v = new V3(p.x, p.h * 0.72 + (p.lift || 0), p.y).project(cam); return [(v.x + 1) * 0.5 * r.lastW, (1 - v.y) * 0.5 * r.lastH]; }
// ------------------------------------------------------------------ officials
function official(a, game, dt, n) {
  const s = game.dir(game.off), bx = game.ball.x, T3 = [[Math.max(-9, Math.min(9, bx - s * 4.5)), -7.95], s < 0 ? [-14.9, 4.6] : [-3.5, 8.0], s > 0 ? [14.9, 4.6] : [3.5, 8.0]][n], dx = T3[0] - a.x, dz = T3[1] - a.z, d = Math.hypot(dx, dz), v = d > 0.35 ? Math.min(4.6, d * 1.6) : 0;
  a.vx += ((dx / (d || 1)) * v - a.vx) * Math.min(1, dt * 5); a.vz += ((dz / (d || 1)) * v - a.vz) * Math.min(1, dt * 5); a.x += a.vx * dt; a.z += a.vz * dt; const sp = Math.hypot(a.vx, a.vz), to = sp > 1.8 ? Math.atan2(a.vx, a.vz) : Math.atan2(bx - a.x, game.ball.y - a.z); a.face += Math.atan2(Math.sin(to - a.face), Math.cos(to - a.face)) * Math.min(1, dt * 7);
  const c = Math.cos(a.face), q = Math.sin(a.face), f = (a.vx * q + a.vz * c) / a.k, l = (a.vx * c - a.vz * q) / a.k; a.ph = (a.ph + dt * (sp > 0.15 ? Math.max(0.8, sp / a.k / (sp < 2 ? 1.6 : 2.9)) : 0)) % 1;
  if (game.whistle && a.heard !== game.whistle.time && game.now - game.whistle.time < 1) { a.heard = game.whistle.time; if (n === 0 || n === 1) a.sig = [game.whistle.k === "charge" ? "refCharge" : "refFoul", 0]; }
  if (game.clip && a.seen !== game.clip.id && /三分/.test(game.clip.title)) { a.seen = game.clip.id; if (n !== 1) a.sig = ["refThree", 0]; }
  want.length = 0; let w = 0; if (a.sig) { a.sig[1] += dt; const D = CLIPS[a.sig[0]].dur; if (a.sig[1] >= D) a.sig = null; else { w = sp > 1.5 ? 0.6 : 1; want.push([a.sig[0], w, a.sig[1]]); } } for (const x of a.locomote("free", f, l, a.ph, false, dt)) want.push([x[0], x[1] * (1 - w), x[2]]);
  a.root.position.set(a.x, 0, a.z); a.root.rotation.y = a.face; a.blend(want, dt, false, 11);
}
// ------------------------------------------------------------------ frame
let lost = false; r.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; gfx.lost = (gfx.lost || 0) + 1; }); r.domElement.addEventListener("webglcontextrestored", () => { lost = false; scene.environment = environment(r); if (!gfx.fixed && gfx.q > 0) gfx.q--; r.lastW = 0; });
let frame = 0, banner = "";
export function boards(text, a, b) { if (banner === text) return; banner = text; paintLED(led.ctx, text || "HARBOR LEAGUE", a, b); led.needsUpdate = true; }
export function render(game, dt, menu = false, fx = null, rdt = dt) {
  const W = r.domElement.clientWidth, H = r.domElement.clientHeight; if (!W || !H || lost) return; frame++;
  const aspect = W / H; if (cam.aspect !== aspect || W !== r.lastW || H !== r.lastH || gfx.q !== r.lastQ) {
    r.lastW = W; r.lastH = H; r.lastQ = gfx.q; cam.aspect = aspect; cam.clearViewOffset(); cam.updateProjectionMatrix(); r.setPixelRatio(Math.min([1, 1.35, 1.75][gfx.q], devicePixelRatio || 1, Math.sqrt([0.95e6, 1.7e6, 3.4e6][gfx.q] / (W * H)))); r.setSize(W, H, false);
    const ms = [1024, 1536, 2048][gfx.q]; if (key.shadow.mapSize.x !== ms) { key.shadow.mapSize.set(ms, ms); key.shadow.map?.dispose(); key.shadow.map = null; } mirror.rt?.dispose(); mirror.rt = null; mirror.on.value = 0;
    if (gfx.q > 1) { const k = r.getPixelRatio() * 0.5; mirror.rt = new T.WebGLRenderTarget(Math.max(2, W * k | 0), Math.max(2, H * k | 0), { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, type: T.HalfFloatType }); mirror.tex.value = mirror.rt.texture; mirror.on.value = 1; }
  }
  if (!gfx.ready) { r.render(scene, cam); return; }
  // adaptive quality: step down only after a sustained slow spell
  if (!gfx.fixed && rdt > 0 && rdt < 0.3) { gfx.ms += (rdt * 1000 - gfx.ms) * 0.04; gfx.slow = gfx.ms > 34 ? gfx.slow + rdt : 0; if (gfx.slow > 3.5 && gfx.q > 0) { gfx.q--; gfx.slow = 0; gfx.ms = 16; } }
  const b = game.ball, u = game.u, jump = game.now < last.t - 0.001 || game.now - last.t > 0.5 || last.replay !== !!game.replaying, snap = jump || (fx && fx.snap); last.t = game.now; last.replay = !!game.replaying;
  uni.t.value += rdt; const hype = menu ? 0.2 : fx?.finale ? 1.4 : Math.min(1.5, 0.12 + (game.hype || 0) * 0.55); uni.hype.value += (hype - uni.hype.value) * Math.min(1, rdt * 4); led.offset.x -= rdt * 0.018;
  direct(game, rdt, menu, fx, aspect);
  // people on the floor and on the benches
  nb = 0; const seat = [0, 0], carrier = game.owner || (game.phase === "free" ? game.ft : game.phase === "dead" && game.taken ? game.inbound : null);
  for (const p of game.P) {
    let a = actors[p.i]; if (!a) a = actors[p.i] = actorFor(p);
    if (!p.on && !fx?.finale) {
      const s = seat[p.t]++; if (a.guest) { a.root.visible = false; continue; } a.root.visible = true; a.setLod(1); if (a.shade !== false) { a.shade = false; a.lod[1].forEach((o) => (o.castShadow = false)); } if ((frame + p.i) % 4 && !jump) continue;
      a.root.position.set((p.t ? 1 : -1) * (4.6 + s * 0.86), 0, -8.66); a.root.rotation.y = 0; a.clock += rdt * 4; const c = uni.hype.value > 0.55 && (game.run?.[p.t] > 0 || fx?.finale) ? 1 : 0; a.blend([["sit", 1 - c, (a.clock + p.i * 0.7) % CLIPS.sit.dur], ["sitclap", c, (a.clock * 1.1 + p.i * 0.3) % CLIPS.sitclap.dur]], rdt * 4, jump, 5); continue;
    }
    a.root.visible = true; if (a.shade === false) { a.shade = true; a.lod[1].forEach((o) => (o.castShadow = true)); } const d = cam.position.distanceTo(tmp.set(p.x, 1, p.y)) * (cam.fov / 36); a.setLod(d < [4.6, 8.5, 21][gfx.q] ? 0 : 1);
    pose(a, p, game, dt, snap, gfx.q < 1 && d > 14); if (a.guest) { blob(p.x, p.y, 0.95, 0.95, 0, 0.5); continue; }
    // dynamic contact shadows: tight under planted soles, fading as they lift
    for (const S of ["Left", "Right"]) { a.foot(S, tmp); const h = Math.max(0, tmp.y - 0.05 * a.k); blob(tmp.x - Math.sin(p.face) * 0.045, tmp.z - Math.cos(p.face) * 0.045, 0.26 + h * 0.5, 0.42 + h * 0.5, p.face, 0.78 * Math.exp(-h * 6.5)); }
    a.b.Hips.getWorldPosition(tmp); blob(tmp.x, tmp.z, 0.95, 0.95, 0, 0.34 * Math.exp(-Math.max(0, tmp.y - a.k * 1.0) * 1.1));
  }
  if (headless) { headless.b.Neck.scale.setScalar(1); headless.b.Neck.updateWorldMatrix(false, true); headless = null; }
  const fp = fpv.fp && !menu && !fx?.finale && !game.replaying && u.on && firstPerson(game, rdt, aspect); if (!fp) fpv.live = false; fpv.on = !!fp;
  // ball: follow the carrier's hand, blend across every hand-over
  let held = null; if (carrier && actors[carrier.i] && ballOf(actors[carrier.i], game, carrier)) { held = carrier; tmp.copy(sock); } else tmp.set(b.x, b.z, b.y);
  const f = game.fly; if (f?.kind === "shot" && f.p.act && f.f < 1 && /dunk|tomahawk|windmill|putback/.test(f.p.act.k) && !f.block) { const h = actors[f.p.i].b?.RightHand; if (h) { h.getWorldPosition(tmp2); const x = game.dir(f.p.t) * 12.45; tmp2.set(x + (tmp2.x - x) * 0.4, 3.12 - f.f * 0.1, tmp2.z * 0.4); tmp.lerp(tmp2, 1 - f.f); } }
  const who = held ? held.i : f ? f.kind : "loose"; if (jump) last.off.set(0, 0, 0); else if (who !== last.own) last.off.copy(last.pos).sub(tmp); last.own = who; if (last.off.lengthSq() > 9) last.off.set(0, 0, 0);
  if (held && !game.replaying) held.socket = { x: tmp.x, y: tmp.z, z: tmp.y };
  last.off.multiplyScalar(Math.exp(-dt * (held ? 13 : 20))); tmp.add(last.off); const mv = tmp2.copy(tmp).sub(last.pos); last.pos.copy(tmp); ball.position.copy(tmp);
  if (f && !held) { const l = Math.hypot(mv.x, mv.z); if (l > 1e-4) { const back = f.kind === "shot" ? -1 : 0.4; ball.rotateOnWorldAxis(tmp2.set(mv.z / l, 0, -mv.x / l), back * dt * 11); } } else if (held?.mode === "dribble") ball.rotateOnWorldAxis(tmp2.set(1, 0, 0), dt * 5);
  blob(tmp.x, tmp.z, 0.3 + tmp.y * 0.12, 0.3 + tmp.y * 0.12, 0, 0.6 * Math.exp(-tmp.y * 0.55)); if (held && !actors[held.i].guest) { const a = actors[held.i]; for (const S of ["Left", "Right"]) { a.b[S + "Hand"].getWorldPosition(tmp2); a.fingers(S, tmp2.distanceTo(tmp) < 0.3 ? "ball" : "open", dt); } }
  for (const p of game.A || []) if (p !== held) { const a = actors[p.i]; if (!a || a.guest) continue; const g = p.act && CLIPS[p.act.k]?.grip, hang = p.act?.gone && CLIPS[p.act.k]?.hang && p.act.t - p.act.rel < CLIPS[p.act.k].hang / 30 + 0.12; a.fingers("Left", hang && p.act.k !== "dunk" && p.act.k !== "tomahawk" && p.act.k !== "windmill" ? "rim" : g?.L || (p.mode === "guard" || p.mode === "box" ? "open" : "relax"), dt); a.fingers("Right", hang ? "rim" : g?.R || (p.mode === "guard" || p.mode === "box" ? "open" : "relax"), dt); }
  const hot = game.release > game.now && f?.kind === "shot" && f.p === u; trail.forEach((t, i) => { if (!i) { if (hot || t.visible) { for (let k = trail.length - 1; k > 0; k--) trail[k].position.copy(trail[k - 1].position); } t.position.copy(tmp); } t.material.opacity += ((hot ? 0.34 * (1 - i / 16) : 0) - t.material.opacity) * 0.3; t.visible = t.material.opacity > 0.01; });
  blobs.count = nb; blobs.instanceMatrix.needsUpdate = true; aA.needsUpdate = true;
  // hoops, nets, clocks
  for (const h of hoops) {
    if (game.net && game.net !== h.net0 && game.net.side === h.s && Math.abs(game.now - game.net.time) < 0.25) { h.net0 = game.net; h.net.kick(game.net.dunk ? 1.15 : 0.95); h.shake = game.net.dunk ? 1 : 0.3; }
    if (!game.replaying && f?.kind === "bounce" && f !== h.hit && !f.block && f.start.x * h.s > 0) { h.hit = f; h.shake = Math.max(h.shake, 0.4); }
    const hang = game.P.some((p) => p.on && p.act?.gone && CLIPS[p.act.k]?.hang && p.act.t - p.act.rel < CLIPS[p.act.k].hang / 30 && p.x * h.s > 9); h.load = (h.load || 0) + ((hang ? 1 : 0) - (h.load || 0)) * Math.min(1, dt * 14); h.shake *= Math.exp(-dt * 4.2); const q = Math.sin(game.now * 46) * h.shake; if (h.rim) { h.rim.rotation.z = q * 0.028 - h.load * 0.055 * 1; h.rim.position.y = (h.ry ??= h.rim.position.y) + q * 0.008 - h.load * 0.012; } h.root.rotation.z = q * 0.0016 - h.load * 0.004;
    h.net.step(Math.min(0.05, dt), tmp.set(last.pos.x, last.pos.y, last.pos.z)); const out = game.shot <= 0.05 || (game.time <= 0.05 && !menu); h.red.emissive.set(out ? 0xff1508 : 0x000000); h.red.emissiveIntensity = out ? 3.2 : 0;
    const dim = !menu && !game.replaying && game.rear && h.s !== game.dir(0); h.root.visible = h.net.mesh.visible = !dim;
  }
  const n = Math.ceil(game.shot), clock = game.time < 60 && !menu ? game.time.toFixed(1) : Math.floor(Math.ceil(game.time) / 60) + ":" + String(Math.ceil(game.time) % 60).padStart(2, "0"), key2 = n + clock + game.score; if (last.key !== key2) { last.key = key2; const g = faceTex.ctx; g.fillStyle = "#050608"; g.fillRect(0, 0, 256, 160); g.textAlign = "center"; g.fillStyle = n <= 5 ? "#ff2a18" : "#ff4a2c"; g.font = "bold 104px monospace"; g.fillText(n, 128, 150); g.fillStyle = "#ffd23e"; g.font = "bold 48px monospace"; g.fillText(clock, 128, 46); faceTex.needsUpdate = true; if (last.n !== game.score.join() + clock.split(".")[0]) { last.n = game.score.join() + clock.split(".")[0]; const j = jumbo.ctx; j.fillStyle = "#06121d"; j.fillRect(0, 0, 1024, 512); j.fillStyle = TEAM[0].main; j.fillRect(0, 90, 380, 300); j.fillStyle = TEAM[1].main; j.fillRect(644, 90, 380, 300); j.textAlign = "center"; j.textBaseline = "middle"; j.fillStyle = CREAM; j.font = "italic 900 210px Arial"; j.fillText(game.score[0], 190, 250); j.fillText(game.score[1], 834, 250); j.font = "900 62px Arial"; j.fillText("TIDE", 190, 46); j.fillText("HELIOS", 834, 46); j.fillStyle = "#ffd23e"; j.font = "bold 96px monospace"; j.fillText(clock.split(".")[0], 512, 190); j.font = "900 60px Arial"; j.fillStyle = MINT; j.fillText(game.q > 4 ? "OT" + (game.q - 4) : "Q" + game.q, 512, 300); j.fillText("FIVE / 05", 512, 452); jumbo.needsUpdate = true; } }
  // extras
  extras.forEach((a, i) => { if (a.ref !== undefined) return official(a, game, rdt, a.ref); if (a.photo) { a.snap -= rdt * (1 + uni.hype.value * 5); if (a.snap < 0) { a.snap = 1.5 + Math.random() * 6; a.fl = 1; } a.fl = Math.max(0, (a.fl || 0) - rdt * 9); a.flash.material.opacity = a.fl * 0.9; a.flash.quaternion.copy(a.root.quaternion).invert().multiply(cam.quaternion); }
    if ((frame + i) % 5) return; a.clock += rdt * 5; const c = a.coach && uni.hype.value > 0.6 && game.run?.[a.coach < 0 ? 0 : 1] > 0 ? "clap" : a.clip; a.blend([[c, 1, a.clock % CLIPS[c].dur]], rdt * 5, false, 5); });
  for (let i = 0; i < stands.length; i++) stands[i].visible = i !== 1 || menu || !!game.replaying || game.rear || fpv.on || !!fx || C.p.z < 10.5;
  guides(game, rdt, menu, fx);
  key.target.position.set(focusX(game, menu, fx), 0, C.l.z * 0.5); key.position.set(key.target.position.x - 4.5, 17, key.target.position.z + 5.5); key.target.updateMatrixWorld();
  if (mirror.rt) reflect(); r.render(scene, cam);
}
const focusX = (g, menu, fx) => (menu ? 0 : Math.max(-7, Math.min(7, C.l.x)));
function reflect() {
  const m = mirror.cam, p = cam.position; m.projectionMatrix.copy(cam.projectionMatrix); m.position.set(p.x, -p.y, p.z); const d = cam.getWorldDirection(tmp), up = tmp2.set(0, 1, 0).applyQuaternion(cam.quaternion); m.up.set(up.x, -up.y, up.z).negate(); m.lookAt(p.x + d.x, -(p.y + d.y), p.z + d.z); m.updateMatrixWorld(); m.matrixWorldInverse.copy(m.matrixWorld).invert();
  // the view is upside down compared with the main camera, so flip the sampling vertically and horizontally
  mirror.m.set(-0.5, 0, 0, 0.5, 0, -0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); mirror.m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
  const hide = [court, blobs, route.m, cutway.m, guardline.m, meRing, manRing, spotRing, arrow, ...hotRings], vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false)); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; clipPlane[0].constant = 0.0; r.clippingPlanes = clipPlane; r.setRenderTarget(mirror.rt); r.clear(); r.render(scene, m); r.setRenderTarget(null); r.clippingPlanes = []; r.shadowMap.autoUpdate = sh; hide.forEach((o, i) => (o.visible = vis[i]));
}
const clipPlane = [new T.Plane(new V3(0, 1, 0), 0)];
// Where to go without the ball, and whom to stop with it.
function guides(game, dt, menu, fx) {
  if (game.replaying || fx?.finale) { for (const q of [route, cutway, guardline]) { q.a = 0; q.m.visible = false; } spotRing.visible = false; }
  const u = game.u, t = uni.t.value, live = !menu && !fx?.finale && !game.replaying && u.on && ["live", "air", "board"].includes(game.phase), att = live && !game.off && game.owner !== u;
  meRing.visible = arrow.visible = !menu && !game.replaying && !fx?.finale && u.on && !fpv.on; if (meRing.visible) { meRing.position.set(u.x, 0.02, u.y); meRing.rotation.z = t * 0.6; meRing.material.color.set(game.release > game.now ? "#2ee52a" : GO); arrow.position.set(u.x, u.h + 0.42 + (u.lift || 0) + (u.act?.gone ? 0.5 : 0) + Math.sin(t * 5) * 0.04, u.y); }
  let i = 0; for (const p of game.A || []) if (p.hot > 0 && i < 2 && p !== u) { const h = hotRings[i++]; h.visible = !menu; h.position.set(p.x, 0.02, p.y); } for (; i < 2; i++) hotRings[i].visible = false;
  const spot = att && game.front && game.hint?.(), A = { x: u.x, y: u.y }; route.set(!!spot && spot.kind !== "cut" && Math.hypot(spot.x - u.x, spot.y - u.y) > 1.2, A, spot || A, 0.6, t, dt); cutway.set(!!spot && spot.kind === "cut", A, spot || A, u.y > 0 ? -1.1 : 1.1, t, dt); spotRing.visible = !!spot; if (spot) { spotRing.position.set(spot.x, 0.02, spot.y); spotRing.material.color.set(spot.kind === "cut" ? "#ff7a1a" : GO); spotRing.scale.setScalar(1 + Math.sin(t * 5) * 0.06); }
  const def = live && game.off === 1 && game.phase === "live", m = def ? game.match() : u; guardline.set(def, A, m, 0, t, dt); manRing.visible = def; if (def) { manRing.position.set(m.x, 0.02, m.y); manRing.rotation.z = -t * 0.8; }
}
export const stats = () => ({ ...r.info.render, q: gfx.q, ms: gfx.ms, actors: actors.length, mem: { ...r.info.memory }, lost: gfx.lost || 0 });
export const debug = { scene, cam, r, C, actors: () => actors, hoops, uni };
