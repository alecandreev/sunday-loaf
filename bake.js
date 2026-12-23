// The dough at the top of the recipe, in the state it has at the current step, and what it does when you touch it.
// It never touches the plan or the saved data. app.js writes <div class="art" data-k="art" data-own="scene|slot|step">;
// everything inside is made here, and render() leaves it alone as long as data-own is the same.
{
const INK = '#6b4a22', HOLD = 180, NS = 'http://www.w3.org/2000/svg';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), n1 = v => v.toFixed(1), mixv = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// name: width, height of each picture in the units of the 320 x 300 scene
const PIC = { bowl: [286, 202], flour: [312, 164], shaggy: [266, 186], ball: [250, 186], puffy: [288, 200], towel: [306, 236], basket: [302, 232], glass: [174, 236], raw: [278, 204], pot: [322, 212], lid: [276, 148], loaf: [278, 214], half: [274, 200], tin: [298, 216], tinloaf: [268, 220], rack: [306, 134], fold0: [300, 260], fold1: [300, 260], fold2: [300, 260], fold3: [300, 260], fold4: [300, 286], fold5: [300, 286], fold6: [300, 286], fold7: [300, 286] };
// A picture standing on (x, y), k = its size
const pic = (name, x, y, k = 1, at = '') => { const [w, h] = PIC[name]; return `<image href="art/${name}.webp" x="${n1(x - w * k / 2)}" y="${n1(y - h * k)}" width="${n1(w * k)}" height="${n1(h * k)}" ${at}/>`; };
const g = (id, body, at = '') => `<g data-g="${id}" ${at}>${body}</g>`;
// Something lying in a bowl or pot: hidden behind the front rim
const inside = (cy, rx, ry, body) => `<clipPath id="b-in"><path d="M-80 -200H400V${cy}H${160 + rx}A${rx} ${ry} 0 0 1 ${160 - rx} ${cy}H-80Z"/></clipPath><g clip-path="url(#b-in)">${body}</g>`;
const bowl = body => pic('bowl', 160, 297) + inside(155, 125, 43, body), pot = body => pic('pot', 160, 297) + inside(149, 116, 47, body);
const LID = pic('lid', 160, 203, .91);

// Particles: flour dust, bubbles, steam, snow and crumbs
const DRAW = {
  dust: (p, a) => `<circle cx="${n1(p.x)}" cy="${n1(p.y)}" r="${n1(p.r * (1 + 1.6 * a))}" fill="#fffdf4" opacity="${n1(.85 * (1 - a) + .04)}"/>`,
  speck: (p, a) => `<circle cx="${n1(p.x)}" cy="${n1(p.y)}" r="${n1(p.r)}" fill="#fffdf4" stroke="#d9c79b" stroke-width="1" opacity="${n1(1 - a ** 4)}"/>`,
  bubble: (p, a) => { const r = p.r * Math.min(1, .3 + a * 1.4); return a > .86 ? [0, 1, 2, 3, 4].map(i => { const t = i * 1.257 + p.r, q = r * (1 + (a - .86) * 3); return `<path d="M${n1(p.x + Math.cos(t) * q)} ${n1(p.y + Math.sin(t) * q)}l${n1(Math.cos(t) * 5)} ${n1(Math.sin(t) * 5)}" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`; }).join('') : `<circle cx="${n1(p.x)}" cy="${n1(p.y)}" r="${n1(r)}" fill="#f3e3bb" stroke="${INK}" stroke-width="2"/><path d="M${n1(p.x - r * .5)} ${n1(p.y - r * .15)}q${n1(r * .1)} ${n1(-r * .4)} ${n1(r * .5)} ${n1(-r * .4)}" fill="none" stroke="#fffdf4" stroke-width="2.4" stroke-linecap="round"/>`; },
  steam: (p, a) => { const w = 9 * Math.sin(p.t * 3 + p.r), h = 34 + 26 * a; return `<path d="M${n1(p.x)} ${n1(p.y)}c${n1(-12 - w)} ${n1(-h * .35)} ${n1(14 + w)} ${n1(-h * .65)} ${n1(w)} ${n1(-h)}" fill="none" stroke="#fffdf8" stroke-width="${n1(p.r * (1 - .5 * a))}" stroke-linecap="round" opacity="${(.8 * Math.min(1, a * 5) * (1 - a)).toFixed(2)}"/>`; },
  snow: (p, a) => `<path d="M0 -6V6M-5.2 -3L5.2 3M-5.2 3L5.2 -3" transform="translate(${n1(p.x + 6 * Math.sin(p.t * 3 + p.r))} ${n1(p.y)}) rotate(${n1(p.t * 60)}) scale(${n1(p.r / 6)})" stroke="#fff" stroke-width="2.4" stroke-linecap="round" style="filter:drop-shadow(0 0 1px #3558c8)" opacity="${n1(Math.min(1, a * 6) * (1 - a ** 3))}"/>`,
  crumb: (p, a) => `<path d="M-3 -2L2 -3L4 1L0 3Z" transform="translate(${n1(p.x)} ${n1(p.y)}) rotate(${n1(p.t * 400)}) scale(${n1(p.r / 4)})" fill="#b8792f" stroke="${INK}" stroke-width="1" opacity="${n1(1 - a ** 4)}"/>` };
