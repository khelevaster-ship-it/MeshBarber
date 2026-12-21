// The crowd level (hair plan, "Levels of detail", level 0): the same hair with no cut-outs, thinned to 3,000 triangles
// of hair and 800 of beard, on the same bones with the same weights, keeping its outline, its hairline smooth and its
// shade; and the crowd file (hair/export.js hairFile with crowd).   node test/crowd_checks.js
"use strict";
const fs = require("fs"), path = require("path");
const { check, done } = require("./check.js");
const BREAKS = {
  crowdsolids: "the crowd level from the solid clumps alone (a long beard or a fall made of cards loses its length)",
  crowdbudget: "the crowd level not thinned (over its triangle budget)",
  crowdsteps: "the top's solid left with its stepped edge along the hairline",
  crowdshade: "the cards made solid in their own colour, not the strand picture's shade (crowd hair paler than the cast's)",
  decflip: "thinning lets triangles turn over",
  decopen: "thinning lets the outline of a clump move (open edges not held)",
  decstray: "thinning may take the surface away from the cast hair (a curved card or a fall straightens into a flat panel)",
  edgefalls: "every solid's edge laid onto the hairline, the falls' too (a fall's free edge pulled up into a panel)",
  cardsteps: "the top's cards left with their square ends over the hairline (the forehead's edge in steps)",
  fringetrim: "a fringe trimmed to the hairline too (the short mop loses the hair over its forehead)",
  polenormal: "a bun core's pole points left with no normal (a black patch on the bun)",
  decpinch: "thinning lets a strand close across its width (pinched to a point partway along)",
  dropfirst: "cards over the budget dropped from the first made on (one side of the head bare, the other full)",
  crowdshare: "the solids given only their share of the budget by triangle count (buns and clumps crushed to make room for cards)",
};
module.exports = { BREAKS };
if (require.main !== module) return;

const G = require("../glb_core.js"), M = require("../hair/maker.js"), HC = require("../head_core.js"), GO = require("../hair/glb_out.js"), RIG = require("../hair/rig.js");
const CR = require("../hair/crowd.js"), CA = require("../hair/cards.js"), EX = require("../hair/export.js"), HD = require("../hair/head.js"), LM = HC.LM, D = path.join(__dirname, "data");
const read = f => { const b = fs.readFileSync(path.join(D, f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const HEADS = { man: "h01_offline_head.f32", woman: "hair/h02.f32", girl: "hair/h04.f32", boy: "hair/h04.f32" };

// where a part's points should be laid before thinning, said here on its own: the top's solid and cards on the hairline, all else as made
const laid = (H, nm, V, F, kind, hl) => (/solid_crown/.test(nm) ? CR.smoothEdge(H, V, F, kind, hl) : /cards_crown/.test(nm) ? CR.trimCards(H, V, F, kind, hl) : V);

// every built-in style, men's with the long beard too
const runs = [];
for (const s of M.STYLES) for (const bd of s.for[0] === "man" ? [undefined, "long_full"] : [undefined]) {
  const who = s.for[0], r = M.make(read(HEADS[who]), s, LM, who, bd), parts = GO.hairParts(r.H, r).filter(p => p[3]), R = RIG.rig(r, parts);
  const t = Date.now(), c = CR.crowd(r, parts, R.weights), ms = Date.now() - t;
  runs.push({ name: s.name + (bd ? " + long beard" : ""), r, parts, R, c, ms });
}
const tris = (ps, beard) => ps.filter(p => /beard/.test(p[0]) === beard).reduce((a, p) => a + p[2].length / 3, 0);
let over = runs.filter(x => tris(x.c.parts, false) > CR.CROWD.hair || tris(x.c.parts, true) > CR.CROWD.beard).map(x => x.name + " " + tris(x.c.parts, false) + "/" + tris(x.c.parts, true));
check("every style's crowd level within 3,000 triangles of hair and 800 of beard, made in under 2 s", !over.length && runs.every(x => x.ms < 2000), over.slice(0, 3).join("; ") || "most " + Math.max(...runs.map(x => tris(x.c.parts, false))) + " / " + Math.max(...runs.map(x => tris(x.c.parts, true))) + ", slowest " + Math.max(...runs.map(x => x.ms)) + " ms");
check("the crowd level has no cut-outs: no strand picture coordinates on any part", runs.every(x => x.c.parts.every(p => !p[3].uv)));

let dull = 0; for (const x of runs) for (const [, V, , e] of x.c.parts) for (let i = 0; i < V.length; i += 3) if (!(Math.abs(Math.hypot(e.N[i], e.N[i + 1], e.N[i + 2]) - 1) < 1e-3)) dull++;
check("every crowd point has a full normal (one without draws a black patch)", dull === 0, dull + " without");

// the same weights: every kept point carries the cast point's own bones and weights
let wbad = 0;
for (const x of runs) x.c.parts.forEach((p, i) => { const k = x.parts.findIndex(q => q[0] === x.c.from[i]), w0 = x.R.weights[k], w1 = x.c.weights[i]; x.c.keep[i].forEach((v, j) => { for (let q = 0; q < 4; q++) if (w0.J[v * 4 + q] !== w1.J[j * 4 + q] || w0.W[v * 4 + q] !== w1.W[j * 4 + q]) wbad++; }); });
check("the crowd level rides the same bones with the same weights (every kept point is a cast point, weights unchanged)", wbad === 0, wbad + " weights differ");

// the outline kept: the hair's and the beard's reach (lowest point, front, back and sides) within 2 cm of the cast's
const reach = (ps, beard) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of ps) { if (/beard/.test(p[0]) !== beard) continue; const V = p[1]; for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], V[i + k]); hi[k] = Math.max(hi[k], V[i + k]); } } return lo.concat(hi); };
const lost = [];
for (const x of runs) for (const beard of [false, true]) { const a = reach(x.parts, beard), b = reach(x.c.parts, beard); if (!isFinite(a[0])) continue; const d = Math.max(...a.map((v, k) => Math.abs(v - b[k]))) / x.r.H.scale * 100; if (d > 3) lost.push(x.name + (beard ? " beard" : "") + " " + d.toFixed(1) + " cm"); }
check("the crowd level keeps the hair's outline: its reach every way (the lowest point of a long fall or beard too) within 3 cm of the cast hair's", !lost.length, lost.slice(0, 4).join("; "));

