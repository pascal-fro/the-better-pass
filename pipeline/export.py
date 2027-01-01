"""Pick the biggest missed passes per held-out match and write web/data.json."""
import json, sys, pickle, shutil
import numpy as np, pandas as pd
from scipy.stats import beta
d360, out, web = sys.argv[1:4]; PER_TEAM = 6
A = pd.read_pickle(out + "/audit.pkl"); Q = pd.read_pickle(out + "/scored.pkl"); meta = pickle.load(open(out + "/surf.pkl", "rb"))["meta"]
R = json.load(open(out + "/report.json")); QG = dict(tuple(Q.groupby("pid")))
f2 = lambda a: [round(float(v), 3) for v in a]
def kind(x, y, bx, by):
    box = bx >= 102 and 18 <= by <= 62
    if box and bx < x - 1: return "Pull-back into the box"
    if box: return "Ball into the box"
    if abs(by - y) > 30: return "Switch of play"
    if bx > x + 5: return "Forward pass"
    return "Lay-off"
def short(t): return t.replace(" Women's", "").replace("WNT ", "").removesuffix(" W").strip()
def nicknames(mid):   # the name people know: Jules Koundé, not Jules Olivier Koundé
    try: return {p["player_name"]: p.get("player_nickname") or p["player_name"] for t in json.load(open(f"{d360}/lineups/{mid}.json")) for p in t["lineup"]}
    except OSError: return {}
M = []
for mid, a in A.groupby("mid"):
    ev = {e["id"]: e for e in json.load(open(f"{d360}/events/{mid}.json"))}; fr = {f["event_uuid"]: f for f in json.load(open(f"{d360}/three-sixty/{mid}.json"))}
    nick = nicknames(mid); mo = []; a = a[(a.rev >= .03) & (a.x >= 60) & (a.regret >= .01) & (~a.keep | a.control)].sort_values("regret", ascending=False)
    used = {}      # keeping or shooting is only suggested to a player who had the ball under control
    for pid, r in a.iterrows():
        t = r.minute * 60 + r.second; u = used.setdefault(r.team, [])
        if len(u) >= PER_TEAM or any(abs(t - q) < 10 for q in u): continue
        q = QG[pid]; b = None if r.keep else q[q.j == r.bj].iloc[0]
        if b is not None and b.mx < 60: continue
        u.append(t); ff = fr[r.uid]["freeze_frame"]
        mo.append(dict(t=int(r.minute), s=int(r.second), team=short(r.team), who=nick.get(r.player, r.player), from_=f2((r.x, r.y)), to=f2((r.ex, r.ey)), ok=bool(r.ok), pr=bool(ev[r.uid].get('under_pressure')), kind=("Keep it and shoot" if r.shoot else "Keep the ball") if r.keep else kind(r.x, r.y, b.mx, b.my),
            k=int(r.k), b=-1 if np.isnan(r.bj) else int(r.bj), why=r.why, keep=[round(float(r.hp), 2), round(float(r.hev), 3), int(r.shoot)], gain=round(float(r.regret), 3), opt=[[*f2((o.mx, o.my)), round(float(o.p), 2), round(float(o.v), 3), round(float(o.ev), 3), int(o.off), int(o.shut)] for o in q.itertuples()],
            opp=[[*f2(p["location"]), int(p["keeper"])] for p in ff if not p["teammate"]]))
    m = meta[mid]; M.append(dict(id=int(mid), comp="Euro 2024" if m["season"] == "2024" else "Women's Euro 2025", date=m["date"], stage=m["stage"], home=short(m["home"]), away=short(m["away"]), score=[m["hs"], m["as_"]], moments=sorted(mo, key=lambda z: (z["t"], z["s"]))))
M.sort(key=lambda m: m["date"], reverse=True)
A["comp"] = ["Euro 2024" if meta[m]["season"] == "2024" else "Women's Euro 2025" for m in A.mid]
H = A[A.sit >= 8].assign(good=lambda d: d.grp == "near best"); T = []
for (c, t), d in H.groupby(["comp", "team"]):
    g, n = int(d.good.sum()), len(d); lo, hi = beta.ppf([.1, .9], g + .5, n - g + .5)
    T.append(dict(comp=c, team=short(t), rate=round(g / n, 3), lo=round(float(lo), 3), hi=round(float(hi), 3), n=n, matches=int(d.mid.nunique())))
T.sort(key=lambda t: -t["rate"])
FEATURED = [['3941017-94-17', 'Declan Rice'], ['3942752-39-44', 'Jules Koundé'], ['4018356-9-55', 'Mariona Caldentey'], ['4018355-64-13', 'Ella Toone'], ['3942227-27-22', 'Bukayo Saka']]  # [match-minute-second, button label], chosen by eye
R['kinds'] = {k: int(v) for k, v in pd.Series([o['kind'] for m in M for o in m['moments']]).value_counts().items()}
json.dump(dict(featured=FEATURED, matches=M, teams=T, report=R), open(web + "/data.json", "w"), ensure_ascii=False, separators=(",", ":"))
shutil.copy(out + '/model.json', web); shutil.copy(out + '/hold_cases.json', web + '/../tests')
json.dump(R, open(web + '/../report.json', 'w'), indent=1)
k = pd.Series([o["kind"] for m in M for o in m["moments"]]); print(len(M), "matches", len(k), "moments"); print(k.value_counts()); print(min(len(m["moments"]) for m in M))
