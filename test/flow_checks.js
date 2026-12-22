// Falling hair (hair/flow.js, the way the page makes hair unless told otherwise), on the cast heads: every built-in style
// on its own head and every beard, looked at the way the owner judges hair. Within the budgets; no bare scalp; nothing in
// the skin, through an ear or standing off beside one; what hangs hangs; a braid on top of the loose hair with its pointed
// tip hanging; the eyes, the lips and the face clear; beards never rooted on the chest or the back of the neck; the crowd level the same hair.
// Every measure is made from the finished hair (test/flow_measure.js).   node test/flow_checks.js
"use strict";
const { check, done } = require("./check.js");
const BREAKS = {
  nofill: "no short hairs laid where the scalp would show",
  flowbudget: "the detail not brought down to the budget (over 12,000 triangles)",
  flowcrowd: "the crowd level not brought down to its budget (over 3,000 and 800)",
  flowskin: "hair not kept off the head (it runs through the skin)",
  flowear: "hair not laid round the ears (it runs through them)",
  flowhang: "hair combed the way it lies on the head all the way down (it never falls)",
  flowunder: "a braid laid on the head, under the loose hair",
  flowtip: "a braid that stops at its tie, with no pointed tip",
  flowfringe: "a fringe cut below the brows (over the eyes)",
  flowface: "loose hair not kept off the face",
  flowlips: "a moustache over the lips",
  flowchest: "a beard's hair rooted on the neck and chest",
  flowspeck: "a beard's dark layer thinned so far that the skin comes through it in specks",
  flownape: "a beard's hair rooted behind the ears, on the back of the neck",
  flowkink: "hairs that double back on themselves kept",
  flowlocks: "neighbouring hairs not drawn together into locks that sway as one",
  flowsame: "other numbers every time (the same style never comes out twice the same)",
};
module.exports = { BREAKS };
if (require.main !== module) return;

const M = require("../hair/maker.js"), FL = require("../hair/flow.js"), GO = require("../hair/glb_out.js"), RIG = require("../hair/rig.js"), CR = require("../hair/crowd.js"), Q = require("./flow_measure.js");
const HEAD = { man: "H01", woman: "H02", girl: "H04", boy: "H04" }, OWN = { look: "falling" }, LM = Q.LM, print = r => M.fingerprint(M.glb(r)).print;
const runs = []; for (const s of M.STYLES) { const who = s.for[0], h = s.id === "thinning_locks" ? "H03" : HEAD[who]; runs.push({ name: s.name, id: s.id, who, h, bd: "none" }); }
for (const [bd, id, h] of [["short_full", "pushed_back", "H01"], ["long_full", "rough_crop", "H01"], ["long_full", "thinning_locks", "H03"], ["mous_chin", "rough_crop", "H01"]]) runs.push({ name: M.beardById(bd).name + " (beard, " + h + ")", id, who: "man", h, bd });
for (const x of runs) { x.r = M.make(Q.read(Q.CAST[x.h]), x.id, LM, x.who, x.bd, OWN); x.s = x.r.H.scale; }
const hair = runs.filter(x => x.bd === "none"), beards = runs.filter(x => x.bd !== "none"), by = id => hair.find(x => x.id === id), list = (a, f) => a.slice(0, 4).map(f).join("; ") + (a.length > 4 ? " and " + (a.length - 4) + " more" : "");
const most = (f, xs) => Math.max(...xs.map(f)), mm = x => (x * 1000).toFixed(1) + " mm";

// 1. the budgets
let bad = runs.filter(x => x.r.headTris > 12000 || x.r.beardTris > 6000);
check("every style within 12,000 triangles of hair and every beard within 6,000", !bad.length && runs.every(x => x.r.flow), list(bad, x => x.name + " " + x.r.headTris + "/" + x.r.beardTris) || "most " + most(x => x.r.headTris, runs) + " / " + most(x => x.r.beardTris, runs));
bad = runs.filter(x => x.r.ms > 6000); check("each made in under 6 s", !bad.length, "slowest " + most(x => x.r.ms, runs) + " ms");

// 2. sound geometry: every point a number, every normal full, the strand picture's own strip kept to, nothing flat
let odd = 0; for (const { r } of runs) { const c = r.cards; for (const k of ["V", "N", "T", "C", "uv", "A"]) for (const v of c[k]) if (!isFinite(v)) odd++; for (let i = 0; i < c.N.length; i += 3) if (Math.abs(Math.hypot(c.N[i], c.N[i + 1], c.N[i + 2]) - 1) > 1e-3) odd++; for (const v of c.uv) if (v < 0 || v > 1) odd++; for (let t = 0; t < c.F.length; t += 3) if (Math.floor(c.uv[c.F[t] * 2] * 8) !== Math.floor(c.uv[c.F[t + 1] * 2] * 8)) odd++; }
check("sound: every point a number, every normal full, every card on one strip of the strand picture", odd === 0, odd + " off");

