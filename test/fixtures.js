// Test figures for the checks. Two real ones are kept in test/data (made by MeshTailor on MakeHuman bodies); the broken
// ones are made here by code from them: bones renamed to Mixamo's, the head bones taken out, the head bone scaled
// unevenly, the body's points shuffled out of MakeHuman's order, the body left out, the scalp tied to the neck, the file
// scaled to centimetres, the figure turned to face another way, no skin at all, packed, not a .glb.
"use strict";
const fs = require("fs"), path = require("path");
const G = require("../glb_core.js");
const DATA = path.join(__dirname, "data");
const BOY = path.join(DATA, "boy_dressed.glb"), TOBB = path.join(DATA, "tobb_dressed.glb"), H01 = path.join(DATA, "h01_offline_head.f32");

function read(file) { return new Uint8Array(fs.readFileSync(file)); }
// a .glb back from its description and data (data added at the end; nothing already there moves)
function write(json, bin) {
  const enc = new TextEncoder(); let js = enc.encode(JSON.stringify(json)); const jp = (4 - (js.length % 4)) % 4;
  const bp = (4 - (bin.length % 4)) % 4, total = 12 + 8 + js.length + jp + 8 + bin.length + bp, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, js.length + jp, true); dv.setUint32(16, 0x4e4f534a, true); out.set(js, 20); for (let i = 0; i < jp; i++) out[20 + js.length + i] = 0x20;
  let o = 20 + js.length + jp; dv.setUint32(o, bin.length + bp, true); dv.setUint32(o + 4, 0x004e4942, true); out.set(bin, o + 8);
  return out;
}
function edit(file, fn) {
  const g = G.parse(read(file)), json = JSON.parse(JSON.stringify(g.json)); let bin = Uint8Array.from(g.bin);
  const add = (u8) => { const pad = (4 - (bin.length % 4)) % 4, off = bin.length + pad, nb = new Uint8Array(off + u8.length); nb.set(bin); nb.set(u8, off); bin = nb; json.buffers[0].byteLength = bin.length; return off; };
  fn(json, { g, add });
  return write(json, bin);
}
const jointNode = (json, name) => json.nodes.findIndex(n => n.name === name);

