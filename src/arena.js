// Everything that is not a player: floor, hoops, net cloth, stands, LED boards, lights.
import * as T from "three";
export const pi = Math.PI, NAVY = "#0c2a40", MINT = "#45f5cd", CREAM = "#fff6e4", RED = "#ec4526";
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true }); draw(g, w, h); // CPU-backed: survives a lost GPU context
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8; t.ctx = g;
  return t;
}
// height canvas -> tangent normal map
export function normalTex(w, h, height, k = 2) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true }), im = g.createImageData(w, h), H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = height(x, y, w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H[y * w + ((x + 1) % w)] - H[y * w + ((x + w - 1) % w)]) * k, dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    im.data[i] = (-dx * l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy * l * 0.5 + 0.5) * 255; im.data[i + 2] = (l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
}
export function environment(r) {
  // A small stand-in arena: banks of lamps over a dark bowl, baked to a reflection map.
  const s = new T.Scene(), add = (c, i, x, y, z, w, h, d) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
  const room = new T.Mesh(new T.BoxGeometry(60, 26, 44), new T.MeshBasicMaterial({ color: 0x1a2533, side: T.BackSide })); room.position.y = 10; s.add(room);
  add("#7a5a3a", 0.75, 0, -2.2, 0, 34, 0.4, 20);
  for (const x of [-12, -4, 4, 12]) for (const z of [-7, 0, 7]) add("#fff4e2", 17, x, 19, z, 3.4, 0.3, 1.5);
  for (const z of [-21, 21]) add("#48e8cf", 1.6, 0, 6, z, 52, 0.7, 0.3);
  for (const x of [-29, 29]) add("#ff8a55", 1.1, x, 6, 0, 0.3, 0.7, 36);
  const g = new T.PMREMGenerator(r), e = g.fromScene(s, 0.035).texture; g.dispose(); return e;
}
export function courtTexture(big) {
  const S = big ? 112 : 72;
  return canvasTex(32 * S, 18 * S, (c) => {
    c.scale(S, S); c.translate(16, 9);
    let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    c.fillStyle = NAVY; c.fillRect(-16, -9, 32, 18);
    c.fillStyle = "#d9a260"; c.fillRect(-14.32, -7.62, 28.64, 15.24);
    // maple strips with grain
    for (let j = 0; j < 153; j++) for (let x = -14.32 - R() * 1.6; x < 14.32; ) {
      const w = 0.9 + R() * 1.5, x0 = Math.max(-14.32, x), x1 = Math.min(14.32, x + w), y = j * 0.0997 - 7.62, t = R();
      c.fillStyle = `hsla(${29 + R() * 7},${48 + R() * 16}%,${56 + t * 14}%,.72)`; c.fillRect(x0, y, x1 - x0, 0.0997);
      c.strokeStyle = `rgba(96,52,16,${0.05 + R() * 0.07})`; c.lineWidth = 0.006;
      for (let g = 0; g < 2; g++) { const yy = y + R() * 0.09; c.beginPath(); c.moveTo(x0, yy); c.bezierCurveTo(x0 + w * 0.3, yy + (R() - 0.5) * 0.03, x0 + w * 0.6, yy + (R() - 0.5) * 0.03, x1, yy); c.stroke(); }
      c.fillStyle = "rgba(66,34,8,.30)"; c.fillRect(x1 - 0.005, y, 0.006, 0.0997);
      x += w;
    }
    c.fillStyle = "rgba(66,34,8,.16)"; for (let j = 0; j < 153; j++) c.fillRect(-14.32, j * 0.0997 - 7.62, 28.64, 0.005);
    c.lineWidth = 0.052; c.strokeStyle = CREAM;
    const arc = (x, r, a = 0, b = 2 * pi) => { c.beginPath(); c.arc(x, 0, r, a, b); c.stroke(); };
    // centre logo
    c.fillStyle = "rgba(12,42,64,.95)"; c.beginPath(); c.arc(0, 0, 2.5, 0, 7); c.fill();
    c.strokeStyle = MINT; c.lineWidth = 0.09; arc(0, 2.28); c.lineWidth = 0.035; arc(0, 2.1);
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = CREAM; c.font = "italic 900 2.05px Arial"; c.fillText("05", -0.1, 0.1);
    c.font = "800 .30px Arial"; c.fillStyle = MINT;
    "HARBOR ARENA · HARBOR ARENA · ".split("").forEach((h, i, a) => { c.save(); c.rotate((i / a.length) * 2 * pi); c.translate(0, -1.72); c.fillText(h, 0, 0); c.restore(); });
    c.strokeStyle = CREAM; c.lineWidth = 0.052; arc(0, 1.83);
    c.fillStyle = CREAM; c.fillRect(-0.026, -7.62, 0.052, 15.24);
    for (const s of [1, -1]) {
      c.save(); c.scale(s, s);
      const g = c.createLinearGradient(8.5, 0, 14.32, 0); g.addColorStop(0, "#14506a"); g.addColorStop(1, "#0d3c53"); c.fillStyle = g; c.fillRect(8.53, -2.45, 5.79, 4.9);
      c.strokeRect(8.53, -2.45, 5.79, 4.9); arc(8.53, 1.83, pi / 2, 1.5 * pi); c.setLineDash([0.38, 0.38]); arc(8.53, 1.83, -pi / 2, pi / 2); c.setLineDash([]);
      arc(12.45, 1.22, pi / 2, 1.5 * pi); const a = Math.asin(6.7 / 7.24); arc(12.45, 7.24, pi - a, pi + a);
      c.fillStyle = CREAM;
      for (const v of [-1, 1]) { c.fillRect(9.7, v * 6.7 - 0.026, 4.62, 0.052); for (const q of [12.2, 11.15, 10.25, 9.35]) c.fillRect(q - (q > 12 ? 0.15 : 0), v * 2.45, q > 12 ? 0.3 : 0.06, v * 0.22); c.fillRect(5.9, v * 7.62 - v * 0.9, 0.06, v * 0.9); }
      c.translate(15.16, 0); c.rotate(-pi / 2); c.font = "italic 900 .86px Arial"; c.fillStyle = CREAM; c.fillText("HARBOR  LEAGUE", 0, 0.02); c.restore();
    }
    c.strokeStyle = CREAM; c.strokeRect(-14.32, -7.62, 28.64, 15.24);
    for (const v of [-1, 1]) { c.save(); c.translate(0, v * 8.28); if (v < 0) c.rotate(0); c.font = "900 .60px Arial"; c.fillStyle = MINT; c.fillText("H A R B O R     A R E N A", -7.4 * 1, 0); c.fillText("T I D E   0 5", 7.6, 0); c.restore(); }
  });
}
// --------------------------------------------------------------- net: mass-spring cloth
export class Net {
  constructor(parent, x, y, z) {
    this.N = 12; this.M = 8; const { N, M } = this; this.o = new T.Vector3(x, y, z);
    this.p = []; this.q = []; this.rest = []; this.links = [];
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const a = ((i + (j % 2) * 0.5) / N) * 2 * pi, t = j / (M - 1), r = 0.232 * (1 - t) ** 0.9 + 0.135 * t + 0.02 * Math.sin(t * pi), v = new T.Vector3(x + Math.cos(a) * r, y - 0.02 - t * 0.43, z + Math.sin(a) * r);
      this.p.push(v.clone()); this.q.push(v.clone()); this.rest.push(v.clone());
    }
    const id = (i, j) => j * N + ((i + N) % N);
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < N; i++) { const k = j % 2 ? [i, i + 1] : [i - 1, i]; for (const b of k) this.links.push([id(i, j), id(b, j + 1)]); }
    for (let i = 0; i < N; i++) this.links.push([id(i, M - 1), id(i + 1, M - 1)]);
    this.len = this.links.map(([a, b]) => this.rest[a].distanceTo(this.rest[b]) * 1.02);
    const V = this.links.length * 6, idx = []; this.g = new T.BufferGeometry(); this.pos = new Float32Array(V * 3); this.nor = new Float32Array(V * 3);
    this.links.forEach((_, k) => { const o = k * 6; for (let e = 0; e < 3; e++) { const f = (e + 1) % 3; idx.push(o + e, o + f, o + 3 + e, o + f, o + 3 + f, o + 3 + e); } });
    this.g.setIndex(idx); this.g.setAttribute("position", new T.BufferAttribute(this.pos, 3)); this.g.setAttribute("normal", new T.BufferAttribute(this.nor, 3));
    this.mesh = new T.Mesh(this.g, new T.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.85, side: T.DoubleSide, emissive: 0x555555, emissiveIntensity: 0.25 }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; parent.add(this.mesh); this.live = 2; this.write();
  }
  kick(power = 1) { this.live = 2.2; this.snap = power; }
  step(dt, ball) {
    const near = ball && Math.hypot(ball.x - this.o.x, ball.z - this.o.z) < 0.34 && ball.y < this.o.y + 0.2 && ball.y > this.o.y - 0.75;
    if (near) this.live = Math.max(this.live, 1.4);
    if (this.live <= 0) return; this.live -= dt;
    const { N, M, p, q, rest } = this, n = Math.min(3, Math.max(1, Math.round(dt / 0.008))), h = Math.min(0.0125, dt / n), v = new T.Vector3();
    for (let s = 0; s < n; s++) {
      for (let k = N; k < p.length; k++) {
        const a = p[k], o = q[k], r = rest[k], j = (k / N) | 0; v.subVectors(a, o).multiplyScalar(0.985); o.copy(a); a.add(v);
        a.y -= 9.8 * h * h * 0.7; a.x += (r.x - a.x) * 0.02; a.z += (r.z - a.z) * 0.02; a.y += (r.y - a.y) * 0.012;
        // the bottom whips up as the ball leaves
        if (this.snap) { const w = (j / (M - 1)) ** 1.6 * this.snap; a.y += 0.075 * w; a.x += (a.x - this.o.x) * 0.16 * w; a.z += (a.z - this.o.z) * 0.16 * w; }
      }
      this.snap = 0;
      for (let it = 0; it < 4; it++) {
        this.links.forEach(([a, b], k) => {
          const A = p[a], B = p[b], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.hypot(dx, dy, dz) || 1e-5, e = (d - this.len[k]) / d, wa = a < N ? 0 : b < N ? 1 : 0.5, wb = b < N ? 0 : 1 - wa, f = e > 0 ? 1 : 0.25;
          A.x += dx * e * wa * f; A.y += dy * e * wa * f; A.z += dz * e * wa * f; B.x -= dx * e * wb * f; B.y -= dy * e * wb * f; B.z -= dz * e * wb * f;
        });
        if (near) for (let k = N; k < p.length; k++) { v.subVectors(p[k], ball); const d = v.length(); if (d < 0.128 && d > 1e-4) p[k].addScaledVector(v, (0.128 - d) / d); }
      }
    }
    this.write();
  }
  write() {
    const { p, pos, nor } = this, r = 0.0052; let o = 0;
    for (const [a, b] of this.links) {
      const A = p[a], B = p[b]; let dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      let ux = -dz, uz = dx, ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; const wx = dy * uz, wy = dz * ux - dx * uz, wz = -dy * ux;
      for (const E of [A, B]) for (let e = 0; e < 3; e++) { const c = [1, -0.5, -0.5][e], s = [0, 0.866, -0.866][e], nx = ux * c + wx * s, ny = wy * s, nz = uz * c + wz * s; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; pos[o] = E.x + nx * r; pos[o + 1] = E.y + ny * r; pos[o + 2] = E.z + nz * r; o += 3; }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}
// --------------------------------------------------------------- stands
const FANV = `attribute vec3 morphA; attribute vec3 morphB; attribute vec4 aFan; attribute vec3 aShirt; uniform float uT; uniform float uHype; varying vec3 vFan;
`;
export function crowd(fan, seats, uni) {
  const g0 = fan.geometry, g = new T.InstancedBufferGeometry(), M = g0.morphAttributes.position, n = g0.attributes.position.count, P = new Float32Array(n * 3), A = new Float32Array(n * 3), B = new Float32Array(n * 3), U = new Float32Array(n), v = new T.Vector3(), m = fan.matrixWorld, o = new T.Vector3().setFromMatrixPosition(m);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(g0.attributes.position, i).applyMatrix4(m).toArray(P, i * 3); for (const [src, dst] of [[M[0], A], [M[1], B]]) v.fromBufferAttribute(src, i).applyMatrix4(m).sub(o).toArray(dst, i * 3); U[i] = g0.attributes.uv.getX(i); }
  g.setIndex(g0.index); g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("morphA", new T.BufferAttribute(A, 3)); g.setAttribute("morphB", new T.BufferAttribute(B, 3)); g.setAttribute("aPart", new T.BufferAttribute(U, 1)); g.setAttribute("normal", new T.BufferAttribute(new Float32Array(n * 3), 3));
  { const t = new T.BufferGeometry(); t.setIndex(g0.index); t.setAttribute("position", new T.BufferAttribute(P, 3)); t.computeVertexNormals(); g.setAttribute("normal", t.attributes.normal); }
  const N = seats.length, F = new Float32Array(N * 4), S = new Float32Array(N * 3), mesh = new T.InstancedMesh(g, null, N), d = new T.Object3D(), c = new T.Color();
  const skins = ["#c98d68", "#8a5338", "#e0ab86", "#5e3626", "#b87852"], wear = ["#0f3d58", "#35e0bb", "#24384c", "#e9e6dc", "#6b7688", "#2c6f86", "#a34330", "#d9b25a", "#3b3f4f", "#0f3d58", "#e2683c"];
  seats.forEach((s, i) => { d.position.set(s.x, s.y, s.z); d.rotation.y = s.r + (Math.random() - 0.5) * 0.35; const k = 0.86 + Math.random() * 0.12; d.scale.set(k, k, k); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); F.set([Math.random(), 0.45 + Math.random() * 0.75, Math.random(), Math.floor(Math.random() * 3)], i * 4); c.set(wear[Math.floor(Math.random() * wear.length)]).toArray(S, i * 3); mesh.setColorAt(i, c.set(skins[Math.floor(Math.random() * skins.length)])); });
  g.setAttribute("aFan", new T.InstancedBufferAttribute(F, 4)); g.setAttribute("aShirt", new T.InstancedBufferAttribute(S, 3));
  const mat = new T.MeshLambertMaterial({ color: 0x8a8f96 });
  mat.onBeforeCompile = (q) => {
    q.uniforms.uT = uni.t; q.uniforms.uHype = uni.hype;
    q.vertexShader = (FANV + "attribute float aPart;\n" + q.vertexShader).replace("#include <begin_vertex>", `
      float want = clamp((uHype - (1. - aFan.y)) * 1.5, 0., 1.), beat = uT * (5. + aFan.z * 3.) + aFan.x * 6.28;
      float up = smoothstep(.35, .75, want), cl = smoothstep(0.05, .3, want) * (1. - up);
      vec3 transformed = position + morphA * cl * (.5 + .5 * sin(beat * 2.2)) + morphB * up;
      transformed.y += up * abs(sin(beat * .8)) * .16; if (position.y > 1.0) { transformed.x += sin(beat) * .05 * up; } transformed.x += sin(uT * .6 + aFan.x * 40.) * .012 * position.y;`)
      .replace("#include <color_vertex>", `#include <color_vertex>
      vColor = aPart < .25 ? vColor : aPart < .5 ? aShirt : aPart < .75 ? vec3(.035,.045,.07) : vec3(.02,.014,.01);`);
  };
  mesh.material = mat; mesh.frustumCulled = true; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); return mesh;
}
export function ledTexture() {
  return canvasTex(2048, 64, (g) => paintLED(g));
}
export function paintLED(g, text = "HARBOR LEAGUE", a = "#072033", b = "#45f5cd") {
  g.fillStyle = a; g.fillRect(0, 0, 2048, 64); const gr = g.createLinearGradient(0, 0, 2048, 0); for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, i % 2 ? "#0e4a63" : a); g.fillStyle = gr; g.fillRect(0, 0, 2048, 64);
  g.font = "italic 900 46px Arial"; g.textBaseline = "middle"; g.textAlign = "center";
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#fff6e4" : b; g.fillText(i % 2 && text === "HARBOR LEAGUE" ? "FIVE / 05" : text, 256 + i * 512, 34); g.fillStyle = b; g.fillRect(i * 512 - 4, 14, 8, 36); }
}
