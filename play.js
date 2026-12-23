// Playing with the jar. Nothing here touches the plan or the saved data.
// Tap: it wobbles. Three taps: the starter collapses, then grows back. Hold and shake for two seconds: it boils over.
// A copy of the jar does the acting on a layer above the page, so render() can redraw the real one underneath in peace.
{
const HOLD = .18, SHAKE = 2, DOWN = 2.5, GROW = 2, MESS = 3, FADE = .8, INK = '#6b4a22', NS = 'http://www.w3.org/2000/svg';
const real = () => document.querySelector('#app .jar'), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mixv = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, rnd = (a, b) => a + Math.random() * (b - a);
const tex = new Image(); tex.src = 'dough.webp';
let g = null, finger = null; // g: the running show; finger: what is pressed right now

// A soft, lumpy puddle, as path text
function shape() {
  const w = [[2, .13], [3, .12], [4, .07], [5, .06], [7, .035]].map(([k, a]) => [k, a * rnd(.5, 1.25), rnd(0, 6.28)]);
  return Array.from({ length: 22 }, (_, i) => w.reduce((s, [k, a, f]) => s + a * Math.cos(k * i / 22 * 6.2832 + f), .95));
}
function blob(cx, cy, r, sh) {
  const P = sh.map((k, i) => { const a = i / sh.length * 2 * Math.PI; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]; }), m = (p, q) => `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`;
  return `M${m(P[P.length - 1], P[0])}` + P.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${m(p, P[(i + 1) % P.length])}`).join('') + 'Z';
}
// A run of dough: flows out of something wider and ends in a heavy round drop. Same direction as blob(), or they cut holes in each other
function tongue(x, y, w, len) {
  const e = y + Math.max(len, w * 1.2), a = x - w / 2, b = x + w / 2, n = e - w * .8, m = Math.min(n, y + w * 1.1), v = (...p) => p.map(q => q.toFixed(1)).join(' ');
  return `M${v(b + w * .22, y)}C${v(b + w * .1, y + w * .15, b, y + w * .5, b, m)}C${v(b - w * .16, m + (n - m) * .4, b - w * .1, n - (n - m) * .25, b, n)}C${v(b + w * .26, e + w * .22, a - w * .26, e + w * .22, a, n)}C${v(a + w * .1, n - (n - m) * .25, a + w * .16, m + (n - m) * .4, a, m)}C${v(a, y + w * .5, a - w * .1, y + w * .15, a - w * .22, y)}Z`;
}

function start() {
  const o = real(); if (!o) return null;
  const stage = document.createElement('div'); stage.id = 'play'; stage.innerHTML = '<canvas></canvas>';
  const j = o.cloneNode(true); j.removeAttribute('role'); j.setAttribute('aria-hidden', 'true');
  j.querySelector('clipPath').id = 'p-fill';
  const add = (tag, at, into = j) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); into.append(e); return e; };
  j.querySelector('defs').insertAdjacentHTML('beforeend', `<clipPath id="p-in"><path d="M88 140V188C84 226 37 268 37 345V1100H523V345C523 268 476 226 472 188V140Z"/></clipPath><clipPath id="p-glass"><path d="M0 134Q280 108 560 134V1122H0Z"/></clipPath><clipPath id="p-cap"><path d="M0 0H560V138Q280 112 0 138Z"/></clipPath><clipPath id="p-goo"><path/></clipPath><clipPath id="p-lidgoo"><path/></clipPath>`);
  const base = j.querySelector(':scope>image'), top = j.querySelector('.top'), fill = j.querySelector(':scope>g[clip-path]'), edge = j.querySelector('.edge');
  base.setAttribute('clip-path', 'url(#p-glass)'); fill.setAttribute('clip-path', 'url(#p-fill)');
  const inside = add('g', { 'clip-path': 'url(#p-in)' }); base.after(inside);
  const film = add('path', { class: 'smear', opacity: 0 }, inside), old = j.querySelector(':scope>.smear'); if (old) inside.append(old);
  inside.append(top, fill, edge);
  const goo = add('g', {}), lid = add('g', {}), wet = (into, id) => { const e = document.createElementNS(NS, 'g'); into.append(e); e.innerHTML = `<path fill="none" stroke="${INK}" stroke-width="11" stroke-linejoin="round"/><image href="dough.webp" x="-60" y="-40" width="680" height="1180" preserveAspectRatio="none" clip-path="url(#${id})"/><path fill="none" stroke="#fffdf4" stroke-opacity=".7" stroke-width="9" stroke-linecap="round"/>`; return e; };
  const gooIn = wet(goo, 'p-goo'); add('image', { href: 'jar.webp', width: 560, height: 1122, 'clip-path': 'url(#p-cap)' }, lid); const lidIn = wet(lid, 'p-lidgoo');
  goo.style.display = lidIn.style.display = 'none';
  stage.append(j); document.body.append(stage); arm(j);
  const y0 = +o.dataset.y, d0 = +o.dataset.d;
  g = { T: 0, stage, j, cv: stage.firstChild, body: j.querySelector('#p-fill path'), img: fill.querySelector('image'), top, edge, film, goo, gooIn, lid, lidIn, y0, d0, y: y0, x: 0, yy: 0, vx: 0, vy: 0, a: 0, va: 0, s: 0, vs: 0, b: 0, vb: 0, shake: 0, speed: 0, taps: [], fall: null, mess: null, bits: [], hid: false };
  place(); draw(); loop();
  return g;
}
const stop = () => { if (!g) return; g.stage.remove(); g = null; document.documentElement.classList.remove('playing'); };
const show = () => { if (g && !g.hid) { g.hid = true; document.documentElement.classList.add('playing'); } };
function place() {
  const r = real().getBoundingClientRect(); g.w = r.width; g.h = r.height; g.left = r.left + scrollX; g.topY = r.top + scrollY; g.sc = r.width / 560;
  Object.assign(g.j.style, { left: g.left + 'px', top: g.topY + 'px', width: r.width + 'px', height: r.height + 'px' });
}
let raf = 0, last = 0;
const loop = () => { cancelAnimationFrame(raf); last = 0; const f = t => { if (!g) return; tick(last ? Math.min(.034, (t - last) / 1000) : .016); last = t; if (g) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); };

function tap() {
  show(); const d = Math.random() < .5 ? -1 : 1, n = g.T;
  g.taps = [...g.taps.filter(t => n - t < 1.6), n]; const k = 1 + .35 * (g.taps.length - 1);
  g.va += d * 125 * k; g.vs += d * 260 * k; g.vb += 120 * k;
  if (g.taps.length >= 3 && !g.fall && !g.mess) { g.taps = []; g.fall = { t: g.T, to: g.y0 + (1010 - g.y0) * .74 }; g.vb -= 500; g.vs += d * 200; }
}
function spill() {
  if (g.mess) clearMess();
  g.mess = { t: g.T, home: null, next: 0, on: 1,
    runs: Array.from({ length: 8 }, (_, i) => ({ x: 104 + i * 50 + rnd(-8, 8), w: rnd(38, 74), len: [330, 620, 210, 780, 400, 880, 260, 560, 300][i] * rnd(.85, 1.08), at: rnd(0, .5), tau: rnd(.5, 1.3) })),
    spots: [[128, 640, 46], [418, 800, 58], [270, 940, 34]].map(([x, y, r]) => ({ x: x + rnd(-30, 30), y: y + rnd(-60, 60), r, at: rnd(.2, 1.2), sh: shape() })),
    lid: [[128, 48, 62], [300, 30, 50], [418, 62, 60], [222, 84, 40], [496, 40, 30]].map(([x, y, r]) => ({ x: x + rnd(-14, 14), y, r, at: rnd(0, .7), sh: shape(), run: rnd(20, 70) })) };
  g.shake = SHAKE; sizeCanvas(); g.goo.style.display = g.lidIn.style.display = '';
  for (let i = 0; i < 16; i++) fling(scrollY + (i + Math.random()) / 16 * innerHeight);
  for (let y = scrollY + innerHeight; y < g.ch - 20; y += rnd(60, 110)) fling(y); // and further down the page
}
function clearMess() { g.mess = null; g.bits = []; if (!finger?.held) g.shake = 0; g.goo.style.display = g.lidIn.style.display = 'none'; g.goo.style.opacity = g.lidIn.style.opacity = g.cv.style.opacity = ''; g.cv.getContext('2d').clearRect(0, 0, g.cv.width, g.cv.height); }
// The mess lies on the page itself, so it goes on below the edge of the screen and follows when you scroll
function sizeCanvas() {
  const w = document.documentElement.clientWidth, h = Math.ceil(Math.min(document.body.scrollHeight, scrollY + innerHeight * 3)), q = Math.min(2, devicePixelRatio || 1);
  g.cw = w; g.ch = h; g.cv.width = w * q; g.cv.height = h * q; Object.assign(g.cv.style, { width: w + 'px', height: h + 'px', top: 0 });
  const c = g.cv.getContext('2d'); c.setTransform(q, 0, 0, q, 0, 0); g.pat = null;
  if (tex.complete && tex.naturalWidth) { // the painting mirrored in both directions, so no seams show where it repeats
    const s = .42 * q, W = Math.round(tex.naturalWidth * s), H = Math.round(tex.naturalHeight * s), m = document.createElement('canvas'); m.width = 2 * W; m.height = 2 * H; const d = m.getContext('2d');
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { d.setTransform(a, 0, 0, b, a < 0 ? 2 * W : 0, b < 0 ? 2 * H : 0); d.drawImage(tex, 0, 0, W, H); }
    g.pat = c.createPattern(m, 'repeat'); g.pat.setTransform(new DOMMatrix().scale(1 / q));
  }
}
// Throw a lump from under the lid towards a spot on the screen. Y is where on the page it lands.
function fling(Y = scrollY + Math.random() * innerHeight) {
  if (g.bits.length > 74) return;
  const a = g.a * Math.PI / 180, px = g.left + g.w / 2 + g.x, py = g.topY + g.h * .75 + g.yy, up = g.h * .63, side = rnd(-.42, .42) * g.w;
  const x = px + Math.sin(a) * up + Math.cos(a) * side, y = py - Math.cos(a) * up + Math.sin(a) * side, f = rnd(.3, .62), G = 1500;
  const X = rnd(.03, .97) * g.cw, big = Math.random();
  g.bits.push({ x, y, vx: (X - x) / f, vy: (Y - y - G * f * f / 2) / f, G, end: g.T + f, r: big > .75 ? rnd(36, 60) : big > .35 ? rnd(16, 32) : rnd(5, 12), sh: shape(), runs: big > .35 ? Array.from({ length: big > .75 ? 3 : 1 + (Math.random() < .5) }, (_, i, a) => [(big > .75 ? [-.45, .05, .45][i] : rnd(-.4, .4)) + rnd(-.1, .1), rnd(.22, .4), rnd(.3, 2.6), rnd(.8, 2.2)]) : [], dots: Array.from({ length: 4 }, () => [rnd(0, 6.28), rnd(1.35, 2.1), rnd(.06, .17)]) });
}

function tick(dt) {
  if (!real()) return stop();
  g.T += dt; place(); const held = finger?.held, m = g.mess;
  // springs, in small steps so they never explode
  const tx = held ? finger.x - finger.x0 : 0, ty = held ? finger.y - finger.y0 : 0, N = Math.ceil(dt * 240), h = dt / N;
  for (let i = 0; i < N; i++) {
    const k = held ? 1100 : 420, c = held ? 44 : 25, ax = k * (tx - g.x) - c * g.vx, ay = k * (ty - g.yy) - c * g.vy;
    g.vx += ax * h; g.vy += ay * h; g.x += g.vx * h; g.yy += g.vy * h;
    const lean = held ? clamp(g.vx * .024, -26, 26) : 0; g.va += ((held ? 320 : 900) * (lean - g.a) - (held ? 15 : 17) * g.va) * h; g.a += g.va * h;
    g.vs += (-190 * g.s - 5.5 * g.vs - ax * .5) * h; g.s = clamp(g.s + g.vs * h, -95, 95);
    g.vb += (-260 * g.b - 7 * g.vb + ay * .3) * h; g.b = clamp(g.b + g.vb * h, -55, 55);
  }
  g.speed = mixv(g.speed, Math.hypot(g.vx, g.vy), 1 - Math.exp(-dt / .18));
  if (held && g.speed > 110) g.shake = Math.min(SHAKE, g.shake + dt); else if (!m || m.home != null) g.shake = Math.max(0, g.shake - dt * (held ? .5 : 1.6));
  if (held && g.shake >= SHAKE && (!m || m.fade)) spill();
  // how high the dough stands
  const p = g.shake / SHAKE; let y = mixv(g.y0, 172, p * p * (3 - 2 * p)); g.filmy = 0;
  if (g.fall) {
    const f = g.fall, t = g.T - f.t, D = .55;
    if (p > .25 || t >= D + DOWN + GROW) g.fall = null;
    else { const q = t < D ? 1 - (1 - t / D) ** 3 : t < D + DOWN ? 1 : 1 - ease((t - D - DOWN) / GROW); y = mixv(y, f.to, q); g.filmy = q; if (t > D + DOWN && !f.up) { f.up = 1; g.vb += 60; } }
  }
  g.y = y;
  const M = g.mess;
  if (M) {
    if (held) { M.home = M.fade ? M.home : null; M.on = 1; if (!M.fade && g.speed > 160 && g.T > M.next) { fling(); M.next = g.T + .07; } }
    else { M.on = Math.max(.22, M.on - dt * 1.6); if (M.home == null && Math.hypot(g.x, g.yy) < 3) M.home = g.T; }
    if (M.home != null && g.T - M.home > MESS) { M.fade = 1; const o = 1 - (g.T - M.home - MESS) / FADE; if (o <= 0) clearMess(); else g.goo.style.opacity = g.lidIn.style.opacity = g.cv.style.opacity = o; }
  }
  draw(); if (g.mess) paint();
  if (!finger && !g.fall && !g.mess && g.shake === 0 && g.T - (g.taps[g.taps.length - 1] ?? -9) > .5 && Math.hypot(g.x, g.yy) < .3 && Math.hypot(g.vx, g.vy) < 4 && Math.abs(g.a) < .08 && Math.abs(g.va) < 2 && Math.abs(g.s) < 1.2 && Math.abs(g.vs) < 14 && Math.abs(g.b) < 1.2 && Math.abs(g.vb) < 18) stop();
}

function draw() {
  const { y, s, T } = g, n = v => v.toFixed(1), hw = y > 345 ? 243 : mixv(192, 243, clamp((y - 185) / 160, 0, 1)), L = 280 - hw, R = 280 + hw;
  const dome = mixv(g.d0, -26, g.filmy || 0) * (1 - .7 * g.shake / SHAKE) + g.b;
  g.j.style.transform = `translate(${n(g.x)}px,${n(g.yy)}px) rotate(${g.a.toFixed(2)}deg)`;
  const e = `M${n(L)} ${n(y + s)}C${n(L + 90)} ${n(y + 15 - dome + s * .6)} ${n(L + 150)} ${n(y + 21 - dome + s * .38)} 280 ${n(y + 19 - dome)}S${n(R - 70)} ${n(y + 12 - dome - s * .7)} ${n(R)} ${n(y - s)}`;
  g.edge.setAttribute('d', e);
  g.body.setAttribute('d', `${e}${y < 345 ? `L523 345` : ''}V985C519 1040 473 1068 430 1076C330 1086 220 1084 140 1074C80 1066 43 1040 37 985${y < 345 ? 'V345' : ''}Z`);
  g.top.setAttribute('cy', n(y)); g.top.setAttribute('rx', n(hw)); g.top.setAttribute('ry', n(Math.max(8, 20 + dome * .3))); g.top.setAttribute('transform', `rotate(${n(-Math.atan2(s, hw) * 57.3)} 280 ${n(y)})`);
  // going down the bubbles are squashed, going up more of the painting shows
  const iy = y > g.y0 ? 1085 - 720 * Math.max(.3, (1085 - y) / (1085 - g.y0)) : Math.min(365, y - 60); g.img.setAttribute('y', n(iy)); g.img.setAttribute('height', n(1085 - iy));
  if (g.filmy) g.film.setAttribute('d', `M37 ${g.y0}C130 ${g.y0 + 18} 210 ${g.y0 - 12} 300 ${g.y0 + 10}S460 ${g.y0 - 8} 523 ${g.y0 + 4}V${n(y + 20)}H37Z`); g.film.setAttribute('opacity', g.filmy ? 1 : 0);
  // the lid has a life of its own once the pressure builds
  const M = g.mess, A = M ? (M.fade ? 0 : M.on) : clamp(g.shake / SHAKE * 2 - 1, 0, 1) * .6;
  g.lid.setAttribute('transform', A ? `translate(${n(A * 5 * Math.sin(T * 37))} ${n(-A * (7 + 8 * Math.abs(Math.sin(T * 29))))}) rotate(${n(A * 2.6 * Math.sin(T * 43 + 1))} 280 120)` : '');
  if (!M) return;
  const t = T - M.t, out = (at, tau) => t < at ? 0 : 1 - Math.exp(-(t - at) / tau), set = (el, id, d, hi) => { el.children[0].setAttribute('d', d); g.j.querySelector(`#${id} path`).setAttribute('d', d); el.children[2].setAttribute('d', hi); };
  const c = out(0, .18); let d = `M52 104Q280 84 508 104V${n(110 + 50 * c)}Q470 ${n(120 + 120 * c)} 410 ${n(112 + 82 * c)}T300 ${n(112 + 118 * c)}T190 ${n(112 + 74 * c)}T110 ${n(112 + 96 * c)}T52 ${n(110 + 50 * c)}Z`, hi = '';
  for (const r of M.runs) { const l = r.len * out(r.at, r.tau); if (l > 4) { d += tongue(r.x, 126 + 45 * c, r.w * (.6 + .4 * c), l); if (l > 90) hi += `M${n(r.x - r.w * .24)} ${n(118 + l * .62)}V${n(118 + l - r.w * .55)}`; } }
  for (const b of M.spots) { const k = out(b.at, .06); if (k) { d += blob(b.x, b.y, b.r * k, b.sh); hi += `M${n(b.x - b.r * .35)} ${n(b.y - b.r * .3)}l${n(b.r * .2)} ${n(-b.r * .12)}`; } }
  set(g.gooIn, 'p-goo', d, hi);
  d = hi = ''; for (const b of M.lid) { const k = out(b.at, .06); if (k) { d += blob(b.x, b.y, b.r * k, b.sh) + tongue(b.x + b.r * .1, b.y + b.r * .3, b.r * .55, (b.r + b.run) * out(b.at, .9)); hi += `M${n(b.x - b.r * .35)} ${n(b.y - b.r * .3)}l${n(b.r * .2)} ${n(-b.r * .12)}`; } }
  set(g.lidIn, 'p-lidgoo', d, hi);
}
// Lumps in the air and on the page
function paint() {
  const c = g.cv.getContext('2d'); c.clearRect(0, 0, g.cw, g.ch); c.lineJoin = 'round';
  const down = [], air = [];
  for (const b of g.bits) {
    const age = g.T - b.end;
    if (age < 0) { air.push(b); continue; }
    if (!b.hit) { b.hit = 1; b.f0 ??= 0; b.X = b.x + b.vx * b.f0; b.Y = b.y + b.vy * b.f0 + b.G * b.f0 * b.f0 / 2; }
    const fat = Math.min(6, b.r * .3), k = Math.min(1, age / .11), pop = age < .11 ? .35 + .8 * k : 1 + .15 * Math.exp(-(age - .11) / .07), r = b.r * pop;
    let d = blob(b.X, b.Y, r - fat, b.sh), dots = ''; for (const [q, w, l, tau] of b.runs) d += tongue(b.X + q * b.r, b.Y + b.r * .2, Math.max(1.5, b.r * w - 1.5 * fat), b.r * (.7 + l * (1 - Math.exp(-age / tau))));
    for (const [a, q, z] of b.dots) if (b.r > 9) { const x = b.X + Math.cos(a) * r * q, y = b.Y + Math.sin(a) * r * q, z2 = r * z; dots += `M${x + z2} ${y}A${z2} ${z2} 0 1 1 ${x - z2} ${y}A${z2} ${z2} 0 1 1 ${x + z2} ${y}Z`; }
    down.push([b, r, new Path2D(d), new Path2D(dots), 2 * fat]);
  }
  // all outlines first and all dough on top, so puddles that touch become one
  c.fillStyle = g.pat || '#ecd7a3'; c.strokeStyle = INK; for (const x of down) { c.lineWidth = 4 + x[4]; c.stroke(x[2]); c.lineWidth = 4; c.stroke(x[3]); }
  c.strokeStyle = c.fillStyle; for (const x of down) { c.lineWidth = x[4]; c.stroke(x[2]); c.fill(x[2]); c.fill(x[3]); }
  c.strokeStyle = '#fffdf4b8'; c.lineCap = 'round'; for (const [b, r] of down) { c.lineWidth = Math.max(1.5, b.r * .1); c.beginPath(); c.arc(b.X, b.Y, r * .55, 3.5, 4.4); c.stroke(); }
  for (const b of air) {
    b.f0 ??= b.end - g.T; const k = b.f0 - b.end + g.T, r = Math.max(4, b.r * .42), F = new Path2D(blob(0, 0, r, b.sh));
    c.save(); c.translate(b.x + b.vx * k, b.y + b.vy * k + b.G * k * k / 2); c.rotate(Math.atan2(b.vy + b.G * k, b.vx)); c.scale(1.35, .8); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(F); c.fillStyle = g.pat || '#ecd7a3'; c.fill(F); c.restore();
  }
}

