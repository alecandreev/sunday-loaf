// The starter: what to do now, how to feed it, and the names of breads in progress
// ---------- starter side
const topUp = p => Math.ceil(Math.max(50, p.need + 30 - p.short, p.short * 2) / (1 + E.hyd(S)) / 5) * 5, wet = f => Math.round(f * E.hyd(S));
const grams = (x, w = 'add water') => x.seed ? `<div class="grams"><div><b>${x.seed} g</b><span>keep</span></div><div><b>${x.add} g</b><span>add flour</span></div><div><b>${x.water} g</b><span>${w}</span></div></div>` : '';
// A warm jar gets cold water so it doesn't top too early in the night, a cooler one lukewarm water to get going
const coldW = (p, x) => p.T >= 24 && !x.quick && x.kind !== 'out';
const tip = (p, x) => x.seed ? `<p>Use ${coldW(p, x) ? 'cold tap water' : 'lukewarm water, 24 to 25 °C'}. Rest the lid loosely on the jar, so the top doesn’t dry out.</p>` : '';
// The banner shows only what to do. The how and why of a feed is folded away under it
const feedTips = (p, x, L) => x.seed ? `<details class="tips" data-k="tips" ${opened.has('tips') ? 'open' : ''}><summary><b>Tips for this feed</b></summary><ul>${[coldW(p, x) ? 'Use water straight from the cold tap. The jar is warm, and cold water keeps it from rising too early.' : 'Use lukewarm water, 24 to 25 °C. It helps the starter get going.', 'Rest the lid loosely on the jar, so the top doesn’t dry out.', x.now || p.st.usedSince ? few(p.st, x) : '', ...L].filter(Boolean).map(t => `<li>${t}</li>`).join('')}</ul></details>` : '';
const water = (p, x) => coldW(p, x) ? 'cold water' : 'lukewarm water';
const few = (st, x) => st.jar == null || !x.seed || st.jar - x.seed >= 10 ? '' : `If you have less than ${x.seed} g, use all of it. The flour and water stay the same.`;
const day0 = t => `${long(near(t))} at ${hm(near(t))}`;
// The plan as it is once the starter for this dough is taken out of the jar
const planAfter = g => E.plan([...EV, { id: '~u', kind: 'used', g, t: now() }], eff(), now());
// Step 1: when the starter was fed, when it is strong enough for this dough, and what it looks like. The answer teaches the app how fast this starter is (engine.js, learn)
const refeed = () => { const hy = E.hyd(S), need = BK.a.starter, seed = Math.max(15, Math.ceil((need + 30) / (2 + hy) / 5) * 5); return { seed, add: seed, water: Math.round(seed * hy) }; };
const seen = st => BK.saw && !(st.feed?.t > BK.saw.t) ? BK.saw.k : null;
function starterBox() {
  const n = now(), st = E.derive(EV, n), w = E.ready(st, S, n), f = st.feed, look = seen(st); let x = '';
  if (w) {
    const old = EV.filter(e => e.kind === 'feed' && e.t < f.t).sort((a, b) => b.t - a.t)[0], gap = old ? (f.t - old.t) / H : 0;
    x += `<div class="set"><div><b>Fed ${when0(f.t)}</b>${f.flour != null ? `<br><span class="soft small">${f.kept != null ? `${+f.kept} g starter, ` : ''}${+f.flour} g flour, ${+f.water} g water</span>` : ''}</div><button data-a="edit:${esc(f.id)}">Edit</button></div>`;
    x += n < w.best ? say('win', `Best for dough around ${when(w.best)}`, 'Up to an hour later is just as good. Before that, it isn’t quite as strong yet.') : n <= w.to ? say('win', `At its best for dough until ${when(w.to)}`) : n <= w.last ? say('win', `Its best was around ${when0(near(w.best))}`, 'It still works, but the dough may rise more slowly.') : say('win', `Its best was around ${when0(near(w.best))}`, 'By now it is sour and weak, and the dough rises slowly.');
    if (gap > 22 && gap < 72) x += say('gap', `It waited ${Math.round(gap)} hours for that feed`, 'A hungry starter can be slow afterwards. Be sure it has doubled before you use it.');
  }
  x += `<div><b>How does it look?</b><div class="looks">${[['early', 'Not doubled yet'], ['up', 'It has doubled'], ['sunk', 'It has sunk again']].map(([k, t]) => `<button data-a="saw:${k}" aria-pressed="${look === k}">${t}</button>`).join('')}</div></div>`;
  if (look === 'sunk') { const r = refeed(), t = n + .9 * E.kitPeak(S, 1, E.jarAt(S, n)) * H; x += `<div class="letter"><b>Feed it first</b>${grams(r)}<p>Ready for dough around ${when(t)}. Can’t wait? Use it now, and give the dough more time to rise.</p><div class="row"><button data-a="feednow">I fed it</button></div></div>`; }
  return x;
}
function saw(k, L) {
  const n = now(), pace = E.learn(S, E.derive(EV, n), n, k), was = S.pace || null, moved = pace && Math.abs(pace - E.paceOf(S)) >= .02;
  if (moved) saveS({ pace }); if (k === 'early') { oddly('wait', null, L); return; }
  saveB({ saw: { k, t: n } }); if (moved) toast('Noted. The times follow your starter', () => { saveS({ pace: was }); });
}
// What to do with what is left in the jar, while the dough is being made
function restOf() {
  const u = BK.logged && EV.find(e => e.id === BK.usedId), p = BK.logged ? E.plan(EV, eff(), now()) : planAfter(BK.a.starter), { st } = p, x = p.steps[0], fed = u && st.feed && st.feed.t > u.t, g = few(st, x || {});
  const feed = `${grams(x || {})}${g ? `<p class="soft small">${g}</p>` : ''}`, left = st.jar >= 5 ? `, about ${Math.round(st.jar)} g` : '';
  if (!st.loc || !x) return { do: ['Keep at least 15 g in the jar', 'Feed it with flour and water'], body: '' };
  if (st.loc === 'fridge') return { do: ['The jar stays in the fridge', p.paused ? 'No feed now' : `No feed now. Take it out ${day0(x.t)}`], body: '' };
  if (fed) return { do: [`You fed it at ${hm(st.feed.t)}`, x.kind.startsWith('fridge') ? `Put it in the fridge when you see small bubbles, around ${hm(near(x.t))}` : 'Nothing more to do now'], body: '' };
  if (x.seed && x.now) return { do: [`Feed what is left in the jar${left}`, p.steps[1]?.kind.startsWith('fridge') ? `Then in the fridge when you see small bubbles, around ${hm(near(p.steps[1].t))}` : 'Then leave it on the counter'], label: 'The feed', body: `${feed}${tip(p, x)}${BK.logged ? '<div class="row"><button data-a="dlg:feed">I fed it</button></div>' : ''}` };
  if (x.seed) return { do: [`Leave what is left in the jar${left}`, `No feed now. The next one is ${day0(x.t)}`], body: '' };
  return { do: ['Leave what is left in the jar', 'No feed now'], body: '' };
}
// The starter rests in the fridge and no bread is planned: pick a day, and the plan says when to take it out and feed it. Only days it can be strong for
function wantBox(n) {
  const L = []; for (let i = 3; i < 12 && L.length < 6; i++) { const d = E.ymd(E.at(n, 12, i)), p = E.plan(EV, { ...eff(), back: d, bakeDate: d, picked: n, once: null }, n); if (!p.late && E.ymd(p.day) === d) L.push(d); }
  return `<h2>When do you want bread?</h2><p class="soft">It needs about two days of feeds first. I’ll tell you when to take it out.</p><div class="want" role="group" aria-label="When do you want bread?">${L.map(d => `<button data-a="want:${d}">${new Date(E.fromYmd(d)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')}</button>`).join('')}</div>`;
}
const wantBread = d => ({ back: d, bakeDate: d, picked: now(), once: null }), noWant = { back: null, bakeDate: null, picked: null, once: null };
function nowCard(p) {
  const { st } = p, x = p.steps[0], n = now(), age = st.feed ? (n - st.feed.t) / H : null, B = (a, t, c = 'go') => `<button class="${c}" data-a="${a}">${t}</button>`;
  if (!st.loc) return null;
  // Only what to do at the next feed. What was done is in the diary
  if (p.paused) return { h: 'Resting in the fridge', body: '<p>Nothing to do until you want bread.</p>', btn: B('dlg:feed', 'I took it out and fed it', 'ghost') };
  if (x.now) {
    const k = x.kind, more = []; let why = '', btn = B('dlg:feed', 'I fed it');
    const mixing = p.steps.find(s => s.kind === 'mix'), at = t => `${long(near(t))} at ${hm(near(t))}`;
    if (k === 'out') { why = 'Then leave it on the counter.' + (p.late ? ' It may be weak for the first bread. If it hasn’t doubled by then, wait a day.' : ''); btn = B('dlg:feed', 'It’s out and fed'); }
    if (k === 'feed') why = x.pre ? 'Then it goes in the fridge.' : x.between ? (more.push('No dough from it today, so a small meal keeps it strong until the next feed.'), '') : st.feed?.guess || age > 60 ? 'Pour off any dark liquid first. Throw it out if you see mould.' : age > 30 ? `The last feed I know of was ${ago(age)} ago.` : p.daily ? '' : 'Wait until it has risen and started to sink.';
    if (k === 'build') why = p.late && !x.quick ? `A little late, so mix the dough around ${hm(near(mixing.t))}.` : `Ready for the dough ${at(mixing.t)}.`;
    if (k === 'after') why = p.steps[1]?.kind === 'fridge' ? `In the fridge when you see small bubbles, around ${hm(near(p.steps[1].t))}.` : '';
    if (k === 'fridge') { why = 'When you see small bubbles.'; btn = B('in', 'It’s in the fridge'); }
    if (k === 'mix') { why = p.short != null ? `You have about ${Math.round(p.short)} g but need ${x.need} g. Add ${topUp(p)} g flour and ${wet(topUp(p))} g water, and mix when it has doubled.` : `${E.activity(st, p.T, n, S).f > 1.25 ? `Use ${x.need} g. It has already risen, so you don’t have to wait.` : `Use ${x.need} g when it has doubled.`}${(y => !y?.seed ? '' : y.now ? ' Then feed what is left right away.' : ` Then leave the rest. Next feed ${day0(y.t)}.`)(planAfter(x.need).steps[0])}`; btn = p.short != null ? B('dlg:feed', 'I fed it') : B('newdough', SLOTS.some(x => live(x) && !BKS[x].logged) ? 'Continue the recipe' : SLOTS.some(x => BKS[x]) ? 'Start a new bread' : 'Start the recipe'); }
    if (p.wake && !p.late && ['feed', 'build'].includes(k)) why = `It was in the fridge for ${Math.round(p.wake.rest)} days, so it gets ${p.wake.n ? 'a few feeds' : p.wake.rest > 14 ? 'four feeds' : 'three feeds'} before the dough. Next dough ${at(mixing.t)}.`;
    const ask = ['out', 'feed', 'build', 'after', 'after2'].includes(k), no = ask && S.notFed >= Math.max(x.due - .5 * H, st.feed ? st.feed.t : 0) && n - S.notFed < 12 * H;
    if (no) why = `<b>Not fed yet, noted at ${hm(S.notFed)}.</b> Tell me when you have, and the plan moves with you.`;
    if (ask && !no) btn += k === 'build' ? B('once', 'Not now', 'ghost') : B('notfed', 'I haven’t fed it', 'ghost');
    return { h: ttl(x), body: grams(x, water(p, x)) + (why ? `<p>${why}</p>` : ''), tips: feedTips(p, x, more), btn: btn + (k === 'mix' ? (p.short != null ? '' : B('dlg:feed', 'I fed it', 'ghost')) : k === 'fridge' ? B('stay:counter', 'Keep it out', 'ghost') : '') };
  }
  const when = `${long(x.t)} at ${hm(near(x.t))}`;
  if (st.loc === 'fridge') return { h: 'Leave it in the fridge', body: `<p>Nothing to do. Take it out <b>${when}</b> to have bread on ${new Date(p.day).toLocaleDateString('en-GB', { weekday: 'long' })}.</p>`, btn: '' };
  const range = x.kind === 'build' && feedRange(p, x);
  // Just fed, or the next thing isn't a feed: nothing to log now. A mistake is put right in the diary
  const fresh = !x.seed || (st.feed && !st.usedSince && age < 4);
  const w = st.usedSince && x.seed ? 'No feed right now' : { mix: E.activity(st, p.T, n, S).f > 1.25 ? 'Leave it on the counter' : 'Let it rise', fridge: 'Let it wake up a little', build: 'Leave it on the counter', feed: 'Leave it on the counter' }[x.kind] || 'Leave it for now';
  return { h: w, body: x.seed ? `<p><b>Next feed ${when}</b></p>${grams(x, water(p, x))}` : x.kind === 'mix' ? '' : `<p>Next: <b>${ttl(x)[0].toLowerCase() + ttl(x).slice(1)}, ${when}</b></p>`, tips: feedTips(p, x, [range ? `${range} <button class="txt" data-a="once">Pick another time</button>` : x.kind === 'build' ? 'Doesn’t the time fit? <button class="txt" data-a="once">Pick another time</button>' : '']), btn: fresh ? '' : B('dlg:feed', 'I fed it', 'ghost') };
}
const EVT = e => e.kind === 'feed' ? (e.kept != null && e.flour != null ? `Fed: kept ${+e.kept} g, added ${+e.flour} g flour, ${+e.water} g water` : e.flour != null && e.water != null ? `Fed: added ${+e.flour} g flour, ${+e.water} g water` : 'Fed, amounts not noted') : e.kind === 'start' ? `Started here${e.g ? ` with ${+e.g} g` : ''}, ${e.loc === 'fridge' ? 'in the fridge' : 'on the counter'}${e.guess ? ', last feed unknown' : ''}` : e.kind === 'in' ? 'Into the fridge' : e.kind === 'out' ? 'Out of the fridge' : `Used ${+e.g} g for dough`;

const bakeSpan = () => {
  const b = breadOf(), D = b && E.dough(b, now());
  return !D ? `After ${restH(0)} to ${restH(1)} hours in the fridge` : D.shaped ? `Between ${span(D.bakeFrom, D.bakeTo)}` : b.cold ? 'It is paused. Finish it first' : `After ${Math.round(D.from)} to ${Math.round(D.to)} hours in the fridge`;
};
// The night page is not counted
const stepNo = (L, i) => `Step ${L.slice(0, i + 1).filter(s => !s.sleep).length} of ${L.filter(s => !s.sleep).length}`;
// A bread is called what is happening to it right now, so there is no name to remember
const stepOf = b => { const L = Recipe.steps(b, b.a, E), i = Math.min(b.i, L.length - 1); return { L, i, s: L[i] }; };
const breadName = b => b.hold ? 'Bread in the fridge' : b.cold ? 'Bread on pause' : (({ s }) => s.sleep ? 'Bread in the fridge' : s.title)(stepOf(b));
const breadLine = b => { if (b.hold) return keptLine(b); if (b.cold) return `In the fridge since ${dayDiff(b.cold.t) ? dname(b.cold.t).toLowerCase() + ' ' : ''}${hm(b.cold.t)}`; const { L, i, s } = stepOf(b); return s.sleep ? keptLine(b) : `${stepNo(L, i)}: ${s.title}`; };
// On the Starter page the recipe you are in the middle of must not look like a bread that waits
// Several at once are told apart by the name of their recipe. Two of the same: by the step they are at
const tabName = (k, on) => { const n = x => BKS[x].mine?.title || 'Standard'; if (on.every(x => !BKS[x].mine?.title)) return breadName(BKS[k]); return on.filter(x => n(x) === n(k)).length > 1 ? `${n(k)}: ${breadName(BKS[k])}` : n(k); };
const breadBox = b => b.mine?.title ? esc(b.mine.title) : b.cold || stepOf(b).s.sleep ? breadName(b) : 'Recipe in progress';
const breadOf = () => SLOTS.map(k => BKS[k]).find(b => b && !b.kept && b.mode === 'night' && !b.done?.lid1 && dayDiff(b.mixAt || b.done?.mix || b.t) === 0), breadTm = () => !!breadOf();
// The next day the dough is mostly fine at any time. Warmer than 5 °C it can't wait all day (`by`), and a cold kitchen may make it ready late (`from`)
const bakeAt = (from, by, t) => { const z = E.at(t, 22), late = from > E.at(t, 9), soon = E.chill() < 1 && by < E.at(t, 18); return from > z ? 'Day after' : late && soon ? `${hm(near(from))} to ${hm(near(by))}` : late ? `From ${hm(near(from))}` : soon ? by < E.at(t, 3) ? 'Evening before' : by < E.at(t, 6) ? 'First thing' : `Before ${hm(near(by))}` : 'Any time'; };
const bakeTime = x => x.eve || x.same ? x.from > E.at(x.t, 22, x.same && !x.eve ? 1 : 0) + 60e3 ? 'Day after' : `From ${hm(near(x.t))}` : bakeAt(x.from, x.by, x.t);
const todayAt = t => { const D = E.dough(breadOf(), now()), z = D.shaped || Math.ceil((Math.max(now(), D.risen || 0) / H + 1) * 2) / 2 * H; return bakeAt(z + D.from * H, z + D.to * H, t); };
