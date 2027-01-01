// The page: match review, tactics board, teams and evidence. Values and advice come from data.json and model.js.
{
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), per = v => (v * 100).toFixed(1).replace(/^-0\.0$/, '0.0');
const NAMES = 'ABCDEFGHIJ', ORANGE = '#f5861f', INK = '#151917';
let D, ms = [], cur = 0, now = null /* the moment on the pitch, may be missing from the list: then cur is -1 */, src = 'top', side = '', quiz = false, guess = null, sel = null, tcomp, view = 'review';
const hide = () => quiz && guess === null, comma = n => n.toLocaleString('en');

// ---------- drawing on the pitch from above ----------
const X = p => p[1], Y = p => 120.5 - p[0];
function arrow(a, b, color, dash) {
  const dx = X(b) - X(a), dy = Y(b) - Y(a), l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, ex = X(b) - ux * 2, ey = Y(b) - uy * 2;
  return `<line x1="${X(a) + ux * 1.9}" y1="${Y(a) + uy * 1.9}" x2="${ex - ux * 1.6}" y2="${ey - uy * 1.6}" stroke="${color}" stroke-width="${dash ? .5 : .8}" ${dash ? 'stroke-dasharray="1.3 1"' : ''}/><path d="M${ex} ${ey}L${ex - ux * 2.2 - uy * 1.2} ${ey - uy * 2.2 + ux * 1.2}L${ex - ux * 2.2 + uy * 1.2} ${ey - uy * 2.2 - ux * 1.2}Z" fill="${color}"/>`;
}
const funnel = (a, b, shut) => `<path d="M${PassModel.funnel(a, b).map(p => X(p) + ' ' + Y(p)).join('L')}Z" fill="${shut ? '#ffa79d' : '#fff'}" fill-opacity=".3" pointer-events="none"/>`;
const ring = p => `<circle cx="${X(p)}" cy="${Y(p)}" r="2.9" fill="none" stroke="${ORANGE}" stroke-width=".7"/>`;
// The tag goes above the player, or below if someone stands there
function tag(p, text, fill, others = []) { const w = text.length * 1.2 + 1.8, x = Math.min(79.5 - w, Math.max(.5, X(p) - w / 2)), busy = d => others.some(q => q !== p && Math.abs(X(q) - X(p)) < w / 2 + 1.8 && Math.abs(Y(q) - Y(p) - d) < 3.4), y = Y(p) < 7 || (busy(-4.3) && !busy(4.3)) ? Y(p) + 2.6 : Y(p) - 6; return `<g pointer-events="none"><rect x="${x}" y="${y}" width="${w}" height="3.4" rx=".8" fill="${fill}"/><text x="${x + w / 2}" y="${y + 2.5}" text-anchor="middle" font-size="2.3" font-weight="600" fill="${INK}">${text}</text></g>`; }
const under = (p, text, dim) => `<text x="${X(p)}" y="${Y(p) + 4.3}" text-anchor="middle" font-size="2.1" font-weight="500" fill="#fff" ${dim ? 'fill-opacity=".72"' : ''} pointer-events="none">${text}</text>`;
function field() {
  let s = '<rect x="-60" y="-20" width="200" height="110" fill="var(--grass)"/>'; for (let i = 0; i < 6; i += 2) s += `<rect x="0" y="${.5 + i * 10}" width="80" height="10" fill="var(--grass-2)"/>`;
  return s + '<g fill="none" stroke="#ffffff8c" stroke-width=".25"><rect x=".15" y=".5" width="79.7" height="60"/><rect x="18" y=".5" width="44" height="18"/><rect x="30" y=".5" width="20" height="6"/><path d="M32 18.5a10 10 0 0 0 16 0M30 60.5a10 10 0 0 1 20 0"/><path d="M36 .5V0H44V.5" stroke-width=".6"/></g><circle cx="40" cy="12.5" r=".35" fill="#ffffff8c"/>';
}
const dot = (fill, stroke, text, ink) => `<circle r="3.2" fill="transparent"/><circle class="d" r="1.75" fill="${fill}" stroke="${stroke}" stroke-width="${stroke === ORANGE ? .7 : .2}"/>${text ? `<text y=".75" text-anchor="middle" font-size="2.1" font-weight="600" fill="${ink}" pointer-events="none">${text}</text>` : ''}`;
const ballDot = '<circle r=".75" fill="#151917" pointer-events="none"/>';

// Long names lose the first name in the headline: J. Rytting-Kaneryd. The list shows them in full.
const brief = n => { if (n.length <= 18) return n; const w = n.split(' '), s = `${n[0]}. ${w.slice(1).join(' ')}`; return s.length <= 18 ? s : `${n[0]}. ${w.at(-1)}`; };
// Headlines always take two lines, so the pitch below never moves
const title = (id, a, b, tone = '') => { $(id).innerHTML = `<span class="${tone}">${esc(a)}</span><span>${esc(b)}</span>`; };

