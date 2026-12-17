// The hair's swing (plan stage 6): the approved hair movement (stage 3, Reel F, approved 27 Nov 2026:
// notes/hair_stage3/movement, core/hair_spring.h) run on the hair bones of hair/rig.js, for the page's preview.
//   - The spring rule is the approved C++ core line for line (tools/hair_spring.h is that file): each bone's tip keeps its
//     own velocity (damped against the head's own move), is pulled toward its rest direction turned toward "down" by the
//     share `gravity` (so at rest the hair keeps exactly its made shape), keeps its length, and its tip and middle are
//     pushed out of a few capsules on the body. Fixed step DT (1/120 s) whatever the frame rate. test/swing_checks.js
//     holds it to the C++ core's own numbers (test/data/spring_ref.json, made by tools/make_spring_ref.sh).
//   - Settings per chain as approved: the back fall FALL, the front locks SIDE, braids BRAID, a tail TAIL, a beard BEARD.
//   - "Down" is the figure's own down (toward the planet's centre in a game), never a world axis.
//   - Colliders as the approved game set: two head capsules fitted inside the crown's hair (and above the jaw and nape), the
//     neck, three upright capsules down the back and chest, the two shoulders, each riding its own body bone; each bone keeps
//     its rest clearance, and a bone that rests closer than that may stay as close as it rests (never starts inside).
//   - The approved range of motion (9 s): turn left, right, centre, nod down, look up, centre, bend forward and up, a sudden
//     turn and hold; 2 s held still first.
// Works in the hair's frame (x front, y left, z up, metres); the figure's file frame only where its bones are read.
(function springSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const RIG = NODE ? require("./rig.js") : root.MeshBarberRig;
  const GO = NODE ? require("./glb_out.js") : root.MeshBarberGlbOut;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const DT = 1 / 120, SETTLE = 240, KAIR = 0.002;
  // the approved settings (stiffness, gravity share, drag, radius), stage 3's rig.py
  const FALL = [1.0, 0.9, 0.20, 0.012], SIDE = [1.0, 0.85, 0.20, 0.012], BRAID = [1.4, 0.8, 0.18, 0.015], TAIL = [1.4, 0.6, 0.18, 0.02], BEARD = [2.5, 0.5, 0.30, 0.015];
  const paramsOf = c => (c.sort === "beard" ? BEARD : c.sort === "tail" ? TAIL : c.sort === "braid" ? BRAID : /front/.test(c.name) ? SIDE : FALL);

  // ---------- the core: tools/hair_spring.h, line for line ----------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.sqrt(dot(a, a)), norm = a => { const l = len(a); return l > 1e-12 ? mul(a, 1 / l) : [0, 1, 0]; };
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const conj = q => [-q[0], -q[1], -q[2], q[3]];
  const rot = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2.0); return add(add(v, mul(t, q[3])), cross(u, t)); };
  const qnorm = q => { const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
  function fromTo(a, b) {
    const d = dot(a, b), c = cross(a, b);
    if (d < -0.999999) { const ax = norm(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return [ax[0], ax[1], ax[2], 0]; }
    return qnorm([c[0], c[1], c[2], 1.0 + d]);
  }
  function qpow(q, w) {
    if (q[3] < 0) q = [-q[0], -q[1], -q[2], -q[3]];
    const s = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]); if (s < 1e-12) return [0, 0, 0, 1];
    const a = Math.atan2(s, q[3]) * w, k = Math.sin(a) / s; return [q[0] * k, q[1] * k, q[2] * k, Math.cos(a)];
  }
  class Chain {
    // rest data in the root frame (carried rigidly by the head): restRot[i], restPos[i] (bone i > 0: [0, len[i-1], 0]), len[i];
    // p = [stiffness, gravity, drag, radius]; capLimit: per bone and capsule (bone-major), or null; boneRadius per bone, or null
    constructor(restRot, restPos, lens, p, capLimit, boneRadius) { Object.assign(this, { restRot, restPos, len: lens, p, capLimit, boneRadius }); }
    n() { return this.len.length; }
    init(R0, t0, gRestWorld) {
      const N = this.n(); this.gRest = []; this.tail = []; this.prev = []; this.outRot = []; this.outPos = [];
      let pr = R0, pp = t0; this.lastRoot = t0;
      for (let i = 0; i < N; ++i) {
        this.gRest[i] = rot(conj(pr), gRestWorld);
        const h = add(pp, rot(pr, this.restPos[i])), r = qmul(pr, this.restRot[i]);
        this.tail[i] = add(h, rot(r, [0, this.len[i], 0])); this.prev[i] = this.tail[i]; this.outRot[i] = r; this.outPos[i] = h; pr = r; pp = h;
      }
    }
    step(dt, R0, t0, g, caps) {
      const p = this.p, nK = caps.length; let pr = R0, pp = t0;
      for (let i = 0; i < this.n(); ++i) {
        const h = add(pp, rot(pr, this.restPos[i])), rig = qmul(pr, this.restRot[i]), dRig = rot(rig, [0, 1, 0]);
        const cur = this.tail[i], vRoot = sub(t0, this.lastRoot);
        const vel = BRK === "nodrag" ? sub(cur, this.prev[i]) : add(mul(vRoot, 1.0 - KAIR), mul(sub(sub(cur, this.prev[i]), vRoot), 1.0 - p[2]));
        const qd = qpow(fromTo(rot(pr, this.gRest[i]), g), p[1]), dT = rot(qd, dRig);
        let nx = add(add(cur, vel), mul(dT, p[0] * dt));
        nx = add(h, mul(norm(sub(nx, h)), this.len[i]));
        if (BRK !== "nocaps") for (let c = 0; c < nK; ++c) {
          const K = caps[c], ab = sub(K.b, K.a); let t = dot(sub(nx, K.a), ab) / Math.max(dot(ab, ab), 1e-12);
          t = t < 0 ? 0 : (t > 1 ? 1 : t); const q = add(K.a, mul(ab, t)), d = sub(nx, q), dl = len(d);
          let rr = K.r + (this.boneRadius ? this.boneRadius[i] : p[3]);
          if (this.capLimit && this.capLimit[i * nK + c] < rr) rr = this.capLimit[i * nK + c];
          if (dl < rr) { nx = add(q, mul(norm(d), rr)); nx = add(h, mul(norm(sub(nx, h)), this.len[i])); }
          const m = mul(add(h, nx), 0.5); let tm = dot(sub(m, K.a), ab) / Math.max(dot(ab, ab), 1e-12);
          tm = tm < 0 ? 0 : (tm > 1 ? 1 : tm); const qm = add(K.a, mul(ab, tm)), dm = sub(m, qm), dml = len(dm);
          if (dml < rr) { nx = add(nx, mul(norm(dm), 2.0 * (rr - dml))); nx = add(h, mul(norm(sub(nx, h)), this.len[i])); }
        }
        this.prev[i] = cur; this.tail[i] = nx;
        const r = qnorm(qmul(fromTo(dRig, norm(sub(nx, h))), rig)); this.outRot[i] = r; this.outPos[i] = h; pr = r; pp = h;
      }
      this.lastRoot = t0;
    }
  }
  // FNV-1a over the doubles' bytes (little-endian), as the core's Fingerprint
  function fingerprint(arr) {
    const b = new Uint8Array(Float64Array.from(arr).buffer); let h = 0xcbf29ce484222325n; const P = 0x100000001b3n, M = (1n << 64n) - 1n;
    for (let i = 0; i < b.length; i++) { h ^= BigInt(b[i]); h = (h * P) & M; }
    return h.toString(16).padStart(16, "0");
  }

  // ---------- 3x3 / 4x4 helpers (column-major 4x4, as glTF) ----------
  const m4mul = (A, B) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += A[k * 4 + r] * B[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  function m4inv(m) { // an affine 4x4 (turn, scale, place) inverted
    const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
    const A = e * i - f * h, B_ = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B_ + c * C, o = new Float64Array(16);
    const r = [[A, -(b * i - c * h), b * f - c * e], [B_, a * i - c * g, -(a * f - c * d)], [C, -(a * h - b * g), a * e - b * d]].map(row => row.map(v => v / det));
    for (let R = 0; R < 3; R++) for (let K = 0; K < 3; K++) o[K * 4 + R] = r[R][K];
    for (let R = 0; R < 3; R++) o[12 + R] = -(r[R][0] * m[12] + r[R][1] * m[13] + r[R][2] * m[14]);
    o[15] = 1; return o;
  }
  const m4pt = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
  function m4of(q, t) { // rotation quaternion and place
    const [x, y, z, w] = q, o = new Float64Array(16);
    o[0] = 1 - 2 * (y * y + z * z); o[1] = 2 * (x * y + z * w); o[2] = 2 * (x * z - y * w);
    o[4] = 2 * (x * y - z * w); o[5] = 1 - 2 * (x * x + z * z); o[6] = 2 * (y * z + x * w);
    o[8] = 2 * (x * z + y * w); o[9] = 2 * (y * z - x * w); o[10] = 1 - 2 * (x * x + y * y); o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1; return o;
  }
  function quatOf(m) { // the rotation of a 4x4 whose columns may carry scale
    const c = [0, 1, 2].map(k => norm([m[k * 4], m[k * 4 + 1], m[k * 4 + 2]])), [a, b, d] = c, tr = a[0] + b[1] + d[2];
    let q;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(b[2] - d[1]) / s, (d[0] - a[2]) / s, (a[1] - b[0]) / s, s / 4]; }
    else if (a[0] > b[1] && a[0] > d[2]) { const s = Math.sqrt(1 + a[0] - b[1] - d[2]) * 2; q = [s / 4, (b[0] + a[1]) / s, (d[0] + a[2]) / s, (b[2] - d[1]) / s]; }
    else if (b[1] > d[2]) { const s = Math.sqrt(1 + b[1] - a[0] - d[2]) * 2; q = [(b[0] + a[1]) / s, s / 4, (d[1] + b[2]) / s, (d[0] - a[2]) / s]; }
    else { const s = Math.sqrt(1 + d[2] - a[0] - b[1]) * 2; q = [(d[0] + a[2]) / s, (d[1] + b[2]) / s, s / 4, (a[1] - b[0]) / s]; }
    return qnorm(q);
  }
  const axisAngle = (ax, deg) => { const a = deg * Math.PI / 360, s = Math.sin(a); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a)]; };

  // ---------- the body in the hair's frame: its bones' rest worlds, and the figure posed ----------
  // report: head_core.readFigure's answer. The file frame to the hair's: p_hair = F^T p_file / units (no offset).
  function bodyOf(report) {
    const fr = report.head.frame, u = report.head.units, S = report.skel;
    const Fm = new Float64Array(16); for (let k = 0; k < 3; k++) { Fm[k] = fr.x[k] * u; Fm[4 + k] = fr.y[k] * u; Fm[8 + k] = fr.z[k] * u; } Fm[15] = 1; // hair -> file
    const Fi = m4inv(Fm), W = S.world.map(w => m4mul(Fi, m4mul(Float64Array.from(w), Fm))); // each bone's world, as a hair-frame map
    const loc = W.map((w, j) => (S.parent[j] >= 0 ? m4mul(m4inv(W[S.parent[j]]), w) : w));
    return { names: S.names, byName: S.byName, parent: S.parent, W, loc, Fm, Fi, pos: n => { const w = W[S.byName.get(n)]; return [w[12], w[13], w[14]]; } };
  }
  // the figure posed: turns (unit quaternions, about the figure's own axes in the hair frame) added at named bones
  // (local' = local * Rw^-1 D Rw, Rw the bone's rest world turn), then forward kinematics; returns each bone's world
  function pose(B, turns) {
    const n = B.names.length, out = new Array(n);
    const go = j => {
      if (out[j]) return out[j];
      let L = B.loc[j]; const D = turns && turns[B.names[j]];
      if (D) { const rq = quatOf(B.W[j]), R = qmul(conj(rq), qmul(D, rq)), Rm = m4of(R, [0, 0, 0]); L = m4mul(L, Rm); }
      return (out[j] = B.parent[j] >= 0 ? m4mul(go(B.parent[j]), L) : L);
    };
    for (let j = 0; j < n; j++) go(j);
    return out;
  }
  const carry = (Wt, B, name) => { const j = B.byName.get(name); return m4mul(Wt[j], m4inv(B.W[j])); };

  // ---------- the approved range of motion ----------
  const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const keys = (t, K) => { for (let i = 0; i + 1 < K.length; i++) { const [t0, v0] = K[i], [t1, v1] = K[i + 1]; if (t <= t1) return v0 + (v1 - v0) * smooth((t - t0) / Math.max(t1 - t0, 1e-9)); } return K[K.length - 1][1]; };
  const ROM = {
    dur: 9.0,
    yaw: [[0, 0], [1.0, 0], [1.8, 65], [3.0, -65], [3.6, 0], [7.6, 0], [7.85, 55], [9.0, 55]],
    nod: [[0, 0], [4.2, 0], [4.8, 38], [5.6, -32], [6.0, 0], [9, 0]],
    bend: [[0, 0], [6.0, 0], [6.7, 45], [7.0, 45], [7.4, 0], [9.0, 0]],
  };
  // turns at the bones at time t (the hair frame: up z, left y; a nod down turns the front down, about +y)
  function romTurns(t) {
    const y = keys(t, ROM.yaw), n = keys(t, ROM.nod), b = keys(t, ROM.bend), UP = [0, 0, 1], LEFT = [0, 1, 0];
    const d = { neck_01: qmul(axisAngle(UP, 0.4 * y), axisAngle(LEFT, 0.4 * n)), head: qmul(axisAngle(UP, 0.6 * y), axisAngle(LEFT, 0.6 * n)) };
    for (const s of ["spine_01", "spine_02", "spine_03", "spine_04"]) d[s] = axisAngle(LEFT, b / 4);
    return d;
  }

  // ---------- colliders: the approved game set ----------
  const pct = (a, p) => { if (!a.length) return Infinity; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))]; };
  const segDist = (P, a, b) => { const ab = sub(b, a), t = Math.min(1, Math.max(0, dot(sub(P, a), ab) / Math.max(dot(ab, ab), 1e-12))); return len(sub(P, add(a, mul(ab, t)))); };
  function colliders(H, B, crown) {
    const V = H.v, nV = V.length / 3, s = H.scale, pt = i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], LM = H.LM, ears = [...LM.ear_l, ...LM.ear_r];
    const earZ = ears.reduce((a, i) => a + V[i * 3 + 2], 0) / ears.length, C = [H.C[0], H.C[1], earZ], caps = [];
    // the body's surface round a segment (the middle of its length, within 12 cm)
    const fit = (a, b, p, sel) => { const ab = sub(b, a), L2 = dot(ab, ab), d = []; for (let i = 0; i < nV; i++) { if (sel && !sel(i)) continue; const P = pt(i), tt = dot(sub(P, a), ab) / Math.max(L2, 1e-12), dd = segDist(P, a, b); if (L2 > 1e-8 ? tt > 0.15 && tt < 0.85 && dd < 0.12 * s : dd < 0.15 * s) d.push(dd); } return pct(d, p); };
    // the head: the largest capsule that stays inside the crown's hair, and above the skin below ear level near the head
    const low = []; for (let i = 0; i < nV; i++) { const P = pt(i); if (P[2] < C[2] && len(sub(P, C)) < 0.16 * s) low.push(P); }
    const best = axis => {
      let bst = null;
      for (let zi = 0; zi <= 10; zi++) for (let xi = 0; xi <= 4; xi++) for (let ai = 0; ai <= 10; ai++) {
        const zc = C[2] - 0.01 * s + 0.005 * s * zi, xc = C[0] - 0.02 * s + 0.01 * s * xi, a = 0.005 * s * ai, c = [xc, C[1], zc], A = sub(c, mul(axis, a)), Bq = add(c, mul(axis, a));
        const dc = crown.map(P => segDist(P, A, Bq)), dl = low.map(P => segDist(P, A, Bq));
        const r = BRK === "headlow" ? pct(dc, 8) : Math.min(pct(dc, 8), dl.length ? pct(dl, 1) : 1), vol = Math.PI * r * r * 2 * a + 4 / 3 * Math.PI * r * r * r;
        if (!bst || vol > bst[0]) bst = [vol, A, Bq, r];
      }
      return bst;
    };
    // (every 4th crown point: the fit is a percentile, the same within a millimetre, four times faster)
    const top = best([0, 0, 1]), fb = best([1, 0, 0]);
    caps.push({ name: "head_top", a: top[1], b: top[2], ba: "head", bb: "head", r: top[3] }, { name: "head", a: fb[1], b: fb[2], ba: "head", bb: "head", r: fb[3] });
    caps.push({ name: "neck", a: B.pos("neck_01"), b: B.pos("head"), ba: "neck_01", bb: "head", r: fit(B.pos("neck_01"), B.pos("head"), 35) });
    const sw = Math.abs(B.pos("upperarm_l")[1] - B.pos("upperarm_r")[1]);
    for (const [sd, sy] of [["l", 1], ["m", 0], ["r", -1]]) {
      const dy = sy * sw * 0.22, sel = i => Math.abs(V[i * 3 + 1] - dy) < 0.04 * s;
      const mid = h => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < nV; i++) if (sel(i) && Math.abs(V[i * 3 + 2] - h) < 0.02 * s) { lo = Math.min(lo, V[i * 3]); hi = Math.max(hi, V[i * 3]); } return [0.5 * (lo + hi), dy, h]; };
      const a = mid(B.pos("spine_02")[2]), b = mid(B.pos("spine_04")[2] + 0.02 * s);
      caps.push({ name: "torso_" + sd, a, b, ba: "spine_02", bb: "spine_04", r: fit(a, b, 30, sel) });
      if (sd === "m") continue;
      const cl = B.pos("clavicle_" + sd), nk = B.pos("neck_01"), a2 = [cl[0], 0.5 * cl[1] + 0.5 * nk[1], cl[2]], b2 = B.pos("upperarm_" + sd);
      caps.push({ name: "shoulder_" + sd, a: a2, b: b2, ba: "clavicle_" + sd, bb: "upperarm_" + sd, r: fit(a2, b2, 30) });
    }
    return caps;
  }
  const capAt = (c, Wt, B) => ({ a: m4pt(carry(Wt, B, c.ba), c.a), b: m4pt(carry(Wt, B, c.bb), c.b), r: c.r });

  // ---------- the hair's chains, from hair/rig.js ----------
  // each bone's rest frame: at its head, +Y along it, +X toward the hair's left as near as square allows (as hair/export.js)
  function frameOf(b) {
    const Y = norm(sub(b.tail, b.head)); let X = [0, 1, 0]; X = sub(X, mul(Y, dot(X, Y))); if (len(X) < 1e-6) X = [1, 0, 0]; X = norm(X); const Z = cross(X, Y);
    const m = new Float64Array(16); for (let k = 0; k < 3; k++) { m[k] = X[k]; m[4 + k] = Y[k]; m[8 + k] = Z[k]; m[12 + k] = b.head[k]; } m[15] = 1; return m;
  }
  // sim: the rig, the chains in the spring's form, the colliders, each bone's rest clearance and limits
  function setup(report, res, parts) {
    parts = parts || GO.hairParts(res.H, res).filter(p => p[3]);
    const R = RIG.rig(res, parts), B = bodyOf(report), H = res.H, hw = B.W[B.byName.get("head")];
    const crown = []; for (const [nm, V] of parts) if (/^hair_cards_crown/.test(nm)) for (let i = 0; i < V.length; i += 12) crown.push([V[i], V[i + 1], V[i + 2]]);
    const caps = R.chains.length ? colliders(H, B, crown) : [];
    // the root frame: the head bone's place and turn (scale left out)
    const R0 = quatOf(hw), t0 = [hw[12], hw[13], hw[14]], R0m = m4of(R0, t0), R0i = m4inv(R0m);
    const chains = R.chains.map(c => {
      const Ws = c.bones.map(frameOf), lens = c.bones.map(b => len(sub(b.tail, b.head)));
      const restRot = [], restPos = [];
      Ws.forEach((W, k) => { if (!k) { const L = m4mul(R0i, W); restRot.push(quatOf(L)); restPos.push([L[12], L[13], L[14]]); } else { restRot.push(quatOf(m4mul(m4inv(Ws[k - 1]), W))); restPos.push([0, lens[k - 1], 0]); } });
      const p = paramsOf(c).slice(); if (BRK === "oneparams") { p[0] = 1.0; p[1] = 0.9; p[2] = 0.2; }
      // rest clearance per bone (tip and middle, less 1 mm; never under the chain's radius) and never-start-inside limits
      const joints = c.bones.map(b => b.head).concat([c.bones[c.bones.length - 1].tail]);
      const near = (P, K) => segDist(P, K.a, K.b);
      const rad = c.bones.map((_, k) => { const P = [joints[k + 1], mul(add(joints[k], joints[k + 1]), 0.5)]; let cl = 1e9; for (const K of caps) for (const q of P) cl = Math.min(cl, near(q, K) - K.r); return Math.max(p[3] * H.scale, cl - 0.001); });
      const lim = []; c.bones.forEach((_, k) => { const P = [joints[k + 1], mul(add(joints[k], joints[k + 1]), 0.5)]; for (const K of caps) { const d = Math.min(...P.map(q => near(q, K))); lim.push(d < K.r + rad[k] ? d - 0.001 : 1e9); } });
      p[3] *= H.scale; // the radius in the head's size (the stiffness pull is a share of a turn per step: no size)
      return { name: c.name, sort: c.sort, rest: Ws, chain: new Chain(restRot, restPos, lens, p, BRK === "nolimit" ? null : lim, BRK === "thinfall" ? null : rad) };
    });
    return { R, B, caps, chains, parts, R0, t0, H };
  }

  // ---------- a run: the figure in a frame on the planet (F: 3x3 columns = the figure's x, y, z in the world) ----------
  // player(sim, opts).at(t) steps the spring up to clip time t (fixed DT, the clip read at each step's own time; 2 s held
  // still first) and returns the body bones' worlds (hair frame, as posed) and every hair bone's world (head, hair_root,
  // then the chain bones, as hair/rig.js numbers them) in the figure's own frame
  function player(sim, opts) {
    opts = opts || {}; const F = opts.frame || null, clip = opts.clip || romTurns, dur = opts.dur || ROM.dur;
    const Fm = F ? Float64Array.from([F[0][0], F[1][0], F[2][0], 0, F[0][1], F[1][1], F[2][1], 0, F[0][2], F[1][2], F[2][2], 0, 0, 0, 0, 1]) : null; // columns
    const Fq = F ? quatOf(Fm) : [0, 0, 0, 1], toW = p => (F ? m4pt(Fm, p) : p), Fi = F ? m4inv(Fm) : null, fromW = p => (F ? m4pt(Fi, p) : p);
    const up = F ? [F[0][2], F[1][2], F[2][2]] : [0, 0, 1], g = BRK === "worldup" ? [0, 0, -1] : mul(up, -1), gRest = g;
    const B = sim.B, rootAt = Wt => { const Ch = carry(Wt, B, "head"), q = qmul(Fq, qmul(quatOf(Ch), sim.R0)), t = toW(m4pt(Ch, sim.t0)); return [q, t]; };
    const W0 = pose(B, opts.start ? clip(opts.start) : null); { const [q, t] = rootAt(W0); for (const c of sim.chains) c.chain.init(q, t, gRest); }
    let step = 0; const nSettle = opts.settle === undefined ? SETTLE : opts.settle, rate = opts.inputRate || 0, t0c = opts.start || 0;
    const clipAt = tc => {
      if (!rate) return pose(B, clip(tc));
      // the body known only at the drawn frames (as in a game): its turns blended between them
      const i = Math.floor(tc * rate), u = tc * rate - i, A = clip(i / rate), Bq = clip((i + 1) / rate), o = {};
      for (const k of Object.keys(A)) o[k] = slerp(A[k], Bq[k], u);
      return pose(B, o);
    };
    let lastWt = W0;
    const stepOnce = () => {
      const tc = t0c + Math.max(0, (step - nSettle)) * DT, Wt = step < nSettle ? W0 : clipAt(Math.min(tc, dur)), [q, t] = rootAt(Wt);
      const caps = sim.caps.map(c => { const k = capAt(c, Wt, B); return { a: toW(k.a), b: toW(k.b), r: k.r }; });
      if (opts.record) opts.record.push({ q, t, g, caps });
      if (step > 0) for (const c of sim.chains) c.chain.step(DT, q, t, g, caps);
      step++; lastWt = Wt;
    };
    const api = {
      dur, DT, settle: nSettle,
      at(t) { // clip time t (seconds after the 2 s hold)
        const want = nSettle + Math.round(Math.max(0, t) / DT) + 1, dtFrame = BRK === "framedt" && rate ? 1 / rate : 0; // break: one step a drawn frame
        if (dtFrame) { while (step < want) { stepOnce(); step += Math.max(0, Math.round(dtFrame / DT) - 1); } }
        else while (step < want) stepOnce();
        return api.state();
      },
      state() {
        const Wt = lastWt, Ch = carry(Wt, B, "head"), headW = m4mul(Ch, B.W[B.byName.get("head")]), bones = [headW, m4mul(Ch, m4of(sim.R0, sim.t0))];
        const tips = [];
        for (const c of sim.chains) for (let i = 0; i < c.chain.n(); i++) {
          const q = F ? qmul(conj(Fq), c.chain.outRot[i]) : c.chain.outRot[i]; bones.push(m4of(q, fromW(c.chain.outPos[i]))); tips.push(fromW(c.chain.tail[i]));
        }
        return { body: Wt, bones, tips, step };
      },
      raw() { const o = []; for (const c of sim.chains) for (let i = 0; i < c.chain.n(); i++) o.push(...c.chain.outRot[i], ...c.chain.outPos[i], ...c.chain.tail[i]); return o; },
    };
    return api;
  }
  function slerp(a, b, u) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; if (d < 0) { b = b.map(x => -x); d = -d; }
    if (d > 0.9995) return qnorm(a.map((x, k) => x + (b[k] - x) * u));
    const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - u) * th) / s, wb = Math.sin(u * th) / s; return a.map((x, k) => x * wa + b[k] * wb);
  }
  // the hair's points carried by its bones: carries[j] = bones now x their rest inverse (hair frame); J, W as hair/rig.js
  function restBones(sim) {
    const B = sim.B, out = [B.W[B.byName.get("head")], m4of(sim.R0, sim.t0)];
    for (const c of sim.chains) for (const W of c.rest) out.push(W);
    return out;
  }
  function skin(V, J, W, carries, out) {
    const n = V.length / 3; out = out || new Float32Array(V.length);
    for (let v = 0; v < n; v++) {
      let x = 0, y = 0, z = 0; const px = V[v * 3], py = V[v * 3 + 1], pz = V[v * 3 + 2];
      for (let c = 0; c < 4; c++) { const w = W[v * 4 + c]; if (!w) continue; const M = carries[J[v * 4 + c]]; x += w * (M[0] * px + M[4] * py + M[8] * pz + M[12]); y += w * (M[1] * px + M[5] * py + M[9] * pz + M[13]); z += w * (M[2] * px + M[6] * py + M[10] * pz + M[14]); }
      out[v * 3] = x; out[v * 3 + 1] = y; out[v * 3 + 2] = z;
    }
    return out;
  }
  function carries(sim, state, rest) { rest = rest || restBones(sim); return state.bones.map((W, j) => m4mul(W, m4inv(rest[j]))); }

  const api = { DT, SETTLE, ROM, FALL, SIDE, BRAID, TAIL, BEARD, paramsOf, Chain, fingerprint, setup, player, pose, bodyOf, romTurns, colliders, restBones, skin, carries, m4mul, m4inv, m4pt, m4of, quatOf, qmul, axisAngle };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberSpring = api;
})(typeof window !== "undefined" ? window : null);
