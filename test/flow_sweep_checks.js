// Falling hair on every head (node): the 20 sweep heads of known sex and age (test/sweep_checks.js), each wearing every
// style made for them, and every man each beard; the budgets for the cast and the crowd level, and the owner's rules, on
// every one. Two workers share the builds.   node test/flow_sweep_checks.js
"use strict";
const { check, done } = require("./check.js");
const BREAKS = {
  flowbudget: "the detail not brought down to the budget (over 12,000 triangles)",
  flowcrowd: "the crowd level not brought down to its budget (over 3,000 and 800)",
  flowear: "hair not laid round the ears (it runs through them)",
};
module.exports = { BREAKS };
const WT = require("worker_threads"); if (require.main !== module && WT.isMainThread) return;

const fs = require("fs"), path = require("path"), M = require("../hair/maker.js"), Q = require("./flow_measure.js"), WORKERS = 2;
const LIST = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "sweep", "sweep.json"), "utf8")), jobs = [];
for (const h of LIST) for (const who of h.who) for (const s of M.stylesFor(who)) for (const bd of who === "man" && s.id === "rough_crop" ? ["none", ...M.BEARDS.map(b => b.id)] : ["none"]) jobs.push({ h, who, id: s.id, name: s.name + (bd === "none" ? "" : " + " + M.beardById(bd).name), bd });

if (!WT.isMainThread) {
  const GO = require("../hair/glb_out.js"), RIG = require("../hair/rig.js"), CR = require("../hair/crowd.js"), rows = [];
  jobs.forEach((j, i) => {
    if (i % WORKERS !== WT.workerData) return; const V = Q.read(Q.CAST[String(j.h.from).replace("cast ", "")] || path.join("sweep", j.h.id + ".f32")), r = M.make(V, j.id, Q.LM, j.who, j.bd, { look: "falling" });
    const parts = GO.hairParts(r.H, r).filter(p => p[3]), R = RIG.rig(r, parts), c = CR.level(r, parts, R), tri = b => c.parts.filter(p => /beard/.test(p[0]) === b).reduce((a, p) => a + p[2].length / 3, 0), t = Q.through(r), g = Q.gravity(r), f = Q.face(r), b = Q.braids(r), bare = j.bd === "none" ? Q.bare(r, 2500) : { share: 0, wide: 0 };
    rows.push({ head: j.h.name, who: j.who, id: j.id, name: j.name, bd: j.bd, tris: [r.headTris, r.beardTris, tri(false), tri(true)], bones: R.bones.length, ms: r.ms, skin: t.skin, ear: t.ear, air: g.air, off: g.off, eyes: f.eyes, fringe: f.fringe, lips: f.lips, chest: f.chest, nape: f.nape, over: Math.max(0, ...b.map(x => x.over)), down: Math.max(0, ...b.map(x => x.down)), reach: Math.min(9, ...b.map(x => x.reach)), share: bare.share, wide: bare.wide, specks: j.bd === "none" ? 0 : Q.specks(r), corner: j.bd === "none" ? 0 : Q.corners(r, 0.01) });
  });
  WT.parentPort.postMessage(rows); return;
}
Promise.all(Array.from({ length: WORKERS }, (_, k) => new Promise((res, rej) => { const w = new WT.Worker(__filename, { workerData: k }); w.on("message", res); w.on("error", rej); }))).then(all => {
  const rows = all.flat(), most = f => Math.max(...rows.map(f)), rule = (name, wrong, say, info) => { const b = rows.filter(wrong); check(name, !b.length, b.slice(0, 4).map(r => r.name + " on " + r.head + " " + say(r)).join("; ") + (b.length > 4 ? " and " + (b.length - 4) + " more" : "") || info); }, mm = v => (v * 1000).toFixed(1) + " mm";
  check("every head wears every style made for them, every man every beard", rows.length === jobs.length && rows.length >= 130, rows.length + " made on " + LIST.length + " heads");
  rule("within the budgets on every head: 12,000 triangles of hair and 6,000 of beard", r => r.tris[0] > 12000 || r.tris[1] > 6000, r => r.tris[0] + "/" + r.tris[1], "most " + most(r => r.tris[0]) + " / " + most(r => r.tris[1]));
  rule("the crowd level within its budgets on every head: 3,000 and 800", r => r.tris[2] > 3000 || r.tris[3] > 800, r => r.tris[2] + "/" + r.tris[3], "most " + most(r => r.tris[2]) + " / " + most(r => r.tris[3]));
  rule("each made in under 6 s, on at most 18 hair bones", r => r.ms > 6000 || r.bones > 18, r => r.ms + " ms, " + r.bones + " bones", "slowest " + most(r => r.ms) + " ms, most " + most(r => r.bones) + " bones");
  rule("no hair in the skin", r => r.skin, r => r.skin, "");
  rule("no hair through an ear", r => r.ear, r => r.ear, "");
  rule("nothing defies gravity or stands off beside an ear (within 28 mm of its edge)", r => r.air || r.off > 0.028, r => r.air + ", " + mm(r.off), "most " + mm(most(r => r.off)));
  rule("no hair in front of an eye, every fringe above the brows, no beard across the lips or rooted on the chest or the back of the neck", r => r.eyes || r.fringe < 0 || r.lips || r.chest || r.nape, r => [r.eyes, mm(r.fringe), r.lips, r.chest, r.nape].join(", "), "");
  rule("every braid on top of the loose hair, its pointed tip hanging", r => r.over > 0.1 || r.down > 41 || r.reach < 0.02, r => (100 * r.over).toFixed(0) + "% " + r.down.toFixed(0) + " deg", "");
  rule("no bare scalp (no bare place more than about 14 mm from its nearest strand; over 95% of it covered, 88% with a parting or rope locks, a short cut's tufts 73%)", r => r.wide > 0.0145 || r.share > (r.id === "rough_crop" ? 0.27 : ["buns_braids", "two_braids", "small_braids", "rope_locks"].includes(r.id) ? 0.12 : 0.05), r => (100 * r.share).toFixed(0) + "% " + mm(r.wide), "widest " + mm(most(r => r.wide)));
  rule("no specks of skin through a beard (its dark layer over 98% of the skin it covers or more)", r => !(r.specks < 0.02), r => (100 * r.specks).toFixed(1) + "%", "most through " + (100 * most(r => r.specks)).toFixed(1) + "%");
  rule("no bare skin in a beard beside the corners of the mouth", r => r.corner > 0.01, r => (100 * r.corner).toFixed(1) + "%", "");
  done();
});