// the body mesh of a MeshTailor file (13,380 points), and a copy of one of its accessors written as new data
function bodyOf(g) { return G.skinnedMeshes(g).find(m => m.n === 13380); }
function replaceAccessor(json, add, prim, attr, typed) {
  const off = add(new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength)), a = json.accessors[prim.attributes ? (attr === "indices" ? prim.indices : prim.attributes[attr]) : prim];
  json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: typed.byteLength });
  const na = Object.assign({}, a, { bufferView: json.bufferViews.length - 1, byteOffset: 0 }); json.accessors.push(na);
  if (attr === "indices") prim.indices = json.accessors.length - 1; else prim.attributes[attr] = json.accessors.length - 1;
}
const broken = {
  mixamo: f => edit(f, json => { const M = { hand_l: "LeftHand", hand_r: "RightHand", pelvis: "Hips", spine_01: "Spine", head: "Head" }; json.skins[0].joints.forEach(j => { const n = json.nodes[j]; n.name = "mixamorig:" + (M[n.name] || n.name); }); }),
  // the head and neck bones renamed out of the game skeleton
  nohead: f => edit(f, json => { json.nodes[jointNode(json, "head")].name = "skull"; json.nodes[jointNode(json, "neck_01")].name = "neck"; }),
  uneven: f => edit(f, json => { const n = json.nodes[jointNode(json, "head")]; if (n.matrix) { for (const k of [8, 9, 10]) n.matrix[k] *= 2; } else n.scale = [1, 1, 2]; }),
  // the body's points shuffled (same count, not MakeHuman's order): positions moved round by a fixed stride
  shuffled: f => edit(f, (json, { g, add }) => {
    const b = bodyOf(g), prim = json.meshes[b.mesh].primitives[b.primitive], P = g.raw(prim.attributes.POSITION), Q = new Float32Array(P.length);
    for (let v = 0; v < b.n; v++) { const u = (v * 7919) % b.n; Q[v * 3] = P[u * 3]; Q[v * 3 + 1] = P[u * 3 + 1]; Q[v * 3 + 2] = P[u * 3 + 2]; }
    replaceAccessor(json, add, prim, "POSITION", Q);
  }),
  // the body left out: only the clothes are skinned
  nobody: f => edit(f, json => { for (const n of json.nodes) if (n.mesh !== undefined && /body/i.test(n.name || "")) { delete n.mesh; delete n.skin; } }),
  // the scalp tied to the neck bone instead of the head
  scalpneck: f => edit(f, (json, { g, add }) => {
    const b = bodyOf(g), prim = json.meshes[b.mesh].primitives[b.primitive], sk = json.skins[b.skin].joints;
    const head = sk.indexOf(jointNode(json, "head")), neck = sk.indexOf(jointNode(json, "neck_01"));
    for (const attr of ["JOINTS_0", "JOINTS_1"]) { if (prim.attributes[attr] === undefined) continue; const J = g.raw(prim.attributes[attr]), K = J.slice(); for (let i = 0; i < K.length; i++) if (K[i] === head) K[i] = neck; replaceAccessor(json, add, prim, attr, K); }
  }),
  // the whole figure under a node scaled by 100 (a file in centimetres)
  scaled: f => edit(f, json => { const sc = json.scenes[json.scene || 0]; json.nodes.push({ name: "cm", scale: [100, 100, 100], children: sc.nodes.slice() }); sc.nodes = [json.nodes.length - 1]; }),
  // the whole figure turned a quarter about its up (it faces +x, as MeshTailor's "Export facing +X" writes it)
  turned: f => edit(f, json => { const sc = json.scenes[json.scene || 0], s = Math.SQRT1_2; json.nodes.push({ name: "turned", rotation: [0, s, 0, s], children: sc.nodes.slice() }); sc.nodes = [json.nodes.length - 1]; }),
  noskin: f => edit(f, json => { delete json.skins; for (const n of json.nodes) delete n.skin; }),
  draco: f => edit(f, json => { json.extensionsUsed = (json.extensionsUsed || []).concat(["KHR_draco_mesh_compression"]); json.extensionsRequired = ["KHR_draco_mesh_compression"]; }),
  notglb: () => new TextEncoder().encode("solid cube\nendsolid cube\n"),
};
// a figure as MeshTailor's body maker writes one now (its PR 39): the shared skeleton's 18 hair slots as bare bones,
// hair_root under the head and each slot chain under it one after another, every one resting where the head bone is,
// no skin weight, but listed in every skin's joints (bind row = the inverse of the head's world) so each keeps its
// skeleton-of-record number
function withHairSlots(file) {
  const { HAIR_SLOTS } = require("../handoff_core.js");
  return edit(file, (json, { g, add }) => {
    const hn = jointNode(json, "head"), hw = G.nodeWorlds(json).world[hn], inv = Float32Array.from(G.invert(hw)), at = new Map();
    for (const nm of HAIR_SLOTS) {
      const par = nm === "hair_root" ? hn : /_01$/.test(nm) ? at.get("hair_root") : json.nodes.length - 1;
      json.nodes.push({ name: nm }); const ni = json.nodes.length - 1; at.set(nm, ni);
      const pn = json.nodes[par]; pn.children = (pn.children || []).concat([ni]);
    }
    for (const s of json.skins) {
      const old = g.accessor(s.inverseBindMatrices), m = new Float32Array(old.length + HAIR_SLOTS.length * 16); m.set(old);
      HAIR_SLOTS.forEach((nm, k) => m.set(inv, old.length + k * 16));
      const off = add(new Uint8Array(m.buffer)); json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: m.byteLength });
      json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5126, count: m.length / 16, type: "MAT4" });
      s.inverseBindMatrices = json.accessors.length - 1; s.joints = s.joints.concat(HAIR_SLOTS.map(nm => at.get(nm)));
    }
  });
}
// a figure as MeshTailor saves one now (its PR 39 and its sleeve plan, stage 3): the skin round each thumb's base made finer
// (each triangle there cut in three at its middle, the new points after the old ones with the mean of their corners'
// weights), and the skin hidden under the clothes in a mesh of its own on the same points, "<body>_under_clothes".
// hiddenFirst: that mesh comes before the body in the file. bigCloth: the tunic too is given more points than the body
function asSavedNow(file, o = {}) {
  return edit(file, (json, { g, add }) => {
    const b = bodyOf(g), prim = json.meshes[b.mesh].primitives[b.primitive], sk = json.skins[b.skin].joints.map(j => json.nodes[j].name);
    const grow = (m, pr, pick) => { // the triangles picked, each cut in three
      const T = m.T, NT = [], from = []; let n = m.n; for (let t = 0; t < T.length; t += 3) { const v = [T[t], T[t + 1], T[t + 2]]; if (!pick(v, t)) { NT.push(...v); continue; } from.push(v); NT.push(v[0], v[1], n, v[1], v[2], n, v[2], v[0], n); n++; }
      for (const k in pr.attributes) { const R = g.raw(pr.attributes[k]), w = R.length / m.n, out = new R.constructor(n * w); out.set(R);
        const whole = /^JOINTS/.test(k); from.forEach((v, i) => { for (let c = 0; c < w; c++) out[(m.n + i) * w + c] = whole ? R[v[0] * w + c] : (R[v[0] * w + c] + R[v[1] * w + c] + R[v[2] * w + c]) / 3; });
        if (/^WEIGHTS/.test(k)) from.forEach((v, i) => { for (let c = 0; c < w; c++) out[(m.n + i) * w + c] = R[v[0] * w + c]; }); // (its first corner's bones and weights)
        replaceAccessor(json, add, pr, k, out); json.accessors[pr.attributes[k]].count = n; }
      return { T: NT, n, added: from.length };
    };
    const lead = v => { let w = -1, j = 0; for (let c = 0; c < b.k; c++) if (b.W[v * b.k + c] > w) { w = b.W[v * b.k + c]; j = b.J[v * b.k + c]; } return sk[j]; }, hand = v => /^(hand|thumb_01)_[lr]$/.test(lead(v));
    const f = grow(b, prim, v => v.every(hand)), under = v => /^(spine|pelvis)/.test(lead(v)), hid = [], vis = [];
    for (let t = 0; t < f.T.length; t += 3) { const v = f.T.slice(t, t + 3); (v.every(i => i < b.n && under(i)) ? hid : vis).push(...v); }
    const tris = a => { const at = Uint32Array.from(a), off = add(new Uint8Array(at.buffer)); json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: at.byteLength }); json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5125, count: at.length, type: "SCALAR" }); return json.accessors.length - 1; };
    prim.indices = tris(vis);
    const node = json.nodes.findIndex(n => n.mesh === b.mesh && n.skin !== undefined), name = (json.nodes[node].name || "body") + "_under_clothes";
    json.meshes.push({ name, primitives: [Object.assign({}, prim, { attributes: Object.assign({}, prim.attributes), indices: tris(hid) })] });
    json.nodes.push({ name, mesh: json.meshes.length - 1, skin: json.nodes[node].skin }); const nu = json.nodes.length - 1, sc = json.scenes[json.scene || 0];
    if (o.hiddenFirst) { json.nodes[nu].mesh = b.mesh; json.nodes[node].mesh = json.meshes.length - 1; [json.nodes[nu].name, json.nodes[node].name] = [json.nodes[node].name, json.nodes[nu].name]; }
    sc.nodes = sc.nodes.concat([nu]);
    if (o.bigCloth) { const c = G.skinnedMeshes(g).find(m => /tunic/i.test(m.name)), cp = json.meshes[c.mesh].primitives[c.primitive], q = grow(c, cp, (v, t) => t < 9000); cp.indices = tris(q.T); }
  });
}
// the offline hair maker's own test head H01 (13,380 points, x front, y left, z up, metres), float32
function offlineHead() { const b = fs.readFileSync(H01); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); }
module.exports = { bodyOf, BOY, TOBB, DATA, read, write, edit, broken, jointNode, offlineHead, withHairSlots, asSavedNow };
