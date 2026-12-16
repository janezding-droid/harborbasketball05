// Shared by the simulation and the renderer: which locomotion clips play at a given speed, and how far one cycle carries the body.
import { CLIPS } from "../assets/clips.mjs";
const stride = (k) => CLIPS[k].speed * CLIPS[k].dur;
const L = Object.fromEntries(["walk", "jog", "run", "back", "slideL", "slideR", "dribWalk", "dribRun", "dribSide", "dribSideL", "dribBack", "postPush"].map((k) => [k, stride(k)]));
const ramp = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
// f/s: speed along / to the left of the facing direction (m/s), already divided by body scale
export function gait(mode, f, s) {
  const v = Math.hypot(f, s), move = ramp(v, 0.12, 0.75), out = [];
  const add = (k, w) => w > 0.004 && out.push([k, w]);
  const side = v > 0.05 ? Math.abs(s) / (Math.abs(f) + Math.abs(s)) : 0;
  if (mode === "post") { const w = ramp(v, 0.08, 0.45); add("postIdle", 1 - w); add("postPush", w); }
  else if (mode === "dribble") {
    add("dribIdle", 1 - move);
    const back = f < 0 ? 1 : 0, sw = ramp(side, 0.34, 0.66) * (1 - ramp(v, 3, 4.2)), fr = move * (1 - sw), r = ramp(v, 2.1, 4.6);
    add(s > 0 ? "dribSideL" : "dribSide", move * sw);
    if (back && v < 3.6) add("dribBack", fr); else { add("dribWalk", fr * (1 - r)); add("dribRun", fr * r); }
  } else {
    const g = mode === "guard" || mode === "box", sw = g ? ramp(side, 0.3, 0.62) * (1 - ramp(v, 4.4, 5.4)) : 0, fr = move * (1 - sw);
    add(mode === "guard" ? "guard" : mode === "box" ? "boxout" : mode === "screen" ? "screen" : mode === "tired" ? "tired" : mode === "hold" ? "hold" : "idle", 1 - move);
    add(s > 0 ? "slideL" : "slideR", move * sw);
    if (f < -0.2 && v < 3.4) add("back", fr);
    else { const a = ramp(v, 1.5, 2.9), b = ramp(v, 3.8, 5.6); add("walk", fr * (1 - a)); add("jog", fr * a * (1 - b)); add("run", fr * a * b); }
  }
  // feet cover the weighted stride of whatever is blended in; standing loops run on their own clock
  let w = 0, len = 0; for (const [k, a] of out) if (L[k]) { w += a; len += a * L[k]; }
  const still = mode === "dribble" ? 1 / CLIPS.dribIdle.dur : mode === "post" ? 1 / CLIPS.postIdle.dur : 0;
  const cyc = w ? (v / (len / w)) : 0, moving = mode === "post" ? ramp(v, 0.08, 0.45) : move;
  return { clips: out, rate: cyc * moving + still * (1 - moving) };
}
