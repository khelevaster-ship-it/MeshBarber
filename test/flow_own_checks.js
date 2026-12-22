// Your own styles with falling hair (hair/flow.js): the length, volume, colour, parting and new locks each do what they
// say and break none of the looks' rules at the ends of their range; the look is kept in a style file, and a style file or
// a recipe that names no look is still the first version, unchanged.   node test/flow_own_checks.js
"use strict";
const { check, done } = require("./check.js");
const BREAKS = {
  nolength: "the length control changes nothing",
  novolume: "the volume control changes nothing",
  nocolour: "the colour control changes nothing",
  noroll: "new locks in one area: nothing drawn anew",
  flowroll: "new locks in one area draw every area anew",
  flowpart: "the parting control changes nothing",
  flowsides: "more volume stands the sides out as much as the top (they open over the ears)",
  flowstray: "a lock that swings out past the ears like a loop kept",
  flowgrown: "longer hair grown twice as much as asked (its extra centimetres counted again as a longer top)",
  flowcrop: "a short cut grown long left to hang over the eyes",
  nolook: "the way of making hair not listened to (every style the first version)",
  flowkeep: "a style file forgets how its hair was made",
};
module.exports = { BREAKS };
if (require.main !== module) return;

const M = require("../hair/maker.js"), Q = require("./flow_measure.js"), PA = require("../hair/paths.js"), LM = Q.LM, print = r => M.fingerprint(M.glb(r)).print;
const MAN = Q.read(Q.CAST.H01), OLD = Q.read(Q.CAST.H03), WOMAN = Q.read(Q.CAST.H02), KID = Q.read(Q.CAST.H04);
const make = (V, id, who, own, bd) => M.make(V, id, LM, who, bd || "none", Object.assign({ look: "falling" }, own || {}));
const lowest = (r, re) => { let z = Infinity; for (const x of r.rec) if (re.test(x.kind)) for (let i = 2; i < x.P.length; i += 3) z = Math.min(z, x.P[i]); return z / r.H.scale * 100; };
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), len = P => { let L = 0; for (let i = 3; i < P.length; i += 3) L += Math.hypot(P[i] - P[i - 3], P[i + 1] - P[i - 2], P[i + 2] - P[i - 1]); return L; };
const loose = make(WOMAN, "long_side_braid", "woman"), swept = make(MAN, "pushed_back", "man"), crop = make(MAN, "rough_crop", "man");

// 1. the look itself: named, it is falling hair; not named, or a name the tool doesn't have, the first version
check("falling hair where it is asked for, the first version where no way of making hair is named (an older style file) or the name is unknown", swept.flow === true && !M.make(MAN, "pushed_back", LM, "man", "none").flow && !M.make(MAN, "pushed_back", LM, "man", "none", { look: "nonesuch" }).flow);
check("the page starts with falling hair, and both ways are offered", M.LOOK === "falling" && M.LOOKS.map(l => l.id).sort().join() === ",falling" && M.LOOKS.every(l => l.name && l.words));

// 2. length
{
  const a = make(WOMAN, "long_side_braid", "woman", { length: 10 }), b = make(WOMAN, "long_side_braid", "woman", { length: -10 }), d = [lowest(loose, /^locks$/) - lowest(a, /^locks$/), lowest(b, /^locks$/) - lowest(loose, /^locks$/)], w = lowest(loose, /^braid/) - lowest(a, /^braid/);
  check("length: 10 cm longer takes loose hair's ends about 10 cm lower and 10 cm shorter about 10 cm higher, a braid with them (within 4 cm)", d.every(v => Math.abs(v - 10) < 4) && Math.abs(w - 10) < 4, d.concat(w).map(v => v.toFixed(1)).join(", ") + " cm");
  const k = mean(make(MAN, "rough_crop", "man", { length: 5 }).rec.map(e => len(e.P))) / mean(crop.rec.map(e => len(e.P))); check("length: a short cut's tufts in proportion (5 cm: 1.15 to 1.7 times as long)", k > 1.15 && k < 1.7, "x" + k.toFixed(2));
}

