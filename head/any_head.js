// Any head (Mixamo support, stage 1): finds the scalp, hairline, ears, brow and chin on a head that is not MakeHuman's.
// The hair maker reads a head by MakeHuman's named points, so a pattern of MakeHuman's head (head/head_template.js) is
// laid over the figure's own skin and shrunk onto it; the hair is then made on the pattern and cleared from the real
// surface. Nothing in the file is changed: the pattern is only read by the hair maker.
//   1. pieces: a mesh's connected pieces (points at the same place count as one), so a hat, glasses or old hair on the
//      same mesh as the skin can be told from the skin.
//   2. samples: the skin's surface as evenly spread points with their outward directions, only those that can be seen
//      from outside (the inside of a mouth or of a hollow skull is not skin hair can lie on).
//   3. lay: the pattern moved, sized on each axis and nodded to fit (Gauss-Newton on point-to-surface distance, far
//      points counting less, both ways round), from several starting sizes and heights, the closest one kept.
//   4. shrink: each point of the pattern drawn to the skin under it, evenly with its neighbours, loosely then closely.
// Where the figure has no skin (a skull left out under old hair) the pattern keeps its own shape, carried smoothly.
// Works in the hair's frame: x front, y left, z up, metres. No randomness: the same head in, the same reading out.
(function anyHeadSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const N = NODE ? require("../hair/np.js") : root.MeshBarberNp, TP = NODE ? require("./head_template.js") : root.MeshBarberTemplate;
  const LM = NODE ? require("./head_landmarks.json") : root.MeshBarberLandmarks, KDTree = N.KDTree;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";

  // ---------- 1. a mesh's connected pieces: [{ F (flat triangles), points (each once) }], largest first ----------
  function pieces(V, F, unit) {
    const n = V.length / 3, up = new Int32Array(n), at = new Map(), q = 1e5 * (unit || 1); for (let i = 0; i < n; i++) up[i] = i;
    const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
    for (let i = 0; i < n; i++) { const k = Math.round(V[i * 3] * q) + "," + Math.round(V[i * 3 + 1] * q) + "," + Math.round(V[i * 3 + 2] * q), j = at.get(k); if (j === undefined) at.set(k, i); else up[find(i)] = find(j); }
    for (let t = 0; t < F.length; t += 3) { const a = find(F[t]); up[find(F[t + 1])] = a; up[find(F[t + 2])] = find(a); }
    const by = new Map(); for (let t = 0; t < F.length; t += 3) { const r = find(F[t]); let f = by.get(r); if (!f) by.set(r, (f = [])); f.push(F[t], F[t + 1], F[t + 2]); }
    return [...by.values()].map(f => ({ F: Int32Array.from(f), points: Int32Array.from(new Set(f)) })).sort((a, b) => b.F.length - a.F.length || a.F[0] - b.F[0]);
  }

  // smooth outward directions at a mesh's points (points at the same place share one)
  function normals(V, F) {
    const n = V.length / 3, at = new Map(), rep = new Int32Array(n), S = new Float64Array(n * 3), o = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) { const k = Math.round(V[i * 3] * 1e5) + "," + Math.round(V[i * 3 + 1] * 1e5) + "," + Math.round(V[i * 3 + 2] * 1e5); let j = at.get(k); if (j === undefined) at.set(k, (j = i)); rep[i] = j; }
    for (let t = 0; t < F.length; t += 3) {
      const a = F[t] * 3, b = F[t + 1] * 3, c = F[t + 2] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; for (const v of [F[t], F[t + 1], F[t + 2]]) { const r = rep[v] * 3; S[r] += x; S[r + 1] += y; S[r + 2] += z; }
    }
    for (let i = 0; i < n; i++) { const r = rep[i] * 3, l = Math.hypot(S[r], S[r + 1], S[r + 2]) || 1; o[i * 3] = S[r] / l; o[i * 3 + 1] = S[r + 1] / l; o[i * 3 + 2] = S[r + 2] / l; }
    return o;
  }

  // ---------- 2. evenly spread points on a set of surfaces near the head, seen from outside ----------
  // list: [{ V, F }]; box: { c, r } only what lies within r of c; step: the spacing. Returns { P, N (flat), of: which
  // surface, share: how much of each surface can be seen from outside }
  const DIRS = (() => { const o = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); o.push([x / l, y / l, z / l]); } return o; })();
  function samples(list, box, step) {
    const P = [], Q = [], of = [], tris = [], [cx, cy, cz] = box.c, R = box.r;
    list.forEach(({ V, F }, li) => {
      const nn = normals(V, F), p = i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], q = i => [nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]];
      const inBox = a => Math.abs(a[0] - cx) < R && Math.abs(a[1] - cy) < R && Math.abs(a[2] - cz) < R, used = new Set();
      for (let t = 0; t < F.length; t += 3) {
        const A = p(F[t]), B = p(F[t + 1]), C = p(F[t + 2]); if (!inBox(A) && !inBox(B) && !inBox(C)) continue; tris.push(A, B, C);
        const nA = q(F[t]), nB = q(F[t + 1]), nC = q(F[t + 2]), e = Math.max(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2]), Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2])), m = Math.min(60, Math.max(1, Math.ceil(e / step)));
        // a flat side's own direction where the corners' disagree with it (hard edges)
        for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
          const a = i / m, b = j / m, c = 1 - a - b, corner = a === 1 ? F[t] : b === 1 ? F[t + 1] : c === 1 ? F[t + 2] : -1;
          if (corner >= 0) { if (used.has(corner)) continue; used.add(corner); } else if (i === 0 || j === 0 || i + j === m) { if ((F[t] + F[t + 1] + F[t + 2]) % 2) continue; } // an edge's points once, about
          const x = [0, 1, 2].map(k => A[k] * a + B[k] * b + C[k] * c), w = [0, 1, 2].map(k => nA[k] * a + nB[k] * b + nC[k] * c), l = Math.hypot(...w) || 1;
          if (!inBox(x)) continue; P.push(x[0], x[1], x[2]); Q.push(w[0] / l, w[1] / l, w[2] / l); of.push(li);
        }
      }
    });
    // seen from outside: from one of 26 directions round it, nothing of these surfaces lies in front of it
    const n = of.length, seen = new Uint8Array(n), g = Math.max(step * 0.6, 0.0025), W = Math.ceil(3.6 * R / g), D = new Float32Array(W * W);
    if (BRK === "insides") seen.fill(1);
    else for (const d of DIRS) {
      const u = Math.abs(d[2]) < 0.9 ? [-d[1], d[0], 0] : [1, 0, 0]; { const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; for (let a = 0; a < 3; a++) u[a] -= k * d[a]; const l = Math.hypot(...u); for (let a = 0; a < 3; a++) u[a] /= l; }
      const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], pr = p => { const x = p[0] - cx, y = p[1] - cy, z = p[2] - cz; return [(x * u[0] + y * u[1] + z * u[2]) / g + W / 2, (x * v[0] + y * v[1] + z * v[2]) / g + W / 2, x * d[0] + y * d[1] + z * d[2]]; };
      D.fill(-Infinity);
      for (let t = 0; t < tris.length; t += 3) {
        const a = pr(tris[t]), b = pr(tris[t + 1]), c = pr(tris[t + 2]), ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(ar) < 1e-9) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.floor(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))), y1 = Math.min(W - 1, Math.floor(Math.max(a[1], b[1], c[1])));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const wb = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / ar, wc = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / ar, wa = 1 - wb - wc; if (wa < 0 || wb < 0 || wc < 0) continue;
          const h = a[2] * wa + b[2] * wb + c[2] * wc; if (h > D[y * W + x]) D[y * W + x] = h;
        }
      }
      for (let i = 0; i < n; i++) {
        if (seen[i] || Q[i * 3] * d[0] + Q[i * 3 + 1] * d[1] + Q[i * 3 + 2] * d[2] < 0.2) continue;
        const q = pr([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), x = Math.round(q[0]), y = Math.round(q[1]); if (x < 0 || y < 0 || x >= W || y >= W || D[y * W + x] <= q[2] + 2 * g) seen[i] = 1;
      }
    }
    const oP = [], oN = [], oo = []; for (let i = 0; i < n; i++) if (seen[i]) { oP.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); oN.push(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]); oo.push(of[i]); }
    const all = list.map(() => 0), sn = list.map(() => 0); for (let i = 0; i < n; i++) { all[of[i]]++; sn[of[i]] += seen[i]; }
    return { P: Float64Array.from(oP), N: Float64Array.from(oN), of: Int32Array.from(oo), share: all.map((a, i) => (a ? sn[i] / a : 0)) };
  }

  // ---------- the pattern ----------
  let PAT = null;
  function pattern(tri) { // tri: the body's triangles (hair/body_data.js); the pattern's points, triangles and neighbours
    if (PAT) return PAT;
    const bytes = s => { const b = NODE ? Buffer.from(s, "base64") : Uint8Array.from(atob(s), ch => ch.charCodeAt(0)), u = new Uint8Array(b.length); u.set(b); return u.buffer; };
    const idx = new Uint16Array(bytes(TP.idx)), p = new Int16Array(bytes(TP.points)), n = idx.length, P = Float64Array.from(p, v => v * TP.step), local = new Int32Array(TP.total).fill(-1); idx.forEach((i, j) => { local[i] = j; });
    const F = []; for (let t = 0; t < tri.length; t += 3) { const a = local[tri[t]], b = local[tri[t + 1]], c = local[tri[t + 2]]; if (a >= 0 && b >= 0 && c >= 0) F.push(a, b, c); }
    const nb = Array.from({ length: n }, () => new Set()); for (let t = 0; t < F.length; t += 3) { const [a, b, c] = [F[t], F[t + 1], F[t + 2]]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
    const at = i => { const j = local[i] * 3; return [P[j], P[j + 1], P[j + 2]]; };
    // what the fit is judged on: the head above the chin's underside, the ears left to follow (every character's differ)
    const ear = new Set([...LM.ear_wide_l, ...LM.ear_wide_r]), zc = at(LM.points.chin)[2], use = []; idx.forEach((i, j) => { if (P[j * 3 + 2] > zc - 0.01 && !ear.has(i)) use.push(j); });
    return (PAT = { idx, local, P, F: Int32Array.from(F), nb: nb.map(s => Int32Array.from(s)), n, use, ear, at });
  }

  // a small dense solve (A x = b, n x n, symmetric), by elimination
  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; } }
    return M.map((r, i) => r[n] / r[i]);
  }

  // ---------- 3. the pattern laid on the head: [tx, ty, tz, ln sx, ln sy, ln sz, nod] ----------
  function place(p, x, y, z) { const X = x * Math.exp(p[3]), Y = y * Math.exp(p[4]), Z = z * Math.exp(p[5]), c = Math.cos(p[6]), s = Math.sin(p[6]); return [c * X + s * Z + p[0], Y + p[1], -s * X + c * Z + p[2]]; }
  function layOne(T, S, kd, sub, back, p0, its) {
    let p = p0.slice(), cost = 0; const nP = T.nP;
    for (let it = 0; it < its; it++) {
      const s = Math.exp((p[3] + p[4] + p[5]) / 3), lim = (it < its * 0.4 ? 0.04 : it < its * 0.7 ? 0.02 : 0.01) * s;
      const A = Array.from({ length: 7 }, () => new Float64Array(7)), b = new Float64Array(7), c = Math.cos(p[6]), sn = Math.sin(p[6]); let sum = 0, cnt = 0;
      const row = (m, q, nq, w0) => {
        const w = place(p, m[0], m[1], m[2]), r = (w[0] - q[0]) * nq[0] + (w[1] - q[1]) * nq[1] + (w[2] - q[2]) * nq[2], d = Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2]);
        const u = d / lim, wt = w0 / (1 + u * u), X = m[0] * Math.exp(p[3]), Y = m[1] * Math.exp(p[4]), Z = m[2] * Math.exp(p[5]);
        const J = [nq[0], nq[1], nq[2], c * X * nq[0] - sn * X * nq[2], Y * nq[1], sn * Z * nq[0] + c * Z * nq[2], (-sn * X + c * Z) * nq[0] + (-c * X - sn * Z) * nq[2]];
        for (let i = 0; i < 7; i++) { b[i] -= wt * J[i] * r; for (let j = 0; j < 7; j++) A[i][j] += wt * J[i] * J[j]; }
        sum += w0 * Math.min(1, u * u / (1 + u * u)) * lim / s; cnt += w0;
      };
      const pts = [], pn = [];
      for (const j of sub) { const m = [T.P[j * 3], T.P[j * 3 + 1], T.P[j * 3 + 2]], w = place(p, ...m), i = kd.nearest(w[0], w[1], w[2])[1]; pts.push(w[0], w[1], w[2]);
        const nq = [S.N[i * 3], S.N[i * 3 + 1], S.N[i * 3 + 2]], nm = [nP[j * 3], nP[j * 3 + 1], nP[j * 3 + 2]], dn = (c * nm[0] + sn * nm[2]) * nq[0] + nm[1] * nq[1] + (-sn * nm[0] + c * nm[2]) * nq[2];
        if (dn < 0.3) { sum += lim / s; cnt += 1; continue; } row(m, [S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]], nq, 1); }
      // the other way round: the skin's points (above the chin) to the pattern, so no part of the head is left out
      const kt = new KDTree(Float64Array.from(pts)), zlo = place(p, ...T.at(LM.points.chin))[2];
      for (const i of back) { const q = [S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]]; if (q[2] < zlo) continue; const [d, k] = kt.nearest(q[0], q[1], q[2]); if (d > 0.09 * s) { sum += lim / s; cnt++; continue; }
        const j = sub[k]; row([T.P[j * 3], T.P[j * 3 + 1], T.P[j * 3 + 2]], q, [S.N[i * 3], S.N[i * 3 + 1], S.N[i * 3 + 2]], 1); }
      // held loosely to one size on all three axes, and to a level head
      const h = 0.02 * cnt * s * s * 0.01, mid = (p[3] + p[4] + p[5]) / 3; for (let k = 3; k < 6; k++) { A[k][k] += h; b[k] -= h * (p[k] - mid); } A[6][6] += h * 0.3; b[6] -= h * 0.3 * p[6]; for (let k = 0; k < 7; k++) A[k][k] += 1e-9 * cnt + 1e-12;
      const dx = solve(A, b); for (let k = 0; k < 7; k++) p[k] += Math.max(-0.15, Math.min(0.15, dx[k])); cost = sum / Math.max(cnt, 1);
      if (!p.every(isFinite) || s < 0.3 || s > 4 || Math.abs(p[6]) > 0.9) return { p: p0, cost: Infinity };
    }
    return { p, cost };
  }

  // S: the skin's samples; hint: { joint: the head bone's place, top: the skin's highest point near it }
  function lay(T, S, kd, hint) {
    const sub = T.use.filter((_, k) => k % 7 === 0), H = hint.top - hint.joint[2], back = [];
    const zs = hint.joint[2] - 0.2 * H; for (let i = 0; i < S.of.length; i++) if (S.P[i * 3 + 2] > zs) back.push(i); const st = Math.max(1, Math.floor(back.length / 500)), bk = back.filter((_, k) => k % st === 0);
    // where to start: the pattern's top at the skin's top (or a little over it, for a skull left open), a few sizes
    const topT = T.at(LM.points.crown)[2], tries = [];
    let x0 = 0, xn = 0; for (const i of bk) if (S.P[i * 3 + 2] > hint.top - 0.6 * H) { x0 += S.P[i * 3]; xn++; } x0 = xn ? x0 / xn : hint.joint[0];
    let tx = 0, tn = 0; for (const j of sub) if (T.P[j * 3 + 2] > -0.02) { tx += T.P[j * 3]; tn++; } tx /= tn;
    for (const k of [0.75, 0.95, 1.2, 1.5]) for (const lift of [0, 0.15]) { const s = k * H / 0.19, l = Math.log(s); tries.push([x0 - tx * s, hint.joint[1], hint.top + lift * H - topT * s, l, l, l, 0]); }
    const quick = tries.map(p => layOne(T, S, kd, sub, bk, p, 14)).sort((a, b) => a.cost - b.cost);
    return quick.slice(0, 3).map(r => layOne(T, S, kd, sub, bk, r.p, 25)).sort((a, b) => a.cost - b.cost)[0];
  }

  // ---------- 4. shrunk onto the skin ----------
  function shrink(T, S, kd, V, s) {
    const n = T.n, D = new Float64Array(n * 3), W = new Float64Array(n), G = new Float64Array(n * 3); let U = Float64Array.from(V);
    // [how stiff, how far it may reach, how much a neighbour's direction may differ]
    for (const [stiff, reach, dn] of [[60, 0.03, 0.4], [30, 0.025, 0.4], [12, 0.02, 0.4], [5, 0.016, 0.35], [2, 0.012, 0.3], [0.8, 0.01, 0.3], [0.3, 0.008, 0.3], [0.15, 0.006, 0.3]]) {
      const nn = normals(U, T.F); W.fill(0); G.fill(0);
      for (let i = 0; i < n; i++) {
        const q = kd.query(U[i * 3], U[i * 3 + 1], U[i * 3 + 2], 4); let g = 0;
        for (let k = 0; k < 4; k++) { const j = q.i[k]; if (j < 0 || q.d[k] > reach * s) continue; const a = S.N[j * 3], b = S.N[j * 3 + 1], c = S.N[j * 3 + 2]; if (a * nn[i * 3] + b * nn[i * 3 + 1] + c * nn[i * 3 + 2] < dn) continue;
          const h = (S.P[j * 3] - U[i * 3]) * a + (S.P[j * 3 + 1] - U[i * 3 + 1]) * b + (S.P[j * 3 + 2] - U[i * 3 + 2]) * c, w = 1 / (q.d[k] + 1e-4 * s); g += w; G[i * 3] += w * h * a; G[i * 3 + 1] += w * h * b; G[i * 3 + 2] += w * h * c; }
        if (g) { W[i] = T.ear.has(T.idx[i]) ? 0.15 : 1; for (let k = 0; k < 3; k++) G[i * 3 + k] /= g; }
      }
      D.fill(0); for (let i = 0; i < n * 3; i++) D[i] = G[i] * W[(i / 3) | 0];
      for (let it = 0; it < 80; it++) for (let i = 0; i < n; i++) { const nb = T.nb[i], m = nb.length; if (!m) continue; const w = W[i], d = w + stiff; for (let k = 0; k < 3; k++) { let a = 0; for (let q = 0; q < m; q++) a += D[nb[q] * 3 + k]; D[i * 3 + k] = (w * G[i * 3 + k] + stiff * a / m) / d; } }
      U = U.map((v, i) => v + D[i]);
    }
    return U;
  }

  // the whole reading. skin: { V, F } (the head's skin, with the body it belongs to or not); joint: the head bone's place;
  // tri: the 13,380-point body's triangles. Returns { V: 13,380 points (those off the head at NaN), on: 1 for a point of
  // the head, scale, off: how far the pattern lies from the skin (metres: middle, 95th of 100), covered: share of the
  // scalp with skin under it, cost }
  function read(skin, joint, tri) {
    const T = pattern(tri); if (!T.nP) T.nP = normals(T.P, T.F);
    let top = -Infinity; for (const i of skin.points || skin.F) { const x = skin.V[i * 3] - joint[0], y = skin.V[i * 3 + 1] - joint[1], z = skin.V[i * 3 + 2]; if (z > top && Math.hypot(x, y) < 1.2 * Math.max(0.1, z - joint[2])) top = z; }
    const H = top - joint[2]; if (!(H > 0)) return null;
    const S = samples([skin], { c: [joint[0], joint[1], joint[2] + 0.4 * H], r: 1.1 * H }, 0.025 * H); if (S.of.length < 60) return null;
    const kd = new KDTree(S.P), L = lay(T, S, kd, { joint, top }), p = L.p; if (!isFinite(L.cost)) return null;
    let U = new Float64Array(T.n * 3); for (let i = 0; i < T.n; i++) { const w = place(p, T.P[i * 3], T.P[i * 3 + 1], T.P[i * 3 + 2]); U[i * 3] = w[0]; U[i * 3 + 1] = w[1]; U[i * 3 + 2] = w[2]; }
    const s0 = Math.exp((p[3] + p[4] + p[5]) / 3); if (BRK !== "noshrink") U = shrink(T, S, kd, U, s0);
    const V = new Float64Array(TP.total * 3).fill(NaN), on = new Uint8Array(TP.total); T.idx.forEach((i, j) => { on[i] = 1; for (let k = 0; k < 3; k++) V[i * 3 + k] = U[j * 3 + k]; });
    const z = i => V[i * 3 + 2], scale = (z(LM.points.crown) - z(LM.points.chin)) / 0.216, off = [], full = LM.hair_regions.full; let cov = 0;
    for (const i of full) { const [d, j] = kd.nearest(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]), h = Math.abs((V[i * 3] - S.P[j * 3]) * S.N[j * 3] + (V[i * 3 + 1] - S.P[j * 3 + 1]) * S.N[j * 3 + 1] + (V[i * 3 + 2] - S.P[j * 3 + 2]) * S.N[j * 3 + 2]); if (d < 0.02 * scale) { cov++; off.push(h); } }
    off.sort((a, b) => a - b); return { V, on, scale, cost: L.cost, laid: p, covered: cov / full.length, off: off.length ? [off[off.length >> 1], off[Math.floor(off.length * 0.95)]] : [Infinity, Infinity], samples: S };
  }

  // What is on the head already. list: the pieces that follow the head besides its skin. Returns those that lie on the
  // scalp (old hair, a hat, a band: at least WORN of their points over the hair's ground, outside the skull, and
  // over at least 8 of the scalp's points: a pair of glasses' arms are not) or on the chin
  // and lip (an old beard: most of its points between chin and nose, in front of the ears, outside the skin), each
  // { piece, kind }; glasses, brows, eyes and teeth are left alone.
  const WORN = 0.25;
  function worn(list, fit, s, skin) {
    const V = fit.V, sc = LM.hair_regions.full, T = pattern(), all = N.take(V, Int32Array.from(T.idx)), nn = normals(all, T.F);
    const ka = new KDTree(all), z = i => V[i * 3 + 2], mid = (I, k) => I.reduce((a, i) => a + V[i * 3 + k], 0) / I.length, earX = mid([...LM.ear_l, ...LM.ear_r], 0), chinZ = z(LM.points.chin), mouthZ = mid(LM.mouth, 2), out = [];
    // (teeth sit behind the lips: hardly any of them can be seen from outside the skin)
    const shown = e => { const m = LM.mouth[0] * 3, S = samples([skin, e], { c: [V[m] - 0.03 * s, V[m + 1], V[m + 2]], r: 0.12 * s }, 0.004 * s); return S.share[1] > 0.35; };
    const isScalp = new Uint8Array(TP.total); for (const i of sc) isScalp[i] = 1;
    for (const e of list) {
      let on = 0, chin = 0, n = 0; const under = new Set(), st = Math.max(1, Math.floor(e.points.length / 400));
      for (let q = 0; q < e.points.length; q += st) {
        const v = e.points[q], p = [e.V[v * 3], e.V[v * 3 + 1], e.V[v * 3 + 2]], [d, j] = ka.nearest(p[0], p[1], p[2]), h = (p[0] - all[j * 3]) * nn[j * 3] + (p[1] - all[j * 3 + 1]) * nn[j * 3 + 1] + (p[2] - all[j * 3 + 2]) * nn[j * 3 + 2]; n++;
        if (h < -0.012 * s) continue; if (isScalp[T.idx[j]]) { on++; under.add(j); } if (h > -0.002 * s && d < 0.05 * s && p[0] > earX && p[2] < mouthZ + 0.028 * s && p[2] > chinZ - 0.12 * s) chin++;
      }
      if (on / n >= WORN && under.size >= 8) out.push({ piece: e, kind: "scalp", share: on / n }); else if (chin / n > 0.7 && (BRK === "teeth" || shown(e))) out.push({ piece: e, kind: "beard", share: chin / n });
    }
    return BRK === "nohats" ? [] : out;
  }

  // The pattern's points with no skin under them drawn in, toward the head's middle, to lie UNDER inside the old hair
  // that covered them, evenly with their neighbours (changes fit.V)
  const UNDER = 0.004;
  function under(old, fit, s) {
    if (!old.length) return; const T = pattern(), V = fit.V, S = fit.samples, kd = new KDTree(S.P), mid = (I, k) => I.reduce((a, i) => a + V[i * 3 + k], 0) / I.length, E = [...LM.ear_l, ...LM.ear_r];
    const C = [0.5 * (V[LM.points.brow * 3] + V[LM.points.nape * 3]), mid(E, 1), mid(E, 2)], U = [], R = [];
    for (const { V: P, F } of old) for (let t = 0; t < F.length; t += 3) for (const [a, b] of [[1 / 3, 1 / 3], [0.8, 0.1], [0.1, 0.8], [0.1, 0.1]]) { const q = [0, 1, 2].map(k => P[F[t] * 3 + k] * a + P[F[t + 1] * 3 + k] * b + P[F[t + 2] * 3 + k] * (1 - a - b) - C[k]), r = Math.hypot(...q); if (r > 0.03 * s) { U.push(q[0] / r, q[1] / r, q[2] / r); R.push(r); } }
    const ku = new KDTree(Float64Array.from(U)), n = T.n, need = new Float64Array(n), bare = new Uint8Array(n), dir = [], isScalp = new Set(LM.hair_regions.full);
    T.idx.forEach((i, j) => {
      const q = [0, 1, 2].map(k => V[i * 3 + k] - C[k]), r = Math.hypot(...q), d = kd.nearest(V[i * 3], V[i * 3 + 1], V[i * 3 + 2])[0]; dir.push(q.map(x => x / r)); if (d < 0.006 * s || !(isScalp.has(i) || q[2] > 0.03 * s)) return; bare[j] = 1;
      let lim = Infinity; for (const k of ku.ball(...dir[j], 0.12)) lim = Math.min(lim, R[k]); need[j] = Math.min(0.03 * s, Math.max(0, r - (lim - UNDER * s)));
    });
    let D = need.slice(); for (let it = 0; it < 12; it++) D = D.map((v, j) => { if (!bare[j]) return 0; let a = 0; for (const q of T.nb[j]) a += D[q]; return Math.max(need[j], a / T.nb[j].length); });
    T.idx.forEach((i, j) => { for (let k = 0; k < 3; k++) V[i * 3 + k] -= dir[j][k] * D[j]; });
  }

  // ---------- skin where the figure has none ----------
  // Many characters are made without the skin their old hair covers (no back of the head, no ears). Once that hair is off,
  // a short or tied style would show straight into the hollow head, so the pattern's own surface closes it.
  // gap: which of the pattern's triangles are wanted (asked before `under` draws the pattern in): each stretch of points
  // with no skin near them that takes in at least GAP of the scalp's. null: nothing to close.
  const GAP = 12;
  function gap(fit, s) {
    if (BRK === "hollow") return null;
    const T = pattern(), V = fit.V, kd = new KDTree(fit.samples.P), n = T.n, bare = new Uint8Array(n), up = new Int32Array(n), sc = new Set(LM.hair_regions.full), low = V[LM.points.nape * 3 + 2] - 0.04 * s;
    T.idx.forEach((i, j) => { up[j] = j; bare[j] = V[i * 3 + 2] > low && kd.nearest(V[i * 3], V[i * 3 + 1], V[i * 3 + 2])[0] > 0.006 * s ? 1 : 0; });
    const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
    for (let j = 0; j < n; j++) if (bare[j]) for (const q of T.nb[j]) if (bare[q]) up[find(q)] = find(j);
    const on = new Map(); for (let j = 0; j < n; j++) if (bare[j] && sc.has(T.idx[j])) { const r = find(j); on.set(r, (on.get(r) || 0) + 1); }
    const want = j => bare[j] && (on.get(find(j)) || 0) >= GAP, F = []; for (let t = 0; t < T.F.length; t += 3) if (want(T.F[t]) || want(T.F[t + 1]) || want(T.F[t + 2])) F.push(T.F[t], T.F[t + 1], T.F[t + 2]);
    return F.length ? { F, bare } : null;
  }
  // the closing skin itself: { P, N (the hair's frame), F, rim: 1 for a point over the figure's own skin (tucked 1 mm
  // under it), foot: the skin point nearest each, tone: the skin point its colour is taken from, on the back of the neck }. skin: { V, F, points }
  function close(g, fit, s, skin) {
    const T = pattern(), all = N.take(fit.V, Int32Array.from(T.idx)), nn = normals(all, T.F), re = new Map(), P = [], Q = [], rim = [], F = [];
    for (const j of g.F) { if (!re.has(j)) { re.set(j, rim.length); const d = g.bare[j] ? 0 : -0.001 * s; for (let k = 0; k < 3; k++) { P.push(all[j * 3 + k] + d * nn[j * 3 + k]); Q.push(nn[j * 3 + k]); } rim.push(g.bare[j] ? 0 : 1); } F.push(re.get(j)); }
    const kd = new KDTree(N.take(skin.V, Int32Array.from(skin.points))), at = (x, y, z) => skin.points[kd.nearest(x, y, z)[1]], foot = [], np = LM.points.nape * 3, tone = at(fit.V[np], fit.V[np + 1], fit.V[np + 2] - 0.035 * s);
    for (let i = 0; i < rim.length; i++) foot.push(at(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
    const nb = rim.map(() => new Set()); for (let t = 0; t < F.length; t += 3) for (let k = 0; k < 3; k++) nb[F[t + k]].add(F[t + (k + 1) % 3]).add(F[t + (k + 2) % 3]);
    return { P: Float64Array.from(P), N: Float64Array.from(Q), F: Int32Array.from(F), tone, foot, rim, nb: nb.map(x => [...x]) };
  }

  const api = { gap, close, under, worn, pieces, normals, samples, pattern, read };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberAnyHead = api;
})(typeof window !== "undefined" ? window : null);
