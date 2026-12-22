"""Writes the hair maker's data from the offline hair kit (KIT = the kit's hair folder, given as the first argument):
  hair/body_data.js        the body's triangles (in the offline maker's order, which its normals are summed in) and its
                           skin points (runs), for the 13,380-point MakeHuman body
  hair/styles.js           the four built-in styles under plain names (the approved recipes, unchanged)
  test/data/hair/          the test heads (float32; H01 is test/data/h01_offline_head.f32), the approved prints, fit logs and
                           part counts, two more heads for fit rules the approved styles never needed, and the beard cards'
                           points, normals and triangles (the one place the browser is held to a tolerance, see README)
Needs numpy.   python3 -I tools/make_hair_data.py <kit/hair> <approved glb folder> <oracle folder (offline_run.py's output; the
offline maker's own dumps, <name>.json, for the fit logs and counts)>"""
import json, os, sys, base64, struct, numpy as np
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIT, APPROVED, ORACLE = sys.argv[1], sys.argv[2], sys.argv[3]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cleanprint import print_of  # noqa: E402

# the approved style made on each test head -> plain id, plain name, who it is for (the owner 4 Dec: men never get women's
# styles or women men's; women and children never get beards) (the kit's own names are only read, never written)
STYLES = [("H02", "long_side_braid", "Long and loose with a side braid", ["woman", "girl"]), ("H04", "buns_braids", "Two buns and braids", ["woman", "girl"]),
          ("H01", "top_knot_tail", "Top knot and tail", ["man", "boy"]), ("H03", "thinning_locks", "Thinning with long locks", ["man"])]

x = np.load(os.path.join(KIT, "data", "X7536_prov.npz"), allow_pickle=True)
tri, body = x["tri"].astype(np.uint16), x["body"].astype(bool)
assert tri.max() < 13380 and body.shape == (13380,)
runs, i = [], 0
while i < len(body):
    if body[i]:
        j = i
        while j < len(body) and body[j]: j += 1
        runs += [i, j - i]; i = j
    else: i += 1
js = ("// Made by tools/make_hair_data.py: the 13,380-point MakeHuman body's triangles, in the order the offline hair maker sums\n"
      "// its normals in, and its skin points as runs [start, count, ...]. Our own data; see THIRD_PARTY.md for MakeHuman's points.\n"
      "(function (root) {\n  const d = { tri: \"" + base64.b64encode(tri.tobytes()).decode() + "\",\n  skin: " + json.dumps(runs) + " };\n"
      "  if (typeof module !== \"undefined\" && module.exports) module.exports = d;\n  if (root) root.MeshBarberBodyData = d;\n"
      "})(typeof window !== \"undefined\" ? window : null);\n")
open(os.path.join(here, "hair", "body_data.js"), "w").write(js)

def beard_cards(path):  # the beard cards' points, normals and triangles, for the bearded style's tolerance check
    b = open(path, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; g = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]
    pr = next(m for m in g["meshes"] if m["name"] == "hair_cards_beard")["primitives"][0]; out = {}
    for k, ai in (("P", pr["attributes"]["POSITION"]), ("N", pr["attributes"]["NORMAL"]), ("I", pr["indices"])):
        a = g["accessors"][ai]; bv = g["bufferViews"][a["bufferView"]]; s = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        out[k] = base64.b64encode(bin_[s:s + bv["byteLength"]]).decode()
    return out
EXTRA = [("H03", "thinning_locks", "H04", "the back filled out by fanning the hair below the jaw"),
         ("H03", "thinning_locks", "H12", "the moustache's open middle brought down to the lip")]
beard = {}
cast = json.load(open(os.path.join(KIT, "approved", "approved_cast.json")))["cast"]
out_dir = os.path.join(here, "test", "data", "hair"); os.makedirs(out_dir, exist_ok=True)
built, approved = [], {}
by_head = {c["head"]: k for k, c in cast.items()}
for home, sid, name, who in STYLES:
    game = by_head[home]; c = cast[game]; st = json.load(open(os.path.join(KIT, "styles", "cast_" + game + ".json")))
    built.append({"id": sid, "name": name, "for": who, "recipe": st, "held": {}, "approved_as": c.get("held", {})})  # approved_as: rules the approved version was made without (the owner 4 Dec: Mara's braid takes the pointed tip like Ena's, so nothing is held now)
    v = np.load(os.path.join(KIT, "heads", c["head"] + ".npz"))["v"].astype(np.float32)
    if c["head"] == "H01": assert open(os.path.join(here, "test", "data", "h01_offline_head.f32"), "rb").read() == v.tobytes()
    else: open(os.path.join(out_dir, c["head"].lower() + ".f32"), "wb").write(v.tobytes())
    o = json.load(open(os.path.join(ORACLE, game + ".json")))
    raw, parts = print_of(os.path.join(APPROVED, game + ".glb"), False)
    clean, cparts = print_of(os.path.join(APPROVED, game + ".glb"))
    assert raw == c["print"], (game, raw, c["print"])
    approved[sid] = {"head": c["head"], "print": raw, "clean": clean,
                     "parts_clean": cparts, "log": o["log"], "fit": o["fit"], "counts": o["counts"]}
    if sid == "thinning_locks": beard[sid] = beard_cards(os.path.join(APPROVED, game + ".glb"))
# the fit rules the four approved styles never needed on their own heads, each on a head where the offline maker used it
# (the glb and its log made by tools/offline_run.py into the oracle folder as <name>_<HEAD>.glb / .out)
for home, sid, head, why in EXTRA:
    game = by_head[home]
    v = np.load(os.path.join(KIT, "heads", head + ".npz"))["v"].astype(np.float32)
    f = os.path.join(out_dir, head.lower() + ".f32")
    if os.path.exists(f): assert open(f, "rb").read() == v.tobytes()
    else: open(f, "wb").write(v.tobytes())
    o = json.loads(open(os.path.join(ORACLE, game + "_" + head + ".out")).read().strip().splitlines()[-1])
    key = sid + "@" + head; approved[key] = {"style": sid, "head": head, "why": why, "print": o["print"], "clean": o["clean"], "parts_clean": o["parts_clean"], "log": o["log"], "fit": o["fit"]}
    beard[key] = beard_cards(os.path.join(ORACLE, game + "_" + head + ".glb"))
json.dump(beard, open(os.path.join(out_dir, "beard_cards.json"), "w"))
json.dump(approved, open(os.path.join(out_dir, "approved.json"), "w"), indent=1)
js = ("// Made by tools/make_hair_data.py: the built-in styles, the approved recipes under plain names. \"held\" is a newer\n"
      "// rule the approved version was made before, kept so the built-in matches what was approved.\n"
      "(function (root) {\n  const d = " + json.dumps(built) + ";\n"
      "  if (typeof module !== \"undefined\" && module.exports) module.exports = d;\n  if (root) root.MeshBarberStyles = d;\n"
      "})(typeof window !== \"undefined\" ? window : null);\n")
open(os.path.join(here, "hair", "styles.js"), "w").write(js)
print("wrote hair/body_data.js, hair/styles.js, test/data/hair/ (" + ", ".join(approved) + ")")
