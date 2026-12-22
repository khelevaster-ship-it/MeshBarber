// Measures the falling hair's checks share (hair/flow.js), each made here on its own from the finished hair and the bare
// head, never from the maker's own numbers: the skin showing through, the skin and the ears passed through, hair that
// stands off or rises, what lies over a braid, a braid's tip, the eyes, the lips.
"use strict";
const fs = require("fs"), path = require("path"), DEG = 180 / Math.PI;
const LM = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "head", "head_landmarks.json"), "utf8")), D = path.join(__dirname, "data");
const read = f => { const b = fs.readFileSync(path.join(D, f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const CAST = { H01: "h01_offline_head.f32", H02: "hair/h02.f32", H03: "hair/h03.f32", H04: "hair/h04.f32" };
const row = (V, i) => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = a => Math.hypot(a[0], a[1], a[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// how far a place is outside the nearest skin (inside: below 0)
function skinOf(H) { const V = H.v, Nn = H.n; return p => { const j = H.nearestBody(p[0], p[1], p[2]) * 3; return (p[0] - V[j]) * Nn[j] + (p[1] - V[j + 1]) * Nn[j + 1] + (p[2] - V[j + 2]) * Nn[j + 2]; }; }

// looked at straight on from all round: the share of the hair's ground with no strand drawn over it, and the widest bare
// place (its half width, metres at the cast's size). rays: how many places are looked at
function bare(r, rays) {
  const H = r.H, c = r.cards, a = r.atlas, s = H.scale, V = c.V, F = c.F, uv = c.uv, C = H.C, top = r.top, ga = Math.PI * (3 - Math.sqrt(5)), NB = 24, bins = new Map();
  const cell = d => [0, 1, 2].map(k => Math.min(NB - 1, Math.floor((d[k] + 1) / 2 * NB)));
  const hit = (d, A, i, j, k) => {
    const e1 = [A[j] - A[i], A[j + 1] - A[i + 1], A[j + 2] - A[i + 2]], e2 = [A[k] - A[i], A[k + 1] - A[i + 1], A[k + 2] - A[i + 2]], px = d[1] * e2[2] - d[2] * e2[1], py = d[2] * e2[0] - d[0] * e2[2], pz = d[0] * e2[1] - d[1] * e2[0], det = e1[0] * px + e1[1] * py + e1[2] * pz; if (Math.abs(det) < 1e-14) return null;
    const f = 1 / det, sx = C[0] - A[i], sy = C[1] - A[i + 1], sz = C[2] - A[i + 2], u = f * (sx * px + sy * py + sz * pz); if (u < 0 || u > 1) return null; const qx = sy * e1[2] - sz * e1[1], qy = sz * e1[0] - sx * e1[2], qz = sx * e1[1] - sy * e1[0], v = f * (d[0] * qx + d[1] * qy + d[2] * qz); if (v < 0 || u + v > 1) return null;
    const t = f * (e2[0] * qx + e2[1] * qy + e2[2] * qz); return t > 0 ? [t, u, v] : null;
  };
  // each triangle put in the cells of directions it can be seen in
  const put = (A, Fc, t, tag) => { const i = Fc[t * 3] * 3, j = Fc[t * 3 + 1] * 3, k = Fc[t * 3 + 2] * 3, lo = [1, 1, 1], hi = [-1, -1, -1]; for (const q of [i, j, k]) { const d = [A[q] - C[0], A[q + 1] - C[1], A[q + 2] - C[2]], l = norm(d); for (let x = 0; x < 3; x++) { lo[x] = Math.min(lo[x], d[x] / l); hi[x] = Math.max(hi[x], d[x] / l); } } const a0 = cell(lo.map(x => x - 0.012)), b0 = cell(hi.map(x => x + 0.012)); for (let x = Math.max(0, a0[0]); x <= b0[0]; x++) for (let y = Math.max(0, a0[1]); y <= b0[1]; y++) for (let z = Math.max(0, a0[2]); z <= b0[2]; z++) { const key = (x * NB + y) * NB + z; if (!bins.has(key)) bins.set(key, [[], []]); bins.get(key)[tag].push([i, j, k]); } };
  for (let t = 0; t < top.F.length / 3; t++) put(top.V, top.F, t, 0);
  const g = r.cards.G, BEARD = require("../hair/cards.js").GROUPS.indexOf("beard"); for (let t = 0; t < F.length / 3; t++) if (g[F[t * 3]] !== BEARD) put(V, F, t, 1);
  const out = []; for (let q = 0; q < rays; q++) {
    const z = 1 - 2 * (q + 0.5) / rays, w = Math.sqrt(1 - z * z), d = [w * Math.cos(ga * q), w * Math.sin(ga * q), z], b = bins.get((cell(d)[0] * NB + cell(d)[1]) * NB + cell(d)[2]); if (!b) continue;
    let ground = 0; for (const [i, j, k] of b[0]) { const h = hit(d, top.V, i, j, k); if (h) ground = Math.max(ground, h[0]); } if (!ground) continue; let ok = false;
    for (const [i, j, k] of b[1]) { const h = hit(d, V, i, j, k); if (!h || h[0] < ground) continue; const x = 1 - h[1] - h[2], U = x * uv[i / 3 * 2] + h[1] * uv[j / 3 * 2] + h[2] * uv[k / 3 * 2], W = x * uv[i / 3 * 2 + 1] + h[1] * uv[j / 3 * 2 + 1] + h[2] * uv[k / 3 * 2 + 1], px = Math.min(a.width - 1, Math.max(0, Math.floor(U * a.width))), py = Math.min(a.height - 1, Math.max(0, Math.floor(W * a.height))); if (a.alpha[py * a.width + px] > 0.45) { ok = true; break; } }
    out.push([d, ground, ok]);
  }
  const cov = out.filter(o => o[2]); let wide = 0, at = null; for (const o of out) if (!o[2]) { let n = 9; for (const c2 of cov) { const e = Math.acos(Math.min(1, dot(o[0], c2[0]))) * o[1] / s; if (e < n) n = e; } if (n > wide) { wide = n; at = o[0]; } }
  return { share: 1 - cov.length / out.length, wide, at: at && [Math.round(Math.atan2(at[1], at[0]) * DEG), Math.round(Math.asin(at[2]) * DEG)] };
}

// every strand's middle line against the head: how many run inside the skin (more than 2 mm; 3.5 mm for a beard, whose
// nearest skin by the nose and the lips can be the inside of either), and how many pass through an ear's own surface
function through(r) {
  const H = r.H, s = H.scale, skin = skinOf(H), V = H.v, wide = new Set(LM.ear_wide_l.concat(LM.ear_wide_r)), out = { skin: 0, ear: 0, deepest: 0 }, tri = H.tri, ears = [];
  for (const E of [LM.ear_l, LM.ear_r]) { // the ear itself: the part of its patch that stands out from the head
    const o = E.map(i => Math.abs(V[i * 3 + 1] - H.C[1])), a = Math.min(...o), b = Math.max(...o), P = new Set(E.filter((_, k) => o[k] > a + 0.4 * (b - a))), T = [], lo = [Infinity, Infinity, Infinity], hi = lo.map(x => -x);
    for (let t = 0; t < tri.length; t += 3) if (P.has(tri[t]) && P.has(tri[t + 1]) && P.has(tri[t + 2])) T.push([tri[t], tri[t + 1], tri[t + 2]].map(q => row(V, q)));
    for (const q of P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], V[q * 3 + k]); hi[k] = Math.max(hi[k], V[q * 3 + k]); } ears.push({ T, lo, hi });
  }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const cuts = (p, q, [a, b, c]) => { const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-16) return false; const u0 = sub(p, a), u = dot(u0, h) / det; if (u < 0 || u > 1) return false; const k = cross(u0, e1), v = dot(d, k) / det; if (v < 0 || u + v > 1) return false; const t = dot(e2, k) / det; return t >= 0 && t <= 1; };
  for (const e of r.rec) {
    if (e.kind === "beard_shell") continue; let sk = false, er = false; const most = /beard/.test(e.kind) ? -0.0035 : -0.002;
    for (let i = 1; i < e.P.length / 3; i++) {
      const p = row(e.P, i), o = row(e.P, i - 1), j = H.nearestBody(p[0], p[1], p[2]); if (!wide.has(j)) { const f = skin(p) / s; if (f < most) sk = true; out.deepest = Math.min(out.deepest, f); }
      if (!er) for (const { T, lo, hi } of ears) { if ([0, 1, 2].some(k => Math.max(p[k], o[k]) < lo[k] || Math.min(p[k], o[k]) > hi[k])) continue; if (T.some(x => cuts(o, p, x))) { er = true; break; } }
    }
    if (sk) out.skin++; if (er) out.ear++;
  }
  return out;
}

// hanging hair off the body (18 mm or more), over every 20 mm of it: below the ears' tops it never rises; below the ears
// it never runs flatter than 30 degrees under level, a braid or a tail (once it has left its knot) never flatter than 40. How many strands do, and how far any hair stands out past the ears beside them
function gravity(r) {
  const H = r.H, s = H.scale, skin = skinOf(H), ears = LM.ear_l.concat(LM.ear_r).map(i => row(H.v, i)), top = Math.max(...ears.map(p => p[2])), low = Math.min(...ears.map(p => p[2])), x0 = Math.min(...ears.map(p => p[0])), x1 = Math.max(...ears.map(p => p[0])), wide = Math.max(...ears.map(q => Math.abs(q[1] - H.C[1]))), out = { air: 0, kinds: {}, off: 0 };
  for (const e of r.rec) {
    const n = e.P.length / 3; if (n < 6 || e.kind === "beard_shell") continue; const al = [0], tied = e.kind === "tail", steep = tied || e.kind === "braid" ? 1.2 : 1.732; for (let i = 1; i < n; i++) al.push(al[i - 1] + norm(sub(row(e.P, i), row(e.P, i - 1)))); let bad = false;
    for (let i = 0, j = 0; i < n; i++) {
      const p = row(e.P, i); if (!/beard/.test(e.kind) && p[2] < top && p[2] > low && p[0] > x0 && p[0] < x1) out.off = Math.max(out.off, (Math.abs(p[1] - H.C[1]) - wide) / s);
      while (j < n - 1 && al[j] - al[i] < 0.02 * s) j++; if (al[j] - al[i] < 0.015 * s) break; const q = row(e.P, j); if (bad || p[2] > top || (tied && al[i] < 0.05 * s) || skin(q) < 0.018 * s || skin(p) < 0.018 * s) continue;
      const dz = q[2] - p[2], h = Math.hypot(q[0] - p[0], q[1] - p[1]); if (dz > 0.001 * s || (p[2] < low && h > -dz * steep)) bad = true;
    }
    if (bad) { out.air++; out.kinds[e.kind] = (out.kinds[e.kind] || 0) + 1; }
  }
  return out;
}

// each braid: the share of its run with a loose strand lying over it, and its tip: how far it reaches below the braid's
// end (metres at the cast's size) and how far off straight down it points
function braids(r) {
  const H = r.H, s = H.scale, c = r.cards, skin = skinOf(H), out = [];
  r.rec.forEach((e, ri) => {
    if (e.kind !== "braid") return; const n = e.P.length / 3, w = Math.max(...e.w); let over = 0, seen = 0;
    for (let i = 4; i < n; i += 2) {
      const p = row(e.P, i), j = H.nearestBody(p[0], p[1], p[2]) * 3, g = [H.n[j], H.n[j + 1], H.n[j + 2]]; let on = 0; seen++;
      for (const q of r.rec) { if (!/^locks/.test(q.kind)) continue; let hit = false; for (let k = 0; k < q.P.length && !hit; k += 3) { const d = [q.P[k] - p[0], q.P[k + 1] - p[1], q.P[k + 2] - p[2]], o = dot(d, g); if (o > 0 && o < 0.03 * s && Math.hypot(d[0] - g[0] * o, d[1] - g[1] * o, d[2] - g[2] * o) < w * 0.7) hit = true; } if (hit) on++; }
      if (on) over++;
    }
    const end = row(e.P, n - 1); let far = null, fd = 0; const mine = []; for (let i = 0; i < c.R.length; i++) if (c.R[i] === ri) { const d = sub(row(c.V, i), end); mine.push(d); if (-d[2] > fd) { fd = -d[2]; far = d; } }
    const l = far ? norm(far) : 1, u = far ? far.map(x => x / l) : [0, 0, -1];
    out.push({ over: over / seen, reach: l / s, down: Math.acos(Math.min(1, -u[2])) * DEG });
  });
  return out;
}

// hair in front of the eyes; the lowest hair over the forehead, above the brow; how far in front of the ears loose hair
// hangs between the eyes and the chin; a beard's hairs across the mouth, rooted below the chin (on the neck or chest), or rooted behind the ears;
// hairs that turn more than 70 degrees within 2 cm (all lengths metres at the cast's size)
function face(r) {
  const H = r.H, s = H.scale, c = r.cards, V = H.v, out = { eyes: 0, lips: 0, fringe: Infinity, chest: 0, nape: 0, cheek: -Infinity, bend: 0 }, box = I => { const lo = [Infinity, Infinity, Infinity], hi = lo.map(x => -x); for (const i of I) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], V[i * 3 + k]); hi[k] = Math.max(hi[k], V[i * 3 + k]); } return [lo, hi]; };
  const eyes = [box(LM.eye_l), box(LM.eye_r)], brow = row(V, LM.points.brow), chin = row(V, LM.points.chin), inner = Math.max(...eyes.map(([lo, hi]) => Math.max(Math.abs(lo[1] - H.C[1]), Math.abs(hi[1] - H.C[1]))));
  const mouth = LM.mouth, mz = mouth.map(q => V[q * 3 + 2]).sort((a, b) => a - b)[mouth.length >> 1], half = Math.max(...mouth.map(q => Math.abs(V[q * 3 + 1] - H.C[1]))), ear = Math.max(...LM.ear_l.concat(LM.ear_r).map(q => V[q * 3]));
  for (const e of r.rec) {
    if (e.kind === "beard_shell") continue; const bd = /beard/.test(e.kind), n = e.P.length / 3; let ey = false, lip = false; if (bd && e.P[2] < chin[2] - 0.037 * s) out.chest++; if (bd && e.P[0] < ear - 0.035 * s) out.nape++;
    for (let i = 0; i < n; i++) {
      const p = row(e.P, i), y = Math.abs(p[1] - H.C[1]); if (bd) { if (y < half * 0.8 && Math.abs(p[2] - mz) < 0.003 * s) lip = true; continue; }
      for (const [lo, hi] of eyes) if (p[0] > lo[0] - 0.005 * s && p[1] > lo[1] && p[1] < hi[1] && p[2] > lo[2] && p[2] < hi[2]) ey = true;
      if (p[0] > brow[0] - 0.02 * s && y < inner && p[2] < brow[2] + 0.06 * s) out.fringe = Math.min(out.fringe, (p[2] - brow[2]) / s);
      if (p[2] < brow[2] - 0.03 * s && p[2] > chin[2]) out.cheek = Math.max(out.cheek, (p[0] - ear) / s);
    }
    if (/^(locks|cap)/.test(e.kind) && n > 14) { const dir = i => { const d = sub(row(e.P, i + 5), row(e.P, i)), l = norm(d) || 1; return d.map(x => x / l); }; let turned = false; for (let i = 0; i + 10 < n; i++) if (dot(dir(i), dir(i + 5)) < 0.342) turned = true; if (turned) out.bend++; }
    if (ey) out.eyes++; if (lip) out.lips++;
  }
  return out;
}
// a beard's skin just past the corners of the mouth and a little under them (where the moustache meets the beard), looked
// at straight on: the share with no hair drawn over it
function corners(r, past) {
  const H = r.H, s = H.scale, V = H.v, c = r.cards, a = r.atlas, mouth = LM.mouth, mz = mouth.map(q => V[q * 3 + 2]).sort((x, y) => x - y)[mouth.length >> 1], half = Math.max(...mouth.map(q => Math.abs(V[q * 3 + 1] - H.C[1]))), BEARD = require("../hair/cards.js").GROUPS.indexOf("beard"), T = [];
  for (let t = 0; t < c.F.length; t += 3) { const I = [c.F[t], c.F[t + 1], c.F[t + 2]]; if (c.G[I[0]] === BEARD && I.some(i => Math.abs(c.V[i * 3 + 2] - mz) < 0.04 * s)) T.push([I, ...I.map(i => row(c.V, i))]); }
  const cross = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; let n = 0, open = 0;
  for (let t = 0; t < H.tri.length; t += 3) {
    const I = [H.tri[t], H.tri[t + 1], H.tri[t + 2]]; if (!I.every(i => H.body[i])) continue;
    for (const w of [[0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7], [0.45, 0.45, 0.1], [0.45, 0.1, 0.45], [0.1, 0.45, 0.45], [0.34, 0.33, 0.33]]) {
      const at = A => [0, 1, 2].map(k => A[I[0] * 3 + k] * w[0] + A[I[1] * 3 + k] * w[1] + A[I[2] * 3 + k] * w[2]), p = at(V), d = at(H.n), y = Math.abs(p[1] - H.C[1]); if (p[0] < H.C[0] + 0.03 * s || y < half + 0.001 * s || y > half + (past || 0.013) * s || p[2] < mz - 0.014 * s || p[2] > mz + 0.004 * s || d[1] * (p[1] - H.C[1]) < 0) continue; n++; // (the last: the inside of the cheek)
      if (!T.some(([J, A, B, C]) => { const e1 = sub(B, A), e2 = sub(C, A), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-16) return false; const o = sub(p, A), u = dot(o, h) / det; if (u < 0 || u > 1) return false; const q = cross(o, e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) return false; const f = dot(e2, q) / det; if (f < -0.001 * s || f > 0.03 * s) return false; const x = 1 - u - v, U = x * c.uv[J[0] * 2] + u * c.uv[J[1] * 2] + v * c.uv[J[2] * 2], W = x * c.uv[J[0] * 2 + 1] + u * c.uv[J[1] * 2 + 1] + v * c.uv[J[2] * 2 + 1]; return a.alpha[Math.min(a.height - 1, Math.floor(W * a.height)) * a.width + Math.min(a.width - 1, Math.floor(U * a.width))] > 0.45; })) open++;
    }
  }
  return n ? open / n : 1;
}
// a beard's dark layer against the skin it covers: at how much of that skin the layer lies under it, so the skin shows
// through as bare specks. Looked at straight out from the skin, four places on every triangle
function specks(r) {
  const H = r.H, s = H.scale, V = H.v, Nn = H.n, T = H.tri, L = r.rec.find(e => e.kind === "beard_shell"), cell = 0.01 * s, near = 0.0035 * s, g = new Map(); if (!L) return null;
  const P = L.P, F = L.F, at = x => Math.floor(x / cell);
  for (let t = 0; t < F.length; t += 3) {
    const q = [0, 1, 2].map(k => row(P, F[t + k])), lo = [0, 1, 2].map(k => at(Math.min(q[0][k], q[1][k], q[2][k]) - near)), hi = [0, 1, 2].map(k => at(Math.max(q[0][k], q[1][k], q[2][k]) + near));
    for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const k = a + "," + b + "," + c; if (!g.has(k)) g.set(k, []); g.get(k).push(q); }
  }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const hit = (o, d, [a, b, c]) => { const e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-14) return null; const x = sub(o, a), u = dot(x, h) / det; if (u < 0 || u > 1) return null; const k = cross(x, e1), v = dot(d, k) / det; return v < 0 || u + v > 1 ? null : dot(e2, k) / det; };
  let n = 0, bare = 0;
  for (let t = 0; t < T.length; t += 3) if (H.body[T[t]] && H.body[T[t + 1]] && H.body[T[t + 2]]) for (const w of [[0.34, 0.33, 0.33], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]]) {
    const mid = A => [0, 1, 2].map(k => w[0] * A[T[t] * 3 + k] + w[1] * A[T[t + 1] * 3 + k] + w[2] * A[T[t + 2] * 3 + k]), p = mid(V), d = mid(Nn); let best = null;
    for (const q of g.get(p.map(at).join()) || []) { const x = hit(p, d, q); if (x !== null && Math.abs(x) < near && (best === null || x > best)) best = x; }
    if (best !== null) { n++; if (best < 0) bare++; }
  }
  return n ? bare / n : 1;
}

module.exports = { LM, read, CAST, row, skinOf, bare, specks, through, gravity, braids, face, corners };
