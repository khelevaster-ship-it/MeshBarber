// The hair's own bones (plan stage 5): where hair hangs free of the head (tails, braids, long locks, long beards), a
// few small bones in chains so an engine can swing it; everything else follows the head bone alone.
// One rule for every style, no per-style settings:
//   1. A piece hangs free below the hang line: the chin in front of the ears, the nape behind them (the head's own
//      named points, so the line moves with every head). Its free part is from the first point after which it stays
//      below that line. Free parts shorter than FREE_MIN (scaled with the head) stay on the head.
//   2. A beard swings as one: its free parts make one chain. The head hair's free parts that all start within CLUSTER
//      of each other (scaled) make a chain; past MAX_CHAINS (8, the beard's included) the two nearest chains merge.
//   3. A chain gets one bone for every BONE_LEN of its length, 1 to 4; all chains together at most MAX_BONES (16):
//      the chain with the most bones (then the longest) gives one up first.
//   4. Each connected piece of the hair (a card, a tube) follows one hanging path whole: the path it was made from, if
//      that hangs; else the one most of its points lie nearest; or the head bone alone if none is near it. Its points take the head bone above that path's free part and, along the free part, blend from the
//      head bone into the chain's bones in turn (linear between the bones' middles), at most two at a time.
// Works in the hair's frame (x front, y left, z up, metres). Same hair in, same bones out (no randomness).
(function rigSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const N = NODE ? require("./np.js") : root.MeshBarberNp;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const MAX_BONES = 16, MAX_CHAINS = 8, MAX_PER_CHAIN = 4, FREE_MIN = 0.05, CLUSTER = 0.05, BONE_LEN = 0.09, REACH = 0.035, SAMPLES = 41;
  // the pieces that can hang: paths of strands, plaits and cores (not the top's cards, buns, the beard's root layer or wisps)
  const HANGS = new Set(["locks", "locks_in", "braid", "braid_tube", "tail", "tail_tube", "rope_tube", "beard", "beard_core_tube"]);
  const BEARDY = k => k === "beard" || k === "beard_core_tube";
  const SORT = { tail: "tail", tail_tube: "tail", braid: "braid", braid_tube: "braid", rope_tube: "lock", locks: "long", locks_in: "long", beard: "beard", beard_core_tube: "beard" };

  const pt = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function arc(P) { const m = P.length / 3, s = new Float64Array(m); for (let i = 1; i < m; i++) s[i] = s[i - 1] + dist(pt(P, i), pt(P, i - 1)); return s; }
  // P resampled at n points evenly by length between lengths a and b
  function along(P, s, a, b, n) {
    const o = new Float64Array(n * 3), m = s.length;
    for (let j = 0; j < n; j++) {
      const t = a + (b - a) * j / (n - 1); let i = 1; while (i < m - 1 && s[i] < t) i++;
      const d = s[i] - s[i - 1], f = d > 0 ? N.clip((t - s[i - 1]) / d, 0, 1) : 0;
      for (let k = 0; k < 3; k++) o[j * 3 + k] = P[(i - 1) * 3 + k] * (1 - f) + P[i * 3 + k] * f;
    }
    return o;
  }

  // the hang line for one point: the chin's height in front of the ears, the nape's behind them
  function hangLine(H) {
    const V = H.v, LM = H.LM, at = k => pt(V, LM.points[k]);
    let ex = 0; const ears = [...LM.ear_l, ...LM.ear_r]; for (const i of ears) ex += V[i * 3]; ex /= ears.length;
    const chin = at("chin")[2], nape = at("nape")[2];
    if (BRK === "nohangline") return () => Infinity; // break: everything counts as free
    return p => (p[0] > ex ? chin : nape);
  }

  // the free pieces of the hair: { kind, sort, P, s, s0, L, start }
  function freePieces(H, rec) {
    const s = H.scale, line = hangLine(H), out = [];
    rec.forEach((r, ri) => {
      if (!HANGS.has(r.kind) || !r.P || r.P.length < 9) return;
      const m = r.P.length / 3; let i0 = -1;
      for (let i = m - 1; i >= 0; i--) { if (pt(r.P, i)[2] < line(pt(r.P, i))) i0 = i; else break; }
      if (i0 < 0 || i0 >= m - 1) return;
      const sa = arc(r.P), s0 = i0 > 0 ? sa[i0 - 1] + (sa[i0] - sa[i0 - 1]) * 0.5 : 0, L = sa[m - 1] - s0;
      if (L < FREE_MIN * s) return;
      out.push({ ri, kind: r.kind, sort: SORT[r.kind], beard: BEARDY(r.kind), P: r.P, s: sa, s0, L, start: pt(along(r.P, sa, s0, s0, 2), 0) });
    });
    return out;
  }

  // the chains: free pieces grouped by where they start, each with its bones' joints along its middle line
  function chains(H, rec) {
    const s = H.scale, fp = freePieces(H, rec);
    // complete linkage: the two groups whose farthest starts are nearest join, while every start in the joined group lies
    // within CLUSTER of every other and all are the same sort (a curtain of locks becomes a few chains, not one)
    const bi = [], hi = []; fp.forEach((p, i) => (p.beard && BRK !== "beardsplit" ? bi : hi).push(i));
    let groups = hi.map(i => [i]).concat(BRK === "beardsplit" ? [] : bi.length ? [bi] : []);
    const lim = CLUSTER * s * (BRK === "oneclump" ? 100 : 1), far = (A, B) => { let m = 0; for (const a of A) for (const b of B) m = Math.max(m, fp[a].beard !== fp[b].beard ? Infinity : dist(fp[a].start, fp[b].start)); return m; };
    for (;;) {
      let best = null;
      for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) { const d = far(groups[a], groups[b]); if (d < lim && (!best || d < best[0])) best = [d, a, b]; }
      if (!best) break;
      const g = groups[best[1]].concat(groups[best[2]]).sort((x, y) => x - y); groups = groups.filter((_, i) => i !== best[1] && i !== best[2]); groups.push(g);
    }
    const centre = g => { const c = [0, 0, 0]; for (const j of g) for (let k = 0; k < 3; k++) c[k] += fp[j].start[k] / g.length; return c; };
    while (groups.length > MAX_CHAINS && BRK !== "manychains") { // the two nearest groups (same sort first) become one
      let best = null;
      for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) {
        const d = dist(centre(groups[a]), centre(groups[b])) + (fp[groups[a][0]].beard !== fp[groups[b][0]].beard ? 10 : 0);
        if (!best || d < best[0]) best = [d, a, b];
      }
      const g = groups[best[1]].concat(groups[best[2]]).sort((x, y) => x - y); groups = groups.filter((_, i) => i !== best[1] && i !== best[2]); groups.push(g);
    }
    groups.sort((a, b) => a[0] - b[0]);
    const C = H.C, list = groups.map(g => {
      const L = g.reduce((a, j) => a + fp[j].L, 0) / g.length, line = new Float64Array(SAMPLES * 3);
      for (const j of g) { const q = along(fp[j].P, fp[j].s, fp[j].s0, fp[j].s0 + fp[j].L, SAMPLES); for (let k = 0; k < line.length; k++) line[k] += q[k] / g.length; }
      // its name: the sort most of its pieces are, and the side it starts on
      const cnt = {}; for (const j of g) cnt[fp[j].sort] = (cnt[fp[j].sort] || 0) + 1;
      const sort = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || (a < b ? -1 : 1))[0], st = centre(g);
      const az = Math.atan2(st[1] - C[1], st[0] - C[0]) * 180 / Math.PI;
      const side = sort === "beard" ? "" : Math.abs(az) >= 135 ? "back" : Math.abs(az) < 45 ? "front" : az > 0 ? "l" : "r";
      return { members: g.map(j => fp[j].ri), pieces: g.map(j => fp[j]), L, line, sort, side, n: Math.max(1, Math.min(MAX_PER_CHAIN, Math.round(L / (BONE_LEN * s)))) };
    });
    const total = () => list.reduce((a, c) => a + c.n, 0);
    while (total() > MAX_BONES && BRK !== "toomanybones") { let k = 0; list.forEach((c, i) => { if (c.n > list[k].n || (c.n === list[k].n && c.L > list[k].L)) k = i; }); list[k].n--; }
    // names: hair_<sort>_<side>, numbered where two share one; bones _01, _02 ... from the root down
    const seen = {}; list.forEach(c => { const b = "hair_" + c.sort + (c.side ? "_" + c.side : ""); seen[b] = (seen[b] || 0) + 1; c.base = b; });
    const k2 = {}; list.forEach(c => { if (seen[c.base] > 1) { k2[c.base] = (k2[c.base] || 0) + 1; c.name = c.base + "_" + k2[c.base]; } else c.name = c.base; });
    for (const c of list) {
      const sa = arc(c.line), Lc = sa[sa.length - 1], J = along(c.line, sa, 0, Lc, c.n + 1);
      c.bones = []; for (let b = 0; b < c.n; b++) c.bones.push({ name: c.name + "_" + String(b + 1).padStart(2, "0"), head: pt(J, b), tail: pt(J, b + 1) });
    }
    return list;
  }

  // weights for a part's points V (hair frame, triangles F) against the chains: J (4 a point: 0 the head bone, 1.. the
  // hair bones in chain order) and W (4 a point, adding to 1). Each connected piece of the mesh (a card, a tube) follows
  // one hanging path whole, the one most of its points lie nearest, so no piece is pulled apart between two chains.
  function weigh(H, list, V, F, src, uv) {
    const n = V.length / 3, J = new Uint16Array(n * 4), W = new Float32Array(n * 4), s = H.scale, R = REACH * s;
    for (let v = 0; v < n; v++) W[v * 4] = 1;
    const S = []; let first = 1;
    for (const c of list) { for (const p of c.pieces) { const m = 4 * SAMPLES, Q = along(p.P, p.s, 0, p.s[p.s.length - 1], m), sq = arc(Q); S.push({ c, first, p, Q, sq }); } first += c.n; }
    if (!S.length) return { J, W };
    let top = -Infinity; for (const e of S) for (let i = 0; i < e.Q.length; i += 3) top = Math.max(top, e.Q[i + 2]);
    const near = (e, x, y, z) => { const Q = e.Q; let bd = Infinity, bi = 0; for (let i = 0; i < Q.length; i += 3) { const dx = Q[i] - x, dy = Q[i + 1] - y, dz = Q[i + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = i / 3; } } return [bd, bi]; };
    // the mesh's connected pieces
    const up = new Int32Array(n); for (let i = 0; i < n; i++) up[i] = i;
    const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
    if (BRK !== "perpoint") for (let t = 0; t < F.length; t += 3) { const a = find(F[t]), b = find(F[t + 1]), c = find(F[t + 2]); up[b] = a; up[find(c)] = a; }
    const firstFace = new Int32Array(n).fill(-1); for (let t = F.length - 3; t >= 0; t -= 3) firstFace[F[t]] = t;
    const comps = new Map(); for (let v = 0; v < n; v++) { const r = find(v); if (!comps.has(r)) comps.set(r, []); comps.get(r).push(v); }
    const U = new Float64Array(n), follow = new Array(n).fill(null), exact = new Uint8Array(n);
    for (const pts of comps.values()) {
      // the path it follows: the one it was made from, if that hangs; else each of up to 24 of its points (evenly through it) votes for the path nearest it, within reach
      const votes = new Map(), step = Math.max(1, Math.floor(pts.length / 24)), own = src && BRK !== "nosource" ? S.findIndex(e => e.p.ri === src[pts[0]]) : -1;
      if (own >= 0) votes.set(own, 1);
      else for (let k = 0; k < pts.length; k += step) {
        const v = pts[k], x = V[v * 3], y = V[v * 3 + 1], z = V[v * 3 + 2]; if (z > top + R) continue;
        let bd = R * R, be = -1; S.forEach((e, ei) => { const [d] = near(e, x, y, z); if (d < bd) { bd = d; be = ei; } });
        if (be >= 0) votes.set(be, (votes.get(be) || 0) + 1);
      }
      if (!votes.size) continue;
      const e = S[[...votes.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]];
      // a card made from this very path runs along it root to tip: its own length along it (uv's second number) says
      // where each row is; anything else, the nearest point on the path
      const Lp = e.p.s[e.p.s.length - 1], byUv = own >= 0 && uv && BRK !== "norows";
      // a tube (hair/head.js tube: rings of points round its path, then its two end points) gives
      // each ring one place along the path: the mean of its points' nearest places
      const tubeRing = !uv && BRK !== "norows" ? ringOf(pts, F, firstFace) : 0;
      for (const v of pts) { if (byUv) { U[v] = (uv[v * 2 + 1] * Lp - e.p.s0) / e.p.L; exact[v] = 1; } else { const p = [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]], [, bi] = near(e, p[0], p[1], p[2]); U[v] = (e.sq[bi] - e.p.s0) / e.p.L; } follow[v] = e; }
      if (tubeRing) {
        const m = (pts.length - 2) / tubeRing, at = [];
        for (let r = 0; r < m; r++) { let a = 0; for (let j = 0; j < tubeRing; j++) a += U[pts[r * tubeRing + j]]; a /= tubeRing; at.push(a); for (let j = 0; j < tubeRing; j++) { U[pts[r * tubeRing + j]] = a; exact[pts[r * tubeRing + j]] = 1; } }
        U[pts[m * tubeRing]] = at[0]; U[pts[m * tubeRing + 1]] = at[m - 1]; exact[pts[m * tubeRing]] = exact[pts[m * tubeRing + 1]] = 1;
      }
    }
    // a card's points across one row (the same place along the card) share one place along the path: their mean
    if (uv && src && BRK !== "norows") {
      const rows = new Map(); for (let v = 0; v < n; v++) if (follow[v]) { const k = src[v] + ":" + uv[v * 2 + 1]; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(v); }
      for (const r of rows.values()) { let m = 0; for (const v of r) m += U[v]; m /= r.length; for (const v of r) U[v] = m; }
    }
    for (let v = 0; v < n; v++) {
      const e = follow[v]; if (!e) continue; const u = U[v], nb = e.c.n; if (u <= 0) continue;
      // knots: the head bone at the free part's start, then each bone's middle; past the last middle, the last bone
      const t = Math.min(u, 1) * nb; let a, b, f;
      if (BRK === "hardweights") { J[v * 4] = e.first + Math.min(nb - 1, Math.floor(t)); continue; }
      if (t <= 0.5) { a = 0; b = e.first; f = t / 0.5; }
      else if (t >= nb - 0.5) { a = e.first + nb - 1; b = a; f = 0; }
      else { const k = Math.floor(t - 0.5); a = e.first + k; b = a + 1; f = t - 0.5 - k; }
      if (a === b) { J[v * 4] = a; W[v * 4] = 1; }
      else { J[v * 4] = a; W[v * 4] = 1 - f; J[v * 4 + 1] = b; W[v * 4 + 1] = f; }
    }
    return { J, W };
  }

  // a tube's ring size, read from its first triangle (a0, b0 = a0 + ring, a1), if its points are rings of that size and
  // two end points; else 0
  function ringOf(pts, F, firstFace) {
    const t = firstFace[pts[0]]; if (t < 0) return 0; const r = F[t + 1] - F[t];
    if (r < 3 || (pts.length - 2) % r || (pts.length - 2) / r < 2) return 0;
    for (let k = 1; k < pts.length; k++) if (pts[k] !== pts[0] + k) return 0;
    return r;
  }

  // the whole rig for a made hair: chains (with bones) and, for each part to be written, its weights
  function rig(res, parts) {
    const H = res.H, list = chains(H, (res.info && res.info.rec) || res.rec);
    return { chains: list, bones: list.reduce((a, c) => a.concat(c.bones), []), weights: parts.map(([, V, F, e]) => weigh(H, list, V, F, e && e.R, e && e.uv)) };
  }

  const api = { rig, chains, weigh, freePieces, MAX_BONES, MAX_CHAINS, MAX_PER_CHAIN, FREE_MIN, BONE_LEN, HANGS };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberRig = api;
})(typeof window !== "undefined" ? window : null);