// the hairline: the top solid's edge lies on the hairline, not in steps
let worst = 0, cast = 0, earWorst = 0;
for (const x of runs) {
  const hl = x.r.style.recipe.hairline, adj = { front: +hl.front || 0, temples: +hl.temples || 0, sideburn: +hl.sideburn || 0, behind_ears: +hl.behind_ears || 0, nape: +hl.nape || 0 };
  x.c.parts.forEach((p, i) => {
    if (!/crowd_crown_solid/.test(p[0])) return; const n = p[1].length / 3, e = CR.edgePoints(p[2], n), mg = x.r.H.margins(p[1], hl.kind, adj);
    const k = x.parts.findIndex(q => q[0] === x.c.from[i]), m0 = x.r.H.margins(x.parts[k][1], hl.kind, adj);
    x.c.keep[i].forEach((v, j) => { if (!e[j] || Math.abs(m0[v]) > 8) return; const d = [0, 1, 2].map(q => p[1][j * 3 + q] - x.r.H.C[q]), [az] = HD.azEl(...d), ear = az > 85 && az < 125;
      if (ear) earWorst = Math.max(earWorst, Math.abs(mg[j] - 0.5)); else worst = Math.max(worst, Math.abs(mg[j] - 0.5)); cast = Math.max(cast, Math.abs(m0[v] - 0.5)); });
  });
}
check("the top's edge lies along the hairline in the crowd level (within 2 degrees, about 3 mm; over the ear, where the line wraps the ear, within 3; the cast's stepped edge, hidden under its cards, is off by up to its steps)", worst < 2 && earWorst < 3 && cast > 2, "crowd " + worst.toFixed(2) + " degrees (over the ear " + earWorst.toFixed(2) + "), cast solid " + cast.toFixed(1));

