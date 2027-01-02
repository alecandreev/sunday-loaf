// Pure logic for Sunday Loaf: no page access, so it can be tested on its own.
(function (root) {
  const H = 3600e3, DAY = 24 * H;

  // DMI, average temperature per month in Denmark, 1991-2020 (Jan..Dec)
  const DMI = [1.6, 1.5, 3.3, 7.2, 11.3, 14.3, 16.8, 16.8, 13.5, 9.4, 5.5, 2.8];

  const at = (d, h, add = 0) => { const x = new Date(d); x.setDate(x.getDate() + add); x.setHours(h, 0, 0, 0); return +x; };
  const ymd = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const fromYmd = s => { const [y, m, d] = s.split('-').map(Number); return +new Date(y, m - 1, d); };
  const lerp = (tab, x) => {
    if (x <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) {
      const [a, b] = [tab[i - 1], tab[i]];
      return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
    return tab[tab.length - 1][1];
  };

  function outdoor(t) {
    const d = new Date(t), m = d.getMonth(), n = new Date(d.getFullYear(), m + 1, 0).getDate();
    const p = (d.getDate() - n / 2) / n, o = (m + (p < 0 ? 11 : 1)) % 12;
    return DMI[m] + (DMI[o] - DMI[m]) * Math.abs(p);
  }
  // Kitchen: 19 in deep winter, 23 in high summer, following the outdoor curve
  const kitchenEst = t => Math.round((19 + (outdoor(t) - 1.5) / 15.3 * 4) * 2) / 2;
  // The baker's own reading holds as it is for two days. After that it follows the season from there: a kitchen that was 2 degrees warmer than the estimate stays 2 degrees warmer
  const kitchen = (s, now, t = now) => s.temp && now - s.tempAt < 2 * DAY && t - now < 3 * DAY ? s.temp : Math.max(14, Math.min(30, kitchenEst(t) + (s.temp && s.tempAt ? s.temp - kitchenEst(s.tempAt) : s.tempOff || 0)));

  // The starter's own temperature (settings.jar = { T, t }), measured in the jar. It stands where it stands: a jar 2 degrees warmer than the kitchen stays 2 warmer when the kitchen follows the season.
  // Without a reading it is as warm as the kitchen. `early` = measured within an hour of a feed: that is mostly the water, so it counts for that feed only, and `was` is the reading before it
  const steady = s => s.jar?.early ? s.jar.was : s.jar;
  function jarAt(s, now, t = now) {
    const J = steady(s), K = kitchen(s, now, t); if (!J) return K;
    if (now - J.t < 2 * DAY && t - now < 3 * DAY) return J.T;
    const then = s.temp && Math.abs(J.t - s.tempAt) < 2 * DAY ? s.temp : kitchenEst(J.t) + (s.temp && s.tempAt ? s.temp - kitchenEst(s.tempAt) : s.tempOff || 0);
    return Math.max(10, Math.min(35, K + J.T - then));
  }
  // The feed that is in the jar now. After an early reading the jar goes from that temperature to its usual one (most of the way in three hours, an estimate). Given as the one even temperature that takes just as long
  const isEarly = (J, f) => !!(J?.early && f && J.t - f.t < H && f.t - J.t < (J.pre ? 3 * H : 60e3)); // `pre`: measured after the flour and water went in, but before the feed was logged
  function jarFor(s, now, f) {
    const T = jarAt(s, now, f ? f.t : now), J = s.jar; if (!isEarly(J, f)) return T;
    const p = kit(s).peak(ratioOf(f), T); let need = p, h = 0; for (; need > 0 && h < 200; h += .1) need -= .1 * 2 ** ((warm(T + (J.T - T) * Math.exp(-h / 1.5)) - warm(T)) / 8);
    return warm(T) + 8 * Math.log2(p / (h + need));
  }
  const warm = T => Math.min(30, T); // above 30 degrees it goes no faster

  // Hours until a fed starter peaks, for a 1:r:r feed. Rough: doubles for every 8 degrees colder.
  const PEAK = [0, 5, 6.5, 8, 9, 10];
  const peak = (r, T, cold) => lerp(PEAK.map((v, i) => [i, v]).slice(1), r) * 2 ** ((24 - warm(T)) / 8) * (cold ? 1.4 : 1);
  const pickRatio = (h, T, max = 5) => { let r = 1; for (let i = 2; i <= max; i++) if (peak(i, T) <= h) r = i; return r; };

  // What a plan may count on after a dough. Never the exact sum: on 25 Dec there was 30 g where 120 - 80 = 40, and the plan needed all 40
  const afterDough = (had, g) => { const x = had - g - Math.max(10, had / 12); return Math.max(0, x >= 10 ? Math.floor(x / 5) * 5 : Math.floor(x)); };
  // Enough for a dough, with some left to go on with
  const enoughFor = (had, g) => afterDough(had, g) >= 10;
  // What is in the jar step by step through a plan, so that no feed ever asks for more than there will be. null = not known
  const ledger = jar => { let now = jar, was = jar; return { have: () => now, before: () => was, step: (kind, x) => { if (x?.seed) { was = now; now = x.total; } else if (kind === 'mix' && now != null) now = afterDough(now, x.need); }, redo: x => { now = x.total; } }; };

  // How fast this baker's own starter is next to the model: 1 = the same, 1.2 = a fifth slower. Learned from what the jar looked like in step 1 (settings.pace)
  const paceOf = s => Math.max(.6, Math.min(1.7, s?.pace || 1));
  // It works for a dough from .9 of the way to its peak (doubled) until 1.6 times that long, 4 to 6 hours after the peak in most kitchens: the limits of the plan.
  // But it is at its best from the peak and about an hour on (The Sourdough Journey), and that is what the baker is told. SUNK: from here it has visibly fallen
  const UP = .9, SUNK = 1.3, LAST = 1.6, AIM = .5; // a feed is sized so the top comes at most half an hour before the dough is mixed, when it can
  const ratioOf = f => f && f.kept ? Math.max(1, Math.min(5, f.flour / f.kept)) : 3;
  function ready(st, s, now) {
    const f = st.feed; if (!f || f.guess || st.loc !== 'counter') return null;
    const p = kit(s).peak(ratioOf(f), jarFor(s, now, f)) * H;
    return { fed: f.t, p, best: f.t + p, to: f.t + p + H, last: f.t + LAST * p };
  }
  // What was seen in the jar moves the pace most of the way to what fits: 'early' not doubled yet, 'up' doubled, 'sunk' risen and fallen again
  function learn(s, st, now, saw) {
    const w = ready(st, s, now); if (!w) return null; const h = now - w.fed, was = paceOf(s); let k = 1; if (h < H || h > 2.5 * w.p) return null; // too soon or too late to tell anything
    if (saw === 'early' && h > UP * w.p) k = (h + H) / (UP * w.p);
    if (saw === 'up' && h < UP * w.p) k = h / (UP * w.p);
    if (saw === 'sunk' && h < SUNK * w.p) k = h / (SUNK * w.p);
    return Math.max(.6, Math.min(1.7, Math.round(was * k ** .7 * 100) / 100));
  }

  // A stiff starter has half as much water as flour, and is slower to rise
  const hyd = s => s && s.type === 'stiff' ? .5 : 1;
  const kit = s => {
    const hy = hyd(s), slow = (hy < 1 ? 1.25 : 1) * paceOf(s), pk = (r, T, cold) => peak(r, T, cold) * slow;
    // Never ask to keep less than 15 g: smaller amounts are hard to weigh. `exact` is for when there is no more in the jar
    const feedOf = (seed, r, exact) => (seed = exact ? seed : Math.max(15, seed), { seed, r, add: seed * r, water: Math.round(seed * r * hy), total: Math.round(seed * (1 + (1 + hy) * r)) });
    // The same feed, but at least `min` g in all, and from no more starter than there is (`have`)
    const fit = (f, min, have) => {
      if (f.total < min) f = { ...f, ...feedOf(Math.ceil(min / (1 + (1 + hy) * f.r) / 5) * 5, f.r) };
      if (have == null || have >= f.seed) return f;
      const seed = Math.max(5, Math.floor(have)), add = Math.ceil(Math.min(5 * seed, (f.total - seed) / (1 + hy)) / 5) * 5, water = Math.round(add * hy);
      return { ...f, seed, add, water, r: Math.min(5, add / seed), total: seed + add + water };
    };
    const pick = (h, T, max = 5) => { let r = 1; for (let i = 2; i <= max; i++) if (pk(i, T) <= h) r = i; return r; };
    // The feed for a dough that is mixed `h` hours later: enough for the dough and 40 g to go on with, at its top when the dough is mixed, and what is left can make the next one.
    // Never more flour than that takes: the smallest one that tops at most AIM before, or else the one that tops latest
    const forDough = (need, h, T) => {
      let best = null; const least = Math.max(0, h - pk(5, T) - AIM), per = 1 + hy;
      for (let seed = 15; seed <= Math.max(15, need + 45); seed += 5) {
        if (best && best.off <= least + .01 && seed * (1 + per) >= best.q.total) break; // no other seed can be smaller
        for (let add = Math.max(seed, Math.floor((need + 40 - seed) / per / 5) * 5); add <= 5 * seed; add += 5) {
          const q = feedOf(seed, add / seed), top = pk(q.r, T); if (add > seed && top > h) break;
          if (q.total < need + 40 || afterDough(q.total, need) * (1 + (1 + hy) * 5) < need + 40) continue;
          const off = Math.max(0, h - top - AIM); if (!best || off < best.off - .01 || off < best.off + .01 && q.total < best.q.total) best = { q: { ...q, add }, off };
          if (!off) break;
        }
      }
      return best.q;
    };
    // For many breads the small feed before has to be bigger too: one feed can only make about ten times what is in the jar
    const enoughOn = need => need > 300 ? Math.ceil((need + 30) / (1 + (1 + hy) * 3)) : 0;
    return { hy, peak: pk, feedOf, fit, forDough, pickRatio: pick, enoughOn };
  };

  // The Sourdough Journey: dough temperature -> rise at which to stop, and hours to get there with 20% starter. 19-23 °C from its measured timetables
  // (hours to 75% and 100%, read off at our own goal), 24-27 from its guideline, below 19 estimates
  const RISE = [[18, 100], [19, 95], [20, 85], [21, 75], [22, 65], [23, 55], [24, 50], [25, 40], [26, 30], [27, 30]];
  const HOURS = [[10, 45], [14, 28], [16, 21.5], [18, 16.5], [19, 14.5], [20, 13], [21, 11.5], [22, 10], [23, 8], [24, 7], [25, 6], [26, 5.5], [27, 5.5]];
  const rise = T => Math.round(lerp(RISE, T) / 5) * 5;
  // What the last breads taught, as time: adj 10 is one notch longer, -10 one shorter. A notch is about a seventh of the rise, in half hours.
  const shift = (T, pct, adj, k) => (adj || 0) / 10 * Math.max(.5, Math.round(bulkHours(T, pct, k) / 7 * 2) / 2);
  // Less starter costs relatively more time in a warm dough than in a cold one (same timetables, 5 to 20%). Above 20% is an estimate
  const share = (T, pct) => { const w = Math.min(1, Math.max(0, (T - 19) / 4)), at = (a, b) => a + (b - a) * w; return lerp([[5, at(1.42, 1.65)], [10, at(1.3, 1.47)], [15, at(1.13, 1.23)], [20, 1], [30, .8], [40, .65]], pct); };
  const rawHours = (T, pct) => lerp(HOURS, T) * share(T, pct);
  const bulkHours = (T, pct, k = 1) => Math.round(rawHours(T, pct) * k * 2) / 2; // k: what else is in the dough (extras, amounts().k)
  // Mixed in the evening the dough has the whole night, about 10 to 13 hours, on the counter
  const starterPct = (K, eve) => eve ? (K > 24 ? 5 : K > 22 ? 10 : K > 20 ? 20 : K > 17.5 ? 30 : 40) : K > 22 ? 10 : 20;
  const isEve = s => s.mix === 'evening', mixHour = s => isEve(s) ? s.mixEve ?? 21 : s.morning;
  // The only time that is chosen is when the dough is mixed. The feed before it follows by itself: around 21:00 the evening before, or 8:00 the
  // same morning for an evening dough. Earlier or later when the jar's temperature asks for it: `lo` hours to rise at least, `hi` so that its top is at most an hour before.
  function times(s, T) {
    const eve = isEve(s), mix = mixHour(s), m = eve ? mix : 24 + mix, [first, last] = eve ? [5, 12] : [15, 23], k = kit(s);
    const lo = Math.min(m - first, Math.max(m - last, Math.ceil(Math.max(eve ? 9 : 8, .9 * k.peak(1, T))))), hi = Math.max(lo, Math.min(14, m - first, Math.floor(k.peak(5, T) + 1)));
    const gap = Math.max(lo, Math.min(hi, eve ? mix - 8 : m - 21));
    return { eve, mix, feed: m - gap, gap, lo, hi, first, last };
  }
  // Other times for one dough only. It is kept with the day it is normally mixed on, and forgotten by itself after that
  const onceFor = (s, t) => s.once && s.once.day === ymd(t) ? s.once : null;
  const mixOf = (s, t) => onceFor(s, t)?.mix ?? t, feedAt = (s, t, tm) => onceFor(s, t)?.feed ?? at(t, tm.feed, tm.eve ? 0 : -1);
  const eveLate = mix => Math.min(mix + 3 * H, at(mix, 23));
  // When a dough that isn't made yet can be baked, `from` and `by` (null = whenever it is ready): it rises, takes an hour to shape, and then
  // sleeps in the fridge, or without the fridge (mode 'same') rises an hour more. Same day: the dough is mixed and baked on the bread day itself
  const sameDay = s => s.mode === 'same' && !isEve(s);
  function bakeStep(mixT, s, K, need) {
    const eve = isEve(s), T = !eve && (s.spot ?? 'warm') === 'warm' ? 24 : K, pct = need / s.loaves / (400 + (s.fl || 0)) * 100, half = .5 * H, same = s.mode === 'same';
    const ready = mixT + (bulkHours(T, pct, s.k) + shift(T, pct, s.adj, s.k) + 1) * H, from = Math.ceil((ready + (same ? 1 : rest()[0]) * H) / half) * half;
    return { due: eve || same ? (sameDay(s) ? from : Math.min(at(mixT, 22, 1), from)) : null, from, by: same ? null : Math.floor((ready + rest()[1] * H) / half) * half, ...(eve ? { eve } : {}), ...(same ? { same } : {}) };
  }

  const FLOUR = { low: 60, mid: 70, high: 75 };
  // The same three steps as an even line, for when the protein is known in percent (settings.protein): 9, 11 and 13 are the middle of each step
  const holds = (flour, protein) => protein ? lerp([[9, 60], [11, 70], [13, 75]], protein) : FLOUR[flour];
  // Starter per bread when none is chosen: a share of the flour, so more flour gets more starter
  const ownStarter = (s, K, eve) => Math.round((400 + (s.fl || 0)) * starterPct(K, eve) / 500) * 5;
  // How cold it is where the dough spends the night (settings.fridge, app.js hands it over). 8 to 24 hours is for 5 °C, and half of that for
  // every 4 degrees warmer. Between two models of a dough that cools down in a few hours: HOURS carried on below 10 °C (half per 6 degrees) and the
  // growth curve of sourdough yeast (Gänzle 1998, half per 3). The Sourdough Journey: more than 12 hours above 5 °C likely overproofs
  const chill = () => 2 ** ((5 - (root.Engine.fridge ?? 5)) / 4), rest = () => [Math.max(4, 8 * chill()), 24 * chill()];
  // Time in the fridge: the dough needs hours to cool, so the first four still count for half, and it needs up to an hour to warm up again.
  const coldLag = h => h - (.5 * Math.min(h, 4) + .05 / chill() * Math.max(0, h - 4)) + Math.min(1, h / 3);
  // Dough temperature over time, from the readings taken. Between two readings it changes evenly, after the last one it stays.
  // Before the first one it went evenly from the planned temperature. But dough colder than the room can't have cooled down to that, so then it was that cold all along.
  function tempAt(b, m0, t) {
    const R = b.temps, f = R[0], start = b.room && f.T < b.room - .5 ? f.T : b.dough0 ?? f.T;
    return f.t <= m0 && R.length === 1 ? f.T : lerp([[m0, start], ...R.filter(r => r.t > m0).map(r => [r.t, r.T])], t);
  }
  // When the dough has risen enough: add up the share of the rise done in each quarter of an hour. `from` + `T` asks what if it is moved somewhere at T, reached after 3 hours.
  function risenAt(b, m0, from, T) {
    const colds = b.colds || [], dt = H / 4; let p = 0, t = m0;
    const temp = x => { if (from == null || x <= from) return tempAt(b, m0, x); const a = tempAt(b, m0, from); return a + (T - a) * Math.min(1, (x - from) / (3 * H)); };
    while (t < m0 + 200 * H) {
      const c = colds.find(c => t >= c.t && t < c.end), next = colds.filter(c => c.t > t).map(c => c.t), end = c ? c.end : Math.min(t + dt, ...next);
      const h = (end - t) / H, eff = c ? Math.max(0, h - coldLag(h)) : h, add = eff / rawHours(temp((t + end) / 2), b.a.pct) / (b.a.k || 1);
      if (p + add >= 1) return t + (end - t) * (1 - p) / add;
      p += add; t = end;
    }
    return t;
  }
  // What the dough has been through so far, and what that means for the rest of the bake
  function dough(b, now) {
    const d = b.done || {}, m0 = b.mixAt || d.mix, colds = b.colds || [], x = (b.extra || []).filter(k => k.kind === 'fold' && d[k.id]);
    const lag = colds.reduce((s, c) => s + coldLag(Math.max(0, c.end - c.t) / H), 0), C = colds.reduce((s, c) => s + Math.max(0, c.end - c.t) / H, 0);
    const need = bulkHours(b.dough, b.a.pct, b.a.k), read = (b.temps || []).length ? b.temps[b.temps.length - 1] : null, more = shift(b.dough, b.a.pct, b.adj, b.a.k) + (b.slow || 0), risen = !m0 ? null : (read ? risenAt(b, m0) : m0 + (need + lag) * H) + more * H;
    const cur = b.cold ? Math.max(0, now - b.cold.t) / H : 0, leftH = risen ? Math.max(0, risen + coldLag(cur) * H - now) / H : null;
    // Next fold: 2 hours after the dough was last handled, sooner when extra rounds already did some of the work
    const last = Math.max(d.round || 0, ...x.map(k => d[k.id]), ...colds.map(c => c.end - (c.end - c.t > 1.5 * H ? 0 : H))), wait = (b.eve ? [.75, .5, .5] : [2, 1.5, 1])[Math.min(x.length, 2)] * (b.eve ? 1 : read ? Math.max(.75, Math.min(2, Math.sqrt(lerp(HOURS, read.T) / 7))) : 1);
    let foldAt = last ? last + wait * H : null, tight = false;
    if (foldAt && risen && foldAt > risen - .75 * H) { tight = true; foldAt = Math.max(last + .5 * H, risen - .75 * H); }
    const noFold = !!(risen && Math.max(now, foldAt || 0) > risen - .5 * H);
    // The cold rise starts when the dough goes in the fridge. Ticked hours after shaping it was only ticked late: then it counts from the shaping
    const inn = d.fridge || (b.kept ? 0 : now), shaped = d.shape ? (inn > d.shape && inn - d.shape < 4 * H ? inn : d.shape) : null, over = b.over ? .5 : 1, k = chill(), from = Math.max(4, (8 * k - C) * over), to = Math.max(from + 4, Math.max(12 * k, 24 * k - C) * over) * (b.kept ? 2 : 1); // a saved loaf may wait up to two days
    const warmAt = read && read.T < 22 && risen > now ? risenAt(b, m0, now, 25) : null;
    return { read, warmAt: warmAt && risen - warmAt > H ? warmAt : null, m0, need, risen, leftH, folds: x.length, foldAt, tight, noFold, coldH: C, shaped, from, to, bakeFrom: shaped && shaped + from * H, bakeTo: shaped && shaped + to * H, late: !!(risen && now > risen + 1.5 * H) };
  }
  // fl: grams of flour per loaf more or less than 400. wet: grams of water per loaf more or less than the standard, set by the baker
  // ww: how much of the flour is whole wheat, in percent. It drinks more: 5 g water per 10% in 400 g flour (own estimate, on the careful side)
  // mine: a recipe the baker wrote, in grams per loaf { flour, whole, water, salt }. Those are never worked out again
  function amounts({ loaves, kitchenT, flour, protein, starter, type, eve, wet, fl, ww, mine, aim = 24 }) {
    const X = extras(mine), F = mine ? mine.flour : 400 + (fl || 0), st = starter || ownStarter({ fl: F - 400 }, kitchenT, eve), whole = mine ? Math.min(F, mine.whole || 0) : Math.round(F * (ww || 0) / 500) * 5, pct = Math.round(st / F * 1000) / 10;
    // The video's percentages assume a stiff starter (1 part water, 2 parts flour).
    // Match the same total wetness with the starter at hand.
    const hy = hyd({ type }), sf = st / (1 + hy), sw = st - sf;
    const total = (F * (holds(flour, protein) + (ww || 0) / 8) / 100 + st / 3) / (F + st * 2 / 3);
    const water = mine ? mine.water : Math.round((total * (F + sf) - sw) / 5) * 5 + (wet || 0);
    const w = water * loaves, f = F * loaves, s = st * loaves;
    const cp = .42 * f + (hy < 1 ? .61 : .7) * s + X.wet * loaves; // beer or milk is as warm as the room
    let tw = w ? (aim * (w + cp) - kitchenT * cp) / w : 20; if (tw > 24) tw += 1;
    return { pct, ...(hy < 1 ? { stiff: true } : {}), flour: f, ...(whole ? { whole: whole * loaves } : {}), water: w, hold: Math.round(w * .1 / 5) * 5, salt: (mine ? mine.salt : Math.round(F * .02)) * loaves, starter: s, waterT: Math.round(Math.max(5, Math.min(38, tw))), ...(X.L.length ? { more: X.L.map(x => ({ ...x, g: Math.round(x.g * loaves * 10) / 10 })) } : {}), ...(X.k !== 1 ? { k: X.k } : {}) };
  }

  // ---------- anything else in the dough. `mine.more` = [{ n: name, g: grams per loaf, k: kind, only when the name isn't known here }]
  // Kinds: flour, liquid, sweet, fat, bits (fruit, nuts, seeds, cheese), spice. `w` is how much of it counts as water, minus for what drinks some.
  // Sources and own estimates are in NOTES.md
  const KNOWN = [
    [/chocolate|chokolade/, 'bits', { damp: 1, w: 0 }],
    [/whole ?(meal|grain)? ?rye|dark rye|fuldkorns ?rug|grov.*rug/, 'flour', { rye: 1, whole: 1, w: -.2 }], [/\brye\b|\brug(mel)?\b/, 'flour', { rye: 1, w: -.1 }],
    [/whole ?(meal|grain)? ?spelt|fuldkorns ?spelt/, 'flour', { spelt: 1, whole: 1, w: -.08 }], [/spelt/, 'flour', { spelt: 1, w: .05 }], [/einkorn|enkorn|emmer|khorasan|kamut/, 'flour', { spelt: 1, whole: 1, w: -.03 }],
    [/whole ?(wheat|meal|grain)|fuldkorn|grahams?/, 'flour', { whole: 1, w: -.125 }], [/oat ?flour|havremel|barley ?(flour|meal)|bygmel|buckwheat|boghvede|rice ?flour|rismel|corn ?(meal|flour)|majsmel|chickpea|potato ?(flour|starch)|kartoffelmel|almond ?flour|mandelmel/, 'flour', { weak: 1, w: -.1 }],
    [/semolina|durum|bread flour|tipo|manitoba|all.?purpose|plain flour|white flour|hvedemel|\bflour\b|mel$/, 'flour', { w: 0 }],
    [/\bbeer\b|stout|porter|\bales?\b|lager|\bipa\b|pilsner|øl\b|cider|\bwine\b|\bvin\b/, 'liquid', { beer: 1, w: .93 }], [/buttermilk|kærnemælk/, 'liquid', { milk: 1, w: .9 }], [/condensed milk/, 'sweet', { sugar: .55, milk: 1, w: .27 }], [/milk powder|mælkepulver/, 'spice', { milk: 1, w: -.5 }], [/milk\b|mælk\b|kefir|whey|valle/, 'liquid', { milk: 1, w: .88 }],
    [/yogh?urt|skyr|sour cream|creme fraiche/, 'liquid', { milk: 1, w: .83 }], [/\beggs?\b|(^|\s)æg(\s|$)/, 'liquid', { milk: 1, w: .75 }], [/\bcream\b|fløde/, 'liquid', { milk: 1, w: .6 }], [/juice|saft\b/, 'liquid', { sugar: .1, w: .88 }], [/coffee|kaffe|\btea\b|\bte\b|water|vand/, 'liquid', { w: 1 }], [/pumpkin(?! ?seed)|græskar(?!kerne)|mashed|banana|banan|apple ?sauce|carrot|gulerod|gulerødder|beetroot|rødbede|courgette|zucchini|squash|purée?/, 'liquid', { thick: 1, w: .5 }],
    [/honey|honning/, 'sweet', { sugar: .8, w: .18 }], [/syrup|sirup|molasses|melasse|treacle/, 'sweet', { sugar: .75, w: .22 }], [/malt/, 'sweet', { sugar: .6, w: 0 }], [/sugar|sukker|rørsukker|farin/, 'sweet', { sugar: 1, w: 0 }],
    [/peanut ?butter|\btahin/, 'fat', { fat: .5, w: 0 }], [/butter|smør|margarine/, 'fat', { fat: .82, w: .16 }], [/\boil\b|olie|lard|fedt|ghee/, 'fat', { fat: 1, w: 0 }],
    [/raisin|rosin|sultana|currant|korender|cranberr|tranebær|\bfigs?\b|figen|figner|\bdates?\b|dadel|dadler|apricot|abrikos|prune|sveske|dried|tørret|tørrede/, 'bits', { soak: 1, w: 0 }],
    [/pumpkin ?seed|græskarkerne|sunflower|solsikke|sesame|sesam|poppy|birkes|\bseeds?\b|kerner|frø\b/, 'bits', { w: 0 }], [/flax|linseed|hørfrø|chia/, 'bits', { gel: 1, w: 0 }], [/\boats?\b|havregryn|rolled|cracked|kerne/, 'bits', { gel: 1, w: 0 }],
    [/walnut|valnød|hazelnut|hasselnød|almond|mandel|mandler|pecan|pistach|\bnuts?\b|nødder|peanut/, 'bits', { nuts: 1, w: 0 }], [/olive/, 'bits', { damp: 1, w: 0 }], [/cheese|\bost\b|cheddar|feta|parmesan|bacon|onion|løg\b|garlic|hvidløg|jalape|tomato|tomat|cherr|kirsebær|berr|bær\b|succade|sukat|marzipan|marcipan/, 'bits', { damp: 1, w: 0 }],
    [/cocoa|kakao/, 'spice', { w: -1 }], [/cinnamon|kanel|clove|nellike|nelliker|allspice|allehånde/, 'spice', { hush: 1, w: 0 }],
    [/cardamom|kardemomme|ginger|ingefær|anise|\banis|fennel|fennikel|nutmeg|muskat|caraway|kommen|cumin|coriander|koriander|peel|zest|skal\b|pepper|peber|chili|paprika|turmeric|gurkemeje|rosemary|rosmarin|thyme|timian|oregano|herbs|krydderi|spice|vanilla|vanilje|saffron|safran|lavender|yeast|gær\b/, 'spice', { w: 0 }]];
  const PLAIN = { flour: { w: 0 }, liquid: { w: .9 }, sweet: { sugar: .8, w: 0 }, fat: { fat: .9, w: 0 }, bits: { w: 0 }, spice: { w: 0 } };
  const known = n => { const t = String(n || '').toLowerCase().trim(), x = t && KNOWN.find(k => k[0].test(t)); return x ? { k: x[1], ...x[2] } : null; };
  // What all of it does to the dough: `k` is how much longer (over 1) or shorter it takes to rise, `F` the flour in grams per loaf with the extra flours in it.
  // Careful on purpose, since the sample in the glass decides: whole grain and rye rise faster, sugar over 2%, beer, a lot of fat and strong spices slow it down
  function extras(mine) {
    const L = (mine?.more || []).filter(x => x.n && +x.g > 0).map(x => { const y = known(x.n); return { n: x.n, g: +x.g, k: y?.k || x.k || 'bits', ...(y ? {} : { own: 1 }) }; }), F = mine?.flour || 400, o = { L, F, flour: 0, wet: 0, whole: mine?.whole || 0, rye: 0, spelt: 0, weak: 0, sugar: 0, fat: 0, bits: 0, beer: 0, milk: 0, hush: 0, liquid: 0 };
    for (const x of L) {
      const y = known(x.n) || PLAIN[x.k] || PLAIN.bits, g = x.g; o.wet += (y.w || 0) * g; if (x.k === 'flour') o.flour += g; if (x.k === 'bits') o.bits += g; if (x.k === 'liquid') o.liquid += g;
      for (const q of ['whole', 'rye', 'spelt', 'weak', 'sugar', 'fat', 'beer', 'milk', 'hush']) if (y[q]) o[q] += y[q] * g;
    }
    const pc = g => g / F * 100, wholeish = Math.min(1, (o.whole + o.weak) / F), rye = Math.min(1, o.rye / F), sug = pc(o.sugar), all = (mine?.water || 0) + o.liquid;
    const f = L.length || o.whole ? (1 - .15 * wholeish - .2 * rye) * (1 + Math.min(.9, .035 * Math.max(0, sug - 2))) * (1 + Math.min(.3, .01 * Math.max(0, pc(o.fat) - 5))) * (1 + (all ? .15 * Math.min(1, o.beer / all) : 0)) * (1 + Math.min(.3, .2 * Math.max(0, pc(o.hush) - .4))) * (rye >= .35 || wholeish >= .6 ? .85 : 1) : 1; // a lot of rye or whole grain only has to rise a third (recipe.js, high)
    o.wet = Math.max(0, o.wet); o.k = L.length ? Math.round(f * 100) / 100 : 1; o.p = { whole: wholeish * 100, rye: rye * 100, spelt: pc(o.spelt), sugar: sug, fat: pc(o.fat), bits: pc(o.bits), milk: pc(o.milk) };
    return o;
  }
  // Water that would suit a recipe of the baker's own: the standard for that much flour, more for flours that drink more, less for what is wet already
  function waterFor(c, mine) {
    const W = amounts({ ...c, mine: null, loaves: 1, ww: 0, fl: mine.flour - 400, starter: mine.starter }).water, w = (mine.more || []).reduce((a, x) => a + ((known(x.n) || PLAIN[x.k] || PLAIN.bits).w || 0) * (+x.g || 0), 0);
    return Math.max(0, Math.round((W + (mine.whole || 0) * .125 - w) / 5) * 5);
  }

  function derive(events, now) {
    const ev = events.filter(e => e.t <= now + 60e3).sort((a, b) => a.t - b.t);
    let loc = null, feed = null, used = null, fridgeAt = null, wake = null; // wake: out after a long rest in the fridge, `t` its first feed, `n` feeds so far
    const nap2 = (from, t) => { if (!wake && from && t - from > 2 * DAY) wake = { rest: (t - from) / DAY, out: t, t: null, n: 0 }; };
    for (const e of ev) {
      if (e.kind === 'start') { feed = e; loc = e.loc; fridgeAt = e.loc === 'fridge' ? e.t : null; } // where things stood when the app was set up
      if (e.kind === 'feed') { if (loc === 'fridge') nap2(fridgeAt, e.t); feed = e; loc = 'counter'; if (wake) { wake.t ??= e.t; if (++wake.n >= (wake.rest > 14 ? 4 : 3)) wake = null; } }
      if (e.kind === 'in') { if (loc !== 'fridge') fridgeAt = wake && wake.n < 2 ? fridgeAt : e.t; loc = 'fridge'; wake = null; }
      if (e.kind === 'out') { if (loc === 'fridge') nap2(fridgeAt, e.t); loc = 'counter'; }
      if (e.kind === 'used') { used = e; wake = null; }
    }
    let jar = null;
    const had = !feed ? null : feed.kind === 'start' ? feed.g : feed.flour != null && feed.water != null && feed.kept != null ? feed.kept + feed.flour + feed.water : null;
    const out = feed ? ev.filter(e => e.kind === 'used' && e.t >= feed.t).reduce((a, e) => a + (e.g || 0), 0) : 0;
    if (had != null) jar = out ? afterDough(had, out) : had;
    if (wake && (loc !== 'counter' || now - (wake.t ?? wake.out) > 5 * DAY)) wake = null;
    return { loc, feed, used, fridgeAt, wake, jar: jar == null ? null : Math.max(0, jar), usedSince: !!(used && (!feed || used.t > feed.t)) };
  }

  // Starter already logged as used shortly before a bake was started: the same dough, so it must not count twice
  const usedBefore = (events, start, skip) => events.filter(e => e.kind === 'used' && !e.gone && !(skip || []).includes(e.id) && e.t <= start && start - e.t < 12 * H).sort((a, b) => b.t - a.t)[0] || null;

  // The weekdays bread is baked on, 0 = Sunday. A wish: where the jar stands never changes it. Baking every day, it lives on the counter.
  const bakeDays = s => s.days?.length ? s.days : s.every === 'week' ? [0] : [0, 1, 2, 3, 4, 5, 6];
  const tidy = s => { const days = bakeDays(s); return { ...s, days, all: days.length === 7, stay: days.length === 7 ? 'counter' : s.stay, feed: s.feed ?? 8 }; };
  const nextDay = (t, days) => { for (let i = 0; i < 7; i++) { const d = at(t, 0, i); if (days.includes(new Date(d).getDay())) return d; } };
  // The next bread day the starter has to be ready for. Dough is mixed the day before.
  function target(s, st, now, from = 0) {
    const days = bakeDays(s), apart = days.length > 1 ? 12 : 20;
    const open = d => { const mix = mixOf(s, at(d, mixHour(s), -1)); return d >= from && now < (isEve(s) ? eveLate(mix) : mix + 10 * H) && !(st.used && st.used.t >= mix - apart * H); };
    if (s.bakeDate) { const d = fromYmd(s.bakeDate); if (open(d)) return d; }
    let d = nextDay(now, days); while (!open(d) || (s.bakeDate && d < fromYmd(s.bakeDate) && fromYmd(s.bakeDate) - now > 0)) d = nextDay(at(d, 0, 1), days);
    // Asleep in the fridge: rather a bake day soon after than one it can't be ready for
    if (st.loc === 'fridge' && days.length > 1) for (let x = d, i = 0; i < 4 && x - d <= 3.5 * DAY; i++, x = nextDay(at(x, 0, 1), days)) if (x >= from && at(x, s.feed, -3) >= now - 12 * H) return x;
    return d;
  }

  // On the counter with a new dough every day: use some in the morning, feed the rest in the evening.
  function daily(st, s, now) {
    const { hy, peak, pickRatio, feedOf, fit, forDough, enoughOn } = kit(s), jar = ledger(st.jar), have = jar.have;
    const T = jarAt(s, now), Tc = jarFor(s, now, st.feed), cap = T >= 22 ? 5 : 4, steps = [];
    const eve = isEve(s), tm = times(s, T), mixH = tm.mix, feedH = tm.feed;
    const start = now >= at(now, 4) ? at(now, 4) : at(now, 4, -1), M0 = at(start, mixH), M = mixOf(s, M0), late = eve ? eveLate(M) : M + 8 * H;
    const push = (kind, due, extra) => { const t = Math.max(due, now); steps.push({ kind, ...extra, due, t, now: due <= now + .5 * H }); jar.step(kind, extra); return t; };
    const needAt = t => (s.starter || ownStarter(s, kitchen(s, now, t), eve)) * s.loaves;
    const ratio = st.feed && st.feed.kept ? Math.max(1, Math.min(5, st.feed.flour / st.feed.kept)) : 3;
    let last = st.feed ? st.feed.t : null; const wish0 = s.bakeDate ? at(fromYmd(s.bakeDate), mixH, -1) : 0, wish = wish0 && mixOf(s, wish0);
    const out = { st, T, Tc, K: kitchen(s, now), steps, late: false, daily: true, short: null };
    let m0 = M0, mixAt = M, mixT = null;
    // Can today's dough still be mixed?
    if (!(st.used && st.used.t >= start) && now < late && wish <= M) {
      const need = needAt(M), t0 = Math.max(now, M), age = last == null ? 1e9 : (t0 - last) / H, p = peak(ratio, Tc), low = st.jar != null && !enoughFor(st.jar, need);
      if (!low && age < UP * p) mixT = last + UP * p * H;
      else if (!low && age <= LAST * p) mixT = t0;
      else if (eve && now < feedAt(s, M0, tm) + 2 * H) { // the usual morning feed, for tonight
        const f = Math.max(now, feedAt(s, M0, tm)), z = fit(forDough(need, (M - f) / H, T), 0, have()), ready = f + .9 * peak(z.r, T) * H;
        if (z.total >= need && ready <= late) { push('build', f, { ...z, evening: true }); mixT = Math.max(M, ready); }
      }
      else { const seed = Math.ceil((need + 30) / (2 + hy) / 5) * 5, q = fit(feedOf(seed, 1), 0, have()), ready = now + .9 * peak(q.r, T) * H; if (ready <= late && q.total >= need) { push('build', now, { ...q, quick: true }); mixT = Math.max(M, ready); } }
      if (mixT > late) { mixT = null; steps.length = 0; }
      if (mixT) mixT = Math.ceil(mixT / (.25 * H)) * .25 * H;
      if (mixT && mixT < now + .25 * H) mixT = Math.min(mixT, now);
    }
    const evening = (to, first) => {
      const need = needAt(to), t = Math.max(first, now);
      const f = fit(forDough(need, Math.max(1, (to - t) / H), T), 0, have());
      push('build', first, { ...f, evening: true }); return t + .9 * peak(f.r, T) * H;
    };
    if (!mixT) {
      const tooLate = eve && now < M && wish <= M && now > feedAt(s, M0, tm); // it can't be ready tonight
      const done = !eve && st.used && st.used.t >= start; // mixed before the usual time: today's dough is made, the next one is tomorrow's
      m0 = Math.max(now < M && !tooLate && !done ? M0 : at(M0, mixH, 1), wish0); mixAt = mixOf(s, m0);
      // Only a few grams to begin with: one feed now to grow it, and the dough a day later
      const h0 = have();
      if (h0 != null && !enoughFor(fit(feedOf(200, 5), 0, h0).total, needAt(mixAt))) { push('feed', now, fit(feedOf(10, 5), 0, h0)); last = now; m0 = at(m0, mixH, 1); mixAt = mixOf(s, m0); }
      const buildAt = feedAt(s, m0, tm);
      // Days without baking: one small feed each evening
      for (let e = at(start, feedH); e < buildAt - 6 * H; e = at(e, feedH, 1)) if ((last == null || last < e - 5 * H) && !(eve && now > buildAt - 6 * H)) push('feed', e, fit(feedOf(10, pickRatio(24, T, cap)), enoughOn(needAt(mixAt)), have()));
      // A day without a dough: the starter fed for it would stand hungry until the evening, and a hungry one is slow after its next feed. So it gets a small feed in between
      if (last != null && !steps.length && !st.usedSince && !st.feed?.guess && buildAt - last > 2.2 * peak(ratio, Tc) * H && !early(st, last, mixAt, needAt(mixAt), peak(ratio, Tc))) {
        const lo = last + 1.1 * peak(ratio, Tc) * H, hi = buildAt - peak(1, T) * H, t = Math.max(now, Math.min(hi, Math.max(lo, at(now, eve ? 8 : mixH))));
        if (t <= hi + .5 * H) push('feed', t, { ...fit(feedOf(10, pickRatio((buildAt - t) / H, T, cap)), enoughOn(needAt(mixAt)), have()), between: true });
      }
      if (last != null && !st.usedSince && (last >= buildAt - (onceFor(s, m0)?.feed ? 1.5 : 5) * H || early(st, last, mixAt, needAt(mixAt), peak(ratio, Tc)))) { mixT = Math.max(mixAt, last + UP * peak(ratio, Tc) * H); if (st.jar != null && !enoughFor(st.jar, needAt(mixAt))) out.short = st.jar; }
      else mixT = Math.max(mixAt, evening(mixAt, buildAt));
      mixT = Math.ceil(mixT / (.25 * H)) * .25 * H;
    }
    const need = needAt(mixT), md = at(mixT, mixH);
    push('mix', mixT, { need });
    const n0 = at(md, mixH, 1); evening(mixOf(s, n0), eve ? feedAt(s, n0, tm) : Math.max(feedAt(s, n0, tm), mixT + H));
    const bk = bakeStep(Math.max(mixT, now), s, kitchen(s, now, mixT), need); push('bake', bk.due ?? at(md, 10, 1), bk);
    return Object.assign(out, { need, m0, mixAt: mixT, day: at(md, 0, 1) });
  }
  const isDaily = (st, s) => st.loc === 'counter' && s.all;
  // Fed earlier than planned, but enough and not too long ago: that was the feed for the dough
  const early = (st, last, mixAt, need, pk) => st.feed?.kind === 'feed' && st.jar != null && enoughFor(st.jar, need) && mixAt - last <= LAST * pk * H;

  // Baking every day, but the starter rests in the fridge: one bread is asked for (settings.back = its date, `picked` when it was asked). Until the
  // jar is back in the fridge after that dough it is planned like a weekly bread on that day, so it is woken up first and put back afterwards
  function wanted(events, s, now) {
    if (!s.back || bakeDays(s).length < 7 || now >= at(fromYmd(s.back), 0, 1)) return s;
    const u = Math.max(0, ...events.filter(e => e.kind === 'used' && e.t <= now && e.t > s.picked).map(e => e.t));
    if (u && events.some(e => e.kind === 'in' && e.t > u && e.t <= now)) return s;
    return { ...s, days: [new Date(fromYmd(s.back)).getDay()], stay: 'fridge', one: true };
  }
  function plan(events, s, now) {
    s = wanted(events, s, now);
    if (!sameDay(s)) return inOrder(planDay(events, s, now));
    // The plan counts on bread the day after the dough. For bread the same day it is given the day after each bread day, and the answer moved back
    const p = planDay(events, { ...s, days: bakeDays(s).map(d => (d + 1) % 7), bakeDate: s.bakeDate ? ymd(at(fromYmd(s.bakeDate), 0, 1)) : null }, now);
    if (p.day) p.day = at(p.day, 0, -1);
    return inOrder(p);
  }
  // The bread can be ready before the next feed
  function inOrder(p) {
    const i = p.steps.findIndex(x => x.kind === 'bake'); if (i < 1) return p;
    const [b] = p.steps.splice(i, 1), j = p.steps.findIndex((x, k) => k && x.t > b.t); p.steps.splice(j < 0 ? p.steps.length : j, 0, b); return p;
  }
  function planDay(events, s, now) {
    const st = derive(events, now); s = tidy(s);
    if (isDaily(st, s) && !st.wake) return daily(st, s, now);
    // A bread day the starter can't be ready for is passed over for the next one
    // Just out of the fridge: three feeds before the first dough, four after more than two weeks. A bread day the baker picked is kept, then the plan says it is late
    let p, from = s.all && st.wake && !s.bakeDate ? at(st.wake.t ?? now, 0, st.wake.rest > 14 ? 4 : 3) : 0;
    for (let i = 0; i < 8; i++) { p = planFor(st, s, now, from); if (!p.miss) break; from = at(p.day, 0, 1); }
    // Baking every day needs the starter on the counter, so in the fridge it is on pause until it comes out, or a bread day is picked after it went in (`picked`)
    if (s.all && st.loc === 'fridge' && !(s.bakeDate && fromYmd(s.bakeDate) >= at(now, 0) && s.picked > Math.max(0, ...events.filter(e => e.kind === 'in' && e.t <= now).map(e => e.t)))) p.paused = true;
    delete p.miss; if (st.wake) p.wake = st.wake; if (s.one) p.one = true; return p;
  }
  function planFor(st, s, now, from) {
    const { hy, peak, pickRatio, feedOf, fit, forDough, enoughOn } = kit(s), jar = ledger(st.jar), have = jar.have, fh = s.feed;
    // The next usual feeding time, at least 5 hours away
    const nextSlot = t => { let x = at(t, fh); while (x <= t + 5 * H) x = at(x, fh, 1); return x - t < 14 * H && at(x, 0) === at(t, 0) ? Math.min(at(x, fh, 1), t + 28 * H) : x; }; // never two small feeds on one day
    const day = target(s, st, now, from), T = jarAt(s, now), Tc = jarFor(s, now, st.feed);
    const tm = times(s, T), eve = tm.eve, m0 = at(day, tm.mix, -1), mixAt = mixOf(s, m0), buildAt = feedAt(s, m0, tm);
    const need = (s.starter || ownStarter(s, kitchen(s, now, mixAt), eve)) * s.loaves;
    const steps = [], out = { st, day, T, Tc, K: kitchen(s, now), need, m0, mixAt, steps, late: false, daily: false };
    if (!st.loc) return out;

    let outAt = at(day, fh, -3);
    const lastT = st.feed ? st.feed.t : st.fridgeAt || now;
    const cap = T >= 22 ? 5 : 4;
    const settle = T >= 22 ? 1.5 : 2.5;
    // Feed after an evening dough: nobody waits up for it, so it rises overnight and goes in the fridge in the morning
    const nap = t => { const x = t + settle * H, h = new Date(x).getHours(), m = at(t, tm.feed, new Date(t).getHours() < 6 ? 0 : 1); return eve && (h >= 23 || h < 6) ? { f: feedOf(10, pickRatio((m - t) / H, T)), t: m } : { f: feedOf(25, 1), t: x }; };
    const push = (kind, due, extra) => { const t = Math.max(due, now); steps.push({ kind, ...extra, due, t, now: due <= now + .5 * H }); jar.step(kind, extra); return t; };
    let cur;

    if (st.loc === 'counter') {
      const ratio = st.feed && st.feed.kept ? st.feed.flour / st.feed.kept : 3;
      cur = { t: lastT, r: Math.max(1, Math.min(5, ratio || 3)), known: !!st.feed, T: Tc };
      const age = (now - lastT) / H;
      const toFridge = s.stay === 'fridge' && outAt - now > DAY;
      if (st.usedSince) {
        const nextFeed = toFridge ? 0 : (nextSlot(now) - now) / H;
        const f = fit(toFridge ? nap(Math.max(now, st.used.t)).f : feedOf(10, pickRatio(nextFeed, T, cap)), 0, have());
        const t = push('after', st.used.t, f); cur = { t, r: f.r, known: true };
        if (toFridge) push('fridge', nap(t).t);
      } else if (toFridge) {
        if (!st.feed || (age > 6 && age > peak(cur.r, Tc) * 1.1)) { const t = push('feed', now, { ...fit(feedOf(25, 1), 0, have()), pre: true }); push('fridge', t + settle * H); }
        else push('fridge', nap(lastT).t);
      }
      if (toFridge) cur = null;
    }
    if (!cur) {
      if (st.loc === 'fridge' && outAt - lastT > 14 * DAY) outAt = at(outAt, fh, -1);
      const f = fit(T >= 22 ? feedOf(15, 2) : feedOf(25, 1), enoughOn(need), have());
      const t = push('out', outAt, { ...f, weeks: (Math.max(now, outAt) - lastT) / DAY / 7 });
      cur = { t, r: f.r, cold: true, known: true };
      if (mixAt - t < 30 * H) out.late = true;
    }

    // Daily feeds until the evening before mixing
    let guard = 0;
    const enough = !st.usedSince && cur.t === lastT && early(st, lastT, mixAt, need, peak(cur.r, cur.T ?? T));
    while (!enough && cur.t < buildAt - (onceFor(s, m0)?.feed ? 1.5 : 4) * H && guard++ < 40) {
      const ready = cur.t + (cur.known ? .9 * peak(cur.r, cur.T ?? T, cur.cold) * H : 0);
      const slot = nextSlot(cur.t);
      let due = Math.max(slot, ready), gap = (eve ? 7.5 : 6) * H, isBuild = due > buildAt - gap || Math.max(due, now) > buildAt - gap;
      // A small feed that can't rise before the big one would only push it. Then the big one comes straight after the last
      if (!isBuild && buildAt - cur.t <= 40 * H && ready <= buildAt && Math.max(due, now) + .9 * peak(1, T) * H > buildAt) isBuild = true;
      if (isBuild) due = Math.max(buildAt, ready);
      if (isBuild) {
        const t = Math.max(due, now), h = (mixAt - t) / H;
        const f = fit(forDough(need, h, T), 0, have());
        push('build', due, f); cur = { t, r: f.r, known: true, built: true };
        break;
      }
      const t = Math.max(due, now);
      const nextM = nextSlot(t), nextIsBuild = nextM > buildAt - gap;
      const r = pickRatio(((nextIsBuild ? buildAt : nextM) - t) / H, T, cap);
      const f = fit(feedOf(nextIsBuild ? 15 : 10, r), enoughOn(need), have());
      push('feed', due, { ...f, gap: (now - lastT) / H });
      cur = { t, r: f.r, known: true };
    }
    // No time for a separate feed for the dough: the last one before the dough has to make enough
    const lf = steps.filter(x => x.seed).at(-1);
    if (lf && !cur.built && lf.t === cur.t) { const k = steps.indexOf(lf); steps.splice(k, 1); steps.splice(k, 0, fit(lf, need + 20 + Math.max(10, need / 8), jar.before())); jar.redo(steps[k]); cur.r = steps[k].r; }
    const readyAt = cur.t + .9 * peak(cur.r, cur.T ?? T, cur.cold) * H;
    const mixT = Math.max(mixAt, Math.ceil(readyAt / (.25 * H)) * .25 * H);
    out.miss = mixT > (eve ? eveLate(mixAt) : mixAt + 10 * H) || !!(lf && lf.t === cur.t && steps.filter(x => x.seed).at(-1).total < need);
    if (mixT - mixAt > 2 * H) out.late = true;
    out.short = !cur.built && st.jar != null && cur.t === lastT && !enoughFor(st.jar, need) ? st.jar : null;
    push('mix', mixT, { need }); out.mixAt = mixT;
    if (s.stay === 'fridge') { const z = nap(mixT + .5 * H); push('after2', mixT + .5 * H, fit(z.f, 0, have())); push('fridge2', z.t); }
    else push('after2', mixT + .5 * H, fit(feedOf(10, cap), 0, have()));
    const bk = bakeStep(Math.max(mixT, now), s, kitchen(s, now, mixAt), need); push('bake', bk.due ?? at(day, 10), bk);
    return out;
  }

  function activity(st, T, now, s) {
    const { peak } = kit(s);
    if (!st.loc) return { level: 0, f: 0, text: 'Not set up yet' };
    if (st.loc === 'fridge') return { level: .35, f: .2, text: 'Asleep in the fridge' };
    if (!st.feed) return { level: .3, f: 2, text: 'On the counter, no feed logged' };
    const r = st.feed.kept ? Math.max(1, Math.min(5, st.feed.flour / st.feed.kept)) : 3;
    const p = peak(r, jarFor(s, now, st.feed)), f = (now - st.feed.t) / H / p;
    const level = f < 1 ? (f * f * (3 - 2 * f)) ** 1.2 : Math.max(.12, 1 - (f - 1) * .6);
    const text = st.usedSince ? 'Some used, the rest is waiting' : f < .25 ? 'Just fed, starting to wake' : f < .8 ? 'Rising' : f < 1.25 ? 'Around its peak' : f < 2.2 ? 'Past its peak, sinking' : 'Hungry';
    return { level: st.usedSince ? Math.min(level, .3) : level, f, text, peakAt: st.feed.t + p * H, win: ready(st, s, now), fedAt: st.feed.guess ? null : st.feed.t, low: st.usedSince };
  }

  root.Engine = { jarAt, jarFor, isEarly, steady, ready, learn, paceOf, extras, known, waterFor, enoughFor, H, DAY, DMI, at, ymd, fromYmd, outdoor, kitchenEst, kitchen, peak, pickRatio, rise, shift, bulkHours, dough, chill, rest, coldLag, starterPct, isEve, times, kitPeak: (s, r, T) => kit(s).peak(r, T), amounts, derive, usedBefore, target, bakeDays, nextDay, hyd, plan, activity };
})(typeof module === 'object' ? module.exports : window);
