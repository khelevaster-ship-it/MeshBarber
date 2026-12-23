<p align="center"><img src="docs/img/page.jpg" width="800" alt="MeshBarber with Tobb, a character from our game, wearing Top knot and tail; the cards on the right pick the hairline, who the figure is and the style."></p>

<p align="center">A browser tool that grows hair and beards on a 3D character's head, tied to the head so they follow it.<br>The fourth tool after <a href="https://github.com/khelevaster-ship-it/Meshshears">MeshShears</a> (cut), <a href="https://github.com/khelevaster-ship-it/MeshTailor">MeshTailor</a> (dress) and <a href="https://github.com/khelevaster-ship-it/MeshGrip">MeshGrip</a> (hold).</p>

<p align="center"><img src="https://img.shields.io/badge/version-1.0-39c5cf" alt="Version 1.0"> <img src="https://img.shields.io/badge/checks-proven%20by%20breaking-39c5cf" alt="Every check proven by breaking its feature"> <img src="https://img.shields.io/badge/runs%20in-your%20browser-8b949e" alt="Runs in your browser"> <img src="https://img.shields.io/badge/uploads-none-8b949e" alt="Your model is never uploaded"> <img src="https://img.shields.io/badge/licence-MIT-8b949e" alt="MIT licence"></p>

> [!NOTE]
> **AI-made.** Claude (Anthropic) writes the code and the checks, with the developer directing and judging the
> results by eye. It started as the offline hair maker of our game; the hair it starts with now, **Falling hair**, was
> made for this page (21 Dec 2026), and the first hair is one click away. How it was built: [docs/plan.md](docs/plan.md).

## Start

Grab a copy (the green **Code** button, then **Download ZIP**), unzip it and double-click `index.html`. It works
offline, and your model is never uploaded anywhere.

Drop a **dressed.glb** from MeshTailor on the page, or press **Load the test model** to open Tobb, a character from
our game, dressed in MeshTailor. A **Mixamo character** works too, saved as a .glb with its skin (Mixamo hands out
.fbx: open it in Blender and export it as glTF Binary).

## What it does

<p align="center"><img src="docs/img/styles.jpg" width="800" alt="Six of the men's styles on the same head: rough crop, shoulder length pushed back, tail at the nape, long back braid, locks, and thinning with long locks and a beard."></p>

- Reads the figure's own bytes, with all **eight** bone weights a point. The file is only read; nothing in it is changed.
- Finds **MakeHuman's head** (a body of 13,380 points: a MakeHuman or MPFB body, or MeshTailor's **New body**) on the
  **game skeleton**, and checks the scalp follows the head bone. The hair is tied to named points of that body: the
  brow, crown, nape, chin, front hairline and ears, and the scalp for each hairline step.
  A body MeshTailor saved has a few hundred points more after those (finer skin at the thumbs) and its covered skin in a
  mesh of its own; the head is read from the first 13,380 points of the mesh that draws the scalp.
- Takes **Mixamo characters** of any shape (bones named by Mixamo, with or without `mixamorig`). It finds the head's
  skin among the character's pieces, lays a pattern head over it (the mean of eight grown heads) and shrinks that onto
  the real surface; the hair grows on the pattern and is kept clear of the real skin. Hair and hats the character
  already wears are listed with a tick each and taken off the export unless you keep them; an old beard goes only when
  you give a new one; glasses stay. Where the character was made with no skin
  under its old hair, the head is closed with skin of its own colour. A head far from human (a crate, an animal) is refused, an unusual one is warned of.
- Lights up the scalp for the hairline you pick: **Full**, **High**, **Receded** or **Horseshoe** (bald on top).
- Reads the front from the head itself and up from the file, so a figure turned any way, or in centimetres, works.
- Grows hair on the figure's own head, in **13 styles**: for men **Top knot and tail** (boys too),
  **Thinning with long locks**, **Rough crop**, **Shoulder length, pushed back**, **Tail at the nape** and **Long back
  braid**; for women **Long and loose with a side braid** and **Two buns and braids** (girls too), **Two braids**,
  **Low knot** and **Many small braids**; **Locks** for men and women; **Short mop** for boys; and three beards for men, within 12,000 triangles
  of hair and 6,000 of beard.
- **Falling hair**, what the page starts with: every lock grows out of the scalp, lies along the head the way it is
  combed and then falls by its own weight, over the hair under it, behind or in front of the ear and onto the
  shoulders. No lock goes through an ear, hangs sideways, covers an eye or enters the body, bare spots are found and
  filled with more locks, and the light runs across the strands as it does on real hair. The detail is thinned evenly
  until the hair fits the budget. **First version**, the hair this tool made at first (solid pieces and flat strand
  cards), stays as a choice beside it. A style file or a recipe that names neither was made before there were two, and
  opens as the first version.
