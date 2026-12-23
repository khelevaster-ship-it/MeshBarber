// Head checks (node): find MakeHuman's head on a figure, read it in the hair's frame (x front, y left, z up, metres),
// the four hairline steps, and every refusal with its repair as the message.   node test/head_checks.js
"use strict";
const fs = require("fs"), path = require("path");
const H = require("../head_core.js"), F = require("./fixtures.js"), { check, done } = require("./check.js");
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "skeleton_rules.json"), "utf8"));
const BREAKS = {
  nofamily: "other skeleton families not named", frontz: "the front taken as the file's +z, not read from the head",
  anybody: "any mesh taken as the body, MakeHuman's points unchecked",
  finerbody: "a body with more points than MakeHuman's turned away (what MeshTailor saves since it makes the thumbs finer)",
  hiddenbody: "the first mesh on the body's points taken as the body, though it is the skin hidden under the clothes",
};
module.exports = { BREAKS };
if (require.main !== module) return;
const read = bytes => H.readFigure(bytes, rules);

// the two real figures
const tobb = read(F.read(F.TOBB)), boy = read(F.read(F.BOY));
for (const [who, r, lo, hi] of [["man (Tobb)", tobb, 0.2, 0.25], ["child", boy, 0.17, 0.22]]) {
  check(who + ": MakeHuman's head is found on the game skeleton", r.ok && r.all && r.say[0].startsWith("The game skeleton (121 bones), and MakeHuman's head"), r.title + ": " + (r.say || [r.repair])[0]);
  check(who + ": the head is a head's size (" + lo * 100 + " to " + hi * 100 + " cm chin to crown)", r.ok && r.head.height > lo && r.head.height < hi, r.ok && (r.head.height * 100).toFixed(1) + " cm");
  check(who + ": the hair's frame: the brow in front of the nape, the crown on top, the left ear on +y", r.ok && r.head.brow[0] > r.head.nape[0] + 0.1 && r.head.crown[2] > r.head.brow[2] &&
    (() => { const V = r.head.V, L = H.LM.ear_l, R = H.LM.ear_r, m = (I) => I.reduce((s, i) => s + V[i * 3 + 1], 0) / I.length; return m(L) > 0.05 && m(R) < -0.05; })());
  const st = r.ok && r.head.steps, nested = st && H.STEPS.every((s, i) => i === 0 || st[s].points.every(p => st[H.STEPS[i - 1]].points.includes(p)));
  check(who + ": four hairline steps, each inside the one before, each smaller", nested && H.STEPS.every((s, i) => i === 0 || st[s].area < st[H.STEPS[i - 1]].area), st && H.STEPS.map(s => (st[s].area * 1e4).toFixed(0) + " cm2").join(", "));
}
check("the child's head is smaller than the man's", tobb.ok && boy.ok && boy.head.height < tobb.head.height - 0.01);
{ // the head read from Tobb's file is the offline maker's test head H01, point for point (the frame and units are right)
  const off = F.offlineHead(); let d = 0; for (let i = 0; i < off.length; i++) d = Math.max(d, Math.abs(off[i] - tobb.head.V[i]));
  check("Tobb's head, read from his file, is the offline hair maker's test head H01 (every point within 0.01 mm)", d < 1e-5, (d * 1000).toFixed(4) + " mm");
}
{ // turned a quarter (facing +x): the hair's frame turns with it, so the head reads the same
  const r = read(F.broken.turned(F.TOBB)); let d = 0; if (r.ok) for (let i = 0; i < r.head.V.length; i++) d = Math.max(d, Math.abs(r.head.V[i] - tobb.head.V[i]));
  check("a figure turned to face another way reads the same head (the front is read from the head)", r.ok && d < 1e-4, r.ok ? (d * 1000).toFixed(3) + " mm" : r.title);
}
{ // a file in centimetres reads in metres, and says so
  const r = read(F.broken.scaled(F.TOBB)); let d = 0; if (r.ok) for (let i = 0; i < r.head.V.length; i++) d = Math.max(d, Math.abs(r.head.V[i] - tobb.head.V[i]));
  check("a file in centimetres is read in metres and the units noted", r.ok && r.head.units === 0.01 && d < 1e-4 && r.say.some(s => /centimetres/.test(s)), r.ok ? r.say.join(" | ") : r.title);
}
{ // a figure as MeshTailor saves one now: a finer thumb base (points after the old ones), the skin under the clothes in its
  // own mesh, a tunic with more points than the body, the skeleton of record's extra bones. The head must read the same
  const near = r => { let d = 0; for (let i = 0; i < 13380 * 3; i++) d = Math.max(d, Math.abs(r.head.V[i] - tobb.head.V[i])); return d; };
  for (const [what, o] of [["", {}], [", the hidden skin first in the file", { hiddenFirst: true }], [", in clothes with more points than the body", { bigCloth: true }]]) {
    const r = read(F.asSavedNow(F.TOBB, o)), d = r.ok ? near(r) : 1, big = r.g && Math.max(...r.meshes ? r.meshes.map(m => m.n) : [0]);
    check("a figure as MeshTailor saves one now" + what + ": the same head, and as much scalp to put hair on", r.ok && r.body.n > 13380 && r.head.V.length === 13380 * 3 && d < 1e-9 && r.head.F.every(i => i < 13380) && !/under_clothes/.test(r.body.name) && H.STEPS.every(s => Math.abs(r.head.steps[s].area - tobb.head.steps[s].area) < 1e-9) && (!o.bigCloth || big > r.body.n),
      r.ok ? r.body.name + ", " + r.body.n + " points; largest mesh " + big + "; full scalp " + (r.head.steps.full.area * 1e4).toFixed(0) + " cm2" : r.title + ": " + r.repair);
  }
  const s = read(F.withHairSlots(F.TOBB)); check("a skeleton with more bones after the game skeleton's 121 is still named the game skeleton, with its count", s.ok && s.all && s.say[0].startsWith("The game skeleton (139 bones)"), s.ok ? s.say[0] : s.title);
}
// refusals, each with its repair
let r = read(F.broken.mixamo(F.BOY));
check("a Mixamo skeleton with bones missing is refused and named, with the repair", !r.ok && /^This is a Mixamo skeleton/.test(r.title) && /whole skeleton/.test(r.repair), r.title);
r = read(F.broken.nohead(F.BOY));
check("a skeleton without the head bones is refused, naming them", !r.ok && /head, neck_01/.test(r.repair), r.repair);
r = read(F.broken.uneven(F.BOY));
check("a head bone scaled unevenly is refused", !r.ok && /stretched unevenly/.test(r.title), r.title);
r = read(F.broken.shuffled(F.BOY));
check("a body of 13,380 points not in MakeHuman's order is refused (its named points are not where a head has them)", !r.ok && /not in MakeHuman's order/.test(r.repair), r.title + ": " + r.repair);
r = read(F.broken.nobody(F.TOBB));
check("a file whose body was left out is refused, with Export includes the body", !r.ok && /not on MakeHuman's points/.test(r.title) && /Export includes the body/.test(r.repair), r.repair);
r = read(F.broken.scalpneck(F.BOY));
check("a scalp that follows the neck, not the head bone, is refused", !r.ok && /does not follow the head bone/.test(r.title), r.title);
r = read(F.broken.noskin(F.BOY));
check("a file with no bones is refused (Export with the body's bones)", !r.ok && /Export with the body's bones/.test(r.repair), r.title);
r = read(F.broken.draco(F.BOY));
check("a packed (Draco) file is refused with the export to use", !r.ok && /packed/.test(r.repair), r.repair);
r = read(F.broken.notglb());
check("a file that is not a .glb is refused", !r.ok && /not a \.glb/.test(r.repair), r.repair);
{ // the page's copy of the landmarks is the landmarks file
  const w = {}; new Function("window", fs.readFileSync(path.join(__dirname, "..", "head", "landmarks.js"), "utf8"))(w);
  check("the page's landmarks (head/landmarks.js) are head/head_landmarks.json", JSON.stringify(w.MeshBarberLandmarks) === JSON.stringify(H.LM));
}
{ const t = Date.now(); read(F.read(F.TOBB)); const ms = Date.now() - t; check("reading Tobb's 7.5 MB file takes under 2 s", ms < 2000, ms + " ms"); }
done();
