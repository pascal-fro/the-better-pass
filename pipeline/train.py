"""Train the three parts, test them on two tournaments the models never saw, export per-option scores."""
import json, glob, sys, pickle
import numpy as np, pandas as pd
from scipy.ndimage import gaussian_filter
from sklearn.ensemble import HistGradientBoostingClassifier as HC, HistGradientBoostingRegressor as HR
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score, brier_score_loss
from extract import OPT
matches, out = sys.argv[1:3]
HELD = {("UEFA Euro", "2024"), ("UEFA Women's Euro", "2025")}
meta = {}
for f in glob.glob(matches + "/*/*.json"):
    for m in json.load(open(f)):
        meta[m["match_id"]] = dict(comp=m["competition"]["competition_name"], season=m["season"]["season_name"], date=m["match_date"],
            home=m["home_team"]["home_team_name"], away=m["away_team"]["away_team_name"], hs=m["home_score"], as_=m["away_score"], stage=m["competition_stage"]["name"])
P = pd.read_pickle(out + "/passes.pkl"); O = pd.read_pickle(out + "/opts.pkl")
P["held"] = [(meta[m]["comp"], meta[m]["season"]) in HELD for m in P.mid]
print("train until", max(meta[m]["date"] for m in P.mid[~P.held].unique()), "| held-out from", min(meta[m]["date"] for m in P.mid[P.held].unique()))
R = {"train_matches": int(P.mid[~P.held].nunique()), "test_matches": int(P.mid[P.held].nunique()), "train_passes": int((~P.held).sum()), "test_passes": int(P.held.sum())}

# 1. Grid: 16 x 12 zones, learned on 2015/16 league seasons only (separate from every 360 match)
g = np.load(out + "/grid.npy"); NX, NY = 16, 12
cell = lambda x, y: (np.clip((np.asarray(x) / 120 * NX).astype(int), 0, NX - 1), np.clip((np.asarray(y) / 80 * NY).astype(int), 0, NY - 1))
def surface(x, y, v):
    s = np.zeros((NX, NY)); n = s.copy(); c = cell(x, y); np.add.at(s, c, v); np.add.at(n, c, 1)
    s, n = s + s[:, ::-1], n + n[:, ::-1]                       # left and right count the same
    return gaussian_filter(s, .6) / np.maximum(gaussian_filter(n, .6), 1e-9)
GV = surface(g[:, 0], g[:, 1], g[:, 2]); L = g[:, 3] == 1; GL = surface(g[L, 4], g[L, 5], g[L, 6])
O["gv"] = GV[cell(O.mx, O.my)]; O["gl"] = GL[cell(O.mx, O.my)]

# 2. Will it arrive?
O = O.reset_index(drop=True); start = O.groupby("pid").size().reindex(range(len(P)), fill_value=0).cumsum().shift(fill_value=0).values
has = (P.k >= 0).values; P["row"] = np.where(has, start + P.k, -1)
T = P[has]; X = O.loc[T.row, OPT + ["gv"]].reset_index(drop=True); y = T.ok.values.astype(int); h = T.held.values
# team-mate identified less often when a pass fails: weight back to the true mix, per third and pressure-free
z = pd.cut(P.x, [-1, 40, 80, 121], labels=False)
w = (P.groupby([z, "ok"]).size() / P[has].groupby([z[has], "ok"]).size()); W = np.array([w[(a, b)] for a, b in zip(z[has], T.ok)])
kw = dict(max_iter=300, learning_rate=.06, max_leaf_nodes=24, min_samples_leaf=200, l2_regularization=5, random_state=0)
# more space or a wider lane can never lower the chance, one more defender in the lane can never raise it
mono = dict(near1=1, near2=1, lane=1, lane_n=-1, press_d=1, pressed=-1, room=1, room_n=-1)
cm = HC(**kw, monotonic_cst=mono).fit(X[~h][OPT], y[~h], sample_weight=W[~h]); p = cm.predict_proba(X[h][OPT])[:, 1]
lr = LogisticRegression(max_iter=500).fit(X[~h][["dist"]], y[~h], sample_weight=W[~h]); pb = lr.predict_proba(X[h][["dist"]])[:, 1]
yy, ww = y[h], W[h]; base = np.full(len(yy), np.average(y[~h], weights=W[~h]))
ev = lambda q: dict(logloss=round(log_loss(yy, q, sample_weight=ww), 4), auc=round(roc_auc_score(yy, q, sample_weight=ww), 4), brier=round(brier_score_loss(yy, q, sample_weight=ww), 4))
R["completion_train"], R["completion_test"] = int((~h).sum()), int(h.sum())   # passes with an identified receiver, the ones the models learn from
R["completion"] = {"constant": ev(base), "distance only": ev(pb), "model": ev(p)}
b = pd.qcut(p, 10, labels=False, duplicates="drop")
R["calibration"] = [[round(float(np.average(p[b == i], weights=ww[b == i])), 3), round(float(np.average(yy[b == i], weights=ww[b == i])), 3)] for i in range(b.max() + 1)]