// ---------- one wording for 2D and 3D. r: passes, h: player on the ball ----------
const act = (i, h) => i === 'b' ? (h.shoot ? 'keep it and shoot' : 'keep the ball') : 'pass to ' + NAMES[i], cap = s => s[0].toUpperCase() + s.slice(1);
function judge(r, h, right, g) {   // the answer after a guess: [tone, head, explanation]
  const val = i => i === 'b' ? h.ev : r[i].ev, best = `${act(right, h)}, ${per(val(right))}`, q = g === 'b' ? null : r[g];
  if (g === right) return ['ok', 'Right decision', `${cap(best)} per 100`];
  if (q && q.off) return ['no', 'Offside', `Better: ${best}`];
  if (q && (q.shut || q.p < .5)) return ['no', 'Too risky', `${q.shut ? 'An opponent closes the lane' : 'It arrives only ' + Math.round(q.p * 100) + '% of the time'}. Better: ${best}`];
  return val(right) - val(g) < .005 ? ['ok', 'Good decision', `${per(val(g))} per 100, almost as good as the best: ${best}`] : ['no', 'Not the best decision', `${per(val(g))} per 100. Better: ${best}`];
}
function verdict(r, h, right, hidden, g, s, played) {
  if (hidden) return '<b>What would you do?</b> Tap a team-mate or keep the ball';
  if (g !== null) { const [tone, head, text] = judge(r, h, right, g); return `<b class="${tone}">${head}.</b> ${text}`; }
  const val = i => i === 'b' ? h.ev : r[i].ev, best = `<b>Best: ${act(right, h)}, ${per(val(right))}.</b>`;
  if (s !== null && s !== right) return `${best} ${s === 'b' ? 'Keeping it' : 'Player ' + NAMES[s]}: ${s !== 'b' && r[s].off ? 'offside' : per(val(s)) + (s !== 'b' && r[s].shut ? ', lane closed' : '')}`;
  return `<span class="fs">${best}${played !== null ? ` Played: ${NAMES[played]}, ${per(val(played))}` : ''}</span><span class="nf">Drag to look around, tap a player to compare</span>`;
}
// Every option in one list, best first
function options(r, h, right, chosen, hidden, own) {
  const row = (i, disc, name, note, value, cls) => `<li><button data-p="${i}" class="${cls}" aria-pressed="${chosen === i}"><span class="disc">${disc}</span><span class="n">${name}<span class="meta">${note}</span></span><span class="num">${value}</span></button></li>`;
  if (hidden) return r.map((q, i) => row(i, NAMES[i], 'Pass to ' + NAMES[i], '', '', '')).join('') + row('b', '●', 'Keep the ball', 'Dribble, shield or shoot', '', '');
  const rank = i => i === right ? -1 : i === 'b' ? 0 : r[i].off ? 3 : r[i].shut ? 2 : r[i].p < .5 ? 1 : 0, val = i => i === 'b' ? h.ev : r[i].ev;
  return [...r.keys(), 'b'].sort((a, b) => rank(a) - rank(b) || val(b) - val(a)).map(i => {
    if (i === 'b') return row('b', '●', h.shoot ? 'Keep it and shoot' : 'Keep the ball', h.shoot ? 'own shot, clear chance' : `kept ${Math.round(h.p * 100)}%`, per(h.ev), right === 'b' ? 'top' : '');
    const q = r[i]; return row(i, NAMES[i], 'Pass to ' + NAMES[i], q.off ? 'offside' : `arrives ${Math.round(q.p * 100)}%${q.shut ? ', lane closed' : ''}${own && own(i) ? ', own half' : ''}`, q.off ? '' : per(q.ev), i === right ? 'top' : rank(i) ? 'dim' : '');
  }).join('');
}
const UNIT = 'Expected goals per 100 such situations, risk of losing the ball subtracted';
const stroke = dash => `<svg viewBox="0 0 300 10" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="5" x2="300" y2="5" vector-effect="non-scaling-stroke" stroke="${dash ? 'currentColor' : ORANGE}" stroke-width="${dash ? 3 : 6}" ${dash ? 'stroke-dasharray="9 7"' : ''}/></svg>`;

// ---------- 3D: one viewer, moved between match review and tactics board ----------
const eyes = { review: Pitch3D.able(), build: false }, scene = {}; let v3 = null, box3 = null, wait3 = null;
const stage = m => $(m === 'build' ? 'bs' : 'rs'), active = () => view === 'build' || view === 'review' ? view : null;
function load3() {
  return wait3 = wait3 || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'three.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); }).then(() => {
    box3 = document.createElement('div'); box3.id = 'eyes'; stage(active() || 'review').append(box3);
    v3 = Pitch3D.create(THREE, box3, { pick: i => view === 'build' ? pickB(i) : pickO(i), next: () => view === 'build' ? null : go(cur + 1), look: cone, fail: off3 });
  }).catch(e => { console.error(e); off3(); });
}
function off3() { eyes.review = eyes.build = false; v3 = null; box3?.remove(); document.querySelectorAll('.views').forEach(e => e.hidden = true); place3(); }
function cone(yaw, f) {   // field of view on the small map
  const m = active(); if (!m || !eyes[m] || !scene[m]) return; const svg = $(m === 'build' ? 'board' : 'pitch'), b = scene[m].ball; let c = svg.querySelector('.cone');
  if (!c) { c = document.createElementNS('http://www.w3.org/2000/svg', 'path'); c.setAttribute('class', 'cone'); c.setAttribute('fill', '#ffffff40'); svg.append(c); }
  const at = a => `${X(b) + 20 * Math.sin(a)} ${Y(b) - 20 * Math.cos(a)}`; c.setAttribute('d', `M${X(b)} ${Y(b)}L${at(yaw - f / 2)}A20 20 0 0 1 ${at(yaw + f / 2)}Z`);
}
function place3() {
  const m = active();
  for (const k of ['review', 'build']) { const on = eyes[k] && !!v3; stage(k).classList.toggle('eyes', on); if (!on) stage(k).querySelector('.cone')?.remove(); document.querySelectorAll(`.views[data-m=${k}] [data-e]`).forEach(b => b.setAttribute('aria-pressed', (b.dataset.e === '1') === eyes[k])); }
  if (m && eyes[m] && !v3) { load3().then(() => { if (v3) place3(); }); return; } if (!v3) return;
  if (m && eyes[m]) { if (box3.parentNode !== stage(m)) stage(m).append(box3); box3.hidden = false; v3.show(true); if (scene[m]) v3.set(scene[m]); } else { box3.hidden = true; v3.show(false); }
}
function show3(m, s) { scene[m] = s; if (v3 && eyes[m] && active() === m) v3.set(s); }
document.querySelectorAll('.views').forEach(e => e.onclick = x => { const b = x.target.closest('[data-e]'); if (b) { eyes[e.dataset.m] = b.dataset.e === '1'; place3(); } });
document.querySelectorAll('.tomap').forEach(b => b.onclick = () => { eyes[active()] = false; place3(); });