const FALL = { dust: 20, speck: 420, bubble: 0, steam: 0, snow: 0, crumb: 520 };
const puff = (k, c, o) => { for (let i = 0; i < c && A.bits.length < 46; i++) A.bits.push({ k, t: 0, ...o(i) }); };
const dust = (x, y, c = 9) => puff('dust', c, () => ({ x: x + rnd(-50, 50), y: y + rnd(-8, 8), vx: rnd(-55, 55), vy: rnd(-70, -12), r: rnd(4, 11), life: rnd(.6, 1.2) }));
const steam = (x, y, c = 3, w = 60) => puff('steam', c, () => ({ x: x + rnd(-w, w), y: y + rnd(-6, 10), vx: rnd(-5, 5), vy: rnd(-46, -26), r: rnd(7, 13), life: rnd(1.2, 2.1) }));
const crumbs = (x, y, c = 7) => puff('crumb', c, () => ({ x: x + rnd(-60, 60), y, vx: rnd(-90, 90), vy: rnd(-190, -70), r: rnd(3, 6), life: rnd(.6, 1) }));
const snow = (c = 7) => puff('snow', c, () => ({ x: rnd(30, 290), y: rnd(-6, 60), vx: 0, vy: rnd(45, 85), r: rnd(5, 9), life: rnd(1.6, 2.8) }));
const bubbles = (x, y, c = 2, w = 60) => puff('bubble', c, () => ({ x: x + rnd(-w, w), y: y + rnd(-10, 14), vx: 0, vy: rnd(-16, -5), r: rnd(7, 15), life: rnd(.7, 1.3) }));

let A = null, raf = 0, last = 0, finger = null; // A: the scene on screen
const boing = v => { A.vq += v; }, el = id => A.el[id], put = (id, t) => el(id).setAttribute('transform', t), see = (id, o) => el(id).setAttribute('opacity', clamp(o, 0, 1).toFixed(3));
// Moves something that stands on (x, y) as soft dough: q squashes and stretches, k leans, e pulls it wide
const dough = (id, x, y, o = {}) => { const a = o.amt ?? 1, q = clamp(A.q * a, -.45, .8), sy = (1 + q) * (o.sy ?? 1), sx = (1 + q) ** -.75 * (1 + A.e * a) * (o.sx ?? 1); put(id, `translate(${n1(x + (o.dx || 0))} ${n1(y + A.hop + (o.dy || 0))}) rotate(${n1((o.r || 0) + A.r)}) skewX(${n1(-A.k * a)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(${-x} ${-y})`); };
// Glass, pots, baskets and tins are hard: they tip on their edge and give a small jump instead of bending
const solid = (id, x, y, o = {}) => { const a = clamp(A.k * .22 + A.r + (o.r || 0), -9, 9), s = a < 0 ? -1 : 1; put(id, `translate(${n1(o.dx || 0)} ${n1(A.hop - 26 * clamp(A.q, 0, .5))}) rotate(${a.toFixed(2)} ${x + s * 70} ${y})`); };
// The same for dough in a bowl or pot. It leans from the rim and up, and is never wider there than the opening, so it can't end up outside. w = half its width
const BOWL = [155, 117], POT = [149, 107];
const held = (id, y, [rim, max], w, o = {}) => { const a = o.amt ?? 1, q = clamp(A.q * a, -.45, .8), sy = (1 + q) * (o.sy ?? 1), sx = Math.min(max / w, (1 + q) ** -.75 * (1 + A.e * a) * (o.sx ?? 1)); put(id, `translate(160 ${n1(rim + A.hop)}) skewX(${n1(clamp(-A.k * a, -20, 20))}) translate(0 ${n1(y - rim)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-160 ${-y})`); };

