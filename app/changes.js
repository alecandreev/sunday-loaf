// A bake that changes on the way: odd turns, temperature, amounts used, next time, start and end
const D0 = () => Math.max(BK.mixAt || 0, ...Object.values(BK.done || {}), ...(BK.colds || []).map(c => c.end));
// The bake didn't follow the recipe: change the steps and times that are left
function oddly(k, v, L) {
  const s = L[BK.i], X = BK.extra || [], n = now(), id = 'x' + (1 + Math.max(0, ...X.map(x => +x.id.slice(1)))), at = s.added ? X.find(x => x.id === s.of).at : s.id === 'fold' ? 'rest3' : s.id;
  // An extra fold told at the fold itself comes before its rest, which then starts over
  const back = s.id === 'fold' ? 1 : 0, dn = { ...BK.done }; if (back) delete dn.rest3;
  const add = (kind, o = {}) => ({ extra: [...X, { id, kind, at }], done: dn, i: BK.i - back, ...o }), T = b => E.dough({ ...BK, ...b }, n), tm = (m, k = id) => IPHONE ? {} : { timers: { ...BK.timers, [k]: n + m * 60e3 } }, go = IPHONE ? '. Now start its timer' : '';
  const later = b => { const D = T(b); return !(BK.done || {}).bulk && D.risen > n ? ` Risen around ${when(D.risen)}.` : ''; };
  opened.delete('odd');
  if (k === 'save') return saveLoaf(L);
  if (k === 'wait') change(add('wait', tm(60)), 'Added a wait' + go);
  if (k === 'relax') change(add('relax', tm(20)), 'Added a rest' + go);
  if (k === 'soft') change(add('fold', tm(30, id + 'r')), 'Added an extra fold' + go);
  if (k === 'more') change(add('fold', { done: { ...BK.done, [s.id]: n }, i: BK.i + 1, ...tm(30, id + 'r') }), 'Added another fold' + go);
  if (k === 'folded') { const { rest3: _, ...tm } = BK.timers || {}, o = add('fold', { done: { ...dn, [id]: n, [id + 'r']: n }, i: BK.i + 2 - back, timers: tm }), D = T(o); change(o, 'Extra fold counted.' + (BK.done.round && !BK.done.fold && D.foldAt > n && !D.noFold ? ` Next fold around ${when(D.foldAt)}.` : '')); }
  if (k === 'unextra') { const { [s.id]: _, [s.of + 'r']: _r, ...tm } = BK.timers || {}, first = L.findIndex(x => x.of === s.of); delete dn[s.of]; delete dn[s.of + 'r']; change({ extra: X.filter(x => x.id !== s.of), timers: tm, done: dn, i: first }, 'Step removed'); }
  if (k === 'slow') { const D = T({}), add = Math.max(0, n - (D.risen || n)) / H + 1.5, o = { slow: Math.round(((BK.slow || 0) + add) * 4) / 4, over: false }, tm = { ...BK.timers }, D2 = T(o); if (tm.bulk && !isPhone(BK, 'bulk')) tm.bulk = lookAt(D2) || n + LOOK * 60e3; change({ ...o, timers: tm }, `Likely ready around ${when(D2.risen)} instead`); }
  if (k === 'over') change({ over: true, done: { ...BK.done, bulk: n }, i: BK.i + 1 }, 'Noted. The rest is shorter now.');
  if (k === 'tin') change({ tin: true }, 'Changed to a loaf tin');
  if (k === 'untin') change({ tin: false }, 'Back to the pot');
  if (k === 'mode') change({ mode: v, timers: {} }, BK.eve ? (v === 'night' ? 'It goes in the fridge first' : 'Changed to baking without the fridge') : v === 'night' ? 'Changed to baking tomorrow' : 'Changed to baking today');
  if (k === 'cold') change({ cold: { t: n }, timers: {} }, 'Paused in the fridge');
  if (k === 'warm' && BK.cold) { const o = { cold: null, colds: [...(BK.colds || []), { t: BK.cold.t, end: n }] }; change(o, 'Times moved.' + later(o)); }
}
// A thermometer reading: the goal and the times that are left follow it
function reading(v, t) {
  const T = Math.round(parseFloat(String(v).replace(',', '.')) * 2) / 2, d = BK.done || {}, m0 = BK.mixAt || d.mix;
  if (!(T >= 5 && T <= 40)) return 'Write a temperature between 5 and 40.';
  if (m0 && t < m0 - 60e3) return `The dough was mixed at ${when0(m0)}. Pick a time after that.`;
  const dough0 = BK.dough0 ?? (BK.spot === 'warm' ? 24 : BK.dough), temps = [...(BK.temps || []).filter(r => Math.abs(r.t - t) > 10 * 60e3), { t, T }].sort((a, b) => a.t - b.t), last = temps[temps.length - 1];
  const o = { temps, dough0, room: E.kitchen(S, now()), dough: last.T }, done = { ...d }, tm = { ...BK.timers };
  // Measured after the rise was ticked off: it is still rising, so that step and the ones after it are open again
  const L = Recipe.steps(BK, BK.a, E), from = L.findIndex(s => s.id === 'bulk'), reopened = d.bulk && t > d.bulk;
  if (reopened) { for (const s of L.slice(from)) { delete done[s.id]; delete tm[s.id]; } o.over = false; }
  const D = E.dough({ ...BK, ...o, done }, now());
  if (tm.rest3 && !(isPhone(BK, 'rest3') && !done.fold)) { if (!done.fold && !D.noFold && D.foldAt > now()) tm.rest3 = Math.round(D.foldAt); else delete tm.rest3; }
  // The timer for the sample moves along. When the dough turns out to be further than thought it rings within half an hour, never not at all
  if (tm.bulk > now() && !isPhone(BK, 'bulk')) tm.bulk = lookAt(D) || Math.min(tm.bulk, now() + LOOK * 60e3);
  closeDlg(); change({ ...o, done, timers: tm }, `${deg(T)} saved.${reopened ? ' “Let it rise” is open again.' : ''}`);
}
// The log entry for this dough follows the amount set in the recipe
function relog() { const e = BK.usedId && EV.find(x => x.id === BK.usedId); if (!e || e.g === BK.a.starter) return; const v = { kind: 'used', g: BK.a.starter, t: e.t }; EV = EV.map(x => x.id === e.id ? { id: e.id, ...v } : x); store.set('events/' + e.id, v); render(); }
// What really went in, told while the dough is in the bowl. bake.a is always what was used; bake.recipe is what the recipe said, with the water setting of
// that day. The next recipe starts from it (settings.wet and settings.fl, grams per bread), unless settings.iter is 'fresh'
const fresh = () => S.iter === 'fresh', FRESH = { wet: 0, fl: 0, starter: null }, breads = () => parts(BK);
function used(k, g) {
  const o = BK.recipe || { water: BK.a.water, flour: BK.a.flour, wet: S.wet || 0 }, a = { ...BK.a, [k]: g }, n = breads(); a.flour = Math.max(a.flour, (a.whole || 0) + sumMore(a.more)); a.pct = Math.round(a.starter / a.flour * 1000) / 10;
  saveB({ a, recipe: a.water === o.water && a.flour === o.flour ? null : o });
  if (!BK.mine && !fresh()) { const fl = a.flour / n - 400; saveS({ fl, wet: a.water / n - E.amounts({ ...conf(null), ww: BK.ww || 0, loaves: 1, starter: a.starter / n, fl, wet: 0 }).water }); }
}
function usedBox() {
  const o = BK.recipe, off = k => { const d = o ? BK.a[k] - o[k] : 0; return d ? `<br><span class="soft small">${Math.abs(d)} g ${d > 0 ? 'more' : 'less'}</span>` : ''; };
  const row = (k, t, x) => `<div class="set"><div><b>${t}</b>${off(x)}</div>${stepper(k, `${BK.a[x]} g`)}</div>`;
  return `<section class="part"><div class="in"><div class="adj"><div><h3>Adjustments</h3><p class="soft small">Dough too stiff or too wet? Set what you ended up using.</p></div>${row('uw', 'Water', 'water') + row('uf', BK.a.whole || sumMore(BK.a.more) ? 'Flour, all kinds' : 'Flour', 'flour')}</div></div></section>`;
}
// The next recipe, per bread, in plain grams. Kept as settings.fl and settings.wet, so it goes the same way as what was used
// The recipe this bread was made from, as it is saved now: null = the standard one, undefined = one of the baker's own that is no longer there.
// The last step is only about that one, never about the recipe chosen for the next bread. Breads begun before `rid` was kept are found by their name
const NEXT = { flour: [200, 800], water: [100, 700] }, nextA = (r = RX()) => E.amounts({ ...conf(r), loaves: 1 });
const madeOf = () => { if (!BK.mine) return null; const L = BK.rid ? DOUGHS.filter(r => r.id === BK.rid) : DOUGHS.filter(r => r.title === BK.mine.title); return L.length === 1 ? L[0] : undefined; };
function setNext(k, g, r) { if (r) { const m = sumMore(r.more), F = k === 'flour' ? Math.max(g, m) : g; return putDough({ ...r, [k]: F, ...(k === 'flour' ? { whole: Math.min(F - m, r.whole || 0) } : {}) }); } const n = nextA(null), F = k === 'flour' ? g : n.flour, W = k === 'water' ? g : n.water, fl = F - 400; saveS({ fl, wet: W - E.amounts({ ...conf(null), loaves: 1, fl, wet: 0 }).water }); }
function typedNext(el) {
  const k = el.id.slice(3), [lo, hi] = NEXT[k], g = Math.round(parseFloat(el.value.replace(',', '.'))), rec = madeOf(); if (rec === undefined) return; const was = nextA(rec)[k];
  if (g === was) return void (el.value = was);
  if (!(g >= lo && g <= hi)) { el.value = was; if (!isNaN(g)) toast(`${k === 'flour' ? 'Flour' : 'Water'} can be ${lo} to ${hi} g per bread`); return; }
  setNext(k, g, rec);
}
function nextBox() {
  const r = madeOf(); if (r === undefined) return ''; if (BK.other) return r ? `<section class="part"><div class="in"><div class="set"><div><b>Want to change anything next time?</b></div><button data-a="mkedit:${esc(r.id)}">Edit recipe</button></div></div></section>` : ''; const n = nextA(r), m = breads(), F = Math.round(BK.a.flour / m), W = Math.round(BK.a.water / m), two = m > 1 || S.loaves > 1, f = (k, t) => `<label>${t}${two ? ' per bread' : ''} (g)<input id="nx-${k}" type="number" inputmode="numeric" min="${NEXT[k][0]}" max="${NEXT[k][1]}" value="${n[k]}"></label>`;
  return `<section class="part"><div class="in"><div class="adj"><div><h3>Want to change anything next time?</h3><p class="soft small">Type it here, and it’s saved in your ${r ? esc(r.title) : 'standard'} recipe.${F === n.flour && W === n.water ? '' : ` This bread had ${F} g flour and ${W} g water${two ? ' per bread' : ''}.`}</p></div><div class="two">${f('flour', 'Flour')}${f('water', 'Water')}</div></div></div></section>`;
}
document.addEventListener('change', e => { if (e.target.id?.startsWith('nx-')) typedNext(e.target); });
document.addEventListener('change', e => {
  const el = e.target; if (el.id !== 'protein') return; const was = S.protein || null, p = el.value === '' ? null : Math.round(parseFloat(el.value.replace(',', '.')) * 10) / 10;
  if (p === was) return; if (p != null && !(p >= 7 && p <= 17)) { el.value = was || ''; return toast('Protein is usually 7 to 17%'); }
  const w = nextA().water; saveS({ protein: p }); const g = nextA().water; toast(RX() ? 'Saved. Your own recipe keeps its water' : g === w ? 'Saved' : `Saved. Water is now ${g} g per bread`, () => saveS({ protein: was }));
});
// On iPhone a tap on a button doesn't leave the field by itself, and then the number would not be kept
document.addEventListener('click', e => { const f = document.activeElement; if (/^(nx-|protein$)/.test(f?.id || '') && e.target !== f) f.blur(); }, true);
function resize(loaves, per) { if (BK.other) { saveB({ loaves, touched: true, a: otherA(BK.mine, loaves) }); if (BK.logged && BK.a.starter) relog(); return; } saveB({ loaves, touched: true, a: E.amounts({ ...conf(BK.mine || null), ww: BK.ww || 0, ...(BK.dough0 != null ? { aim: BK.dough0 } : {}), ...(fresh() ? BK.set : {}), loaves, starter: per }), recipe: null }); if (!BK.mine && per !== stdLoaf() && !fresh()) saveS({ starter: per }); if (BK.logged) relog(); }
const endBK = () => { const k = slot; BKS[k] = null; picked = false; sel(); store.set('state/' + k, { on: false }); };
function begin() { const f = freeSlot(), r = RX(); if (!f) return toast('Bake or end another bread first'); if (S.rec && !r && !recsIn) return toast('One moment, your recipe is loading'); pick(f); if (r?.other) { const c = conf(), T = c.kitchenT; return saveB({ on: true, other: 1, nt: 1, jr: 1, sp: 1, t: now(), i: 0, done: {}, timers: {}, loaves: S.loaves, spot: 'counter', eve: false, mode: 'same', adj: 0, dough: T, dough0: T, room: T, temps: [], a: otherA(r, S.loaves), rid: r.id, mine: { title: r.title, makes: r.makes, list: r.list, ...(r.how ? { how: r.how } : {}) }, res: null, logged: false, touched: false, extra: [], colds: [], cold: null, tin: false, over: false }); } const c = conf(), was = prior(), w = was && was.g / c.loaves; if (w >= (c.eve ? 20 : 40) && w <= 160) c.starter = w; saveB({ on: true, nt: 1, jr: 1, sp: 1, t: now(), i: 0, done: {}, timers: {}, loaves: S.loaves, spot: spot(), eve: c.eve, mode: S.mode || 'night', adj: S.adj || 0, dough: spot() === 'warm' ? 24 : c.kitchenT, dough0: spot() === 'warm' ? 24 : c.kitchenT, room: c.kitchenT, temps: [], a: E.amounts(c), ...(r ? { rid: r.id, mine: { title: r.title, flour: r.flour, whole: r.whole || 0, water: r.water, starter: r.starter, salt: r.salt, ...(r.more ? { more: r.more } : {}) } } : S.ww ? { ww: S.ww } : {}), res: null, logged: false, touched: false, extra: [], colds: [], cold: null, tin: false, over: false }); if (!r && fresh()) { saveB({ set: { wet: S.wet || 0, fl: S.fl || 0 } }); saveS(FRESH); } }
document.addEventListener('change', e => { if (e.target.id === 'bake' && e.target.value) { const v = e.target.value; e.target.blur(); if (v >= E.ymd(now())) saveS(E.bakeDays(S).length === 7 && E.derive(EV, now()).loc === 'fridge' ? wantBread(v) : { bakeDate: v, picked: now() }); render(); } });
document.addEventListener('focusout', e => { if (e.target.id === 'bake') setTimeout(render, 0); });
$('tab-starter').onclick = () => go('starter'); $('tab-recipe').onclick = () => go('recipe'); $('tab-community').onclick = () => go('community');
const fromHash = () => { if (/^#(starter|recipe|community)$/.test(location.hash)) tab = location.hash.slice(1); };
addEventListener('hashchange', () => { fromHash(); render(); });
setInterval(() => { document.querySelectorAll('[data-end]').forEach(x => x.textContent = left(+x.dataset.end)); checkTimers(); }, 1000);
setInterval(() => { if (!$('dlg').open) render(); }, 60e3);
document.addEventListener('visibilitychange', () => { if (document.hidden) return settle(); if (!$('dlg').open) render(); checkTimers(); if (ready) sound(); awake(); });
addEventListener('pagehide', settle);
