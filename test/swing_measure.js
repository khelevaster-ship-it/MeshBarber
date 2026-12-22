// What a swing is judged by (used by swing_checks.js and flow_women_swing_checks.js): the approved range of motion run
// through, giving every bone tip along the way, how far the tips trail where the head alone would carry them (lag), how
// deep a tip or a bone's middle goes into the body's capsules beyond where it rests (inside), and how fast the tips still
// move at the end (speed). Metres and seconds.
"use strict";
const SW = require("../hair/spring.js"), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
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
module.exports = { through };
