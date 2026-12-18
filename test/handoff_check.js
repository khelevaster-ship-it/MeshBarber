// The swing hand-off's own data check (version 2), copied word for word from MeshTailor's rig_core.js checkHandoff
// (main at 740c625, PR 35, 18 Dec 2026), so MeshBarber's files pass the same check as MeshTailor's and the game's
// importer. If MeshTailor changes it, copy it again (or, once it lives in a shared file, sync and pin that instead).
"use strict";
function checkHandoff(h) {
  const bad = [], num = v => typeof v === "number" && isFinite(v), len2 = v => v && num(v.m) && num(v.body) && v.m > 0 && v.body > 0;
  if (!h || h.version !== 2) return ["not version 2"];
  if (!num(h.bodyUnit) || h.bodyUnit <= 0) bad.push("bodyUnit");
  if (!h.frame || h.frame.front !== "+x" || h.frame.left !== "+y" || h.frame.up !== "+z") bad.push("frame");
  const caps = h.capsules || []; if (!caps.length) bad.push("no capsules");
  caps.forEach(c => { if (!c.name || !c.from || !c.to || !len2(c.radius)) bad.push("capsule " + c.name); });
  const groups = new Set(["skirt", "sleeve", "hair", "beard"]), seen = new Set();
  (h.chains || []).forEach(c => { const w = "chain " + c.name;
    if (!c.name || seen.has(c.name)) bad.push(w + ": name"); seen.add(c.name);
    if (!groups.has(c.group)) bad.push(w + ": group");
    if (!Array.isArray(c.bones) || !c.bones.length || c.bones.some(b => typeof b !== "string")) bad.push(w + ": bones");
    for (const k of ["stiffness", "damping", "gravity", "wind", "cone"]) if (!num(c[k]) || c[k] < 0) bad.push(w + ": " + k);
    if (num(c.cone) && (c.cone <= 0 || c.cone > 180)) bad.push(w + ": cone range");
    if (!Array.isArray(c.joints) || c.joints.length !== (c.bones || []).length) bad.push(w + ": joints");
    else c.joints.forEach((j, k) => { if (!len2(j.radius)) bad.push(w + ": joint " + k + " radius"); if (j.clearance !== null && (!Array.isArray(j.clearance) || j.clearance.length !== caps.length)) bad.push(w + ": joint " + k + " clearance"); }); });
  if (!(h.chains || []).length) bad.push("no chains");
  return bad;
}
module.exports = { checkHandoff };
