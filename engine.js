// Pure logic for Sunday loaf: no page access, so it can be tested on its own.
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
  const kitchen = (s, now, t = now) => s.temp && now - s.tempAt < 2 * DAY && t - now < 3 * DAY ? s.temp : kitchenEst(t);

  // Hours until a fed starter peaks, for a 1:r:r feed. Rough: doubles for every 8 degrees colder.
  const PEAK = [0, 5, 6.5, 8, 9, 10];
  const peak = (r, T, cold) => lerp(PEAK.map((v, i) => [i, v]).slice(1), r) * 2 ** ((24 - T) / 8) * (cold ? 1.4 : 1);
  const pickRatio = (h, T, max = 5) => { let r = 1; for (let i = 2; i <= max; i++) if (peak(i, T) <= h) r = i; return r; };

  // The Sourdough Journey: dough temperature -> rise at which to stop, and hours with 20% starter
  const RISE = [[18, 100], [19, 95], [20, 85], [21, 75], [22, 65], [23, 55], [24, 50], [25, 40], [26, 30], [27, 30]];
  const HOURS = [[10, 45], [14, 28], [16, 21.5], [18, 16.5], [19, 16], [20, 14], [21, 12], [22, 10], [23, 8], [24, 7], [25, 6], [26, 5.5], [27, 5.5]];
  const rise = (T, adj = 0) => Math.max(25, Math.min(100, Math.round((lerp(RISE, T) + adj) / 5) * 5));
  const rawHours = (T, pct) => lerp(HOURS, T) * lerp([[10, 1.4], [20, 1], [30, .8]], pct);
  const bulkHours = (T, pct) => Math.round(rawHours(T, pct) * 2) / 2;
  const starterPct = K => K > 22 ? 10 : 20;

  const FLOUR = { low: 60, mid: 70, high: 75 };
  // Time in the fridge: the dough needs hours to cool, so the first three still count for something, and it needs up to an hour to warm up again.
  const coldLag = h => h - (.4 * Math.min(h, 3) + .05 * Math.max(0, h - 3)) + Math.min(1, h / 3);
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
      const h = (end - t) / H, eff = c ? Math.max(0, h - coldLag(h)) : h, add = eff / rawHours(temp((t + end) / 2), b.a.pct);
      if (p + add >= 1) return t + (end - t) * (1 - p) / add;
      p += add; t = end;
    }
    return t;
  }
  // What the dough has been through so far, and what that means for the rest of the bake
  function dough(b, now) {
    const d = b.done || {}, m0 = b.mixAt || d.mix, colds = b.colds || [], x = (b.extra || []).filter(k => k.kind === 'fold' && d[k.id]);
    const lag = colds.reduce((s, c) => s + coldLag(Math.max(0, c.end - c.t) / H), 0), C = colds.reduce((s, c) => s + Math.max(0, c.end - c.t) / H, 0);
    const need = bulkHours(b.dough, b.a.pct), read = (b.temps || []).length ? b.temps[b.temps.length - 1] : null, risen = !m0 ? null : read ? risenAt(b, m0) : m0 + (need + lag) * H;
    const cur = b.cold ? Math.max(0, now - b.cold.t) / H : 0, leftH = risen ? Math.max(0, risen + coldLag(cur) * H - now) / H : null;
    // Next fold: 2 hours after the dough was last handled, sooner when extra rounds already did some of the work
    const last = Math.max(d.round || 0, ...x.map(k => d[k.id]), ...colds.map(c => c.end - (c.end - c.t > 1.5 * H ? 0 : H))), wait = [2, 1.5, 1][Math.min(x.length, 2)] * (read ? Math.max(.75, Math.min(2, Math.sqrt(lerp(HOURS, read.T) / 7))) : 1);
    let foldAt = last ? last + wait * H : null, tight = false;
    if (foldAt && risen && foldAt > risen - .75 * H) { tight = true; foldAt = Math.max(last + .5 * H, risen - .75 * H); }
    const noFold = !!(risen && Math.max(now, foldAt || 0) > risen - .5 * H);
    const shaped = d.shape || null, over = b.over ? .5 : 1, from = Math.max(4, (8 - C) * over), to = Math.max(from + 4, Math.max(12, 24 - C) * over);
    const warmAt = read && read.T < 22 && risen > now ? risenAt(b, m0, now, 25) : null;
    return { read, warmAt: warmAt && risen - warmAt > H ? warmAt : null, m0, need, risen, leftH, folds: x.length, foldAt, tight, noFold, coldH: C, shaped, from, to, bakeFrom: shaped && shaped + from * H, bakeTo: shaped && shaped + to * H, late: !!(risen && now > risen + 1.5 * H) };
  }
  function amounts({ loaves, kitchenT, flour, starter }) {
    const F = 400, st = starter || F * starterPct(kitchenT) / 100, pct = Math.round(st / F * 1000) / 10;
    // The video's percentages assume a stiff starter (1 part water, 2 parts flour).
    // Match the same total wetness with an equal-parts starter.
    const total = (F * FLOUR[flour] / 100 + st / 3) / (F + st * 2 / 3);
    const water = Math.round((total * (F + st / 2) - st / 2) / 5) * 5;
    const w = water * loaves, f = F * loaves, s = st * loaves;
    const cp = .42 * f + .7 * s;
    let tw = (24 * (w + cp) - kitchenT * cp) / w; if (tw > 24) tw += 1;
    return { pct, flour: f, water: w, hold: Math.round(w * .1 / 5) * 5, salt: 8 * loaves, starter: s, waterT: Math.round(Math.max(5, Math.min(38, tw))) };
  }

  function derive(events, now) {
    const ev = events.filter(e => e.t <= now + 60e3).sort((a, b) => a.t - b.t);
    let loc = null, feed = null, used = null, fridgeAt = null;
    for (const e of ev) {
      if (e.kind === 'feed') { feed = e; loc = 'counter'; }
      if (e.kind === 'in') { loc = 'fridge'; fridgeAt = e.t; }
      if (e.kind === 'out') loc = 'counter';
      if (e.kind === 'used') used = e;
    }
    let jar = null;
    if (feed && feed.flour != null && feed.water != null && feed.kept != null)
      jar = feed.kept + feed.flour + feed.water - ev.filter(e => e.kind === 'used' && e.t >= feed.t).reduce((a, e) => a + (e.g || 0), 0);
    return { loc, feed, used, fridgeAt, jar: jar == null ? null : Math.max(0, jar), usedSince: !!(used && (!feed || used.t > feed.t)) };
  }

  // Starter already logged as used shortly before a bake was started: the same dough, so it must not count twice
  const usedBefore = (events, start, skip) => events.filter(e => e.kind === 'used' && e.id !== skip && e.t <= start && start - e.t < 12 * H).sort((a, b) => b.t - a.t)[0] || null;

  function nextSunday(t) { const d = new Date(t); return at(d, 0, (7 - d.getDay()) % 7); }
  // The next bread day the starter has to be ready for. Dough is mixed the day before.
  function target(s, st, now) {
    const open = d => { const mix = at(d, s.morning, -1); return now < mix + 10 * H && !(st.used && st.used.t >= mix - 20 * H); };
    if (s.bakeDate) { const d = fromYmd(s.bakeDate); if (open(d)) return d; }
    let d = nextSunday(now); while (!open(d) || (s.bakeDate && d < fromYmd(s.bakeDate) && fromYmd(s.bakeDate) - now > 0)) d = at(d, 0, 7);
    return d;
  }

  const total = (seed, r) => seed * (1 + 2 * r);

  // On the counter with a new dough every day: use some in the morning, feed the rest in the evening.
  function daily(st, s, now) {
    const T = kitchen(s, now), cap = T >= 22 ? 5 : 4, steps = [];
    const start = now >= at(now, 4) ? at(now, 4) : at(now, 4, -1), M = at(start, s.morning), late = M + 8 * H;
    const push = (kind, due, extra) => { const t = Math.max(due, now); steps.push({ kind, due, t, now: due <= now + .5 * H, ...extra }); return t; };
    const feedOf = (seed, r) => ({ seed, r, add: seed * r, total: total(seed, r) });
    const needAt = t => (s.starter || 400 * starterPct(kitchen(s, now, t)) / 100) * s.loaves;
    const ratio = st.feed && st.feed.kept ? Math.max(1, Math.min(5, st.feed.flour / st.feed.kept)) : 3;
    const last = st.feed ? st.feed.t : null, wish = s.bakeDate ? at(fromYmd(s.bakeDate), s.morning, -1) : 0;
    const out = { st, T, steps, late: false, daily: true, short: null };
    let mixAt = M, mixT = null;
    // Can today's dough still be mixed?
    if (!(st.used && st.used.t >= start) && now < late && wish <= M) {
      const need = needAt(M), t0 = Math.max(now, M), age = last == null ? 1e9 : (t0 - last) / H, p = peak(ratio, T), low = st.jar != null && st.jar < need + 10;
      if (!low && age < .8 * p) mixT = last + .9 * p * H;
      else if (!low && age <= 2.3 * p) mixT = t0;
      else { const seed = Math.ceil((need + 25) / 3 / 5) * 5, f = Math.max(now, Math.min(M, now)), ready = f + .9 * peak(1, T) * H; if (ready <= late) { push('build', now, { ...feedOf(low && st.jar >= 5 ? Math.min(seed, Math.round(st.jar)) : seed, 1), quick: true }); mixT = Math.max(M, ready); } }
      if (mixT > late) { mixT = null; steps.length = 0; }
      if (mixT) mixT = Math.ceil(mixT / (.5 * H)) * .5 * H;
      if (mixT && mixT < now + .5 * H) mixT = Math.min(mixT, now);
    }
    const evening = (to, first) => {
      const need = needAt(to), t = Math.max(first, now), r = pickRatio(Math.max(1, (to - t) / H), T);
      push('build', first, { ...feedOf(Math.ceil((need + 40) / (1 + 2 * r) / 5) * 5, r), evening: true }); return t + .9 * peak(r, T) * H;
    };
    if (!mixT) {
      mixAt = Math.max(now < M ? M : at(M, s.morning, 1), wish);
      const buildAt = at(mixAt, s.evening, -1);
      // Days without baking: one small feed each evening
      for (let e = at(start, s.evening); e < buildAt - 6 * H; e = at(e, s.evening, 1)) if (last == null || last < e - 5 * H) push('feed', e, feedOf(10, pickRatio(24, T, cap)));
      if (last != null && last >= buildAt - 5 * H && !st.usedSince) { mixT = Math.max(mixAt, last + .9 * peak(ratio, T) * H); if (st.jar != null && st.jar < needAt(mixAt) + 10) out.short = st.jar; }
      else mixT = Math.max(mixAt, evening(mixAt, buildAt));
      mixT = Math.ceil(mixT / (.5 * H)) * .5 * H;
    }
    const need = needAt(mixT), md = at(mixT, s.morning);
    push('mix', mixT, { need });
    evening(at(md, s.morning, 1), Math.max(at(md, s.evening), mixT + H));
    push('bake', at(md, 10, 1));
    return Object.assign(out, { need, mixAt: mixT, day: at(md, 0, 1) });
  }
  const isDaily = (st, s) => st.loc === 'counter' && s.stay === 'counter' && s.every !== 'week';

  function plan(events, s, now) {
    const st = derive(events, now);
    if (isDaily(st, s)) return daily(st, s, now);
    const day = target(s, st, now), T = kitchen(s, now);
    const mixAt = at(day, s.morning, -1), buildAt = at(day, s.evening, -2);
    const pct = starterPct(kitchen(s, now, mixAt)), need = (s.starter || 400 * pct / 100) * s.loaves;
    const steps = [], out = { st, day, T, need, mixAt, steps, late: false, daily: false };
    if (!st.loc) return out;

    let outAt = at(day, s.morning, -3);
    const lastT = st.feed ? st.feed.t : st.fridgeAt || now;
    const cap = T >= 22 ? 5 : 4;
    const settle = T >= 22 ? 1.5 : 2.5;
    const push = (kind, due, extra) => { const t = Math.max(due, now); steps.push({ kind, due, t, now: due <= now + .5 * H, ...extra }); return t; };
    const feedOf = (seed, r) => ({ seed, r, add: seed * r, total: total(seed, r) });
    let cur;

    if (st.loc === 'counter') {
      const ratio = st.feed && st.feed.kept ? st.feed.flour / st.feed.kept : 3;
      cur = { t: lastT, r: Math.max(1, Math.min(5, ratio || 3)), known: !!st.feed };
      const age = (now - lastT) / H;
      const toFridge = s.stay === 'fridge' && outAt - now > DAY;
      if (st.usedSince) {
        const nextFeed = toFridge ? 0 : (at(now, s.morning, 1) - now) / H;
        const f = toFridge ? feedOf(25, 1) : feedOf(10, pickRatio(nextFeed, T, cap));
        const t = push('after', st.used.t, f); cur = { t, r: f.r, known: true };
        if (toFridge) push('fridge', t + settle * H);
      } else if (toFridge) {
        if (!st.feed || (age > 6 && age > peak(cur.r, T) * 1.1)) { const t = push('feed', now, { ...feedOf(25, 1), pre: true }); push('fridge', t + settle * H); }
        else push('fridge', lastT + settle * H);
      }
      if (toFridge) cur = null;
    }
    if (!cur) {
      if (st.loc === 'fridge' && outAt - lastT > 14 * DAY) outAt = at(outAt, s.morning, -1);
      const f = T >= 22 ? feedOf(15, 2) : feedOf(25, 1);
      const t = push('out', outAt, { ...f, weeks: (Math.max(now, outAt) - lastT) / DAY / 7 });
      cur = { t, r: f.r, cold: true, known: true };
      if (mixAt - t < 30 * H) out.late = true;
    }

    // Daily feeds until the evening before mixing
    let guard = 0;
    while (cur.t < buildAt - 4 * H && guard++ < 40) {
      const ready = cur.t + (cur.known ? .9 * peak(cur.r, T, cur.cold) * H : 0);
      let slot = at(cur.t, s.morning); while (slot <= cur.t + 5 * H) slot = at(slot, s.morning, 1);
      let due = Math.max(slot, ready), isBuild = due > buildAt - 6 * H || Math.max(due, now) > buildAt - 6 * H;
      if (isBuild) due = Math.max(buildAt, ready);
      if (isBuild) {
        const t = Math.max(due, now), h = (mixAt - t) / H, r = pickRatio(h, T);
        const seed = Math.ceil((need + 40) / (1 + 2 * r) / 5) * 5;
        push('build', due, feedOf(seed, r)); cur = { t, r, known: true, built: true };
        break;
      }
      const t = Math.max(due, now);
      const nextM = at(t, s.morning, 1), nextIsBuild = nextM > buildAt - 6 * H;
      const r = pickRatio(((nextIsBuild ? buildAt : nextM) - t) / H, T, cap);
      push('feed', due, { ...feedOf(nextIsBuild ? 15 : 10, r), gap: (now - lastT) / H });
      cur = { t, r, known: true };
    }
    const readyAt = cur.t + .9 * peak(cur.r, T, cur.cold) * H;
    const mixT = Math.max(mixAt, Math.ceil(readyAt / (.5 * H)) * .5 * H);
    if (mixT - mixAt > 2 * H) out.late = true;
    out.short = !cur.built && st.jar != null && cur.t === lastT && st.jar < need + 10 ? st.jar : null;
    push('mix', mixT, { need });
    if (s.stay === 'fridge') { push('after2', mixT + .5 * H, feedOf(25, 1)); push('fridge2', mixT + (.5 + settle) * H); }
    else push('after2', mixT + .5 * H, feedOf(10, cap));
    push('bake', at(day, 10));
    return out;
  }

  function activity(st, T, now) {
    if (!st.loc) return { level: 0, f: 0, text: 'Not set up yet' };
    if (st.loc === 'fridge') return { level: .35, f: .2, text: 'Asleep in the fridge' };
    if (!st.feed) return { level: .3, f: 2, text: 'On the counter, no feed logged' };
    const r = st.feed.kept ? Math.max(1, Math.min(5, st.feed.flour / st.feed.kept)) : 3;
    const p = peak(r, T), f = (now - st.feed.t) / H / p;
    const level = f < 1 ? (f * f * (3 - 2 * f)) ** 1.2 : Math.max(.12, 1 - (f - 1) * .6);
    const text = st.usedSince ? 'Some used, the rest is waiting' : f < .25 ? 'Just fed, starting to wake' : f < .8 ? 'Rising' : f < 1.25 ? 'Around its peak' : f < 2.2 ? 'Past its peak, sinking' : 'Hungry';
    return { level: st.usedSince ? Math.min(level, .3) : level, f, text, peakAt: st.feed.t + p * H, fedAt: st.feed.t, low: st.usedSince };
  }

  root.Engine = { H, DAY, DMI, at, ymd, fromYmd, outdoor, kitchenEst, kitchen, peak, pickRatio, rise, bulkHours, dough, coldLag, starterPct, amounts, derive, usedBefore, target, nextSunday, plan, activity };
})(typeof module === 'object' ? module.exports : window);
