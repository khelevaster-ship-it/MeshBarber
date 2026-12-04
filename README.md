<p align="center"><img src="docs/img/stage1_scalp.png" width="800" alt="MeshBarber with Tobb, a figure dressed in MeshTailor, opened. The scalp is lit in blue for the Full hairline, with the brow, crown, chin and ears marked, and the card says: the game skeleton, and MakeHuman's head, 22.3 cm chin to crown."></p>

<p align="center">A browser tool that grows hair and beards on a 3D character's head, tied to the head so they follow it.<br>The fourth tool after <a href="https://github.com/khelevaster-ship-it/Meshshears">MeshShears</a> (cut), <a href="https://github.com/khelevaster-ship-it/MeshTailor">MeshTailor</a> (dress) and <a href="https://github.com/khelevaster-ship-it/MeshGrip">MeshGrip</a> (hold).</p>

<p align="center"><img src="https://img.shields.io/badge/version-0.1%20stage%201-39c5cf" alt="Version 0.1, stage 1"> <img src="https://img.shields.io/badge/checks-proven%20by%20breaking-39c5cf" alt="Every check proven by breaking its feature"> <img src="https://img.shields.io/badge/runs%20in-your%20browser-8b949e" alt="Runs in your browser"> <img src="https://img.shields.io/badge/uploads-none-8b949e" alt="Your model is never uploaded"> <img src="https://img.shields.io/badge/licence-MIT-8b949e" alt="MIT licence"></p>

> [!NOTE]
> **Being built, and AI-made.** Claude (Anthropic) writes the code and the checks, with the developer directing and
> judging the results by eye. This is stage 1 of 8 (plan: [docs/plan.md](docs/plan.md)): the page opens a figure and
> finds its head and scalp. The hair itself comes in stage 2: the hair maker already made our game's approved hair
> offline, and is being rebuilt to run in the browser.

## Start

Grab a copy (the green **Code** button, then **Download ZIP**), unzip it and double-click `index.html`. It works
offline, and your model is never uploaded anywhere.

Drop a **dressed.glb** from MeshTailor on the page, or press **Load the test model** to open Tobb, a character from
our game, dressed in MeshTailor.

## What it does

Now (stage 1):

- Reads the figure's own bytes, with all **eight** bone weights a point. The file is only read; nothing in it is changed.
- Finds **MakeHuman's head** (a body of 13,380 points: a MakeHuman or MPFB body, or MeshTailor's **New body**) on the
  **game skeleton**, and checks the scalp follows the head bone. The hair is tied to named points of that body: the
  brow, crown, nape, chin, front hairline and ears, and the scalp for each hairline step.
- Lights up the scalp for the hairline you pick: **Full**, **High**, **Receded** or **Horseshoe** (bald on top).
- Reads the front from the head itself and up from the file, so a figure turned any way, or in centimetres, works.
- Refuses what it cannot put hair on, and the message is the repair: another skeleton family (Mixamo, Rigify, VRM…),
  a body not on MakeHuman's points, the body left out of the export, a scalp that does not follow the head bone, a
  head bone scaled unevenly, no bones, a packed (Draco) file.

Coming, in order: the hair (2), beards (3), every head shape (4), the export for game engines (5), swinging hair (6),
your own styles (7), the release (8).

## Proof

Every feature has automatic checks, and each check is proven by breaking its feature on purpose
(`MESHBARBER_BREAK=<name>`) and watching that check fail. `node test/prove.js` runs them all and every break.

| Checks | Run | Result |
|---|---|---|
| The head, its frame and units, the hairline steps, and every refusal | `node test/head_checks.js` | 23 pass; 3 breaks each fail |
| The page: the card, the lit scalp, the head's points, refusals, view controls, pin notes, kept in the browser, a phone | `node test/page_checks.js` (Playwright) | 20 pass; 10 breaks each fail |
| The files shared with MeshTailor, byte for byte | `node test/shared_checks.js` | 1 pass; 1 break fails |
| The hair maker's random numbers: the same seed gives the same numbers as the offline maker, draw for draw | `node test/rng_checks.js` | 12 pass; 3 breaks each fail |

One check worth naming: Tobb's head, read from his file, is point for point the test head the offline hair maker was
built on (within a thousandth of a millimetre), so the offline maker's numbers carry over unchanged.

## Files

| File | What |
|---|---|
| `index.html`, `app.js` | The page |
| `head_core.js` | Reading the figure and finding the head (runs in the page and in the checks) |
| `head/head_landmarks.json` | The head's named points and scalp regions on MakeHuman's 13,380 points (`head/landmarks.js` is made from it) |
| `glb_core.js` | Reading a .glb from its own bytes |
| `style.css`, `pin_notes.js`, `SKELETON.md`, `skeleton_rules.json`, `labels.js` | Shared with MeshTailor, MeshShears and MeshGrip, byte for byte |
| `docs/plan.md` | The plan, stage by stage |

Third-party material and licences: [THIRD_PARTY.md](THIRD_PARTY.md). Code: MIT ([LICENSE](LICENSE)).
