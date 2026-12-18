// Your own styles (plan stage 7, node): length, volume, colour, new locks in one area, and the style file. Each change is
// a small change to the style's recipe (hair/maker.js adjust); the built-in style is never changed.   node test/own_checks.js
"use strict";
const fs = require("fs"), path = require("path");
const { check, done } = require("./check.js");
const BREAKS = {
  nolength: "the length control changes nothing",
  novolume: "the volume control changes nothing",
  nocolour: "the colour control changes nothing",
  noroll: "new locks in one area: nothing drawn anew",
  rollall: "new locks in one area: every area drawn anew (the rest not kept)",
  lockroll: "new locks in one area: the area's long locks not drawn anew (only its short top)",
  fileanyone: "a style file opens whoever it is for (a man's style on a woman, a beard on a girl)",
};
module.exports = { BREAKS };
if (require.main !== module) return;

const M = require("../hair/maker.js"), HC = require("../head_core.js"), CA = require("../hair/cards.js"), LM = HC.LM, D = path.join(__dirname, "data");
const read = f => { const b = fs.readFileSync(path.join(D, f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const MAN = read("h01_offline_head.f32"), WOMAN = read("hair/h02.f32");
const print = r => M.fingerprint(M.glb(r)).print;
const kinds = (r, re) => r.rec.filter(x => re.test(x.kind));
const lowest = (r, re) => { let z = Infinity; for (const x of kinds(r, re)) for (let i = 2; i < x.P.length; i += 3) z = Math.min(z, x.P[i]); return z; };
const partsBy = r => Object.fromEntries(M.parts(r).filter(p => p[3]).map(p => [p[0], p[1]]));

// 1. no changes: exactly the built-in
const base = M.make(MAN, "thinning_locks", LM, "man"), same = M.make(MAN, "thinning_locks", LM, "man", undefined, { length: 0, volume: 1, rolls: {} });
check("no changes: exactly the built-in style (the same file, byte for byte)", print(base) === print(same));

// 2. length: the loose locks' ends, each braid and tail, the short top in proportion
{
  const s = base.H.scale, longer = M.make(MAN, "thinning_locks", LM, "man", undefined, { length: 10 }), shorter = M.make(MAN, "thinning_locks", LM, "man", undefined, { length: -5 });
  const d1 = (lowest(base, /^locks/) - lowest(longer, /^locks/)) / s * 100, d2 = (lowest(shorter, /^locks/) - lowest(base, /^locks/)) / s * 100;
  const tail0 = M.make(MAN, "top_knot_tail", LM, "man"), tail1 = M.make(MAN, "top_knot_tail", LM, "man", undefined, { length: 10 }), dt = (lowest(tail0, /^tail/) - lowest(tail1, /^tail/)) / s * 100;
  const br0 = M.make(WOMAN, "long_side_braid", LM, "woman"), br1 = M.make(WOMAN, "long_side_braid", LM, "woman", undefined, { length: 8 }), db = (lowest(br0, /^braid/) - lowest(br1, /^braid/)) / br0.H.scale * 100;
  const crop0 = M.make(MAN, "rough_crop", LM, "man"), crop1 = M.make(MAN, "rough_crop", LM, "man", undefined, { length: 5 }), cl = r => { let L = 0, n = 0; for (const x of kinds(r, /^cap$/)) { const P = x.P; for (let i = 3; i < P.length; i += 3) L += Math.hypot(P[i] - P[i - 3], P[i + 1] - P[i - 2], P[i + 2] - P[i - 1]); n++; } return L / n; };
  const kc = cl(crop1) / cl(crop0);
  check("length: 10 cm longer takes the loose locks' ends about 10 cm lower, 5 cm shorter about 5 cm higher (within 2.5 cm)", Math.abs(d1 - 10) < 2.5 && Math.abs(d2 - 5) < 2.5, "longer " + d1.toFixed(1) + " cm, shorter " + d2.toFixed(1) + " cm");
  check("length: a tail and a braid grow by about the same (within 3 cm), a short top's locks in proportion (5 cm on 11 cm locks: 1.2 to 1.7 times)", Math.abs(dt - 10) < 3 && Math.abs(db - 8) < 3 && kc > 1.2 && kc < 1.7, "tail " + dt.toFixed(1) + " cm, braid " + db.toFixed(1) + " cm, top locks x" + kc.toFixed(2));
}
// 3. volume: the top and the long locks stand farther off the head (the mean of every hair point's distance from the
// head's middle)
{
  const off = r => { const H = r.H; let a = 0, n = 0; for (const p of M.parts(r).filter(p => p[3])) { const P = p[1]; for (let i = 0; i < P.length; i += 3) { a += Math.hypot(P[i] - H.C[0], P[i + 1] - H.C[1], P[i + 2] - H.C[2]); n++; } } return a / n; };
  const res = ["rough_crop", "thinning_locks"].map(id => { const c0 = M.make(MAN, id, LM, "man"), up = M.make(MAN, id, LM, "man", undefined, { volume: 1.4 }), dn = M.make(MAN, id, LM, "man", undefined, { volume: 0.7 }); return [id, (off(up) - off(c0)) * 1000, (off(c0) - off(dn)) * 1000]; });
  check("volume: fuller stands the top and the long locks farther off the head, thinner nearer (each by 0.8 mm or more on average)", res.every(([, a, b]) => a > 0.8 && b > 0.8), res.map(([id, a, b]) => id + " +" + a.toFixed(1) + " / -" + b.toFixed(1) + " mm").join(", "));
}
// 4. colour
{
  const grey = M.SHADES.find(x => x.id === "grey").colour, r = M.make(MAN, "rough_crop", LM, "man", undefined, { colour: grey });
  check("colour: the hair takes the colour picked (one of " + M.SHADES.length + " natural shades, or any)", r.colour.every((v, k) => Math.abs(v - grey[k]) < 1e-9) && M.SHADES.length >= 8, r.colour.join(", "));
}
// 5. new locks in one area: that area changes, the rest is kept exactly
{
  const a0 = partsBy(base), r = M.make(MAN, "thinning_locks", LM, "man", undefined, { rolls: { back: 1 } }), a1 = partsBy(r);
  const moved = nm => { const p = a0[nm], q = a1[nm]; if (!p || !q || p.length !== q.length) return true; for (let k = 0; k < p.length; k++) if (p[k] !== q[k]) return true; return false; };
  const keep = ["hair_solid_front", "hair_cards_front", "hair_solid_left", "hair_cards_left", "hair_solid_right", "hair_cards_right"].filter(moved);
  check("new locks at the back: the back's locks drawn anew (its long locks and their strands)", moved("hair_solid_back") && moved("hair_cards_back"));
  check("new locks at the back: the front and both sides kept exactly", !keep.length, keep.join(", ") || "6 parts the same");
  const twice = M.make(MAN, "thinning_locks", LM, "man", undefined, { rolls: { back: 2 } });
  check("each new draw is new, and the same draw gives the same hair", moved.call(null, "hair_solid_back") && print(twice) !== print(r) && print(M.make(MAN, "thinning_locks", LM, "man", undefined, { rolls: { back: 1 } })) === print(r));
}
// 6. every style at the far ends of the controls: within the triangle budget, in time, hair kept off the face
{
  const bad = [];
  for (const s of M.STYLES) for (const own of [{ length: 15, volume: 1.4 }, { length: -10, volume: 0.7 }]) {
    const V = s.for[0] === "man" || s.for[0] === "boy" ? MAN : WOMAN, r = M.make(V, s, LM, s.for[0], undefined, own);
    if (r.headTris > CA.HEAD_BUDGET * 1.0001 || r.ms > 8000) bad.push(s.id + " " + JSON.stringify(own) + ": " + r.headTris + " triangles, " + (r.ms / 1000).toFixed(1) + " s");
  }
  check("every style at the ends of length and volume: within the head's triangle budget (" + CA.HEAD_BUDGET + ") and made in under 8 s", !bad.length, bad.slice(0, 3).join("; ") || M.STYLES.length * 2 + " made");
}
// 7. the style file: a short recipe; opened again it makes the same hair; the owner's rules hold
{
  const own = { length: 6, volume: 1.2, colour: M.SHADES[3].colour, rolls: { left_side: 1 } }, f = M.styleFile("thinning_locks", "man", "short_full", own), j = JSON.parse(JSON.stringify(f));
  const o = M.readStyleFile(j), a = M.make(MAN, "thinning_locks", LM, "man", "short_full", own), b = M.make(MAN, o.style, LM, o.who, o.beard, o.own);
  check("a style file: a short recipe (the style, who, the beard, your changes; under 1 KB), opened again it makes the same hair", JSON.stringify(f).length < 1024 && print(a) === print(b), JSON.stringify(f).length + " bytes");
  const refuse = [["long_side_braid", "man", ""], ["thinning_locks", "woman", ""], ["buns_braids", "girl", "short_full"], ["nonesuch", "man", ""]].map(([st, who, bd]) => { try { M.readStyleFile({ kind: "meshbarber-style", version: 1, style: st, who, beard: bd, own: {} }); return st + " for a " + who + " opened"; } catch (e) { return null; } }).filter(x => x);
  let notFile = false; try { M.readStyleFile({ hello: 1 }); } catch (e) { notFile = /not a MeshBarber style file/.test(e.message); }
  check("a style file breaking the owner's rules is refused (a woman's style for a man, a man's for a woman, a beard on a girl, a style we don't have), and so is a file of another kind", !refuse.length && notFile, refuse.join("; "));
}
done();
