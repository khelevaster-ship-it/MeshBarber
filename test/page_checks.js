// Page checks (Chromium through Playwright, the page opened from disk): open a figure, the card, the lit scalp for each
// hairline step, the head's points, the refusals, the view controls with pin notes on, kept in the browser, and the
// phone layout.   node test/page_checks.js
// MESHBARBER_BREAK=<name> copies the page with one feature broken on purpose; each must fail a check.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const F = require("./fixtures.js"), { check, done } = require("./check.js");
const BREAKS = {
  scalplight: "the scalp is not lit", stepclick: "the hairline buttons do nothing", refusal: "a refusal is shown as a pass",
  marks: "the head's points are not shown", testmodel: "Load the test model points at a missing file",
  pinsteal: "pin notes take every button, so right drag no longer turns", viewkeys: "R no longer goes back to the head",
  headview: "the view opens on the whole figure, not the head", phonewide: "the panel too wide for a phone", remember: "nothing is kept in the browser",
  nohair: "picking a style grows nothing", hairframe: "the hair not turned into the file's frame (it lands off the head)",
  scalpunder: "the lit scalp still drawn under the hair", stylekeep: "the style not kept in the browser",
  whoall: "every style offered to everyone (a man offered a girl's buns)",
  exportclick: "the Export buttons do nothing", swingclick: "the Swing button does nothing", swingstiff: "the hair carried by the head alone (no swing)", swingbody: "the figure not moved (the hair swings on a still body)", exportplace: "the hair exported away from where it was grown (not in the file's frame)", nosidecar: "no swing hand-off saved beside the file", ownlength: "the Length slider does nothing", ownfile: "Open style file loses the changes in it", ownkeep: "your own changes not kept in the browser", ownpart: "the Parting buttons do nothing", crowdclick: "the Crowd version button and the crowd view do nothing",
  lookstart: "the page starts with the first version of the hair", lookclick: "the buttons for how the hair is made do nothing", lookold: "work kept from before falling hair opens with the first version", hairlight: "falling hair drawn with a plain material (no shine along the strands)",
  beardbutton: "the beard buttons do nothing", beardall: "the beard row shown for everyone (a girl offered a beard)",
};
module.exports = { BREAKS };
if (require.main !== module) return;
const B = process.env.MESHBARBER_BREAK || "", DIR = path.join(__dirname, "..");
const EDITS = {
  swingclick: ["app.js", "$(\"swingPlay\").addEventListener(\"click\", () => playSwing());", "$(\"swingPlay\").addEventListener(\"click\", () => {});"],
  swingstiff: ["app.js", "headOnly = false;", "headOnly = true;"],
  swingbody: ["app.js", "b.matrix.fromArray(Lf); b.matrix.decompose(b.position, b.quaternion, b.scale);", ""],
  exportclick: ["app.js", "addEventListener(\"click\", () => exportHair(\"figure\"));", "addEventListener(\"click\", () => {});"],
  ownlength: ["app.js", "$(\"ownLength\").addEventListener(\"change\", e => setOwn({ length: +e.target.value }));", "$(\"ownLength\").addEventListener(\"change\", e => {});"],
  ownpart: ["app.js", "for (const b of pb.children) b.addEventListener(\"click\", () => setOwn({ part: b.dataset.part || null }));", "for (const b of pb.children) b.addEventListener(\"click\", () => {});"],
  crowdclick: ["app.js", "$(\"exportCrowd\").addEventListener(\"click\", () => exportHair(\"crowd\"));\n  $(\"showCrowd\").addEventListener(\"change\", e => showCrowdView(e.target.checked));", "$(\"exportCrowd\").addEventListener(\"click\", () => {});\n  $(\"showCrowd\").addEventListener(\"change\", e => {});"],
  ownfile: ["app.js", "S.who = f.who; S.beard = MK.beardAllowed(f.who) ? f.beard : \"\"; S.own = f.own;", "S.who = f.who; S.beard = MK.beardAllowed(f.who) ? f.beard : \"\"; S.own = {};"],
  ownkeep: ["app.js", "S.own = MK.cleanOwn(w.own);", "S.own = {};"],
  nosidecar: ["app.js", "const side = out.swing ? name.replace(", "const side = false && out.swing ? name.replace("],
  exportplace: ["hair/export.js", "p[2] + og[2]]).map(x => x * u);", "p[2] + og[2]]).map(x => x * u + 0.05);"],
  scalplight: ["app.js", "if (S.showScalp && !S.hair) {", "if (false) {"],
  stepclick: ["app.js", "addEventListener(\"click\", () => setStep(s));", "addEventListener(\"click\", () => {});"],
  refusal: ["app.js", "v.className = \"verdict no\";", "v.className = \"verdict ok\";"],
  marks: ["app.js", "if (S.showMarks) {", "if (false) {"],
  testmodel: ["app.js", "await testScript(\"test_model/tobb_dressed.js\")", "await testScript(\"test_model/missing.js\")"],
  pinsteal: ["app.js", "    if (e.pointerType === \"touch\" && pointers.size === 2) { drag = { kind: \"two\" }; return; }\n", "    if (pinNotes && pinNotes.active()) { pinNotes.tryDrop(e.clientX, e.clientY); drag = { kind: \"none\" }; return; }\n    if (e.pointerType === \"touch\" && pointers.size === 2) { drag = { kind: \"two\" }; return; }\n"],
  viewkeys: ["app.js", "if (k === \"r\" || k === \"R\") { setView(\"reset\"); return; }", ""],
  headview: ["app.js", "if (r && r.ok) { // the head", "if (false) { // the head"],
  phonewide: ["index.html", "/* what this tool adds to the shared look */", "#panel { min-width: 640px; }"],
  remember: ["app.js", "if (S.noRemember) return;", "return;"],
  nohair: ["app.js", "S.style = id; showStyles(); await makeHair(id);", "return null;"],
  whoall: ["app.js", "list = S.who ? MK.stylesFor(S.who) : [];", "list = S.who ? MK.STYLES : [];"],
  lookstart: ["app.js", "S.own = { look: MK.LOOK };", "S.own = {};"],
  lookclick: ["app.js", "async function pickLook(id) {", "async function pickLook(id) { return;"],
  lookold: ["app.js", "if (!w.looks) S.own.look = MK.LOOK;", ""],
  hairlight: ["app.js", "if (e.uv && res.flow) {", "if (false) {"],
  beardbutton: ["app.js", "b.addEventListener(\"click\", () => pickBeard(b.dataset.beard));", "b.addEventListener(\"click\", () => {});"],
  beardall: ["app.js", "men = S.who && MK.beardAllowed(S.who);", "men = !!S.who;"],
  hairframe: ["app.js", "new THREE.Matrix4().makeBasis(new THREE.Vector3(...fr.x), new THREE.Vector3(...fr.y), new THREE.Vector3(...fr.z))", "new THREE.Matrix4()"],
  scalpunder: ["app.js", "if (S.showScalp && !S.hair) {", "if (S.showScalp) {"],
  stylekeep: ["app.js", "S.style = w.style || \"\";", "S.style = \"\";"],
};
// the page in a temporary folder, with the break's edit made there (the real files are never touched)
function copyPage() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "meshbarber-"));
  for (const f of ["index.html", "app.js", "style.css", "glb_core.js", "head_core.js", "skeleton_names.js", "pin_notes.js", "coi-serviceworker.js", "spring_core.js", "handoff_core.js", "pipeline_core.js", "suite.js", "suite.css"]) fs.copyFileSync(path.join(DIR, f), path.join(tmp, f));
  for (const d of ["vendor", "test_model", "head", "hair"]) { fs.mkdirSync(path.join(tmp, d)); for (const f of fs.readdirSync(path.join(DIR, d))) fs.copyFileSync(path.join(DIR, d, f), path.join(tmp, d, f)); }
  if (B && EDITS[B]) { const [f, a, b] = EDITS[B], p = path.join(tmp, f), s = fs.readFileSync(p, "utf8"); if (!s.includes(a)) throw new Error("break " + B + " found nothing to change"); fs.writeFileSync(p, s.replace(a, b)); }
  return tmp;
}
(async () => {
  const { chromium } = require("playwright");
  const tmp = copyPage(), url = "file://" + path.join(tmp, "index.html");
  const files = {}; for (const n of ["mixamo", "shuffled", "noskin"]) { files[n] = path.join(tmp, n + ".glb"); fs.writeFileSync(files[n], F.broken[n](F.BOY)); }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(url); await page.evaluate(() => localStorage.setItem("meshbarber:guide", "1"));
    check("the page opens with the drop card", await page.isVisible("#empty h1"), await page.textContent("#empty h1"));
    await page.click("#emptyTest"); await page.waitForFunction(() => (window.__meshbarber.figure && window.__meshbarber.figure.done) || document.querySelector("#toast:not([hidden])"), null, { timeout: 60000 });
    const v = await page.textContent("#verdict");
    check("Load the test model opens Tobb and the card says: the game skeleton and MakeHuman's head", /The game skeleton \(121 bones\), and MakeHuman's head: 22\.3 cm chin to crown\./.test(v), v.slice(0, 90));
    // the view opens on the head: the crown and chin both on screen and the head a good part of its height
    const hv = await page.evaluate(() => { const S = window.__meshbarber, a = window.__meshbarberApi, W = S.figure.report.head.world, P = HeadCore.LM.points, at = i => a.screenOf(new THREE.Vector3(W[i * 3], W[i * 3 + 1], W[i * 3 + 2])), r = document.getElementById("view").getBoundingClientRect(), c = at(P.crown), ch = at(P.chin); return { c, ch, h: r.height, top: r.top, bottom: r.bottom }; });
    check("the view opens on the head (crown and chin on screen, the face over a third of the view's height)", hv.c.y > hv.top && hv.ch.y < hv.bottom && (hv.ch.y - hv.c.y) / hv.h > 0.33, ((hv.ch.y - hv.c.y) / hv.h * 100).toFixed(0) + "% of the height");
    const tris = {};
    for (const s of ["full", "high", "receded", "horseshoe"]) { await page.click("#step-" + s); await page.waitForTimeout(50); tris[s] = await page.evaluate(() => ({ n: window.__meshbarber.scalpTris || 0, step: window.__meshbarber.step, info: document.getElementById("stepInfo").textContent })); }
    check("the scalp lights up for the Full hairline", tris.full.n > 300 && /Full hairline: 322 scalp points/.test(tris.full.info), tris.full.n + " triangles; " + tris.full.info);
    check("each hairline button lights a smaller scalp (Full, High, Receded, Horseshoe) and the card says which", tris.horseshoe.step === "horseshoe" && tris.full.n > tris.high.n && tris.high.n > tris.receded.n && tris.receded.n > tris.horseshoe.n && /Horseshoe hairline/.test(tris.horseshoe.info), JSON.stringify(Object.fromEntries(Object.entries(tris).map(([k, x]) => [k, x.n]))));
    await page.click("#step-full"); await page.waitForTimeout(50);
    const mk = await page.evaluate(() => window.__meshbarber.markCount || 0);
    check("the head's points are shown: brow, crown, nape, chin, front hairline and both ears", mk === 7, mk + " points");
    await page.screenshot({ path: path.join(tmp, "view.png") });
    // the hair: the built-in styles under plain names, grown on the figure's own head
    const names = await page.$$eval("#styles button", bs => bs.map(b => b.textContent)), who = await page.evaluate(() => window.__meshbarber.who);
    check("the test model is a man, and the Hair card offers only men's styles", who === "man" && JSON.stringify(names) === JSON.stringify(["None", "Top knot and tail", "Thinning with long locks", "Rough crop", "Shoulder length, pushed back", "Tail at the nape", "Long back braid", "Locks"]), who + ": " + names.join("; "));
    await page.click("#who button[data-who='girl']"); await page.waitForTimeout(50);
    const girl = await page.$$eval("#styles button", bs => bs.map(b => b.textContent));
    check("said to be a girl, the card offers only women's and girls' styles", JSON.stringify(girl) === JSON.stringify(["None", "Long and loose with a side braid", "Two buns and braids"]) /* the library's women's styles are not for girls */, girl.join("; "));
    check("said to be a girl, no beard row is shown (only men get beards)", await page.evaluate(() => document.getElementById("beards").hidden && !document.querySelectorAll("#beards button").length));
    const refused = await page.evaluate(() => window.__meshbarberApi.pickStyle("thinning_locks").then(h => !h && !window.__meshbarber.hair));
    check("a girl cannot be given a man's style (with a beard) even by asking for it", refused);
    await page.click("#who button[data-who='man']"); await page.waitForTimeout(50);
    await page.click("#styles button[data-style='top_knot_tail']"); await page.waitForFunction(() => !!window.__meshbarber.hair || document.querySelector("#toast:not([hidden])") || window.__meshbarber.style === "top_knot_tail" && document.getElementById("loading").hidden, null, { timeout: 60000 }); await page.waitForTimeout(100);
    const hs = await page.evaluate(() => { const S = window.__meshbarber, h = S.hair; return { h: h && { tris: h.headTris, meshes: h.meshes, ms: h.ms }, info: document.getElementById("hairInfo").textContent, lit: S.scalpTris, box: window.__meshbarberApi.hairBox(), W: S.figure.report.head.world, P: HeadCore.LM.points }; });
    check("Top knot and tail grows on Tobb's head, within the triangle budget, and the card says so", !!hs.h && hs.h.meshes > 0 && hs.h.tris <= 12000 && /Made in [\d.]+ s on this head: [\d,]+ triangles/.test(hs.info), hs.info.slice(0, 140));
    { const at = k => [0, 1, 2].map(q => hs.W[hs.P[k] * 3 + q]), cr = at("crown"), ch = at("chin"), b = hs.box, inside = p => b && p.every((v, q) => v > b.min[q] - 0.01 && v < b.max[q] + 0.01);
      check("the hair sits on the head: the crown is inside the hair, the hair is a head's size, and none of it falls below the shoulders", !!b && inside(cr) && b.max[1] - b.min[1] < 0.6 && b.min[1] > ch[1] - 0.35, b ? "hair from " + b.min.map(v => v.toFixed(2)) + " to " + b.max.map(v => v.toFixed(2)) + "; crown " + cr.map(v => v.toFixed(2)) : "no hair"); }
    check("under the hair the scalp is not lit (it would show between the cards)", hs.lit === 0, hs.lit + " lit triangles");
    // how the hair is made: falling hair from the start, drawn with the tool's own hair light; the first version one click away
    { const look = () => page.evaluate(() => { const S = window.__meshbarber, h = S.hair, m = []; S.hairGroup.children.forEach(x => m.push([!!x.geometry.getAttribute("hairT"), x.material.customProgramCacheKey ? x.material.customProgramCacheKey() : ""])); return { flow: !!(h && h.res.flow), own: S.own.look || "", on: [...document.querySelectorAll("#looks button")].filter(b => b.classList.contains("on")).map(b => b.textContent).join(), names: [...document.querySelectorAll("#looks button")].map(b => b.textContent).join("; "), lit: m.filter(x => x[0] && x[1] === "meshbarber-hair").length, info: document.getElementById("ownInfo").textContent, tris: h && h.headTris }; });
      const until = f => page.waitForFunction(f, null, { timeout: 30000 }).catch(() => {}), a = await look(); await page.click("#looks button[data-look='']"); await until(() => window.__meshbarber.hair && !window.__meshbarber.hair.res.flow); const b = await look();
      await page.click("#looks button[data-look='falling']"); await until(() => window.__meshbarber.hair && window.__meshbarber.hair.res.flow); const c = await look();
      check("the page starts with falling hair, says so, and does not call it a change of yours", a.flow && a.own === "falling" && a.on === "Falling hair" && a.names === "Falling hair; First version" && /No changes yet/.test(a.info), a.names + " / on: " + a.on);
      check("the first version is one click away, and back again gives the same falling hair", !b.flow && b.on === "First version" && c.flow && c.on === "Falling hair" && c.tris === a.tris, a.tris + ", " + b.tris + ", " + c.tris + " triangles");
      check("falling hair is drawn with the tool's own hair light (shine across the strands)", a.lit > 0 && b.lit === 0, a.lit + " meshes"); }
    await page.screenshot({ path: path.join(tmp, "hair.png") });
    await page.click("#styles button[data-style='']"); await page.waitForTimeout(100);
    const off = await page.evaluate(() => ({ h: window.__meshbarber.hair, box: window.__meshbarberApi.hairBox(), lit: window.__meshbarber.scalpTris }));
    check("None takes the hair off and the scalp lights again", !off.h && !off.box && off.lit > 0, JSON.stringify({ hair: !!off.h, lit: off.lit }));
    await page.click("#styles button[data-style='top_knot_tail']"); await page.waitForFunction(() => !!window.__meshbarber.hair, null, { timeout: 60000 }).catch(() => {});
    { // stage 3: a beard on any man's style
      const bn = await page.$$eval("#beards button", bs => bs.map(b => b.textContent));
      check("for a man the Beard row offers the style's own, none, and the three beards", JSON.stringify(bn) === JSON.stringify(["The style's own", "No beard", "Short full beard", "Long full beard", "Moustache and chin"]), bn.join(", "));
      await page.click("#beards button[data-beard='short_full']"); await page.waitForFunction(() => window.__meshbarber.hair && window.__meshbarber.hair.res.beard, null, { timeout: 60000 }).catch(() => {});
      const bd = await page.evaluate(() => { const h = window.__meshbarber.hair; return h && { beard: h.res.beard, n: h.res.counts.beard || 0, tris: h.headTris }; });
      check("picking the short full beard grows it on Top knot and tail, within the budget", !!bd && bd.beard && bd.n > 10 && bd.tris <= 12000, JSON.stringify(bd));
      await page.click("#beards button[data-beard='']"); await page.waitForTimeout(50); await page.waitForFunction(() => window.__meshbarber.hair && !window.__meshbarber.hair.res.beard, null, { timeout: 60000 }).catch(() => {});
    }
    { // stage 5: export, the figure's file with the hair and the hair alone
      const G = require("../glb_core.js"), shown = await page.evaluate(() => !document.getElementById("exportCard").hidden);
      const got = {}, side = {}, dls = []; page.on("download", d => dls.push(d));
      for (const [btn, key] of [["#exportFigure", "figure"], ["#exportHair", "hair"], ["#exportCrowd", "crowd"]]) {
        dls.length = 0; await page.click(btn);
        // the file, then (where hair hangs) its swing hand-off beside it
        for (let w = 0; w < 600 && !(dls.length >= 2 || (dls.length === 1 && w > 40)); w++) await page.waitForTimeout(100);
        for (const d of dls.slice()) { const nm = d.suggestedFilename(), p = path.join(tmp, nm); await d.saveAs(p);
          if (/\.glb$/.test(nm)) got[key] = { name: nm, g: G.parse(new Uint8Array(fs.readFileSync(p))) }; else side[key] = { name: nm, h: JSON.parse(fs.readFileSync(p, "utf8")) }; }
      }
      page.removeAllListeners("download");
      const orig = G.parse(new Uint8Array(fs.readFileSync(F.TOBB))), ok = !!(got.figure && got.hair);
      const hairMeshes = g => g.json.nodes.filter(n => n.mesh !== undefined && /^hair_/.test(n.name));
      check("with hair grown, the Export card's two buttons download the figure with its hair and the hair alone", shown && ok && /_with_hair\.glb$/.test(got.figure.name) && /_hair\.glb$/.test(got.hair.name), ok ? got.figure.name + ", " + got.hair.name : "no download");
      if (ok) {
        const fj = got.figure.g.json, kept = orig.json.accessors.every((a, i) => JSON.stringify(a) === JSON.stringify(fj.accessors[i])) && Buffer.compare(Buffer.from(orig.bin), Buffer.from(got.figure.g.bin.subarray(0, orig.bin.length))) === 0;
        check("the downloaded figure keeps all of its own file and adds the hair, skinned, on the head bone", kept && hairMeshes(got.figure.g).length > 0 && hairMeshes(got.figure.g).every(n => n.skin !== undefined), hairMeshes(got.figure.g).length + " hair meshes");
        // the hair in the file lies where it was grown on the page (the head's own crown inside the hair's box)
        const { world } = G.nodeWorlds(fj), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        for (const n of hairMeshes(got.figure.g)) { const P = got.figure.g.accessor(fj.meshes[n.mesh].primitives[0].attributes.POSITION); for (let v = 0; v < P.length; v += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[v + k]); hi[k] = Math.max(hi[k], P[v + k]); } }
        const b = await page.evaluate(() => window.__meshbarberApi.hairBox()), near = b && [0, 1, 2].every(k => Math.abs(b.min[k] - lo[k]) < 0.002 && Math.abs(b.max[k] - hi[k]) < 0.002);
        check("the exported hair lies exactly where it grew on the page", near, b ? "page " + b.min.map(v => v.toFixed(3)) + " to " + b.max.map(v => v.toFixed(3)) + ", file " + lo.map(v => v.toFixed(3)) + " to " + hi.map(v => v.toFixed(3)) : "");
        // the swing hand-off saved beside each file, the same as its extras, passing the shared importer check
        const { checkHandoff } = require("../handoff_core.js"), hasBones = !!(fj.extras && fj.extras.swing);
        const sideOk = ["figure", "hair"].every(k => side[k] && side[k].name === got[k].name.replace(/\.glb$/, ".swing.json") && JSON.stringify(side[k].h) === JSON.stringify(got[k].g.json.extras.swing) && !checkHandoff(side[k].h).length);
        check("where hair hangs, each Export also saves the swing hand-off beside the file (<file>.swing.json, the same as the file's extras)", hasBones && sideOk, Object.values(side).map(x => x.name).join(", ") || "none");
        check("the hair-only file holds the hair on a bone named head", got.hair.g.json.nodes[0].name === "head" && hairMeshes(got.hair.g).length === hairMeshes(got.figure.g).length);
        // the crowd version: the same hair bones, no cut-outs, within its budget; and the view shows it on the page
        const cj = got.crowd && got.crowd.g.json, ctris = cj ? cj.meshes.reduce((a, m) => a + m.primitives.reduce((b, pr) => b + got.crowd.g.json.accessors[pr.indices].count / 3, 0), 0) : 0;
        const bonesOf = j => j.nodes.filter(n => /^hair_/.test(n.name) && n.mesh === undefined).map(n => n.name).join(",");
        const viewTris = await page.evaluate(() => { const A = window.__meshbarberApi; const on = A.showCrowdView(true), box = document.getElementById("showCrowd").checked; A.showCrowdView(false); return { on, box }; });
        await page.check("#showCrowd"); const viaBox = await page.evaluate(() => window.__meshbarber.hair && window.__meshbarber.hair.viewTris); await page.uncheck("#showCrowd");
        check("the Crowd version button downloads the crowd file (the same hair bones, no picture, at most 3,800 triangles) and Show the crowd version shows it on the page", !!cj && /_hair_crowd\.glb$/.test(got.crowd.name) && bonesOf(cj) === bonesOf(got.hair.g.json) && !(cj.images || []).length && ctris <= 3800 && ctris > 500 && viaBox === viewTris.on && viaBox <= 3800, cj ? got.crowd.name + ", " + ctris + " triangles, view " + viaBox : "no download");
      }
    }
    { // stage 6: the swing preview, the approved movement on the hair's own bones
      const shown = await page.evaluate(() => !document.getElementById("swingCard").hidden);
      await page.click("#swingPlay"); await page.waitForFunction(() => window.__meshbarber.swing && window.__meshbarber.swing.t > 5.8, null, { timeout: 60000 }).catch(() => {});
      const mid = await page.evaluate(() => window.__meshbarber.swing || null), ppu = await page.evaluate(() => window.__meshbarber.figure.report.head.units);
      await page.screenshot({ path: path.join(tmp, "swing.png") });
      check("with hair grown, Play the range of motion turns the head and the body", shown && !!mid && mid.headTurn > 20, mid ? "head turned " + mid.headTurn.toFixed(0) + " degrees" : "nothing played");
      check("the tail swings on its own bones: by the nod it has left where the head alone would carry it by 2 cm or more", !!mid && mid.lag > 0.02 * ppu, mid ? (mid.lag / ppu * 100).toFixed(1) + " cm" : "");
      await page.waitForFunction(() => window.__meshbarber.swing && window.__meshbarber.swing.playing === false, null, { timeout: 30000 }).catch(() => {});
      const end = await page.evaluate(() => ({ s: window.__meshbarber.swing, box: window.__meshbarberApi.hairBox(), info: document.getElementById("swingInfo").textContent }));
      check("at the end the figure and the hair are back as they were, and the card says what swung", !!end.s && end.s.playing === false && JSON.stringify(end.box) === JSON.stringify(hs.box) && /chain/.test(end.info), end.info);
    }
    { // stage 7: your own style, from the card's own controls; a style file saved and opened again
      const shown = await page.evaluate(() => !document.getElementById("ownCard").hidden), box0 = await page.evaluate(() => window.__meshbarberApi.hairBox());
      const grown = pred => page.waitForFunction(pred, null, { timeout: 60000 }).then(() => true).catch(() => false);
      await page.$eval("#ownLength", e => { e.value = "8"; e.dispatchEvent(new Event("change")); });
      await grown(() => { const h = window.__meshbarber.hair; return h && h.res.own && h.res.own.length === 8; });
      const box1 = await page.evaluate(() => window.__meshbarberApi.hairBox()), ppu = await page.evaluate(() => window.__meshbarber.figure.report.head.units);
      const drop = box0 && box1 ? Math.max(...[0, 1, 2].map(k => Math.abs(box1.min[k] - box0.min[k]))) / ppu * 100 : 0;
      check("Your own style: the Length slider grows the hair (8 cm longer: the tail reaches 5 cm or more farther)", shown && drop > 5, drop.toFixed(1) + " cm");
      await page.click("#ownShades button[data-shade='grey']"); await grown(() => { const h = window.__meshbarber.hair; return h && h.res.own && !!h.res.own.colour; });
      await page.click("#ownParts button[data-part='left']"); await grown(() => { const h = window.__meshbarber.hair; return h && h.res.own && h.res.own.part === "left"; });
      await page.click("#ownRolls button[data-area='back']"); await grown(() => { const h = window.__meshbarber.hair; return h && h.res.own && h.res.own.rolls && h.res.own.rolls.back === 1; });
      const own1 = await page.evaluate(() => window.__meshbarberApi.own()), col = await page.evaluate(() => window.__meshbarber.hair.res.colour);
      check("Your own style: a colour, a parting on the left and new locks at the back, said on the card", own1.colour && Math.abs(col[0] - 0.42) < 1e-6 && own1.rolls && own1.rolls.back === 1 && /grey/.test(await page.textContent("#ownInfo")) && own1.part === "left" && /parted on the left/.test(await page.textContent("#ownInfo")) && await page.$eval("#ownParts button[data-part='left']", b => b.getAttribute("aria-pressed") === "true"), await page.textContent("#ownInfo"));
      const dl = page.waitForEvent("download", { timeout: 30000 }).catch(() => null); await page.click("#ownSave"); const d = await dl; let file = null;
      if (d) { const p = path.join(tmp, d.suggestedFilename()); await d.saveAs(p); file = p; }
      await page.click("#ownReset"); await grown(() => { const h = window.__meshbarber.hair; return h && h.res.own && !Object.keys(h.res.own).some(k => k !== "look"); });
      if (file) { await page.setInputFiles("#ownFile", file); await grown(() => { const h = window.__meshbarber.hair; return h && h.res.own && h.res.own.length === 8; }); }
      const own2 = await page.evaluate(() => window.__meshbarberApi.own());
      check("Your own style: Save style file writes a short recipe; Back to the style, then Open style file brings the same changes back", !!file && /\.meshbarber-style\.json$/.test(file) && fs.statSync(file).size < 1024 && JSON.stringify(own2) === JSON.stringify(own1), file ? path.basename(file) + ", " + fs.statSync(file).size + " bytes" : "nothing saved");
    }
    // kept in this browser
    await page.click("#step-receded"); await page.waitForTimeout(900); await page.reload(); await page.waitForTimeout(500);
    const canResume = await page.isVisible("#resume");
    if (canResume) await page.click("#resume"); else await page.click("#emptyTest"); // without it, the test model again for the checks below
    await page.waitForFunction(() => window.__meshbarber.figure && window.__meshbarber.figure.done, null, { timeout: 60000 });
    check("kept in this browser: after a reload, Continue brings back the figure and its hairline", canResume && await page.evaluate(() => window.__meshbarber.step === "receded" && !!window.__meshbarber.figure.report.ok));
    check("kept in this browser: and its hair style, grown again", canResume && await page.evaluate(() => window.__meshbarber.style === "top_knot_tail" && !!window.__meshbarber.hair));
    check("kept in this browser: and falling hair still", canResume && await page.evaluate(() => { const h = window.__meshbarber.hair; return !!h && !!h.res.flow; }));
    check("kept in this browser: and your own changes to it", canResume && await page.evaluate(() => { const h = window.__meshbarber.hair; return !!h && h.res.own.length === 8 && h.res.own.rolls.back === 1; }));
    // work kept from before there were two ways of making hair: it opens with falling hair, its changes kept
    { await page.waitForTimeout(700); await page.evaluate(() => new Promise((ok, no) => { const q = indexedDB.open("meshbarber", 1); q.onerror = no; q.onsuccess = () => { const t = q.result.transaction("work", "readwrite"), s = t.objectStore("work"), g = s.get("last"); g.onsuccess = () => { const w = g.result; if (w) { delete w.looks; delete w.own.look; s.put(w, "last"); } }; t.oncomplete = () => { q.result.close(); ok(); }; t.onerror = no; }; }));
      await page.reload(); await page.waitForTimeout(500); const can = await page.isVisible("#resume"); await page.click(can ? "#resume" : "#emptyTest");
      await page.waitForFunction(() => window.__meshbarber.figure && window.__meshbarber.figure.done, null, { timeout: 60000 });
      check("work kept from before there were two ways of making hair opens with falling hair, its changes still there", can && await page.evaluate(() => { const h = window.__meshbarber.hair; return !!h && !!h.res.flow && h.res.own.length === 8; })); }
    // view controls (MeshTailor's), with Pin a note on as well
    const az0 = await page.evaluate(() => window.__meshbarber.orbit.az), box = await page.$eval("#view", e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    const rightDrag = async () => { await page.mouse.move(box.x, box.y); await page.mouse.down({ button: "right" }); await page.mouse.move(box.x + 120, box.y, { steps: 6 }); await page.mouse.up({ button: "right" }); };
    await rightDrag(); const az1 = await page.evaluate(() => window.__meshbarber.orbit.az);
    check("right drag turns the view", Math.abs(az1 - az0) > 0.3, (az1 - az0).toFixed(2));
    const d0 = await page.evaluate(() => window.__meshbarber.orbit.dist); await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, 400); await page.waitForTimeout(100);
    const d1 = await page.evaluate(() => window.__meshbarber.orbit.dist);
    check("the wheel zooms", Math.abs(d1 - d0) > 0.01, d0.toFixed(2) + " → " + d1.toFixed(2));
    await page.focus("#view"); await page.keyboard.press("r"); const back = await page.evaluate(() => { const S = window.__meshbarber; return Math.abs(S.orbit.az - S.home.az) + Math.abs(S.orbit.dist - S.home.dist); });
    check("R goes back to the head", back < 1e-9, back.toFixed(4));
    await page.keyboard.press("f"); const whole = await page.evaluate(() => window.__meshbarber.orbit.dist / window.__meshbarber.home.dist);
    check("F shows the whole figure", whole > 3, whole.toFixed(1) + " times further"); await page.keyboard.press("r");
    await page.click("#pinNoteToggle"); const azp = await page.evaluate(() => window.__meshbarber.orbit.az); await rightDrag();
    check("with Pin a note on, right drag still turns the view", Math.abs((await page.evaluate(() => window.__meshbarber.orbit.az)) - azp) > 0.3);
    await page.keyboard.press("r"); await page.mouse.click(box.x, box.y); await page.waitForTimeout(100);
    const pins = await page.evaluate(() => (window.__meshbarberApi.pinNotes().get() || { pins: [] }).pins.length);
    check("with Pin a note on, a left click on the figure drops a pin", pins === 1, pins + " pins");
    await page.click("#pinNoteToggle");
    // refusals
    for (const [n, re, what] of [["mixamo", /Mixamo[\s\S]*whole skeleton/, "a Mixamo figure with bones missing is refused on the card, with the repair"],
      ["shuffled", /not in MakeHuman's order[\s\S]*New body/, "a body not in MakeHuman's order is refused on the card, with the repair"],
      ["noskin", /Export with the body's bones/, "a figure with no bones is refused, naming the MeshTailor setting"]]) {
      await page.setInputFiles("#modelInput", files[n]); await page.waitForFunction(nm => window.__meshbarber.figure && window.__meshbarber.figure.done && window.__meshbarber.figure.name === nm + ".glb", n);
      const vr = await page.$eval("#verdict", e => ({ cls: e.className, t: e.textContent })), lit = await page.evaluate(() => window.__meshbarber.scalpTris || 0), hid = await page.$eval("#stepCard", e => e.hidden);
      const hairGone = await page.evaluate(() => !window.__meshbarberApi.hairBox() && document.getElementById("hairCard").hidden);
      check(what + "; nothing is lit and no hair is grown", /no/.test(vr.cls) && re.test(vr.t) && hid && !lit && hairGone, vr.t.slice(0, 100));
    }
    // a figure opened from a file: who it is is asked, never guessed, and no style is offered until it is said
    await page.setInputFiles("#modelInput", F.BOY); await page.waitForFunction(() => window.__meshbarber.figure && window.__meshbarber.figure.done && window.__meshbarber.figure.name === "boy_dressed.glb");
    const ask = await page.evaluate(() => ({ who: window.__meshbarber.who, styles: document.querySelectorAll("#styles button").length, asked: !document.getElementById("whoAsk").hidden }));
    await page.click("#who button[data-who='boy']"); await page.waitForTimeout(50);
    const boy = await page.$$eval("#styles button", bs => bs.map(b => b.textContent));
    check("a figure from a file: the card asks who it is and offers no style until told; a boy then gets the boys' styles only", !ask.who && !ask.styles && ask.asked && JSON.stringify(boy) === JSON.stringify(["None", "Top knot and tail", "Short mop"]), JSON.stringify(ask) + " then " + boy.join("; "));
    check("no script errors", !errors.length, errors.join(" | "));
    if (!B) { fs.copyFileSync(path.join(tmp, "view.png"), path.join(DIR, "docs", "img", "stage1_scalp.png")); fs.copyFileSync(path.join(tmp, "hair.png"), path.join(DIR, "docs", "img", "stage2_hair.png")); }
    // the phone
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await phone.goto(url); await phone.evaluate(() => localStorage.removeItem("meshbarber:guide"));
    await phone.click("#emptyTest"); await phone.waitForFunction(() => window.__meshbarber.figure && window.__meshbarber.figure.done, null, { timeout: 60000 });
    const wide = await phone.evaluate(() => Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll("#panel, #panel .card, #bar")].map(e => e.getBoundingClientRect().right), window.innerWidth) - 390);
    check("on a phone nothing reaches past the screen's edge (no sideways scrolling)", wide <= 1, Math.round(wide) + " px too wide");
    const g = await phone.$eval("#guide", e => { const r = e.getBoundingClientRect(); return { shown: !e.hidden, fits: r.left >= 0 && r.right <= window.innerWidth + 1 }; });
    check("on a phone How it works opens once and fits the screen", g.shown && g.fits, JSON.stringify(g));
  } finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  { const rules = JSON.parse(fs.readFileSync(path.join(DIR, "skeleton_rules.json"), "utf8")), w = {}; new Function("window", fs.readFileSync(path.join(DIR, "skeleton_names.js"), "utf8"))(w);
    const same = w.MeshBarberSkeleton.bones.length === rules.bones.length && rules.bones.every((b, i) => { const c = w.MeshBarberSkeleton.bones[i]; return c.name === b.name && c.parent === b.parent && c.kind === b.kind; });
    check("the page's bone list (skeleton_names.js) is skeleton_rules.json's 121 bones", same); }
  done();
})().catch(e => { console.log("FAIL the page checks stopped: " + e.message.split("\n")[0]); process.exit(1); });