// 3. no bare scalp. A short cut lets the dark layer under it show between its tufts, a parting shows its line: for those only
// how wide a bare place is counts
for (const x of hair) x.b = Q.bare(x.r, 5000);
const parted = x => ["buns_braids", "two_braids", "small_braids", "rope_locks"].includes(x.id), lim = x => (x.id === "rough_crop" ? [0.27, 0.0135] : parted(x) ? [0.12, 0.0135] : [0.04, 0.0105]);
bad = hair.filter(x => x.b.share > lim(x)[0] || x.b.wide > lim(x)[1]);
check("no bare scalp: strands over 96% of it or more (88% with a parting or rope locks) and no bare place more than about 1 cm across from its nearest strand", !bad.length, list(bad, x => x.name + " " + (100 * x.b.share).toFixed(1) + "% " + mm(x.b.wide) + " at " + x.b.at) || hair.map(x => (100 * x.b.share).toFixed(0) + "%/" + (x.b.wide * 1000).toFixed(0)).join(" "));

// 4. the skin and the ears
for (const x of runs) x.t = Q.through(x.r);
bad = runs.filter(x => x.t.skin); check("no hair in the skin (no strand more than 2 mm inside it)", !bad.length, list(bad, x => x.name + " " + x.t.skin + " strands") || "deepest " + mm(-Math.min(...runs.map(x => x.t.deepest))));
bad = runs.filter(x => x.t.ear); check("no hair through an ear", !bad.length, list(bad, x => x.name + " " + x.t.ear + " strands"));

// 5. what hangs hangs
for (const x of runs) x.g = Q.gravity(x.r);
bad = runs.filter(x => x.g.air); check("nothing defies gravity: hair off the body never rises, a braid or tail never runs more sideways than down", !bad.length, list(bad, x => x.name + " " + JSON.stringify(x.g.kinds)));
bad = runs.filter(x => x.g.off > 0.028); check("nothing stands off beside an ear (within 28 mm of the ear's own edge)", !bad.length, list(bad, x => x.name + " " + mm(x.g.off)) || "most " + mm(most(x => x.g.off, runs)));

// 6. braids
const br = hair.flatMap(x => Q.braids(x.r).map(b => Object.assign({ name: x.name }, b)));
bad = br.filter(b => b.over > 0.1); check("a braid lies on top of the loose hair (under a tenth of its run with hair over it)", br.length >= 14 && !bad.length, list(bad, b => b.name + " " + (100 * b.over).toFixed(0) + "%") || br.length + " braids, most " + (100 * most(b => b.over, br)).toFixed(0) + "%");
bad = br.filter(b => b.reach < 0.02 || b.down > 41); check("every braid ends in its pointed tip, 2 cm or more below its tie and hanging (within 41 degrees of straight down)", !bad.length, list(bad, b => b.name + " " + mm(b.reach) + " " + b.down.toFixed(0) + " deg") || "shortest " + mm(Math.min(...br.map(b => b.reach))) + ", most off " + most(b => b.down, br).toFixed(0) + " degrees");

// 7. the face
for (const x of runs) x.f = Q.face(x.r);
bad = runs.filter(x => x.f.eyes); check("no hair in front of an eye", !bad.length, list(bad, x => x.name + " " + x.f.eyes));
bad = runs.filter(x => x.f.fringe < 0); check("a fringe stops above the brows", !bad.length && by("short_mop").f.fringe < 0.02, list(bad, x => x.name + " " + mm(x.f.fringe)) || "the short mop's " + mm(by("short_mop").f.fringe) + " above");
bad = hair.filter(x => x.f.cheek > 0.05); bad = bad.concat(hair.filter(x => x.id === "thinning_locks" && x.f.cheek > 0.023)); check("loose hair keeps off the face: between the eyes and the chin never more than 5 cm in front of the ears, a balding man's side locks 2.3 cm", !bad.length, list(bad, x => x.name + " " + mm(x.f.cheek)) || "most " + mm(most(x => x.f.cheek, hair)));
bad = beards.filter(x => x.f.lips); check("no beard hair across the lips", !bad.length, list(bad, x => x.name + " " + x.f.lips));
bad = beards.filter(x => (x.m = Q.corners(x.r)) > 0.003); check("no bare skin in a beard beside the corners of the mouth", !bad.length, list(bad, x => x.name + " " + (100 * x.m).toFixed(1) + "% bare") || "most bare " + (100 * most(x => x.m, beards)).toFixed(1) + "%");
for (const x of beards) x.k = Q.specks(x.r);
bad = beards.filter(x => !(x.k < 0.02)); check("no specks of skin through a beard: its dark layer lies over the skin all across (over 98% of it or more)", !bad.length, list(bad, x => x.name + " " + (100 * x.k).toFixed(1) + "% through") || "most through " + (100 * most(x => x.k, beards)).toFixed(1) + "%");
bad = beards.filter(x => x.f.chest); check("no beard hair rooted on the neck's front or the chest", !bad.length, list(bad, x => x.name + " " + x.f.chest));
bad = beards.filter(x => x.f.nape); check("no beard hair rooted behind the ears or on the back of the neck", !bad.length, list(bad, x => x.name + " " + x.f.nape));
bad = runs.filter(x => x.f.bend > 0.01 * x.r.rec.length); check("no hair doubles back on itself (turns over 70 degrees within 2 cm: under 1 in 100)", !bad.length, list(bad, x => x.name + " " + x.f.bend + " of " + x.r.rec.length) || "most " + most(x => x.f.bend, runs));