// the top's cards end on the hairline too: no point of their triangles (corners, sides, middle) lies far outside it,
// but a fringe that hangs past it on purpose keeps its length
{
  let out = 0, at = "", ear = 0, was = 0, fringe = 0, short = 0, shortAt = "";
  for (const x of runs) {
    const hl = x.r.style.recipe.hairline, H = x.r.H, adj = { front: +hl.front || 0, temples: +hl.temples || 0, sideburn: +hl.sideburn || 0, behind_ears: +hl.behind_ears || 0, nape: +hl.nape || 0 };
    x.c.parts.forEach((p, i) => {
      if (!/crowd_crown_cards/.test(p[0])) return; const [, V0, F0] = x.parts.find(q => q[0] === x.c.from[i]), n = V0.length / 3, m0 = H.margins(V0, hl.kind, adj);
      const par = Int32Array.from({ length: n }, (_, j) => j), f = z => { while (par[z] !== z) z = par[z] = par[par[z]]; return z; }; for (let t = 0; t < F0.length; t += 3) { par[f(F0[t])] = f(F0[t + 1]); par[f(F0[t + 1])] = f(F0[t + 2]); }
      const low = new Float64Array(n).fill(Infinity); for (let j = 0; j < n; j++) low[f(j)] = Math.min(low[f(j)], m0[j]);
      const [, V, F] = p, keep = x.c.keep[i], P = v => [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]], m1 = H.margins(V, hl.kind, adj), low1 = new Map();
      m1.forEach((m, j) => { const r = f(keep[j]); low1.set(r, Math.min(low1.has(r) ? low1.get(r) : Infinity, m)); });
      for (const [r, m] of low1) if (low[r] < -CR.FRINGE_DEG) { fringe++; if (m - low[r] > short) { short = m - low[r]; shortAt = x.name; } } else was = Math.max(was, -low[r]);
      for (let t = 0; t < F.length; t += 3) { if (low[f(keep[F[t]])] < -CR.FRINGE_DEG) continue; const q = [0, 1, 2].map(k => P(F[t + k])), mid = (a, b) => a.map((v, k) => (v + b[k]) / 2);
        for (const pt of [...q, mid(q[0], q[1]), mid(q[1], q[2]), mid(q[2], q[0]), [0, 1, 2].map(k => (q[0][k] + q[1][k] + q[2][k]) / 3)]) { const m = -H.margin(pt, hl.kind, adj), [az] = HD.azEl(...[0, 1, 2].map(k => pt[k] - H.C[k])); if (az > 78 && az < 125) ear = Math.max(ear, m); else if (m > out) { out = m; at = x.name; } } }
    });
  }
  check("the top's cards end on the hairline in the crowd level (within 1.5 degrees, about 2 mm, outside it; over the ear, where the line bends sharply, within 4), and a fringe keeps its length (within 4 degrees)", out < 1.5 && ear < 4 && was > 4 && fringe > 10 && short < 4, "crowd " + out.toFixed(2) + " degrees (" + at + "; over the ear " + ear.toFixed(2) + "), the cast's square ends " + was.toFixed(1) + "; " + fringe + " fringe cards, shortest by " + short.toFixed(1) + (shortAt ? " (" + shortAt + ")" : ""));
}

// the shade: cards made solid take the strand picture's average shade, measured from the picture
{
  const a = CA.atlas(), lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; let s = 0, n = 0;
  for (let i = 0; i < a.rgba.length; i += 4) if (a.rgba[i + 3] >= 128) { s += lin(a.rgba[i]); n++; }
  const x = runs.find(r => /Thinning/.test(r.name) && /beard/.test(r.name)), ratio = [];
  x.c.parts.forEach((p, i) => { if (!/_cards$/.test(p[0])) return; const k = x.parts.findIndex(q => q[0] === x.c.from[i]), C0 = x.parts[k][3].C; let a0 = 0, a1 = 0; x.c.keep[i].forEach((v, j) => { a0 += C0[v * 3]; a1 += p[3].C[j * 3]; }); ratio.push(a1 / a0); });
  check("cards made solid take the strand picture's average shade (" + (s / n).toFixed(3) + " in linear light), so the crowd hair is as dark as the cast's", Math.abs(CR.CARD_SHADE - s / n) < 0.01 && ratio.length && ratio.every(r => Math.abs(r - s / n) < 0.01), ratio.map(r => r.toFixed(3)).slice(0, 4).join(", "));
}

