// On an iPhone the menu moved with the page: in Safari the address bar folds away, and from the Home Screen the whole page slides under the status bar.
// So on iPhones the page scrolls inside <body> instead, and nothing around it can move.
if (typeof navigator.standalone === 'boolean' && top === self) {
  const B = document.body, R = document.documentElement; R.classList.add('still');
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => B.scrollTop });
  const outer = window.scrollTo.bind(window);
  window.scrollTo = (...a) => B.scrollTo(...a); window.scrollBy = (...a) => B.scrollBy(...a);
  // <body> keeps its own bounce at both ends. Only a pull on something that can't scroll (the menu, a short dialog) is stopped, or iPhone moves the whole page, menu and all
  let from = null; const scrolls = el => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY);
  const room = (el, up) => { if (!el.closest?.('nav,dialog,#talks')) return true; for (; el && el !== B; el = el.parentElement) if (scrolls(el) && (getComputedStyle(el).overscrollBehaviorY !== 'auto' || (up ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0))) return true; return false; };
  addEventListener('touchstart', e => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, el: e.target, on: null } : null; }, { passive: true });
  for (const e of ['touchend', 'touchcancel']) addEventListener(e, () => { from = null; }, { passive: true });
  addEventListener('touchmove', e => {
    if (!from || e.touches.length > 1 || !e.cancelable || from.on) return; const t = e.touches[0], dx = t.clientX - from.x, dy = t.clientY - from.y; if (!dx && !dy) return;
    if (from.el.closest?.('input[type=range]') || getSelection()?.type === 'Range') return; if (Math.abs(dx) > Math.abs(dy) && wide(from.el)) return;
    if (!from.el.closest?.('nav') && room(from.el, dy < 0)) from.on = true; else e.preventDefault();
  }, { passive: false });
  const wide = el => { for (; el && el !== B; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true; return false; };
  // Some iPhones lay a Home Screen app out in the full height of the screen but start it below the status bar, so the bottom hangs over the edge.
  // --cut is how much; everything at the bottom is lifted by it (index.html). Not measured while the keyboard is up.
  // The page around <body> rests one point below its own top. A tap on the clock takes it to the top, and that is how we know to scroll <body> up.
  // --rest is that one point, so both positions look the same. iPhone holds the page at the top for almost two seconds after the tap; only then it goes back.
  const home = navigator.standalone, probe = document.createElement('i'); probe.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top,0px)'; R.append(probe); R.classList.toggle('home', home);
  let lift = 0, wait, quiet = 0, held = 0; const put = (v, rest = 0) => { lift = v; R.style.setProperty('--cut', v - rest + 'px'); R.style.setProperty('--rest', rest + 'px'); }, hush = t => { quiet = Math.max(quiet, performance.now() + t); }, typing = () => document.activeElement?.matches('input:not([type=checkbox],[type=radio],[type=range]),textarea,select');
  const cut = () => {
    if (typing() || from) return; if (performance.now() < held) { clearTimeout(wait); wait = setTimeout(cut, held - performance.now() + 20); return; } const h = R.clientHeight, d = h - innerHeight, T = probe.offsetHeight, up = home && innerWidth < h && h >= screen.height;
    if (lift && d === lift - 1) return; // at rest
    if (home && d > 0 && d < 90) { put(Math.abs(d - T) < 3 ? T : d); try { localStorage['sl-cut'] = lift; } catch {} } else if (d || !up) put(0); else if (lift || T) put(lift || T); else return; // not known yet: moving the page now would slide it under the status bar. Or still loading, or the keyboard left the page pushed up
    if (lift || window.pageYOffset !== 1) { hush(200); if (lift) put(lift, 1); outer(0, lift ? 1 - lift : 1); }
  };
  const soon = () => { clearTimeout(wait); wait = setTimeout(cut, 150); }, shift = () => { hush(900); soon(); };
  const clock = () => {
    if (from || performance.now() < Math.max(quiet, held) || typing() || document.querySelector('dialog[open],#talks:not([hidden])') || (lift ? R.clientHeight - innerHeight < lift : window.pageYOffset > 0)) return;
    held = performance.now() + 2200; if (lift) put(lift); B.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }); cut();
  };
  try { if (home && innerWidth < R.clientHeight && R.clientHeight >= screen.height) put(+localStorage['sl-cut'] || 0); } catch {} // from last time, so the menu is right from the first moment
  cut(); for (const e of ['resize', 'touchend', 'touchcancel']) addEventListener(e, soon, { passive: true });
  for (const e of ['pageshow', 'focusin', 'focusout', 'orientationchange']) addEventListener(e, shift); document.addEventListener('visibilitychange', shift);
  addEventListener('scroll', e => { if (e.target === document) { clock(); soon(); } }, { passive: true }); for (const e of ['resize', 'scroll']) visualViewport.addEventListener(e, () => { clock(); if (home && !lift) cut(); soon(); }); for (const t of [400, 800, 1600, 3000]) setTimeout(cut, t); new ResizeObserver(soon).observe(probe);
}
// Playing with the jar. Nothing here touches the plan or the saved data.
// Tap: it wobbles. Three taps: the starter collapses, then grows back. Hold and shake for two seconds: it boils over.
// A copy of the jar does the acting on a layer above the page, so render() can redraw the real one underneath in peace.
// Everything in and on the jar is drawn picture by picture (art/jar0-15.webp) with hard cuts, like the folds in bake.js.
(() => { // closed around itself, so its names never meet those in app/
const HOLD = .18, SHAKE = 2, DOWN = 2.5, GROW = 2, MESS = 3, FADE = .8, INK = '#6b4a22', NS = 'http://www.w3.org/2000/svg';
const real = () => document.querySelector('#app .jar'), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mixv = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, rnd = (a, b) => a + Math.random() * (b - a);
const tex = new Image(); tex.src = 'dough.webp';
// 0-4 higher and higher, 5 8 9 sloshing (full, low, half full), 6 11 fallen, 10 starting to fall, 12 pressing on the lid, 13-15 boiling over
const PICS = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15], SLOSH = [8, 9, 9, 5, 5, 5, 9]; let ahead = '';
// From the fridge the glass is misted over, with its own drawings, until it boils over
const src = (i, cold) => `art/${cold && i < 12 ? 'chill' : 'jar'}${i}.webp`;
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
  const cold = o.classList.contains('cold'), j = o.cloneNode(true), f0 = +o.dataset.f; j.removeAttribute('role'); j.setAttribute('aria-hidden', 'true'); j.querySelector('image').remove();
  const film = PICS.map(i => { const e = document.createElementNS(NS, 'image'); for (const [k, v] of [['href', src(i, cold)], ['width', 252], ['height', 348], ['opacity', i === f0 ? 1 : .002]]) e.setAttribute(k, v); e.i = i; j.insertBefore(e, j.querySelector('.deco')); return e; });
  stage.append(j); stage.style.minHeight = document.body.scrollHeight + 'px'; document.body.append(stage); arm(j);
  g = { T: 0, cold, stage, j, film, deco: j.querySelector('.deco'), cv: stage.firstChild, f0, f: f0, flip: 1, x: 0, yy: 0, vx: 0, vy: 0, a: 0, va: 0, s: 0, vs: 0, shake: 0, speed: 0, taps: [], fall: null, mess: null, bits: [], hid: false };
  place(); draw(); loop();
  return g;
}
const stop = () => { if (!g) return; g.stage.remove(); g = null; document.documentElement.classList.remove('playing'); };
// The copy takes over only when its picture is there, so nothing blinks
const show = () => {
  if (!g || g.hid) return; g.hid = true; const me = g, on = () => { if (g !== me || me.on) return; me.on = 1; me.stage.style.opacity = ''; document.documentElement.classList.add('playing'); }, e = me.film.find(e => e.i === me.f0);
  me.stage.style.opacity = 0; const im = new Image(); im.src = src(me.f0, me.cold); im.decode ? im.decode().then(on, on) : on(); setTimeout(on, 250);
};
function place() {
  const r = real().getBoundingClientRect(); g.w = r.width; g.h = r.height; g.left = r.left + scrollX; g.topY = r.top + scrollY;
  Object.assign(g.j.style, { left: g.left + 'px', top: g.topY + 'px', width: r.width + 'px', height: r.height + 'px' });
}
let raf = 0, last = 0;
const loop = () => { cancelAnimationFrame(raf); last = 0; const f = t => { if (!g) return; tick(last ? Math.min(.034, (t - last) / 1000) : .016); last = t; if (g) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); };

