// Export checks (plan stage 5, node): the hair written into the figure's file on the head bone, with its own small
// bones for what hangs free (tails, braids, long locks, long beards) in the shared skeleton's fixed hair slots, and a hair-only file; then the
// Blender round trip: Blender opens the file as one skeleton, the hair sits where it was made, follows the head when
// the head turns, swings with its own bones and nothing else, and Blender's own export keeps the bones and the hair.
//   node test/export_checks.js
// Blender: the bpy module (pip install bpy) or Blender itself. MESHBARBER_BPY names the Python that has bpy, or
// MESHBARBER_BLENDER the blender program; otherwise python3 and blender on the path are tried.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), zlib = require("zlib"), cp = require("child_process");
const { check, done } = require("./check.js");
const BREAKS = {
  nohangline: "no hang line: hair on the head counted as hanging free",
  earline: "the back's hang line at the ears, not 1.5 cm under them (hair over the ears swings)",
  tiefree: "a braid or tail hangs from the hang line, not from its tie",
  hardhalves: "the back's two halves cut sharp down the middle (the back splits)",
  beardsplit: "a beard split into many chains",
  oneclump: "every braid in one chain",
  nofloor: "the approved bone counts dropped (a tail on fewer than 4, a beard on fewer than 3)",
  slotsize: "a hair slot given more bones than the shared skeleton has for it (back 4, side 3, beard 3)",
  slotclash: "a braid put in a hair slot another chain already holds (two chains, one name)",
  perpoint: "each point weighted on its own (a card pulled apart between two chains)",
  hardweights: "no blend between the bones (hair kinks at each joint)",
  shellvotes: "a solid not made round a hanging strand (the beard's root layer, a knot) swinging with the strand nearest it",
  noband: "no 5 cm ease from the head into a chain (hair kinks where it leaves the head)",
  nosource: "a card not following the strand it was made from (nearest strand instead)",
  norows: "a card's rows placed by nearest point, not by their place along the card",
  noweights: "the hair written on the head bone alone (nothing swings)",
  bonematrix: "hair bones written as one matrix each (no clip can move them)",
  bonesroot: "every hair bone hung on the head, not on hair_root one after another down its chain",
  bodytouch: "a part of the figure's file rewritten",
  noswingout: "no swing hand-off in the files (the game would have to guess each chain's spring)",
  nowindshare: "a hand-off the shared importer check refuses (a chain's wind share out of range)",
  restframe: "the hand-off's rest places in the figure's frame, not the head bone's own",
  noslotreuse: "on a body that carries the hair slots, new hair bones added beside them (two of each name)",
  slotbind: "a moved slot's bind rows left at the head (the skins disagree with where the slot is)",
  slotdrift: "a chain's spare slot left to ride with the slot above it, not kept at the head",
};
module.exports = { BREAKS };
if (require.main !== module) return;
// the way of making hair these checks look at: the first version here, falling hair from flow_export_checks.js
const OWN = process.env.MESHBARBER_LOOK ? { look: process.env.MESHBARBER_LOOK } : undefined;

const ROOT = path.join(__dirname, ".."), D = path.join(__dirname, "data");
const G = require("../glb_core.js"), HC = require("../head_core.js"), M = require("../hair/maker.js"), EX = require("../hair/export.js");
const RIG = require("../hair/rig.js"), GO = require("../hair/glb_out.js"), CA = require("../hair/cards.js");
const rules = JSON.parse(fs.readFileSync(path.join(ROOT, "skeleton_rules.json"), "utf8")), LM = HC.LM;
const a = CA.atlas(), PNG = EX.pngFile(a.width, a.height, zlib.deflateSync(EX.pngScanlines(a.rgba, a.width, a.height)));