# 3. What is it worth if it arrives? With and without the grid.
c = T.ok.values; tr, te = c & ~h, c & h; m = T.made.values
kv = dict(loss="poisson", max_iter=150, learning_rate=.05, max_leaf_nodes=12, min_samples_leaf=800, l2_regularization=20, random_state=0)
CTX = ["near1", "near2", "ahead", "dist", "dx", "press_d", "pressed"]; XY = ["tx", "ty", "goal_dist"]
sets = {"grid only": ["gv"], "players only, no grid": CTX + XY, "grid + players": CTX + XY + ["gv"]}
V = {n: HR(**kv).fit(X[tr][f], m[tr]) for n, f in sets.items()}
mt = m[te]; mids = T.mid.values[te]; pr = {n: V[n].predict(X[te][f]) for n, f in sets.items()}; pr["constant"] = np.full(te.sum(), m[tr].mean())
dev = lambda q: 2 * (q - np.where(mt > 0, mt * np.log(np.maximum(q, 1e-9)), 0))   # Poisson deviance up to a constant of the data
D = pd.DataFrame({n: dev(q) for n, q in pr.items()}).groupby(mids).agg(["sum", "size"])
S = {n: D[n]["sum"].values for n in pr}; N = D["constant"]["size"].values; rng = np.random.default_rng(0); I = rng.integers(0, len(N), (2000, len(N)))
sk = lambda n, r: (S[r].sum() - S[n].sum()) / N.sum() * 1000
bt = lambda n, r: [round(float(v), 3) for v in np.percentile((S[r][I].sum(1) - S[n][I].sum(1)) / N[I].sum(1) * 1000, [2.5, 97.5])]
top = lambda q: float(mt[q >= np.quantile(q, .9)].sum() / mt.sum())
R["value"] = {n: dict(gain_vs_constant=round(sk(n, "constant"), 3), share_of_xg_in_top10pct=round(top(q), 3)) for n, q in pr.items() if n != "constant"}
R["grid_adds_to_players"] = [round(sk("grid + players", "players only, no grid"), 3)] + bt("grid + players", "players only, no grid")
R["players_add_to_grid"] = [round(sk("grid + players", "grid only"), 3)] + bt("grid + players", "grid only")

full = sets["players only, no grid"]; json.dump(R, open(out + "/report.json", "w"), indent=1); print(json.dumps(R, indent=1))
pickle.dump(dict(GV=GV, GL=GL, meta=meta), open(out + "/surf.pkl", "wb"))
P["start"] = start; pickle.dump(dict(cm=cm, vm=V["players only, no grid"], opt=OPT, full=full, P=P[P.held], gl=O.gl.values), open(out + "/pass_models.pkl", "wb"))

# 4. The same models as plain trees, so the browser can score situations a coach builds by hand
def trees(model):
    T = []
    for it in model._predictors:
        n = it[0].nodes; T.append([[int(a) if not leaf else -1 for a, leaf in zip(n["feature_idx"], n["is_leaf"])],
            [round(float(v), 6) if leaf else float(t) for v, t, leaf in zip(n["value"], n["num_threshold"], n["is_leaf"])], n["left"].tolist(), n["right"].tolist()])
    return dict(base=float(np.ravel(model._baseline_prediction)[0]), trees=T)
json.dump(dict(features=OPT, value_features=full, arrive=trees(cm), value=trees(V["players only, no grid"]), loss=np.round(GL, 6).tolist()), open(out + "/model.json", "w"), separators=(",", ":"))
