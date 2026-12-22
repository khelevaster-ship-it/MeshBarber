// Measures the hair checks share: the ears and gravity, over any style on any head (the owner 16 Dec: no hair through an
// ear, no braid defying gravity).
"use strict";
const fs = require("fs"), path = require("path");
const LM = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "head", "head_landmarks.json"), "utf8"));
function earsAndGravity(r) {
  const H = r.H, V = H.v, Nn = H.n, sc = H.scale, EI = LM.ear_wide_l.concat(LM.ear_wide_r), out = { ear: [], air: [] };
  const skin = (x, y, z) => { const j = H.nearestBody(x, y, z); return (x - V[j * 3]) * Nn[j * 3] + (y - V[j * 3 + 1]) * Nn[j * 3 + 1] + (z - V[j * 3 + 2]) * Nn[j * 3 + 2]; };
  r.rec.forEach((x, ri) => {
    const k = x.kind, n = x.P.length / 3; if (/^(cap|ring|bun|beard|mous|lip)/.test(k)) return;
    for (let i = 0; i < n; i++) { // a hair point behind the ear's skin, within 8 mm of it: through the ear
      let bd = Infinity, bj = -1; for (const j of EI) { const d = Math.hypot(x.P[i * 3] - V[j * 3], x.P[i * 3 + 1] - V[j * 3 + 1], x.P[i * 3 + 2] - V[j * 3 + 2]); if (d < bd) { bd = d; bj = j; } }
      if (bd < 0.008 * sc && (x.P[i * 3] - V[bj * 3]) * Nn[bj * 3] + (x.P[i * 3 + 1] - V[bj * 3 + 1]) * Nn[bj * 3 + 1] + (x.P[i * 3 + 2] - V[bj * 3 + 2]) * Nn[bj * 3 + 2] < 0.6 * x.w[Math.min(i, x.w.length - 1)]) { out.ear.push(k); break; }
    }
    // a hanging braid's middle line, a rope or a tail: over 20 mm stretches off the body (18 mm or more), never rising
    // and never more sideways than down
    const main = (k === "braid_tube" && n > 2 && r.rec[ri + 1] && r.rec[ri + 1].kind === "braid_tube" && (!r.rec[ri - 1] || r.rec[ri - 1].kind !== "braid_tube")) || k === "rope_tube" || k === "tail_tube";
    if (!main) return;
    const al = [0]; for (let i = 1; i < n; i++) al.push(al[i - 1] + Math.hypot(x.P[i * 3] - x.P[i * 3 - 3], x.P[i * 3 + 1] - x.P[i * 3 - 2], x.P[i * 3 + 2] - x.P[i * 3 - 1]));
    for (let i = 0, j = 0; i < n; i++) {
      while (j < n - 1 && al[j] - al[i] < 0.02 * sc) j++; if (al[j] - al[i] < 0.015 * sc) break;
      if (!(skin(x.P[j * 3], x.P[j * 3 + 1], x.P[j * 3 + 2]) > 0.018 * sc && x.P[j * 3 + 2] < H.C[2] - 0.02 * sc)) continue;
      const dz = x.P[j * 3 + 2] - x.P[i * 3 + 2], h = Math.hypot(x.P[j * 3] - x.P[i * 3], x.P[j * 3 + 1] - x.P[i * 3 + 1]);
      if (dz > 0.001 * sc || h > -dz) { out.air.push(k); break; }
    }
  });
  return out;
}
module.exports = { earsAndGravity };
