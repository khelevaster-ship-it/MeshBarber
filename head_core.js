// Head core: is this a figure MeshBarber can put hair on, and where is its head? Reads only what GlbCore read from the
// file's own bytes (all eight weights, the joints, the bind matrices) and changes nothing in the file.
// A head MeshBarber can use is MakeHuman's: a body of 13,380 skin points (a MakeHuman or MPFB body, or one made with
// MeshTailor's New body), because the hair is tied to named points of that body (head/head_landmarks.json): the brow,
// the crown, the nape, the ears, the scalp for each hairline step. A body MeshTailor saved has a few hundred points more
// after those (the base of each thumb made finer; the old points keep their numbers): only the first 13,380 are read.
// The head is turned into the hair's own frame, read from the head itself: x to the front (nape to brow), z up (chin to crown), y to the figure's left; metres.
// Plain JavaScript, no libraries: the same file runs in the page and in the checks (node).
(function headCoreSource(root) {
  "use strict";
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const NODE = typeof module !== "undefined" && module.exports;
  const G = NODE ? require("./glb_core.js") : root.GlbCore;
  const LM = NODE ? require("./head/head_landmarks.json") : root.MeshBarberLandmarks;
  const AH = NODE ? require("./head/any_head.js") : root.MeshBarberAnyHead, BD = NODE ? require("./hair/body_data.js") : root.MeshBarberBodyData;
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
  function skeletonOf(g, which) {
    const json = g.json, skins = json.skins || [];
    if (!skins.length) return null;
    const { parent: nodeParent, world } = G.nodeWorlds(json);
    const sk = skins[which || 0], jn = sk.joints, J = jn.length, ibmAll = sk.inverseBindMatrices !== undefined ? g.accessor(sk.inverseBindMatrices) : null;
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
  // the skin where the file has it now: linear blend skinning with every weight a point has (eight in a MeshTailor body);
  // only the first so many points when a count is given
  function skinPoints(m, skel, count) {
    const n = count || m.n, out = new Float64Array(n * 3), M = skel.ibm.map((ibm, i) => G.mul(skel.world[i], ibm));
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

  // The head in a body's 13,380 points as they stand in the file (Wd): the file's units, the head in the hair's frame, its
  // named places and sizes, and whether those sit where a person's head has them
  function headIn(Wd) {
    const n = Wd.length / 3, fr = headFrame(Wd); // fr.z is the file's up
    // where the file's units are not metres, the head is read in metres (the figure's height tells)
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < n; v++) { const h = Wd[v * 3] * fr.z[0] + Wd[v * 3 + 1] * fr.z[1] + Wd[v * 3 + 2] * fr.z[2]; if (h < lo) lo = h; if (h > hi) hi = h; }
    const tall = hi - lo, units = [1, 0.01, 0.001].find(u => tall * u > 0.3 && tall * u < 3); if (!units) return { tall, fr, shaped: false };
    // the head in the hair's frame: x front, y left, z up, metres. The origin stays the file's own, so a figure
    // standing at its origin reads as the offline test heads do.
    const V = new Float64Array(n * 3);
    for (let v = 0; v < n; v++) { const p = [Wd[v * 3], Wd[v * 3 + 1], Wd[v * 3 + 2]]; V[v * 3] = dot(p, fr.x) * units; V[v * 3 + 1] = dot(p, fr.y) * units; V[v * 3 + 2] = dot(p, fr.z) * units; }
    const at = k => { const i = LM.points[k]; return [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]]; };
    // is this really MakeHuman's head? Its named points must sit where a head has them: the crown on top, the brow in
    // front of the nape, the ears either side, the chin below the brow, at a head's size
    const brow = at("brow"), chin = at("chin"), crown = at("crown"), nape = at("nape");
    const earL = mean(V, LM.ear_l), earR = mean(V, LM.ear_r), headH = crown[2] - chin[2], depth = brow[0] - nape[0], earW = earL[1] - earR[1];
    const shaped = headH > 0.09 && headH < 0.4 && depth > 0.08 && depth < 0.35 && earW > 0.08 && earW < 0.3 && brow[2] > chin[2] && crown[2] > brow[2] && Math.abs(earL[0] - earR[0]) < 0.05;
    return { tall, units, fr, V, brow, chin, crown, nape, headH, depth, earW, shaped };
  }

  // The whole reading of a figure for the card. rules: skeleton_rules.json (the 121 bones and their kinds).
  // Returns { ok, title, say: [lines], repair, head: { V (metres, the hair's frame), F, frame, toMetres, scale, steps }, ... }
  // For a Mixamo character also: any (its head was found by shape), worn (what is on its head already), and in head: origin
  // (the head's middle line in the hair's frame), on (which of the 13,380 points are the head's) and near (its real skin)
  function readFigure(bytes, rules) {
    let g; try { g = G.parse(bytes); } catch (e) { return { ok: false, title: "Can't read this file", repair: e.message }; }
    const meshes = G.skinnedMeshes(g), skel = skeletonOf(g);
    if (!skel || !meshes.length) return { ok: false, title: "This file has no bones", repair: "In MeshTailor, tick Export with the body's bones (Display card), then export dressed.glb again.", g };
    const mix = mixamoBones(skel.names); if (mix) return readMixamo(g, meshes, skel, mix);
    const fam = familyOf(skel.names);
    if (fam === "Mixamo") return { ok: false, title: "This is a Mixamo skeleton with bones missing", repair: "MeshBarber needs Mixamo's bones Hips, Spine, Head, both arms and both legs. Export the character again as .glb with its whole skeleton.", g, skel };
    if (fam) return { ok: false, title: "This is a " + fam + " skeleton", repair: "MeshBarber works on the game skeleton (the Unreal mannequin's names) and on Mixamo's. " + REPAIR_BODY, g, skel };
    const need = ["head", "neck_01", "spine_03", "pelvis"], missing = need.filter(n => !skel.byName.has(n));
    if (missing.length) return { ok: false, title: "Not the game skeleton", repair: "The head needs the bones " + missing.join(", ") + ". " + REPAIR_BODY, g, skel };
    // (every bone of the game skeleton; a body from today's MeshTailor has more after them: the palms, the swing and hair slots)
    const all = rules && rules.bones && rules.bones.every(b => skel.byName.has(b.name));
    const hb = skel.byName.get("head");
    if (unevenScale(skel.world[hb])) return { ok: false, title: "The head bone is stretched unevenly", repair: "The bone head is scaled more one way than another, so hair cannot follow it. Export dressed.glb from MeshTailor again (its bones are never scaled).", g, skel };
    // the body: the skinned mesh whose first 13,380 points are MakeHuman's; the clothes are other meshes, some of them
    // with more points than a body. When MeshTailor saves a figure it makes the base of each thumb finer (a few hundred
    // points after the old ones) and puts the skin hidden under the clothes in a second mesh on the same points: of two
    // such meshes the body is the one that draws the scalp
    const exact = meshes.find(m => m.n === POINTS && (/body|human/i.test(m.name) || meshes.filter(x => x.n === POINTS).length === 1));
    const able = meshes.filter(m => m.n === POINTS || (m.n > POINTS && BRK !== "finerbody")).filter(m => headIn(skinPoints(m, skel, POINTS)).shaped);
    const scalp = new Set(LM.hair_regions.full), drawn = m => { let k = 0; for (let t = 0; t < m.T.length; t += 3) if (scalp.has(m.T[t]) && scalp.has(m.T[t + 1]) && scalp.has(m.T[t + 2]) && leadBone(m, m.T[t]) === hb) k++; return k; };
    const body = BRK === "anybody" ? exact || meshes.slice().sort((a, b) => b.n - a.n)[0] : BRK === "hiddenbody" ? able[0] || exact : able.map(m => [drawn(m), m]).sort((a, b) => b[0] - a[0]).map(e => e[1])[0] || exact;
    if (!body) {
      const big = meshes.slice().sort((a, b) => b.n - a.n)[0];
      return { ok: false, title: "This head is not on MakeHuman's points", repair: "MeshBarber ties hair to named points of MakeHuman's body (13,380 points); the largest skinned mesh here has " + big.n.toLocaleString("en") + ". If the body was left out of the export, tick Export includes the body in MeshTailor. Otherwise " + REPAIR_BODY.charAt(0).toLowerCase() + REPAIR_BODY.slice(1), g, skel };
    }
    const Wd = skinPoints(body, skel, Math.min(POINTS, body.n)), n = Wd.length / 3, h = headIn(Wd), { units, V, brow, chin, crown, nape, earW, depth, headH } = h;
    if (!units) return { ok: false, title: "Can't tell this file's units", repair: "The figure is " + h.tall.toPrecision(3) + " units tall, which is not a person in metres, centimetres or millimetres. Export dressed.glb from MeshTailor again (it writes metres).", g, skel };
    const unitsNote = units === 0.01 ? "The file is in centimetres; the hair is made in metres and scaled back." : units === 0.001 ? "The file is in millimetres; the hair is made in metres and scaled back." : "";
    if (!h.shaped && BRK !== "anybody") return { ok: false, title: "This head is not on MakeHuman's points", repair: "The body has 13,380 points, but they are not in MakeHuman's order (the brow, crown and ears are not where a head has them). " + REPAIR_BODY, g, skel };
    const F = body.T.filter((_, i, T) => { const t = i - i % 3; return T[t] < n && T[t + 1] < n && T[t + 2] < n; }); // its triangles on MakeHuman's points
    // the scalp follows the head bone (the hair will hang on it)
    let onHead = 0; for (const i of LM.hair_regions.full) if (leadBone(body, i) === hb) onHead++;
    const headShare = onHead / LM.hair_regions.full.length;
    if (headShare < 0.9) return { ok: false, title: "The scalp does not follow the head bone", repair: "Only " + Math.round(headShare * 100) + "% of the scalp moves with the head bone, so hair would come off the head when it turns. Export dressed.glb from MeshTailor again (its body follows the game skeleton).", g, skel };
    // the hairline steps: which body points each covers, nested (every step lies inside the one before)
    const steps = {};
    for (const s of STEPS) { const keep = new Uint8Array(n); for (const i of LM.hair_regions[s]) keep[i] = 1; steps[s] = { points: LM.hair_regions[s], area: triArea(V, F, keep) }; }
    const scale = headH / 0.216; // 1 = the middle adult head (21.6 cm chin to crown)
    const say = [];
    say.push((all ? "The game skeleton (" + skel.count + " bones), " : "The head bones of the game skeleton, ") + "and MakeHuman's head: " + (headH * 100).toFixed(1) + " cm chin to crown.");
    say.push("Skull " + (earW * 100).toFixed(1) + " cm across the ears, " + (depth * 100).toFixed(1) + " cm brow to nape; the scalp follows the head bone.");
    if (unitsNote) say.push(unitsNote);
    if (scale < 0.85) say.push("A small head (" + Math.round(scale * 100) + "% of an adult's): the hair is made to its size.");
    return { ok: true, title: "MakeHuman's head", say, g, skel, meshes, body, headBone: hb, all,
      head: { V, F, frame: h.fr, origin: [0, 0, 0], units, scale, steps, brow, chin, crown, nape, height: headH, width: earW, depth, world: Wd } };
  }

  // ---------- a Mixamo character: any head, on Mixamo's own bones ----------
  // Mixamo's bone for each bone of the game skeleton the hair, its swing and its export ask for (the first one present).
  // The names may carry Mixamo's prefix (mixamorig:Head, mixamorig1:Head) or none (Ready Player Me).
  const MIXAMO = {
    head: ["Head"], neck_01: ["Neck", "Neck1", "Head"], pelvis: ["Hips"], spine_01: ["Spine"], spine_02: ["Spine1", "Spine"],
    spine_03: ["Spine2", "Spine1", "Spine"], spine_04: ["Spine2", "Spine1", "Spine"],
    clavicle_l: ["LeftShoulder", "LeftArm"], clavicle_r: ["RightShoulder", "RightArm"], upperarm_l: ["LeftArm"], upperarm_r: ["RightArm"],
  };
  // game bone name -> the file's joint index; null when these are not Mixamo's bones
  function mixamoBones(names) {
    if (BRK === "nomixamo" || names.includes("neck_01")) return null;
    const at = new Map(); names.forEach((n, i) => { const k = n.replace(/^mixamorig\d*[:_]?/i, ""); if (!at.has(k)) at.set(k, i); });
    if (!["Hips", "Head", "LeftArm", "RightArm", "LeftUpLeg", "RightUpLeg"].every(k => at.has(k))) return null;
    const out = new Map(); for (const k in MIXAMO) { const f = MIXAMO[k].find(n => at.has(n)); if (f === undefined) return null; out.set(k, at.get(f)); } return out;
  }
  const REPAIR_MIX = "Open the character in Blender, stand it upright facing you in its rest pose, and export it again as .glb with its bones.";
  function readMixamo(g, meshes, skel, mix) {
    const no = (title, repair) => ({ ok: false, title, repair, g, skel }), pos = k => { const w = skel.world[mix.get(k)]; return [w[12], w[13], w[14]]; };
    const hb = mix.get("head"); skel.roles = mix; for (const [k, i] of mix) if (!skel.byName.has(k)) skel.byName.set(k, i);
    if (unevenScale(skel.world[hb])) return no("The head bone is stretched unevenly", "The bone " + skel.names[hb] + " is scaled more one way than another, so hair cannot follow it. In Blender, apply the scale to the character and its bones, then export the .glb again.");
    // the frame: up is the file's up; left from the two arms (a figure may face either way), the front square to both
    const z = [0, 1, 0], up = sub(pos("head"), pos("pelvis")); if (!(up[1] > 0.7 * len(up))) return no("This character is not standing up", "Its head is not above its hips. " + REPAIR_MIX);
    let y = sub(pos("upperarm_l"), pos("upperarm_r")); y = unit(sub(y, z.map(c => c * dot(y, z)))); if (BRK === "mixfront") y = [1, 0, 0]; const fr = { x: cross(y, z), y, z };
    // every mesh in the hair's frame, metres, the head's middle on the frame's own middle line
    const Ws = meshes.map(m => skinPoints(m, m.skin ? skeletonOf(g, m.skin) : skel)); let lo = Infinity, hi = -Infinity; for (const W of Ws) for (let i = 1; i < W.length; i += 3) { if (W[i] < lo) lo = W[i]; if (W[i] > hi) hi = W[i]; }
    const tall = hi - lo, units = [1, 0.01, 0.001].find(u => tall * u > 0.3 && tall * u < 3.5); if (!units) return no("Can't tell this file's units", "The character is " + tall.toPrecision(3) + " units tall, which is not a person in metres, centimetres or millimetres. Scale it to a person's height and export the .glb again.");
    const hp = pos("head"), origin = [0, BRK === "offmiddle" ? 0 : dot(hp, fr.y) * units, 0], toHair = p => [dot(p, fr.x) * units, dot(p, fr.y) * units - origin[1], dot(p, fr.z) * units];
    const Vs = Ws.map(W => { const o = new Float64Array(W.length); for (let i = 0; i < W.length; i += 3) { const q = toHair([W[i], W[i + 1], W[i + 2]]); o[i] = q[0]; o[i + 1] = q[1]; o[i + 2] = q[2]; } return o; });
    const joint = toHair(hp), neckJ = mix.get("neck_01");
    // the pieces that follow the head bone, each with how much of it does, whether it follows the neck too, and its area
    const jointOf = (m, v, j) => { let w = 0; const js = m.skin ? g.json.skins[m.skin].joints : skel.nodes; for (let c = 0; c < m.k; c++) if (js[m.J[v * m.k + c]] === skel.nodes[j]) w += m.W[v * m.k + c]; return w; };
    const list = [], rest = []; meshes.forEach((m, mi) => AH.pieces(Vs[mi], m.T).forEach(p => {
      let h = 0, nk = 0, top = 0; for (const v of p.points) { const a = jointOf(m, v, hb); h += a; if (neckJ !== hb) nk += jointOf(m, v, neckJ); if (a > 0.5) top++; }
      let area = 0; if (top) for (let t = 0; t < p.F.length; t += 3) if (jointOf(m, p.F[t], hb) > 0.5) { const V = Vs[mi], a = p.F[t] * 3, b = p.F[t + 1] * 3, c = p.F[t + 2] * 3; area += len(cross([V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]], [V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]])) / 2; }
      const e = { mi, V: Vs[mi], F: p.F, points: p.points, share: h / p.points.length, neck: nk, area }; (top ? list : rest).push(e);
    }));
    if (!list.length) return no("No head on the head bone", "No part of this character follows the bone " + skel.names[hb] + ", so hair would come off the head when it turns. Bind the head to its head bone and export the .glb again.");
    // which piece is the skin: the pattern is laid on each likely one (those that also follow the neck, and the biggest),
    // and the one it fits best is the head; a piece that follows the neck counts as a fifth closer (old hair and hats don't)
    const big = Math.max(...list.map(e => e.area)), order = list.slice().sort((a, b) => b.area - a.area), likely = BRK === "biggest" ? order.slice(0, 1) : order.filter((e, i) => i < 2 || (e.neck > 1 && e.area > 0.03 * big)).slice(0, 4);
    let skin = null, fit = null, best = Infinity; for (const e of likely) { const f = AH.read(e, joint, bodyTri()); if (!f) continue; const c = f.cost * (e.neck > 1 ? 0.8 : 1); if (c < best) { best = c; skin = e; fit = f; } }
    if (!fit) return no("Can't find this head's shape", "The skin on the bone " + skel.names[hb] + " is too small or too plain to be a head. " + REPAIR_MIX);
    if (!(fit.cost < MISFIT) && BRK !== "anyshape") return no("This does not look like a person's head", "MeshBarber lays a person's head over the character's to find its scalp, and it does not fit this one. Hair can go on a head with a person's shape, bald or with its old hair as a separate piece.");
    // what is on the head already: each other piece that follows the head, and whether it lies on the scalp
    const V = fit.V, at = k => { const i = LM.points[k]; return [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]]; }, brow = at("brow"), chin = at("chin"), crown = at("crown"), nape = at("nape"), earL = mean(V, LM.ear_l), earR = mean(V, LM.ear_r), headH = crown[2] - chin[2], scale = headH / 0.216;
    const worn = AH.worn(list.filter(e => e !== skin), fit, scale, skin).map((w, i) => Object.assign(w, { id: i, name: pieceName(g, meshes[w.piece.mi], w.kind) }));
    // a skull left out under old hair is guessed from the rest of the head; it is never let out through that hair
    const gap = AH.gap(fit, scale);
    if (fit.covered < 0.95 && BRK !== "bigskull") AH.under(worn.filter(w => w.kind === "scalp").map(w => w.piece), fit, scale);
    const close = gap && AH.close(gap, fit, scale, skin); // skin for what was left out under it (written by hair/export.js)
    // the surfaces the hair is kept clear of: everything but the things worn on the head, seen from outside
    const near = AH.samples([skin].concat(list.filter(e => e !== skin && !worn.some(w => w.piece === e)), rest), { c: [joint[0], 0, joint[2] - 0.1 * scale], r: 0.55 * scale }, 0.008 * scale);
    // the pattern's points below the neck take places on the figure's own body (never lit, never measured as skin)
    const low = []; for (let i = 0; i < near.of.length; i++) if (near.P[i * 3 + 2] < chin[2] - 0.05 * scale) low.push(i);
    const src = low.length ? low : near.of.map((_, i) => i); let k = 0; for (let i = 0; i < POINTS; i++) if (!fit.on[i]) { const j = src[Math.floor((k++ * 0.6180339887) % 1 * src.length)]; for (let c = 0; c < 3; c++) V[i * 3 + c] = near.P[j * 3 + c]; }
    const World = new Float64Array(POINTS * 3), back = p => { const q = [p[0] / units, (p[1] + origin[1]) / units, p[2] / units]; return [0, 1, 2].map(c => q[0] * fr.x[c] + q[1] * fr.y[c] + q[2] * fr.z[c]); };
    for (let i = 0; i < POINTS; i++) World.set(back([V[i * 3], V[i * 3 + 1], V[i * 3 + 2]]), i * 3);
    const F = bodyTri(), steps = {}; for (const s of STEPS) { const keep = new Uint8Array(POINTS); for (const i of LM.hair_regions[s]) keep[i] = 1; steps[s] = { points: LM.hair_regions[s], area: triArea(V, F, keep) }; }
    const body = meshes[skin.mi], say = ["A Mixamo character: its head found, " + (headH * 100).toFixed(1) + " cm chin to crown.", "The hair hangs on its own bone " + skel.names[hb] + "; its scalp, ears and chin are read from its shape."];
    if (fit.covered < 0.9) say.push("Only " + Math.round(fit.covered * 100) + "% of the scalp is there (the rest was left out under its old hair), so " + (close ? "MeshBarber closes the head with skin of its own colour." : "the hair closes the gap."));
    if (fit.cost > ODD) say.push("This head is not much like a person's, so the hair may sit oddly on it.");
    if (units !== 1) say.push("The file is in " + (units === 0.01 ? "centimetres" : "millimetres") + "; the hair is made in metres and scaled back.");
    return { ok: true, any: true, title: "A Mixamo character", say, g, skel, meshes, body, headBone: hb, all: false, worn, close,
      head: { V, F, frame: fr, origin, units, scale, steps, brow, chin, crown, nape, height: headH, width: earL[1] - earR[1], depth: brow[0] - nape[0], world: World, on: fit.on, near: { P: near.P, N: near.N }, fit: { cost: fit.cost, off: fit.off, covered: fit.covered } } };
  }
// how far the pattern may lie from the skin (middle distance, metres at a grown head's size): a person's head, a cartoon
  // one and a helmet all lie within 0.0055; past ODD the card warns, past MISFIT the head is refused
  const ODD = 0.0058, MISFIT = 0.0075;
  let TRI = null; function bodyTri() { if (TRI) return TRI; const b = NODE ? Buffer.from(BD.tri, "base64") : Uint8Array.from(atob(BD.tri), ch => ch.charCodeAt(0)), u = new Uint8Array(b.length); u.set(b); return (TRI = Uint32Array.from(new Uint16Array(u.buffer))); }
  const KINDS = { scalp: "on the scalp", beard: "on the chin and lip" };
  function pieceName(g, m, kind) { const p = g.json.meshes[m.mesh].primitives[m.primitive], mt = p.material !== undefined && (g.json.materials[p.material].name || ""); return (mt || m.name || "a piece").replace(/[_:]+/g, " ") + ", " + KINDS[kind]; }

  const api = { POINTS, STEPS, STEP_NAMES, FAMILIES, LM, skeletonOf, familyOf, skinPoints, headFrame, readFigure };
  if (NODE) module.exports = api;
  if (root) root.HeadCore = api;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
