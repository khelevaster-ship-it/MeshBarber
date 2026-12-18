// Makes test/data/hair_spring_cases.json: MeshBarber's hair cases for the suite's shared spring test cases (villager swing
// plan, T3, 18 Dec 2026), in MeshTailor's format 1 (its tools/make_spring_cases.js and test/data/spring_cases.json): each case
// one chain, its root's motion a step, "down", the capsules a step, and where every joint is after each step, worked out by
// spring_core.js. Real hair from the tool, on the test figures, through the approved range of motion (its first turn left
// and right, from 0.9 s): Hesk's back fall, side locks and beard, Tobb's tail, the long back braid, and Hesk's back fall again
// near a pole (down is not the file's -z). Hair cases also carry the chain's capsule limits and bone radii (format 1 leaves
// them null), as hair/spring.js sets them. The game's C++ core must give the same joints within 0.1 mm.
// Run: node tools/make_spring_cases.js (only after a change to the cases, never to make a failing check pass).
"use strict";
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..");
const HC = require(ROOT + "/head_core.js"), M = require(ROOT + "/hair/maker.js"), SW = require(ROOT + "/hair/spring.js"), SC = require(ROOT + "/spring_core.js");
const STEPS = 240, START = 0.9;
// inputs kept to a tenth of a micrometre (and turns to 1e-9), so the file stays small; the joints are worked out from the kept inputs
const rq = v => +v.toFixed(9), rp = v => +v.toFixed(7);
function cases() {
  const rules = JSON.parse(fs.readFileSync(ROOT + "/skeleton_rules.json", "utf8"));
  const tobb = HC.readFigure(new Uint8Array(fs.readFileSync(ROOT + "/test/data/tobb_dressed.glb")), rules), out = [];
  const pole = (() => { const a = 89 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[c, 0, -s], [0, 1, 0], [s, 0, c]]; })();
  const want = [["hesk_back_fall", "Hesk's hair: the back fall's left half (4 slots' worth of locks), the approved FALL spring", "thinning_locks", "long_full", "hair_back_l", null],
    ["hesk_side_locks", "Hesk's hair: the side locks on the left, in front of the shoulder, the approved SIDE spring", "thinning_locks", "long_full", "hair_side_l", null],
    ["hesk_beard", "Hesk's long beard, the approved BEARD spring", "thinning_locks", "long_full", "hair_beard", null],
    ["tobb_tail", "Tobb's top knot's tail, the approved TAIL spring, on 4 bones", "top_knot_tail", undefined, "hair_back_l", null],
    ["back_braid", "The long back braid, the approved BRAID spring", "back_braid", undefined, "hair_back_l", null],
    ["hesk_back_fall_pole", "Hesk's back fall again, the figure standing 1 degree from a pole (its up tipped 89 degrees from the file's z)", "thinning_locks", "long_full", "hair_back_l", pole]];
  const made = {};
  for (const [name, what, style, beard, chain, frame] of want) {
    const key = style + "/" + beard, res = made[key] || (made[key] = M.make(tobb.head.V, style, HC.LM, "man", beard));
    const sim = SW.setup(tobb, res), rec = [], P = SW.player(sim, { settle: 0, start: START, record: rec, frame }); P.at((STEPS - 1) * SW.DT);
    const c = sim.chains.find(q => q.name === chain).chain, nK = sim.caps.length;
    const frames = rec.map(r => ({ R: r.q.map(rq), t: r.t.map(rp), down: r.g.map(rq), caps: r.caps.map(k => ({ a: k.a.map(rp), b: k.b.map(rp), r: rp(k.r) })) }));
    const ch = { restRot: c.restRot.map(q => q.slice()), restPos: c.restPos.map(p => p.slice()), lens: c.len.slice(), capLimit: c.capLimit ? Array.from(c.capLimit) : null, boneRadius: c.boneRadius ? Array.from(c.boneRadius) : null };
    // the case run from the kept inputs alone: step 0 is init, as the player does
    const C = new SC.Chain(ch.restRot, ch.restPos, ch.lens, c.p.slice(), ch.capLimit, ch.boneRadius), f0 = frames[0];
    C.init(f0.R, f0.t, f0.down);
    const steps = frames.slice(1).map(f => { C.step(SW.DT, f.R, f.t, f.down, f.caps); return Object.assign(f, { joints: C.tail.map(v => v.slice()) }); });
    out.push({ name, what, chain: ch, params: c.p.slice(), ext: null, init: { R: f0.R, t: f0.t, gRest: f0.down }, frames: steps, capsules: sim.caps.map(k => k.name), capsulesPerBone: nK });
  }
  return out;
}
module.exports = { cases };
if (require.main === module) {
  const CASES = cases(), file = path.join(ROOT, "test", "data", "hair_spring_cases.json");
  const out = { format: 1, rule: "spring_core.js: the approved hair spring (Reel F) plus cone, wind and ground", step: SW.DT, tolerance_m: 0.0001,
    frame: { front: "+x", left: "+y", up: "+z" }, units: "metres", from: "MeshBarber (tools/make_spring_cases.js): hair on the test figure, the approved range of motion",
    how: "Chain(restRot, restPos, lens, params [stiffness, gravity share, drag, radius], chain.capLimit (per bone, then per capsule in the frames' order; 1e9 = none), chain.boneRadius (per bone)), ext as given; init(init.R, init.t, init.gRest); then for each frame step(step, R, t, down, caps); joints = each bone's tip after that step",
    cases: CASES };
  fs.writeFileSync(file, JSON.stringify(out)); console.log("wrote " + file + ": " + CASES.length + " cases, " + CASES.reduce((a, c) => a + c.frames.length, 0) + " steps, " + (fs.statSync(file).size / 1e6).toFixed(2) + " MB");
}