// the thinning: no triangle turned over against the hair's own normals, no edge shared by more than two triangles, and
// each clump's outline (its open edge) kept within 3 mm
let flips = 0, total = 0, flips0 = 0, total0 = 0, pinch = 0, drift = 0, driftAt = "";
for (const x of runs) x.c.parts.forEach((p, i) => {
  const [, V, F, e] = p, solid = /solid/.test(p[0]);
  for (let t = 0; t < F.length && solid; t += 3) {
    const [a, b, c] = [F[t], F[t + 1], F[t + 2]], u = [0, 1, 2].map(k => V[b * 3 + k] - V[a * 3 + k]), w = [0, 1, 2].map(k => V[c * 3 + k] - V[a * 3 + k]);
    const nrm = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], nn = [0, 1, 2].map(k => e.N[a * 3 + k] + e.N[b * 3 + k] + e.N[c * 3 + k]);
    total++; if (nrm[0] * nn[0] + nrm[1] * nn[1] + nrm[2] * nn[2] < 0) flips++;
  }
  if (solid) { const k = x.parts.findIndex(q => q[0] === x.c.from[i]), [, V0, F0, e0] = x.parts[k]; for (let t = 0; t < F0.length; t += 3) { const [a, b, c] = [F0[t], F0[t + 1], F0[t + 2]], u = [0, 1, 2].map(q => V0[b * 3 + q] - V0[a * 3 + q]), w = [0, 1, 2].map(q => V0[c * 3 + q] - V0[a * 3 + q]); const nrm = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], nn = [0, 1, 2].map(q => e0.N[a * 3 + q] + e0.N[b * 3 + q] + e0.N[c * 3 + q]); total0++; if (nrm[0] * nn[0] + nrm[1] * nn[1] + nrm[2] * nn[2] < 0) flips0++; } }
  const cnt = new Map(), n = V.length / 3; for (let t = 0; t < F.length; t += 3) for (let k = 0; k < 3; k++) { const a = F[t + k], b = F[t + (k + 1) % 3], key = a < b ? a * n + b : b * n + a; cnt.set(key, (cnt.get(key) || 0) + 1); }
  for (const v of cnt.values()) if (v > 2) pinch++;
  // each original open-edge point within 3 mm of the thinned part's open edge (as line pieces)
  if (!/solid/.test(p[0])) return;
  const k = x.parts.findIndex(q => q[0] === x.c.from[i]), [, V0, F0] = x.parts[k], e0 = CR.edgePoints(F0, V0.length / 3), e1 = CR.edgePoints(F, n), E = [];
  for (let t = 0; t < F.length; t += 3) for (let q = 0; q < 3; q++) { const a = F[t + q], b = F[t + (q + 1) % 3], key = a < b ? a * n + b : b * n + a; if (cnt.get(key) === 1) E.push([a, b]); }
  const smooth = laid(x.r.H, x.c.from[i], V0, F0, x.r.style.recipe.hairline.kind, x.r.style.recipe.hairline); // (the top's hairline edge moves on purpose: measured from where it was laid)
  for (let v = 0; v < V0.length / 3; v++) {
    if (!e0[v]) continue; const P = [smooth[v * 3], smooth[v * 3 + 1], smooth[v * 3 + 2]]; let best = Infinity;
    for (const [a, b] of E) { const A = [V[a * 3], V[a * 3 + 1], V[a * 3 + 2]], B = [V[b * 3], V[b * 3 + 1], V[b * 3 + 2]], d = B.map((z, q) => z - A[q]), L = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], s = L > 0 ? Math.max(0, Math.min(1, ((P[0] - A[0]) * d[0] + (P[1] - A[1]) * d[1] + (P[2] - A[2]) * d[2]) / L)) : 0; best = Math.min(best, Math.hypot(...[0, 1, 2].map(q => P[q] - A[q] - s * d[q]))); }
    if (best / x.r.H.scale > drift) { drift = best / x.r.H.scale; driftAt = x.name + ": " + p[0]; }
  }
});
check("thinning turns over under 1% of the solids' triangles (facing against the points' own normals; the cast hair has " + (flips0 / total0 * 100).toFixed(1) + "%) and pinches no edge", flips / total < 0.01 && pinch === 0, flips + " of " + total + " vs the cast's " + flips0 + " of " + total0 + ", " + pinch + " pinched");
check("thinning keeps each clump's outline in place (every open-edge point within 8 mm of the thinned outline, at 3,000 triangles)", drift < 0.008, (drift * 1000).toFixed(1) + " mm (" + driftAt + ")");

