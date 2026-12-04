// Runs every check file, then each again under each of its breaks (MESHBARBER_BREAK=<name>): the plain run must pass
// and every break must fail. The page checks list their breaks the same way.   node test/prove.js [file ...]
"use strict";
const { spawnSync } = require("child_process"), path = require("path"), fs = require("fs");
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(__dirname).filter(f => /_checks\.js$/.test(f));
let bad = 0;
for (const f of files) {
  const p = path.join(__dirname, path.basename(f)), { BREAKS = {} } = require(p);
  const run = b => { const t = Date.now(), r = spawnSync(process.execPath, [p], { env: Object.assign({}, process.env, { MESHBARBER_BREAK: b || "" }), encoding: "utf8" }); return { ok: r.status === 0, s: ((Date.now() - t) / 1000).toFixed(1), last: (r.stdout || "").trim().split("\n").pop() }; };
  const plain = run(""); if (!plain.ok) bad++;
  console.log((plain.ok ? "PASS " : "FAIL ") + f + "  " + plain.last + "  " + plain.s + " s");
  for (const b of Object.keys(BREAKS)) { const r = run(b); if (r.ok) bad++; console.log("  " + (r.ok ? "NOT CAUGHT " : "caught     ") + b + " (" + BREAKS[b] + ")  " + r.last); }
}
console.log(bad ? bad + " problem(s)" : "all checks pass and every break is caught");
process.exit(bad ? 1 : 0);
