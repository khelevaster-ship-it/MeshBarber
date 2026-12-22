// Runs every check file, then each again under each of its breaks (MESHBARBER_BREAK=<name>): the plain run must pass
// and every break must fail (one whose edit no longer finds its line broke nothing, so it does not count). The page checks list their breaks the same way. Breaks run side by side (one per
// processor core, MESHBARBER_JOBS to change), and are reported in order.   node test/prove.js [file ...]
"use strict";
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(__dirname).filter(f => /_checks\.js$/.test(f));
const JOBS = Math.max(1, +process.env.MESHBARBER_JOBS || os.cpus().length);
function run(p, b) {
  return new Promise(res => {
    const t = Date.now(), c = spawn(process.execPath, [p], { env: Object.assign({}, process.env, { MESHBARBER_BREAK: b || "", BREAK: b || "" }) }); let out = "";
    c.stdout.on("data", d => { out += d; }); c.stderr.on("data", () => {});
    c.on("close", code => res({ ok: code === 0, s: ((Date.now() - t) / 1000).toFixed(1), last: out.trim().split("\n").pop() }));
  });
}
async function pool(tasks) { const out = new Array(tasks.length); let next = 0; await Promise.all(Array.from({ length: Math.min(JOBS, tasks.length) }, async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } })); return out; }
(async () => {
  let bad = 0;
  for (const f of files) {
    const p = path.join(__dirname, path.basename(f)), { BREAKS = {} } = require(p);
    const plain = await run(p, ""); if (!plain.ok) bad++;
    console.log((plain.ok ? "PASS " : "FAIL ") + f + "  " + plain.last + "  " + plain.s + " s");
    const names = Object.keys(BREAKS), rs = await pool(names.map(b => () => run(p, b)));
    names.forEach((b, i) => { const r = rs[i], not = r.ok || /found nothing to change/.test(r.last); if (not) bad++; console.log("  " + (not ? "NOT CAUGHT " : "caught     ") + b + " (" + BREAKS[b] + ")  " + r.last); });
  }
  console.log(bad ? bad + " problem(s)" : "all checks pass and every break is caught");
  process.exit(bad ? 1 : 0);
})();
