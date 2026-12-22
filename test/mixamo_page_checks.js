// A Mixamo character in the page (Chromium, opened from disk): the card says what was found, the old hair and hat come off
// in the view and can be put back, the hair grows, swings on the character's own bones and is exported with it.
//   node test/mixamo_page_checks.js   MESHBARBER_BREAK=<name>: an edit made to a copy of the page; each must fail
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const BREAKS = { wornview: "the old hair and hat still shown under the new hair", wornclick: "the ticks do nothing", wornexport: "the export ignores the ticks", wornlist: "what is on the head is not listed", swingnames: "the page's bones not found by Mixamo's names", fbxsay: "an .fbx turned away without saying what to do", hairshift: "the hair drawn off a figure that stands off the middle" };
module.exports = { BREAKS };
if (require.main !== module) return;
const { check, done } = require("./check.js"), F = require("./fixtures.js"), G = require("../glb_core.js"), { character } = require("./mixamo_fixture.js");
const DIR = path.join(__dirname, ".."), B = process.env.MESHBARBER_BREAK || "";
const EDITS = {
  wornview: ["app.js", "const f = S.figure, off = wornOff(),", "const f = S.figure, off = [],"],
  wornclick: ["app.js", "S.wornPick[id] = !!off;", ""],
  wornexport: ["app.js", "h.res, png, wornOff());", "h.res, png);"],
  wornlist: ["app.js", "$(\"wornBox\").hidden = !w.length;", "$(\"wornBox\").hidden = true;"],
  swingnames: ["app.js", "byPage[clean(sim.B.real(n))]", "byPage[n]"],
  fbxsay: ["app.js", "/\\.fbx$/i.test(f.name) ?", "false ?"],
  hairshift: ["app.js", ".multiply(new THREE.Matrix4().makeTranslation(...head.origin))", ""],
};
(async () => {
  const { chromium } = require("playwright"), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "meshbarber-mix-"));
  fs.cpSync(DIR, tmp, { recursive: true, filter: f => !/^(\.git|test|test_model|docs|tools)([\\/]|$)/.test(path.relative(DIR, f)) });
  if (B && EDITS[B]) { const [f, a, b] = EDITS[B], p = path.join(tmp, f), s = fs.readFileSync(p, "utf8"); if (!s.includes(a)) throw new Error("break " + B + " found nothing to change"); fs.writeFileSync(p, s.replace(a, b)); }
  const file = path.join(tmp, "traveller.glb"); fs.writeFileSync(file, character({ aside: true, cm: true }).bytes); fs.writeFileSync(path.join(tmp, "traveller.fbx"), "Kaydara FBX Binary");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } }), errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto("file://" + path.join(tmp, "index.html")); await page.evaluate(() => localStorage.setItem("meshbarber:guide", "1"));
    await page.setInputFiles("#modelInput", path.join(tmp, "traveller.fbx")); await page.waitForTimeout(200);
    check("an .fbx is turned away with the way to make it a .glb", /Blender[\s\S]*\.glb/.test(await page.textContent("#toast")), await page.textContent("#toast"));
    await page.setInputFiles("#modelInput", file); await page.waitForFunction(() => window.__meshbarber.figure && window.__meshbarber.figure.done, null, { timeout: 60000 });
    const tris = () => page.evaluate(() => { let n = 0; window.__meshbarber.figure.object.traverse(o => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; });
    const all = G.skinnedMeshes(G.parse(new Uint8Array(fs.readFileSync(file))))[0].T.length / 3, size = await page.evaluate(() => window.__meshbarber.figure.report.worn.map(w => [w.kind, w.piece.F.length / 3])), scalp = size.filter(x => x[0] === "scalp").reduce((a, x) => a + x[1], 0), beard = size.filter(x => x[0] === "beard").reduce((a, x) => a + x[1], 0);
    check("the card says it is a Mixamo character", /Mixamo/.test(await page.textContent("#verdict")), (await page.textContent("#verdict")).slice(0, 90));
    const list = await page.$$eval("#wornList label", e => e.map(x => [x.textContent.trim(), x.querySelector("input").checked]));
    check("what is on its head is listed: the hat and old hair ticked to come off, the beard not", await page.isVisible("#wornBox") && list.length === 3 && list.every(([t, on]) => on === /scalp/.test(t)), JSON.stringify(list));
    check("the hat and old hair are gone from the view", await tris() === all - scalp, await tris() + " of " + all);
    await page.click("#who button[data-who='man']"); await page.click("#styles button[data-style='thinning_locks']"); await page.waitForFunction(() => window.__meshbarber.hair, null, { timeout: 60000 }); await page.waitForTimeout(300);
    check("a style with a beard takes the old beard off as well", await tris() === all - scalp - beard, await tris() + " of " + all);
    const at = await page.evaluate(() => { const b = window.__meshbarberApi.hairBox(), r = window.__meshbarber.figure.report, w = r.skel.world[r.headBone]; return [(b.min[0] + b.max[0]) / 2 - w[12], r.head.units]; });
    check("the hair stands on the head, 40 cm off the middle", Math.abs(at[0] * at[1]) < 0.03, (at[0] * at[1] * 100).toFixed(1) + " cm off it");
    const hat = await page.$$eval("#wornList input", e => e.findIndex(x => /scalp/.test(x.parentNode.textContent))); await page.locator("#wornList input").nth(hat).click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(500);
    const first = size.find(x => x[0] === "scalp")[1]; check("unticking a piece puts it back", await tris() === all - scalp - beard + first, await tris() + " of " + all);
    const dl = page.waitForEvent("download", { predicate: x => /\.glb$/.test(x.suggestedFilename()), timeout: 30000 }).catch(() => null); await page.click("#exportFigure"); const d = await dl; let left = -1, bone = "";
    if (d) { const p = path.join(tmp, "out.glb"); await d.saveAs(p); const g = G.parse(new Uint8Array(fs.readFileSync(p))), ms = G.skinnedMeshes(g); left = ms.find(m => m.name === "Body").T.length / 3; const i = g.json.nodes.findIndex(n => n.name === "hair_root"); bone = (g.json.nodes.find(n => (n.children || []).includes(i)) || {}).name; }
    check("the export has the hair on mixamorig:Head and leaves out what is ticked, no more", left === all - scalp - beard + first && bone === "mixamorig:Head", left + " triangles, on " + bone);
    await page.click("#swingPlay"); await page.waitForFunction(() => window.__meshbarber.swing && window.__meshbarber.swing.t > 5, null, { timeout: 60000 }).catch(() => {});
    const sw = await page.evaluate(() => window.__meshbarber.swing || {}); check("the range of motion turns the character's own head, and the hair swings", sw.headTurn > 20 && sw.lag > 0.02, Math.round(sw.headTurn || 0) + " degrees, " + ((sw.lag || 0) * 100).toFixed(1) + " cm");
    if (process.env.SHOT && !B) await page.screenshot({ path: process.env.SHOT });
    check("no script errors", !errors.length, errors.join(" | "));
  } finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  done();
})().catch(e => { console.log("FAIL the checks stopped: " + e.message.split("\n")[0]); process.exit(1); });
