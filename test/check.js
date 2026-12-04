// The checks' common bits: PASS/FAIL lines and the exit code. A check file lists its breaks in BREAKS: each names a
// feature that MESHBARBER_BREAK=<name> undoes on purpose; node test/prove.js runs every file under each of its breaks
// and every one must fail.
"use strict";
let fails = 0, passes = 0;
function check(name, ok, info) { if (ok) passes++; else fails++; console.log((ok ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); }
function done() { console.log(passes + " pass, " + fails + " fail" + (process.env.MESHBARBER_BREAK ? "  (break " + process.env.MESHBARBER_BREAK + ")" : "")); process.exit(fails ? 1 : 0); }
module.exports = { check, done };
