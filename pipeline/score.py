"""Score every option in the two held-out tournaments, including keeping the ball, and test whether good decisions go with better outcomes."""
import sys, json, pickle
import numpy as np, pandas as pd
out = sys.argv[1]; load = lambda f: pickle.load(open(out + "/" + f, "rb")); rng = np.random.default_rng(0)
B = load("pass_models.pkl"); hc, hv = load("hold_models.pkl"); GL = load("surf.pkl")["GL"]; P = B["P"]; R = json.load(open(out + "/report.json"))
O = pd.read_pickle(out + "/opts.pkl").reset_index(drop=True); O["gl"] = B["gl"]; Q = O[O.pid.isin(P.index)].copy()
Q["p"] = B["cm"].predict_proba(Q[B["opt"]])[:, 1]; Q["v"] = B["vm"].predict(Q[B["full"]]); Q["ev"] = Q.p * Q.v - (1 - Q.p) * Q.gl

# Best pass: an open lane that more likely than not arrives comes first (tier 0).
# "Closed" = an opponent inside the funnel between ball and receiver (see funnel.py).
Q["tier"] = np.select([(Q.shut == 0) & (Q.p >= .5), Q.p >= .5], [0, 1], 2)
A = P[(P.k >= 0) & P.foot].copy()     # headers and flicks are rarely a choice
ch = Q.loc[A.row]; A["cp"], A["cv"], A["cev"] = ch.p.values, ch.v.values, ch.ev.values
be = Q[Q.off == 0].sort_values(["tier", "ev"], ascending=[True, False]).drop_duplicates("pid").set_index("pid"); A = A.join(be[["j", "p", "v", "ev", "tier"]].add_prefix("b"))

# Keeping the ball. Recommended when no tier 0 pass exists, or when the ball is worth more where it is.
X = A[[c for c in A if c.startswith("h_")]].rename(columns=lambda c: c[2:]).astype(float); A["hp"] = hc.predict_proba(X)[:, 1]
n, m = GL.shape; loss = GL[np.clip((A.x / 120 * n).astype(int), 0, n - 1), np.clip(((40 - (A.y - 40).abs()) / 80 * m).astype(int), 0, m - 1)]
A["hev"] = A.hp * hv.predict(X) - (1 - A.hp) * loss
A["hold"] = A.hev; A["sev"] = load("shot_model.pkl").predict(A[[c for c in A if c.startswith("s_")]].rename(columns=lambda c: c[2:]).astype(float))
# A shot is only on offer from a clear chance. Below 10 per 100 the shots we learned from were picked by the shooter, so they flatter an average moment.
MIN_SHOT = .10
A["shoot"] = (A.sev >= MIN_SHOT) & (A.sev > A.hold); A["hev"] = np.where(A.shoot, A.sev, A.hold)          # value of the player on the ball
A["why"] = np.where(A.btier != 0, "closed", np.where(A.hev > A.bev, "worth", "")); A["keep"] = A.why != ""; A["shoot"] &= A.keep
A["rev"] = np.where(A.keep, A.hev, A.bev); A["regret"] = (A.rev - A.cev).clip(lower=0); A["net"] = A.made - A.conc
R["recommendation"] = dict(open_pass=round(float((~A.keep).mean()), 3), keep_closed=round(float((A.why == "closed").mean()), 3), keep_worth_more=round(float((A.why == "worth").mean()), 3), of_which_shoot=round(float(A.shoot.mean()), 4))

# Does it matter? Same situation quality (decile of the recommended value): did passes close to the recommendation bring more?
A["sit"] = pd.qcut(A.rev, 10, labels=False); r = A.groupby("sit").regret.rank(pct=True); A["grp"] = np.where(r <= 1 / 3, "near best", np.where(r > 2 / 3, "far from best", "middle"))
R["outcome_all"] = {k: round(float(v), 5) for k, v in A.groupby(["sit", "grp"]).net.mean().unstack().mean().items()}
H = A[A.sit >= 8]; e = H.groupby("grp").net.agg(["mean", "size"]); um = H.mid.unique()
G = {k: d.set_index("mid").net.groupby(level=0).agg(["sum", "size"]).reindex(um, fill_value=0).values for k, d in H.groupby("grp")}
J = rng.integers(0, len(um), (4000, len(um))); mean = lambda k: G[k][J, 0].sum(1) / G[k][J, 1].sum(1)
R["outcome_top20"] = {k: dict(net=round(float(v["mean"]), 5), n=int(v["size"])) for k, v in e.iterrows()}
R["outcome_top20_diff_ci"] = [round(float(x), 5) for x in np.percentile(mean("near best") - mean("far from best"), [2.5, 97.5])]
R["promised_vs_got"] = [[round(float(a), 5), round(float(b), 5)] for a, b in A.groupby(pd.qcut(A.cev, 10, labels=False))[["cev", "net"]].mean().values]
json.dump(R, open(out + "/report.json", "w"), indent=1); print(json.dumps({k: R[k] for k in ("recommendation", "outcome_top20", "outcome_top20_diff_ci")}, indent=1))
A.to_pickle(out + "/audit.pkl"); Q.to_pickle(out + "/scored.pkl")
