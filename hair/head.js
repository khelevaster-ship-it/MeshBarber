// The head the hair grows on, as the offline hair maker measures it (hairgen.Head): the skin's normals, the head's
// centre at ear level, its size against the median adult head, and the skull's radius in every direction from the
// scalp's points. Also the hairline curve and the measures read off it. Frame: x front, y left, z up, metres.
(function headSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const N = NODE ? require("./np.js") : root.MeshBarberNp;
  const { DEG, RAD, KDTree, norm3, clip } = N;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "", SLOW = BRK === "slowfit"; // the break that turns every speed-up off

  // numpy's pairwise sum of a 1-D run (what .sum() and .mean() do)
  function psum(a, i0, n) {
    if (n < 8) { let r = 0; for (let i = 0; i < n; i++) r += a[i0 + i]; return r; }
    if (n <= 128) {
      const r = [a[i0], a[i0 + 1], a[i0 + 2], a[i0 + 3], a[i0 + 4], a[i0 + 5], a[i0 + 6], a[i0 + 7]]; let i = 8;
      for (; i < n - (n % 8); i += 8) for (let j = 0; j < 8; j++) r[j] += a[i0 + i + j];
      let res = ((r[0] + r[1]) + (r[2] + r[3])) + ((r[4] + r[5]) + (r[6] + r[7])); for (; i < n; i++) res += a[i0 + i]; return res;
    }
    let n2 = Math.floor(n / 2); n2 -= n2 % 8; return psum(a, i0, n2) + psum(a, i0 + n2, n - n2);
  }
  const mean = a => psum(a, 0, a.length) / a.length;

  class Head {
    // v: 13,380 points (flat, metres, the hair's frame); tri: the body's triangles (flat); body: 1 for a skin point
    // own (a head that is not MakeHuman's, head/any_head.js): { on: which of the points are the head's, near: { P, N }: the
    // figure's real skin, which the hair is kept clear of as well }
    constructor(v, tri, body, LM, own) {
      this.v = Float64Array.from(v); this.tri = tri; this.body = body; this.LM = LM; const n = this.v.length / 3; this.count = n;
      const nv = new Float64Array(n * 3), V = this.v, T = tri.length / 3, fn = new Float64Array(T * 3);
      for (let t = 0; t < T; t++) {
        const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
        const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2];
        fn[t * 3] = uy * wz - uz * wy; fn[t * 3 + 1] = uz * wx - ux * wz; fn[t * 3 + 2] = ux * wy - uy * wx;
      }
      for (let k = 0; k < 3; k++) for (let t = 0; t < T; t++) { const i = tri[t * 3 + k] * 3; nv[i] += fn[t * 3]; nv[i + 1] += fn[t * 3 + 1]; nv[i + 2] += fn[t * 3 + 2]; }
      for (let i = 0; i < n; i++) { const l = norm3(nv[i * 3], nv[i * 3 + 1], nv[i * 3 + 2]) + 1e-12; nv[i * 3] /= l; nv[i * 3 + 1] /= l; nv[i * 3 + 2] /= l; }
      this.n = nv;
      if (own) { this.body = body = body.map((b, i) => (own.on[i] ? b : 0)); if (own.near && BRK !== "patternonly") { this.v = N.concat([V, own.near.P]); this.n = N.concat([nv, own.near.N]); } }
      const bi = []; for (let i = 0; i < n; i++) if (body[i]) bi.push(i); for (let i = n; i < this.v.length / 3; i++) bi.push(i); this.bi = Int32Array.from(bi); this.kd = new KDTree(N.take(this.v, this.bi));
      this.ear = Int32Array.from([...LM.ear_l, ...LM.ear_r]);
      const ez = Float64Array.from(this.ear, i => V[i * 3 + 2]), zc = mean(ez);
      const full = LM.hair_regions.full; let xmin = Infinity, xmax = -Infinity; for (const i of full) { xmin = Math.min(xmin, V[i * 3]); xmax = Math.max(xmax, V[i * 3]); }
      this.C = [0.5 * (xmax + xmin), 0, zc];
      this.scale = (V[LM.points.crown * 3 + 2] - V[LM.points.chin * 3 + 2]) / 0.216;
      const sk = N.uniqueInts(full); this.scalp = sk; const su = new Float64Array(sk.length * 3), sr = new Float64Array(sk.length);
      for (let j = 0; j < sk.length; j++) {
        const i = sk[j], dx = V[i * 3] - this.C[0], dy = V[i * 3 + 1] - this.C[1], dz = V[i * 3 + 2] - this.C[2], r = norm3(dx, dy, dz);
        sr[j] = r; su[j * 3] = dx / r; su[j * 3 + 1] = dy / r; su[j * 3 + 2] = dz / r;
      }
      this.sk_u = su; this.sk_r = sr; this.ukd = new KDTree(su);
      this._curves = {};
    }
    // the skull's radius toward u (six nearest scalp directions, weighted by nearness)
    radius(ux, uy, uz) {
      const l = norm3(ux, uy, uz), q = this.ukd.query(ux / l, uy / l, uz / l, 6); let a = 0, b = 0; const w = new Float64Array(6), rw = new Float64Array(6);
      for (let k = 0; k < 6; k++) { w[k] = 1.0 / (q.d[k] + 1e-3); rw[k] = this.sk_r[q.i[k]] * w[k]; }
      for (let k = 0; k < 6; k++) { a += rw[k]; b += w[k]; }
      return a / b;
    }
    radii(U) { const m = U.length / 3, o = new Float64Array(m); for (let i = 0; i < m; i++) o[i] = this.radius(U[i * 3], U[i * 3 + 1], U[i * 3 + 2]); return o; }
    onScalp(u, off) { // one direction [x,y,z] -> point off metres above the skull
      const l = norm3(u[0], u[1], u[2]), x = u[0] / l, y = u[1] / l, z = u[2] / l, r = this.radius(x, y, z) + off;
      return [this.C[0] + x * r, this.C[1] + y * r, this.C[2] + z * r];
    }
    // like onScalp, but where the skull guess floats off the body the point comes down onto the skin along the nearest
    // body normal; then off metres out from the head's centre
    onSkin(u, off) {
      const P = this.onScalp(u, 0), j = this.bi[this.kd.nearest(P[0], P[1], P[2])[1]], V = this.v, nn = this.n;
      const h = (P[0] - V[j * 3]) * nn[j * 3] + (P[1] - V[j * 3 + 1]) * nn[j * 3 + 1] + (P[2] - V[j * 3 + 2]) * nn[j * 3 + 2], m = Math.max(h, 0);
      const x = P[0] - nn[j * 3] * m, y = P[1] - nn[j * 3 + 1] * m, z = P[2] - nn[j * 3 + 2] * m, dx = x - this.C[0], dy = y - this.C[1], dz = z - this.C[2], l = norm3(dx, dy, dz);
      return [x + dx / l * off, y + dy / l * off, z + dz / l * off];
    }
    onSkinAll(U, off) { const m = U.length / 3, o = new Float64Array(m * 3); for (let i = 0; i < m; i++) { const p = this.onSkin([U[i * 3], U[i * 3 + 1], U[i * 3 + 2]], typeof off === "number" ? off : off[i]); o[i * 3] = p[0]; o[i * 3 + 1] = p[1]; o[i * 3 + 2] = p[2]; } return o; }
    // points (flat) pushed out of the body to at least `clear` (a number or one a point) along the nearest body normal
    pushOut(P, clear) {
      P = Float64Array.from(P); const m = P.length / 3, V = this.v, nn = this.n;
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < m; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], j = this.bi[this.kd.nearest(x, y, z)[1]];
        const s = (x - V[j * 3]) * nn[j * 3] + (y - V[j * 3 + 1]) * nn[j * 3 + 1] + (z - V[j * 3 + 2]) * nn[j * 3 + 2], c = typeof clear === "number" ? clear : clear[i];
        if (s < c) { P[i * 3] += nn[j * 3] * (c - s); P[i * 3 + 1] += nn[j * 3 + 1] * (c - s); P[i * 3 + 2] += nn[j * 3 + 2] * (c - s); }
      }
      return P;
    }
    pushOne(p, clear) { const q = this.pushOut(Float64Array.from(p), clear); return [q[0], q[1], q[2]]; }
    // the body point nearest (x,y,z): its number
    nearestBody(x, y, z) { return this.bi[this.kd.nearest(x, y, z)[1]]; }
    // outward normals for points on the skin: the body's own normals at the 4 nearest points, weighted by nearness
    skinNormals(P) {
      const m = P.length / 3, o = new Float64Array(m * 3), nn = this.n;
      for (let i = 0; i < m; i++) {
        const q = this.kd.query(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 4); let x = 0, y = 0, z = 0;
        const t = [];
        for (let k = 0; k < 4; k++) { const j = this.bi[q.i[k]], w = 1.0 / (q.d[k] + 1e-5); t.push([nn[j * 3] * w, nn[j * 3 + 1] * w, nn[j * 3 + 2] * w]); }
        for (let k = 0; k < 4; k++) { x += t[k][0]; y += t[k][1]; z += t[k][2]; }
        const l = norm3(x, y, z); o[i * 3] = x / l; o[i * 3 + 1] = y / l; o[i * 3 + 2] = z / l;
      }
      return o;
    }
    // the hairline as points on the unit sphere (1,441 round the head), for measuring how far inside the hair a point is
    curve(style, adj) {
      const key = style + JSON.stringify(adj); if (this._curves[key]) return this._curves[key];
      const az = N.linspace(-180, 180, 1441), C = new Float64Array(1441 * 3);
      for (let i = 0; i < 1441; i++) { const e = hairlineThr(Math.abs(az[i]), style, adj) * RAD, a = az[i] * RAD; C[i * 3] = Math.cos(a) * Math.cos(e); C[i * 3 + 1] = Math.sin(a) * Math.cos(e); C[i * 3 + 2] = Math.sin(e); }
      return (this._curves[key] = new KDTree(C));
    }
    // signed angle (degrees) of point p from the hairline, + inside the hair (hairtex.hairline_margin)
    margin(p, style, adj) {
      const dx = p[0] - this.C[0], dy = p[1] - this.C[1], dz = p[2] - this.C[2], l = norm3(dx, dy, dz), ux = dx / l, uy = dy / l, uz = dz / l;
      const d = this.curve(style, adj).nearest(ux, uy, uz)[0], ang = 2 * Math.asin(clip(d / 2, 0, 1)) * DEG;
      const az = Math.atan2(Math.abs(uy), ux) * DEG, el = Math.atan2(uz, Math.hypot(ux, uy)) * DEG;
      return el > hairlineThr(az, style, adj) ? ang : -ang;
    }
    margins(P, style, adj) {
      // the head's own points: measured once per hairline and reused (a fitting try rebuilds the hair many times)
      const own = P === this.v && !SLOW, key = own ? style + JSON.stringify(adj) : null; if (own && (this._vm || (this._vm = {}))[key]) return this._vm[key].slice();
      const m = P.length / 3, o = new Float64Array(m); for (let i = 0; i < m; i++) o[i] = this.margin([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], style, adj);
      if (own) this._vm[key] = o.slice(); return o;
    }
  }

  // lowest elevation (degrees from the ear-level head centre) of the hair round the head: 0 = front, 180 = back; a smooth
  // curve (rounded front, slight temple corners, down in front of the ear, over the ear, to the nape), with the user's
  // adjustments (degrees, + = higher) as soft bumps
  const KNOTS = {
    full: [[0, 20, 38, 50, 62, 70, 74, 80, 95, 108, 116, 130, 155, 180], [40, 39, 35, 24, 10, 0, 2, 10, 12, 6, -14, -24, -30, -33]],
    receded: [[0, 20, 38, 52, 62, 70, 74, 80, 95, 108, 116, 130, 155, 180], [50, 52, 50, 32, 14, 2, 4, 10, 12, 6, -14, -24, -30, -33]],
  };
  const CURVES = {}; for (const k in KNOTS) CURVES[k] = N.pchip(KNOTS[k][0], KNOTS[k][1]);
  const NO_ADJ = { front: 0, temples: 0, sideburn: 0, behind_ears: 0, nape: 0 };
  function hairlineThr(az, style, adj) {
    az = clip(az, 0, 180); const A = adj || NO_ADJ, g = (c, w) => Math.exp(-0.5 * ((az - c) / w) ** 2);
    return CURVES[style](az) + A.front * g(0, 22) + A.temples * g(48, 12) + A.sideburn * g(71, 5) + A.behind_ears * g(112, 10) + A.nape * g(180, 30);
  }
  // extra height of the short hair at the back and sides of a long-haired head (m): nothing at 75 degrees up, full at 50
  function crownBody(H, u, amount) {
    amount = amount === undefined ? 0.006 : amount; const l = N.norm(u), x = u[0] / l, y = u[1] / l, z = u[2] / l;
    const el = Math.asin(clip(z, -1, 1)) * DEG, az = Math.atan2(Math.abs(y), x) * DEG, a = clip((75 - el) / 25, 0, 1), b = clip((az - 75) / 35, 0, 1);
    return amount * H.scale * N.smooth(a) * N.smooth(b);
  }
  // azimuth (0 front .. 180 back, either side) and elevation of a direction, degrees
  function azEl(x, y, z) { return [Math.atan2(Math.abs(y), x) * DEG, Math.atan2(z, Math.hypot(x, y)) * DEG]; }
  function knotDir(az, el, side) { const a = az * RAD, e = el * RAD; return [Math.cos(a) * Math.cos(e), side * Math.sin(a) * Math.cos(e), Math.sin(e)]; }
  // tangent, normal (toward up), binormal along a path (hairgen.frames); up is one row a point
  function frames(P, up) {
    const m = P.length / 3, T = N.normRows(N.gradient(P), 1e-12), Nn = new Float64Array(P.length);
    for (let i = 0; i < m; i++) { const d = up[i * 3] * T[i * 3] + up[i * 3 + 1] * T[i * 3 + 1] + up[i * 3 + 2] * T[i * 3 + 2]; for (let k = 0; k < 3; k++) Nn[i * 3 + k] = up[i * 3 + k] - d * T[i * 3 + k]; }
    N.normRows(Nn, 1e-12); return [T, Nn, N.crossRows(T, Nn)];
  }
  // a solid clump: a flattened tube along P with half width w and half thickness h a point (hairgen.tube), closed at
  // both ends; returns [V (flat), F (flat)]
  function tube(P, up, w, h, ring, tip) {
    ring = ring || 8; tip = tip === undefined ? true : tip; const m = P.length / 3, [T, Nn, B] = frames(P, up), a = N.linspace(0, 2 * Math.PI, ring + 1).subarray(0, ring);
    const V = new Float64Array((m * ring + 2) * 3), F = [];
    for (let i = 0; i < m; i++) for (let j = 0; j < ring; j++) { const c = w[i] * Math.cos(a[j]), s = h[i] * Math.sin(a[j]), o = (i * ring + j) * 3; for (let k = 0; k < 3; k++) V[o + k] = P[i * 3 + k] + (B[i * 3 + k] * c + Nn[i * 3 + k] * s); }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < ring; j++) { const a0 = i * ring + j, a1 = i * ring + (j + 1) % ring, b0 = a0 + ring, b1 = a1 + ring; F.push(a0, b0, a1, a1, b0, b1); }
    const ends = [[0, k => P[k] - T[k] * 0.3 * w[0]], [m - 1, k => P[(m - 1) * 3 + k] + T[(m - 1) * 3 + k] * (tip ? 1.5 * w[m - 1] : 0.3 * w[m - 1])]];
    ends.forEach(([i, f], e) => { const c = m * ring + e; for (let k = 0; k < 3; k++) V[c * 3 + k] = f(k); for (let j = 0; j < ring; j++) { const a0 = i * ring + j, a1 = i * ring + (j + 1) % ring; if (i === 0) F.push(a0, a1, c); else F.push(a1, a0, c); } });
    return [V, Int32Array.from(F)];
  }

  const api = { Head, psum, mean, hairlineThr, crownBody, azEl, knotDir, frames, tube, NO_ADJ };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberHead = api;
})(typeof window !== "undefined" ? window : null);
