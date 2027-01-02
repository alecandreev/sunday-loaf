// The dough at the top of the recipe, in the state it has at the current step, and what it does when you touch it.
// Everything that moves is drawn picture by picture (art/<set><number>.webp) with hard cuts in between, never one picture
// faded or bent into another, and dust and steam are painted too. A small squash, lean or hop ties the pictures together.
// It never touches the plan or the saved data. app.js writes <div class="art" data-k="art" data-own="scene|slot|step">;
// everything inside is made here, and render() leaves it alone as long as data-own is the same.
(() => { // closed around itself, so its names never meet those in app/
const HOLD = 200, SLIP = 14, TAP = 650; // ms before a press counts as holding, px a finger may slip and ms it may take and still be a tap
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), n1 = v => v.toFixed(1), mixv = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// Drawn sets: how far the picture reaches left, right, up and down from the point it stands on, and its size in the 320 x 300 scene
const SET = { glass: [104, 104, 280, 4, 1], towel: [166, 166, 320, 42, .92], mix: [138, 142, 212, 4, 1.05], knead: [138, 142, 280, 4, 1.05], weigh: [132, 118, 358, 4, .81], shape: [148, 148, 222, 6, 1], score: [168, 168, 318, 4, .93], pot: [156, 156, 290, 4, .99], slice: [166, 156, 222, 46, 1], cool: [156, 158, 300, 4, .98], bulk: [138, 138, 242, 4, 1.05], divide: [150, 152, 262, 8, 1], jar: [126, 126, 336, 12, .88], heat: [166, 162, 288, 14, .98], cold: [150, 150, 284, 14, .98], fold: [152, 152, 274, 4, .97], sleep: [160, 160, 300, 8, .92], pull: [152, 152, 190, 46, .98], round: [152, 152, 200, 6, 1.05], puff: [146, 146, 146, 146, .8], steam: [100, 100, 288, 8, .5] };
const PIC = { half: [274, 200], tin: [298, 216], tinloaf: [268, 220], rack: [306, 134] };
const pic = (name, x, y, k = 1) => { const [w, h] = PIC[name]; return `<image href="art/${name}.webp" x="${n1(x - w * k / 2)}" y="${n1(y - h * k)}" width="${n1(w * k)}" height="${n1(h * k)}"/>`; };
const g = (id, body, at = '') => `<g data-g="${id}" ${at}>${body}</g>`;
const one = (set, i, x, y, at = '', k = SET[set][4]) => { const [l, r, u, d] = SET[set]; return `<image href="art/${set}${i}.webp" x="${n1(x - l * k)}" y="${n1(y - u * k)}" width="${n1((l + r) * k)}" height="${n1((u + d) * k)}" ${at}/>`; };
// Hidden pictures stay just barely painted, so the phone has them ready and nothing blinks
const FAINT = .002, stack = (set, list, x, y, id) => list.map(i => one(set, i, x, y, `data-${id}="${i}" opacity="${FAINT}"`)).join('');
const range = n => Array.from({ length: n }, (_, i) => i);
// w: how far the drawing reaches to each side, used to keep it on the screen
const film = (set, list, y, w = 140, x = 160) => g('d', stack(set, list, x, y, 'f') + `<rect data-g="box" x="${x - w}" y="${y - 100}" width="${2 * w}" height="100" fill="none"/>`);
const still = (...p) => g('d', pic(...p) + `<rect data-g="box" x="${n1(p[1] - PIC[p[0]][0] / 2)}" y="${p[2] - 100}" width="${PIC[p[0]][0]}" height="100" fill="none"/>`);

let A = null, raf = 0, last = 0, finger = null; // A: the scene on screen
const boing = v => { A.vq += v; }, tip = x => { A.vk += (x < 160 ? 1 : -1) * 95; }, put = (id, t) => A.el[id].setAttribute('transform', t);
const show = i => { if (A.f === i) return; A.f = i; for (const e of A.film) e.setAttribute('opacity', +e.dataset.f === i ? 1 : FAINT); };
// Play drawings after each other: [picture, seconds, what happens as it appears]. The last one stays.
const play = (...list) => { A.seq = list; A.st = 0; list[0][2]?.(); show(list[0][0]); };
const rest = i => { A.seq = null; show(i); };
// Painted dust and steam, four drawings each
const FX = { puff: [.07, .09, .1, .12], steam: [.2, .24, .26, .3] };
const fx = (name, n = 1) => range(n).map(i => g(name + i, stack(name, range(4), 0, 0, 'x'))).join('');
const blow = (name, x, y, k = 1, i = 0) => { A.fx[name + i] = { name, x, y, k: k * (Math.random() < .5 ? -1 : 1), s: k, t: 0 }; };
const puff = (x, y, k) => blow('puff', x, y, k), steam = (x, y, k, i) => blow('steam', x, y, k, i);

// Soft dough on the table: q squashes and stretches, k leans, e pulls it wide
const dough = (y, o = {}) => { const a = o.amt ?? 1, q = clamp(A.q * a, -.35, .45), sy = (1 + q) * (o.sy ?? 1), sx = (1 + q) ** -.75 * (1 + A.e * a) * (o.sx ?? 1); put('d', `translate(160 ${n1(y + A.hop + (o.dy || 0))}) rotate(${n1(A.r + (o.r || 0))}) skewX(${n1(-A.k * a + (o.lean || 0))}) scale(${(sx * A.side).toFixed(3)} ${sy.toFixed(3)}) translate(-160 ${-y})`); };
// Glass, bowls, pots and baskets are hard: they tip on their edge and give a small jump instead of bending
const solid = (y, o = {}) => { const a = clamp(A.k * .2 + A.r + (o.r || 0), -8, 8), s = a < 0 ? -1 : 1; put('d', `translate(${n1(o.dx || 0)} ${n1(A.hop - 24 * clamp(A.q, 0, .5))}) rotate(${a.toFixed(2)} ${160 + s * 70} ${y}) translate(160 0) scale(${A.side} 1) translate(-160 0)`); };

// Folding: the side you touch is pulled up, bends over and lands on top. Each fold = [up, over, landed]. Pull it up yourself and it folds when you let go.
const UP = .24, OVER = .19;
const folding = (y, first, folds, o = {}) => ({
  begin(x) { const v = A.v, n = v.n || 0; v.n = n >= folds.length ? (o.again ? 1 : folds.length) : n + 1; A.side = x < 160 ? -1 : 1; v.idle = 0; },
  hit(x) { this.begin(x); A.v.t = 0; A.v.go = 1; },
  frame(dt) {
    const v = A.v, F = finger?.held ? finger : null;
    if (F && !F.used && F.dy < -26) { F.used = v.pull = 1; this.begin((F.sx - F.l) * F.k); v.go = 0; }
    if (v.pull && !F) { v.pull = 0; v.go = 1; v.t = UP; }
    const [up, over, land] = folds[Math.max(0, (v.n || 0) - 1)], full = o.height ?? .3;
    if (v.go) { v.t += dt; if (v.t >= UP + OVER) { v.go = 0; boing(o.hard ? -3 : -4.4); play(...(Array.isArray(land) ? land : [[land]])); if (!o.hard) puff(160 - A.side * 60, y - 14, .62); } }
    let sx = 1, sy = 1, lean = 0;
    if (v.pull || (v.go && v.t < UP)) { const p = v.pull ? clamp(-F.dy / 110, .15, 1) : 1 - (1 - v.t / UP) ** 3; rest(up); sy = 1.02 - full * (1 - p); sx = 1 + .05 * (1 - p); lean = 7 * (1 - p); }
    else if (v.go) { const p = (v.t - UP) / OVER; rest(over); sy = 1.05 - .12 * p * p; lean = 9 * (.35 - p); }
    else if (o.relax && v.n) { if (finger) v.idle = 0; else v.idle += dt; if (v.idle > 9) { const p = soft((v.idle - 9) / 1.6); sy = mixv(1, .8, p); sx = mixv(1, 1.05, p); if (p >= 1) { v.n = 0; rest(first); boing(1); } } }
    if (o.hard) solid(y, { r: lean * .15 }); else dough(y, { sx, sy, lean: lean * A.side, amt: v.go || v.pull ? 0 : .6 });
  },
  rest: () => !A.v.go && !A.v.pull && !(o.relax && A.v.n), first });

// A row of taps, each playing its own drawings; after the last one it starts over
const taps = (first, list, o = {}) => ({ first, hit(x) { const n = A.v.n = ((A.v.n || 0) + 1) % (list.length + 1); if (o.turn) A.side = x < 160 ? -1 : 1; tip(x); boing(o.kick ?? -2.4); n ? play(...list[n - 1]) : play([first]); } });
const JUMP = () => { A.vh -= 300; }, up = f => finger?.held ? clamp(finger.dy / -f, 0, 1) : 0;

// Each scene: art() the pictures, first the one it rests on, hit() a tap at (x, y), move() while a finger pulls, frame() every frame. A.v holds its own values.
const SCENE = {
  // The starter: it sloshes from side to side
  ready: { art: () => film('jar', [3, 4, 5], 294, 92), first: 3, hit(x) { tip(x); const s = x < 160 ? -1 : 1, to = d => () => { A.side = d; }; play([5, .16, to(s)], [3, .07], [5, .15, to(-s)], [4, .14], [3, 0, to(1)]); }, frame() { solid(294); } },
  // What is left of it, low in the glass
  jarlow: { art: () => film('jar', [0, 1], 294, 92), first: 0, hit(x) { tip(x); const s = x < 160 ? -1 : 1, to = d => () => { A.side = d; }; play([1, .16, to(s)], [0, .1], [1, .14, to(-s)], [0, 0, to(1)]); }, frame() { solid(294); } },
  // On the scale: water, starter and flour, salt, and then too much of it
  weigh: { art: () => film('weigh', range(8), 294, 92) + fx('puff'), ...taps(0, [[[1, .5], [2]], [[3, .42], [4, .5, () => boing(1.4)], [5]], [[6, .55], [5]], [[4, .3], [7, 0, () => { boing(4); puff(160, 90, .9); }]]], { kick: 1.4 }), frame() { solid(294, { r: -A.k * .12 }); } },
  // By hand: flour and water become a rough dough
  mix: { art: () => film('mix', range(8), 290, 142), ...taps(0, [[[1]], [[2]], [[3, .2], [4]], [[5, .22], [6]], [[3, .16], [5, .16], [7]]], { turn: 1, kick: 2 }), move(d) { if ((A.v.d = (A.v.d || 0) + d) > 90) { A.v.d = 0; if (finger) finger.used = 1; if ((A.v.n || 0) < 5) this.hit(finger.x < finger.sx ? 60 : 260); } }, frame() { solid(290); } },
  knead: { art: () => film('knead', range(8), 292, 142), ...folding(292, 0, [[1, 2, 3], [4, 5, 6], [4, 5, 7]], { hard: 1 }) },
  // Resting under a towel: lift a corner and have a look, let go and it falls back like cloth
  rest: { art: () => film('towel', [0, 1, 2, 4, 5, 6, 7], 270, 150), first: 0, fall: [[4, .13], [5, .12, () => boing(-1.6)], [6, .13], [7, .1], [0]],
    hit() { play([1, .1], [2, .95], ...this.fall); }, frame(dt) { const v = A.v, F = finger?.held; if (F) { const u = up(100); if (u > .08) { finger.used = 1; v.open = u; rest(u < .35 ? 1 : u < .9 ? 2 : 4); } } else if (v.open) { v.open > .3 ? play(...this.fall) : play([6, .12], [0]); v.open = 0; } const hang = A.f === 2 || A.f === 1; solid(270, { r: hang ? .5 * Math.sin(A.T * 6) : 0 }); }, rest: () => A.f === 0 },
  // The stretch test: pull it, it gets thin, pull too far and it tears
  stretch: { art: () => film('pull', range(4), 236, 146), first: 0, far: 1, hit() { boing(-1.5); play([1, .13], [2, .8], [1, .1], [0, 0, () => boing(-3)]); },
    frame() { const v = A.v, F = finger?.held ? finger : null, l = F ? Math.hypot(F.dx, F.dy) : 0; if (F && l > 24) { F.used = 1; v.on = l > 175 ? 3 : l > 85 ? 2 : 1; rest(v.on); } else if (!F && v.on) { play(...(v.on === 3 ? [[3, .55]] : []), ...(v.on > 1 ? [[1, .1]] : []), [0, 0, () => boing(-3.4)]); v.on = 0; } dough(236, { amt: F && l > 24 ? .3 : .7 }); } },
  // The sample: every tap lets it rise further, past the mark and over the rim. Left alone it sinks back
  sample: { art: () => film('glass', range(8), 292, 108), first: 0, hit(x) { const n = A.v.n = (A.v.n || 0) + 1; A.v.idle = 0; tip(x); boing(1.6); if (n < 5) play(...[[[1, .16], [2]], [[3]], [[4]], [[5]]][n - 1]); else { play([6, 1.5], [7, 1.3], [0]); A.v.n = 0; } },
    frame(dt) { const v = A.v; if (v.n && !finger && (v.idle += dt) > 3.5) { v.n = 0; play(...[5, 4, 3, 2, 1].filter(i => i < A.f).map(i => [i, .12]), [0]); } solid(292); }, rest: () => !A.v.n },
  // Rounding: drag it round, the skin gets tight
  round: { art: () => film('round', range(4), 282, 146) + fx('puff'), first: 0, hit(x) { const n = A.v.n = Math.min(2, (A.v.n || 0) + 1); A.side = x < 160 ? -1 : 1; play([1, .17], [2, .17], [n > 1 ? 3 : 2, 0, () => { boing(2.4); puff(160 + A.side * 70, 262, .5); }]); },
    frame() { const v = A.v, F = finger?.held ? finger : null; if (F && Math.abs(F.dx) > 30) { F.used = v.on = 1; A.side = F.dx < 0 ? 1 : -1; rest(1); } else if (!F && v.on) { v.on = 0; v.n = 2; play([2, .16], [3, 0, () => boing(3)]); } dough(282, { amt: .7 }); } },
  // Three folds make a tight parcel. Left alone for a while it relaxes again
  fold: { art: () => film('fold', [0, 1, 2, 3, 4, 5, 6, 7, 12], 284, 140) + fx('puff'), ...folding(284, 0, [[1, 2, 3], [4, 5, 6], [4, 5, [[12, .1], [7]]]], { again: 1, relax: 1 }) },
  // Rising: as tall as the dough should be by now. Far along, big bubbles swell and pop
  bulk: { art: () => film('bulk', range(8), 290, 142), at: () => Math.round(5 * A.p), get first() { return this.at(); }, hit(x) { tip(x); const i = this.at(); boing(1.4); i > 3 ? play([6, .3], [7, .5], [i]) : play([i + 1, .14], [i]); }, frame() { if (!A.seq) show(this.at()); solid(290); } },
  // Cut in two, then two balls
  divide: { art: () => film('divide', range(8), 276, 148) + fx('puff'), ...taps(0, [[[1, .17], [2, .18, () => puff(160, 262, .7)], [3, .22], [4]], [[5, .22], [6, .5, () => boing(2.6)], [7]]]), frame() { dough(276, { amt: .6 }); } },
  // Shaping: fold, fold, roll, and into the basket
  shape: { art: () => film('shape', range(7), 284, 146) + fx('puff'), ...taps(0, [[[1]], [[2]], [[3, .26], [4]], [[5, .3, JUMP], [6, 0, () => { boing(1); puff(160, 150, .9); }]]]), frame() { A.f === 6 ? solid(284) : dough(284, { amt: .6 }); } },
  // The poke test: the dent comes slowly back
  poke: { art: tin => tin ? still('tin', 160, 292) : film('shape', [6, 7], 292, 146), first: 6, hit(x) { tip(x); boing(-1.6); if (A.film.length) play([7, 2.6], [6]); }, frame() { solid(292); } },
  // Cold: frost, snow and shivering
  cold: { art: k => k === 'tin' ? still('tin', 160, 292) : film('cold', k === 'bowl' ? [4, 5, 6, 7] : range(4), 290, 146), get first() { return A.own.endsWith('bowl') ? 4 : 0; }, hit() { A.v.at = A.T; const b = this.first; if (A.film.length) play([b + 1, .16], [b + 2, .3], [b + 3, .3], [b + 2, .3], [b + 3, .3], [b + 1, .8], [b]); }, frame() { const t = A.T - (A.v.at ?? -9), z = t < 1.3 ? 1 - t / 1.3 : 0; solid(290, { dx: 4 * z * Math.sin(A.T * 74), r: 1.2 * z * Math.sin(A.T * 61) }); }, rest: () => A.T - (A.v.at ?? -9) > 1.4 },
  // Asleep in the fridge overnight. It breathes and slowly grows. Poke it: squashed, then one grumpy eye. Poke it again and it wakes. Hold and stroke it, and it likes that
  sleep: { art: () => film('sleep', range(8), 284, 146), first: 0, hit(x) { const v = A.v, n = v.n = (v.n || 0) + 1; v.idle = 0; v.up = 1; tip(x); boing(-3.4);
      const back = [[5, 1.1, () => boing(1.6)], [0, 0, () => { v.up = v.n = 0; boing(-1); }]]; n % 3 === 1 ? play([2, .22], [3, 1.5, () => boing(1.4)], ...back) : n % 3 === 2 ? play([2, .2], [4, 1.3, () => { A.vh -= 150; boing(2); }], ...back) : play([2, .2], [7, 2.2, () => boing(4)], ...back); },
    frame(dt) { const v = A.v, F = finger?.held ? finger : null; v.b = (v.b || 0) + dt;
      if (F) { F.used = 1; v.pet = 1; rest(6); } else if (v.pet) { v.pet = 0; play([6, .7], [0, 0, () => { v.up = 0; v.b = 0; }]); v.up = 1; }
      const quiet = !v.up && !v.pet && !A.seq, b = (1 - Math.cos(v.b * 1.5)) / 2; const big = A.p >= .5; if (quiet) show(b > .5 ? (big ? 7 : 1) : big ? 1 : 0); if (v.pet) solid(284, { r: clamp(finger ? finger.dx * .03 : 0, -5, 5) }); else dough(284, { amt: .4, sy: quiet ? 1 + .025 * b : 1 }); }, rest: () => false },
  // Heating the pot: every tap makes it hotter until the lid jumps, then it cools
  heat: { art: () => film('heat', range(8), 286, 154), first: 0, hit() { const v = A.v; if ((v.h || 0) > .85) { v.pop = .38; A.vh -= 120; } v.h = Math.min(1, (v.h || 0) + .3); v.peak = Math.max(v.peak || 0, v.h); boing(1); },
    frame(dt) { const v = A.v, h = v.h = clamp((v.h || 0) + (finger?.held ? .5 : -.13) * dt, 0, 1); v.pop = Math.max(0, (v.pop || 0) - dt); if (finger?.held) v.peak = Math.max(v.peak || 0, h); if (!h) v.peak = 0; const i = Math.floor(A.T / .13) % 4; show(!h ? 0 : v.pop ? 6 : h > .62 ? [4, 3, 5, 3][i] : h > .33 ? [2, 3, 2, 3][i] : v.peak > .4 ? 7 : 1); solid(286); }, rest: () => !A.v.h },
  // The cut: swipe or tap, and it opens
  score: { art: () => film('score', range(8), 288, 154), first: 0, open: [[4, .1], [5, .13, () => boing(1.6)], [6, .22], [7]], hit() { if (A.v.p >= 1) { A.v.p = 0; play([0]); } else { A.v.p = 1; play([1, .15], [2, .17], [3, .15], ...this.open); } },
    move(d) { const v = A.v; if ((v.p || 0) >= 1) return; finger.used = 1; v.p = (v.p || 0) + d / 170; rest(v.p < .35 ? 1 : v.p < .7 ? 2 : 3); if (v.p >= 1) play([3, .1], ...this.open); }, frame() { const v = A.v; if (!finger && v.p > 0 && v.p < 1) { v.p = 1; play([3, .12], ...this.open); } dough(288, { amt: .18 }); } },
  // Baking with the lid on: tap for a quick look
  lid: { art: () => film('pot', range(3), 288, 154), first: 0, hit() { play([1, .13], [2, 1.2], [1, .12], [0, 0, () => boing(1.4)]); }, frame() { const v = A.v; if (finger?.held) { const u = up(90); if (u > .1) { finger.used = v.on = 1; rest(u < .5 ? 1 : 2); } } else if (v.on) { v.on = 0; play([1, .12], [0, 0, () => boing(1.4)]); } solid(288); } },
  // Baking with the lid off: browner for every tap, and at last too dark
  open: { art: () => film('pot', [4, 5, 6, 7], 288, 154) + fx('steam', 2), ...taps(4, [[[5]], [[6]], [[7]]], { kick: 1.6 }), frame() { solid(288); } },
  tinbake: { art: k => still(k === 'raw' ? 'tin' : 'tinloaf', 160, 292) + fx('steam', 2), hit(x) { tip(x); steam(130, 110, 1, 0); steam(196, 100, .8, 1); boing(-1.4); }, frame() { A.own.endsWith('raw') ? solid(292) : dough(292, { amt: .4 }); } },
  // Cooling: it steams, and the crust crackles
  cool: { art: k => k === 'tin' ? pic('rack', 160, 298) + still('tinloaf', 160, 268, .92) + fx('steam', 2) : film('cool', range(8), 290, 152), first: 0, hit() { if (!A.film.length) { steam(130, 90, 1, 0); steam(190, 84, .8, 1); boing(-1); return; } const j = v => () => { A.vr += v; }; play([1, .2], [2, .24], [3, .24], [4, .14, j(26)], [5, .14, j(-26)], [4, .1, j(20)], [6, .3, j(-24)], [7]); }, frame() { A.film.length ? solid(290) : dough(268, { amt: .3 }); } },
  // Done: cut it open, take a slice, butter it
  result: { art: k => k === 'tin' ? g('d', g('a', pic('tinloaf', 160, 286)) + g('b', pic('half', 160, 286, 1.03), 'opacity=".002"') + '<rect data-g="box" x="26" y="180" width="268" height="100" fill="none"/>') : film('slice', range(8), 254, 158), ...taps(0, [[[1, .17], [2, .15], [1, .1], [2, .13], [3, .18], [4, .2], [5]], [[6]], [[7]]], { kick: -1.6 }),
    frame() { if (!A.film.length) { const cut = A.v.n % 2; A.el.a.setAttribute('opacity', cut ? FAINT : 1); A.el.b.setAttribute('opacity', cut ? 1 : FAINT); } dough(A.film.length ? 254 : 286, { amt: .3 }); } },
  // Before you start: the bread you are going for
  loaf: { art: () => film('slice', [0], 278, 132) + fx('steam', 2), first: 0, hit() { A.vh -= 230; boing(2); steam(136, 92, 1, 0); steam(196, 84, .8, 1); }, frame() { dough(278, { amt: .4 }); } } };

function build(host) {
  const [name, , , arg] = host.dataset.own.split('|'), s = SCENE[name] || SCENE.loaf; finger = null;
  host.innerHTML = `<svg viewBox="0 0 320 300" aria-hidden="true">${s.art(arg)}</svg>`;
  A = { host, own: host.dataset.own, s, svg: host.firstChild, el: {}, v: {}, fx: {}, side: 1, seq: null, st: 0, f: null, T: 0, p: +host.dataset.p || 0, q: -.1, vq: 0, k: 0, vk: 0, e: 0, ve: 0, r: 0, vr: 0, hop: 0, vh: 0 };
  A.svg.querySelectorAll('[data-g]').forEach(e => A.el[e.dataset.g] = e); A.film = [...A.svg.querySelectorAll('[data-f]')];
  if (A.film.length) show(s.first);
  if (!host.armed) { host.armed = 1; host.addEventListener('touchmove', e => { if (finger?.held && e.cancelable) e.preventDefault(); }, { passive: false }); host.addEventListener('contextmenu', e => e.preventDefault()); }
  tick(.001); go();
}
function arm() {
  const host = document.querySelector('#app .art'); if (!host) { A = null; finger = null; return; }
  if (!A || A.host !== host || A.own !== host.dataset.own || !A.svg.isConnected) return build(host);
  const p = +host.dataset.p || 0; if (Math.abs(p - A.p) > .002) { A.p = p; go(); }
}
const go = () => { if (raf) return; last = 0; raf = requestAnimationFrame(function f(t) { raf = 0; if (!A) return; const busy = tick(last ? Math.min(.034, (t - last) / 1000) : .016); last = t; if (busy) raf = requestAnimationFrame(f); }); };
function tick(dt) {
  A.T += dt; const F = finger?.held ? finger : null, N = Math.ceil(dt * 240), h = dt / N;
  const far = A.s.far, tk = F ? clamp(F.dx * .2, -24, 24) : 0, tq = F ? clamp(-F.dy * (far ? .004 : .003), -.28, .28) : finger ? -.06 : 0, te = F ? clamp(Math.abs(F.dx) / 520, 0, .14) : 0;
  for (let i = 0; i < N; i++) {
    A.vq += (210 * (tq - A.q) - 8.5 * A.vq) * h; A.q = clamp(A.q + A.vq * h, -.5, .9);
    A.vk += (230 * (tk - A.k) - 8 * A.vk) * h; A.k = clamp(A.k + A.vk * h, -34, 34);
    A.ve += (240 * (te - A.e) - 11 * A.ve) * h; A.e += A.ve * h; A.vr += (-420 * A.r - 12 * A.vr) * h; A.r += A.vr * h;
    A.vh += (A.hop < 0 || A.vh < 0 ? 1150 : 0) * h; A.hop += A.vh * h; if (A.hop > 0) { A.hop = 0; if (A.vh > 60) A.vq -= A.vh * .012; A.vh = 0; }
  }
  if (A.seq) { A.st += dt; while (A.seq && A.st >= (A.seq[0][1] || 0)) { A.st -= A.seq[0][1] || 0; A.seq.shift(); if (!A.seq.length) { A.seq = null; break; } const x = A.seq[0]; show(x[0]); x[2]?.(); if (!x[1]) A.seq = null; } }
  A.s.frame(dt);
  // near the right edge of the screen the whole picture gives way, so nothing is cut off
  if (A.el.box && (Math.abs(A.k) > 1 || Math.abs(A.q) > .04 || A.e > .02 || A.push)) { const r = A.el.box.getBoundingClientRect().right; A.push = Math.max(0, r + (A.push || 0) - document.documentElement.clientWidth + 3); A.svg.style.transform = A.push ? `translateX(${n1(-A.push)}px)` : ''; }
  for (const id in A.fx) { const b = A.fx[id], T = FX[b.name]; b.t += dt; let i = 0, t = b.t; while (i < 4 && t >= T[i]) t -= T[i++]; for (const e of A.el[id].children) e.setAttribute('opacity', +e.dataset.x === i ? 1 : FAINT); if (i > 3) { delete A.fx[id]; continue; } put(id, `translate(${n1(b.x)} ${n1(b.y - (b.name === 'steam' ? 22 * b.t : 0))}) scale(${b.k.toFixed(2)} ${b.s.toFixed(2)})`); }
  return !!(finger || A.seq || Object.keys(A.fx).length || (A.s.rest && !A.s.rest()) || Math.abs(A.q) > .002 || Math.abs(A.vq) > .02 || Math.abs(A.k) > .05 || Math.abs(A.vk) > .5 || Math.abs(A.e) > .002 || Math.abs(A.r) > .03 || Math.abs(A.vr) > .5 || A.hop < 0 || A.vh < 0);
}

// ---------- the finger: a tap, or hold and pull. A quick swipe up or down still scrolls the page
document.addEventListener('pointerdown', e => {
  if (finger || e.button || !A || !e.target.closest?.('.art')) return; const r = A.svg.getBoundingClientRect(), k = 320 / r.width;
  finger = { id: e.pointerId, k, l: r.left, t: r.top, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, dx: 0, dy: 0, far: 0, at: performance.now(), mouse: e.pointerType === 'mouse' };
  const me = finger; me.timer = setTimeout(() => { if (finger === me) me.held = 1; }, HOLD); if (me.mouse) e.preventDefault(); go();
});
document.addEventListener('pointermove', e => {
  if (e.pointerId !== finger?.id || !A) return; const f = finger, d = Math.hypot(e.clientX - f.x, e.clientY - f.y) * f.k; f.x = e.clientX; f.y = e.clientY; f.dx = (f.x - f.sx) * f.k; f.dy = (f.y - f.sy) * f.k; f.far = Math.max(f.far, Math.hypot(f.x - f.sx, f.y - f.sy));
  if (f.far > SLIP && (f.mouse || Math.abs(f.dx) > Math.abs(f.dy))) f.held = 1;
  if (f.held && f.far > SLIP) { A.s.move?.(d); go(); }
});
const lift = e => {
  if (e.pointerId !== finger?.id) return; const f = finger; finger = null; clearTimeout(f.timer); if (!A) return;
  if (e.type === 'pointerup' && !f.used && f.far <= SLIP && performance.now() - f.at < TAP) A.s.hit((f.sx - f.l) * f.k, (f.sy - f.t) * f.k); go();
};
document.addEventListener('pointerup', lift); document.addEventListener('pointercancel', lift);

// Which scene belongs to which step
const MAP = { make: 'knead', ready: 'ready', weigh: 'weigh', jar: 'jarlow', mix: 'mix', rest1: 'rest', knead: 'knead', rest2: 'rest', test: 'stretch', rest3: 'rest', sample: 'sample', round: 'round', fold: 'fold', bulk: 'bulk', divide: 'divide', shape: 'shape', proof: 'poke', fridge: 'cold', heat: 'heat', heat2: 'heat', others: 'heat', score: 'score', cool: 'cool', result: 'result', night: 'sleep' };
function scene(s, b) {
  const tin = b.tin ? 'tin' : '', id = s.id, k = s.added ? { fold: 'fold', foldrest: 'rest', relax: 'rest', wait: 'ready' }[s.kind] : MAP[id];
  if (/^lid/.test(id)) return tin ? ['tinbake', 'raw'] : ['lid', '']; if (/^open/.test(id)) return tin ? ['tinbake', ''] : ['open', ''];
  if (tin && (k === 'shape' || k === 'heat')) return ['poke', tin]; return [k || 'loaf', tin];
}
window.bakeArt = { arm, tick: dt => A && tick(dt), get state() { return A; }, get finger() { return finger; },
  html: (s, b, slot, p) => { const [k, a] = s ? scene(s, b) : ['loaf', '']; return `<div class="art" data-k="art" data-own="${k}|${slot || ''}|${s?.id || ''}|${a}" data-p="${(p || 0).toFixed(3)}"></div>`; },
  cold: (s, b, slot) => `<div class="art" data-k="art" data-own="cold|${slot}|paused|${b.done?.shape ? b.tin ? 'tin' : 'basket' : 'bowl'}" data-p="0"></div>` };
})();
