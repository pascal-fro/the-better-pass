"""Turn StatsBomb events + 360 frames into two tables.

grid.npy     : every on-ball action of the grid seasons (x, y, xG made next 15 s, lost?, end x, end y, xG conceded next 15 s)
passes/opts  : every open-play pass with a 360 frame, and one row per visible team-mate

Coordinates: 120 x 80, the acting team always attacks towards x = 120.
"""
import json, os, sys, glob
import numpy as np, pandas as pd
from multiprocessing import Pool

HORIZON = 15  # seconds
SET_PIECES = {"Corner", "Free Kick", "Goal Kick", "Kick Off", "Throw-in"}
OPT = ["dist", "dx", "dy", "tx", "ty", "goal_dist", "near1", "near2", "lane", "lane_n", "ahead", "press_d", "sx", "sy", "pressed", "room", "room_n"]
HOLD = ["sx", "sy", "goal_dist", "press1", "press2", "close5", "ahead", "front", "open", "pressed"]


REACH0, REACH1, REACH_MAX = .75, .15, 4.   # the funnel, see funnel.py


def reach(along):
    """How far from the line (yards) an opponent can still cut out a pass, by distance from the passer."""
    return np.minimum(REACH0 + REACH1 * along, REACH_MAX)


def load(path):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError) as e:
        print("skipped", path, e, file=sys.stderr)


def future_xg(ev):
    """(made, conceded) xG in the next HORIZON seconds of the same half, penalties excluded."""
    t = [e["minute"] * 60 + e["second"] for e in ev]
    shots = [(i, ev[i]["period"], t[i], ev[i]["team"]["id"], ev[i]["shot"]["statsbomb_xg"]) for i in range(len(ev))
             if ev[i]["type"]["name"] == "Shot" and ev[i]["shot"]["type"]["name"] != "Penalty"]
    def f(i, own=True):
        a = b = 1.0
        for j, p, ts, team, xg in shots:
            if p == ev[i]["period"] and (j > i or (own and j == i)) and 0 <= ts - t[i] <= HORIZON:
                if team == ev[i]["team"]["id"]: a *= 1 - xg
                else: b *= 1 - xg
        return 1 - a, 1 - b
    return f


def grid_rows(path):
    ev = load(path)
    if not ev: return []
    f = future_xg(ev); out = []
    for i, e in enumerate(ev):
        k = e["type"]["name"]
        if k not in ("Pass", "Shot", "Dribble"): continue
        if k == "Pass" and e["pass"].get("type", {}).get("name") in SET_PIECES: continue
        if k == "Shot" and e["shot"]["type"]["name"] != "Open Play": continue
        lost = k == "Pass" and e["pass"].get("outcome", {}).get("name") in ("Incomplete", "Out", "Pass Offside")
        end = e["pass"]["end_location"] if k == "Pass" else e["location"]
        out.append((*e["location"][:2], f(i)[0], lost, *end[:2], f(i)[1]))
    return out


def option_features(s, pressed, mates, opps, keeper_seen):
    """One feature row per team-mate. s = passer position."""
    d = mates - s; dist = np.hypot(*d.T) + 1e-6
    if len(opps):
        do = np.linalg.norm(mates[:, None] - opps[None], axis=2); so = np.sort(do, 1)
        n1, n2 = so[:, 0], so[:, 1] if so.shape[1] > 1 else np.full(len(mates), 40.)
        rel = opps[None] - s; u = d / dist[:, None]
        along = (rel * u[:, None]).sum(2); perp = np.abs(rel[..., 0] * u[:, None, 1] - rel[..., 1] * u[:, None, 0])
        inlane = (along > 1) & (along < dist[:, None])
        lane = np.where(inlane, perp, 20.).min(1); lane_n = (inlane & (perp < 3)).sum(1)
        # closed lane: an opponent stands inside the funnel, narrow at the passer and wider further along the lane
        room = np.where((along > 0) & (along < dist[:, None]), perp - reach(along), 20.); room_n = (room < 0).sum(1); shut = room_n > 0; room = np.minimum(room.min(1), 20)
        ahead = (opps[None, :, 0] > mates[:, None, 0]).sum(1); pd_ = np.linalg.norm(opps - s, axis=1).min()
        xs = np.sort(opps[:, 0])[::-1]
        line = xs[1] if keeper_seen and len(xs) > 1 else xs[0]
    else:
        n1 = n2 = np.full(len(mates), 40.); lane = np.full(len(mates), 20.); room = np.full(len(mates), 20.); lane_n = ahead = shut = room_n = np.zeros(len(mates)); pd_ = 40.; line = 120
    off = mates[:, 0] > max(60, s[0], line) + 0.5
    F = np.c_[dist, d[:, 0], np.abs(d[:, 1]), mates[:, 0], np.abs(mates[:, 1] - 40), np.hypot(120 - mates[:, 0], 40 - mates[:, 1]),
              np.minimum(n1, 40), np.minimum(n2, 40), lane, lane_n, ahead, np.full(len(mates), min(pd_, 40)),
              np.full(len(mates), s[0]), np.full(len(mates), abs(s[1] - 40)), np.full(len(mates), pressed), room, room_n]
    return F, off, shut


