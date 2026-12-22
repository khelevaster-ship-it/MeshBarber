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
  norules: "the maker's rules for each kind of style left out", "norule:swept_top": "the pushed-back hair rule left out (a bare patch above the ear)", "norule:thin_locks": "the thinning-hair-with-locks rule left out",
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
  braidunder: "the braid left under the loose hair (no part)", tipheld: "the side braid's pointed tip held off, as before its approval", tipunder: "the braid's tie and tip left under the loose hair",
  // who: the owner's rules (4 Dec)
  anystyle: "any style offered to anyone (a man given a girl's style)", beardanyone: "a beard grown on a woman or a child", bothsexes: "a man's style also offered to women",
  // the library (stage 4)
  nofringe: "the mop's fringe left out", fringelow: "the fringe let down past the brows", braidnogather: "the top not combed into the two braids", lockfront: "the pushed-back locks rooted at the face too",
  noropes: "the locks' ropes left out", ropefront: "rope roots let in at the face (they hang over it)", braidoverear: "a raised braid left to fall over the ear, swung out off the head", backbraidside: "the back braid hung off to one side",
  thinsix: "thin braids built with six sides", braidglued: "braids made as ropes laid on the hair (no wider join, no hair pulled in)", notiefit: "the braid tie points not fitted to the budget", lockssplit: "locks offered to men only", shortlong: "the short beard made at the long beard's length", chinwide: "the moustache and chin grown over the cheeks and sideburns", beardstiff: "beards made the old way (flat neckline, big core, even ends, no wisps)", flatneck: "the beard's neckline cut flat", shortcore: "the beard core not kept 40 mm inside the locks (the short beard gets one)", nowisps: "the beard's edge wisps left out",
  braidlow: "the small braids started low, stuck on below the hair", nogravity: "braid tips left pointing the way the braid's last stretch ran (sideways in the air)", earclip: "hair let run through the ear", ropeheavy: "rope locks built as heavy as braids (too few fit)",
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
const CAST = M.STYLES.filter(s => !s.library), LIBS = M.STYLES.filter(s => s.library);
check("four approved cast styles, under plain names", JSON.stringify(CAST.map(s => s.name)) === JSON.stringify(["Long and loose with a side braid", "Two buns and braids", "Top knot and tail", "Thinning with long locks"]) && CAST.every(s => A[s.id]), CAST.map(s => s.name).join("; "));