// Each scene: art() the picture, hit() a tap at (x, y), move() while a finger pulls, frame() every frame. A.v holds its own values.
const wobble = { hit: x => { A.vk += (x < 160 ? 1 : -1) * 95; boing(-3.4); } };
const SCENE = {
  // The starter: bubbles rise and pop
  ready: { art: () => `<clipPath id="b-jar"><path d="M99 122Q160 134 221 122V262Q221 285 199 287Q160 292 121 287Q99 285 99 262Z"/></clipPath>` + g('d', `<image href="jar.webp" x="87" y="4" width="146" height="292"/><g clip-path="url(#b-jar)"><image href="dough.webp" x="95" y="100" width="130" height="190" preserveAspectRatio="none"/><image href="jar.webp" x="87" y="4" width="146" height="292" style="mix-blend-mode:multiply" opacity=".55"/></g><path d="M99 122Q160 134 221 122" fill="none" stroke="${INK}" stroke-width="1.8"/>`),
    hit(x) { A.vr += (x < 160 ? 1 : -1) * 70; bubbles(160, 116, 3, 38); }, frame() { solid('d', 160, 296); } },
  // Flour: every tap adds a sprinkle
  weigh: { art: () => bowl(g('d', pic('flour', 160, 196, .66))), hit() { A.v.n = Math.min(6, (A.v.n || 0) + 1); boing(-2.2); puff('speck', 14, () => ({ x: rnd(120, 200), y: rnd(-20, 14), vx: rnd(-14, 14), vy: rnd(20, 90), r: rnd(1.6, 3.4), life: rnd(.45, .62) })); A.after(.4, () => { dust(160, 100, 8); boing(1.6); }); },
    frame(dt) { A.v.s = mixv(A.v.s ?? 0, A.v.n || 0, 1 - Math.exp(-dt * 5)); held('d', 196, BOWL, 103, { sy: 1 + A.v.s * .045, sx: 1 + A.v.s * .018 }); }, rest: () => Math.abs(A.v.s - (A.v.n || 0)) < .01 },
  // Working the dough: rough at first, smoother for every squeeze
  mix: { art: () => bowl(g('d', g('b', pic('ball', 160, 201, .86)) + g('a', pic('shaggy', 160, 202, .84)))), hit(x) { work(1, 7); wobble.hit(x); boing(-1.6); }, move(d) { work(d / 90, 7); }, frame: kneaded },
  knead: { art: () => bowl(g('d', g('b', pic('ball', 160, 201, .86)) + g('a', pic('shaggy', 160, 202, .84)))), hit(x) { work(1, 5); A.vk += (x < 160 ? 1 : -1) * 170; boing(-5); }, move(d) { work(d / 90, 5); }, frame: kneaded, start: .45 },
  // Resting under a towel: lift it and have a look
  rest: { art: () => pic('bowl', 160, 297) + inside(155, 125, 43, g('d', pic('ball', 160, 206, .72))) + g('t', pic('towel', 160, 298)), hit() { A.v.up = A.T + 1.5; }, frame(dt) {
      const want = finger?.held ? clamp(finger.dy / -110, 0, 1) : A.T < (A.v.up || 0) ? 1 : 0; A.v.vl = (A.v.vl || 0) + ((want - (A.v.l || 0)) * 120 - (A.v.vl || 0) * 14) * dt; A.v.l = (A.v.l || 0) + A.v.vl * dt; const l = A.v.l;
      put('t', `translate(${n1(38 * l)} ${n1(-92 * l)}) rotate(${n1(17 * l + A.k * .3)} 250 200)`); held('d', 206, BOWL, 90, { sy: .9 + .02 * Math.sin(A.T * 2.4) }); }, rest: () => Math.abs(A.v.l) < .003 && Math.abs(A.v.vl) < .02 && A.T > (A.v.up || 0) },
  // The stretch test: pull it, it gets thin, it springs back
  stretch: { art: () => g('d', pic('ball', 160, 274, .92)), far: 1, ...wobble, frame() { dough('d', 160, 274); see('d', 1 - .38 * clamp(A.e + Math.max(0, A.q) * .9, 0, 1)); } },
  // The sample: grows to the mark and back
  sample: { art: () => `<clipPath id="b-gl"><path d="M96 60L108 256Q160 276 212 256L224 60Z"/></clipPath>` + pic('glass', 160, 296, 1, 'opacity=".55"') + g('d', `<g clip-path="url(#b-gl)">${g('l', '<image href="dough.webp" x="86" y="150" width="148" height="214" preserveAspectRatio="none"/>')}</g>` + g('e', `<path d="M103 196Q160 212 217 196" fill="none" stroke="${INK}" stroke-width="2.4"/>`)) + pic('glass', 160, 296, 1, 'opacity=".28"') + `<path d="M98 146Q160 163 222 146V153Q160 170 98 153Z" fill="#d4582f"/>`,
    hit() { A.v.go = A.T; bubbles(160, 178, 2, 30); }, frame() { const t = A.T - (A.v.go ?? -9), p = t < 1.3 ? soft(t / 1.3) : 1 - soft((t - 2.1) / 1.2), y = -46 * p + 7 * A.q * 10; if (t > 1.3 && A.v.go && !A.v.pop) { A.v.pop = 1; bubbles(160, 146, 3, 34); } if (t < 1.3) A.v.pop = 0; put('l', `translate(0 ${n1(y + 46)})`); put('e', `translate(${n1(-4.5 * p + 0)} ${n1(y)}) scale(${(1 + .028 * p).toFixed(3)} 1)`); }, rest: () => A.T - (A.v.go ?? -9) > 3.4 },
  // Rounding: drag it round, the skin gets tight
  round: { art: () => g('d', pic('ball', 160, 276, .98)), hit(x) { A.vk += (x < 160 ? 1 : -1) * 150; A.v.t = 1; boing(2.6); dust(160, 270, 4); }, move(d) { A.v.t = Math.min(1, (A.v.t || 0) + d / 260); }, frame(dt) { if (!finger) A.v.t = (A.v.t || 0) * Math.exp(-dt * .7); const t = A.v.t || 0; dough('d', 160, 276, { sx: 1 - .11 * t, sy: 1 + .13 * t }); }, rest: () => (A.v.t || 0) < .01 },
  // Folding, drawn picture by picture: the side you touch is pulled up, bends over and lands on top. Four folds make a tight parcel, then it slowly relaxes.
  // Pull the edge up yourself and it folds when you let go. fold0 flat, 1-3 the first fold, 4-6 the next ones, 7 the finished parcel
  fold: { art: () => g('d', [0, 1, 2, 3, 4, 5, 6, 7].map(i => g('f' + i, pic('fold' + i, 160, 280, .92))).join('')),
    begin(x) { const v = A.v; v.n = v.n >= 4 ? 1 : (v.n || 0) + 1; v.side = x < 160 ? -1 : 1; v.idle = 0; v.flat = 0; },
    hit(x) { this.begin(x); A.v.t = 0; A.v.go = 1; },
    frame(dt) {
      const v = A.v, F = finger?.held ? finger : null, UP = .26, OVER = .2;
      if (F && !F.fold && F.dy < -14) { F.fold = v.pull = 1; this.begin((F.sx - F.l) * F.k); v.go = 0; }
      if (v.pull && !F) { v.pull = 0; v.go = 1; v.t = UP; }
      if (v.go) { v.t += dt; if (v.t >= UP + OVER) { v.go = 0; boing(-4.6); dust(160 - v.side * 30, 272, 5); } }
      const n = v.n || 0, one = n === 1, busy = v.go || v.pull; let f, sx = 1, sy = 1, lean = 0;
      if (busy && (v.pull || v.t < UP)) { const p = v.pull ? clamp(-F.dy / 110, .15, 1) : 1 - (1 - v.t / UP) ** 3; f = one ? 1 : 4; sy = (one ? .62 : .72) + (one ? .44 : .32) * p; sx = 1.05 - .07 * p; lean = 7 * (1 - p); }
      else if (busy) { const p = (v.t - UP) / OVER; f = one ? 2 : 5; sy = 1.06 - .14 * p * p; lean = 9 * (.35 - p); }
      else { f = [0, 3, 6, 6, 7][n];
        if (n && !finger) v.idle = (v.idle || 0) + dt; else v.idle = 0;
        if (v.idle > 3) { const p = soft((v.idle - 3) / 1.6), low = [1, .86, .78, .78, .78][n]; sy = mixv(1, low, p); sx = mixv(1, 1.06, p); if (p >= 1) { v.n = 0; v.idle = 0; v.flat = 1; f = 0; } }
        if (!v.n && v.flat > 0) { v.flat = Math.max(0, v.flat - dt / .5); sy = 1 + .05 * soft(v.flat); sx = 1 - .02 * soft(v.flat); } }
      // hidden pictures stay just barely painted, so the phone has them ready and nothing blinks
      for (let i = 0; i < 8; i++) el('f' + i).setAttribute('opacity', i === f ? 1 : .002);
      const q = clamp(busy ? 0 : A.q, -.3, .3), k = busy ? 0 : A.k * .5; v.f = f;
      put('d', `translate(160 ${n1(280 + A.hop)}) scale(${((v.side || 1) * sx * (1 + q) ** -.6).toFixed(3)} ${(sy * (1 + q)).toFixed(3)}) skewX(${n1(lean - k * (v.side || 1))}) translate(-160 -280)`);
    }, rest: () => !A.v.n && !A.v.go && !A.v.pull && !(A.v.flat > 0) },
  // Rising: as tall as the dough should be by now. Wobbles more the further it is
  bulk: { art: () => bowl(g('d', g('a', pic('ball', 160, 204, .84)) + g('b', pic('puffy', 160, 206, .85)))), hit(x) { const p = A.p; A.vk += (x < 160 ? 1 : -1) * (90 + 90 * p); boing(-3 - 3 * p); bubbles(160, 140 - 38 * p, 1 + Math.round(2 * p), 56); }, frame() { const p = A.p; see('b', (p - .15) * 5); see('a', 1 - (p - .3) * 6); held('d', 206, BOWL, 123, { sx: .84 + .15 * p, sy: .7 + .3 * p }); }, loose: 1 },
  // Cutting in two: tap and it comes apart, tap again and it is whole
  divide: { art: () => g('l', pic('ball', 160, 272, .68)) + g('r', pic('ball', 160, 272, .68)) + g('d', pic('puffy', 160, 276, .9)) + g('c', `<path d="M160 60V286" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`, 'opacity="0"'), hit() { A.v.on = !A.v.on; A.v.at = A.T; boing(-3); dust(160, 268, 6); }, frame(dt) { const o = A.v.on ? 1 : 0; A.v.vs = (A.v.vs || 0) + ((o - (A.v.s || 0)) * 160 - (A.v.vs || 0) * 15) * dt; A.v.s = (A.v.s || 0) + A.v.vs * dt; const s = A.v.s; see('d', 1 - s * 5); see('l', s * 5); see('r', s * 5); see('c', A.v.on ? 1 - (A.T - A.v.at) / .22 : 0); dough('d', 160, 276); dough('l', 160, 272, { dx: -76 * s }); dough('r', 160, 272, { dx: 76 * s }); }, rest: () => Math.abs((A.v.s || 0) - (A.v.on ? 1 : 0)) < .002 && Math.abs(A.v.vs || 0) < .01 },
  // Shaping: three rolls, then it jumps into the basket
  shape: { art: () => g('b', pic('basket', 160, 294)) + g('d', g('a', pic('ball', 160, 274, .96)) + g('r', pic('raw', 160, 278, .94))), hit(x) { if (A.v.n >= 3) { A.v.n = 0; boing(3); return; } A.v.n = (A.v.n || 0) + 1; A.vr += (x < 160 ? -1 : 1) * 110; boing(-3.5); dust(160, 268, 6); if (A.v.n === 3) A.after(.3, () => { A.vh -= 330; A.after(.28, () => dust(160, 190, 8)); }); },
    frame(dt) { const n = A.v.n || 0; A.v.r = mixv(A.v.r ?? 0, Math.min(n, 2) / 2, 1 - Math.exp(-dt * 8)); A.v.b = mixv(A.v.b ?? 0, n >= 3 && A.hop <= 0 ? 1 : 0, 1 - Math.exp(-dt * (n >= 3 ? 6 : 12))); const r = A.v.r, b = A.v.b; see('a', 1 - r * 1.2 + .2); see('r', r * 1.4); see('d', 1 - (b - .3) * 2.4); see('b', b * 1.6); dough('d', 160, 276, { sx: (1 - .04 * r) * (1 - .3 * b), sy: (1 - .1 * r) * (1 - .3 * b), dy: -40 * b }); put('b', `translate(0 ${n1(18 * (1 - b))})`); }, rest: () => Math.abs(A.v.b - (A.v.n >= 3 ? 1 : 0)) < .01 },
  // The poke test: the dent comes slowly back
  poke: { art: tin => '<defs><radialGradient id="b-dent" cy=".42"><stop offset="0" stop-color="#7d5524" stop-opacity=".85"/><stop offset=".5" stop-color="#94682f" stop-opacity=".6"/><stop offset="1" stop-color="#b98f52" stop-opacity="0"/></radialGradient></defs>' + g('d', pic(tin ? 'tin' : 'basket', 160, 294) + g('p', `<ellipse rx="29" ry="19" fill="url(#b-dent)"/><path d="M-20 9Q0 22 20 9" fill="none" stroke="#fffaf0" stroke-width="5" stroke-linecap="round" opacity=".75"/>`, 'opacity="0"')), hit(x, y) { const c = Math.cos(-.42), s = Math.sin(-.42); let u = (x - 162) * c + (y - 160) * s, w = -(x - 162) * s + (y - 160) * c; const l = Math.max(1, Math.hypot(u / 66, w / 26)); u /= l; w /= l; A.v.x = 162 + u * c - w * s; A.v.y = 160 + u * s + w * c; A.v.at = A.T; boing(-1.6); }, frame() { const t = A.T - (A.v.at ?? -9), k = t < .12 ? t / .12 : t < .5 ? 1 : 1 - soft((t - .5) / 3.6) ; put('p', `translate(${n1(A.v.x || 160)} ${n1(A.v.y || 160)}) scale(${(.55 + .45 * k).toFixed(2)})`); see('p', k * 1.3); solid('d', 160, 294); }, rest: () => A.T - (A.v.at ?? -9) > 4.2 },
  // Cold: it shivers
  cold: { art: k => g('d', k === 'bowl' ? bowl(pic('ball', 160, 204, .78)) : pic(k === 'tin' ? 'tin' : 'basket', 160, 294)), hit() { A.v.at = A.T; snow(9); }, frame() { const t = A.T - (A.v.at ?? -9), z = t < 1.1 ? 1 - t / 1.1 : 0; solid('d', 160, 294, { dx: 4.5 * z * Math.sin(A.T * 74), r: 1.4 * z * Math.sin(A.T * 61) }); }, rest: () => A.T - (A.v.at ?? -9) > 1.2 },
  // Heating the pot: every tap makes it hotter, then it cools
  heat: { art: () => `<defs><radialGradient id="b-hot"><stop offset="0" stop-color="#ff7a1f" stop-opacity=".95"/><stop offset=".55" stop-color="#ff5a1f" stop-opacity=".5"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></radialGradient></defs>` + g('h', '<ellipse cx="160" cy="272" rx="150" ry="42" fill="url(#b-hot)"/>', 'opacity="0"') + g('d', pic('pot', 160, 297) + g('l', LID)), hit() { A.v.n = Math.min(1, (A.v.n || 0) + .34); boing(-1); }, frame(dt) { const h = A.v.h = mixv(A.v.h ?? 0, A.v.n || 0, 1 - Math.exp(-dt * 4)); if (!finger?.held) A.v.n = Math.max(0, (A.v.n || 0) - dt * .16); else A.v.n = Math.min(1, (A.v.n || 0) + dt * .6); see('h', h); const z = Math.max(0, h - .35); put('l', `translate(${n1(3 * z * Math.sin(A.T * 47))} ${n1(-9 * z * Math.abs(Math.sin(A.T * 31)))}) rotate(${n1(2.4 * z * Math.sin(A.T * 39))} 160 150)`); if (z && (A.v.w = (A.v.w || 0) - dt * z) < 0) { A.v.w = .11; steam(160, 150, 1, 110); } solid('d', 160, 296); }, rest: () => A.v.h < .01 && !A.v.n },
  // The cut: swipe or tap, and it opens
  score: { art: () => g('d', pic('raw', 160, 282) + g('c', '<path fill="#f7ebcd"/><path fill="none" stroke="#d3b577" stroke-width="2.4" stroke-linecap="round"/>' + `<path data-g="k" d="M88 220C116 176 168 136 236 124" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/>`)), hit() { if (A.v.p >= 1) { A.v.p = 0; A.v.go = 0; A.v.o = 0; } else { A.v.go = 1; } }, move(d) { if ((A.v.p || 0) < 1) A.v.p = Math.min(1, (A.v.p || 0) + d / 105); }, frame(dt) { const v = A.v; if (v.go && v.p < 1 || v.go && !v.p) v.p = Math.min(1, (v.p || 0) + dt * 3.4); if (v.p >= 1 && !v.done) { v.done = 1; boing(2.4); dust(170, 160, 5); } if (!(v.p >= 1)) v.done = 0; const want = v.p >= 1 ? 1 : 0; v.vo = (v.vo || 0) + ((want - (v.o || 0)) * 90 - (v.vo || 0) * 11) * dt; v.o = want ? (v.o || 0) + v.vo * dt : 0; const o = v.o * 21; el('k').setAttribute('stroke-dashoffset', n1(100 * (1 - (v.p || 0))) / 100); const [f, m] = el('c').children; f.setAttribute('d', `M88 220C${n1(116 - o * .7)} ${n1(176 - o * .7)} ${n1(168 - o * .5)} ${n1(136 - o * .8)} 236 124C${n1(168 + o * .6)} ${n1(136 + o * .9)} ${n1(116 + o * .8)} ${n1(176 + o * .7)} 88 220Z`); f.setAttribute('stroke', INK); f.setAttribute('stroke-width', v.o > .05 ? 2.4 : 0); m.setAttribute('d', v.o > .4 ? 'M118 188Q136 168 158 154M150 168Q172 150 200 140' : ''); el('k').setAttribute('opacity', v.o > .1 ? 0 : 1); dough('d', 160, 282, { amt: .2 }); }, rest: () => (!A.v.go || A.v.p >= 1) && Math.abs(A.v.vo || 0) < .02 },
  // Baking with the lid on: tap for a quick look
  lid: { art: () => pot(g('d', pic('loaf', 160, 198, .66) + pic('raw', 160, 197, .66, 'opacity=".55"'))) + g('l', LID), hit() { A.v.up = A.T + 1.3; steam(160, 120, 5, 70); }, frame(dt) { const v = A.v, want = finger?.held ? clamp(finger.dy / -90, 0, 1) : A.T < (v.up || 0) ? 1 : 0; v.vl = (v.vl || 0) + ((want - (v.l || 0)) * 130 - (v.vl || 0) * 14) * dt; v.l = (v.l || 0) + v.vl * dt; if (v.l > .5 && (v.w = (v.w || 0) - dt) < 0) { v.w = .22; steam(160, 110, 1, 70); } put('l', `translate(${n1(34 * v.l)} ${n1(-84 * v.l)}) rotate(${n1(15 * v.l)} 160 150)`); see('d', (v.l - .12) * 6); held('d', 198, POT, 92, { amt: .5 * clamp(v.l, 0, 1) }); }, rest: () => Math.abs(A.v.l) < .003 && Math.abs(A.v.vl) < .02 && A.T > (A.v.up || 0) },
  // Baking with the lid off: browner for every tap
  open: { art: () => pot(g('d', pic('loaf', 160, 199, .7) + g('r', pic('raw', 160, 198, .69)) )), hit() { A.v.n = Math.min(4, (A.v.n || 0) + 1); steam(160, 104, 4, 66); boing(1.8); }, frame(dt) { A.v.s = mixv(A.v.s ?? 0, A.v.n || 0, 1 - Math.exp(-dt * 3)); see('r', .4 - .1 * A.v.s); held('d', 199, POT, 98, { amt: .5 }); }, rest: () => Math.abs(A.v.s - (A.v.n || 0)) < .01 },
  tinbake: { art: k => g('d', k === 'raw' ? pic('tin', 160, 294) : pic('tinloaf', 160, 294)), hit() { steam(160, 100, 5, 80); boing(-1.8); }, frame() { A.own.endsWith('raw') ? solid('d', 160, 294) : dough('d', 160, 294, { amt: .5 }); } },
  // Cooling: it crackles
  cool: { art: k => pic('rack', 160, 298) + g('d', pic(k === 'tin' ? 'tinloaf' : 'loaf', 160, 268, .92)), hit() { A.v.c = 5; steam(160, 90, 3, 70); }, frame(dt) { if (A.v.c > 0 && (A.v.w = (A.v.w || 0) - dt) < 0) { A.v.w = rnd(.06, .16); A.v.c--; A.vr += rnd(-40, 40); crumbs(160, 140, 2); boing(rnd(-.9, .9)); } dough('d', 160, 268, { amt: .35 }); }, rest: () => !(A.v.c > 0) },
  // Done: tap to cut it open
  result: { art: k => g('d', g('a', pic(k === 'tin' ? 'tinloaf' : 'loaf', 160, 286)) + g('b', pic('half', 160, 286, 1.03))), hit() { if (!A.v.on) { A.v.on = 1; crumbs(160, 190, 12); boing(-4); A.after(.18, () => steam(120, 150, 3, 40)); } else { crumbs(140, 200, 4); boing(2.4); } }, frame(dt) { A.v.s = mixv(A.v.s ?? 0, A.v.on || 0, 1 - Math.exp(-dt * 16)); see('b', A.v.s); see('a', 1 - A.v.s * 1.2 + .1); dough('d', 160, 286, { amt: .5 }); }, rest: () => Math.abs(A.v.s - (A.v.on || 0)) < .01 },
  // Before you start: the bread you are going for
  loaf: { art: () => g('d', pic('loaf', 160, 286)), hit() { A.vh -= 250; boing(2); crumbs(160, 250, 5); steam(160, 80, 2, 60); }, frame() { dough('d', 160, 286, { amt: .5 }); } } };
