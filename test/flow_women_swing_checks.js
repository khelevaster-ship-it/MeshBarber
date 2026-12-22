// The swing on women and girls: every style of theirs that hangs, in falling hair, on five bodies from MeshTailor's body
// maker with the game skeleton fitted to each (test/data/sweep/swing_bodies.json, tools/make_swing_bodies.js). The men's and
// boys' styles are in swing_checks.js and flow_swing_checks.js.   node test/flow_women_swing_checks.js
"use strict";
const fs = require("fs"), path = require("path"), D = path.join(__dirname, "data", "sweep");
const BREAKS = Object.fromEntries(["nodrag", "nocaps", "nolimit"].map(k => [k, require("./swing_checks.js").BREAKS[k]]));
module.exports = { BREAKS };
if (require.main !== module) return;
const { check, done } = require("./check.js"), { through } = require("./swing_measure.js");
const HC = require("../head_core.js"), M = require("../hair/maker.js"), SW = require("../hair/spring.js");
const bodies = JSON.parse(fs.readFileSync(path.join(D, "swing_bodies.json"), "utf8")), sweep = JSON.parse(fs.readFileSync(path.join(D, "sweep.json"), "utf8"));
const rows = [], none = new Map();
for (const [id, bones] of Object.entries(bodies)) {
  const who = sweep.find(x => x.id === id).who[0], b = fs.readFileSync(path.join(D, id + ".f32")), V = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), names = bones.map(x => x.name);
  // the figure as head_core.js reports it: the file's z front, x left, y up; the points already in the hair's frame
  const rep = { head: { V, frame: { x: [0, 0, 1], y: [1, 0, 0], z: [0, 1, 0] }, origin: [0, 0, 0], units: 1 }, skel: { names, byName: new Map(names.map((n, i) => [n, i])), parent: bones.map(x => x.parent), world: bones.map(x => x.world) } };
  for (const st of M.stylesFor(who)) {
    const sim = SW.setup(rep, M.make(V, st.id, HC.LM, who, undefined, { look: "falling" })); if (!sim.chains.length) { none.set(st.name, (none.get(st.name) || 0) + 1); continue; }
    let k = 0, still = 0; const at0 = SW.player(sim).at(0).tips; for (const c of sim.chains) c.rest.forEach((W, i) => { const L = c.chain.len[i], p = at0[k++]; still = Math.max(still, Math.hypot(W[12] + W[4] * L - p[0], W[13] + W[5] * L - p[1], W[14] + W[6] * L - p[2])); });
    rows.push(Object.assign({ name: st.name + " on " + sweep.find(x => x.id === id).name, still }, through(sim)));
  }
}
const worst = (f, big) => { const r = rows.slice().sort((a, b) => (big ? f(b) - f(a) : f(a) - f(b)))[0]; return r.name; };
check("every women's and girls' style that hangs is swung on every one of the five bodies (only the low knot has nothing that hangs)", rows.length === 19 && [...none.keys()].join() === "Low knot" && none.get("Low knot") === 3, rows.length + " runs; nothing hangs: " + [...none.keys()].join(", "));
check("held still, the hair keeps exactly the shape it was made in (within 0.01 mm)", rows.every(r => r.still < 1e-5), (Math.max(...rows.map(r => r.still)) * 1000).toFixed(4) + " mm, " + worst(r => r.still, true));
check("the hair swings: in the turns and the bend its tips trail the head by 2 cm or more", rows.every(r => r.lag > 0.02), "least " + (Math.min(...rows.map(r => r.lag)) * 100).toFixed(1) + " cm, " + worst(r => r.lag));
check("never deep in the body: no bone tip or middle more than 3 mm inside the head, neck, back, chest or shoulders", rows.every(r => r.inside < 0.003), "deepest " + (Math.max(...rows.map(r => r.inside)) * 1000).toFixed(1) + " mm, " + worst(r => r.inside, true));
check("it settles: 1 s after the last sudden turn every tip moves under 1 cm a second", rows.every(r => r.speed < 0.01), "fastest " + (Math.max(...rows.map(r => r.speed)) * 100).toFixed(2) + " cm/s, " + worst(r => r.speed, true));
done();
