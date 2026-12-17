// Writes the stage-4 sweep heads (test/data/sweep/<id>.f32 and sweep.json): bodies made at a known sex and age with
// MeshTailor's body maker (MakeHuman's shapes), turned into this tool's frame (x front, y left, z up), plus the
// four approved cast heads and the offline kit's two-year-old (H15, too young for MeshTailor's maker, which starts at 10).
//   node tools/make_sweep_heads.js <MeshTailor folder> <the kit's H15 as float32, e.g. written with
//   numpy: np.load("heads/H15.npz")["v"].astype("f4").tofile("H15.f32")>
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const [MT, H15] = process.argv.slice(2), OUT = path.join(__dirname, "..", "test", "data", "sweep");
global.window = global; global.atob = s => Buffer.from(s, "base64").toString("binary");
global.fflate = require(path.join(MT, "vendor", "fflate.min.js"));
vm.runInThisContext(fs.readFileSync(path.join(MT, "body_shapes.js"), "utf8"));
const BC = require(path.join(MT, "body_core.js"));
const BODIES = [
  ["tobb", "Tobb (cast)", "man", "cast H01"], ["hesk", "Hesk (cast)", "man", "cast H03"], ["mara", "Mara (cast)", "woman", "cast H02"], ["ena", "Ena (cast)", "girl", "cast H04"],
  ["man", "Average man", "man", { gender: 1, age: 0.5 }], ["man_big", "Big heavy man", "man", { gender: 1, age: 0.55, muscle: 1, weight: 1, height: 0.9 }],
  ["man_small", "Small lean man", "man", { gender: 0.95, age: 0.5, muscle: 0.2, weight: 0, height: 0.1 }], ["man_tall", "Tallest man", "man", { gender: 1, age: 0.5, height: 1 }],
  ["man_wide", "Widest head (heaviest man)", "man", { gender: 1, age: 0.6, muscle: 0, weight: 1 }], ["man_elder", "Elder man", "man", { gender: 1, age: 0.85, muscle: 0.3 }],
  ["man_90", "Oldest man (90)", "man", { gender: 1, age: 1, muscle: 0.1, weight: 0.2 }], ["woman", "Average woman", "woman", { gender: 0, age: 0.5 }],
  ["woman_heavy", "Heavy woman", "woman", { gender: 0, age: 0.55, muscle: 0.6, weight: 1 }], ["woman_narrow", "Narrowest head (slight woman)", "woman", { gender: 0, age: 0.5, muscle: 0, weight: 0, height: 0 }],
  ["woman_elder", "Elder woman", "woman", { gender: 0, age: 0.85, muscle: 0.3 }], ["boy10", "Boy of 10", "boy", { gender: 1, age: 0.1875 }],
  ["boy15", "Boy of 15", "boy", { gender: 1, age: 0.35 }], ["girl10", "Girl of 10", "girl", { gender: 0, age: 0.1875 }],
  ["girl15", "Girl of 15", "girl", { gender: 0, age: 0.35 }], ["two", "Two-year-old", "boy+girl", "kit H15"]];
const list = [];
for (const [id, name, who, src] of BODIES) {
  if (typeof src === "object") {
    const b = BC.makeBody(src), P = b.P, v = new Float32Array(P.length);
    for (let i = 0; i < P.length / 3; i++) { v[i * 3] = P[i * 3 + 2]; v[i * 3 + 1] = P[i * 3]; v[i * 3 + 2] = P[i * 3 + 1]; }
    fs.writeFileSync(path.join(OUT, id + ".f32"), Buffer.from(v.buffer));
  } else if (src === "kit H15") fs.copyFileSync(H15, path.join(OUT, id + ".f32"));
  list.push({ id, name, who: who.split("+"), from: typeof src === "object" ? { meshtailor: src } : src });
}
fs.writeFileSync(path.join(OUT, "sweep.json"), JSON.stringify(list, null, 1) + "\n");
console.log(list.length + " heads written to " + OUT);