// ---------- match review ----------
const passes = o => o.opt.map(p => ({ p: p[2], ev: p[4], off: p[5], shut: p[6] })), onBall = o => ({ p: o.keep[0], ev: o.keep[1], shoot: !!o.keep[2] && !!o.why });
function draw() {
  const o = now; let s = field(); $('edit').hidden = !o; if (!o) { $('pitch').innerHTML = s; title('headline', 'No clear misses here', 'Pick another team or match'); $('where').textContent = 'No pass by this team passed the threshold'; $('say').innerHTML = $('count').textContent = ''; return; }
  const h = hide(), kp = !!o.why, right = kp ? 'b' : o.b, r = passes(o), me = onBall(o), val = i => i === 'b' ? me.ev : r[i].ev, chosen = guess ?? sel, mark = i => chosen === i, pos = i => i === 'b' ? o.from_ : o.opt[i];
  if (!h && chosen !== null && chosen !== 'b') s += funnel(o.from_, o.opt[chosen], r[chosen].shut);
  s += o.opp.filter(p => p[0] > 59).map(p => `<g transform="translate(${X(p)} ${Y(p)})">${dot(p[2] ? '#c5d04f' : INK, '#ffffff80')}</g>`).join('');
  if (!h) s += arrow(o.from_, o.opt[o.k], '#fff', 1) + (kp ? ring(o.from_) : arrow(o.from_, o.opt[o.b], ORANGE));
  s += o.opt.map((p, i) => p[0] <= 59 ? '' : `<g data-o="${i}" tabindex="0" role="button" aria-label="Team-mate ${NAMES[i]}" transform="translate(${X(p)} ${Y(p)})">${dot(!h && i === right ? ORANGE : '#fff', mark(i) ? ORANGE : INK, NAMES[i] || '', INK)}</g>`).join('');
  s += `<g data-o="b" tabindex="0" role="button" aria-label="Player on the ball: keep it" transform="translate(${X(o.from_)} ${Y(o.from_)})">${dot('#fff', mark('b') ? ORANGE : INK)}${ballDot}</g>`;
  if (!h && !o.ok) { const x = X(o.to), y = Math.max(1, Y(o.to)); s += `<path d="M${x - 1} ${y - 1}l2 2m0-2l-2 2" stroke="#ffb3aa" stroke-width=".6" stroke-linecap="round" pointer-events="none"/>`; }
  if (!h) { const all = [...o.opp, ...o.opt, o.from_]; s += tag(pos(right), per(val(right)), ORANGE, all); if (chosen !== null && chosen !== right) s += tag(pos(chosen), chosen !== 'b' && r[chosen].off ? 'offside' : per(val(chosen)), '#fff', all); }
  $('pitch').innerHTML = s;
  const last = brief(o.who), place = `${o.m.home} ${o.m.score[0]}–${o.m.score[1]} ${o.m.away}, ${o.m.stage.toLowerCase().replace(/s$/, '')}, minute ${o.t + 1}`;
  $('count').textContent = cur < 0 ? `${ms.length} more` : `${cur + 1} of ${ms.length}`; $('where').textContent = place;
  show3('review', { ball: o.from_, mates: o.opt.map(p => [p[0], p[1]]), opps: o.opp, vals: r.map(q => ({ t: per(q.ev), off: !!q.off, shut: !!q.shut })), me: per(me.ev), right, shoot: me.shoot, played: o.k, hide: h, pick: chosen, more: true, caption: `${o.who}, ${o.team}, minute ${o.t + 1}`, verdict: verdict(r, me, right, h, guess, sel, o.k) });
  if (h) { title('headline', last + ' has the ball', 'What would you do?'); $('say').innerHTML = `<h2>Your decision</h2><ol class="opts">${options(r, me, right, null, true)}</ol>`; return; }
  if (guess !== null) { const [tone, head] = judge(r, me, right, guess); title('headline', head, `${kp ? (me.shoot ? 'Shooting' : 'Keeping the ball') : 'The pass to ' + NAMES[right]} was best`, tone); }
  else title('headline', `${last} passed to ${NAMES[o.k]}`, kp ? (me.shoot ? 'Shooting was better' : 'Keeping the ball was better') : NAMES[right] + ' was the better option');
  const a = r[o.k], why = me.shoot ? 'Clear chance: a shot from here was worth more than any open pass.' : o.why === 'closed' ? 'No open pass had a good chance of arriving. Better to dribble or shield the ball and wait for a lane.' : kp ? 'The ball was worth more here than after the best open pass.' : a.shut ? `An opponent closed the lane to ${NAMES[o.k]}. The lane to ${NAMES[right]} was open.` : '';
  $('say').innerHTML = `<div class="duel"><div>${stroke(1)}<strong>Played: pass to ${NAMES[o.k]}</strong><span class="num">${per(a.ev)}</span><span class="meta">${o.ok ? 'arrived' : 'did not arrive'}, chance ${Math.round(a.p * 100)}%</span></div>
<div class="best">${stroke()}<strong>Better: ${act(right, me)}</strong><span class="num">${per(val(right))}</span><span class="meta">${kp ? (me.shoot ? 'own shot' : `kept ${Math.round(me.p * 100)}%`) : `${o.kind.toLowerCase()}, chance ${Math.round(r[right].p * 100)}%`}</span></div></div>
<p class="unit">${UNIT}</p>${why ? `<p class="why">${why}</p>` : ''}<h2>All options</h2><ol class="opts">${options(r, me, right, chosen, false)}</ol>`;
}
function list() {
  $('missed').hidden = quiz;
  $('list').innerHTML = ms.map((o, i) => `<li><button data-i="${i}" aria-current="${i === cur}"><span>${esc(o.who)}</span><span class="num">${quiz ? '' : '+' + per(o.gain)}</span><small>${src === 'top' ? `${esc(o.m.home)}–${esc(o.m.away)}, minute ${o.t + 1}` : `Minute ${o.t + 1}, ${esc(o.team)}`}${quiz ? '' : `<br>${esc(o.kind)}`}</small></button></li>`).join('');
  const box = $('list'), on = box.children[cur]; if (on) { const a = on.offsetTop - box.offsetTop, b = a + on.offsetHeight; if (a < box.scrollTop) box.scrollTop = a; else if (b > box.scrollTop + box.clientHeight) box.scrollTop = b - box.clientHeight; }   // keep the selected moment in view
}
const go = i => { cur = ms.length ? (i + ms.length) % ms.length : 0; now = ms[cur]; guess = sel = null; list(); draw(); };
const find = id => { const [a, t, sec] = id.split('-').map(Number), m = D.matches.find(q => q.id === a); return m && m.moments.find(o => o.t === t && o.s === sec); };
// Fill the list. Shows moment o, or the one with the most value missed. With stay, the pitch keeps what it shows.
function pick(o, stay) {
  const m = D.matches.find(x => x.id == $('match').value);
  for (const b of $('src').children) b.setAttribute('aria-pressed', b.dataset.s === src); $('bymatch').hidden = src === 'top';
  if (src === 'top') ms = D.top; else { $('side').innerHTML = [['', 'Both'], [m.home, m.home], [m.away, m.away]].map(([v, t]) => `<button data-t="${esc(v)}" aria-pressed="${v === side}" title="${esc(t)}" ${v && !m.moments.some(q => q.team === v) ? 'disabled' : ''}>${esc(t)}</button>`).join(''); ms = m.moments.filter(q => !side || q.team === side); }
  const g = ms.map(q => q.gain);
  if (stay) { cur = ms.indexOf(now); list(); draw(); } else go(o ? ms.indexOf(o) : src === 'top' ? 0 : g.indexOf(Math.max(...g)));
}
// On small screens the list sits below texts of changing length: keep it under the finger
function hold(change) { const top = () => $('src').getBoundingClientRect().top, a = top(); change(); scrollBy({ top: top() - a, behavior: 'instant' }); }
function jump(id) { const o = D && find(id); if (!o) return false; if (D.top.includes(o)) src = 'top'; else { src = 'match'; side = ''; } $('match').value = o.m.id; pick(o); return true; }
const pickO = i => { if (hide()) guess = i; else if (guess === null) sel = sel === i ? null : i; draw(); };
const act2 = (e, fn) => { const g = e.target.closest('[data-o],[data-p]'); if (!g || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return; if (e.type === 'keydown') e.preventDefault(); const k = g.dataset.o ?? g.dataset.p; fn(k === 'b' ? 'b' : +k); };
$('pitch').addEventListener('click', e => act2(e, pickO)); $('pitch').addEventListener('keydown', e => act2(e, pickO)); $('say').addEventListener('click', e => act2(e, pickO));
$('list').onclick = e => { const b = e.target.closest('button'); if (b) { go(+b.dataset.i); if (innerWidth < 821) $('top').scrollIntoView(); } };
$('src').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.s !== src) { src = b.dataset.s; side = ''; if (src === 'match' && now) $('match').value = now.m.id; hold(() => pick(null, !!now)); } };
$('side').onclick = e => { const b = e.target.closest('button'); if (b) { side = b.dataset.t; hold(pick); } };
$('match').onchange = () => { side = ''; hold(pick); }; $('prev').onclick = () => go(cur < 0 ? ms.length - 1 : cur - 1); $('next').onclick = () => go(cur + 1);
const setQuiz = () => { quiz = !quiz; for (const i of ['quiz', 'bquiz']) $(i).setAttribute('aria-pressed', quiz); bguess = bsel = null; if (D) { guess = sel = null; list(); draw(); } if (view === 'build') calc(); };
$('quiz').onclick = $('bquiz').onclick = setQuiz;

