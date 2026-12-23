// A figure on its way through the tools (page, Chromium, served as the site is, each tool in its own folder): a zip from
// another tool opens the figure its pipeline.json names, everything else in it goes on as it came (parts and files no one
// here knows too, after Continue as well), Send to hands the figure with its hair to the next tool's page, one that comes
// back gets its old hair taken off, and Clear keeps nothing.   node test/pipeline_page_checks.js
// MESHBARBER_BREAK=<name> copies the page with one feature broken on purpose; each must fail a check.
"use strict";
const { check: report, done } = require("./check.js");
const BREAKS = {
  zipshut: "a zip is not opened at all", newerok: "a zip from a newer version of the tools opened anyway", piecesok: "a zip of cut pieces with no figure not explained",
  biggest: "the biggest model in the zip opened, not the figure it names", oldcopy: "the figure's older copy sent on beside the new one", carrylost: "what came with the figure not sent on",
  carryforget: "Continue forgets what came with the figure", carrystay: "the last figure's things sent on with the next one", whoasked: "who wears it asked again, though the zip says",
  steptick: "the bar not ticked from the file", gripstale: "the hair counted as part of the body, so a grip made before it is called out of date", hairpart: "nothing said about the hair in the zip", clothswing: "the clothes' own swing settings lost where the hair has some of its own",
  twoheads: "a figure that comes back keeps its old hair under the new", stylelost: "a figure that comes back forgets which hair it had", sendoff: "Send to there with no hair to send, or not there with it", receiveoff: "what another tool sent here not picked up",
  clearkeep: "Clear leaves the figure in the browser", sentkeep: "Clear leaves what was sent from tool to tool", clearshow: "Clear leaves the last file's ticks",
};
module.exports = { BREAKS };
if (require.main !== module) return;
if (process.env.MESHBARBER_BREAK === "gripstale") process.env.MESHPOSES_BREAK = "haircounts"; // (the shared file's own break)
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), F = require("./fixtures.js"), G = require("../glb_core.js"), P = require("../pipeline_core.js"), EX = require("../hair/export.js"), { zipSync, unzipSync } = require("../vendor/fflate.min.js");
const B = process.env.MESHBARBER_BREAK || "", DIR = path.join(__dirname, ".."), CAUGHT = {};
// (a break is caught by its first failure: the rest of the run would only wait for what it took away)
function check(name, ok, info) { report(name, ok, info); if (B && !ok) throw CAUGHT; }
const EDITS = {
  zipshut: ["if (/\\.zip$/i.test(f.name)) { try { done = await openZip(f); }", "if (/\\.zip$/i.test(f.name)) { try { done = null; }"],
  newerok: ["if (!p.ok) throw new Error(p.say);", "if (!p.ok) p.manifest = null;"],
  piecesok: ["if (p.manifest && !path) throw", "if (false) throw"],
  biggest: ["let path = p.figure;", "let path = null;"],
  oldcopy: ["return PipelineCore.bodyOf(ent[n]) === p.body;", "return false;"],
  carrylost: ["return PipelineCore.write(pack.files, m,", "return PipelineCore.write({}, null,"],
  carryforget: ["w.who, await recall(\"pack\"), w.figure);", "w.who, null, w.figure);"],
  carrystay: ["S.pack = came || null;", "S.pack = came || keptPack;"],
  whoasked: ["openFigure(new File([ent[path]], path.split(\"/\").pop()), kind,", "openFigure(new File([ent[path]], path.split(\"/\").pop()), \"\","],
  steptick: ["Suite.setDone(doneSteps()); showCarried();", ""],
  hairpart: ["part: \"hair\", value: {", "part: \"other\", value: {"],
  clothswing: ["add[base + \".swing.json\"] = PipelineCore.text(cloth);", ";"],
  twoheads: ["if (had) bytes = had.bytes;", ""],
  stylelost: ["if (!kept && useRecipe(", "if (false && useRecipe("],
  sendoff: ["Suite.canSend(!!h);", "Suite.canSend(!h);"],
  receiveoff: ["Suite.receive(f => openFiles([f]));", ""],
  clearkeep: ["t.objectStore(\"work\").clear();", ""],
  sentkeep: ["await Suite.forget();", ""],
  clearshow: ["Suite.setDone([]); showCarried(); showWorn();", "showWorn();"],
};
(async () => {
  const { chromium } = require("playwright"), site = fs.mkdtempSync(path.join(os.tmpdir(), "meshbarber-pipe-")), tmp = path.join(site, "MeshBarber"), next = path.join(site, "MeshGrip"); fs.mkdirSync(tmp); fs.mkdirSync(next);
  fs.cpSync(DIR, tmp, { recursive: true, filter: f => !/^(\.git|\.github|test|test_model|docs|tools)([\\/]|$)/.test(path.relative(DIR, f)) });
  if (EDITS[B]) { const [a, b] = EDITS[B], f = path.join(tmp, "app.js"); let s = fs.readFileSync(f, "utf8"); if (!s.includes(a)) throw new Error("break " + B + " found nothing to change"); s = s.replace(a, () => b);
    if (B === "carrystay") s = s.replace("clearFigure();\n    S.figure = {", "const keptPack = S.pack; clearFigure();\n    S.figure = {"); fs.writeFileSync(f, s); }
  // the next tool, as far as Send to is concerned
  fs.copyFileSync(path.join(DIR, "suite.js"), path.join(next, "suite.js"));
  fs.writeFileSync(path.join(next, "index.html"), '<!doctype html><meta charset="utf-8"><header id="bar"><div class="brand"></div></header><script src="suite.js"></script><script>Suite.mount({ tool: "meshgrip" }); Suite.receive(async (f, from) => { window.got = { name: f.name, from: from.id, bytes: Array.from(new Uint8Array(await f.arrayBuffer()).subarray(0, 2)), size: f.size }; });</script>');
  // the zip another tool made: the dressed figure and an older copy of it, a sword, a grip, the clothes' swing settings,
  // and a file and a part from a tool that does not exist
  const tobb = F.read(F.TOBB), paint = { path: "paint/colours.bin", odd: [1, null, { z: 0.1 }] }, swing = P.text({ version: 2, chains: [{ name: "skirt" }] });
  const sword = zipless => { const g = G.parse(F.read(F.BOY)), j = JSON.parse(JSON.stringify(g.json)); delete j.skins; for (const n of j.nodes) delete n.skin; return G.build(j, new Uint8Array(Buffer.concat([Buffer.from(g.bin), Buffer.alloc(zipless)]))); };
  const big = sword(9e6), made = P.write({ "dressed.glb": tobb, "tobb_with_prop.glb": tobb, "props/Sword.glb": big, "grip.json": P.text({ hands: ["right"] }), "dressed.swing.json": swing, "paint/colours.bin": new Uint8Array(500).fill(9) }, null, { step: { id: "grip", tool: "MeshGrip", version: "1" }, steps: ["cut", "dress"], figure: { path: "dressed.glb", info: { kind: "man" } }, part: "grips", value: { path: "grip.json", hands: ["right"] } });
  made.manifest.paint = paint; const manifest = P.text(made.manifest);
  const zip = (name, files) => { const p = path.join(site, name); fs.writeFileSync(p, zipSync(files, { level: 0 })); return p; };
  const good = zip("work.zip", Object.assign({}, made.files, { "pipeline.json": manifest })), newer = zip("newer.zip", { "dressed.glb": tobb, "pipeline.json": P.text(Object.assign({}, made.manifest, { version: 99 })) });
  const cut = zip("cut.zip", { "tunic.glb": big, "pipeline.json": P.text({ format: P.FORMAT, version: P.VERSION, steps: [{ id: "cut" }], pieces: { list: [{ name: "Tunic" }] } }) }), old = zip("old.zip", { "sword.glb": big, "figure/person.glb": F.read(F.BOY), "readme.txt": new Uint8Array([104, 105]) });
  const plain = path.join(site, "robed.glb"); fs.writeFileSync(plain, F.edit(F.TOBB, j => { j.extras = { swing: { version: 2, chains: [{ name: "skirt" }] } }; }));
  const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }, server = http.createServer((q, a) => { const f = path.join(site, decodeURIComponent(q.url.split(/[?#]/)[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, b) => { a.writeHead(e ? 404 : 200, { "content-type": TYPE[path.extname(f)] || "application/octet-stream" }); a.end(e ? "" : b); }); });
  await new Promise(r => server.listen(0, r)); const url = "http://localhost:" + server.address().port + "/MeshBarber/";
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 820 }, acceptDownloads: true }), pg = await ctx.newPage(), errs = []; pg.on("pageerror", e => errs.push(e.message)); await ctx.addInitScript(() => { try { localStorage.setItem("meshbarber:guide", "1"); } catch (e) {} });
    await pg.goto(url); await pg.waitForFunction(() => window.__meshbarberApi, null, { timeout: 20000 });
    const until = (f, a, ms) => pg.waitForFunction(f, a, { timeout: ms || 20000 }).then(() => true, () => false), toast = () => pg.evaluate(() => (document.getElementById("toast").hidden ? "" : document.getElementById("toast").textContent)), idle = () => pg.evaluate(() => { document.getElementById("toast").hidden = true; });
    const open = async (f, bad) => { await idle(); const n = await pg.evaluate(() => { const x = window.__meshbarber.figure; window.__was = x; return !!x; }); await pg.setInputFiles("#modelInput", f); return until(bad ? () => !document.getElementById("toast").hidden : () => { const x = window.__meshbarber.figure; return x && x !== window.__was && x.done; }, null, bad ? 8000 : 25000); };
    const state = () => pg.evaluate(() => { const S = window.__meshbarber; return { file: S.figure && S.figure.name, who: S.who, style: S.style, beard: S.beard, hair: !!S.hair, ticks: [...document.querySelectorAll("#suite .done")].map(e => e.dataset.step).join(), send: !document.getElementById("sendTo").disabled, menu: !document.getElementById("exportNext").disabled, carries: document.getElementById("carries").hidden ? "" : document.getElementById("carries").textContent, card: document.getElementById("verdict").textContent }; });
    const grow = async (st, beard) => { await pg.click('#styles button[data-style="' + st + '"]').catch(() => {}); if (beard) { await until(() => window.__meshbarber.hair); await pg.evaluate(() => { window.__h = window.__meshbarber.hair; }); await pg.click('#beards button[data-beard="' + beard + '"]').catch(() => {}); await until(() => window.__meshbarber.hair && window.__meshbarber.hair !== window.__h); } return until(() => window.__meshbarber.hair); };
    // the zip the next tool would be given, by the File menu, read back here
    const sent = async () => { try { const [d] = await Promise.all([pg.waitForEvent("download", { timeout: 15000 }), pg.evaluate(() => document.getElementById("exportNext").click())]), p = path.join(site, "out_" + Date.now() + ".zip"); await d.saveAs(p); const z = unzipSync(new Uint8Array(fs.readFileSync(p))); return { name: d.suggestedFilename(), file: p, z, m: JSON.parse(Buffer.from(z["pipeline.json"]).toString()) }; } catch (e) { return { name: "", z: {}, m: {}, err: String(e.message || e).split("\n")[0] }; } };
    const eq = (a, b) => !!a && !!b && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0, whole = s => JSON.stringify(s.m.paint) === JSON.stringify(paint) && JSON.stringify(s.m.grips) === JSON.stringify(made.manifest.grips) && eq(s.z["paint/colours.bin"], made.files["paint/colours.bin"]) && eq(s.z["grip.json"], made.files["grip.json"]) && eq(s.z["props/Sword.glb"], big) && eq(s.z["dressed.swing.json"], swing), tell = s => s.err || Object.keys(s.z).join(", ");
    const heads = b => (b ? G.parse(b).json.nodes.filter(n => n.mesh !== undefined && /^hair_solid_crown/.test(n.name)).length : 0), under = b => { try { return eq(G.parse(EX.hairOff(b).bytes).bin, G.parse(tobb).bin); } catch (e) { return false; } };

    await open(newer, true); check("a zip from a newer version of the tools is refused, and says so", /newer version of the tools/.test(await toast()) && !(await state()).file, await toast());
    await open(cut, true); check("a zip of cut pieces says where to dress the figure first", /MeshTailor/.test(await toast()) && !(await state()).file, await toast());
    await open(good); let s = await state();
    check("a zip from another tool opens the figure its pipeline.json names, not the bigger prop beside it", s.file === "dressed.glb", s.file || await toast());
    check("... with who wears it already said, the steps it has been through ticked, and what it carries on the card", s.who === "man" && s.ticks === "cut,dress,grip" && /^This file carries: figure, 1 grip/.test(s.carries), [s.who || "nobody", s.ticks, s.carries].join(" / "));
    check("there is nothing to send on until there is hair", !s.send && !s.menu);
    await grow("back_braid", "short_full"); s = await state(); check("... and then Send to and the File menu's zip are there", s.send && s.menu && s.hair, JSON.stringify([s.send, s.menu, s.hair]));
    const a = await sent(); check("everything the other tools put in the zip is sent on as it came, unknown parts and files too", whole(a), tell(a));
    const fig = a.z["dressed_with_hair.glb"]; check("... with the figure and its hair as the figure, once, and Hair added to the steps", a.name === "dressed_with_hair.zip" && heads(fig) === 1 && under(fig) && a.m.figure.path === "dressed_with_hair.glb" && a.m.figure.kind === "man" && !a.z["dressed.glb"] && !a.z["tobb_with_prop.glb"] && a.m.steps.map(x => x.id).join() === "cut,dress,grip,hair", tell(a));
    const part = a.m.hair || {}; check("... and the hair's own part: how it was made, its triangles, its bones and its swing settings", !!part.recipe && part.recipe.style === "back_braid" && part.recipe.beard === "short_full" && part.triangles > 1000 && part.bones > 0 && part.swing === "dressed_with_hair.swing.json" && !!a.z[part.swing] && part.on === a.m.figure.body, JSON.stringify(part).slice(0, 160));
    { const r = P.read(a.z); check("the next tool can read it, and a grip made before the hair still counts", r.ok && r.figure === "dressed_with_hair.glb" && !r.stale.length && r.body === made.manifest.figure.body, [].concat(r.say || []).join(" ")); }
    // Continue
    await until(() => window.__meshbarber.savedAt && window.__meshbarber.packSaved, null, 6000); await pg.waitForTimeout(700); await pg.reload(); await until(() => !document.getElementById("resume").hidden, null, 8000); await pg.click("#resume").catch(() => {}); await until(() => window.__meshbarber.hair);
    s = await state(); const c = await sent(); check("after Continue the figure, its hair, its ticks and everything that came with it are back", whole(c) && s.ticks === "cut,dress,grip" && s.beard === "short_full" && eq(c.z["dressed_with_hair.glb"], fig), s.ticks + " / " + tell(c));
    // it comes back from another tool, while the page has another style on
    await pg.evaluate(async () => { const A = window.__meshbarberApi; await A.pickBeard(""); await A.pickStyle("rough_crop"); });
    if (a.file) { await open(a.file); await until(() => window.__meshbarber.hair, null, 8000); } s = await state(); const again = await sent(), f2 = again.z["dressed_with_hair.glb"];
    check("a figure that comes back opens with its old hair off and the same hair grown again, and says so", s.file === "dressed_with_hair.glb" && s.style === "back_braid" && s.beard === "short_full" && s.who === "man" && s.hair && /came with hair from MeshBarber/.test(s.card), [s.style, s.beard, s.who].join() + " " + s.card.slice(-90));
    check("... and goes on again with one head of hair, under the same name, with everything else", heads(f2) === 1 && under(f2) && whole(again) && Object.keys(again.z).sort().join() === Object.keys(a.z).sort().join(), heads(f2) + " / " + tell(again));
    // Send to, and what another tool sends here
    { const ev = ctx.waitForEvent("page", { timeout: 10000 }).catch(() => null); await pg.click("#sendTo", { timeout: 4000 }).catch(() => {}); if (await pg.isVisible("#sendList").catch(() => false)) await pg.click('[data-to="meshgrip"]'); const q = await ev; let got = null; if (q) { await q.waitForFunction(() => window.got, null, { timeout: 8000 }).catch(() => {}); got = await q.evaluate(() => window.got || null); await q.close(); }
      check("Send to opens the next tool with the zip in it", !!got && got.name === "dressed_with_hair.zip" && got.from === "meshbarber" && got.bytes.join() === "80,75" && got.size > 5e6, JSON.stringify(got)); }
    { const q = await ctx.newPage(); q.on("pageerror", e => errs.push(e.message)); await q.goto(url); await q.evaluate(async b => { const db = await new Promise((r, n) => { const k = indexedDB.open("mesh-suite", 1); k.onupgradeneeded = () => k.result.createObjectStore("sent"); k.onsuccess = () => r(k.result); k.onerror = n; }), bytes = new Uint8Array(await (await fetch(b)).arrayBuffer()), t = db.transaction("sent", "readwrite"); t.objectStore("sent").put({ name: "dressed.zip", bytes, from: "meshtailor" }, "meshbarber"); await new Promise(r => { t.oncomplete = r; }); db.close(); }, "/work.zip");
      await q.goto(url + "#from=meshtailor"); await q.reload(); const ok = await q.waitForFunction(() => window.__meshbarber && window.__meshbarber.figure && window.__meshbarber.figure.done, null, { timeout: 15000 }).then(() => true, () => false), n = await q.evaluate(() => { const S = window.__meshbarber; return S.figure && [S.figure.name, S.who, !!(S.pack && S.pack.files["paint/colours.bin"])].join(); });
      check("what another tool sends here opens by itself, with everything in it", ok && n === "dressed.glb,man,true", String(n)); await q.close(); }
    // Clear, and the next figure
    await pg.evaluate(async () => { const db = await new Promise(r => { const k = indexedDB.open("mesh-suite", 1); k.onsuccess = () => r(k.result); }), t = db.transaction("sent", "readwrite"); t.objectStore("sent").put({ name: "x.zip" }, "meshgrip"); await new Promise(r => { t.oncomplete = r; }); db.close(); document.getElementById("forget").click(); });
    await until(() => /Cleared/.test(document.getElementById("toast").textContent), null, 6000); await pg.waitForTimeout(600); s = await state();
    const kept = await pg.evaluate(async () => { const all = (db, st) => new Promise(r => { const k = indexedDB.open(db, 1); k.onsuccess = () => { const q = k.result.transaction(st).objectStore(st).getAllKeys(); q.onsuccess = () => { k.result.close(); r(q.result.length); }; }; }); return { work: await all("meshbarber", "work"), sent: await all("mesh-suite", "sent") }; });
    check("Clear everything takes the figure off the page and keeps nothing in the browser, nor anything sent from tool to tool", !s.file && !s.hair && !s.send && await pg.isVisible("#empty h1") && !kept.work && !kept.sent, JSON.stringify(kept)); check("... and the ticks and the card's words go with it", !s.ticks && !s.carries, s.ticks + s.carries);
    await open(good); await open(plain); await pg.click("#who button[data-who='man']").catch(() => {}); await grow("back_braid"); const b = await sent();
    check("a figure opened on its own takes nothing of the last one with it, and its zip says what it is", !b.m.paint && !b.z["paint/colours.bin"] && heads(b.z["robed_with_hair.glb"]) === 1 && !!b.m.figure && b.m.figure.facing === "+Z" && b.m.figure.units === "metres" && b.m.steps.map(x => x.id).join() === "dress,hair", tell(b) + " " + JSON.stringify(b.m.figure && [b.m.figure.facing, b.m.figure.units]));
    check("the clothes' own swing settings go beside it where the hair has some of its own", !!b.z["robed.swing.json"] && /skirt/.test(Buffer.from(b.z["robed.swing.json"]).toString()) && /hair/.test(Buffer.from(b.z["robed_with_hair.swing.json"] || "").toString()), tell(b));
    await open(old); s = await state(); const names = await pg.evaluate(() => { const p = window.__meshbarber.pack; return p ? Object.keys(p.files).sort().join() : ""; });
    check("a zip from before pipeline.json opens the model hair can go on, and keeps the rest", s.file === "person.glb" && names === "readme.txt,sword.glb", s.file + " / " + names);
    check("no page errors", !errs.length, errs.join(" | "));
  } finally { await browser.close(); server.close(); fs.rmSync(site, { recursive: true, force: true }); }
  done();
})().catch(e => { if (e === CAUGHT) return done(); console.error(e); process.exit(2); });
