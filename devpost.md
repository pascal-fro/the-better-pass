# The better pass

**Elevator pitch:** See the better decision through the player's own eyes. Decision review and training for football coaches, video analysts and players.

## Inspiration
Football matches are decided by the smallest margins. One pass to the wrong team-mate, or one shot not taken, can end a tournament. We believe near-perfect decision-making wins competitions. Yet statistics only count what a player did, never what else was on. Video analysts have to find those moments by eye, match after match.

## What it does
**The better pass finds the moments where a better decision was open, and shows coach and player exactly what it was.**

- **Match review:** we analysed all 82 matches of Euro 2024 and Women's Euro 2025 and picked out 439 key moments. Every option has a value: each visible team-mate, keeping the ball, or shooting.
- **Player's eyes:** step into any moment in 3D. Stand on the ball, look around and judge the passing lanes from where the player stood, on a laptop or a phone.
- **Guess first:** hide the answer, choose, and learn at once whether you were right, what it was worth and who closed the lane.
- **Tactics board:** drag players and the ball to create your own situation, or change a real one. The best decision updates live, and one tap takes you inside it in 3D.

## How we built it
**1. We trained it on real football.** Our models learned from more than 338,000 real match actions in StatsBomb Open Data: 171,749 passes with the positions of all visible players, 129,635 situations in which a player kept or lost the ball, and 36,902 shots. Another 1.4 million actions taught a pitch grid what losing the ball costs in each zone.

**2. We applied it to the Euros.** Both tournaments were kept out of training, so every recommendation is for a match the models had never seen.

**3. We went one step further.** Coaches do not only review, they plan. So we brought the models into the browser and built a board for your own situations.

**4. Then we wanted to see what the player saw.** A pass that looks obvious from the stands can be hidden on the pitch. So we rebuilt every situation in 3D.

The advice follows football logic. An open lane comes before a risky one, even if that means the simple ball back. If nothing is on, keep the ball. From a clear chance, shoot.

## What we learned
- **Decisions show up in results.** In the most promising fifth of situations, passes close to our best option were followed by 2.7 net expected goals per 100, passes far from it by 1.4. That is about twice as much. It is an association, not proof of cause.
- **A passing lane is a funnel, not a strip.** With an opponent 1.5 to 3 yards beside the lane, 92% of passes arrived when that opponent was close to the passer, but only 84% when they stood further along, with time to reach the ball. Our model uses that shape.
- **Positions beat zones.** Once the model knows where the players stand, a classic pitch grid adds no measurable accuracy.

## Actionable impact
- **Video analysts** start with a short, ranked list per match instead of a blank timeline.
- **Coaches** see where a team left value behind. In 166 of the 439 moments, it was a ball into the box that was never played.
- **Players** practise decisions from their own point of view, without a headset and without extra load on the legs.

## Limits
The data shows only players inside the camera frame, and no body shape or running speed. The tool supports a coach's judgement and does not replace it.

## What's next
Loading a club's own tracking data, so that a team can review its last match the morning after.

**Try it:** https://pascal-fro.github.io/the-better-pass/
**Code:** https://github.com/pascal-fro/the-better-pass

**Built with:** Python, pandas, scikit-learn, JavaScript, SVG, Three.js, StatsBomb Open Data

*Built by pascal-fro. Data: StatsBomb Open Data. This project is not affiliated with StatsBomb.*