// ---------- tactics board ----------
const START = { ball: [96, 64], m: [[108, 46], [104, 34], [92, 44], [84, 60]], o: [[118.5, 41, 1], [111, 43, 0], [108, 36, 0], [101, 60, 0], [97, 48, 0], [106, 54, 0]], pr: false };
const copy = q => JSON.parse(JSON.stringify(q));
let MM = null, S = copy(START), past = [], who = null, drag = null, bguess = null, bsel = null, bkey = '';
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
const okS = q => q && Array.isArray(q.ball) && Array.isArray(q.m) && Array.isArray(q.o) && [q.ball, ...q.m, ...q.o].every(p => Array.isArray(p) && p.every(Number.isFinite) && p.length > 1);
const ref = id => id === 'b' ? S.ball : S[id[0]][+id.slice(1)], keep = () => { past.push(copy(S)); if (past.length > 60) past.shift(); $('undo').disabled = false; };
const place = (q, x, y) => { q[0] = Math.max(60, Math.min(119.5, x)); q[1] = Math.max(.5, Math.min(79.5, y)); };
const spot = () => { for (const p of [[90, 40], [84, 30], [84, 50], [96, 26], [78, 40], [78, 24], [78, 58], [100, 68], [72, 34], [72, 50], [70, 20], [70, 64]]) if ([S.ball, ...S.m, ...S.o].every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 4)) return p; return [66, 40]; };
function players(best) {
  const c = (id, p, inner, name) => `<g data-d="${id}" tabindex="0" role="button" aria-label="${name}. Arrow keys move, Delete removes" transform="translate(${X(p)} ${Y(p)})">${inner}</g>`, line = id => who === id ? ORANGE : id[0] === 'o' ? '#ffffff80' : INK;
  $('bp').innerHTML = S.o.map((p, i) => p[0] < 60 ? '' : c('o' + i, p, dot(p[2] ? '#c5d04f' : INK, line('o' + i)), p[2] ? 'Goalkeeper' : 'Opponent')).join('') + S.m.map((p, i) => p[0] < 60 ? '' : c('m' + i, p, dot(best === i ? ORANGE : '#fff', line('m' + i), NAMES[i] || '', INK), 'Team-mate ' + NAMES[i])).join('') + c('b', S.ball, dot('#fff', line('b')) + ballDot, 'Passer with the ball');
  $('del').disabled = !who || who === 'b'; $('addm').disabled = S.m.length >= 10; $('addo').disabled = S.o.length >= 11;
}
const pickB = i => { if (quiz && bguess === null) bguess = i; else if (bguess === null) bsel = bsel === i ? null : i; redo(); };
function calc() {   // returns the best receiver, so that the board can mark the player
  $('press').setAttribute('aria-pressed', !!S.pr); store('bp-draft', S); { const k = JSON.stringify(S); if (k !== bkey) { bkey = k; bguess = bsel = null; } }
  $('bt').innerHTML = ''; if (!MM) return; const base = { ball: [...S.ball], mates: copy(S.m), opps: copy(S.o), played: null, caption: 'Your situation' };
  if (S.o.length < 3) { $('bo').innerHTML = ''; title('bhead', 'Not enough players', 'Add at least three opponents'); $('bsay').innerHTML = '<p class="soft">The model needs them to judge a situation.</p>'; show3('build', { ...base, vals: S.m.map(() => ({ t: '' })), me: '', right: null, hide: true, pick: null, verdict: 'Add at least three opponents' }); return; }
  const r = PassModel.options(MM, S.ball, S.m, S.o, S.pr), h = PassModel.onBall(MM, S.ball, S.o, S.pr, r), dec = PassModel.decide(r, h), right = dec.keep ? 'b' : dec.pass, hid = quiz && bguess === null, chosen = bguess ?? bsel, me = { p: h.p, ev: h.ev, shoot: dec.keep && h.shoot };
  show3('build', { ...base, vals: r.map(q => ({ t: per(q.ev), off: q.off, shut: q.shut })), me: per(h.ev), right, shoot: me.shoot, hide: hid, pick: chosen, verdict: verdict(r, me, right, hid, bguess, bsel, null) });
  const own = i => S.m[i][0] < 60;
  if (hid) { $('bo').innerHTML = ''; title('bhead', 'Your situation', 'What would you do?'); $('bsay').innerHTML = `<h2>Your decision</h2><ol class="opts">${options(r, me, right, null, true)}</ol>`; return; }
  const show = chosen ?? (who && who[0] === 'm' ? +who.slice(1) : null); let v = show !== null && show !== 'b' && r[show] ? funnel(S.ball, S.m[show], r[show].shut) : '';
  const all = [S.ball, ...S.m, ...S.o]; $('bt').innerHTML = dec.keep ? tag(S.ball, per(h.ev), ORANGE, all) : tag(S.m[right], per(r[right].ev), ORANGE, all);
  v += dec.keep ? ring(S.ball) : arrow(S.ball, S.m[right], ORANGE) + under(S.ball, per(h.ev));
  r.forEach((q, i) => { const p = S.m[i]; if (!own(i)) v += q.off ? under(p, 'offside', 1) : i === right ? '' : under(p, q.shut ? 'closed' : per(q.ev), q.shut); });
  $('bo').innerHTML = v;
  if (bguess !== null) { const [tone, head] = judge(r, me, right, bguess); title('bhead', head, 'Best: ' + act(right, me), tone); } else title('bhead', 'Best decision', cap(act(right, me)));
  const rival = dec.keep ? -1 : r.findIndex((q, i) => i !== right && !q.off && q.shut && PassModel.tier(r[right]) === 0 && q.ev > r[right].ev);
  const why = me.shoot ? 'Clear chance: a shot from here is worth more than any open pass.' : dec.why === 'worth' ? `The ball is worth more here than after the best open pass, to ${NAMES[dec.pass]}.` : dec.keep ? 'No open pass has a good chance of arriving. Dribble or shield the ball and wait for a lane.' : rival >= 0 ? `${NAMES[rival]} is in a better spot, but an opponent closes the lane.` : '';
  $('bsay').innerHTML = `<div class="duel"><div class="best">${stroke()}<strong>${cap(act(right, me))}</strong><span class="num">${per(dec.keep ? h.ev : r[right].ev)}</span><span class="meta">${me.shoot ? 'own shot' : dec.keep ? `kept ${Math.round(h.p * 100)}%` : `arrives ${Math.round(r[right].p * 100)}%`}</span></div></div><p class="unit">${UNIT}</p>${why ? `<p class="why">${why}</p>` : ''}<h2>All options</h2><ol class="opts">${options(r, me, right, chosen, false, own)}</ol>`;
  return dec.keep ? undefined : right;
}
const redo = () => players(calc());
const saved = () => { const a = store('bp-saved'); return Array.isArray(a) ? a.filter(q => q && okS(q.s)) : []; };
const showSaved = () => { $('saved').innerHTML = saved().map((q, i) => `<li><button data-l="${i}">${esc(q.n)}</button><button data-x="${i}" aria-label="Delete ${esc(q.n)}">Delete</button></li>`).join(''); };
const toXY = e => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform($('board').getScreenCTM().inverse()); return [120.5 - q.y, q.x]; };
$('bf').innerHTML = field();
$('board').addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-d]'); if (!g) { who = null; redo(); return; }
  who = g.dataset.d; const p = ref(who), q = toXY(e); drag = { id: e.pointerId, g, p, dx: p[0] - q[0], dy: p[1] - q[1], old: copy(S), moved: false }; $('board').setPointerCapture(e.pointerId); $('del').disabled = who === 'b';
});
$('board').addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const q = toXY(e); place(drag.p, q[0] + drag.dx, q[1] + drag.dy); drag.moved = true; drag.g.setAttribute('transform', `translate(${X(drag.p)} ${Y(drag.p)})`); const best = calc(); $('bp').querySelectorAll('[data-d^=m] .d').forEach(c => c.setAttribute('fill', c.parentNode.dataset.d === 'm' + best ? ORANGE : '#fff')); });
const drop = e => { if (!drag || e.pointerId !== drag.id) return; if (drag.moved) { past.push(drag.old); $('undo').disabled = false; } else if (quiz && bguess === null && e.type === 'pointerup' && who && who[0] !== 'o') { drag = null; pickB(who === 'b' ? 'b' : +who.slice(1)); return; } drag = null; redo(); };
$('board').addEventListener('pointerup', drop); $('board').addEventListener('pointercancel', drop);
const remove = () => { if (!who || who === 'b') return; keep(); S[who[0]].splice(+who.slice(1), 1); who = null; redo(); };
$('board').addEventListener('keydown', e => {
  const g = e.target.closest('[data-d]'); if (!g) return; who = g.dataset.d; const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (d) { e.preventDefault(); keep(); const p = ref(who); place(p, p[0] + d[0], p[1] + d[1]); redo(); $('board').querySelector(`[data-d="${who}"]`)?.focus(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); }
});
$('bsay').addEventListener('click', e => act2(e, pickB));
$('addm').onclick = () => { if (S.m.length >= 10) return; keep(); S.m.push([...spot()]); who = 'm' + (S.m.length - 1); redo(); };
$('addo').onclick = () => { if (S.o.length >= 11) return; keep(); S.o.push([...spot(), 0]); who = 'o' + (S.o.length - 1); redo(); };
$('del').onclick = remove; $('undo').onclick = () => { if (past.length) S = past.pop(); $('undo').disabled = !past.length; who = null; redo(); };
$('reset').onclick = () => { keep(); S = copy(START); who = null; redo(); }; $('press').onclick = () => { keep(); S.pr = !S.pr; redo(); };
$('savef').onsubmit = e => { e.preventDefault(); const a = saved(); a.unshift({ n: $('sname').value.trim() || 'Situation ' + (a.length + 1), s: copy(S) }); store('bp-saved', a.slice(0, 30)); $('sname').value = ''; showSaved(); };
$('saved').onclick = e => { const b = e.target.closest('button'); if (!b) return; const a = saved(); if (b.dataset.x !== undefined) { a.splice(+b.dataset.x, 1); store('bp-saved', a); showSaved(); } else { keep(); S = copy(a[+b.dataset.l].s); who = null; redo(); } };
$('edit').onclick = () => { const o = now; if (!o) return; keep(); S = { ball: [...o.from_], m: o.opt.map(q => [q[0], q[1]]), o: o.opp.map(q => [...q]), pr: !!o.pr }; who = null; open('build'); $('top').scrollIntoView(); };

