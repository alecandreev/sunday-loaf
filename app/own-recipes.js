// The list of recipes, and the form for making your own: Bread or Other
// Which recipe the next bread is made from
const inRec = a => `${a.flour}\u00a0g flour, ${a.water}\u00a0g water, ${a.starter}\u00a0g starter${a.more?.length ? `, ${moreText(a.more)}` : ''}`;
function chooser(rx) {
  const row = (id, t, a) => `<button data-a="mkpick:${esc(id)}" aria-pressed="${id === (rx?.id || 'std')}"><span class="nm"><b>${esc(t)}</b>${id === (rx?.id || 'std') ? '<span class="on">Chosen</span>' : ''}</span><span class="soft small">${a.other ? `${a.makes > 1 ? makes(a.makes) + ': ' : ''}${moreText(a.list)}` : inRec(a)}</span></button>`, L = DBIN.filter(r => now() - r.del < KEEP);
  return `<section><div class="in"><h2>Your recipes</h2><div class="pick">${row('std', 'Standard recipe', E.amounts({ ...conf(null), loaves: 1 }))}${DOUGHS.map(r => row(r.id, r.title, r)).join('')}</div><div class="row acts"><button data-a="mknew">Make your own</button></div>${L.length ? `<details class="bin" data-k="mkbin" ${opened.has('mkbin') ? 'open' : ''}><summary>Deleted recipes (${L.length})</summary><p class="soft small">You can put a recipe back for 30 days.</p>${L.map(r => `<div class="set"><div>${esc(r.title)}</div><button data-a="mkback:${esc(r.id)}">Put back</button></div>`).join('')}</details>` : ''}</div></section>`;
}
// A new one starts from the standard recipe. After that anything can go in: `more` = [{ n, g, k }], grams per bread, k only when the name isn't known (engine.js, KNOWN)
const MINE = { white: ['White flour', 0, 800], whole: ['Whole wheat', 0, 800], water: ['Water', 0, 700], starter: ['Starter', 20, 200], salt: ['Salt', 0, 40] };
const KIND_OF = [['bits', 'Fruit, nuts or seeds'], ['spice', 'Spice or powder'], ['flour', 'Flour'], ['liquid', 'Something wet'], ['sweet', 'Something sweet'], ['fat', 'Butter or oil']], IDEAS = ['Rye flour', 'Spelt flour', 'Raisins', 'Walnuts', 'Beer', 'Milk', 'Honey', 'Butter', 'Olive oil', 'Pumpkin seeds', 'Oats', 'Cinnamon', 'Cardamom', 'Cloves', 'Orange peel', 'Olives', 'Cheese'];
const addRow = (x = {}, i = 0) => `<div class="mix" data-row><div class="mixl"><input name="n${i}" type="text" maxlength="40" list="ideas" placeholder="For example raisins" aria-label="Ingredient" value="${esc(x.n)}"><input name="g${i}" type="number" inputmode="decimal" min="0" max="800" step="any" placeholder="g" aria-label="Grams for one bread" value="${x.g ?? ''}"><button type="button" data-a="mkless" aria-label="Remove">×</button></div><select name="k${i}" aria-label="What kind of ingredient is it?" hidden>${KIND_OF.map(([k, t]) => `<option value="${k}"${(x.k || 'bits') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
// Two kinds: a bread, with help on flour and water, or just a list (`other`). Changing between them takes what is written along
const KINDS = { bread: ['Bread', 'With help on flour and water, and all the steps.'], other: ['Other', 'For pizza, buns and more. Just a list.'] };
const row2 = (x = {}, i = 0) => `<div class="mix" data-row><div class="mixl"><input name="n${i}" type="text" maxlength="40" list="ideas2" placeholder="${['Flour', 'Water', 'Starter', 'Salt'][i] || 'Ingredient'}" aria-label="Ingredient" value="${esc(x.n)}"><input name="g${i}" type="number" inputmode="decimal" min="0" max="20000" step="any" placeholder="g" aria-label="Grams" value="${x.g || ''}"><button type="button" data-a="mkless" aria-label="Remove">×</button></div></div>`;
function breadForm(n, note) {
  const v = { white: n.flour - (n.whole || 0) - sumMore(n.more), whole: n.whole || 0, water: n.water, starter: n.starter, salt: n.salt }, adj = (k, t, sub) => `<div class="set"><div><b>${t}</b><br><span class="soft small">${sub}</span></div><div class="step"><button type="button" data-a="mkdn:${k}" aria-label="Lower">−</button><b id="mk-${k}"></b><button type="button" data-a="mkup:${k}" aria-label="Higher">+</button></div></div>`; draft.n = (n.more || []).length;
  return `<h3>Flour for one bread</h3><div class="rows">${adj('flour', 'Total flour', 'The rest follows in the same ratio')}${adj('whole', 'Whole wheat', 'Up to 30% is best')}</div>
  <h3>Ingredients in grams</h3>${note ? '<p class="soft small">These are from the standard recipe. Change what you like.</p>' : ''}
  <div class="four">${Object.entries(MINE).map(([k, [t, lo, hi]]) => `<label>${t}<input name="${k}" type="number" inputmode="numeric" min="${lo}" max="${hi}" step="1" value="${v[k]}"></label>`).join('')}</div>
  <h3>Anything else in it?</h3><div class="mixes" id="mixes">${(n.more || []).map(addRow).join('')}</div><button type="button" data-a="mkmore">Add an ingredient</button><datalist id="ideas">${IDEAS.map(x => `<option value="${x}">`).join('')}</datalist>
  <div id="wwhint" class="soft small"></div>`;
}
function otherForm(o) {
  const L = o.list?.length ? o.list : [{}, {}, {}, {}]; draft.n = L.length;
  return `<div class="set"><label for="mk-makes">How many does it make?<span class="soft small" style="font-weight:400">You can make more or fewer later</span></label><input id="mk-makes" name="makes" type="number" inputmode="numeric" min="1" max="60" step="1" value="${o.makes || 1}" style="width:84px"></div>
  <h3>Ingredients</h3><p class="soft small">Grams for all of it. Leave the grams empty if you don’t weigh it.</p><div class="mixes" id="mixes">${L.map(row2).join('')}</div><button type="button" data-a="mkmore">Add an ingredient</button><datalist id="ideas2">${['Flour', 'Water', 'Starter', 'Salt', 'Yeast', 'Whole wheat flour', ...IDEAS].map(x => `<option value="${x}">`).join('')}</datalist>
  <label>How do you make it?<textarea name="how" rows="4" maxlength="4000" placeholder="If you want. One step on each line">${esc(o.how)}</textarea></label>`;
}
function openMine(r) {
  const k = r?.other ? 'other' : 'bread'; draft = { kind: 'mine', id: r?.id, of: k };
  const std = { ...E.amounts({ ...conf(null), loaves: 1 }), more: [] }; draft.bread = k === 'bread' && r || std; draft.other = k === 'other' ? r : {};
  show(`<form method="dialog" novalidate><h2 id="dlgt" tabindex="-1" autofocus>${r ? 'Edit your recipe' : 'Make your own recipe'}</h2><div class="kinds"><div class="seg duo" role="group" aria-label="What kind of recipe is it?">${Object.entries(KINDS).map(([x, [t]]) => `<button type="button" data-a="mkkind:${x}" aria-pressed="${x === k}">${t}</button>`).join('')}</div><p class="soft small" id="mkwhat">${KINDS[k][1]}</p></div>
  <label>What is it called?<input name="title" type="text" maxlength="60" value="${esc(r?.title)}"></label>
  <div id="mkbody" class="mkbody">${k === 'bread' ? breadForm(draft.bread, !r) : otherForm(r)}</div><p id="err" class="small" style="color:var(--red)" role="alert"></p>
  <div class="btns"><button class="go" type="submit" value="ok">Save recipe</button>${r ? '<button type="button" class="bad" data-a="mkdel">Delete</button>' : ''}<button type="button" data-a="close">Cancel</button></div></form>`); mineHint(); draft.std = r ? '' : formNow();
}
const formNow = () => JSON.stringify([...new FormData($('dlg').querySelector('form'))].filter(([k]) => k !== 'title')), rows2 = () => mineRows().filter(x => x.n || x.g > 0).map(({ n, g }) => g > 0 ? { n, g } : { n });
function mineKind(k) {
  if (k === draft.of) return; const f = Object.fromEntries(new FormData($('dlg').querySelector('form')));
  if (k === 'other') {
    const now1 = formNow(), m = mineOf(f, mineRows()); draft.bread = m;
    // Nothing changed in the standard numbers: then the list starts empty. Nothing changed since the list was left: then it is as it was
    if (now1 !== draft.std) { const c = draft.other.makes || 1, w = m.flour - m.whole - sumMore(m.more); draft.other = { ...draft.other, makes: c, list: [['Flour', w], ['Whole wheat flour', m.whole], ['Water', m.water], ['Starter', m.starter], ['Salt', m.salt], ...m.more.map(x => [x.n, x.g])].filter(x => x[1] > 0).map(([n, g]) => ({ n, g: r1(g * c) })) }; }
  } else {
    const c = Math.max(1, Math.round(+f.makes) || 1), L = rows2(), o = sortOut(L.map(x => ({ n: x.n, g: (x.g || 0) / c }))); draft.other = { makes: c, how: f.how, list: L };
    if (o.flour) { const i = k => Math.round(o[k]), more = o.more.filter(x => x.g).map(x => ({ ...x, g: Math.round(x.g * 10) / 10 })); draft.bread = { flour: Math.round(o.flour - sumMore(o.more)) + sumMore(more), whole: i('whole'), water: i('water'), starter: i('starter'), salt: i('salt'), more }; }
  }
  draft.of = k; draft.b = null; $('mkbody').innerHTML = k === 'bread' ? breadForm(draft.bread, false) : otherForm(draft.other); $('mkwhat').textContent = KINDS[k][1]; $('err').textContent = '';
  for (const b of $('dlg').querySelectorAll('[data-a^=mkkind]')) b.setAttribute('aria-pressed', b.dataset.a === 'mkkind:' + k); mineHint(); if (k === 'bread') draft.std = formNow();
}
const mineRows = () => [...$('dlg').querySelectorAll('[data-row]')].map(el => { const [n, g] = el.querySelectorAll('input'), k = el.querySelector('select'); return { el, n: n.value.trim(), g: Math.round(parseFloat(g.value.replace(',', '.')) * 10) / 10, k: k?.value, sel: k, on: n }; });
// The recipe as it stands in the form: `flour` is all the flour, also what was added below
function mineOf(f, rows) { const more = rows.filter(x => x.n && x.g > 0).map(({ n, g, k }) => { const y = E.known(n); return y ? { n, g, k: y.k } : { n, g, k }; }), num = k => Math.round(+f[k]) || 0; return { flour: num('white') + num('whole') + sumMore(more), whole: num('whole'), water: num('water'), starter: num('starter'), salt: num('salt'), more }; }
function mineHint() {
  if (draft?.of === 'other') return;
  const f = Object.fromEntries(new FormData($('dlg').querySelector('form'))), rows = mineRows(); for (const x of rows) x.sel.hidden = !x.n || !!E.known(x.n) || document.activeElement === x.on;
  const m = mineOf(f, rows), X = E.extras(m), p = m.flour ? Math.round(X.whole / m.flour * 100) : 0, L = []; $('mk-flour').textContent = m.flour + ' g'; $('mk-whole').textContent = (m.flour ? Math.round(m.whole / m.flour * 100) : 0) + '%';
  if (!(m.flour >= 200 && m.flour <= 800)) return void ($('wwhint').innerHTML = '');
  const w = E.waterFor(conf(null), m), T = spot() === 'warm' ? 24 : E.kitchen(S, now()), pct = m.starter / m.flour * 100, h = E.bulkHours(T, pct, X.k), h0 = E.bulkHours(T, pct);
  L.push(`${m.flour} g flour in total${p ? `, ${p}% whole grain` : ''}.${p > 30 ? ' Expect a denser bread.' : ''}`);
  L.push(`Rises for about ${h} hours${h - h0 >= .5 ? `, ${Recipe.span(h - h0)} longer because of what you added` : h0 - h >= .5 ? `, ${Recipe.span(h0 - h)} shorter because of the flour` : ''}.`);
  if (X.p.bits > 30) L.push('That is a lot to hold for one dough. Up to 30% of the flour is best.');
  if (X.p.rye >= 35) L.push('With this much rye the dough stays sticky. A loaf tin is easiest.');
  $('wwhint').innerHTML = L.map(x => `<p>${x}</p>`).join('') + (Math.abs(w - m.water) >= 20 && w <= 700 ? `<p>About ${w} g water suits this. <button type="button" class="txt" style="min-height:0;padding:0" data-a="mkwater:${w}">Use ${w} g</button></p>` : '');
}
document.addEventListener('input', () => { if (draft?.kind === 'mine') { draft.b = null; mineHint(); } }); document.addEventListener('focusout', () => setTimeout(() => { if (draft?.kind === 'mine' && $('mixes')) mineHint(); }, 0));
function sendMine(f) {
  const no = t => { $('err').textContent = t; }, title = f.title.trim(), rows = mineRows(); if (!title) return no('Give it a name.'); if (draft.of === 'other') return sendOther(f, title, no);
  for (const [k, [t, lo, hi]] of Object.entries(MINE)) { const v = Math.round(+f[k]); if (f[k] === '' && k !== 'whole' && k !== 'white' && k !== 'water' || !(v >= lo && v <= hi)) return no(`${t} can be ${lo} to ${hi} g.`); }
  for (const x of rows) { if (x.n && !(x.g > 0 && x.g <= 800)) return no(`Write how many grams of ${x.n}.`); if (!x.n && x.g > 0) return no('Write what the ingredient is.'); }
  const m = mineOf(f, rows), X = E.extras(m); if (m.flour < 200 || m.flour > 800) return no('The flour can be 200 to 800 g in total.');
  if (m.water + X.wet < m.flour * .4) return no('That is too dry to become a dough. Add more water, or something else wet.');
  if (!m.more.length) delete m.more; keepMine({ title, ...m });
}
function sendOther(f, title, no) {
  const c = Math.round(+f.makes), L = rows2(); if (!(c >= 1 && c <= 60)) return no('It can make 1 to 60.');
  if (mineRows().some(x => !x.n && x.g > 0)) return no('Write what the ingredient is.'); if (!L.length) return no('Write at least one ingredient.'); const big = L.find(x => x.g > 20000); if (big) return no(`${big.n} can be up to 20000 g.`);
  const how = f.how.trim(); keepMine({ title, other: 1, makes: c, list: L, ...(how ? { how } : {}) });
}
function keepMine(x) {
  const old = draft.id && DOUGHS.find(r => r.id === draft.id), r = { id: old?.id || rid(), t: old?.t || now(), dough: 1, ...x }, was = S.rec || null, num = { loaves: S.loaves, many: S.many || null };
  // A list starts with as many as it makes, and so does one that now makes another number. Back to a bread: no more than a bread can be
  const set = r.other ? !old?.other || old.makes !== r.makes ? r.makes : 0 : old?.other && (S.many?.[r.id] || S.loaves) > MOST ? 1 : 0;
  closeDlg(); putDough(r); if (was !== r.id) saveS(recTo(r.id)); if (set) saveS(breadsFor(set, r.id));
  toast(old ? 'Changed' : 'Your recipe is saved', () => { if (old) { putDough(old); return saveS(num); } saveS(recTo(was)); putDough({ ...r, del: now() }); });
}
// More or less flour with everything else in the same ratio. `draft.b` is where the ratio came from, so going up and down again ends at the same numbers
function mineStep(k, up) {
  const el = n => $('dlg').querySelector(`[name=${n}]`), rows = mineRows(), f = Object.fromEntries(new FormData($('dlg').querySelector('form'))), m = mineOf(f, rows), r5 = x => Math.round(x / 5) * 5, lim = (n, v) => Math.max(MINE[n][1], Math.min(MINE[n][2], v)); if (!m.flour) return;
  if (k === 'flour') {
    const b = draft.b ||= { ...m, g: rows.map(x => x.g) }, n = m.flour / 25, F0 = 25 * (up ? Math.floor(n) + 1 : Math.ceil(n) - 1), F = Math.max(200, Math.min(800, up ? b.flour > m.flour && b.flour < F0 ? b.flour : F0 : b.flour < m.flour && b.flour > F0 ? b.flour : F0)), q = F / b.flour, same = F === b.flour, g5 = x => same ? x : r5(x * q);
    rows.forEach((x, i) => { if (b.g[i] > 0) x.el.querySelectorAll('input')[1].value = same ? b.g[i] : (g => g >= 10 ? Math.round(g) : Math.round(g * 10) / 10)(b.g[i] * q); });
    const more = sumMore(mineOf(f, mineRows()).more), whole = Math.min(Math.max(0, F - more), g5(b.whole)); el('whole').value = whole; el('white').value = Math.max(0, F - more - whole); el('water').value = lim('water', g5(b.water)); el('starter').value = lim('starter', g5(b.starter)); el('salt').value = lim('salt', same ? b.salt : Math.round(b.salt * q));
  } else {
    const more = sumMore(m.more), p = m.whole / m.flour * 20, P = Math.max(0, Math.min(100, 5 * (up ? Math.floor(p + .001) + 1 : Math.ceil(p - .001) - 1))), whole = Math.min(m.flour - more, Math.round(m.flour * P / 100)), W = w => E.amounts({ ...conf(null), loaves: 1, fl: m.flour - 400, wet: 0, ww: w / m.flour * 100 }).water;
    el('whole').value = whole; el('white').value = m.flour - more - whole; el('water').value = lim('water', m.water + W(whole) - W(m.whole)); draft.b = null;
  }
  mineHint();
}
