"""geomprint with normal components under 1e-6 (rounding noise where the true value is zero) set to 0 before hashing"""
import json, struct, hashlib, sys, numpy as np
def print_of(path, clean=True):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]; out = {}
    for m in js['meshes']:
        h = hashlib.sha256()
        for pr in m['primitives']:
            keep = ('POSITION', 'NORMAL', 'COLOR_0') + (('TEXCOORD_0', 'TANGENT') if m.get('name', '').startswith('hair_cards') else ())
            accs = sorted((k, v) for k, v in pr['attributes'].items() if k in keep) + [('IDX', pr['indices'])]
            for k, ai in accs:
                a = js['accessors'][ai]; bv = js['bufferViews'][a['bufferView']]
                s = bv.get('byteOffset', 0) + a.get('byteOffset', 0); raw = bin_[s:s + bv['byteLength']]
                if clean and k == 'NORMAL':
                    x = np.frombuffer(raw, np.float32).copy(); x[np.abs(x) < 1e-6] = 0; raw = x.tobytes()
                h.update(k.encode()); h.update(raw)
        out[m.get('name', '?')] = h.hexdigest()[:16]
    return hashlib.sha256(json.dumps(out, sort_keys=True).encode()).hexdigest()[:16], out
if __name__ == '__main__':
    for f in sys.argv[1:]: print(f, print_of(f, False)[0], print_of(f)[0])
