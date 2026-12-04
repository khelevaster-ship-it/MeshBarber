"""Writes test_model/tobb_dressed.js from test/data/tobb_dressed.glb: the test model as base64 in a script, so Load the
test model works when the page is opened from disk.   python3 -I tools/make_test_model.py"""
import base64, os
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
b = base64.b64encode(open(os.path.join(here, "test", "data", "tobb_dressed.glb"), "rb").read()).decode()
open(os.path.join(here, "test_model", "tobb_dressed.js"), "w").write("// The test model (File > Load the test model): Tobb dressed in MeshTailor, as base64 so the page can read it opened from disk.\n(window.MeshBarberTestModel = window.MeshBarberTestModel || {})['tobb_dressed.glb'] = \"" + b + "\";\n")
print("test model written")
