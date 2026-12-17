"""The Blender round trip for MeshBarber's exported files (plan stage 5), run by test/export_checks.js inside Blender's
Python (the bpy module: pip install bpy, or Blender itself: blender -b -P test/blender_check.py -- in.glb out.glb).
Opens a .glb as Blender's own glTF importer does, measures, poses, writes it back out with Blender's exporter, and
prints one line of JSON (prefixed BLENDER_JSON) for the check to read. It changes nothing on disk but out.glb.

Measured:
  bones: every bone and its parent; meshes: each mesh's points, its armature and its weight groups
  rest: the largest gap (mm) between each hair mesh's points as posed by the armature at rest and as stored
  head_turn: with the head bone turned 25 degrees, the largest gap (mm) between hair points held by the head alone
    and those points carried rigidly by the head; and how far (mm) the farthest of them moved (it must move)
  swing: for each hair chain's first bone turned 30 degrees, how many hair points moved more than 0.5 mm, and the
    largest move (mm) of a point that bone has no weight on (must stay 0)
  out: the bones and meshes in the file Blender wrote back
"""
import bpy, sys, json, math
from mathutils import Matrix

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[-2:]
src, dst = args[0], args[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arms = [o for o in bpy.data.objects if o.type == "ARMATURE"]
out = {"armatures": [a.name for a in arms]}
arm = arms[0]
out["bones"] = {b.name: (b.parent.name if b.parent else None) for b in arm.data.bones}
hair = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("hair_")]
out["meshes"] = {o.name: {"points": len(o.data.vertices), "armature": next((m.object.name for m in o.modifiers if m.type == "ARMATURE" and m.object), None),
                          "groups": [g.name for g in o.vertex_groups]} for o in bpy.data.objects if o.type == "MESH" and o.data.vertices and o.parent}

def posed(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh()
    P = [e.matrix_world @ v.co for v in me.vertices]; e.to_mesh_clear(); return P

def rest_points(o):
    return [o.matrix_world @ v.co for v in o.data.vertices]

def weights(o):
    names = {g.index: g.name for g in o.vertex_groups}
    return [{names[g.group]: g.weight for g in v.groups if g.weight > 0} for v in o.data.vertices]

bpy.context.view_layer.update()
gap = 0.0
base = {}
for o in hair:
    A, B = rest_points(o), posed(o)
    base[o.name] = B
    gap = max([gap] + [(a - b).length * 1000 for a, b in zip(A, B)])
out["rest"] = gap

# the head turned: points held by the head alone must ride with it rigidly
pb = arm.pose.bones["head"]
rest_head = (arm.matrix_world @ pb.matrix).copy()
pb.rotation_mode = "XYZ"; pb.rotation_euler = (math.radians(25), math.radians(10), 0)
bpy.context.view_layer.update()
turn = (arm.matrix_world @ pb.matrix) @ rest_head.inverted()
worst, moved = 0.0, 0.0
for o in hair:
    W = weights(o); P = posed(o)
    for w, b, p in zip(W, base[o.name], P):
        if list(w.keys()) == ["head"]:
            worst = max(worst, ((turn @ b) - p).length * 1000); moved = max(moved, (p - b).length * 1000)
out["head_turn"] = {"gap": worst, "moved": moved}
pb.rotation_euler = (0, 0, 0); bpy.context.view_layer.update()

# each chain's first bone swung
swing = {}
firsts = [b for b in arm.data.bones if b.name.startswith("hair_") and b.parent and not b.parent.name.startswith("hair_")]
for b in firsts:
    sub = [b.name]; k = 0
    while k < len(sub):
        sub += [c.name for c in arm.data.bones[sub[k]].children]; k += 1
    q = arm.pose.bones[b.name]; q.rotation_mode = "XYZ"; q.rotation_euler = (math.radians(30), 0, 0); bpy.context.view_layer.update()
    n, stray = 0, 0.0
    for o in hair:
        W = weights(o); P = posed(o)
        for w, r, p in zip(W, base[o.name], P):
            d = (p - r).length * 1000
            if d > 0.5: n += 1
            if not any(x in w for x in sub): stray = max(stray, d)
    swing[b.name] = {"moved": n, "stray": stray}
    q.rotation_euler = (0, 0, 0); bpy.context.view_layer.update()
out["swing"] = swing

bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=dst)
arms2 = [o for o in bpy.data.objects if o.type == "ARMATURE"]
out["out"] = {"armatures": len(arms2), "bones": {b.name: (b.parent.name if b.parent else None) for b in arms2[0].data.bones} if arms2 else {},
              "meshes": sorted(o.name for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("hair_"))}
print("BLENDER_JSON " + json.dumps(out))
