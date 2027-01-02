// The recipe that is chosen and how much of everything it takes, for a bread or a plain list (Other)
// The baker's own recipes for the dough: { title, flour, whole, water, starter, salt }, grams per bread and `flour` with the whole wheat in it. Kept in recipes/ with `dough: 1`,
// next to the ones for the community. settings.rec is the one chosen, none = the standard recipe. What is written there is never changed by a bake
let DOUGHS = [], DBIN = [], recsIn = false;
const setRecs = L => { recsIn = true; RECS = L.filter(r => !r.dough); DOUGHS = L.filter(r => r.dough && !r.del).sort((a, b) => a.t - b.t); DBIN = L.filter(r => r.dough && r.del); };
const RX = () => S.rec && DOUGHS.find(r => r.id === S.rec) || null, eff = () => { const r = RX(); if (r?.other) { const a = otherA(r, S.loaves); return a.starter ? { ...S, loaves: 1, starter: Math.min(6000, a.starter), fl: Math.min(6000, a.starter) / a.pct * 100 - 400, k: a.k } : { ...S, loaves: 1 }; } return r ? { ...S, starter: r.starter, fl: r.flour - 400, k: E.extras(r).k } : S; };
// The other kind of recipe, for pizza and the like (`other: 1`): only a list as it was written, `list` = [{ n, g }] for `makes` of them, and `how` in the baker's own words.
// Starter in the list is planned and logged like for a bread. What the list means as flour, water, starter and salt is only worked out for that, and for a shared photo
const STARTER = /\bstarter\b|\bsurdej|\bsourdough\b|\blevain\b/i, WATER = /^((ice|cold|cool|warm|lukewarm|tap|koldt|varmt|lunkent) ?)?(water|vand)$/i, SALT = /^((sea|fine|table|kosher|hav|fint|groft) ?)?salt$/i, r1 = g => g >= 10 ? Math.round(g) : Math.round(g * 10) / 10;
function sortOut(L) {
  const o = { flour: 0, whole: 0, water: 0, starter: 0, salt: 0, more: [] };
  for (const { n, g = 0 } of L) { const y = E.known(n); if (STARTER.test(n)) o.starter += g; else if (SALT.test(n)) o.salt += g; else if (WATER.test(n)) o.water += g; else if (y?.k === 'flour' && !y.rye && !y.spelt && !y.weak) { o.flour += g; if (y.whole) o.whole += g; } else { if (y?.k === 'flour') o.flour += g; o.more.push({ n, g, ...(y ? { k: y.k } : {}) }); } }
  return o;
}
function otherA(r, n) {
  const list = (r.list || []).map(x => x.g ? { n: x.n, g: r1(x.g * n / (r.makes || 1)) } : { n: x.n }), o = sortOut(list), F = o.flour || o.starter * 5 || 400;
  return { ...o, pct: Math.round((o.starter || F / 5) / F * 1000) / 10, k: E.extras({ ...o, flour: F }).k, list };
}
const plain = L => `<ul class="more-in plain">${L.map(x => `<li><span>${esc(x.n)}</span>${x.g ? `<b>${gr(x.g)} g</b>` : ''}</li>`).join('')}</ul>`, makes = n => `Makes ${n}`;
const putDough = r => { setRecs([...RECS, ...DOUGHS, ...DBIN].filter(x => x.id !== r.id).concat(r)); store.set('recipes/' + r.id, bare(r)); render(); };
const stdLoaf = () => S.starter || E.amounts({ ...conf(null), loaves: 1 }).starter, perLoaf = () => { const r = RX(); return (r?.other ? otherA(r, S.loaves).starter : r?.starter) || stdLoaf(); };
const suggest = own => { const d = E.amounts({ ...conf(null), loaves: 1, starter: null }).starter; return own && own !== d ? `<br><span class="soft small"><button class="txt" style="min-height:0;padding:0" data-a="unstarter">Suggested: ${d} g</button></span>` : ''; };
const seg = (k, o, v) => `<div class="seg" role="group">${o.map(([x, t]) => `<button id="s-${k}-${x}" data-a="set:${k}:${x}" aria-pressed="${x === v}">${t}</button>`).join('')}</div>`;
const stepper = (k, t) => `<div class="step"><button id="m-${k}" data-a="dec:${k}" aria-label="Lower">−</button><b>${t}</b><button id="p-${k}" data-a="inc:${k}" aria-label="Higher">+</button></div>`;

