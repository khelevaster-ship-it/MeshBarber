"""Writes head/landmarks.js from head/head_landmarks.json, so the page can read the landmarks when opened from disk (a
page from disk cannot read a .json). Never edited by hand; test/head_checks.js checks the two match.
python3 -I tools/make_landmarks.py"""
import json, os
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = json.load(open(os.path.join(here, "head", "head_landmarks.json")))
open(os.path.join(here, "head", "landmarks.js"), "w").write("// Made by tools/make_landmarks.py from head/head_landmarks.json: do not edit.\nwindow.MeshBarberLandmarks = " + json.dumps(d, separators=(",", ":")) + ";\n")
print("landmarks written")