// 3. volume
{
  const up = make(WOMAN, "long_side_braid", "woman", { volume: 1.4 }), dn = make(WOMAN, "long_side_braid", "woman", { volume: 0.7 }), high = r => { const H = r.H, s = H.scale, h = []; for (const e of r.rec) if (e.kind === "locks") for (let i = 0; i < e.P.length; i += 3) if (e.P[i + 2] > H.C[2] + 0.06 * s) h.push(Math.hypot(e.P[i] - H.C[0], e.P[i + 1] - H.C[1], e.P[i + 2] - H.C[2]) / s * 1000); return mean(h); }, h = [dn, loose, up].map(high);
  check("volume: fuller stands the top higher off the head, thinner nearer (by 1 mm or more on average)", h[1] - h[0] > 1 && h[2] - h[1] > 1, h.map(v => v.toFixed(1)).join(" < ") + " mm");
  // more volume stands the top up; the sides stay down over the ears: how far hair stands out past the ears, and the ears still covered
  const off = [loose, up].map(r => Q.gravity(r).off * 1000), ears = r => { const H = r.H, s = H.scale, E = [LM.ear_l, LM.ear_r].map(I => [0, 1, 2].map(k => mean(I.map(i => H.v[i * 3 + k])))); return Math.min(...E.map(c => r.rec.filter(e => e.kind === "locks" && (() => { for (let i = 0; i < e.P.length; i += 3) if (Math.hypot(e.P[i] - c[0], e.P[i + 2] - c[2]) < 0.015 * s && (e.P[i + 1] - H.C[1]) * (c[1] - H.C[1]) > 0) return true; return false; })()).length)); }, n = [loose, up].map(ears);
  check("volume: at its fullest the sides stay down over the ears (no more than 5 mm farther out, the ears still under the hair)", off[1] - off[0] < 5 && n[1] >= Math.max(4, 0.6 * n[0]), off.map(v => v.toFixed(1)).join(" -> ") + " mm, " + n.join(" -> ") + " strands over an ear");
}

// 4. colour
{ const grey = M.SHADES.find(x => x.id === "grey").colour, r = make(MAN, "rough_crop", "man", { colour: grey }); check("colour: the hair takes the colour picked, its shape unchanged", r.colour.every((v, k) => Math.abs(v - grey[k]) < 1e-9) && r.cards.V.every((v, i) => v === crop.cards.V[i]), r.colour.join(", ")); }

// 5. new locks in one area
{
  const r = make(WOMAN, "long_side_braid", "woman", { rolls: { back: 1 } }), H = r.H, key = e => Array.from(e.P).map(v => v.toFixed(7)).join(), area = e => { const d = [0, 1, 2].map(k => e.P[k] - H.C[k]), l = Math.hypot(...d); return PA.areaOf(d.map(x => x / l)); }, was = new Set(loose.rec.map(key)), L = r.rec.filter(e => /^(locks|cap)/.test(e.kind)), kept = f => { const x = L.filter(f); return x.filter(e => was.has(key(e))).length / x.length; }, back = kept(e => area(e) === "back"), rest = kept(e => area(e) !== "back");
  check("new locks at the back: the back's hairs drawn anew, the rest kept as they were (over 95% of them, hair for hair)", back < 0.3 && rest > 0.95, "back " + (100 * back).toFixed(0) + "% kept, the rest " + (100 * rest).toFixed(0) + "%");
  check("the same draw gives the same hair, another draw other hair", print(make(WOMAN, "long_side_braid", "woman", { rolls: { back: 1 } })) === print(r) && print(make(WOMAN, "long_side_braid", "woman", { rolls: { back: 2 } })) !== print(r));
}

