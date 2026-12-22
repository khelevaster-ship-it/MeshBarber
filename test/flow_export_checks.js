// The bone and file checks (test/export_checks.js) on falling hair: every style's hair bones in the shared skeleton's
// slots, every point's weights, both files, the swing hand-off, Blender.   node test/flow_export_checks.js
"use strict";
const all = require("./export_checks.js").BREAKS, BREAKS = Object.assign(Object.fromEntries(["nohangline", "hardhalves", "hardweights", "nosource", "noweights"].filter(k => all[k]).map(k => [k, all[k]])), { flowplace: "a falling hair's points placed along it by the picture, not by their own place (a braid's tie and tip left behind when it swings)" });
module.exports = { BREAKS };
if (require.main !== module) return;
const r = require("child_process").spawnSync(process.execPath, [require("path").join(__dirname, "export_checks.js")], { env: Object.assign({}, process.env, { MESHBARBER_LOOK: "falling" }), stdio: "inherit" }); process.exit(r.status === 0 ? 0 : 1);
