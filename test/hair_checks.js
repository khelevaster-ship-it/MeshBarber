// Hair checks (node): the four built-in styles, made in the browser's code on their test heads, are the approved hair
// the offline maker made, checked by the same fingerprint the approved hair is recorded by (every mesh's points,
// normals, colours, uv and triangles). The fit steps, the pieces, the triangle budget and the time are checked too.
//   node test/hair_checks.js
"use strict";
const fs = require("fs"), path = require("path");
const M = require("../hair/maker.js"), CA = require("../hair/cards.js"), { check, done } = require("./check.js");
const BREAKS = {
  // the fit rules (measure, adjust, rebuild from the same seed)
  nofit: "no fitting: the first build kept whatever it measures", nolowfit: "the top's cover not measured (no low band)",
  nobudgetfit: "the triangle budget not fitted", nofanfit: "the back fill not measured (no fan)",
  norules: "the maker's rules for each kind of style left out", "norule:thin_locks": "the thinning-hair-with-locks rule left out",
  // the scalp layer and the top
  pinhole: "the crown's pin-hole not closed", nov: "the centre V at the brow left out", facets: "the solid top's normals not smoothed (facets)",
  noring: "the hairline ring of short cards left out", partgap: "the part between two buns left open", capfloat: "top cards not laid on the solid top",
  strands: "the strand picture without its clumps", solid: "the strand picture fully opaque",
  // locks, buns, tails, braids
  nofan: "the hair below the jaw not fanned off the neck", nocross: "side locks without their cross cards", nocore: "the solid core behind the curtain left out",
  cardnormals: "lock cards lit flat, not by the head's shape", flatfront: "front locks as flat cards, not solid tubes", fillshoulder: "the measure of the back fill takes in the shoulders",
  bunbead: "the bun without its crossed cards", bunrim: "the bun's cards not hugged to its core", tailclip: "the tail's top clipping the bun",
  tailcord: "the tail as one cord, not clumps", flatbraid: "braids as flat cards", blocktip: "braid ends cut off square",
  // the beard
  nobeardshell: "the beard's solid layer left out", nobeardtop: "the beard's lying face cards left out", beardroots: "beard cards' roots not widened",
  beardburied: "beard cards not pushed out of the skin", beardnormals: "beard cards' facing not set", nomoustop: "the moustache cards left out",
  nolipband: "the lip band left out", nomousreach: "the moustache's middle card not brought to the lip", nomousfit: "the moustache's middle gap not measured",
  lipstrip: "the strip under the lip not tapered", mousgap: "the moustache's middle part too wide", nomoustache: "the moustache cut from the beard's line",
  nosideburn: "the sideburn left out of the beard's line", nobeardcore: "the beard's core tube left out", beardinside: "beard cards laid inside the beard layer",
  // seeds and groups
  sharedseed: "every area drawing from one seed", unseeded: "the maker seeded from the clock (not the same hair twice)", nogroups: "every piece in the crown's group",
};
module.exports = { BREAKS };
if (require.main !== module) return;

