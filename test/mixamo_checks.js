// Mixamo characters (node): the head found by its shape on a body that is not MakeHuman's, what it already wears taken
// off, the hair clear of its real skin and hung on its own bones. The characters are made by code (mixamo_fixture.js) from
// a MakeHuman body, so where the brow, ears and scalp truly are is known.   node test/mixamo_checks.js
"use strict";
const { check, done } = require("./check.js");
const BREAKS = { nomixamo: "Mixamo's bones not known", mixfront: "the front taken as the file's +z", offmiddle: "a figure standing off the middle not brought to it", noshrink: "the pattern laid but not drawn onto the skin",
  insides: "surfaces hidden inside the head counted as skin", biggest: "the biggest piece on the head taken for its skin", nohats: "old hair and hats not noticed", teeth: "teeth taken for a beard", bigskull: "a guessed skull let out through the old hair",
  anyshape: "any shape taken for a head", patternonly: "the hair kept clear of the pattern alone, not the real skin", hatkept: "the old hair and hat left in the export", headname: "the hair-only file's bone not named as the character's",
  gamebones: "the swing hand-off naming the game skeleton's bones", hollow: "a head left open where the old hair covered no skin", bindrest: "the hair written where the bones stand, not where the body's points rest", onespine: "one of two turns lost where two spine bones are one", unitsup: "centimetres turned the wrong way in the swing" };
