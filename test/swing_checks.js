// Swing checks (plan stage 6, node): the approved hair movement (stage 3, 27 Nov) run on MeshBarber's hair bones.
// The spring is the approved C++ core's own numbers; at rest the hair keeps its made shape; it settles; the same at 30 or
// 144 frames a second; the same hang at home, at the antipode and near a pole; never deep in the body; the approved
// settings per chain.   node test/swing_checks.js
"use strict";
const fs = require("fs"), path = require("path");
const { check, done } = require("./check.js");
const BREAKS = {
  nodrag: "no damping (the hair swings on and on)",
  oneparams: "one setting for every chain (the approved braid, tail and beard settings lost)",
  worldup: "down taken as a fixed world axis, not the figure's own down",
  framedt: "one spring step per drawn frame, not a fixed step",
  nocaps: "no colliders (the hair swings into the body)",
  nolimit: "no never-start-inside limit (hair resting on the body is thrown off at the start)",
};
module.exports = { BREAKS };
if (require.main !== module) return;

const ROOT = path.join(__dirname, ".."), D = path.join(__dirname, "data");
const HC = require("../head_core.js"), M = require("../hair/maker.js"), SW = require("../hair/spring.js");
const rules = JSON.parse(fs.readFileSync(path.join(ROOT, "skeleton_rules.json"), "utf8"));
const fig = f => HC.readFigure(new Uint8Array(fs.readFileSync(path.join(D, f))), rules);
const tobb = fig("tobb_dressed.glb"), boy = fig("boy_dressed.glb");
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// 1. the approved core's own numbers (tools/make_spring_ref.sh: gcc and clang, the same scenario)
{
  const { scenario } = require("../tools/spring_scenario.js"), { d } = scenario(), b = fs.readFileSync(path.join(D, "spring_ref.bin"));
  const ref = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  let k = 0; const nC = d[k++], nK = d[k++], nS = d[k++], dt = d[k++], nb = []; let tot = 0; for (let c = 0; c < nC; c++) { nb.push(d[k++]); tot += nb[c]; }
  const bone = []; for (let i = 0; i < tot; i++) { bone.push(d.slice(k, k + 8)); k += 8; }
  const par = []; for (let c = 0; c < nC; c++) { par.push(d.slice(k, k + 4)); k += 4; }
  const gR = d.slice(k, k + 3); k += 3; const lim = d.slice(k, k + tot * nK); k += tot * nK; const rad = d.slice(k, k + tot); k += tot;
  const ch = []; let bi = 0;
  for (let c = 0; c < nC; c++) { const bs = bone.slice(bi, bi + nb[c]); ch.push(new SW.Chain(bs.map(x => x.slice(0, 4)), bs.map(x => x.slice(4, 7)), bs.map(x => x[7]), par[c], lim.slice(bi * nK, (bi + nb[c]) * nK), rad.slice(bi, bi + nb[c]))); bi += nb[c]; }
  const out = [];
  for (let s = 0; s < nS; s++) {
    const roots = []; for (let c = 0; c < nC; c++) { roots.push(d.slice(k, k + 7)); k += 7; }
    const g = d.slice(k, k + 3); k += 3; const caps = []; for (let j = 0; j < nK; j++) { caps.push({ a: d.slice(k, k + 3), b: d.slice(k + 3, k + 6), r: d[k + 6] }); k += 7; }
    ch.forEach((C, c) => { if (s === 0) C.init(roots[c].slice(0, 4), roots[c].slice(4), gR); else C.step(dt, roots[c].slice(0, 4), roots[c].slice(4), g, caps); for (let i = 0; i < C.n(); i++) out.push(...C.outRot[i], ...C.outPos[i], ...C.tail[i]); });
  }
  let mx = 0; for (let i = 0; i < out.length; i++) mx = Math.max(mx, Math.abs(out[i] - ref[i]));
  check("the swing is the approved spring core: the same numbers as its C++ (gcc and clang agree) to a millionth of a millimetre, over 300 steps of the range of motion", out.length === ref.length && mx < 1e-9, "largest difference " + mx.toExponential(1) + " m over " + out.length + " numbers");
}

// the runs: the cast's movement rigs, and the styles on their own figures
const RUNS = [["Hesk's hair (thinning locks, long beard)", tobb, "thinning_locks", "man", "long_full"], ["Tobb's top knot and tail", tobb, "top_knot_tail", "man"],
  ["the long back braid", tobb, "back_braid", "man"], ["the locks", tobb, "rope_locks", "man"], ["the boy's top knot and tail", boy, "top_knot_tail", "boy"]];
const sims = RUNS.map(([name, rep, style, who, beard]) => { const res = M.make(rep.head.V, style, HC.LM, who, beard); return { name, rep, sim: SW.setup(rep, res) }; });
const hesk = sims[0];