// ---------- tabs ----------
const HASH = { build: 'build-your-own', teams: 'teams', evidence: 'evidence' };
function open(v) {
  view = v; for (const s of ['review', 'build', 'teams', 'evidence']) $(HASH[s] === s ? 'p-' + s : s).hidden = s !== v; document.querySelectorAll('.tabs button').forEach(b => { b.setAttribute('aria-selected', b.dataset.v === v); b.tabIndex = b.dataset.v === v ? 0 : -1; }); place3();
  if (v !== 'build') return; redo(); showSaved();
  if (!MM) fetch('model.json').then(q => { if (!q.ok) throw 0; return q.json(); }).then(q => { MM = q; redo(); }).catch(() => { title('bhead', 'The model could not be loaded', 'Reload the page to try again'); });
}
const route = () => { const h = location.hash.slice(1), v = Object.keys(HASH).find(k => HASH[k] === h); if (v) open(v); else if (jump(h)) open('review'); };
document.querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; open(b.dataset.v); try { history.replaceState(null, '', '#' + (HASH[b.dataset.v] || '')); } catch (x) { } };
document.querySelector('.tabs').onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; const a = [...e.currentTarget.children], n = a[(a.indexOf(document.activeElement) + d + a.length) % a.length]; n.focus(); n.click(); };
addEventListener('hashchange', route);

