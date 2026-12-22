// The swing checks (test/swing_checks.js) on falling hair, every men's style that hangs: the same springs, the same
// settings, at rest exactly as made, never in the body, settled at the end.   node test/flow_swing_checks.js
"use strict";
const all = require("./swing_checks.js").BREAKS, BREAKS = Object.fromEntries(["nodrag", "oneparams", "nocaps", "nolimit"].map(k => [k, all[k]]));
module.exports = { BREAKS };
if (require.main !== module) return;
const r = require("child_process").spawnSync(process.execPath, [require("path").join(__dirname, "swing_checks.js")], { env: Object.assign({}, process.env, { MESHBARBER_LOOK: "falling" }), stdio: "inherit" }); process.exit(r.status === 0 ? 0 : 1);