module.exports = { BREAKS };
if (require.main === module) {
  const HC = require("../head_core.js"), M = require("../hair/maker.js"), HD = require("../hair/head.js"), EX = require("../hair/export.js"), SW = require("../hair/spring.js"), HO = require("../handoff_core.js"), G = require("../glb_core.js"), N = require("../hair/np.js"), F = require("./fixtures.js");
  const { character } = require("./mixamo_fixture.js"), LM = HC.LM, PNG = EX.pngFile(1, 1, new Uint8Array(require("zlib").deflateSync(Buffer.from([0, 255, 255, 255, 255]))));
  const memo = f => { const c = new Map(); return (k, ...a) => { if (!c.has(k)) c.set(k, f(k, ...a)); return c.get(k); }; };
  const OPTS = { dressed: {}, open: { open: true }, back: { back: true, aside: true, cm: true, bald: true }, bald: { bald: true, plain: true }, crate: { box: [0.12, 0.13, 0.12] }, slab: { box: [0.2, 0.13, 0.03] }, lying: { lying: true }, bound: { bound: true, open: true } };
  const char = memo(k => character(OPTS[k])), read = memo(k => HC.readFigure(char(k).bytes, null));
  const mid = (V, I) => [0, 1, 2].map(k => I.reduce((a, i) => a + V[i * 3 + k], 0) / I.length), gap = (V, W, I) => { const a = mid(V, I), b = mid(W, I); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000; };
  const ok = k => read(k).ok; // each later check on a head says so where the head was not found at all
  const safe = f => { try { return f(); } catch (e) { return { err: String((e && e.message) || e) }; } };

  // ---------- finding the head ----------
  { const r = read("dressed"); check("a Mixamo character is read: its head found on its own bone", r.ok && r.any && r.skel.names[r.headBone] === "mixamorig:Head", r.title);
    const p = read("bald"); check("bone names without Mixamo's prefix are read the same", p.ok && p.skel.names[p.headBone] === "Head", p.title); }
  { const out = [], bad = []; for (const k of ["dressed", "bald"]) { if (!ok(k)) { bad.push(k); continue; } const V = read(k).head.V, T = char(k).truth, m = { brow: [gap(V, T, [LM.points.brow]), 4], hairline: [gap(V, T, [LM.points.hairline_front]), 4], chin: [gap(V, T, [LM.points.chin]), 9], ear_l: [gap(V, T, LM.ear_l), 6], ear_r: [gap(V, T, LM.ear_r), 6], mouth: [gap(V, T, LM.mouth), 5] };
      for (const n in m) { if (!(m[n][0] < m[n][1])) bad.push(k + " " + n); } out.push(k + ": " + Object.entries(m).map(([n, v]) => n + " " + v[0].toFixed(1)).join(", ")); }
    check("the brow, hairline, chin, ears and mouth are found where they truly are (4 to 9 mm)", !bad.length, bad.concat(out).join("; ") + " mm"); }
  // the scalp's height against the true head's, in every direction the hair can grow
  const bd = M.body(), scalpOff = k => { const r = read(k), A = new HD.Head(r.head.V, bd.tri, bd.skin, LM, r.head), B = new HD.Head(char(k).truth, bd.tri, bd.skin, LM), e = []; for (let i = 0; i < B.sk_r.length; i++) { const p = B.onScalp([B.sk_u[i * 3], B.sk_u[i * 3 + 1], B.sk_u[i * 3 + 2]], 0), q = [p[0] - A.C[0], p[1], p[2] - A.C[2]]; e.push(Math.abs(A.radius(...q) - Math.hypot(...q)) * 1000); } e.sort((a, b) => a - b); return e; };
  { const e = ok("dressed") ? scalpOff("dressed") : [99]; check("the scalp lies on the true scalp (95 of 100 places within 2.5 mm; the remade skin is itself up to 2 mm off)", e[Math.floor(e.length * 0.95)] < 2.5, e[Math.floor(e.length * 0.95)].toFixed(2) + " mm"); }
  { const r = read("open"), e = r.ok ? scalpOff("open") : [99]; check("a skull left out under the old hair is noticed and closed, within 8 mm of the true one", r.ok && r.head.fit.covered < 0.8 && e[e.length - 1] < 8, (r.ok ? Math.round(r.head.fit.covered * 100) + "% of the scalp there, " : "") + "worst " + e[e.length - 1].toFixed(1) + " mm"); }
  { const a = read("back"), b = read("bald"); let d = 99; if (a.ok && b.ok) { d = 0; for (const i of LM.hair_regions.full) d = Math.max(d, Math.hypot(...[0, 1, 2].map(k => a.head.V[i * 3 + k] - b.head.V[i * 3 + k])) * 1000); }
    check("facing the other way, in centimetres and 40 cm off the middle, the same head is read (within 2 mm)", d < 2, d.toFixed(2) + " mm"); }
  { // nothing of the inside of the head counts as skin: the teeth, and what lies more than 15 mm under the scalp
    const r = read("dressed"); let deep = 0; if (r.ok) { const H = new HD.Head(char("dressed").truth, bd.tri, bd.skin, LM), P = r.head.near.P; for (let i = 0; i < P.length; i += 3) { const q = [P[i] - H.C[0], P[i + 1], P[i + 2] - H.C[2]], l = Math.hypot(...q); if (q[2] > 0.05 && l < H.radius(...q) - 0.015) deep++; const m = mid(char("dressed").truth, LM.mouth); if (Math.abs(P[i + 1]) < 0.016 && Math.abs(P[i + 2] - m[2]) < 0.004 && P[i] < m[0] - 0.012 && P[i] > m[0] - 0.05) deep++; } }
    check("nothing inside the head counts as its skin", r.ok && deep === 0, deep + " places inside"); }

  // ---------- what cannot be used ----------
  { const r = read("slab"), c = read("crate"); check("a slab for a head is refused in plain words, and a crate the size of a head is warned about", !r.ok && /person/.test(r.title + r.repair) && c.ok && /oddly/.test(c.say.join(" ")) && !/oddly/.test((read("dressed").say || []).join(" ")), r.title); }
  { const r = read("lying"); check("a character lying down is refused with the repair", !r.ok && /standing/.test(r.title) && /upright/.test(r.repair), r.title); }

  // ---------- what it already wears ----------
  { const r = read("dressed"), w = (r.ok && r.worn) || [], n = k => w.filter(x => x.kind === k).length, P = w.map(x => x.piece.points.length);
    check("the hat and the old hair are found on the scalp, the beard on the chin; glasses and teeth are left alone", n("scalp") === 2 && n("beard") === 1 && w.length === 3, w.map(x => x.kind + " " + x.piece.points.length).join(", "));
    check("they come off by themselves, the beard only where a new one is grown", r.ok && EX.offOf(r, false).length === 2 && EX.offOf(r, true).length === 3, r.ok ? EX.offOf(r, false).length + " and " + EX.offOf(r, true).length : "no head"); }

  // ---------- the hair, its export and its swing ----------
  const make = memo((k, st, who, beard) => { const r = read(k); return M.make(r.head.V, st, LM, who, beard, undefined, r.head); });
  { const e = safe(() => { const r = read("dressed"), res = make("dressed", "thinning_locks", "man", "long_full"), P = r.head.near.P, Q = r.head.near.N, kd = new N.KDTree(P); let deep = 0, n = 0;
      for (const [, V, , x] of M.parts(res)) if (x) for (let i = 0; i < V.length; i += 9) { const [d, j] = kd.nearest(V[i], V[i + 1], V[i + 2]); if (d > 0.02) continue; n++; if ((V[i] - P[j * 3]) * Q[j * 3] + (V[i + 1] - P[j * 3 + 1]) * Q[j * 3 + 1] + (V[i + 2] - P[j * 3 + 2]) * Q[j * 3 + 2] < -0.004) deep++; } return { share: deep / n, tris: res.headTris }; });
    check("long hair and a beard lie clear of the character's real skin and shoulders (at most 1.5% of points 4 mm in)", e.share < 0.015 && e.tris <= 12960, e.err || (e.share * 100).toFixed(2) + "%, " + e.tris + " triangles"); }
  const exp = safe(() => { const c = char("dressed"), r = read("dressed"), res = make("dressed", "thinning_locks", "man", "long_full"), fig = G.parse(c.bytes), o = EX.figureFile(fig, r, res, PNG), g = G.parse(o.bytes), hw = G.nodeWorlds(fig.json).world[r.skel.nodes[r.headBone]]; return { r, fig, o, g, h: G.parse(EX.hairFile(r, res, PNG, hw).bytes) }; });
  { const { r, fig, o, g, err } = exp, root = !err && g.json.nodes.findIndex(n => n.name === "hair_root"); check("the export hangs the hair on the character's own head bone and rewrites none of its data", !err && root >= 0 && g.json.nodes[r.skel.nodes[r.headBone]].children.includes(root) && Buffer.compare(Buffer.from(fig.bin), Buffer.from(g.bin.subarray(0, fig.bin.length))) === 0 && fig.json.accessors.every((a, i) => JSON.stringify(a) === JSON.stringify(g.json.accessors[i])), err || o.bones.length + " hair bones"); }
  { const { r, fig, g, err } = exp; let left = -1, want = 0; if (!err) { const a = fig.json.meshes[0].primitives[0], b = g.json.meshes[0].primitives[0]; left = g.json.accessors[b.indices].count / 3; want = fig.json.accessors[a.indices].count / 3 - r.worn.reduce((s, w) => s + w.piece.F.length / 3, 0); }
    check("the hat, old hair and old beard are left out of the export, and nothing else of the figure", left === want && want > 1000, err || left + " triangles left, " + want + " expected"); }
  // every mesh of an exported file as an engine stands it, by its own skin: name -> points in the hair's frame, metres
  const stood = (r, bytes) => { const g = G.parse(bytes), out = {}, fr = r.head.frame, u = r.head.units, og = r.head.origin; for (const m of G.skinnedMeshes(g)) { const W = HC.skinPoints(m, HC.skeletonOf(g, m.skin)), V = new Float64Array(W.length); for (let i = 0; i < W.length; i += 3) ["x", "y", "z"].forEach((a, k) => { V[i + k] = (W[i] * fr[a][0] + W[i + 1] * fr[a][1] + W[i + 2] * fr[a][2]) * u - og[k]; }); out[m.name] = { V, T: m.T, m }; } return out; };
  const tight = k => { const r = read(k), res = make(k, "rough_crop", "man"); return { r, res, S: stood(r, EX.figureFile(G.parse(char(k).bytes), r, res, PNG).bytes) }; };
  { const e = safe(() => { const { r, S } = tight("open"), T = char("open").truth, P = []; for (const n of ["Body", "scalp_skin"]) if (S[n]) { const { V, T: F } = S[n]; for (let t = 0; t < F.length; t += 3) for (const [a, b] of [[1, 0], [0, 1], [0, 0], [1 / 3, 1 / 3]]) for (let k = 0; k < 3; k++) P.push(V[F[t] * 3 + k] * a + V[F[t + 1] * 3 + k] * b + V[F[t + 2] * 3 + k] * (1 - a - b)); }
      const kd = new N.KDTree(Float64Array.from(P)), far = Math.max(...LM.hair_regions.full.map(i => kd.nearest(T[i * 3], T[i * 3 + 1], T[i * 3 + 2])[0])) * 1000, c = S.scalp_skin && S.scalp_skin.m; let top = 0, hi = -9; if (c) for (let i = 0; i < c.n; i++) if (S.scalp_skin.V[i * 3 + 2] > hi) { hi = S.scalp_skin.V[i * 3 + 2]; top = 0; for (let q = 0; q < 4; q++) if (c.J[i * 4 + q] === r.headBone) top += c.W[i * 4 + q]; }
      return { far, top, kept: EX.closes(r, []), whole: read("dressed").close }; });
    check("a head with no skin under its old hair is closed with skin (none of the scalp more than 10 mm from it, and it follows the head); not where the old hair is kept, nor on a whole head", e.far < 10 && e.top > 0.99 && e.kept === false && e.whole === null, e.err || e.far.toFixed(1) + " mm, " + e.top.toFixed(2) + " on the head"); }
  { const e = safe(() => { const { r, res, S } = tight("bound"); let d = 0, n = 0; for (const [nm, V, , x] of M.parts(res)) if (x) { const W = S[nm].V; for (let i = 0; i < V.length; i++) d = Math.max(d, Math.abs(W[i] - V[i])); n++; }
      const c = r.close, box = [Infinity, -Infinity], got = [Infinity, -Infinity]; for (let i = 2; i < c.P.length; i += 3) { box[0] = Math.min(box[0], c.P[i]); box[1] = Math.max(box[1], c.P[i]); } const W = S.scalp_skin.V; for (let i = 2; i < W.length; i += 3) { got[0] = Math.min(got[0], W[i]); got[1] = Math.max(got[1], W[i]); }
      return { d: d * 1000, n, c: Math.max(Math.abs(box[0] - got[0]), Math.abs(box[1] - got[1])) * 1000 }; });
    check("a character whose points are kept lying down in centimetres gets its hair and skin the right size in the right place (within 0.1 mm)", e.n > 1 && e.d < 0.1 && e.c < 0.1, e.err || e.d.toFixed(3) + " and " + e.c.toFixed(3) + " mm"); }
  { const { h, o, r, err } = exp, names = err ? [] : r.skel.names, own = err ? [] : o.swing.capsules.flatMap(c => [c.from, c.to]); check("the hair-only file's bone is named as the character's head bone", !err && h.json.nodes[0].name === "mixamorig:Head", err || h.json.nodes[0].name);
    check("the swing hand-off is in form and names the character's own bones", !err && !HO.checkHandoff(o.swing).length && own.length > 6 && own.every(n => names.includes(n)), err || [...new Set(own)].join(", ")); }
  { const e = safe(() => { const r = read("dressed"), sim = SW.setup(r, make("dressed", "thinning_locks", "man", "long_full")), B = sim.B, up = SW.pose(B, SW.romTurns(6.85)), W = B.byName.get("head"), q = SW.m4mul(up[W], SW.m4inv(B.W[W])); return Math.acos(Math.min(1, Math.max(-1, (q[0] + q[5] + q[10] - 1) / 2))) * 180 / Math.PI; });
    check("the body's bend runs whole through Mixamo's three spine bones (45 degrees)", Math.abs(e - 45) < 0.5, e.err || e.toFixed(1) + " degrees"); }
  { const e = safe(() => { const S = {}; for (const k of ["back", "bald"]) S[k] = SW.setup(read(k), make(k, "rough_crop", "man", "long_full")).caps; let d = 0; S.back.forEach((c, i) => { d = Math.max(d, Math.abs(c.r - S.bald[i].r), ...c.a.map((x, q) => Math.abs(x - S.bald[i].a[q]))); }); return S.back.length ? d * 1000 : 99; });
    check("in centimetres the swing's body shapes are the same as in metres (within 3 mm)", e < 3, e.err || e.toFixed(2) + " mm"); }
  done();
}
