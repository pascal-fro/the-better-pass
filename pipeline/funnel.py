"""Where is a passing lane closed? Measured on training passes, attacking half.

Near the passer an opponent has no time to react, further along the lane he can run to the ball.
So the closed area is a funnel: half-width REACH0 + REACH1 * distance from the passer, at most REACH_MAX yards.
The three numbers were chosen so that passes at the edge of the funnel arrive equally often at every distance."""
import sys, json, pickle
import numpy as np, pandas as pd
from multiprocessing import Pool
from extract import load, reach

def near(a):
    path, rows = a; fr = {q["event_uuid"]: q["freeze_frame"] for q in load(path)}; out = []
    for pid, uid, x, y, mx, my in rows:
        o = np.array([p["location"] for p in fr[uid] if not p["teammate"]], float) - [x, y]; d = np.array([mx - x, my - y]); L = np.hypot(*d) + 1e-6; d /= L
        al, pe = o @ d, np.abs(o[:, 0] * d[1] - o[:, 1] * d[0]); k = (al > 0) & (al < L); out += [(pid, a, p) for a, p in zip(al[k], pe[k])]
    return out

if __name__ == "__main__":
    d360, out = sys.argv[1:3]; P = pd.read_pickle(out + "/passes.pkl"); O = pd.read_pickle(out + "/opts.pkl"); meta = pickle.load(open(out + "/surf.pkl", "rb"))["meta"]
    start = O.groupby("pid").size().reindex(range(len(P)), fill_value=0).cumsum().shift(fill_value=0).values.astype(int); P["pid"] = range(len(P))
    held = np.array([(meta[m]["comp"], meta[m]["season"]) in {("UEFA Euro", "2024"), ("UEFA Women's Euro", "2025")} for m in P.mid]); A = P[~held & (P.x >= 60) & P.foot]; T = A[A.k >= 0].copy()
    i = start[T.pid] + T.k.values; T["mx"], T["my"] = O.mx.values[i], O.my.values[i]
    z = lambda t: pd.cut(t.x, [-1, 80, 121], labels=False); w = A.groupby([z(A), "ok"]).size() / T.groupby([z(T), "ok"]).size(); T["w"] = [w[(a, b)] for a, b in zip(z(T), T.ok)]
    with Pool(4) as pool: R = pd.DataFrame([r for x in pool.imap_unordered(near, [(f"{d360}/three-sixty/{m}.json", t[["pid", "uid", "x", "y", "mx", "my"]].values.tolist()) for m, t in T.groupby("mid")], 4) for r in x], columns=["pid", "al", "pe"])
    T = T.set_index("pid"); R["m"] = R.pe - reach(R.al.values); c = R.sort_values("m").drop_duplicates("pid").set_index("pid").reindex(T.index)
    ar = lambda s: [round(float(np.average(T.ok[s], weights=T.w[s])), 3), int(s.sum())]
    side = R[R.pe < 6]; n = side.groupby("pid").size(); one = side[side.pid.isin(n[n == 1].index)].set_index("pid").reindex(T.index); s = one.pe.between(1.5, 3)   # exactly one opponent near the lane
    F = dict(closed=ar(c.m < 0), open=ar(~(c.m < 0)), edge={f"{a}-{b} yards": ar((c.m.abs() < .35) & (c.al >= a) & (c.al < b)) for a, b in [(0, 2), (2, 5), (5, 9), (9, 14), (14, 60)]},
             same_gap_near_passer=ar(s & (one.al < 5)), same_gap_far=ar(s & (one.al >= 10)))
    J = json.load(open(out + "/report.json")); J["funnel"] = F; json.dump(J, open(out + "/report.json", "w"), indent=1); print(json.dumps(F, indent=1))
