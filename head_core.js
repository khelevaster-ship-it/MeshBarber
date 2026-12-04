// Head core: is this a figure MeshBarber can put hair on, and where is its head? Reads only what GlbCore read from the
// file's own bytes (all eight weights, the joints, the bind matrices) and changes nothing in the file.
// A head MeshBarber can use is MakeHuman's: a body of 13,380 skin points (a MakeHuman or MPFB body, or one made with
// MeshTailor's New body), because the hair is tied to named points of that body (head/head_landmarks.json): the brow,
// the crown, the nape, the ears, the scalp for each hairline step. The head is turned into the hair's own frame,
// read from the head itself: x to the front (nape to brow), z up (chin to crown), y to the figure's left; metres.
// Plain JavaScript, no libraries: the same file runs in the page and in the checks (node).
(function headCoreSource(root) {
  "use strict";
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const NODE = typeof module !== "undefined" && module.exports;
  const G = NODE ? require("./glb_core.js") : root.GlbCore;
  const LM = NODE ? require("./head/head_landmarks.json") : root.MeshBarberLandmarks;
  const POINTS = 13380;
  const STEPS = ["full", "high", "receded", "horseshoe"];
  const STEP_NAMES = { full: "Full", high: "High", receded: "Receded", horseshoe: "Horseshoe" };

  // other skeleton families, known by their names, so a refusal can say what it found
  const FAMILIES = [
    ["Mixamo", /^mixamorig\d*[:_]/i],
    ["Rigify (Blender)", /^(DEF|ORG|MCH)-/],
    ["VRM", /^J_(Bip|Adj|Sec)_/],
    ["Character Creator", /^CC_Base_/],
    ["Daz", /^(lShldrBend|rShldrBend|lForearmBend|lHand|rHand)$/],
    ["Biped (3ds Max)", /^Bip0?\d/],
  ];
  const REPAIR_BODY = "Put the figure on a MakeHuman body in MeshTailor (New body) and export dressed.glb again.";

  // The skin's joints, read from the file: names, parents among the joints, world and bind matrices
  function skeletonOf(g) {
    const json = g.json, skins = json.skins || [];
    if (!skins.length) return null;
    const { parent: nodeParent, world } = G.nodeWorlds(json);
    const sk = skins[0], jn = sk.joints, J = jn.length, ibmAll = sk.inverseBindMatrices !== undefined ? g.accessor(sk.inverseBindMatrices) : null;
    const index = new Map(); jn.forEach((n, i) => index.set(n, i));
    const names = jn.map(n => (json.nodes[n].name || "") + ""), parent = new Int32Array(J), worldM = [], ibm = [];
    for (let i = 0; i < J; i++) {
      let p = nodeParent[jn[i]]; while (p >= 0 && !index.has(p)) p = nodeParent[p];
      parent[i] = p >= 0 ? index.get(p) : -1;
      worldM.push(world[jn[i]]);
      ibm.push(ibmAll ? Float64Array.from(ibmAll.subarray(i * 16, i * 16 + 16)) : G.identity());
    }
    const byName = new Map(); names.forEach((n, i) => byName.set(n, i));
    return { nodes: jn, names, parent, world: worldM, ibm, byName, count: J };
  }
  function familyOf(names) {
    if (BRK === "nofamily") return null;
    for (const [fam, re] of FAMILIES) if (names.filter(n => re.test(n)).length >= 5) return fam;
    return null;
  }
  // the skin where the file has it now: linear blend skinning with every weight a point has (eight in a MeshTailor body)
  function skinPoints(m, skel) {
    const n = m.n, out = new Float64Array(n * 3), M = skel.ibm.map((ibm, i) => G.mul(skel.world[i], ibm));
    for (let v = 0; v < n; v++) {
      const x = m.P[v * 3], y = m.P[v * 3 + 1], z = m.P[v * 3 + 2]; let sw = 0, ox = 0, oy = 0, oz = 0;
      for (let c = 0; c < m.k; c++) {
        const w = m.W[v * m.k + c]; if (!w) continue; const a = M[m.J[v * m.k + c]]; if (!a) continue; sw += w;
        ox += w * (a[0] * x + a[4] * y + a[8] * z + a[12]); oy += w * (a[1] * x + a[5] * y + a[9] * z + a[13]); oz += w * (a[2] * x + a[6] * y + a[10] * z + a[14]);
      }
      if (sw > 0 && Math.abs(sw - 1) > 1e-6) { ox /= sw; oy /= sw; oz /= sw; }
      out[v * 3] = ox; out[v * 3 + 1] = oy; out[v * 3 + 2] = oz;
    }
    return out;
  }
  function leadBone(m, v) {
    const acc = new Map(); let best = -1, bw = 0;
    for (let c = 0; c < m.k; c++) { const w = m.W[v * m.k + c]; if (!w) continue; const j = m.J[v * m.k + c], t = (acc.get(j) || 0) + w; acc.set(j, t); if (t > bw) { bw = t; best = j; } }
    return best;
  }
  function unevenScale(m) {
    const a = Math.hypot(m[0], m[1], m[2]), b = Math.hypot(m[4], m[5], m[6]), c = Math.hypot(m[8], m[9], m[10]);
    const lo = Math.min(a, b, c), hi = Math.max(a, b, c); return lo <= 0 || hi / lo > 1.02;
  }

  // small vector helpers on [x, y, z]
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mean = (W, idx) => { const s = [0, 0, 0]; for (const i of idx) { s[0] += W[i * 3]; s[1] += W[i * 3 + 1]; s[2] += W[i * 3 + 2]; } return s.map(x => x / idx.length); };

  // The hair's frame. Up is the file's up (glTF's +y: hair hangs the way the file says is down, whatever the head's
  // tilt); the front is read from the head (nape to brow, laid flat), so a figure turned any way about its up still
  // gets its hair on the right way round; left = up x front. The break frontz takes the file's +z as the front.
  function headFrame(W) {
    const z = [0, 1, 0];
    if (BRK === "frontz") return { x: [0, 0, 1], y: [1, 0, 0], z };
    const p = k => mean(W, [LM.points[k]]);
    let f = sub(p("brow"), p("nape")); f = unit(sub(f, z.map(c => c * dot(f, z))));
    return { x: f, y: cross(z, f), z };
  }
  function triArea(V, F, keep) {
    let a = 0;
    for (let t = 0; t < F.length; t += 3) {
      const i = F[t], j = F[t + 1], k = F[t + 2]; if (keep && !(keep[i] && keep[j] && keep[k])) continue;
      const e1 = [V[j * 3] - V[i * 3], V[j * 3 + 1] - V[i * 3 + 1], V[j * 3 + 2] - V[i * 3 + 2]], e2 = [V[k * 3] - V[i * 3], V[k * 3 + 1] - V[i * 3 + 1], V[k * 3 + 2] - V[i * 3 + 2]];
      a += len(cross(e1, e2)) / 2;
    }
    return a;
  }

  // The whole reading of a figure for the card. rules: skeleton_rules.json (the 121 bones and their kinds).
  // Returns { ok, title, say: [lines], repair, head: { V (metres, the hair's frame), F, frame, toMetres, scale, steps }, ... }
  function readFigure(bytes, rules) {
    let g; try { g = G.parse(bytes); } catch (e) { return { ok: false, title: "Can't read this file", repair: e.message }; }
    const meshes = G.skinnedMeshes(g), skel = skeletonOf(g);
    if (!skel || !meshes.length) return { ok: false, title: "This file has no bones", repair: "In MeshTailor, tick Export with the body's bones (Display card), then export dressed.glb again.", g };
    const fam = familyOf(skel.names);
    if (fam) return { ok: false, title: "This is a " + fam + " skeleton", repair: "MeshBarber works on the game skeleton (the Unreal mannequin's names). " + REPAIR_BODY, g, skel };
    const need = ["head", "neck_01", "spine_03", "pelvis"], missing = need.filter(n => !skel.byName.has(n));
    if (missing.length) return { ok: false, title: "Not the game skeleton", repair: "The head needs the bones " + missing.join(", ") + ". " + REPAIR_BODY, g, skel };
    const all = rules && rules.bones && skel.count === rules.bones.length && rules.bones.every(b => skel.byName.has(b.name));
    const hb = skel.byName.get("head");
    if (unevenScale(skel.world[hb])) return { ok: false, title: "The head bone is stretched unevenly", repair: "The bone head is scaled more one way than another, so hair cannot follow it. Export dressed.glb from MeshTailor again (its bones are never scaled).", g, skel };
    // the body: MakeHuman's 13,380 skin points (the clothes are other meshes)
    const body = meshes.find(m => m.n === POINTS && (BRK === "anybody" || /body|human/i.test(m.name) || meshes.filter(x => x.n === POINTS).length === 1))
      || (BRK === "anybody" ? meshes.slice().sort((a, b) => b.n - a.n)[0] : null);
    if (!body) {
      const big = meshes.slice().sort((a, b) => b.n - a.n)[0];
      return { ok: false, title: "This head is not on MakeHuman's points", repair: "MeshBarber ties hair to named points of MakeHuman's body (13,380 points); the largest skinned mesh here has " + big.n.toLocaleString("en") + ". If the body was left out of the export, tick Export includes the body in MeshTailor. Otherwise " + REPAIR_BODY.charAt(0).toLowerCase() + REPAIR_BODY.slice(1), g, skel };
    }
    const Wd = skinPoints(body, skel);
    // where the file's units are not metres, the head is read in metres (the figure's height tells)
    let lo = Infinity, hi = -Infinity; const fr0 = headFrame(Wd); // fr0.z is the file's up
    for (let v = 0; v < body.n; v++) { const h = Wd[v * 3] * fr0.z[0] + Wd[v * 3 + 1] * fr0.z[1] + Wd[v * 3 + 2] * fr0.z[2]; if (h < lo) lo = h; if (h > hi) hi = h; }
    const tall = hi - lo, units = [1, 0.01, 0.001].find(u => tall * u > 0.3 && tall * u < 3);
    if (!units) return { ok: false, title: "Can't tell this file's units", repair: "The figure is " + tall.toPrecision(3) + " units tall, which is not a person in metres, centimetres or millimetres. Export dressed.glb from MeshTailor again (it writes metres).", g, skel };
    const unitsNote = units === 0.01 ? "The file is in centimetres; the hair is made in metres and scaled back." : units === 0.001 ? "The file is in millimetres; the hair is made in metres and scaled back." : "";
    // the head in the hair's frame: x front, y left, z up, metres. The origin stays the file's own, so a figure
    // standing at its origin reads as the offline test heads do.
    const fr = headFrame(Wd), V = new Float64Array(body.n * 3);
    for (let v = 0; v < body.n; v++) { const p = [Wd[v * 3], Wd[v * 3 + 1], Wd[v * 3 + 2]]; V[v * 3] = dot(p, fr.x) * units; V[v * 3 + 1] = dot(p, fr.y) * units; V[v * 3 + 2] = dot(p, fr.z) * units; }
    const at = k => { const i = LM.points[k]; return [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]]; };
    // is this really MakeHuman's head? Its named points must sit where a head has them: the crown on top, the brow in
    // front of the nape, the ears either side, the chin below the brow, at a head's size
    const brow = at("brow"), chin = at("chin"), crown = at("crown"), nape = at("nape");
    const earL = mean(V, LM.ear_l), earR = mean(V, LM.ear_r), headH = crown[2] - chin[2], depth = brow[0] - nape[0], earW = earL[1] - earR[1];
    const shaped = headH > 0.09 && headH < 0.4 && depth > 0.08 && depth < 0.35 && earW > 0.08 && earW < 0.3 && brow[2] > chin[2] && crown[2] > brow[2] && Math.abs(earL[0] - earR[0]) < 0.05;
    if (!shaped && BRK !== "anybody") return { ok: false, title: "This head is not on MakeHuman's points", repair: "The body has 13,380 points, but they are not in MakeHuman's order (the brow, crown and ears are not where a head has them). " + REPAIR_BODY, g, skel };
    // the scalp follows the head bone (the hair will hang on it)
    let onHead = 0; for (const i of LM.hair_regions.full) if (leadBone(body, i) === hb) onHead++;
    const headShare = onHead / LM.hair_regions.full.length;
    if (headShare < 0.9) return { ok: false, title: "The scalp does not follow the head bone", repair: "Only " + Math.round(headShare * 100) + "% of the scalp moves with the head bone, so hair would come off the head when it turns. Export dressed.glb from MeshTailor again (its body follows the game skeleton).", g, skel };
    // the hairline steps: which body points each covers, nested (every step lies inside the one before)
    const steps = {};
    for (const s of STEPS) { const keep = new Uint8Array(body.n); for (const i of LM.hair_regions[s]) keep[i] = 1; steps[s] = { points: LM.hair_regions[s], area: triArea(V, body.T, keep) }; }
    const scale = headH / 0.216; // 1 = the middle adult head (21.6 cm chin to crown)
    const say = [];
    say.push((all ? "The game skeleton (121 bones), " : "The head bones of the game skeleton, ") + "and MakeHuman's head: " + (headH * 100).toFixed(1) + " cm chin to crown.");
    say.push("Skull " + (earW * 100).toFixed(1) + " cm across the ears, " + (depth * 100).toFixed(1) + " cm brow to nape; the scalp follows the head bone.");
    if (unitsNote) say.push(unitsNote);
    if (scale < 0.85) say.push("A small head (" + Math.round(scale * 100) + "% of an adult's): the hair is made to its size.");
    return { ok: true, title: "MakeHuman's head", say, g, skel, meshes, body, headBone: hb, all,
      head: { V, F: body.T, frame: fr, units, scale, steps, brow, chin, crown, nape, height: headH, width: earW, depth, world: Wd } };
  }

  const api = { POINTS, STEPS, STEP_NAMES, FAMILIES, LM, skeletonOf, familyOf, skinPoints, headFrame, readFigure };
  if (NODE) module.exports = api;
  if (root) root.HeadCore = api;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
