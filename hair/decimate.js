// Fewer triangles for the same shape (the crowd level, plan section "Levels of detail"): quadric edge collapse, each
// collapse moving one point onto its neighbour (never a new point), so every kept point keeps its own weights, colour and
// normal exactly. Open edges are held (a heavy plane along each), no triangle may turn over or fold, and no collapse may
// pinch the surface (two sides meeting in more than the two shared corners). With stray, no point taken away (nor any
// it took with it) may end up further than stray from the triangles that replace it, so a curved card or a fall
// never straightens into a flat panel cutting across where the hair was; then target may not be reached.
//   decimate(V, F, target, N, stray) -> { keep: Int32Array of kept points (old numbers, in order), F: triangles on the kept points }
"use strict";
(function decimateSource(root) {
  const NODE = typeof module !== "undefined" && module.exports;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";

  function plane(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-20) return null; nx /= l; ny /= l; nz /= l; return [nx, ny, nz, -(nx * a[0] + ny * a[1] + nz * a[2]), l / 2];
  }
  function addQ(Q, o, p, w) { const [a, b, c, d] = p; const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d]; for (let k = 0; k < 10; k++) Q[o + k] += q[k] * w; }
  function costAt(Q, o, x, y, z) {
    return Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9];
  }

  function distTri(p, a, b, c) {
    const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], at = (o, u, t) => [o[0] + u[0] * t, o[1] + u[1] * t, o[2] + u[2] * t], len = u => Math.hypot(u[0], u[1], u[2]);
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return len(ap);
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return len(bp);
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(sub(p, at(a, ab, d1 / (d1 - d3))));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return len(cp);
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(sub(p, at(a, ac, d2 / (d2 - d6))));
    const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return len(sub(p, at(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6))));
    const den = 1 / (va + vb + vc); return len(sub(p, [a[0] + ab[0] * vb * den + ac[0] * vc * den, a[1] + ab[1] * vb * den + ac[1] * vc * den, a[2] + ab[2] * vb * den + ac[2] * vc * den]));
  }

  // N (optional): the points' own normals; then no kept triangle may face against them either
  function decimate(V, F, target, N, stray) {
    const n = V.length / 3, m = F.length / 3, P = i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]];
    const tri = Int32Array.from(F), alive = new Uint8Array(m).fill(1), vf = Array.from({ length: n }, () => new Set());
    for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) vf[tri[t * 3 + k]].add(t);
    const Q = new Float64Array(n * 10);
    for (let t = 0; t < m; t++) { const p = plane(P(tri[t * 3]), P(tri[t * 3 + 1]), P(tri[t * 3 + 2])); if (p) for (let k = 0; k < 3; k++) addQ(Q, tri[t * 3 + k] * 10, p, p[4]); }
    // open edges: a plane square to the triangle through the edge, weighted heavily, so the outline keeps its place
    const edgeCount = new Map(), key = (a, b) => (a < b ? a * n + b : b * n + a);
    for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) { const e = key(tri[t * 3 + k], tri[t * 3 + (k + 1) % 3]); edgeCount.set(e, (edgeCount.get(e) || 0) + 1); }
    const onEdge = new Uint8Array(n);
    if (BRK !== "decopen") for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) {
      const a = tri[t * 3 + k], b = tri[t * 3 + (k + 1) % 3]; if (edgeCount.get(key(a, b)) !== 1) continue; onEdge[a] = onEdge[b] = 1;
      const p = plane(P(tri[t * 3]), P(tri[t * 3 + 1]), P(tri[t * 3 + 2])); if (!p) continue;
      const A = P(a), B = P(b), e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], s = [e[1] * p[2] - e[2] * p[1], e[2] * p[0] - e[0] * p[2], e[0] * p[1] - e[1] * p[0]], l = Math.hypot(...s);
      if (l < 1e-20) continue; const q = [s[0] / l, s[1] / l, s[2] / l]; q.push(-(q[0] * A[0] + q[1] * A[1] + q[2] * A[2])); const w = Math.hypot(...e) ** 2 * 1000;
      addQ(Q, a * 10, q, w); addQ(Q, b * 10, q, w);
    }
    const pos = Float64Array.from(V), stamp = new Int32Array(n), gone = new Uint8Array(n);
    const guard = stray > 0 && BRK !== "decstray", took = guard ? Array.from({ length: n }, (_, i) => [i]) : null, vf0 = guard ? vf.map(x => [...x]) : null;
    // a heap of [cost, from, to, stamp of from, stamp of to]
    const H = []; const less = (i, j) => H[i][0] < H[j][0];
    const push = x => { H.push(x); let i = H.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!less(i, p)) break; [H[i], H[p]] = [H[p], H[i]]; i = p; } };
    const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let s = i; if (l < H.length && less(l, s)) s = l; if (r < H.length && less(r, s)) s = r; if (s === i) break; [H[i], H[s]] = [H[s], H[i]]; i = s; } } return top; };
    const nbrs = a => { const s = new Set(); for (const t of vf[a]) for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; if (v !== a) s.add(v); } return s; };
    const offer = (a, b) => {
      const o = a * 10, Qs = Q.slice(o, o + 10); for (let k = 0; k < 10; k++) Qs[k] += Q[b * 10 + k];
      const c = costAt(Qs, 0, pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]); push([BRK === "deccost" ? 0 : c, a, b, stamp[a], stamp[b]]);
    };
    for (let a = 0; a < n; a++) for (const b of nbrs(a)) offer(a, b);
    let faces = m;
    const ok = (a, b) => {
      if (onEdge[a] && !onEdge[b] && BRK !== "decopen") return false; // an outline point only slides along the outline
      // the two sides may share only the corners of the triangles on the edge (no pinch)
      const na = nbrs(a), nb = nbrs(b); let shared = 0, edgeTris = 0; for (const v of na) if (nb.has(v)) shared++;
      for (const t of vf[a]) if (vf[b].has(t)) edgeTris++;
      if (shared > edgeTris || edgeTris === 0) return false;
      if (onEdge[a] && onEdge[b] && edgeTris > 1 && BRK !== "decpinch") return false; // nor may a strip close across its width (a strand narrowed to a point)
      // no triangle turns over or folds sharply
      for (const t of vf[a]) {
        if (vf[b].has(t)) continue; const i = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]], A = i.map(v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]);
        const p0 = plane(...A), B = i.map((v, k) => (v === a ? [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]] : A[k])), p1 = plane(...B);
        if (!p0 || !p1) return false; if (BRK !== "decflip" && p0[0] * p1[0] + p0[1] * p1[1] + p0[2] * p1[2] < 0.3) return false;
        if (N && BRK !== "decflip") { const nn = [0, 1, 2].map(k => N[b * 3 + k] + i.reduce((acc, v) => acc + (v === a ? 0 : N[v * 3 + k]), 0)); const was = [0, 1, 2].map(k => i.reduce((acc, v) => acc + N[v * 3 + k], 0));
          if ((p1[0] * nn[0] + p1[1] * nn[1] + p1[2] * nn[2] < 0) !== (p0[0] * was[0] + p0[1] * was[1] + p0[2] * was[2] < 0)) return false; }
      }
      if (guard) { // every point a and b stand for stays within stray of b's triangles after the move
        const tris = []; for (const t of vf[a]) if (!vf[b].has(t)) tris.push([tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]].map(v => (v === a ? b : v)));
        for (const t of vf[b]) if (!vf[a].has(t)) tris.push([tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]]);
        const T = tris.map(i => i.map(v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]));
        const all = took[a].concat(took[b]);
        for (const v of all) { const p = P(v); let best = Infinity; for (const q of T) { best = Math.min(best, distTri(p, q[0], q[1], q[2])); if (best <= stray) break; } if (best > stray) return false; }
        // and the other way: each new triangle (its middle and its sides' middles) stays on the cast surface it replaces
        const O = []; for (const v of all) for (const t of vf0[v]) O.push([P(F[t * 3]), P(F[t * 3 + 1]), P(F[t * 3 + 2])]);
        for (const q of T) for (const p of [[(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3, (q[0][2] + q[1][2] + q[2][2]) / 3], ...[0, 1, 2].map(k => [0, 1, 2].map(c => (q[k][c] + q[(k + 1) % 3][c]) / 2))]) {
          let best = Infinity; for (const o of O) { best = Math.min(best, distTri(p, o[0], o[1], o[2])); if (best <= stray) break; } if (best > stray) return false; }
      }
      return true;
    };
    while (faces > target && H.length) {
      const [, a, b, sa, sb] = pop(); if (gone[a] || gone[b] || stamp[a] !== sa || stamp[b] !== sb) continue;
      if (!ok(a, b)) continue;
      for (const t of [...vf[a]]) {
        if (vf[b].has(t)) { alive[t] = 0; faces--; for (let k = 0; k < 3; k++) vf[tri[t * 3 + k]].delete(t); continue; }
        for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === a) tri[t * 3 + k] = b; vf[b].add(t);
      }
      vf[a].clear(); gone[a] = 1; if (guard) { for (const v of took[a]) took[b].push(v); took[a] = null; } for (let k = 0; k < 10; k++) Q[b * 10 + k] += Q[a * 10 + k];
      stamp[b]++; for (const v of nbrs(b)) { stamp[v]++; }
      for (const v of nbrs(b)) { offer(b, v); offer(v, b); for (const w of nbrs(v)) if (w !== b) { offer(v, w); } }
    }
    const used = new Int32Array(n).fill(-1), keep = []; const out = [];
    for (let t = 0; t < m; t++) if (alive[t]) for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; if (used[v] < 0) { used[v] = keep.length; keep.push(v); } out.push(used[v]); }
    return { keep: Int32Array.from(keep), F: Int32Array.from(out) };
  }

  const api = { decimate, distTri };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberDecimate = api;
})(typeof window !== "undefined" ? window : null);