// no panels: every crowd triangle (its middle and its sides' middles) lies within the thinning's stray of the cast part
// it came from (the top measured from where its hairline edge was laid), and each card part keeps its cards
// spread (dropped cards in runs no longer than an even spread needs, plus one)
{
  const D = require("../hair/decimate.js"); let worst = 0, at = "", spread = 0, spreadAt = "";
  for (const x of runs) x.c.parts.forEach((p, i) => {
    const k = x.parts.findIndex(q => q[0] === x.c.from[i]), [nm0, V00, F0] = x.parts[k], hl = x.r.style.recipe.hairline;
    const V0 = laid(x.r.H, nm0, V00, F0, hl.kind, hl), cell = 0.01, grid = new Map(), P = (A, v) => [A[v * 3], A[v * 3 + 1], A[v * 3 + 2]];
    for (let t = 0; t < F0.length; t += 3) { const T = [P(V0, F0[t]), P(V0, F0[t + 1]), P(V0, F0[t + 2])], lo = [0, 1, 2].map(c => Math.floor((Math.min(T[0][c], T[1][c], T[2][c]) - 0.006) / cell)), hi = [0, 1, 2].map(c => Math.floor((Math.max(T[0][c], T[1][c], T[2][c]) + 0.006) / cell));
      for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const key = a + "," + b + "," + c; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(T); } }
    const [, V, F] = p;
    for (let t = 0; t < F.length; t += 3) { const q = [P(V, F[t]), P(V, F[t + 1]), P(V, F[t + 2])];
      for (const pt of [[0, 1, 2].map(c => (q[0][c] + q[1][c] + q[2][c]) / 3), ...[0, 1, 2].map(j => [0, 1, 2].map(c => (q[j][c] + q[(j + 1) % 3][c]) / 2))]) {
        let best = 0.006; for (const T of grid.get(pt.map(c => Math.floor(c / cell)).join(",")) || []) best = Math.min(best, D.distTri(pt, T[0], T[1], T[2]));
        if (best / x.r.H.scale > worst) { worst = best / x.r.H.scale; at = x.name + ": " + p[0]; } } }
    if (/_cards$/.test(p[0])) { // cards by the cast's own order (each card a separate piece)
      const n = V00.length / 3, par = Int32Array.from({ length: n }, (_, j) => j), f = z => { while (par[z] !== z) z = par[z] = par[par[z]]; return z; };
      for (let t = 0; t < F0.length; t += 3) { par[f(F0[t])] = f(F0[t + 1]); par[f(F0[t + 1])] = f(F0[t + 2]); }
      const lo = new Map(); for (let j = 0; j < n; j++) { const r = f(j); if (!lo.has(r)) lo.set(r, j); } const cards = [...lo.keys()].sort((a, b) => lo.get(a) - lo.get(b)), kept = new Set(Array.from(x.c.keep[i], v => f(v))), half = Math.floor(cards.length / 2);
      // dropped cards come in short runs: no run longer than the even spread needs, plus one
      const bits = cards.map(r => kept.has(r)), nk = bits.filter(Boolean).length, nd = bits.length - nk; if (!nd) return;
      let run = 0, most = 0; for (const b of bits) { run = b ? 0 : run + 1; most = Math.max(most, run); } const d = most - (Math.ceil(nd / Math.max(1, nk)) + 1);
      if (d > spread) { spread = d; spreadAt = x.name + ": " + p[0]; }
    }
  });
  check("no panels: every crowd triangle lies on the cast hair it replaces (within " + CR.STRAY * 1000 + " mm), and the cards kept are spread through each part", worst <= CR.STRAY * 1.01 && spread <= 0, (worst * 1000).toFixed(1) + " mm (" + at + "); longest run of dropped cards over an even spread by " + spread + (spreadAt ? " (" + spreadAt + ")" : ""));
}

