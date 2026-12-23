# MeshBarber v1 build plan

4 Dec 2026. MeshBarber is the fourth tool in the set (MeshShears cuts, MeshTailor dresses, MeshGrip puts things in
hands). It grows hair and beards on a figure's head, tied to the head so they follow it, and writes them into the
figure's file for a game engine.

## 1. Summary for the owner

**Where it comes from.** The hair maker already exists, but only offline: it made the approved hair for the game's
cast (four styles, every fix built into the maker as a rule, each with a check, 80 of 80 heads passing). MeshBarber
rebuilds that maker to run in the browser, the way the other three tools run, and puts a page round it.

**What v1 does.** You open a dressed figure from MeshTailor. MeshBarber finds the head and its scalp. You pick a
style and a hairline; the hair grows as solid, painted clumps (locks, buns, braids, tails), shaped to that head, with
beards and moustaches. You can change length, volume, parting and colour, and re-roll one area. Export writes the hair
into the figure's file on the head bone (with a few small bones for tails and braids to swing), and nothing already in
the file is changed.

**What it is not.** Not strand hair, and not hair cards with a picture of strands: solid clumps read at a distance,
suit a painted look and need no picture per style. Not every skeleton yet: v1 works on MakeHuman bodies on the game
skeleton (what MeshTailor makes); other skeletons come after v1, as in MeshGrip.

**Your part.** You judge a sheet at the end of each stage. Nothing goes live without your word.

## 2. The stages

