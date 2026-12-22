// The second look ("falling hair"): the same styles from the same recipes, made another way. The first look lays short
// cards over the top and hangs separate locks below them; here every clump is one lock from its root to its tip. Each
// is grown the way hair falls: it leaves the scalp, is combed the way the style asks, lies over the hair rooted below
// it, bends no faster than hair does, lets go where the head curves in, and drops, coming to rest on the neck, the
// shoulders, the chest or the back. Neighbours then draw together into locks toward their ends, and each lock becomes a
// curved card that tapers to a point, darker at its root and in the depths.
// Same head, same recipe and same seed give the same hair. All lengths are metres at the cast's head size (times s).
(function flowSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const req = (p, g) => (NODE ? require(p) : root[g]);
  const N = req("./np.js", "MeshBarberNp"), HD = req("./head.js", "MeshBarberHead"), R = req("./rng.js", "MeshBarberRng"), CA = req("./cards.js", "MeshBarberCards");
  const PA = req("./paths.js", "MeshBarberPaths"), BD = req("./beard.js", "MeshBarberBeard"), D = req("./decimate.js", "MeshBarberDecimate");
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const { DEG, RAD, clip, smooth, linspace } = N;
  const ramp = (x, a, b) => smooth(clip((x - a) / (b - a), 0, 1));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = N.dot, unit = v => N.unit(v, 1e-12), mix = (a, b, k) => a + (b - a) * k, sgn = x => (x < 0 ? -1 : 1);
  const tangent = (v, n) => { const a = dot(v, n); return [v[0] - n[0] * a, v[1] - n[1] * a, v[2] - n[2] * a]; };
  const HEAD_BUDGET = 12000, STEP = 0.004, KINK = Math.cos(60 * RAD);

  // ---------- how far any place is from the body: a smooth measure, so hair laid by it never jitters ----------
  // (the skin's own points averaged by nearness; each ear as one smooth lump, so hair drapes over it as over a hand)
  class Field {
    // close: each ear's lump is the ear alone (drawn-back and short hair pass close by it); else the ear and the flat skin
    // round it, one wide smooth swell that loose hair drapes over
    constructor(H, close) {
      const s = this.s = H.scale, LM = H.LM; this.H = H; this.h = 0.006 * s; this.K = (close ? 0.012 : 0.022) * s;
      this.lo = [H.C[0] - 0.3 * s, H.C[1] - 0.36 * s, H.C[2] - 0.7 * s]; this.n = [100, 120, 146]; this.g = new Float32Array(this.n[0] * this.n[1] * this.n[2]).fill(NaN);
      // the ear itself: the marked patch also has the flat skin round it, so only what stands out from the head counts
      const V = H.v, out = i => Math.abs(V[i * 3 + 1] - H.C[1]); this.pinna = new Set();
      this.ears = [LM.ear_l, LM.ear_r].map(E => {
        let a = 1e9, b = -1e9; for (const i of E) { a = Math.min(a, out(i)); b = Math.max(b, out(i)); }
        const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of E) { const ear = out(i) > a + 0.4 * (b - a); if (ear) this.pinna.add(i); if (ear || !close) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], V[i * 3 + k]); hi[k] = Math.max(hi[k], V[i * 3 + k]); } }
        return { c: [0, 1, 2].map(k => (lo[k] + hi[k]) / 2), r: [0, 1, 2].map(k => (hi[k] - lo[k]) / 2 * 1.12), front: hi[0], top: hi[2], low: lo[2] };
      });
      const wide = new Set([...LM.ear_wide_l, ...LM.ear_wide_r]); this.bi = H.bi.filter(i => !(wide.has(i) && (!close || this.earNear(N.row(V, i)) < 1.45))); this.kd = new N.KDTree(N.take(V, this.bi));
    }
    raw(x, y, z) {
      const q = this.kd.query(x, y, z, 6), V = this.H.v, nn = this.H.n, e = 9e-6 * this.s * this.s; let a = 0, b = 0;
      for (let k = 0; k < 6; k++) { const j = this.bi[q.i[k]] * 3, w = 1 / (q.d[k] * q.d[k] + e); a += w * ((x - V[j]) * nn[j] + (y - V[j + 1]) * nn[j + 1] + (z - V[j + 2]) * nn[j + 2]); b += w; }
      let v = a / b; const d = q.d[0] / this.s; if (v > 0) v = mix(v, q.d[0], ramp(d, 0.015, 0.04));
      if (!this.bare && BRK !== "flowear") for (const { c, r } of this.ears) {
        const u = (x - c[0]) / r[0], w = (y - c[1]) / r[1], t = (z - c[2]) / r[2], k0 = Math.hypot(u, w, t); if (k0 > 3) continue;
        const k1 = Math.hypot(u / r[0], w / r[1], t / r[2]) + 1e-9, el = k0 * (k0 - 1) / k1, K = this.K, m = Math.max(K - Math.abs(v - el), 0) / K; v = Math.min(v, el) - m * m * K * 0.25;
      }
      return v;
    }
    node(i, j, k) { const at = (i * this.n[1] + j) * this.n[2] + k; let v = this.g[at]; if (v !== v) v = this.g[at] = this.raw(this.lo[0] + i * this.h, this.lo[1] + j * this.h, this.lo[2] + k * this.h); return v; }
    // how near an ear: 1 on it, 2 as far off again as it is wide
    earNear(p) { let b = 9; for (const { c, r } of this.ears) b = Math.min(b, Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2])); return b; }
    // p brought onto the skin
    onto(p) { const G = [0, 0, 0]; for (let k = 0; k < 3; k++) { const f = this.at(p, G); p = sub(p, mul(G, f)); } return p; }
    // hair laid close to the head runs round an ear, never over it or through it: p moved off the ear along the head
    round(p) {
      if (BRK === "flowear") return p;
      for (const { c, r } of this.ears) {
        if ((p[1] - c[1]) * sgn(c[1] - this.H.C[1]) > 1.6 * r[1] || (p[1] - this.H.C[1]) * (c[1] - this.H.C[1]) < 0) continue; const u = (p[0] - c[0]) / r[0], t = (p[2] - c[2]) / r[2], l = Math.hypot(u, t);
        if (l < 1.1 && l > 1e-6) { p[0] = c[0] + u / l * 1.1 * r[0]; p[2] = c[2] + t / l * 1.1 * r[2]; }
      }
      return p;
    }
    // the distance at p, and into G (if given) the way straight out from the body there
    at(p, G) {
      const n = this.n, fx = clip((p[0] - this.lo[0]) / this.h, 0, n[0] - 1.001), fy = clip((p[1] - this.lo[1]) / this.h, 0, n[1] - 1.001), fz = clip((p[2] - this.lo[2]) / this.h, 0, n[2] - 1.001);
      const i = fx | 0, j = fy | 0, k = fz | 0, a = fx - i, b = fy - j, c = fz - k;
      const v000 = this.node(i, j, k), v100 = this.node(i + 1, j, k), v010 = this.node(i, j + 1, k), v110 = this.node(i + 1, j + 1, k), v001 = this.node(i, j, k + 1), v101 = this.node(i + 1, j, k + 1), v011 = this.node(i, j + 1, k + 1), v111 = this.node(i + 1, j + 1, k + 1);
      const x00 = mix(v000, v100, a), x10 = mix(v010, v110, a), x01 = mix(v001, v101, a), x11 = mix(v011, v111, a), y0 = mix(x00, x10, b), y1 = mix(x01, x11, b);
      if (G) {
        G[0] = mix(mix(v100 - v000, v110 - v010, b), mix(v101 - v001, v111 - v011, b), c); G[1] = mix(x10 - x00, x11 - x01, c); G[2] = y1 - y0;
        const l = Math.hypot(G[0], G[1], G[2]) + 1e-12; G[0] /= l; G[1] /= l; G[2] /= l;
      }
      return mix(y0, y1, c);
    }
  }

  // ---------- the way hair is combed at a place on the head, for each kind of style ----------
  // returns a direction (its length is how strongly it is meant); n: straight out from the head there
  function combAt(X, p, n, S) {
    if (S.comb) return S.comb(p, n);
    const s = X.s, F = X.flow, out = [0, 0, 0], put = (v, k) => { const t = tangent(v, n); out[0] += t[0] * k; out[1] += t[1] * k; out[2] += t[2] * k; };
    const top = ramp(n[2], 0.05, 0.75), front = ramp(n[0], 0.05, 0.6) * ramp(n[2], -0.15, 0.4);
    const lat = p[1] - X.H.C[1], pw = X.part && !X.parted ? ramp(n[0], -0.5, 0.0) * top : 0, off = pw ? Math.abs(unit(sub(p, X.H.C))[1] - X.partY) : 1; // a parting: the top's front half falls away from its line
    if (S.goal) { // tied hair: pulled straight to its knot or braid, up and over the ear, never across it
      const last = !S.via || S.past, g = sub(last ? S.goal : S.via, p), l = N.norm(g) + 1e-9; put(mul(g, 1 / l), 1.0);
      if (!last && (l < 0.012 * s || p[0] < S.via[0])) S.past = true;
      const far = N.norm(sub(S.goal, p)) / s, mg = far > 0.02 ? X.H.margin(p, X.kind, X.adj) : 9; if (mg < 7) { const c = tangent(sub(X.whorl, p), n), k = 1.7 * (7 - Math.max(mg, 0)) / 7 * ramp(far, 0.02, 0.05) * mix(0.25, 1, ramp((S.sleek ? X.sleek : X.field).earNear(p), 1.3, 2.4)) * (X.parted ? mix(0.3, 1, ramp(Math.abs(p[1] - X.H.C[1]) / s, 0.006, 0.035)) : 1) / (N.norm(c) + 1e-9); for (let q = 0; q < 3; q++) out[q] += c[q] * k; } // combed in from the hairline first, not along it (but along the ear, and away from a parting, or a bare place opens there)
      if (pw && S.apart) put([0, S.side, 0], 0.7 * pw * (1 - ramp(off, 0.05, 0.3))); return out;
    }
    if (F.whorl) { // short hair grows out from the crown's whorl
      const g = sub(p, X.whorl), l = N.norm(g) + 1e-9; put(mul(g, 1 / l), 1); put([0, 0, -1], 0.6 * (1 - top)); put([0, S.side, 0], S.back); if (pw) put([0, S.side, 0], (X.crop ? 0.9 : 1.3) * pw * (1 - ramp(off, 0.15, 0.6))); return out;
    }
    if (pw && n[0] > 0.15 && !S.face) { const mg = X.H.margin(p, X.kind, X.adj); if (mg < 5) { const c = tangent(sub(X.whorl, p), n), k = 1.6 * ramp(n[2], 0.25, 0.6) * ramp(n[2], 0.25, 0.6) * (5 - Math.max(mg, -3)) / 5 / (N.norm(c) + 1e-9); for (let q = 0; q < 3; q++) out[q] += c[q] * k; } } // from a parting it runs along the forehead's edge, never down over it
    put([-1, 0, 0], (F.back + S.back) * (0.25 + 0.75 * top) * (1 - 0.6 * pw)); put([0, S.side, 0], F.aside * top * ramp(Math.abs(lat) / s, 0.012, 0.062) * (1 - pw) + 1.3 * pw); put([0, 0, -1], F.fall * (1 - front));
    return out;
  }

  // ---------- one strand, from its root to its tip ----------
  // S: { p0 root on the skin, side, back, len, tz (stops below this height), up (how much hair lies under it, per metre of
  //      scalp it has crossed), base (its height at the root), rise (how it lifts off the root), kick (its tip's lift), goal
  //      and reach (tied hair), turn (metres it takes to turn), fore (front or back of the shoulder), d0 and hang (it leaves
  //      a knot already hanging) }
  function grow(X, S) {
    const F = S.sleek ? X.sleek : X.field, s = X.s, st = STEP * s, p1 = S.sleek ? F.round(F.onto(S.p0)) : S.p0.slice(), P = [p1.slice()], O = [S.hang ? S.base * s : 0], A = [S.hang ? 1 : 0], G = [0, 0, 0], L = Math.ceil(S.len / STEP); let p = p1, d = S.d0 ? unit(S.d0) : null, on = 0, loose = !!S.hang, rest = 0;
    const chin = X.chin, ear = X.earFront + 0.016 * s;
    for (let i = 0; i < L; i++) {
      F.at(p, G); const n = G.slice(); let lie = n, ease = 0, near = 0; // which way is out, for the comb: the head's own way, not the ear's
      if (!S.goal) { const e = F.earNear(p); if (e < 2.4) { const k = ramp(e, 1.3, 2.4); ease = 0.75 * (1 - k) * ramp(i, 1, 5); const u = unit(sub(p, X.H.C)); lie = unit([mix(u[0], n[0], k), mix(u[1], n[1], k), mix(u[2], n[2], k)]); } }
      const hold = BRK === "flowhang" ? 1 : loose ? 0 : S.goal || S.stay ? 1 : S.face ? ramp(lie[2], -0.8, -0.45) : ramp(lie[2], -0.32, 0.0); if (hold < 0.02) loose = true;
      const c = hold > 0 ? combAt(X, p, lie, S) : [0, 0, 0]; let want = [c[0] * hold, c[1] * hold, c[2] * hold - (1 - hold)];
      if (hold < 1 && BRK !== "flowhang") { // hanging: straight down, off the face, and off the shoulders to the front or the back
        const f = F.at(p); near = 1 - ramp(f, 0.012 * s, 0.03 * s);
        if (p[2] < X.brow && p[2] > chin - 0.02 * s && p[0] > ear && !S.face && BRK !== "flowface") want[0] -= clip((p[0] - ear) / (0.01 * s), 0, 1.2);
        if (S.auto && near > 0 && p[2] < chin + 0.03 * s) { S.auto = false; S.fore = p[0] > X.ridge ? 1 : -1; } // it goes the way it is already falling: in front of the shoulder or behind it
        if (near > 0 && p[2] < chin + (S.face ? -0.05 : 0.03) * s) { const t = tangent([S.fore * 1.1, 0, -1], n); if (t[1] * S.side > 0) t[1] *= S.face ? 0 : 0.12; /* held from above, it does not slide off outward */ want = add(mul(want, 1 - near), mul(t, near)); }
      }
      want = unit(want); if (!d) d = unit(tangent(want, n));
      const k = clip(STEP / (S.goal ? Math.min(S.turn, 0.5 * N.norm(sub(S.goal, p)) / s) : S.turn), 0, 1); d = unit([mix(d[0], want[0], k), mix(d[1], want[1], k), mix(d[2], want[2], k)]);
      const q = add(p, mul(d, st)); if (S.sleek) F.round(q); on += STEP * hold;
      const o = (S.base + S.up * Math.min(on, 0.2) + S.rise * smooth(clip(on / 0.03, 0, 1)) * (1 - 0.6 * ramp(on, 0.05, 0.16)) + (S.kick || 0) * (i / L) ** 2) * s * mix(0.8, 1, hold) * mix(X.sides, 1, ramp((q[2] - X.H.C[2]) / s, 0.05, 0.1));
      const f = F.at(q, G); let m = BRK === "flowskin" ? 0 : o - f; if (m < 0) m *= hold;
      if (ease > 0 && m > 0) for (let r = 0; r < 4 && m > 1e-5; r++) { // falling onto an ear it slides out over it: pushed out sideways, never back up onto the ear's top as on a ledge
        const w = clip(ease / 0.5, 0, 1), v = unit([mix(G[0], lie[0], w), mix(G[1], lie[1], w), mix(G[2], Math.min(lie[2], 0.15), w)]), e = m / Math.max(0.45, dot(v, G)); for (let c2 = 0; c2 < 3; c2++) q[c2] += v[c2] * e; m = o - F.at(q, G);
      } else for (let c2 = 0; c2 < 3; c2++) q[c2] += G[c2] * m;
      if (S.goal && S.behind && N.norm(sub(q, S.goal)) < 0.014 * s) { S.goal = null; S.via = null; } // tucked behind the ear, it falls from there
      else if (S.goal && N.norm(sub(q, S.goal)) < S.reach * s) { P.push(S.goal.slice()); O.push(o); A.push(0); break; }
      d = unit(sub(q, p)); if (S.stay && F.earNear(q) < 1.04) break; /* a short hair ends where it meets the ear */ P.push(q); O.push(o); A.push(Math.max(1 - hold, ease)); p = q; // (over an ear it is drawn straight too)
      if (S.inner && near > 0.5 && q[2] < chin) break; // the hair underneath ends where it meets a shoulder
      if (S.face && near > 0.5 && q[2] < chin - 0.04 * s && ++rest > S.lies / STEP) break; // a beard lies on the chest only as far as it is long
      if (q[2] < (S.stop ? S.stop(q) : S.tz + (near > 0.4 && q[2] < chin - 0.02 * s ? 0.03 * s : 0))) break; // (a tip that has come to rest does not creep on along the shoulder)
    }
    return { P: N.fromRows(P), O: Float64Array.from(O), A: Float64Array.from(A), on };
  }

  // a strand that doubles back on itself: hair never turns more than 60 degrees within 2 cm (a short one within 1) once it has settled
  function kinkAt(P) {
    const m = P.length / 3, h = m < 15 ? 2 : 5; if (m < 6) return -1; const dir = i => unit([P[(i + h) * 3] - P[i * 3], P[(i + h) * 3 + 1] - P[i * 3 + 1], P[(i + h) * 3 + 2] - P[i * 3 + 2]]);
    for (let i = 0; i + 2 * h < m; i++) if (dot(dir(i), dir(i + h)) < KINK) return i + h; return -1;
  }
  const kinked = P => BRK !== "flowkink" && kinkAt(P) >= 0;
  // the settled strand: drawn straight by its own weight between the places that hold it (the head, the shoulders), so
  // it sweeps down onto a shoulder and never drops onto it and turns. free: how freely each point hangs (0 held on the
  // head, 1 hanging; left out, all of it eases a little); reach: how many points away it is drawn from
  function settle(X, P, O, rounds, free, reach, sleek) {
    const F = sleek ? X.sleek : X.field, m = P.length / 3, G = [0, 0, 0], q = [0, 0, 0], h0 = reach || 1; if (m < 8) return P; let A = P;
    for (let r = 0; r < rounds; r++) {
      const B = Float64Array.from(A);
      for (let i = 2; i < m - 1; i++) {
        const e = free ? free[i] : 1; if (e < 0.02) continue; const h = Math.min(h0, i, m - 1 - i), k0 = 0.5 * e;
        for (let k = 0; k < 3; k++) q[k] = A[i * 3 + k] * (1 - k0) + k0 * 0.5 * (A[(i - h) * 3 + k] + A[(i + h) * 3 + k]);
        if (sleek) F.round(q); const f = F.at(q, G), o = O[i] * 0.9; if (f < o) for (let k = 0; k < 3; k++) q[k] += G[k] * (o - f);
        for (let k = 0; k < 3; k++) B[i * 3 + k] = q[k];
      }
      // the tip only keeps clear of what it lies on, and follows the way the hair ran
      for (let k = 0; k < 3; k++) q[k] = 0.5 * A[(m - 1) * 3 + k] + 0.5 * (2 * B[(m - 2) * 3 + k] - B[(m - 3) * 3 + k]);
      const fe = F.at(q, G), oe = O[m - 1] * 0.9; if (fe < oe) for (let k = 0; k < 3; k++) q[k] += G[k] * (oe - fe);
      for (let k = 0; k < 3; k++) B[(m - 1) * 3 + k] = q[k];
      A = B;
    }
    return A;
  }

  // ---------- a card along a path: rounded across, wide in the middle of its length, its points where the path bends ----------
  // the path cut down to n points, kept where it bends most
  function fewer(P, n, tol, A) {
    const m = P.length / 3; if (m <= n) return Int32Array.from({ length: m }, (_, i) => i); const keep = [0, m - 1];
    const off = (a, b, i) => { let t = 0, l = 0; const d = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), e = [0, 1, 2].map(k => P[i * 3 + k] - P[a * 3 + k]); for (let k = 0; k < 3; k++) { t += d[k] * e[k]; l += d[k] * d[k]; } t = clip(t / (l + 1e-15), 0, 1); return Math.hypot(e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t); };
    while (keep.length < n) {
      let bd = 0, bi = -1; for (let j = 1; j < keep.length; j++) for (let i = keep[j - 1] + 1; i < keep[j]; i++) { const e = off(keep[j - 1], keep[j], i) * (A && A[i] < 0.5 ? 2.2 : 1) + 2e-5 * (keep[j] - keep[j - 1]); if (e > bd) { bd = e; bi = i; } }
      if (bi < 0 || bd < tol) break; keep.push(bi); keep.sort((a, b) => a - b);
    }
    return Int32Array.from(keep);
  }
  const TILES = 8;
  // opt: { w (half width), tile, segs, bulge (how round), roll (radians), shade(i, t, len), three (points across: 3 or 2), flip }
  function card(X, P, opt) {
    const F = opt.on || X.field, idx = fewer(P, opt.segs + 1, 0.0004 * X.s, opt.bend), m = idx.length, al = N.arcLength(P), L = al[al.length - 1], Q = N.take(P, idx), T = new Float64Array(m * 3);
    for (let i = 0; i < m; i++) { const j = idx[i], a = Math.max(0, j - 2), b = Math.min(P.length / 3 - 1, j + 2); T.set(unit([P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]]), i * 3); }
    const ac = opt.three === false ? [-1, 1] : [-1, 0, 1], w = ac.length, V = new Float64Array(m * w * 3), Nn = new Float64Array(m * w * 3), uv = new Float64Array(m * w * 2), Tt = new Float64Array(m * w * 3), C = new Float64Array(m * w * 3), G = [0, 0, 0]; let last = null;
    for (let i = 0; i < m; i++) {
      const p = N.row(Q, i), t = N.row(T, i), v = al[idx[i]] / L; F.at(p, G);
      // out: straight out from the body, but level with the head's middle line once the hair hangs clear of it
      const ax = unit([p[0] - X.H.C[0] + 0.02 * X.s, p[1] - X.H.C[1], 0]), far = ramp(F.at(p), 0.012 * X.s, 0.04 * X.s); let n = unit([mix(G[0], ax[0], far * 0.6), mix(G[1], ax[1], far * 0.6), mix(G[2], 0.1, far * 0.6)]);
      if (last) n = unit([mix(n[0], last[0], 0.35), mix(n[1], last[1], 0.35), mix(n[2], last[2], 0.35)]); last = n;
      let u = unit(tangent(n, t)), b = N.cross(t, u); const cr = Math.cos(opt.roll || 0), sr = Math.sin(opt.roll || 0), u2 = add(mul(u, cr), mul(b, sr)), b2 = add(mul(b, cr), mul(u, -sr));
      const hw = opt.w(v, al[idx[i]]), sh = opt.shade(v, al[idx[i]], idx[i]);
      for (let j = 0; j < w; j++) {
        const o = i * w + j, a = ac[j], up = opt.bulge * hw * (a === 0 ? 0.5 : -0.5), nn = unit(add(mul(unit(add(mul(u, 0.7), mul(n, 0.3))), 1), mul(b2, a * (opt.round === undefined ? 0.55 : opt.round))));
        for (let k = 0; k < 3; k++) { V[o * 3 + k] = p[k] + b2[k] * a * hw + u2[k] * up; Nn[o * 3 + k] = nn[k]; Tt[o * 3 + k] = t[k]; C[o * 3 + k] = clip(sh * (opt.tint ? opt.tint[k] : 1), 0, 1); }
        const uu = (a * (opt.flip ? -1 : 1) + 1) / 2; uv[o * 2] = (opt.tile + 0.02 + 0.96 * uu) / TILES; uv[o * 2 + 1] = v;
      }
    }
    const Fc = []; for (let i = 0; i < m - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; Fc.push(a, b, c, b, d, c); }
    return { V, F: Int32Array.from(Fc), uv, T: Tt, C, N: Nn, A: Float64Array.from({ length: m * w }, (_, i) => uv[i * 2 + 1]) };
  }
  // a round lock or strand: a tube with the strand picture round it. w, h: half width and half thickness a point; Up: the
  // side its thickness lies along; ends closed to a point
  function tube(P, Up, w, h, ring, tile, shade, every) {
    const m = P.length / 3, [T, Nn, B] = HD.frames(P, Up), cols = ring + 1, V = [], NV = [], uv = [], Tt = [], C = [], F = [], A = [], al = N.arcLength(P), L = al[m - 1];
    for (let i = 0; i < m; i++) for (let j = 0; j < cols; j++) {
      const a = 2 * Math.PI * j / ring, c = Math.cos(a), sn = Math.sin(a), n = unit([0, 1, 2].map(k => B[i * 3 + k] * c * h[i] + Nn[i * 3 + k] * sn * w[i]));
      for (let k = 0; k < 3; k++) { V.push(P[i * 3 + k] + B[i * 3 + k] * c * w[i] + Nn[i * 3 + k] * sn * h[i]); NV.push(n[k]); Tt.push(T[i * 3 + k]); C.push(clip(shade(i, a, sn), 0, 1)); }
      const x = j / ring * 2, tri = x > 1 ? 2 - x : x; uv.push((tile + 0.03 + 0.94 * tri) / TILES, every ? Math.min(0.995, al[i] / every) : al[i] / L); A.push(al[i] / L);
    }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < ring; j++) { const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1; F.push(a, c, b, b, c, d); }
    return { V: Float64Array.from(V), F: Int32Array.from(F), uv: Float64Array.from(uv), T: Float64Array.from(Tt), C: Float64Array.from(C), N: Float64Array.from(NV), A: Float64Array.from(A) };
  }

  // hair that runs flatter than 30 degrees under level for 2 cm while it is clear of the body: held out by nothing
  function flies(X, P) {
    const s = X.s, m = P.length / 3; if (BRK === "flowstray") return false;
    for (let i = 0; i + 5 < m; i++) { const p = N.row(P, i), q = N.row(P, i + 5); if (p[2] > X.earLow || X.field.at(p) < 0.0165 * s || X.field.at(q) < 0.0165 * s) continue; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1.68 * (p[2] - q[2])) return true; } return false;
  }

  // ---------- the hair's dark inside: the scalp lifted under the locks, set back from the hairline so its edge never shows ----------
  function scalp(X, inside, high, shade, most, outline, stray) {
    const H = X.H, v = H.v, mg = outline || H.margins(v, X.kind, X.adj), tri = H.tri, F0 = [], keep = new Uint8Array(H.count); for (let i = 0; i < H.count; i++) keep[i] = H.body[i] && mg[i] > inside ? 1 : 0;
    for (let t = 0; t < tri.length; t += 3) { const a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (H.body[a] && H.body[b] && H.body[c] && (keep[a] || keep[b] || keep[c])) F0.push(a, b, c); }
    const used = N.uniqueInts(F0), rm = new Int32Array(H.v.length / 3).fill(-1); used.forEach((u, i) => { rm[u] = i; });
    const [V0, N0, M, Fc] = N.isoClip(N.take(v, used), N.take(H.n, used), Float64Array.from(used, i => mg[i] - inside), Int32Array.from(F0, x => rm[x]), 0.0), hi = Float64Array.from(M, (m, i) => high(N.row(V0, i), m));
    let V = V0.map((x, i) => x + N0[i] * hi[(i / 3) | 0]), Nn = N.normRows(Float64Array.from(N0), 1e-12), F = Int32Array.from(Fc);
    if (F.length / 3 > most) { const d = D.decimate(V, F, most, Nn, (stray || 0.0007) * X.s); V = N.take(V, d.keep); Nn = N.take(Nn, d.keep); F = Int32Array.from(d.F); }
    return { V, F, C: new Float64Array(V.length).fill(shade), N: Nn };
  }

  // ---------- a braid: three strands, each going over and under the others ----------
  // half: its half width (m) a point of P; Up: straight out from the head
  function plait(X, P0, half, Up0, base) {
    const s = X.s, al0 = N.arcLength(P0), L = al0[al0.length - 1], hm = N.median(half), pitch = 4.7 * hm, per = X.fine >= 1 ? 7 : X.fine > 0.6 ? 6 : 5, sides = X.fine >= 1 ? 5 : 4, n = Math.max(8, Math.round(L / pitch * per) + 1), at = linspace(0, L, n), pick = (A, w) => { const o = new Float64Array(n * w), m = al0.length, f = new Float64Array(m); for (let k = 0; k < w; k++) { for (let i = 0; i < m; i++) f[i] = A[i * w + k]; const g = N.interpAll(at, al0, f); for (let i = 0; i < n; i++) o[i * w + k] = g[i]; } return o; };
    const P = pick(P0, 3), Up = N.normRows(pick(Up0, 3), 1e-12), hw = pick(half, 1), [, Nn, B] = HD.frames(P, Up), out = [];
    for (let k = 0; k < 3; k++) {
      const Q = new Float64Array(n * 3), dep = new Float64Array(n);
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * (at[i] / pitch + k / 3), x = 0.50 * Math.sin(a), z = 0.30 * Math.sin(2 * a); dep[i] = z / 0.30; for (let q = 0; q < 3; q++) Q[i * 3 + q] = P[i * 3 + q] + (B[i * 3 + q] * x + Nn[i * 3 + q] * z) * hw[i]; }
      const w = hw.map(x => x * 0.50), h = hw.map(x => x * 0.40);
      out.push(tube(Q, Nn, w, h, sides, 6, (i, a, sn) => base * (0.74 + 0.17 * dep[i] + 0.15 * sn)));
    }
    return out;
  }

  // ---------- the strand picture: eight strips side by side, each drawn strand by strand ----------
  // 0, 1 full locks; 2, 3 locks that part into points; 4 a few loose hairs; 5 hair at the hairline (its roots start one by
  // one, so the edge is soft); 6 full strands with no cut-out (braids, knots, ropes); 7 a thin braid, drawn (42 crossings down the strip)
  const STRIPS = [
    { n: 95, tips: 2, back: 0.86, pinch: 0.62, end: [0.9, 1.0] }, { n: 95, tips: 3, back: 0.8, pinch: 0.55, end: [0.84, 1.0] },
    { n: 75, tips: 4, back: 0.62, pinch: 0.7, end: [0.76, 1.0] }, { n: 70, tips: 5, back: 0.5, pinch: 0.72, end: [0.7, 1.0] },
    { n: 13, tips: 3, back: 0, pinch: 0.5, end: [0.7, 1.0] }, { n: 80, tips: 4, back: 0, pinch: 0.35, end: [0.6, 1.0], start: 0.16 },
    { n: 120, tips: 0, back: 1, pinch: 0, end: [1, 1] }, { plait: 42 }];
  function strandAtlas(seed, W, Hh) {
    W = W || 128; Hh = Hh || 1024; const rng = R.defaultRng(seed === undefined ? 5 : seed), WW = W * TILES, A = new Float32Array(WW * Hh), S = new Float32Array(WW * Hh).fill(0.72);
    STRIPS.forEach((t, k) => {
      if (t.plait) { // strands crossing left and right in turn, each lit along its middle and dark where it goes under
        const nz = rng.standardNormal(64); for (let r = 0; r < Hh; r++) for (let c = 0; c < W; c++) { const x = (c + 0.5) / W, left = x < 0.5 + 0.09 * Math.sin(2 * Math.PI * t.plait * r / Hh), q = t.plait * r / Hh + (left ? 0.95 * x : 0.5 + 0.95 * (1 - x)), f = q - Math.floor(q), e = Math.sin(Math.PI * f), i = r * WW + k * W + c; A[i] = 1; S[i] = clip(0.42 + 0.46 * Math.pow(e, 0.7) + 0.045 * nz[Math.floor(f * 15) + 16 * (Math.floor(q) & 1) + (left ? 32 : 0)], 0, 1); }
        return;
      }
      const full = t.back === 1, tipX = [], tipV = [], nt = Math.max(1, t.tips); for (let i = 0; i < nt; i++) { tipX.push(full ? 0.5 : 0.5 + (t.tips > 1 ? (i / (t.tips - 1) - 0.5) * 0.62 : 0) + rng.uniform(-0.05, 0.05)); tipV.push(rng.uniform(t.end[0], t.end[1])); }
      tipV[rng.integers(0, nt)] = 1;
      const at = (u, c, v) => { const g = smooth(clip((v - 0.12) / 0.88, 0, 1)) * t.pinch; return u + (tipX[c] + (u - tipX[c]) * 0.12 - u) * g * (0.55 + 0.45 * v); }, tipOf = u => { let b = 0; for (let i = 1; i < nt; i++) if (Math.abs(tipX[i] - u) < Math.abs(tipX[b] - u)) b = i; return b; };
      const paint = (r, x, hw, sh, a) => { const c0 = Math.max(0, Math.floor(x - hw - 1)), c1 = Math.min(W - 1, Math.ceil(x + hw + 1)); for (let c = c0; c <= c1; c++) { const d = Math.abs(c + 0.5 - x), cov = clip(hw + 0.5 - d, 0, 1) * a; if (cov <= 0) continue; const i = r * WW + k * W + c, e = clip(d / (hw + 0.3), 0, 1); S[i] = mix(S[i], sh * (1 - 0.38 * e * e), cov); if (cov > A[i]) A[i] = cov; } };
      // the lock's dark inside, so no light shows through its body
      if (t.back) for (let r = 0; r < Hh; r++) { const v = r / Hh; for (let c = 0; c < nt; c++) { const e = full ? 1 : t.back * tipV[c]; if (v > e || (!full && v < 0.035)) continue; const w = full ? 0.6 : (0.62 / nt + 0.1) * Math.sqrt(1 - Math.min(1, v / e) ** 3) * (1 - 0.25 * v) * (full ? 1 : 0.6 + 0.4 * clip((v - 0.035) / 0.05, 0, 1)); paint(r, W * (full ? 0.5 : at(nt > 1 ? 0.12 + 0.76 * c / (nt - 1) : 0.5, c, v)), W * w, 0.6, 1); } }
      for (let j = 0; j < t.n; j++) {
        const u = full ? rng.uniform(-0.02, 1.02) : clip(0.5 + rng.normal(0, 0.27), 0.04, 0.96), c = tipOf(u), v0 = t.start ? t.start * rng.random() ** 1.3 : full ? 0 : 0.055 * rng.random() ** 1.5, v1 = full ? 1 : tipV[c] * (1 - 0.3 * rng.random() ** 2.2);
        const hw = (t.back || t.start ? rng.uniform(0.8, 1.9) : rng.uniform(1.5, 2.6)) * W / 128, b = 0.76 + 0.19 * (j / t.n) + rng.normal(0, 0.055), wa = rng.uniform(0.002, 0.012), wf = rng.uniform(5, 11), wp = rng.uniform(0, 6.3);
        for (let r = Math.floor(v0 * Hh); r < Math.min(Hh, v1 * Hh); r++) { const v = r / Hh, e = clip((v1 - v) / 0.2, 0, 1), g = clip((v - v0) / 0.05, 0, 1); paint(r, W * (at(u, c, v) + wa * Math.sin(v * wf + wp)), full ? hw : hw * (0.3 + 0.7 * Math.sqrt(e)) * (0.5 + 0.5 * g), b, 1); }
      }
    });
    const rgba = new Uint8ClampedArray(WW * Hh * 4), alpha = new Float32Array(WW * Hh);
    for (let i = 0; i < WW * Hh; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = Math.round(clip(S[i], 0, 1) * 255); const a = Math.round(clip(A[i], 0, 1) * 255); rgba[i * 4 + 3] = a; alpha[i] = a / 255; }
    return { width: WW, height: Hh, rgba, alpha };
  }
  let ATLAS = null; const atlas = () => ATLAS || (ATLAS = strandAtlas());

  // ---------- a whole style ----------
  function context(H, st, LM) {
    const s = H.scale, row = i => N.row(H.v, i), hl = st.hairline, F = new Field(H, !((st.locks.on && !st.locks.from) || (st.ropes && st.ropes.on))), lk = st.locks, vol = (st.body && st.body.volume) || 1;
    const X = { H, s, st, LM, kind: hl.kind, adj: { front: +hl.front, temples: +hl.temples, sideburn: +hl.sideburn, behind_ears: +hl.behind_ears, nape: +hl.nape }, field: F, vol, fine: 1.3,
      chin: row(LM.points.chin)[2], brow: row(LM.points.brow)[2], earFront: Math.max(...F.ears.map(e => e.front)), earLow: Math.min(...F.ears.map(e => e.low)), whorl: row(LM.points.crown), thick: st.body.thickness * vol };
    X.whorl = [X.whorl[0] - 0.018 * s, H.C[1] + 0.006 * s, X.whorl[2] + 0.01 * s];
    // what kind of style it is, read from what its recipe has
    X.tied = !lk.on && ((st.buns || []).length || (st.braids || []).length) ? true : false; X.mop = lk.on && lk.length < 0; X.roped = !!(st.ropes && st.ropes.on); X.crop = !lk.on && !X.tied && !X.roped;
    X.sleek = X.crop ? F : new Field(H, true); X.sleek.bare = true; // hair drawn to a knot or behind the ears: laid on the head itself, going round the ears
    F.bare = X.crop; // a short cut lies on the head right up to the ear and ends there
    X.flow = { back: 0.85, aside: 0.8, fall: 1.15, whorl: X.mop || X.crop };
    if ((lk.on && lk.from) || (st.ropes && st.ropes.on)) Object.assign(X.flow, { back: 1.7, aside: 0.15, fall: 0.8 }); // pushed back off the face
    X.part = BRK === "flowpart" ? "" : st.part || ""; X.partY = PA.partY(X.part); X.ridge = X.field.ears[0].c[0] - 0.026 * s; X.sides = BRK === "flowsides" ? 1 : Math.min(1, Math.pow(vol, -1.1)); // more volume stands the top up, not the sides (they would open over the ears)
    // every lock draws its own numbers, from the style's seed and its area's, so a new draw of one area leaves the others alone
    // (break flowroll: a new draw of one area draws every area anew; break flowsame: another number every time)
    const seedOf = a => (BRK === "flowroll" ? PA.AREAS.reduce((n, q) => n + (st.area[q].seed | 0), 0) : st.area[a].seed | 0);
    X.rngOf = (sort, u, k) => { const a = PA.areaOf(u); return R.defaultRng([st.seed, 911, N.crc32(sort), N.crc32(a), seedOf(a), BRK === "flowsame" ? Math.floor(Math.random() * 1e6) : k]); };
    return X;
  }
  // where a hair can root: places on the skin itself, at least `inside` degrees within the hairline and at most `most`,
  // spread evenly (`spacing` metres apart). The skin is sprinkled once with many places, never on an ear
  function sprinkle(X, mg, seed) {
    const H = X.H, v = H.v, tri = H.tri, ear = X.field.pinna, T = [], sum = []; let all = 0;
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (!H.body[a] || !H.body[b] || !H.body[c] || Math.max(mg[a], mg[b], mg[c]) <= 0 || (ear.has(a) && ear.has(b) && ear.has(c))) continue;
      const e = sub(N.row(v, b), N.row(v, a)), f = sub(N.row(v, c), N.row(v, a)); all += N.norm(N.cross(e, f)) / 2; T.push([a, b, c]); sum.push(all);
    }
    const n = 26000, rng = R.defaultRng([X.st.seed, seed]), out = []; let t = 0;
    for (let i = 0; i < n; i++) {
      const at = (i + rng.random()) / n * all; while (t < sum.length - 1 && sum[t] < at) t++; let x = rng.random(), y = rng.random(); if (x + y > 1) { x = 1 - x; y = 1 - y; }
      const [a, b, c] = T[t], z = 1 - x - y, m = mg[a] * z + mg[b] * x + mg[c] * y; if (m <= 0) continue; const p = [0, 1, 2].map(k => v[a * 3 + k] * z + v[b * 3 + k] * x + v[c * 3 + k] * y); if (Math.abs(X.field.at(p)) < 0.0035 * X.s || seed === 912) out.push([p, m]); // (not the inside of the mouth or nose)
    }
    return out;
  }
  function rootsIn(X, inside, most, spacing, seed, only) {
    if (!X.skin) X.skin = sprinkle(X, X.H.margins(X.H.v, X.kind, X.adj), 912).map(([p, m], k) => [p, m, k]); const keep = [];
    for (const [p, mg] of X.skin) { if (mg < inside || mg > most) continue; const u = unit(sub(p, X.H.C)), [az, el] = HD.azEl(u[0], u[1], u[2]); if ((only && !only(az, el, u)) || (!X.tied && !X.crop && !X.roped && X.field.earNear(p) < 1.1)) continue; keep.push({ u, mg, az, el, p }); }
    if (!keep.length) return []; return Array.from(N.poisson(N.fromRows(keep.map(k => k.p)), spacing * X.s, R.defaultRng([X.st.seed, 912, seed])), i => Object.assign(keep[i], { p: X.field.onto(keep[i].p) }));
  }

  // the sorts of card: how wide (half, m), how bright, which strips of the strand picture, how many steps along it
  const SORTS = {
    main: { w: [0.0075, 0.0115], light: 0.93, tiles: [0, 4], step: 0.031, most: 14 }, under: { w: [0.012, 0.016], light: 0.6, tiles: [0, 2], step: 0.06, most: 7 },
    fine: { w: [0.003, 0.0055], light: 1.0, tiles: [2, 5], step: 0.045, most: 10 }, edge: { w: [0.0035, 0.006], light: 0.9, tiles: [5, 6], step: 0.03, most: 4 },
    tuft: { w: [0.006, 0.0105], light: 0.93, tiles: [0, 4], step: 0.014, most: 4 }, tail: { w: [0.007, 0.0105], light: 0.93, tiles: [0, 4], step: 0.028, most: 10 },
    feed: { w: [0.005, 0.0075], light: 0.92, tiles: [5, 6], step: 0.012, most: 5 },
    beard: { w: [0.0045, 0.0075], light: 0.93, tiles: [0, 4], step: 0.016, most: 9 }, beard_under: { w: [0.009, 0.012], light: 0.55, tiles: [0, 2], step: 0.035, most: 6 },
    beard_fine: { w: [0.0022, 0.0042], light: 1.0, tiles: [2, 5], step: 0.024, most: 7 }, beard_edge: { w: [0.0026, 0.0042], light: 0.9, tiles: [5, 6], step: 0.01, most: 3 } };

  const SHORT = { edge: true, tuft: true, fill: true }; // the short hairs: they end on the head
  SORTS.fill = { w: [0.0065, 0.0095], light: 0.93, tiles: [0, 4], step: 0.02, most: 4 };

  // no bare place on the head: wherever no strand passes over the scalp, a short one is laid the way the hair is combed
  // there, rooted a little before the place (at a parting: at its line) so that its full width covers it
  function fillBare(X, strands, lay, per, line) {
    if (BRK === "nofill") return; const rope = X.roped, H = X.H, s = X.s, C = H.C, cell = 0.012 * s, spots = X.skin.filter(([p, mg]) => mg > 1.2 && !(rope && p[2] < X.field.ears[0].c[2] + 0.012 * s) && X.st.area[PA.areaOf(unit(sub(p, C)))].density > 0.95 && (X.tied || X.st.locks.from || rope || X.field.earNear(p) > 1.25)).map(([p, mg, k]) => { const d = sub(p, C), l = N.norm(d), u = mul(d, 1 / l), [az, el] = HD.azEl(u[0], u[1], u[2]); return { p, mg, u, az, el, l, k }; });
    if (!spots.length) return; const R0 = spots.reduce((a, q) => a + q.l, 0) / spots.length, key = v => Math.floor(v * R0 / cell), grid = new Map(); let done = 0;
    const mark = () => { for (; done < strands.length; done++) { const e = strands[done]; if (e.sort === "under") continue; const q = SORTS[e.sort], thin = q.tiles[1] > 4 || (e.sort === "fill" && e.r.mg < 2.5), w = q.w[0] * s * (thin ? 0.35 : 0.62) * (e.wide || 1), n = e.P.length / 3; for (let i = 0; i < n; i++) { const v = i / (n - 1); if (v < (thin ? 0.08 : 0.04)) continue; /* (the picture of a strand is ragged at its root) */ if (v > 0.9) break; const d = sub(N.row(e.P, i), C), l = N.norm(d); if (l > R0 * 1.7) continue; const u = mul(d, 1 / l), k = [0, 1, 2].map(c => key(u[c])).join(), g = grid.get(k); const r = w * (0.45 + 0.55 * ramp(v, 0.0, 0.16)) * (1 - 0.6 * ramp(v, 0.6, 0.9)); if (g) g.push([u, r]); else grid.set(k, [[u, r]]); } } };
    const bare = q => { const k = [0, 1, 2].map(c => key(q.u[c])); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const g = grid.get((k[0] + a) + "," + (k[1] + b) + "," + (k[2] + c)); if (g) for (const [u, r] of g) if (Math.hypot(u[0] - q.u[0], u[1] - q.u[1], u[2] - q.u[2]) * q.l < r + 0.0022 * s) return false; } return true; };
    for (let pass = 0; pass < 3; pass++) {
      mark(); const open = spots.filter(bare); if (!open.length) return;
      // spread out by each place's own number, not by how many there are, so that new locks in one area leave the rest as it is
      const turn = q => (q.k * 0.6180339887 + pass * 0.37) % 1, gap = 0.0095 * s, cells = new Map(), at = p => p.map(x => Math.floor(x / gap)), picked = open.sort((a, b) => turn(a) - turn(b)).filter(q => {
        const c = at(q.p); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) for (const o of cells.get([c[0] + a, c[1] + b, c[2] + e].join()) || []) if (Math.hypot(o[0] - q.p[0], o[1] - q.p[1], o[2] - q.p[2]) < gap) return false;
        const k = c.join(); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q.p); return true; });
      const roots = picked.map(q => {
        const n = [0, 0, 0]; X.field.at(q.p, n); const S = Object.assign({ p0: q.p, side: sgn(q.u[1] * q.l - (X.part ? X.partY : 0)), back: 0 }, per(q, X.rngOf("fill" + pass, q.u, q.k), X.st.area[PA.areaOf(q.u)])), c = unit(tangent(combAt(X, q.p, n, S), n)); let p = q.p;
        for (let k = 0; k < 6; k++) { const m = add(p, mul(c, -0.0024 * s)); if (H.margin(m, X.kind, X.adj) < 0.6 || (line && line(add(m, mul(c, 0.0034 * s))) !== line(q.p))) break; p = m; }
        p = (X.tied || S.sleek ? X.sleek : X.field).onto(p); const u = unit(sub(p, C)), [az, el] = HD.azEl(u[0], u[1], u[2]); return { u, az, el, p, mg: H.margin(p, X.kind, X.adj), from: q.p, side: S.side, k: q.k };
      });
      lay("fill", roots, (r, rng, ar) => { const S = per(r, rng, ar); return Object.assign(S, { base: 0.0009 + 0.0004 * pass, len: Math.min(S.len || 9, 0.062) }); });
    }
  }

  // no hair through an ear: the smooth lump the hair is laid round is not the ear itself, so any strand that still meets
  // the ear's own surface ends just before it (or is left out, if little of it would be left)
  function offEars(X, strands) {
    if (BRK === "flowear") return; const { H, s } = X, v = H.v, tri = H.tri, ears = X.field.ears.map(e => ({ T: [], lo: [9, 9, 9], hi: [-9, -9, -9], y: sgn(e.c[1] - H.C[1]) }));
    for (let t = 0; t < tri.length; t += 3) if ([0, 1, 2].every(k => X.field.pinna.has(tri[t + k]))) { const T = [0, 1, 2].map(k => N.row(v, tri[t + k])), e = ears.find(q => q.y === sgn(T[0][1] - H.C[1])); e.T.push(T); for (const p of T) for (let k = 0; k < 3; k++) { e.lo[k] = Math.min(e.lo[k], p[k] - 0.001 * s); e.hi[k] = Math.max(e.hi[k], p[k] + 0.001 * s); } }
    const meets = (p, q, [a, b, c]) => { const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = N.cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-18) return false; const o = sub(p, a), u = dot(o, h) / det; if (u < 0 || u > 1) return false; const k = N.cross(o, e1), w = dot(d, k) / det, t = dot(e2, k) / det; return w >= 0 && u + w <= 1 && t >= 0 && t <= 1; };
    for (let i = strands.length - 1; i >= 0; i--) {
      const e = strands[i], m = e.P.length / 3; let at = -1;
      for (let j = 1; j < m && at < 0; j++) { const p = N.row(e.P, j - 1), q = N.row(e.P, j); for (const E of ears) if (![0, 1, 2].some(k => Math.max(p[k], q[k]) < E.lo[k] || Math.min(p[k], q[k]) > E.hi[k]) && E.T.some(t => meets(p, q, t))) { at = j; break; } }
      if (at < 0) continue; if (at < 6 || at < 0.4 * m) strands.splice(i, 1); else for (const [k, w] of [["P", 3], ["O", 1], ["A", 1]]) if (e[k]) e[k] = e[k].slice(0, (at - 1) * w);
    }
  }

  // for a crowd: what share of each sort is kept (the rest, all of it, until the triangles run out)
  const LITE_OFF = sort => LITE[sort] === 0;
  const LITE = { fine: 0, under: 0.35, edge: 0.6, feed: 0.5, beard_fine: 0, beard_under: 0, beard_edge: 0 };
  // the strand picture's average shade where it is drawn (linear light), so plain ribbons are as dark as the drawn ones
  let SHADE = 0; function plainShade() { if (!SHADE) { const a = atlas(); let t = 0, n = 0; for (let i = 0; i < a.alpha.length; i += 7) if (a.alpha[i] >= 0.5) { t += Math.pow(a.rgba[i * 4] / 255, 2.2); n++; } SHADE = t / n; } return SHADE; }

  function build(H, st, LM) {
    const X = context(H, st, LM), { s } = X, lk = st.locks, th = X.thick, strands = [], solids = [], area = u => st.area[PA.areaOf(u)];
    const tzOf = az => X.chin - (lk.length + (lk.back_extra === undefined ? 0.06 : lk.back_extra) * (az / 180) ** 1.5) * s, len0 = STEP * 13;
    const lay = (sort, roots, per) => roots.forEach((r, i) => { const k = r.k === undefined ? i : r.k;
      const rng = X.rngOf(sort, r.u, k), ar = area(r.u); if (rng.random() > ar.density) return; const lat = r.u[1] - (X.part ? X.partY : 0);
      const S = Object.assign({ p0: r.p, side: r.side || sgn(lat + (X.part ? 0 : rng.normal(0, 0.03))), back: rng.normal(0, 0.1 * ar.wander), len: 0.75, tz: -1e9, up: 0.08 * th, base: 0.0006, rise: 0.0055 * th * ar.lift, turn: 0.022, reach: 0.007 }, per(r, rng, ar)); if (S.fore === undefined) { S.fore = r.az < 95 ? 1 : -1; S.auto = true; }
      const g = grow(X, S); if (g.P.length < 15 || (S.goal === undefined && !SHORT[sort] && N.arcLength(g.P)[g.P.length / 3 - 1] < len0 * s)) return;
      if (!SHORT[sort]) g.P = settle(X, settle(X, g.P, g.O, 34, g.A, 5, S.sleek), g.O, 3, null, 1, S.sleek); if (sort === "fill") { const k = kinkAt(g.P); if (k >= 0) { if (k < 5) return; g.P = g.P.slice(0, k * 3); g.O = g.O.slice(0, k); g.A = g.A.slice(0, k); } } else if (sort !== "edge" && kinked(g.P)) return; strands.push(Object.assign({ sort, r, S, rng, wide: ar.width }, g));
    });
    // what the hair is tied to: each knot and braid, made first so the top can be drawn into it
    const ties = [];
    (st.buns || []).forEach(b => ties.push(knotPlace(X, b)));
    X.thin = (st.braids || []).length > 4; const braids = (st.braids || []).map(br => braidPlace(X, br, "bun" in br ? ties[br.bun] : null));
    const goals = ties.length ? ties.map(k => [k.goal]) : X.tied ? braids.map(b => b.goals) : null;
    X.parted = !!goals && goals.length > 1; const goalOf = p => { let best = null, bd = Infinity; for (const g of goals) for (const q of g) { const d = N.norm(sub(q, p)) + (goals.length > 1 && q[1] * p[1] < 0 && Math.abs(q[1]) > 0.01 * s ? 0.05 * s : 0); if (d < bd) { bd = d; best = q; } } return best; };

    const whorl = () => rootsIn(X, 5, 90, 0.0062, 8, (az, el, u) => el > 40 && N.norm(sub(X.whorl, add(H.C, mul(u, N.norm(sub(X.whorl, H.C)))))) < 0.026 * s); // where hair grows outward from the crown it parts from itself: more of it there
    // and a few that lie across the very middle, so its star never shows
    const across = () => rootsIn(X, 5, 90, 0.0052, 9, (az, el, u) => { const d = sub(add(H.C, mul(u, N.norm(sub(X.whorl, H.C)))), X.whorl); return el > 40 && N.norm(d) < 0.019 * s && d[0] < -0.002 * s; });
    const over1 = (r, rng) => { const g = unit([1, 0.5 + rng.normal(0, 0.35), 0]); return { comb: (p, n) => tangent(g, n), len: rng.uniform(0.036, 0.046), base: 0.0034, up: 0.02, rise: 0.0018, kick: 0, turn: 0.02, stay: false, stop: undefined, tz: -1e9 }; };
    let per = null; // how this style's hair lies, for the bare places
    if (X.crop) {
      const L = 0.044, flat = r => ramp(N.norm(sub(r.p, X.whorl)) / s, 0.012, 0.045) * ramp(X.field.earNear(r.p), 1.4, 2.4), o = (r, rng, ar) => ({ len: L * ar.length * mix(0.6, 1.1, ramp(r.el, -5, 48)) * rng.uniform(0.8, 1.15) * mix(0.3, 1, ramp(X.field.earNear(r.p), 1.3, 2.8)), up: 0.1 * th, rise: 0.0035 * th * mix(0.3, 1, flat(r)), kick: 0.0042 * ar.lift * rng.random() * flat(r), turn: 0.012, back: rng.normal(0, 0.24 * ar.wander), stay: true, stop: BRK === "flowcrop" ? undefined : p => mix(X.brow + 0.0045 * s, X.brow - 0.09 * s, ramp(Math.atan2(Math.abs(p[1] - H.C[1]), p[0] - H.C[0]) * DEG, 40, 62)) /* however long, it ends above the brows */ }); per = o;
      lay("tuft", rootsIn(X, 0.6, 90, 0.0092, 1), o); lay("tuft", rootsIn(X, 5, 90, 0.0165, 2), (r, rng, ar) => Object.assign(o(r, rng, ar), { base: 0.0012 + 0.0018 * flat(r), kick: 0.0075 * ar.lift * rng.random() * flat(r) }));
      lay("tuft", rootsIn(X, 0.2, 6, 0.0054, 3, az => az < 105), (r, rng, ar) => Object.assign(o(r, rng, ar), { kick: 0.002 * flat(r), base: 0.0004 })); lay("tuft", whorl(), (r, rng, ar) => Object.assign(o(r, rng, ar), { base: 0.002 })); lay("tuft", across(), (r, rng, ar) => Object.assign(o(r, rng, ar), over1(r, rng)));
    } else if (X.mop) {
      const fr = st.fringe && st.fringe.on ? st.fringe : null, stop = X.brow + (fr ? 0.007 - 0.02 * (fr.length - 1) : 0.02) * s, o = (r, rng, ar) => { const low = tzOf(Math.max(r.az, 70)), hi = BRK === "flowfringe" ? X.brow - 0.03 * s : Math.max(stop, X.brow + 0.004 * s), dz = rng.uniform(0, 0.014) * s; return { stop: p => mix(hi, low, ramp(Math.atan2(Math.abs(p[1] - H.C[1]), p[0] - H.C[0]) * DEG, 52, 74)) + dz, len: 0.26 * ar.length, up: 0.06 * th, rise: 0.0045 * th * mix(0.3, 1, ramp(N.norm(sub(r.p, X.whorl)) / s, 0.012, 0.045)), back: rng.normal(fr ? 0.12 * fr.sweep : 0, 0.13 * ar.wander), stay: r.az < 60, turn: 0.018 }; }; per = o;
      lay("main", rootsIn(X, 1.2, 90, 0.0125, 1), o); lay("fine", rootsIn(X, 6, 90, 0.02, 2), (r, rng, ar) => Object.assign(o(r, rng, ar), { base: 0.0015, back: rng.normal(0, 0.3 * ar.wander) }));
      lay("main", rootsIn(X, 0.4, 7, 0.0088, 4, az => az < 100), (r, rng, ar) => Object.assign(o(r, rng, ar), { base: 0.0003, rise: 0.002 * th })); lay("main", whorl(), o); lay("tuft", across(), (r, rng, ar) => Object.assign(o(r, rng, ar), over1(r, rng)));
      lay("under", rootsIn(X, 1.0, 16, 0.021, 3, az => az > 85), (r, rng, ar) => Object.assign(o(r, rng, ar), { base: 0.0003, up: 0.03, rise: 0 }));
    } else if (X.tied) {
      const o = (r, rng, ar) => Object.assign(drawn(X, r.p, goalOf(r.from || r.p)), { up: 0.026 * th, rise: 0.0025 * th, base: 0.0013 + 0.0012 * rng.random(), turn: 0.022, len: 0.4 }); per = o;
      lay("main", rootsIn(X, 2.6, 90, X.thin ? 0.0086 : 0.0128, 1), o); lay("fine", rootsIn(X, 4, 90, 0.026, 2), (r, rng) => Object.assign(o(r, rng), { base: 0.002 }));
      if (goals.length > 1) lay("edge", rootsIn(X, 1.5, 90, 0.0054, 5, (az, el, u) => Math.abs(u[1]) < 0.034), (r, rng, ar) => Object.assign(o(r, rng, ar), { len: 0.07, base: 0.0008 })); // the parting's own row
      lay("edge", rootsIn(X, 0.1, 3.0, 0.0058, 4), (r, rng, ar) => Object.assign(o(r, rng, ar), { base: 0.0004, len: rng.uniform(0.05, 0.1) }));
    } else {
      const rp = X.roped ? st.ropes : null, only = rp ? az => az < rp.from + 14 : null, dens = 1 / Math.sqrt(clip(th, 0.7, 1.2));
      // hair pushed back off the face: what roots in front of the ears is drawn back over them and falls behind them
      // (the hair at the middle of the forehead straight back over the top, the rest lower and lower down to behind the ear, so no two neighbours part and leave a bare place between them)
      const lower = (r, rng) => clip(ramp(r.az, 12, 80) * (1 - ramp(r.el, 40, 72)) + rng.normal(0, 0.05), 0, 1);
      const tuck = (r, rng) => {
        const sd = r.side || sgn(r.u[1] - (X.part ? X.partY : 0)), e = X.sleek.ears[sd > 0 ? 0 : 1], k = X.part ? Math.max(0.45, lower(r, rng)) : lower(r, rng); if (k < 0.06) return { fore: -1 };
        const low = [e.c[0] - (1.7 + 0.9 * rng.random()) * e.r[0], e.c[1], e.c[2] + (0.4 + 0.5 * ramp(r.el, 5, 60)) * e.r[2]], high = H.onScalp(HD.knotDir(160, 46, sd), 0), g = X.sleek.onto([0, 1, 2].map(q => mix(high[q], low[q], Math.sqrt(k))));
        return Object.assign(drawn(X, r.p, g), { behind: true, fore: -1, side: sd });
      };
      const underRopes = (r, rng) => { const k = lower(r, rng), a = H.onScalp(HD.knotDir(rp.from + mix(44, 26, ramp(r.el, 25, 45)) + 8 * rng.random(), clip(r.el, 16, 80), sgn(r.u[1])), 0), b = H.onScalp(HD.knotDir(168, 66, sgn(r.u[1])), 0); return X.sleek.onto([0, 1, 2].map(q => mix(b[q], a[q], Math.sqrt(k)))); };
      const back = (r, rng) => (lk.from && !rp && r.az < lk.from + 12 && (r.el < 74 || X.part) ? tuck(r, rng) : lk.from ? { fore: -1 } : {});
      const o = (r, rng, ar) => rp ? Object.assign(drawn(X, r.p, underRopes(r, rng)), { up: 0.03 * th, rise: 0.0025 * th, base: 0.0013, len: 0.3 }) : Object.assign(back(r, rng), { tz: tzOf(r.az) + (rng.normal(0, 0.012) - 0.12 * (ar.length / (BRK === "flowgrown" ? 1 : st.topScale || 1) - 1)) * s }); per = (r, rng, ar) => (rp && r.az > rp.from + mix(30, 2, ramp(r.el, 15, 45)) ? { fore: -1, up: 0.02, rise: 0.001, stop: p => p[2] < X.field.ears[0].c[2] } : o(r, rng, ar)); // (between the ropes the hair lies as the ropes do)
      lay("main", rootsIn(X, 2.6, 90, 0.0145 * dens, 1, only), o); lay("fine", rootsIn(X, 3, 90, 0.022 * dens, 2, only), (r, rng, ar) => Object.assign(o(r, rng, ar), { base: 0.001, up: rp ? 0.03 : 0.084 * th, rise: (rp ? 0.0025 : 0.006) * th, back: rng.normal(0, 0.25 * ar.wander) }));
      if (!rp) { lay("under", rootsIn(X, 1.0, 20, 0.021, 3, az => az > (lk.from || 72)), r => Object.assign({ inner: true, base: 0.0003, up: 0.03, rise: 0, tz: tzOf(r.az) + 0.03 * s }, lk.from ? { fore: -1 } : {})); }
      if (X.part) lay("edge", rootsIn(X, 1, 90, 0.007, 5, (az, el, u) => Math.abs(u[1] - X.partY) < 0.03 && u[0] > -0.25), (r, rng) => ({ len: rng.uniform(0.07, 0.11), base: 0.0003 }));
      lay("edge", rootsIn(X, 0.1, 3.0, 0.0058, 4, az => az < 108), (r, rng, ar) => Object.assign(rp ? o(r, rng, ar) : Object.assign(back(r, rng), { up: 0.055 * th, rise: 0.004 * th, back: rng.normal(0, 0.2 * ar.wander) }), { base: 0.0002, len: rng.uniform(0.05, 0.1) }));
      // the hair at the front edge has a second row close behind it, so the edge is deep, not one line
      lay("edge", rootsIn(X, 3, 9, 0.0085, 6, az => az < 100), (r, rng, ar) => Object.assign(rp ? o(r, rng, ar) : Object.assign(back(r, rng), { up: 0.07 * th, back: rng.normal(0, 0.15 * ar.wander) }), { len: rng.uniform(0.09, 0.14) }));
      if (rp) ropes(X, rp, strands, solids);
    }
    if (!X.crop && !X.tied) {
      if (!X.roped && BRK !== "flowlocks") clump(X, strands); // then no wisp of one or two hairs hangs off by itself
      const far = strands.map(e => (SHORT[e.sort] || !e.r ? null : N.row(e.P, Math.round(0.88 * (e.P.length / 3 - 1))))), alone = far.map((p, i) => p && far.reduce((a, q, j) => a + (q && j !== i && N.norm(sub(p, q)) < 0.017 * s ? 1 : 0), 0) < 3);
      // nor does a lock swing out past the ears on its way to a shoulder: it would stand off beside the head like a loop
      const E = X.field.ears, wide = Math.max(...E.map(e => Math.abs(e.c[1] - H.C[1]) + e.r[1])) + 0.018 * s, loop = e => { if (BRK === "flowstray" || !e.r) return false; for (let i = 1; i < e.P.length / 3; i++) { const p = N.row(e.P, i); if (p[2] < E[0].top && p[2] > X.chin && Math.abs(p[1] - H.C[1]) > wide && p[0] > E[0].c[0] - 0.05 * s) return true; } return !SHORT[e.sort] && flies(X, e.P); };
      for (let i = strands.length - 1; i >= 0; i--) if (alone[i] || loop(strands[i])) strands.splice(i, 1);
    }
    if (per) fillBare(X, strands, lay, per, X.parted ? goalOf : X.part ? p => unit(sub(p, H.C))[1] > X.partY : null);
    offEars(X, strands);
    const over = X.over = heights(X, strands);
    ties.forEach((k, i) => knot(X, k, solids, (st.tails || []).some(q => q.bun === i) || (st.braids || []).some(q => q.bun === i)));
    for (const b of braids) braid(X, b, over, strands, solids);
    for (const tl of st.tails || []) tail(X, tl, ties[tl.bun], over, strands, solids);
    if (st.beard && st.beard.on) beard(X, st.beard, strands, solids);
    // the cards, with as many steps along each as the triangle budget allows
    let out; for (let it = 0; it < 7; it++) { out = weave(X, strands, solids); const r = out.headTris / HEAD_BUDGET, b = out.beardTris / BEARD_BUDGET; if ((r <= 1 && b <= 1) || BRK === "flowbudget") break; if (r > 1) X.fine *= Math.min(0.94, 0.985 / r); if (b > 1) X.beardFine = (X.beardFine || 1) * Math.min(0.94, 0.985 / b); }
    out.light = most => light(X, strands, solids, most);
    return out;
  }
  // the same hair light enough for a crowd (hair/crowd.js): the same strands, on the same paths, but fewer and wider, each
  // a plain ribbon that narrows to its point by its shape (no strand picture). most: { hair, beard } triangles
  function light(X, strands, solids, most) {
    const was = { fine: X.fine, beardFine: X.beardFine, top: X.top }, lite = { hair: 1, beard: 1, ends: new Set() }; let out;
    // the hair that hangs lowest is always kept, so the crowd's beard and fall end where the cast's do
    const tip = e => e.P[e.P.length - 1], hang = strands.filter(e => !SHORT[e.sort] && !LITE_OFF(e.sort)); for (const own of [e => e.group === "beard", e => e.group !== "beard" && e.r && e.r.az >= 90, e => e.group !== "beard" && e.r && e.r.az < 90]) hang.filter(own).sort((a, b) => tip(a) - tip(b)).slice(0, 3).forEach(e => lite.ends.add(e)); Object.assign(X, { fine: 0.5, beardFine: 0.5, top: null, lite });
    for (let it = 0; it < 14; it++) {
      out = weave(X, strands, solids); const r = out.headTris / most.hair, b = out.beardTris / most.beard; if ((r <= 1 && b <= 1) || BRK === "flowcrowd") break;
      if (r > 1) lite.hair *= clip(0.98 / r, 0.6, 0.96); if (b > 1) lite.beard *= clip(0.98 / b, 0.6, 0.96);
    }
    Object.assign(X, was, { lite: null });
    return out;
  }

  // tied hair on its way to its knot or braid: hair rooted in front of an ear is drawn over the top of the ear and down
  // behind it, never across it
  function drawn(X, p, goal) {
    const s = X.s, S = { goal, reach: 0.008, sleek: true }, one = X.part && !X.parted && Math.abs(goal[1] - X.H.C[1]) < 0.03 * s, py = one ? X.H.C[1] + sgn(unit(sub(p, X.H.C))[1] - X.partY) : p[1], e = X.sleek.ears.reduce((a, b) => (Math.abs(b.c[1] - py) < Math.abs(a.c[1] - py) ? b : a)); if (p[0] < e.c[0] || goal[0] > e.c[0] || goal[2] > e.top + 0.03 * s) return S;
    if (one) { // parted: down its own side of the head first, over the ear, then back (less so the nearer the ears it roots)
      const k = ramp(p[0] - e.c[0], 0, 0.05 * s), far = X.H.onScalp(HD.knotDir(150, 40, sgn(e.c[1] - X.H.C[1])), 0), up = 0.014 + 0.5 * clip((p[2] - e.top) / s, -0.01, 0.09), lo = [e.c[0] - 0.4 * e.r[0], e.c[1], e.top + up * s]; S.side = sgn(py - X.H.C[1]); S.apart = true;
      S.via = X.sleek.onto([0, 1, 2].map(q => mix(far[q], lo[q], k))); return S;
    }
    let near = 9; for (let i = 0; i <= 20; i++) { const q = add(mul(p, 1 - i / 20), mul(goal, i / 20)); near = Math.min(near, Math.hypot((q[0] - e.c[0]) / e.r[0], (q[2] - e.c[2]) / e.r[2])); }
    if (near < 1.7) { // (the middle of the forehead goes back over the top, the hair beside it lower and lower down to over the ear, so no two neighbours part)
      const lo = [e.c[0] - 0.4 * e.r[0], e.c[1], e.top + (0.014 + 0.5 * clip((p[2] - e.top) / s, -0.01, 0.05)) * s], az = Math.atan2(Math.abs(p[1] - X.H.C[1]), p[0] - X.H.C[0]) * DEG, k = Math.abs(goal[1] - X.H.C[1]) < 0.03 * s ? Math.sqrt(ramp(az, 2, 52)) : 1, hi = X.H.onScalp(HD.knotDir(125, 78, sgn(p[1] - X.H.C[1])), 0);
      S.via = X.sleek.onto([0, 1, 2].map(q => mix(hi[q], lo[q], k)));
    } return S;
  }

  // every strand made a card and every solid its pieces, at the detail X.fine
  function weave(X, strands, solids) {
    const { H, s, th } = Object.assign({ th: X.thick }, X), rec = [], counts = {}, cards = []; let head = 0, face = 0;
    const put = (c, src, g) => { cards.push([c, src, g]); if (g === "beard") face += c.F.length / 3; else head += c.F.length / 3; };
    const lite = X.lite; let nth = 0;
    for (const e of strands) {
      const q = SORTS[e.sort], rng = R.defaultRng([X.st.seed, 913, Math.floor(e.rng.state0 = e.rng.state0 === undefined ? e.rng.random() * 1e9 : e.rng.state0)]), src = rec.length, L = N.arcLength(e.P), Lt = L[L.length - 1]; rec.push({ kind: e.kind || (SHORT[e.sort] || e.sort === "feed" || X.tied ? "cap" : e.sort === "under" ? "locks_in" : "locks"), P: e.P, w: new Float64Array(L.length), lift: null }); counts[e.sort] = (counts[e.sort] || 0) + 1;
      let kept = 1; if (lite) { kept = (e.group === "beard" ? lite.beard : lite.hair) * (LITE[e.sort] === undefined ? 1 : LITE[e.sort]); if ((++nth * 0.6180339887) % 1 >= kept && !lite.ends.has(e)) continue; }
      const bd = e.group === "beard", tone = 1 + rng.normal(0, 0.085), hue = rng.normal(0, 0.035), omax = (bd ? 0.009 / th : X.tied ? 0.007 : X.crop ? 0.014 : 0.015) * th * s, fine = bd ? X.beardFine || 1 : X.fine;
      const deep = i => e.lit !== undefined ? e.lit : 0.66 + 0.34 * clip(e.O[i] / omax, 0, 1), grown = 0.035 * s, W = rng.uniform(q.w[0], q.w[1]) * s * (e.wide || 1) * (e.scale || 1), long = bd ? clip(Lt / (0.03 * s), 0.5, 1) : clip(Lt / (0.16 * s), e.S && e.S.goal && e.sort === "main" ? 0.75 : 0.35, 1), end = e.S && e.S.goal ? 0.5 : 0.35;
      const more = lite ? Math.min(2.2, 1.15 * Math.pow(kept, -0.55)) : 1, w = v => W * more * (0.45 + 0.55 * ramp(v, 0, 0.16)) * long * (1 - (lite ? 0.9 : end) * ramp(v, lite ? 0.45 : 0.55, 1)), segs = Math.max(SHORT[e.sort] || bd ? 2 : 3, Math.round(clip(Lt / (q.step * (X.tied && e.sort !== "tail" ? 0.72 : 1) * s), 2, q.most) * fine));
      put(card(X, e.P, { w, tile: X.thin && e.sort === "main" ? rng.integers(0, 2) : e.sort === "fill" && e.r.mg < 2.5 ? 5 : rng.integers(q.tiles[0], q.tiles[1]), segs, bulge: X.tied && e.sort !== "tail" ? 0.12 : e.sort === "main" || e.sort === "tail" ? 0.45 : 0.25, roll: rng.normal(0, e.sort === "fine" ? 0.3 : 0.13), three: !lite && fine > 0.62 && (e.sort === "tail" || ((e.sort === "main" || e.sort === "beard") && e.O[e.O.length - 1] > omax * 0.45)), flip: rng.random() < 0.5, tint: [1 + hue, 1, 1 - hue], bend: e.A, on: e.S && e.S.sleek ? X.sleek : null,
        shade: (v, a, i) => q.light * tone * deep(i) * mix(0.62, 1, ramp(a, 0, bd ? 0.012 * s : grown)) * (0.92 + 0.16 * v) }), src, e.group || sideOf(H, e.sort === "edge" || X.tied || X.crop ? [H.C[0], H.C[1], 9] : N.row(e.P, (e.P.length / 3) >> 1)));
    }
    for (const b of solids) { const src = b.path ? rec.length : -1; if (b.path) rec.push(b.path); for (const c of b.make()) put(c, src, b.group); counts[b.name] = (counts[b.name] || 0) + 1; }
    const top = X.top || (X.top = scalp(X, X.crop ? 1.0 : X.mop ? 2.6 : 4.6, (p, m) => (0.0003 + 0.0004 * ramp(m, 0, 4)) * s + (X.tied ? 0.25 : 0.5) * ramp(m, 0, 10) * (X.parted || X.part ? ramp(Math.abs(X.parted ? p[1] - H.C[1] : unit(sub(p, H.C))[1] * 0.1 * s - X.partY * 0.1 * s) / s, 0.004, 0.022) : 1) * Math.max(0, X.over.cover(p) - 0.0015 * s), 0.46, lite ? 240 : 600)), res = assemble(X, cards, top, rec, counts); res.headTris = head + top.F.length / 3; res.beardTris = face; return res;
  }
  function sideOf(H, p) { if (p[2] > H.C[2] + 0.02 * H.scale) return "crown"; const x = p[0] - H.C[0], y = p[1] - H.C[1], az = Math.atan2(y, x) * DEG; return Math.abs(az) >= 135 ? "back" : y > 0 ? "left" : "right"; }

  // how high the loose hair stands off the body round a place (the owner's rule: a braid lies on top of the loose hair)
  function heights(X, strands) {
    const s = X.s, cell = 0.012 * s, M = new Map(), key = (a, b, c) => a + "," + b + "," + c, G = [0, 0, 0];
    for (const e of strands) for (let i = 0; i < e.P.length / 3; i += 2) { const p = N.row(e.P, i), k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)); if (!M.has(k)) M.set(k, []); M.get(k).push([p, (e.S && e.S.sleek ? X.sleek : X.field).at(p), i * STEP]); }
    const high = (p, wide) => {
      let best = 0; X.field.at(p, G); const a = Math.floor(p[0] / cell), b = Math.floor(p[1] / cell), c = Math.floor(p[2] / cell);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) for (const [q, f] of M.get(key(a + i, b + j, c + k)) || []) { const d = sub(q, p), o = dot(d, G); if (Math.hypot(d[0] - G[0] * o, d[1] - G[1] * o, d[2] - G[2] * o) < wide && f > best) best = f; }
      return best;
    };
    // how high the hair that has already run some way passes over a place: the sixth highest, so one stray lock says nothing
    // (0 where little but roots is there: the dark inside must stay under those)
    high.cover = p => {
      const h = [], a = Math.floor(p[0] / cell), b = Math.floor(p[1] / cell), c = Math.floor(p[2] / cell);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const [q, f, on] of M.get(key(a + i, b + j, c + k)) || []) if (on > 0.035 && Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.016 * s) h.push(f);
      return h.length < 6 ? 0 : h.sort((x, y) => y - x)[5];
    };
    return high;
  }
  // a path lifted so it lies on what is under it: over(p, wide) high, plus `rad` of its own
  function lieOn(X, g, over, rad, wide, reach) {
    let P = g.P; const m = P.length / 3;
    for (let r = 0; r < 3; r++) {
      const h = new Float64Array(m); for (let i = 0; i < m; i++) h[i] = over(N.row(P, i), wide) + rad(i);
      const top = h.map((_, i) => { let b = 0; for (let j = Math.max(0, i - 3); j <= Math.min(m - 1, i + 3); j++) b = Math.max(b, h[j]); return b; }), O = top.map((_, i) => { let a = 0, c = 0; for (let j = Math.max(0, i - 4); j <= Math.min(m - 1, i + 4); j++) { a += top[j]; c++; } return a / c; });
      P = settle(X, P, O.map(x => x / 0.9), 14, reach ? g.A : null, reach || 1);
    }
    return P;
  }
  const upsOf = (X, P) => { const G = [0, 0, 0], o = new Float64Array(P.length); for (let i = 0; i < P.length / 3; i++) { X.field.at(N.row(P, i), G); o.set(G, i * 3); } return o; };

  // ---------- braids ----------
  // where a braid runs: from the scalp (`rise` degrees higher, plaited down along the head to where it falls) or from a knot
  function braidPlace(X, br, from) {
    const { H, s } = X, side = br.side || (from ? from.side : 1), size = br.size || 1, r = 0.0088 * size * s, rise = br.rise || 0, front = !from && br.around < 90, back = !from && br.around >= 160;
    const S = { side, back: front ? -0.3 : 0, len: br.length + rise * RAD * 0.1, tz: -1e9, up: 0.015, base: 0.0035, rise: 0.002, turn: 0.03, fore: front ? 1 : -1, reach: 0 };
    if (from) Object.assign(S, { p0: add(add(from.base, mul(from.ax, 0.3 * from.R)), mul([-0.45, 0, -0.85], 0.75 * from.R)), d0: [-0.5, side * 0.15, -0.8], hang: true, base: 0.012 * size });
    else S.p0 = X.field.onto(H.onScalp(HD.knotDir(br.around, br.up + rise, back ? 1e-6 : side), 0)); // (a back braid starts on the middle line)
    const g = grow(X, S), m = g.P.length / 3; let k = 0; while (k < m && g.A[k] < 0.5) k++; k = clip(k, 3, Math.max(3, Math.round(0.05 / STEP)));
    const goals = []; if (!from) for (let i = 1; i < Math.min(m, k + 2); i++) { const q = N.row(g.P, i); if (i < 3 || (X.thin ? i < 5 : X.field.earNear(q) > 1.55)) goals.push(q); }
    if (!X.tied) g.P = settle(X, g.P, g.O, 60, g.A, 7); // its weight draws it straight between the head and the shoulder
    return { br, g, r, side, size, from, front, back, goals };
  }
  // a braid: widest where it leaves the hair, lying on the loose hair all the way down (the owner's rules), ending in a tie
  // and a small pointed tip that hangs; on loose hair, the hair round its start runs into it
  function braid(X, B, over, strands, solids) {
    const { H, s } = X, { g, r, br, size, front, back } = B, m = g.P.length / 3, rng = R.defaultRng([X.st.seed, 914, Math.round(br.around || 0), B.side > 0 ? 1 : 0]);
    const half = Float64Array.from({ length: m }, (_, i) => { const a = i * STEP, t = i / (m - 1); return r * (1 - 0.3 * t) * (0.72 + 0.62 * ramp(a, 0, 0.012) - 0.34 * ramp(a, 0.014, 0.045)); });
    const P = lieOn(X, g, X.tied || BRK === "flowunder" ? () => 0 : over, i => X.tied ? Math.max(g.O[i] * 0.9, half[i] * 0.9 + 0.001 * s) : half[i] * 0.5, r * 1.2, X.tied ? 0 : 7), Up = upsOf(X, P), group = front ? "front" : back ? "back" : B.side > 0 ? "left" : "right";
    // the tie, and the pointed tip hanging below it (never more than 40 degrees off straight down)
    const e = N.row(P, m - 1); let T = unit(sub(e, N.row(P, m - 4))); const hz = Math.hypot(T[0], T[1]); if (-T[2] < Math.cos(40 * RAD)) { const k = Math.sin(40 * RAD) / (hz || 1); T = [T[0] * k, T[1] * k, -Math.cos(40 * RAD)]; }
    const he = half[m - 1], line = (from, to, n) => N.fromRows(Array.from(linspace(from, to, n), a => add(e, mul(T, a)))), upE = N.row(Up, m - 1), ups = n => N.fromRows(Array.from({ length: n }, () => upE)), tl = (0.022 + 0.012 * size) * s, tq = linspace(0, 1, 6);
    const ends = BRK !== "flowtip"; // (break flowtip: a braid stops at its tie)
    solids.push({ name: "braid", group, path: { kind: "braid", P, w: half, lift: null }, make: () => [...(X.thin || X.lite ? [thinPlait(X, P, half, Up)] : plait(X, P, half, Up, 0.95)),
      endOn(tube(line(-0.004 * s, 0.004 * s, 4), ups(4), [0.86, 0.98, 0.98, 0.86].map(x => x * he), [0.7, 0.82, 0.82, 0.7].map(x => x * he), 6, 6, (i, a, sn) => 0.42 + 0.1 * sn)),
      ...(ends ? [0] : []).map(() => endOn(tube(line(0.003 * s, tl * 0.8, 5), ups(5), Array.from(linspace(0, 1, 5), x => he * 0.72 * (1 - x) ** 0.7 + 0.0001 * s), Array.from(linspace(0, 1, 5), x => he * 0.6 * (1 - x) ** 0.7 + 0.0001 * s), 5, 6, (i, a, sn) => 0.62 + 0.12 * sn))),
      ...(X.lite || !ends ? [] : [0, 1, 2, 3]).map(k => endOn(card(X, line(0.002 * s, tl * [1.15, 1.0, 1.08, 0.95][k], 9), { w: v => he * (0.6 + 0.75 * ramp(v, 0, 0.35)) * (1 - 0.55 * ramp(v, 0.4, 1)), tile: 1 + (k & 1), segs: 3, bulge: 0.6, roll: k * Math.PI / 4 * 1.0, three: false, shade: v => 0.86 + 0.1 * v })))] });
    if (X.tied || B.from) return; // tied hair already runs into it
    const p0 = N.row(P, 0), u0 = unit(sub(p0, H.C)), upv = unit(tangent([0, 0, 1], u0)), sd = N.cross(u0, upv), n = 9;
    for (let k = 0; k < n; k++) { // hair from above and beside it, coming up out of the loose hair and into the braid
      const a = (k + rng.uniform(0.2, 0.8)) / n * Math.PI, d = rng.uniform(0.022, 0.036) * s * Math.sqrt(size), q = X.field.onto(add(p0, add(mul(sd, Math.cos(a) * d), mul(upv, Math.sin(a) * d)))); if (H.margin(q, X.kind, X.adj) < 3) continue;
      const goal = N.row(P, 3), h0 = over(q, 0.006 * s), h1 = X.field.at(goal), Q = new Float64Array(11 * 3), O = new Float64Array(11), G = [0, 0, 0];
      for (let i = 0; i <= 10; i++) { const v = i / 10; let w = add(mul(q, 1 - v), mul(goal, v)); O[i] = mix(h0 * 0.75, h1, v) + 0.0025 * s * Math.sin(Math.PI * Math.min(1, v * 1.25)); for (let c = 0; c < 2; c++) { const f = X.field.at(w, G); w = add(w, mul(G, O[i] - f)); } Q.set(w, i * 3); }
      strands.push({ sort: "feed", kind: "cap", group, P: Q, O, rng, lit: 1, scale: Math.sqrt(size), S: { goal } });
    }
  }
  // a braid's tie and tip follow the braid's own end when it moves (their place along the braid's path is its end)
  function endOn(c) { c.A.fill(1); return c; }

  // ---------- knots ----------
  function knotPlace(X, b) { // where it sits: on the skin, its axis straight out
    const { H, s } = X, base = X.field.onto(H.onScalp(HD.knotDir(b.around, b.up, b.side), 0)), G = [0, 0, 0]; X.field.at(base, G); const ax = unit(G), R0 = 0.0245 * (b.size || 1) * s; return { base, ax, R: R0, side: b.side, goal: add(base, mul(ax, Math.min(0.006 * s, 0.3 * R0))) };
  }
  // a knot of hair: a thick rope of it wound round and up, over a dark heart
  function knot(X, k, solids) {
    const { base, ax, R: Rr } = k, e1 = unit(N.cross(ax, Math.abs(ax[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), e2 = N.cross(ax, e1), turns = 2.35, a0 = 0.6;
    const at = (a, rad, h) => add(add(base, mul(ax, h)), add(mul(e1, Math.cos(a) * rad), mul(e2, Math.sin(a) * rad)));
    solids.push({ name: "knot", group: "crown", make: () => {
      const n = Math.max(20, Math.round(34 * clip(X.fine, 0.6, 1))), P = [], U = [], w = [], h = [];
      for (let i = 0; i < n; i++) { const v = i / (n - 1), a = a0 + turns * 2 * Math.PI * v, rad = Rr * mix(0.66, 0.1, ramp(v, 0.38, 1)), z = Rr * mix(0.3, 0.86, ramp(v, 0.2, 0.95)); P.push(at(a, rad, z)); U.push(unit(sub(P[i], add(base, mul(ax, 0.25 * Rr))))); const t = Rr * 0.4 * (0.55 + 0.45 * ramp(v, 0, 0.12)) * (1 - 0.35 * ramp(v, 0.6, 1)) * (1 + 0.07 * Math.sin(a * 2.3)); w.push(t * 1.08); h.push(t * 0.86); }
      const coil = tube(N.fromRows(P), N.fromRows(U), w, h, X.fine > 0.8 ? 7 : 6, 6, (i, a, sn) => 0.74 + 0.24 * sn), C = [], cu = [], cr = []; for (let i = 0; i < 5; i++) { const v = i / 4; C.push(add(base, mul(ax, Rr * mix(0.02, 0.8, v)))); cu.push(e1); cr.push(Rr * [0.9, 0.98, 0.9, 0.62, 0.05][i]); }
      return [coil, tube(N.fromRows(C), N.fromRows(cu), cr, cr, 8, 6, () => 0.5)]; } });
  }

  // ---------- tails: hair hanging loose from its knot ----------
  function tail(X, tl, K, over, strands, solids) {
    const { s } = X, size = tl.size || 1, R0 = 0.0125 * size * s, rng = R.defaultRng([X.st.seed, 915]), bk = unit(tangent([-1, 0, -0.15], K.ax)), high = K.ax[2] > 0.5;
    const p0 = add(add(K.base, mul(K.ax, 0.35 * K.R)), mul(bk, 0.55 * K.R)), g = grow(X, { p0, d0: add(mul(bk, 1), mul(K.ax, high ? 0.35 : 0.2)), hang: true, side: 1, back: 0, len: tl.length, tz: -1e9, up: 0, base: 0.012 * size + 0.003, rise: 0, turn: 0.035, fore: -1, reach: 0 });
    g.P = settle(X, settle(X, g.P, g.O, 10, g.A, 4), g.O, 4); const P = g.P, m = P.length / 3, Up = upsOf(X, P), [, Nn, B] = HD.frames(P, Up), prof = v => R0 * (0.5 + 0.62 * ramp(v, 0, 0.3)) * (1 - 0.45 * ramp(v, 0.5, 1));
    const mc = Math.max(6, Math.round(m * 0.72)), cp = N.resample(P.slice(0, mc * 3), 9), cu = N.resample(Up.slice(0, mc * 3), 9), cw = Array.from({ length: 9 }, (_, i) => prof(i / 8 * 0.72) * 0.72 * (i === 8 ? 0.15 : 1));
    solids.push({ name: "tail_core", group: "back", path: { kind: "tail", P: P.slice(0, mc * 3), w: new Float64Array(mc), lift: null }, make: () => [tube(cp, cu, cw, cw, 6, 6, () => 0.5)] });
    const n = 24; for (let k = 0; k < n; k++) {
      const a = 2 * Math.PI * (k + rng.uniform(-0.3, 0.3)) / n, tw = rng.normal(0, 0.5), out = k % 3 === 0 ? 1.12 : rng.uniform(0.78, 1.0), mk = Math.max(6, Math.round(m * rng.uniform(0.74, 1.0))), Q = new Float64Array(mk * 3), O = new Float64Array(mk), ph = rng.uniform(0, 6.3), am = rng.uniform(0.001, 0.003) * s;
      for (let i = 0; i < mk; i++) { const v = i / (m - 1), an = a + tw * v, r = prof(v) * out, w = am * ramp(v, 0.2, 0.6) * Math.sin(v * 9 + ph); for (let q = 0; q < 3; q++) Q[i * 3 + q] = P[i * 3 + q] + (B[i * 3 + q] * Math.cos(an) + Nn[i * 3 + q] * Math.sin(an)) * r + B[i * 3 + q] * w; O[i] = 0.0025 * s; }
      strands.push({ sort: "tail", kind: "tail", group: "back", P: settle(X, Q, O, 2), O, rng: R.defaultRng([X.st.seed, 916, k]), lit: Math.sin(a) < -0.3 ? 0.7 : 0.96, scale: Math.sqrt(size), axis: P });
    }
  }

  // ---------- rope locks: the hair matted into round ropes that hang under their own weight ----------
  function ropes(X, rp, strands, solids) {
    const { s } = X, zEnd = X.chin - rp.length * s;
    rootsIn(X, 7, 90, rp.spacing * 1.16, 7, az => az >= rp.from).filter(r => X.field.earNear(r.p) > 1.75).forEach((r, k) => {
      const rng = X.rngOf("rope", r.u, k), sz = rp.size * rng.uniform(0.95, 1.3), side = sgn(r.u[1]), g = grow(X, { p0: r.p, side, back: rng.normal(0, 0.15), len: 0.6, tz: zEnd - (r.az / 180) * 0.04 * s + rng.uniform(-0.022, 0.022) * s, up: 0.085, base: 0.003, rise: 0.004, turn: 0.03, fore: -1, reach: 0 });
      const P = settle(X, settle(X, g.P, g.O, 30, g.A, 5), g.O, 3), m = P.length / 3; if (m < 8 || flies(X, P)) return; const ph = rng.uniform(0, 6.3), tone = 1 + rng.normal(0, 0.07), Up = upsOf(X, P); g.P = P;
      strands.push({ sort: "rope", skip: true, P, O: g.O }); // (only so the rest lies on it)
      solids.push({ name: "rope", group: sideOf(X.H, N.row(P, m >> 1)), path: { kind: "rope_tube", P, w: new Float64Array(m), lift: null }, make: () => {
        const n = X.lite ? 5 : Math.max(7, Math.round(m / 7 * clip(X.fine, 0.5, 1.2))), Q = N.resample(P, n), U = N.resample(Up, n), w = Array.from({ length: n }, (_, i) => { const v = i / (n - 1); return 0.0043 * s * sz * (0.7 + 0.3 * ramp(v, 0, 0.1)) * (1 - 0.25 * v) * (1 + 0.13 * Math.sin(i * 2.1 + ph)) * (v === 1 ? 0.3 : 1); });
        return [tube(Q, U, w, w, X.lite ? 3 : 5, 6, (i, a, sn) => tone * (0.7 + 0.2 * sn) * mix(0.75, 1, i / (n - 1)))]; } });
    });
    for (let i = strands.length - 1; i >= 0; i--) if (strands[i].skip) strands.splice(i, 1);
  }

  // ---------- beards ----------
  const BEARD_BUDGET = 6000;
  // one way of growing for every beard (the owner's rule): only its length and its outline differ. Hair roots all over the
  // beard's outline, sparser and shorter at its edge, and falls the way beard hair does: down the cheeks and a little
  // forward, the moustache out to the sides and down past the corners of the mouth and never over the lips, the chin
  // straight down; past the jaw it hangs. It is longest in the middle, so it comes to a soft point.
  function beard(X, bd, strands, solids) {
    const { H, s } = X, f = BD.face(H), adj = { cheek_curve: bd.cheek_curve, line: "natural", lip_gap: bd.lip_gap === undefined ? 0.0025 : bd.lip_gap, moustache_droop: bd.moustache_droop, shape: bd.shape || "full", natural: true }, MM = 0.001 * s;
    // millimetres inside the outline; a moustache and chin beard stops a little way under the chin
    let front = -1e9; for (let i = 0; i < H.count; i++) if (H.body[i] && Math.abs(H.v[i * 3 + 1] - H.C[1]) < 0.006 * s && Math.abs(H.v[i * 3 + 2] - f.ch[2] - 0.006 * s) < 0.012 * s) front = Math.max(front, H.v[i * 3]);
    const long = Math.max(bd.length, 0.02), hem = p => f.ch[2] - long * (1 - 0.4 * ramp(Math.abs(p[1] - H.C[1]) / s, 0.012, 0.055)) * s; // where the beard's lower edge hangs
    const inside = p => Math.min(BD.gameMargin(H, p, adj, CA.DEFAULTS), p[2] - hem(p) - 0.006 * s, BRK === "flowchest" ? 1 : p[2] - f.ch[2] + 0.034 * s /* never on the chest */, BRK === "flownape" ? 1 : p[0] - f.ex + 0.03 * s /* nor behind the ears, round on the back of the neck */, adj.shape === "mous_chin" ? p[0] - (front - 0.045 * s) : 1) / MM, mg = Float64Array.from({ length: H.count }, (_, i) => (H.body[i] ? inside(N.row(H.v, i)) : -20)), big = ramp(long, 0.03, 0.12), jaw = 0.062 * s, G = [0, 0, 0];
    const skin = sprinkle(X, mg.map(x => x + 6), 921).map(([p]) => [p, inside(p)]), roots = (from, most, spacing, seed, only) => { const k = skin.filter(q => q[1] >= from && q[1] <= most && (!only || only(q[0]))); return k.length ? Array.from(N.poisson(N.fromRows(k.map(q => q[0])), spacing * s, R.defaultRng([X.st.seed, 922, seed])), i => ({ p: X.field.onto(k[i][0]), mg: k[i][1] })) : []; };
    const corner = 0.86 * f.cy; // where the lips have narrowed to the corner of the mouth: past it the moustache runs down into the beard
    const lipTop = p => p[2] > f.mz + 0.001 * s && Math.abs(p[1] - H.C[1]) < 0.036 * s; // the moustache's own ground
    const lip = p => p[2] > f.mz - 0.002 * s && Math.abs(p[1] - H.C[1]) < corner && BRK !== "flowlips" ? f.mz + 0.0036 * s : -1e9; // no hair over the lips
    const comb = (side, wild) => (p, n) => {
      const ay = Math.abs(p[1] - H.C[1]) / s, up = p[2] > f.mz + 0.001 * s, m = up ? 1 - ramp(ay, 0.030, 0.042) : 0; // m: the moustache
      const room = up && ay * s < corner ? ramp(p[2] - f.mz, 0.0042 * s, 0.011 * s) : 1; // near the lip the moustache runs out to the side, along it
      const c = tangent([mix(0.30 * ramp(ay, 0.02, 0.05), 0, m), side * mix(wild, mix(0.8, 0.35, ramp(ay, 0.012, 0.028)) + 0.5 * (1 - room) + wild * room, m), mix(-1, -0.75 * room, m)], n); return mul(c, 1.4);
    };
    const grow1 = (sort, r, k, len, o) => {
      const rng = R.defaultRng([X.st.seed, 923, N.crc32(sort), k]), y = r.p[1] - H.C[1], ay = Math.abs(y) / s, side = Math.abs(y) < 0.004 * s ? (rng.random() < 0.5 ? -1 : 1) : sgn(y), must = lipTop(r.p);
      const mid = (1 - 0.5 * ramp(ay, 0.012, 0.06)) * mix(mix(0.42, 0.7, big), 1, Math.max(ramp(r.p[0], f.ch[0] - 0.05 * s, f.ch[0] - 0.016 * s), 1 - ramp(f.ch[2] - r.p[2], -0.01 * s, 0.012 * s))) /* under the jaw it is shorter */, L = (must ? rng.uniform(0.016, 0.026) + 0.012 * big * ramp(ay, 0.012, 0.025) : len * mid) * rng.uniform(0.8, 1.08) * mix(must ? 0.8 : 0.45, 1, ramp(r.mg, 0, 9));
      if (ay < 0.03 && r.p[2] > Math.max(f.nz - 0.001 * s, f.mz + 0.0125 * s) - (sort === "beard_edge" ? 0.004 * s : 0)) return; /* not on the nose */ const end = hem(r.p) + rng.normal(0, 0.05) * long * s; const S = Object.assign({ p0: r.p, side, back: 0, len: L, tz: Math.min(end, r.p[2] - 0.011 * s), up: 0.07 + 0.04 * big, base: 0.0008, rise: must ? 0.0024 : 0.0035, kick: must ? 0.0012 : 0.0035 * (1 - big) * rng.random(), turn: 0.012, fore: 1, reach: 0, face: true, comb: comb(side, rng.normal(0, 0.16)), lies: 0.6 * Math.max(0, long - 0.1), stop: must ? lip : undefined }, o);
      const g = grow(X, S); if (g.P.length < 12) return; if (!must && L > 0.05) g.P = settle(X, settle(X, g.P, g.O, 12, g.A, 3), g.O, 2); if (kinked(g.P)) return;
      for (let i = 0; i < g.P.length; i += 3) if (Math.abs(g.P[i + 1] - H.C[1]) < corner * 0.97 && Math.abs(g.P[i + 2] - f.mz) < 0.0035 * s && BRK !== "flowlips") return; // never across the lips
      if (BRK !== "flowskin") for (let i = 3; i < g.P.length; i += 3) { const j = H.nearestBody(g.P[i], g.P[i + 1], g.P[i + 2]) * 3; if ((g.P[i] - H.v[j]) * H.n[j] + (g.P[i + 1] - H.v[j + 1]) * H.n[j + 1] + (g.P[i + 2] - H.v[j + 2]) * H.n[j + 2] < -0.0034 * s) return; } // nor into a fold of the skin (under a heavy chin)
      strands.push(Object.assign({ sort, kind: "beard", group: "beard", S, rng, r: null, must }, g));
    };
    const reach = long + 0.006; // (a hair's own length; the chin's hang lowest)
    roots(1.5, 99, 0.0078, 1).forEach((r, k) => grow1("beard", r, k, reach)); roots(0.5, 99, 0.0052, 6, lipTop).forEach((r, k) => grow1("beard", r, 5000 + k, reach, { base: 0.0012 }));
    roots(3, 99, 0.0125, 2).forEach((r, k) => grow1("beard_fine", r, k, reach * 0.95, { base: 0.002, up: 0.09 + 0.04 * big }));
    if (long > 0.05) roots(5, 99, 0.013, 3).forEach((r, k) => { if (r.p[2] < f.mz) grow1("beard_under", r, k, reach * 0.8, { base: 0.0003, up: 0.03, rise: 0 }); });
    roots(-1, 4, 0.0044, 4).forEach((r, k) => grow1("beard_edge", r, k, 0.02, { base: 0.0003, rise: 0.0014 }));
    roots(-3.5, -1, 0.0085, 5).forEach((r, k) => { if ((r.p[2] > f.mz + 0.012 * s && Math.abs(r.p[1] - H.C[1]) > 0.034 * s && r.p[2] < f.nz + 0.03 * s) || r.p[2] < f.ch[2]) grow1("beard_edge", r, 1000 + k, 0.017, { base: 0.0003, rise: 0.001 }); }); // a few stragglers outside the line
    // no bare skin beside the corners of the mouth, where the moustache meets the beard and the dark layer stops short of
    // the lips: where no hair passes over it, one is rooted there, a little above the place
    const beside = p => Math.abs(p[1] - H.C[1]) > 0.8 * f.cy && Math.abs(p[1] - H.C[1]) < f.cy + 0.022 * s && Math.abs(p[2] - f.mz + 0.006 * s) < 0.012 * s;
    if (BRK !== "nofill") for (let pass = 0; pass < 2; pass++) {
      const cell = 0.006 * s, grid = new Map(), key = p => p.map(x => Math.floor(x / cell)); for (const e of strands) if (e.group === "beard" && e.sort !== "beard_under") for (let i = 1; i < e.P.length / 3 * 0.9; i++) { const p = N.row(e.P, i), k = key(p).join(); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([p, SORTS[e.sort].w[0] * 0.45 * s]); }
      const open = skin.filter(([p, m]) => m > -0.6 && beside(p) && ![-1, 0, 1].some(a => [-1, 0, 1].some(b => [-1, 0, 1].some(c => { const k = key(p); return (grid.get([k[0] + a, k[1] + b, k[2] + c].join()) || []).some(([q, r]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < r + 0.0008 * s); }))));
      if (!open.length) break; Array.from(N.poisson(N.fromRows(open.map(q => q[0])), 0.0045 * s, R.defaultRng([X.st.seed, 926, pass])), i => open[i][0]).forEach((q, k) => { const at = X.field.onto(add(q, [0, sgn(q[1] - H.C[1]) * 0.0025 * s, (k & 1 ? 0.001 : 0.002) * s])); grow1("beard", { p: at, mg: Math.max(3, inside(at)) }, 9000 + 1000 * pass + k, reach, { base: 0.0006 }); });
    }
    const mine = strands.filter(e => e.group === "beard" && e.sort !== "beard_edge" && e.sort !== "beard_under" && !e.must); if (long > 0.05) lockUp(X, mine, R.defaultRng([X.st.seed, 924]), 5, 0.6);
    // its dark inside, close to the skin under the hairs
    const rough = BRK === "flowspeck", top = scalp(X, 4, (p, m) => ((rough ? 0.0002 : 0.0005) + 0.002 * ramp(m, 4, 12)) * s, 0.5, rough ? 420 : 740, mg, rough ? 0.0007 : 0.0004 /* thinned by less than it stands off, so no skin comes through */), nv = top.V.length / 3; if (!top.F.length) return;
    const uv = new Float64Array(nv * 2), T = new Float64Array(nv * 3); for (let i = 0; i < nv; i++) { const p = N.row(top.V, i), a = (p[1] - H.C[1]) / (0.03 * s) + 8, q = Math.abs(a - 2 * Math.round(a / 2)); uv[i * 2] = (6.05 + 0.9 * q) / TILES; uv[i * 2 + 1] = clip((f.nz + 0.06 * s - p[2]) / (0.2 * s), 0.01, 0.99); T.set(unit(tangent([0.2, 0, -1], N.row(top.N, i))), i * 3); }
    solids.push({ name: "beard_layer", group: "beard", path: { kind: "beard_shell", P: top.V, F: top.F, w: null, lift: null }, make: () => [X.lite ? plainLayer(X, mg) : Object.assign({}, top, { uv, T, A: new Float64Array(nv) })] });
  }

  // the beard's dark layer for a crowd: out to the beard's edge and nearly as light as the hair, as there are too few
  // ribbons to cover the skin between them; with few triangles
  function plainLayer(X, mg) {
    const s = X.s, top = X.lightTop || (X.lightTop = scalp(X, 1.0, (p, m) => (0.0008 + 0.0022 * ramp(m, 0, 8)) * s, 0.62, 200, mg, 0.003)), n = top.V.length / 3;
    return Object.assign({}, top, { C: top.C.map(x => x / plainShade()), uv: new Float64Array(n * 2), T: Float64Array.from(top.N), A: new Float64Array(n) });
  }

  // neighbours draw together into locks toward their ends, and each lock waves as one (within one area of the head)
  function clump(X, strands) {
    for (const area of PA.AREAS) lockUp(X, strands.filter(e => e.sort !== "edge" && e.sort !== "under" && e.r && PA.areaOf(e.r.u) === area), R.defaultRng([X.st.seed, 917, N.crc32(area), X.st.area[area].seed | 0]), 5.5, 0.62);
  }
  // each: about how many hairs make a lock; draw: how closely they come together at the tip
  function lockUp(X, L, rng, each, draw) {
    const s = X.s, F = X.field, G = [0, 0, 0], at = (P, t) => { const m = P.length / 3; return N.row(P, Math.min(m - 1, Math.round(t * (m - 1)))); }; if (L.length < 3) return;
    const key = L.map(e => at(e.P, 0.75)), n = Math.max(1, Math.round(L.length / each)), pick = [0], d = new Float64Array(L.length).fill(Infinity);
    while (pick.length < n) { const c = key[pick[pick.length - 1]]; let b = 0; for (let i = 0; i < L.length; i++) { d[i] = Math.min(d[i], N.norm(sub(key[i], c))); if (d[i] > d[b]) b = i; } pick.push(b); }
    const near = (i, list) => { let b = 0, bd = Infinity; list.forEach((q, j) => { const e = N.norm(sub(key[i], key[q])); if (e < bd) { bd = e; b = j; } }); return b; };
    for (;;) { const c = new Int32Array(pick.length); L.forEach((e, i) => { c[near(i, pick)]++; }); const few = c.findIndex(x => x < 3); if (few < 0 || pick.length < 2) break; pick.splice(few, 1); } // no lock of one or two hairs hanging alone
    const lock = pick.map(i => ({ P: L[i].P, amp: rng.uniform(0.003, 0.0085) * s, len: rng.uniform(0.12, 0.19) * s, ph: rng.uniform(0, 6.28) }));
    L.forEach((e, i) => {
      const g = lock[near(i, pick)], m = e.P.length / 3, P = Float64Array.from(e.P), al = N.arcLength(e.P), T = N.normRows(N.gradient(e.P), 1e-12);
      for (let j = 1; j < m; j++) {
        const t = j / (m - 1), p = N.row(e.P, j), dd = tangent(sub(at(g.P, t), p), N.row(T, j)), l = N.norm(dd), k = draw * ramp(t, 0.3, 1) * (l < 0.05 * s ? 1 : 0.05 * s / l);
        F.at(p, G); const bn = N.cross(N.row(T, j), G), wv = g.amp * ramp(t, 0.15, 0.6) * Math.sin(2 * Math.PI * al[j] / g.len + g.ph);
        for (let c = 0; c < 3; c++) P[j * 3 + c] += dd[c] * k + bn[c] * wv;
      }
      e.P = settle(X, P, e.O, 4);
    });
  }

  // the pieces in the shape the rest of the tool reads (hair/cards.js build)
  function assemble(X, cards, top, rec, counts) {
    const G = CA.GROUPS, o = { V: [], F: [], uv: [], T: [], C: [], N: [], G: [], R: [], A: [] }; let n = 0;
    for (const [c, src, g] of cards) { const m = c.V.length / 3; for (const k of ["V", "uv", "T", "C", "N", "A"]) o[k].push(c[k]); o.F.push(c.F.map(x => x + n)); o.G.push(new Int32Array(m).fill(G.indexOf(g))); o.R.push(new Int32Array(m).fill(src)); n += m; }
    const all = k => N.concat(o[k]), ci = k => Int32Array.from(N.concat(o[k]));
    return { flow: true, atlas: atlas(), game: {}, fit: {}, log: [], cards: { V: all("V"), F: ci("F"), uv: all("uv"), T: all("T"), C: all("C"), N: all("N"), G: ci("G"), R: ci("R"), A: all("A") }, counts, sol: null, info: { rec }, top, rec };
  }

  // a thin braid: one round cord with the braid drawn on it (many small braids would cost too much plaited one by one)
  function thinPlait(X, P, half, Up) {
    const L = N.arcLength(P), len = L[L.length - 1], n = Math.max(6, Math.round(len / (0.0115 * X.s) * clip(X.fine, 0.7, 1))), h = N.interpAll(linspace(0, len, n), L, half), lump = X.lite ? 0.3 : 0.07;
    return tube(N.resample(P, n), N.resample(Up, n), h.map((x, i) => x * (1 - lump + lump * (i & 1))), h.map((x, i) => x * 0.78 * (X.lite ? 1 - lump * 0.6 * (1 - (i & 1)) : 1)), 6, 7, (i, a, sn) => 0.88 + 0.12 * sn, 42 * 1.32 * N.median(half));
  }

  const api = { build, plainShade, strandAtlas, atlas, Field, grow, settle, card, tube, scalp, plait, fewer, TILES, HEAD_BUDGET, ramp, combAt };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberFlow = api;
})(typeof window !== "undefined" ? window : null);
