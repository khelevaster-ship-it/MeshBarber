// Writes test/data/sweep/swing_bodies.json: the game skeleton fitted by MeshTailor (its body_core.js fitSkeleton) to some
// of the sweep's bodies (test/data/sweep/<id>.f32), so the swing checks can hang women's and girls' styles on women and
// girls. Kept: the bones the swing uses (the spine, neck, head, collarbones, upper arms) and their parents, places in metres.
//   node tools/make_swing_bodies.js <MeshTailor folder>
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), MT = path.resolve(process.argv[2] || "."), D = path.join(__dirname, "..", "test", "data", "sweep");
global.window = global; global.atob = s => Buffer.from(s, "base64").toString("binary"); global.fflate = require(path.join(MT, "vendor", "fflate.min.js"));
global.THREE = require(path.join(MT, "vendor", "three.min.js"));
for (const f of ["body_shapes.js", "game_skeleton.js"]) vm.runInThisContext(fs.readFileSync(path.join(MT, f), "utf8"));
const BC = require(path.join(MT, "body_core.js")), KEEP = /^(pelvis|spine_0\d|neck_0\d|head|clavicle_[lr]|upperarm_[lr])$/, out = {};
for (const id of ["woman", "woman_heavy", "woman_elder", "girl10", "girl15"]) {
  const b = fs.readFileSync(path.join(D, id + ".f32")), v = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), P = new Float32Array(v.length);
  for (let i = 0; i < v.length / 3; i++) { P[i * 3 + 2] = v[i * 3]; P[i * 3] = v[i * 3 + 1]; P[i * 3 + 1] = v[i * 3 + 2]; } // this tool's frame (x front, y left, z up) back to the file's (z front, x left, y up)
  const S = BC.fitSkeleton(P); if (!S) throw new Error("no skeleton fitted to " + id);
  const kept = S.bones.map((x, i) => i).filter(i => KEEP.test(S.bones[i].name)), at = new Map(kept.map((i, k) => [i, k])), up = i => { let p = S.bones[i].parent; while (p >= 0 && !at.has(p)) p = S.bones[p].parent; return p < 0 ? -1 : at.get(p); };
  out[id] = kept.map(i => ({ name: S.bones[i].name, parent: up(i), world: S.bones[i].world.map(x => +x.toFixed(6)) }));
}
fs.writeFileSync(path.join(D, "swing_bodies.json"), "{\n" + Object.entries(out).map(([k, v]) => JSON.stringify(k) + ": [\n" + v.map(x => JSON.stringify(x)).join(",\n") + "]").join(",\n") + "\n}\n");
console.log(Object.entries(out).map(([k, v]) => k + ": " + v.length + " bones").join(", "));