| Stage | Makes | You judge |
|---|---|---|
| 1. Open a figure, find the head (done) | The page; reads the figure from its own bytes; finds MakeHuman's head and the game skeleton's head bone; lights the scalp for the four hairline steps (Full, High, Receded, Horseshoe) and the head's named points; refuses what it cannot use, with the repair | Nothing to look at yet beyond the lit scalp |
| 2. Hair on the head (done, 4 Dec) | The offline maker in the browser: the scalp layer, locks, buns, braids, tails; four built-in styles from the approved cast work under plain names (Long and loose with a side braid; Two buns and braids; Top knot and tail; Thinning with long locks); plain colour. Compared side by side with the approved offline hair on the same head; the same checks (scalp covered from every side, hair outside the skin, the triangle budget of 12,000) | One sheet: each style in the browser beside its approved offline version |
| 3. Beards (done, 16 Dec) | The approved beard and moustache (grid layer, lying face cards, lip band, the moustache joined in the middle); 6,000 triangles | A sheet of beards |
| Library (owner's go, 16 Dec 2026) | The hair plan's Stone Age set beyond the four cast styles, in `hair/library.js`: rough crop, shoulder length pushed back, tail at the nape, long back braid (men); two braids, low knot, many small braids (women); locks (men and women, the one shared style); short mop (boys). New parts: the fringe, top combed into braids, locks rooted behind the ears, the back braid, thin four-sided braids with fitted ties, rope locks | Sheets `meshbarber_library_batch1`, `_batch2` |
| 4. Every head (done, 17 Dec) | The maker's fitting rules (measure and adjust per head, the same seed each try) and the 20-head sweep: the cast, the band, a small girl, an elder, a two-year-old, the widest and narrowest skulls, the biggest ears and head. Done as 20 heads of known sex and age from MeshTailor's body maker (each wears only its own styles; `test/sweep_checks.js`, `tools/make_sweep_heads.js`); ears grow with the head in MakeHuman's shapes, so the biggest head stands in for the biggest ears | Sheet of the sweep with its table (`meshbarber_sweep`) |
| 5. Export (done, 17 Dec) | The hair into the figure's file on the head bone, up to 16 small bones of its own for tails, braids and beards; the body's 121 bones untouched; a hair-only file too. Blender round trip checked. Done as `hair/rig.js` (one rule for every style, laid out as the approved stage-3 movement rig of 27 Nov: hair_root on the head; the back's left and right halves sharing its middle, the front locks left and right, a beard one chain of 3, each braid or tail a chain from its tie (a tail 4); loose locks free below the mouth in front of the ears and 1.5 cm under the ears behind; a 5 cm ease off the head; at most 16 bones; each card or tube follows the strand it was made from; 18 Dec: moved onto the shared skeleton's 18 fixed hair slots, hair_root + back_l/_r 4 + side_l/_r 3 + beard 3, and the swing hand-off v2 in the file and beside it; 20 Dec: a body that carries the slots gets its hair on its own slot bones) and `hair/export.js` (the hair skinned on a skin of its own whose joints are the body's, then the hair bones; the figure's file kept byte for byte). Checked by `test/export_checks.js` with `test/blender_check.py` (Blender 5.3 as the bpy module); sheet `meshbarber_export` | A figure opened in Blender |
| 6. Swing (done, 17 Dec) | The approved spring movement (gravity toward the figure's down) as a preview in the page, with the chains: long hair at the back, braids, the tail, the beard. Done as `hair/spring.js` (the approved core `tools/hair_spring.h` line for line, held to its C++ numbers; approved settings per chain; the approved game colliders; the approved 9 s range of motion) and the page's Swing card. Checked by `test/swing_checks.js` and the page checks; sheet `meshbarber_swing` | A short reel |
| 7. Your own styles (done 20 Dec: length, volume, colour, re-roll one area, style file 18 Dec; parting 20 Dec) | Length, volume, parting, colour, re-roll one area; save and open a style file (a short recipe). Done as `adjust` in `hair/maker.js` (small changes to the recipe; the built-in never changed), area re-rolls reaching the long locks in `hair/paths.js` (every other lock kept exactly), volume as the top's and locks' height off the head; page card "Your own style"; checked by `test/own_checks.js` and the page checks | Trying it |
| 7b. Crowd version (added 20 Dec, the owner's home band plan) | The hair plan's level 0: solid, at most 3,000 triangles (800 beard), same bones and weights, for the game's home band and crowds. Done as `hair/crowd.js` + `hair/decimate.js`, export `hairFile(..., crowd)`, page Crowd version + view; `test/crowd_checks.js` | Crowd beside cast |
| 7c. Falling hair (done 21 Dec, the owner's ask for better hair) | Every lock grown along the head and dropped by its own weight, over the hair under it, for all 13 styles and 3 beards, on the same bones, budgets, export, swing and crowd version. Done as `hair/flow.js` + `hair/hair_shade.js`; the page starts with it, and the first version stays as a choice; `test/flow_checks.js`, `flow_own_checks.js`, `flow_sweep_checks.js`, `flow_export_checks.js`, `flow_swing_checks.js` | Every style beside the first version (sheet `meshbarber_new_look`: approved, all of them, 21 Dec) |
| 8. Release (live since 21 Dec 2026, on the owner's word) | The failure sweep, README and pictures, links with the other three tools; the page goes live on your word | The page |

Passing a figure between the tools (Send to, the `pipeline.json` zip, hair taken off again): built 22 Dec 2026, README "What it does".

After v1 (Mixamo built 21 Dec 2026, README "What it does"), in order: Mixamo, AccuRIG and VRM skeletons (as MeshGrip); headwear (bands, cords, head cloths) from the hair
plan's stage 5; hair labels ("Hair", "Beard") in the shared label list, so a cut Meshy hair piece can be swapped for
generated hair.

## 3. Rules carried over from the hair work

- Every fix is a rule of the maker with its own check, never a setting for one character. A new style reuses the
  settings of the nearest approved one.
- The same recipe and seed always give the same hair.
- Gravity is the figure's down, read from the file, never a fixed axis.
- The body's points, weights, bones and pictures are copied through, never rewritten.
- The public tool holds our own code only: no third-party hair, no game names in the code (the built-in styles have
  plain names).
- Every check is proven by breaking its feature on purpose (`MESHBARBER_BREAK=<name>`); `node test/prove.js` must say
  "all checks pass and every break is caught".

## 4. What stage 2 found

- The browser maker makes the approved hair: two styles bit for bit, Top knot and tail but for rounding noise in
  normals that are 0, Thinning with long locks but for one beard card's root (0.3 mm), from a tie on the face's middle
  line. Each style takes 0.5 to 2 s in the browser (the offline maker about 10 s).
- The four approved styles never needed two of the fit rules (the back fan, the moustache's middle) on their own
  heads, so the checks also make Thinning with long locks on heads H04 and H12, where the offline maker used them.
- On Tobb's head, the styles made for other heads fit within the budget by the same rules (Thinning with long locks
  takes 8 s there: four rebuilds to come under 12,000 triangles).

- The owner's notes on the stage 2 sheet (4 Dec): the braid should lie on top of the loose hair all the way down (done: the
  locks part round it, no added triangles); styles are for men or women, and women and children never get beards
  (done: the figure is said to be a man, woman, boy or girl, and only their styles are offered). The side braid
  ends in the two-bun braids' pointed tip, the loose hair parted round the tip too (done, 4 Dec).

## 5. What stage 1 found

- Tobb's head, read from his MeshTailor file, is the offline maker's test head H01 point for point (within 0.001 mm),
  so the offline maker's numbers carry over to the browser without change.
- The front is read from the head (nape to brow), so a figure exported facing +X (MeshTailor's switch) works the same.
- Up is the file's up (glTF's +y), not the head's tilt, so hair hangs down whatever way the head leans.
