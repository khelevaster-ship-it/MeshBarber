// The game hair from the paths (the offline maker's cards.py): strand cards (strips with a picture of strands, cut out
// where the picture is clear) lying on a solid top, solid cores under buns and tails, braids as solid plaits; then
// measured and adjusted within limits (top covered, temple cards on the top, the back filled from the front, the
// triangle budget), rebuilding from the same seed. Every fix found on the approved cast is a rule here, keyed to what a
// style has, never to one character.
(function cardsSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const N = NODE ? require("./np.js") : root.MeshBarberNp;
  const HD = NODE ? require("./head.js") : root.MeshBarberHead;
  const R = NODE ? require("./rng.js") : root.MeshBarberRng;
  const PA = NODE ? require("./paths.js") : root.MeshBarberPaths;
  const BD = NODE ? require("./beard.js") : root.MeshBarberBeard;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const { DEG, RAD, norm3, clip, smooth, linspace } = N;

  const VARIANTS = 4, TOP_COVER_MIN = 0.94, NECK_MAX = 0.2, CROSS_AZ = 140, HEAD_BUDGET = 12000;
  const PIN = { az: -29.0, el: 41.0, r: 7.0, inside: 0.5 }; // one temple spot where the base top reaches out to the hairline
  const V_DEPTH = 0.0025, V_HALF = 0.009; // the soft centre-part V at the forehead edge (m)
  const GROUPS = ["crown", "front", "left", "right", "back", "beard"]; // each its own mesh in the file, for rigging
  const LOW_BAND = [0, 14, 70, 0.010]; // one layer of short cards rooted just inside the low hairline (behind the ears, the nape)
  const DEFAULTS = { lock_spacing: 2.0, core_w: 1.8, beard_spacing: 1.8, beard_widen: 2.4, mous_n: 0, mous_widen: 1.8, beard_subdiv: 0, center_v: false, beard_seg: 4, beard_root_w: 0.7, beard_shade: 0.4, solid_shade: 1.0, beard_top_n: 72, beard_top_len: 0.038, mous_seg: 3, beard_top_in: 0.004, mous_top_n: 30, beard_rim_n: 0, beard_iso: 0.25, beard_iso_rings: 2, cap_seg: 6, beard_top_face: 0.1, fan: 0.35, lip_top_n: 26, beard_grid: true, grid_deg: 4.0, grid_mm: 5.0, grid_lip_gap: 0.0, mous_sym: true, mous_cols: 6, mous_rows: [0.15, 0.5, 0.85], mous_len: 0.013, mous_w: 0.0055, mous_arch: 0.2, mous_part: 0.0, mous_c0: 0.0, mous_fill: true, mous_wf: 1.1, beard_top_w: [0.009, 0.013], lip_top_w: [0.007, 0.009], mous_layers: [0.0006, 0.0012, 0.0018], crown_iso: false, cap_hug: false, beard_budget: 6000, cap_density: 0.3, top_lock_el: null, sideburn_w: 0.016, sideburn_top: 0.035, bun_core_r: 0.82, bun_shade: 0.55, bun_every: 2, bun_seg: 8, bun_widen: 1.3, cap_widen: 1.6, cap_root_w: 0.3, cap_top_max: 0.034, tube_n: 28, cap_root_back: 0.0, braid_tip: 0.03, tail_seg: 8, tail_every: 1, tail_widen: 1.4, tail_shade: 0.55, cap_low_band: null, cap_low_ext: 0.006, bun_hug: 0.0, bun_cross: 0, tail_clumps: 3, tail_tuck: true, mous_reach: false, cap_side_k: 1.0, braid_over: 1, tie_n: 28, rope_n: 10, ear_clear: 1, braid_join: 1, beard_natural: 1 };
  const TIED_TOP = { cap_density: 0.56, cap_widen: 2.2, cap_root_w: 0.8, cap_hug: 0.004, cap_top_max: 0.006, crown_iso: true };
  // (name, applies to, settings, what it fixes); later rules win where two set the same setting
  const RULES = [
    ["centre_v", st => st.locks.on && st.hairline.kind === "full", { center_v: true }, "loose hair with a full hairline: a soft centre-part V pinched 2.5 mm"],
    ["tied_top", st => !st.locks.on, TIED_TOP, "no loose locks over the top (tied up or short): wider, denser top cards lying on the top, a smooth hairline"],
    ["receded_top", st => st.hairline.kind !== "full", { cap_density: 0.8, crown_iso: true, cap_hug: 0.004 }, "a receded hairline leaves a smaller top: denser top cards, the hairline cut smooth, temple cards held to the top"],
    ["swept_top", st => st.locks.on && !!st.locks.from, { crown_iso: true }, "loose hair pushed back off the ears: no lock hangs over the scalp above the ear, so the top is cut along the hairline and reaches it there (it stopped short, leaving a bare patch)"],
    ["thin_locks", st => st.locks.on && st.body.thickness < 0.9, { lock_spacing: 1.5, fan: 0.5 }, "thin loose hair: locks closer together and the back fanned off the neck"],
    ["two_bun_part", st => (st.buns || []).length >= 2, { cap_root_back: 0.012 }, "hair parted to two buns: top cards start 12 mm behind the part, so no bare stripe"],
    ["top_knot", st => (st.buns || []).some(b => (b.up || 0) >= 55), { bun_hug: 0.12, bun_every: 1, bun_widen: 2.0, bun_cross: 8 }, "a knot high on the crown: cards laid on the bun core, crossed cards over its top"],
  ];
  function gameOf(st, fit) {
    const g = Object.assign({}, DEFAULTS);
    for (const [name, when, val] of RULES) if (BRK !== "norules" && BRK !== "norule:" + name && when(st)) Object.assign(g, val);
    return Object.assign(g, st.game || {}, fit || {});
  }

  // ---------- small pieces ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const fillN = (n, x) => new Float64Array(n).fill(x);
  const medianOf = a => { const b = Array.from(a).sort((x, y) => x - y); return b[b.length >> 1]; }; // a tube's usual width (a joined braid's wider footprint aside)
  const stretchTo = (f, n) => N.interpAll(linspace(0, 1, n), linspace(0, 1, f.length), f);
  function fromCentre(H, V, eps) { const o = new Float64Array(V.length); for (let i = 0; i < V.length; i += 3) { const x = V[i] - H.C[0], y = V[i + 1] - H.C[1], z = V[i + 2] - H.C[2], l = norm3(x, y, z) + (eps || 0); o[i] = x / l; o[i + 1] = y / l; o[i + 2] = z / l; } return o; }
  function fromPoint(c, V) { const o = new Float64Array(V.length); for (let i = 0; i < V.length; i += 3) { const x = V[i] - c[0], y = V[i + 1] - c[1], z = V[i + 2] - c[2], l = norm3(x, y, z); o[i] = x / l; o[i + 1] = y / l; o[i + 2] = z / l; } return o; }
  function repeat3(A) { const m = A.length / 3, o = new Float64Array(m * 9); for (let i = 0; i < m; i++) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) o[(i * 3 + r) * 3 + k] = A[i * 3 + k]; return o; }
  function sideGroup(H, p) { const x = p[0] - H.C[0], y = p[1] - H.C[1], az = Math.atan2(y, x) * DEG; return Math.abs(az) >= 135 ? "back" : y > 0 ? "left" : "right"; }

  // a strip along P: 3 points across (the middle raised along Nn by fold * width), uv across one picture variant, root
  // (v 0) to tip (v 1); returns {V, F, uv, T}
  function card(P, Nn, w, nSeg, fold, variant) {
    const m = P.length / 3, T = N.normRows(N.gradient(P), 1e-12), B = N.normRows(N.crossRows(Nn, T), 1e-12), b = [-1.0, 0.0, 1.0];
    const V = new Float64Array(m * 9), uv = new Float64Array(m * 6), v = linspace(0, 1, m);
    for (let i = 0; i < m; i++) for (let j = 0; j < 3; j++) {
      const o = (i * 3 + j) * 3, wb = w[i] * b[j], up = fold * w[i] * (1 - Math.abs(b[j]));
      for (let k = 0; k < 3; k++) V[o + k] = P[i * 3 + k] + B[i * 3 + k] * wb + Nn[i * 3 + k] * up;
      uv[(i * 3 + j) * 2] = (variant + (b[j] + 1) / 2 * 0.98 + 0.01) / VARIANTS; uv[(i * 3 + j) * 2 + 1] = v[i];
    }
    const F = new Int32Array((m - 1) * 2 * 6); let f = 0;
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; F[f++] = a; F[f++] = a + 3; F[f++] = a + 1; }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; F[f++] = a + 1; F[f++] = a + 3; F[f++] = a + 4; }
    return { V, F, uv, T: repeat3(T) };
  }
  // winding so each triangle's front looks the way of its points' normals
  function faceOut(V, F, Nn) {
    F = Int32Array.from(F);
    for (let t = 0; t < F.length; t += 3) {
      const a = F[t] * 3, b = F[t + 1] * 3, c = F[t + 2] * 3, n = N.crossRows(Float64Array.of(V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]), Float64Array.of(V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]));
      let d = 0; for (let k = 0; k < 3; k++) d += n[k] * ((Nn[a + k] + Nn[b + k]) + Nn[c + k]);
      if (d < 0) { const x = F[t + 1]; F[t + 1] = F[t + 2]; F[t + 2] = x; }
    }
    return F;
  }
  // normals from a smooth body round the hair (a capsule through the head centre): the cards catch light as one mass
  function smoothNormals(H, V) {
    const o = new Float64Array(V.length);
    for (let i = 0; i < V.length; i += 3) { const x = V[i] - H.C[0], y = V[i + 1] - H.C[1], dz = V[i + 2] - H.C[2], z = V[i + 2] > H.C[2] ? dz : dz * 0.15, l = norm3(x, y, z) + 1e-12; o[i] = x / l; o[i + 1] = y / l; o[i + 2] = z / l; }
    return o;
  }
  // height of the solid top over the skin (m) at points P with hairline margins mg (degrees)
  function shellLift(X, P, mg) {
    // (vol: your own style's volume, plan stage 7; 1 for every built-in style)
    const s = X.s, o = new Float64Array(mg.length), vol = (X.st.body && X.st.body.volume) || 1;
    for (let i = 0; i < mg.length; i++) {
      const e = smooth(clip((mg[i] + 1.0) / 9.0, 0, 1)), body = X.st.locks.on ? HD.crownBody(X.H, [P[i * 3] - X.H.C[0], P[i * 3 + 1] - X.H.C[1], P[i * 3 + 2] - X.H.C[2]]) : 0;
      o[i] = ((0.0002 + 0.0035 * e) * s + 0.5 * body * e) * vol;
    }
    return o;
  }
  const isoClip = N.isoClip;
  // keep the triangles whose 3 points pass, numbered afresh (np.unique order)
  function compact(V, F) {
    const used = N.uniqueInts(F), rm = new Int32Array(V.length / 3).fill(-1); used.forEach((u, i) => { rm[u] = i; });
    return [N.take(V, used), Int32Array.from(F, x => rm[x]), used];
  }
  function faceNormalsAt(V, F) { // per point: the sum of its triangles' normals (np.add.at order), made unit
    const Nn = new Float64Array(V.length), T = F.length / 3, fn = new Float64Array(T * 3);
    for (let t = 0; t < T; t++) { const a = F[t * 3] * 3, b = F[t * 3 + 1] * 3, c = F[t * 3 + 2] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2]; fn[t * 3] = uy * wz - uz * wy; fn[t * 3 + 1] = uz * wx - ux * wz; fn[t * 3 + 2] = ux * wy - uy * wx; }
    for (let k = 0; k < 3; k++) for (let t = 0; t < T; t++) { const i = F[t * 3 + k] * 3; Nn[i] += fn[t * 3]; Nn[i + 1] += fn[t * 3 + 1]; Nn[i + 2] += fn[t * 3 + 2]; }
    return N.normRows(Nn, 1e-12);
  }

  // ---------- the solid top: the scalp inside the hairline lifted to the cards' height, its edge laid onto the skin ----------
  function crownShell(X, rng) {
    const H = X.H, s = X.s, v = H.v, n = H.count, kind = X.kind, mg = H.margins(v, kind, X.adj), th = fillN(n, 2.5), keep = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = v[i * 3] - H.C[0], y = v[i * 3 + 1] - H.C[1], z = v[i * 3 + 2] - H.C[2], l = norm3(x, y, z), az = Math.atan2(y / l, x / l) * DEG, el = Math.asin(clip(z / l, -1, 1)) * DEG;
      if (BRK !== "pinhole" && Math.hypot(az - PIN.az, el - PIN.el) < PIN.r) th[i] = PIN.inside;
      keep[i] = H.body[i] && mg[i] > th[i] ? 1 : 0;
    }
    const tri = H.tri; let V, Fm;
    if (X.game.crown_iso) { // the top cut exactly along the hairline, not along whole body triangles
      const F0 = []; for (let t = 0; t < tri.length; t += 3) { const a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (H.body[a] && H.body[b] && H.body[c] && (keep[a] || keep[b] || keep[c])) F0.push(a, b, c); }
      const [Vu, Fu, used] = compact(v, F0), Nu = N.take(H.n, used), Mu = Float64Array.from(used, i => mg[i] - th[i]);
      const [Vc, Nc, Mc, Fc] = isoClip(Vu, Nu, Mu, Fu, 0.0), thc = Float64Array.from({ length: Vc.length / 3 }, (_, i) => i < used.length ? th[used[i]] : 2.5);
      const lift = shellLift(X, Vc, Mc.map((m, i) => m + thc[i])); V = Vc.map((x, i) => x + Nc[i] * lift[Math.floor(i / 3)]); Fm = Fc;
    } else {
      const F = []; for (let t = 0; t < tri.length; t += 3) if (keep[tri[t]] && keep[tri[t + 1]] && keep[tri[t + 2]]) F.push(tri[t], tri[t + 1], tri[t + 2]);
      const [Vu, Fu, used] = compact(v, F), lift = shellLift(X, Vu, Float64Array.from(used, i => mg[i])), Nu = N.take(H.n, used);
      V = Vu.map((x, i) => x + Nu[i] * lift[Math.floor(i / 3)]); Fm = Fu;
    }
    if (BRK !== "nov" && X.game.center_v) { const cv = centreV(X, V, Fm); if (cv) { const n0 = V.length / 3; Fm = N.concat([Fm, cv[1].map(x => x + n0)]); Fm = Int32Array.from(Fm); V = N.concat([V, cv[0]]); } }
    const nv = V.length / 3, shade = rng.standardNormal(nv), C = new Float64Array(nv * 3);
    for (let i = 0; i < nv; i++) { const c = clip(0.75 + 0.1 * shade[i], 0.55, 0.95) * X.game.solid_shade; C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = c; }
    const Ng = faceNormalsAt(V, Fm), Nd = fromCentre(H, V), Nsm = new Float64Array(V.length); // soft shading: no facets on the low top
    for (let i = 0; i < V.length; i++) Nsm[i] = BRK === "facets" ? Ng[i] : 0.45 * Ng[i] + 0.55 * Nd[i];
    return { V, F: Fm, C, N: N.normRows(Nsm) };
  }
  // a small tab of the base top at the dead centre of the forehead edge: its middle pinched V_DEPTH lower (a soft V)
  // (with a side parting the V sits where the parting meets the hairline, not at the centre)
  function centreV(X, V, F, n) {
    n = n || 17; const H = X.H, s = X.s, T = [], hf = N.row(H.v, X.LM.points.hairline_front), y0 = (X.st && X.st.part && BRK !== "partv" ? PA.partY(X.st.part) : 0) * norm3(hf[0] - H.C[0], hf[1] - H.C[1], hf[2] - H.C[2]);
    for (let t = 0; t < F.length; t += 3) {
      const a = F[t] * 3, b = F[t + 1] * 3, c = F[t + 2] * 3, cx = (V[a] + V[b] + V[c]) / 3 - H.C[0], cy = (V[a + 1] + V[b + 1] + V[c + 1]) / 3 - H.C[1], cz = (V[a + 2] + V[b + 2] + V[c + 2]) / 3 - H.C[2];
      if (cx > 0 && cz > 0 && Math.abs(cy - y0) < V_HALF * 2.5 * s) T.push([a, b, c]);
    }
    if (!T.length) return null;
    const w = linspace(0, 1, 25), ab = []; for (const bb of w) for (const aa of w) if (aa + bb <= 1) ab.push([aa, bb]);
    const ys = Array.from(linspace(-V_HALF, V_HALF, n), y => y * s + y0), top = ys.map(() => null), best = ys.map(() => Infinity);
    for (const [a, b, c] of T) for (const [aa, bb] of ab) {
      const p = [0, 1, 2].map(k => V[a + k] * (1 - aa - bb) + V[b + k] * aa + V[c + k] * bb);
      ys.forEach((y, j) => { if (Math.abs(p[1] - H.C[1] - y) < 0.0006 * s && p[2] < best[j]) { best[j] = p[2]; top[j] = p; } });
    }
    if (top.some(p => !p)) return null;
    const on = p => H.onSkin(N.unit(sub(p, H.C)), 0.0), rows = [[], [], []];
    ys.forEach((y, j) => {
      const dip = V_DEPTH * clip(1 - Math.abs(y - y0) / (V_HALF * s), 0, 1), S0 = H.onSkin(N.unit(sub(top[j], H.C)), 0.0), N0 = N.unit(sub(S0, H.C));
      const dn = N.unit(sub([0, 0, -1.0], mul(N0, -N0[2]))), up = on(sub(S0, mul(dn, 0.004 * s))), goal = top[j][2] - dip; let t0 = 0, t1 = 0.012 * s;
      for (let it = 0; it < 24; it++) { const tm = 0.5 * (t0 + t1), zm = on(add(S0, mul(dn, tm)))[2] + 0.0006 * s * N0[2]; if (zm > goal) t0 = tm; else t1 = tm; }
      const lo = on(add(S0, mul(dn, t0)));
      rows[0].push(add(up, mul(N0, 0.0012 * s))); rows[1].push(add(S0, mul(N0, 0.0012 * s))); rows[2].push(add(lo, mul(N0, 0.0006 * s)));
    });
    const P = N.fromRows([...rows[0], ...rows[1], ...rows[2]]), Ft = [];
    for (let r = 0; r < 2; r++) for (let i = 0; i < n - 1; i++) { const a0 = r * n + i; Ft.push([a0, a0 + n, a0 + 1], [a0 + 1, a0 + n, a0 + n + 1]); }
    for (const f of Ft) {
      const [a, b, c] = f.map(i => N.row(P, i)), g = N.cross(sub(b, a), sub(c, a)), m = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3 - H.C[k]);
      if (N.dot(g, m) < 0) { const x = f[1]; f[1] = f[2]; f[2] = x; }
    }
    return [P, Int32Array.from(Ft.flat())];
  }

  // ---------- the cards and solid pieces from the paths ----------
  // a braid lies on top of the loose hair all the way down (the owner, 4 Dec 2026: "the braid should sit atop the loose hair
  // all the way down, or at least cause the hair below it to part"): every lock that passes over a braid is parted
  // sideways round it, so the braid shows on top along its whole length; the braid itself keeps its shape. Returns a
  // new list; nothing else changes and no random number is drawn.
  const BRAID_R = 0.0095, BRAID_CLEAR = 0.0015;
  // the braid's middle line carried on past its end by the tie and the pointed tip below it, so the tip lies on top too
  function withTip(P, len) {
    const n = P.length / 3, k = 4, e = [P[n * 3 - 3], P[n * 3 - 2], P[n * 3 - 1]], t = N.unit([e[0] - P[n * 3 - 6], e[1] - P[n * 3 - 5], e[2] - P[n * 3 - 4]], 1e-12), out = new Float64Array((n + k) * 3);
    out.set(P); for (let i = 1; i <= k; i++) for (let q = 0; q < 3; q++) out[(n + i - 1) * 3 + q] = e[q] + t[q] * len * i / k;
    return out;
  }
  function braidOver(X, rec) {
    const H = X.H, s = X.s, mids = [];
    let last = "";
    const tipLen = ((X.game && X.game.braid_tip) || 0) * s;
    for (const r of rec) { if (r.kind === "braid_tube" && last !== "braid_tube" && r.P.length > 6) { const P = tipLen && BRK !== "tipunder" ? withTip(r.P, tipLen + 0.008 * s) : r.P; mids.push({ P, Nn: H.skinNormals(P), m0: r.P.length / 3 }); } last = r.kind; }
    if (!mids.length) return rec;
    const sub3 = (a, i, b) => [a[i * 3] - b[0], a[i * 3 + 1] - b[1], a[i * 3 + 2] - b[2]];
    const part = r => {
      if (r.kind !== "locks" && r.kind !== "locks_in") return r;
      const P = Float64Array.from(r.P), n = P.length / 3, D = new Float64Array(n * 3), A = new Float64Array(n), hits = []; let moved = false;
      for (const { P: M, Nn, m0 } of mids) {
        const m = M.length / 3;
        for (let i = 0; i < n; i++) {
          let bi = 0, bd = Infinity; for (let j = 0; j < m; j++) { const dd = (P[i * 3] - M[j * 3]) ** 2 + (P[i * 3 + 1] - M[j * 3 + 1]) ** 2 + (P[i * 3 + 2] - M[j * 3 + 2]) ** 2; if (dd < bd) { bd = dd; bi = j; } }
          const b = [M[bi * 3], M[bi * 3 + 1], M[bi * 3 + 2]], j0 = Math.max(0, bi - 1), j1 = Math.min(m - 1, bi + 1);
          const t = N.unit(sub3(M, j1, [M[j0 * 3], M[j0 * 3 + 1], M[j0 * 3 + 2]]), 1e-12), u0 = [Nn[bi * 3], Nn[bi * 3 + 1], Nn[bi * 3 + 2]]; // out: away from the skin under the braid
          const ut = N.dot(u0, t), u = N.unit([u0[0] - ut * t[0], u0[1] - ut * t[1], u0[2] - ut * t[2]], 1e-12), e = N.unit(N.cross(t, u), 1e-12);
          const v = sub3(P, i, b), along = N.dot(v, t), out = N.dot(v, u), lat = N.dot(v, e), reach = (BRAID_R * s + 1.2 * (r.w[i] || 0)) * (bi < m0 ? 1 : Math.sqrt(1 - (bi - m0 + 1) / (m - m0 + 1))) + BRAID_CLEAR * s; // past the braid's end the lane narrows as the tip does
          if ((bi === 0 && along < 0) || (bi === m - 1 && along > 0)) continue; // beyond the braid's ends
          if (out < -BRAID_R * s || Math.abs(lat) >= reach) continue;           // under the braid already, or clear of it
          hits.push([i, lat, reach, e, bi >= m0]); moved = true;
        }
      }
      if (!moved) return r;
      // past the braid's end (its tie and tip) only a lock already parted round the braid is held apart, on the same side:
      // the part carries on down over the tip, and no other lock is moved there
      const main = hits.filter(h => !h[4]); if (!main.length) return r;
      // the whole lock goes to one side of the braid (the side most of it is on), so it never zigzags across
      const side = Math.sign(main.reduce((t, h) => t + h[1], 0)) || 1;
      for (const [i, lat, reach, e] of hits) { const push = side * reach - lat; if (Math.abs(push) > A[i]) { A[i] = Math.abs(push); for (let q = 0; q < 3; q++) D[i * 3 + q] = e[q] * Math.sign(push); } }
      // the part eases in and out along the lock (over 10 points each way), so the lock bends round the braid, not kinks
      const W = 10, A2 = new Float64Array(n), D2 = new Float64Array(n * 3);
      for (let i = 0; i < n; i++) for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) {
        const a = A[j] * (1 - Math.abs(i - j) / (W + 1)) ** 2 * (3 - 2 * (1 - Math.abs(i - j) / (W + 1)) ** 1);
        if (a > A2[i]) { A2[i] = a; for (let q = 0; q < 3; q++) D2[i * 3 + q] = D[j * 3 + q]; }
      }
      for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) P[i * 3 + q] += D2[i * 3 + q] * A2[i];
      return Object.assign({}, r, { P });
    };
    let out = rec; for (let pass = 0; pass < 3; pass++) out = out.map(part); // a moved point can meet another stretch of the braid
    return out;
  }
  function buildCards(X, rec, rng) {
    const H = X.H, s = X.s, G = X.game, st = X.st, out = { V: [], F: [], uv: [], T: [], C: [], N: [], G: [], R: [] }, solid = [], counts = {}, info = { pieces: [], capV: [], bunCores: [], bunAxes: [], bunRim: [], tips: [], tailAxes: [], tailRoot: [] };
    let n = 0; const cnt = k => { counts[k] = (counts[k] || 0) + 1; const p = info.pieces[info.pieces.length - 1]; if (p && p[2] === null) p[2] = k; };
    const put = (c, shade, Nn, g) => {
      const m = c.V.length / 3; out.G.push(new Int32Array(m).fill(GROUPS.indexOf(BRK === "nogroups" ? "crown" : g || "crown"))); out.R.push(new Int32Array(m).fill(src));
      info.pieces.push([n, m, null]); out.V.push(c.V); out.F.push(c.F.map(x => x + n)); out.uv.push(c.uv); out.T.push(c.T); out.C.push(fillN(m * 3, shade)); out.N.push(Nn || fromCentre(H, c.V, 1e-12)); n += m;
    };
    const shadeOf = base => base * (1 + 0.08 * rng.standardNormal());
    if (G.braid_over && BRK !== "braidunder") rec = braidOver(X, rec);
    // which path each piece was made from (src: its place in rec, -1 for none), for the rig (hair/rig.js); geometry unchanged
    let src = -1; solid.push = function (x) { x.src = src; return Array.prototype.push.call(this, x); }; info.rec = rec;
    for (const r of rec) {
      src = rec.indexOf(r);
      let { kind, P, w, lift } = r;
      if (kind === "beard_shell") { // the beard's root layer: solid, in hair colour, bound with the face
        if (BRK !== "nobeardshell") { solid.push([r.P, r.F, fillN(r.P.length, G.beard_shade), "beard"]); cnt("beard_shell"); }
        info.beardShell = r; if (G.beard_top_n && BRK !== "nobeardtop") BD.topCards(X, r.P, r.F, rng, put, cnt, card, faceOut);
        continue;
      }
      if (kind === "beard_core_tube") { // the hidden mass under the chin: a lighter tube (8 sides, 16 rings)
        const Q = N.resample(P, 16); if (!Q) continue;
        const [V, F] = HD.tube(Q, Float64Array.from({ length: 48 }, (_, i) => (i % 3 === 0 ? 1.0 : 0)), stretchTo(w, 16), stretchTo(lift, 16), 8, false);
        solid.push([V, F, fillN(V.length, 0.7), "beard"]); cnt("beard_core"); continue;
      }
      if (kind === "beard_wisp") { // a natural beard's edge wisps: thin, lying on the skin, not widened like the locks
        const Q = N.resample(P, 4); if (!Q) continue;
        const cd = card(Q, H.skinNormals(Q), stretchTo(w, 4).map(x => x * 1.3), 3, 0.15, rng.integers(0, 3));
        let Nl = smoothNormals(H, cd.V); cd.F = faceOut(cd.V, cd.F, Nl); put(cd, shadeOf(0.9), Nl, "beard"); cnt("beard_wisp"); continue;
      }
      if (kind === "beard") { // beard locks: fewer, wider cards, full from the root, over the root layer and lit from outside
        const sg = G.beard_seg, Q = N.resample(P, sg + 1); if (!Q) continue;
        const t = linspace(0, 1, sg + 1), w0 = stretchTo(w, sg + 1), wmax = Math.max(...w0), ww = BRK === "beardroots" ? w0 : w0.map((x, i) => Math.max(x, G.beard_root_w * wmax * (1 - t[i])));
        const cd = card(Q, H.skinNormals(Q), ww.map(x => x * G.beard_widen + 0.0004 * s), sg, 0.25, rng.integers(0, 3));
        if (BRK !== "beardburied") { const chz = H.v[X.LM.points.chin * 3 + 2]; cd.V = H.pushOut(cd.V, Float64Array.from({ length: cd.V.length / 3 }, (_, i) => (0.008 * clip(BD.margin(H, N.row(cd.V, i), X.beardAdj) / (0.013 * s), 0, 1) * (cd.V[i * 3 + 2] > chz - 0.03 * s ? 1 : 0) + 0.0012) * s)); }
        let Nl = null; if (BRK !== "beardnormals") { Nl = smoothNormals(H, cd.V); cd.F = faceOut(cd.V, cd.F, Nl); }
        put(cd, shadeOf(0.95), Nl, "beard"); cnt("beard"); continue;
      }
      if (kind === "bun_coil_tube") continue; // the coil is not in the game hair: the bun is a core with cards wound round it
      if (kind === "bun_core") { // the bun's solid core, darker, under its wound strand cards
        const base = N.row(P, 0), ax = N.row(P, 1), Rr = w[0], c = add(base, mul(ax, 0.55 * Rr)), e1 = N.unit(N.cross(ax, [0, 0, 1.0])), e2 = N.cross(ax, e1);
        const th = linspace(0, 2 * Math.PI, 13), ph = linspace(-0.5 * Math.PI, 0.5 * Math.PI, 8), V = new Float64Array(13 * 8 * 3);
        for (let i = 0; i < 13; i++) for (let j = 0; j < 8; j++) for (let k = 0; k < 3; k++) V[(i * 8 + j) * 3 + k] = c[k] + G.bun_core_r * Rr * (Math.cos(ph[j]) * (Math.cos(th[i]) * e1[k] + Math.sin(th[i]) * e2[k]) + Math.sin(ph[j]) * ax[k] * 0.8);
        const F = []; for (const off of [0, 1]) for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) { const a = i * 8 + j; if (off === 0) F.push(a, a + 8, a + 1); else F.push(a + 1, a + 8, a + 9); }
        solid.push([V, faceOut(V, F, fromPoint(c, V)), fillN(V.length, G.bun_shade), "crown"]); info.bunCores.push([c, Rr]); info.bunAxes.push(ax); cnt("bun_core");
        if (G.bun_cross && BRK !== "bunbead") { // crossed strand cards arcing over the core's top, each its own tilt and lift
          const Rc = G.bun_core_r * Rr, nb = G.bun_cross;
          for (let k = 0; k < nb; k++) {
            const a0 = Math.PI * k / nb + rng.uniform(-0.2, 0.2), off = rng.uniform(-0.25, 0.25), lat0 = rng.uniform(-30, -10) * RAD, lat1 = Math.PI - rng.uniform(-30, -10) * RAD;
            const sg = 10, th_ = linspace(lat0, lat1, sg + 1), d1 = add(mul(e1, Math.cos(a0)), mul(e2, Math.sin(a0))), d2 = N.cross(ax, d1), hug = rng.uniform(0.06, 0.16), tq = linspace(0, 1, sg + 1), Q = new Float64Array((sg + 1) * 3);
            const sl = linspace(0, Math.PI, sg + 1);
            for (let i = 0; i <= sg; i++) {
              const dd = N.unit(add(add(mul(d1, Math.cos(th_[i])), mul(ax, Math.sin(th_[i]))), mul(d2, off))), da = N.dot(dd, ax), rr = sub(dd, mul(ax, da));
              const f = 1 / Math.sqrt((rr[0] ** 2 + rr[1] ** 2 + rr[2] ** 2) / Rc ** 2 + da ** 2 / (0.8 * Rc) ** 2), lf = 1 + G.bun_hug + hug + 0.10 * Math.sin(sl[i]);
              for (let q = 0; q < 3; q++) Q[i * 3 + q] = c[q] + dd[q] * (f * lf);
            }
            const ww = Rc * rng.uniform(0.32, 0.46), wv = Float64Array.from(tq, x => ww * (0.75 + 0.25 * Math.sin(Math.PI * x)) + 0.0004 * s);
            const cd = card(Q, fromPoint(c, Q), wv, sg, 0.15, rng.integers(0, 3)), Nb = fromPoint(c, cd.V); cd.F = faceOut(cd.V, cd.F, Nb);
            put(cd, shadeOf(0.95), Nb, "crown"); cnt("bun_cross");
          }
        }
        continue;
      }
      if (kind === "bun") { // a ribbon wound round the bun: a strand card on the bun, lit from its centre
        const k = counts.bun_seen || 0; counts.bun_seen = k + 1; if (k % G.bun_every) continue;
        const [c, Rr] = info.bunCores[info.bunCores.length - 1], sg = G.bun_seg, Q = N.resample(P, sg + 1); if (!Q) continue;
        const ww = stretchTo(w, sg + 1).map(x => x * G.bun_widen + 0.0004 * s), cd = card(Q, fromPoint(c, Q), ww, sg, 0.1, rng.integers(0, 3));
        const Rc = G.bun_core_r * Rr, ax = info.bunAxes[info.bunAxes.length - 1], m = cd.V.length / 3, rim = new Float64Array(m);
        for (let i = 0; i < m; i++) {
          let d = sub(N.row(cd.V, i), c), a = N.dot(d, ax), rr = N.norm(sub(d, mul(ax, a)));
          if (G.bun_hug && BRK !== "bunrim") { const f = (1 + G.bun_hug) / Math.sqrt((rr / Rc) ** 2 + (a / (0.8 * Rc)) ** 2 + 1e-12); d = mul(d, f); cd.V.set(add(c, d), i * 3); d = sub(N.row(cd.V, i), c); a = N.dot(d, ax); rr = N.norm(sub(d, mul(ax, a))); }
          rim[i] = Math.sqrt((rr / Rc) ** 2 + (a / (0.8 * Rc)) ** 2);
        }
        info.bunRim.push(rim); const Nl = fromPoint(c, cd.V); cd.F = faceOut(cd.V, cd.F, Nl); put(cd, shadeOf(0.95), Nl, "crown"); cnt("bun"); continue;
      }
      if (kind === "tail_tube" && P.length > 6) { // a tail's core: a darker solid tube under its strand cards
        const lastCore = info.bunCores[info.bunCores.length - 1];
        if (G.tail_tuck && lastCore && BRK !== "tailclip") { // the tail starts inside the bun's back-underside, so its top does not clip the bun
          const [cb, Rb] = lastCore, axb = info.bunAxes[info.bunAxes.length - 1], Rcb = G.bun_core_r * Rb;
          let bk = sub(N.row(P, 0), cb); bk = sub(bk, mul(axb, N.dot(bk, axb))); bk = N.unit(bk, 1e-12);
          const Pin = sub(add(cb, mul(bk, 0.35 * Rcb)), mul(axb, 0.25 * Rcb)); P = Float64Array.from(P); P.set(Pin, 0); w = Float64Array.from(w); w[0] *= 0.8; lift = Float64Array.from(lift); lift[0] *= 0.8;
          info.tailRoot.push([cb, Rcb, axb]);
        }
        const nq = G.tail_seg * 2 + 1, Q = N.resample(P, nq); if (!Q) continue;
        const ww = stretchTo(w, nq), hh = stretchTo(lift, nq), [V, F] = HD.tube(Q, Q.map((x, i) => x - H.C[i % 3]), ww, hh, 8, true), grp = sideGroup(H, N.row(Q, 0));
        solid.push([V, F, fillN(V.length, G.tail_shade), grp]); info.tailAxes.push(Q); cnt("tail_core");
        if (G.tail_clumps && BRK !== "tailcord") { // 2-3 wide clump cards over the core, fanned a little: natural width, not one cord
          const Tq = N.normRows(N.gradient(Q)), tq = linspace(0, 1, nq), Ob = new Float64Array(nq * 3);
          for (let i = 0; i < nq; i++) { const o = sub(N.row(Q, i), H.C), tt = N.row(Tq, i), d = N.dot(o, tt); Ob.set(N.unit(sub(o, mul(tt, d))), i * 3); }
          const Sd = N.crossRows(Tq, Ob);
          for (let j = 0; j < G.tail_clumps; j++) {
            const side = (j - (G.tail_clumps - 1) / 2) * rng.uniform(0.8, 1.1), Lc = rng.uniform(0.8, 1.0), m = Math.max(5, Math.floor(nq * Lc)), f = rng.uniform(1.1, 1.4), Qc = new Float64Array(m * 3), wc = new Float64Array(m);
            for (let i = 0; i < m; i++) { const sp = side * ww[i] * (0.4 + 0.9 * tq[i]), up = hh[i] * 1.05 + 0.0008 * s; for (let q = 0; q < 3; q++) Qc[i * 3 + q] = Q[i * 3 + q] + Sd[i * 3 + q] * sp + Ob[i * 3 + q] * up; wc[i] = ww[i] * f * (0.8 + 0.6 * Math.sin(Math.PI * Math.min(tq[i] * 1.6, 1) * 0.5)) + 0.0004 * s; }
            const cd = card(Qc, Ob.slice(0, m * 3), wc, m - 1, 0.3, rng.integers(0, 3)), Nc = repeat3(Ob.slice(0, m * 3)); cd.F = faceOut(cd.V, cd.F, Nc);
            put(cd, shadeOf(0.95), Nc, grp); cnt("tail_clump");
          }
        }
        continue;
      }
      if (kind === "tail") { // a ribbon of the tail: a strand card round the core, lit outward from the tail's axis
        const k = counts.tail_seen || 0; counts.tail_seen = k + 1; if (k % G.tail_every || !info.tailAxes.length) continue;
        const Ax = info.tailAxes[info.tailAxes.length - 1], sg = G.tail_seg, Q = N.resample(P, sg + 1); if (!Q) continue;
        const outOf = Xp => { const m = Xp.length / 3, o = new Float64Array(m * 3); for (let i = 0; i < m; i++) { let bi = 0, bd = Infinity; for (let j = 0; j < Ax.length / 3; j++) { const d = norm3(Xp[i * 3] - Ax[j * 3], Xp[i * 3 + 1] - Ax[j * 3 + 1], Xp[i * 3 + 2] - Ax[j * 3 + 2]); if (d < bd) { bd = d; bi = j; } } const v = sub(N.row(Xp, i), N.row(Ax, bi)); o.set(N.unit(v, 1e-12), i * 3); } return o; };
        const ww = stretchTo(w, sg + 1).map(x => x * G.tail_widen + 0.0004 * s), cd = card(Q, outOf(Q), ww, sg, 0.1, rng.integers(0, 3)), Nl = outOf(cd.V);
        cd.F = faceOut(cd.V, cd.F, Nl); put(cd, shadeOf(0.95), Nl, sideGroup(H, N.row(Q, 0))); cnt("tail"); continue;
      }
      if (kind.endsWith("_tube")) { // a braid's plaits and the ties: solid tubes in hair colour
        const rope = kind === "rope_tube" && BRK !== "ropeheavy", nq = rope ? G.rope_n : P.length > 6 ? G.tube_n : G.tie_n, Q = N.resample(P, nq); if (!Q) continue;
        // a rope lock is light (10 rings of 5 sides) so a head carries many of them;
        // a thin tube (a small braid's strand) is drawn with 4 sides, not 6: it reads the same at its size and
        // leaves room in the budget for many of them
        const ww = stretchTo(w, nq), thin = (G.braid_join && BRK !== "braidglued" ? medianOf(w) : Math.max(...w)) < 0.0032 * s && BRK !== "thinsix", [V, F] = HD.tube(Q, Q.map((x, i) => x - H.C[i % 3]), ww.map(x => x * 1.1), ww.map(x => x * 0.85), rope ? 5 : thin ? 4 : 6, false);
        if ((G.braid_join && BRK !== "braidglued" ? medianOf(w) : Math.max(...w)) < 0.0032 * s && !rope) (info.thinSides = info.thinSides || []).push(Math.round(V.length / 3 / nq)); // sides of each thin tube, for its check
        // joined braids are shaded as the hair is (its cards' strands average 0.76 of the colour), so the braid reads as the
        // same hair as the top, not a lighter rope laid on it
        solid.push([V, F, fillN(V.length, kind === "braid_tube" && G.braid_join && BRK !== "braidglued" ? 0.72 : 0.95), "front"]); cnt(kind === "rope_tube" ? "rope" : "braid_tube");
        if (P.length === 6 && G.braid_tip && BRK !== "blocktip" && P[5] < H.C[2] - 0.03 * s) { // the tie at a braid's end: loose hair below it tapers to a point
          // the tip hangs: never more than 40 degrees off straight down, whatever way the braid's last stretch ran
          let Te = N.unit(sub(N.row(P, 1), N.row(P, 0)), 1e-12);
          if (-Te[2] < Math.cos(40 * Math.PI / 180) && BRK !== "nogravity") { const h = Math.hypot(Te[0], Te[1]) || 1, k = Math.sin(40 * Math.PI / 180) / h; Te = [Te[0] * k, Te[1] * k, -Math.cos(40 * Math.PI / 180)]; }
          const tq = linspace(0, 1, 8), Qt = new Float64Array(24), wmax = Math.max(...w);
          for (let i = 0; i < 8; i++) for (let q = 0; q < 3; q++) Qt[i * 3 + q] = P[3 + q] + Te[q] * (tq[i] * G.braid_tip * s);
          const wt = Float64Array.from(tq, x => wmax * 0.8 * (1 - x) ** 0.5 + 0.0001 * s), [Vt, Ft] = HD.tube(Qt, Qt.map((x, i) => x - H.C[i % 3]), wt, wt.map(x => x * 0.85), 6, false);
          solid.push([Vt, Ft, fillN(Vt.length, 0.95), "front"]); info.tips.push([wt[0], wt[7]]); (info.tipDirs = info.tipDirs || []).push(Te); cnt("braid_tip");
        }
        continue;
      }
      if (kind === "braid" && BRK !== "flatbraid") continue; // braids are solid: flat braid cards lost their profile
      if (P.length < 9) continue;
      const seg = { cap: G.cap_seg, braid: 14, locks: 12, locks_in: 10 }[kind] || 6;
      if (kind === "locks" || kind === "locks_in") { // clumps thin to points over the card's end: run the card a little past the path's end
        const m = P.length / 3, tg = N.unit(sub(N.row(P, m - 1), N.row(P, m - 4)), 1e-12), seg_ = new Float64Array(m - 1);
        for (let i = 1; i < m; i++) seg_[i - 1] = norm3(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]);
        const L = HD.psum(seg_, 0, m - 1); P = N.concat([P, Float64Array.from(add(N.row(P, m - 1), mul(tg, 0.12 * L)))]); w = N.concat([w, [w[m - 1]]]); lift = N.concat([lift, [lift[m - 1]]]);
      }
      if (kind === "cap" && G.cap_root_back && BRK !== "partgap") { // hair swept to two buns: each card starts a little across the part
        const tg = N.unit(sub(N.row(P, 1), N.row(P, 0)), 1e-12), p0 = sub(N.row(P, 0), mul(tg, G.cap_root_back * s));
        if (H.margin(p0, X.kind, X.adj) > 3.0) { P = N.concat([Float64Array.from(p0), P]); w = N.concat([[w[0]], w]); lift = N.concat([[lift[0]], lift]); }
      }
      let Q = N.resample(P, seg + 1); if (!Q) continue;
      const ww = stretchTo(w, seg + 1), t = linspace(0, 1, seg + 1); let Nn = fromCentre(H, Q), wc, variant, fold;
      if (kind === "cap") { // short cards lying on the solid top
        const lf = shellLift(X, Q, H.margins(Q, X.kind, X.adj)), S = H.onSkinAll(Nn, 0.0); Q = S.map((x, i) => x + Nn[i] * (lf[Math.floor(i / 3)] + 0.0012 * s));
        wc = Float64Array.from(ww, (x, i) => Math.max(x * G.cap_widen, 0.003 * s) * (G.cap_root_w + (1 - G.cap_root_w) * clip(t[i] * 4, 0, 1))); variant = 3; fold = 0.05;
      } else if (kind === "braid") { wc = ww.map(x => x * 2.0); variant = 3; fold = 0.5; }
      else { wc = Float64Array.from(ww, (x, i) => Math.max(x * 1.15, 0.002 * s) * (0.55 + 0.45 * clip(t[i] * 5, 0, 1))); variant = rng.integers(0, 3); fold = 0.3; }
      const m0 = Q.length / 3, frontAz = Math.atan2(Math.abs(Q[1] - H.C[1]), Q[0] - H.C[0]) * DEG;
      const front = kind === "locks" && frontAz < 80 && Q[(m0 - 1) * 3] > H.C[0] - 0.02 * s;
      if (front && BRK !== "flatfront") { // front locks: solid tapered tubes whose lower half lies on the chest
        let Qf = N.resample(P, 14); const tq = linspace(0, 1, 14), V = H.v;
        for (let i = 0; i < 14; i++) {
          const low = clip((H.C[2] - 0.12 * s - Qf[i * 3 + 2]) / (0.06 * s), 0, 1); Qf[i * 3 + 1] = H.C[1] + (Qf[i * 3 + 1] - H.C[1]) * (1 - 0.3 * low);
          const b = H.nearestBody(Qf[i * 3], Qf[i * 3 + 1], Qf[i * 3 + 2]), hq = (Qf[i * 3] - V[b * 3]) * H.n[b * 3] + (Qf[i * 3 + 1] - V[b * 3 + 1]) * H.n[b * 3 + 1] + (Qf[i * 3 + 2] - V[b * 3 + 2]) * H.n[b * 3 + 2];
          const d = low * Math.max(hq - 0.006 * s, 0); for (let q = 0; q < 3; q++) Qf[i * 3 + q] -= H.n[b * 3 + q] * d;
        }
        Qf = N.smoothPath(H.pushOut(Qf, 0.004 * s), 3);
        const wf = Float64Array.from(N.interpAll(tq, linspace(0, 1, ww.length), ww), (x, i) => x * 0.75 * (0.4 + 0.6 * clip(tq[i] * 6, 0, 1)) * (1 - tq[i]) ** 0.6 + 0.0006 * s);
        const [Vt, Ft] = HD.tube(Qf, Qf.map((x, i) => x - H.C[i % 3]), wf, wf.map(x => x * 0.7), 5, false); solid.push([Vt, Ft, fillN(Vt.length, 1.0), "front"]); cnt("front_tube");
        Q = N.resample(Qf, seg + 1); Nn = fromCentre(H, Q); wc = wc.map(x => x * 0.9);
      }
      const az0 = Math.atan2(Math.abs(Q[1] - H.C[1]), Q[0] - H.C[0]) * DEG, mq = Q.length / 3;
      if ((kind === "locks" || kind === "locks_in") && !front && Q[(mq - 1) * 3] < H.C[0] && BRK !== "nofan") { // below the jaw the back and side hair fans out, off the neck
        const sy = Math.sign(Q[1] - H.C[1]); Q = Float64Array.from(Q);
        for (let i = 0; i < mq; i++) { const d = smooth(clip((H.C[2] - 0.03 * s - Q[i * 3 + 2]) / (0.09 * s), 0, 1)); Q[i * 3 + 1] = H.C[1] + (Q[i * 3 + 1] - H.C[1]) * (1 + G.fan * d) + sy * 0.004 * s * d; Q[i * 3] = Q[i * 3] - 0.006 * s * d * (az0 > 100 ? 1 : 0); }
        Q = H.pushOut(Q, 0.004 * s);
      }
      const cd = card(Q, Nn, wc, seg, fold, variant);
      if (kind === "cap" && G.cap_hug && BRK !== "capfloat") { // every point of a top card laid within reach of the solid top (no blades at the temples)
        const Dv = fromCentre(H, cd.V), top = H.onSkinAll(Dv, 0.0), lf = shellLift(X, cd.V, H.margins(cd.V, X.kind, X.adj));
        for (let i = 0; i < cd.V.length / 3; i++) {
          const tp = [0, 1, 2].map(k => top[i * 3 + k] + Dv[i * 3 + k] * lf[i]), ho = (cd.V[i * 3] - tp[0]) * Dv[i * 3] + (cd.V[i * 3 + 1] - tp[1]) * Dv[i * 3 + 1] + (cd.V[i * 3 + 2] - tp[2]) * Dv[i * 3 + 2];
          const lim = (G.cap_hug * G.cap_side_k + (G.cap_top_max - G.cap_hug * G.cap_side_k) * (1 - clip((Math.abs(Dv[i * 3 + 1]) - 0.3) / 0.25, 0, 1))) * s, h = Math.min(ho, lim);
          for (let k = 0; k < 3; k++) cd.V[i * 3 + k] = tp[k] + Dv[i * 3 + k] * h;
        }
      }
      if (kind === "cap") info.capV.push(cd.V);
      if (kind === "locks" || kind === "locks_in" || kind === "braid") cd.V = H.pushOut(cd.V, 0.002 * s);
      if (kind === "locks" && !front && az0 >= 60 && az0 <= CROSS_AZ && Q[(mq - 1) * 3] < H.C[0] && BRK !== "nocross") { // side locks seen edge-on from the front: a second card across the first
        const Tq = N.normRows(N.gradient(Q), 1e-12), N2 = N.normRows(N.crossRows(Tq, Nn), 1e-12), Q2 = N.resample(Q, 9), N9 = new Float64Array(27), t9 = linspace(0, 1, 9), tm = linspace(0, 1, mq);
        for (let k = 0; k < 3; k++) { const f = Float64Array.from({ length: mq }, (_, i) => N2[i * 3 + k]), g = N.interpAll(t9, tm, f); for (let i = 0; i < 9; i++) N9[i * 3 + k] = g[i]; }
        const c2 = card(Q2, N9, N.interpAll(t9, t, wc).map(x => x * 0.85), 8, 0.2, rng.integers(0, 3)); c2.V = H.pushOut(c2.V, 0.002 * s);
        put(c2, shadeOf(0.9), smoothNormals(H, c2.V), sideGroup(H, N.row(P, 0))); cnt("cross");
      }
      if (kind === "locks_in" && BRK !== "nocore") { // the under layer is the solid core behind the curtain: opaque, dark, wider
        const keep = seg + 1, wk = Float64Array.from(wc, (x, i) => x * G.core_w * (1 - 0.45 * t[i] ** 1.5)), cc = card(Q.slice(0, keep * 3), Nn.slice(0, keep * 3), wk, keep - 1, 0.2, 0);
        const Vc = H.pushOut(cc.V, 0.0015 * s); let below = 0; for (let i = 0; i < mq; i++) if (Q[i * 3 + 2] < H.C[2]) below++;
        if (below / mq > 0.5) { solid.push([Vc, cc.F, fillN(Vc.length, 0.5), sideGroup(H, N.row(P, 0))]); cnt("core"); }
        continue;
      }
      const shade = shadeOf({ cap: 0.95, braid: 1.0, locks: 1.0 }[kind] || 1.0);
      put(cd, shade, kind === "locks" && BRK !== "cardnormals" ? smoothNormals(H, cd.V) : null, kind === "cap" ? "crown" : front || kind === "braid" ? "front" : sideGroup(H, N.row(P, 0))); cnt(kind);
    }
    src = -1; if (BRK !== "noring") ringCards(X, rng, put, cnt);
    const cards = { V: N.concat(out.V), F: Int32Array.from(N.concat(out.F)), uv: N.concat(out.uv), T: N.concat(out.T), C: N.concat(out.C), N: N.concat(out.N), G: Int32Array.from(N.concat(out.G)), R: Int32Array.from(N.concat(out.R)) };
    let sol = null;
    if (solid.length) { let m = 0; const sv = [], sf = [], sc = [], sg = [], sr = []; for (const x of solid) { const [V, F, C, g] = x; sr.push(new Int32Array(V.length / 3).fill(x.src === undefined ? -1 : x.src)); sv.push(V); sf.push(Int32Array.from(F, x => x + m)); sc.push(C); sg.push(new Int32Array(V.length / 3).fill(GROUPS.indexOf(BRK === "nogroups" ? "crown" : g))); m += V.length / 3; } sol = { V: N.concat(sv), F: Int32Array.from(N.concat(sf)), C: N.concat(sc), G: Int32Array.from(N.concat(sg)), R: Int32Array.from(N.concat(sr)) }; }
    return { cards, counts, sol, info };
  }
  // a ring of short feathered cards along the hairline, lying on the skin: the edge is soft hair, not a cap's edge
  function ringCards(X, rng, put, cnt) {
    const H = X.H, s = X.s, n = 110, kind = X.kind, az = linspace(-100, 100, n), ja = rng.uniform(-1.0, 1.0, n), je = rng.uniform(0.5, 2.0, n), U = [];
    for (let i = 0; i < n; i++) { const a = (az[i] + ja[i]) * RAD, e = (HD.hairlineThr(Math.abs(az[i] + ja[i]), kind, X.adj) + je[i]) * RAD, u = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)]; if (H.ukd.nearest(u[0], u[1], u[2])[0] < 0.10) U.push(u); }
    const cr = N.row(H.v, X.LM.points.crown);
    for (const u of U) {
      const p = H.onSkin(u, 0.0), nn0 = N.unit(sub(p, H.C)), cp = sub(cr, p), d = N.unit(sub(cp, mul(nn0, N.dot(cp, nn0))), 1e-12), L = rng.uniform(0.02, 0.035) * s, pts = [p];
      for (let k = 0; k < 3; k++) { const q = add(pts[k], mul(d, L / 3)); pts.push(H.onSkin(N.unit(sub(q, H.C)), 0.0)); }
      let Q = N.fromRows(pts); const Nn = fromCentre(H, Q); Q = Q.map((x, i) => x - d[i % 3] * 0.002 * s);
      const lf = shellLift(X, Q, H.margins(Q, kind, X.adj)), feather = [0.0003, 0.0009, 0.0012, 0.0014];
      Q = Q.map((x, i) => x + Nn[i] * (Math.max(lf[Math.floor(i / 3)], 0) + feather[Math.floor(i / 3)] * s));
      const cd = card(Q, Nn, fillN(4, rng.uniform(0.009, 0.014) * s), 3, 0.0, 3);
      for (let i = 1; i < cd.uv.length; i += 2) cd.uv[i] = 1 - cd.uv[i] * 0.6; // the feathered end (strand tips) at the skin
      cd.T = cd.T.map(x => -x); put(cd, 0.9, null, "crown"); cnt("ring");
    }
  }

  // ---------- the strand picture: four variants side by side (the alpha cuts the card's outline) ----------
  function strandAtlas(seed, W, Hh) {
    seed = seed === undefined ? 3 : seed; W = W || 256; Hh = Hh || 1024; const rng = R.defaultRng(seed), A = new Float32Array(Hh * W * VARIANTS), Gr = new Float32Array(Hh * W * VARIANTS), WW = W * VARIANTS;
    for (let k = 0; k < VARIANTS; k++) {
      const a = new Float64Array(Hh * W);
      if (k < 3 && BRK !== "strands") { // 3-5 thick clumps filling most of the card, each tapering to its own tip
        const nc = rng.integers(3, 6); let xs = Array.from(rng.uniform(0.18, 0.82, nc)).sort((p, q) => p - q);
        const lo = xs[0], ptp = xs[xs.length - 1] - lo; if (nc > 1) xs = xs.map(x => 0.15 + (x - lo) / (ptp + 1e-9) * 0.7);
        for (const xc of xs) {
          const hw = rng.uniform(0.12, 0.17), v1 = rng.uniform(0.8, 1.0), bend = rng.uniform(-0.04, 0.04);
          for (let r = 0; r < Hh; r++) {
            const v = r / Hh; if (!(v < v1)) continue; const taper = clip((v1 - v) / v1, 0, 1) ** 0.55, cx = xc + bend * v ** 2, fade = clip(v / 0.12, 0, 1) ** 0.7;
            for (let c = 0; c < W; c++) { const edge = hw * taper - Math.abs(c / W - cx), val = clip(edge * W / 2.5 + 0.5, 0, 1) * fade; if (val > a[r * W + c]) a[r * W + c] = val; }
          }
        }
      } else { // dense short hair for the top and a feathered edge for the hairline ring
        for (let j = 0; j < (k === 3 ? 220 : 140); j++) {
          const x0 = rng.normal(0.5, 0.28), v0 = k === 3 ? rng.uniform(0, 0.3) ** 1.5 : rng.uniform(0, 0.05), v1 = rng.uniform(0.62, 1.0);
          if (!(x0 > 0.01 && x0 < 0.99)) continue;
          const th0 = rng.uniform(0.7, 1.8);
          for (let r = 0; r < Hh; r++) {
            const v = r / Hh; if (!(v >= v0 && v <= v1)) continue; const th = (th0 * (1 - clip((v - v0) / (v1 - v0), 0, 1)) ** 0.6 + 0.35) / W;
            for (let c = 0; c < W; c++) { const val = clip(th - Math.abs(c / W - x0), 0, 1 / W) * W; if (val > a[r * W + c]) a[r * W + c] = val; }
          }
        }
      }
      const f = rng.uniform(0.9, 1.4), p1 = rng.uniform(0, 6), p2 = rng.uniform(0, 6), nz = rng.standardNormal(W); // strand texture: fine light and dark streaks
      for (let r = 0; r < Hh; r++) for (let c = 0; c < W; c++) {
        const v = r / Hh, x = c / W, streak = 0.85 + 0.25 * Math.sin(x * W * f + p1 + 3 * Math.sin(v * 7 + p2));
        A[r * WW + k * W + c] = a[r * W + c]; Gr[r * WW + k * W + c] = clip(streak * (0.9 + 0.1 * nz[c]), 0.55, 1.2);
      }
    }
    // as the picture stores it: 8 bits a channel
    const rgba = new Uint8ClampedArray(Hh * WW * 4), alpha = new Float32Array(Hh * WW);
    for (let i = 0; i < Hh * WW; i++) { const g = Math.trunc(clip(Gr[i] * 255, 0, 255)), al = BRK === "solid" ? 255 : Math.trunc(clip(A[i] * 255, 0, 255)); rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g; rgba[i * 4 + 3] = al; alpha[i] = al / 255.0; }
    return { width: WW, height: Hh, rgba, alpha };
  }
  let ATLAS = null; const atlas = () => ATLAS || (ATLAS = strandAtlas());

  // ---------- measuring: what is covered, seen from a side (a flat raster of triangles) ----------
  function raster(V2, F, uv, alpha, grid, box, Fsel) {
    const [[u0, u1], [v0, v1]] = box, W = Math.floor((u1 - u0) / grid) + 1, Hh = Math.floor((v1 - v0) / grid) + 1, M = new Uint8Array(Hh * W), ah = alpha ? alpha.height : 1, aw = alpha ? alpha.width : 1;
    const list = Fsel || Array.from({ length: F.length / 3 }, (_, i) => i);
    for (const ti of list) {
      const a = [(V2[F[ti * 3] * 2] - u0) / grid, (V2[F[ti * 3] * 2 + 1] - v0) / grid], b = [(V2[F[ti * 3 + 1] * 2] - u0) / grid, (V2[F[ti * 3 + 1] * 2 + 1] - v0) / grid], c = [(V2[F[ti * 3 + 2] * 2] - u0) / grid, (V2[F[ti * 3 + 2] * 2 + 1] - v0) / grid];
      const lx = Math.floor(Math.min(a[0], b[0], c[0])), ly = Math.floor(Math.min(a[1], b[1], c[1])), hx = Math.ceil(Math.max(a[0], b[0], c[0])), hy = Math.ceil(Math.max(a[1], b[1], c[1]));
      if (!(hx >= 0 && lx < W && hy >= 0 && ly < Hh)) continue;
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-12) continue;
      for (let y = Math.max(ly, 0); y <= Math.min(hy, Hh - 1); y++) for (let x = Math.max(lx, 0); x <= Math.min(hx, W - 1); x++) {
        const l0 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, l1 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, l2 = 1 - l0 - l1;
        if (!(l0 >= -1e-6 && l1 >= -1e-6 && l2 >= -1e-6)) continue;
        if (alpha) {
          const i0 = F[ti * 3] * 2, i1 = F[ti * 3 + 1] * 2, i2 = F[ti * 3 + 2] * 2, uu = l0 * uv[i0] + l1 * uv[i1] + l2 * uv[i2], vv = l0 * uv[i0 + 1] + l1 * uv[i1 + 1] + l2 * uv[i2 + 1];
          if (alpha.alpha[clip(Math.trunc(vv * ah), 0, ah - 1) * aw + clip(Math.trunc(uu * aw), 0, aw - 1)] < 0.5) continue;
        }
        M[y * W + x] = 1;
      }
    }
    return { M, W, H: Hh };
  }
  const project = (V, i, j) => { const m = V.length / 3, o = new Float64Array(m * 2); for (let p = 0; p < m; p++) { o[p * 2] = V[p * 3 + i]; o[p * 2 + 1] = V[p * 3 + j]; } return o; };
  // share of the solid top covered by hair cards (their cut-out parts open), seen from above, each side and the back
  function topCover(X, cards, top) {
    const H = X.H, s = X.s, g = 0.0015 * s, cv = top.V, cf = top.F, out = {}, bg = GROUPS.indexOf("beard"), Fc = [];
    for (let t = 0; t < cards.F.length / 3; t++) if (cards.G[cards.F[t * 3]] !== bg) Fc.push(t);
    const nT = cf.length / 3, fn = new Float64Array(nT * 3);
    for (let t = 0; t < nT; t++) {
      const a = cf[t * 3] * 3, b = cf[t * 3 + 1] * 3, c = cf[t * 3 + 2] * 3, u = [cv[b] - cv[a], cv[b + 1] - cv[a + 1], cv[b + 2] - cv[a + 2]], w = [cv[c] - cv[a], cv[c + 1] - cv[a + 1], cv[c + 2] - cv[a + 2]], n = N.unit(N.cross(u, w), 1e-12);
      const m = [0, 1, 2].map(k => (cv[a + k] + cv[b + k] + cv[c + k]) / 3 - H.C[k]), sg = Math.sign(N.dot(m, n)); fn.set(mul(n, sg), t * 3);
    }
    for (const [name, ax, ij] of [["top", [0, 0, 1.0], [0, 1]], ["left", [0, 1.0, 0], [0, 2]], ["right", [0, -1.0, 0], [0, 2]], ["back", [-1.0, 0, 0], [1, 2]]]) {
      const fs = []; for (let t = 0; t < nT; t++) if (N.dot(N.row(fn, t), ax) > 0.5) fs.push(t);
      const Fv = Fc.filter(t => { const a = cards.F[t * 3] * 3, b = cards.F[t * 3 + 1] * 3, c = cards.F[t * 3 + 2] * 3, V = cards.V; return N.dot([0, 1, 2].map(k => (V[a + k] + V[b + k] + V[c + k]) / 3 - H.C[k]), ax) > 0.0; });
      if (!fs.length) continue;
      const P2 = project(cv, ij[0], ij[1]); let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      for (const t of fs) for (let q = 0; q < 3; q++) { const p = cf[t * 3 + q]; for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], P2[p * 2 + k]); hi[k] = Math.max(hi[k], P2[p * 2 + k]); } }
      const box = [[lo[0], hi[0]], [lo[1], hi[1]]], Rm = raster(P2, cf, null, null, g, box, fs), Cm = raster(project(cards.V, ij[0], ij[1]), cards.F, cards.uv, atlas(), g, box, Fv);
      let both = 0, all = 0; for (let i = 0; i < Rm.M.length; i++) { all += Rm.M[i]; both += Rm.M[i] & Cm.M[i]; }
      out[name] = Math.round(both / Math.max(all, 1) * 1000) / 1000;
    }
    return out;
  }
  // how far the short top cards at the temple sides stand off the solid top (99th percentile, mm)
  function templeHeight(X, capV) {
    const H = X.H, s = X.s, cvv = N.concat(capV), Dv = fromCentre(H, cvv), top = H.onSkinAll(Dv, 0.0), lf = shellLift(X, cvv, H.margins(cvv, X.kind, X.adj)), hh = [];
    for (let i = 0; i < cvv.length / 3; i++) { if (!(Math.abs(Dv[i * 3 + 1]) > 0.55)) continue; let d = 0; for (let k = 0; k < 3; k++) d += (cvv[i * 3 + k] - (top[i * 3 + k] + Dv[i * 3 + k] * lf[i])) * Dv[i * 3 + k]; hh.push(d / s * 1000); }
    return hh.length ? N.percentile(hh, 99) : 0.0;
  }
  // seen from the front, the space beside the head and neck (ear level to the shoulders, 2 mm to 2.5 cm outside the skin's
  // outline) filled with hair, the cut-out parts of the cards counted as open
  function frontFill(X, cards, sol, top, dist) {
    dist = dist || 0.9; const H = X.H, s = X.s, E = [H.C[0] + dist * s, H.C[1], H.C[2]], g = 0.001 * s, zt = H.C[2] - 0.02 * s, zb = H.C[2] - 0.125 * s, ym = 0.16 * s;
    const pr = V => { const m = V.length / 3, o = new Float64Array(m * 2); for (let i = 0; i < m; i++) { const k = (E[0] - H.C[0]) / Math.max(E[0] - V[i * 3], 1e-6); o[i * 2] = H.C[1] + (V[i * 3 + 1] - H.C[1]) * k; o[i * 2 + 1] = E[2] + (V[i * 3 + 2] - E[2]) * k; } return o; };
    const box = [[H.C[1] - ym, H.C[1] + ym], [zb, zt]], bodyF = [];
    for (let t = 0; t < H.tri.length; t += 3) if (H.body[H.tri[t]] && H.body[H.tri[t + 1]] && H.body[H.tri[t + 2]]) bodyF.push(H.tri[t], H.tri[t + 1], H.tri[t + 2]);
    const Bm = raster(pr(H.v), bodyF, null, null, g, box), W = Bm.W, Hh = Bm.H, neck = new Uint8Array(W * Hh), yy = Float64Array.from({ length: W }, (_, i) => H.C[1] - ym + i * g);
    for (let j = 0; j < Hh; j++) {
      const row = Bm.M.subarray(j * W, (j + 1) * W), mid = W >> 1; let L = mid, Rr = mid;
      while (L > 0 && row[L - 1]) L--; while (Rr < W - 1 && row[Rr + 1]) Rr++;
      const wide = BRK !== "fillshoulder" && (yy[Rr] - yy[L]) > NECK_MAX * s;
      for (let i = 0; i < W; i++) { const reg = ((yy[i] < yy[L] - 0.002 * s) && (yy[i] > yy[L] - 0.025 * s)) || ((yy[i] > yy[Rr] + 0.002 * s) && (yy[i] < yy[Rr] + 0.025 * s)); neck[j * W + i] = !wide && reg && !row[i] ? 1 : 0; }
    }
    const Mc = raster(pr(cards.V), cards.F, cards.uv, atlas(), g, box), sv = sol ? N.concat([top.V, sol.V]) : top.V, sf = sol ? Int32Array.from(N.concat([top.F, sol.F.map(x => x + top.V.length / 3)])) : top.F, Ms = raster(pr(sv), sf, null, null, g, box);
    let hair = 0, all = 0; for (let i = 0; i < neck.length; i++) { all += neck[i]; if (neck[i] && (Mc.M[i] || Ms.M[i])) hair++; }
    return hair / Math.max(all, 1);
  }
  function headTris(cards, sol, top) {
    const bg = GROUPS.indexOf("beard"); let tris = cards.F.length / 3 + top.F.length / 3 + (sol ? sol.F.length / 3 : 0), b = 0;
    for (let t = 0; t < cards.F.length; t += 3) if (cards.G[cards.F[t]] === bg) b++;
    if (sol) for (let t = 0; t < sol.F.length; t += 3) if (sol.G[sol.F[t]] === bg) b++;
    return [tris - b, b];
  }

  function context(H, st, game, LM) {
    const b = st.beard || {};
    return { H, s: H.scale, st, game, LM, kind: st.hairline.kind, adj: { front: +st.hairline.front, temples: +st.hairline.temples, sideburn: +st.hairline.sideburn, behind_ears: +st.hairline.behind_ears, nape: +st.hairline.nape },
      beardAdj: { cheek_curve: b.cheek_curve === undefined ? 0.75 : b.cheek_curve, line: b.line || "natural", lip_gap: b.lip_gap === undefined ? 0.0025 : b.lip_gap, moustache_droop: b.moustache_droop === undefined ? 0.010 : b.moustache_droop, shape: b.shape || "full", natural: !!game.beard_natural && BRK !== "beardstiff" } };
  }
  // ---------- a style on a head: build, measure and adjust within limits, rebuilding from the same seed ----------
  // In order: 1. the top seen from a side or the back under 94% covered gets the low band; 1b. temple cards standing
  // more than the hug height (+0.3 mm) off the top are held 10% closer; 3. loose hair beside the neck under 95% filled
  // from the front fans out a little more; 4. the triangle budget (12,000 for head hair): up to 8% over, tubes lose 2
  // sides at a time down to 20; more, top cards one segment shorter (6 to 4), then locks farther apart and fewer top
  // cards together, then a ring fewer on each rope (locks, down to 8), last tubes down to 16.
  function build(H, st, LM) {
    const fit = {}, log = [], SEC = {}; let tubesWork = true, last = null, res;
    for (let it = 0; it < 14; it++) {
      const game = gameOf(st, fit), X = context(H, st, game, LM);
      const rng = R.defaultRng([st.seed, 404]), rec = PA.buildPaths(H, st, game, LM), b = buildCards(X, rec, rng), top = crownShell(X, rng);
      res = { game, fit: Object.assign({}, fit), log, cards: b.cards, counts: b.counts, sol: b.sol, info: b.info, top, rec };
      const head = headTris(b.cards, b.sol, top)[0]; res.headTris = head;
      if (BRK === "nofit") break;
      // tubes count toward the budget only if the style has tubes the tube setting shapes (long braid, tail or front
      // tubes; ropes and short ties have their own): otherwise trying fewer tube points only wastes a build
      if (it === 0 && BRK !== "slowfit") tubesWork = rec.some(x => x.kind.endsWith("_tube") && x.kind !== "rope_tube" && x.P.length > 6);
      if (last && last[0] === "tube" && head === last[1]) tubesWork = false;
      last = null;
      if (game.cap_density > 0.30 && !game.cap_low_band && BRK !== "nolowfit") {
        const tc = topCover(X, b.cards, top), vals = Object.values(tc);
        if (vals.length && Math.min(...vals) < TOP_COVER_MIN) { fit.cap_low_band = LOW_BAND; log.push("top cover " + Math.round(Math.min(...vals) * 100) + "%: low band"); continue; }
      }
      if (game.cap_hug && game.cap_side_k > 0.5 && BRK !== "nosidefit" && b.info.capV.length) {
        const th = templeHeight(X, b.info.capV);
        if (th > game.cap_hug * 1000 + 0.3) { fit.cap_side_k = Math.round((game.cap_side_k - 0.1) * 100) / 100; log.push("temple cards " + th.toFixed(2) + " mm off: held " + fit.cap_side_k + " closer"); continue; }
      }
      if (st.beard.on && game.mous_sym && !game.mous_reach && BRK !== "nomousfit") {
        const gp = BD.mousGap(H, b.cards, GROUPS.indexOf("beard"));
        if (gp > 10.0) { fit.mous_reach = true; log.push("moustache middle " + Math.round(gp) + "% open: middle card to the lip"); continue; }
      }
      // the neck beside loose hair is filled only where the locks are long enough to hang there (length above 0);
      // short and pushed-back hair leaves the neck bare by design
      if (st.locks.on && (st.locks.length > 0 || BRK === "slowfit") && game.fan < 0.8 - 1e-9 && BRK !== "nofanfit") {
        const ff = frontFill(X, b.cards, b.sol, top);
        if (ff < 0.95) { fit.fan = Math.round((game.fan + 0.15) * 100) / 100; log.push("back fill " + (ff * 100).toFixed(1) + "%: fan " + fit.fan); continue; }
      }
      if (head > HEAD_BUDGET && BRK !== "nobudgetfit") {
        const over = head / HEAD_BUDGET, did = [];
        if (tubesWork && over <= 1.08 && game.tube_n > 20 && !("x" in SEC)) { fit.tube_n = game.tube_n - 2; last = ["tube", head]; did.push("tube_n"); }
        else if (game.cap_seg > 4 && !("x" in SEC)) { fit.cap_seg = Math.max(4, game.cap_seg - (over > 1.1 && BRK !== "slowfit" ? 2 : 1)); did.push("cap_seg"); } // far over: two steps at once
        else if (st.locks.on || game.cap_density > 0.30 + 1e-9) {
          let xn;
          if (!("x" in SEC)) { Object.assign(SEC, { x: 1.0, h: head, ls: game.lock_spacing, cd: game.cap_density }); xn = over; }
          else { const [x0, h0] = SEC.prev, x1 = SEC.x, h1 = head; xn = h1 !== h0 ? x1 + (HEAD_BUDGET * 0.985 - h1) * (x1 - x0) / (h1 - h0) : x1 * 1.05; xn = clip(xn, x1 * 1.01, x1 * 1.6); }
          SEC.prev = [SEC.x, head]; SEC.x = xn;
          if (st.locks.on) { fit.lock_spacing = Math.round(SEC.ls * xn ** 0.5 * 1e4) / 1e4; did.push("lock_spacing"); }
          if (SEC.cd > 0.30 + 1e-9) { fit.cap_density = Math.round(Math.max(0.30, SEC.cd / xn) * 1e4) / 1e4; did.push("cap_density"); }
        } else if (BRK !== "noropefit" && game.rope_n > 8 && rec.some(x => x.kind === "rope_tube")) { fit.rope_n = game.rope_n - 1; did.push("rope_n"); } // locks: one ring fewer on every rope, down to 8
        else if (tubesWork && game.tube_n > 16) { fit.tube_n = game.tube_n - 2; last = ["tube", head]; did.push("tube_n"); }
        // many braids: their short ties go to 10 rings (a tie is 1 cm long), then every tube down to 10 points
        else if (game.tie_n > 10 && BRK !== "notiefit") { fit.tie_n = 10; did.push("tie_n"); }
        else if ((tubesWork || BRK === "slowfit") && game.tube_n > 10 && BRK !== "notiefit") { fit.tube_n = game.tube_n - 2; did.push("tube_n"); }
        if (did.length) { log.push(head + " head triangles: " + did.map(k => k + " " + fit[k]).join(", ")); continue; }
      }
      break;
    }
    return res;
  }

  const api = { braidOver, withTip, BRAID_R, GROUPS, DEFAULTS, RULES, gameOf, context, build, buildCards, crownShell, card, strandAtlas, atlas, topCover, templeHeight, frontFill, headTris, HEAD_BUDGET };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberCards = api;
})(typeof window !== "undefined" ? window : null);
