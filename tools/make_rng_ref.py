"""Writes test/data/rng_ref.json: numpy's own draws for a fixed list of seeds and calls, so test/rng_checks.js can check
the browser draws the same numbers. Needs numpy (2.x).   python3 -I tools/make_rng_ref.py"""
import json, os, numpy as np
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CALLS = [["random", 5], ["uniform", 0.2, 0.9, 4], ["integers", 0, 7, 9], ["integers", 3, 6, 5], ["standard_normal", 2000], ["normal", 0.5, 0.28, 3],
         ["permutation", 23], ["random", 1], ["choice", 40, 12], ["choice", 30000, 700], ["choice_p", 9, 4], ["dirichlet", 500], ["integers", 0, 600000, 6],
         ["exp_check", 3000], ["integers", 0, 1 << 30, 3], ["uniform_s", -1.0, 2.0]]
def run(seed):
    g = np.random.default_rng(seed); out = []
    for c in CALLS:
        k = c[0]
        if k == "random": out.append(g.random(c[1]).tolist())
        elif k == "uniform": out.append(g.uniform(c[1], c[2], c[3]).tolist())
        elif k == "uniform_s": out.append([float(g.uniform(c[1], c[2]))])
        elif k == "integers": out.append(g.integers(c[1], c[2], c[3]).tolist())
        elif k == "standard_normal": out.append(g.standard_normal(c[1]).tolist())
        elif k == "normal": out.append(g.normal(c[1], c[2], c[3]).tolist())
        elif k == "permutation": out.append(g.permutation(c[1]).tolist())
        elif k == "choice": out.append(g.choice(c[1], size=c[2], replace=False).tolist())
        elif k == "choice_p": p = np.arange(1, c[1] + 1, dtype=float); out.append(g.choice(c[1], c[2], replace=False, p=p / p.sum()).tolist())
        elif k == "dirichlet": out.append(g.dirichlet([1, 1, 1], c[1]).ravel().tolist())
        elif k == "exp_check": out.append(g.standard_exponential(c[1]).tolist())
    return out
SEEDS = [11, 0, [12, 404], [5, 7, 3], [14, 404], 3988930125, [13, 99], 7, 1 << 40]
json.dump({"numpy": np.__version__, "calls": CALLS, "seeds": [str(s) if isinstance(s, int) and s > 2 ** 52 else s for s in SEEDS], "out": [run(s) for s in SEEDS]}, open(os.path.join(here, "test", "data", "rng_ref.json"), "w"))
print("numpy", np.__version__, len(SEEDS), "seeds")
