"""Copies the files MeshBarber shares with its sister tools from their home repos, then writes test/shared_pins.txt (a
SHA-256 for each). A shared file is changed only in its home repo, synced here, and re-pinned in all three tools in the
same piece of work (AGENTS.md).   python3 -I tools/sync_shared.py <folder holding MeshTailor and Meshshears clones>"""
import hashlib, os, shutil, sys
SHARED = {  # file: home repo
    "style.css": "MeshTailor", "pin_notes.js": "MeshTailor", "coi-serviceworker.js": "MeshTailor", "skeleton_rules.json": "MeshTailor", "SKELETON.md": "MeshTailor",
    "vendor/three.min.js": "MeshTailor", "vendor/GLTFLoader.js": "MeshTailor", "labels.js": "MeshTailor", "spring_core.js": "MeshTailor", "suite.js": "MeshTailor", "suite.css": "MeshTailor", "test/bar_page_checks.js": "MeshTailor", "handoff_core.js": "MeshTailor",
}
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else None
lines = []
for f, home in SHARED.items():
    if src:
        cands = [os.path.join(src, d, f) for d in os.listdir(src) if d.lower() == home.lower()]
        if cands and os.path.exists(cands[0]): shutil.copyfile(cands[0], os.path.join(here, f))
    lines.append("%s  %s  %s" % (hashlib.sha256(open(os.path.join(here, f), "rb").read()).hexdigest(), f, home))
open(os.path.join(here, "test", "shared_pins.txt"), "w").write("# sha256  file  home repo (tools/sync_shared.py writes this)\n" + "\n".join(lines) + "\n")
print(len(lines), "shared files pinned")
