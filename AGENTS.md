# Notes for AI coding helpers

You are working in MeshBarber, a browser tool (three.js r128, no build step) that grows hair and beards on a figure's
head. It is built in stages; the plan is in `docs/plan.md`.

## Rules

- Read **[SKELETON.md](SKELETON.md)** for anything about bones. Read all eight weights.
- **Never re-skin, never move a rest or bind matrix, never reorder points.** The body file is read from its own bytes
  (`glb_core.js`), because three.js r128 keeps only four weights and rescales them.
- The hair's frame is x front, y left, z up, metres (`head_core.js`): up is the file's up, the front is read from the
  head. Gravity is the figure's down; never a fixed world axis.
- Every fix is a rule of the hair maker with its own check, never a setting for one character.
- Every feature has a check, proven by breaking it: a check file lists its breaks in `BREAKS`, the feature reads
  `MESHBARBER_BREAK` (cores) or the page check copies the page with one edit (`test/page_checks.js`). `node test/prove.js`
  must say "all checks pass and every break is caught".
- New controls never change an existing one (keys, mouse, touch). The view controls are MeshTailor's.
- Shared files (`test/shared_pins.txt`) are changed only in their home repo, synced with `tools/sync_shared.py`, and
  re-pinned in every tool in the same piece of work.
- `skeleton_names.js`, `head/landmarks.js` and `test_model/` are generated (`tools/`); don't edit them by hand.
- Messages to the user name the repair, in plain words, never a rigging panel.

## Pin notes

A user may hand you a zip from **Hand off to agent**: `notes_for_agent.md` lists numbered pins, each with the note, the
mesh it is on and where (in the model's own units), and `view.png` shows them. Fix each pin's note at that spot.
