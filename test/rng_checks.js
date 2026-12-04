// Random number checks (node): the browser's draws are numpy's, number for number (test/data/rng_ref.json, made by
// tools/make_rng_ref.py with numpy itself), for every draw the hair maker uses.   node test/rng_checks.js
"use strict";
const fs = require("fs"), path = require("path");
const R = require("../hair/rng.js"), { check, done } = require("./check.js");
const BREAKS = { seedmix: "the seed's words not mixed together", normaltail: "the normal draw's far tail not drawn as numpy draws it", modulo: "whole numbers drawn by plain remainder, not Lemire's method" };
module.exports = { BREAKS };
if (require.main !== module) return;
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "rng_ref.json"), "utf8"));
const names = {};
ref.seeds.forEach((seed0, si) => {
  const seed = typeof seed0 === "string" ? BigInt(seed0) : seed0, g = R.defaultRng(seed);
  ref.calls.forEach((c, ci) => {
    const k = c[0]; let got;
    if (k === "random") got = g.random(c[1]);
    else if (k === "uniform") got = g.uniform(c[1], c[2], c[3]);
    else if (k === "uniform_s") got = [g.uniform(c[1], c[2])];
    else if (k === "integers") got = g.integers(c[1], c[2], c[3]);
    else if (k === "standard_normal") got = g.standardNormal(c[1]);
    else if (k === "normal") got = g.normal(c[1], c[2], c[3]);
    else if (k === "permutation") got = g.permutation(c[1]);
    else if (k === "choice") got = g.choice(c[1], c[2], { replace: false });
    else if (k === "choice_p") { const p = Array.from({ length: c[1] }, (_, i) => i + 1), s = p.reduce((a, b) => a + b, 0); got = g.choice(c[1], c[2], { replace: false, p: p.map(x => x / s) }); }
    else if (k === "dirichlet") got = g.dirichlet([1, 1, 1], c[1]);
    else if (k === "exp_check") got = g.standardExponential(c[1]);
    const want = ref.out[si][ci]; let bad = got.length !== want.length ? "length " + got.length + " vs " + want.length : null;
    for (let i = 0; !bad && i < want.length; i++) if (got[i] !== want[i] && !(Math.abs(got[i] - want[i]) <= 1e-15 * Math.max(1, Math.abs(want[i])))) bad = "at " + i + ": " + got[i] + " vs " + want[i];
    (names[k] = names[k] || []).push(bad ? "seed " + JSON.stringify(seed0) + " " + bad : null);
  });
});
for (const [k, r] of Object.entries(names)) { const bad = r.filter(Boolean); check("numpy's " + k.replace("_check", "") + " draws, every seed (" + r.length + " runs)", !bad.length, bad[0] || ""); }
{ const t = Date.now(), g = R.defaultRng(11); g.integers(0, 5000, 600000); g.dirichlet([1, 1, 1], 600000); const ms = Date.now() - t; check("600,000 points spread over a mesh (the beard's grid) draw in under 3 s", ms < 3000, ms + " ms"); }
done();
