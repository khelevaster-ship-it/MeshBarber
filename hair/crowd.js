// The crowd level (hair plan, "Levels of detail", level 0: to 5 m): the same hair with no cut-outs (cut-outs shimmer
// under the game's painted look): the solid clumps, and the strand cards made solid ribbons in the hair's colour (no
// strand picture), all thinned together to at most CROWD.hair triangles for the hair and CROWD.beard for a beard, so a
// long beard or a fall made of cards keeps its shape. Same bones, same weights: every kept point is one of the cast
// hair's own points.
//   crowd(res, parts, weights) -> { parts, weights }   (parts as glb_out.hairParts gives them, in the hair's frame)
// The top's solid is cut from the head's triangles, so its edge steps along the hairline; under the cards that never
// shows, alone it would. So its edge points near the hairline are first laid onto the hairline itself; and the top's
// cards, whose square ends the strand picture fades out in the cast hair, are trimmed to the same line.
"use strict";
(function crowdSource(root) {
  const NODE = typeof module !== "undefined" && module.exports;
  const req = (p, g) => (NODE ? require(p) : root[g]);
  const FL = req("./flow.js", "MeshBarberFlow"), GO = req("./glb_out.js", "MeshBarberGlbOut"), RIG = req("./rig.js", "MeshBarberRig");
  const D = req("./decimate.js", "MeshBarberDecimate"), HD = req("./head.js", "MeshBarberHead");
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const CROWD = { hair: 3000, beard: 800 }, EDGE_DEG = 8, ON_LINE_DEG = 0.5, FRINGE_DEG = 12;
  // a card made solid takes the strand picture's average shade where it is drawn (its texels kept by the cut-out,
  // in linear light; test/crowd_checks.js measures it from the picture), so the crowd hair is as dark as the cast's
  const CARD_SHADE = 0.574, CROWD_SOLID = 0.6;
  // how far thinning may take the surface from the cast hair's (m, at the cast's scale)
  const STRAY = 0.004;
  const isBeard = nm => /beard/.test(nm);

  // the open edge's points of a mesh
  function edgePoints(F, n) {
    const c = new Map(), key = (a, b) => (a < b ? a * n + b : b * n + a), out = new Uint8Array(n);
    for (let t = 0; t < F.length; t += 3) for (let k = 0; k < 3; k++) { const e = key(F[t + k], F[t + (k + 1) % 3]); c.set(e, (c.get(e) || 0) + 1); }
    for (let t = 0; t < F.length; t += 3) for (let k = 0; k < 3; k++) { const a = F[t + k], b = F[t + (k + 1) % 3]; if (c.get(key(a, b)) === 1) out[a] = out[b] = 1; }
    return out;
  }
  // edge points within EDGE_DEG of the hairline laid onto it, keeping their height off the skin
  function smoothEdge(H, V, F, kind, adj) {
    const n = V.length / 3, edge = edgePoints(F, n), out = Float64Array.from(V); if (BRK === "crowdsteps") return out;
    const mg = H.margins(V, kind, adj);
    for (let i = 0; i < n; i++) {
      if (!edge[i] || Math.abs(mg[i]) > EDGE_DEG) continue;
      const p = [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], d = [p[0] - H.C[0], p[1] - H.C[1], p[2] - H.C[2]], l = Math.hypot(...d), u = d.map(x => x / l);
      const [az] = HD.azEl(u[0], u[1], u[2]), el = HD.hairlineThr(az, kind, adj) + ON_LINE_DEG, s = H.onSkin(u, 0), h = Math.hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]);
      // (a point held off the skin sits a little off its direction from the head's middle: two corrections by its margin)
      let e2 = el, q = H.onSkin(HD.knotDir(az, e2, u[1] < 0 ? -1 : 1), h);
      for (let it = 0; it < 3; it++) { const m = H.margin(q, kind, adj); e2 += ON_LINE_DEG - m; q = H.onSkin(HD.knotDir(az, e2, u[1] < 0 ? -1 : 1), h); }
      out[i * 3] = q[0]; out[i * 3 + 1] = q[1]; out[i * 3 + 2] = q[2];
    }
    return out;
  }
  // the top's cards trimmed to the hairline: every point outside it goes to the nearest place on it, keeping its height
  // off the skin. A card that reaches more than FRINGE_DEG past the line hangs over the face on purpose (a fringe) and stays
  function trimCards(H, V, F, kind, adj) {
    const n = V.length / 3, out = Float64Array.from(V); if (BRK === "cardsteps") return out;
    const mg = H.margins(V, kind, adj), p = Int32Array.from({ length: n }, (_, i) => i), f = x => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; };
    for (let t = 0; t < F.length; t += 3) { p[f(F[t])] = f(F[t + 1]); p[f(F[t + 1])] = f(F[t + 2]); }
    const low = new Float64Array(n).fill(Infinity); for (let i = 0; i < n; i++) low[f(i)] = Math.min(low[f(i)], mg[i]);
    const line = H.curve(kind, adj);
    for (let i = 0; i < n; i++) {
      if (mg[i] >= ON_LINE_DEG || (low[f(i)] < -FRINGE_DEG && BRK !== "fringetrim")) continue;
      const q = [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], d = q.map((x, k) => x - H.C[k]), l = Math.hypot(...d), u = d.map(x => x / l);
      const s = H.onSkin(u, 0), h = Math.hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]), az = -180 + line.nearest(u[0], u[1], u[2])[1] * 0.25, a = Math.abs(az);
      const r = H.onSkin(HD.knotDir(a, HD.hairlineThr(a, kind, adj) + ON_LINE_DEG, az < 0 ? -1 : 1), h);
      out[i * 3] = r[0]; out[i * 3 + 1] = r[1]; out[i * 3 + 2] = r[2];
    }
    return out;
  }
  // where a part's points are before thinning: only the top's solid and cards have an edge along the hairline (a fall's
  // edge hangs free: laid onto the hairline it would be pulled up into a panel)
  function laid(H, nm, V, F, kind, adj) {
    if (/solid_crown/.test(nm) || (BRK === "edgefalls" && /solid/.test(nm) && !isBeard(nm))) return smoothEdge(H, V, F, kind, adj);
    return /cards_crown/.test(nm) ? trimCards(H, V, F, kind, adj) : Float64Array.from(V);
  }
  // the points' normals, with none left empty: a bun core's pole is a ring of points in one place whose own triangles
  // are empty, so some have no normal (never seen in the cast hair, but thinning may stretch a real triangle from one,
  // which then draws black); such a point takes the normals of the points at its place, or else of its neighbours
  function fullNormals(V, F, N0) {
    const n = V.length / 3, out = Float64Array.from(N0), len = i => Math.hypot(N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]), empty = []; for (let i = 0; i < n; i++) if (!(len(i) > 0.5)) empty.push(i);
    if (!empty.length || BRK === "polenormal") return out;
    const place = i => [0, 1, 2].map(k => Math.round(V[i * 3 + k] * 1e6)).join(), at = new Map(); for (let i = 0; i < n; i++) { const k = place(i); if (!at.has(k)) at.set(k, []); at.get(k).push(i); }
    for (const i of empty) {
      const near = new Set(at.get(place(i))); for (const wider of [false, true]) {
        if (wider) for (let t = 0; t < F.length; t += 3) if (near.has(F[t]) || near.has(F[t + 1]) || near.has(F[t + 2])) for (let k = 0; k < 3; k++) near.add(F[t + k]);
        const s = [0, 1, 2].map(k => { let v = 0; for (const j of near) if (len(j) > 0.5) v += N0[j * 3 + k]; return v; }), l = Math.hypot(...s); if (l > 1e-6) { for (let k = 0; k < 3; k++) out[i * 3 + k] = s[k] / l; break; }
      }
    }
    return out;
  }
  const take = (A, keep, w) => { const o = new A.constructor(keep.length * w); keep.forEach((v, i) => { for (let k = 0; k < w; k++) o[i * w + k] = A[v * w + k]; }); return o; };

  function crowd(res, parts, weights) {
    const H = res.H, hl = (res.style && res.style.recipe && res.style.recipe.hairline) || { kind: "full" }, kind = hl.kind;
    const adj = { front: +hl.front || 0, temples: +hl.temples || 0, sideburn: +hl.sideburn || 0, behind_ears: +hl.behind_ears || 0, nape: +hl.nape || 0 };
    const pick = parts.map((p, i) => [p, weights[i]]).filter(([p]) => p[3] && (/solid/.test(p[0]) || BRK !== "crowdsolids"));
    const out = { parts: [], weights: [], keep: [], from: [] };
    // the solids and the cards made solid each thinned together (all of a group's parts as one mesh, so the cheapest
    // collapses anywhere go first); the solids hold the hair's mass, so they keep up to CROWD_SOLID of the budget and
    // the cards take the rest (or what the solids leave)
    for (const sort of ["hair", "beard"]) {
      const of = solid => pick.filter(([p]) => (isBeard(p[0]) ? "beard" : "hair") === sort && /solid/.test(p[0]) === solid);
      const tri = g => g.reduce((acc, [p]) => acc + p[2].length / 3, 0), B = CROWD[sort], S = tri(of(true)), C = tri(of(false));
      const tc = BRK === "crowdshare" ? Math.min(C, Math.round(B * C / Math.max(1, S + C))) : Math.min(C, Math.max(B - S, Math.round(B * (1 - CROWD_SOLID)))), ts = Math.min(S, B - tc);
      // (the solids may stop short of their share where thinning further would stray: the cards get what they leave)
      const got = thin(of(true), BRK === "crowdbudget" ? Infinity : ts, sort, false);
      thin(of(false), BRK === "crowdbudget" ? Infinity : B - got, sort, true);
    }
    function thin(group, target, sort, cards) {
      if (!group.length) return 0;
      const Vs = group.map(([[nm, V, F]]) => laid(H, nm, V, F, kind, adj));
      const Ns = group.map(([[, V, F, e]]) => fullNormals(V, F, e.N));
      const base = []; let nv = 0, nf = 0; for (const [[, V, F]] of group) { base.push(nv); nv += V.length / 3; nf += F.length / 3; }
      const VA = new Float64Array(nv * 3), NA = new Float64Array(nv * 3), FA = new Int32Array(nf * 3); let fo = 0;
      group.forEach(([[, , F]], g) => { VA.set(Vs[g], base[g] * 3); NA.set(Ns[g], base[g] * 3); for (let t = 0; t < F.length; t++) FA[fo++] = F[t] + base[g]; });
      const d = nf > target ? D.decimate(VA, FA, target, NA, STRAY * H.scale) : { keep: Int32Array.from({ length: nv }, (_, i) => i), F: FA };
      if (cards && d.F.length / 3 > target) dropCards(d, target);
      group.forEach(([[nm, V, , e], w], g) => {
        const lo = base[g], hi = lo + V.length / 3, at = new Map(), ks = [];
        for (let i = 0; i < d.keep.length; i++) { const v = d.keep[i]; if (v >= lo && v < hi) { at.set(i, ks.length); ks.push(v - lo); } }
        const fl = []; for (let t = 0; t < d.F.length; t += 3) { const a0 = d.F[t]; if (at.has(a0)) fl.push(at.get(a0), at.get(d.F[t + 1]), at.get(d.F[t + 2])); }
        if (!fl.length) return; const keep = Int32Array.from(ks), Fp = Int32Array.from(fl);
        const e2 = { N: take(Ns[g], keep, 3), C: take(e.C, keep, 3), R: e.R ? take(e.R, keep, 1) : e.R };
        if (e.uv && BRK !== "crowdshade") for (let k = 0; k < e2.C.length; k++) e2.C[k] *= CARD_SHADE;
        out.parts.push([nm.replace(/^hair_(solid|cards)_(.*)$/, "hair_crowd_$2_$1"), take(Vs[g], keep, 3), Fp, e2]);
        out.weights.push({ J: take(w.J, keep, 4), W: take(w.W, keep, 4) }); out.keep.push(keep); out.from.push(nm);
      });
      return d.F.length / 3;
    }
    // where the cards still need fewer triangles than thinning can give without straying, whole cards go, spread
    // evenly through the cards in the order they were made (each card kept keeps its full shape)
    function dropCards(d, target) {
      const F = d.F, nk = d.keep.length, p = Int32Array.from({ length: nk }, (_, i) => i), f = x => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; };
      for (let t = 0; t < F.length; t += 3) { p[f(F[t])] = f(F[t + 1]); p[f(F[t + 1])] = f(F[t + 2]); }
      const size = new Map(), first = new Map(); for (let t = 0; t < F.length; t += 3) { const r = f(F[t]); size.set(r, (size.get(r) || 0) + 1); for (let k = 0; k < 3; k++) first.set(r, Math.min(first.has(r) ? first.get(r) : Infinity, d.keep[F[t + k]])); }
      const cards = [...size.keys()].sort((x, y) => first.get(x) - first.get(y)), total = F.length / 3, N = cards.length; let gone = new Set();
      // the fewest cards that bring it within target, at evenly spaced places in the order (or, broken, the first ones)
      for (let k = 1; k <= N; k++) {
        gone = new Set(); for (let j = 0; j < k; j++) gone.add(cards[BRK === "dropfirst" ? j : Math.floor((j + 0.5) * N / k)]);
        let left = total; for (const r of gone) left -= size.get(r); if (left <= target) break;
      }
      const used = new Int32Array(nk).fill(-1), keep = [], out = [];
      for (let t = 0; t < F.length; t += 3) { if (gone.has(f(F[t]))) continue; for (let k = 0; k < 3; k++) { const v = F[t + k]; if (used[v] < 0) { used[v] = keep.length; keep.push(d.keep[v]); } out.push(used[v]); } }
      d.keep = Int32Array.from(keep); d.F = Int32Array.from(out);
    }
    return out;
  }

  // falling hair (hair/flow.js) is made light by its own maker: the same strands on the same paths, fewer and wider, as
  // plain ribbons; weighed on the cast hair's own bones. chains: the cast hair's (hair/rig.js)
  function lightCrowd(res, chains) {
    const lt = res.light(BRK === "crowdbudget" ? { hair: Infinity, beard: Infinity } : CROWD), sh = BRK === "crowdshade" ? 1 : FL.plainShade(), out = { parts: [], weights: [], keep: [], from: [] };
    for (const [nm, V, F, e] of GO.hairParts(res.H, lt)) {
      if (!e) continue; out.weights.push(RIG.weigh(res.H, chains, V, F, e.R, e.uv, e.A));
      out.parts.push([nm.replace(/^hair_(solid|cards)_(.*)$/, "hair_crowd_$2_$1"), V, F, { N: e.N, C: e.uv ? e.C.map(x => x * sh) : e.C, R: e.R }]); out.from.push(nm);
    }
    return out;
  }
  // the crowd level of either look, from the cast hair's parts and rig
  const level = (res, parts, R) => (res.flow ? lightCrowd(res, R.chains) : crowd(res, parts, R.weights));

  const api = { level, CROWD, CARD_SHADE, STRAY, FRINGE_DEG, crowd, smoothEdge, trimCards, edgePoints };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberCrowd = api;
})(typeof window !== "undefined" ? window : null);