// ---------- teams and evidence ----------
function teams() {
  const T = D.teams.filter(t => t.comp === tcomp), max = .7, avg = T.reduce((s, t) => s + t.rate * t.n, 0) / T.reduce((s, t) => s + t.n, 0), x = v => Math.min(100, v / max * 100), up = T.filter(t => t.lo > avg), n = up.map(t => t.team);
  $('thead').textContent = n.length ? `${n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n.at(-1) : n[0]} found the best option more often than average` : 'No team stands clearly above the average';
  $('tlist').innerHTML = T.map(t => `<div class="team ${up.includes(t) ? 'up' : ''}" title="${t.n} situations in ${t.matches} matches"><span>${esc(t.team)}</span><div><u style="left:${x(avg)}%"></u><i style="left:${x(t.lo)}%;width:${x(t.hi) - x(t.lo)}%"></i><em style="left:${x(t.rate)}%"></em></div><span class="num">${Math.round(t.rate * 100)}%</span></div>`).join('');
  $('tc').innerHTML = [...new Set(D.teams.map(t => t.comp))].map(c => `<button data-c="${esc(c)}" aria-pressed="${c === tcomp}">${esc(c)}</button>`).join('');
}
$('tc').onclick = e => { const b = e.target.closest('button'); if (b) { tcomp = b.dataset.c; teams(); } };
function evidence(R) {
  const o = R.outcome_top20, c = R.outcome_top20_diff_ci, rows = [['Close to the best option', o['near best'].net], ['In between', o.middle.net], ['Far from the best option', o['far from best'].net]], pc = v => Math.round(v * 100) + '%';
  $('outcome').innerHTML = rows.map(([n, v], i) => `<div class="${i ? '' : 'hot'}"><span>${n}</span><span class="num">${per(v)}</span><i style="width:${v / rows[0][1] * 100}%"></i></div>`).join('');
  $('outn').textContent = `Most promising fifth of situations, ${comma(o['near best'].n + o.middle.n + o['far from best'].n)} passes in ${R.test_matches} unseen matches. Gap between top and bottom ${per(o['near best'].net - o['far from best'].net)}, 95% interval ${per(c[0])} to ${per(c[1])}.`;
  const L = R.funnel; $('lane').textContent = `One opponent 1.5 to 3 yards beside the lane: ${pc(L.same_gap_near_passer[0])} of passes arrived when that opponent was within 5 yards of the passer, ${pc(L.same_gap_far[0])} from 10 yards away.`;
  const z = R.calibration[2], k = R.hold.kept_promised_vs_got[0], s = R.shot, head = (...a) => `<thead><tr>${a.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead>`, body = a => `<tbody>${a.map(r => `<tr>${r.map((t, i) => i ? `<td>${t}</td>` : `<th scope="row">${t}</th>`).join('')}</tr>`).join('')}</tbody>`;
  $('checks').innerHTML = head('', 'Expected', 'Happened') + body([[`Passes that arrive<br><span class="meta">third hardest tenth of ${comma(R.completion_test)} passes</span>`, pc(z[0]), pc(z[1])], [`Ball kept under most pressure<br><span class="meta">hardest fifth of ${comma(R.hold.test_attacking_half)} situations</span>`, pc(k[0]), pc(k[1])], [`Goals from ${comma(s.test)} shots<br><span class="meta">learned from ${comma(s.train)} others</span>`, Math.round(s.predicted_goals), s.goals]]);
  const V = R.value; $('grid').innerHTML = head('Model', 'Gain over a flat average') + body([['Zones only', V['grid only'].gain_vs_constant.toFixed(1)], ['Player positions', V['players only, no grid'].gain_vs_constant.toFixed(1)], ['Both together', V['grid + players'].gain_vs_constant.toFixed(1)]]) + '<tfoot><tr><th colspan="2" class="meta">Deviance saved per 1,000 completed passes on unseen matches, higher is better</th></tr></tfoot>';
  // the funnel, drawn from the same function the advice uses: lane along x, 1 unit = 1 yard
  const p = PassModel.funnel([0, 0], [46, 0]).map(q => `${q[0] + 7} ${q[1] + 12}`).join('L'), at = (x, y, f, t, i) => `<g transform="translate(${x + 7} ${y + 12})">${dot(f, INK, t, i)}</g>`, word = (x, y, t) => `<text x="${x + 7}" y="${y + 12}" text-anchor="middle" font-size="1.7" font-weight="500" fill="#fff" font-family="Archivo,sans-serif">${t}</text>`;
  $('fun').innerHTML = `<path d="M${p}Z" fill="#fff" fill-opacity=".28"/><line x1="10" y1="12" x2="50" y2="12" stroke="#fff" stroke-width=".4" stroke-dasharray="1.2 1"/>${at(0, 0, '#fff')}<g transform="translate(7 12)">${ballDot}</g>${at(46, 0, '#fff', 'A', INK)}<path d="M12 12V9M37 12V9" stroke="#fff" stroke-width=".25"/>${at(5, -3, INK)}${at(30, -3, INK)}${word(5, -6.4, '3 yards beside: open')}${word(30, -6.4, '3 yards beside: closed')}`;
}