// 2. settings per chain as approved
// (the slots as the shared skeleton names them; a tail or braid on its own sits in hair_back_l)
const LOCKS = { hair_back_l: SW.FALL, hair_back_r: SW.FALL, hair_side_l: SW.SIDE, hair_side_r: SW.SIDE };
const wants = [Object.assign({ hair_beard: SW.BEARD }, LOCKS), { hair_back_l: SW.TAIL }, { hair_back_l: SW.BRAID }, LOCKS, { hair_back_l: SW.TAIL }];
const wrong = []; sims.forEach((x, k) => { for (const c of x.sim.chains) { const w = wants[k][c.name]; if (!w || w.some((v, i) => Math.abs(c.chain.p[i] - (i === 3 ? v * x.sim.H.scale : v)) > 1e-12)) wrong.push(x.name + " " + c.name + " " + c.chain.p.map(v => +v.toFixed(3))); } });
check("each chain swings with its approved settings: the back fall, the side locks, a braid, a tail, a beard (stiffness, the pull to hang, damping, how far it keeps off the body)", !wrong.length && sims.every(x => x.sim.chains.length), wrong.slice(0, 3).join("; ") || sims.map(x => x.sim.chains.length).join(", ") + " chains");

// 3. rest: the made shape, exactly, after the 2 s held still
const restOff = sims.map(x => { const P = SW.player(x.sim), a = P.at(0), rest = []; for (const c of x.sim.chains) for (let i = 0; i < c.chain.n(); i++) { const W = c.rest[i]; rest.push([W[12] + W[4] * c.chain.len[i], W[13] + W[5] * c.chain.len[i], W[14] + W[6] * c.chain.len[i]]); } return Math.max(...a.tips.map((p, i) => dist(p, rest[i]))) * 1000; });
check("held still, the hair keeps exactly the shape it was made in (every bone tip within 0.01 mm after 2 s)", restOff.every(v => v < 0.01), restOff.map(v => v.toFixed(4) + " mm").join(", "));

// 4. during the range of motion: it swings (not carried stiff), never deep in the body, and settles at the end
function through(sim, opts) {
  const P = SW.player(sim, opts), N = Math.round(SW.ROM.dur / SW.DT), tips = []; let lag = 0, inside = 0;
  const rest = SW.restBones(sim);
  for (let k = 0; k <= N; k++) {
    const st = P.at(k * SW.DT), C = SW.carries(sim, { bones: [st.bones[0]] }, rest)[0]; tips.push(st.tips);
    // how far each tip is from where the head would have carried it stiffly
    let j = 0; for (const c of sim.chains) for (let i = 0; i < c.chain.n(); i++, j++) { const W = c.rest[i], r = [W[12] + W[4] * c.chain.len[i], W[13] + W[5] * c.chain.len[i], W[14] + W[6] * c.chain.len[i]]; lag = Math.max(lag, dist(SW.m4pt(C, r), st.tips[j])); }
    // tips and middles inside the body's capsules by more than 3 mm (beyond what they rest at)
    if (k % 6 === 0) { const caps = sim.caps.map(c => { const ca = SW.m4mul(st.body[sim.B.byName.get(c.ba)], SW.m4inv(sim.B.W[sim.B.byName.get(c.ba)])), cb = SW.m4mul(st.body[sim.B.byName.get(c.bb)], SW.m4inv(sim.B.W[sim.B.byName.get(c.bb)])); return { a: SW.m4pt(ca, c.a), b: SW.m4pt(cb, c.b), r: c.r }; });
      let j2 = 0; for (const c of sim.chains) for (let i = 0; i < c.chain.n(); i++, j2++) { const Wb = st.bones[2 + j2], h = [Wb[12], Wb[13], Wb[14]], t = st.tips[j2], m = h.map((v, q) => 0.5 * (v + t[q]));
        caps.forEach((K, kk) => { const lm = c.chain.capLimit ? Math.min(c.chain.capLimit[i * caps.length + kk], K.r) : K.r; for (const p of [t, m]) { const ab = K.b.map((v, q) => v - K.a[q]), L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, u = Math.min(1, Math.max(0, ((p[0] - K.a[0]) * ab[0] + (p[1] - K.a[1]) * ab[1] + (p[2] - K.a[2]) * ab[2]) / Math.max(L2, 1e-12))); const dd = dist(p, K.a.map((v, q) => v + ab[q] * u)); inside = Math.max(inside, Math.min(lm, K.r) - dd); } }); } }
  }
  const a = tips[N], b = tips[N - 12], speed = Math.max(...a.map((p, i) => dist(p, b[i]))) / (12 * SW.DT);
  return { tips, lag, inside, speed };
}
const runs = sims.map(x => Object.assign({ name: x.name }, through(x.sim)));
check("the hair swings: in the turns and the bend every style's tips trail the head by 2 cm or more", runs.every(r => r.lag > 0.02), runs.map(r => (r.lag * 100).toFixed(0) + " cm").join(", "));
check("never deep in the body: no bone tip or middle more than 3 mm inside the head, neck, back, chest or shoulders through the range of motion", runs.every(r => r.inside < 0.003), runs.map(r => (r.inside * 1000).toFixed(1) + " mm").join(", "));
check("it settles: 1 s after the last sudden turn every tip moves under 1 cm a second", runs.every(r => r.speed < 0.01), runs.map(r => (r.speed * 100).toFixed(2) + " cm/s").join(", "));

