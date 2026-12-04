// Small numeric helpers the hair maker needs, written to follow numpy and scipy where the maker used them: linspace,
// interp, gradient, percentile, the shape-keeping (PCHIP) curve through the hairline's points, nearest points (a k-d
// tree), and dart throwing to thin points to a spacing. Points are flat Float64Arrays, three numbers a point.
(function npSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const DEG = 180 / Math.PI, RAD = Math.PI / 180;

  function linspace(a, b, n) { // numpy: i * step + a, the last one exactly b
    const o = new Float64Array(n); if (n === 1) { o[0] = a; return o; }
    const step = (b - a) / (n - 1); for (let i = 0; i < n; i++) o[i] = i * step + a; o[n - 1] = b; return o;
  }
  function interp(x, xp, fp) { // numpy.interp, xp increasing
    const n = xp.length; if (x <= xp[0]) return fp[0]; if (x >= xp[n - 1]) return fp[n - 1];
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xp[m] <= x) lo = m; else hi = m; }
    if (x === xp[lo]) return fp[lo];
    const slope = (fp[lo + 1] - fp[lo]) / (xp[lo + 1] - xp[lo]); return slope * (x - xp[lo]) + fp[lo];
  }
  function interpAll(xs, xp, fp) { const o = new Float64Array(xs.length); for (let i = 0; i < xs.length; i++) o[i] = interp(xs[i], xp, fp); return o; }
  // f sampled at m points (len(f) or len(f)/3 for points) re-spread over n points along 0..1 (np.interp(linspace(0,1,n), linspace(0,1,m), f))
  function stretch(f, n) { return interpAll(linspace(0, 1, n), linspace(0, 1, f.length), f); }
  function clip(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  // ---------- points (flat, 3 a point) ----------
  function gradient(P) { // numpy.gradient along the points, unit spacing
    const m = P.length / 3, T = new Float64Array(P.length);
    for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) {
      T[i * 3 + k] = i === 0 ? P[3 + k] - P[k] : i === m - 1 ? P[i * 3 + k] - P[(i - 1) * 3 + k] : (P[(i + 1) * 3 + k] - P[(i - 1) * 3 + k]) / 2;
    }
    return T;
  }
  const norm3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
  function normRows(P, eps) { // P / (|P| + eps), rows of 3, in place; returns P
    for (let i = 0; i < P.length; i += 3) { const l = norm3(P[i], P[i + 1], P[i + 2]) + (eps || 0); P[i] /= l; P[i + 1] /= l; P[i + 2] /= l; }
    return P;
  }
  function crossRows(A, B) { const o = new Float64Array(A.length); for (let i = 0; i < A.length; i += 3) { o[i] = A[i + 1] * B[i + 2] - A[i + 2] * B[i + 1]; o[i + 1] = A[i + 2] * B[i] - A[i] * B[i + 2]; o[i + 2] = A[i] * B[i + 1] - A[i + 1] * B[i]; } return o; }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = a => norm3(a[0], a[1], a[2]);
  const unit = (a, eps) => { const l = norm(a) + (eps || 0); return [a[0] / l, a[1] / l, a[2] / l]; };
  const row = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  function fromRows(rows) { const o = new Float64Array(rows.length * 3); rows.forEach((r, i) => { o[i * 3] = r[0]; o[i * 3 + 1] = r[1]; o[i * 3 + 2] = r[2]; }); return o; }
  function take(P, idx) { const o = new Float64Array(idx.length * 3); for (let j = 0; j < idx.length; j++) { const i = idx[j]; o[j * 3] = P[i * 3]; o[j * 3 + 1] = P[i * 3 + 1]; o[j * 3 + 2] = P[i * 3 + 2]; } return o; }
  function concat(list) { let n = 0; for (const a of list) n += a.length; const o = new Float64Array(n); let k = 0; for (const a of list) { o.set(a, k); k += a.length; } return o; }
  function arcLength(P) { const m = P.length / 3, s = new Float64Array(m); for (let i = 1; i < m; i++) s[i] = s[i - 1] + norm3(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]); return s; }
  // the path P re-spaced to n points evenly along its length (cards.resample); null for a path of no length
  function resample(P, n) {
    const s = arcLength(P), L = s[s.length - 1]; if (L < 1e-9) return null;
    const t = linspace(0, L, n), o = new Float64Array(n * 3), m = P.length / 3;
    for (let k = 0; k < 3; k++) { const f = new Float64Array(m); for (let i = 0; i < m; i++) f[i] = P[i * 3 + k]; for (let i = 0; i < n; i++) o[i * 3 + k] = interp(t[i], s, f); }
    return o;
  }
  // three passes of the maker's path smoothing: inner points to half themselves and a quarter of each neighbour
  function smoothPath(P, passes) {
    const m = P.length / 3;
    for (let r = 0; r < passes; r++) { const Q = P.slice(); for (let i = 1; i < m - 1; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = 0.5 * Q[i * 3 + k] + 0.25 * (Q[(i - 1) * 3 + k] + Q[(i + 1) * 3 + k]); }
    return P;
  }

  // cut triangles F (points Vs, normals Ns, margins mg) along the line where the margin equals th, keeping mg > th
  function isoClip(Vs, Ns, mg, F, th) {
    const P = Array.from(Vs), Nn = Array.from(Ns), M = Array.from(mg), full = [], part = [], cache = new Map();
    const cut = (i, j) => {
      const key = Math.min(i, j) + "," + Math.max(i, j);
      if (!cache.has(key)) {
        const t = (th - mg[i]) / (mg[j] - mg[i]), q = [0, 0, 0];
        for (let k = 0; k < 3; k++) { P.push(Vs[i * 3 + k] + t * (Vs[j * 3 + k] - Vs[i * 3 + k])); q[k] = Ns[i * 3 + k] + t * (Ns[j * 3 + k] - Ns[i * 3 + k]); }
        const l = norm(q); Nn.push(q[0] / l, q[1] / l, q[2] / l); M.push(th); cache.set(key, M.length - 1);
      }
      return cache.get(key);
    };
    for (let t = 0; t < F.length; t += 3) { const ins = [mg[F[t]] > th, mg[F[t + 1]] > th, mg[F[t + 2]] > th], c = ins[0] + ins[1] + ins[2]; if (c === 3) full.push(F[t], F[t + 1], F[t + 2]); else if (c > 0) part.push([t, ins, c]); }
    const out = full;
    for (const [t, ins, c] of part) {
      const r = ins.findIndex(x => x !== (c === 2)), a = F[t + r], b = F[t + (r + 1) % 3], cc = F[t + (r + 2) % 3];
      if (c === 1) out.push(a, cut(a, b), cut(a, cc));
      else { const p = cut(a, b), q = cut(a, cc); out.push(b, cc, q, b, q, p); }
    }
    return [Float64Array.from(P), Float64Array.from(Nn), Float64Array.from(M), Int32Array.from(out)];
  }

  // ---------- numbers ----------
  function percentile(a, q) { // numpy's default (linear)
    const s = Float64Array.from(a).sort(), n = s.length; if (!n) return NaN;
    const x = q / 100 * (n - 1), lo = Math.floor(x), hi = Math.min(lo + 1, n - 1), t = x - lo;
    return t >= 0.5 ? s[hi] - (s[hi] - s[lo]) * (1 - t) : s[lo] + (s[hi] - s[lo]) * t;
  }
  function median(a) { return percentile(a, 50); }
  function uniqueInts(a) { return Int32Array.from(new Set(a)).sort(); }

  // ---------- PCHIP: scipy.interpolate.PchipInterpolator (shape-keeping cubic through points) ----------
  function pchip(x, y) {
    const n = x.length, h = [], m = [], d = new Float64Array(n);
    for (let i = 0; i < n - 1; i++) { h.push(x[i + 1] - x[i]); m.push((y[i + 1] - y[i]) / h[i]); }
    for (let k = 1; k < n - 1; k++) {
      if (Math.sign(m[k - 1]) !== Math.sign(m[k]) || m[k - 1] === 0 || m[k] === 0) { d[k] = 0; continue; }
      const w1 = 2 * h[k] + h[k - 1], w2 = h[k] + 2 * h[k - 1];
      d[k] = 1 / ((w1 / m[k - 1] + w2 / m[k]) / (w1 + w2));
    }
    const edge = (h0, h1, m0, m1) => {
      let e = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1);
      if (Math.sign(e) !== Math.sign(m0)) e = 0; else if (Math.sign(m0) !== Math.sign(m1) && Math.abs(e) > Math.abs(3 * m0)) e = 3 * m0;
      return e;
    };
    d[0] = edge(h[0], h[1], m[0], m[1]); d[n - 1] = edge(h[n - 2], h[n - 3], m[n - 2], m[n - 3]);
    return t => {
      let i = 0; if (t >= x[n - 1]) i = n - 2; else while (i < n - 2 && t >= x[i + 1]) i++;
      const hh = h[i], s = (t - x[i]);
      // Hermite as scipy's PPoly: c0*s^3 + c1*s^2 + c2*s + c3
      const c3 = y[i], c2 = d[i], c1 = (3 * m[i] - 2 * d[i] - d[i + 1]) / hh, c0 = (d[i] + d[i + 1] - 2 * m[i]) / (hh * hh);
      return ((c0 * s + c1) * s + c2) * s + c3;
    };
  }

  // ---------- k-d tree over points (scipy's cKDTree queries: nearest k, sorted by distance) ----------
  class KDTree {
    constructor(P) {
      const n = P.length / 3; this.P = P; this.n = n; this.idx = new Int32Array(n); for (let i = 0; i < n; i++) this.idx[i] = i;
      this.lo = []; this.hi = []; this.ax = []; this.sp = []; this.left = []; this.right = []; this.start = []; this.end = [];
      this.root = this.build(0, n);
    }
    build(a, b) {
      const P = this.P, id = this.idx, node = this.start.length; this.start.push(a); this.end.push(b);
      this.ax.push(-1); this.sp.push(0); this.left.push(-1); this.right.push(-1);
      if (b - a <= 12) return node;
      let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let j = a; j < b; j++) for (let k = 0; k < 3; k++) { const v = P[id[j] * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
      let ax = 0; for (let k = 1; k < 3; k++) if (mx[k] - mn[k] > mx[ax] - mn[ax]) ax = k;
      if (mx[ax] - mn[ax] <= 0) return node;
      const sub = Array.from(id.subarray(a, b)).sort((i, j) => P[i * 3 + ax] - P[j * 3 + ax]); id.set(sub, a);
      const mid = (a + b) >> 1; this.ax[node] = ax; this.sp[node] = P[id[mid] * 3 + ax];
      const l = this.build(a, mid), r = this.build(mid, b); this.left[node] = l; this.right[node] = r; return node;
    }
    // k nearest to (x,y,z): {d: distances ascending, i: point numbers}
    query(x, y, z, k) {
      k = k || 1; const bd = new Float64Array(k).fill(Infinity), bi = new Int32Array(k).fill(-1), P = this.P, id = this.idx, self = this;
      (function visit(node) {
        const ax = self.ax[node];
        if (ax < 0) {
          for (let j = self.start[node]; j < self.end[node]; j++) {
            const i = id[j], dx = P[i * 3] - x, dy = P[i * 3 + 1] - y, dz = P[i * 3 + 2] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (d < bd[k - 1] || (d === bd[k - 1] && i < bi[k - 1])) {
              let s = k - 1; while (s > 0 && (bd[s - 1] > d || (bd[s - 1] === d && bi[s - 1] > i))) { bd[s] = bd[s - 1]; bi[s] = bi[s - 1]; s--; }
              bd[s] = d; bi[s] = i;
            }
          }
          return;
        }
        const q = ax === 0 ? x : ax === 1 ? y : z, diff = q - self.sp[node], first = diff < 0 ? self.left[node] : self.right[node], second = diff < 0 ? self.right[node] : self.left[node];
        visit(first); if (Math.abs(diff) <= bd[k - 1]) visit(second);
      })(this.root);
      return { d: bd, i: bi };
    }
    nearest(x, y, z) { const r = this.query(x, y, z, 1); return [r.d[0], r.i[0]]; }
    // every point within r of (x,y,z), as point numbers
    ball(x, y, z, r) {
      const out = [], P = this.P, id = this.idx, self = this;
      (function visit(node) {
        const ax = self.ax[node];
        if (ax < 0) { for (let j = self.start[node]; j < self.end[node]; j++) { const i = id[j], dx = P[i * 3] - x, dy = P[i * 3 + 1] - y, dz = P[i * 3 + 2] - z; if (Math.sqrt(dx * dx + dy * dy + dz * dz) <= r) out.push(i); } return; }
        const q = ax === 0 ? x : ax === 1 ? y : z, diff = q - self.sp[node];
        if (diff - r <= 0) visit(self.left[node]); if (diff + r >= 0) visit(self.right[node]);
      })(this.root);
      return out;
    }
  }

  // ---------- thinning to a spacing (hairgen.poisson): dart throwing over a shuffled list ----------
  // Same decisions as the maker's: a point is kept when every kept point is at least `spacing` away; a grid of cells one
  // spacing wide only saves looking at far points.
  function poisson(U, spacing, rng, maskFn) {
    const n = U.length / 3, order = rng.permutation(n), keep = [], cell = new Map(), key = (a, b, c) => a + "," + b + "," + c;
    for (let o = 0; o < n; o++) {
      const i = order[o]; if (maskFn && !maskFn(i)) continue;
      const x = U[i * 3], y = U[i * 3 + 1], z = U[i * 3 + 2], cx = Math.floor(x / spacing), cy = Math.floor(y / spacing), cz = Math.floor(z / spacing);
      let near = false;
      for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1 && !near; b++) for (let c = -1; c <= 1 && !near; c++) {
        const L = cell.get(key(cx + a, cy + b, cz + c)); if (!L) continue;
        for (const j of L) { const dx = U[j * 3] - x, dy = U[j * 3 + 1] - y, dz = U[j * 3 + 2] - z; if (Math.sqrt(dx * dx + dy * dy + dz * dz) < spacing) { near = true; break; } }
      }
      if (near) continue;
      const kk = key(cx, cy, cz); if (!cell.has(kk)) cell.set(kk, []); cell.get(kk).push(i); keep.push(i);
    }
    return keep;
  }
  // even spread of n directions over the sphere (the maker's golden-angle seeding)
  function fibonacci(n) {
    const o = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) { const ii = i + 0.5, ph = Math.acos(1 - 2 * ii / n), th = Math.PI * (1 + Math.sqrt(5)) * ii; o[i * 3] = Math.cos(th) * Math.sin(ph); o[i * 3 + 1] = Math.sin(th) * Math.sin(ph); o[i * 3 + 2] = Math.cos(ph); }
    return o;
  }
  function crc32(s) { let c, crc = 0xffffffff; for (let i = 0; i < s.length; i++) { c = (crc ^ s.charCodeAt(i)) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }

  const api = { DEG, RAD, linspace, interp, interpAll, stretch, clip, smooth, gradient, norm3, normRows, crossRows, cross, dot, norm, unit, row, fromRows, take, concat, arcLength, resample, smoothPath, percentile, median, uniqueInts, pchip, KDTree, poisson, fibonacci, crc32, isoClip };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberNp = api;
})(typeof window !== "undefined" ? window : null);
