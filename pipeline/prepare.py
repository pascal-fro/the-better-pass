"""Link the matches each step needs: 2015/16 top-five leagues for the grid, every match with a 360 frame for the models."""
import json, sys, pathlib
src, work = (pathlib.Path(p).resolve() for p in sys.argv[1:3]); d = src / "data"
for p in ("grid", "d360/events", "d360/three-sixty", "d360/lineups"): (work / p).mkdir(parents=True, exist_ok=True)
def link(a, b):
    if a.exists() and not b.exists(): b.symlink_to(a)
for f in d.glob("matches/*/*.json"):
    for m in json.loads(f.read_text()):
        if m["season"]["season_name"] == "2015/2016" and m["competition"]["competition_name"] in ("Premier League", "La Liga", "Serie A", "Ligue 1", "1. Bundesliga"):
            link(d / "events" / f"{m['match_id']}.json", work / "grid" / f"{m['match_id']}.json")
for f in d.glob("three-sixty/*.json"):
    link(f, work / "d360/three-sixty" / f.name); link(d / "events" / f.name, work / "d360/events" / f.name); link(d / "lineups" / f.name, work / "d360/lineups" / f.name)
