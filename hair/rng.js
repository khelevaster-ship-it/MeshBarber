// The offline hair maker's random numbers, drawn the same way in the browser: numpy's default_rng (a PCG64 generator
// seeded through numpy's SeedSequence) and the numpy draws the maker uses (random, uniform, integers, normal,
// standard_normal, permutation, choice, dirichlet), number for number. That is what lets the browser grow the same hair
// as the approved offline versions from the same recipe and seed.
// The 128-bit arithmetic is done in eight 16-bit pieces so every step is exact in JavaScript's numbers.
// Follows numpy 2.5.3 (BSD-3-Clause): bit_generator.pyx, _pcg64.pyx, pcg64.h, distributions.c, _generator.pyx.
(function rngSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const Z = NODE ? require("./ziggurat.js") : root.MeshBarberZiggurat;
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const TWO32 = 4294967296, TWO53 = 9007199254740992;

  // ---------- SeedSequence: an int or a list of ints -> 8 words of state ----------
  const INIT_A = 0x43b0d7e5, MULT_A = 0x931e8875, INIT_B = 0x8b51f9dd, MULT_B = 0x58f38ded, MIX_L = 0xca01f9dd, MIX_R = 0x4973f715;
  function toWords(seed) { // each non-negative int -> its uint32 words, lowest first (0 -> [0])
    const list = Array.isArray(seed) ? seed : [seed], out = [];
    for (let n of list) {
      if (!(Number.isInteger(n) || typeof n === "bigint") || n < 0) throw new Error("a seed must be a non-negative whole number");
      n = BigInt(n); if (n === 0n) { out.push(0); continue; }
      while (n > 0n) { out.push(Number(n & 0xffffffffn)); n >>= 32n; }
    }
    return out;
  }
  function seedWords(seed) {
    const ent = toWords(seed), pool = new Array(4); let hc = INIT_A;
    const hashmix = v => { v = (v ^ hc) >>> 0; hc = Math.imul(hc, MULT_A) >>> 0; v = Math.imul(v, hc) >>> 0; return (v ^ (v >>> 16)) >>> 0; };
    const mix = (x, y) => { let r = (Math.imul(MIX_L, x) - Math.imul(MIX_R, y)) >>> 0; return (r ^ (r >>> 16)) >>> 0; };
    for (let i = 0; i < 4; i++) pool[i] = hashmix(i < ent.length ? ent[i] : 0);
    if (BRK !== "seedmix") for (let s = 0; s < 4; s++) for (let d = 0; d < 4; d++) if (s !== d) pool[d] = mix(pool[d], hashmix(pool[s]));
    for (let s = 4; s < ent.length; s++) for (let d = 0; d < 4; d++) pool[d] = mix(pool[d], hashmix(ent[s]));
    const out = new Array(8); let hb = INIT_B;
    for (let i = 0; i < 8; i++) { let v = (pool[i % 4] ^ hb) >>> 0; hb = Math.imul(hb, MULT_B) >>> 0; v = Math.imul(v, hb) >>> 0; out[i] = (v ^ (v >>> 16)) >>> 0; }
    return out;
  }

  // ---------- 128-bit numbers as eight 16-bit pieces, lowest first ----------
  const MUL = from64s(2549297995355413924n, 4865540595714422341n);
  function from64s(hi, lo) { const o = new Array(8); for (let i = 0; i < 4; i++) { o[i] = Number((lo >> BigInt(16 * i)) & 0xffffn); o[4 + i] = Number((hi >> BigInt(16 * i)) & 0xffffn); } return o; }
  function fromWords(w) { // 4 uint32 words, lowest first -> pieces
    const o = new Array(8); for (let i = 0; i < 4; i++) { o[2 * i] = w[i] & 0xffff; o[2 * i + 1] = w[i] >>> 16; } return o;
  }
  function mulAdd(s, inc) { // s * MUL + inc (mod 2^128), in place
    const r = new Array(8).fill(0);
    for (let k = 0; k < 8; k++) { let acc = r[k]; for (let i = 0; i <= k; i++) acc += s[i] * MUL[k - i]; r[k] = acc; }
    let carry = 0; for (let k = 0; k < 8; k++) { const t = r[k] + inc[k] + carry; s[k] = t % 65536; carry = Math.floor(t / 65536); }
  }
  function add(s, b) { let c = 0; for (let k = 0; k < 8; k++) { const t = s[k] + b[k] + c; s[k] = t % 65536; c = Math.floor(t / 65536); } }

  class Generator {
    constructor(seed) {
      const w = seedWords(seed); // uint64 val[0..3] = (w0 | w1<<32), ...; state = val0:val1, inc = val2:val3 (high:low)
      const initstate = fromWords([w[2], w[3], w[0], w[1]]), initseq = fromWords([w[6], w[7], w[4], w[5]]);
      // inc = (initseq << 1) | 1
      const inc = new Array(8); let c = 0; for (let k = 0; k < 8; k++) { const t = initseq[k] * 2 + c; inc[k] = t % 65536; c = Math.floor(t / 65536); } inc[0] |= 1;
      this.s = new Array(8).fill(0); this.inc = inc; mulAdd(this.s, inc); add(this.s, initstate); mulAdd(this.s, inc);
      this.hasU32 = false; this.u32 = 0; this.hi = 0; this.lo = 0;
    }
    // the next 64 bits, as this.hi and this.lo (uint32 each): PCG64's XSL RR output
    next64() {
      const s = this.s; mulAdd(s, this.inc);
      const hiW = (s[7] * 65536 + s[6]) ^ (s[3] * 65536 + s[2]), loW = (s[5] * 65536 + s[4]) ^ (s[1] * 65536 + s[0]);
      let h = hiW >>> 0, l = loW >>> 0; const rot = s[7] >>> 10; // high 64 bits >> 58
      if (rot >= 32) { const t = h; h = l; l = t; }
      const r = rot & 31; if (r) { const nh = ((h >>> r) | (l << (32 - r))) >>> 0, nl = ((l >>> r) | (h << (32 - r))) >>> 0; h = nh; l = nl; }
      this.hi = h; this.lo = l;
    }
    next32() { if (this.hasU32) { this.hasU32 = false; return this.u32; } this.next64(); this.hasU32 = true; this.u32 = this.hi; return this.lo; }
    nextDouble() { this.next64(); return (this.hi * 2097152 + (this.lo >>> 11)) / TWO53; }
    // ---- draws ----
    random(n) { return n === undefined ? this.nextDouble() : fill(n, () => this.nextDouble()); }
    uniform(lo = 0, hi = 1, n) { const one = (a, b) => a + (b - a) * this.nextDouble(); return n === undefined ? one(lo, hi) : fill(n, i => one(at(lo, i), at(hi, i))); }
    standardNormal(n) { return n === undefined ? this.gauss() : fill(n, () => this.gauss()); }
    normal(loc = 0, scale = 1, n) { return n === undefined ? loc + scale * this.gauss() : fill(n, i => at(loc, i) + at(scale, i) * this.gauss()); }
    gauss() {
      for (;;) {
        this.next64(); const lo = this.lo, hi = this.hi, idx = lo & 0xff, sign = (lo >>> 8) & 1;
        const rabs = (hi & 0x1fffffff) * 8388608 + (lo >>> 9);
        let x = rabs * Z.wi[idx]; if (sign) x = -x;
        if (rabs < Z.ki[idx]) return x;
        if (idx === 0 && BRK !== "normaltail") {
          for (;;) {
            const xx = -Z.nor_inv_r * Math.log1p(-this.nextDouble()), yy = -Math.log1p(-this.nextDouble());
            if (yy + yy > xx * xx) return ((lo >>> 17) & 1) ? -(Z.nor_r + xx) : Z.nor_r + xx;
          }
        } else if ((Z.fi[idx - 1] - Z.fi[idx]) * this.nextDouble() + Z.fi[idx] < Math.exp(-0.5 * x * x)) return x;
      }
    }
    standardExponential(n) { return n === undefined ? this.exponential() : fill(n, () => this.exponential()); }
    exponential() {
      this.next64(); const idx = (this.lo >>> 3) & 0xff, ri = this.hi * 2097152 + (this.lo >>> 11), x = ri * Z.we[idx];
      if (ri < Z.ke[idx]) return x;
      if (idx === 0) return Z.exp_r - Math.log1p(-this.nextDouble());
      if ((Z.fe[idx - 1] - Z.fe[idx]) * this.nextDouble() + Z.fe[idx] < Math.exp(-x)) return x;
      return this.exponential();
    }
    // a whole number in [0, rng] (numpy's random_bounded_uint64, Lemire's method; ranges up to 2^32 - 1)
    bounded(rng) {
      if (rng === 0) return 0;
      if (rng > 0xffffffff) throw new Error("range too large");
      if (rng === 0xffffffff) return this.next32();
      if (BRK === "modulo") return this.next32() % (rng + 1);
      const ex = rng + 1;
      const once = () => { const x = this.next32(), a = (x & 0xffff) * ex, b = (x >>> 16) * ex, low = (b % 65536) * 65536 + a; return [low % TWO32, Math.floor(b / 65536) + Math.floor(low / TWO32)]; };
      let [left, m] = once();
      if (left < ex) { const th = (0xffffffff - rng) % ex; while (left < th) [left, m] = once(); }
      return m;
    }
    integers(lo, hi, n) { if (hi === undefined) { hi = lo; lo = 0; } return n === undefined ? lo + this.bounded(hi - lo - 1) : fill(n, () => lo + this.bounded(hi - lo - 1)); }
    // numpy's random_interval: the smallest bit mask over max, drawn until it fits
    interval(max) {
      if (max === 0) return 0; if (max > 0xffffffff) throw new Error("range too large");
      let mask = max; mask |= mask >>> 1; mask |= mask >>> 2; mask |= mask >>> 4; mask |= mask >>> 8; mask |= mask >>> 16; mask >>>= 0;
      let v; while ((v = (this.next32() & mask) >>> 0) > max); return v;
    }
    permutation(n) { const a = new Int32Array(n); for (let i = 0; i < n; i++) a[i] = i; for (let i = n - 1; i >= 1; i--) { const j = this.interval(i), t = a[j]; a[j] = a[i]; a[i] = t; } return a; }
    // choice(pop, size, replace=False) with no weights, or with weights p (numpy's paths, number for number)
    choice(pop, size, opt) {
      const replace = !opt || opt.replace !== false, p = opt && opt.p;
      if (replace) {
        if (p) { const cdf = cumsum(p); return fill(size, () => searchRight(cdf, this.nextDouble())); }
        return this.integers(0, pop, size);
      }
      if (size > pop) throw new Error("Cannot take a larger sample than population when replace is False");
      if (p) {
        const q = Float64Array.from(p), found = []; let n = 0;
        while (n < size) {
          const x = fill(size - n, () => this.nextDouble()); for (let k = 0; k < n; k++) q[found[k]] = 0;
          const cdf = cumsum(q), seen = new Map();
          for (let k = 0; k < x.length; k++) { const v = searchRight(cdf, x[k]); if (!seen.has(v)) seen.set(v, k); }
          const fresh = [...seen.entries()].sort((a, b) => a[1] - b[1]).map(e => e[0]); // np.unique(return_index) then sorted by first place
          for (const v of fresh) found.push(v); n += fresh.length;
        }
        return Int32Array.from(found.slice(0, size));
      }
      const idx = new Float64Array(size);
      if (pop > 10000 && size > Math.floor(pop / 50)) {
        const a = new Float64Array(pop); for (let i = 0; i < pop; i++) a[i] = i;
        for (let i = pop - 1; i >= Math.max(pop - size, 1); i--) { const j = this.bounded(i), t = a[j]; a[j] = a[i]; a[i] = t; }
        return Int32Array.from(a.subarray(pop - size));
      }
      let mask = Math.floor(1.2 * size); mask |= mask >>> 1; mask |= mask >>> 2; mask |= mask >>> 4; mask |= mask >>> 8; mask |= mask >>> 16; mask >>>= 0;
      const set = new Float64Array(mask + 1).fill(-1);
      for (let j = pop - size; j < pop; j++) {
        const val = this.bounded(j); let loc = val & mask;
        while (set[loc] !== -1 && set[loc] !== val) loc = (loc + 1) & mask;
        if (set[loc] === -1) { set[loc] = val; idx[j - pop + size] = val; }
        else { loc = j & mask; while (set[loc] !== -1) loc = (loc + 1) & mask; set[loc] = j; idx[j - pop + size] = j; }
      }
      for (let i = size - 1; i >= 1; i--) { const j = this.bounded(i), t = idx[j]; idx[j] = idx[i]; idx[i] = t; }
      return Int32Array.from(idx);
    }
    // dirichlet with every alpha 1 (the maker's only use): rows of 3 standard exponentials, each row divided by its sum
    dirichlet(alpha, n) {
      if (!alpha.every(a => a === 1)) throw new Error("only alpha of all ones is drawn here");
      const k = alpha.length, out = new Float64Array(n * k);
      for (let i = 0; i < n; i++) { let acc = 0; for (let j = 0; j < k; j++) { out[i * k + j] = this.exponential(); acc += out[i * k + j]; } const inv = 1 / acc; for (let j = 0; j < k; j++) out[i * k + j] *= inv; }
      return out;
    }
  }
  function fill(n, f) { const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = f(i); return o; }
  function at(v, i) { return typeof v === "number" ? v : v[i]; }
  function cumsum(p) { const c = new Float64Array(p.length); let s = 0; for (let i = 0; i < p.length; i++) { s += p[i]; c[i] = s; } const last = c[c.length - 1]; for (let i = 0; i < c.length; i++) c[i] /= last; return c; }
  function searchRight(c, x) { let lo = 0, hi = c.length; while (lo < hi) { const m = (lo + hi) >>> 1; if (c[m] <= x) lo = m + 1; else hi = m; } return lo; }

  const api = { Generator, defaultRng: seed => new Generator(seed), seedWords };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberRng = api;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
