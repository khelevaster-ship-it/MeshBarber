// MeshBarber: grow hair and beards on a 3D character's head. Stage 1: open a dressed figure (a .glb from MeshTailor on
// MakeHuman's body and the game skeleton), find its head, light up the scalp for each of the four hairline steps and
// the head's named points, and refuse with the repair when hair cannot go on it. Stage 2: the hair itself, the four
// built-in styles made on the figure's own head by the hair maker (hair/maker.js). Everything stays in the browser.
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  Suite.mount({ tool: "meshbarber" }); // the bar with the five tools (suite.js)
  const canvas = $("view"), stage = $("stage");
  const STEP_COLOURS = { full: "#1c7ed6", high: "#2f9e44", receded: "#f2c200", horseshoe: "#e8590c" };
  const MARK_COLOURS = { brow: "#e03131", crown: "#ae3ec9", nape: "#1c7ed6", chin: "#495057", hairline_front: "#e8590c" };
  const MARK_NAMES = { brow: "Brow", crown: "Crown", nape: "Nape", chin: "Chin", hairline_front: "Front hairline" };

  /* ---------- renderer and scene (Y is up), the same as MeshTailor ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.01, 200);
  scene.add(camera); scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.8));
  const headLight = new THREE.DirectionalLight(0xffffff, 0.6);
  headLight.position.set(0.6, 0.8, 0.4); camera.add(headLight); camera.add(headLight.target); headLight.target.position.set(0, 0, -1);
  const root = new THREE.Group(), marks = new THREE.Group(), hairRoot = new THREE.Group(); scene.add(root); scene.add(marks); scene.add(hairRoot);
  const grid = new THREE.GridHelper(3, 12, 0x8a919a, 0xb8bec6); grid.material.transparent = true; grid.material.opacity = 0.5; scene.add(grid);
  function cssToken(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#dde1e6"; }
  function applyTheme() { renderer.setClearColor(new THREE.Color(cssToken("--stage")), 1); kick(); }
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme); } catch (e) {}
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  /* ---------- state ---------- */
  const S = {
    figure: null,          // { name, bytes, report, object, had: it came with hair from here (off it now), base: the name its exports start with }
    pack: null, packSaved: false, // what came with the figure from the other tools: { files, manifest, path } (carry), and whether this browser has kept it
    unit: 1, orbit: { target: new THREE.Vector3(0, 0.9, 0), az: 0, el: 0.1, dist: 3.2 }, home: null, zoomMax: 12,
    step: "full", showScalp: true, showMarks: true, readMs: 0,
    style: "", beard: "", hair: null, who: "",  // the built-in style shown ("" for none) and what the maker made: { id, ms, headTris, meshes }
  };
  window.__meshbarber = S; // for the checks

  /* ---------- camera (MeshTailor's, unchanged) ---------- */
  function placeCamera() {
    const o = S.orbit, ce = Math.cos(o.el);
    camera.position.set(o.target.x + o.dist * ce * Math.sin(o.az), o.target.y + o.dist * Math.sin(o.el), o.target.z + o.dist * ce * Math.cos(o.az));
    camera.lookAt(o.target); camera.updateMatrixWorld(); kick();
  }
  function rotateBy(dx, dy) { S.orbit.az -= dx * 0.008; S.orbit.el = Math.max(-1.5, Math.min(1.5, S.orbit.el + dy * 0.008)); placeCamera(); }
  function panBy(dx, dy) {
    const h = stage.clientHeight || 1, scale = 2 * S.orbit.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / h;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    S.orbit.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale); placeCamera();
  }
  function zoomAt(cssX, cssY, factor) {
    const o = S.orbit, lim = S.unit;
    const nd = Math.max(0.05 * lim, Math.min(S.zoomMax || 12 * lim, o.dist * factor)), f = nd / o.dist;
    const rect = canvas.getBoundingClientRect();
    const p = new THREE.Vector3((cssX / rect.width) * 2 - 1, -(cssY / rect.height) * 2 + 1, 0.5).unproject(camera);
    const dir = p.sub(camera.position).normalize(), fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    const q = camera.position.clone().addScaledVector(dir, o.dist / Math.max(0.2, dir.dot(fwd)));
    o.target.sub(q).multiplyScalar(f).add(q); o.dist = nd; placeCamera();
  }
  function setView(name) {
    const o = S.orbit, h = S.home; if (!h) return;
    if (name === "reset") { o.target.copy(h.target); o.dist = h.dist; o.az = h.az; o.el = 0.1; }
    if (name === "figure" && S.whole) { o.target.copy(S.whole.target); o.dist = S.whole.dist; o.az = h.az; o.el = 0.1; }
    placeCamera();
  }
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); kick(); }
  new ResizeObserver(resize).observe(stage);
  let kickUntil = 0;
  function kick(ms) { kickUntil = Math.max(kickUntil, performance.now() + (ms || 300)); }
  function frame(t) { if (t < kickUntil) renderer.render(scene, camera); requestAnimationFrame(frame); }

  /* ---------- opening a figure ---------- */
  function rules() { return window.MeshBarberSkeleton; }
  // who: said by the person, or left out; came: what came with the figure in a zip (carry); kept: the figure as this browser kept it
  async function openFigure(file, who, came, kept) {
    let bytes = new Uint8Array(await file.arrayBuffer());
    showLoading("Reading " + file.name + "…");
    await new Promise(r => setTimeout(r, 20));
    // a figure that comes back with hair from here: that hair is taken off, and grown again the same, so it can be changed
    let had = null; try { had = window.MeshBarberExport.hairOff(bytes); } catch (e) { /* not a file of ours after all */ } if (had) bytes = had.bytes;
    const t0 = performance.now(), report = HeadCore.readFigure(bytes, rules());
    S.readMs = performance.now() - t0;
    clearFigure();
    S.figure = { name: file.name, bytes, report, object: null, had: !!had, base: (kept && kept.base) || baseOf(file.name, had) }; S.pack = came || null; S.packSaved = !!kept;
    if (!kept && useRecipe((had && had.recipe) || (came && came.manifest && came.manifest.hair && came.manifest.hair.recipe))) who = S.who;
    S.who = MK.WHO.includes(who) ? who : ""; // who this is: said by the user (the test model is a man), never guessed
    if (S.style && !(S.who && MK.fits(MK.styleById(S.style), S.who))) { S.style = ""; S.own = lookOnly(); }
    $("modelInfo").textContent = file.name;
    S.wornPick = {}; try { await showFigureFile(); } catch (e) { /* the card still says what is wrong with the file */ }
    Suite.setDone(doneSteps()); showCarried();
    frameFigure(); showReport(); showWorn(); drawHead(); showStyles(); if (S.style) await makeHair(S.style);
    $("empty").hidden = true; $("app").classList.remove("nomodel");
    S.figure.done = true; hideLoading(); firstGuide(); kick(800); remember();
    return report;
  }
  // the style, beard and changes a figure's hair was made with, taken up again (a style file; false for none, or one not for us)
  function useRecipe(r) { if (!r) return false; try { takeUp(MK.readStyleFile(r)); return true; } catch (e) { return false; } }
  function takeUp(f) { S.who = f.who; S.beard = MK.beardAllowed(f.who) ? f.beard : ""; S.own = f.own; S.style = f.style; }
  // the steps this figure has been through, ticked in the bar: what its pipeline.json says, and a figure on MeshTailor's
  // skeleton has been dressed there
  function doneSteps() { const r = S.figure && S.figure.report, m = S.pack && S.pack.manifest; return [...new Set(((m && m.steps) || []).map(x => x.id).concat(r && r.ok && !r.any ? ["dress"] : []))]; }
  function showCarried() { const m = S.pack && S.pack.manifest, t = m ? PipelineCore.carries(m) : ""; $("carries").textContent = t ? "This file carries: " + t : ""; $("carries").hidden = !t; }
  // the figure in the view: its own file, without the old hair or hat taken off its head (the same as the export leaves out)
  function wornOff() {
    const r = S.figure && S.figure.report; if (!r || !r.ok || !r.worn) return [];
    const auto = window.MeshBarberExport.offOf(r, !!(S.hair && S.hair.res.beard)); return r.worn.map(w => w.id).filter(id => (id in S.wornPick ? S.wornPick[id] : auto.includes(id)));
  }
  async function showFigureFile() {
    const f = S.figure, off = wornOff(), key = off.join(); if (f.object && f.offKey === key) return;
    const bytes = off.length || window.MeshBarberExport.closes(f.report, off) ? window.MeshBarberExport.bareFile(GlbCore.parse(f.bytes), f.report, off) : f.bytes;
    const gltf = await new Promise((res, rej) => new THREE.GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "", res, rej));
    if (S.figure !== f) return; if (f.object) root.remove(f.object);
    f.object = gltf.scene; f.offKey = key; root.add(gltf.scene);
    gltf.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material) o.material.side = THREE.DoubleSide; } });
  }
  // what the figure already wears on its head, each piece ticked if it is taken off
  function showWorn() {
    const r = S.figure && S.figure.report, w = (r && r.ok && r.worn) || [], off = wornOff(); $("wornBox").hidden = !w.length;
    $("wornList").innerHTML = w.map(x => '<label class="switch"><input type="checkbox" data-worn="' + x.id + '"' + (off.includes(x.id) ? " checked" : "") + "> " + esc(x.name) + "</label>").join("");
    for (const i of $("wornList").querySelectorAll("input")) i.addEventListener("change", () => setWorn(+i.dataset.worn, i.checked));
  }
  async function setWorn(id, off) { stopSwing(); S.wornPick[id] = !!off; await showFigureFile(); showWorn(); kick(600); return wornOff(); }
  function clearFigure() {
    while (root.children.length) root.remove(root.children[0]);
    clearMarks(); clearHair(); S.figure = null; S.pack = null; if (pinNotes) pinNotes.set(null);
  }
  function clearMarks() { while (marks.children.length) { const m = marks.children[0]; marks.remove(m); if (m.geometry) m.geometry.dispose(); } }
  // the view opens on the head (a hair tool); F shows the whole figure
  function frameFigure() {
    const box = new THREE.Box3(); if (S.figure && S.figure.object) box.setFromObject(S.figure.object);
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 1.8, 0.3));
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    S.unit = Math.max(size.y, size.x, size.z) / 1.8 || 1; S.zoomMax = Math.max(12 * S.unit, 4 * size.length());
    grid.scale.setScalar(S.unit); grid.position.set(c.x, box.min.y, c.z);
    camera.near = 0.002 * S.unit; camera.far = 200 * S.unit; camera.updateProjectionMatrix();
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    S.whole = { target: c.clone(), dist: 1.9 * size.y / (2 * half) || 3.2 };
    const r = S.figure && S.figure.report; let az = 0;
    if (r && r.ok) { // the head, seen from the front at about a third of the way round
      const h = r.head, u = 1 / h.units, Wd = h.world, at = i => new THREE.Vector3(Wd[i * 3], Wd[i * 3 + 1], Wd[i * 3 + 2]);
      const P = HeadCore.LM.points, top = at(P.crown), chin = at(P.chin), mid = top.clone().add(chin).multiplyScalar(0.5);
      az = Math.atan2(h.frame.x[0], h.frame.x[2]) + 0.45;
      S.orbit.target.copy(mid); S.orbit.dist = 2.4 * h.height * u / (2 * half);
    } else { S.orbit.target.copy(S.whole.target); S.orbit.dist = S.whole.dist; }
    S.orbit.az = az; S.orbit.el = 0.1;
    S.home = { target: S.orbit.target.clone(), dist: S.orbit.dist, az }; placeCamera();
  }

  /* ---------- the card: what was found, or the refusal with its repair ---------- */
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  function showReport() {
    const r = S.figure.report, v = $("verdict");
    if (!r.ok) {
      v.className = "verdict no"; v.innerHTML = "<b>" + esc(r.title) + "</b><div class=\"repair\">" + esc(r.repair) + "</div>";
      $("stepCard").hidden = true; $("markKey").hidden = true; $("speedNote").textContent = ""; return;
    }
    v.className = "verdict ok"; v.innerHTML = "<b>" + esc(r.say[0]) + "</b>" + r.say.slice(1).concat(S.figure.had ? ["It came with hair from MeshBarber. That hair is off the file" + (S.style ? " and grown again here, so you can change it." : "; pick a style to grow it again.")] : []).map(s => "<div class=\"repair\">" + esc(s) + "</div>").join("");
    $("stepCard").hidden = false; showStep();
    const mk = $("markKey"); mk.hidden = false; mk.innerHTML = Object.entries(MARK_NAMES).map(([k, nm]) => "<span style=\"--c:" + MARK_COLOURS[k] + "\">" + nm + "</span>").join("") + "<span style=\"--c:#ffffff\">Ears</span>";
    $("speedNote").textContent = "Read in " + Math.round(S.readMs) + " ms: " + r.meshes.length + " skinned mesh" + (r.meshes.length > 1 ? "es" : "") + "; the body has " + r.body.n.toLocaleString("en") + " points.";
  }
  function showStep() {
    const r = S.figure && S.figure.report; if (!r || !r.ok) return;
    for (const s of HeadCore.STEPS) { const b = $("step-" + s); b.classList.toggle("on", s === S.step); b.setAttribute("aria-pressed", String(s === S.step)); }
    const st = r.head.steps[S.step];
    $("stepInfo").textContent = HeadCore.STEP_NAMES[S.step] + " hairline: " + st.points.length + " scalp points, " + Math.round(st.area * 1e4) + " cm² of scalp.";
  }
  function setStep(s) { if (!HeadCore.STEPS.includes(s)) return; S.step = s; showStep(); drawHead(); remember(); }
  for (const s of ["full", "high", "receded", "horseshoe"]) $("step-" + s).addEventListener("click", () => setStep(s));

  /* ---------- the head lit: the scalp of the chosen hairline step, and the named points ---------- */
  function drawHead() {
    clearMarks(); S.scalpTris = 0; S.markCount = 0;
    const r = S.figure && S.figure.report; if (!r || !r.ok) { kick(); return; }
    const W = r.head.world, F = r.head.F;
    if (S.showScalp && !S.hair) { // under hair the lit scalp would show through between the cards
      const keep = new Uint8Array(W.length / 3); for (const i of r.head.steps[S.step].points) keep[i] = 1;
      const pos = [];
      for (let t = 0; t < F.length; t += 3) { const a = F[t], b = F[t + 1], c = F[t + 2]; if (!(keep[a] && keep[b] && keep[c])) continue; for (const i of [a, b, c]) pos.push(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: STEP_COLOURS[S.step], transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.renderOrder = 2; m.name = "scalp"; marks.add(m); S.scalpTris = pos.length / 9;
    } else S.scalpTris = 0;
    if (S.showMarks) {
      const pos = [], col = [], c = new THREE.Color(), P = HeadCore.LM.points;
      for (const [k, hex] of Object.entries(MARK_COLOURS)) { const i = P[k]; pos.push(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]); c.set(hex); col.push(c.r, c.g, c.b); }
      for (const side of ["ear_l", "ear_r"]) { const I = HeadCore.LM[side], s = [0, 0, 0]; for (const i of I) { s[0] += W[i * 3]; s[1] += W[i * 3 + 1]; s[2] += W[i * 3 + 2]; } pos.push(s[0] / I.length, s[1] / I.length, s[2] / I.length); col.push(1, 1, 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.012 / r.head.units, vertexColors: true, depthTest: false, transparent: true }));
      pts.renderOrder = 3; pts.name = "headMarks"; marks.add(pts); S.markCount = pos.length / 3;
    } else S.markCount = 0;
    kick();
  }
  $("showScalp").addEventListener("change", e => { S.showScalp = e.target.checked; drawHead(); });
  $("showMarks").addEventListener("change", e => { S.showMarks = e.target.checked; drawHead(); });
  $("showFigure").addEventListener("change", e => { root.visible = e.target.checked; kick(); });

  /* ---------- the hair: a built-in style made on this figure's own head ---------- */
  const MK = window.MeshBarberMaker;
  function showStyles() {
    const r = S.figure && S.figure.report, card = $("hairCard"); card.hidden = !(r && r.ok); if (card.hidden) return;
    const wb = $("who");
    if (!wb.children.length) {
      wb.innerHTML = MK.WHO.map(w => '<button data-who="' + w + '" aria-pressed="false">' + MK.WHO_NAMES[w] + "</button>").join("");
      for (const b of wb.children) b.addEventListener("click", () => setWho(b.dataset.who));
    }
    for (const b of wb.children) { const on = b.dataset.who === S.who; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
    // only the styles for this person: men never get women's styles nor women men's (the owner's rule)
    const box = $("styles"), list = S.who ? MK.stylesFor(S.who) : [];
    box.innerHTML = S.who ? [["", "None"]].concat(list.map(st => [st.id, st.name])).map(([id, nm]) => '<button data-style="' + id + '" aria-pressed="false">' + esc(nm) + "</button>").join("") : "";
    for (const b of box.children) { b.addEventListener("click", () => pickStyle(b.dataset.style)); const on = b.dataset.style === S.style; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
    $("whoAsk").hidden = !!S.who;
    // beards: only for men; "" keeps the style's own beard, "none" takes it off, or one of the three beards
    const bb = $("beards"), men = S.who && MK.beardAllowed(S.who); bb.hidden = !men; $("beardLabel").hidden = !men;
    bb.innerHTML = men ? [["", "The style's own"], ["none", "No beard"]].concat(MK.BEARDS.map(b => [b.id, b.name])).map(([id, nm]) => '<button data-beard="' + id + '" aria-pressed="false">' + esc(nm) + "</button>").join("") : "";
    for (const b of bb.children) { b.addEventListener("click", () => pickBeard(b.dataset.beard)); const on = b.dataset.beard === S.beard; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
    showLooks();
  }
  async function pickBeard(id) { if (id && !(S.who && MK.beardAllowed(S.who) && (id === "none" || MK.beardById(id)))) return null; S.beard = id; showStyles(); if (S.style) await makeHair(S.style); remember(); return S.hair; }
  async function setWho(w) {
    if (!MK.WHO.includes(w)) return; S.who = w; if (!MK.beardAllowed(w)) S.beard = "";
    if (S.style && !MK.fits(MK.styleById(S.style), w)) { S.style = ""; S.own = lookOnly(); clearHair(); showHairInfo(); drawHead(); }
    showStyles(); remember();
  }
  function clearHair() {
    stopSwing();
    while (hairRoot.children.length) { const g = hairRoot.children[0]; hairRoot.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    S.hair = null;
  }
  const atlasTexs = new Map(), atlasOf = res => res.atlas || window.MeshBarberCards.atlas(); // (falling hair has a strand picture of its own)
  function strandTexture(res) { // the strand picture (grey strands, cut out by alpha), made once from its seed
    const a = atlasOf(res); let atlasTex = atlasTexs.get(a); if (atlasTex) return atlasTex;
    atlasTexs.set(a, atlasTex = new THREE.DataTexture(a.rgba, a.width, a.height, THREE.RGBAFormat)); if (res.flow) atlasTex.anisotropy = 8;
    atlasTex.encoding = THREE.sRGBEncoding; atlasTex.magFilter = THREE.LinearFilter; atlasTex.minFilter = THREE.LinearMipmapLinearFilter; atlasTex.generateMipmaps = true;
    atlasTex.wrapS = atlasTex.wrapT = THREE.ClampToEdgeWrapping; atlasTex.flipY = false; atlasTex.needsUpdate = true; return atlasTex;
  }
  // the maker's parts (in the hair's frame: x front, y left, z up, metres) as meshes in the file's frame and units
  // the crowd version's parts, for the view (the same as the export's crowd file)
  function crowdParts(res) {
    const parts = MK.parts(res).filter(p => p[3]), R = window.MeshBarberRig.rig(res, parts);
    return window.MeshBarberCrowd.level(res, parts, R).parts;
  }
  function hairMeshes(res, head, crowd) {
    const fr = head.frame, u = 1 / head.units, M = new THREE.Matrix4().makeBasis(new THREE.Vector3(...fr.x), new THREE.Vector3(...fr.y), new THREE.Vector3(...fr.z));
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(M.clone().scale(new THREE.Vector3(u, u, u)).multiply(new THREE.Matrix4().makeTranslation(...head.origin))); g.name = "hair";
    const col = new THREE.Color().setRGB(...res.colour);
    for (const [nm, V, F, e] of (crowd ? crowdParts(res) : MK.parts(res))) {
      if (!e) continue; // the body: the figure's own is shown
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from(V), 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(Float32Array.from(e.N), 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(Float32Array.from(e.C), 3));
      geo.setIndex(new THREE.Uint32BufferAttribute(Uint32Array.from(F), 1));
      let mat;
      if (e.uv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(Float32Array.from(e.uv), 2));
      if (e.uv && res.flow) { geo.setAttribute("hairT", new THREE.Float32BufferAttribute(Float32Array.from(e.T), 3)); mat = window.MeshBarberShade.material(THREE, { color: col, map: strandTexture(res) }); }
      else if (e.uv) { mat = new THREE.MeshStandardMaterial({ color: col, map: strandTexture(res), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0, roughness: 0.45 }); }
      else mat = new THREE.MeshStandardMaterial({ color: col, vertexColors: true, side: THREE.DoubleSide, metalness: 0, roughness: res.flow ? 0.9 : 0.75 });
      const m = new THREE.Mesh(geo, mat); m.name = nm; m.frustumCulled = false; g.add(m);
    }
    return g;
  }
  async function makeHair(id) {
    clearHair(); const r = S.figure && S.figure.report; if (!id || !r || !r.ok) { showHairInfo(); drawHead(); return null; }
    const st = MK.styleById(id); showLoading("Growing " + st.name.toLowerCase() + "…"); await new Promise(res => setTimeout(res, 30));
    try {
      const res = MK.make(r.head.V, st, HeadCore.LM, S.who, MK.beardAllowed(S.who) && S.beard ? S.beard : undefined, S.own, r.head), g = hairMeshes(res, r.head, S.showCrowd); hairRoot.add(g); S.hairGroup = g;
      S.hair = { id, ms: res.ms, headTris: res.headTris, meshes: g.children.length, log: res.log.slice(), fit: res.fit, res }; await showFigureFile(); showWorn(); // an old beard comes off where a new one is grown
    } catch (e) { toast("The hair could not be made on this head: " + ((e && e.message) || e), 6000); }
    hideLoading(); showHairInfo(); drawHead(); kick(600); return S.hair;
  }
  // the maker's fit steps (measure, adjust, rebuild from the same seed) in plain words
  const FIT_WORDS = { tube_n: "braids, tails and buns with fewer sides", cap_seg: "fewer steps along each top card", lock_spacing: "the locks a little farther apart", cap_density: "fewer top cards" };
  function plainFit(line) {
    let m;
    if ((m = /^top cover (\d+)%/.exec(line))) return "the top was only " + m[1] + "% covered, so a lower band of hair was added";
    if ((m = /^temple cards ([\d.]+) mm off/.exec(line))) return "the hair at the temples stood " + m[1] + " mm off the head, so it was laid closer";
    if ((m = /^moustache middle (\d+)% open/.exec(line))) return "the moustache was " + m[1] + "% open in the middle, so its middle was brought down to the lip";
    if ((m = /^back fill ([\d.]+)%/.exec(line))) return "the back was " + m[1] + "% filled, so the hair below the jaw was fanned out more";
    if ((m = /^(\d+) head triangles: (.*)$/.exec(line))) return Number(m[1]).toLocaleString("en") + " triangles, over budget, so " + m[2].split(", ").map(k => FIT_WORDS[k.split(" ")[0]] || k).join(" and ");
    return line;
  }
  /* ---------- export: the figure's file with the hair, or the hair alone (hair/export.js) ---------- */
  const pngCache = new Map();
  async function strandPng(res) { // the strand picture as a PNG, deflated by the browser
    const a = atlasOf(res); if (pngCache.has(a)) return pngCache.get(a);
    const raw = window.MeshBarberExport.pngScanlines(a.rgba, a.width, a.height);
    const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
    const png = window.MeshBarberExport.pngFile(a.width, a.height, z); pngCache.set(a, png); return png;
  }
  function save(bytes, name, type) { const u = URL.createObjectURL(new Blob([bytes], { type: type || "model/gltf-binary" })), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  // the view shows the crowd version in place of the cast hair (the hair is rebuilt from the same recipe)
  function showCrowdView(on) {
    S.showCrowd = !!on; if (!S.hair || !S.figure) return null; const res = S.hair.res;
    clearHairMeshesOnly(); const g = hairMeshes(res, S.figure.report.head, S.showCrowd); hairRoot.add(g); S.hairGroup = g;
    S.hair.viewTris = g.children.reduce((a, m) => a + (m.geometry.index ? m.geometry.index.count / 3 : 0), 0); drawHead(); kick(300); return S.hair.viewTris;
  }
  function clearHairMeshesOnly() { stopSwing(); while (hairRoot.children.length) { const g = hairRoot.children[0]; hairRoot.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } }
  async function exportHair(which) {
    const h = S.hair, f = S.figure; if (!h || !f || !f.report.ok) return null;
    const EX = window.MeshBarberExport, png = await strandPng(h.res), fig = GlbCore.parse(f.bytes), base = f.base;
    let out;
    if (which === "figure") out = EX.figureFile(fig, f.report, h.res, png, wornOff());
    else { const hw = GlbCore.nodeWorlds(fig.json).world[f.report.skel.nodes[f.report.headBone]]; out = EX.hairFile(f.report, h.res, png, hw, which === "crowd"); }
    const name = base + (which === "figure" ? "_with_hair.glb" : which === "crowd" ? "_hair_crowd.glb" : "_hair.glb"); save(out.bytes, name);
    // the swing hand-off beside the file, the same content as its extras (so an importer never depends on extras)
    const side = out.swing ? name.replace(/\.glb$/, ".swing.json") : null;
    if (side) { const u = URL.createObjectURL(new Blob([JSON.stringify(out.swing, null, 1)], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = side; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
    $("exportInfo").textContent = name + ": " + (out.bones.length ? out.bones.length + " hair bone" + (out.bones.length > 1 ? "s" : "") + " for what hangs free, on the head bone" : "no hair bones (nothing hangs free); the hair follows the head bone") + "." + (side ? " Its swing settings are in the file and beside it in " + side + "." : "");
    if (which === "crowd") $("exportInfo").textContent += " The crowd version: " + out.tris.toLocaleString("en") + " triangles, solid clumps, no cut-out cards.";
    S.exported = { which, name, size: out.bytes.length, bones: out.bones, sidecar: side, swing: out.swing, tris: out.tris };
    return S.exported;
  }
  // the file's name without .glb, and, for a figure that had hair from here, without what that export put on the end of it
  function baseOf(name, had) { const b = name.replace(/\.glb$/i, ""); return had ? b.replace(/_with_hair/g, "") || "figure" : b; }

  /* ---------- on to the next tool: one zip with the figure, everything that came with it, and pipeline.json, which says what is what ---------- */
  // what came in the figure's zip beside it, kept as it came: every file, and every part of pipeline.json, known here or
  // not. Left out: the figure itself and its older copies, which the figure with hair takes the place of
  function carry(ent, p, path) {
    const files = {}, copy = n => { try { return PipelineCore.bodyOf(ent[n]) === p.body; } catch (e) { return false; } };
    for (const n in ent) if (!/\/$/.test(n) && n !== PipelineCore.FILE && n !== path && !(p.body && /\.glb$/i.test(n) && copy(n))) files[n] = ent[n];
    return { files, manifest: p.manifest, path };
  }
  async function nextFiles() {
    const h = S.hair, f = S.figure; if (!h || !f || !f.report.ok) throw new Error("there is no hair on the figure yet. Pick a style first.");
    const fig = GlbCore.parse(f.bytes), out = window.MeshBarberExport.figureFile(fig, f.report, h.res, await strandPng(h.res), wornOff()), base = f.base, path = base + "_with_hair.glb", swing = out.swing ? base + "_with_hair.swing.json" : null;
    const pack = S.pack || { files: {}, manifest: null }, m = pack.manifest, was = (m && m.hair) || {}, add = { [path]: out.bytes }; if (swing) add[swing] = PipelineCore.text(out.swing);
    // the clothes' own swing settings, which the hair's take the place of inside the figure's file, go beside it
    const cloth = fig.json.extras && fig.json.extras.swing; if (cloth && swing && !Object.keys(pack.files).some(n => /\.swing\.json$/i.test(n) && n !== was.swing)) add[base + ".swing.json"] = PipelineCore.text(cloth);
    const fr = f.report.head.frame.x, face = [0, 1, 2].sort((a, b) => Math.abs(fr[b]) - Math.abs(fr[a]))[0], kind = { man: "man", woman: "woman", boy: "child", girl: "child" }[S.who];
    return PipelineCore.write(pack.files, m, { add, drop: [pack.path, was.swing].filter(Boolean), step: { id: "hair", tool: "MeshBarber", version: "1" }, steps: doneSteps().filter(x => x !== "hair"),
      figure: { path, info: m && m.figure ? {} : { units: { 1: "metres", 0.01: "centimetres", 0.001: "millimetres" }[f.report.head.units], facing: (fr[face] < 0 ? "-" : "+") + "XYZ"[face], kind } },
      part: "hair", value: { recipe: h.res.recipe, triangles: h.headTris, bones: out.bones.length, swing } }).files;
  }
  async function nextZip() { showLoading("Making the file…"); try { await new Promise(r => setTimeout(r, 20)); return { name: S.figure.base + "_with_hair.zip", bytes: fflate.zipSync(await nextFiles(), { level: 1 }) }; } finally { hideLoading(); } }
  const saveZip = (b, n) => save(b, n, "application/zip");
  Suite.mountSend({ make: nextZip, say: toast, save: saveZip });
  $("exportNext").addEventListener("click", async () => { closeMenu(); try { const z = await nextZip(); saveZip(z.bytes, z.name); toast("Saved " + z.name + ". Drop it on MeshGrip or MeshPoses.", 4000); } catch (e) { toast("The file could not be made: " + ((e && e.message) || e), 7000); } });

  /* ---------- swing: the approved hair movement on the hair's own bones (hair/spring.js) ---------- */
  const ANIMATED = ["spine_01", "spine_02", "spine_03", "spine_04", "neck_01", "head"];
  function stopSwing() {
    const W = S.swingRun; if (!W) return; S.swingRun = null;
    for (const [b, m] of W.restLocals) { b.matrix.copy(m); b.matrix.decompose(b.position, b.quaternion, b.scale); }
    for (const x of W.meshes) { x.pos.array.set(x.V0); x.pos.needsUpdate = true; x.nor.array.set(x.N0); x.nor.needsUpdate = true; }
    $("swingPlay").textContent = "Play the range of motion"; kick(300);
  }
  async function playSwing() {
    if (S.swingRun) { stopSwing(); return null; }
    const h = S.hair, f = S.figure; if (!h || !f || !f.report.ok || !f.object) return null;
    showLoading("Fitting the swing to this hair…"); await new Promise(r => setTimeout(r, 30));
    const SW = window.MeshBarberSpring, sim = SW.setup(f.report, h.res), P = SW.player(sim), rest = SW.restBones(sim);
    hideLoading();
    if (!sim.chains.length) { $("swingInfo").textContent = "Nothing on this hair hangs free, so it moves with the head alone."; return (S.swing = { chains: 0 }); }
    // the figure's bones in the page, by name, and the hair's meshes with their weights
    // (by the file's own bone names, as the page's loader writes them; two of the game's spine bones may be one of the file's)
    const byPage = {}, jointOf = new Map(), clean = n => THREE.PropertyBinding.sanitizeNodeName(n); f.object.traverse(o => { if (o.isBone) byPage[o.name] = o; });
    for (const n of ANIMATED) { const b = byPage[clean(sim.B.real(n))]; if (b) jointOf.set(b, sim.B.byName.get(n)); }
    const restLocals = [...jointOf.keys()].map(b => { b.updateMatrix(); return [b, b.matrix.clone()]; });
    const g = hairRoot.children[0], meshes = [];
    sim.parts.forEach(([nm], i) => { const m = g.getObjectByName(nm); if (!m) return; const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal; meshes.push({ pos, nor, V0: Float32Array.from(pos.array), N0: Float32Array.from(nor.array), w: sim.R.weights[i] }); });
    const B = sim.B, Fm = B.Fm, Fi = B.Fi, run = { restLocals, meshes, t0: performance.now(), lag: 0, moved: 0, headTurn: 0 };
    const hb = byPage[clean(sim.B.real("head"))], q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(); if (hb) { hb.updateWorldMatrix(true, false); hb.getWorldQuaternion(q0); }
    S.swingRun = run; $("swingPlay").textContent = "Stop"; P.at(0);
    const tick = () => {
      if (S.swingRun !== run) return;
      const t = run.hold !== undefined ? run.hold : (performance.now() - run.t0) / 1000, st = P.at(Math.min(t, P.dur)); // hold: a still for pictures (holdSwing)
      // the body posed: each animated bone's own turn, from the hair frame back into the file's
      for (const [b] of restLocals) {
        const j = jointOf.get(b), pj = B.parent[j], L = SW.m4mul(SW.m4inv(st.body[pj]), st.body[j]), Lf = SW.m4mul(Fm, SW.m4mul(L, Fi));
        b.matrix.fromArray(Lf); b.matrix.decompose(b.position, b.quaternion, b.scale);
      }
      // the hair: each point carried by its bones (positions and normals)
      const C = SW.carries(sim, st, rest), headOnly = false; // (true: the hair carried by the head alone)
      for (const x of meshes) {
        const J = headOnly ? new Uint16Array(x.w.J.length) : x.w.J, Wt = headOnly ? Float32Array.from({ length: x.w.W.length }, (_, k) => (k % 4 ? 0 : 1)) : x.w.W;
        SW.skin(x.V0, J, Wt, C, x.pos.array); x.pos.needsUpdate = true;
        const R = C.map(M => { const r = Float64Array.from(M); r[12] = r[13] = r[14] = 0; return r; });
        SW.skin(x.N0, J, Wt, R, x.nor.array); x.nor.needsUpdate = true;
        // how far the hair has left where the head alone would have carried it (the swing), and how far it moved
        const H = C[0], A = x.pos.array, V = x.V0;
        for (let v = 0; v < V.length; v += 30) { const q = SW.m4pt(H, [V[v], V[v + 1], V[v + 2]]); run.lag = Math.max(run.lag, Math.hypot(A[v] - q[0], A[v + 1] - q[1], A[v + 2] - q[2])); run.moved = Math.max(run.moved, Math.hypot(A[v] - V[v], A[v + 1] - V[v + 1], A[v + 2] - V[v + 2])); }
      }
      // the figure's own head bone in the page, turned
      if (hb) { hb.updateWorldMatrix(true, false); hb.getWorldQuaternion(q1); run.headTurn = Math.max(run.headTurn, q0.angleTo(q1) * 180 / Math.PI); }
      S.swing = { chains: sim.chains.length, bones: sim.R.bones.length, t, lag: run.lag, moved: run.moved, headTurn: run.headTurn, playing: true };
      kick(100);
      if (t > P.dur + 1) { stopSwing(); S.swing.playing = false; $("swingInfo").textContent = sim.chains.length + " chain" + (sim.chains.length > 1 ? "s" : "") + " swung on " + (sim.R.bones.length - 1) + " hair bones; the hair swung up to " + Math.round(run.lag * 100 / f.report.head.units) + " cm from where the head alone would carry it."; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick); return run;
  }
  function showHairInfo() {
    const h = S.hair, el = $("hairInfo"); $("exportCard").hidden = !h; $("exportNext").disabled = !h; Suite.canSend(!!h); $("exportInfo").textContent = ""; $("swingCard").hidden = !h; showOwn();
    el.textContent = h ? "Made in " + (h.ms / 1000).toFixed(1) + " s on this head: " + h.headTris.toLocaleString("en") + " triangles (the budget is 12,000)." + (h.log.length ? " Fitted to this head: " + h.log.map(plainFit).join("; ") + "." : "") : "Pick a style to grow it on this head.";
  }
  async function pickStyle(id) { if (id && !(S.who && MK.fits(MK.styleById(id), S.who))) return null; if (id !== S.style) S.own = lookOnly(); S.style = id; showStyles(); await makeHair(id); showOwn(); remember(); return S.hair; }

  /* ---------- your own style (plan stage 7): length, volume, colour, new locks in one area; a style file ---------- */
  S.own = { look: MK.LOOK };
  function lookOnly() { return S.own.look ? { look: S.own.look } : {}; } // no changes, the same way of making the hair
  const AREA_NAMES = { fringe: "Fringe", crown: "Crown", left_side: "Left side", right_side: "Right side", back: "Back", nape: "Nape" };
  const hexOf = c => "#" + new THREE.Color().setRGB(c[0], c[1], c[2]).getHexString();
  // how the hair is made: falling hair or the first version, for every style
  function showLooks() {
    const lb = $("looks"), look = (S.own && S.own.look) || ""; lb.hidden = $("looksLabel").hidden = !S.who;
    if (!lb.children.length) {
      lb.innerHTML = MK.LOOKS.map(x => '<button data-look="' + x.id + '" title="' + esc(x.words) + '">' + esc(x.name) + "</button>").join("");
      for (const b of lb.children) b.addEventListener("click", () => pickLook(b.dataset.look));
    }
    for (const b of lb.children) { const on = look === b.dataset.look; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
  }
  async function pickLook(id) { S.own = MK.cleanOwn(Object.assign({}, S.own, { look: id || undefined })); showLooks(); if (S.style) await makeHair(S.style); showOwn(); remember(); return S.hair; }
  function showOwn() {
    showLooks();
    const card = $("ownCard"); card.hidden = !S.hair; if (card.hidden) return;
    const o = MK.cleanOwn(S.own), L = o.length || 0, Vp = Math.round((o.volume || 1) * 100);
    $("ownLength").value = String(L); $("ownLengthVal").textContent = L ? (L > 0 ? "+" : "") + L + " cm" : "as the style";
    $("ownVolume").value = String(Vp); $("ownVolumeVal").textContent = Vp !== 100 ? Vp + "%" : "as the style";
    const sh = $("ownShades");
    if (!sh.children.length) {
      sh.innerHTML = [["", "The style's own", null]].concat(MK.SHADES.map(x => [x.id, x.name, x.colour])).map(([id, nm, c]) => '<button data-shade="' + id + '" aria-pressed="false"' + (c ? ' style="border-left:14px solid ' + hexOf(c) + '"' : "") + ">" + esc(nm) + "</button>").join("");
      for (const b of sh.children) b.addEventListener("click", () => setOwn({ colour: b.dataset.shade ? MK.SHADES.find(x => x.id === b.dataset.shade).colour : null }));
    }
    const cur = o.colour ? MK.SHADES.find(x => x.colour.every((v, k) => Math.abs(v - o.colour[k]) < 1e-3)) : null;
    for (const b of sh.children) { const on = o.colour ? !!cur && b.dataset.shade === cur.id : b.dataset.shade === ""; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
    $("ownColour").value = hexOf(o.colour || (S.hair && S.hair.res.colour) || [0.11, 0.075, 0.05]);
    const pb = $("ownParts");
    if (!pb.children.length) {
      pb.innerHTML = [["", "As the style"]].concat(MK.PARTS.map(x => [x.id, x.name])).map(([id, nm]) => '<button data-part="' + id + '" aria-pressed="false" title="' + (id ? (id === "middle" ? "Hair parted down the middle" : "Hair parted on the wearer's " + id) : "No parting: combed as the style is") + '">' + esc(nm) + "</button>").join("");
      for (const b of pb.children) b.addEventListener("click", () => setOwn({ part: b.dataset.part || null }));
    }
    for (const b of pb.children) { const on = (o.part || "") === b.dataset.part; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
    const rb = $("ownRolls");
    if (!rb.children.length) { rb.innerHTML = MK.AREAS.map(a => '<button data-area="' + a + '">' + AREA_NAMES[a] + "</button>").join(""); for (const b of rb.children) b.addEventListener("click", () => rollArea(b.dataset.area)); }
    for (const b of rb.children) { const n = (o.rolls || {})[b.dataset.area] || 0; b.textContent = AREA_NAMES[b.dataset.area] + (n ? " (" + n + ")" : ""); }
    $("ownInfo").textContent = Object.keys(o).some(k => k !== "look") ? "Your changes: " + ownWords(o) + "." : "No changes yet: this is the built-in style.";
  }
  function ownWords(o) {
    const w = [];
    if (o.length) w.push((o.length > 0 ? o.length + " cm longer" : -o.length + " cm shorter"));
    if (o.volume) w.push(Math.round(o.volume * 100) + "% volume");
    if (o.colour) { const c = MK.SHADES.find(x => x.colour.every((v, k) => Math.abs(v - o.colour[k]) < 1e-3)); w.push(c ? c.name.toLowerCase() : "colour " + hexOf(o.colour)); }
    if (o.part) w.push(o.part === "middle" ? "parted in the middle" : "parted on the " + o.part);
    if (o.rolls) w.push("new locks: " + Object.keys(o.rolls).map(a => AREA_NAMES[a].toLowerCase()).join(", "));
    return w.join(", ");
  }
  async function setOwn(change) {
    if (!S.hair || !S.style) return null;
    const o = Object.assign({}, MK.cleanOwn(S.own), change); if (o.colour === null) delete o.colour;
    S.own = MK.cleanOwn(o); await makeHair(S.style); showOwn(); remember(); return S.hair;
  }
  function rollArea(a) { const r = Object.assign({}, (MK.cleanOwn(S.own).rolls || {})); r[a] = (r[a] || 0) + 1; return setOwn({ rolls: r }); }
  function saveStyleFile() {
    if (!S.style || !S.who) return null;
    const j = MK.styleFile(S.style, S.who, S.beard, S.own), name = S.style + (Object.keys(j.own).some(k => k !== "look") ? "_own" : "") + ".meshbarber-style.json";
    const u = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1)], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    toast("Saved " + name + ".", 2500); return j;
  }
  async function openStyleFile(file) {
    if (!S.figure || !S.figure.report || !S.figure.report.ok) { toast("Open a figure first, then its style file.", 4000); return null; }
    let f; try { f = MK.readStyleFile(JSON.parse(await file.text())); } catch (e) { toast((e && e.message) || "This is not a MeshBarber style file.", 6000); return null; }
    // who the figure is comes from the file only when nobody has said yet; a file for someone else is refused
    if (S.who && S.who !== f.who) { toast("This style file is for a " + f.who + "; this figure is a " + S.who + ".", 6000); return null; }
    takeUp(f); showStyles(); await makeHair(f.style); showOwn(); remember(); return S.hair;
  }
  $("ownLength").addEventListener("change", e => setOwn({ length: +e.target.value }));
  $("ownLength").addEventListener("input", e => { const L = +e.target.value; $("ownLengthVal").textContent = L ? (L > 0 ? "+" : "") + L + " cm" : "as the style"; });
  $("ownVolume").addEventListener("change", e => setOwn({ volume: +e.target.value / 100 }));
  $("ownVolume").addEventListener("input", e => { const v = +e.target.value; $("ownVolumeVal").textContent = v !== 100 ? v + "%" : "as the style"; });
  $("ownColour").addEventListener("change", e => { const c = new THREE.Color(e.target.value); setOwn({ colour: [c.r, c.g, c.b] }); });
  $("ownReset").addEventListener("click", () => { S.own = lookOnly(); if (S.style) makeHair(S.style).then(() => { showOwn(); remember(); }); });
  $("ownSave").addEventListener("click", () => saveStyleFile());
  $("ownOpen").addEventListener("click", () => $("ownFile").click());
  $("ownFile").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) openStyleFile(f); });

  /* ---------- kept in this browser: the figure, what came with it, the hairline step and the style ---------- */
  function idb() { return new Promise((res, rej) => { const q = indexedDB.open("meshbarber", 1); q.onupgradeneeded = () => q.result.createObjectStore("work"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
  let rememberTimer = 0;
  function remember() {
    if (S.noRemember) return; clearTimeout(rememberTimer);
    rememberTimer = setTimeout(async () => {
      try {
        const db = await idb(), t = db.transaction("work", "readwrite");
        t.objectStore("work").put({ figure: S.figure ? { name: S.figure.name, bytes: S.figure.bytes, base: S.figure.base } : null, step: S.step, style: S.style, beard: S.beard, who: S.who, own: S.own, looks: true, at: Date.now() }, "last");
        const pack = S.pack; if (!S.packSaved) t.objectStore("work").put(pack, "pack"); // (written only when another figure is open)
        await new Promise((r, no) => { t.oncomplete = r; t.onerror = t.onabort = no; }); if (S.pack === pack) S.packSaved = true; S.savedAt = Date.now();
      } catch (e) { /* a private window: nothing is kept, and nothing breaks */ }
    }, 400);
  }
  async function recall(key) { try { const db = await idb(); return await new Promise(res => { const q = db.transaction("work").objectStore("work").get(key || "last"); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } }
  async function resume() {
    const w = await recall(); if (!w || !w.figure) { toast("Nothing was kept in this browser.", 2500); return; }
    if (w.step) S.step = w.step; S.style = w.style || ""; S.beard = w.beard || ""; S.own = MK.cleanOwn(w.own); if (!w.looks) S.own.look = MK.LOOK; // (kept from before there were two ways of making hair)
    await openFigure(new File([w.figure.bytes], w.figure.name), w.who, await recall("pack"), w.figure);
  }
  // everything this browser keeps for MeshBarber, and what was sent from tool to tool, thrown away
  async function clearAll() {
    clearTimeout(rememberTimer); clearFigure(); S.who = S.style = S.beard = ""; S.own = { look: MK.LOOK }; S.step = "full"; S.wornPick = {}; Suite.setDone([]); showCarried(); showWorn(); showStyles(); showHairInfo();
    $("verdict").className = "sub"; $("verdict").textContent = "Open a figure to begin."; for (const id of ["stepCard", "markKey"]) $(id).hidden = true; for (const id of ["modelInfo", "speedNote"]) $(id).textContent = "";
    $("empty").hidden = false; $("app").classList.add("nomodel"); $("resume").hidden = true; kick(600);
    try { const db = await idb(), t = db.transaction("work", "readwrite"); t.objectStore("work").clear(); await new Promise(r => { t.oncomplete = r; t.onerror = r; }); } catch (e) { /* nothing was kept */ }
    await Suite.forget(); toast("Cleared.", 2000);
  }
  $("forget").addEventListener("click", () => { closeMenu(); clearAll(); });
  $("resume").addEventListener("click", resume);
  $("swingPlay").addEventListener("click", () => playSwing()); $("exportFigure").addEventListener("click", () => exportHair("figure")); $("exportCrowd").addEventListener("click", () => exportHair("crowd"));
  $("showCrowd").addEventListener("change", e => showCrowdView(e.target.checked)); $("exportHair").addEventListener("click", () => exportHair("hair"));
  recall().then(w => { if (w && w.figure) $("resume").hidden = false; });

  /* ---------- pointer: MeshTailor's view moves; a plain click drops a pin note while Pin a note is on ---------- */
  const pointers = new Map(); let drag = null, spaceDown = false, pinNotes = null;
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  function cssXY(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; }
  canvas.addEventListener("pointerdown", e => {
    if (!S.figure) return;
    canvas.focus({ preventScroll: true }); canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.pointerType === "touch" && pointers.size === 2) { drag = { kind: "two" }; return; }
    if (e.button === 1 || (e.button === 2 && e.shiftKey)) { drag = { kind: "pan" }; e.preventDefault(); return; }
    if (e.button === 2 || (e.button === 0 && spaceDown)) { drag = { kind: "rotate" }; return; }
    if (e.button !== 0) return;
    if (pinNotes && !S.noPinNotes && pinNotes.active()) { drag = e.pointerType === "touch" ? { kind: "pintap", x: e.clientX, y: e.clientY } : pinNotes.tryDrop(e.clientX, e.clientY) && { kind: "none" }; return; }
    drag = { kind: "rotate" };
  });
  canvas.addEventListener("pointermove", e => {
    const prev = pointers.get(e.pointerId); if (!prev || !drag) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    if (drag.kind === "two") {
      const pts = [...pointers.values()], before = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const q = [...pointers.values()], after = Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y);
      panBy(dx / 2, dy / 2); if (before > 0 && after > 0) { const r = canvas.getBoundingClientRect(); zoomAt((q[0].x + q[1].x) / 2 - r.left, (q[0].y + q[1].y) / 2 - r.top, before / after); }
      return;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag.kind === "rotate") rotateBy(dx, dy); else if (drag.kind === "pan") panBy(dx, dy);
    else if (drag.kind === "pintap" && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag = { kind: "rotate" };
  });
  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (drag && drag.kind === "pintap" && pinNotes) pinNotes.tryDrop(drag.x, drag.y);
    if (!pointers.size) drag = null;
  }
  canvas.addEventListener("pointerup", endPointer); canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", e => { if (!S.figure) return; e.preventDefault(); const p = cssXY(e); zoomAt(p.x, p.y, Math.exp(e.deltaY * 0.0012)); }, { passive: false });

  /* ---------- keys: MeshTailor's view keys, unchanged; MeshBarber adds F (the whole figure) ---------- */
  const MOVE_KEYS = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown", Equal: "+", NumpadAdd: "+", Minus: "-", NumpadSubtract: "-" };
  const held = new Set(); let moving = false, lastMoveT = 0;
  document.addEventListener("keydown", e => {
    const t = e.target;
    if (t && (t.tagName === "INPUT" && t.type !== "checkbox" && t.type !== "range" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
    const k = e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === "Escape") { closeMenu(); $("guide").hidden = true; return; }
    if (k === " ") { spaceDown = true; if (t === canvas || t === document.body) e.preventDefault(); return; }
    if (MOVE_KEYS[e.code]) { held.add(MOVE_KEYS[e.code]); startMoving(); e.preventDefault(); return; }
    if (k === "r" || k === "R") { setView("reset"); return; }
    if (k === "f" || k === "F") { setView("figure"); return; }
  });
  document.addEventListener("keyup", e => { if (e.key === " ") spaceDown = false; if (MOVE_KEYS[e.code]) held.delete(MOVE_KEYS[e.code]); });
  window.addEventListener("blur", () => { spaceDown = false; held.clear(); });
  function startMoving() { if (moving) return; moving = true; lastMoveT = performance.now(); requestAnimationFrame(moveStep); }
  function moveStep(t) {
    if (!held.size) { moving = false; return; }
    const dt = Math.min(0.05, (t - lastMoveT) / 1000); lastMoveT = t;
    const px = 420 * dt, rot = 1.6 * dt; let sx = 0, sy = 0;
    if (held.has("a")) sx += px; if (held.has("d")) sx -= px; if (held.has("w")) sy += px; if (held.has("s")) sy -= px;
    if (sx || sy) panBy(sx, sy);
    if (held.has("ArrowLeft")) S.orbit.az += rot; if (held.has("ArrowRight")) S.orbit.az -= rot;
    if (held.has("ArrowUp")) S.orbit.el = Math.min(1.5, S.orbit.el + rot); if (held.has("ArrowDown")) S.orbit.el = Math.max(-1.5, S.orbit.el - rot);
    if (held.has("+") || held.has("-")) S.orbit.dist = Math.max(0.05 * S.unit, Math.min(S.zoomMax || 12 * S.unit, S.orbit.dist * Math.exp((held.has("-") ? 1 : -1) * 1.4 * dt)));
    placeCamera(); requestAnimationFrame(moveStep);
  }

  /* ---------- menus, toasts, files ---------- */
  function closeMenu() { $("fileMenu").hidden = true; $("fileMenuBtn").setAttribute("aria-expanded", "false"); }
  $("fileMenuBtn").addEventListener("click", e => { e.stopPropagation(); const m = $("fileMenu"); m.hidden = !m.hidden; $("fileMenuBtn").setAttribute("aria-expanded", String(!m.hidden)); });
  document.addEventListener("click", e => { if (!$("fileMenu").hidden && !$("fileMenu").contains(e.target)) closeMenu(); });
  $("showGuide").addEventListener("click", () => { closeMenu(); $("guide").hidden = false; });
  $("guideOk").addEventListener("click", () => { $("guide").hidden = true; try { localStorage.setItem("meshbarber:guide", "1"); } catch (e) {} });
  $("guideX").addEventListener("click", () => $("guideOk").click());
  let toastTimer = 0;
  function toast(msg, ms) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms || 2500); }
  function showLoading(msg) { $("loading").textContent = msg; $("loading").hidden = false; }
  function hideLoading() { $("loading").hidden = true; }
  function firstGuide() { let seen = false; try { seen = !!localStorage.getItem("meshbarber:guide"); } catch (e) {} if (!seen && S.figure) $("guide").hidden = false; }
  async function openFiles(files) {
    let done = null;
    for (const f of files.slice(0, 1)) {
      if (/\.zip$/i.test(f.name)) { try { done = await openZip(f); } catch (e) { hideLoading(); toast((e && e.message) || "That zip could not be opened.", 6000); } continue; }
      if (!/\.glb$/i.test(f.name)) { toast(/\.fbx$/i.test(f.name) ? "MeshBarber opens .glb files. Open the .fbx in Blender (File, Import), then export it as .glb with its bones." : "MeshBarber opens a figure with bones: a .glb from MeshTailor (Export dressed.glb), a zip sent on from another tool, or a Mixamo character saved as .glb.", 6000); continue; }
      try { done = await openFigure(f); } catch (e) { hideLoading(); toast((e && e.message) || "That file could not be opened.", 5000); }
    }
    return done;
  }
  // a zip from another tool: its pipeline.json says which file is the figure; the rest is kept and goes on with it. In a zip
  // without one the figure is the biggest model hair can go on
  async function openZip(file) {
    showLoading("Opening " + file.name + "…"); await new Promise(r => setTimeout(r, 20));
    let ent; try { ent = fflate.unzipSync(new Uint8Array(await file.arrayBuffer())); } catch (e) { throw new Error("This zip can't be opened. Save it again from the tool that made it."); }
    const p = PipelineCore.read(ent); if (!p.ok) throw new Error(p.say); let path = p.figure;
    if (p.manifest && !path) throw new Error("This zip holds cut pieces and no figure yet. Open it in MeshTailor, dress the figure, and send it on from there.");
    if (!path) { const all = Object.keys(ent).filter(n => /\.glb$/i.test(n)).sort((a, b) => ent[b].length - ent[a].length); if (!all.length) throw new Error("There is no .glb figure in this zip."); path = all.find(n => HeadCore.readFigure(ent[n], rules()).ok) || all[0]; }
    const kind = p.manifest && p.manifest.figure && p.manifest.figure.kind, r = await openFigure(new File([ent[path]], path.split("/").pop()), kind, carry(ent, p, path)); // (kind: who wears it, as it was said in MeshTailor)
    if (r.ok && p.say.length) toast(p.say.join(" "), 8000); return r;
  }
  $("openModel").addEventListener("click", () => $("modelInput").click());
  $("emptyOpen").addEventListener("click", () => $("modelInput").click());
  $("modelInput").addEventListener("change", e => { const f = [...e.target.files]; e.target.value = ""; if (f.length) openFiles(f); });
  let dragDepth = 0;
  stage.addEventListener("dragenter", e => { e.preventDefault(); dragDepth++; $("dropzone").hidden = false; });
  stage.addEventListener("dragover", e => e.preventDefault());
  stage.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; $("dropzone").hidden = true; } });
  stage.addEventListener("drop", e => { e.preventDefault(); dragDepth = 0; $("dropzone").hidden = true; const f = [...e.dataTransfer.files]; if (f.length) openFiles(f); });
  $("theme").addEventListener("click", () => {
    const r = document.documentElement, cur = r.getAttribute("data-theme"), next = cur === "dark" ? "light" : cur === "light" ? null : "dark";
    if (next) r.setAttribute("data-theme", next); else r.removeAttribute("data-theme");
    try { localStorage.setItem("meshbarber:theme", next || ""); } catch (e) {}
  });
  try { const t = localStorage.getItem("meshbarber:theme"); if (t) document.documentElement.setAttribute("data-theme", t); } catch (e) {}

  // the test model: Tobb dressed in MeshTailor, as a script so it opens from disk too
  function testScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("The test model could not be loaded.")); document.head.appendChild(s); }); }
  async function loadTestModel() {
    showLoading("Loading the test model (Tobb, about 10 MB)…");
    try {
      if (!(window.MeshBarberTestModel && window.MeshBarberTestModel["tobb_dressed.glb"])) await testScript("test_model/tobb_dressed.js");
      const b = atob(window.MeshBarberTestModel["tobb_dressed.glb"]), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i);
      return await openFigure(new File([u8], "tobb_dressed.glb"), "man"); // Tobb is a man
    } catch (e) { hideLoading(); toast((e && e.message) || "The test model could not be loaded.", 6000); return null; }
  }
  $("emptyTest").addEventListener("click", loadTestModel);
  $("loadTestModel").addEventListener("click", () => { closeMenu(); loadTestModel(); });

  /* ---------- the legend: every key and mouse move ---------- */
  const LEGEND = [["View", [["Right drag", "turn"], ["Middle drag", "slide"], ["Wheel", "zoom"], ["W A S D / arrows", "slide / turn"], ["R", "back to the head"], ["F", "the whole figure"]]]];
  const TOUCH_LEGEND = [["Touch", [["One finger", "turn"], ["Two fingers", "slide"], ["Pinch", "zoom"]]]];
  function setHelp() {
    const touch = matchMedia("(pointer: coarse)").matches, el = $("help");
    el.innerHTML = '<button class="lg-head" id="helpHead" aria-expanded="true">Keys and mouse ▾</button><div class="lg-body">' +
      (touch ? TOUCH_LEGEND : LEGEND).map(([g, rows]) => '<div class="lg-group">' + esc(g) + "</div>" + rows.map(([k, v]) => '<div class="lg-row"><kbd>' + esc(k) + "</kbd><span>" + esc(v) + "</span></div>").join("")).join("") + "</div>";
    let folded = false; try { folded = localStorage.getItem("meshbarber:legend") === "folded"; } catch (e) {}
    const apply = () => { el.classList.toggle("folded", folded); $("helpHead").setAttribute("aria-expanded", String(!folded)); $("helpHead").textContent = "Keys and mouse " + (folded ? "▸" : "▾"); };
    $("helpHead").addEventListener("click", () => { folded = !folded; try { localStorage.setItem("meshbarber:legend", folded ? "folded" : ""); } catch (e) {} apply(); });
    apply();
  }
  setHelp();

  /* ---------- pin notes (pin_notes.js, the same file as MeshTailor's and MeshShears') ---------- */
  const ray = new THREE.Raycaster();
  function hitAt(cx, cy) {
    if (!S.figure || !S.figure.object) return null;
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    const h = ray.intersectObject(S.figure.object, true).find(x => x.object.isMesh && x.object.visible); return h ? { point: h.point, object: h.object, info: { piece: h.object.name || "figure" } } : null;
  }
  pinNotes = window.PinNotes && $("pinNotes") ? PinNotes.create({
    tool: "MeshBarber", panel: $("pinNotes"), stage, canvas, camera,
    pick: (cx, cy) => hitAt(cx, cy),
    objectId: o => o.name || null,
    findObject: nm => { let f = null; if (S.figure && S.figure.object) S.figure.object.traverse(o => { if (!f && o.name === nm) f = o; }); return f; },
    toModel: pt => [pt.x, pt.y, pt.z],
    lookAt: () => S.orbit.target.toArray().map(v => Math.round(v * 1e4) / 1e4),
    snapshot: () => { renderer.render(scene, camera); return canvas; },
    modelName: () => (S.figure ? S.figure.name : "").replace(/\.[^.]+$/, ""),
    onChange: () => {}, render: () => kick(),
  }) : null;

  /* ---------- start ---------- */
  resize(); placeCamera(); applyTheme(); requestAnimationFrame(frame);
  Suite.receive(f => openFiles([f])); // what another tool sent here (Send to)
  window.__meshbarberApi = { openFigure, openFiles: l => openFiles(l), nextFiles, clearAll, setWorn, wornOff, loadTestModel, setStep, pickStyle, pickBeard, exportHair, showCrowdView, playSwing, setOwn, pickLook, rollArea, saveStyleFile, openStyleFile: (text, name) => openStyleFile(new File([text], name || "style.json")), own: () => MK.cleanOwn(S.own), holdSwing: t => { if (S.swingRun) S.swingRun.hold = t; },
    hairBox: () => { hairRoot.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(hairRoot); return b.isEmpty() ? null : { min: b.min.toArray(), max: b.max.toArray() }; }, pinNotes: () => pinNotes, camera, legend: LEGEND, rotateBy, orbit: () => S.orbit, resume, recall, setView,
    screenOf: v => { const p = v.clone().project(camera), r = canvas.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; } };
})();