function work(d, of) { const was = A.v.w || 0; A.v.w = Math.min(1, was + d / of); if (was < 1 && A.v.w >= 1) A.after(.25, () => { A.vh -= 170; boing(3); }); }
function kneaded(dt) { A.v.s = mixv(A.v.s ?? A.v.w ?? 0, A.v.w || 0, 1 - Math.exp(-dt * 5)); const s = A.v.s; see('a', 1 - (s - .5) * 2.2); put('a', `translate(160 200) scale(${(1 - .2 * clamp((s - .3) * 3, 0, 1)).toFixed(3)}) translate(-160 -200)`); see('b', (s - .3) * 5); put('b', `translate(160 202) scale(${(.86 + .14 * s).toFixed(3)}) translate(-160 -202)`); held('d', 202, BOWL, 112, { sx: 1 - .03 * s, sy: .92 + .1 * s }); }
SCENE.mix.rest = SCENE.knead.rest = () => Math.abs((A.v.s ?? 0) - (A.v.w || 0)) < .01;

function build(host) {
  const [name, , , arg] = host.dataset.own.split('|'), s = SCENE[name] || SCENE.loaf; finger = null;
  host.innerHTML = `<svg viewBox="0 0 320 300" aria-hidden="true">${s.art(arg)}<g data-g="bits"></g></svg>`;
  A = { host, own: host.dataset.own, s, svg: host.firstChild, el: {}, v: s.start ? { w: s.start } : {}, bits: [], T: 0, later: [], p: +host.dataset.p || 0, q: -.12, vq: 0, k: 0, vk: 0, e: 0, ve: 0, r: 0, vr: 0, hop: 0, vh: 0, after(t, f) { this.later.push([this.T + t, f]); } };
  A.svg.querySelectorAll('[data-g]').forEach(e => A.el[e.dataset.g] = e);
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
  A.T += dt; const F = finger?.held ? finger : null, N = Math.ceil(dt * 240), h = dt / N, loose = A.s.loose ? 1 + A.p : 1;
  const far = A.s.far, tk = F ? clamp(F.dx * .22, -26, 26) : 0, tq = F ? clamp(-F.dy * (far ? .006 : .0034), -.32, far ? .6 : .3) : finger ? -.07 : 0, te = F ? clamp(Math.abs(F.dx) / (far ? 230 : 520), 0, far ? .45 : .16) : 0;
  for (let i = 0; i < N; i++) {
    A.vq += (210 * (tq - A.q) - 8.5 / loose * A.vq) * h; A.q = clamp(A.q + A.vq * h, -.5, .9);
    A.vk += (230 * (tk - A.k) - 8 / loose * A.vk) * h; A.k = clamp(A.k + A.vk * h, -34, 34);
    A.ve += (240 * (te - A.e) - 11 * A.ve) * h; A.e += A.ve * h; A.vr += (-420 * A.r - 12 * A.vr) * h; A.r += A.vr * h;
    A.vh += (A.hop < 0 || A.vh < 0 ? 1150 : 0) * h; A.hop += A.vh * h; if (A.hop > 0) { A.hop = 0; if (A.vh > 60) A.vq -= A.vh * .012; A.vh = 0; }
  }
  const due = A.later.filter(x => x[0] <= A.T); A.later = A.later.filter(x => x[0] > A.T); due.forEach(x => x[1]());
  A.s.frame(dt);
  // pulled far to the right it would leave the screen: the whole picture gives way instead
  if (Math.abs(A.k) > 2 || Math.abs(A.q) > .05 || A.e > .02 || A.push || A.v.l) { let r = 0; for (const id in A.el) if (id !== 'bits' && A.el[id].getAttribute('opacity') !== '0.000') r = Math.max(r, A.el[id].getBoundingClientRect().right); A.push = Math.max(0, r + (A.push || 0) - document.documentElement.clientWidth + 3); A.svg.style.transform = A.push ? `translateX(${n1(-A.push)}px)` : ''; }
  for (const b of A.bits) { b.t += dt; b.vy += FALL[b.k] * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.k === 'dust') { b.vx *= Math.exp(-dt * 2.5); b.vy *= Math.exp(-dt * 2.5); } }
  A.bits = A.bits.filter(b => b.t < b.life); el('bits').innerHTML = A.bits.map(b => DRAW[b.k](b, b.t / b.life)).join('');
  return !!(finger || A.bits.length || A.later.length || (A.s.rest && !A.s.rest()) || Math.abs(A.q) > .002 || Math.abs(A.vq) > .02 || Math.abs(A.k) > .05 || Math.abs(A.vk) > .5 || Math.abs(A.e) > .002 || Math.abs(A.r) > .03 || Math.abs(A.vr) > .5 || A.hop < 0 || A.vh < 0);
}

