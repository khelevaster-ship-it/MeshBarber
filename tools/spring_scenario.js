// Writes the scenario tools/spring_ref.cpp runs: Hesk's hair (the thinning locks and the long beard) on the test figure
// (Tobb's body), the approved range of motion from 0.9 s for 300 steps (the turn left and right), every input of every
// step as hair/spring.js gives it.   node tools/spring_scenario.js out.bin
"use strict";
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..");
const HC = require(ROOT + "/head_core.js"), M = require(ROOT + "/hair/maker.js"), SW = require(ROOT + "/hair/spring.js");
function scenario() {
  const rules = JSON.parse(fs.readFileSync(ROOT + "/skeleton_rules.json", "utf8"));
  const rep = HC.readFigure(new Uint8Array(fs.readFileSync(ROOT + "/test/data/tobb_dressed.glb")), rules);
  const res = M.make(rep.head.V, "thinning_locks", HC.LM, "man", "long_full"), sim = SW.setup(rep, res), rec = [];
  const P = SW.player(sim, { settle: 0, start: 0.9, record: rec }); P.at(299 * SW.DT);
  const C = sim.chains.map(c => c.chain), nK = sim.caps.length, d = [C.length, nK, rec.length, SW.DT];
  for (const c of C) d.push(c.n());
  for (const c of C) for (let i = 0; i < c.n(); i++) d.push(...c.restRot[i], ...c.restPos[i], c.len[i]);
  for (const c of C) d.push(...c.p);
  d.push(...rec[0].g);
  for (const c of C) for (let i = 0; i < c.n() * nK; i++) d.push(c.capLimit ? c.capLimit[i] : 1e9);
  for (const c of C) for (let i = 0; i < c.n(); i++) d.push(c.boneRadius ? c.boneRadius[i] : c.p[3]);
  for (const r of rec) { for (const c of C) d.push(...r.q, ...r.t); d.push(...r.g); for (const k of r.caps) d.push(...k.a, ...k.b, k.r); }
  return { d, C, rec, sim };
}
module.exports = { scenario };
if (require.main === module) { const { d } = scenario(); fs.writeFileSync(process.argv[2], Buffer.from(Float64Array.from(d).buffer)); console.log(d.length + " numbers"); }