// ---------- the finger
function arm(el) {
  el ||= real(); if (!el || el.armed) return; el.armed = 1;
  // a quick swipe still scrolls the page; once the jar is picked up, the page stays still
  el.addEventListener('touchmove', e => { if (finger?.held && e.cancelable) e.preventDefault(); }, { passive: false });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
const pick = () => { if (finger && !finger.held && (g || start())) { show(); finger.held = true; finger.x0 = finger.x - g.x; finger.y0 = finger.y - g.yy; document.documentElement.classList.add('grab'); } };
document.addEventListener('pointerdown', e => {
  if (finger || e.button || !e.target.closest?.('.jar') || !(g || start())) return;
  finger = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, mouse: e.pointerType === 'mouse', far: 0, t: performance.now() }; finger.timer = setTimeout(pick, HOLD * 1000);
  if (finger.mouse) e.preventDefault();
});
document.addEventListener('pointermove', e => {
  if (e.pointerId !== finger?.id) return; finger.x = e.clientX; finger.y = e.clientY; finger.far = Math.max(finger.far, Math.hypot(finger.x - finger.sx, finger.y - finger.sy));
  if (finger.mouse && finger.far > 5) pick();
});
const lift = e => {
  if (e.pointerId !== finger?.id) return; const f = finger; finger = null; clearTimeout(f.timer); document.documentElement.classList.remove('grab');
  if (g && e.type === 'pointerup' && f.far < 9 && performance.now() - f.t < 450) tap();
};
addEventListener('resize', () => { if (g?.mess && g.cw !== document.documentElement.clientWidth) clearMess(); });
document.addEventListener('pointerup', lift); document.addEventListener('pointercancel', lift);
window.jarPlay = { arm: () => arm(), tick: dt => g && tick(dt), get state() { return g; }, get finger() { return finger; } };
}