// 9. the same hair every time
{ const a = by("pushed_back"), b = M.make(Q.read(Q.CAST[a.h]), a.id, LM, a.who, "none", OWN); check("the same head, style and changes give the same hair, byte for byte", print(a.r) === print(b)); }

// 9b. the approved look, pinned: any change to it must be meant (a new look goes to the owner first; then
// MESHBARBER_PIN=1 node test/flow_checks.js writes the new pins). Looked at in the plain run and under the breaks that only the
// eye would see otherwise, so every other break is caught by its own check
{ const B = process.env.MESHBARBER_BREAK || "", file = require("path").join(__dirname, "data", "hair", "approved_falling.json"), fs = require("fs");
  if (!B || B === "flowlocks") {
    const now = Object.fromEntries(runs.map(x => [x.id + " " + x.h + " " + x.bd, print(x.r)])); if (process.env.MESHBARBER_PIN && !B) fs.writeFileSync(file, JSON.stringify(now, null, 1) + "\n");
    const was = JSON.parse(fs.readFileSync(file, "utf8")), off = Object.keys(now).filter(k => now[k] !== was[k]); check("every style and beard is the approved hair, exactly (its pinned fingerprint)", !off.length && Object.keys(was).length === runs.length, off.slice(0, 4).join("; "));
  } }

// 10. the crowd level: the same strands, fewer and wider, on the same bones
const tri = (ps, beard) => ps.filter(p => /beard/.test(p[0]) === beard).reduce((a, p) => a + p[2].length / 3, 0), reach = (ps, beard) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of ps) if (/beard/.test(p[0]) === beard) for (let i = 0; i < p[1].length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[1][i + k]); hi[k] = Math.max(hi[k], p[1][i + k]); } return [...lo, ...hi]; };
let dull = 0, cut = 0, sums = 0, slow = 0; const over = [], lost = [];
for (const x of runs) {
  const parts = GO.hairParts(x.r.H, x.r).filter(p => p[3]), R = RIG.rig(x.r, parts), t = Date.now(), c = CR.level(x.r, parts, R); slow = Math.max(slow, Date.now() - t); x.c = [tri(c.parts, false), tri(c.parts, true)]; if (x.c[0] > 3000 || x.c[1] > 800) over.push(x);
  for (const [, V, , e] of c.parts) { if (e.uv) cut++; for (let i = 0; i < V.length; i += 3) if (Math.abs(Math.hypot(e.N[i], e.N[i + 1], e.N[i + 2]) - 1) > 1e-3) dull++; }
  for (const w of c.weights) for (let i = 0; i < w.W.length; i += 4) if (Math.abs(w.W[i] + w.W[i + 1] + w.W[i + 2] + w.W[i + 3] - 1) > 1e-4 || Math.max(w.J[i], w.J[i + 1], w.J[i + 2], w.J[i + 3]) > R.bones.length) sums++;
  for (const beard of x.bd === "none" ? [false] : [false, true]) { const a = reach(parts, beard), b = reach(c.parts, beard), d = Math.max(...a.map((v, k) => Math.abs(v - b[k]))) / x.s; if (d > 0.03) lost.push(x.name + (beard ? " beard " : " ") + mm(d)); }
}
check("the crowd level within 3,000 triangles of hair and 800 of beard, made in under 2 s", !over.length && slow < 2000, list(over, x => x.name + " " + x.c.join("/")) || "most " + most(x => x.c[0], runs) + " / " + most(x => x.c[1], runs) + ", slowest " + slow + " ms");
check("the crowd level: no cut-outs, every normal full, every point's weights adding to 1 on the cast hair's own bones", !cut && !dull && !sums, cut + ", " + dull + ", " + sums);
check("the crowd level reaches as far as the cast hair every way (within 3 cm: the end of a long fall or beard too)", !lost.length, lost.slice(0, 4).join("; "));
done();
