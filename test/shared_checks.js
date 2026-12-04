// Shared files (node): the files MeshBarber shares with MeshTailor and MeshShears are the pinned ones, byte for byte;
// where the sister repos sit beside this one on disk (SISTERS=<folder>, default ..), they are compared too.
//   node test/shared_checks.js
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { check, done } = require("./check.js");
const BREAKS = { shareddrift: "one byte of a shared file changed (in memory)" };
module.exports = { BREAKS };
if (require.main !== module) return;
const DIR = path.join(__dirname, ".."), B = process.env.MESHBARBER_BREAK || "";
const pins = fs.readFileSync(path.join(__dirname, "shared_pins.txt"), "utf8").split("\n").filter(l => l && !l.startsWith("#")).map(l => l.split(/\s+/));
let bad = [];
for (const [sha, file] of pins) {
  let b = fs.readFileSync(path.join(DIR, file)); if (B === "shareddrift" && file === "pin_notes.js") { b = Buffer.from(b); b[100] ^= 1; }
  if (crypto.createHash("sha256").update(b).digest("hex") !== sha) bad.push(file);
}
check("every shared file matches its pin (" + pins.length + " files)", !bad.length, bad.join(", "));
const sis = process.env.SISTERS || path.join(DIR, "..");
const find = name => { try { const d = fs.readdirSync(sis).find(x => x.toLowerCase() === name.toLowerCase()); return d ? path.join(sis, d) : null; } catch (e) { return null; } };
for (const home of ["MeshTailor", "Meshshears"]) {
  const d = find(home); if (!d) { console.log("SKIP " + home + " is not beside this folder (set SISTERS=<folder> to compare)"); continue; }
  const diff = pins.filter(([, f]) => fs.existsSync(path.join(d, f)) && !fs.readFileSync(path.join(d, f)).equals(fs.readFileSync(path.join(DIR, f)))).map(p => p[1]);
  check("the same files in " + home + " are byte for byte the same", !diff.length, diff.join(", "));
}
done();
