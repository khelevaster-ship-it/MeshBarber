# Notes for AI coding helpers

You are working in MeshBarber, a browser tool (three.js r128, no build step) that grows hair and beards on a figure's
head. It is built in stages; the plan is in `docs/plan.md`.

## Rules

- Read **[SKELETON.md](SKELETON.md)** for anything about bones. Read all eight weights.
- **Never re-skin, never move a rest or bind matrix, never reorder points.** The body file is read from its own bytes
  (`glb_core.js`), because three.js r128 keeps only four weights and rescales them.
- The hair's frame is x front, y left, z up, metres (`head_core.js`): up is the file's up, the front is read from the
  head. Gravity is the figure's down; never a fixed world axis.
- MakeHuman's points are the first 13,380 of the body's mesh; a figure from MeshTailor has more after them (finer thumbs)
  and a second mesh on the same points (the skin under the clothes). Never ask for a mesh of exactly 13,380.
- Two kinds of body: MakeHuman's points on the game skeleton (the hair grows on the head itself), and any shape on
  Mixamo's bones (`head/any_head.js`: it grows on a pattern head laid over the real one). A bone is asked for by the
  game's name and written by the file's own (`skel.roles`). The hair's origin is the head's middle line, not the file's.
- Never commit a Mixamo or Ready Player Me character: they may be used but not passed on. Tests make their own
  (`test/mixamo_fixture.js`).
- Two ways of making hair (`LOOKS` in `hair/maker.js`, picked by `own.look`): falling hair (`hair/flow.js`, what the page
  starts with, approved by the owner 21 Dec 2026) and the first version (`hair/cards.js`). `make` with no look is the first
  version, so old recipes, style files and pinned fingerprints hold. Falling hair's approved look is pinned in
  `test/data/hair/approved_falling.json`: re-pin (`MESHBARBER_PIN=1 node test/flow_checks.js`) only after looking at every
  style drawn beside the approved one, and show the owner any difference that can be seen.
- Falling hair: a lock is cut before an ear, never pushed through it; hair stays above the brows; nothing hangs sideways or
  flies off the body; braids lie on top of the loose hair. New detail comes out of the triangle budget, which thins evenly.
- Every fix is a rule of the hair maker with its own check, never a setting for one character.
- Every feature has a check, proven by breaking it: a check file lists its breaks in `BREAKS`, the feature reads
  `MESHBARBER_BREAK` (cores) or the page check copies the page with one edit (`test/page_checks.js`). `node test/prove.js`
  must say "all checks pass and every break is caught".
- New controls never change an existing one (keys, mouse, touch). The view controls are MeshTailor's.
- A figure in a zip carries other tools' work (`pipeline.json`, `pipeline_core.js`): MeshBarber writes only its own part
  (`hair`), its step and the figure, and sends every other part and file on untouched, known or not. The export may only add
  to the figure's file, all in one stretch at its end, and any old entry it changes must be put back by `hairOff`
  (`hair/export.js`, `test/hair_off_checks.js`).
- Shared files (`test/shared_pins.txt`) are changed only in their home repo, synced with `tools/sync_shared.py`, and
  re-pinned in every tool in the same piece of work.
- `skeleton_names.js`, `head/landmarks.js`, `head/head_template.js` and `test_model/` are generated (`tools/`); don't edit them by hand.
- Messages to the user name the repair, in plain words, never a rigging panel.

## Pin notes

A user may hand you a zip from **Hand off to agent**: `notes_for_agent.md` lists numbered pins, each with the note, the
mesh it is on and where (in the model's own units), and `view.png` shows them. Fix each pin's note at that spot.