function tap() {
  show(); const d = Math.random() < .5 ? -1 : 1, n = g.T;
  g.taps = [...g.taps.filter(t => n - t < 1.6), n]; const k = 1 + .35 * (g.taps.length - 1);
  g.va += d * 360 * k; g.vy -= 90 * k; // the jar rocks; the dough keeps its height, or a small tap looks like a glitch
  if (g.taps.length >= 3 && !g.fall && !g.mess) { g.taps = []; g.fall = { t: g.T }; g.s = g.vs = 0; g.va += d * 90; }
}
function spill() {
  if (g.mess) clearMess();
  g.mess = { t: g.T, home: null, next: 0, on: 1 };
  g.shake = SHAKE; sizeCanvas();
  for (let i = 0; i < 16; i++) fling(scrollY + (i + Math.random()) / 16 * innerHeight);
  for (let y = scrollY + innerHeight; y < g.ch - 20; y += rnd(60, 110)) fling(y); // and further down the page
}
function clearMess() { g.mess = null; g.bits = []; if (!finger?.held) g.shake = 0; g.cv.style.opacity = ''; g.cv.getContext('2d').clearRect(0, 0, g.cv.width, g.cv.height); }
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
    const lean = held ? clamp(g.vx * .024, -26, 26) : 0; g.va += ((held ? 320 : 900) * (lean - g.a) - (held ? 15 : 10) * g.va) * h; g.a += g.va * h;
    g.vs += (-190 * g.s - 5.5 * g.vs - ax * .5) * h; g.s = clamp(g.s + g.vs * h, -95, 95);
  }
  g.speed = mixv(g.speed, Math.hypot(g.vx, g.vy), 1 - Math.exp(-dt / .18));
  if (held && g.speed > 110) g.shake = Math.min(SHAKE, g.shake + dt); else if (!m || m.home != null) g.shake = Math.max(0, g.shake - dt * (held ? .5 : 1.6));
  if (held && g.shake >= SHAKE && (!m || m.fade)) spill();
  if (g.fall && (g.shake > .5 || g.T - g.fall.t >= DOWN + GROW)) { g.fall = null; g.va += 40; }
  const M = g.mess;
  if (M) {
    if (held) { M.home = M.fade ? M.home : null; M.on = 1; if (!M.fade && g.speed > 160 && g.T > M.next) { fling(); M.next = g.T + .07; } }
    else { M.on = Math.max(.22, M.on - dt * 1.6); if (M.home == null && Math.hypot(g.x, g.yy) < 3) M.home = g.T; }
    if (M.home != null && g.T - M.home > MESS) { M.fade = 1; const o = 1 - (g.T - M.home - MESS) / FADE; if (o <= 0) clearMess(); else { g.cv.style.opacity = o; g.shake = 0; } }
  }
  draw(); if (g.mess) paint();
  if (!finger && !g.fall && !g.mess && g.shake === 0 && g.T - (g.taps[g.taps.length - 1] ?? -9) > .5 && Math.hypot(g.x, g.yy) < .3 && Math.hypot(g.vx, g.vy) < 4 && Math.abs(g.a) < .08 && Math.abs(g.va) < 2 && Math.abs(g.s) < 4 && Math.abs(g.vs) < 40) stop();
}

