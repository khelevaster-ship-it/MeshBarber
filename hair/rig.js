// The hair's own bones (plan stage 5), laid out as the approved hair movement's rig was (stage 3, Reel F, approved
// 27 Nov 2026: notes/hair_stage3/movement): a hair_root bone on the head bone and under it short chains where hair hangs
// free, so an engine can swing it; everything else follows the head.
// One rule for every style, no per-style settings:
//   1. Where a piece hangs free. Loose locks (and the locks style's ropes): below the mouth in front of the ears, below
//      1.5 cm under the ears behind them (the back of the skull curves in under the ears). A beard: below the chin.
//      Braids and tails: from 1 cm below their top, where they leave their tie. Shorter than FREE_MIN: on the head.
//   2. The chains sit in the shared skeleton's fixed hair slots (agreed with MeshTailor 18 Dec 2026; bones 155-172):
//      hair_back_l/_r (4 bones each), hair_side_l/_r (3 each), hair_beard (3). Loose locks: the back fall's left and
//      right halves (blended across 3 cm either side of the middle, so the back never splits) and the side locks left
//      and right, front of the shoulders. A beard is one chain. Each braid or tail (plaits starting within CLUSTER of
//      each other) takes the side slot of its side, or a back slot when it starts in the middle; a slot already taken
//      takes it in with what it holds.
//   3. Bones: one for every BONE_LEN of a chain's length, up to the slot's size (a tail at least 4, a braid and a beard
//      at least 3, as approved, where the slot has room). With hair_root, at most 18 hair bones.
//   4. Weights: each connected piece of the hair (a card, a tube) follows one hanging strand whole: the strand it was
//      made from, if that hangs; a card made from none follows the one most of its points lie nearest (or the head if
//      none is near); a solid not made round a hanging strand (the top's shell, a knot, the beard's root layer) stays
//      on the head. Down the strand's free part it blends from the head into the chain over BAND (5 cm), then is
//      shared between the two bones whose middles it lies between. At most four weights a point, adding to 1.
// Works in the hair's frame (x front, y left, z up, metres). Same hair in, same bones out (no randomness).
(function rigSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const N = NODE ? require("./np.js") : root.MeshBarberNp;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const MAX_BONES = 18, MAX_PER_CHAIN = 4, FREE_MIN = 0.05, CLUSTER = 0.05, BONE_LEN = 0.09, BAND = 0.05, SOFT = 0.03, REACH = 0.035, SAMPLES = 41;
  // a braid or tail that starts more than SIDE from the middle is a left or right one; the approved rig's bone counts
  // (Reel F, 27 Nov) kept as floors: a tail whips on 4 bones, a beard swings on 3
  const SIDE = 0.02, FLOOR = { tail: 4, beard: 3, braid: 3 };
  // the shared skeleton's hair slots (bones 155-172 of 173, under hair_root on the head) and how many bones each has
  // (from the suite's shared handoff_core.js, home MeshTailor: its HAIR_SIZES, so MeshBarber and the skeleton agree)
  const HO = NODE ? require("../handoff_core.js") : root.HandoffCore;
  const SLOTS = HO.HAIR_SIZES.map(([n]) => n), SLOT_SIZE = Object.fromEntries(HO.HAIR_SIZES.map(([n, k]) => [n.replace(/_[lr]$/, ""), k]));
  // the pieces that can hang: paths of strands, plaits and cores (not the top's cards, buns, the beard's root layer or wisps)
  const HANGS = new Set(["locks", "locks_in", "braid", "braid_tube", "tail", "tail_tube", "rope_tube", "beard", "beard_core_tube"]);
  const SORT = { tail: "tail", tail_tube: "tail", braid: "braid", braid_tube: "braid", rope_tube: "fall", locks: "fall", locks_in: "fall", beard: "beard", beard_core_tube: "beard" };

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

  // the head's levels: the ears' front-back place and height, the mouth, the chin; and the shoulders' front-back place
  // (the middle of the body's points round the shoulder joints: 8-20 cm below the nape, 12-20 cm out from the middle)
  function levels(H) {
    const V = H.v, LM = H.LM, s = H.scale, mean = (idx, k) => { let a = 0; for (const i of idx) a += V[i * 3 + k]; return a / idx.length; };
    const ears = [...LM.ear_l, ...LM.ear_r], nape = V[LM.points.nape * 3 + 2];
    let sx = 0, sn = 0; for (let i = 0; i < H.count; i++) { const y = Math.abs(V[i * 3 + 1] - H.C[1]), z = V[i * 3 + 2]; if (y > 0.12 * s && y < 0.2 * s && z < nape - 0.08 * s && z > nape - 0.2 * s) { sx += V[i * 3]; sn++; } }
    return { earX: mean(ears, 0), earZ: mean(ears, 2), mouthZ: mean(LM.mouth, 2), chinZ: V[LM.points.chin * 3 + 2], shoulderX: sn ? sx / sn : mean(ears, 0) };
  }
  // the line a point hangs free below, for each sort
  function lineOf(H, Lv) {
    const s = H.scale;
    if (BRK === "nohangline") return () => () => Infinity; // break: everything counts as free
    return sort => sort === "beard" ? () => Lv.chinZ : p => (p[0] > Lv.earX ? Lv.mouthZ : Lv.earZ - (BRK === "earline" ? 0 : 0.015 * s));
  }

  // the free pieces of the hair: { ri, kind, sort, P, s, s0, L, start, top, mid }
  function freePieces(H, rec, Lv) {
    const s = H.scale, line = lineOf(H, Lv || levels(H)), out = [];
    rec.forEach((r, ri) => {
      if (!HANGS.has(r.kind) || !r.P || r.P.length < 9) return;
      const sort = SORT[r.kind], m = r.P.length / 3, sa = arc(r.P); let s0;
      if ((sort === "braid" || sort === "tail") && BRK !== "tiefree") s0 = Math.min(0.01 * s, sa[m - 1]);
      else {
        const ln = line(sort); let i0 = -1;
        for (let i = m - 1; i >= 0; i--) { if (pt(r.P, i)[2] < ln(pt(r.P, i))) i0 = i; else break; }
        if (i0 < 0 || i0 >= m - 1) return;
        s0 = i0 > 0 ? sa[i0 - 1] + (sa[i0] - sa[i0 - 1]) * 0.5 : 0;
      }
      const L = sa[m - 1] - s0; if (L < FREE_MIN * s) return;
      const F = along(r.P, sa, s0, sa[m - 1], 9), mid = [0, 0, 0]; for (let j = 0; j < 9; j++) for (let k = 0; k < 3; k++) mid[k] += F[j * 3 + k] / 9;
      out.push({ ri, kind: r.kind, sort, P: r.P, s: sa, s0, L, start: pt(F, 0), top: pt(r.P, 0), mid });
    });
    return out;
  }

  // the chains: { name, sort, side, homes: pieces with their shares, line (middle line), L, n, bones }
  // few: falling hair, where a stray lock or two in front of a shoulder swings with the back, not as a chain of its own
  function chains(H, rec, few) {
    const s = H.scale, Lv = levels(H), fp = freePieces(H, rec, Lv), C = H.C, list = [];
    const add = (name, sort, side, homes) => { if (homes.some(h => h.share > 0)) list.push({ name, sort, side, homes: homes.filter(h => h.share > 0) }); };
    // loose locks: the back fall's halves and the side locks, by where the free part lies
    const falls = fp.filter(p => p.sort === "fall"), left = p => p.mid[1] - C[1], ahead = p => p.mid[0] > Lv.shoulderX, some = few ? [1, -1].map(q => falls.filter(p => ahead(p) && (left(p) > 0 ? 1 : -1) === q).length >= 0.06 * falls.length) : [true, true], front = p => ahead(p) && some[left(p) > 0 ? 0 : 1];
    const soft = p => BRK === "hardhalves" ? (left(p) > 0 ? 1 : 0) : N.clip((left(p) + SOFT * s) / (2 * SOFT * s), 0, 1);
    add("back_l", "fall", "l", falls.filter(p => !front(p)).map(p => ({ p, share: soft(p) })));
    add("back_r", "fall", "r", falls.filter(p => !front(p)).map(p => ({ p, share: 1 - soft(p) })));
    add("side_l", "fall", "l", falls.filter(p => front(p) && left(p) > 0).map(p => ({ p, share: 1 })));
    add("side_r", "fall", "r", falls.filter(p => front(p) && left(p) <= 0).map(p => ({ p, share: 1 })));
    if (BRK === "beardsplit") fp.filter(p => p.sort === "beard").forEach((p, i) => add("beard_" + (i + 1), "beard", "", [{ p, share: 1 }]));
    else add("beard", "beard", "", fp.filter(p => p.sort === "beard").map(p => ({ p, share: 1 })));
    // braids and tails: plaits that all start within CLUSTER of each other are one braid (complete linkage)
    const ties = [];
    for (const sort of ["braid", "tail"]) {
      const ps = fp.filter(p => p.sort === sort); let groups = ps.map(p => [p]);
      const lim = CLUSTER * s * (BRK === "oneclump" ? 100 : 1), far = (A, B) => { let m = 0; for (const a of A) for (const b of B) m = Math.max(m, dist(a.start, b.start)); return m; };
      for (;;) {
        let best = null;
        for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) { const d = far(groups[a], groups[b]); if (d < lim && (!best || d < best[0])) best = [d, a, b]; }
        if (!best) break;
        const g = groups[best[1]].concat(groups[best[2]]); groups = groups.filter((_, i) => i !== best[1] && i !== best[2]); groups.push(g);
      }
      for (const g of groups) ties.push({ sort, g });
    }
    const centre = g => { const c = [0, 0, 0]; for (const p of g) for (let k = 0; k < 3; k++) c[k] += p.start[k] / g.length; return c; };
    ties.sort((a, b) => a.g[0].ri - b.g[0].ri);
    // the skeleton's fixed hair slots (agreed with MeshTailor, 18 Dec 2026): a braid or tail starting more than SIDE
    // left or right of the middle takes that side's slot, one in the middle a back slot (the left, then the right if
    // the left is taken); a slot already taken takes the plait in with what it has (its first sort sets its swing)
    const sideOf = c => { const y = c[1] - C[1]; return Math.abs(y) > SIDE * s ? (y > 0 ? "l" : "r") : ""; };
    const slotOf = name => list.find(c => c.name === name);
    for (const t of ties) {
      const sd = sideOf(centre(t.g)), homes = t.g.map(p => ({ p, share: 1 }));
      const name = sd ? "side_" + sd : !slotOf("back_l") ? "back_l" : !slotOf("back_r") ? "back_r" : "back_l";
      const have = slotOf(name);
      if (have && BRK !== "slotclash") have.homes = have.homes.concat(homes);
      else add(name, t.sort, sd || (name === "back_l" ? "l" : "r"), homes);
    }
    list.sort((a, b) => SLOTS.indexOf(a.name) - SLOTS.indexOf(b.name));
    // each chain's middle line (its pieces' free parts, by share) and length; bones by length, within the slot's size
    for (const c of list) {
      const line = new Float64Array(SAMPLES * 3); let tw = 0, L = 0;
      for (const { p, share } of c.homes) { const q = along(p.P, p.s, p.s0, p.s0 + p.L, SAMPLES); for (let k = 0; k < line.length; k++) line[k] += q[k] * share; tw += share; L += p.L * share; }
      for (let k = 0; k < line.length; k++) line[k] /= tw; c.L = L / tw; c.line = line;
      const cap = BRK === "slotsize" ? 9 : SLOT_SIZE[c.name.replace(/_[lr]$/, "")] || 1;
      c.n = Math.min(cap, Math.max(BRK === "nofloor" ? 1 : FLOOR[c.sort] || 1, Math.ceil(c.L / (BONE_LEN * s))));
    }
    // names: hair_<slot>; bones _01, _02 ... from the root down
    list.forEach(c => { c.name = "hair_" + c.name; });
    for (const c of list) {
      const sa = arc(c.line), Lc = sa[sa.length - 1], J = along(c.line, sa, 0, Lc, c.n + 1);
      c.Lc = Lc; c.members = c.homes.map(h => h.p.ri); c.pieces = c.homes.map(h => h.p);
      c.bones = []; for (let b = 0; b < c.n; b++) c.bones.push({ name: c.name + "_" + String(b + 1).padStart(2, "0"), head: pt(J, b), tail: pt(J, b + 1) });
    }
    return list;
  }

  // A (the falling hair only): each point's own place along the path its piece was made round, 0 to 1
  function weigh(H, list, V, F, src, uv, A) {
    const n = V.length / 3, J = new Uint16Array(n * 4), W = new Float32Array(n * 4), s = H.scale, R = REACH * s;
    for (let v = 0; v < n; v++) W[v * 4] = 1;
    // every hanging strand once, with the chains it belongs to (a back-fall strand near the middle: both halves); joint
    // numbers: 0 the head, 1 hair_root (no weight of its own), then each chain's bones in order
    const S = [], byRi = new Map(); let first = 2;
    for (const c of list) { for (const { p, share } of c.homes) { let e = byRi.get(p.ri); if (!e) { const Q = along(p.P, p.s, 0, p.s[p.s.length - 1], 4 * SAMPLES); e = { p, Q, sq: arc(Q), homes: [] }; byRi.set(p.ri, e); S.push(e); } e.homes.push({ c, first, share }); } first += c.n; }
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
      // falling hair: every piece has a path of its own, so one whose path does not hang stays on the head
      else if (A) continue;
      // a solid not made round a hanging strand (the top's shell, a knot, a bun, the beard's root layer) sits on the head
      else if (src && !uv && BRK !== "shellvotes") continue;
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
      for (const v of pts) { if (byUv) { U[v] = ((A && BRK !== "flowplace" ? A[v] : uv[v * 2 + 1]) * Lp - e.p.s0) / e.p.L; exact[v] = 1; } else { const p = [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]], [, bi] = near(e, p[0], p[1], p[2]); U[v] = (e.sq[bi] - e.p.s0) / e.p.L; } follow[v] = e; }
      if (tubeRing) {
        const m = (pts.length - 2) / tubeRing, at = [];
        // a tube round its own path has a ring at each of the path's points: that point's place, exactly (a path that
        // loops back near itself, like a tail out of a knot, would fool the nearest place)
        const exactRings = own >= 0 && m === e.p.s.length;
        for (let r = 0; r < m; r++) { let a = 0; for (let j = 0; j < tubeRing; j++) a += U[pts[r * tubeRing + j]]; a = exactRings ? (e.p.s[r] - e.p.s0) / e.p.L : a / tubeRing; at.push(a); for (let j = 0; j < tubeRing; j++) { U[pts[r * tubeRing + j]] = a; exact[pts[r * tubeRing + j]] = 1; } }
        U[pts[m * tubeRing]] = at[0]; U[pts[m * tubeRing + 1]] = at[m - 1]; exact[pts[m * tubeRing]] = exact[pts[m * tubeRing + 1]] = 1;
      }
    }
    // a card's points across one row (the same place along the card) share one place along the path: their mean
    if (uv && src && !A && BRK !== "norows") {
      const rows = new Map(); for (let v = 0; v < n; v++) if (follow[v]) { const k = src[v] + ":" + uv[v * 2 + 1]; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(v); }
      for (const r of rows.values()) { let m = 0; for (const v of r) m += U[v]; m /= r.length; for (const v of r) U[v] = m; }
    }
    for (let v = 0; v < n; v++) {
      const e = follow[v]; if (!e || U[v] <= 0) continue;
      // for each chain the strand is in: metres down the chain; the head blends into it over BAND; then shared between
      // the two bones whose middles it lies between (the first alone above its middle, the last alone below its)
      const D = new Map(); let hang = 0;
      for (const h of e.homes) {
        const c = h.c, nb = c.n, sq = Math.min(U[v], 1) * c.Lc, hg = BRK === "noband" ? 1 : N.clip(sq / (BAND * s), 0, 1);
        const f = N.clip(sq / (c.Lc / nb) - 0.5, 0, nb - 1), a = Math.floor(f), b = Math.min(a + 1, nb - 1), fb = f - a;
        if (BRK === "hardweights") { D.set(h.first + Math.min(nb - 1, Math.floor(sq / (c.Lc / nb))), (D.get(h.first + Math.min(nb - 1, Math.floor(sq / (c.Lc / nb)))) || 0) + h.share); hang += h.share; continue; }
        D.set(h.first + a, (D.get(h.first + a) || 0) + hg * (1 - fb) * h.share); D.set(h.first + b, (D.get(h.first + b) || 0) + hg * fb * h.share); hang += hg * h.share;
      }
      D.set(0, Math.max(0, 1 - hang));
      const top = [...D.entries()].filter(x => x[1] > 0).sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 4), sum = top.reduce((a, x) => a + x[1], 0);
      top.forEach(([j, w], k) => { J[v * 4 + k] = j; W[v * 4 + k] = w / sum; });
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
  // bones: hair_root first (at the head bone, with no weight of its own; only if anything hangs), then each chain's
  function rig(res, parts) {
    const H = res.H, list = chains(H, (res.info && res.info.rec) || res.rec, res.flow);
    const bones = list.length ? [{ name: "hair_root", root: true }].concat(list.reduce((a, c) => a.concat(c.bones), [])) : [];
    return { chains: list, bones, weights: parts.map(([, V, F, e]) => weigh(H, list, V, F, e && e.R, e && e.uv, e && e.A)) };
  }

  const api = { rig, chains, weigh, freePieces, levels, MAX_BONES, MAX_PER_CHAIN, SLOTS, SLOT_SIZE, FREE_MIN, BONE_LEN, BAND, HANGS };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberRig = api;
})(typeof window !== "undefined" ? window : null);