SHOT = ["goal_dist", "angle", "blockers", "block_d", "near1", "gk_d", "gk_off", "gk_out", "gx", "pressed"]


def shot_features(s, pressed, field, keeper):
    """field = opponents without the goalkeeper. If the keeper is not in the picture, he is assumed on his line."""
    k = np.array(keeper if keeper is not None else (118.5, 40.), float); goal = np.array([120., 40.]) - s; L = np.hypot(*goal) + 1e-6
    p1, p2 = np.array([120., 36.]) - s, np.array([120., 44.]) - s
    ang = abs(np.arctan2(p1[0] * p2[1] - p1[1] * p2[0], p1 @ p2)); cr = lambda a, b: a[..., 0] * b[1] - a[..., 1] * b[0]
    n, bd, near = 0, 40., 40.
    if len(field):
        r = field - s; side = (cr(r, p1) <= .5 * np.hypot(*p1)) & (cr(r, p2) >= -.5 * np.hypot(*p2)) & (r[:, 0] > 0)   # triangle to both posts, half a yard wider
        d = np.hypot(*r.T); n = int(side.sum()); bd = float(np.where(side, d, 40.).min()); near = float(min(d.min(), 40))
    kr = k - s; return [L, ang, n, bd, near, min(np.hypot(*kr), 40), min(abs(kr[0] * goal[1] - kr[1] * goal[0]) / L, 10), min(120 - k[0], 30), 120 - s[0], int(pressed)]


def hold_features(s, pressed, mates, opps, keeper_seen):
    d = np.sort(np.linalg.norm(opps - s, axis=1)); goal = np.array([120., 40.]) - s; L = np.hypot(*goal) + 1e-6
    rel = opps - s; a = rel @ goal / L; p = np.abs(rel[:, 0] * goal[1] - rel[:, 1] * goal[0]) / L
    front = np.where((a > 0) & (p < 3), a, 40.).min()          # first opponent on the way to goal
    n = 0
    if len(mates): _, off, shut = option_features(s, pressed, mates, opps, keeper_seen); n = int((~off & (shut == 0)).sum())
    return [s[0], abs(s[1] - 40), np.hypot(120 - s[0], 40 - s[1]), min(d[0], 40), min(d[1], 40), int((d < 5).sum()), int((opps[:, 0] > s[0]).sum()), min(front, 40), n, int(pressed)]


def intended(s, end, mates):
    """Index of the team-mate the pass was aimed at, by direction only.

    Same rule for completed and failed passes, so the rule itself cannot leak the outcome.
    A failed pass usually stops short, so stopping short is cheap and overshooting is not."""
    v = end - s; L = np.hypot(*v)
    if L < 2 or not len(mates): return -1
    r = mates - s; along = r @ v / L; perp = np.abs(r[:, 0] * v[1] - r[:, 1] * v[0]) / L
    # closeness decides between team-mates on the same line; the angle decides whether anyone was aimed at
    cost = perp + 0.5 * np.maximum(0, L - along) + 0.1 * np.maximum(0, along - L); cost[along < 1] = 99
    k = int(cost.argmin())
    return k if along[k] >= 1 and perp[k] < max(4, 0.2 * along[k]) and along[k] > 0.6 * L else -1