// Which drawing the jar shows right now
function look() {
  const { T, f0 } = g, M = g.mess, p = g.shake / SHAKE, beat = Math.floor(T / .11) % 2, wave = g.held && Math.abs(g.s) > 16;
  if (M && !M.fade) { const t = T - M.t; return t < .14 ? 13 : t < .34 ? 14 : 15; }
  if (g.fall) { const t = T - g.fall.t; if (t < .13) return 10; if (t < .28) return 6; if (t < DOWN) return 11; const top = f0 < 5 ? f0 : f0 === 10 ? 2 : 0, q = (t - DOWN) / GROW; return Math.min(top, Math.floor(q * (top + 1))); }
  if (p > .9) return beat ? 13 : 12; if (p > .66) return wave ? 5 : 12; if (p > .4) return wave ? 5 : 4; if (p > .15 && f0 < 3) return wave ? 9 : 2;
  return wave ? SLOSH[f0] ?? 9 : f0;
}
function draw() {
  const i = look(), n = v => v.toFixed(1); if (g.held && Math.abs(g.s) > 16) g.flip = g.s > 0 ? 1 : -1; else if (i === f0of()) g.flip = 1;
  if (i !== g.f) { g.f = i; for (const e of g.film) e.setAttribute('opacity', e.i === i ? 1 : .002); g.deco.style.visibility = i === 15 ? 'hidden' : ''; }
  const m = g.flip < 0 ? 'translate(252 0) scale(-1 1)' : ''; if (m !== g.m) { g.m = m; for (const e of g.film) e.setAttribute('transform', m); }
  const M = g.mess, rattle = M && !M.fade ? M.on * 1.6 : g.shake > SHAKE * .66 ? 1 : 0;
  g.j.style.transform = `translate(${n(g.x)}px,${n(g.yy)}px) rotate(${(g.a + rattle * Math.sin(g.T * 43)).toFixed(2)}deg)`;
}
const f0of = () => g.f0;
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
  const cold = el.classList.contains('cold'); if (ahead !== 'x' + cold) { ahead = 'x' + cold; setTimeout(() => PICS.forEach(i => { new Image().src = src(i, cold); }), 1200); } // the other drawings, ready before the first tap
}
const pick = () => { if (finger && !finger.held && (g || start())) { show(); finger.held = true; g.held = 1; finger.x0 = finger.x - g.x; finger.y0 = finger.y - g.yy; document.documentElement.classList.add('grab'); } };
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
  if (g && e.type === 'pointerup' && f.far < 14 && performance.now() - f.t < 650) tap();
};
addEventListener('resize', () => { if (g?.mess && g.cw !== document.documentElement.clientWidth) clearMess(); });
document.addEventListener('pointerup', lift); document.addEventListener('pointercancel', lift);
window.jarPlay = { arm: () => arm(), tick: dt => g && tick(dt), get state() { return g; }, get finger() { return finger; } };
})();