// ---------- the finger: a tap, or hold and pull. A quick swipe up or down still scrolls the page
document.addEventListener('pointerdown', e => {
  if (finger || e.button || !A || !e.target.closest?.('.art')) return; const r = A.svg.getBoundingClientRect(), k = 320 / r.width;
  finger = { id: e.pointerId, k, l: r.left, t: r.top, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, dx: 0, dy: 0, far: 0, at: performance.now(), mouse: e.pointerType === 'mouse' };
  const me = finger; me.timer = setTimeout(() => { if (finger === me) me.held = 1; }, HOLD); if (me.mouse) e.preventDefault(); go();
});
document.addEventListener('pointermove', e => {
  if (e.pointerId !== finger?.id || !A) return; const f = finger, d = Math.hypot(e.clientX - f.x, e.clientY - f.y) * f.k; f.x = e.clientX; f.y = e.clientY; f.dx = (f.x - f.sx) * f.k; f.dy = (f.y - f.sy) * f.k; f.far = Math.max(f.far, Math.hypot(f.dx, f.dy));
  if (f.far > 12 && (f.mouse || Math.abs(f.dx) > Math.abs(f.dy))) f.held = 1;
  if (f.held) { A.s.move?.(d); go(); }
});
const lift = e => {
  if (e.pointerId !== finger?.id) return; const f = finger; finger = null; clearTimeout(f.timer); if (!A) return;
  if (e.type === 'pointerup' && f.far < 16 && performance.now() - f.at < 450) A.s.hit((f.x - f.l) * f.k, (f.y - f.t) * f.k); go();
};
document.addEventListener('pointerup', lift); document.addEventListener('pointercancel', lift);

