"""Writes skeleton_names.js from skeleton_rules.json: the 121 bones' names, parents and kinds, as a script the page can
load when opened from disk (a page from disk cannot read a .json). Never edited by hand; test/page_checks.js checks
that it matches skeleton_rules.json.   python3 -I tools/make_skeleton_names.py"""
import json, os
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
r = json.load(open(os.path.join(here, "skeleton_rules.json")))
bones = [{"name": b["name"], "parent": b["parent"], "kind": b["kind"]} for b in r["bones"]]
open(os.path.join(here, "skeleton_names.js"), "w").write("// Made by tools/make_skeleton_names.py from skeleton_rules.json: do not edit.\nwindow.MeshBarberSkeleton = " + json.dumps({"bones": bones}, separators=(",", ":")) + ";\n")
print(len(bones), "bones")
