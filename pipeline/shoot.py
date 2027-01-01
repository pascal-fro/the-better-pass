"""What is a shot from here worth? Learned from open-play shots with the foot and the positions of defenders and goalkeeper.

Target: expected goals in the next 15 seconds including the shot itself, the same currency as passes and keeping the ball.
Adds "shoot" to model.json and the test results to report.json.
"""
import sys, os, glob, json, pickle
import numpy as np, pandas as pd
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract import load, future_xg, shot_features, SHOT


def rows(path):
    ev = load(path); out = []
    if not ev: return out
    f = future_xg(ev); mid = int(os.path.basename(path)[:-5])
    for i, e in enumerate(ev):
        if e["type"]["name"] != "Shot": continue
        s = e["shot"]
        if s["type"]["name"] != "Open Play" or s["body_part"]["name"] not in ("Right Foot", "Left Foot") or not s.get("freeze_frame"): continue
        o = [p for p in s["freeze_frame"] if not p["teammate"]]; gk = next((p["location"] for p in o if p["position"]["name"] == "Goalkeeper"), None)
        field = np.array([p["location"] for p in o if p["position"]["name"] != "Goalkeeper"], float).reshape(-1, 2)
        out.append([mid, f(i)[0], s["outcome"]["name"] == "Goal", s["statsbomb_xg"], *shot_features(np.array(e["location"][:2], float), bool(e.get("under_pressure")), field, gk)])
    return out


if __name__ == "__main__":
    from sklearn.ensemble import HistGradientBoostingRegressor as HR
    from sklearn.metrics import roc_auc_score
    grid, d360, out = sys.argv[1:4]
    with Pool(4) as pool: r = [x for y in pool.imap(rows, sorted(glob.glob(grid + "/*.json")) + sorted(glob.glob(d360 + "/events/*.json")), 8) for x in y]
    D = pd.DataFrame(r, columns=["mid", "made", "goal", "sb"] + SHOT).astype(float); S = pickle.load(open(out + "/surf.pkl", "rb"))
    HELD = {("UEFA Euro", "2024"), ("UEFA Women's Euro", "2025")}; h = np.array([(S["meta"][int(m)]["comp"], S["meta"][int(m)]["season"]) in HELD for m in D.mid]); X = D[SHOT]
    v = HR(loss="poisson", max_iter=250, learning_rate=.06, max_leaf_nodes=14, min_samples_leaf=60, l2_regularization=5, random_state=0,
           monotonic_cst=dict(goal_dist=-1, angle=1, blockers=-1, block_d=1, near1=1, pressed=-1)).fit(X[~h], D.made[~h])
    D["ev"] = v.predict(X); T = D[h]
    R = json.load(open(out + "/report.json")); R["shot"] = dict(train=int((~h).sum()), test=int(h.sum()), auc_goals=round(roc_auc_score(T.goal, T.ev), 3), auc_goals_statsbomb=round(roc_auc_score(T.goal, T.sb), 3),
        value_promised_vs_got=[[round(float(a), 3), round(float(b), 3)] for a, b in T.groupby(pd.qcut(T.ev, 5, labels=False))[["ev", "made"]].mean().values], predicted_goals=round(float(T.ev.sum()), 1), goals=int(T.goal.sum()))
    json.dump(R, open(out + "/report.json", "w"), indent=1); print(json.dumps(R["shot"]))
    Z = []
    for it in v._predictors:
        n = it[0].nodes; Z.append([[int(a) if not l else -1 for a, l in zip(n["feature_idx"], n["is_leaf"])], [round(float(b), 6) if l else float(t) for b, t, l in zip(n["value"], n["num_threshold"], n["is_leaf"])], n["left"].tolist(), n["right"].tolist()])
    M = json.load(open(out + "/model.json")); M["shoot"] = dict(base=float(np.ravel(v._baseline_prediction)[0]), trees=Z); json.dump(M, open(out + "/model.json", "w"), separators=(",", ":"))
    pickle.dump(v, open(out + "/shot_model.pkl", "wb")); D.to_pickle(out + "/shots.pkl")
    # Pascal's example: central, about 11 yards out, only the goalkeeper ahead, defenders behind or wide
    for name, s, f, g in [("free in front of goal", [108.5, 41], [[111, 32], [104, 43.5], [102.6, 50]], [115.3, 40.3]), ("same spot, two in the way", [108.5, 41], [[111, 40.5], [112, 41]], [118, 40.3]), ("25 yards, crowded", [95, 40], [[98, 40], [103, 41], [106, 39]], [118, 40])]:
        print(name, round(100 * float(v.predict(pd.DataFrame([shot_features(np.array(s, float), False, np.array(f, float), g)], columns=SHOT))[0]), 1))