- Keeps styles to the people they are for: you say who the figure is (a man, a woman, a boy or a girl; it is never
  guessed), and the card offers only their styles. Men and boys never get women's styles, nor women and girls men's,
  and only men get beards. The maker itself refuses a style that is not for the figure.
- Lays a braid on top of the loose hair all the way down: the locks it would lie among part round it, on past its tie
  and its pointed tip. Every braid ends in the same pointed tip below its tie.
- Refuses what it cannot put hair on, and the message is the repair: another skeleton family (Rigify, VRM…), a
  Mixamo skeleton with bones missing, a body on the game skeleton that is not on MakeHuman's points, the body left out of the export, a scalp that does not follow the head bone, a
  head bone scaled unevenly, no bones, a packed (Draco) file.

- Exports for game engines: **Figure with hair** writes the figure's own file with the hair added, skinned to the
  head bone, and nothing already in the file changed; **Hair only** writes the hair alone on a bone named `head`, for
  adding to the figure in an engine by bone name. Where hair hangs free it gets small bones of its own in the shared
  skeleton's fixed hair slots (agreed with MeshTailor, 18 Dec): a `hair_root` bone on the head, and under it
  `hair_back_l` and `hair_back_r` (the back's halves, sharing the locks down the middle, 4 bones each), `hair_side_l`
  and `hair_side_r` (the side locks, or a braid on that side, 3 each) and `hair_beard` (3); a single tail or braid
  down the back takes `hair_back_l`. Bones `_01`, `_02`… down each chain, 18 in all at most, as the approved hair
  movement's rig was laid out (27 Nov). A body that already carries those slots (MeshTailor's bodies since 19 Dec:
  bare bones resting at the head, in every skin's joints with no weight) gets its hair on those very bones: the slots
  the hair uses move to their places and their bind rows follow in every skin, the spare ones stay at the head, and no
  second set is added. Loose locks hang free below the mouth in front of the ears and below 1.5 cm
  under the ears behind them, a beard below the chin; each eases off the head over 5 cm. Every card and tube follows
  the strand it was made from. Each export also carries the suite's swing hand-off (version 2, the same as
  MeshTailor's): each chain's bones, approved spring, joint sizes and rest places, and the capsules round the body,
  in the file's extras and beside it as `<file>.swing.json`, checked by the suite's shared `handoff_core.js`. Checked in Blender: it opens as one skeleton, the hair
  sits where it was made, turns with the head, swings with its own bones, and survives Blender's own export.
- **Swing** plays the approved hair movement (27 Nov) on the hair's own bones: the head turns, nods and looks up, the
  body bends, then a sudden turn and hold. The spring is the suite's shared `spring_core.js` (home MeshTailor), the
  approved core (`tools/hair_spring.h`) line for line, with the approved settings for the back fall, side locks,
  braids, tails and beards, colliders on the head, neck, back, chest and shoulders, a fixed step whatever the frame
  rate, and down always the figure's own. Hair test cases for the shared spring are in
  `test/data/hair_spring_cases.json` (`tools/make_spring_cases.js`).

- **Crowd version** (the hair plan's level 0, for villagers seen from a few metres): the same hair with nothing cut
  out (cut-out strand cards shimmer under a painted look): the solid clumps, and the strand cards made solid ribbons in
  the strand picture's average shade, thinned to at most 3,000 triangles of hair and 800 of beard (the clumps keep up
  to 60% of that). Thinning never takes the surface more than 4 mm off the full hair (so a curved card never
  straightens into a flat panel); where that leaves too many triangles, whole cards go, evenly spread. The same hair
  bones and the same weights (every kept point is one of the hair's own), the top's edge laid along the hairline (a fringe
  that hangs past it keeps its length). **Crowd version** in the Export card saves it (with its swing hand-off); **Show the crowd
  version** shows it on the figure.

- **Send to** hands the figure with its hair to the next tool's page, in a tab of its own, with nothing uploaded; opened
  from disk it saves the zip to drop there (**Export for the next tool** in the File menu saves the same zip). MeshBarber
  opens such a zip too, dropped or sent: its `pipeline.json` says which file is the figure, who wears it and which steps
  it has been through, and everything else in it, parts and files MeshBarber does not know included, goes on as it came.
  A zip without a `pipeline.json` opens the biggest model hair can go on. The hair's own part of `pipeline.json` holds how it
  was made (a style file), its triangles, bones and swing settings.
- **Hair comes off again**: a figure that comes back with MeshBarber's hair on it, on its own or in a zip, gets that hair
  taken off first, down to the file it was before with whatever another tool has added since, and the same hair is grown
  again so it can be changed. The file says how in its extras; older files are known by the hair's names.

- **Your own style**: change any style's length (10 cm shorter to 15 cm longer), volume (70 to 140%) and colour
  (eight natural shades or any colour), part it (down the middle, or on the wearer's left or right: the top's hair
  combs away from a clean line running back from the forehead, and the soft V at the hairline moves to it), and draw new locks in one area (fringe, crown, either side, back, nape) while
  the rest stays exactly as it was. Save the changes as a small style file and open it again on any figure it suits;
  a file that breaks the rules (a woman's style for a man, a beard on a woman or a child) is refused.

Coming next: AccuRIG and VRM skeletons, then headwear.

## Proof

Every feature has automatic checks, and each check is proven by breaking its feature on purpose
(`MESHBARBER_BREAK=<name>`) and watching that check fail. `node test/prove.js` runs them all and every break.

| Checks | Run | Result |
|---|---|---|
| The head, its frame and units, the hairline steps, and every refusal | `node test/head_checks.js` | 27 pass; 5 breaks each fail |
| The page: the card, the lit scalp, the head's points, the hair styles and who they are for, the beard row (men only), refusals, view controls, pin notes, the two ways of making hair, kept in the browser, a phone, the export buttons, the Swing card | `node test/page_checks.js` (Playwright) | 50 pass; 32 breaks each fail |
| Falling hair, every style and beard: the scalp covered from every side, nothing through an ear, nothing in the body, no lock held out sideways or lifting against gravity, eyes and lips clear, braids on top of the loose hair with their tips hanging, no kinks, both sides alike in weight, budgets, the crowd version, the same twice, and the look the owner approved by its fingerprint | `node test/flow_checks.js` | 22 pass; 15 breaks each fail |
| Falling hair, your own style: length true to its centimetres, volume, colour, parting, new locks in one area with the rest kept, a long crop still off the eyes | `node test/flow_own_checks.js` | 14 pass; 12 breaks each fail |
| Falling hair on every head: 134 builds on the 20 heads below, each head only its own styles and every man each beard: budgets, time, bones, cover, ears, body | `node test/flow_sweep_checks.js` | 11 pass; 3 breaks each fail |
| Falling hair's bones, files and swing: the export and swing checks below, run on it | `node test/flow_export_checks.js`, `node test/flow_swing_checks.js` | 50 and 9 pass; 10 breaks each fail |
| The swing on women and girls: every style of theirs that hangs, on five women's and girls' bodies | `node test/flow_women_swing_checks.js` | 5 pass; 3 breaks each fail |
| Every head (stage 4), first version: every style on 20 heads of known sex and age (the cast, men, women, boys and girls of 10 and 15, elders, a two-year-old, the widest and narrowest heads), each wearing only its own styles and every man each beard: budget, time, the top covered, the neck filled, nothing through an ear or hanging sideways | `node test/sweep_checks.js` | 7 pass; 3 breaks each fail |
| The export (stage 5): the hair bones on every style (at most 16, hair_root first, at most four chains of loose locks, a beard one chain, the cast as approved for movement, braids and tails from their tie, none for short hair), weights (on the head above the hang lines, blended, whole pieces on their own strand's chain, the back's halves sharing its middle), the figure's file untouched, the hair-only file, the hair at rest exactly where it was made; then Blender (the `bpy` module or Blender itself): one skeleton, the hair at rest, the head turned, each chain swung, Blender's own export | `node test/export_checks.js` | 50 pass; 25 breaks each fail |
| Your own style: length, volume, colour, parting, new locks in one area, the style file | `node test/own_checks.js` | 18 pass; 12 breaks each fail |
| The crowd version: budget, same bones and weights, outline, hairline, shade, no flat panels, no pinched strands, the file | `node test/crowd_checks.js` | 15 pass; 14 breaks each fail |
| The swing (stage 6): the approved C++ core's own numbers (`tools/make_spring_ref.sh`, gcc and clang agree), the approved settings per chain, the made shape kept at rest, the hair swings, never deep in the body, settles, the same at 30 or 144 frames a second, the same at home, the antipode and near a pole, the same every time | `node test/swing_checks.js` | 11 pass; 6 breaks each fail |
| Mixamo characters: a test character made by code (its own hair and hat on or off, metres or centimetres, off the middle, facing back, lying down): the head found where it truly is, what is worn told from skin, glasses and teeth, the hair clear of the real skin, the swing on Mixamo's bones, the export (a hollow head closed, any resting size or angle), and the refusals | `node test/mixamo_checks.js` | 20 pass; 18 breaks each fail |
| Mixamo characters on the page: what is worn listed, ticked and left out of the export, the swing drawn on the head, an .fbx answered with what to do | `node test/mixamo_page_checks.js` (Playwright) | 10 pass; 7 breaks each fail |
| A figure on its way through the tools: a zip opened, everything in it kept and sent on, also after Continue, the figure that comes back, Send to and what is sent here, Clear | `node test/pipeline_page_checks.js` (Playwright) | 21 pass; 20 breaks each fail |
| The hair taken off again: the file as it was, byte for byte, with a prop and a grip added since, older files | `node test/hair_off_checks.js` | 10 pass; 5 breaks each fail |
| The suite's five-step bar at the top | `node test/bar_page_checks.js` (Playwright) | 15 pass; 7 breaks each fail |
| The files shared with MeshTailor, byte for byte | `node test/shared_checks.js` | 1 pass; 1 break fails |
| The hair maker's random numbers: the same seed gives the same numbers as the offline maker, draw for draw | `node test/rng_checks.js` | 12 pass; 3 breaks each fail |
| The hair: the four styles are the approved offline hair; the fit steps, pieces, budget and time; two more heads for fit rules the four never needed; the library's nine Stone Age styles (pieces, budget, time, same twice, and each new part: fringe, combed into braids, pushed back, back braid, small braids, rope locks); who each style is for (one sex only, but locks, for men and women); ears and gravity over every style (no hair through an ear, braid tips hang); braids joined to the hair (the top runs into each braid, wider at the join); three beards, grown naturally (curved neckline, no chin lump, uneven ends, soft edge wisps) | `node test/hair_checks.js` | 93 pass; 73 breaks each fail |

About the first version: rules added after its approval (the braid on top; the side braid's pointed tip) are held off when a style is compared with its approved version, and
each has its own check. How close is "the same"? Each style is checked by the fingerprint the approved hair is recorded by (every mesh's
points, normals, colours, uv and triangles, hashed). Two styles match bit for bit. Top knot and tail matches once
normals that are 0 but for rounding (around 1e-10) are counted as 0. Thinning with long locks matches in every mesh
but the beard cards, where one card's root sits on the face's middle line between two equally near skin points and
the browser's search picks the other one: that card's root is 0.3 mm away, and one moustache card faces the other way.
The checks hold the beard cards to 1 mm. The strand picture differs from the offline one in 3 grey values of a
million, by one level.

One check worth naming: Tobb's head, read from his file, is point for point the test head the offline hair maker was
built on (within a thousandth of a millimetre), so the offline maker's numbers carry over unchanged.

## Files

| File | What |
|---|---|
| `index.html`, `app.js` | The page |
| `head_core.js` | Reading the figure and finding the head (runs in the page and in the checks) |
| `head/head_landmarks.json` | The head's named points and scalp regions on MakeHuman's 13,380 points (`head/landmarks.js` is made from it) |
| `head/any_head.js` | Finding the head on any body: the skin, what is worn, the pattern head laid over it (`head/head_template.js`, made by `tools/make_head_template.js`) |
| `glb_core.js` | Reading a .glb from its own bytes (shared; its home is MeshGrip) |
| `pipeline_core.js` | The zip that carries a figure from tool to tool (shared; its home is MeshPoses) |
| `hair/` | The hair maker: `maker.js` is its doorway; `rng.js` numpy's random numbers; `head.js` the head; `paths.js` where the hair goes; `flow.js` falling hair, head and beard (`hair_shade.js` its light); `cards.js` the first version's pieces and fitting; `beard.js` its beard; `glb_out.js` the hair as a .glb and its fingerprint; `styles.js` and `body_data.js` its data (made by `tools/make_hair_data.py`) |
| `style.css`, `suite.css`, `suite.js`, `pin_notes.js`, `SKELETON.md`, `skeleton_rules.json`, `labels.js` | Shared with MeshTailor, MeshShears and MeshGrip, byte for byte |
| `docs/plan.md` | The plan, stage by stage |

Third-party material and licences: [THIRD_PARTY.md](THIRD_PARTY.md). Code: MIT ([LICENSE](LICENSE)).
