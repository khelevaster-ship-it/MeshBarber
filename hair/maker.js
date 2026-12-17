// The hair maker's one doorway: a head (13,380 points in the hair's frame: x front, y left, z up, metres) and a built-in
// style in, the hair out (cards, solid pieces, the fit log), and that hair as a .glb the way the offline maker writes it.
// The page and the checks both come in here.
(function makerSource(root) {
  "use strict";
  const BRK0 = (typeof process !== "undefined" && process.env && process.env.MESHBARBER_BREAK) || (root && root.MESHBARBER_BREAK) || "";
  const NODE = typeof module !== "undefined" && module.exports;
  const req = (p, g) => (NODE ? require(p) : root[g]);
  const HD = req("./head.js", "MeshBarberHead"), CA = req("./cards.js", "MeshBarberCards"), GO = req("./glb_out.js", "MeshBarberGlbOut");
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
  // V: the head's 13,380 points; LM: head/head_landmarks.json; style: a built-in (or its id); who: one of WHO
  // beard: a beard's id, "none", or left out for the style's own
  function make(V, style, LM, who, beard) {
    if (typeof style === "string") style = styleById(style);
    if (!WHO.includes(who)) throw new Error("Say who this is (a man, a woman, a boy or a girl) before growing hair.");
    if (!fits(style, who)) throw new Error(style.name + " is not a style for a " + who + ".");
    const st = recipe(style);
    if (beard === "none") st.beard = Object.assign({}, st.beard, { on: false });
    else if (beard) { const b = beardById(beard); if (!b) throw new Error("No beard called " + beard + "."); if (!beardAllowed(who)) throw new Error("Only men get beards."); st.beard = JSON.parse(JSON.stringify(b.beard)); }
    if (st.beard && st.beard.on && !beardAllowed(who)) st.beard.on = false;
    const b = body(), H = new HD.Head(V, b.tri, b.skin, LM), t = Date.now(), res = CA.build(H, st, LM);
    res.ms = Date.now() - t; res.H = H; res.style = style; res.colour = st.colour; res.who = who; res.beard = !!(st.beard && st.beard.on);
    return res;
  }
  // the hair as the offline maker's .glb (png: the strand picture's PNG bytes; the fingerprint leaves pictures out)
  function glb(res, png) { return GO.writeGlb(GO.hairParts(res.H, res), res.colour, png || new Uint8Array(8)); }
  const api = { STYLES, BEARDS, beardById, WHO, WHO_NAMES, stylesFor, fits, beardAllowed, styleById, recipe, make, glb, body, fingerprint: GO.fingerprint, parts: (res) => GO.hairParts(res.H, res) };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberMaker = api;
})(typeof window !== "undefined" ? window : null);
