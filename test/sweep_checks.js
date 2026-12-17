// The stage-4 sweep (node): every style on 20 heads of known sex and age, each wearing only the styles made for them,
// and every man each beard; the four cast heads, men, women, boys and girls of 10 and 15, elders, a two-year-old, the
// widest and narrowest heads (tools/make_sweep_heads.js). Every build: within the budget, under 6 s, the top covered,
// the neck filled where the locks hang to it, nothing through an ear, nothing hanging sideways or rising.
//   node test/sweep_checks.js
"use strict";
const fs = require("fs"), path = require("path");
const M = require("../hair/maker.js"), CA = require("../hair/cards.js"), { check, done } = require("./check.js"), { earsAndGravity } = require("./measure.js");
const BREAKS = {
  slowfit: "the fitting's speed-ups off (every try rebuilds everything, tries that cannot help still tried)",
  earfrontback: "a braid worn in front of the ear pushed back through it, as hair behind the ear is",
  noropefit: "locks given no way to come within the budget (no fewer rings on the ropes)",
};
module.exports = { BREAKS };
if (require.main !== module) return;

const D = path.join(__dirname, "data"), LM = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "head", "head_landmarks.json"), "utf8"));
const LIST = JSON.parse(fs.readFileSync(path.join(D, "sweep", "sweep.json"), "utf8"));
const CAST = { "cast H01": "h01_offline_head.f32", "cast H02": "hair/h02.f32", "cast H03": "hair/h03.f32", "cast H04": "hair/h04.f32" };
const read = f => { const b = fs.readFileSync(path.join(D, f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const rows = [];
for (const h of LIST) {
  const V = read(CAST[h.from] || path.join("sweep", h.id + ".f32"));
  for (const who of h.who) for (const s of M.stylesFor(who)) for (const bd of who === "man" && s.id === "rough_crop" ? [undefined, ...M.BEARDS.map(b => b.id)] : [undefined]) {
    const r = M.make(V, s, LM, who, bd), st = M.recipe(s), X = CA.context(r.H, st, r.game, LM), g = earsAndGravity(r);
    const tc = r.game.cap_density > 0.3 ? Object.values(CA.topCover(X, r.cards, r.top)) : [];
    rows.push({ head: h.name, who, style: s.name + (bd ? " + " + M.beardById(bd).name : ""), tris: r.headTris, ms: r.ms,
      cover: tc.length ? Math.min(...tc) : null, fill: st.locks.on && st.locks.length > 0 ? CA.frontFill(X, r.cards, r.sol, r.top) : null,
      ear: g.ear.length, air: g.air.length, tips: ((r.info && r.info.tipDirs) || []).filter(d => -d[2] < Math.cos(41 * Math.PI / 180)).length });
  }
}
const list = f => rows.filter(f).map(x => x.head + " " + x.who + ": " + x.style);
check("the sweep: 20 heads of known sex and age, each wearing every style made for them (and every man each beard)", LIST.length === 20 && rows.length >= 130, rows.length + " builds on " + LIST.length + " heads");
const over = rows.filter(x => x.tris > CA.HEAD_BUDGET);
check("every build within the head's triangle budget (" + CA.HEAD_BUDGET + ")", !over.length, over.map(x => x.head + ": " + x.style + " " + x.tris).join("; ") || "most " + Math.max(...rows.map(x => x.tris)));
const slow = rows.filter(x => x.ms >= 6000);
check("every build made in under 6 s", !slow.length, slow.map(x => x.head + ": " + x.style + " " + (x.ms / 1000).toFixed(1) + " s").join("; ") || "slowest " + (Math.max(...rows.map(x => x.ms)) / 1000).toFixed(1) + " s");
const bare = rows.filter(x => x.cover !== null && x.cover < 0.94);
check("the top covered from every side (94% or more) wherever it is measured", !bare.length, bare.map(x => x.head + ": " + x.style).join("; ") || "lowest " + Math.round(100 * Math.min(...rows.filter(x => x.cover !== null).map(x => x.cover))) + "%");
const thin = rows.filter(x => x.fill !== null && x.fill < 0.95);
check("beside the neck the loose hair is filled (95% or more) wherever the locks hang to it", !thin.length, thin.map(x => x.head + ": " + x.style + " " + (x.fill * 100).toFixed(1) + "%").join("; ") || "lowest " + (100 * Math.min(...rows.filter(x => x.fill !== null).map(x => x.fill))).toFixed(1) + "%");
const ear = list(x => x.ear), air = list(x => x.air || x.tips);
check("no hair through an ear on any head", !ear.length, ear.join("; "));
check("nothing hanging sideways or rising, every braid tip hangs down, on any head", !air.length, air.join("; "));
fs.writeFileSync(path.join(require("os").tmpdir(), "meshbarber_sweep.json"), JSON.stringify(rows));
done();
