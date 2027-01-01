// 3D view of one frozen situation through the eyes of the player on the ball.
// Units are yards. Pitch [x, y] (attacking towards x = 120) becomes world (y - 40, height, 120 - x): forward is -z, right is +x.
// The page owns all values and rules; this file only draws them and reports taps.
(function (root) {
  const LETTERS = "ABCDEFGHIJ", ORANGE = 0xf5861f, RED = 0xff7a6b, ease = t => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")); return c; };
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function create(T, el, on) {
    el.innerHTML = '<canvas class="v" tabindex="0" aria-label="3D view from the player on the ball. Drag or use the left and right arrow keys to look around."></canvas><div class="labs"></div><div class="cap"></div><div class="tools"><button type="button" data-t="back" aria-pressed="false">Step back</button><button type="button" data-t="full" aria-pressed="false">Full view</button></div><div class="foot"><div class="verdict" aria-live="polite"></div><button type="button" class="hold">Keep the ball</button><button type="button" class="nxt">Next</button></div>';
    const q = s => el.querySelector(s), cv = q("canvas"), labs = q(".labs"), gl = new T.WebGLRenderer({ canvas: cv, antialias: true });
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.outputEncoding = T.sRGBEncoding; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
    const world = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, .15, 500), moving = new T.Group(); world.fog = new T.Fog(0x9fc3c4, 70, 260); world.add(moving);
    const std = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: .85 }, o)), flat = (color, o) => new T.MeshBasicMaterial(Object.assign({ color }, o));
    const mesh = (g, m, x = 0, y = 0, z = 0, p = world) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };

    // ---------- stadium ----------
    const tex = c => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
    mesh(new T.SphereGeometry(300, 24, 16), flat(0xffffff, { side: T.BackSide, fog: false, map: tex(canvas(4, 256, c => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "#2f6f95"); g.addColorStop(.38, "#7fb4c9"); g.addColorStop(.5, "#f3dcb4"); g.addColorStop(.52, "#9fc3c4"); g.addColorStop(1, "#9fc3c4"); c.fillStyle = g; c.fillRect(0, 0, 4, 256); })) }));
    world.add(new T.HemisphereLight(0xe8f4ff, 0x2f6a45, .75)); const sun = new T.DirectionalLight(0xffedd0, .95); world.add(sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006;
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 });
    const grass = tex(canvas(512, 512, c => { const r = rnd(7); c.fillStyle = "#3d8049"; c.fillRect(0, 0, 512, 512); c.fillStyle = "#478d53"; c.fillRect(0, 0, 512, 256); for (let i = 0; i < 26000; i++) { c.fillStyle = r() < .5 ? "rgba(10,50,20,.13)" : "rgba(190,235,150,.10)"; c.fillRect(r() * 512, r() * 512, 1.5, 3 + r() * 4); } }));
    grass.wrapS = grass.wrapT = T.RepeatWrapping; grass.repeat.set(9, 13);
    const ground = mesh(new T.PlaneGeometry(108, 156), std(0xffffff, { map: grass, roughness: 1 }), 0, 0, 60); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    const chalk = flat(0xf4faf6), line = (x, z, w, d) => { const o = mesh(new T.PlaneGeometry(w, d), chalk, x, .015, z); o.rotation.x = -Math.PI / 2; };
    const box = (x0, x1, z0, z1) => { line((x0 + x1) / 2, z0, x1 - x0, .13); line((x0 + x1) / 2, z1, x1 - x0, .13); line(x0, (z0 + z1) / 2, .13, z1 - z0); line(x1, (z0 + z1) / 2, .13, z1 - z0); };
    const arc = (x, z, r, a, len) => { const o = mesh(new T.RingGeometry(r - .065, r + .065, 64, 1, a, len), chalk, x, .015, z); o.rotation.x = -Math.PI / 2; };
    box(-40, 40, 0, 120); line(0, 60, 80, .13); arc(0, 60, 10, 0, Math.PI * 2);
    for (const e of [0, 1]) { const z = v => e ? 120 - v : v, b = (w, d) => box(-w, w, Math.min(z(0), z(d)), Math.max(z(0), z(d))), h = Math.acos(.6); b(22, 18); b(10, 6); mesh(new T.CircleGeometry(.15, 16), chalk, 0, .016, z(12)).rotation.x = -Math.PI / 2; arc(0, z(12), 10, (e ? 0 : Math.PI) + Math.PI / 2 - h, 2 * h); }
    // goals with nets
    const post = std(0xffffff, { roughness: .4 }), H = 2.67, D = 2.2, goalFrame = flat(ORANGE, { transparent: true, opacity: .95 }), glow = new T.Group(); world.add(glow);
    const bar = (a, b, r, m, p) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = mesh(new T.CylinderGeometry(r, r, A.distanceTo(B), 10), m, 0, 0, 0, p); o.position.copy(A).lerp(B, .5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return o; };
    for (const e of [0, 1]) {
      const g = new T.Group(); world.add(g); g.position.z = e ? 120 : 0; if (e) g.rotation.y = Math.PI;
      for (const [a, b] of [[[-4, 0, 0], [-4, H, 0]], [[4, 0, 0], [4, H, 0]], [[-4, H, 0], [4, H, 0]]]) { bar(a, b, .065, post, g).castShadow = true; if (!e) bar(a, b, .12, goalFrame, glow); }
      const n = [], seg = (a, b) => n.push(...a, ...b);
      for (let i = 0; i <= 24; i++) { const x = -4 + i / 3; seg([x, 0, -D], [x, H - .5, -D + .5]); seg([x, H - .5, -D + .5], [x, H, 0]); }
      for (let i = 0; i <= 8; i++) { const k = i / 8, y = k * (H - .5), z = -D + k * .5; seg([-4, y, z], [4, y, z]); for (const s of [-4, 4]) { seg([s, k * H, 0], [s, y, z]); seg([s, 0, -D * k], [s, H - .5 * k, -D * k * .78]); } }
      for (let i = 1; i < 6; i++) { const k = i / 6; seg([-4, H - .5 + .5 * k, (-D + .5) * (1 - k)], [4, H - .5 + .5 * k, (-D + .5) * (1 - k)]); }
      const ng = new T.BufferGeometry(); ng.setAttribute("position", new T.Float32BufferAttribute(n, 3)); g.add(new T.LineSegments(ng, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .38 })));
    }
    // stands, boards, floodlights
    const crowd = seed => { const t = tex(canvas(1024, 256, c => { const r = rnd(seed), P = ["#8b9492", "#747d7b", "#5b6563", "#4a5452", "#656a70", "#7d7469", "#6a5f57", "#50595f", "#9aa19f"]; c.fillStyle = "#363e3c"; c.fillRect(0, 0, 1024, 256); for (let y = 6; y < 256; y += 11) for (let x = 3; x < 1024; x += 8) if (r() < .86) { c.fillStyle = P[Math.floor(r() * P.length)]; c.fillRect(x + r() * 2, y, 5, 7); c.fillStyle = r() < .5 ? "#a08672" : "#6b5547"; c.fillRect(x + 1 + r() * 2, y - 4, 3, 4); } })); t.wrapS = T.RepeatWrapping; return t; };
    const boards = tex(canvas(1024, 32, c => { c.fillStyle = "#1b2220"; c.fillRect(0, 0, 1024, 32); c.font = "600 18px Archivo, sans-serif"; c.textBaseline = "middle"; for (let i = 0; i < 4; i++) { c.fillStyle = "#c9d0cc"; if (i % 2 === 0) c.fillText("The better pass", 40 + i * 256, 17); } })); boards.wrapS = T.RepeatWrapping;
    const stand = (len, x, z, turn, seed) => { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = turn; world.add(g); const map = crowd(seed); map.repeat.x = len / 60;
      const s = mesh(new T.PlaneGeometry(len, 27), std(0xffffff, { map, roughness: 1 }), 0, 9.2, -16, g); s.rotation.x = -.95; mesh(new T.BoxGeometry(len, 1.6, .4), std(0x2a322f), 0, .8, -4.4, g);
      const b = boards.clone(); b.needsUpdate = true; b.repeat.x = len / 40; mesh(new T.PlaneGeometry(len, 1.05), flat(0xffffff, { map: b }), 0, .55, 0, g); mesh(new T.BoxGeometry(len, .5, 17), std(0x59625f), 0, 21, -21, g); mesh(new T.PlaneGeometry(len, 6), std(0x2b3331), 0, 18.5, -27.5, g); };
    stand(108, 0, -6, 0, 11); stand(156, -47, 60, Math.PI / 2, 23); stand(156, 47, 60, -Math.PI / 2, 37); stand(108, 0, 126, Math.PI, 51);
    for (const [x, z] of [[-62, -24], [62, -24], [-62, 144], [62, 144]]) { bar([x, 0, z], [x, 34, z], .5, std(0x51635a), world); const p = mesh(new T.BoxGeometry(9, 5, .6), flat(0xfffbe8, { fog: false }), x, 36, z); p.lookAt(0, 0, 60); }

    // ---------- players ----------
    const G = { leg: new T.CylinderGeometry(.1, .068, .5, 10), thigh: new T.CylinderGeometry(.125, .1, .46, 10), boot: new T.BoxGeometry(.13, .1, .32), hip: new T.CylinderGeometry(.2, .235, .32, 14), torso: new T.CylinderGeometry(.27, .2, .66, 16), sh: new T.SphereGeometry(.27, 16, 10), sleeve: new T.CylinderGeometry(.095, .085, .3, 10), arm: new T.CylinderGeometry(.06, .048, .42, 8), hand: new T.SphereGeometry(.062, 8, 6), neck: new T.CylinderGeometry(.075, .085, .14, 10), head: new T.SphereGeometry(.145, 18, 14), hair: new T.SphereGeometry(.158, 18, 10, 0, Math.PI * 2, 0, Math.PI * .52), hit: new T.CylinderGeometry(.75, .75, 2.5, 8) };
    const SKIN = [0xf0c8a4, 0xd9a378, 0xa9714b, 0x7a4c30, 0xe6b48c, 0x5b3724], HAIR = [0x1d1511, 0x3a2416, 0x8a5a2b, 0x15110f, 0xc49a55], ghost = new T.MeshBasicMaterial({ visible: false });
    const KIT = { mate: [0xfafcfb, 0xf1f5f3, 0xffffff], opp: [0x17211d, 0x111915, 0x26332d], gk: [0xb9c94a, 0x2c3a2a, 0xb9c94a] };
    function figure(kind, seed, fade) {
      const r = rnd(seed * 7919 + 13); r(); const g = new T.Group(), o = fade ? { transparent: true, opacity: .28 } : {}, [a, b, c] = KIT[kind].map(k => std(k, o)), skin = std(SKIN[Math.floor(r() * SKIN.length)], o), hair = std(HAIR[Math.floor(r() * HAIR.length)], o), boot = std(kind === "mate" ? 0x2a322f : 0xdfe6e2, o), swing = .18 + r() * .4, dir = r() < .5 ? 1 : -1;
      const joint = (x, y, rx, rz, p = g) => { const j = new T.Group(); j.position.set(x, y, 0); j.rotation.set(rx, 0, rz); p.add(j); return j; };
      for (const s of [-1, 1]) {
        const w = s * dir * swing, t = joint(s * .115, 1.02, w, s * .05); mesh(G.thigh, b, 0, -.2, 0, t); const k = joint(0, -.43, w > 0 ? -.12 : .5 * swing + .15, 0, t); mesh(G.leg, c, 0, -.24, 0, k); mesh(G.boot, boot, 0, -.5, .07, k);
        const u = joint(s * .3, 1.62, -w * 1.1, s * (.16 + r() * .22)); mesh(G.sleeve, a, 0, -.13, 0, u); const f = joint(0, -.27, -.35 - r() * .5, 0, u); mesh(G.arm, skin, 0, -.2, 0, f); mesh(G.hand, kind === "gk" ? c : skin, 0, -.42, 0, f).scale.setScalar(kind === "gk" ? 1.6 : 1);
      }
      mesh(G.hip, b, 0, 1.05, 0, g).scale.z = .72; const t = mesh(G.torso, a, 0, 1.4, 0, g); t.scale.z = .66; const sh = mesh(G.sh, a, 0, 1.68, 0, g); sh.scale.set(1.08, .42, .66); mesh(G.neck, skin, 0, 1.82, 0, g); mesh(G.head, skin, 0, 1.98, .01, g).scale.y = 1.15; const hr = mesh(G.hair, hair, 0, 2, -.015, g); hr.rotation.x = -.25;
      g.traverse(m => { if (m.isMesh) { m.castShadow = !fade; m.receiveShadow = !fade; } }); g.scale.setScalar(.96 + r() * .07); return g;
    }
    const ballMap = tex(canvas(256, 128, c => { c.fillStyle = "#fff"; c.fillRect(0, 0, 256, 128); c.fillStyle = "#18231e"; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(21 + i * 43 + (j % 2) * 21, 16 + j * 32, 7, 0, 7); c.fill(); } }));
    const ball = mesh(new T.SphereGeometry(.125, 24, 16), std(0xffffff, { map: ballMap, roughness: .45 }), 0, .125, 0); ball.castShadow = true;

    // ---------- marks on the grass ----------
    const marks = new T.Group(); world.add(marks); const M = p => new T.Vector3(p[1] - 40, 0, 120 - p[0]);
    const paint = (c, o = .92) => flat(c, { transparent: true, opacity: o, side: T.DoubleSide, depthWrite: false });
    function ribbon(a, b, color, w, dash, y) {
      const A = M(a), d = M(b).sub(A), L = d.length(), u = d.clone().normalize(), n = new T.Vector3(-u.z, 0, u.x), v = [], put = (s, k) => { const p = A.clone().addScaledVector(u, s).addScaledVector(n, k); v.push(p.x, y, p.z); }, quad = (s, e, h) => { put(s, -h); put(e, -h); put(e, h); put(s, -h); put(e, h); put(s, h); };
      const end = Math.max(1, L - .9), tip = Math.min(1.5, end * .4); if (dash) for (let s = 1; s < end - tip; s += 1.7) quad(s, Math.min(s + 1, end - tip), w / 2); else quad(1, end - tip, w / 2);
      put(end - tip, -w * 1.5); put(end, 0); put(end - tip, w * 1.5); const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); marks.add(new T.Mesh(g, paint(color)));
    }
    const hoop = (p, r, c) => { const o = mesh(new T.RingGeometry(r, r + .16, 48), paint(c), M(p).x, .05, M(p).z, marks); o.rotation.x = -Math.PI / 2; };

    // ---------- state ----------
    let S = null, key = "", yaw = 0, pitch = -.16, back = false, full = false, fig = [], hits = [], tween = null, roll = null, frame = 0, W = 1, Hh = 1, live = true;
    const loc = () => M(S.ball), dirOf = p => { const d = M(p).sub(loc()); return Math.atan2(d.x, -d.z); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const hfov = () => 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect);
    // Neutral first look: towards goal and team-mates alike, so it never gives the answer away.
    function neutral() { let x = 0, z = 0; const add = (a, w) => { x += Math.sin(a) * w; z += Math.cos(a) * w; }; add(dirOf([120, 40]), Math.hypot(120 - S.ball[0], 40 - S.ball[1]) < 20 ? S.mates.length + 1 : 2.2); S.mates.forEach(p => add(dirOf(p), 1)); return Math.hypot(x, z) < .4 ? dirOf([120, 40]) : Math.atan2(x, z); }
    function pose(k) { // k = 1: at eye level, 0: high above
      const u = new T.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)), L = loc(), far = back ? 7 : 1.15, h = back ? 4.3 : 1.88, e = ease(k), p = L.clone().addScaledVector(u, -(far + (1 - e) * 26)); p.y = h + (1 - e) * 24;
      cam.position.copy(p); const t = (back ? pitch - .12 : pitch) * e + (1 - e) * -.72; cam.lookAt(p.x + u.x * Math.cos(t), p.y + Math.sin(t), p.z + u.z * Math.cos(t));
      if (!roll) { ball.position.copy(L).addScaledVector(u, .85); ball.position.y = .125; ball.rotation.y = -yaw; }
    }
    function people() {
      moving.traverse(o => { if (o.isMesh && o.material !== ghost) o.material.dispose(); }); moving.clear(); fig = []; hits = []; const L = loc(), add = (p, kind, i, fade) => { const f = figure(kind, i + (kind === "mate" ? 1 : 40), fade), w = M(p); f.position.set(w.x, 0, w.z); const d = L.clone().sub(w); f.rotation.y = Math.atan2(d.x, d.z); moving.add(f); return f; };
      S.mates.forEach((p, i) => { add(p, "mate", i, false); const w = M(p), h = mesh(G.hit, ghost, w.x, 1.2, w.z, moving); h.userData.i = i; hits.push(h); });
      S.opps.forEach((p, i) => { add(p, p[2] ? "gk" : "opp", i, !back && Math.hypot(p[0] - S.ball[0], p[1] - S.ball[1]) < 1.9); });
      if (back) { const f = figure("mate", 99, false); f.position.copy(L); f.rotation.y = Math.PI - yaw; moving.add(f); fig = [f]; }
      sun.target.position.copy(L).add(new T.Vector3(0, 0, -8)); sun.position.copy(sun.target.position).add(new T.Vector3(-34, 52, 30));
    }
    // the funnel in which an opponent closes the lane; the rule itself lives in model.js
    function cone(to, c) { const p = root.PassModel.funnel(S.ball, to).map(q => M(q)), v = []; for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) v.push(q.x, .028, q.z); const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); marks.add(new T.Mesh(g, paint(c, .3))); }
    function signs() {
      marks.children.forEach(c => { c.geometry.dispose(); c.material.dispose(); }); marks.clear(); glow.visible = false; if (S.hide) return;
      const { right, pick, played } = S;
      if (played != null && played !== right) ribbon(S.ball, S.mates[played], 0xffffff, .2, true, .035);
      if (pick != null && pick !== "b" && pick !== right) { const shut = S.vals[pick].shut; ribbon(S.ball, S.mates[pick], shut ? RED : 0xffffff, .3, false, .04); cone(S.mates[pick], shut ? RED : 0xffffff); if (shut) root.PassModel.closers(S.ball, S.mates[pick], S.opps).forEach(o => hoop(o, .7, RED)); }
      if (right === "b") { hoop(S.ball, 1.15, ORANGE); if (S.shoot) { ribbon(S.ball, [119.6, 40], ORANGE, .34, false, .045); glow.visible = true; } } else if (right != null) { ribbon(S.ball, S.mates[right], ORANGE, .34, false, .045); hoop(S.mates[right], .75, ORANGE); }
    }

    // ---------- labels ----------
    const v3 = new T.Vector3();
    function labels() {
      const seen = [], side = { l: [], r: [] }, half = hfov() / 2;
      const text = i => S.hide ? "" : S.vals[i].off ? "offside" : S.vals[i].shut ? S.vals[i].t + "<i>closed</i>" : S.vals[i].t;
      S.mates.forEach((p, i) => { const b = labs.children[i], w = M(p); v3.set(w.x, 2.35, w.z).project(cam); const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * Hh, a = wrap(Math.atan2(w.x - cam.position.x, -(w.z - cam.position.z)) - yaw), inside = v3.z < 1 && x > 24 && x < W - 24 && Math.abs(a) < Math.max(half, .2);
        b.className = (inside ? "lab" : "lab edge") + (!S.hide && S.right === i ? " top" : "") + (S.pick === i ? " on" : "") + (!S.hide && (S.vals[i].shut || S.vals[i].off) ? " shut" : ""); const t = text(i);
        b.innerHTML = `<b>${LETTERS[i] || ""}</b>${t ? `<span>${t}</span>` : ""}`; b.dataset.edge = inside ? "" : "1"; b.setAttribute("aria-label", inside ? `Pass to player ${LETTERS[i]}${t ? ", " + t.replace(/<.*?>/g, " ") : ""}` : `Turn to player ${LETTERS[i]}`);
        if (inside) seen.push({ b, x: clamp(x, b.offsetWidth / 2 + 4, W - b.offsetWidth / 2 - 4), y: Math.max(y, 74), d: w.distanceTo(cam.position), w: b.offsetWidth, h: b.offsetHeight }); else side[a < 0 ? "l" : "r"].push({ b, a: Math.abs(a) }); });
      const done = [], chip = (b, k, n) => { b.classList.add(k); const w = b.offsetWidth, h = b.offsetHeight, x = k === "l" ? 6 : W - w - 6, y = 60 + n * 44; b.style.transform = `translate(${x}px,${y}px)`; done.push({ x: x + w / 2, y: y + h, w, h }); };
      for (const k of ["l", "r"]) side[k].sort((p, q) => p.a - q.a).forEach((s, n) => chip(s.b, k, n));
      const g = labs.lastChild, ga = wrap(dirOf([120, 40]) - yaw), vis = Math.abs(ga) < half; g.hidden = vis; if (!vis) { const k = ga < 0 ? "l" : "r"; g.className = "lab edge goal"; chip(g, k, side[k].length); }
      seen.sort((p, q) => p.d - q.d);
      for (const s of seen) { let y = s.y, n = 0; const clash = () => done.find(k => Math.abs(k.x - s.x) < (k.w + s.w) / 2 + 2 && Math.abs(k.y - y) < s.h + 1); let k; while ((k = clash()) && n++ < 12) y = k.y - s.h - 2; if (y < 74) { y = s.y; n = 0; while ((k = clash()) && n++ < 12) y = k.y + s.h + 2; } s.y = y; done.push(s); s.b.style.transform = `translate(${s.x - s.w / 2}px,${y - s.h}px)`; }
    }
    function chrome() {
      q(".cap").textContent = S.caption; q(".verdict").innerHTML = S.verdict; const h = q(".hold"); h.innerHTML = `Keep the ball${S.hide ? "" : ` <b>${S.me}</b>`}`; h.className = "hold" + (!S.hide && S.right === "b" ? " top" : "") + (S.pick === "b" ? " on" : ""); el.classList.toggle("more", !!S.more);
    }

    // ---------- drawing, only when something changes ----------
    const ask = () => { if (!frame && live) frame = requestAnimationFrame(tick); };
    function tick(now) {
      frame = 0; if (!S || !live || !W) return; let more = false, k = 1;
      if (tween) { tween.t0 = tween.t0 ?? now; const p = clamp((now - tween.t0) / tween.ms, 0, 1); if (tween.fly) k = p; if (tween.to != null) yaw = tween.from + tween.d * ease(p); if (p < 1) more = true; else tween = null; }
      if (roll) { roll.t0 = roll.t0 ?? now; const p = clamp((now - roll.t0) / roll.ms, 0, 1); ball.position.lerpVectors(roll.a, roll.b, 1 - (1 - p) ** 2); ball.position.y = .125 + (roll.up || 0) * Math.sin(p * 1.6); ball.rotation.x = -p * roll.a.distanceTo(roll.b) * 4; if (p < 1) more = true; else if (now - roll.t0 > roll.ms + 500) roll = null; else more = true; }
      pose(k); if (fig[0]) fig[0].rotation.y = Math.PI - yaw; gl.render(world, cam); labels(); labs.style.opacity = k < .75 ? 0 : 1; on.look?.(yaw, hfov()); if (more) ask();
    }
    const turn = (to, ms = 450) => { const d = wrap(to - yaw); if (calm()) { yaw += d; tween = null; } else tween = { from: yaw, d, to, ms }; ask(); };
    function kick(i) { const u = new T.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)), a = loc().addScaledVector(u, .85), shot = i === "b"; if (shot && !S.shoot || calm()) return; const b = shot ? new T.Vector3(1.6 * Math.sign(-loc().x || 1), 0, -1.2) : M(S.mates[i]).addScaledVector(M(S.mates[i]).sub(loc()).normalize(), -.6); roll = { a, b, ms: 350 + a.distanceTo(b) * 26, up: shot ? 1.1 : 0 }; }
    function size() { const r = el.getBoundingClientRect(); W = r.width; Hh = r.height - q(".foot").offsetHeight; if (!W || Hh < 1) return; cv.style.height = labs.style.height = Hh + "px"; gl.setSize(W, Hh, false); cam.aspect = W / Hh; cam.fov = clamp(2 * Math.atan(Math.tan(41 * Math.PI / 180) / cam.aspect) * 180 / Math.PI, 48, 74); cam.updateProjectionMatrix(); ask(); }
    const ro = new ResizeObserver(size); ro.observe(el); ro.observe(q(".foot"));

    function set(n) {
      const was = S, id = JSON.stringify([n.ball, n.mates, n.opps]), fresh = id !== key; S = n; key = id;
      if (labs.children.length !== n.mates.length + 1) { labs.innerHTML = n.mates.map((_, i) => `<button type="button" data-i="${i}"></button>`).join("") + '<button type="button" class="lab edge goal" data-goal="1"><span>Goal</span></button>'; }
      if (fresh) { roll = null; for (const b of labs.children) if (!b.dataset.goal) { b.className = "lab"; b.textContent = ""; } yaw = neutral(); pitch = -.16; people(); tween = calm() ? null : { fly: true, ms: 1300 }; }
      signs(); chrome(); const told = was && !fresh && was.hide && !n.hide && n.pick != null;
      if (told) { kick(n.pick); const seeing = n.right === "b" ? (n.shoot ? dirOf([120, 40]) : yaw) : dirOf(n.mates[n.right]); if (Math.abs(wrap(seeing - yaw)) > hfov() / 2 - .15) setTimeout(() => turn(seeing, 700), 700); }
      ask();
    }
    // ---------- input ----------
    let g = null; const ray = new T.Raycaster();
    cv.addEventListener("pointerdown", e => { g = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, far: false }; });
    cv.addEventListener("pointermove", e => { if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; if (!g.far && Math.hypot(dx, dy) < 7) return; if (!g.far) { g.far = true; try { cv.setPointerCapture(e.pointerId); } catch (x) { } } tween = null; yaw = g.yaw - dx / W * hfov(); if (full || e.pointerType === "mouse") pitch = clamp(g.pitch + dy / Hh * 1.1, -.75, .3); ask(); });
    const up = e => { if (!g || e.pointerId !== g.id) return; const tap = !g.far && e.type === "pointerup"; g = null; if (!tap) return; const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / W * 2 - 1, y: 1 - (e.clientY - r.top) / Hh * 2 }, cam); const h = ray.intersectObjects([...hits, ball])[0]; if (h) on.pick(h.object === ball ? "b" : h.object.userData.i); };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("keydown", e => { const d = { ArrowLeft: -.2, ArrowRight: .2 }[e.key]; if (d) { e.preventDefault(); tween = null; yaw += d; ask(); } });
    labs.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.goal) return turn(dirOf([120, 40])); const i = +b.dataset.i; if (b.dataset.edge) turn(dirOf(S.mates[i])); else on.pick(i); });
    q(".nxt").onclick = () => on.next?.();
    q(".hold").onclick = () => on.pick("b");
    const expand = v => { full = v; el.classList.toggle("full", v); document.documentElement.style.overflow = v ? "hidden" : ""; const b = q("[data-t=full]"); b.setAttribute("aria-pressed", v); b.textContent = v ? "Close" : "Full view"; size(); };
    q(".tools").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.t === "full") return expand(!full); back = !back; b.setAttribute("aria-pressed", back); b.textContent = back ? "Player's eyes" : "Step back"; if (S) { people(); ask(); } });
    addEventListener("keydown", e => { if (e.key === "Escape" && full) expand(false); });
    cv.addEventListener("webglcontextlost", e => { e.preventDefault(); live = false; on.fail?.(); });
    return { set, size, expand, show(v) { live = v; if (v) size(); else if (full) expand(false); }, get yaw() { return yaw; }, turnTo: i => turn(dirOf(S.mates[i]), 1) };
  }
  const able = () => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } };
  root.Pitch3D = { create, able, LETTERS };
})(self);
