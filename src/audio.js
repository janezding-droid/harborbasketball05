// Synthesised arena: no samples, everything is shaped noise and oscillators.
let ac, out, bed, bedGain, noise, ready = false;
export let muted = false;
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.9; }
export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.9; const c = ac.createDynamicsCompressor(); c.threshold.value = -14; out.connect(c).connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = b; }
      // crowd bed: two slowly beating bands of murmur
      bedGain = ac.createGain(); bedGain.gain.value = 0; bedGain.connect(out); bed = [[420, 0.8], [1150, 1.1]].map(([f, q], i) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = 0.7 + i * 0.35; const l = ac.createBiquadFilter(); l.type = "bandpass"; l.frequency.value = f; l.Q.value = q; s.connect(l).connect(bedGain); s.start(0, i * 1.3); return l; }); ready = true;
    }
    if (ac.state === "suspended") ac.resume().catch(() => {});
  } catch {}
}
const on = () => ready && !muted && ac.state === "running";
export function crowd(level, dt) { if (ready) { const g = bedGain.gain, t = 0.022 + level * 0.11; g.value += (t - g.value) * Math.min(1, dt * (t > g.value ? 6 : 1.1)); bed[1].frequency.value = 1000 + level * 700; } }
function burst({ f = 1000, f2 = f, q = 1, t = 0.1, a = 0.3, type = "bandpass", at = 0, attack = 0.002, rate = 1 }) {
  if (!on()) return; const n = ac.currentTime + at, s = ac.createBufferSource(); s.buffer = noise; s.playbackRate.value = rate; const b = ac.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), n + t); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(a, n + attack); g.gain.exponentialRampToValueAtTime(0.0001, n + t); s.connect(b).connect(g).connect(out); s.start(n, Math.random() * 2); s.stop(n + t + 0.05);
}
function tone({ f = 440, f2 = f, t = 0.2, a = 0.2, type = "sine", at = 0, attack = 0.004 }) {
  if (!on()) return; const n = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + t); g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(a, n + attack); g.gain.exponentialRampToValueAtTime(0.0001, n + t); o.connect(g).connect(out); o.start(n); o.stop(n + t + 0.05);
}
export const sfx = {
  dribble(v = 1) { tone({ f: 150, f2: 62, t: 0.10, a: 0.34 * v }); burst({ f: 900, f2: 240, t: 0.05, a: 0.16 * v }); },
  // crisp snap of cord, then the fabric settling
  swish(green) { burst({ f: 5200, f2: 8200, q: 0.9, t: 0.075, a: 0.85 }); burst({ f: 6800, f2: 1500, q: 0.8, t: 0.30, a: 0.42, at: 0.035 }); burst({ f: 2600, f2: 900, q: 1.4, t: 0.20, a: 0.2, at: 0.09 }); if (green) { tone({ f: 1318, t: 0.35, a: 0.07 }); tone({ f: 1975, t: 0.45, a: 0.05, at: 0.06 }); } },
  rim() { tone({ f: 640, f2: 590, t: 0.28, a: 0.16, type: "triangle" }); tone({ f: 1487, f2: 1430, t: 0.16, a: 0.08, type: "triangle" }); burst({ f: 2200, f2: 700, t: 0.06, a: 0.3 }); },
  slam() { tone({ f: 120, f2: 34, t: 0.5, a: 0.85 }); burst({ f: 420, f2: 120, t: 0.22, a: 0.75, type: "lowpass" }); tone({ f: 486, f2: 452, t: 0.7, a: 0.16, type: "triangle" }); tone({ f: 1130, f2: 1080, t: 0.35, a: 0.07, type: "triangle" }); this.roar(1); },
  slap() { burst({ f: 1900, f2: 600, t: 0.07, a: 0.75 }); tone({ f: 210, f2: 90, t: 0.1, a: 0.4 }); },
  thud() { tone({ f: 95, f2: 45, t: 0.16, a: 0.4 }); burst({ f: 340, f2: 120, t: 0.1, a: 0.25, type: "lowpass" }); },
  squeak() { tone({ f: 1900 + Math.random() * 900, f2: 2700 + Math.random() * 600, t: 0.07 + Math.random() * 0.05, a: 0.028, type: "sawtooth" }); },
  whistle() { for (const d of [0, 0.16]) { tone({ f: 2350, f2: 2420, t: d ? 0.42 : 0.12, a: 0.11, type: "square", at: d }); tone({ f: 2530, f2: 2480, t: d ? 0.42 : 0.12, a: 0.08, type: "square", at: d }); } },
  horn() { for (const f of [233, 294, 349]) tone({ f, t: 1.25, a: 0.12, type: "sawtooth", attack: 0.02 }); },
  roar(v = 0.7) { burst({ f: 700, f2: 1500, q: 0.5, t: 1.1 + v, a: 0.42 * v, attack: 0.16 }); burst({ f: 1500, f2: 900, q: 0.6, t: 1.8 + v, a: 0.30 * v, attack: 0.3, at: 0.08 }); },
  groan() { burst({ f: 520, f2: 260, q: 0.9, t: 1.0, a: 0.22, attack: 0.1 }); },
  whoosh() { burst({ f: 500, f2: 3200, q: 0.8, t: 0.42, a: 0.3, attack: 0.2 }); burst({ f: 3200, f2: 300, q: 0.8, t: 0.4, a: 0.2, at: 0.36, attack: 0.03 }); },
};