// Which scene belongs to which step
const MAP = { ready: 'ready', weigh: 'weigh', mix: 'mix', rest1: 'rest', knead: 'knead', rest2: 'stretch', sample: 'sample', round: 'round', fold: 'fold', bulk: 'bulk', divide: 'divide', shape: 'shape', proof: 'poke', fridge: 'cold', heat: 'heat', heat2: 'heat', score: 'score', cool: 'cool', result: 'result' };
function scene(s, b) {
  const tin = b.tin ? 'tin' : '', id = s.id, k = s.added ? { fold: 'fold', relax: 'rest', wait: 'ready' }[s.kind] : MAP[id];
  if (/^lid/.test(id)) return tin ? ['tinbake', 'raw'] : ['lid', '']; if (/^open/.test(id)) return tin ? ['tinbake', ''] : ['open', ''];
  if (tin && (k === 'shape' || k === 'heat')) return ['poke', tin]; return [k || 'loaf', tin];
}
window.bakeArt = { arm, tick: dt => A && tick(dt), get state() { return A; },
  html: (s, b, slot, p) => { const [k, a] = s ? scene(s, b) : ['loaf', '']; return `<div class="art" data-k="art" data-own="${k}|${slot || ''}|${s?.id || ''}|${a}" data-p="${(p || 0).toFixed(3)}"></div>`; },
  cold: (s, b, slot) => `<div class="art" data-k="art" data-own="cold|${slot}|paused|${b.done?.shape ? b.tin ? 'tin' : 'basket' : 'bowl'}" data-p="0"></div>` };
}
