// Mixamo-like test characters, made here by code from Tobb (a MakeHuman body, CC0, made by MeshTailor), so no one's
// character is copied into this repository. Mixamo's own characters may be used in projects but not passed on as files.
// What makes them like Mixamo's: Mixamo's bone names and its three spine bones; a body on points of its own (MakeHuman's
// skin remade coarser, so not one of its 13,380 points is kept and none is in its order), standing in the bind pose; on
// the same mesh, as separate pieces, a hat wider than the head, old hair, a beard, glasses and teeth behind closed lips.
//   character({ bald, open, back, cm, aside, plain }) -> { bytes, truth: MakeHuman's points of the same head }
//     bald: no hat or old hair. open: the skull left out under the hair, as many Mixamo characters have it. back: it
//     faces the other way. cm: in centimetres under a scaled node. aside: standing 40 cm off the middle.
//     plain: the names without Mixamo's prefix. box: [half sizes] a crate for a head. lying: on its back.
//     bound: its points kept lying down in centimetres, which its bind matrices undo (many converted Mixamo files are so)
"use strict";
const G = require("../glb_core.js"), HC = require("../head_core.js"), F = require("./fixtures.js"), fs = require("fs"), LM = HC.LM;
const NAMES = { pelvis: "Hips", spine_01: "Spine", spine_02: "Spine1", spine_04: "Spine2", neck_01: "Neck", head: "Head",
  clavicle_l: "LeftShoulder", upperarm_l: "LeftArm", lowerarm_l: "LeftForeArm", hand_l: "LeftHand", clavicle_r: "RightShoulder", upperarm_r: "RightArm", lowerarm_r: "RightForeArm", hand_r: "RightHand",
  thigh_l: "LeftUpLeg", calf_l: "LeftLeg", foot_l: "LeftFoot", ball_l: "LeftToeBase", thigh_r: "RightUpLeg", calf_r: "RightLeg", foot_r: "RightFoot", ball_r: "RightToeBase" };