// ---------- recipe side
const conf = (x = RX(), r = x?.other ? null : x) => ({ wet: S.wet || 0, fl: S.fl || 0, ww: S.ww || 0, protein: S.protein, loaves: S.loaves, kitchenT: E.kitchen(S, now()), flour: S.flour, starter: r ? r.starter : S.starter, ...(r ? { mine: r } : {}), type: S.type, eve: E.isEve(S), aim: spot() === 'warm' ? 24 : E.kitchen(S, now()) }), spot = () => E.isEve(S) ? 'counter' : S.spot;
// Everything else in the dough: `a.more` = [{ n, g, k }], g for all the breads
const low = n => /^.[^A-ZÆØÅ]*$/.test(n) ? n[0].toLowerCase() + n.slice(1) : n, gr = g => String(Math.round(g * 10) / 10), moreText = L => (L || []).map(x => `${x.g ? `${gr(x.g)}\u00a0g ` : ''}${esc(low(x.n))}`).join(', '), sumMore = L => (L || []).filter(x => x.k === 'flour').reduce((n, x) => n + x.g, 0);
const howOf = r => (r.how || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
const moreRows = L => L?.length ? `<ul class="more-in">${L.map(x => `<li><span>${esc(x.n)}</span><b>${gr(x.g)} g</b></li>`).join('')}</ul>` : '';
const table = a => `<div class="grams">${[[a.flour - (a.whole || 0) - sumMore(a.more), 'flour'], ...(a.whole ? [[a.whole, 'whole wheat']] : []), [a.water, 'water'], [a.starter, 'starter'], [a.salt, 'salt']].map(([v, k]) => `<div><b>${gr(v)} g</b><span>${k}</span></div>`).join('')}</div>${moreRows(a.more)}`;
// What an answer means for the next dough, as time
const bend = r => Math.max(-20, Math.min(20, (S.adj || 0) + r[2]));
const nextRise = r => { if (!r[2]) return r[3]; return bend(r) === (S.adj || 0) ? 'The next bread gets the same time, it can’t go further' : `The next bread rises ${Recipe.span(E.shift(BK.dough, BK.a.pct, 10, BK.a.k))} ${r[2] > 0 ? 'longer' : 'shorter'}`; };
// Claude reads what was written about the last bread and answers in notes/<bake>. The answer belongs to the bake after it
const lastBread = () => BREADS.find(b => !b.other); // a pizza says nothing about how the next bread should rise
const memo = () => { const b = lastBread(), n = b && NOTES.find(n => n.id === b.id); return n?.text ? n : null; };
const noteBtn = () => { const n = memo(); return n ? `<button class="note" data-a="note"${S.read === n.id ? '' : ' data-new'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 10h10M7 14h6"/></svg>Note</button>` : ''; };
function openNote() {
  const n = memo(); if (!n) return; draft = null;
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>For your next bread</h2><div class="letter">${esc(n.text).split(/\n+/).map(p => `<p>${p}</p>`).join('')}</div>${lastBread().say ? `<p class="soft small">You wrote: ${esc(lastBread().say)}</p>` : ''}<div class="btns"><button type="button" class="go" data-a="close">Got it</button></div></form>`;
  if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true }); if (S.read !== n.id) saveS({ read: n.id });
}
// Each recipe keeps its own number of breads, so six pizzas don't become six loaves
const breadsFor = (n, id = S.rec) => ({ loaves: n, many: { ...S.many, [id || 'std']: n } }), recTo = id => ({ ...breadsFor(S.loaves), rec: id, loaves: S.many?.[id || 'std'] || DOUGHS.find(r => r.id === id)?.makes || (S.loaves > 2 ? 1 : S.loaves) });
