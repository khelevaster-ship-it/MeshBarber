// The hair written as a .glb the way the offline maker writes it (cards.write_glb): the body, then for each rig group
// (crown, front, left, right, back, beard) its solid pieces and its strand cards as their own meshes, in glTF's frame
// (y up). And the geometry fingerprint the approved cast is recorded by (geomprint.py): a hash of every mesh's
// points, normals, colours (and the cards' uv and tangents) and triangles, pictures left out.
(function glbOutSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const N = NODE ? require("./np.js") : root.MeshBarberNp;
  const CA = NODE ? require("./cards.js") : root.MeshBarberCards;
  const f = Math.fround;

  // per point: the sum of its triangles' normals, made unit (float64, as cards.make does for the solid pieces)
  function vertexNormals(V, F) {
    const Nn = new Float64Array(V.length), T = F.length / 3, fn = new Float64Array(T * 3);
    for (let t = 0; t < T; t++) { const a = F[t * 3] * 3, b = F[t * 3 + 1] * 3, c = F[t * 3 + 2] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2]; fn[t * 3] = uy * wz - uz * wy; fn[t * 3 + 1] = uz * wx - ux * wz; fn[t * 3 + 2] = ux * wy - uy * wx; }
    for (let k = 0; k < 3; k++) for (let t = 0; t < T; t++) { const i = F[t * 3 + k] * 3; Nn[i] += fn[t * 3]; Nn[i + 1] += fn[t * 3 + 1]; Nn[i + 2] += fn[t * 3 + 2]; }
    return N.normRows(Nn, 1e-12);
  }
  // the same in 32-bit floats, step for step (write_glb's normals for the body)
  function vertexNormals32(P, F) {
    const Nn = new Float32Array(P.length), T = F.length / 3, fn = new Float32Array(T * 3);
    for (let t = 0; t < T; t++) {
      const a = F[t * 3] * 3, b = F[t * 3 + 1] * 3, c = F[t * 3 + 2] * 3, ux = f(P[b] - P[a]), uy = f(P[b + 1] - P[a + 1]), uz = f(P[b + 2] - P[a + 2]), wx = f(P[c] - P[a]), wy = f(P[c + 1] - P[a + 1]), wz = f(P[c + 2] - P[a + 2]);
      fn[t * 3] = f(f(uy * wz) - f(uz * wy)); fn[t * 3 + 1] = f(f(uz * wx) - f(ux * wz)); fn[t * 3 + 2] = f(f(ux * wy) - f(uy * wx));
    }
    for (let k = 0; k < 3; k++) for (let t = 0; t < T; t++) { const i = F[t * 3 + k] * 3; Nn[i] += fn[t * 3]; Nn[i + 1] += fn[t * 3 + 1]; Nn[i + 2] += fn[t * 3 + 2]; }
    const e = f(1e-12);
    for (let i = 0; i < Nn.length; i += 3) { const l = f(f(Math.sqrt(f(f(f(Nn[i] * Nn[i]) + f(Nn[i + 1] * Nn[i + 1])) + f(Nn[i + 2] * Nn[i + 2])))) + e); Nn[i] = f(Nn[i] / l); Nn[i + 1] = f(Nn[i + 1] / l); Nn[i + 2] = f(Nn[i + 2] / l); }
    return Nn;
  }
  const toGl = V => { const o = new Float32Array(V.length); for (let i = 0; i < V.length; i += 3) { o[i] = V[i + 1]; o[i + 1] = V[i + 2]; o[i + 2] = V[i]; } return o; };

  // the parts to write, as cards.make lays them out: [name, V, F, extra] (extra null for the body)
  function hairParts(H, res) {
    let cv = res.top.V, cf = res.top.F, cc = res.top.C, Ns = res.top.N; const sol = res.sol;
    if (sol) { const n0 = cv.length / 3; cf = Int32Array.from(N.concat([cf, sol.F.map(x => x + n0)])); cv = N.concat([cv, sol.V]); cc = N.concat([cc, sol.C]); Ns = N.concat([Ns, vertexNormals(sol.V, sol.F)]); }
    const bodyF = []; for (let t = 0; t < H.tri.length; t += 3) if (H.body[H.tri[t]] && H.body[H.tri[t + 1]] && H.body[H.tri[t + 2]]) bodyF.push(H.tri[t], H.tri[t + 1], H.tri[t + 2]);
    const sg = new Int32Array(cv.length / 3); if (sol) sg.set(sol.G, sg.length - sol.G.length);
    const sr = new Float64Array(cv.length / 3).fill(-1); if (sol && sol.R) sr.set(sol.R, sr.length - sol.R.length); // the path each point was made from (the rig's)
    const subOf = (V, F, G, extra, g) => {
      const Fg = []; for (let t = 0; t < F.length; t += 3) if (G[F[t]] === g) Fg.push(F[t], F[t + 1], F[t + 2]);
      const used = N.uniqueInts(Fg), rm = new Int32Array(V.length / 3).fill(-1); used.forEach((u, i) => { rm[u] = i; });
      const e = {}; for (const k in extra) { const A = extra[k], w = A.length / (V.length / 3), o = new Float64Array(used.length * w); used.forEach((u, i) => { for (let q = 0; q < w; q++) o[i * w + q] = A[u * w + q]; }); e[k] = o; }
      return [N.take(V, used), Int32Array.from(Fg, x => rm[x]), e];
    };
    const parts = [["body", H.v, Int32Array.from(bodyF), null]], c = res.cards;
    CA.GROUPS.forEach((gn, gi) => {
      let [V, F, e] = subOf(cv, cf, sg, { C: cc, N: Ns, R: sr }, gi); if (F.length) parts.push(["hair_solid_" + gn, V, F, e]);
      [V, F, e] = subOf(c.V, c.F, c.G, { C: c.C, uv: c.uv, T: c.T, N: c.N, R: c.R ? Float64Array.from(c.R) : new Float64Array(c.V.length / 3).fill(-1), ...(c.A ? { A: c.A } : {}) }, gi); if (F.length) parts.push(["hair_cards_" + gn, V, F, e]);
    });
    return parts;
  }

  // the .glb bytes; png: the strand picture's PNG bytes
  function writeGlb(parts, colour, png) {
    const chunks = []; let len = 0; const views = [], accs = [];
    const pad = () => { while (len % 4) { chunks.push(new Uint8Array(1)); len++; } };
    const raw = (bytes, target) => { pad(); const v = { buffer: 0, byteOffset: len, byteLength: bytes.byteLength }; if (target) v.target = target; views.push(v); chunks.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)); len += bytes.byteLength; return views.length - 1; };
    const addAcc = (a, type, ct, target) => {
      const w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type], e = { bufferView: raw(a, target), componentType: ct, count: a.length / w, type };
      if (type === "VEC3") { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], a[i + k]); mx[k] = Math.max(mx[k], a[i + k]); } e.min = mn; e.max = mx; }
      accs.push(e); return accs.length - 1;
    };
    const imgView = raw(png);
    const meshes = [], mats = [];
    parts.forEach(([nm, V, F, extra], k) => {
      const P = toGl(V), I = Uint32Array.from(F), Nrm = extra && extra.N ? toGl(extra.N) : vertexNormals32(P, I);
      const attr = { POSITION: addAcc(P, "VEC3", 5126, 34962), NORMAL: addAcc(Nrm, "VEC3", 5126, 34962) }; let mat;
      if (!extra) mat = { name: "skin", pbrMetallicRoughness: { baseColorFactor: [0.93, 0.8, 0.72, 1], metallicFactor: 0, roughnessFactor: 0.8 } };
      else if (!extra.uv) { attr.COLOR_0 = addAcc(Float32Array.from(extra.C), "VEC3", 5126, 34962); mat = { name: nm, pbrMetallicRoughness: { baseColorFactor: [...colour, 1], metallicFactor: 0, roughnessFactor: 0.75 }, doubleSided: true }; }
      else {
        const Tg = toGl(extra.T), T4 = new Float32Array(Tg.length / 3 * 4); for (let i = 0; i < Tg.length / 3; i++) { T4[i * 4] = Tg[i * 3]; T4[i * 4 + 1] = Tg[i * 3 + 1]; T4[i * 4 + 2] = Tg[i * 3 + 2]; T4[i * 4 + 3] = 1; }
        attr.TANGENT = addAcc(T4, "VEC4", 5126, 34962); attr.TEXCOORD_0 = addAcc(Float32Array.from(extra.uv), "VEC2", 5126, 34962); attr.COLOR_0 = addAcc(Float32Array.from(extra.C), "VEC3", 5126, 34962);
        mat = { name: "hair_cards", pbrMetallicRoughness: { baseColorFactor: [...colour, 1], baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.45 }, alphaMode: "MASK", alphaCutoff: 0.5, doubleSided: true };
      }
      mats.push(mat); meshes.push({ name: nm, primitives: [{ attributes: attr, indices: addAcc(I, "SCALAR", 5125, 34963), material: k }] });
    });
    pad();
    const g = { asset: { version: "2.0", generator: "MeshBarber" }, scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: meshes.map((m, i) => ({ name: m.name, mesh: i })),
      meshes, materials: mats, accessors: accs, bufferViews: views, buffers: [{ byteLength: len }], images: [{ bufferView: imgView, mimeType: "image/png" }],
      textures: [{ source: 0, sampler: 0 }], samplers: [{ wrapS: 33071, wrapT: 33071, magFilter: 9729, minFilter: 9987 }] };
    let js = new TextEncoder().encode(JSON.stringify(g)); const jl = Math.ceil(js.length / 4) * 4, out = new Uint8Array(12 + 8 + jl + 8 + len), dv = new DataView(out.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true); dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true);
    out.set(js, 20); for (let i = js.length; i < jl; i++) out[20 + i] = 0x20;
    let o = 20 + jl; dv.setUint32(o, len, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8; for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  // ---------- the fingerprint (geomprint.py) ----------
  function sha256(bytes) {
    const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const n = bytes.length, total = Math.ceil((n + 9) / 64) * 64, m = new Uint8Array(total); m.set(bytes); m[n] = 0x80;
    const dv = new DataView(m.buffer); dv.setUint32(total - 4, (n * 8) >>> 0, false); dv.setUint32(total - 8, Math.floor(n / 0x20000000), false);
    const w = new Uint32Array(64), ror = (x, r) => (x >>> r) | (x << (32 - r));
    for (let o = 0; o < total; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4, false);
      for (let i = 16; i < 64; i++) { const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0; }
      let [a, b, c, d, e, ff, g, hh] = h;
      for (let i = 0; i < 64; i++) { const S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25), ch = (e & ff) ^ (~e & g), t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0, S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) >>> 0; hh = g; g = ff; ff = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0; }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += ff; h[6] += g; h[7] += hh;
    }
    return Array.from(h, x => x.toString(16).padStart(8, "0")).join("");
  }
  const enc = s => new TextEncoder().encode(s);
  // clean: normal components under 1e-6 (rounding noise where the true value is 0) counted as 0, as cleanprint.py does
  function fingerprint(glb, clean) {
    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), jl = dv.getUint32(12, true), js = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jl))), bin = glb.subarray(20 + jl + 8), out = {};
    for (const m of js.meshes) {
      const parts = [];
      for (const pr of m.primitives) {
        const keep = ["POSITION", "NORMAL", "COLOR_0"].concat((m.name || "").startsWith("hair_cards") ? ["TEXCOORD_0", "TANGENT"] : []);
        const accs = Object.entries(pr.attributes).filter(([k]) => keep.includes(k)).sort((a, b) => (a[0] < b[0] ? -1 : 1)).concat([["IDX", pr.indices]]);
        for (const [k, ai] of accs) { const a = js.accessors[ai], bv = js.bufferViews[a.bufferView], s = (bv.byteOffset || 0) + (a.byteOffset || 0); let raw = bin.subarray(s, s + bv.byteLength);
          if (clean && k === "NORMAL") { const x = new Float32Array(raw.slice().buffer); for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) < 1e-6) x[i] = 0; raw = new Uint8Array(x.buffer); }
          parts.push(enc(k), raw); }
      }
      let n = 0; for (const p of parts) n += p.length; const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
      out[m.name || "?"] = sha256(all).slice(0, 16);
    }
    const keys = Object.keys(out).sort(), text = "{" + keys.map(k => JSON.stringify(k) + ": " + JSON.stringify(out[k])).join(", ") + "}";
    return { print: sha256(enc(text)).slice(0, 16), parts: out };
  }

  const api = { hairParts, writeGlb, fingerprint, sha256, vertexNormals };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberGlbOut = api;
})(typeof window !== "undefined" ? window : null);
