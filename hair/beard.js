// Beards (the offline maker's beard for the game hair): the beard's outline on the face (a natural line high on the
// cheek, from the sideburn to the moustache under the nose, the lips left bare with a thin line of skin under the
// lower lip), its solid root layer laid on an even grid so the outline is smooth at any angle, a hidden core under the
// chin, locks falling down the face and hanging over the core, and short cards lying on the layer (with a moustache
// of softly arched cards, built on one side and mirrored exactly).
(function beardSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const N = NODE ? require("./np.js") : root.MeshBarberNp;
  const HD = NODE ? require("./head.js") : root.MeshBarberHead;
  const R = NODE ? require("./rng.js") : root.MeshBarberRng;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const { DEG, RAD, norm3, clip, smooth, linspace } = N;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const roundEven = x => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; }; // numpy rounds halves to even

  // the face measures the outline is drawn from (cached on the head)
  function face(H) {
    if (H._beard) return H._beard;
    const v = H.v, LM = H.LM, s = H.scale, ch = N.row(v, LM.points.chin), br = N.row(v, LM.points.brow), mouth = LM.mouth;
    let ex = -Infinity; for (const i of H.ear) ex = Math.max(ex, v[i * 3]);
    const mzs = Float64Array.from(mouth, i => v[i * 3 + 2]), mz = N.median(mzs);
    let cor = mouth[0], cyC = 0, cyAbs = 0; for (const i of mouth) { if (Math.abs(v[i * 3 + 1]) > Math.abs(v[cor * 3 + 1])) cor = i; cyC = Math.max(cyC, Math.abs(v[i * 3 + 1] - H.C[1])); cyAbs = Math.max(cyAbs, Math.abs(v[i * 3 + 1])); }
    let nzi = -1; for (let i = 0; i < H.count; i++) if (H.body[i] && Math.abs(v[i * 3 + 1]) < 0.012 * s && v[i * 3 + 2] > mz && v[i * 3 + 2] < br[2] && (nzi < 0 || v[i * 3] > v[nzi * 3])) nzi = i;
    let xl = -Infinity, any = false; for (let i = 0; i < H.count; i++) if (H.body[i] && Math.abs(v[i * 3 + 1]) < 0.004 * s && Math.abs(v[i * 3 + 2] - (mz + 0.004 * s)) < 0.002 * s) { any = true; xl = Math.max(xl, v[i * 3]); }
    const cx = v[cor * 3], cy = Math.abs(v[cor * 3 + 1]);
    return (H._beard = { s, ch, br, ex, mz, cx, cy, cyC, cyAbs, nz: v[nzi * 3 + 2], xl: any ? xl : cx + 0.01 * s });
  }
  // signed margin (m) of a point inside the beard's outline (+ inside): hairgen.beard_margin, the natural line
  function margin(H, p, adj) {
    const f = face(H), s = f.s, C = H.C, x = p[0], ay = Math.abs(p[1]), z = p[2], sx = f.ex + 0.004 * s, sz = C[2] - 0.004 * s, natural = adj.line !== "manicured";
    const tt = clip((sx - x) / (sx - f.cx), 0, 1);
    const zl = natural ? (sz + 0.006 * s) + ((f.nz - 0.004 * s) - (sz + 0.006 * s)) * tt ** adj.cheek_curve : sz + (f.mz - sz) * tt ** adj.cheek_curve;
    const tz = natural ? Math.max(f.nz - 0.003 * s, f.mz + 0.014 * s) - 0.4 * adj.moustache_droop * s * (ay / f.cy) ** 2 : f.nz - 0.005 * s - adj.moustache_droop * s * (ay / f.cy) ** 2;
    let top = Math.max(zl - z, tz - z); if (natural && ay < 0.02 * s && z > f.mz) top = Math.min(top, (f.xl + 0.004 * s) - x);
    if (BRK === "nomoustache" && ay < f.cy * 1.6 && z > f.mz) top = Math.min(top, -0.01 * s);
    if (adj.shape === "mous_chin" && BRK !== "chinwide") top = Math.min(top, f.cy * 1.45 - ay); // moustache and chin: no cheeks, only the band round the mouth and down the chin
    const gap = natural ? adj.lip_gap * s : 0, zr = z < f.mz ? 0.0068 * s + gap : natural ? 0.0040 * s : 0.0068 * s, yr = f.cy - 0.001 * s + (z < f.mz ? 0.6 * gap : 0.0);
    const lipm = Math.max((Math.sqrt((ay / yr) ** 2 + ((z - f.mz) / zr) ** 2) - 1) * 0.006 * s, (f.ch[0] - 0.012 * s) - x);
    // the neckline: natural beards curve from just under the jaw's angle down to a point under the chin above the
    // throat, as the hair grows; otherwise the old flat cut 45 mm under the chin
    let neck = f.ch[2] - 0.045 * s;
    if (adj.natural && BRK !== "flatneck") { const xa = f.ch[0] - 0.02 * s, u = clip((xa - x) / (xa - sx), 0, 1); neck = (f.ch[2] - 0.04 * s) + u ** 1.5 * ((f.mz - 0.03 * s) - (f.ch[2] - 0.04 * s)); }
    return Math.min(top, z - neck, x - sx, x - (f.ch[0] - 0.09 * s), lipm);
  }
  // the game layer's margin: with the philtrum filled under a long nose and a sideburn band running up into the hair
  function gameMargin(H, p, adj, G) {
    const f = face(H), s = f.s, C = H.C; let mg = margin(H, p, adj);
    if (!G.beard_grid || BRK === "nosideburn") return mg;
    const mpart = BRK === "mousgap" ? 0.0015 : G.mous_part;
    if (mpart > 0 && p[2] > f.mz + 0.001 * s) mg = Math.min(mg, Math.abs(p[1] - C[1]) - mpart * s * clip((p[2] - f.mz) / (0.012 * s), 0, 1.5));
    if (G.mous_fill && BRK !== "mousgap") {
      const ay = Math.abs(p[1] - C[1]), fill = Math.min(0.003 * s, f.mz + 0.014 * s - p[2]) * (1 - clip((ay - 0.5 * f.cyC) / (0.2 * f.cyC), 0, 1));
      if (p[2] > f.mz + 0.001 * s && ay < 0.7 * f.cyC) mg = Math.max(mg, fill);
    }
    if (adj.shape === "mous_chin" && BRK !== "chinwide") return mg; // no sideburns on a moustache and chin
    const sx = f.ex + 0.004 * s, band = G.sideburn_w * 0.5 * s - Math.abs(p[0] - (sx + G.sideburn_w * 0.5 * s));
    const sb = Math.min(band, (C[2] + G.sideburn_top * s) - p[2], p[2] - (C[2] - 0.03 * s), Math.abs(p[1] - C[1]) - 0.03 * s);
    return Math.max(mg, sb);
  }
  // the beard's margin at every head point, once per head and outline (reused by every fitting try)
  const headMargins = (H, adj) => { if (BRK === "slowfit") return margins(H, H.v, p => margin(H, p, adj)); const k = JSON.stringify(adj), c = H._bm || (H._bm = {}); return c[k] || (c[k] = margins(H, H.v, p => margin(H, p, adj))); };
  const margins = (H, P, fn) => Float64Array.from({ length: P.length / 3 }, (_, i) => fn([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]));

  // the beard's solid root layer on an even grid round the head's vertical axis (angle x height), laid on the outermost
  // skin and cut along its taper line: a smooth outline at any angle
  function rootLayer(H, adj, G, isoClip, vol) {
    vol = vol || 0.008; const f = face(H), s = f.s, v = H.v, C = H.C, T = [];
    for (let t = 0; t < H.tri.length; t += 3) {
      const a = H.tri[t], b = H.tri[t + 1], c = H.tri[t + 2]; if (!(H.body[a] && H.body[b] && H.body[c])) continue;
      const cz = (v[a * 3 + 2] + v[b * 3 + 2] + v[c * 3 + 2]) / 3; if (cz > f.ch[2] - 0.08 * s && cz < C[2] + 0.06 * s) T.push([a, b, c]);
    }
    const rs = R.defaultRng(11), pick = rs.integers(0, T.length, 600000), bc = rs.dirichlet([1, 1, 1], 600000), S = [];
    let xl = -Infinity; for (let i = 0; i < H.count; i++) if (H.body[i] && Math.abs(v[i * 3 + 1] - C[1]) < 0.004 * s && Math.abs(v[i * 3 + 2] - (f.mz + 0.004 * s)) < 0.002 * s) xl = Math.max(xl, v[i * 3]);
    for (let j = 0; j < 600000; j++) {
      const [a, b, c] = T[pick[j]], w0 = bc[j * 3], w1 = bc[j * 3 + 1], w2 = bc[j * 3 + 2], p = [0, 1, 2].map(k => (v[a * 3 + k] * w0 + v[b * 3 + k] * w1) + v[c * 3 + k] * w2);
      if (Math.abs(p[1] - C[1]) < 0.022 * s && p[2] > f.mz + 0.006 * s && p[0] > xl + 0.002 * s) continue; // not the nose: a long nose tip hangs in front of the moustache
      S.push(p);
    }
    const ax = [C[0] - 0.01 * s, C[1]], dth = G.grid_deg, dz = G.grid_mm * 0.001 * s;
    const nT = Math.ceil((120 + 1e-6 - -120) / dth), ths = Float64Array.from({ length: nT }, (_, i) => -120 + i * dth);
    const z0 = f.ch[2] - 0.05 * s, z1 = C[2] + (G.sideburn_top + 0.008) * s, nZ = Math.ceil((z1 - z0) / dz), zs = Float64Array.from({ length: nZ }, (_, i) => z0 + i * dz);
    const Rg = new Float64Array(nZ * nT).fill(NaN);
    for (const p of S) {
      const th = Math.atan2(p[1] - ax[1], p[0] - ax[0]) * DEG, r = Math.hypot(p[0] - ax[0], p[1] - ax[1]), it = clip(roundEven((th + 120) / dth), 0, nT - 1), iz = roundEven((p[2] - zs[0]) / dz);
      if (iz >= 0 && iz < nZ) { const k = iz * nT + it; if (!(Rg[k] >= r)) Rg[k] = Number.isNaN(Rg[k]) ? r : Math.max(Rg[k], r); }
    }
    const Vg = new Float64Array(nZ * nT * 3), good = new Uint8Array(nZ * nT);
    for (let i = 0; i < nZ; i++) for (let j = 0; j < nT; j++) { const k = i * nT + j, r = Rg[k]; if (Number.isNaN(r)) continue; good[k] = 1; const a = ths[j] * RAD; Vg[k * 3] = ax[0] + r * Math.cos(a); Vg[k * 3 + 1] = ax[1] + r * Math.sin(a); Vg[k * 3 + 2] = zs[i]; }
    const q = []; for (let i = 0; i < nZ - 1; i++) for (let j = 0; j < nT - 1; j++) q.push([i * nT + j, i * nT + j + 1, (i + 1) * nT + j + 1, (i + 1) * nT + j]);
    let F = []; for (const t of q) F.push([t[0], t[1], t[2]]); for (const t of q) F.push([t[0], t[2], t[3]]);
    F = F.filter(t => good[t[0]] && good[t[1]] && good[t[2]]);
    const Nn = new Float64Array(Vg.length), fn = F.map(([a, b, c]) => N.cross(sub(N.row(Vg, b), N.row(Vg, a)), sub(N.row(Vg, c), N.row(Vg, a))));
    for (let k = 0; k < 3; k++) F.forEach((t, i) => { for (let q2 = 0; q2 < 3; q2++) Nn[t[k] * 3 + q2] += fn[i][q2]; });
    N.normRows(Nn, 1e-12);
    for (let i = 0; i < Nn.length / 3; i++) { const d = (Vg[i * 3] - C[0]) * Nn[i * 3] + (Vg[i * 3 + 1] - C[1]) * Nn[i * 3 + 1] + (Vg[i * 3 + 2] - C[2]) * Nn[i * 3 + 2], sg = Math.sign(d + 1e-12); for (let k = 0; k < 3; k++) Nn[i * 3 + k] *= sg; }
    const gadj = Object.assign({}, adj, BRK !== "lipstrip" ? { lip_gap: G.grid_lip_gap } : {}), mg = margins(H, Vg, p => gameMargin(H, p, gadj, G));
    const n = Vg.length / 3, X = new Float64Array(Vg.length), M = new Float64Array(n), fade = 0.013 * s;
    for (let i = 0; i < n; i++) {
      const ay = Math.abs(Vg[i * 3 + 1] - C[1]), z = Vg[i * 3 + 2], wy = clip((ay / f.cyC - 1.05) / 0.4, 0, 1);
      let fd = z > f.mz - 0.004 * s ? 0.004 * s + (fade - 0.004 * s) * wy : fade;
      if (BRK !== "lipstrip" && z < f.mz && z > f.mz - 0.03 * s && ay < f.cyC * 1.4) fd = Math.min(fd, 0.005 * s); // under the lip: a short taper
      const t = smooth(clip(mg[i] / fd, 0, 1)); for (let k = 0; k < 3; k++) X[i * 3 + k] = Vg[i * 3 + k] + Nn[i * 3 + k] * (vol * s * t + 0.0008 * s);
      M[i] = mg[i] > 0 ? t + 1e-3 : mg[i] / s;
    }
    F = F.filter(t => mg[t[0]] > -0.006 * s || mg[t[1]] > -0.006 * s || mg[t[2]] > -0.006 * s);
    const [Xc, , , Fc] = isoClip(X, Nn, M, Int32Array.from(F.flat()), G.beard_iso);
    const used = N.uniqueInts(Fc), rm = new Int32Array(Xc.length / 3).fill(-1); used.forEach((u, i) => { rm[u] = i; });
    return { V: N.take(Xc, used), F: Int32Array.from(Fc, x => rm[x]) };
  }

  // the hidden core: a tapered mass hanging from under the chin, set clear of the neck and chest
  function corePath(H, adj, length) {
    if (BRK === "nobeardcore") return null;
    const f = face(H), s = f.s, v = H.v; let jw = 0;
    for (let i = 0; i < H.count; i++) if (H.body[i] && margin(H, N.row(v, i), adj) > 0) jw = Math.max(jw, Math.abs(v[i * 3 + 1]));
    // natural, one rule for every beard: the core ends at least 40 mm inside the locks (at most 45% of their length);
    // a beard too short to hide one has none, so no lump shows at the chin
    const nat = adj.natural, k = nat ? Math.min(1, length / 0.12) : 1, Ln = Math.min(0.45 * length, length - (BRK === "shortcore" ? 0 : 0.04));
    if (nat && Ln < 0.01) return null;
    const n = 40, t = linspace(0, 1, n), L = s * (nat ? Ln : 0.8 * length), P = new Float64Array(n * 3), w = new Float64Array(n), h = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      P[i * 3] = f.ch[0] - 0.022 * s + 0.010 * s * Math.sin(Math.PI * t[i] * 0.8); P[i * 3 + 1] = 0; P[i * 3 + 2] = f.ch[2] - 0.012 * s - L * t[i];
      const top = smooth(clip(t[i] * L / (0.03 * s), 0, 1));
      w[i] = (nat ? 0.75 + 0.25 * k : 1) * jw * 0.62 * (1 - 0.45 * t[i] ** 1.2) * (1 - t[i]) ** 0.3 * (0.15 + 0.85 * top) + 0.002 * s;
      h[i] = (nat ? 0.45 + 0.55 * k : 1) * 0.011 * s * (1 - 0.35 * t[i]) * (1 - t[i]) ** 0.35 * (0.2 + 0.8 * top) + 0.002 * s;
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 12; k++) {
      const bx = P[i * 3] - h[i], by = P[i * 3 + 1], bz = P[i * 3 + 2], j = H.nearestBody(bx, by, bz), sd = (bx - v[j * 3]) * H.n[j * 3] + (by - v[j * 3 + 1]) * H.n[j * 3 + 1] + (bz - v[j * 3 + 2]) * H.n[j * 3 + 2];
      if (sd >= 0.006 * s || P[i * 3 + 2] > f.ch[2] - 0.015 * s) break; P[i * 3] += 0.003 * s;
    }
    return { P: N.smoothPath(P, 3), w, h };
  }
  function outsideCore(p, cr, pad) { // push a point out of the core's elliptic section at its height (+pad)
    const { P, w, h } = cr, n = P.length / 3; let k = 0; for (let i = 1; i < n; i++) if (Math.abs(P[i * 3 + 2] - p[2]) < Math.abs(P[k * 3 + 2] - p[2])) k = i;
    if (p[2] > P[2] || p[2] < P[(n - 1) * 3 + 2]) return p;
    const dx = (p[0] - P[k * 3]) / (h[k] + pad), dy = (p[1] - P[k * 3 + 1]) / (w[k] + pad), r = Math.hypot(dx, dy);
    if (r >= 1.0 || r < 1e-6) return p;
    return [P[k * 3] + dx / r * (h[k] + pad), P[k * 3 + 1] + dy / r * (w[k] + pad), p[2]];
  }
  // locks rooted 2 mm inside the skin, falling down the face (cheek locks angled toward the chin), then hanging over the core
  function lockPaths(H, adj, rng, length, cr, spacing) {
    const f = face(H), s = f.s, v = H.v, mg = headMargins(H, adj), idx = [], out = [];
    for (let i = 0; i < H.count; i++) if (H.body[i] && mg[i] > 0 && mg[i] > 0.0045 * s) idx.push(i);
    const seeds = N.poisson(N.take(v, idx), spacing * s, rng).map(j => idx[j]), bottom = f.ch[2] - length * s, step = 0.005 * s;
    for (const si of seeds) {
      const p = N.row(v, si), nn = N.row(H.n, si); if (Math.abs(p[1]) < f.cyAbs * 1.6 && p[2] > f.mz) continue; // the moustache is its own
      const root = add(p, mul(nn, -0.002 * s)), pts = [root], side = Math.sign(p[1]) || 1.0, m0 = mg[si]; let hang = false, zh = null;
      for (let i = 0; i < 160; i++) {
        const q0 = pts[pts.length - 1]; let q;
        if (!hang) {
          const j = H.nearestBody(q0[0], q0[1], q0[2]), nb = N.row(H.n, j); let g = sub([0, 0, -1.0], mul(nb, -nb[2])); g = mul(g, 1 / (N.norm(g) + 1e-9));
          let tc = sub([0.0, -side, 0.0], mul(nb, -side * nb[1])); tc = mul(tc, 1 / (N.norm(tc) + 1e-9));
          let d = add(g, mul(tc, 0.55 * Math.min(1.0, Math.abs(q0[1]) / (0.03 * s)))); d = mul(d, 1 / N.norm(d));
          const lift = Math.min(1.0, pts.length * step / (0.02 * s)); let clr = (-0.002 + 0.008 * lift) * s;
          if (m0 < 0.02 * s && pts.length < 12) clr = Math.min(clr, 0.35 * margin(H, q0, adj) + 0.0005 * s); // near the edge it lies as low as the layer
          q = H.pushOne(add(q0, mul(d, step)), clr);
          if (nb[2] < -0.35 || q[2] < f.ch[2] - 0.004 * s) { hang = true; zh = q[2]; }
        } else {
          q = [q0[0] + 0.0006 * s, q0[1] * 0.985, q0[2] - step]; if (cr) q = outsideCore(q, cr, 0.002 * s);
          const e = clip((zh - q[2]) / (0.04 * s), 0, 1); q = H.pushOne(q, (0.006 + 0.007 * smooth(e)) * s); // eases out over 4 cm (no shelf)
        }
        pts.push(q);
        const stop = adj.natural // natural: each lock ends at its own length, longest at the chin, so the end is ragged and tapers
          ? bottom + Math.max(0.03, 0.25 * length) * s * rng.random() ** 0.7 + Math.max(0.012, 0.3 * length) * s * Math.min(1.0, (Math.abs(p[1]) / (0.05 * s)) ** 2)
          : bottom + 0.03 * s * rng.random() + 0.012 * s * Math.min(1.0, (Math.abs(p[1]) / (0.05 * s)) ** 2);
        if (q[2] < stop) break;
      }
      if (pts.length < 5) continue;
      let P = N.smoothPath(N.fromRows(pts), 3); P.set(root, 0); const m = pts.length;
      const [, Nn, B] = HD.frames(P, P.map((x, i) => x - H.C[i % 3])), t = linspace(0, 1, m);
      const a0 = rng.uniform(0.0003, 0.0012) * s, p0 = rng.uniform(0, 6.3), wl = rng.uniform(0.02, 0.045) * s; // a little wave (wiry), growing from the root
      for (let i = 0; i < m; i++) { const amp = a0 * clip(t[i] * 4, 0, 1), ph = p0 + t[i] * m * step / wl * 6.3; for (let k = 0; k < 3; k++) P[i * 3 + k] += (B[i * 3 + k] * Math.cos(ph) + Nn[i * 3 + k] * 0.5 * Math.sin(ph)) * amp; }
      const wmax = Math.exp(rng.uniform(Math.log(0.0028), Math.log(0.0065))) * s, w = new Float64Array(m);
      for (let i = 0; i < m; i++) {
        w[i] = wmax * clip(t[i] / 0.12, 0, 1) ** 0.8 * clip((1 - t[i]) / 0.25, 0, 1) ** 0.7 + 0.0002 * s;
        if (P[i * 3 + 2] > f.ch[2] - 0.01 * s) w[i] = Math.min(w[i], 0.5 * Math.max(margin(H, N.row(P, i), adj), 0) + 0.0003 * s); // the edge stays thin
      }
      out.push({ P, w });
    }
    return out;
  }

  // sparse short wisps rooted in a band across the beard's edge (from 2 mm outside it to 3 mm inside), combed the way the
  // hair grows there: down on the cheek, down and back under the jaw. Fewer the farther out they root.
  function wispPaths(H, adj, rng) {
    const f = face(H), s = f.s, v = H.v, mg = headMargins(H, adj), idx = [], out = [];
    for (let i = 0; i < H.count; i++) if (H.body[i] && mg[i] > -0.002 * s && mg[i] < 0.003 * s && v[i * 3 + 2] < f.br[2] - 0.02 * s && !(Math.abs(v[i * 3 + 1] - H.C[1]) < f.cyAbs * 1.6 && v[i * 3 + 2] > f.mz - 0.008 * s && v[i * 3] > f.ch[0] - 0.03 * s)) idx.push(i);
    const seeds = N.poisson(N.take(v, idx), 0.003 * s, rng).map(j => idx[j]);
    for (const si of seeds) {
      if (rng.random() > clip(1 + mg[si] / (0.003 * s), 0.3, 1)) continue; // thinning out past the edge
      const p = N.row(v, si), nn = N.row(H.n, si), under = nn[2] < -0.3, L = rng.uniform(0.005, 0.011) * s * (under ? 1.3 : 1), m = 6, P = new Float64Array(m * 3), w = new Float64Array(m);
      let d = sub([under ? -0.6 : 0.15, 0, -1], mul(nn, N.dot([under ? -0.6 : 0.15, 0, -1], nn))); d = mul(d, 1 / (N.norm(d) + 1e-9));
      for (let i = 0; i < m; i++) { const ti = i / (m - 1), q = H.pushOne(add(add(p, mul(nn, -0.001 * s)), mul(d, ti * L)), (0.0006 + 0.0012 * ti) * s); P.set(q, i * 3); w[i] = 0.0007 * s * (1 - 0.7 * ti) + 0.00015 * s; }
      out.push({ P, w });
    }
    return out;
  }
  // short cards lying on the root layer over the chin, cheeks, jaw and moustache, combed down: the face side of the
  // beard shows strands, not the plain solid; a moustache of 2-3 layers of arched cards, mirrored exactly
  function topCards(X, SV, SF, rng, put, cnt, card, faceOut) {
    const H = X.H, s = X.s, G = X.game, C = H.C, f = face(H), L = G.beard_top_len * s, adj = X.beardAdj, gm = p => gameMargin(H, p, adj, G), nF = SF.length / 3;
    const rs = R.defaultRng(7), fi = rs.integers(0, nF, 40000), bc = rs.dirichlet([1, 1, 1], 40000), S = new Float64Array(40000 * 3);
    for (let j = 0; j < 40000; j++) { const t = fi[j]; for (let k = 0; k < 3; k++) S[j * 3 + k] = (SV[SF[t * 3] * 3 + k] * bc[j * 3] + SV[SF[t * 3 + 1] * 3 + k] * bc[j * 3 + 1]) + SV[SF[t * 3 + 2] * 3 + k] * bc[j * 3 + 2]; }
    const fn = new Float64Array(nF * 3);
    for (let t = 0; t < nF; t++) {
      const a = N.row(SV, SF[t * 3]), b = N.row(SV, SF[t * 3 + 1]), c = N.row(SV, SF[t * 3 + 2]), n = N.unit(N.cross(sub(b, a), sub(c, a)), 1e-12), m = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3 - C[k]);
      fn.set(mul(n, Math.sign(N.dot(m, n))), t * 3);
    }
    const SN = new Float64Array(40000 * 3); for (let j = 0; j < 40000; j++) SN.set(N.row(fn, fi[j]), j * 3);
    const skd = new N.KDTree(S);
    const onLayer = (q, lift) => {
      const k = skd.nearest(q[0], q[1], q[2])[1], r = skd.query(S[k * 3], S[k * 3 + 1], S[k * 3 + 2], 12), nq = [0, 0, 0];
      for (let i = 0; i < 12; i++) for (let c = 0; c < 3; c++) nq[c] += SN[r.i[i] * 3 + c];
      const u = N.unit([nq[0] / 12, nq[1] / 12, nq[2] / 12]), sk = N.row(S, k); return [sk, add(sk, mul(u, lift)), u];
    };
    const pick = rng.integers(0, nF, 6000), pb = rng.dirichlet([1, 1, 1], 6000), P = new Float64Array(6000 * 3);
    for (let j = 0; j < 6000; j++) { const t = pick[j]; for (let k = 0; k < 3; k++) P[j * 3 + k] = (SV[SF[t * 3] * 3 + k] * pb[j * 3] + SV[SF[t * 3 + 1] * 3 + k] * pb[j * 3 + 1]) + SV[SF[t * 3 + 2] * 3 + k] * pb[j * 3 + 2]; }
    const mg = margins(H, P, gm), chz = f.ch[2], cy = f.cyC, facing = [], lipBand = [];
    for (let j = 0; j < 6000; j++) {
      const p = N.row(P, j), nr = N.row(SN, skd.nearest(p[0], p[1], p[2])[1]), mous = p[2] > f.mz + 0.001 * s && Math.abs(p[1] - C[1]) < cy * 1.5, fc = nr[0] > G.beard_top_face && p[2] > chz - 0.012 * s && !mous;
      facing.push(fc && mg[j] > G.beard_top_in * s);
      lipBand.push(fc && mg[j] > 0.0012 * s && mg[j] < G.beard_top_in * s + 0.002 * s && p[2] < f.mz && Math.abs(p[1] - C[1]) < cy * 1.2);
    }
    const passes = [[facing, G.beard_top_n, L, G.beard_top_w, "beard_top"]];
    if (G.lip_top_n && BRK !== "nolipband") passes.push([lipBand, G.lip_top_n, 0.6 * L, G.lip_top_w, "lip_top"]);
    if (G.mous_sym && BRK !== "nomoustop") { // the moustache: arched cards draped down and out from under the nose, one side mirrored
      const mgd = margins(H, S, gm), zt = []; for (let j = 0; j < 40000; j++) zt.push(S[j * 3 + 2] > f.mz + 0.001 * s && Math.abs(S[j * 3 + 1] - C[1]) < cy * 1.5 && mgd[j] > -0.0003 * s && S[j * 3] > C[0] + 0.06 * s);
      const cols = linspace(G.mous_c0 * s, cy * 1.15, G.mous_cols), spc = cols[1] - cols[0];
      G.mous_layers.forEach((lift, li) => {
        for (const c0 of cols) {
          const ay = c0 + (li % 2 ? spc * 0.5 : 0.0); let zhi = -Infinity, zlo = Infinity, xmax = -Infinity, any = false;
          for (let j = 0; j < 40000; j++) if (zt[j] && Math.abs((S[j * 3 + 1] - C[1]) - ay) < 0.0015 * s) { any = true; zhi = Math.max(zhi, S[j * 3 + 2]); zlo = Math.min(zlo, S[j * 3 + 2]); xmax = Math.max(xmax, S[j * 3]); }
          if (!any) continue;
          zhi -= 0.0015 * s; zlo = Math.max(zlo, f.mz + 0.0012 * s) + 0.0008 * s;
          const reach = G.mous_reach && ay < 1e-6 && BRK !== "nomousreach"; if (reach) { zlo = f.mz + 0.0012 * s; zhi = Math.max(zhi, f.mz + 0.0105 * s); }
          if (zhi - zlo < 0.003 * s) continue;
          const tip = ay * 1.12 + 0.002 * s * (ay > 1e-6 ? 1 : 0), pts = [], nrm = [];
          for (const fr of linspace(0, 1, 4)) { const pq = [xmax, C[1] + ay + (tip - ay) * fr, zhi + (zlo - zhi) * fr], r = onLayer(pq, lift * s), qq = r[1].slice(); if (reach) qq[2] = Math.min(qq[2], pq[2]); pts.push(qq); nrm.push(r[2]); }
          const Qs = N.fromRows(pts), Nq = N.normRows(N.fromRows(nrm.map(n => add(n, [0.8, 0.0, 0.1]))) ), w = Float64Array.from([0.7, 1.0, 0.95, 0.6], k => spc * G.mous_wf * k);
          for (const sg of ay < 1e-6 ? [1] : [1, -1]) {
            const Qm = Qs.slice(), Nm = Nq.slice(); if (sg < 0) for (let i = 0; i < 4; i++) { Qm[i * 3 + 1] = 2 * C[1] - Qm[i * 3 + 1]; Nm[i * 3 + 1] = -Nm[i * 3 + 1]; }
            const cd = card(Qm, Nm, w, 3, G.mous_arch, 3), NN = repeat3(Nm); cd.F = faceOut(cd.V, cd.F, NN); put(cd, 0.95, NN, "beard"); cnt("mous_top");
          }
        }
      });
    }
    for (const [ok, n, Lp, wr, tag] of passes) {
      const cand = []; ok.forEach((o, j) => { if (o) cand.push(j); }); if (!cand.length) continue;
      let y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const j of cand) { y0 = Math.min(y0, P[j * 3 + 1]); y1 = Math.max(y1, P[j * 3 + 1]); z0 = Math.min(z0, P[j * 3 + 2]); z1 = Math.max(z1, P[j * 3 + 2]); }
      const sp = Math.sqrt(((y1 - y0) * (z1 - z0)) / n) * 0.8, roots = [];
      for (const j of cand) { if (roots.every(r => norm3(P[j * 3] - P[r * 3], P[j * 3 + 1] - P[r * 3 + 1], P[j * 3 + 2] - P[r * 3 + 2]) > sp)) roots.push(j); if (roots.length >= n) break; }
      for (const j of roots) {
        const [p0, p, nn] = onLayer(N.row(P, j), 0.0006 * s - (BRK === "beardinside" ? 0.004 * s : 0)), side = Math.sign(p0[1] - C[1]) || 1.0, out = Math.min(1.0, Math.abs(p0[1] - C[1]) / (0.05 * s));
        const d = [0.0, side * (tag === "beard_top" ? 0.25 * out : 0.9 + 0.6 * out), -1.0], Q = [p0], Qs = [p], Ns = [nn];
        for (let k = 0; k < 3; k++) {
          const nl = Ns[Ns.length - 1]; let dd = sub(d, mul(nl, N.dot(d, nl))); dd = mul(dd, 1 / (N.norm(dd) + 1e-9));
          const r = onLayer(add(Q[Q.length - 1], mul(dd, Lp / 3)), (0.0010 + 0.0003 * k) * s - 0.0006 * s - (BRK === "beardinside" ? 0.004 * s : 0));
          if (gm(r[0]) < 0.001 * s) break; // stops inside the outline
          Q.push(r[0]); Qs.push(r[1]); Ns.push(r[2]);
        }
        if (Qs.length < 3) continue;
        if (Qs.length === 3) { const a = Qs[2], b = Qs[1]; Qs.push(add(a, mul(sub(a, b), 0.3))); Ns.push(Ns[2]); }
        const ww = rng.uniform(wr[0], wr[1]) * s, w = Float64Array.from([0.8, 1.0, 1.0, 0.9], k => ww * k), Qa = N.fromRows(Qs), Na = N.fromRows(Ns);
        const cd = card(Qa, Na, w, 3, tag === "beard_top" ? 0.1 : (G.mous_sym ? G.mous_arch : 0.0), rng.integers(0, 3)), NN = repeat3(Na);
        cd.F = faceOut(cd.V, cd.F, NN); put(cd, 0.95 * (1 + 0.08 * rng.standardNormal()), NN, "beard"); cnt(tag);
      }
    }
  }
  function repeat3(A) { const m = A.length / 3, o = new Float64Array(m * 9); for (let i = 0; i < m; i++) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) o[(i * 3 + r) * 3 + k] = A[i * 3 + k]; return o; }

  // share (%) of the middle line under the nose, 2-10 mm above the mouth line, that no moustache card covers (front view)
  function mousGap(H, cards, beardGroup) {
    const f = face(H), s = f.s, C = H.C, V = cards.V, F = cards.F, T = [];
    for (let t = 0; t < F.length; t += 3) {
      if (cards.G[F[t]] !== beardGroup) continue; const a = F[t] * 3, b = F[t + 1] * 3, c = F[t + 2] * 3, cx = (V[a] + V[b] + V[c]) / 3, cy = (V[a + 1] + V[b + 1] + V[c + 1]) / 3, cz = (V[a + 2] + V[b + 2] + V[c + 2]) / 3;
      if (cx > C[0] + 0.05 * s && Math.abs(cy - C[1]) < 0.035 * s && cz > f.mz) T.push([[V[a + 1], V[a + 2]], [V[b + 1], V[b + 2]], [V[c + 1], V[c + 2]]]);
    }
    const n = Math.ceil((0.010 * s - 0.002 * s) / (0.0005 * s)); let cov = 0;
    for (let i = 0; i < n; i++) {
      const p = [C[1], f.mz + 0.002 * s + i * 0.0005 * s], cr = (u, v) => (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]), e = 1e-12;
      if (T.some(([a, b, c]) => { const d1 = cr(a, b), d2 = cr(b, c), d3 = cr(c, a); return (d1 >= -e && d2 >= -e && d3 >= -e) || (d1 <= e && d2 <= e && d3 <= e); })) cov++;
    }
    return Math.round(1000 * (1 - cov / n)) / 10;
  }

  const api = { face, margin, gameMargin, rootLayer, corePath, lockPaths, wispPaths, topCards, mousGap };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberBeard = api;
})(typeof window !== "undefined" ? window : null);
