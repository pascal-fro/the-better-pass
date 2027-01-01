"""What is it worth to keep the ball? Learned from players who did not pass on at once.

An episode starts with a carry that lasts at least 1.5 s, or a shorter one that ends in a tackle, a bad touch, a dribble or a foul won.
Counting early losses matters: leaving them out would make keeping the ball look too safe.
Adds "keep" and "keep_value" to model.json and the test results to report.json.
"""
import sys, os, glob, json, pickle
import numpy as np, pandas as pd
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract import load, future_xg, hold_features, HOLD


def rows(a):
    ev, fr = load(a[0]), load(a[1])
    if not ev or not fr: return []
    F = {f["event_uuid"]: f["freeze_frame"] for f in fr}; f = future_xg(ev); mid = int(os.path.basename(a[0])[:-5]); out = []
    for i, e in enumerate(ev):
        if e["type"]["name"] != "Carry" or e["id"] not in F: continue
        nxt = next((x for x in ev[i + 1:i + 5] if x.get("player", {}).get("id") == e["player"]["id"]), None); k = nxt["type"]["name"] if nxt else ""
        ended = k in ("Dispossessed", "Miscontrol", "Dribble", "Foul Won")
        if e["duration"] < 1.5 and not ended: continue
        lost = k in ("Dispossessed", "Miscontrol") or (k == "Dribble" and nxt["dribble"]["outcome"]["name"] == "Incomplete")
        ff = F[e["id"]]; pos = lambda t: np.array([p["location"] for p in ff if p["teammate"] == t and not p["actor"] and not (t and p["keeper"])], float).reshape(-1, 2)
        m, o = pos(True), pos(False)
        if len(o) < 3: continue
        made, conc = f(i, False)
        out.append([mid, not lost, made, conc, *hold_features(np.array(e["location"][:2], float), bool(e.get("under_pressure")), m, o, any(p["keeper"] and not p["teammate"] for p in ff))])
    return out


if __name__ == "__main__":
    from sklearn.ensemble import HistGradientBoostingClassifier as HC, HistGradientBoostingRegressor as HR
    from sklearn.metrics import roc_auc_score, log_loss
    d360, out = sys.argv[1:3]
    with Pool(4) as pool: r = [x for y in pool.imap(rows, [(p, p.replace("/events/", "/three-sixty/")) for p in sorted(glob.glob(d360 + "/events/*.json"))], 4) for x in y]
    D = pd.DataFrame(r, columns=["mid", "kept", "made", "conc"] + HOLD).astype(float); S = pickle.load(open(out + "/surf.pkl", "rb"))
    HELD = {("UEFA Euro", "2024"), ("UEFA Women's Euro", "2025")}; h = np.array([(S["meta"][int(m)]["comp"], S["meta"][int(m)]["season"]) in HELD for m in D.mid]); X, k = D[HOLD], D.kept == 1
    c = HC(max_iter=200, learning_rate=.05, max_leaf_nodes=12, min_samples_leaf=200, l2_regularization=10, random_state=0,
           monotonic_cst=dict(press1=1, press2=1, close5=-1, front=1, pressed=-1)).fit(X[~h], k[~h])
    v = HR(loss="poisson", max_iter=150, learning_rate=.05, max_leaf_nodes=10, min_samples_leaf=500, l2_regularization=20, random_state=0,
           monotonic_cst=dict(press1=1, press2=1, front=1)).fit(X[~h & k], D.made[~h & k])
    G = S["GL"]; loss = G[np.clip((D.sx / 120 * G.shape[0]).astype(int), 0, G.shape[0] - 1), np.clip(((40 - D.sy) / 80 * G.shape[1]).astype(int), 0, G.shape[1] - 1)]
    D["p"] = c.predict_proba(X)[:, 1]; D["v"] = v.predict(X); D["ev"] = D.p * D.v - (1 - D.p) * loss; D["net"] = D.made - D.conc
    T = D[h]; A = T[T.sx >= 60]; q = lambda s, n, a, b: [[round(float(x), 4), round(float(y), 4)] for x, y in A.groupby(pd.qcut(A[s], n, labels=False, duplicates="drop"))[[a, b]].mean().values]
    R = json.load(open(out + "/report.json"))
    R["hold"] = dict(train=int((~h).sum()), test=int(h.sum()), test_attacking_half=len(A), kept_rate=round(float(A.kept.mean()), 3), auc=round(roc_auc_score(T.kept, T.p), 3),
        logloss=[round(log_loss(T.kept, T.p), 4), round(log_loss(T.kept, np.full(len(T), k[~h].mean())), 4)], kept_promised_vs_got=q("p", 5, "p", "kept"), value_promised_vs_got=q("ev", 10, "ev", "net"))
    json.dump(R, open(out + "/report.json", "w"), indent=1); print(json.dumps(R["hold"]))
    pickle.dump((c, v), open(out + "/hold_models.pkl", "wb"))
    def trees(model):
        Z = []
        for it in model._predictors:
            n = it[0].nodes; Z.append([[int(a) if not l else -1 for a, l in zip(n["feature_idx"], n["is_leaf"])], [round(float(b), 6) if l else float(t) for b, t, l in zip(n["value"], n["num_threshold"], n["is_leaf"])], n["left"].tolist(), n["right"].tolist()])
        return dict(base=float(np.ravel(model._baseline_prediction)[0]), trees=Z)
    M = json.load(open(out + "/model.json")); M.update(keep=trees(c), keep_value=trees(v)); json.dump(M, open(out + "/model.json", "w"), separators=(",", ":")); D.to_pickle(out + "/hold.pkl")
    # fixed cases so the browser version can be checked against this one
    json.dump([dict(x=[float(a) for a in X.loc[i]], p=float(D.p[i]), ev=float(D.ev[i])) for i in A.index[:: max(1, len(A) // 300)]], open(out + "/hold_cases.json", "w"))
