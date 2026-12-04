"""Writes hair/ziggurat.js from numpy's ziggurat_constants.h (numpy/random/src/distributions/, numpy 2.5.3 sdist), the
tables numpy's normal and exponential draws use.   python3 -I tools/make_ziggurat.py <path to ziggurat_constants.h>"""
import os, re, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
s = open(sys.argv[1]).read()
def arr(name): return [v.strip() for v in re.search(r'static const \w+ %s\[\] = \{(.*?)\};' % name, s, re.S).group(1).split(',') if v.strip()]
def ints(name): return [int(v.rstrip('ULL').rstrip('UL').rstrip('U'), 0) for v in arr(name)]
ki, ke = ints('ki_double'), ints('ke_double'); assert max(ki) < 2 ** 53 and max(ke) < 2 ** 53
inv = re.search(r'ziggurat_nor_inv_r =\s*([0-9.e+-]+)', s).group(1)
out = ("// numpy's ziggurat tables (numpy/random/src/distributions/ziggurat_constants.h, numpy 2.5.3, BSD-3-Clause), so the\n"
       "// browser draws the same normal and exponential numbers as the offline hair maker. Made by tools/make_ziggurat.py: do not edit.\n"
       "(function (root) {\n  const Z = {\n")
out += "    ki: [%s],\n" % ','.join(map(str, ki)) + "    wi: [%s],\n" % ','.join(arr('wi_double')) + "    fi: [%s],\n" % ','.join(arr('fi_double'))
out += "    ke: [%s],\n" % ','.join(map(str, ke)) + "    we: [%s],\n" % ','.join(arr('we_double')) + "    fe: [%s],\n" % ','.join(arr('fe_double'))
out += "    nor_r: 3.6541528853610087963519472518, nor_inv_r: %s, exp_r: 7.6971174701310497140446280481,\n  };\n" % inv
out += '  if (typeof module !== "undefined" && module.exports) module.exports = Z;\n  if (root) root.MeshBarberZiggurat = Z;\n})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);\n'
open(os.path.join(here, "hair", "ziggurat.js"), "w").write(out); print("ziggurat tables written")