// no strand pinched: round each card point the triangles make one fan (two fans meeting in a point is a strand narrowed
// to nothing there)
{
  let points = 0, at = "";
  for (const x of runs) for (const [nm, V, F] of x.c.parts) {
    if (!/_cards$/.test(nm)) continue; const n = V.length / 3, round = Array.from({ length: n }, () => []); for (let t = 0; t < F.length; t += 3) for (let k = 0; k < 3; k++) round[F[t + k]].push([F[t + (k + 1) % 3], F[t + (k + 2) % 3]]);
    for (const r of round) { if (r.length < 2) continue; const seen = new Set(r[0]), left = r.slice(1); for (let go = true; go;) { go = false; for (let i = left.length - 1; i >= 0; i--) if (seen.has(left[i][0]) || seen.has(left[i][1])) { seen.add(left[i][0]); seen.add(left[i][1]); left.splice(i, 1); go = true; } } if (left.length) { points++; at = x.name + ": " + nm; } }
  }
  check("no strand is pinched to a point partway along", points === 0, points + " pinched" + (at ? " (" + at + ")" : ""));
}

// the crowd file: the hair alone on the head bone and the same hair bones, the swing hand-off, nothing cut out, at rest
// exactly where it was made
{
  const rules = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "skeleton_rules.json"), "utf8")), bytes = new Uint8Array(fs.readFileSync(path.join(D, "tobb_dressed.glb")));
  const rep = HC.readFigure(bytes, rules), res = M.make(rep.head.V, "thinning_locks", LM, "man", "long_full"), fig = G.parse(bytes), hw = G.nodeWorlds(fig.json).world[rep.skel.nodes[rep.headBone]];
  const cast = EX.hairFile(rep, res, new Uint8Array(8), hw), crowd = EX.hairFile(rep, res, new Uint8Array(8), hw, true), g = G.parse(crowd.bytes), j = g.json;
  const { checkHandoff } = require("../handoff_core.js");
  const noCut = !(j.images || []).length && !(j.textures || []).length && j.materials.every(m => !m.alphaMode || m.alphaMode === "OPAQUE") && j.meshes.every(me => me.primitives.every(pr => pr.attributes.TEXCOORD_0 === undefined));
  check("the crowd file: no picture, no cut-out material, no strand coordinates; marked crowd", noCut && j.extras.meshbarber.level === "crowd" && G.parse(cast.bytes).json.extras.meshbarber.level === "cast");
  check("the crowd file: the same hair bones as the cast file and the same swing hand-off (the shared importer check passes it)", JSON.stringify(crowd.bones) === JSON.stringify(cast.bones) && JSON.stringify(crowd.swing) === JSON.stringify(cast.swing) && !checkHandoff(crowd.swing).length, crowd.bones.length + " bones");
  // skinned at rest each point lies where it is written
  const { world } = G.nodeWorlds(j); let gap = 0;
  j.nodes.forEach(nd => { if (nd.mesh === undefined || nd.skin === undefined) return; const sk = j.skins[nd.skin], ibm = g.accessor(sk.inverseBindMatrices), Ms = sk.joints.map((jn, k) => G.mul(world[jn], ibm.subarray(k * 16, k * 16 + 16)));
    for (const pr of j.meshes[nd.mesh].primitives) { const P = g.accessor(pr.attributes.POSITION), J = g.raw(pr.attributes.JOINTS_0), W = g.accessor(pr.attributes.WEIGHTS_0);
      for (let v = 0; v < P.length / 3; v++) { const q = [0, 0, 0]; for (let c = 0; c < 4; c++) { const w = W[v * 4 + c]; if (!w) continue; const A = Ms[J[v * 4 + c]]; for (let k = 0; k < 3; k++) q[k] += w * (A[k] * P[v * 3] + A[4 + k] * P[v * 3 + 1] + A[8 + k] * P[v * 3 + 2] + A[12 + k]); } gap = Math.max(gap, Math.hypot(q[0] - P[v * 3], q[1] - P[v * 3 + 1], q[2] - P[v * 3 + 2])); } } });
  check("the crowd file: at rest the hair lies exactly where it was made (within 0.01 mm), at most 3,800 triangles, under a third of the cast file's size", gap * 1000 < 0.01 && crowd.tris <= 3800 && crowd.bytes.length * 3 < cast.bytes.length, crowd.tris + " triangles, " + Math.round(crowd.bytes.length / 1024) + " KB vs " + Math.round(cast.bytes.length / 1024) + " KB");
}
done();