def pass_rows(a):
    evp, frp = a; ev, fr = load(evp), load(frp)
    if not ev or not fr: return [], [], []
    frames = {f["event_uuid"]: f for f in fr}; f = future_xg(ev); mid = int(os.path.basename(evp)[:-5]); P, O, M = [], [], []
    teams = {e["team"]["name"] for e in ev}
    for i, e in enumerate(ev):
        if e["type"]["name"] != "Pass" or e["id"] not in frames: continue
        q = e["pass"]
        if q.get("type", {}).get("name") in SET_PIECES or q.get("outcome", {}).get("name") in ("Unknown", "Injury Clearance"): continue
        ff = frames[e["id"]]["freeze_frame"]
        ff = [dict(p, location=[round(c, 3) for c in p["location"]]) for p in ff]   # same precision as the exported situations
        mates = np.array([p["location"] for p in ff if p["teammate"] and not p["actor"] and not p["keeper"]], float).reshape(-1, 2)
        opps = np.array([p["location"] for p in ff if not p["teammate"]], float).reshape(-1, 2)
        if len(mates) < 2 or len(opps) < 3: continue
        s, end = np.round(np.array(e["location"][:2], float), 3), np.array(q["end_location"][:2], float)
        ks = any(p["keeper"] and not p["teammate"] for p in ff)
        F, off, shut = option_features(s, bool(e.get("under_pressure")), mates, opps, ks); k = intended(s, end, mates)
        near = int(np.linalg.norm(mates - end, axis=1).argmin()); made, conc = f(i, False); pid = len(P)
        P.append((mid, e["id"], e["team"]["name"], next(iter(teams - {e["team"]["name"]}), ""), e["player"]["name"], e["period"], e["minute"], e["second"], *s, *end,
                  "outcome" not in q, k, near, float(np.linalg.norm(mates[near] - end)), made, conc, e["play_pattern"]["name"], q.get("body_part", {}).get("name") in ("Right Foot", "Left Foot"),
                  # had the ball under control: carried it for at least half a second before the pass
                  any(c["type"]["name"] == "Carry" and c.get("player", {}).get("id") == e["player"]["id"] and c["duration"] >= .5 for c in ev[max(0, i - 6):i]), *hold_features(s, bool(e.get("under_pressure")), mates, opps, ks),
                  *shot_features(s, bool(e.get("under_pressure")), np.array([p["location"] for p in ff if not p["teammate"] and not p["keeper"]], float).reshape(-1, 2), next((p["location"] for p in ff if p["keeper"] and not p["teammate"]), None))))
        O.append(np.c_[np.full(len(F), pid), np.arange(len(F)), off, shut, mates, F])
    return P, O, mid


if __name__ == "__main__":
    grid_dir, d360, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
    pairs = [(p, p.replace("/events/", "/three-sixty/")) for p in sorted(glob.glob(d360 + "/events/*.json"))]
    with Pool(4) as pool:
        P, O, n = [], [], 0
        for p, o, _ in pool.imap(pass_rows, pairs, 4):
            for t in o: t[:, 0] += n
            P += p; O += o; n += len(p)
        g = None if os.path.exists(out + "/grid.npy") else [r for x in pool.imap_unordered(grid_rows, sorted(glob.glob(grid_dir + "/*.json")), 8) for r in x]
    if g is not None: np.save(out + "/grid.npy", np.array(g, "f4"))
    pd.DataFrame(P, columns="mid uid team opp player period minute second x y ex ey ok k near near_d made conc pattern foot control".split() + ["h_" + c for c in HOLD] + ["s_" + c for c in SHOT]).to_pickle(out + "/passes.pkl")
    pd.DataFrame(np.vstack(O), columns=["pid", "j", "off", "shut", "mx", "my"] + OPT).to_pickle(out + "/opts.pkl")
    print("passes", len(P), "options", sum(map(len, O)))
