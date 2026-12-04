"""The offline hair maker (the private kit, KITDIR) on one head: python3 -I tools/offline_run.py KITDIR NAME HEAD OUT.glb
prints its fit log and fingerprints as JSON (tools/make_hair_data.py reads them)."""
import sys, os, json
kit, name, head, out = sys.argv[1:5]; out = os.path.abspath(out); here = os.path.dirname(os.path.abspath(__file__)); os.chdir(kit); sys.path.insert(0, kit); sys.path.insert(0, here)
import toolchecks as t, cards
from cleanprint import print_of
c = t.REC[name]; st = t.style(name)
if c['held']: st['game'] = dict(st.get('game', {}), **c['held'])
H = t.head(head); cards.H_NAME.update(name=head, style=name)
cards.make(st, H, out[:-4])
print(json.dumps({'log': cards.build_fitted.log, 'fit': dict(cards.FIT), 'print': print_of(out, False)[0], 'clean': print_of(out)[0], 'parts_clean': print_of(out)[1]}))