// 5. the frame rate: the body known only at 30 or at 144 frames a second gives the same settled hang (fixed step)
{
  const a = through(hesk.sim, { inputRate: 30 }), b = through(hesk.sim, { inputRate: 144 }), N = a.tips.length - 1;
  const de = Math.max(...a.tips[N].map((p, i) => dist(p, b.tips[N][i]))) * 1000; let dd = 0; for (let k = 0; k <= N; k += 4) dd = Math.max(dd, ...a.tips[k].map((p, i) => dist(p, b.tips[k][i])));
  check("the same at 30 or 144 frames a second: settled hang within 5 mm, tips during the moves within 20 mm", de < 5 && dd * 1000 < 20, "settled " + de.toFixed(2) + " mm, moving " + (dd * 1000).toFixed(1) + " mm");
}

// 6. on a sphere: at home, the antipode and near a pole the same hang in the figure's own frame (down = toward the centre)
{
  const rotX = a => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]], rotY = a => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
  const frames = { antipode: rotX(Math.PI), pole: rotY(89 * Math.PI / 180) }, home = through(hesk.sim).tips;
  let sd = 0; for (const F of Object.values(frames)) { const t = through(hesk.sim, { frame: F }).tips; for (let k = 0; k < t.length; k += 10) sd = Math.max(sd, ...t[k].map((p, i) => dist(p, home[k][i]))); }
  check("on a planet: at home, at the antipode and near a pole the hair hangs the same in the figure's own frame (within 2 mm)", sd * 1000 < 2, (sd * 1000).toFixed(4) + " mm");
}

// 7. the same every time
{ const a = SW.player(hesk.sim), b = SW.player(hesk.sim); a.at(3); b.at(3); check("the same run gives the same numbers", SW.fingerprint(a.raw()) === SW.fingerprint(b.raw())); }

// 8. the hair cases for the suite's shared spring cases (test/data/hair_spring_cases.json, MeshTailor's format 1, made by
// tools/make_spring_cases.js): the file is what the tool makes now, each case is the shared spring's own answer, and a case run
// from its kept inputs stays within 0.1 mm of the tool's own swing
{ const SC = require("../spring_core.js"), data = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "hair_spring_cases.json"), "utf8"));
  const run = c => { const ch = new SC.Chain(c.chain.restRot, c.chain.restPos, c.chain.lens, c.params, c.chain.capLimit, c.chain.boneRadius); ch.init(c.init.R, c.init.t, c.init.gRest);
    return c.frames.map(f => { ch.step(data.step, f.R, f.t, f.down, f.caps); return ch.tail.map(v => v.slice()); }); };
  let worst = 0; for (const c of data.cases) run(c).forEach((fr, k) => fr.forEach((v, i) => { for (let d = 0; d < 3; d++) worst = Math.max(worst, Math.abs(v[d] - c.frames[k].joints[i][d])); }));
  const now = require("../tools/make_spring_cases.js").cases(), same = JSON.stringify(now) === JSON.stringify(data.cases);
  const kinds = new Set(data.cases.map(c => c.params.join(",")));
  check("the hair cases for the shared spring cases: what tools/make_spring_cases.js makes now, each the shared spring's own answer (within a millionth of a millimetre), every approved spring (fall, side, beard, tail, braid) and a figure near a pole", same && worst < 1e-9 && kinds.size >= 5 && data.cases.length >= 6, data.cases.length + " cases, " + kinds.size + " springs, largest difference " + worst.toExponential(1) + " m" + (same ? "" : ", the file is out of date"));
  // the tool's own swing over the same steps (inputs unrounded)
  const tobbSim = SW.setup(tobb, M.make(tobb.head.V, "thinning_locks", HC.LM, "man", "long_full")), P = SW.player(tobbSim, { settle: 0, start: 0.9 });
  const c0 = data.cases.find(c => c.name === "hesk_back_fall"), st = P.at((c0.frames.length) * SW.DT), k0 = tobbSim.chains.findIndex(c => c.name === "hair_back_l"), off = tobbSim.chains.slice(0, k0).reduce((a, c) => a + c.chain.n(), 0);
  const last = c0.frames[c0.frames.length - 1].joints, gap = Math.max(...last.map((v, i) => dist(v, st.tips[off + i])));
  check("a hair case run from its kept inputs stays within 0.1 mm of the tool's own swing", gap < 1e-4, (gap * 1000).toFixed(4) + " mm");
}
done();