// ---------- 1. the bones, on every style (the cast heads: no figure needed) ----------
const read = f => { const b = fs.readFileSync(path.join(D, f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const HEADS = { man: "h01_offline_head.f32", woman: "hair/h02.f32", girl: "hair/h04.f32", boy: "hair/h04.f32" };
const runs = [];
for (const s of M.STYLES) for (const who of s.for) for (const bd of who === "man" ? [undefined, "long_full"] : [undefined]) {
  const r = M.make(read(HEADS[who]), s, LM, who, bd, OWN), parts = GO.hairParts(r.H, r).filter(p => p[3]), R = RIG.rig(r, parts);
  runs.push({ name: s.name + (bd ? " + long beard" : "") + " (" + who + ")", id: s.id, bd, r, parts, R });
}
const said = f => runs.filter(f).map(x => x.name);
let worst = said(x => x.R.bones.length > RIG.MAX_BONES);
check("every style: at most 18 hair bones (hair_root and the 17 slot bones)", !worst.length, worst.join("; ") || "most " + Math.max(...runs.map(x => x.R.bones.length)));
worst = said(x => x.R.bones.length && x.R.bones[0].name !== "hair_root");
check("every rig starts with hair_root on the head", !worst.length, worst.join("; "));
// the shared skeleton's fixed hair slots (agreed with MeshTailor 18 Dec 2026): names, sizes, one chain a slot
const SLOT = { hair_back_l: 4, hair_back_r: 4, hair_side_l: 3, hair_side_r: 3, hair_beard: 3 };
worst = said(x => x.R.chains.some(c => !(c.name in SLOT) || c.n > SLOT[c.name]) || new Set(x.R.chains.map(c => c.name)).size !== x.R.chains.length);
check("every chain in one of the shared skeleton's hair slots (back_l/_r 4 bones, side_l/_r 3, beard 3), one chain a slot", !worst.length, worst.join("; "));
worst = said(x => x.R.bones.some(b => b.name !== "hair_root" && !/^hair_(back_[lr]|side_[lr]|beard)_0[1-4]$/.test(b.name)));
check("every hair bone named as the shared skeleton names it (hair_root, hair_back_l_01 ... hair_beard_03)", !worst.length, worst.join("; "));
worst = said(x => x.R.chains.filter(c => c.sort === "fall").length > 4 || x.R.chains.some(c => c.sort === "fall" && !/^hair_(back|side)_[lr]$/.test(c.name)));
check("loose locks make at most four chains: the back's left and right halves, the side locks left and right", !worst.length, worst.join("; "));
worst = said(x => x.R.chains.filter(c => c.sort === "beard").length > 1);
check("a beard swings as one: one chain", !worst.length, worst.join("; "));
const by = (id, bd) => runs.find(x => x.id === id && x.bd === bd);
const kinds = (id, bd) => by(id, bd).R.chains.map(c => c.name.replace("hair_", "") + " " + c.n).join(", ");
const rigIs = (id, bd, want) => kinds(id, bd).split(", ").sort().join(", ") === want.split(", ").sort().join(", ");
// the approved movement rig (Reel F, 27 Nov): Hesk back 3+3, front 3+3, beard 3; Ena braids 3+3; Tobb's tail 4 (front
// locks and braids now in the side slots, a single tail or braid in a back slot)
check("the cast as approved for movement: Hesk back 3+3, front 3+3 (2+2 with falling hair, whose front locks hang free for less of their length), beard 3", rigIs("thinning_locks", "long_full", OWN ? "back_l 3, back_r 3, side_l 2, side_r 2, beard 3" : "back_l 3, back_r 3, side_l 3, side_r 3, beard 3"), kinds("thinning_locks", "long_full"));
check("the cast as approved for movement: Ena's braids 3 and 3", rigIs("buns_braids", undefined, "side_l 3, side_r 3"), kinds("buns_braids"));
check("the cast as approved for movement: Tobb's tail on 4 bones", rigIs("top_knot_tail", undefined, "back_l 4"), kinds("top_knot_tail"));
check("short hair hangs nowhere: no bones for the rough crop or the low knot; the short mop's back edge at most one bone a side", by("rough_crop").R.bones.length === 0 && by("low_knot").R.bones.length === 0 && by("short_mop").R.chains.every(c => c.n === 1), kinds("short_mop"));
check("two braids: one chain each side, the same bones each", rigIs("two_braids", undefined, "side_l 3, side_r 3"), kinds("two_braids"));
check("the long back braid: one chain of 4 bones", rigIs("back_braid", undefined, "back_l 4"), kinds("back_braid"));
check("the tail at the nape: a chain of 4 bones", rigIs("nape_tail", undefined, "back_l 4"), kinds("nape_tail"));
check("a long beard alone: one chain of 3", rigIs("rough_crop", "long_full", "beard 3"), kinds("rough_crop", "long_full"));
check("many small braids: each side's braids their own chains, within the slots", by("small_braids").R.chains.length >= 3 && ["l", "r"].every(sd => by("small_braids").R.chains.some(c => c.side === sd)), kinds("small_braids"));
// the back's halves share the locks down the middle (so the back never splits)
const shared = id => { const R = by(id).R, l = R.chains.find(c => c.name === "hair_back_l"), r = R.chains.find(c => c.name === "hair_back_r"); return l && r ? l.members.filter(m => r.members.includes(m)).length : 0; };
check("the back's left and right halves share the locks down its middle", ["thinning_locks", "long_side_braid", "pushed_back"].every(id => shared(id) >= 2), ["thinning_locks", "long_side_braid", "pushed_back"].map(id => shared(id)).join(", ") + " shared");
// braids and tails hang from their tie
let tie = 0;
for (const x of runs) for (const c of x.R.chains) if (c.sort === "braid" || c.sort === "tail") { const st = [0, 0, 0]; c.pieces.forEach(p => { for (let k = 0; k < 3; k++) st[k] += p.top[k] / c.pieces.length; }); tie = Math.max(tie, Math.hypot(...c.bones[0].head.map((v, k) => v - st[k])) / x.r.H.scale); }
check("braids and tails swing from just under their tie (first bone within 3 cm of the plait's top)", tie < 0.03, "farthest " + (tie * 100).toFixed(1) + " cm");

// weights: anchored above the hang line, carried below it, whole pieces, smooth
// the hang lines, worked out here from the head's marks: loose locks in front of the ears below the mouth, behind them
// below 1.5 cm under the ears; a beard below the chin (braids and tails hang from their tie, checked above)
function linesOf(H) {
  const V = H.v, P = LM.points, s = H.scale, e = [...LM.ear_l, ...LM.ear_r], m = (idx, k) => idx.reduce((a, i) => a + V[i * 3 + k], 0) / idx.length;
  const ex = m(e, 0), ez = m(e, 2), mz = m(LM.mouth, 2), cz = V[P.chin * 3 + 2];
  // (within 2 cm of the ears' line front to back a lock's edge may lie either side of it: there the ears' line counts)
  return { fall: p => (p[0] > ex + 0.02 * s ? mz : ez - 0.015 * s), beard: () => cz };
}
let above = [], under = [0, 0], split = [], jump = 0, sums = 0, strayed = [], owned = 0;
for (const x of runs) {
  const L = linesOf(x.r.H), s = x.r.H.scale, chainOf = [], sortOf = []; x.R.chains.forEach(c => c.bones.forEach(() => { chainOf.push(c.name); sortOf.push(c.sort); }));
  const hasFall = x.R.chains.some(c => c.sort === "fall");
  const pieceSort = new Map(); x.R.chains.forEach(c => c.pieces.forEach(p => pieceSort.set(p.ri, p.sort)));
  x.parts.forEach(([nm, V, F], i) => {
    const { J, W } = x.R.weights[i], n = V.length / 3;
    const up = Int32Array.from({ length: n }, (_, k) => k), find = k => { while (up[k] !== k) { up[k] = up[up[k]]; k = up[k]; } return k; };
    for (let t = 0; t < F.length; t += 3) { const r0 = find(F[t]); up[find(F[t + 1])] = r0; up[find(F[t + 2])] = r0; }
    // a piece made from a hanging strand hangs as that strand does (a braid in the side slot with the side locks still
    // hangs from its tie); any other piece as its chain
    const own = x.parts[i][3].R;
    for (let v = 0; v < n; v++) {
      const p = [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]], sw = W[v * 4] + W[v * 4 + 1] + W[v * 4 + 2] + W[v * 4 + 3];
      if (Math.abs(sw - 1) > 1e-5) sums++;
      const ps = pieceSort.get(own[find(v)]);
      const on = { fall: 0, beard: 0, braid: 0, tail: 0 }; for (let c = 0; c < 4; c++) if (J[v * 4 + c] >= 2) on[ps || sortOf[J[v * 4 + c] - 2]] += W[v * 4 + c];
      for (const sort of ["fall", "beard"]) if (on[sort] >= 0.05 && p[2] > L[sort](p) + 0.01 * s) above.push(x.name + " " + nm + " (" + sort + " " + on[sort].toFixed(2) + ", " + ((p[2] - L[sort](p)) / s * 1000).toFixed(0) + " mm up, x " + ((p[0] - x.r.H.C[0]) / s * 1000).toFixed(0) + ")");
      if (hasFall && !/beard/.test(nm) && on.braid + on.tail === 0 && p[2] < L.fall(p) - 0.06 * s) { under[1]++; if (on.fall > 0) under[0]++; }
    }
    // whole pieces: every point of one connected piece on the head or one chain
    const ch = new Map(); for (let v = 0; v < n; v++) for (let c = 0; c < 4; c++) if (W[v * 4 + c] > 0 && J[v * 4 + c] >= 2) { const r0 = find(v); if (!ch.has(r0)) ch.set(r0, new Set()); ch.get(r0).add(chainOf[J[v * 4 + c] - 2]); }
    // (the back's two halves share the locks down its middle: that pair counts as one)
    for (const st of ch.values()) if (st.size > 1 && !(st.size === 2 && st.has("hair_back_l") && st.has("hair_back_r"))) split.push(x.name + " " + nm);
    // a piece made from a hanging strand: on that strand's chain
    const src = x.parts[i][3].R, home = new Map(); x.R.chains.forEach(c => c.members.forEach(ri => { if (!home.has(ri)) home.set(ri, new Set()); home.get(ri).add(c.name); }));
    for (const [r0, st] of ch) { const h = home.get(src[r0]); if (h === undefined) continue; owned++; if ([...st].some(c => !h.has(c))) strayed.push(x.name + " " + nm); }
    // smooth: along every edge a bone's weight changes by no more than 1 for every 12 mm (scaled with the head); the
    // blend between two bones' middles is gentler (half a bone, 25 mm or more), the margin is for tubes at a bend; edges under 5 mm
    // count as 5 mm
    const wOf = v => { const o = {}; for (let c = 0; c < 4; c++) if (W[v * 4 + c] > 0) o[J[v * 4 + c]] = (o[J[v * 4 + c]] || 0) + W[v * 4 + c]; return o; };
    for (let t = 0; t < F.length; t += 3) for (const [p0, p1] of [[F[t], F[t + 1]], [F[t + 1], F[t + 2]]]) { const A = wOf(p0), B = wOf(p1); for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const L = Math.max(0.005 * s, Math.hypot(V[p0 * 3] - V[p1 * 3], V[p0 * 3 + 1] - V[p1 * 3 + 1], V[p0 * 3 + 2] - V[p1 * 3 + 2])); jump = Math.max(jump, (Math.abs((A[k] || 0) - (B[k] || 0)) - 0.05) / (L / (0.012 * s))); } }
  });
}
check("every point's weights add up to 1", sums === 0, sums + " points off");
check("hair on the head stays on the head: no loose lock moves above its hang line (the mouth in front of the ears, 1.5 cm under the ears behind them), no beard above the chin (1 cm leeway; a weight of 5% or more counts as moving)", !above.length, above.length ? above.length + " points: " + above.slice(0, 8).join("; ") : "");
check("loose locks hanging free move with their bones: 90% or more of the locks 6 cm below their hang line", under[1] > 1000 && under[0] / under[1] >= 0.9, under[0] + " of " + under[1]);
check("every card or tube made from a hanging strand swings with that strand's own chain", strayed.length === 0 && owned > 500, strayed.slice(0, 3).join("; ") || owned + " pieces");
check("no piece of hair (a card, a tube) pulled between two chains", !split.length, split.slice(0, 3).join("; ") + (split.length > 3 ? " and " + (split.length - 3) + " more" : ""));
check("the weights blend from bone to bone (no faster than all of a weight over 12 mm)", jump <= 1, "steepest " + jump.toFixed(2) + " of that");
const again = RIG.rig(by("thinning_locks", "long_full").r, by("thinning_locks", "long_full").parts);
check("the same hair gives the same bones and weights", JSON.stringify(again.bones) === JSON.stringify(by("thinning_locks", "long_full").R.bones) && again.weights.every((w, i) => Buffer.compare(Buffer.from(w.W.buffer), Buffer.from(by("thinning_locks", "long_full").R.weights[i].W.buffer)) === 0));

// ---------- 2. the files, on real figures ----------
// (tobb_slots: Tobb as MeshTailor's body maker writes a body now, with the shared skeleton's 18 hair slots as bare bones)
const FX = require("./fixtures.js"), SLOTTED = FX.withHairSlots(FX.TOBB);
const FIGS = [["tobb_dressed.glb", "man", "thinning_locks", "long_full"], ["tobb_dressed.glb", "man", "back_braid"], ["tobb_dressed.glb", "man", "rough_crop"], ["boy_dressed.glb", "boy", "top_knot_tail"],
  ["tobb_slots", "man", "thinning_locks", "long_full"], ["tobb_slots", "man", "back_braid"], ["tobb_slots", "man", "rough_crop"]];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mbexport-")), made = [];
for (const [file, who, style, beard] of FIGS) {
  const bytes = file === "tobb_slots" ? SLOTTED : new Uint8Array(fs.readFileSync(path.join(D, file))), rep = HC.readFigure(bytes, rules), res = M.make(rep.head.V, style, LM, who, beard, OWN);
  const fig = G.parse(bytes), t = Date.now(), f = EX.figureFile(fig, rep, res, PNG), ms = Date.now() - t, hw = G.nodeWorlds(fig.json).world[rep.skel.nodes[rep.headBone]], h = EX.hairFile(rep, res, PNG, hw);
  made.push({ name: style + (beard ? " + " + beard : "") + " on " + file, file, fig, rep, res, f, h, ms, out: G.parse(f.bytes), hair: G.parse(h.bytes) });
}
const one = made[0];
// nothing of the figure rewritten
// (on a body with the hair slots: the slot nodes and each skin's bind matrices may change; checked on their own below)
const isSlot = (j, i) => /^hair_/.test(j.nodes[i].name || "") && j.nodes[i].mesh === undefined;
function untouched(m) {
  const o = m.fig.json, n = m.out.json, bad = [];
  for (const k of ["accessors", "bufferViews", "images", "materials", "meshes", "skins", "textures", "samplers"]) (o[k] || []).forEach((e, i) => { const b = k === "skins" && m.f.slots ? Object.assign({}, n[k][i], { inverseBindMatrices: e.inverseBindMatrices }) : n[k][i]; if (JSON.stringify(e) !== JSON.stringify(b)) bad.push(k + " " + i); });
  const hn = m.rep.skel.nodes[m.rep.headBone];
  o.nodes.forEach((e, i) => { if (m.f.slots && isSlot(o, i)) return; const a = Object.assign({}, e), b = Object.assign({}, n.nodes[i]); if (i === hn) { b.children = (b.children || []).slice(0, (a.children || []).length); if (!a.children && !b.children.length) delete b.children; } if (JSON.stringify(a) !== JSON.stringify(b)) bad.push("node " + (e.name || i)); });
  const sc = o.scenes[o.scene || 0].nodes, sc2 = n.scenes[n.scene || 0].nodes; if (JSON.stringify(sc) !== JSON.stringify(sc2.slice(0, sc.length))) bad.push("scene");
  if (Buffer.compare(Buffer.from(m.fig.bin), Buffer.from(m.out.bin.subarray(0, m.fig.bin.length))) !== 0) bad.push("data");
  return bad;
}
const touched = made.map(m => [m.name, untouched(m)]).filter(x => x[1].length);
check("the figure's own file kept as it was: every accessor, picture, material, mesh, skin, bone and byte; only the head bone's children and the scene's list grow (on a body with the hair slots: only the slots and their bind rows change)", !touched.length, touched.map(x => x[0] + ": " + x[1].slice(0, 4).join(", ")).join("; "));
// a body that carries the shared skeleton's hair slots: the hair goes on those very bones
const slotted = made.filter(m => m.file === "tobb_slots"), slotBad = [], bindBad = [], spare = [];
for (const m of slotted) {
  const o = m.fig.json, n = m.out.json, names = n.nodes.filter((nd, i) => isSlot(n, i)).map(nd => nd.name), wo = G.nodeWorlds(o).world, wn = G.nodeWorlds(n).world;
  if (names.length !== 18 || new Set(names).size !== 18 || n.nodes.length !== o.nodes.length + m.f.parts) slotBad.push(m.name + ": " + names.length + " slot bones, " + (n.nodes.length - o.nodes.length) + " new nodes for " + m.f.parts + " hair meshes");
  const used = new Set(m.f.bones.map(b => n.nodes.findIndex(nd => nd.name === b)));
  if (m.f.bones.length && !m.f.slots) slotBad.push(m.name + ": slots not used");
  // every skin: each slot's bind row is the inverse of where the slot now is; every other row as it was
  n.skins.forEach((sk, si) => {
    const A = m.out.accessor(sk.inverseBindMatrices), B = si < o.skins.length ? m.fig.accessor(o.skins[si].inverseBindMatrices) : null;
    sk.joints.forEach((j, r) => {
      if (isSlot(n, j)) { const I = G.mul(wn[j], A.subarray(r * 16, r * 16 + 16)); if (I.some((x, q) => Math.abs(x - (q % 5 === 0 ? 1 : 0)) > 1e-4)) bindBad.push(m.name + " skin " + si + " " + n.nodes[j].name); }
      else if (si < o.skins.length && A.subarray(r * 16, r * 16 + 16).some((x, q) => x !== B[r * 16 + q])) bindBad.push(m.name + " skin " + si + " row " + r);
    });
  });
  // a slot the hair doesn't use keeps its place (at the head), wherever the slot above it went
  n.nodes.forEach((nd, i) => { if (!isSlot(n, i) || used.has(i) || i >= o.nodes.length) return; const d = Math.max(...wn[i].map((x, q) => Math.abs(x - wo[i][q]))); if (d > 1e-6) spare.push(m.name + " " + nd.name + " " + (d * 1000).toFixed(1) + " mm"); });
}
check("on a body that carries the shared skeleton's hair slots, the hair rides the body's own slot bones: no second set, 18 slot bones each named once", slotted.length === 3 && slotted[0].f.bones.length >= 8 && !slotBad.length, slotBad.slice(0, 3).join("; ") || slotted.map(m => m.f.bones.length + " slots used").join(", "));
check("every skin's bind row for a hair slot is where that slot now is (all the figure's pieces agree), every other row unchanged", slotted.length === 3 && !bindBad.length, bindBad.slice(0, 4).join("; "));
check("a hair slot the hair doesn't use stays where it rested, even below one it moved", slotted.length === 3 && !spare.length, spare.slice(0, 4).join("; "));
// the hair bones
const bonesOf = m => m.out.json.nodes.map((nd, i) => [nd, i]).filter(([nd]) => /^hair_/.test(nd.name || "") && nd.mesh === undefined);
const par = j => { const p = new Int32Array(j.nodes.length).fill(-1); j.nodes.forEach((nd, i) => (nd.children || []).forEach(c => { p[c] = i; })); return p; };
let chainBad = [];
for (const m of made) {
  const P = par(m.out.json), hn = m.rep.skel.nodes[m.rep.headBone], nm = i => (P[i] >= 0 ? m.out.json.nodes[P[i]].name : "");
  for (const [nd, i] of bonesOf(m)) { const k = +nd.name.slice(-2), ok = nd.name === "hair_root" ? P[i] === hn : k === 1 ? nm(i) === "hair_root" : nm(i) === nd.name.slice(0, -2) + String(k - 1).padStart(2, "0"); if (!ok) chainBad.push(m.name + " " + nd.name); }
}
check("hair_root hangs from the head bone, each chain from hair_root, its bones one after another", !chainBad.length && bonesOf(one).length >= 8, chainBad.slice(0, 3).join("; ") || bonesOf(one).length + " bones on " + one.name);
check("the hair bones are written as place, turn and size (so a clip can move them), never one matrix", made.every(m => bonesOf(m).every(([nd]) => !nd.matrix && (nd.rotation || !m.f.bones.includes(nd.name)))));
const clash = made.filter(m => { const names = m.out.json.nodes.map(nd => nd.name); return bonesOf(m).some(([nd]) => names.filter(x => x === nd.name).length > 1); });
check("every hair bone's name is its own (hair_ before it, none the body's)", !clash.length && made.every(m => bonesOf(m).every(([nd]) => /^hair_(root|[a-z]+(_[a-z]+)?(_\d)?_\d\d)$/.test(nd.name))), bonesOf(one).map(([nd]) => nd.name).slice(0, 4).join(", "));
check("no bones where nothing hangs (the rough crop): the hair on the head bone alone", bonesOf(made[2]).length === 0 && made[2].f.parts > 0);
// skinned at rest, the hair lies exactly where it was made
function restGap(g) {
  const j = g.json, { world } = G.nodeWorlds(j); let gap = 0, n = 0;
  j.nodes.forEach(nd => {
    if (nd.mesh === undefined || nd.skin === undefined || !/^hair_/.test(j.meshes[nd.mesh].name)) return;
    const sk = j.skins[nd.skin], ibm = g.accessor(sk.inverseBindMatrices), Ms = sk.joints.map((jn, k) => G.mul(world[jn], ibm.subarray(k * 16, k * 16 + 16)));
    for (const pr of j.meshes[nd.mesh].primitives) {
      const P = g.accessor(pr.attributes.POSITION), J = g.raw(pr.attributes.JOINTS_0), W = g.accessor(pr.attributes.WEIGHTS_0);
      for (let v = 0; v < P.length / 3; v++) { const q = [0, 0, 0]; for (let c = 0; c < 4; c++) { const w = W[v * 4 + c]; if (!w) continue; const A = Ms[J[v * 4 + c]]; for (let k = 0; k < 3; k++) q[k] += w * (A[k] * P[v * 3] + A[4 + k] * P[v * 3 + 1] + A[8 + k] * P[v * 3 + 2] + A[12 + k]); } gap = Math.max(gap, Math.hypot(q[0] - P[v * 3], q[1] - P[v * 3 + 1], q[2] - P[v * 3 + 2])); n++; }
    }
  });
  return [gap * 1000, n];
}
const rg = made.map(m => restGap(m.out)), rh = made.map(m => restGap(m.hair));
check("skinned at rest, the hair lies exactly where it was made (both files, within 0.01 mm)", rg.concat(rh).every(([g, n]) => g < 0.01 && n > 0), "largest " + Math.max(...rg.concat(rh).map(x => x[0])).toExponential(1) + " mm");
// the hair-only file: the same hair, on a head bone where the figure's is
const hairSame = made.every(m => {
  const a = m.out.json, b = m.hair.json, hn = m.rep.skel.nodes[m.rep.headBone], { world } = G.nodeWorlds(b), hw = G.nodeWorlds(m.fig.json).world[hn];
  const mesh = (j, g) => j.nodes.filter(nd => nd.mesh !== undefined && /^hair_/.test(nd.name)).map(nd => Array.from(g.accessor(j.meshes[nd.mesh].primitives[0].attributes.POSITION)));
  const bn = j => j.nodes.filter(nd => /^hair_/.test(nd.name) && nd.mesh === undefined).map(nd => nd.name).filter(x => m.f.bones.includes(x)).sort();
  return b.nodes[0].name === "head" && world[0].every((x, i) => Math.abs(x - hw[i]) < 1e-6) && JSON.stringify(mesh(a, m.out)) === JSON.stringify(mesh(b, m.hair)) && JSON.stringify(bn(a)) === JSON.stringify(bn(b)) && bn(b).length === m.f.bones.length;
});
check("the hair-only file: the same hair and hair bones, on a bone named head where the figure's head bone is", hairSame);
const twice = EX.figureFile(one.fig, one.rep, one.res, PNG).bytes;
check("the same figure and hair give the same file, byte for byte", Buffer.compare(Buffer.from(twice), Buffer.from(one.f.bytes)) === 0);
check("each file written in under 3 s", made.every(m => m.ms < 3000), made.map(m => (m.ms / 1000).toFixed(1) + " s").join(", "));
// the swing hand-off (version 2, the suite's shared form): in both files' extras, the shared importer's check passes it,
// its chains are the file's own hair bones, its capsules ride the figure's bones, its springs are the approved ones and
// each bone's rest place in the head bone's frame is where the file puts that bone
const { checkHandoff } = require("../handoff_core.js"), SW = require("../hair/spring.js");
const hung = made.filter(m => m.f.chains.length), swingBad = [];
for (const m of hung) {
  for (const [g, which] of [[m.out, "figure"], [m.hair, "hair-only"]]) {
    const h = g.json.extras && g.json.extras.swing, w = m.name + " (" + which + ")";
    if (!h) { swingBad.push(w + ": none"); continue; }
    const bad = checkHandoff(h); if (bad.length) swingBad.push(w + ": " + bad.slice(0, 3).join(", "));
    const names = new Set(g.json.nodes.map(nd => nd.name));
    if (JSON.stringify(h.chains.map(c => c.name)) !== JSON.stringify(m.f.chains)) swingBad.push(w + ": chains " + h.chains.map(c => c.name));
    h.chains.forEach(c => c.bones.forEach(b => { if (!names.has(b)) swingBad.push(w + ": no bone " + b); }));
    if (which === "figure") h.capsules.forEach(c => { if (!names.has(c.from) || !names.has(c.to)) swingBad.push(w + ": capsule " + c.name); });
  }
}
check("the swing hand-off in both files: the shared importer check passes it; its chains are the file's own hair bones, its capsules on the figure's bones", hung.length >= 3 && !swingBad.length && !made[2].out.json.extras.swing, swingBad.slice(0, 4).join("; ") || hung.length + " figures, " + hung.reduce((a, m) => a + m.out.json.extras.swing.chains.length, 0) + " chains");
const springBad = [];
for (const m of hung) for (const c of m.out.json.extras.swing.chains) {
  const want = c.sort === "beard" ? SW.BEARD : c.sort === "tail" ? SW.TAIL : c.sort === "braid" ? SW.BRAID : /side/.test(c.name) ? SW.SIDE : SW.FALL;
  if (Math.abs(c.stiffness - want[0]) > 1e-4 || Math.abs(c.gravity - want[1]) > 1e-4 || Math.abs(c.damping - want[2]) > 1e-4 || c.group !== (c.sort === "beard" ? "beard" : "hair")) springBad.push(m.name + " " + c.name);
}
check("each hand-off chain carries its approved spring (stiffness, pull to hang, damping) and its group (hair or beard)", !springBad.length, springBad.slice(0, 4).join("; "));
let restOff = 0;
for (const m of hung) {
  const g = m.out, { world } = G.nodeWorlds(g.json), B = SW.bodyOf(m.rep), hw = B.W[B.byName.get("head")], R0i = SW.m4inv(SW.m4of(SW.quatOf(hw), [hw[12], hw[13], hw[14]]));
  const at = nm => { const i = g.json.nodes.findIndex(nd => nd.name === nm), W = world[i]; return SW.m4pt(R0i, SW.m4pt(B.Fi, [W[12], W[13], W[14]])); };
  for (const c of g.json.extras.swing.chains) c.bones.forEach((b, k) => { restOff = Math.max(restOff, Math.hypot(...at(b).map((v, q) => v - c.rest[k][q]))); });
}
check("each hand-off bone's rest place, in the head bone's own frame, is where the file puts that bone (within 0.1 mm)", restOff < 1e-4, (restOff * 1000).toFixed(3) + " mm");

// ---------- 3. Blender: open, pose, write back ----------
function blender() {
  const tries = [];
  if (process.env.MESHBARBER_BPY) tries.push([process.env.MESHBARBER_BPY, []]);
  if (process.env.MESHBARBER_BLENDER) tries.push([process.env.MESHBARBER_BLENDER, ["-b", "--factory-startup", "-P"]]);
  tries.push(["/tmp/bpyenv/bin/python", []], ["python3", []], ["blender", ["-b", "--factory-startup", "-P"]]);
  for (const [exe, pre] of tries) { const r = cp.spawnSync(exe, pre.length ? pre.concat([path.join(__dirname, "blender_probe.py")]) : ["-c", "import bpy"], { encoding: "utf8" }); if (r.status === 0) return [exe, pre]; }
  return null;
}
const B = blender();
check("Blender found (the bpy module, or Blender itself)", !!B, B ? B[0] : "install it with: pip install bpy (or set MESHBARBER_BPY / MESHBARBER_BLENDER)");
if (B) {
  const run = (src) => { const dst = src.replace(/\.glb$/, "_blender.glb"), r = cp.spawnSync(B[0], B[1].concat([path.join(__dirname, "blender_check.py"), "--", src, dst]), { encoding: "utf8", maxBuffer: 1 << 26 }); const line = (r.stdout || "").split("\n").find(l => l.startsWith("BLENDER_JSON ")); return line ? JSON.parse(line.slice(13)) : { error: (r.stderr || "").slice(-400) }; };
  const ff = path.join(tmp, "figure.glb"), hf = path.join(tmp, "hair.glb"); fs.writeFileSync(ff, one.f.bytes); fs.writeFileSync(hf, one.h.bytes);
  const bf = run(ff), bh = run(hf);
  check("Blender opens both files", !bf.error && !bh.error, (bf.error || bh.error || "").replace(/\s+/g, " "));
  if (!bf.error && !bh.error) {
    const want = one.f.bones, body = one.fig.json.skins[one.rep.body.skin].joints.length;
    check("Blender: the figure is one skeleton, the body's bones and the hair bones together", bf.armatures.length === 1 && Object.keys(bf.bones).length === body + want.length && want.every(b => b in bf.bones), bf.armatures.length + " skeletons, " + Object.keys(bf.bones).length + " bones (" + body + " + " + want.length + ")");
    check("Blender: hair_root hangs from the head bone, each hair bone from hair_root or the bone above it in its chain", want.every(b => { const k = +b.slice(-2); return bf.bones[b] === (b === "hair_root" ? "head" : k === 1 ? "hair_root" : b.slice(0, -2) + String(k - 1).padStart(2, "0")); }));
    const hm = Object.entries(bf.meshes).filter(([n]) => /^hair_/.test(n));
    check("Blender: every hair mesh is on the skeleton, with a weight group for each hair bone it uses", hm.length === one.f.parts && hm.every(([, m]) => m.armature && m.groups.includes("head")), hm.length + " hair meshes");
    check("Blender: at rest the hair lies where it was made (within 0.01 mm)", bf.rest < 0.01 && bh.rest < 0.01, bf.rest.toExponential(1) + " / " + bh.rest.toExponential(1) + " mm");
    check("Blender: the head turned 25 degrees carries its hair with it rigidly", bf.head_turn.gap < 0.05 && bf.head_turn.moved > 20, "off by " + bf.head_turn.gap.toFixed(3) + " mm, moved up to " + bf.head_turn.moved.toFixed(0) + " mm");
    const sw = Object.entries(bf.swing);
    check("Blender: each chain's first bone swings its hair and nothing else", sw.length === one.f.chains.length && sw.every(([, s]) => s.moved > 20 && s.stray < 0.01), sw.map(([n, s]) => n + " " + s.moved).join(", "));
    check("Blender's own export keeps the skeleton, the hair bones and the hair meshes", bf.out.armatures === 1 && want.every(b => bf.out.bones[b] === bf.bones[b]) && bf.out.meshes.length === one.f.parts, Object.keys(bf.out.bones).length + " bones, " + bf.out.meshes.length + " hair meshes");
    check("Blender: the hair-only file is the head bone and the hair bones, the hair on them", bh.armatures.length === 1 && Object.keys(bh.bones).length === want.length + 1 && bh.bones.head === null && bh.out.meshes.length === one.h.parts);
  }
  // a body that carries the hair slots: one skeleton, the slots once each, the hair at rest where it was made and swinging
  const sm = slotted[0], sf = path.join(tmp, "slots.glb"); fs.writeFileSync(sf, sm.f.bytes); const bs = run(sf);
  const sj = sm.fig.json.skins[sm.rep.body.skin].joints.length, ssw = bs.error ? [] : Object.entries(bs.swing);
  check("Blender, a body that carries the hair slots: one skeleton, the body's bones with its slots once each, the hair at rest where it was made, each chain swinging its own hair", !bs.error && bs.armatures.length === 1 && Object.keys(bs.bones).length === sj && sm.f.bones.every(b => b in bs.bones) && bs.rest < 0.01 && ssw.length === sm.f.chains.length && ssw.every(([, x]) => x.moved > 20 && x.stray < 0.01),
    bs.error ? bs.error.replace(/\s+/g, " ") : bs.armatures.length + " skeletons, " + Object.keys(bs.bones).length + " bones (body " + sj + "), rest " + bs.rest.toExponential(1) + " mm, " + ssw.map(([n, x]) => n + " " + x.moved).join(", "));
}
fs.rmSync(tmp, { recursive: true, force: true });
done();