// Tutorial: the page dims, one control stays bright, a bubble explains it. Opens by itself on the first visit only.
const TOUR = [
  ['.step', 'Browse the situations', 'Use the arrows to go to the next or previous of the five highlights.'],
  ['#review .views', 'Change the view', 'See the pitch through the eyes of the player on the ball, or from above.'],
  ['#quiz', 'Guess first', 'Hides the answer. Pick the best decision yourself, then see if you were right.'],
  ['#m-build', 'Create your own situation', 'Place players and the ball on the tactics board and get the best decision.']];
let tstep = 0, tseen = '';
const tourBox = () => $('tour').querySelector('.bubble');
function tour(i) {
  const t = $('tour'); tstep = i; tseen = '';
  if (!t.open) { if ($('review').hidden) open('review'); scrollTo({ top: 0, behavior: 'instant' }); t.showModal(); shine(); }
  $('tn').textContent = `${i + 1} of ${TOUR.length}`; $('tt').textContent = TOUR[i][1]; $('tx').textContent = TOUR[i][2];
  $('tback').hidden = !i; $('tskip').hidden = i === TOUR.length - 1; $('tnext').textContent = i === TOUR.length - 1 ? 'Done' : 'Next';
  document.querySelector(TOUR[i][0]).scrollIntoView({ block: 'nearest', behavior: 'instant' }); $('tnext').focus({ preventScroll: true });
}
// Runs while the tutorial is open, so the light stays on its control when fonts, the 3D view or a rotated phone move things
function shine() {
  if (!$('tour').open) return;
  const r = document.querySelector(TOUR[tstep][0]).getBoundingClientRect(), b = tourBox(), key = [r.x, r.y, r.width, r.height, innerWidth, innerHeight, b.offsetHeight, tstep].join();
  if (key !== tseen) {
    tseen = key; const pad = 6, s = $('tour').querySelector('.spot').style, w = b.offsetWidth, h = b.offsetHeight, below = r.bottom + pad + 14 + h < innerHeight, beside = !below && r.top < h + 30;   // beside: phones held sideways
    s.left = r.left - pad + 'px'; const top = Math.max(4, r.top - pad); s.top = top + 'px'; s.width = r.width + 2 * pad + 'px'; s.height = r.bottom + pad - top + 'px';
    const mid = r.left + r.width / 2, x = Math.max(12, Math.min(innerWidth - w - 12, mid - w / 2));
    b.style.left = x + 'px'; b.style.top = (below ? r.bottom + pad + 14 : r.top - pad - 14 - b.offsetHeight) + 'px';
    if (beside) { b.style.left = (r.right + pad + 14 + w < innerWidth ? r.right + pad + 14 : Math.max(12, r.left - pad - 14 - w)) + 'px'; b.style.top = Math.max(12, Math.min(innerHeight - h - 12, r.top - pad)) + 'px'; }
    b.querySelector('i').hidden = beside; b.classList.toggle('up', !below); b.querySelector('i').style.left = Math.max(18, Math.min(w - 18, mid - x)) + 'px';
  }
  requestAnimationFrame(shine);
}
const tourNext = () => tstep < TOUR.length - 1 ? tour(tstep + 1) : $('tour').close();
$('help').onclick = () => tour(0);
$('tnext').onclick = tourNext; $('tback').onclick = () => tour(tstep - 1); $('tskip').onclick = () => $('tour').close();
$('tour').onclose = () => store('bp-tour', 1);
$('tour').onkeydown = e => { if (e.key === 'ArrowRight' && tstep < TOUR.length - 1) tour(tstep + 1); if (e.key === 'ArrowLeft' && tstep) tour(tstep - 1); };
// A click on the bright control moves on; on the last step it opens the tactics board
$('tour').querySelector('.spot').onclick = () => { const last = tstep === TOUR.length - 1; tourNext(); if (last) $('m-build').click(); };
for (const k of ['wheel', 'touchmove']) $('tour').addEventListener(k, e => e.preventDefault(), { passive: false });

{ const q = store('bp-draft'); if (okS(q)) S = q; }
open(Object.keys(HASH).find(k => HASH[k] === location.hash.slice(1)) || 'review');
fetch('data.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
  D = d; for (const m of d.matches) for (const o of m.moments) o.m = m; D.top = d.featured.map(f => find(f[0])).filter(Boolean);
  const cs = [...new Set(d.matches.map(x => x.comp))]; tcomp = cs[0];
  $('match').innerHTML = cs.map(c => `<optgroup label="${esc(c)}">${d.matches.filter(x => x.comp === c).map(x => `<option value="${x.id}" ${x.moments.length ? '' : 'disabled'}>${esc(`${x.home} ${x.score[0]}–${x.score[1]} ${x.away}`)}${x.moments.length ? '' : ' (no clear misses)'}</option>`).join('')}</optgroup>`).join('');
  jump(location.hash.slice(1)) || pick(); teams(); evidence(d.report);
  if (!store('bp-tour') && !$('review').hidden) tour(0);
}).catch(e => { console.error(e); title('headline', 'The match data could not be loaded', 'Reload the page to try again'); $('where').textContent = 'Opening the file directly does not work, it needs a web server'; });
}
