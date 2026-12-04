// The hair maker's one doorway: a head (13,380 points in the hair's frame: x front, y left, z up, metres) and a built-in
// style in, the hair out (cards, solid pieces, the fit log), and that hair as a .glb the way the offline maker writes it.
// The page and the checks both come in here.
(function makerSource(root) {
  "use strict";
  const NODE = typeof module !== "undefined" && module.exports;
  const req = (p, g) => (NODE ? require(p) : root[g]);
  const HD = req("./head.js", "MeshBarberHead"), CA = req("./cards.js", "MeshBarberCards"), GO = req("./glb_out.js", "MeshBarberGlbOut");
  const BD = req("./body_data.js", "MeshBarberBodyData"), STYLES = req("./styles.js", "MeshBarberStyles");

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
    if (style.held && Object.keys(style.held).length) st.game = Object.assign({}, st.game || {}, style.held);
    return st;
  }
  // V: the head's 13,380 points; LM: head/head_landmarks.json; style: a built-in (or its id)
  function make(V, style, LM) {
    if (typeof style === "string") style = styleById(style);
    const b = body(), H = new HD.Head(V, b.tri, b.skin, LM), st = recipe(style), t = Date.now(), res = CA.build(H, st, LM);
    res.ms = Date.now() - t; res.H = H; res.style = style; res.colour = st.colour;
    return res;
  }
  // the hair as the offline maker's .glb (png: the strand picture's PNG bytes; the fingerprint leaves pictures out)
  function glb(res, png) { return GO.writeGlb(GO.hairParts(res.H, res), res.colour, png || new Uint8Array(8)); }
  const api = { STYLES, styleById, recipe, make, glb, body, fingerprint: GO.fingerprint, parts: (res) => GO.hairParts(res.H, res) };
  if (NODE) module.exports = api;
  if (root) root.MeshBarberMaker = api;
})(typeof window !== "undefined" ? window : null);