// 6. a parting: the top's front falls away from its line, each side to its own side, and the line sits where it was asked for
{
  const parts = ["middle", "left", "right"].map(p => [p, make(MAN, "pushed_back", "man", { part: p })]), side = (r, y) => { const H = r.H; let n = 0, right = 0, cross = 0; for (const e of r.rec) { const at = i => { const d = [0, 1, 2].map(k => e.P[i * 3 + k] - H.C[k]), l = Math.hypot(...d); return d.map(x => x / l); }, a = at(0), m = e.P.length / 3; if (a[0] < 0 || a[2] < 0.6 || Math.abs(a[1] - y) < 0.02 || m < 8) continue; const b = at(Math.min(m - 1, 7)); n++; if (Math.sign(b[1] - a[1]) === Math.sign(a[1] - y)) right++; for (let i = 1; i < Math.min(m, 12); i++) if ((at(i)[1] - y) * (a[1] - y) < 0) { cross++; break; } } return { n, right: right / n, cross: cross / n }; };
  const res = parts.map(([p, r]) => [p, side(r, PA.partY(p))]);
  check("a parting (middle, left, right): the front of the top falls away from its line to its own side, and next to none crosses it", res.every(([, o]) => o.n > 40 && o.right > 0.93 && o.cross < 0.03), res.map(([p, o]) => p + " " + (100 * o.right).toFixed(0) + "% away, " + (100 * o.cross).toFixed(0) + "% across").join("; "));
  check("a left parting is on the wearer's left (the figure's +y), a right one on the right", PA.partY("left") > 0.25 && PA.partY("right") < -0.25 && print(parts[1][1]) !== print(parts[2][1]));
  const b = parts.map(([p, r]) => [p, Q.bare(r, 4000)]); check("a parting is a line, not a bare band (no bare place more than 1 cm from its nearest strand)", b.every(([, x]) => x.wide < 0.0105 && x.share < 0.1), b.map(([p, x]) => p + " " + (100 * x.share).toFixed(1) + "% " + (1000 * x.wide).toFixed(1) + " mm").join(", "));
}

// 7. every style at the far ends of its controls keeps the rules that matter most
{
  const bad = [], who = s => s.for[0], HEAD = { man: MAN, woman: WOMAN, girl: KID, boy: KID };
  for (const s of M.STYLES) for (const own of [{ length: 15, volume: 1.4, part: "left" }, { length: -10, volume: 0.7, part: "middle" }]) {
    const r = make(s.id === "thinning_locks" ? OLD : HEAD[who(s)], s.id, who(s), own), t = Q.through(r), g = Q.gravity(r), f = Q.face(r), br = Q.braids(r), say = m => bad.push(s.id + (own.length > 0 ? " long and full: " : " short and thin: ") + m);
    if (r.headTris > 12000) say(r.headTris + " triangles"); if (r.ms > 8000) say(r.ms + " ms"); if (t.skin) say(t.skin + " in the skin"); if (t.ear) say(t.ear + " through an ear"); if (g.air) say(g.air + " in the air " + JSON.stringify(g.kinds)); if (g.off > 0.024) say("off the ear " + (g.off * 1000).toFixed(0) + " mm"); if (f.eyes) say(f.eyes + " in front of an eye"); if (f.fringe < 0) say("fringe " + (f.fringe * 1000).toFixed(1)); for (const b of br) if (b.over > 0.1 || b.down > 41) say("braid " + b.over.toFixed(2) + " " + b.down.toFixed(0));
  }
  check("every style, long and full with a side parting and short and thin with a middle one: within the budget and in time, nothing in the skin, through an ear, in the air or over the eyes, braids on top", !bad.length, bad.slice(0, 5).join("; ") + (bad.length > 5 ? " and " + (bad.length - 5) + " more" : ""));
}

// 8. the style file keeps the look
{
  const own = { length: 6, volume: 1.2, part: "right", look: "falling" }, f = JSON.parse(JSON.stringify(M.styleFile("pushed_back", "man", "short_full", own))), o = M.readStyleFile(f);
  check("a style file keeps how its hair was made: opened again it makes the same falling hair; one from before (no look) opens as the first version", o.own.look === "falling" && print(M.make(MAN, o.style, LM, o.who, o.beard, o.own)) === print(M.make(MAN, "pushed_back", LM, "man", "short_full", own)) && !("look" in M.readStyleFile({ kind: "meshbarber-style", version: 1, style: "pushed_back", who: "man", beard: "", own: { length: 6 } }).own));
}
done();
