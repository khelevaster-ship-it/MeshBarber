// Export (plan stage 5): the hair written into the figure's own file, and a hair-only file.
//   figureFile: the figure's .glb with the hair added. Nothing already in the file is rewritten: its accessors, buffer
//     views, pictures, materials, meshes, skins, bones and their matrices keep their indices and bytes; the hair's data
//     is appended after them. The only edits to the file's description: the head bone's children (the first bone of
//     each hair chain), the scene's top nodes (the hair's meshes), the buffer's length and the file's extras, which also
//     say how to take the hair off again (hairOff).
//   hairFile: the hair alone, on a bone named "head" placed where the figure's head bone is, with the same hair bones:
//     for an engine that adds hair to a figure by bone name (a socket or a leader pose).
// The hair is skinned: each part a mesh with JOINTS_0 / WEIGHTS_0 on a skin of its own, whose joints are the
// body's skin's joints in the same order (so an engine reading either skin gets one skeleton) and then the hair bones.
// The hair bones (hair/rig.js) are children of the head bone, at most 16, named hair_<sort>_<side>_<nn>.
(function exportSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const req = (p, g) => (NODE ? require(p) : root[g]);
  const G = req("../glb_core.js", "GlbCore"), GO = req("./glb_out.js", "MeshBarberGlbOut"), RIG = req("./rig.js", "MeshBarberRig");
  const SW = req("./spring.js", "MeshBarberSpring"), CR = req("./crowd.js", "MeshBarberCrowd");
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";

  // ---------- the strand picture as a PNG (the caller deflates; Node's zlib and the browser's CompressionStream both
  // make the zlib stream a PNG holds) ----------
  function pngScanlines(rgba, w, h) { const o = new Uint8Array((w * 4 + 1) * h); for (let y = 0; y < h; y++) { o[y * (w * 4 + 1)] = 0; o.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1); } return o; }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function pngFile(w, h, zdata) {
    const chunk = (type, data) => { const o = new Uint8Array(12 + data.length), dv = new DataView(o.buffer); dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i); o.set(data, 8); dv.setUint32(8 + data.length, crc(o.subarray(4, 8 + data.length))); return o; };
    const ih = new Uint8Array(13), dv = new DataView(ih.buffer); dv.setUint32(0, w); dv.setUint32(4, h); ih[8] = 8; ih[9] = 6;
    const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zdata), chunk("IEND", new Uint8Array(0))];
    let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }

  // ---------- small vector helpers (3) ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // the hair in the file's frame and units: points, normals, tangents (head.frame: the hair's axes in the file; units:
  // metres per file unit)
  function toFileFn(head) {
    const fr = head.frame, u = 1 / head.units;
    const dir = p => [p[0] * fr.x[0] + p[1] * fr.y[0] + p[2] * fr.z[0], p[0] * fr.x[1] + p[1] * fr.y[1] + p[2] * fr.z[1], p[0] * fr.x[2] + p[1] * fr.y[2] + p[2] * fr.z[2]];
    const og = head.origin || [0, 0, 0], at = p => dir([p[0] + og[0], p[1] + og[1], p[2] + og[2]]).map(x => x * u);
    const all = (A, f) => { const o = new Float32Array(A.length); for (let i = 0; i < A.length; i += 3) { const q = f([A[i], A[i + 1], A[i + 2]]); o[i] = q[0]; o[i + 1] = q[1]; o[i + 2] = q[2]; } return o; };
    return { dir, at, points: A => all(A, at), dirs: A => all(A, dir) };
  }

  // the made hair, skinned: parts (in the file's frame), its bones' world matrices (file frame) and per part its joints
  // (0 = the head bone, k = hair bone k-1) and weights. headWorld: the head bone's world matrix in the file.
  // crowd: the crowd level instead (hair/crowd.js: the solids alone, fewer triangles, the same bones and weights)
  function skinned(res, head, headWorld, crowd) {
    let parts = GO.hairParts(res.H, res).filter(p => p[3]); const R = RIG.rig(res, parts), T = toFileFn(head);
    if (crowd) { const c = CR.level(res, parts, R); parts = c.parts; R.weights = c.weights; }
    // a bone's world: at its root, +Y along the bone (what Blender and most engines expect), +X toward the hair's left
    // as near as square allows, and the head bone's own scale on each axis
    const sc = [0, 1, 2].map(c => Math.hypot(headWorld[c * 4], headWorld[c * 4 + 1], headWorld[c * 4 + 2]));
    const worlds = R.bones.map(b => {
      if (b.root) return Float64Array.from(headWorld); // hair_root sits on the head bone, square with it
      const o = T.at(b.head), Y = unit(T.dir(sub(b.tail, b.head))); let X = T.dir([0, 1, 0]); X = sub(X, Y.map(v => v * dot(X, Y)));
      if (Math.hypot(...X) < 1e-6) X = T.dir([1, 0, 0]); X = unit(X); const Z = cross(X, Y);
      const m = new Float64Array(16); for (let k = 0; k < 3; k++) { m[k] = X[k] * sc[0]; m[4 + k] = Y[k] * sc[1]; m[8 + k] = Z[k] * sc[2]; m[12 + k] = o[k]; } m[15] = 1; return m;
    });
    const out = parts.map(([name, V, F, e], i) => {
      const w = R.weights[i], P = T.points(V), Nn = T.dirs(e.N), o = { name, P, N: Nn, F: Uint32Array.from(F), C: Float32Array.from(e.C), J: w.J, W: w.W };
      if (e.uv) { o.uv = Float32Array.from(e.uv); const Tg = T.dirs(e.T), T4 = new Float32Array(Tg.length / 3 * 4); for (let k = 0; k < Tg.length / 3; k++) { T4[k * 4] = Tg[k * 3]; T4[k * 4 + 1] = Tg[k * 3 + 1]; T4[k * 4 + 2] = Tg[k * 3 + 2]; T4[k * 4 + 3] = 1; } o.T = T4; }
      return o;
    });
    if (BRK === "noweights") for (const p of out) { p.J.fill(0); p.W.fill(0); for (let k = 0; k < p.W.length; k += 4) p.W[k] = 1; }
    return { parts: out, rig: R, worlds };
  }

  // data appended to a .glb's binary chunk, each piece in its own buffer view
  function appender(json, bin) {
    const base = bin ? bin.length + ((4 - (bin.length % 4)) % 4) : 0, chunks = []; let len = base;
    json.bufferViews = json.bufferViews || []; json.accessors = json.accessors || [];
    const view = (bytes, target) => { while (len % 4) { chunks.push(new Uint8Array(1)); len++; } const v = { buffer: 0, byteOffset: len, byteLength: bytes.byteLength }; if (target) v.target = target; json.bufferViews.push(v); chunks.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)); len += bytes.byteLength; return json.bufferViews.length - 1; };
    const acc = (a, type, ct, target, extra) => {
      const w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type], e = Object.assign({ bufferView: view(a, target), componentType: ct, count: a.length / w, type }, extra || {});
      if (type === "VEC3" && target === 34962) { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], a[i + k]); mx[k] = Math.max(mx[k], a[i + k]); } e.min = mn; e.max = mx; }
      json.accessors.push(e); return json.accessors.length - 1;
    };
    const finish = () => { while (len % 4) { chunks.push(new Uint8Array(1)); len++; } const out = new Uint8Array(len); if (bin) out.set(bin); let o = base; for (const c of chunks) { out.set(c, o); o += c.length; } json.buffers = [{ byteLength: len }]; return out; };
    return { view, acc, finish };
  }

  // the hair's materials, pictures, meshes, nodes and skin added to json; jointOf(k): the skin's joint for the rig's
  // joint k; returns the hair's mesh node indices
  function addHair(json, A, sk, colour, png, joints, ibm, flow) {
    const off = k => (json[k] = json[k] || []).length;
    const mSolid = off("materials"); json.materials.push({ name: "hair_solid", pbrMetallicRoughness: { baseColorFactor: [...colour, 1], metallicFactor: 0, roughnessFactor: flow ? 0.9 : 0.75 }, doubleSided: true });
    // the strand picture and the cut-out cards' material only where there are cards (the crowd level has none)
    if (sk.parts.some(p => p.uv)) {
      const img = off("images"); json.images.push({ bufferView: A.view(png), mimeType: "image/png", name: "hair_strands" });
      const smp = off("samplers"); json.samplers.push({ wrapS: 33071, wrapT: 33071, magFilter: 9729, minFilter: 9987 });
      const tex = off("textures"); json.textures.push({ source: img, sampler: smp });
      json.materials.push({ name: "hair_cards", pbrMetallicRoughness: { baseColorFactor: [...colour, 1], baseColorTexture: { index: tex }, metallicFactor: 0, roughnessFactor: flow ? 0.7 : 0.45 }, alphaMode: "MASK", alphaCutoff: 0.5, doubleSided: true });
    }
    const skin = off("skins"); json.skins.push({ joints, inverseBindMatrices: A.acc(ibm, "MAT4", 5126) });
    if (json._skeleton !== undefined) { json.skins[skin].skeleton = json._skeleton; delete json._skeleton; }
    const nodes = [];
    for (const p of sk.parts) {
      const at = { POSITION: A.acc(p.P, "VEC3", 5126, 34962), NORMAL: A.acc(p.N, "VEC3", 5126, 34962), COLOR_0: A.acc(p.C, "VEC3", 5126, 34962) };
      if (p.uv) { at.TANGENT = A.acc(p.T, "VEC4", 5126, 34962); at.TEXCOORD_0 = A.acc(p.uv, "VEC2", 5126, 34962); }
      at.JOINTS_0 = A.acc(p.Jf, "VEC4", 5123, 34962); at.WEIGHTS_0 = A.acc(p.W, "VEC4", 5126, 34962);
      json.meshes = json.meshes || []; json.meshes.push({ name: p.name, primitives: [{ attributes: at, indices: A.acc(p.F, "SCALAR", 5125, 34963), material: mSolid + (p.uv ? 1 : 0) }] });
      json.nodes.push({ name: p.name, mesh: json.meshes.length - 1, skin }); nodes.push(json.nodes.length - 1);
    }
    return nodes;
  }

  // hair bone nodes added to json: hair_root under headNode (square with the head), each chain under hair_root (their
  // locals worked out from the parent's world); returns their indices, in the rig's bone order
  function addBones(json, sk, headNode, headWorld) {
    const idx = [], bones = sk.rig.bones;
    const add = (k, parent, pw) => {
      const W = sk.worlds[k], L = G.mul(G.invert(pw), W), n = Object.assign({ name: bones[k].name }, G.trsOf(L));
      if (BRK === "bonematrix") { delete n.translation; delete n.rotation; delete n.scale; n.matrix = Array.from(L); } // break: bones written as one matrix (no clip can move them)
      json.nodes.push(n); const ni = json.nodes.length - 1; idx[k] = ni;
      const pn = json.nodes[BRK === "bonesroot" ? headNode : parent]; pn.children = (pn.children || []).concat([ni]);
      return ni;
    };
    if (!bones.length) return idx;
    const rootNode = add(0, headNode, headWorld), rootW = sk.worlds[0];
    for (const c of sk.rig.chains) {
      let parent = rootNode, pw = rootW;
      c.bones.forEach(b => { const k = bones.indexOf(b); parent = add(k, parent, pw); pw = sk.worlds[k]; });
    }
    return idx;
  }
  const ibmOf = W => Float32Array.from(G.invert(W));

  // the body's own hair slots (MeshTailor's bodies since its PR 39 carry the shared skeleton's 18 as bare bones resting at
  // the head: hair_root under the head bone, each slot chain under it): name -> node, in order from hair_root down;
  // null for a body without them
  function slotsOf(json, hn) {
    const root = (json.nodes[hn].children || []).find(c => json.nodes[c].name === "hair_root");
    if (root === undefined || BRK === "noslotreuse") return null; // break: new hair bones added beside the body's own slots
    const out = new Map(), walk = i => { out.set(json.nodes[i].name, i); for (const c of json.nodes[i].children || []) if (/^hair_/.test(json.nodes[c].name || "") && json.nodes[c].mesh === undefined) walk(c); };
    walk(root); return out;
  }
  // the hair's bones put on the body's own slot nodes: each slot the hair uses moved to its bone's place; a slot it doesn't
  // use but that hangs below one it moved (a chain's spare end) kept where it was; every other slot left as it is.
  // Returns the slot node for each rig bone, in the rig's order.
  function placeSlots(json, sk, slots, hn, hw) {
    const bones = sk.rig.bones, idx = bones.map(b => slots.get(b.name)), lost = bones.filter((b, k) => idx[k] === undefined).map(b => b.name);
    if (lost.length) throw new Error("This body's hair slots are not the shared skeleton's: " + lost.join(", ") + " missing. Make the body again in MeshTailor.");
    const { world } = G.nodeWorlds(json), want = new Map(idx.map((ni, k) => [ni, sk.worlds[k]])), now = new Map(), moved = new Set();
    for (const ni of slots.values()) {
      const pi = (json.nodes.findIndex(nd => (nd.children || []).includes(ni))), pw = pi === hn ? hw : now.get(pi);
      const W = want.has(ni) ? want.get(ni) : world[ni]; now.set(ni, W);
      if (!want.has(ni) && !moved.has(pi)) continue; // nothing above it moved: left exactly as it is
      if (!want.has(ni) && BRK === "slotdrift") continue; // break: a chain's spare end left to ride with the bone above it
      const n = json.nodes[ni], L = G.mul(G.invert(pw), W); delete n.matrix; delete n.translation; delete n.rotation; delete n.scale;
      Object.assign(n, G.trsOf(L)); if (BRK === "bonematrix") { delete n.translation; delete n.rotation; delete n.scale; n.matrix = Array.from(L); }
      moved.add(ni);
    }
    return { idx, moved };
  }

  // the pieces to leave out of the figure (report.worn's ids): old hair and hats on the scalp, and an old beard where a
  // new one is grown, unless the caller says which
  function offOf(report, beard, off) { return off || (report.worn || []).filter(w => w.kind === "scalp" || beard).map(w => w.id); }
  // pieces taken off: their triangles left out of new lists of triangles for the mesh parts they are on (a part with
  // nothing left is dropped); every old accessor, point and weight stays in the file as it was
  function takeOff(json, A, report, off) {
    const by = new Map(); for (const w of report.worn || []) if (off.includes(w.id)) { const m = report.meshes[w.piece.mi], k = m.mesh + "/" + m.primitive; if (!by.has(k)) by.set(k, { m, gone: new Set() }); for (const v of w.piece.points) by.get(k).gone.add(v); }
    const empty = []; for (const { m, gone } of by.values()) {
      const F = []; for (let t = 0; t < m.T.length; t += 3) if (!gone.has(m.T[t])) F.push(m.T[t], m.T[t + 1], m.T[t + 2]);
      const pr = json.meshes[m.mesh].primitives[m.primitive]; if (F.length) pr.indices = A.acc(Uint32Array.from(F), "SCALAR", 5125, 34963); else empty.push([m.mesh, pr]);
    }
    for (const [mi, pr] of empty) { const M = json.meshes[mi]; if (M.primitives.length > 1) M.primitives.splice(M.primitives.indexOf(pr), 1); else json.nodes.forEach(n => { if (n.mesh === mi) { delete n.mesh; delete n.skin; delete n.weights; } }); }
  }
  // whether the figure needs skin where it has none (report.close): not while the old hair that covers the gap stays on
  function closes(report, off) { const w = (report.worn || []).filter(x => x.kind === "scalp"); return !!report.close && (!w.length || w.some(x => off.includes(x.id))); }
  // that skin added, as a mesh of its own on the body's skin: each point carried like the figure's skin at the gap's edge,
  // easing to the head bone alone away from it, and set down where the body's own points rest; all of it in the
  // one skin colour of the back of the neck (its spot of the skin's picture, and its tint)
  function addClose(json, A, fig, report) {
    const c = report.close, m = report.body, S = report.skel, T = toFileFn(report.head), hb = report.headBone, n = c.rim.length, M = S.world.map((w, j) => G.mul(w, S.ibm[j]));
    let W = c.rim.map((r, i) => { const o = new Map(); if (r) for (let q = 0; q < m.k; q++) { const w = m.W[c.foot[i] * m.k + q]; if (w) o.set(m.J[c.foot[i] * m.k + q], (o.get(m.J[c.foot[i] * m.k + q]) || 0) + w); } else o.set(hb, 1); return o; });
    for (let it = 0; it < 12; it++) W = W.map((o, i) => { if (c.rim[i]) return o; const a = new Map(), k = 1 / c.nb[i].length; for (const q of c.nb[i]) for (const [j, w] of W[q]) a.set(j, (a.get(j) || 0) + w * k); return a; });
    const J4 = new Uint16Array(n * 4), W4 = new Float32Array(n * 4), P = new Float64Array(n * 3), Q = new Float64Array(n * 3);
    W.forEach((o, i) => {
      const top = [...o].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4), sum = top.reduce((a, x) => a + x[1], 0), B = new Float64Array(16);
      top.forEach(([j, w], q) => { J4[i * 4 + q] = j; W4[i * 4 + q] = w / sum; for (let k = 0; k < 16; k++) B[k] += M[j][k] * w / sum; });
      const I = G.invert(B), p = T.at([c.P[i * 3], c.P[i * 3 + 1], c.P[i * 3 + 2]]), d = T.dir([c.N[i * 3], c.N[i * 3 + 1], c.N[i * 3 + 2]]);
      const u = unit([0, 1, 2].map(k => I[k] * d[0] + I[4 + k] * d[1] + I[8 + k] * d[2])); for (let k = 0; k < 3; k++) { P[i * 3 + k] = I[k] * p[0] + I[4 + k] * p[1] + I[8 + k] * p[2] + I[12 + k]; Q[i * 3 + k] = u[k]; }
    });
    // the colour: the skin's own material, plainly, every point at one spot of its picture
    const pr = fig.json.meshes[m.mesh].primitives[m.primitive], mt = (pr.material !== undefined && fig.json.materials[pr.material]) || {}, pb = mt.pbrMetallicRoughness || {}, old = (mt.extensions || {}).KHR_materials_pbrSpecularGlossiness || {};
    const tx = pb.baseColorTexture || old.diffuseTexture, uvA = tx && pr.attributes["TEXCOORD_" + (tx.texCoord || 0)], uv = uvA !== undefined && fig.accessor(uvA), flat = Object.assign({ metallicFactor: 0, roughnessFactor: 0.8 }, (pb.baseColorFactor || old.diffuseFactor) && { baseColorFactor: pb.baseColorFactor || old.diffuseFactor }, uv && { baseColorTexture: Object.assign({}, tx, { texCoord: 0 }) });
    (json.materials = json.materials || []).push({ name: "scalp_skin", pbrMetallicRoughness: flat, doubleSided: true });
    const col = pr.attributes.COLOR_0, C = col !== undefined && fig.accessor(col), cs = C && fig.size(col), spot = (X, k) => { const o = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) o[i * k + q] = X[c.tone * k + q]; return o; };
    const at = { POSITION: A.acc(Float32Array.from(P), "VEC3", 5126, 34962), NORMAL: A.acc(Float32Array.from(Q), "VEC3", 5126, 34962), JOINTS_0: A.acc(J4, "VEC4", 5123, 34962), WEIGHTS_0: A.acc(W4, "VEC4", 5126, 34962) };
    if (uv) at.TEXCOORD_0 = A.acc(spot(uv, 2), "VEC2", 5126, 34962); if (C) at.COLOR_0 = A.acc(spot(C, cs), cs === 4 ? "VEC4" : "VEC3", 5126, 34962);
    json.meshes.push({ name: "scalp_skin", primitives: [{ attributes: at, indices: A.acc(Uint32Array.from(c.F), "SCALAR", 5125, 34963), material: json.materials.length - 1 }] });
    json.nodes.push({ name: "scalp_skin", mesh: json.meshes.length - 1, skin: m.skin }); const sc = json.scenes[json.scene || 0]; sc.nodes = sc.nodes.concat([json.nodes.length - 1]);
  }
  // the figure without those pieces, its head closed where they covered no skin, nothing else changed (what the page shows
  // under the new hair)
  function bareFile(fig, report, off) { const json = JSON.parse(JSON.stringify(fig.json)), A = appender(json, fig.bin); takeOff(json, A, report, off); if (closes(report, off)) addClose(json, A, fig, report); return G.build(json, A.finish()); }

  // the figure file with the hair. off: see offOf. fig: parsed (G.parse) figure; report: head_core.readFigure's answer; res: the made
  // hair; png: the strand picture's PNG bytes
  function figureFile(fig, report, res, png, off) {
    const json = JSON.parse(JSON.stringify(fig.json)), { world } = G.nodeWorlds(fig.json), hn = report.skel.nodes[report.headBone], hw = world[hn];
    const bodySkin = fig.json.skins[report.body.skin], sk = skinned(res, report.head, hw);
    const A = appender(json, fig.bin), slots = sk.rig.bones.length ? slotsOf(json, hn) : null;
    const gone = offOf(report, res.beard, off); if (BRK !== "hatkept") takeOff(json, A, report, gone);
    if (closes(report, gone)) addClose(json, A, fig, report);
    let bones, joints, ibm;
    if (slots) {
      // the body's own slots: moved in place; every skin that lists a moved slot gets that row of its bind matrices
      // made new (the inverse of the slot's new place) so every importer finds one rest for it; nothing else changes
      const pl = placeSlots(json, sk, slots, hn, hw), W2 = G.nodeWorlds(json).world, rowsOf = (s, old) => {
        const m = Float32Array.from(old); if (BRK !== "slotbind") s.joints.forEach((j, r) => { if (pl.moved.has(j)) m.set(ibmOf(W2[j]), r * 16); }); return m; };
      json.skins.forEach((s, i) => { if (!s.joints.some(j => pl.moved.has(j))) return; s.inverseBindMatrices = A.acc(rowsOf(s, fig.accessor(fig.json.skins[i].inverseBindMatrices)), "MAT4", 5126); });
      bones = pl.idx; const extra = bones.filter(b => !bodySkin.joints.includes(b)); joints = bodySkin.joints.concat(extra);
      ibm = new Float32Array(joints.length * 16); ibm.set(rowsOf(bodySkin, fig.accessor(bodySkin.inverseBindMatrices)));
      extra.forEach((b, k) => ibm.set(ibmOf(W2[b]), (bodySkin.joints.length + k) * 16));
    } else {
      bones = addBones(json, sk, hn, hw); joints = bodySkin.joints.concat(bones);
      ibm = new Float32Array(joints.length * 16); ibm.set(Float32Array.from(fig.accessor(bodySkin.inverseBindMatrices)));
      sk.worlds.forEach((W, k) => ibm.set(ibmOf(W), (bodySkin.joints.length + k) * 16));
    }
    // the hair's points set down where the body's own rest: a file may keep them at another size or angle than its bones
    // stand (Mixamo's often lie down in centimetres), which the head's bind matrix undoes. Nothing to do where it doesn't.
    const HB = G.mul(hw, report.skel.ibm[report.headBone]);
    if (HB.some((x, k) => Math.abs(x - (k % 5 ? 0 : 1)) > 1e-4) && BRK !== "bindrest") {
      const I = G.invert(HB), mv = (V, st, w) => { for (let i = 0; i < V.length; i += st) { const p = [V[i], V[i + 1], V[i + 2]]; let q = [0, 1, 2].map(k => I[k] * p[0] + I[4 + k] * p[1] + I[8 + k] * p[2] + I[12 + k] * w); if (!w) q = unit(q); V[i] = q[0]; V[i + 1] = q[1]; V[i + 2] = q[2]; } };
      for (const p of sk.parts) { mv(p.P, 3, 1); mv(p.N, 3, 0); if (p.T) mv(p.T, 4, 0); }
      for (let r = bodySkin.joints.length; r < joints.length; r++) ibm.set(G.mul(ibm.slice(r * 16, r * 16 + 16), HB), r * 16);
    }
    const headJ = bodySkin.joints.indexOf(hn), jOf = bones.map(b => joints.indexOf(b));
    for (const p of sk.parts) { p.Jf = new Uint16Array(p.J.length); for (let i = 0; i < p.J.length; i++) p.Jf[i] = p.W[i] > 0 || i % 4 === 0 ? (p.J[i] === 0 ? headJ : jOf[p.J[i] - 1]) : 0; }
    if (bodySkin.skeleton !== undefined) json._skeleton = bodySkin.skeleton;
    const nodes = addHair(json, A, sk, res.colour, png, joints, ibm, res.flow);
    const sc = json.scenes[json.scene || 0]; sc.nodes = sc.nodes.concat(nodes);
    const swing = swingOf(report, res, sk);
    const bin = A.finish(); // (its length is written in json too)
    json.extras = Object.assign({}, json.extras || {}, { meshbarber: Object.assign(extrasOf(res, sk), { recipe: res.recipe, undo: undoOf(fig, json, bin.length) }) }, swing ? { swing } : {});
    if (BRK === "bodytouch") json.accessors[0].count = Math.max(1, json.accessors[0].count - 1); // break: an old accessor rewritten
    return { bytes: G.build(json, bin), bones: sk.rig.bones.map(b => b.name), chains: sk.rig.chains.map(c => c.name), parts: sk.parts.length, swing, slots: !!slots };
  }

  // ---------- and off again: a figure that comes back with MeshBarber's hair on it ----------
  // What figureFile writes in the file about its own work (extras.meshbarber.undo): where its entries lie in each list and
  // in the data (all in one stretch, since it only ever adds at the end), and the few older entries it changed, as they were.
  const LISTS = ["accessors", "bufferViews", "images", "samplers", "textures", "materials", "meshes", "skins", "nodes"];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function undoOf(fig, json, end) {
    const old = fig.json, n = (j, k) => (j[k] || []).length, size = fig.bin ? fig.bin.length : 0, u = { lists: {}, data: [size + ((4 - (size % 4)) % 4), end], nodes: {}, meshes: {}, binds: {}, swing: (old.extras && old.extras.swing) || null, plain: !old.extras };
    for (const k of LISTS) u.lists[k] = [n(old, k), n(json, k)];
    u.names = json.nodes.slice(n(old, "nodes")).map(x => x.name);
    old.nodes.forEach((a, i) => { const was = {}; for (const f of ["matrix", "translation", "rotation", "scale", "mesh", "skin", "weights"]) if (!same(a[f], json.nodes[i][f])) was[f] = a[f] === undefined ? null : a[f]; if (Object.keys(was).length) u.nodes[i] = was; });
    (old.meshes || []).forEach((m, i) => { if (!same(m.primitives, json.meshes[i].primitives)) u.meshes[i] = m.primitives; });
    (old.skins || []).forEach((s, i) => { if (s.inverseBindMatrices !== json.skins[i].inverseBindMatrices) u.binds[i] = s.inverseBindMatrices; });
    return u;
  }
  // The figure as it was before MeshBarber gave it hair, with whatever another tool has added since (a grip, a pose, a
  // prop): { bytes, recipe: the style file of the hair it had, or null }; null for a figure without MeshBarber's hair.
  function hairOff(bytes) {
    let g; try { g = G.parse(bytes); } catch (e) { return null; } // (what is wrong with the file is said when it is read)
    const mb = (g.json.extras || {}).meshbarber || null, u = mb && mb.undo, json = JSON.parse(JSON.stringify(g.json)), list = k => json[k] || []; if (BRK === "hairstays") return null;
    if (!u || !same(list("nodes").slice(...u.lists.nodes).map(x => x.name), u.names)) return offByName(g, mb);
    if (BRK !== "slotsaway") for (const i in u.nodes) for (const f in u.nodes[i]) if (u.nodes[i][f] === null) delete json.nodes[i][f]; else json.nodes[i][f] = u.nodes[i][f];
    for (const i in u.meshes) json.meshes[i].primitives = u.meshes[i];
    for (const i in u.binds) json.skins[i].inverseBindMatrices = u.binds[i];
    // the hair's own entries go, and what points past them moves up
    const to = k => { const [a, b] = u.lists[k]; return i => (i < a ? i : i < b ? undefined : i - (BRK === "offshift" ? 0 : b - a)); };
    const move = (o, f, k) => { if (!o || o[f] === undefined) return; const i = to(k)(o[f]); if (i === undefined) delete o[f]; else o[f] = i; }, all = (o, f, k) => { if (!o || !o[f]) return; o[f] = o[f].map(to(k)).filter(i => i !== undefined); if (!o[f].length) delete o[f]; };
    for (const k of LISTS) if (json[k]) { json[k].splice(u.lists[k][0], u.lists[k][1] - u.lists[k][0]); if (!json[k].length) delete json[k]; }
    for (const a of list("accessors")) { move(a, "bufferView", "bufferViews"); if (a.sparse) { move(a.sparse.indices, "bufferView", "bufferViews"); move(a.sparse.values, "bufferView", "bufferViews"); } }
    for (const m of list("images")) move(m, "bufferView", "bufferViews");
    for (const t of list("textures")) { move(t, "source", "images"); move(t, "sampler", "samplers"); for (const e of Object.values(t.extensions || {})) move(e, "source", "images"); }
    const retex = o => { if (o && typeof o === "object") for (const k in o) if (/Texture$/.test(k)) move(o[k], "index", "textures"); else retex(o[k]); }; list("materials").forEach(retex);
    for (const m of list("meshes")) for (const p of m.primitives) { for (const o of [p.attributes].concat(p.targets || [])) for (const f of Object.keys(o)) move(o, f, "accessors"); move(p, "indices", "accessors"); move(p, "material", "materials"); }
    for (const s of list("skins")) { move(s, "inverseBindMatrices", "accessors"); move(s, "skeleton", "nodes"); all(s, "joints", "nodes"); }
    for (const x of list("nodes")) { move(x, "mesh", "meshes"); move(x, "skin", "skins"); all(x, "children", "nodes"); }
    for (const s of list("scenes")) all(s, "nodes", "nodes");
    for (const a of list("animations")) { for (const s of a.samplers) { move(s, "input", "accessors"); move(s, "output", "accessors"); } for (const c of a.channels) move(c.target, "node", "nodes"); }
    const [from, end] = u.data, cut = end - from, bin = new Uint8Array(g.bin.length - cut); bin.set(g.bin.subarray(0, from)); bin.set(g.bin.subarray(end), from);
    for (const v of list("bufferViews")) if ((v.byteOffset || 0) >= end) v.byteOffset -= cut; json.buffers = [{ byteLength: bin.length }];
    delete json.extras.meshbarber; if (u.swing && BRK !== "skirtswing") json.extras.swing = u.swing; else delete json.extras.swing; if (u.plain && !Object.keys(json.extras).length) delete json.extras;
    return { bytes: G.build(json, bin), recipe: mb.recipe || null };
  }
  // the same where the file does not say (hair from before it did, or a file another program wrote again): the meshes known
  // by their names are left out, and a set of hair bones the body does not list as its own
  function offByName(g, mb) {
    const json = JSON.parse(JSON.stringify(g.json)), ours = (json.nodes || []).filter(n => n.mesh !== undefined && n.skin !== undefined && /^hair_(solid|cards)_/.test(n.name || "")); if (!ours.length || BRK === "oldhair") return null;
    for (const n of ours) { delete n.mesh; delete n.skin; }
    const root = json.nodes.findIndex(n => n.name === "hair_root"), held = root >= 0 && json.nodes.some(n => n.skin !== undefined && json.skins[n.skin].joints.includes(root)); if (root >= 0 && !held) for (const n of json.nodes) if ((n.children || []).includes(root)) { n.children = n.children.filter(c => c !== root); if (!n.children.length) delete n.children; }
    if (json.extras) { if (mb && mb.chains && mb.chains.length) delete json.extras.swing; delete json.extras.meshbarber; }
    return { bytes: G.build(json, g.bin), recipe: (mb && mb.recipe) || null };
  }

  // the hair alone, on a "head" bone where the figure's is (headWorld: its world matrix; from the figure's file)
  // crowd: the crowd level (the solids alone, at most 3,000 triangles of hair and 800 of beard, no cut-out cards)
  function hairFile(report, res, png, headWorld, crowd) {
    const hw = Float64Array.from(headWorld), sk = skinned(res, report.head, hw, crowd), json = { asset: { version: "2.0", generator: "MeshBarber" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [Object.assign({ name: BRK === "headname" ? "head" : report.skel.names[report.headBone] }, G.trsOf(hw))] };
    const A = appender(json, null), bones = addBones(json, sk, 0, hw), joints = [0].concat(bones);
    const ibm = new Float32Array(joints.length * 16); ibm.set(ibmOf(hw)); sk.worlds.forEach((W, k) => ibm.set(ibmOf(W), (k + 1) * 16));
    for (const p of sk.parts) p.Jf = Uint16Array.from(p.J);
    json._skeleton = 0;
    const nodes = addHair(json, A, sk, res.colour, png, joints, ibm, res.flow); json.scenes[0].nodes = json.scenes[0].nodes.concat(nodes);
    const swing = swingOf(report, res, sk);
    json.extras = Object.assign({ meshbarber: Object.assign(extrasOf(res, sk), { level: crowd ? "crowd" : "cast" }) }, swing ? { swing } : {});
    return { bytes: G.build(json, A.finish()), bones: sk.rig.bones.map(b => b.name), parts: sk.parts.length, swing, tris: sk.parts.reduce((a, p) => a + p.F.length / 3, 0) };
  }
  // the swing hand-off (version 2, the suite's shared form; hair/spring.js handoff): in the file's extras as "swing", and
  // given back for the page to save beside the file as <file>.swing.json with the same content. None where nothing hangs.
  function swingOf(report, res, sk) {
    if (!sk.rig.chains.length || BRK === "noswingout") return null;
    return SW.handoff(SW.setup(report, res, null, sk.rig));
  }
  function extrasOf(res, sk) {
    return { style: res.style && res.style.id, who: res.who, beard: res.beard, bones: sk.rig.bones.length,
      chains: sk.rig.chains.map(c => ({ name: c.name, bones: c.bones.map(b => b.name), pieces: c.members.length })) };
  }

  const api = { offOf, closes, bareFile, figureFile, hairOff, hairFile, skinned, pngScanlines, pngFile, crc };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberExport = api;
})(typeof window !== "undefined" ? window : null);
