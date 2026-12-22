// The read-me's pictures, taken from the page itself: docs/img/page.jpg (the page with the test model's hair) and
// docs/img/styles.jpg (six of the men's styles on the same head). Needs Playwright.   node tools/make_pictures.js
"use strict";
const path = require("path"), { chromium } = require("playwright"), DIR = path.join(__dirname, ".."), IMG = path.join(DIR, "docs", "img");
const SIX = [["rough_crop"], ["pushed_back"], ["nape_tail"], ["back_braid"], ["rope_locks"], ["thinning_locks", "long_full"]];
(async () => {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1360, height: 850 }, deviceScaleFactor: 2 });
  await page.goto("file://" + path.join(DIR, "index.html")); await page.evaluate(() => { try { localStorage.setItem("meshbarber:guide", "1"); } catch (e) { /* private window */ } }); await page.reload();
  await page.click("#emptyTest"); await page.uncheck("#showMarks"); await page.waitForFunction(() => window.__meshbarber.figure && window.__meshbarber.figure.done, null, { timeout: 60000 });
  const ids = await page.$$eval("#styles button", b => b.map(x => x.dataset.style)), beards = await page.$$eval("#beards button", b => b.map(x => x.dataset.beard));
  const give = (style, beard) => page.evaluate(async ([s, b]) => { const A = window.__meshbarberApi; await A.pickBeard(b); await A.pickStyle(s); }, [style, beard]);
  const turn = (az, el, zoom, down) => page.evaluate(([a, e, z, d]) => { const S = window.__meshbarber, o = S.orbit, h = S.home; o.target.copy(h.target); o.target.y -= d * h.dist; o.dist = h.dist * z; o.az = h.az + a; o.el = e; window.__meshbarberApi.rotateBy(0, 0); }, [az, el, zoom, down]);
  await give("top_knot_tail", ""); await turn(0.75, 0.1, 1, 0); await page.waitForTimeout(600);
  const shots = [await page.screenshot({ type: "png" })];
  const box = await page.$eval("#view", e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }), side = Math.min(560, box.h - 40), clip = { x: box.x + (box.w - side) / 2 + 60, y: box.y + (box.h - side) / 2, width: side, height: side };
  for (const [s, b] of SIX) {
    if (!ids.includes(s) || (b && !beards.includes(b))) throw new Error("no such style or beard: " + s + " " + (b || "") + " (styles " + ids.join(", ") + "; beards " + beards.join(", ") + ")");
    await give(s, b || ""); await turn(0.95, 0.06, 1.12, 0.05); await page.waitForTimeout(600); shots.push(await page.screenshot({ type: "png", clip }));
  }
  // laid out and written small by the browser itself
  const lay = await browser.newPage(), url = b => "data:image/png;base64," + b.toString("base64");
  const jpg = (srcs, w, h, cols) => lay.evaluate(async ([srcs, w, h, cols]) => { const c = document.createElement("canvas"); c.width = w * cols; c.height = h * Math.ceil(srcs.length / cols); const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; for (let i = 0; i < srcs.length; i++) { const im = new Image(); im.src = srcs[i]; await im.decode(); x.drawImage(im, (i % cols) * w, Math.floor(i / cols) * h, w, h); } return c.toDataURL("image/jpeg", 0.88).split(",")[1]; }, [srcs, w, h, cols]);
  const fs = require("fs"); fs.writeFileSync(path.join(IMG, "page.jpg"), Buffer.from(await jpg([url(shots[0])], 1700, 1062, 1), "base64")); fs.writeFileSync(path.join(IMG, "styles.jpg"), Buffer.from(await jpg(shots.slice(1).map(url), 500, 500, 3), "base64"));
  await browser.close(); console.log("docs/img/page.jpg and docs/img/styles.jpg written");
})().catch(e => { console.error(e.message || e); process.exit(1); });
