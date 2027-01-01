# The better pass

Decision review for football coaches and players. It finds passes where a visible team-mate offered more, and draws the played pass and the better one on the pitch.

**Live demo: https://pascal-fro.github.io/the-better-pass/**

Built by [pascal-fro](https://github.com/pascal-fro) for the AQX Sports Analytics Data Bowl 5.0, with StatsBomb Open Data.

![Declan Rice's pass seen through the player's eyes](stills/1-rice.png)

## What it does
- 82 matches of Euro 2024 and Women's Euro 2025, up to six moments per team.
- For every visible team-mate: chance that the pass arrives, value if it does, cost if it does not.
- **"Player's eyes"**: every situation in 3D from the position of the player on the ball. Drag to look around, tap a team-mate or "Keep the ball". Works for real scenes and for situations you build.
- "Guess first" hides the answer, so players can choose before they see it.
- "Tactics board": build your own situation. Drag players and ball, or change a real situation, and the best pass is calculated live in the browser.
- Team comparison with uncertainty ranges.

## Method
1. **Arrival**: gradient boosting on distance, opponents near the lane, pressure and space around the receiver.
2. **Value**: expected goals in the 15 seconds after an arriving pass, from position and surrounding players.
3. **Cost of failure**: expected goals conceded after losing the ball there, from a 16 x 12 pitch grid.

`option value = P(arrives) * value - (1 - P(arrives)) * cost`

Training uses 336 matches up to May 2024. Both test tournaments are later. They hold 282,003 open-play passes; the models learn from the 171,749 with an identified receiver (see failed passes below). The grid uses 1,435,372 passes, dribbles and shots from separate 2015/16 league matches.
All test results are in [`report.json`](report.json).

4. **Keeping the ball**: the same formula for the player on the ball, trained on 129,635 carries, dribbles and tackles. Early losses count too, otherwise keeping it would look too safe. It is recommended when no open pass is on, or when it is worth more than the best open pass.

5. **Shooting**: expected goals from the shooter's distance, angle, defenders in the way and goalkeeper, trained on 36,902 open-play shots with the foot. On unseen shots its AUC is 0.77, StatsBomb's own model reaches 0.78. It counts only as a clear chance, 10 per 100 or more.

### Decisions
- **Open lane first**: a lane is closed when an opponent stands inside the funnel described below. An open lane with at least a 50% chance always wins. If there is none, the advice is to keep the ball.
- **Funnel**: half-width 0.75 yards + 0.15 per yard from the passer, at most 4 yards. Near the passer an opponent has no time to react, further along they can run to the ball. Among the shapes we compared, this one keeps the risk at its edge constant: 72 to 74% of passes arrive there at every distance. Inside the funnel 53% arrive, outside 93% (training matches, attacking half, `pipeline/funnel.py`). A fixed 2-yard strip separated arrived from failed passes less well.
- **Monotone arrival model**: more space never lowers the chance and one more defender in the lane never raises it. This cost 0.002 log loss.
- **16 x 12 grid**: on training matches a finer grid improved prediction by about 1% at most, a 6 x 4 grid lost 12%.
- **No grid in the value model**: once player positions are known, it brought no measurable gain.
- **Failed passes**: the event data has no intended receiver. It is inferred from the ball's direction with one rule for all passes. Failed passes are matched less often, so training is reweighted to the true mix.

### Limits
Players outside the camera frame are missing. The outcome comparison is an association, not proof that the other pass would have worked. Body shape, runs and the passer's view are not in the data; the 3D view draws poses generically and turns everyone to the ball. Fifteen seconds gives little credit to calm possession.

## Run
```
pip install -r requirements.txt
git clone --depth 1 https://github.com/hudl/open-data.git
python pipeline/prepare.py open-data work
python pipeline/extract.py work/grid work/d360 work/out
python pipeline/train.py open-data/data/matches work/out
python pipeline/funnel.py work/d360 work/out
python pipeline/hold.py work/d360 work/out
python pipeline/shoot.py work/grid work/d360 work/out
python pipeline/score.py work/out
python pipeline/export.py work/d360 work/out web
python -m http.server -d web
```
The app itself needs only the `web` folder and works on GitHub Pages. The `index.html` in the root forwards to it.

## Tests
```
python -m pytest tests
node tests/parity.js   # browser model gives the same numbers as Python
node tests/rule.js     # open lane first, risk only when all are closed
node tests/hold.js     # keeping the ball: same as Python, rule holds
node tests/sense.js    # a defender in the lane or tight marking lowers the pass
```

## The page
`web/index.html` holds the structure, `web/style.css` the design and `web/app.js` the behaviour. No build step. Four tabs: match review, tactics board, teams, evidence. Orange is reserved for the better decision. A four-step tutorial opens on the first visit; the Tutorial button in the header shows it again.

## 3D view
`web/pitch3d.js` only draws the scene and reports taps. Values and advice come from the same code as the view from above, so both always agree. It uses [Three.js](https://threejs.org) r128 (MIT licence), included as `web/three.min.js`, and loads after the page. Without WebGL the page falls back to the view from above.

## Data and licence
Data: StatsBomb Open Data, https://github.com/hudl/open-data. Their user agreement applies to the data, which is not covered by the licence of this code. The raw files are not included; `web/data.json` holds only the analysed moments. This project is not affiliated with StatsBomb.

Code: MIT, see [`LICENSE`](LICENSE).