const D = path.join(__dirname, "data"), A = JSON.parse(fs.readFileSync(path.join(D, "hair", "approved.json"), "utf8"));
const LM = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "head", "head_landmarks.json"), "utf8"));
const head = h => { const b = fs.readFileSync(h === "H01" ? path.join(D, "h01_offline_head.f32") : path.join(D, "hair", h.toLowerCase() + ".f32")); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
// one mesh's points, normals and triangles, from a .glb
function meshArrays(glb, name) {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), jl = dv.getUint32(12, true), js = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jl))), bin = glb.subarray(20 + jl + 8);
  const m = js.meshes.find(x => x.name === name); if (!m) return null; const pr = m.primitives[0];
  const get = (ai, T) => { const a = js.accessors[ai], bv = js.bufferViews[a.bufferView], s = (bv.byteOffset || 0) + (a.byteOffset || 0); return new T(bin.slice(s, s + bv.byteLength).buffer); };
  return { P: get(pr.attributes.POSITION, Float32Array), N: get(pr.attributes.NORMAL, Float32Array), I: get(pr.indices, Uint32Array) };
}
const BEARD = JSON.parse(fs.readFileSync(path.join(D, "hair", "beard_cards.json"), "utf8"));
const b64 = (s, T) => { const b = Buffer.from(s, "base64"); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
// the beard cards against the offline maker's: how far the points moved, how many, how many normals turned (by more
// than 10 degrees) and how many triangles differ
function beardDiff(glb, key) {
  const r = BEARD[key], P0 = b64(r.P, Float32Array), N0 = b64(r.N, Float32Array), I0 = b64(r.I, Uint32Array), m = meshArrays(glb, "hair_cards_beard");
  if (!m || m.P.length !== P0.length || m.I.length !== I0.length) return { same: false, say: m ? m.P.length / 3 + " points vs " + P0.length / 3 : "no beard cards" };
  let far = 0, moved = 0, turned = 0, tris = 0;
  for (let i = 0; i < P0.length; i += 3) {
    const e = Math.hypot(m.P[i] - P0[i], m.P[i + 1] - P0[i + 1], m.P[i + 2] - P0[i + 2]); if (e > 1e-6) moved++; far = Math.max(far, e);
    if (m.N[i] * N0[i] + m.N[i + 1] * N0[i + 1] + m.N[i + 2] * N0[i + 2] < Math.cos(10 * Math.PI / 180)) turned++;
  }
  let flipped = 0;
  for (let t = 0; t < I0.length; t += 3) if (m.I[t] !== I0[t] || m.I[t + 1] !== I0[t + 1] || m.I[t + 2] !== I0[t + 2]) {
    const a = [m.I[t], m.I[t + 1], m.I[t + 2]].sort().join(), b = [I0[t], I0[t + 1], I0[t + 2]].sort().join(); if (a === b) flipped++; else tris++; }
  return { same: true, far, moved, turned, tris, flipped, say: (far * 1000).toFixed(2) + " mm at most, " + moved + " points moved, " + turned + " normals turned, " + flipped + " triangles facing the other way, " + tris + " other triangles" };
}
const prints = {};
// the bearded style: one beard card's root sits on the face's middle line, where two skin points are equally near (a
// tie the offline search broke the other way). Every other mesh is the offline maker's; the beard cards are within
// 1 mm, with at most 12 points moved and 12 normals turned; one card (up to 24 triangles) may face the other way, as its
// facing is decided by a sum that is 0 but for rounding.
function bearded(nm, a, g, clean, key) {
  const others = Object.keys(a.parts_clean).filter(k => k !== "hair_cards_beard"), same = others.filter(k => clean.parts[k] === a.parts_clean[k]);
  check(nm + ": every mesh but the beard cards is the offline maker's", same.length === others.length, same.length + " of " + others.length);
  const d = beardDiff(g, key);
  check(nm + ": the beard cards are the offline maker's within 1 mm (the middle-line tie)", d.same && d.far < 1e-3 && d.moved <= 12 && d.turned <= 12 && d.flipped <= 24 && d.tris === 0, d.say);
}
check("four built-in styles, under plain names", JSON.stringify(M.STYLES.map(s => s.name)) === JSON.stringify(["Long and loose with a front braid", "Two buns and braids", "Top knot and tail", "Thinning with long locks"]) && M.STYLES.every(s => A[s.id]), M.STYLES.map(s => s.name).join("; "));

for (const s of M.STYLES) {
  const a = A[s.id], res = M.make(head(a.head), s, LM), g = M.glb(res), raw = M.fingerprint(g), clean = M.fingerprint(g, true); prints[s.id] = raw.print;
  const nm = '"' + s.name + '" (' + a.head + ")";
  if (s.id === "long_front_braid" || s.id === "buns_braids")
    check(nm + " is the approved offline hair, bit for bit", raw.print === a.print, raw.print + " vs " + a.print);
  else if (s.id === "top_knot_tail") // the bun core's pole and a few flat cards have normals whose 0 is rounding noise (1e-10) either side
    check(nm + " is the approved offline hair, bit for bit apart from rounding noise in normals that are 0", clean.print === a.clean, clean.print + " vs " + a.clean);
  else bearded(nm, a, g, clean, s.id);
  check(nm + ": the fit steps are the offline maker's", JSON.stringify(res.log) === JSON.stringify(a.log) && JSON.stringify(res.fit) === JSON.stringify(a.fit), res.log.join("; ") || "no fitting needed");
  check(nm + ": the same pieces as the offline maker", JSON.stringify(res.counts) === JSON.stringify(a.counts), JSON.stringify(res.counts));
  check(nm + ": within the head's triangle budget (" + CA.HEAD_BUDGET + ")", res.headTris <= CA.HEAD_BUDGET, res.headTris + " triangles");
  check(nm + ": made in under 6 s", res.ms < 6000, (res.ms / 1000).toFixed(1) + " s");
}
// the fit rules the approved styles never needed on their own heads, each on a head where the offline maker used it
for (const [key, a] of Object.entries(A).filter(([k]) => k.includes("@"))) {
  const s = M.styleById(a.style), res = M.make(head(a.head), s, LM), g = M.glb(res), nm = '"' + s.name + '" on head ' + a.head + " (" + a.why + ")";
  check(nm + ": the fit steps are the offline maker's", JSON.stringify(res.log) === JSON.stringify(a.log) && JSON.stringify(res.fit) === JSON.stringify(a.fit), res.log.join("; "));
  bearded(nm, a, g, M.fingerprint(g, true), key);
}
{ // the same recipe and seed give the same hair: made again, the same print
  const s = M.styleById("long_front_braid"), again = M.fingerprint(M.glb(M.make(head(A[s.id].head), s, LM)));
  check("the same style on the same head, made twice, is the same hair", again.print === prints[s.id], again.print);
}
done();
