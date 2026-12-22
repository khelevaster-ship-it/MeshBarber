// The hair's paths: where each clump of a style runs over and off the head, as the offline maker lays them down
// (hairstyle.build with its strand makers recording paths, cards.capture_paths). Each path is a list of points with a
// half width and a lift a point; the cards and solid pieces are made from them afterwards (cards.js).
// Every random number is drawn as the offline maker draws it, from the style's seeds, so a recipe always gives the
// same paths.
(function pathsSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const N = NODE ? require("./np.js") : root.MeshBarberNp;
  const HD = NODE ? require("./head.js") : root.MeshBarberHead;
  const R = NODE ? require("./rng.js") : root.MeshBarberRng;
  const BD = NODE ? require("./beard.js") : root.MeshBarberBeard;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const { DEG, RAD, norm3, clip, smooth, linspace } = N;
  const { hairlineThr, crownBody, azEl, knotDir, frames } = HD;
  const AREAS = ["fringe", "crown", "left_side", "right_side", "back", "nape"];

  // which named area a scalp direction belongs to (x front, y left, z up)
  function areaOf(u) {
    const [az, el] = azEl(u[0], u[1], u[2]);
    if (az < 45 && el < 62) return "fringe"; if (el >= 50) return "crown"; if (az > 135) return el < 15 ? "nape" : "back";
    return u[1] > 0 ? "left_side" : "right_side";
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const sgn = x => (x > 0 ? 1 : x < 0 ? -1 : 0) || 1;
  const fillN = (n, x) => new Float64Array(n).fill(x);
  const slice3 = (P, a, b) => P.slice(a * 3, b * 3);

  // a parting (your own style, plan stage 7): a line over the top from the front hairline back to the crown, down the
  // middle or PART_SIDE to the wearer's left (+y) or right; the hair on the top's front half is combed away from it to
  // either side, easing into the usual flow toward the crown and down the sides. partOf(X, u): [how far the scalp
  // direction u is from the line (sideways, on the unit head; + to the left), how much the parting rules there (0-1)]
  const PART_SIDE = Math.sin(20 * RAD), PART_GAP = 0.0022; // the line's place for a side parting; the bare line's half width (m)
  function partY(part) { const y = part === "left" ? PART_SIDE : part === "right" ? -PART_SIDE : 0; return BRK === "partside" ? -y : y; } // (break partside: left and right swapped)
  function partOf(X, u) {
    const lat = u[1] - X.partY, w = smooth(clip((u[0] + 0.3) / 0.35, 0, 1)) * smooth(clip((u[2] - 0.15) / 0.3, 0, 1));
    return [lat, w];
  }
  // flow over the scalp: away from the front hairline point (hairtex.comb_dir); with a parting, away from its line
  function combDir(X, p) {
    const C = X.H.C, l = norm3(p[0] - C[0], p[1] - C[1], p[2] - C[2]), u = [(p[0] - C[0]) / l, (p[1] - C[1]) / l, (p[2] - C[2]) / l];
    let d = sub(u, X.src); const a = N.dot(d, u); d = sub(d, mul(u, a)); const b = N.dot(d, u); d = sub(d, mul(u, b));
    let m = N.norm(d) + 1e-9; d = [d[0] / m, d[1] / m, d[2] / m];
    if (X.part) {
      const [lat, w] = partOf(X, u); let aw = [-0.3, sgn(lat), 0]; aw = sub(aw, mul(u, N.dot(aw, u))); const al = N.norm(aw) + 1e-9;
      d = add(mul(d, 1 - w), mul(aw, w / al)); m = N.norm(d) + 1e-9; d = [d[0] / m, d[1] / m, d[2] / m];
    }
    return d;
  }
  // on a parting's line (where it rules): no card starts within PART_GAP of it, and none crosses it
  const onPartLine = (X, u, r) => { if (!X.part || BRK === "partcross") return false; const [lat, w] = partOf(X, u); return w > 0.5 && Math.abs(lat) * r < PART_GAP * X.s; };
  const crossesPart = (X, u0, u1) => { if (!X.part || BRK === "partcross") return false; const [a, w] = partOf(X, u0), [b] = partOf(X, u1); return w > 0.3 && sgn(a) !== sgn(b); };
  // a path hanging from start under gravity, kept clear off the body, smoothed (hairtex.hang_path)
  function hangPath(X, start, length, away, clear, step, earMode) {
    step = step || 0.004; const s = X.s, n = Math.floor(length / (step * s)) + 2, P = [start.slice()];
    for (let i = 1; i < n; i++) {
      let q = add(P[i - 1], [0 * step * s, 0 * step * s, -1.0 * step * s]);
      if (away) q = add(q, mul(away, 0.0015 * s * Math.max(0, 1 - i / 12)));
      P.push(X.H.pushOne(q, clear * s));
    }
    return clearEars(X, N.smoothPath(N.fromRows(P), 4), earMode, earMode ? fillN(P.length, 0.005 * s) : null);
  }
  // the ears (the owner 16 Dec: no hair through an ear). A hanging braid, tail or rope is moved back behind the ear, as hair
  // is tucked behind it ("behind"); a lock or rope laid over the head lies over the ear, off its skin ("over"). A path
  // that never comes near an ear is left exactly as it was.
  function earPoints(X) {
    if (!X.ears) { const V = X.H.v, nn = X.H.n; X.ears = X.LM.ear_wide_l.concat(X.LM.ear_wide_r).map(i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2], nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]]); }
    return X.ears;
  }
  function clearEars(X, P, mode, w) { // behind: 9 mm from the ear at the path's middle (a braid's plaits reach 7 mm out)
    if (BRK === "earclip" || !X.LM || !X.LM.ear_wide_l) return P;
    const E = earPoints(X), s = X.s, n = P.length / 3; let moved = false; const Q = Float64Array.from(P);
    if (!X.earBoxes) X.earBoxes = [E.slice(0, X.LM.ear_wide_l.length), E.slice(X.LM.ear_wide_l.length)].map(G => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const e of G) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], e[q]); hi[q] = Math.max(hi[q], e[q]); } return [lo, hi]; });
    const ec = X.earBoxes.map(([lo, hi]) => [0, 1, 2].map(q => (lo[q] + hi[q]) / 2)), e0 = ec.reduce((a, c) => Math.hypot(c[0] - P[0], c[1] - P[1], c[2] - P[2]) < Math.hypot(a[0] - P[0], a[1] - P[1], a[2] - P[2]) ? c : a);
    const fwd = P[0] > e0[0] && BRK !== "earfrontback" ? 1 : -1; // the path's own side of its ear
    const far = 0.013 * s, near = i => X.earBoxes.some(([lo, hi]) => [0, 1, 2].every(q => Q[i * 3 + q] > lo[q] - far && Q[i * 3 + q] < hi[q] + far));
    for (let i = 0; i < n; i++) {
      if (BRK !== "slowfit" && !near(i)) continue; // a point over 13 mm from both ears' boxes is near no ear: skipped (only a speed-up)
      for (let it = 0; it < 8; it++) {
        let bd = Infinity, be = null; for (const e of E) { const d = Math.hypot(Q[i * 3] - e[0], Q[i * 3 + 1] - e[1], Q[i * 3 + 2] - e[2]); if (d < bd) { bd = d; be = e; } }
        if (mode === "over") { // off the ear's skin by the hair's own half width and 2 mm, along the ear's outward normal
          const need = (w ? w[Math.min(i, w.length - 1)] : 0) + 0.002 * s; if (bd > 0.012 * s) break;
          const sg = (Q[i * 3] - be[0]) * be[3] + (Q[i * 3 + 1] - be[1]) * be[4] + (Q[i * 3 + 2] - be[2]) * be[5]; if (sg >= need) break;
          for (let q = 0; q < 3; q++) Q[i * 3 + q] += be[3 + q] * (need - sg + 0.0005 * s); moved = true;
        } else { // behind it, or in front of it for a path that starts in front of the ear (a braid worn over the front)
          const need = 0.009 * s; if (bd >= need) break;
          Q[i * 3] += fwd * (need - bd + 0.001 * s); moved = true;
        }
      }
    }
    return moved ? (mode === "over" ? Q : N.smoothPath(Q, 2)) : P;
  }

  // ---------- the recorder: each strand maker's path, kind, half width and lift ----------
  function rec(X, kind, P, w, lift) { X.rec.push({ kind, P, w: Float64Array.from(w), lift: lift == null ? null : (typeof lift === "number" ? fillN(P.length / 3, lift) : Float64Array.from(lift)) }); }
  function ribbon(X, P, w, lift) { // a ribbon of strands (hairtex.ribbon_mesh) is kept as its path
    if (X.low && P.length >= 6) { // the low back band's cards start a little below their seed, across the hairline
      const s = X.s, tg = N.unit(sub(N.row(P, 1), N.row(P, 0)), 1e-12), p0 = sub(N.row(P, 0), mul(tg, X.game.cap_low_ext * s));
      P = N.concat([Float64Array.from(p0), P]); w = N.concat([[w[0]], w]); lift = typeof lift === "number" ? lift : N.concat([[lift[0]], lift]);
    }
    rec(X, X.cur, P, w, lift);
  }
  function tubeRec(X, P, w, h) { rec(X, X.cur + "_tube", P, w, h); }

  // ---------- scalp ribbons (hairtex.scalp_ribbons): layered tapered ribbons over the scalp ----------
  function scalpRibbons(X, opt) {
    const H = X.H, s = X.s, style = X.kind, adj = X.adj, { nLayers, density, lenRange, wRange, baseLift, gather, areaFn, seeds, bodyFn, join } = opt;
    // joined: the cards walk on the skin toward the skin under each braid point, and end in the point itself
    const gS = join && gather ? gather.map(g => H.onSkin(N.unit(sub(g, H.C)), 0.0)) : null;
    const layerGap = opt.layerGap === undefined ? 0.0022 : opt.layerGap, arch = opt.arch === undefined ? 0.002 : opt.arch, tint = 0.12;
    let U;
    if (seeds) U = seeds;
    else {
      const sk = N.fibonacci(6000), keep = [];
      for (let i = 0; i < 6000; i++) { const x = sk[i * 3], y = sk[i * 3 + 1], z = sk[i * 3 + 2], [az, el] = azEl(x, y, z); if (el > hairlineThr(az, style, adj) + 4 && H.ukd.nearest(x, y, z)[0] < 0.10) keep.push(i); }
      U = N.take(sk, keep);
    }
    const nU = U.length / 3;
    for (let layer = 0; layer < nLayers; layer++) {
      const frac = layer / Math.max(1, nLayers - 1), wlo = wRange[0], whi = wRange[1] * (1.0 - 0.55 * frac), spacing = (0.020 - 0.008 * frac) / Math.sqrt(density);
      let pick;
      if (seeds) pick = Array.from({ length: nU }, (_, i) => i);
      else { const rad = H.radii(U), Ur = U.map((x, i) => x * rad[Math.floor(i / 3)]); pick = N.poisson(Ur, spacing * s, X.rng); }
      for (const pi of pick) {
        const u0 = N.row(U, pi); let r = X.rng, mm = { length: 1.0, width: 1.0, wander: 1.0, density: 1.0, lift: 1.0 };
        if (X.part && onPartLine(X, N.unit(u0), norm3(...sub(H.onScalp(N.unit(u0), 0.0), H.C)))) continue; // the parting's bare line
        if (areaFn) { [r, mm] = areaFn(u0); if (r.random() > mm.density) continue; }
        const w0 = Math.exp(r.uniform(Math.log(wlo), Math.log(whi))) * s * mm.width;
        const L = r.uniform(lenRange[0], lenRange[1]) * s * (w0 < 0.005 * s ? 1.2 : 1.0) * mm.length;
        const ang = r.normal(0, (gather ? 4 : 9) * mm.wander) * RAD, curl = r.normal(0, 12 * mm.wander) * RAD / L;
        const step = 0.004 * s; let n = Math.max(4, Math.floor(L / step)), u = N.unit(u0), reached = false; const pts = [], nrm = [];
        // joined braids: a card is the hair of its braid's patch, long enough to be pulled all the way into the braid
        if (gS) n = Math.max(n, Math.min(Math.floor(0.24 * s / step), Math.floor(1.3 * nearestOf(gS, H.onScalp(u, 0.0))[1] / step) + 3));
        // (with a parting, a card on the top's front half starts at the parting's line: the hair grows from the line)
        const back = X.part && BRK !== "partroot" && partOf(X, N.unit(u))[1] > 0.3 ? 40 : 3;
        for (let b = 0; b < back; b++) { // start a little behind the seed, toward the hairline
          const p_ = H.onScalp(u, 0.0); let d_ = combDir(X, p_);
          if (gather) {
            const gb_ = nearestOf(gS || gather, p_)[0], nn_ = N.unit(sub(p_, H.C)); let tg_ = sub(gb_, p_); tg_ = sub(tg_, mul(nn_, N.dot(tg_, nn_)));
            const l_ = N.norm(tg_) + 1e-9; d_ = [0.15 * d_[0] + 0.85 * tg_[0] / l_, 0.15 * d_[1] + 0.85 * tg_[1] / l_, 0.15 * d_[2] + 0.85 * tg_[2] / l_];
          }
          const dl = N.norm(d_) + 1e-9, q_ = sub(p_, mul(d_, 1 / dl * 0.004 * s)), ub = N.unit(sub(q_, H.C)), [azb, elb] = azEl(ub[0], ub[1], ub[2]);
          if (elb < hairlineThr(azb, style, adj) + 2) break;
          if (crossesPart(X, u, ub) || onPartLine(X, ub, norm3(...sub(q_, H.C)))) break; // never back over the parting
          u = ub; n += 1;
        }
        let off = (baseLift + layer * layerGap) * s * mm.lift; if (bodyFn) off = off + bodyFn(u);
        for (let k = 0; k < n; k++) {
          const p = H.onSkin(u, 0.0), nn = N.unit(sub(p, H.C)); pts.push(p); nrm.push(nn);
          let d = combDir(X, p);
          if (gather) {
            const [gb, dist, gi] = nearestOf(gS || gather, p); if (dist < (gS ? join : 0.016 * s)) { reached = true; if (gS) { pts.push(gather[gi].slice()); nrm.push(N.unit(sub(gather[gi], H.C))); } break; } // joined: the card ends inside the braid itself
            let tg = sub(gb, p); tg = sub(tg, mul(nn, N.dot(tg, nn))); const tl = N.norm(tg) + 1e-9; tg = [tg[0] / tl, tg[1] / tl, tg[2] / tl];
            d = add(mul(d, 1 - 0.85), mul(tg, 0.85)); const dl = N.norm(d) + 1e-9; d = [d[0] / dl, d[1] / dl, d[2] / dl];
          }
          const a = ang + curl * k * step, bb = N.cross(nn, d); d = add(mul(d, Math.cos(a)), mul(bb, Math.sin(a)));
          const q = add(p, mul(d, step)), uq = N.unit(sub(q, H.C)); if (crossesPart(X, u, uq)) break; // a card stops at the parting
          u = uq; const [azq, elq] = azEl(u[0], u[1], u[2]);
          if (elq < hairlineThr(azq, style, adj) - 2 && !(gS && nearestOf(gS, q)[1] < 0.03 * s)) break; // joined: hair near its braid goes on into it, below the hairline too
        }
        if (pts.length < 4) continue;
        let P = N.fromRows(pts); const Nn = N.fromRows(nrm), m = pts.length, t = linspace(0, 1, m), w = new Float64Array(m), lift = new Float64Array(m);
        for (let i = 0; i < m; i++) {
          const sw = Math.sin(0.5 * Math.PI * Math.min(t[i] * 4, 1));
          w[i] = gather ? w0 * (0.8 + 0.2 * sw) * (reached ? 1 - 0.45 * t[i] : (1 - t[i]) ** 0.4) + 0.0002 * s : w0 * (0.75 + 0.25 * sw) * (1 - t[i]) ** 0.65 + 0.0002 * s;
          lift[i] = off * Math.min(1, 0.9 + t[i] * 6) * (1 - 0.5 * t[i]) + arch * s * Math.sin(Math.PI * t[i]);
        }
        if (join && reached) lift[m - 1] = 0; // its last point is already in the braid, not on the skin
        const mg = H.margins(P, style, adj);
        if (opt.edgeTaper === false) { // fine edge hairs keep to the slope
          for (let i = 0; i < m; i++) { const dm = Math.max(mg[i], 0) * RAD * norm3(P[i * 3] - H.C[0], P[i * 3 + 1] - H.C[1], P[i * 3 + 2] - H.C[2]); lift[i] = Math.min(lift[i], 0.2 * dm + 0.0002 * s); }
        } else { // hair pulled back from the hairline tapers in from the skin
          let ed0 = 0;
          for (let i = 0; i < m; i++) {
            const ed = smooth(clip(mg[i] / 12.0, 0, 1)); if (i === 0) ed0 = ed;
            lift[i] *= 0.08 + 0.92 * ed; w[i] *= 0.15 + 0.85 * ed;
            const dm = Math.max(mg[i], 0) * RAD * norm3(P[i * 3] - H.C[0], P[i * 3 + 1] - H.C[1], P[i * 3 + 2] - H.C[2]);
            w[i] = Math.min(w[i], 0.7 * dm + 0.0003 * s); lift[i] = Math.min(lift[i], 0.3 * dm + 0.0002 * s);
          }
          if (ed0 < 0.6) for (let i = 0; i < m; i++) w[i] *= 0.3 + 0.7 * Math.min(1, t[i] * 5);
        }
        const up = P.map((x, i) => x + Nn[i] * lift[Math.floor(i / 3)]), pushed = H.pushOut(up, 0.0015 * s);
        P = pushed.map((x, i) => x - Nn[i] * lift[Math.floor(i / 3)]);
        ribbon(X, P, w, lift);
        r.standardNormal(); r.standardNormal(); // the ribbon's shade and tint (drawn by the maker; the cards draw their own)
      }
    }
  }
  function nearestOf(list, p) { let best = 0, bd = Infinity; list.forEach((g, i) => { const d = norm3(g[0] - p[0], g[1] - p[1], g[2] - p[2]); if (d < bd) { bd = d; best = i; } }); return [list[best], bd, best]; }

  // ---------- a bun's coil (hairgen.bun): only its base and axis are used; the coil itself is not in the game hair ----------
  function bun(X, az, el, side, Rr) {
    const H = X.H, s = X.s, u = knotDir(az, el, side), base = H.onScalp(u, 0.004 * s), ax = N.unit(sub(base, H.C));
    const e1 = N.unit(N.cross(ax, [0, 0, 1.0])), e2 = N.cross(ax, e1), turns = 2.6, m = Math.floor(40 * turns), th = linspace(0, 2 * Math.PI * turns, m), P = new Float64Array(m * 3), w = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const f = th[i] / th[m - 1], rad = Rr * s * (1 - 0.75 * f), hgt = 0.022 * s * Math.sin(Math.PI * 0.5 * f) + 0.004 * s;
      for (let k = 0; k < 3; k++) P[i * 3 + k] = base[k] + ax[k] * hgt + (e1[k] * Math.cos(th[i]) + e2[k] * Math.sin(th[i])) * rad;
      w[i] = 0.009 * s * (0.85 + 0.15 * Math.sin(5 * th[i]));
    }
    const cur = X.cur; X.cur = "bun_coil"; tubeRec(X, P, w, w.map(x => x * 0.8)); X.cur = cur;
    return [base, ax];
  }
  // ribbons wound round a bun (hairtex.bun_ribbons); its core is recorded first
  function bunRibbons(X, base, ax, Rr) {
    const s = X.s, rng = X.rng, R = Rr * s, n = 46; rec(X, "bun_core", N.fromRows([base, ax]), [R], null); X.cur = "bun";
    const e1 = N.unit(N.cross(ax, [0, 0, 1.0])), e2 = N.cross(ax, e1), c = add(base, mul(ax, 0.55 * R));
    for (let k = 0; k < n; k++) {
      const w0 = Math.exp(rng.uniform(Math.log(0.004), Math.log(0.014))) * s, tilt = rng.uniform(-0.9, 0.9), lat0 = rng.uniform(-0.6, 0.9), t0 = rng.uniform(0, 2 * Math.PI);
      const turn = rng.uniform(0.6, 1.3) * 2 * Math.PI, m = 40, t = linspace(0, 1, m), rad = R * (0.80 + 0.05 * rng.random() + 0.24 * k / n), P = new Float64Array(m * 3), w = new Float64Array(m);
      for (let i = 0; i < m; i++) {
        const th = t0 + turn * t[i], lat = lat0 + tilt * Math.sin(th - t0) * 0.5;
        for (let q = 0; q < 3; q++) P[i * 3 + q] = c[q] + rad * (Math.cos(lat) * (Math.cos(th) * e1[q] + Math.sin(th) * e2[q]) + Math.sin(lat) * ax[q] * 0.8);
        w[i] = w0 * (0.4 + 0.6 * Math.sin(0.5 * Math.PI * Math.min(t[i] * 4, 1))) * (1 - t[i]) ** 0.6 + 0.0002 * s;
      }
      ribbon(X, P, w, 0.0006 * s * (1 + k / n)); rng.standardNormal();
    }
    X.cur = "cap";
  }
  // a short tube across the path at point i: a tie (hairtex._tie)
  function tie(X, P, T, Nn, i, r) {
    const s = X.s, e = N.row(P, i), Ti = N.row(T, i);
    tubeRec(X, N.fromRows([sub(e, mul(Ti, 0.003 * s)), add(e, mul(Ti, 0.003 * s))]), fillN(2, r * s), fillN(2, r * s));
  }
  // a tail: a core and tapered ribbons round it, hanging from a tie (hairtex.ribbon_tail)
  function ribbonTail(X, start, length, away, Rr) {
    const H = X.H, s = X.s, rng = X.rng, n = 34; X.cur = "tail";
    const P = hangPath(X, start, length, away, 0.014), m = P.length / 3, up = P.map((x, i) => x - H.C[i % 3]), [T, Nn, B] = frames(P, up), t = linspace(0, 1, m), R = Rr * s;
    const prof = Float64Array.from(t, x => R * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(x * 2.0, 1) * 0.5)) * (1 - 0.35 * x ** 2)), mc = Math.max(4, Math.floor(m * 0.62));
    tubeRec(X, slice3(P, 0, mc), prof.slice(0, mc).map(x => x * 0.75), prof.slice(0, mc).map(x => x * 0.6));
    for (let k = 0; k < n; k++) {
      const a0 = rng.uniform(0, 2 * Math.PI), da = rng.normal(0, 0.15), L = rng.uniform(0.6, 1.0), mm = Math.max(4, Math.floor(m * L)), tt = linspace(0, 1, mm), pf = rng.uniform(0.85, 1.05);
      const w0 = Math.exp(rng.uniform(Math.log(0.004), Math.log(0.013))) * s, Pr = new Float64Array(mm * 3), out = new Float64Array(mm * 3), w = new Float64Array(mm);
      for (let i = 0; i < mm; i++) {
        const ang = a0 + da * t[i], ca = Math.cos(ang), sa = Math.sin(ang);
        for (let q = 0; q < 3; q++) { out[i * 3 + q] = ca * Nn[i * 3 + q] + sa * B[i * 3 + q]; Pr[i * 3 + q] = P[i * 3 + q] + out[i * 3 + q] * (prof[i] * pf); }
        w[i] = w0 * (0.7 + 0.3 * Math.sin(0.5 * Math.PI * Math.min(tt[i] * 5, 1))) * (1 - tt[i]) ** 0.55 + 0.0002 * s;
      }
      ribbon(X, Pr, w, 0.0005 * s * (1 + k / n)); rng.standardNormal();
    }
    tie(X, P, T, Nn, 1, 0.0085); X.cur = "cap";
    return P;
  }
  // the hair feeding a braid, combed down into it (hairtex.braid_root); its ribbons are not in the game hair, only its tie
  function braidRoot(X, P, T, width) {
    const H = X.H, s = X.s, rng = X.rng, count = 22, patch = 0.028, lift = 0.0035, top = N.row(P, 0), kEnd = Math.min(P.length / 3 - 1, 4);
    const u0 = N.unit(sub(top, H.C)), up = N.unit(sub([0, 0, 1.0], mul(u0, u0[2])), 1e-12), sd = N.cross(u0, up);
    for (let k = 0; k < count; k++) {
      const a = rng.uniform(-0.75, 0.75) * Math.PI, r = patch * Math.sqrt(rng.uniform(0.15, 1.0));
      const off = mul(add(mul(sd, Math.cos(a) * 0.6), mul(up, 0.35 + 0.65 * Math.abs(Math.sin(a)))), r * s), tp = add(top, off);
      const root = H.onSkin(N.unit(sub(tp, H.C)), lift * s), nz = rng.normal(0, 0.0015 * s, 3), tgt = add(N.row(P, kEnd), [nz[0], nz[1], nz[2]]), mid = add(mul(add(root, tgt), 0.5), mul(u0, 0.004 * s));
      const m = 14, t = linspace(0, 1, m), Q = new Float64Array(m * 3);
      for (let i = 0; i < m; i++) { const ti = t[i]; for (let q = 0; q < 3; q++) Q[i * 3 + q] = (1 - ti) ** 2 * root[q] + 2 * (1 - ti) * ti * mid[q] + ti ** 2 * tgt[q]; const cl = (lift + (0.010 - lift) * ti) * s, pq = H.pushOne(N.row(Q, i), cl); Q.set(pq, i * 3); }
      const ww = 0.0032 * s * width * rng.uniform(0.7, 1.2), w = Float64Array.from(t, x => ww * (1 - 0.55 * x) * (0.55 + 0.45 * Math.min(x * 5, 1)));
      ribbon(X, Q, w, 0.0004 * s); rng.standardNormal();
    }
    const up2 = P.map((x, i) => x - H.C[i % 3]); tie(X, P, T, frames(P, up2)[1], kEnd, 0.0052 * width);
  }
  // a three-strand braid (hairtex.ribbon_braid): a dark middle and three strand tubes; the strands' ribbons, the
  // braid's root and its tuft are drawn for their random numbers (the game hair keeps the tubes)
  // a braid's centre line: its run along the head (lead), then hanging (no randomness: the top's cards are aimed at it first)
  function braidPath(X, start, length, away, lead) {
    const Ph = hangPath(X, start, length, away, 0.012);
    return lead && lead.length ? clearEars(X, N.smoothPath(N.concat([Float64Array.from([].concat(...lead)), Ph]), 2)) : Ph;
  }
  function ribbonBraid(X, start, length, away, width, lead) {
    const H = X.H, s = X.s, rng = X.rng, pitch = 0.026; X.cur = "braid";
    const P = braidPath(X, start, length, away, lead), n = P.length / 3, up = P.map((x, i) => x - H.C[i % 3]), [T, Nn, B] = frames(P, up), t = linspace(0, 1, n), ss = N.arcLength(P);
    const J = X.game.braid_join && BRK !== "braidglued", nl = Math.max(lead && lead.length ? lead.length : 0, 5);
    // joined: where the hair gathers into it the braid's footprint is wider than the braid (the owner 16 Dec: "the connection
    // point is slightly larger footprint than the braid"), and lies flat on the head, narrowing to the braid as it leaves
    const ne = lead && lead.length ? lead.length : 3, grow = i => !J ? 1 : i < ne ? 0.5 + 0.95 * Math.sin(0.5 * Math.PI * i / ne) : 1 + 0.45 * Math.cos(0.5 * Math.PI * Math.min(1, (i - ne) / 6)) ** 2, // under the hair it starts small; widest where it comes out of the hair
      flat = i => !J ? 1 : 1 + 0.35 * Math.max(0, 1 - i / nl);
    const taper = Float64Array.from(t, (x, i) => (1 - 0.35 * x) * width * grow(i));
    tubeRec(X, P, taper.map((x, i) => 0.0035 * s * x * flat(i)), taper.map((x, i) => 0.0035 * s * x / flat(i)));
    for (let k = 0; k < 3; k++) {
      const ph = 2 * Math.PI * k / 3, Q = new Float64Array(n * 3), sr = taper.map(x => 0.0048 * s * x);
      for (let i = 0; i < n; i++) { const arg = 2 * Math.PI * ss[i] / (pitch * s) + ph, lat = 0.0045 * s * Math.sin(arg) * taper[i] / grow(i), dep = 0.0024 * s * Math.sin(2 * arg) * taper[i] / grow(i); /* the strands keep their plait; only their thickness widens at the join */ for (let q = 0; q < 3; q++) Q[i * 3 + q] = P[i * 3 + q] + B[i * 3 + q] * lat + Nn[i * 3 + q] * dep; }
      tubeRec(X, Q, sr, sr.map(x => x * 0.75));
      const [, Ns, Bs] = frames(Q, Nn);
      for (let j = 0; j < 4; j++) {
        const a0 = rng.uniform(-1.3, 1.3), Rp = new Float64Array(n * 3), out = new Float64Array(n * 3), f = rng.uniform(0.35, 0.7);
        for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { out[i * 3 + q] = Math.cos(a0) * Ns[i * 3 + q] + Math.sin(a0) * Bs[i * 3 + q]; Rp[i * 3 + q] = Q[i * 3 + q] + out[i * 3 + q] * (sr[i] * 0.95); }
        ribbon(X, Rp, Float64Array.from(t, (x, i) => sr[i] * f * (0.6 + 0.4 * Math.sin(0.5 * Math.PI * Math.min(x * 6, 1)))), 0.0004 * s); rng.standardNormal();
      }
    }
    if (!J) braidRoot(X, P, T, width); // joined: the top's own hair runs into the braid instead of a patch and a tie at its root
    tie(X, P, T, Nn, n - 1, 0.006);
    const e = N.row(P, n - 1), Te = N.row(T, n - 1), Ne = N.row(Nn, n - 1), Be = N.row(B, n - 1);
    for (let k = 0; k < 10; k++) {
      const a0 = rng.uniform(0, 2 * Math.PI), off = mul(add(mul(Ne, Math.cos(a0)), mul(Be, Math.sin(a0))), 0.003 * s), L = 0.035 * s * rng.uniform(0.6, 1.1), m = 10, tt = linspace(0, 1, m), Pt = new Float64Array(m * 3);
      for (let i = 0; i < m; i++) for (let q = 0; q < 3; q++) Pt[i * 3 + q] = e[q] + Te[q] * 0.003 * s + off[q] + Te[q] * (tt[i] * L) + off[q] * tt[i] * 1.2;
      const f = 0.0028 * s * rng.uniform(0.6, 1.2); ribbon(X, Pt, Float64Array.from(tt, x => f * (1 - x) ** 0.6 + 0.0002 * s), 0); rng.standardNormal();
    }
    X.cur = "cap"; return P;
  }

  // ---------- long locks (hairgen.locks, laid as the game hair lays them): from the scalp down, then hanging ----------
  function locks(X, rng, lengthZ, spacing, lockR, o) {
    const H = X.H, s = X.s, V = H.v, nv = H.n, C = H.C, tag = o.tag || "locks", lift = o.lift === undefined ? 1.0 : o.lift, backExtra = o.backExtra === undefined ? 0.06 : o.backExtra, offScale = o.offScale || 1.0;
    spacing = spacing * X.game.lock_spacing; lockR = lockR * 2.0;
    const reg = X.LM.hair_regions.full, P0 = N.take(V, reg), seeds = N.poisson(P0, spacing * s, rng); let zmin = Infinity; for (const i of reg) zmin = Math.min(zmin, V[i * 3 + 2]);
    const topEl = X.game.top_lock_el;
    // a new draw of one area (your own style, plan stage 7): a lock rooted in an area drawn anew takes its own length
    // and thickness from that area's own numbers, while the shared numbers are drawn exactly as before (as if the lock
    // were unchanged), so every other lock is exactly as it was
    const area = X.st && X.st.area, rolled = area && AREAS.some(a => (area[a].seed | 0) !== 0);
    let lockNo = 0;
    for (const si of seeds) {
      const u = N.unit(sub(N.row(P0, si), C)), el = Math.asin(u[2]) * DEG, az = Math.atan2(Math.abs(u[1]), u[0]) * DEG; lockNo++;
      const ra = rolled ? areaOf(u) : null, lr = ra && (area[ra].seed | 0) !== 0 && BRK !== "lockroll" ? R.defaultRng([X.st.seed, 61, N.crc32(ra), area[ra].seed, lockNo]) : null;
      if (az < 70 && el < hairlineThr(az, "full", X.adj) + 12) continue; // the front edge is the top's; no lock roots on the forehead
      if (el > (az < 70 ? (topEl && tag === "locks" ? topEl : 48) : rng.uniform(40, 57) - (tag === "locks_in" ? 6 : 0))) continue;
      const topRoot = !!topEl && tag === "locks" && az < 70 && el > 48;
      if (tag === "locks_in" && az < 75) continue;
      if (o.from && az < o.from && BRK !== "lockfront") continue; // pushed back: no lock roots forward of this angle round from the face (the top covers them)
      const off = (0.006 + 0.010 * lift * Math.max(0.0, el / 48) ** 0.8) * s * offScale * ((X.st.body && X.st.body.volume) || 1);
      const tzOf = j => lengthZ - backExtra * s * (az / 180.0) ** 1.5 - j * s, tz0 = tzOf(rng.uniform(0.0, 0.03)), tz = lr ? tzOf(lr.uniform(0.0, 0.06)) : tz0;
      const step = 0.005 * s, sd = sgn(u[1]);
      const walk = (tz, most) => { const pts = [H.onScalp(u, 0.0015 * s)];
      for (let i = 0; i < 400 && pts.length < most; i++) {
        const p = pts[pts.length - 1]; if (p[2] < tz) break;
        let uu = sub(p, C); const r = N.norm(uu); uu = [uu[0] / r, uu[1] / r, uu[2] / r];
        let g = sub([0, 0, -1.0], mul(uu, -uu[2]));
        if (N.norm(g) < 0.35) g = sub(add(g, [0, sd * 0.5, 0]), mul(uu, uu[1] * sd * 0.5));
        if (topRoot && uu[0] > -0.35) { const bk = sub([-1.0, 0, 0], mul(uu, -uu[0])); g = add(mul(bk, 1.5), mul(g, 0.15)); }
        else if (uu[0] > 0.2 && Math.abs(u[1]) < 0.3) { const bk = sub([-1.0, 0, 0], mul(uu, -uu[0])); g = add(mul(bk, 1.5), mul(g, 0.3)); }
        else if (uu[0] > 0.2) { const lat = sub([0, sd, 0], mul(uu, uu[1] * sd)); g = add(g, mul(lat, 1.6 * (uu[0] - 0.2))); }
        const leave = uu[2] < -0.12 && p[2] < C[2]; let q;
        if (p[2] > zmin + 0.01 * s && N.norm(g) > 0.15 && !leave) {
          const gl = N.norm(g); g = [g[0] / gl, g[1] / gl, g[2] / gl]; const un = add(uu, mul(g, step / r));
          let rise = Math.min(1.0, pts.length * step / (0.06 * s)); rise = smooth(rise); const h0 = (0.0035 * s + (tag === "locks" ? crownBody(H, u) : 0.0)) * offScale;
          q = H.onScalp(un, h0 + (off - h0) * rise);
        } else {
          let q0 = add(add(p, [0, 0, -step]), mul([uu[0], uu[1], 0], 0.0002 * s));
          const pr = add(p, [0, 0, -0.05 * s]), jp = H.nearestBody(pr[0], pr[1], pr[2]), sdp = (pr[0] - V[jp * 3]) * nv[jp * 3] + (pr[1] - V[jp * 3 + 1]) * nv[jp * 3 + 1] + (pr[2] - V[jp * 3 + 2]) * nv[jp * 3 + 2];
          if (sdp < 0.012 * s && p[2] < C[2] - 0.06 * s) q0 = add(q0, mul(az < 95 ? [1.0, 0, 0] : [-1.0, 0, 0], 0.9 * step));
          if (p[0] > C[0] + 0.02 * s && Math.abs(p[1]) < 0.075 * s) q0 = add(q0, mul([-0.3, sd, 0], 0.6 * step));
          q = H.pushOne(q0, off + 0.004 * s);
          if (N.norm(sub(q, q0)) > 0.003 * s && p[2] < zmin) { const fb = az < 95 ? [1.0, 0.0, 0.0] : [-1.0, 0.0, 0.0]; q = H.pushOne(add(add(q, mul(fb, 1.6 * step)), mul([0, 0, -0.5], step)), off + 0.004 * s); }
        }
        pts.push(q);
      }
      return pts; };
      const pts = walk(tz, Infinity);
      // (the shared numbers go on as the unchanged lock would take them: its thickness is drawn only if it was long enough)
      if (lr && (walk(tz0, 4).length >= 4)) rng.uniform(Math.log(0.35), Math.log(0.7));
      if (pts.length < 4) continue;
      let P = N.smoothPath(N.fromRows(pts), 3); const m = pts.length;
      // near the hairline a lock lies down to the skin, and lets go over 6 cm (no ridge at the temples, no start in mid-air)
      const mgl = H.margins(P, X.kind, X.adj), kk = new Float64Array(m), h = new Float64Array(m), hc = new Float64Array(m), nr = new Float64Array(m * 3), cap = new Float64Array(m), seg = N.arcLength(P);
      for (let i = 0; i < m; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], dm = Math.max(mgl[i], 0) * RAD * norm3(x - C[0], y - C[1], z - C[2]), j = H.nearestBody(x, y, z);
        for (let q = 0; q < 3; q++) nr[i * 3 + q] = nv[j * 3 + q];
        h[i] = (x - V[j * 3]) * nv[j * 3] + (y - V[j * 3 + 1]) * nv[j * 3 + 1] + (z - V[j * 3 + 2]) * nv[j * 3 + 2];
        const azl = Math.atan2(Math.abs(y - C[1]), x - C[0]) * DEG, near = mgl[i] < 14 && azl < 72 && z > C[2] - 0.03 * s;
        kk[i] = near ? 1 : 0; cap[i] = near ? 0.4 * dm + 0.0003 * s : 0.0006 * s; hc[i] = near ? Math.min(h[i], 0.15 * dm + 0.0004 * s) : 0.0004 * s;
      }
      for (let i = 1; i < m; i++) kk[i] = Math.max(kk[i], kk[i - 1] - (seg[i] - seg[i - 1]) / (0.06 * s));
      for (let i = 0; i < m; i++) { kk[i] = smooth(kk[i]); const d = (h[i] - Math.min(h[i], hc[i])) * kk[i]; for (let q = 0; q < 3; q++) P[i * 3 + q] -= nr[i * 3 + q] * d; }
      const t = linspace(0, 1, m), wk = Math.exp((lr || rng).uniform(Math.log(0.35), Math.log(0.7))), ss = N.arcLength(P), w = new Float64Array(m);
      for (let i = 0; i < m; i++) {
        const gr = smooth(clip(ss[i] / (0.06 * s), 0, 1)); w[i] = lockR * s * wk * (0.06 + 0.94 * gr) * (1 - t[i]) ** 0.55 + 0.0003 * s;
        w[i] = w[i] * (1 - kk[i]) + Math.min(w[i], cap[i]) * kk[i];
      }
      if (X.game.ear_clear) P = clearEars(X, P, "over", w); // a lock lies over the ear, never through it
      rec(X, tag === "locks" ? "locks" : "locks_in", P, w, new Float64Array(m)); // the lock's coat of strands is laid by the cards
    }
  }

  // ---------- a fringe (hairtex.bangs; the owner 25 Nov: bangs where they suit the style): ribbons rooted behind the front
  // hairline, laid forward over it and down the forehead, stopping above the brows and never over an eye ----------
  function fringe(X, rng, n, stopAboveBrow, sweep) {
    const H = X.H, s = X.s, V = H.v, br = N.row(V, X.LM.points.brow), lift = 0.007, U = H.sk_u, nU = U.length / 3, cand = [];
    for (let i = 0; i < nU; i++) { const [az, el] = azEl(U[i * 3], U[i * 3 + 1], U[i * 3 + 2]), thr = hairlineThr(az, X.kind, X.adj); if (az < 48 && el > thr + 6 && el < thr + 26) cand.push(i); }
    const Uc = N.take(U, cand), rad = H.radii(Uc), pk = N.poisson(Uc.map((x, i) => x * rad[Math.floor(i / 3)]), 0.007 * s, rng), perm = rng.permutation(pk.length);
    const eyes = [...X.LM.eye_l, ...X.LM.eye_r].map(j => [V[j * 3 + 1], V[j * 3 + 2]]), zstop = br[2] + Math.max(stopAboveBrow, 0) * s - (BRK === "fringelow" ? 0.035 * s : 0);
    X.cur = "cap";
    for (let k = 0; k < Math.min(n, pk.length); k++) {
      const u0 = N.row(Uc, pk[perm[k]]), w0 = Math.exp(rng.uniform(Math.log(0.003), Math.log(0.013))) * s, step = 0.004 * s, side = rng.normal(sweep, 0.15);
      let p = H.onScalp(N.unit(u0), lift * s); const pts = [p];
      for (let i = 0; i < 80; i++) {
        const u = N.unit(sub(p, H.C)), fwd = mul(combDir(X, p), -1), dn = N.unit(sub([0, 0, -1], mul(u, -u[2])), 1e-9), g = Math.min(1, i * step / (0.03 * s));
        const d = N.unit(add(add(mul(fwd, 1 - g), mul(dn, g)), [0, side * 0.4, 0]), 1e-9), q = H.pushOne(add(p, mul(d, step)), lift * s);
        pts.push(q); p = q;
        if (q[2] < zstop - rng.uniform(0, 0.004) * s) break;
        if (BRK !== "fringelow" && q[2] < br[2] + 0.01 * s && Math.min(...eyes.map(e => Math.hypot(e[0] - q[1], e[1] - q[2]))) < 0.009 * s) break;
      }
      if (pts.length < 5) continue;
      const P = N.fromRows(pts), m = pts.length;
      for (let it = 0; it < 2; it++) { const Q = Float64Array.from(P); for (let i = 1; i < m - 1; i++) for (let q = 0; q < 3; q++) P[i * 3 + q] = 0.5 * Q[i * 3 + q] + 0.25 * (Q[i * 3 - 3 + q] + Q[i * 3 + 3 + q]); }
      const t = linspace(0, 1, m), w = Float64Array.from(t, x => w0 * (0.4 + 0.6 * Math.sin(0.5 * Math.PI * Math.min(x * 4, 1))) * (1 - x) ** 0.6 + 0.0002 * s);
      ribbon(X, P, w, new Float64Array(m)); X.rec[X.rec.length - 1].fringe = true;
    }
  }

  // ---------- rope locks (the keeper's locks): the whole head's hair matted into round ropes that fall from the scalp
  // under their own weight, each a solid tube in hair colour, thinning a little toward its end ----------
  function ropes(X, st, LM) {
    const H = X.H, s = X.s, rp = st.ropes, rng = R.defaultRng([st.seed, 91]), U = N.fibonacci(4000), keep = [];
    for (let i = 0; i < 4000; i++) { const [az, el] = azEl(U[i * 3], U[i * 3 + 1], U[i * 3 + 2]); if (el > hairlineThr(az, X.kind, X.adj) + 7 && H.ukd.nearest(U[i * 3], U[i * 3 + 1], U[i * 3 + 2])[0] < 0.10) keep.push(i); }
    const Uk = N.take(U, keep), rad = H.radii(Uk), pick = N.poisson(Uk.map((x, i) => x * rad[Math.floor(i / 3)]), (rp.spacing || 0.026) * s, rng);
    const zEnd = H.v[LM.points.chin * 3 + 2] - (rp.length || 0.1) * s; X.cur = "rope";
    for (const pi of pick) {
      const u = N.unit(N.row(Uk, pi)), [az, el] = azEl(u[0], u[1], u[2]), p0 = H.onScalp(u, 0.005 * s), out = N.unit([u[0], u[1], 0], 1e-9);
      // no rope roots forward of the ears: the short top covers the front, and a rope laid back from there would lie
      // across the side of the head or stand off it (the owner 16 Dec)
      if (az < (rp.from || 0) && BRK !== "ropefront") continue;
      // forward of the ears a rope is swept back off the face before it falls
      const away = az < 80 ? add(mul([-1, 0, 0], 1.2), mul([0, Math.sign(u[1]) || 1, 0], 0.6)) : out;
      const len = Math.max(0.04 * s, p0[2] - zEnd - (az / 180) * 0.04 * s + rng.uniform(-0.02, 0.02) * s), sz = (rp.size || 1) * rng.uniform(0.85, 1.15);
      const Ph = hangPath(X, p0, len, away, 0.0045 + 0.0015 * Math.max(0, el / 90), 0.005, "over");
      let P = Ph;
      const m = P.length / 3, t = linspace(0, 1, m);
      const w = Float64Array.from(t, x => 0.0042 * s * sz * (1 - 0.3 * x) * (0.55 + 0.45 * Math.min(1, x * 8)));
      P = clearEars(X, P, "over", w); // where a rope passes the ear it lies over it, never through it
      tubeRec(X, P, w, w);
    }
    X.cur = "cap";
  }

  // ---------- a whole style (hairstyle.build): every part's paths, in the maker's order ----------
  function buildPaths(H, st, game, LM) {
    const s = H.scale, kind = st.hairline.kind, th = st.body.thickness;
    const adj = { front: +st.hairline.front, temples: +st.hairline.temples, sideburn: +st.hairline.sideburn, behind_ears: +st.hairline.behind_ears, nape: +st.hairline.nape };
    const src = N.unit(sub(N.row(H.v, LM.points.hairline_front), H.C));
    const X = { H, s, st, game, LM, kind, adj, src, rec: [], cur: "cap", low: false, rng: R.defaultRng(BRK === "unseeded" ? Date.now() : st.seed), part: st.part || "", partY: partY(st.part) };
    const gens = {}; for (const a of AREAS) gens[a] = R.defaultRng(BRK === "sharedseed" ? [st.seed, 0] : [st.seed, N.crc32(a), st.area[a].seed]);
    const areaFn = u0 => { const a = areaOf(u0); return [gens[a], st.area[a], a]; };
    const bases = (st.buns || []).map(b => bun(X, b.around, b.up, b.side, 0.024 * (b.size || 1.0)));
    const startOf = (d, drop) => {
      if ("bun" in d) { const [base] = bases[d.bun], side = st.buns[d.bun].side; return [add(base, mul([-0.01, side * 0.004, -drop], s)), side, base]; }
      const side = d.side || 1; return [H.onScalp(knotDir(d.around, d.up, side), 0.006 * s), side, null];
    };
    // joined braids (the owner 16 Dec, "looks glued on"): the run along the head lies down in the hair, not on top of it
    const J = game.braid_join && BRK !== "braidglued", leadLift = (J ? 0.0065 : 0.0105) * s;
    const braidPlans = (st.braids || []).map(br => {
      const [p0, side] = startOf(br, 0.022), front = !("bun" in br) && br.around < 90;
      const back = !("bun" in br) && br.around >= 160 && BRK !== "backbraidside"; // a braid from the back of the head hangs straight down the back
      // a braid with a rise starts that many degrees higher up the head, plaited flat along the scalp down to where it
      // falls, so the hair goes into it from above (not a braid stuck on below the hair)
      const lead = [];
      if (br.rise && !("bun" in br) && BRK !== "braidlow") { const m = Math.max(3, Math.round(br.rise / 2)); for (let k = 0; k < m; k++) lead.push(H.onSkin(knotDir(br.around, br.up + br.rise * (1 - k / m), side), J ? (0.003 + 0.0035 * k / m) * s : leadLift)); } // joined: it starts under the top's hair and comes out of it
      // a raised braid that would fall over the ear is combed on back and down along the head to behind the ear first,
      // then hangs close to the head, not swung out sideways (the owner 16 Dec: no braid standing off the head by the ear)
      let start = p0;
      if (lead.length && !front && !back && BRK !== "braidoverear") {
        let uu = N.unit(sub(p0, H.C)), [a0] = azEl(uu[0], uu[1], uu[2]);
        if (a0 < 118) { lead.push(H.onSkin(uu, leadLift)); for (let k = 0; k < 40 && a0 < 118; k++) { const bk = N.unit(sub([-1, 0, 0], mul(uu, -uu[0])), 1e-9), dn = N.unit(sub([0, 0, -1], mul(uu, -uu[2])), 1e-9); uu = N.unit(add(uu, mul(N.unit(add(bk, mul(dn, 0.35)), 1e-9), 0.04))); lead.push(H.onSkin(uu, leadLift)); [a0] = azEl(uu[0], uu[1], uu[2]); } start = lead.pop(); }
      }
      const raised = lead.length && BRK !== "braidoverear";
      const away = front ? [0.5, side * 0.5, 0.0] : back ? [-0.8, 0.0, 0.0] : raised ? [-0.5, side * 0.12, 0.0] : [-0.3, side * 0.6, 0.0];
      return { br, start, side, front, back, raised, lead, away, path: J && !("bun" in br) ? braidPath(X, start, br.length * s, away, lead) : null };
    });
    // the top is combed toward its buns; with no buns and no loose locks, toward the braids' roots (the hair goes into the braids)
    const plaited = !bases.length && !st.locks.on && BRK !== "braidnogather" ? (st.braids || []).filter(d => !("bun" in d)).map(d => H.onScalp(knotDir(d.around, d.up + (BRK === "braidlow" ? 0 : d.rise || 0), d.side || 1), 0.006 * s)) : [];
    // joined: each card is pulled to the nearest point of its own braid's run along the head and on into the braid where it
    // leaves the head (each braid owns the patch of scalp nearest it; the hair from the sides feeds every cross on the head)
    const joinRun = J && plaited.length ? [].concat(...braidPlans.filter(b => b.path).map(b => { const o = []; for (let k = 0; k < Math.min(b.path.length / 3, b.lead.length + 4); k++) o.push(N.row(b.path, k)); return o; })) : null;
    const gather = bases.length ? bases.map(b => b[0]) : joinRun ? joinRun : plaited.length ? plaited : null;
    const bodyFn = st.locks.on ? (u => crownBody(H, u)) : null;
    // the short top's cards: two layers, at the game's density
    const top = { nLayers: 2, density: game.cap_density, lenRange: [0.07, 0.15], wRange: [0.012, 0.03], baseLift: 0.0055 * th, gather, areaFn, bodyFn, join: joinRun ? 0.005 * s : 0 };
    X.cur = "cap"; scalpRibbons(X, top);
    if (game.cap_low_band) { // a band of extra short cards rooted just inside the low hairline (behind the ears, the nape)
      const b = game.cap_low_band, U = N.fibonacci(8000), keep = [];
      for (let i = 0; i < 8000; i++) { const [az, el] = azEl(U[i * 3], U[i * 3 + 1], U[i * 3 + 2]), thr = hairlineThr(az, kind, X.adj); if (az >= b[2] && el > thr + b[0] && el < thr + b[1]) keep.push(i); }
      const Ub = N.take(U, keep), rad = H.radii(Ub), pick = N.poisson(Ub.map((x, i) => x * rad[Math.floor(i / 3)]), b[3] * s, R.defaultRng(st.seed + 77));
      X.low = true; scalpRibbons(X, Object.assign({}, top, { seeds: N.take(Ub, pick), nLayers: 1, lenRange: [0.05, 0.09] })); X.low = false;
    }
    if (st.fringe && st.fringe.on && BRK !== "nofringe") { const f = st.fringe; fringe(X, R.defaultRng([st.seed, 7, st.area.fringe.seed]), f.count | 0, 0.004 - 0.02 * (f.length - 1.0), f.sweep || 0); }
    bases.forEach(([base, ax], i) => bunRibbons(X, base, ax, 0.025 * (st.buns[i].size || 1.0)));
    for (const { br, start, lead, away } of braidPlans) {
      ribbonBraid(X, start, br.length * s, away, br.size || 1.0, lead);
    }
    for (const tl of st.tails || []) {
      let [p0, , base] = startOf(tl, 0.0); if (base) p0 = add(base, mul([-0.022, 0.0, -0.004], s));
      ribbonTail(X, p0, tl.length * s, [-0.8, 0.0, 0.0], 0.012 * (tl.size || 1.0));
    }
    if (st.ropes && st.ropes.on && BRK !== "noropes") ropes(X, st, LM);
    if (st.locks.on) {
      const lk = st.locks, lz = H.v[LM.points.chin * 3 + 2] - lk.length * s, sp = 0.011 / Math.sqrt(lk.density === undefined ? 1.0 : lk.density);
      locks(X, X.rng, lz, sp, 0.0075 * lk.width, { lift: lk.lift === undefined ? 1.0 : lk.lift, backExtra: lk.back_extra === undefined ? 0.06 : lk.back_extra, from: lk.from || 0 });
      locks(X, R.defaultRng([st.seed, 61]), lz + 0.02 * s, sp, 0.0075 * lk.width, { lift: 0.4, backExtra: lk.back_extra === undefined ? 0.06 : lk.back_extra, offScale: 0.55, tag: "locks_in", from: lk.from || 0 });
    }
    if (st.beard && st.beard.on) {
      const bd = st.beard, badj = { cheek_curve: bd.cheek_curve, line: bd.line || "natural", lip_gap: bd.lip_gap === undefined ? 0.0025 : bd.lip_gap, moustache_droop: bd.moustache_droop, shape: bd.shape || "full", natural: !!game.beard_natural && BRK !== "beardstiff" };
      if (badj.line !== "natural") throw new Error("the trimmed (manicured) beard line is not in the game hair yet");
      const lkey = JSON.stringify([badj, ["grid_deg", "grid_mm", "sideburn_top", "sideburn_w", "beard_grid", "mous_part", "mous_fill", "grid_lip_gap", "beard_iso"].map(k => game[k])]);
      // the root layer depends only on the head and these settings: made once per head and reused by every fitting try
      const LC = H._rootLayers || (H._rootLayers = new Map()); if (!LC.has(lkey) || BRK === "slowfit") LC.set(lkey, BD.rootLayer(H, badj, game, N.isoClip));
      const lc = LC.get(lkey), layer = { V: lc.V.slice(), F: lc.F.slice() }; X.rec.push({ kind: "beard_shell", P: layer.V, F: layer.F, w: null, lift: null });
      const brng = R.defaultRng([st.seed, 55]), length = Math.max(bd.length, 0.02);
      const cr = BD.corePath(H, badj, length); // natural: none when there is no room for it 40 mm inside the locks
      if (cr) rec(X, "beard_core_tube", cr.P, cr.w, cr.h);
      for (const lk of BD.lockPaths(H, badj, brng, length, cr, 0.0075 * game.beard_spacing)) rec(X, "beard", lk.P, lk.w, new Float64Array(lk.w.length));
      // natural beards (the owner's go, 16 Dec): sparse short wisps across the cheek line and the neckline, so the
      // beard fades out into the skin instead of ending in a drawn edge
      if (badj.natural && BRK !== "nowisps") for (const lk of BD.wispPaths(H, badj, R.defaultRng([st.seed, 57]))) rec(X, "beard_wisp", lk.P, lk.w, new Float64Array(lk.w.length));
      if (game.mous_n) throw new Error("moustache hairs (mous_n) are not in the game hair");
    }
    return X.rec;
  }

  const api = { AREAS, areaOf, buildPaths, combDir, hangPath, partOf, partY, PART_GAP };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberPaths = api;
})(typeof window !== "undefined" ? window : null);