const PARENT = { Spine: "Hips", Spine1: "Spine", Spine2: "Spine1", Neck: "Spine2", Head: "Neck", LeftShoulder: "Spine2", LeftArm: "LeftShoulder", LeftForeArm: "LeftArm", LeftHand: "LeftForeArm", RightShoulder: "Spine2", RightArm: "RightShoulder", RightForeArm: "RightArm", RightHand: "RightForeArm", LeftUpLeg: "Hips", LeftLeg: "LeftUpLeg", LeftFoot: "LeftLeg", LeftToeBase: "LeftFoot", RightUpLeg: "Hips", RightLeg: "RightUpLeg", RightFoot: "RightLeg", RightToeBase: "RightFoot" };
const BOX = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]; // a box's sides, corners in -x-y-z .. +x+y+z order
let BASE = null;
function base() {
  if (BASE) return BASE;
  const g = G.parse(new Uint8Array(fs.readFileSync(F.TOBB))), skel = HC.skeletonOf(g), body = F.bodyOf(g), W = HC.skinPoints(body, skel);
  // each game bone's Mixamo bone: its own name, or its nearest ancestor's that has one
  const list = Object.values(NAMES), to = skel.names.map((_, j) => { let q = j; while (q >= 0 && !NAMES[skel.names[q]]) q = skel.parent[q]; return q >= 0 ? list.indexOf(NAMES[skel.names[q]]) : 0; });
  const at = Object.fromEntries(Object.entries(NAMES).map(([k, n]) => { const w = skel.world[skel.byName.get(k)]; return [n, [w[12], w[13], w[14]]]; }));
  const skin = require("../hair/maker.js").body().skin, bone = new Array(body.n); // each point's four strongest Mixamo bones
  for (let v = 0; v < body.n; v++) { const m = new Map(); for (let c = 0; c < body.k; c++) { const w = body.W[v * body.k + c]; if (w) { const j = to[body.J[v * body.k + c]]; m.set(j, (m.get(j) || 0) + w); } } bone[v] = m; }
  return (BASE = { W, T: body.T, n: body.n, skin, bone, at, list });
}
// a skin remade coarser: points within a cell of size c become one, at their middle; triangles that fold away dropped
function coarser(P, T, bone, c) {
  const cell = new Map(), of = new Int32Array(P.length / 3), S = [], B = [];
  for (let i = 0; i < of.length; i++) { const k = [0, 1, 2].map(a => Math.floor(P[i * 3 + a] / c)).join(); let j = cell.get(k); if (j === undefined) { cell.set(k, (j = S.length)); S.push([0, 0, 0, 0]); B.push(new Map()); } of[i] = j; for (let a = 0; a < 3; a++) S[j][a] += P[i * 3 + a]; S[j][3]++; for (const [b, w] of bone[i]) B[j].set(b, (B[j].get(b) || 0) + w); }
  const F2 = []; for (let t = 0; t < T.length; t += 3) { const a = of[T[t]], b = of[T[t + 1]], d = of[T[t + 2]]; if (a !== b && b !== d && a !== d) F2.push(a, b, d); }
  return { P: S.map(s => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), F: F2, B };
}
function character(o) {
  o = o || {}; const b = base(), W = b.W, p = i => [W[i * 3], W[i * 3 + 1], W[i * 3 + 2]], P = [], B = [], T = [], head = b.list.indexOf("Head"), onHead = new Map([[head, 1]]);
  const add = (pts, tris, bones) => { const n = P.length; pts.forEach((q, i) => { P.push(q); B.push(bones ? bones[i] : onHead); }); for (const t of tris) T.push(n + t); };
  const full = new Set(LM.hair_regions.full), mid = I => [0, 1, 2].map(a => I.reduce((s, i) => s + W[i * 3 + a], 0) / I.length), crown = p(LM.points.crown), chin = p(LM.points.chin), brow = p(LM.points.brow), earL = mid(LM.ear_l), earR = mid(LM.ear_r), c = [0, (crown[1] + chin[1]) / 2 + 0.02, (earL[2] + earR[2]) / 2];
  // out from the head's middle by d
  const off = (q, d) => { const v = q.map((x, a) => x - c[a]), l = Math.hypot(...v); return q.map((x, a) => x + v[a] / l * d); };
  const patch = (keep, d) => { const m = new Map(), pts = [], tr = []; for (let t = 0; t < b.T.length; t += 3) { const I = [b.T[t], b.T[t + 1], b.T[t + 2]]; if (!I.every(keep)) continue; for (const i of I) { if (!m.has(i)) { m.set(i, pts.length); pts.push(off(p(i), d)); } tr.push(m.get(i)); } } return [pts, tr]; };
  if (o.box) { // a person's body with a crate for a head
    const keep = []; for (let t = 0; t < b.T.length; t += 3) if ([0, 1, 2].every(k => b.skin[b.T[t + k]] && W[b.T[t + k] * 3 + 1] < chin[1] - 0.03)) keep.push(b.T[t], b.T[t + 1], b.T[t + 2]);
    const k = coarser(W, keep, b.bone, 0.012); const used = new Set(k.F), re = new Map(); [...used].forEach((v, i) => re.set(v, i)); add([...used].map(v => k.P[v]), k.F.map(v => re.get(v)), [...used].map(v => k.B[v]));
    const h = o.box, y0 = chin[1] + 0.1, q = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) q.push([x * h[0], y0 + y * h[1], c[2] + z * h[2]]);
    add(q, BOX);
  } else {
    const keep = [], gone = i => o.open && full.has(i); for (let t = 0; t < b.T.length; t += 3) if ([0, 1, 2].every(k => b.skin[b.T[t + k]]) && ![0, 1, 2].every(k => gone(b.T[t + k]))) keep.push(b.T[t], b.T[t + 1], b.T[t + 2]);
    const k = coarser(W, keep, b.bone, 0.009), used = new Set(k.F), re = new Map(), ids = [...used]; ids.forEach((v, i) => re.set(v, i)); add(ids.map(v => k.P[v]), k.F.map(v => re.get(v)), ids.map(v => k.B[v]));
    // teeth: a small bar 9 mm behind the lips
    const mo = mid(LM.mouth), bar = (at, h) => { const q = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) q.push([at[0] + x * h[0], at[1] + y * h[1], at[2] + z * h[2]]); return [q, BOX]; };
    add(...bar([0, mo[1], Math.max(...LM.mouth.map(i => W[i * 3 + 2])) - 0.022], [0.018, 0.005, 0.004]));
    // glasses: two plates in front of the eyes and two arms back to the ears
    const eL = mid(LM.eye_l), eR = mid(LM.eye_r); for (const [e, ear] of [[eL, earL], [eR, earR]]) { const s = Math.sign(e[0]); add(...bar([e[0], e[1], brow[2] + 0.012], [0.022, 0.016, 0.001])); add(...bar([ear[0] - s * 0.002, e[1] + 0.004, (brow[2] + ear[2]) / 2], [0.0015, 0.0015, (brow[2] - ear[2]) / 2])); }
    // a beard: the chin's and lip's skin 7 mm out
    add(...patch(i => b.skin[i] && W[i * 3 + 1] < mo[1] + 0.004 && W[i * 3 + 1] > chin[1] - 0.012 && W[i * 3 + 2] > (brow[2] + earL[2]) / 2 && Math.abs(W[i * 3]) < 0.045, 0.007));
    if (!o.bald) {
      add(...patch(i => full.has(i), 0.012)); // old hair, all over the scalp
      // a hat: a dome over it and a wide flat brim: far more surface than the head
      const y0 = brow[1] + 0.035, q = [], tr = [], R = [[0.115, 0], [0.24, 0.004], [0.24, 0], [0.118, 0.004], [0.112, 0.06], [0.08, 0.1], [0.001, 0.105]], m = 28; R.forEach(([r, h], ri) => { for (let a = 0; a < m; a++) q.push([Math.cos(a / m * 2 * Math.PI) * r * 0.86, y0 + h, c[2] + Math.sin(a / m * 2 * Math.PI) * r]); if (ri) for (let a = 0; a < m; a++) { const i = (ri - 1) * m + a, j = (ri - 1) * m + (a + 1) % m; tr.push(i, i + m, j, j, i + m, j + m); } });
      add(q, tr);
    }
  }
  // the skeleton and the file
  const s = o.cm ? 100 : 1, turn = o.back ? -1 : 1, shift = o.aside ? 0.4 : 0, put = q => { let [x, y, z] = [q[0] * turn + shift, q[1], q[2] * turn]; if (o.lying) [y, z] = [z + 0.2, -y]; return [x, y, z]; };
  const n = P.length, pos = new Float32Array(n * 3), J = new Uint16Array(n * 4), Wt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { pos.set(put(P[i]), i * 3); const top = [...B[i].entries()].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((a, x) => a + x[1], 0); top.forEach(([j, w], k) => { J[i * 4 + k] = j; Wt[i * 4 + k] = w / sum; }); }
  const w = b.list.map(nm => put(b.at[nm])), pre = o.plain ? "" : "mixamorig:", nodes = b.list.map((nm, i) => { const pi = b.list.indexOf(PARENT[nm]), pw = pi >= 0 ? w[pi] : [0, 0, 0]; return { name: pre + nm, translation: w[i].map((x, a) => x - pw[a]) }; });
  b.list.forEach((nm, i) => { const pi = b.list.indexOf(PARENT[nm]); if (pi >= 0) (nodes[pi].children = nodes[pi].children || []).push(i); });
  const ibm = new Float32Array(b.list.length * 16); w.forEach((q, i) => ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -q[0], -q[1], -q[2], 1], i * 16));
  if (o.bound) { // p = K q, K: a hundredth, and a quarter turn about x; so q = K^-1 p, and each bind matrix takes K first
    for (let i = 0; i < n; i++) { const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; pos.set([x * 100, -z * 100, y * 100], i * 3); }
    const K = [0.01, 0, 0, 0, 0, 0, -0.01, 0, 0, 0.01, 0, 0, 0, 0, 0, 1]; w.forEach((_, i) => ibm.set(G.mul(ibm.slice(i * 16, i * 16 + 16), K), i * 16));
  }
  const idx = Uint32Array.from(T), chunks = [pos, J, Wt, idx, ibm], views = []; let len = 0; for (const a of chunks) { views.push({ buffer: 0, byteOffset: len, byteLength: a.byteLength }); len += a.byteLength; }
  const bin = new Uint8Array(len); chunks.forEach((a, i) => bin.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), views[i].byteOffset));
  const mn = [0, 1, 2].map(a => { let m = Infinity; for (let i = a; i < pos.length; i += 3) m = Math.min(m, pos[i]); return m; }), mx = [0, 1, 2].map(a => { let m = -Infinity; for (let i = a; i < pos.length; i += 3) m = Math.max(m, pos[i]); return m; });
  nodes.push({ name: "Body", mesh: 0, skin: 0 }, Object.assign({ name: "Armature", children: [0, nodes.length] }, o.cm ? { scale: [s, s, s] } : {}));
  const json = { asset: { version: "2.0", generator: "MeshBarber test" }, scene: 0, scenes: [{ nodes: [nodes.length - 1] }], nodes, skins: [{ joints: b.list.map((_, i) => i), inverseBindMatrices: 4 }],
    materials: [{ name: "Body_MAT", pbrMetallicRoughness: { baseColorFactor: [0.75, 0.6, 0.5, 1], metallicFactor: 0 }, doubleSided: true }], meshes: [{ name: "Body", primitives: [{ attributes: { POSITION: 0, JOINTS_0: 1, WEIGHTS_0: 2 }, indices: 3, material: 0 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: n, type: "VEC3", min: mn, max: mx }, { bufferView: 1, componentType: 5123, count: n, type: "VEC4" }, { bufferView: 2, componentType: 5126, count: n, type: "VEC4" }, { bufferView: 3, componentType: 5125, count: idx.length, type: "SCALAR" }, { bufferView: 4, componentType: 5126, count: b.list.length, type: "MAT4" }],
    bufferViews: views, buffers: [{ byteLength: len }] };
  const truth = new Float64Array(b.n * 3); for (let i = 0; i < b.n; i++) { truth[i * 3] = W[i * 3 + 2]; truth[i * 3 + 1] = W[i * 3]; truth[i * 3 + 2] = W[i * 3 + 1]; } // the hair's frame
  return { bytes: G.build(json, bin), truth, points: n };
}
module.exports = { character };
