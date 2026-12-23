// The hair maker's one doorway: a head (13,380 points in the hair's frame: x front, y left, z up, metres) and a built-in
// style in, the hair out (cards, solid pieces, the fit log), and that hair as a .glb the way the offline maker writes it.
// The page and the checks both come in here.
(function makerSource(root) {
  "use strict";
  const BRK0 = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const NODE = typeof module !== "undefined" && module.exports;
  const req = (p, g) => (NODE ? require(p) : root[g]);
  const HD = req("./head.js", "MeshBarberHead"), CA = req("./cards.js", "MeshBarberCards"), FL = req("./flow.js", "MeshBarberFlow"), GO = req("./glb_out.js", "MeshBarberGlbOut");
  const BD = req("./body_data.js", "MeshBarberBodyData"), CAST = req("./styles.js", "MeshBarberStyles"), LIB = req("./library.js", "MeshBarberLibrary");
  // the built-in styles: the four approved cast styles, then the library (each library style marked so)
  // the approved cast styles were made before the ear rule; the owner turned it on for them too (16 Dec 2026), so it
  // is one of the rules their approved version was made without (checked against the approved print with it held off)
  const STYLES = CAST.map(s => Object.assign({}, s, { approved_as: Object.assign({ ear_clear: 0, braid_join: 0, beard_natural: 0 }, s.approved_as) })).concat(LIB.map(s => Object.assign({ held: {}, approved_as: {}, library: true }, s)));
  if (BRK0 === "bothsexes") STYLES.find(s => s.id === "rough_crop").for.push("woman"); // break: a man's style offered to women
  if (BRK0 === "lockssplit") STYLES.find(s => s.id === "rope_locks").for = ["man"]; // break: locks kept from women

  // the three Stone Age beards (hair plan: short full; long full, as Hesk's; moustache and chin), a separate part that
  // goes on any man's style; a style's own beard is used when none is picked
  const BEARD_BASE = { on: true, cheek_curve: 1.1, moustache_droop: 0.01, line: "natural", lip_gap: 0.0025 };
  const BEARDS = [
    { id: "short_full", name: "Short full beard", beard: Object.assign({}, BEARD_BASE, { length: BRK0 === "shortlong" ? 0.2 : 0.03 }) },
    { id: "long_full", name: "Long full beard", beard: Object.assign({}, BEARD_BASE, { length: 0.2 }) },
    { id: "mous_chin", name: "Moustache and chin", beard: Object.assign({}, BEARD_BASE, { length: 0.07, shape: "mous_chin" }) },
  ];
  const beardById = id => BEARDS.find(b => b.id === id);
  let BODY = null;
  function body() { // the body's triangles and skin points, from hair/body_data.js
    if (BODY) return BODY;
    const bin = NODE ? Buffer.from(BD.tri, "base64") : Uint8Array.from(atob(BD.tri), ch => ch.charCodeAt(0));
    const u8 = new Uint8Array(bin.length); u8.set(bin);
    const tri = Int32Array.from(new Uint16Array(u8.buffer)), skin = new Uint8Array(13380);
    for (let i = 0; i < BD.skin.length; i += 2) skin.fill(1, BD.skin[i], BD.skin[i] + BD.skin[i + 1]);
    return (BODY = { tri, skin });
  }
  const styleById = id => STYLES.find(s => s.id === id);
  // the recipe as built: the style's recipe with its held rules (a copy; the built-in is never changed)
  function recipe(style) {
    const st = JSON.parse(JSON.stringify(style.recipe));
    const held = BRK === "tipheld" ? Object.assign({}, style.approved_as, style.held) : style.held; // the break puts the approved version's holds back
    if (held && Object.keys(held).length) st.game = Object.assign({}, st.game || {}, held);
    return st;
  }
  // who a figure is: a man, a woman, a boy or a girl. Men never get women's styles and women never men's; women and
  // children never get beards (the owner's rules, 4 Dec 2026)
  const WHO = ["man", "woman", "boy", "girl"], WHO_NAMES = { man: "Man", woman: "Woman", boy: "Boy", girl: "Girl" };
  const BRK = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const fits = (style, who) => BRK === "anystyle" || (style.for || []).includes(who);
  const stylesFor = who => STYLES.filter(s => fits(s, who));
  const beardAllowed = who => BRK === "beardanyone" || who === "man";
  // your own changes to a style (plan stage 7), each a small change to its recipe; a style file holds the style's id and
  // these, nothing else (the built-in recipe is never changed):
  //   length: centimetres longer (+) or shorter (-) than the style, -10 to +15: the loose locks' ends, each braid and tail,
  //     and the short top's locks in proportion (an 11 cm top lock grows by the same centimetres)
  //   volume: how full, 0.7 to 1.4 times the style: how far the top and the long locks stand off the head
  //   colour: [r, g, b] 0 to 1, or left out for the style's own
  //   look: how the hair is made (see LOOKS), left out for the first version
  //   rolls: { area: n } a new draw of that area's locks (fringe, crown, left_side, right_side, back, nape), the rest kept
  const AREAS = ["fringe", "crown", "left_side", "right_side", "back", "nape"];
  const OWN = { length: [-10, 15], volume: [0.7, 1.4] };
  // a parting: down the middle, or on the wearer's left or right (their left is the figure's +y)
  const PARTS = [{ id: "middle", name: "Middle" }, { id: "left", name: "Left" }, { id: "right", name: "Right" }];
  const SHADES = [ // natural hair, darkest first (the cast's own shades among them)
    { id: "black", name: "Black", colour: [0.035, 0.03, 0.028] }, { id: "dark_brown", name: "Dark brown", colour: [0.11, 0.075, 0.05] },
    { id: "brown", name: "Brown", colour: [0.17, 0.11, 0.07] }, { id: "auburn", name: "Auburn", colour: [0.28, 0.11, 0.05] },
    { id: "light_brown", name: "Light brown", colour: [0.3, 0.2, 0.12] }, { id: "dark_blond", name: "Dark blond", colour: [0.42, 0.31, 0.18] },
    { id: "grey", name: "Grey", colour: [0.42, 0.41, 0.4] }, { id: "white", name: "White", colour: [0.72, 0.71, 0.69] }];
  // how the hair is made: falling hair (hair/flow.js), where every lock grows along the head and falls from its root, is
  // the tool's own since the owner approved all 13 styles and 3 beards of it (21 Dec 2026); the first version
  // (hair/cards.js) stays as a choice. Any style can be made either way
  const LOOKS = [{ id: "falling", name: "Falling hair", words: "Every lock grows along the head and falls by its own weight, over the hair under it and onto the shoulders" }, { id: "", name: "First version", words: "The hair this tool made at first" }];
  const LOOK = "falling"; // what the page starts with (a recipe or a style file that names no look was made before there were two: it keeps the first version)
  const clampTo = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  function cleanOwn(own) {
    own = own || {}; const o = {};
    if (isFinite(+own.length) && +own.length) o.length = clampTo(Math.round(+own.length), OWN.length);
    if (isFinite(+own.volume) && Math.abs(+own.volume - 1) > 1e-6) o.volume = +clampTo(+own.volume, OWN.volume).toFixed(2);
    if (Array.isArray(own.colour) && own.colour.length === 3 && own.colour.every(v => isFinite(+v))) o.colour = own.colour.map(v => +clampTo(+v, [0, 1]).toFixed(3));
    const rolls = {}; for (const a of AREAS) if (own.rolls && (own.rolls[a] | 0) > 0) rolls[a] = own.rolls[a] | 0;
    if (Object.keys(rolls).length) o.rolls = rolls;
    if (PARTS.some(p => p.id === own.part)) o.part = own.part;
    if (own.look && LOOKS.some(l => l.id === own.look) && BRK !== "flowkeep") o.look = own.look;
    return o;
  }
  function adjust(st, own) {
    const o = cleanOwn(own), d = (o.length || 0) / 100;
    if (d && BRK !== "nolength") {
      if (st.locks) st.locks.length = Math.max(-0.04, (st.locks.length || 0) + d); // never above 4 cm over the chin
      for (const b of st.braids || []) if (!("bun" in b)) b.length = Math.max(0.05, b.length + d);
      for (const t of st.tails || []) t.length = Math.max(0.05, t.length + d);
      const k = clampTo(1 + d / 0.11, [0.5, 2.4]); for (const a of AREAS) st.area[a].length *= k; st.topScale = k; // (hair/flow.js: long hair already has its extra centimetres)
    }
    if (o.volume && BRK !== "novolume") st.body.volume = o.volume; // the top's height off the scalp and the long locks' standing off
    if (o.colour && BRK !== "nocolour") st.colour = o.colour.slice();
    if (o.part && BRK !== "nopart") st.part = o.part; // the top's hair combed away from a parting line (hair/paths.js partOf)
    // (break rollall: every area drawn anew, not just the one asked for)
    if (o.rolls && BRK !== "noroll") for (const a of BRK === "rollall" ? AREAS : Object.keys(o.rolls)) st.area[a].seed = (st.area[a].seed | 0) + (o.rolls[a] || 1);
    return st;
  }
  // a style file (a short recipe): the style's id, who, the beard, your changes. Opening one checks the owner's rules
  // again (men never women's styles, women and children never beards) and refuses a file that breaks them
  const STYLE_FILE = "meshbarber-style";
  function styleFile(styleId, who, beard, own) { return { kind: STYLE_FILE, version: 1, style: styleId, who, beard: beard || "", own: cleanOwn(own) }; }
  function readStyleFile(j) {
    if (!j || j.kind !== STYLE_FILE || j.version !== 1) throw new Error("This is not a MeshBarber style file.");
    const style = styleById(j.style); if (!style) throw new Error("This style file names a style MeshBarber does not have (" + j.style + ").");
    if (!WHO.includes(j.who)) throw new Error("This style file does not say who the hair is for.");
    if (!fits(style, j.who) && BRK !== "fileanyone") throw new Error(style.name + " is not a style for a " + j.who + ".");
    if (j.beard && j.beard !== "none" && (!beardById(j.beard) || (!beardAllowed(j.who) && BRK !== "fileanyone"))) throw new Error("Only men get beards.");
    return { style: style.id, who: j.who, beard: j.beard || "", own: cleanOwn(j.own) };
  }
  // V: the head's 13,380 points; LM: head/head_landmarks.json; style: a built-in (or its id); who: one of WHO
  // beard: a beard's id, "none", or left out for the style's own; own: your changes (see adjust)
  // head: a head that is not MakeHuman's (head_core's report.head, with its on and near), left out for MakeHuman's
  function make(V, style, LM, who, beard, own, head) {
    if (typeof style === "string") style = styleById(style);
    if (!WHO.includes(who)) throw new Error("Say who this is (a man, a woman, a boy or a girl) before growing hair.");
    if (!fits(style, who)) throw new Error(style.name + " is not a style for a " + who + ".");
    const st = adjust(recipe(style), own);
    if (beard === "none") st.beard = Object.assign({}, st.beard, { on: false });
    else if (beard) { const b = beardById(beard); if (!b) throw new Error("No beard called " + beard + "."); if (!beardAllowed(who)) throw new Error("Only men get beards."); st.beard = JSON.parse(JSON.stringify(b.beard)); }
    if (st.beard && st.beard.on && !beardAllowed(who)) st.beard.on = false;
    const b = body(), H = new HD.Head(V, b.tri, b.skin, LM, head && head.on ? head : undefined), t = Date.now(), falling = cleanOwn(own).look === "falling" && BRK !== "nolook", res = (falling ? FL : CA).build(H, st, LM);
    res.ms = Date.now() - t; res.H = H; res.style = style; res.colour = st.colour; res.who = who; res.beard = !!(st.beard && st.beard.on); res.own = cleanOwn(own); res.recipe = styleFile(style.id, who, beard, own);
    return res;
  }
  // the hair as the offline maker's .glb (png: the strand picture's PNG bytes; the fingerprint leaves pictures out)
  function glb(res, png) { return GO.writeGlb(GO.hairParts(res.H, res), res.colour, png || new Uint8Array(8)); }
  const api = { AREAS, OWN, PARTS, LOOKS, LOOK, SHADES, cleanOwn, adjust, styleFile, readStyleFile, STYLES, BEARDS, beardById, WHO, WHO_NAMES, stylesFor, fits, beardAllowed, styleById, recipe, make, glb, body, fingerprint: GO.fingerprint, parts: (res) => GO.hairParts(res.H, res) };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberMaker = api;
})(typeof window !== "undefined" ? window : null);
