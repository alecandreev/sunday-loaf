// Small building blocks used on every page: folds, rows, messages with Undo
const fold = (id, title, hint, body) => `<details data-k="${id}" ${opened.has(id) ? 'open' : ''}><summary><b>${title}</b>${hint ? `<span class="soft small">${hint}</span>` : ''}</summary><div class="body">${body}</div></details>`;
document.addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k) e.target.open ? opened.add(k) : opened.delete(k); }, true);
// A heading with a "?" that unfolds the rest
const q = (id, title, more) => { const on = opened.has('q-' + id); return more ? `<div class="q"><b>${title}</b><button class="qb" data-a="q:${id}" aria-expanded="${on}" aria-label="More about: ${title.replace(/<[^>]+>/g, '')}">?</button></div>${on ? `<p class="more">${more}</p>` : ''}` : `<b>${title}</b>`; };
// One part of a step: its own band with a small label and a line between the rows
const part = (label, rows, cls = '') => rows ? `<section class="part ${cls}"><div class="in">${label ? `<h2>${label}</h2>` : ''}<div class="rows">${rows}</div></div></section>` : '';
const say = (id, title, more) => `<div>${q(id, title, more)}</div>`;
const group = (title, rows) => `<div class="grp"><h3>${title}</h3>${rows}</div>`, box = x => `<div class="gbox">${x}</div>`;
const list = L => `<ul class="do">${L.map(x => `<li>${x}</li>`).join('')}</ul>`;
// A change to this bake that can be taken back
const change = (o, msg) => { const was = BK, k = slot; saveB(o); toast(msg, () => { BKS[k] = was; if (slot === k) BK = was; store.set('state/' + k, was); render(); }); scrollTo(0, 0); };
// Save a loaf in the fridge for another day. Of two loaves one is saved and the bake goes on with the other.
function saveLoaf(L) {
  const was = BK, k = slot, n = now(), two = BK.loaves > 1, rest = BK.loaves - 1, made = parts(BK), f = two ? freeSlot() : k; if (!f) return toast('Bake or end another bread first');
  const { mixAt, a, dough, dough0, room, spot, eve, tin, over, colds, usedId, adj, mine } = BK;
  const kept = { on: true, nt: 1, jr: 1, sp: 1, kept: true, hold: true, t: n, i: 0, loaves: two ? rest : 1, parts: made, done: { shape: E.dough(BK, n).shaped || n }, timers: {}, extra: [], temps: [], cold: null, res: null, logged: true, mode: 'night', a, dough, adj: adj || 0, spot: spot || 'counter', eve: !!eve, tin: !!tin, over: !!over, colds: colds || [], ...(mixAt || BK.done.mix ? { mixAt: mixAt || BK.done.mix } : {}), ...(dough0 != null ? { dough0 } : {}), ...(room != null ? { room } : {}), ...(mine ? { mine } : {}), ...(usedId ? { usedId } : {}) };
  const put = (x, v) => { BKS[x] = v; store.set('state/' + x, v || { on: false }); };
  if (two) {
    const one = { ...BK, loaves: 1, split: true, parts: made }, S1 = Recipe.steps(one, one.a, E), id = L[BK.i].id, i = S1.findIndex(s => s.id === (id === 'heat2' || id === 'others' ? 'cool' : id));
    put(f, kept); put(k, { ...one, i: Math.max(0, i) }); BK = BKS[k];
  } else { put(k, kept); picked = false; sel(); }
  toast(two ? rest > 1 ? 'The other breads are saved in the fridge' : 'The other bread is saved in the fridge' : 'Saved in the fridge', () => { if (two) put(f, null); put(k, was); slot = k; BK = was; render(); });
  render(); if (!two) scrollTo(0, 0);
}
const keptLine = b => { const D = E.dough(b, now()); return !D.shaped ? '' : now() > D.bakeTo ? 'Bake it as soon as you can' : now() < D.bakeFrom ? `Ready to bake from ${when(D.bakeFrom)}` : `Bake it before ${when(D.bakeTo)}`; };
// Slept long enough: then the button says what to do with it, not just "Continue"
const bakeNow = b => !b.cold && stepOf(b).s.sleep && now() >= (E.dough(b, now()).bakeFrom || Infinity);
const keptRows = () => waiting().map(k => `<div class="set"><div><b>${breadName(BKS[k])}</b><br><span class="soft">${BKS[k].mine?.title ? esc(BKS[k].mine.title) + '. ' : ''}${keptLine(BKS[k])}</span></div><button data-a="bakeit:${k}">Bake it</button></div>`).join('');
// The last thing on every page of a recipe
const endRow = '<section class="part"><div class="in"><button data-a="quit">End this recipe</button></div></section>';
const span = (a, b) => dayDiff(a) === dayDiff(b) ? `${hm(near(a))} and ${when(b)}` : `${when(a)}${dayDiff(a) ? '' : ' today'} and ${when(b)}`;
const when = t => `${hm(near(t))}${dayDiff(t) ? ' ' + long(t) : ''}`;
const fromTo = (a, b) => dayDiff(near(a)) === dayDiff(near(b)) ? `${hm(near(a))} to ${when(b)}` : `${when(a)} to ${when(b)}`;
const saveB = o => { if (!ready) return; BK = BKS[slot] = { ...BK, ...o }; store.set('state/' + slot, BK); render(); };
const rid = () => now().toString(36) + Math.random().toString(36).slice(2, 7);
function log(list, msg) {
  if (!ready) return; const ids = list.map(e => { const { id = rid(), ...o } = e, v = { ...o, t: o.t || now() }; EV = [...EV.filter(x => x.id !== id), { id, ...v }]; store.set('events/' + id, v); return id; });
  toast(msg, () => ids.forEach(drop)); render(); return ids;
}
const drop = id => { EV = EV.filter(e => e.id !== id); store.del('events/' + id); render(); };
let tt; function toast(msg, un) { undo = un; $('toast').innerHTML = `<div class="toast">${esc(msg)}${un ? '<button data-a="undo">Undo</button>' : '<span></span>'}</div>`; clearTimeout(tt); tt = setTimeout(() => { $('toast').firstChild?.classList.add('out'); tt = setTimeout(() => $('toast').innerHTML = '', 500); }, 4000); }
