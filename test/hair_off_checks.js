// A figure that comes back with MeshBarber's hair on it (node): the hair comes off and the file is what it was before,
// down to the byte of its data, also when another tool has added a grip and a prop since; the recipe says how to grow
// the same hair again; hair from before the file said how is known by its names.   node test/hair_off_checks.js
"use strict";
const { check, done } = require("./check.js");
const BREAKS = { hairstays: "the old hair not taken off (two heads of hair, one over the other)", offshift: "what another tool added after the hair still pointing past the gap it leaves",
  slotsaway: "the body's hair slots left where the old hair hung", skirtswing: "the clothes' own swing settings, which the hair's took the place of, not put back", oldhair: "hair from before the file said how to take it off not noticed" };
module.exports = { BREAKS };
if (require.main === module) {
  const fs = require("fs"), path = require("path"), HC = require("../head_core.js"), M = require("../hair/maker.js"), EX = require("../hair/export.js"), G = require("../glb_core.js"), F = require("./fixtures.js"), { character } = require("./mixamo_fixture.js");
  const rules = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "skeleton_rules.json"), "utf8")), PNG = EX.pngFile(1, 1, new Uint8Array(require("zlib").deflateSync(Buffer.from([0, 255, 255, 255, 255]))));
  const read = b => HC.readFigure(b, rules), hair = (b, style, who, beard) => { const r = read(b); return EX.figureFile(G.parse(b), r, M.make(r.head.V, style, HC.LM, who, beard, { look: "falling" }, r.head), PNG).bytes; };
  // the same file: its description part by part (the order the parts are written in aside) and its data byte for byte
  const sorted = o => (Array.isArray(o) ? o.map(sorted) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sorted(o[k])])) : o);
  const differs = (a, b) => { if (!a) return "nothing came off"; const x = G.parse(a), y = G.parse(b), ks = [...new Set(Object.keys(x.json).concat(Object.keys(y.json)))].filter(k => JSON.stringify(sorted(x.json[k])) !== JSON.stringify(sorted(y.json[k]))); if (Buffer.compare(Buffer.from(x.bin), Buffer.from(y.bin))) ks.push("data"); return ks.join(", "); };
  const safe = f => { try { return f(); } catch (e) { return "error: " + ((e && e.message) || e); } }, off = b => { const o = EX.hairOff(b); return o && o.bytes; };
  const tobb = F.read(F.TOBB), slots = F.withHairSlots(F.TOBB), swing = { version: 2, chains: [{ name: "skirt", bones: ["sw_skirt_f_01"] }] }, skirted = F.edit(F.TOBB, j => { j.extras = Object.assign({}, j.extras, { swing }); });
  const FIGS = [["a dressed figure", tobb, "back_braid", "man", "long_full"], ["a body that carries the hair slots", slots, "small_braids", "woman"], ["a Mixamo character whose old hair and hat were taken off", character({ open: true }).bytes, "rough_crop", "man", "short_full"]];
  const haired = FIGS.map(([, b, s, w, bd]) => hair(b, s, w, bd));
  FIGS.forEach(([nm, b], i) => { const d = safe(() => differs(off(haired[i]), b)); check(nm + ": the hair comes off and the file is the one it was given to", d === "", d); });
  // MeshGrip's own writer (glb_core.js, the shared file): a prop on the hand, then a clip that closes the fingers
  const grip = b => { const g = G.parse(b), hand = F.jointNode(g.json, "hand_r"), a = G.parse(G.graft(g, G.parse(F.read(F.BOY)), { parent: hand, matrix: G.identity(), name: "grip_prop", points: [{ name: "grip_off", matrix: G.identity() }] }).bytes);
    return G.addClip(a, { name: "grip", keys: ["index_01_r", "thumb_01_r"].map(n => ({ node: F.jointNode(a.json, n), rotation: [0, 0, 0.6, 0.8] })), extras: { hands: ["right"] } }); };
  [0, 1].forEach(i => { const d = safe(() => differs(off(grip(haired[i])), grip(FIGS[i][1]))); check(FIGS[i][0] + " that was given a prop and a grip after its hair: the hair comes off, the prop and the grip stay, and nothing else differs", d === "", d); });
  { const d = safe(() => { const h = G.parse(hair(skirted, "back_braid", "man")).json.extras, b = G.parse(EX.hairOff(hair(skirted, "back_braid", "man")).bytes).json.extras; return h.swing.chains.some(c => /hair/.test(c.bones[0])) && JSON.stringify(b.swing) === JSON.stringify(swing) && !b.meshbarber ? "" : JSON.stringify(b).slice(0, 120); }); check("the clothes' own swing settings are back in the file once the hair is off", d === "", d); }
  { const o = safe(() => M.readStyleFile(EX.hairOff(haired[0]).recipe)); check("the file says how its hair was made, as a style file: the same style, person, beard and changes", o.style === "back_braid" && o.who === "man" && o.beard === "long_full" && o.own.look === "falling", JSON.stringify(o)); }
  // another style on it: one head of hair, not two, and the file no bigger for the hair that went
  { const e = safe(() => { const a = hair(EX.hairOff(haired[1]).bytes, "two_braids", "woman"), b = hair(slots, "two_braids", "woman"); return differs(a, b); }); check("another style grown on it is the same as on the figure that never had any", e === "", e); }
  // a file from before it said how: no undo record
  { const e = safe(() => { const g = G.parse(haired[0]), j = JSON.parse(JSON.stringify(g.json)); delete j.extras.meshbarber.undo; delete j.extras.meshbarber.recipe; const o = EX.hairOff(G.build(j, g.bin)); if (!o) return "not noticed";
      const names = b => G.parse(b).json.nodes.filter(n => n.mesh !== undefined).map(n => n.name).join(), was = names(tobb), again = hair(o.bytes, "rope_locks", "man"), n = G.parse(again).json.nodes, roots = n.filter(x => (x.children || []).some(c => n[c].name === "hair_root")).length;
      return names(o.bytes) !== was ? names(o.bytes) : names(again).split(",").filter(x => /^hair_/.test(x)).length !== names(hair(tobb, "rope_locks", "man")).split(",").filter(x => /^hair_/.test(x)).length ? names(again) : roots !== 1 ? roots + " sets of hair bones" : ""; });
    check("hair from before the file said how to take it off is known by its names, and another style can be grown with bones of its own", e === "", e); }
  check("a figure without hair from here, and a file that is no .glb, are left alone", safe(() => EX.hairOff(tobb) === null && EX.hairOff(character({}).bytes) === null && EX.hairOff(new Uint8Array(40)) === null) === true);
  done();
}