// rules added after the approval, held off when a style is compared with its approved version (each has its own check)
const NEWER = { braid_over: 0 };
const asApproved = s => Object.assign({}, s, { held: Object.assign({}, s.held, s.approved_as, NEWER) });
for (const s0 of CAST) {
  const s = asApproved(s0), a = A[s.id], res = M.make(head(a.head), s, LM, s.for[0]), g = M.glb(res), raw = M.fingerprint(g), clean = M.fingerprint(g, true); prints[s.id] = raw.print;
  const nm = '"' + s.name + '" (' + a.head + ")";
  if (s.id === "long_side_braid" || s.id === "buns_braids")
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
  const s = asApproved(M.styleById(a.style)), res = M.make(head(a.head), s, LM, "man"), g = M.glb(res), nm = '"' + s.name + '" on head ' + a.head + " (" + a.why + ")";
  // stage 4 (17 Dec): the fit reaches the offline maker's settings in fewer tries (two cap steps at once when far over;
  // no tube try on a style whose tubes the tube setting does not shape); the hair itself is checked bit for bit below
  const extra = Object.keys(a.fit).filter(k => !(k in res.fit)), same = Object.keys(res.fit).every(k => JSON.stringify(res.fit[k]) === JSON.stringify(a.fit[k]));
  check(nm + ": the fit ends at the offline maker's settings, in no more tries", same && extra.every(k => k === "tube_n") && res.log.length <= a.log.length, res.log.length + " tries (offline " + a.log.length + "); " + res.log.join("; "));
  bearded(nm, a, g, M.fingerprint(g, true), key);
}
{ // the braid lies on top of the loose hair all the way down (the owner, 4 Dec): every lock passing over it is parted round it
  const s = M.styleById("long_side_braid"), res = M.make(head("H02"), s, LM, "woman"), H = res.H, sc = H.scale, R = CA.BRAID_R * sc;
  const across = (rec, ext) => { // lock points lying in the braid's lane (over it or inside it), along its length (and on past its end by ext)
    let Mp = rec.find(r => r.kind === "braid_tube" && r.P.length > 6).P; if (ext) Mp = CA.withTip(Mp, ext); const m = Mp.length / 3, NN = H.skinNormals(Mp); let n = 0;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    for (const r of rec) { if (r.kind !== "locks" && r.kind !== "locks_in") continue; for (let i = 0; i < r.P.length / 3; i++) {
      let bi = 0, bd = Infinity; for (let j = 0; j < m; j++) { const d = (r.P[i * 3] - Mp[j * 3]) ** 2 + (r.P[i * 3 + 1] - Mp[j * 3 + 1]) ** 2 + (r.P[i * 3 + 2] - Mp[j * 3 + 2]) ** 2; if (d < bd) { bd = d; bi = j; } }
      const j0 = Math.max(0, bi - 1), j1 = Math.min(m - 1, bi + 1), t = unit([0, 1, 2].map(q => Mp[j1 * 3 + q] - Mp[j0 * 3 + q])), u0 = [0, 1, 2].map(q => NN[bi * 3 + q]), ut = dot(u0, t), u = unit(u0.map((x, q) => x - ut * t[q])), e = unit(cross(t, u)), v = [0, 1, 2].map(q => r.P[i * 3 + q] - Mp[bi * 3 + q]), al = dot(v, t);
      if ((bi === 0 && al < 0) || (bi === m - 1 && al > 0)) continue; if (dot(v, u) > -R && Math.abs(dot(v, e)) < R + r.w[i]) n++; } }
    return n;
  };
  const before = across(res.rec), after = across(CA.braidOver({ H, s: sc }, res.rec)), held = M.fingerprint(M.glb(M.make(head("H02"), Object.assign({}, s, { held: Object.assign({}, s.held, NEWER) }), LM, "woman"))).print, now = M.fingerprint(M.glb(res)).print;
  check('"Long and loose with a side braid": the braid lies on top of the loose hair all the way down (no lock left lying over it)', before > 0 && after === 0 && now !== held, before + " lock points over the braid before the rule, " + after + " after; the built-in uses the rule: " + (now !== held));
  const ext = (res.game.braid_tip + 0.008) * sc, tipBefore = across(res.rec, ext) - before, tipAfter = across(CA.braidOver({ H, s: sc, game: res.game }, res.rec), ext);
  check('"Long and loose with a side braid": the tie and pointed tip at the braid\'s end lie on top too (no lock over them)', tipBefore > 0 && tipAfter === 0, tipBefore + " lock points over the tie and tip without the rule, " + tipAfter + " with it (the braid and tip together)");
  const unparted = M.make(head("H02"), Object.assign({}, s, { held: Object.assign({}, s.held, NEWER) }), LM, "woman");
  check('"Long and loose with a side braid": the part adds no triangles and needs no refitting', res.headTris === unparted.headTris && !res.log.length, res.headTris + " triangles with the part, " + unparted.headTris + " without");
}
{ // every braid ends in the same pointed tip below its tie (the owner 4 Dec: the side braid takes the tip the two-bun braids have)
  const ends = [["long_side_braid", "H02"], ["buns_braids", "H04"]].map(([id, h]) => { const s = M.styleById(id), r = M.make(head(h), s, LM, "woman"); return { id, n: s.recipe.braids.length, tips: r.info ? r.info.tips : null, c: r.counts.braid_tip || 0 }; });
  const ok = ends.every(e => e.c === e.n && e.c > 0), say = ends.map(e => e.id + ": " + e.c + " of " + e.n + " braid ends pointed").join("; ");
  check("every built-in braid ends in the pointed tip, the side braid's like the two-bun braids'", ok && M.STYLES.every(s => !("braid_tip" in s.held)), say);
}
{ // who a style is for: men never get women's styles nor women men's; women and children never get beards
  const forWho = Object.fromEntries(M.WHO.map(w => [w, M.stylesFor(w).map(s => s.id)]));
  check("men and boys are offered only men's styles, women and girls only women's", JSON.stringify(forWho) === JSON.stringify({ man: ["top_knot_tail", "thinning_locks", "rough_crop", "pushed_back", "nape_tail", "back_braid", "rope_locks"], woman: ["long_side_braid", "buns_braids", "two_braids", "low_knot", "small_braids", "rope_locks"], boy: ["top_knot_tail", "short_mop"], girl: ["long_side_braid", "buns_braids"] }), JSON.stringify(forWho));
  const refused = [["top_knot_tail", "girl"], ["long_side_braid", "man"], ["buns_braids", "boy"], ["thinning_locks", "woman"]].map(([id, w]) => { try { M.make(head("H01"), id, LM, w); return id + " grown on a " + w; } catch (e) { return null; } }).filter(Boolean);
  check("the maker refuses a style that is not for the figure (a girl's buns on a man, a man's top knot on a girl)", !refused.length, refused.join("; ") || "all refused");
  let noWho = false; try { M.make(head("H01"), "top_knot_tail", LM); } catch (e) { noWho = /Say who this is/.test(e.message); }
  check("the maker asks who the figure is before growing hair", noWho);
  // a beard asked for on anyone but a man is never grown (the recipe's beard switched off), whatever the style says
  const st = JSON.parse(JSON.stringify(M.styleById("long_side_braid"))); st.recipe.beard.on = true;
  const r = M.make(head("H02"), st, LM, "woman"), beardBits = Object.keys(r.counts).filter(k => /beard|mous|lip_top/.test(k));
  check("women and children never get a beard, even when a style asks for one", !r.beard && !beardBits.length, beardBits.join(", ") || "no beard");
}
{ // every style is for one sex only (the owner's rule, 4 and 16 Dec): never a man's or boy's style also a woman's or girl's,
  // but for locks, the one style shared by men and women (his choice, 16 Dec)
  const mixed = M.STYLES.filter(s => !(s.shared && s.id === "rope_locks") && s.for.some(w => w === "man" || w === "boy") && s.for.some(w => w === "woman" || w === "girl")).map(s => s.name + " (" + s.for.join(", ") + ")");
  check("every style is for one sex only, but locks (for men and women alike)", !mixed.length && M.STYLES.every(s => s.for.length), mixed.join("; ") || M.STYLES.length + " styles, each for one sex but locks");
  const lk = M.styleById("rope_locks");
  check("locks are offered to men and women both", JSON.stringify(lk.for) === JSON.stringify(["man", "woman"]), lk.for.join(", "));
}
// the library (hair plan stage 4): each style grows on its own test head, within the budget, in time, the same twice,
// with the pieces it is made of; the parts it brought get their own checks
const LIB_PIECES = { rough_crop: ["cap"], pushed_back: ["cap", "locks"], nape_tail: ["bun", "tail"], two_braids: ["braid_tube", "braid_tip"], low_knot: ["bun"], short_mop: ["cap", "locks"], back_braid: ["braid_tube", "braid_tip"], small_braids: ["braid_tube", "braid_tip"], rope_locks: ["rope"] };
const lib = {};
for (const s of LIBS) {
  const res = M.make(head(s.head), s, LM, s.for[0]), again = M.make(head(s.head), s, LM, s.for[0]), nm = '"' + s.name + '" (' + s.head + ", " + s.for[0] + ")"; lib[s.id] = res;
  const want = LIB_PIECES[s.id] || [], miss = want.filter(k => !res.counts[k]);
  check(nm + ": grows with the pieces it is made of", want.length && !miss.length, miss.length ? "missing " + miss.join(", ") : JSON.stringify(res.counts));
  check(nm + ": within the head's triangle budget (" + CA.HEAD_BUDGET + ") and made in under 6 s", res.headTris <= CA.HEAD_BUDGET && res.ms < 6000, res.headTris + " triangles, " + (res.ms / 1000).toFixed(1) + " s");
  check(nm + ": the same hair twice", M.fingerprint(M.glb(res)).print === M.fingerprint(M.glb(again)).print);
}
check("the library: every style named in the checks is in it", JSON.stringify(LIBS.map(s => s.id)) === JSON.stringify(Object.keys(LIB_PIECES)), LIBS.map(s => s.id).join(", "));
{ // the fringe (the mop): forward over the hairline, down the forehead, never past the brows
  const r = lib.short_mop, V = r.H.v, br = V[LM.points.brow * 3 + 2], fr = r.rec.filter(x => x.fringe); let mz = Infinity; fr.forEach(x => { for (let i = 2; i < x.P.length; i += 3) mz = Math.min(mz, x.P[i]); });
  check('"Short mop": a fringe down the forehead that stops at the brows', fr.length >= 20 && mz > br - 0.005 * r.H.scale, fr.length + " fringe pieces, lowest " + (fr.length ? ((mz - br) * 1000).toFixed(1) + " mm from the brow" : "none"));
}
{ // two braids with no buns: the top is combed into the braids (a braid's middle is the tube before its first strand; the backs of the top's pieces end near a braid's root)
  const r = lib.two_braids, H = r.H, roots = r.rec.filter((x, i) => x.kind === "braid_tube" && x.P.length > 6 && r.rec[i + 1].kind === "braid_tube").map(x => [x.P[0], x.P[1], x.P[2]]);
  const ds = r.rec.filter(x => x.kind === "cap" && !x.fringe && x.P[0] < H.C[0]).map(x => { const n = x.P.length; return Math.min(...roots.map(q => Math.hypot(x.P[n - 3] - q[0], x.P[n - 2] - q[1], x.P[n - 1] - q[2]))); }).sort((a, b) => a - b), med = ds[ds.length >> 1] * 1000;
  check('"Two braids": the back of the top is combed into the braids', roots.length === 2 && med < 25, "back pieces end " + med.toFixed(1) + " mm from a braid's root (half of them nearer)");
}
{ // pushed back: no loose lock is rooted forward of the ears; the top covers there
  const r = lib.pushed_back, H = r.H, az = r.rec.filter(x => x.kind === "locks" || x.kind === "locks_in").map(x => Math.atan2(Math.abs(x.P[1] - H.C[1]), x.P[0] - H.C[0]) * 180 / Math.PI);
  check('"Shoulder length, pushed back": every lock rooted behind the ears (none at the face)', az.length > 20 && Math.min(...az) >= 95, az.length + " locks, nearest the face at " + Math.min(...az).toFixed(0) + " degrees round from the front");
}
{ // the long back braid hangs straight down the middle of the back (no point of it, tip included, wanders to one side)
  const r = lib.back_braid, H = r.H; let side = 0, n = 0, behind = true;
  r.rec.filter(x => x.kind === "braid_tube" || x.kind === "braid_tip").forEach(x => { for (let i = 0; i < x.P.length; i += 3) { n++; side = Math.max(side, Math.abs(x.P[i + 1] - H.C[1])); if (x.P[i] > H.C[0]) behind = false; } });
  check('"Long back braid": hangs down the middle of the back, not off to one side', n && behind && side < 0.0085 * H.scale, "every point within " + (side * 1000).toFixed(1) + " mm of the middle" + (behind ? ", all behind the head's middle" : ", some in front"));
}
{ // many small braids: eight, each thin (four-sided), all within the budget after the tie fit
  const r = lib.small_braids, ends = r.counts.braid_tip || 0;
  check('"Many small braids": eight braids, each with its pointed tip, within the budget', ends === 8 && r.headTris <= CA.HEAD_BUDGET, ends + " braid ends, " + r.headTris + " triangles; fits: " + r.log.join("; "));
  const sides = r.info.thinSides || [];
  check('"Many small braids": thin braids made four-sided, so all eight fit in the budget', r.headTris <= CA.HEAD_BUDGET && sides.length > 0 && sides.every(k => k === 4), r.headTris + " triangles; thin tubes with " + [...new Set(sides)].join("/") + " sides");
  // the last fit for many braids (ties to 10 rings, then fewer tube points) still works where it is needed: the same
  // eight braids made the old way (their own root patches and ties) only fit with it
  const sb = M.STYLES.find(x => x.id === "small_braids"), heavy = M.make(head(sb.head), Object.assign({}, sb, { held: Object.assign({}, sb.held, { braid_join: 0 }) }), LM, "woman");
  check('"Many small braids" made with root patches and ties: the tie fit brings all eight into the budget', heavy.headTris <= CA.HEAD_BUDGET && heavy.game.tie_n <= 10 && (heavy.counts.braid_tip || 0) === 8, heavy.headTris + " triangles, tie points " + heavy.game.tie_n);
}
{ // braids are part of the hair, not glued on (the owner 16 Dec): each braid grows out from under the top's hair, and the top's
  // own hair is pulled all the way into it (studios root every braid hair on the scalp; real braids take their patch's hair)
  const braided = M.STYLES.filter(s => s.library && (s.recipe.braids || []).some(b => !("bun" in b)));
  const rows = braided.map(s => {
    const r = lib[s.id], mains = r.rec.filter((x, i) => x.kind === "braid_tube" && x.P.length > 6 && r.rec[i + 1].kind === "braid_tube" && (i === 0 || r.rec[i - 1].kind !== "braid_tube"));
    const grows = mains.every(x => { const n = x.w.length, top = Math.max(...Array.from(x.w).slice(0, Math.min(n, 16))), k = Math.min(n - 1, Array.from(x.w).indexOf(top) + 14); return top >= 1.25 * x.w[k]; }); // the join is wider than the braid below it
    const fed = mains.map(x => r.rec.filter(c => c.kind === "cap").filter(c => { const m = c.P.length / 3, e = [c.P[m * 3 - 3], c.P[m * 3 - 2], c.P[m * 3 - 1]]; for (let k = 0; k < Math.min(x.P.length / 3, 16); k++) if (Math.hypot(x.P[k * 3] - e[0], x.P[k * 3 + 1] - e[1], x.P[k * 3 + 2] - e[2]) < 0.006 * r.H.scale) return true; return false; }).length);
    return { s, n: mains.length, grows, fed };
  });
  check("every braided style: where the hair gathers into each braid its footprint is wider than the braid (the owner, 16 Dec), not a rope of one width laid on top", rows.every(x => x.n > 0 && x.grows), rows.map(x => x.s.name + ": " + x.n + " braids, " + (x.grows ? "wider at the join" : "no wider at the join")).join("; "));
  check("every braided style: the top's own hair runs into every braid (3 or more cards end inside each braid's start)", rows.every(x => x.fed.length && Math.min(...x.fed) >= 3), rows.map(x => x.s.name + ": " + x.fed.join("/") + " cards in").join("; "));
}
{ // many small braids: each starts high up in the hair, plaited along the scalp, not stuck on below the hair (the owner 16 Dec)
  const r = lib.small_braids, nape = r.H.v[LM.points.nape * 3 + 2], tops = r.rec.filter((x, i) => x.kind === "braid_tube" && x.P.length > 6 && r.rec[i + 1].kind === "braid_tube").map(x => (x.P[2] - nape) * 1000);
  check('"Many small braids": every braid starts high up in the hair (55 mm or more above the nape)', tops.length === 8 && Math.min(...tops) >= 55, "braid tops " + tops.map(t => t.toFixed(0)).join(", ") + " mm above the nape");
  const V = r.H.v, E = LM.ear_wide_l.concat(LM.ear_wide_r).map(i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]]); let ear = Infinity;
  r.rec.filter(x => x.kind === "braid_tube").forEach(x => { for (let i = 0; i < x.P.length; i += 3) for (const e of E) ear = Math.min(ear, Math.hypot(x.P[i] - e[0], x.P[i + 1] - e[1], x.P[i + 2] - e[2])); });
  let ez = Infinity, eo = 0; LM.ear_l.concat(LM.ear_r).forEach(i => { ez = Math.min(ez, V[i * 3 + 2]); eo = Math.max(eo, Math.abs(V[i * 3 + 1] - r.H.C[1])); }); let wide = 0;
  r.rec.forEach((x, i) => { if (x.kind === "braid_tube" && x.P.length > 6 && r.rec[i + 1].kind === "braid_tube" && r.rec[i - 1].kind !== "braid_tube") for (let k = 0; k < x.P.length / 3; k++) if (x.P[k * 3 + 2] < ez && x.P[k * 3 + 2] > ez - 0.06 * r.H.scale) wide = Math.max(wide, Math.abs(x.P[k * 3 + 1] - r.H.C[1])); });
  check('"Many small braids": below the ear every braid hangs close to the head, never swung out wider than the ear', wide < eo, "braids reach " + (wide * 1000).toFixed(0) + " mm out from the middle below the ear; the ear reaches " + (eo * 1000).toFixed(0) + " mm");
  check('"Many small braids": no braid runs through an ear (each hangs behind it)', ear >= 0.006 * r.H.scale, "nearest braid " + (ear * 1000).toFixed(1) + " mm from the ear");
}
{ // locks: ropes all over, none hanging over the face (front ropes laid back along the scalp first)
  const r = lib.rope_locks, H = r.H, br = r.H.v[LM.points.brow * 3 + 2], ropes = r.rec.filter(x => x.kind === "rope_tube"); let face = 0;
  ropes.forEach(x => { for (let i = 0; i < x.P.length; i += 3) { const ax = x.P[i] - H.C[0], ay = Math.abs(x.P[i + 1] - H.C[1]); if (x.P[i + 2] < br && ax > 0 && ay < 0.5 * ax + 0.02 * H.scale) face++; } });
  check('"Locks": a full head of them (seventy or more), none hanging over the face, within the budget', ropes.length >= 70 && face === 0 && r.headTris <= CA.HEAD_BUDGET, ropes.length + " ropes, " + face + " rope points over the face, " + r.headTris + " triangles");
}
// the ears and gravity, over every style on its own head (the owner 16 Dec: no hair through an ear, no braid defying gravity)
const { earsAndGravity } = require("./measure.js");
{
  const seen = [];
  for (const s of M.STYLES) {
    const r = s.library ? lib[s.id] : M.make(head(A[s.id].head), s, LM, s.for[0]), g = earsAndGravity(r);
    if (g.ear.length) seen.push(s.name + ": " + g.ear.length + " pieces through the ear");
    if (g.air.length) seen.push(s.name + ": " + g.air.length + " pieces sideways or rising in the air");
    const off = ((r.info && r.info.tipDirs) || []).filter(d => -d[2] < Math.cos(41 * Math.PI / 180)).length; if (off) seen.push(s.name + ": " + off + " braid tips pointing sideways");
  }
  check("every style: no hair through an ear; every hanging braid, rope and tail falls, and every braid tip hangs down", !seen.length, seen.join("; ") || M.STYLES.length + " styles checked");
  check("the approved styles take the braid join too (the owner's choice, 16 Dec); it is held off only to check them against their approved prints", M.STYLES.filter(s => !s.library).every(s => !("braid_join" in s.held) && s.approved_as.braid_join === 0));
  check("the approved styles grow their beards the same natural way as every beard (the owner: no special rules, 16 Dec); held off only to check them against their approved prints", M.STYLES.filter(s => !s.library).every(s => !("beard_natural" in s.held) && s.approved_as.beard_natural === 0));
  check("the approved styles take the ear rule too (the owner's choice, 16 Dec); it is held off only to check them against their approved prints", M.STYLES.filter(s => !s.library).every(s => !("ear_clear" in s.held) && s.approved_as.ear_clear === 0));
}
{ // stage 3: the hair plan's three beards, a separate part on any man's style; only men get them
  const ids = M.BEARDS.map(b => b.id), V = head("H01"), C0 = { short_full: null, long_full: null, mous_chin: null };
  const rows = ["rough_crop", "pushed_back", "back_braid"].map(sid => ids.map(bd => { const r = M.make(V, sid, LM, "man", bd); if (sid === "rough_crop") C0[bd] = r; return { sid, bd, ok: r.beard && (r.counts.beard || 0) > 10 && r.headTris <= CA.HEAD_BUDGET && r.ms < 6000, t: r.headTris }; })).flat();
  check("three beards (short full, long full, moustache and chin) each grow on any man's style, within the budget and the time", ids.length === 3 && rows.every(x => x.ok), rows.map(x => x.sid + "+" + x.bd + " " + x.t).join(", "));
  let refused = 0; for (const who of ["woman", "boy", "girl"]) { const st = M.stylesFor(who)[0]; try { M.make(V, st, LM, who, "short_full"); } catch (e) { refused++; } }
  check("a beard picked for a woman, a boy or a girl is refused (only men get beards)", refused === 3, refused + " of 3 refused");
  const sb = C0.short_full, s = sb.H.scale, ch = sb.H.v[LM.points.chin * 3 + 2]; let lo = Infinity; sb.rec.filter(x => x.kind === "beard").forEach(x => { for (let i = 2; i < x.P.length; i += 3) lo = Math.min(lo, x.P[i]); });
  check("the short full beard stays short: nothing more than 35 mm below the chin", (ch - lo) / s < 0.035, ((ch - lo) / s * 1000).toFixed(1) + " mm below the chin");
  const mc = C0.mous_chin, sh = mc.rec.find(x => x.kind === "beard_shell"); let sy = 0; for (let i = 0; i < sh.P.length; i += 3) if (sh.P[i + 2] > ch) sy = Math.max(sy, Math.abs(sh.P[i + 1] - mc.H.C[1]));
  check("the moustache and chin leaves the cheeks and sideburns bare: above the chin it is no wider than 50 mm each side", sy / s < 0.05, (sy / s * 1000).toFixed(1) + " mm each side");
  // natural beards (the owner's go, 16 Dec): a curved neckline, no lump at the chin, uneven ends, soft edges
  const BDm = require(path.join(__dirname, "..", "hair", "beard.js")), lf = C0.long_full, fz = BDm.face(sb.H);
  const midEnds = r => r.rec.filter(x => x.kind === "beard" && Math.abs(x.P[x.P.length - 2] - r.H.C[1]) < 0.02 * s).map(x => x.P[x.P.length - 1]).sort((a, b) => a - b);
  const sbs = sb.rec.find(x => x.kind === "beard_shell"); let zMid = Infinity, zSide = Infinity;
  for (let i = 0; i < sbs.P.length; i += 3) { const x = sbs.P[i], y = Math.abs(sbs.P[i + 1] - sb.H.C[1]), z = sbs.P[i + 2]; if (y < 0.01 * s) zMid = Math.min(zMid, z); if (x > fz.ex + 0.006 * s && x < fz.ex + 0.016 * s) zSide = Math.min(zSide, z); }
  check("natural beards: the neckline curves up from under the chin to the jaw's angle (at the jaw it ends at least 15 mm higher)", (zSide - zMid) / s > 0.015, ((zSide - zMid) / s * 1000).toFixed(1) + " mm higher at the jaw");
  const le = midEnds(lf), core = lf.rec.find(x => x.kind === "beard_core_tube"); let cl = Infinity; if (core) for (let i = 2; i < core.P.length; i += 3) cl = Math.min(cl, core.P[i]);
  const p10 = le[Math.floor(0.1 * (le.length - 1))], hasShortCore = sb.rec.some(x => x.kind === "beard_core_tube");
  check("natural beards: no lump at the chin; one rule for every beard (a core only where it ends 40 mm inside the locks): the short beard has none, the long beard's sits 40 mm or more inside", !hasShortCore && core && (cl - p10) / s > 0.04, (hasShortCore ? "short beard has a core; " : "") + "long core " + ((cl - p10) / s * 1000).toFixed(1) + " mm inside");
  const bot = le.filter(e => e < le[0] + 0.06 * s), bm = bot.reduce((a, c) => a + c, 0) / bot.length, bsd = Math.sqrt(bot.reduce((a, c) => a + (c - bm) ** 2, 0) / bot.length) / s;
  check("natural beards: the long beard's lowest locks end unevenly, not cut straight (spread 9 mm or more)", bsd > 0.009, (bsd * 1000).toFixed(1) + " mm spread over " + bot.length + " locks");
  const wisps = r => r.rec.filter(x => x.kind === "beard_wisp"), wl = w => { let L = 0; for (let i = 3; i < w.P.length; i += 3) L += Math.hypot(w.P[i] - w.P[i - 3], w.P[i + 1] - w.P[i - 2], w.P[i + 2] - w.P[i - 1]); return L / s; };
  const ws = wisps(sb), wlong = ws.filter(w => wl(w) > 0.016).length;
  check("natural beards, built the same way for every beard: short wisps soften each beard's edges (20 or more, none over 16 mm)", ws.length >= 20 && wisps(lf).length >= 20 && wisps(mc).length >= 20 && !wlong, ws.length + " wisps on the short beard, " + wlong + " too long");
}
{ // hair pushed back off the ears: from outside, the top covers the scalp above each ear (inside the hairline)
  const HD = require("../hair/head.js"), st = M.styleById("pushed_back"), r = M.make(head(st.head), st, LM, "man"), H = r.H, hl = r.style.recipe.hairline, V = r.top.V, F = r.top.F;
  const hit = (o, d, a, b, c) => { // the ray from o along d meets the triangle
    const e1 = b.map((x, k) => x - a[k]), e2 = c.map((x, k) => x - a[k]), p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], D = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(D) < 1e-14) return false;
    const t = o.map((x, k) => x - a[k]), u = (t[0] * p[0] + t[1] * p[1] + t[2] * p[2]) / D; if (u < -1e-6 || u > 1 + 1e-6) return false;
    const q = [t[1] * e1[2] - t[2] * e1[1], t[2] * e1[0] - t[0] * e1[2], t[0] * e1[1] - t[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / D; return v >= -1e-6 && u + v <= 1 + 1e-6 && (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / D > 0;
  };
  let bare = 0, n = 0;
  for (const side of [-1, 1]) for (let az = 70; az <= 115; az += 1.5) for (let up = 3.5; up <= 12; up += 1.5) {
    const u = HD.knotDir(az, HD.hairlineThr(az, hl.kind, hl) + up, side); if (H.margin(H.C.map((x, k) => x + u[k]), hl.kind, hl) < 3) continue; n++;
    let on = false; for (let t = 0; t < F.length && !on; t += 3) on = hit([...H.C], u, ...[0, 1, 2].map(k => [V[F[t + k] * 3], V[F[t + k] * 3 + 1], V[F[t + k] * 3 + 2]])); if (!on) bare++;
  }
  check("hair pushed back off the ears leaves no bare patch above them (at least 97% of the scalp there under the top)", n > 200 && bare / n < 0.03, bare + " of " + n + " places bare");
}
{ // the same recipe and seed give the same hair: made again, the same print
  const s = asApproved(M.styleById("long_side_braid")), again = M.fingerprint(M.glb(M.make(head(A[s.id].head), s, LM, "woman")));
  check("the same style on the same head, made twice, is the same hair", again.print === prints[s.id], again.print);
}
done();
