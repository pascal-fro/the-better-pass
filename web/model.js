// Browser version of pipeline/extract.py (option_features) and the two trained models.
// Positions are [x, y] on a 120 x 80 pitch, attacking towards x = 120. Opponents: [x, y, isKeeper].
(function (root) {
  const run = (m, x) => { let s = m.base; for (const [f, v, l, r] of m.trees) { let i = 0; while (f[i] >= 0) i = x[f[i]] <= v[i] ? l[i] : r[i]; s += v[i]; } return s; };
  const hyp = Math.hypot, byDesc = (a, b) => b - a;
  // Funnel: near the passer an opponent must stand almost in the lane, further along he has time to run to the ball.
  const reach = a => Math.min(.75 + .15 * a, 4);
  // Opponents who close the lane from ball to receiver.
  function closers(ball, to, opps) { const dx = to[0] - ball[0], dy = to[1] - ball[1], L = hyp(dx, dy) || 1; return opps.filter(o => { const x = o[0] - ball[0], y = o[1] - ball[1], a = (x * dx + y * dy) / L; return a > 0 && a < L && Math.abs(x * dy - y * dx) / L < reach(a); }); }
  // Outline of the funnel, in pitch coordinates.
  function funnel(ball, to) { const dx = to[0] - ball[0], dy = to[1] - ball[1], L = hyp(dx, dy) || 1, ux = dx / L, uy = dy / L, at = (a, s) => [ball[0] + ux * a - uy * s * reach(a), ball[1] + uy * a + ux * s * reach(a)], stops = [0, ...(L > 21.67 ? [21.67] : []), L]; return [...stops.map(a => at(a, 1)), ...stops.reverse().map(a => at(a, -1))]; }
  function options(M, ball, mates, opps, pressed) {
    const [sx, sy] = ball, pd = Math.min(40, ...opps.map(o => hyp(o[0] - sx, o[1] - sy)));
    const xs = opps.map(o => o[0]).sort(byDesc), line = opps.some(o => o[2]) && xs.length > 1 ? xs[1] : xs[0];
    const at = M.value_features.map(f => M.features.indexOf(f));
    return mates.map(([x, y]) => {
      const dx = x - sx, dy = y - sy, dist = hyp(dx, dy) + 1e-6, ux = dx / dist, uy = dy / dist;
      const near = opps.map(o => hyp(o[0] - x, o[1] - y)).sort((a, b) => a - b); let lane = 20, n = 0, room = 20, rn = 0;
      for (const o of opps) { const a = (o[0] - sx) * ux + (o[1] - sy) * uy, p = Math.abs((o[0] - sx) * uy - (o[1] - sy) * ux); if (a > 1 && a < dist) { lane = Math.min(lane, p); if (p < 3) n++; }
        if (a > 0 && a < dist) { const r = p - reach(a); room = Math.min(room, r); if (r < 0) rn++; } }
      const f = [dist, dx, Math.abs(dy), x, Math.abs(y - 40), hyp(120 - x, 40 - y), Math.min(near[0], 40), Math.min(near[1] ?? 40, 40), lane, n, opps.filter(o => o[0] > x).length, pd, sx, Math.abs(sy - 40), +!!pressed, room, rn];
      const p = 1 / (1 + Math.exp(-run(M.arrive, f))), v = Math.exp(run(M.value, at.map(i => f[i])));
      const g = M.loss, gx = Math.max(0, Math.min(g.length - 1, Math.trunc(x / 120 * g.length))), gy = Math.max(0, Math.min(g[0].length - 1, Math.trunc(y / 80 * g[0].length)));
      return { p, v, ev: p * v - (1 - p) * g[gx][gy], shut: rn > 0, off: x > Math.max(60, sx, line) + 0.5 };
    });
  }
  // Same rule as the match review. 0: open lane, 1: every lane is closed but this pass more likely than not arrives, 2: the rest.
  // A lane is closed when an opponent stands inside the funnel between ball and receiver.
  const tier = q => q.p < .5 ? 2 : q.shut ? 1 : 0;
  function best(o) { let b = -1; o.forEach((q, i) => { if (q.off) return; const d = b < 0 ? -1 : tier(q) - tier(o[b]); if (d < 0 || (d === 0 && q.ev > o[b].ev)) b = i; }); return b; }
  // Keeping the ball: same formula as a pass. Features as in pipeline/hold.py.
  function holdScore(M, f) {
    const p = 1 / (1 + Math.exp(-run(M.keep, f))), v = Math.exp(run(M.keep_value, f)), g = M.loss;
    const gx = Math.max(0, Math.min(g.length - 1, Math.trunc(f[0] / 120 * g.length))), gy = Math.max(0, Math.min(g[0].length - 1, Math.trunc((40 - f[1]) / 80 * g[0].length)));
    return { p, v, ev: p * v - (1 - p) * g[gx][gy] };
  }
  function hold(M, ball, opps, pressed, opts) {
    const [sx, sy] = ball, gx = 120 - sx, gy = 40 - sy, L = hyp(gx, gy) + 1e-6, d = opps.map(o => hyp(o[0] - sx, o[1] - sy)).sort((a, b) => a - b); let front = 40;
    for (const o of opps) { const x = o[0] - sx, y = o[1] - sy, a = (x * gx + y * gy) / L; if (a > 0 && Math.abs(x * gy - y * gx) / L < 3) front = Math.min(front, a); }
    return holdScore(M, [sx, Math.abs(sy - 40), hyp(gx, gy), Math.min(d[0], 40), Math.min(d[1] ?? 40, 40), d.filter(q => q < 5).length, opps.filter(o => o[0] > sx).length, front, opts.filter(q => !q.off && !q.shut).length, +!!pressed]);
  }
  // A shot from here, same features as pipeline/extract.py shot_features. No goalkeeper on the board: he is assumed on his line.
  function shot(M, ball, opps, pressed) {
    const [sx, sy] = ball, k = opps.find(o => o[2]) || [118.5, 40], g = [120 - sx, 40 - sy], L = hyp(...g) + 1e-6, a = [120 - sx, 36 - sy], b = [120 - sx, 44 - sy], cr = (u, v) => u[0] * v[1] - u[1] * v[0];
    let n = 0, bd = 40, near = 40;
    for (const o of opps) { if (o[2]) continue; const r = [o[0] - sx, o[1] - sy], d = hyp(...r); near = Math.min(near, d); if (r[0] > 0 && cr(r, a) <= .5 * hyp(...a) && cr(r, b) >= -.5 * hyp(...b)) { n++; bd = Math.min(bd, d); } }
    const kr = [k[0] - sx, k[1] - sy];
    return Math.exp(run(M.shoot, [L, Math.abs(Math.atan2(cr(a, b), a[0] * b[0] + a[1] * b[1])), n, bd, near, Math.min(hyp(...kr), 40), Math.min(Math.abs(cr(kr, g)) / L, 10), Math.min(120 - k[0], 30), 120 - sx, +!!pressed]));
  }
  // The player on the ball: keep it, or shoot if it is a clear chance (10 per 100 or more) and worth more than keeping it.
  function onBall(M, ball, opps, pressed, opts) { const h = hold(M, ball, opps, pressed, opts), s = shot(M, ball, opps, pressed), go = s >= .1 && s > h.ev; return { p: h.p, hold: h.ev, shot: s, shoot: go, ev: go ? s : h.ev }; }
  // Stay on the ball when no open pass is on, or when the ball is worth more where it is. Returns { keep, why, pass }.
  function decide(opts, h) {
    const b = best(opts); if (b < 0 || tier(opts[b]) > 0) return { keep: true, why: "closed", pass: b };
    return h.ev > opts[b].ev ? { keep: true, why: "worth", pass: b } : { keep: false, pass: b };
  }
  root.PassModel = { options, best, tier, hold, holdScore, shot, onBall, decide, closers, funnel };
})(typeof module === "undefined" ? self : module.exports);
