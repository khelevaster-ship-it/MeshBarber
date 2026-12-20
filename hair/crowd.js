// The crowd level (hair plan, "Levels of detail", level 0: to 5 m): the same hair with no cut-outs (cut-outs shimmer
// under the game's painted look): the solid clumps, and the strand cards made solid ribbons in the hair's colour (no
// strand picture), all thinned together to at most CROWD.hair triangles for the hair and CROWD.beard for a beard, so a
// long beard or a fall made of cards keeps its shape. Same bones, same weights: every kept point is one of the cast
// hair's own points.
//   crowd(res, parts, weights) -> { parts, weights }   (parts as glb_out.hairParts gives them, in the hair's frame)
// The top's solid is cut from the head's triangles, so its edge steps along the hairline; under the cards that never
// shows, alone it would. So each solid's edge points near the hairline are first laid onto the hairline itself.
"use strict";
(function crowdSource(root) {
  const NODE = typeof module !== "undefined" && module.exports;
  const req = (p, g) => (NODE ? require(p) : root[g]);
  const D = req("./decimate.js", "MeshBarberDecimate"), HD = req("./head.js", "MeshBarberHead");
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const CROWD = { hair: 3000, beard: 800 }, EDGE_DEG = 8, ON_LINE_DEG = 0.5;
  // a card made solid takes the strand picture's average shade where it is drawn (its texels kept by the cut-out,
  // in linear light; test/crowd_checks.js measures it from the picture), so the crowd hair is as dark as the cast's
  const CARD_SHADE = 0.574, CROWD_SOLID = 0.6;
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
      for (const [group, target] of [[of(true), ts], [of(false), tc]]) thin(group, BRK === "crowdbudget" ? Infinity : target, sort);
    }
    function thin(group, target, sort) {
      if (!group.length) return;
      const Vs = group.map(([[nm, V, F]]) => (sort === "hair" && /solid/.test(nm) ? smoothEdge(H, V, F, kind, adj) : Float64Array.from(V)));
      const base = []; let nv = 0, nf = 0; for (const [[, V, F]] of group) { base.push(nv); nv += V.length / 3; nf += F.length / 3; }
      const VA = new Float64Array(nv * 3), NA = new Float64Array(nv * 3), FA = new Int32Array(nf * 3); let fo = 0;
      group.forEach(([[, , F, e]], g) => { VA.set(Vs[g], base[g] * 3); NA.set(e.N, base[g] * 3); for (let t = 0; t < F.length; t++) FA[fo++] = F[t] + base[g]; });
      const d = nf > target ? D.decimate(VA, FA, target, NA) : { keep: Int32Array.from({ length: nv }, (_, i) => i), F: FA };
      group.forEach(([[nm, V, , e], w], g) => {
        const lo = base[g], hi = lo + V.length / 3, at = new Map(), ks = [];
        for (let i = 0; i < d.keep.length; i++) { const v = d.keep[i]; if (v >= lo && v < hi) { at.set(i, ks.length); ks.push(v - lo); } }
        const fl = []; for (let t = 0; t < d.F.length; t += 3) { const a0 = d.F[t]; if (at.has(a0)) fl.push(at.get(a0), at.get(d.F[t + 1]), at.get(d.F[t + 2])); }
        if (!fl.length) return; const keep = Int32Array.from(ks), Fp = Int32Array.from(fl);
        const e2 = { N: take(e.N, keep, 3), C: take(e.C, keep, 3), R: e.R ? take(e.R, keep, 1) : e.R };
        if (e.uv && BRK !== "crowdshade") for (let k = 0; k < e2.C.length; k++) e2.C[k] *= CARD_SHADE;
        out.parts.push([nm.replace(/^hair_(solid|cards)_(.*)$/, "hair_crowd_$2_$1"), take(Vs[g], keep, 3), Fp, e2]);
        out.weights.push({ J: take(w.J, keep, 4), W: take(w.W, keep, 4) }); out.keep.push(keep); out.from.push(nm);
      });
    }
    return out;
  }

  const api = { CROWD, CARD_SHADE, crowd, smoothEdge, edgePoints };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberCrowd = api;
})(typeof window !== "undefined" ? window : null);
