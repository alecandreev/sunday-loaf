{
const E = Engine, { H, DAY } = E, $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const DEF = { loaves: 1, stay: 'counter', morning: 8, evening: 21, flour: 'mid', spot: 'warm', adj: 0, every: 'day', mixEve: 21, fridge: 5 };
let S = { ...DEF }, EV = [], BK = null, tab = 'starter', ready = false, store = null, note = '', undo = null, showAll = false, allBreads = false, draft = null;
// Doughs overlap: yesterday's is baked while today's is mixed, or two recipes run side by side. BK is the one on screen.
// A loaf with `hold` is only waiting in the fridge: it is never on screen as a recipe before "Bake it" is tapped.
const SLOTS = ['bake', 'bakeB', 'bakeC', 'bakeD', 'bakeE'], BKS = Object.fromEntries(SLOTS.map(k => [k, null])); let slot = 'bake', picked = false;
const live = k => BKS[k] && !BKS[k].hold, waiting = () => SLOTS.filter(k => BKS[k]?.hold);
const sel = () => { if (!live(slot)) slot = SLOTS.find(live) || freeSlot() || 'bake'; BK = live(slot) ? BKS[slot] : null; };
// Bakes from before the night page got its place in the list: move the marker along. Steps ticked within the hour after the fridge were only looked at
// `sp`: a rest and what comes after it used to be one step (rest2 + test, rest3 + fold, and every extra fold)
const SPLIT2 = s => s.id === 'test' || s.id === 'rest3' || s.kind === 'foldrest';
function older(b) {
  const list = () => Recipe.steps(b, b.a, E).filter(s => b.sp || !SPLIT2(s)), d = b.done = b.done || {};
  // The same for the step about the rest of the starter: bakes already past it have it ticked
  if (!b.jr) { const j = list().findIndex(s => s.jar); b.jr = 1; if (j >= 0 && d.mix) d.jar = d.mix; if (j >= 0 && b.i >= j) b.i++; }
  if (!b.nt) {
    const L = list(), z = b.kept || b.mode === 'same' ? -1 : L.findIndex(s => s.sleep); b.nt = 1;
    if (z >= 0 && b.i >= z) { if (d.fridge && d.heat && d.heat - d.fridge < E.H) { b.i = z; for (const s of L.slice(z)) { delete d[s.id]; if (b.timers) delete b.timers[s.id]; } } else b.i++; }
  }
  if (!b.sp) {
    const O = list(), at = O[Math.min(b.i, O.length - 1)]?.id, tm = b.timers = b.timers || {}, ph = b.phone || {}; b.sp = 1;
    // Ticked while its timer still runs: a slip, the fold is still to come
    const slip = d.fold && !d.bulk && tm.fold > now() + 60e3 && (at === 'fold' || at === 'bulk'); if (slip) delete d.fold;
    if (d.rest2) d.test = d.rest2; if (d.fold) d.rest3 = d.fold;
    const move = (a, z) => { for (const x of [tm, ph]) if (x[a]) { x[z] = x[a]; delete x[a]; } }; move('fold', 'rest3');
    for (const x of b.extra || []) if (x.kind === 'fold') { if (x.at === 'fold') x.at = 'rest3'; if (d[x.id]) d[x.id + 'r'] = d[x.id]; move(x.id, x.id + 'r'); }
    const L = Recipe.steps(b, b.a, E), x = L.find(s => s.id === at), to = slip || (at === 'fold' && !d.fold) ? 'rest3' : x?.kind === 'fold' && !d[at] ? at + 'r' : at, n = L.findIndex(s => s.id === to); if (n >= 0) b.i = n;
  }
  return b;
}
const putBK = (k, v) => { BKS[k] = v && v.on ? older(v) : null; if (!picked) sel(); else BK = live(slot) ? BKS[slot] : null; };
const pick = k => { slot = k; picked = true; BK = BKS[k]; };
const freeSlot = () => SLOTS.find(k => !BKS[k]);
const otherUsed = () => SLOTS.filter(k => k !== slot && BKS[k]).map(k => BKS[k].usedId);
const prior = () => E.usedBefore(EV, now(), otherUsed());
let BREADS = [], TRASH = [], NOTES = [], cloud = false; // finished breads and Claude's notes on them, newest first
const opened = new Set(); // which foldable parts are open, kept while the page redraws
const now = () => Date.now();
// A deleted bread keeps its place in the storage, marked with `del`, and can be put back for 30 days
const KEEP = 30 * DAY, setBreads = L => { L.sort((a, b) => b.t - a.t); BREADS = L.filter(b => !b.del); TRASH = L.filter(b => b.del); };
const sweep = () => { for (const b of TRASH) if (now() - b.del > KEEP) { store.del('bakes/' + b.id); for (const p of photosOf(b)) pics?.del(p).catch(() => {}); if (who) C.community.clear('feed', b.id).catch(() => {}); } for (const r of [...RECS, ...DBIN]) if (r.del && now() - r.del > KEEP) { store.del('recipes/' + r.id); for (const p of photosOf(r)) pics?.del(p).catch(() => {}); if (who && !r.dough) C.community.clear(r.post ? 'feed' : 'cookbook', r.id).catch(() => {}); } };

// ---------- storage: the artifact's database, or this browser when opened as a plain file
const chains = {};
const queue = (p, fn) => chains[p] = (chains[p] || Promise.resolve()).then(fn).catch(e => { note = e?.code === 'quota_exceeded' ? 'Storage is full, so that was not saved.' : 'That was not saved. Check your connection and try again.'; render(); });
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch {} } };
let vault = null; // reads and writes everything at once, for copies
function localStore() {
  const k = 'sunday-loaf'; let d = {}; const raw = ls.get(k); try { d = JSON.parse(raw) || {}; } catch { if (raw) ls.set(k + '-unread-' + now(), raw); } // never write over something that can’t be read
  const push = () => { try { localStorage.setItem(k, JSON.stringify(d)); note = ''; } catch { note = 'This browser doesn’t let the app save. Turn off private browsing and try again.'; } load(d); };
  const load = d => { S = { ...DEF, ...d['state/settings'] }; for (const k of SLOTS) putBK(k, d['state/' + k]); EV = Object.keys(d).filter(p => p.startsWith('events/')).map(p => ({ id: p.slice(7), ...d[p] })); setBreads(Object.keys(d).filter(p => p.startsWith('bakes/')).map(p => ({ id: p.slice(6), ...d[p] }))); setRecs(Object.keys(d).filter(p => p.startsWith('recipes/')).map(p => ({ id: p.slice(8), ...d[p] }))); ready = true; render(); };
  store = { set: (p, v) => { d[p] = v; push(); }, del: p => { delete d[p]; push(); } }; vault = { read: async () => ({ ...d }), write: async L => { for (const [p, v] of L) d[p] = v; push(); if (note) throw Error('full'); }, putPhoto: (id, b) => picSrc.put(b, id) }; load(d);
  addEventListener('storage', e => { if (e.key !== k) return; try { d = JSON.parse(e.newValue) || {}; } catch { d = {}; } load(d); }); // changed in another tab
}
function dbStore(db) {
  const got = {}, seen = k => { got[k] = 1; if (got.s && SLOTS.every(k => got[k]) && got.e) { ready = true; clearTimeout(slow); if (note.startsWith('Can’t reach')) note = ''; } render(); };
  const slow = setTimeout(() => { note = 'Can’t reach your saved data yet. Still trying.'; render(); }, 10000);
  const bad = () => { note = 'The connection to your saved data was lost. Reload the page.'; ready = false; clearTimeout(slow); render(); };
  db.doc('state/settings').onSnapshot(x => { if (x.exists) S = { ...DEF, ...x.data() }; if (!x.metadata.fromCache || x.exists) (x.metadata.fromCache ? render() : seen('s')); }, bad);
  for (const k of SLOTS) db.doc('state/' + k).onSnapshot(x => { putBK(k, x.exists ? structuredClone(x.data()) : null); x.metadata.fromCache ? render() : seen(k); }, bad);
  db.collection('events').orderBy('t', 'desc').limit(120).onSnapshot(q => { EV = q.docs.map(d => ({ id: d.id, ...d.data() })); q.metadata.fromCache ? render() : seen('e'); }, bad);
  cloud = !!window.claude; const last = (c, n, f) => db.collection(c).orderBy('t', 'desc').limit(n).onSnapshot(q => { f(q.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => !x.test)); render(); }, () => {});
  last('bakes', 120, setBreads); last('notes', 120, L => NOTES = L); last('recipes', 200, setRecs);
  store = db.store || { set: (p, v) => queue(p, () => db.doc(p).set(v)), del: p => queue(p, () => db.doc(p).delete()) };
}
const saveS = o => { if (!ready) return; const was = S; S = { ...S, ...o }; store.set('state/settings', S, was); render(); };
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

// ---------- words
const hm = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const GRAMS = /(\d+) g\b/g; // a number and its g stay on one line in the notebook
const pday = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const near = t => Math.round(t / (.25 * H)) * .25 * H;
const dayDiff = t => Math.round((E.at(t, 12) - E.at(now(), 12)) / DAY);
const dname = t => { const d = dayDiff(t); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
const long = t => { const d = dayDiff(t); return d === 0 ? 'today' : d === 1 ? 'tomorrow' : new Date(t).toLocaleDateString('en-GB', { weekday: 'long', ...(Math.abs(d) > 6 ? { day: 'numeric', month: 'short' } : {}) }); };
const ago = h => h < 1 ? 'less than an hour' : h < 48 ? Math.round(h) + (Math.round(h) === 1 ? ' hour' : ' hours') : Math.round(h / 24) + ' days';
const restH = i => Math.round(E.rest()[i]);
const deg = t => String(Math.round(t * 2) / 2) + '\u00a0°C';
const TITLE = { out: 'Take it out and feed it', feed: 'Feed it', build: 'Feed it for the next bread', mix: 'Mix the dough', after: 'Feed what is left', after2: 'Feed what is left', fridge: 'Put it in the fridge', fridge2: 'Put it back in the fridge', bake: 'Bake the bread' };
const ttl = x => x.quick ? 'Feed it, then mix later' : TITLE[x.kind];
const mix = x => `keep ${x.seed} g, add ${x.add} g flour and ${x.water} g water`;
const line = x => x.seed ? `${mix(x)[0].toUpperCase() + mix(x).slice(1)}. Makes ${x.total} g.` : x.kind === 'mix' ? `Uses ${x.need} g of starter. Leave the rest in the jar.` : x.kind === 'bake' ? (x.same ? 'After its second rise, 1 to 3 hours' : x.eve ? `After at least ${restH(0)} hours in the fridge` : 'Straight from the fridge into a hot pot') : x.kind.startsWith('fridge') ? 'Once you see small bubbles' : '';

// The hours in which the feed before a dough still fits the time the dough is mixed: late enough not to have sunk much, early enough to have risen
// When the starter is best for a dough: from its top and an hour on. Before that it is not as strong yet, later it still works, but more slowly
const hrs = h => { h = Math.max(.5, Math.round(h * 2) / 2); return h === .5 ? 'half an hour' : h === 1 ? 'an hour' : `${Math.floor(h) || ''}${h % 1 ? '½' : ''} hours`; };
// How far a time is from that, in a few words. Nothing when it fits: the best time is an estimate, so an hour to each side is close enough
const offBy = (w, t) => t > w.best + 1.2 * H ? `${hrs((t - w.best) / H)} after its best` : t < w.best - 1.2 * H ? `${hrs((w.best - t) / H)} before its best` : '';
const offBest = (w, t) => (o => o ? `That’s ${o}, so the dough may rise more slowly.` : '')(offBy(w, t));
// The banner says it in two short lines, the same way as the temperature: when the starter is best, and when the dough is planned. Tap the last one to move it
const clock1 = t => `${dayDiff(t) ? dname(near(t)) + ' ' : ''}${hm(near(t))}`;
function bestRows(p, a) {
  const w = a.win, n = now(), x = p.steps[0], mix = p.st.loc === 'counter' && !p.paused && x?.kind === 'mix' && !x.now ? x : null; let o = '';
  if (w && !a.low && n < w.last && x?.kind === 'mix') o += `<div class="line"><b>Best for dough</b><em>${n < w.best ? clock1(w.best) : n <= w.to ? `Now, until ${hm(near(w.to))}` : `Was ${clock1(w.best)}`}</em></div>`;
  if (mix) { const by = w ? offBy(w, mix.t) : ''; o += `<button class="line" data-a="once"><b>Mix the dough${by ? `<small>${by}</small>` : ''}</b><span>${clock1(mix.t)}</span></button>`; }
  return o;
}
function feedRange(p, x) {
  const m = p.steps.find(s => s.kind === 'mix' && s.t > x.t), pk = E.kitPeak(S, x.r, p.T) * H, h = H / 2; if (!m) return '';
  const a = Math.max(Math.ceil(Math.max(now(), m.t - pk - H) / h) * h, E.at(x.t, 5)), z = Math.min(Math.floor((m.t - pk + Math.min(H, .15 * pk)) / h) * h, E.at(x.t, 23));
  return z - a >= H && a <= x.t && z >= x.t ? `Not home at ${hm(near(x.t))}? Any time from ${hm(a)} to ${hm(z)} works.` : '';
}
// The jar, drawn picture by picture (art/jar0-15.webp): 0-4 more and more risen, 6 fallen with streaks on the glass, 10 just starting to sink.
// The band marks the height right after feeding; twice that is the peak. play.js uses the other pictures.
const jarPic = a => a.low ? (a.level > .2 ? 1 : 0) : a.f > 1.7 ? 6 : a.f > 1.25 ? 10 : a.level < .18 ? 0 : a.level < .5 ? 1 : a.level < .82 ? 2 : 3;
function jar(a, fridge, label) {
  return `<svg class="jar${fridge ? ' cold' : ''}" data-f="${jarPic(a)}" viewBox="0 0 252 348" role="img" aria-label="Starter jar: ${esc(a.text)}"><image href="art/${fridge ? 'chill' : 'jar'}${jarPic(a)}.webp" width="252" height="348"/>
  <g class="deco"><path class="band" d="M24 252Q126 262 227 252Q230 257 227 262Q126 273 24 262Q21 257 24 252Z"/><path class="bandlight" d="M32 255Q80 260 120 260"/>
  ${label ? `<g transform="rotate(-3 126 122)"><path class="tape" d="M56 104L60 109L56 114L60 120L56 126L60 131L56 137L60 142H193L197 137L193 131L197 126L193 120L197 114L193 109L197 104Z"/><text x="126" y="132" text-anchor="middle">${label}</text></g>` : ''}</g></svg>`;
}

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
// ---------- first time: what the starter and the routine are like
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
let su = null, suErr = '';
const setup0 = () => ({ stay: 'counter', loc: null, g: '', type: 'regular', fed: '', feed: 21, days: [0], mix: 'morning', morning: 8, mixEve: 21, loaves: 1, temp: E.kitchen(S, now()) });
const MIX = [['morning', 'Morning'], ['evening', 'Evening']], MIXSUB = { morning: 'It rises during the day. You bake the next day.', evening: 'It rises overnight. You shape it in the morning and bake that evening.' };
const clock = h => String(h).padStart(2, '0') + ':00';
// From the fridge the starter needs about two days on the counter before each dough, so there it is one or two bread days a week, never every day.
// The days for the counter are kept in `cdays` and come back with it
const onCounter = () => ({ often: null, back: null, ...(S.cdays ? { days: S.cdays, cdays: null, bakeDate: null, once: null } : {}) }), fromFridge = loc => loc === 'fridge' || S.stay === 'fridge' && E.bakeDays(S).length < 7, weekDays = () => { const d = E.bakeDays(S); return d.length === 7 ? [] : d; }, often = () => { const n = weekDays().length; return n > 2 ? null : S.often || n || 1; };
function fridgeDay(d) { const cur = weekDays().length > 2 ? [] : weekDays(), n = often() || 2, was = E.bakeDays(S), days = cur.includes(d) ? cur.length > 1 ? cur.filter(x => x !== d) : cur : [...cur, d].slice(-n); saveS({ stay: 'fridge', days, often: n, back: null, ...(was.length > 2 ? { cdays: was } : {}), bakeDate: null, once: null }); }
function fridgeOften(n) { const cur = weekDays(); saveS({ often: n, ...(n === 1 && cur.length === 2 ? { days: cur.slice(0, 1), bakeDate: null, once: null } : {}) }); }
const fridgeDays = () => { const d = weekDays(), n = often(), hint = !d.length ? 'Pick a day for bread every week' : d.length > 2 ? 'Twice a week is the most from the fridge. Pick your days again' : d.length < n ? 'Pick one more day' : '';
  return `<div class="set"><div><b>I bake</b><br><span class="soft small">The starter is kept in the fridge</span></div><div class="seg" role="group" aria-label="How often">${[[1, 'Once a week'], [2, 'Twice a week']].map(([k, t]) => `<button data-a="often:${k}" aria-pressed="${n === k}">${t}</button>`).join('')}</div></div><div class="set"><div><b>${n === 1 ? 'Bread day' : 'Bread days'}</b>${hint ? `<br><span class="soft small">${hint}</span>` : ''}</div>${dayPick('fday', d)}</div>`; };
const dayPick = (a, on) => `<div class="seg days" role="group" aria-label="Bake days">${DAYS.map(([d, t]) => `<button data-a="${a}:${d}" aria-pressed="${on.includes(d)}">${t}</button>`).join('')}</div>`;
const daysText = d => d.length === 7 ? 'every day' : DAYS.filter(x => d.includes(x[0])).map(x => x[1]).join(', ');
function setup() {
  su = su || setup0();
  const pick = (k, o, v) => `<div class="seg" role="group">${o.map(([x, t]) => `<button data-a="su:${k}:${x}" aria-pressed="${String(x) === String(v)}">${t}</button>`).join('')}</div>`;
  const step = (k, t) => `<div class="step"><button data-a="sum:${k}" aria-label="Lower">−</button><b>${t}</b><button data-a="sup:${k}" aria-label="Higher">+</button></div>`;
  const row = (t, sub, c) => `<div class="set"><div><b>${t}</b>${sub ? `<br><span class="soft small">${sub}</span>` : ''}</div>${c}</div>`, place = [['counter', 'Counter'], ['fridge', 'Fridge']];
  return `<div class="hero"><div class="in"><div class="wide"><h1>Tell me about your starter</h1><p>Then I’ll plan when to feed it, make dough and bake. You can change it all later.</p></div></div></div>
  ${part('Your starter', row('Where do you usually keep it?', '', pick('stay', place, su.stay)) + row('Where is it right now?', '', pick('loc', place, su.loc || su.stay))
    + row('How much do you have?', 'Leave it empty if you’re not sure', `<label class="unit"><input id="su-g" type="number" inputmode="numeric" min="1" max="2000" value="${esc(su.g)}" aria-label="Grams of starter"> g</label>`)
    + row('Is it regular or stiff?', 'Regular is fed equal flour and water. Stiff gets half as much water and feels like dough.', pick('type', [['regular', 'Regular'], ['stiff', 'Stiff']], su.type))
    + row('When did you last feed it?', 'Leave it empty if you don’t remember', `<input id="su-fed" type="datetime-local" max="${dt(now())}" value="${esc(su.fed)}" aria-label="Last fed">`))}
  ${part('Your routine', row('Which days do you bake?', su.stay === 'fridge' ? 'Once or twice a week, when it lives in the fridge' : '', dayPick('suday', su.days))
    + row('When do you mix the dough?', `<span class="alt">${MIX.map(([k]) => `<span${k === su.mix ? '' : ' aria-hidden="true"'}>${MIXSUB[k]}</span>`).join('')}</span>`, pick('mix', MIX, su.mix)) + row('What time?', '', su.mix === 'evening' ? step('mixEve', clock(su.mixEve)) : step('morning', clock(su.morning)))
    + (su.days.length === 7 ? '' : row('When do you like to feed it?', su.stay === 'fridge' ? 'Only when you’re going to bake, not in the fridge' : 'On days without dough', step('feed', clock(su.feed))))
    + row('How many breads at a time?', '', pick('loaves', [[1, '1'], [2, '2']], su.loaves))
    + row('How warm is your kitchen?', '', step('temp', deg(su.temp))), 'tint')}
  <section class="part"><div class="in">${suErr ? `<p class="warn" role="alert">${suErr}</p>` : ''}<button class="go" data-a="sudone">Make my plan</button>${SITE_APP ? '<button class="txt" style="justify-self:center" data-a="uncopy">Have a copy from before? Put it back</button>' : ''}</div></section>`;
}
function setupDone() {
  const g = su.g === '' ? null : Math.round(+su.g), t = su.fed ? +new Date(su.fed) : null, loc = su.loc || su.stay, n = now();
  suErr = g != null && !(g >= 1 && g <= 2000) ? 'Write the amount in grams, between 1 and 2000, or leave it empty.' : t != null && !(t <= n + 90e3) ? 'The last feed can’t be in the future.' : '';
  if (suErr) return render();
  const est = E.kitchenEst(n);
  saveS({ stay: su.stay, type: su.type, feed: su.feed, days: su.days, mix: su.mix, mixEve: su.mixEve, morning: su.morning, loaves: su.loaves, ...(su.temp !== est ? { temp: su.temp, tempAt: n, tempOff: su.temp - est } : {}) });
  log([{ kind: 'start', t: t ?? n - (loc === 'fridge' ? 7 : 1) * DAY, g, loc, ...(t == null ? { guess: true, at: n } : {}) }], 'Your plan is ready'); scrollTo(0, 0);
}
// Counter or fridge: shown at once, but logged only after three seconds, so a look costs nothing. Tapping back in that time leaves no trace
let pend = null;
function place(k) {
  const was = E.derive(EV, now()).loc; if (pend) clearTimeout(pend.timer);
  if (k === was) { pend = null; return render(); } if (pend?.k === k) { pend.timer = setTimeout(settle, 3000); return; }
  pend = { k, ev: { id: '~', kind: k === 'fridge' ? 'in' : 'out', t: now() }, timer: setTimeout(settle, 3000) }; render();
}
function settle() {
  const x = pend; if (!x) return; clearTimeout(x.timer); pend = null;
  if (E.derive(EV, now()).loc === x.k) return render();
  const rest = x.k === 'fridge' && E.bakeDays(S).length === 7;
  log([{ kind: x.ev.kind, t: x.ev.t }], x.k !== 'fridge' ? 'Moved to the counter' : rest ? 'In the fridge. Pick a day when you want bread' : 'Moved to the fridge');
}
function starter() {
  if (!pend) return starterPage(); const ev = EV; EV = [...EV, pend.ev];
  try { return starterPage(); } finally { EV = ev; }
}
// How warm the starter is. It decides how fast it rises, and so when to feed it and when to mix
function jarWarm(p) {
  const J = S.jar, T = deg(E.jarAt(S, now())), w = J && E.steady(S), at = t => `${dayDiff(t) ? dname(t) : 'today'} at ${hm(t)}`;
  if (J?.pre && !E.isEarly(J, p.st.feed) && now() - J.t < 3 * H) return [deg(J.T), `${deg(J.T)} after the feed. It counts once you press “I fed it”`];
  return E.isEarly(J, p.st.feed) ? [deg(J.T), `${deg(J.T)} just after the feed`] : [T, !w ? `Counted as ${T}, like the kitchen` : deg(w.T) === T ? `${T}, measured ${at(w.t)}` : `About ${T} now. It was ${deg(w.T)} on ${pday(w.t)}`];
}
// Is a feed waiting to be logged? Then a reading may be from before or after the flour and water went in, and that is two different things
const feedDue = p => p.st.loc === 'counter' && !!p.steps[0]?.now && !!p.steps[0].seed;
const jarRow = p => p.st.loc !== 'counter' ? '' : `<button class="line" data-a="dlg:jar"><b>Starter temperature</b><span>${S.jar ? jarWarm(p)[0] : 'Add'}</span></button>`;
function saveJar(v, after) {
  const n = now(), T = Math.round(parseFloat(String(v).replace(',', '.')) * 2) / 2, f = E.derive(EV, n).feed, was = { jar: S.jar || null, pace: S.pace || null }; if (!(T >= 10 && T <= 35)) return 'Write a temperature between 10 and 35.';
  const early = after || !!f && !f.guess && f.kind === 'feed' && n - f.t < H, prev = S.jar && E.steady(S) || null, jar = early ? { T, t: n, early: true, ...(after ? { pre: true } : {}), was: prev } : { T, t: n };
  // A starter that was learned to be slow may just have been cold: what the temperature explains is taken out of the pace, never past normal
  let pace = E.paceOf(S); if (!early && pace !== 1) { const k = 2 ** ((T - E.jarAt(S, n)) / 8); pace = pace > 1 ? Math.max(1, Math.min(pace, pace * k)) : Math.min(1, Math.max(pace, pace * k)); }
  closeDlg(); saveS({ jar, ...(was.pace ? { pace: pace === 1 ? null : Math.round(pace * 100) / 100 } : {}) }); jarTold(`${deg(T)} saved`, was);
}
const jarTold = (t, was) => { const n = now(), w = E.ready(E.derive(EV, n), S, n); toast(`${t}.${S.jar?.pre && !E.isEarly(S.jar, E.derive(EV, n).feed) ? ' Now press “I fed it”' : w && n < w.best ? ` Best for dough around ${when(w.best)}` : ' The times follow it'}`, () => saveS(was)); };
function starterPage() {
  const n = now(), p = E.plan(EV, eff(), n), a = E.activity(p.st, p.T, n, S), c = nowCard(p), tm = p.steps.filter(x => dayDiff(x.t) === 1), est = E.kitchen({ ...S, temp: null }, n);
  if (!p.st.loc) return setup();
  const evs = EV.filter(e => e.id !== '~').map(e => e.guess && e.at ? { ...e, t: e.at } : e).sort((x, y) => y.t - x.t), td = p.steps.filter((x, i) => !x.now && dayDiff(x.t) === 0 && (p.daily || i)); // the first one is already at the top
  // The plan runs all the way to the next bread. After tomorrow it only says what and when: the grams come when the day does. Days with nothing but the same feed are one line
  const days = [];
  for (const x of p.steps) if (!x.now && dayDiff(x.t) > 1) { const l = days.at(-1); l && dayDiff(l.t) === dayDiff(x.t) ? l.L.push(x) : days.push({ t: x.t, end: x.t, L: [x] }); }
  for (let i = days.length - 1; i > 0; i--) { const a = days[i - 1], b = days[i], one = d => d.L.length === 1 && d.L[0].kind === 'feed' && hm(near(d.L[0].t)); if (one(a) && one(a) === one(b) && dayDiff(b.t) - dayDiff(a.t) === 1) { a.end = b.end; days.splice(i, 1); } }
  const wd = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'short' });
  const later = days.length ? `<h3 class="later">Later</h3><ul class="tl brief">${days.flatMap(d => d.L.map((x, i) => `<li><time>${i ? '' : d.end > d.t ? `${wd(d.t)}–${wd(d.end)}` : `${wd(d.t)} ${new Date(d.t).getDate()}`}</time><div>${x.kind === 'bake' ? `Bake the bread${(w => w === 'Any time' ? '' : `, ${w === 'Day after' ? 'late, or the ' : ''}${w.toLowerCase()}`)(bakeTime(x))}` : `<i>${hm(near(x.t))}</i>${d.end > d.t ? 'Feed it every day' : ttl(x)}`}</div></li>`)).join('')}</ul>` : '';
  // Skipping moves the next dough and the feeds before it. A dough already made is not touched
  let back = S.bakeDate ? E.plan(EV, { ...eff(), bakeDate: null }, n) : p;
  if (back.m0 < n) back = E.plan(EV, { ...eff(), bakeDate: E.ymd(E.nextDay(E.at(back.day, 0, 1), E.bakeDays(S))) }, n); // too late for that one, so offer the one after
  const off = !p.one && back.day < p.day && back.m0 > n;
  const skip = p.paused ? wantBox(n) : `<h2>Next bread</h2><p>Mix the dough ${long(p.mixAt)} at ${hm(near(p.mixAt))}${S.once?.day === E.ymd(p.m0) ? ', only this time' : ''}</p>${p.daily ? manyRow() : ''}<div class="row acts"><button data-a="once">Change time</button><button data-a="skip">Skip it</button>${off ? `<button data-a="noskip:${E.ymd(back.day)}">Don’t skip ${long(back.m0)}</button>` : ''}</div>`;
  const row = (x, only) => `<li class="${x.kind === 'bake' ? 'bread' : ''}"><time>${only === true ? (x.kind === 'bake' ? bakeTime(x) : hm(near(x.t))) : `${dname(near(x.t))}<br><span class="soft small">${x.kind === 'bake' ? '' : hm(near(x.t))}</span>`}</time><div><b>${ttl(x)}</b><br><span class="soft">${line(x)}</span></div></li>`;
  return `<div class="hero"><div class="in">${p.st.loc ? `<div class="where" role="group" aria-label="Where the starter is">${[['counter', 'On the counter'], ['fridge', 'In the fridge']].map(([k, t]) => `<button data-a="loc:${k}" aria-pressed="${p.st.loc === k}"${pend?.k === k ? ' data-wait' : ''}>${t}</button>`).join('')}</div>` : ''}<div class="say"><h1>${c.h}</h1><p class="small">${esc(a.text)}</p></div>${jar(a, p.st.loc === 'fridge', a.fedAt ? `fed ${dayDiff(a.fedAt) ? new Date(a.fedAt).toLocaleDateString('en-GB', { weekday: 'short' }) : hm(a.fedAt)}` : '')}<div class="wide">${c.body}${c.btn ? `<div class="row acts">${c.btn}</div>` : ''}${(x => x ? `<div class="extra">${x}</div>` : '')((c.tips || '') + bestRows(p, a) + jarRow(p))}</div></div></div>
  ${SLOTS.some(k => BKS[k]) ? `<section class="band"><div class="in"><h2>${SLOTS.filter(k => BKS[k]).length > 1 ? 'Your breads' : 'Your bread'}</h2><div class="cards">${SLOTS.filter(live).map(k => `<div class="set"><div><b>${breadBox(BKS[k])}</b><br><span class="soft">${breadLine(BKS[k])}</span></div><button data-a="bake:${k}">${bakeNow(BKS[k]) ? 'Bake it' : 'Continue'}</button></div>`).join('')}${keptRows()}</div>${freeSlot() ? '<button data-a="another">Start a new recipe</button>' : ''}</div></section>` : ''}${p.st.loc ? `<section><div class="in">${skip}</div></section>${p.paused ? '' : `<section><div class="in"><div class="pages"><div class="paper"><h2>Plan</h2>${td.length ? `<h3>Today<span>${pday(n)}</span></h3><ul class="tl">${td.map(x => row(x, true)).join('').replace(GRAMS, '$1\u00a0g')}</ul>` : ''}${tm.length || breadTm() ? `<h3>Tomorrow<span>${pday(n + DAY)}</span></h3><ul class="tl">${breadTm() ? `<li class="bread"><time>${SLOTS.some(k => BKS[k]?.eve && BKS[k].mode === 'night') ? 'Evening' : todayAt(n + DAY)}</time><div><b>Bake today’s bread</b><br><span class="soft">${bakeSpan()}</span></div></li>` : ''}${tm.map(x => row(x, true)).join('').replace(GRAMS, '$1\u00a0g')}</ul>` : ''}${later}</div></div></div></section>`}` : ''}
  ${saveOnline()}<section><div class="in">
  ${fold('set', 'Settings', `${p.paused ? 'Starter in the fridge' : p.one ? `Bread on ${new Date(p.day).toLocaleDateString('en-GB', { weekday: 'long' })}` : `Baking ${daysText(E.bakeDays(S))}`}, kitchen ${deg(p.K)}`, `
   <div class="gbox">${group('Starter and kitchen', `<div class="set"><div><b>Starter</b><br><span class="soft small">Stiff has half as much water</span></div>${seg('type', [['regular', 'Regular'], ['stiff', 'Stiff']], S.type || 'regular')}</div>
   <div class="set"><div><b>Kitchen</b><br><span class="soft small">${S.temp && p.K === S.temp && n - S.tempAt < 2 * DAY ? `Your reading, used for two days. <button class="txt" style="min-height:0;padding:0" data-a="untemp">Use the season’s estimate, ${deg(est)}</button>` : S.temp ? `Your reading, ${deg(S.temp)} on ${new Date(S.tempAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, adjusted as the season changes. <button class="txt" style="min-height:0;padding:0" data-a="untemp">Remove my reading</button>` : 'Estimated for the season'}</span></div>${stepper('temp', deg(p.K))}</div>
   ${Math.abs(E.paceOf(S) - 1) >= .05 ? `<div class="set"><div><b>Rises ${S.pace > 1 ? 'slower' : 'faster'} than most</b><br><span class="soft small">Learned from what you saw in the jar. The times follow it</span></div><button data-a="unpace">Reset</button></div>` : ''}
   ${S.adj ? (c => { const a = E.amounts(c), d = spot() === 'warm' ? 24 : c.kitchenT, x = E.shift(d, a.pct, S.adj, a.k); return `<div class="set"><div><b>Dough rises ${Recipe.span(x)} ${S.adj > 0 ? 'longer' : 'shorter'}</b><br><span class="soft small">Because of your last bread</span></div><button data-a="unadj">Reset</button></div>`; })(conf()) : ''}
   <div class="set"><div><b>Fridge</b><br><span class="soft small">Cold fermentation temperature</span></div>${stepper('fridge', deg(S.fridge))}</div>`)}</div>
   <div class="gbox">${group('Baking', `${fromFridge(p.st.loc) ? fridgeDays() : `<div class="set"><div><b>I bake</b></div>${dayPick('day', E.bakeDays(S))}</div>`}
   <div class="set"><div><b>Next bread day</b></div><div class="row"><input id="bake" type="date" style="width:170px" value="${p.paused ? '' : E.ymd(p.day)}" min="${E.ymd(n)}" aria-label="Next bread day"></div></div>
   ${p.daily ? '' : manyRow()}
   <div class="set"><div><b>Protein in your flour</b><br><span class="soft small">${RX() ? 'Sets the water in the standard recipe. Your own recipes keep the water you wrote' : 'It’s on the bag. More protein gets a little more water'}</span></div><div class="unit"><input id="protein" type="number" inputmode="decimal" min="7" max="17" step="0.1" value="${S.protein || ''}" placeholder="${{ low: '9', high: '13' }[S.flour] || '11'}" aria-label="Protein in your flour, in percent">%</div></div>
   ${RX() && (!RX().other || otherA(RX(), 1).list.some(x => x.g && STARTER.test(x.n))) ? `<div class="set"><div><b>${RX().other ? 'Starter' : 'Starter per bread'}</b><br><span class="soft small">From your recipe “${esc(RX().title)}”</span></div><b>${perLoaf()} g</b></div>` : `<div class="set"><div><b>Starter per bread</b>${suggest(S.starter)}</div>${stepper('starter', `${perLoaf()} g`)}</div>
`}
   <div class="set"><div><b>After each bread</b><br><span class="soft small">${fresh() ? 'The standard recipe goes back to its original amounts.' : 'The standard recipe keeps the amounts you used.'}${DOUGHS.length ? ' Your own recipes stay as you wrote them.' : ''}</span></div><div class="seg" role="group" aria-label="After each bread">${[['last', 'Keep my amounts'], ['fresh', 'Back to original']].map(([k, t]) => `<button data-a="iter:${k}" aria-pressed="${k === (S.iter || 'last')}">${t}</button>`).join('')}</div></div>`)}
   ${(t => group('Making the dough', `<div class="set"><div><b>I mix it in the</b><br><span class="soft small">${MIXSUB[S.mix || 'morning']}</span></div>${seg('mix', MIX, S.mix || 'morning')}</div>
   <div class="set"><div><b>Around</b></div>${stepper(MIXKEY(), clock(t.mix))}</div>
   <p>Feed the starter ${t.eve ? 'the same morning' : 'the evening before'}, at ${clock(t.feed)}. <span class="soft">I work that out for you.</span></p>`))(E.times(S, p.T))}
   ${E.bakeDays(S).length === 7 ? '' : group(fromFridge(p.st.loc) ? 'Between breads' : 'Days without dough', `${p.st.loc === 'fridge' ? '' : `<div class="set"><div><b>Keep the starter</b></div>${seg('stay', [['counter', 'Counter'], ['fridge', 'Fridge']], S.stay)}</div>`}
   ${fromFridge(p.st.loc) ? `<div class="set many"><div><b>Feed it at</b></div>${stepper('feed', clock(S.feed ?? 8))}<p class="soft small">Only when it comes out because you’re going to bake. In the fridge it needs no feeding.</p></div>` : `<div class="set"><div><b>Feed it at</b><br><span class="soft small">Once a day, while it’s on the counter</span></div>${stepper('feed', clock(S.feed ?? 8))}</div>`}`)}</div>
   ${IPHONE ? box(group('Timer', `<div class="set"><div><b>Start timer in</b><br><span class="soft small">${S.clock === true ? 'Your iPhone rings. <button class="txt" style="min-height:0;padding:0" data-a="ring:again">Set up again</button>' : S.clock === 'app' ? 'It won’t ring if you watch a video' : 'You choose the first time'}</span></div><div class="seg" role="group">${[['phone', 'App + iPhone', true], ['app', 'App only', 'app']].map(([k, t, v]) => `<button data-a="ring:${k}" aria-pressed="${S.clock === v}">${t}</button>`).join('')}</div></div>`)) : ''}${accountBox()}`)}
  ${fold('log', 'Diary', evs[0] ? `${evs.length > 1 ? 'What you have done, newest first' : EVT(evs[0])}` : 'Nothing yet', (evs.length ? `<ul class="tl log">${evs.slice(0, showAll ? 120 : 6).map(e => `<li><time>${dname(e.t)}<br><span class="soft small">${hm(e.t)}</span></time><div>${EVT(e)}</div><button data-a="edit:${esc(e.id)}">Edit</button></li>`).join('')}</ul>${evs.length > 6 && !showAll ? '<button data-a="all">Show older</button>' : ''}` : '<p class="soft">It fills in by itself as you feed the starter and follow the recipe.</p>') + (p.st.loc ? '<p class="soft small">The recipe adds the starter it uses. Took some for pancakes or a friend? <button class="txt" style="min-height:0;padding:0" data-a="dlg:used">Add it here</button></p>' : ''))}
  ${breadLog()}
  </div></section>`;
}
// The only time you choose is when the dough is mixed. The engine works out the feed before it (engine.js, times)
const MIXKEY = () => E.isEve(S) ? 'mixEve' : 'morning';
// One dough at other times, for a day that doesn't fit. The settings are not touched
let od = null;
// Is there starter for 1, or for as many as were chosen? Always one line under the choice, so nothing moves when it changes. 2 may need a feed first, and that moves the dough
function starterFor() {
  const n = now(), rx = RX(), N = rx?.other ? 1 : S.loaves; if (rx?.other && !otherA(rx, S.loaves).starter) return '';
  const P = (rx?.other ? [1, 1] : [1, Math.max(2, N)]).map(k => E.plan(EV, { ...eff(), loaves: k }, n)), p = P[N > 1 ? 1 : 0]; if (p.paused || !p.st.loc) return '';
  const [f] = odSteps(p), [f1] = odSteps(P[0]), [f2, m2] = odSteps(P[1]), at = `${long(m2.t)} at ${hm(near(m2.t))}`;
  const only2 = !rx?.other && p.st.jar != null && !f1 && P[0].short == null && !E.enoughFor(p.st.jar, P[1].need);
  if (only2 && f2) return N > 1 ? `Not enough starter yet. Feed it first, then mix ${at}` : `You have starter for 1. For 2, feed it first and mix ${at}`;
  if (p.short != null) return 'Not enough starter yet';
  return f ? `The next feed makes enough starter${p.need > 300 ? '. Use a big bowl or jar' : ''}` : p.st.jar == null ? '' : only2 ? 'You have starter for 1' : 'You have enough starter';
}
const manyRow = () => { const t = starterFor(); return `<div class="set many"><div><b>${RX()?.other ? 'How many' : 'How many breads'}</b></div>${stepper('loaves', S.loaves)}${t ? `<p class="soft small">${t}</p>` : ''}</div>`; };
// The same in the recipe's own amounts, before the starter is logged
function jarFor(g) { const j = E.plan(EV, eff(), now()).st.jar; return j == null ? '' : `<p class="soft small">You have about ${Math.round(j)} g of starter${j < g ? ` but need ${g} g` : E.enoughFor(j, g) ? '' : '. Too little will be left to go on with'}</p>`; }
// The starter is fed already: how long it stays strong enough for this dough. The same limits as the plan itself (engine.js, daily and early)
function lastMix(p) {
  const e = p.st.feed; if (!e || p.st.loc !== 'counter' || p.st.usedSince) return null;
  const r = e.kept ? Math.max(1, Math.min(5, e.flour / e.kept)) : 3, eve = E.isEve(S), k = 1.6;
  const max = Math.min(E.at(p.m0, eve ? 23 : 17), Math.floor((e.t / H + k * E.kitPeak(S, r, p.Tc)) * 2) / 2 * H), day = E.ymd(p.m0);
  // Never later than the plan goes along with: the evening before, it asks for another feed sooner than on the day itself
  let ok = null;
  for (let t = Math.ceil(odSteps(p)[1].t / (H / 2)) * H / 2; t <= max; t += H / 2) { const [f, m] = odSteps(E.plan(EV, { ...eff(), once: { day, feed: null, mix: t } }, now())); if (f || Math.abs(m.t - t) > .51 * H) break; ok = t; }
  return ok;
}
function odPlan() { return E.plan(EV, { ...eff(), once: { day: od.day, feed: od.feed, mix: od.mix } }, now()); }
const odSteps = p => { const i = p.steps.findIndex(x => x.kind === 'mix'); return [p.steps.slice(0, i).filter(x => x.kind === 'build').at(-1), p.steps[i]]; };
function openOnce() {
  const p = E.plan(EV, eff(), now()), [f, m] = odSteps(p); od = { day: E.ymd(p.m0), m0: p.m0, feed: f ? near(f.t) : null, mix: near(m.t), T: p.T, last: f ? undefined : lastMix(p) }; draft = null; drawOnce();
  if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true });
}
// What a tap gives: the other time gives way only when the hours between get too few for the starter to rise
function odMove(k, d) {
  const h = H / 2, lo = Math.ceil(.9 * E.kitPeak(S, 1, od.T) * 2) * h, hi = Math.floor(2 * E.kitPeak(S, 5, od.T) * 2) * h, first = Math.ceil(now() / h) * h, eve = E.isEve(S), a = E.at(od.m0, eve ? 12 : 5), z = E.at(od.m0, eve ? 23 : 17);
  let { feed, mix } = od; const half = t => d > 0 ? Math.floor(t / h + 1e-6) * h + h : Math.ceil(t / h - 1e-6) * h - h;
  if (k === 'feed') { feed = half(feed); if (feed < first) return null; mix = Math.min(Math.max(mix, feed + lo), feed + hi); } else { mix = half(mix); if (feed != null) feed = Math.max(first, Math.max(Math.min(feed, mix - lo), mix - hi)); }
  return mix < a || mix > z || k === 'mix' && d > 0 && od.last !== undefined && mix > (od.last || 0) || mix < now() || feed != null && mix - feed < lo ? null : { feed, mix };
}
function drawOnce() {
  const p = odPlan(), [f, m] = odSteps(p), usual = E.plan(EV, { ...eff(), once: null }, now()), D = t => `${dname(t)} ${hm(near(t))}`;
  const st = (k, title, t) => `<div class="set"><div><b>${title}</b><br><span class="soft small">${dname(t)}</span></div><div class="step"><button type="button" data-a="od:${k}:-1" aria-label="Earlier"${odMove(k, -1) ? '' : ' disabled'}>−</button><b>${hm(near(t))}</b><button type="button" data-a="od:${k}:1" aria-label="Later"${odMove(k, 1) ? '' : ' disabled'}>+</button></div></div>`;
  const pk = f && E.kitPeak(S, f.r, od.T) * H, w = f ? { best: f.t + pk } : E.ready(p.st, S, now());
  const html = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>When will you mix the dough?</h2>
  ${f ? st('feed', 'Feed the starter', f.t) : ''}${st('mix', 'Mix the dough', m.t)}
  ${w ? `<p><b>The starter is best around ${when(w.best)}.</b><br>${offBest(w, m.t) || 'Your time fits.'}</p>` : ''}${od.last !== undefined && !odMove('mix', 1) ? '<p>Don’t mix it any later.<br>The starter is getting weak.</p>' : ''}
  ${f ? `<p class="soft">${line(f).replace(/ Makes.*/, '')}</p>` : ''}
  <p class="soft small">This only changes the timing of this bread.</p>
  <div class="btns"><button type="button" class="go" data-a="odsave">Save</button>${S.once?.day === od.day ? `<button type="button" data-a="odusual">Back to the usual times</button>` : ''}<button type="button" data-a="close">Cancel</button></div></form>`;
  const had = document.activeElement?.dataset?.a; $('dlg').innerHTML = html; if (had?.startsWith('od:')) $('dlg').querySelector(`[data-a="${had}"]`)?.focus({ preventScroll: true });
}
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
// The standard recipe can carry changes from earlier bakes (settings.fl, wet, ww)
const changed = () => { const w = x => E.amounts({ ...conf(null), loaves: 1, ...x }), a = w({}), b = w({ fl: 0, wet: 0, ww: 0 }); return a.flour !== b.flour || a.water !== b.water || !!a.whole; };
function recipe() {
  const on = SLOTS.filter(live), kr = keptRows(), saved = kr ? `<section class="part tint"><div class="in"><div class="rows">${kr}</div></div></section>` : '', sw = on.length < (BK ? 2 : 1) ? '' : `<div class="where sw" role="group" aria-label="Which bread">${on.map(k => `<button data-a="slot:${k}" aria-pressed="${k === slot}">${esc(tabName(k, on))}</button>`).join('')}${BK ? '' : '<button aria-pressed="true">New recipe</button>'}</div>`; // in the coloured top, like the switch on the Starter page
  if (!BK) {
    const rx = RX(), c = conf(), a = E.amounts(c), d = spot() === 'warm' ? 24 : c.kitchenT, h = E.bulkHours(d, a.pct, a.k) + E.shift(d, a.pct, S.adj, a.k), sub = t => `<br><span class="small">${t}</span>`;
    if (rx?.other) return `<div class="hero with"><div class="in">${sw}<div class="top"><span>Your next bake</span></div><div class="say"><h1 class="name${rx.title.length > 24 ? ' long' : ''}">${esc(rx.title)}</h1><p>${makes(S.loaves)}</p><button class="txt" data-a="mkedit">Edit recipe</button></div>${bakeArt.html()}<div class="wide">${plain(otherA(rx, S.loaves).list)}<div class="extra how">${manyRow()}</div>
    <div class="row"><button class="go" data-a="begin">Start baking</button></div></div></div></div>
    ${saved}${chooser(rx)}${rx.how ? `<section><div class="in"><h2>How to make it</h2>${list(howOf(rx).map(esc))}</div></section>` : ''}`;
    return `<div class="hero with"><div class="in">${sw}<div class="top"><span>Your next bread</span>${noteBtn()}</div><div class="say"><h1 class="name${rx?.title.length > 24 ? ' long' : ''}">${rx ? esc(rx.title) : 'Standard recipe'}</h1><p>Amounts for ${nBreads(S.loaves)}</p>${rx ? '<button class="txt" data-a="mkedit">Edit recipe</button>' : ''}</div>${bakeArt.html()}<div class="wide">${table(a)}${!rx && changed() ? '<p class="small">With your own changes. <button class="txt" data-a="orig">Use the original</button></p>' : ''}<div class="extra how">
    ${manyRow()}
    ${c.eve ? `<div class="set"><div><b>Rises on the counter overnight</b>${sub(`About ${h} hours at ${deg(d)}`)}</div></div>` : `<div class="set"><div><b>Rises in</b>${sub(`About ${h} hours at ${deg(d)}`)}</div>${seg('spot', [['warm', 'Warm place'], ['counter', 'Counter']], S.spot)}</div>`}
    <div class="set"><div><b>Bake it</b>${sub(S.mode === 'same' ? '1 to 3 hours after it has risen' : c.eve ? `After at least ${restH(0)} hours in the fridge` : 'After a night in the fridge')}</div>${seg('mode', c.eve ? [['night', 'From the fridge'], ['same', 'Without fridge']] : [['night', 'Next day'], ['same', 'Same day']], S.mode || 'night')}</div></div>
    <div class="row"><button class="go" data-a="begin">Start baking</button></div></div></div></div>
    ${saved}${chooser(rx)}
    <section><div class="in">${fold('steps', 'All steps', '', `<ol class="do">${Recipe.steps({ ...S, spot: spot(), eve: c.eve, dough: d, mode: S.mode || 'night' }, a, E).slice(0, -1).map(s => `<li>${s.title}${s.time || s.timer ? ` <span class="soft small">${s.time || (s.timer >= 60 ? s.timer / 60 + ' h' : s.timer + ' min')}</span>` : ''}</li>`).join('')}</ol>`)}<p class="soft small">Based on <a href="https://youtu.be/msqU-ylXWUs">The Bread Code’s recipe</a>.</p></div></section>`;
  }
  const L = Recipe.steps(BK, BK.a, E), i = Math.min(BK.i, L.length - 1), s = L[i], done = BK.done || {}, tick = (BK.timers || {})[s.id];
  const D = E.dough(BK, now());
  if (BK.cold) return chilled(D, s, sw);
  if (s.sleep) return asleep(D, s, sw);
  let extra = '', amt = '', res = '';
  if (s.amounts) {
    const was = !BK.logged && prior(), per = BK.a.starter / BK.loaves;
    amt += BK.other ? plain(BK.a.list) + `<div class="set many"><div><b>How many</b></div>${stepper('bl', BK.loaves)}${BK.logged || !BK.a.starter || was && !BK.recount ? '' : jarFor(BK.a.starter)}</div>` : table(BK.a) + (BK.split ? say('split', `Made as ${nBreads(parts(BK))}`) : '') + (BK.split ? '' : `<div class="set many"><div><b>How many breads</b></div>${stepper('bl', BK.loaves)}${BK.logged || was && !BK.recount ? '' : jarFor(BK.a.starter)}</div><div class="set"><div><b>Starter per bread</b>${BK.loaves > 1 ? `<br><span class="soft small">${BK.a.starter} g in total</span>` : ''}</div>${stepper('bs', `${per} g`)}</div>`);
    if (BK.a.starter) amt += BK.logged ? say('logged', 'Starter is logged as used') : was ? `<div class="set"><div>${BK.recount ? `<b>${BK.a.starter} g starter is logged when you go on</b>` : `<b>${+was.g} g starter already logged at ${hm(was.t)}</b>`}</div><button data-a="recount">${BK.recount ? 'It’s the same dough' : 'This is another dough'}</button></div>` : say('log', `${BK.a.starter} g starter is logged when you go on`);
  }
  if (s.id === 'ready' && !done.ready) extra += starterBox();
  const jar = s.jar ? restOf() : null;
  if ((s.foldwait || s.foldstep) && !done[s.id]) extra += foldWhen(D, tick, s);
  if (s.bulk && D.risen) extra += D.risen > now() ? say('risen', `Likely ready around ${when(D.risen)}`, `Counted from ${when(D.m0)}${D.coldH ? ', with the time in the fridge taken into account' : ''}. Start looking an hour before.${nightTip(D)}`) : say('risen', 'It should be ready by now', `It was due around ${when(D.risen)}, so look at the sample.${D.late ? ' If it has risen too far, go on straight away.' : ''}`);
  if (s.bulk) extra += lookTimer(D, tick, !!done.bulk);
  if (s.temp) extra += doughTemp(D, s);
  if (s.cold) { const t = D.shaped || Math.max(now(), !done.bulk && D.risen || 0); extra += say('bakewin', `Bake it between ${span(t + D.from * H, t + D.to * H)}`, BK.over || D.coldH ? 'Shorter than usual, because of ' + (BK.over ? 'how far it rose' : 'the time it already spent in the fridge') + '.' : ''); }
  if (s.chilled && BK.mode !== 'same' && D.shaped && !done[s.id]) extra += now() < D.bakeFrom ? say('bakewin', `The dough is best from ${when(D.bakeFrom)}`, 'You can bake it now, but it will be paler and milder.') : now() > D.bakeTo ? say('bakewin', 'Bake it as soon as you can', 'It has been in the fridge longer than planned. It may come out a little flatter.') : say('bakewin', `Ready to bake, until about ${when(D.bakeTo)}`);
  if ((s.cold || s.chilled) && BK.mode !== 'same' && !(s.chilled && done[s.id])) extra += BK.loaves > 1 ? `<div class="set"><div><b>Baking only one now?</b><br><span class="soft small">${BK.loaves > 2 ? 'The others' : 'The other'} can wait in the fridge for up to ${restH(1) >= 24 ? `${Math.floor(restH(1) / 12)} days` : `${restH(1) * 2} hours`}</span></div><button data-a="save">${BK.loaves > 2 ? 'Save the others' : 'Save the other'}</button></div>` : `<div class="set"><div><b>Not baking it yet?</b></div><button data-a="save">Save for later</button></div>`;
  if (s.kind === 'fold' && D.late) extra += say('late', 'The dough has been out a long time', 'If it is soft and full of bubbles, it has risen too far, and folding won’t bring it back. Go on to shaping, or bake it in a tin.');
  const ring = s.timer || ((s.foldwait || s.bulk) && !done[s.id] && tick);
  const T1 = !s.timer ? '' : `<div class="timer">${tick ? `<div>${s.tl ? `<b>${s.tl}</b>` : ''}<div class="num" data-end="${+tick}">${left(tick)}</div><span class="soft small">${ends(tick, isPhone(BK, s.id))}</span></div><button data-a="stop">Clear</button>` : `<div>${s.tl ? `<b>${s.tl}</b>` : ''}${opened.has('q-wheel') ? wheel(minsFor(s)) : `<button class="num len" id="len" data-a="wheel" aria-label="${minsFor(s)} minutes. Change it">${minsFor(s)} min<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 10l4-4 4 4M8 14l4 4 4-4"/></svg></button>`}</div>${startBtn("time", s.timer, minsFor(s))}`}</div>`;
  extra += T1;
  const bell = !(ring && !S.rang && !IPHONE) ? '' : trial ? `<div class="set"><div><b>Lock the phone now</b><br><span class="soft small">It rings in a moment</span></div><button data-a="notrial">Cancel</button></div>` : `<div class="set"><div><b>Try the bell with the screen off</b><br><span class="soft small">Tap, then lock the phone. It rings after 20 seconds</span></div><button data-a="trial">Try it</button></div>`;
  extra += bell;
  if (s.result) res += `<div class="pick">${resultsOf(BK).map(r => `<button data-a="res:${r[0]}" aria-pressed="${BK.res === r[0]}">${r[1]}</button>`).join('')}<textarea id="say-${slot}" rows="1" maxlength="600" placeholder="Your own notes" aria-label="Your own notes">${esc(BK.say)}</textarea></div>${BK.res && !BK.other ? (r => r ? say('res-' + r[0], nextRise(r), r[4]) : '')(Recipe.RESULTS.find(r => r[0] === BK.res)) : ''}${pics ? `<div class="phrow">${picBox(BK, 'bake')}</div>` : ''}${who && photosOf(BK).length ? `<div class="set"><div><b>Share in the Community</b></div><div class="seg" role="group" aria-label="Share in the Community">${[['no', 'No'], ['yes', 'Yes']].map(([k, t]) => `<button data-a="willshare:${k}" aria-pressed="${(k === 'yes') === !!BK.share}">${t}</button>`).join('')}</div></div>` : ''}`;
  const op = Recipe.options(s, BK), opts = op.length ? fold('odd', 'Not going to plan?', '', op.map(([k, t]) => `<button class="opt" data-a="odd:${k}">${t}</button>`).join('')) : '';
  const vid = s.vid ? `<a href="https://youtu.be/msqU-ylXWUs?t=${s.vid}">Watch how (${Math.floor(s.vid / 60)}:${String(s.vid % 60).padStart(2, '0')})</a>` : '';
  return `<div class="hero with"><div class="in">${sw}<div class="top"><span>${stepNo(L, i)}</span>${noteBtn()}<span>${done[s.id] ? 'Done ' + hm(done[s.id]) : BK.other ? makes(BK.loaves) : nBreads(BK.loaves, 1)}</span></div><div class="say"><h1>${s.title}</h1>${s.time ? `<p>${s.time}</p>` : ''}</div>${bakeArt.html(s, BK, slot, risenPart(D))}<div class="wide"><div class="bar" aria-hidden="true">${L.map((x, j) => x.sleep ? '' : `${x.bake && j && !L[j - 1].bake ? '<span class="cut"></span>' : ''}<i data-i="${j}" class="${j === i ? 'c' : done[x.id] ? 'd' : ''}${x.bake ? ' b' : ''}"></i>`).join('')}</div></div></div></div>
  ${(jar?.do || s.do).length ? `<section class="part"><div class="in">${list(jar ? jar.do : s.do)}${vid}</div></section>` : ''}
  ${part('Amounts', amt)}${jar?.body ? part(jar.label, jar.body, 'tint') : ''}${part((s.timer || s.foldwait) && extra.startsWith('<div class="timer">') ? 'Timer' : s.id === 'ready' ? 'Your starter' : s.temp && !s.bulk ? 'The dough' : s.foldstep ? '' : 'Times', extra, 'tint')}${part(BK.other ? 'How it went' : 'Your bread', res)}${s.used ? usedBox() : ''}${s.result ? nextBox() : ''}
  <section class="part"><div class="in"><div class="nav2"><button data-a="back" ${i ? '' : 'disabled'}>Back</button>${s.result ? '<button class="go" data-a="finish">Finish this bake</button>' : `<button class="go" data-a="next">${done[s.id] ? 'Next step' : s.kind === 'fold' ? 'Folded, go on' : 'Done, next step'}</button>`}</div>${s.kind === 'fold' && !done[s.id] ? '<button data-a="odd:more">Folded, but still soft</button>' : ''}${s.added && !done[s.id] ? '<button class="txt" data-a="unextra">Remove this step</button>' : ''}${done[s.id] ? '<button class="txt" data-a="untick">Mark this step as not done</button>' : ''}</div></section>
  ${BK.other ? '' : `<section class="part"><div class="in">${opts}${fold('all', 'All steps', '', `<ol class="all">${L.map((x, j) => `<li><button data-a="go:${j}" ${j === i ? 'aria-current="step"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" ${done[x.id] ? 'fill="currentColor"' : ''}/>${done[x.id] ? '<path d="M7 12.5l3.5 3.5L17 9" stroke="var(--bg)" stroke-width="2.6"/>' : ''}</svg><span>${x.title}${done[x.id] ? '<span class="soft small"> done</span>' : ahead(x, D)}</span></button></li>`).join('')}</ol>`)}</div></section>`}${saved}${endRow}`;
}
// The clock time a coming step is expected at. It moves with everything told along the way.
const ahead = (x, D) => { const t = x.foldstep ? !D.noFold && D.foldAt : x.bulk ? D.risen : null; return t && t > now() ? `<span class="soft small"> ${x.bulk ? 'until' : ''} about ${when(t)}</span>` : x.chilled && BK.mode !== 'same' && D.bakeFrom ? `<span class="soft small"> from ${when(D.bakeFrom)}</span>` : ''; };
// How far the dough should have risen by now, 0 to 1
const risenPart = D => (BK.done || {}).bulk ? 1 : D.risen && D.m0 ? Math.min(1, Math.max(0, (now() - D.m0) / (D.risen - D.m0))) : 0;
// The rest before the fold, with its timer (s.foldwait), and the fold itself, which only says something when it is early or can be skipped
function foldWhen(D, tick, s) {
  const n = D.folds, wait = s.foldwait, why = [n ? 'Counted from your last extra fold.' : '', D.tight ? 'Moved forward, so it comes before the dough has finished rising.' : ''].filter(Boolean).join(' ');
  const bits = !wait && (BK.a.more || []).some(x => x.k === 'bits'); if (bits && (D.noFold || n >= 3)) return say('fold', 'Fold it gently, just enough to get everything in');
  if (D.noFold) return say('fold', wait ? 'You can skip this rest and the next fold' : 'You can skip this fold', 'The dough is almost done rising, and folding now would knock the air out.');
  if (n >= 3) return say('fold', wait ? 'You can probably skip this rest and the next fold' : 'You can probably skip this fold', `It has had ${n} extra rounds. Only fold it if it has spread out flat.`);
  if (!wait) return D.foldAt > now() + 10 * 60e3 ? say('fold', `Fold it around ${hm(near(D.foldAt))}`) : '';
  if (!D.foldAt) return say('fold', BK.eve ? 'Fold it about 45 minutes after you made it round' : 'Fold it about 2 hours after you made it round');
  if (tick) return `<div class="timer"><div><b>Rest before the fold</b><div class="num" data-end="${+tick}">${left(tick)}</div><span class="soft small">${ends(tick, isPhone(BK, s.id))}</span></div><button data-a="stop">Clear</button></div>`;
  return D.foldAt > now() + 60e3 ? `<div class="timer"><div>${q('fold', 'Rest before the fold', why)}<div class="num">${lasts(minsTo(D.foldAt))}</div><span class="soft small">${ends(D.foldAt)}</span></div>${startBtn("until", Math.round(D.foldAt), minsTo(D.foldAt))}</div>` : say('fold', 'It has rested long enough, go on and fold it');
}
// The timer for the sample: it rings an hour before the dough is likely ready, and after that it is half an hour at a time. It follows the dough (reading)
const LOOK = 30, lookAt = D => D.risen && D.risen - H > now() + 60e3 ? Math.ceil((D.risen - H) / 300e3) * 300e3 : null;
function lookTimer(D, tick, done) {
  const at = lookAt(D), q = isPhone(BK, 'bulk');
  if (tick) return `<div class="timer"><div><b>Look at the sample</b><div class="num" data-end="${+tick}">${left(tick)}</div><span class="soft small">${ends(tick, q)}${!q && tick - now() > 4 * H ? '<br>Open the app once before then, so it can ring' : ''}</span></div><button data-a="stop">Clear</button></div>${q && at && Math.abs(at - tick) > 15 * 60e3 ? say('look', `Better to look around ${when(at)} instead`, 'Your iPhone still rings at the old time. Clear the timer and start a new one.') : ''}`;
  if (done || !D.risen) return '';
  return `<div class="timer"><div><b>${at ? 'Look at the sample' : 'Look now, and again in'}</b><div class="num">${lasts(at ? minsTo(at) : LOOK)}</div>${at ? `<span class="soft small">${ends(at)}</span>` : ''}</div>${at ? startBtn('until', at, minsTo(at)) : startBtn('time', LOOK, LOOK)}</div>`;
}
const nightTip = D => (h => h >= 23 || h < 6)(new Date(D.risen).getHours()) ? BK.eve ? ' Too early for you? Leave the bowl somewhere cooler overnight.' : ' Too late for you? Use “I have to stop for now” below and put it in the fridge.' : '';
// How warm the dough is inside, and what that does to the rest
function doughTemp(D, s) {
  const r = D.read, n = now(), up = D.risen > n;
  const row = `<div class="set"><div><b>Dough temperature</b><br><span class="soft small">${r ? `${deg(r.T)} at ${when0(r.t)}` : `Not measured, assuming ${deg(BK.dough)}`}</span></div><button data-a="dlg:dough">${r ? 'Measure again' : 'Add reading'}</button></div>`;
  if (!r) return row;
  let x = '';
  if (!s.bulk) x += up ? say('risen', `Risen enough around ${when(D.risen)}`, nightTip(D).trim()) : say('risen', 'It should have risen enough by now, look at the sample');
  if (D.warmAt && !(BK.done || {})[s.id]) x += say('warm', `Somewhere at 25 °C it would be around ${when(D.warmAt)} instead`, 'Take the glass along. Measure again in an hour or two, and the times follow.');
  if (r.T > 28) x += say('hot', 'That is too warm', 'Move it somewhere cooler, and look at the sample often.');
  return x + row;
}
const when0 = t => `${hm(t)}${dayDiff(t) === -1 ? ' yesterday' : dayDiff(t) ? ' ' + long(t) : ''}`;
// The page between making the dough and baking it
function asleep(D, s, sw = '') {
  const n = now(), h = new Date(n).getHours(), from = D.bakeFrom, ready = from && n >= from, morrow = from && dayDiff(from) > 0;
  const title = ready ? h >= 4 && h < 11 ? 'Good morning' : 'The dough is ready' : h < 4 || (h >= 18 && morrow) ? 'Good night' : morrow ? 'See you tomorrow' : 'See you later';
  const text = !from ? `The dough rises slowly in the fridge. Bake it after ${restH(0)} to ${restH(1)} hours.` : n > D.bakeTo ? 'It has slept long enough. Bake it as soon as you can.' : ready ? `Bake it before ${when(D.bakeTo)}.` : `The dough rises slowly in the fridge. Bake it between ${span(from, D.bakeTo)}.`;
  return `<div class="night"><div class="sky" aria-hidden="true"><img class="moon" src="art/night0.webp" alt="">${[[12, 9, 34, 2], [40, 5, 20, 4], [30, 19, 24, 3], [8, 30, 18, 4], [84, 33, 26, 3], [52, 25, 16, 4]].map(([x, y, w, i], k) => `<img class="star" style="left:${x}%;top:${y}%;width:${w * 2}px;animation-delay:${-k * 1.3}s" src="art/night${i}.webp" alt="">`).join('')}</div>
  ${sw && `<div class="in pickb">${sw}</div>`}<div class="in">${bakeArt.html(s, BK, slot, from ? Math.min(1, Math.max(0, (n - D.shaped) / (from - D.shaped))) : 0)}<div class="wide"><h1>${title}</h1><p>${text}</p></div><div class="nav2"><button data-a="back">Back</button><button class="go" data-a="next">${ready ? 'Let’s bake' : 'Go on to baking'}</button></div><button class="ghost" data-a="quit">End this recipe</button></div></div>`;
}
// The dough is paused in the fridge in the middle of the recipe
function chilled(D, s, sw = '') {
  const t = BK.cold.t, by = t + Math.max(12 * E.chill(), 24 * E.chill() - D.coldH) * H, h = D.leftH == null ? null : Math.round(D.leftH * 2) / 2, before = !(BK.done || {}).bulk;
  return `<div class="hero with"><div class="in">${sw}<div class="top"><span>Paused</span><span>${nBreads(BK.loaves, 1)}</span></div><div class="say"><h1>The dough is in the fridge</h1></div>${bakeArt.cold(s, BK, slot)}<div class="wide"><p>${now() > by ? 'It has been there a long time. Go on as soon as you can.' : `Go on before ${when(by)}.`}</p><div class="row"><button class="go" data-a="warm">I took it out</button></div></div></div></div>
  <section class="part"><div class="in">${list(['Cover it well', ...(before && BK.done?.sample ? ['Put the glass in the fridge too'] : []), !before ? 'It has risen, so shape it straight from the fridge' : h == null ? 'It rises very slowly in there' : h < .75 ? 'Probably risen enough by now, check it when you take it out' : `It needs about ${h} more hours once it is out`])}</div></section>
  ${part('Times', `<div class="set"><div><b>In the fridge since</b></div>${stepper('cold', `${dayDiff(t) ? dname(t) + ' ' : ''}${hm(t)}`)}</div><div><b>Next:</b> ${s.title}</div>`, 'tint')}${endRow}`;
}
const left = t => { const d = Math.max(0, Math.ceil((t - now()) / 1000)); return d ? (d >= 3600 ? Math.floor(d / 3600) + ':' + String(Math.floor(d % 3600 / 60)).padStart(2, '0') : Math.floor(d / 60)) + ':' + String(d % 60).padStart(2, '0') : 'Time’s up'; };

// Change only what is different, so nothing blinks and buttons stay the same buttons
const keyOf = n => n.nodeName + (n.id || n.dataset?.k || '');
function sync(a, b) {
  if (a.dataset?.own && a.dataset.own === b.dataset?.own) { a.dataset.p = b.dataset.p; return; } // bake.js looks after what is inside
  if (a.isEqualNode(b)) { if (a.nodeName === 'INPUT') setVal(a, b); else if (a.firstElementChild) a.querySelectorAll('input').forEach((x, i) => setVal(x, b.querySelectorAll('input')[i])); return; }
  if (a.nodeType !== 1) { a.nodeValue = b.nodeValue; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.nodeName === 'INPUT') setVal(a, b); else kids(a, b);
}
const setVal = (a, b) => { const v = b.getAttribute('value') || ''; if (a.value !== v && a !== document.activeElement) a.value = v; };
function kids(a, b) {
  const want = [...b.childNodes];
  want.forEach((w, i) => {
    const h = a.childNodes[i];
    if (!h) a.append(w);
    else if (keyOf(h) === keyOf(w)) sync(h, w);
    else { const m = (w.id || w.dataset?.k) && [...a.childNodes].slice(i + 1).find(x => keyOf(x) === keyOf(w)); a.insertBefore(m || w, h); if (m) sync(m, w); }
  });
  while (a.childNodes.length > want.length) a.lastChild.remove();
}
function patch(el, html) { const x = document.createElement('template'); x.innerHTML = html; kids(el, x.content); }
// Whatever is under the finger stays there, even when something above it grows or shrinks
let tap = null;
function hold() {
  const el = tap?.isConnected && $('app').contains(tap) ? tap : [...$('app').querySelectorAll('section,.set,li,button')].find(x => x.getBoundingClientRect().top >= 0);
  if (!el || scrollY < 1) return () => {};
  const y = el.getBoundingClientRect().top, a = el.dataset.a;
  return () => { const e = el.isConnected && el.dataset.a === a ? el : a && document.querySelector(`#app [data-a="${CSS.escape(a)}"]`), d = e ? e.getBoundingClientRect().top - y : 0; if (Math.abs(d) >= 1) scrollBy({ top: d, behavior: 'instant' }); };
}

let still = false, begun = 0; // no redraw while a tapped link is being followed; a double tap must not start two, or clear what it just started
function render() { E.fridge = S.fridge;
  if (still) return;
  if (!ready && !EV.length && !note && !gate) return;
  const f = document.activeElement; if (f?.id === 'bake' || f?.id?.startsWith('su-')) return;
  const id = f?.id, act = f?.dataset?.a;
  const keep = hold();
  patch($('note'), note ? `<div class="in" style="padding-block:12px"><p class="warn">${esc(note)}</p></div>` : '');
  document.body.toggleAttribute('data-gate', !!gate);
  if (gate) patch($('app'), gatePage()); else if (ready || EV.length) patch($('app'), tab === 'starter' ? starter() : tab === 'community' ? community() : recipe());
  for (const t of ['starter', 'recipe', 'community']) document.documentElement.dataset.page = tab, tab === t ? $('tab-' + t).setAttribute('aria-current', 'page') : $('tab-' + t).removeAttribute('aria-current');
  { const s = !gate && tab === 'recipe' && BK && !BK.cold ? (L => L[Math.min(BK.i, L.length - 1)])(Recipe.steps(BK, BK.a, E)) : null; document.documentElement.dataset.half = s?.sleep ? 'night' : s?.bake ? 'bake' : ''; } // baking day has its own colours
  { const c = getComputedStyle($('app').querySelector('.night, .hero') || document.body).backgroundColor, m = document.querySelector('meta[name=theme-color]'); if (m && m.content !== c) m.content = c; } // behind the clock: the same colour as the top of the page
  keep(); drawTalk(); window.jarPlay?.arm(); window.bakeArt?.arm();
  if (f?.isConnected && f.id === (id || '') && f.dataset?.a === act) return;
  if (id && $(id)) $(id).focus({ preventScroll: true }); else if (act) document.querySelector(`#app [data-a="${CSS.escape(act)}"]`)?.focus({ preventScroll: true });
}
const go = t => { tab = t; if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t); render(); scrollTo(0, 0); };

// ---------- how long the timer runs: a wheel that starts on the recipe's own time. `mins` is what was picked, until the timer starts or the step is left
let mins = null; const ROW = 44, MAX = 180;
// Going to Shortcuts and back can reload the page, so what was picked is also kept with the bake (bake.pick) until the timer starts or the step is left
const minsFor = s => mins ?? (BK?.pick?.id === s.id ? BK.pick.m : s.timer);
const keepPick = (s, m) => { if (s?.timer && m !== (BK.pick?.id === s.id ? BK.pick.m : s.timer)) saveB({ pick: { id: s.id, m } }); };
const noPick = () => { mins = null; if (BK?.pick) BK = BKS[slot] = { ...BK, pick: null }; };
document.addEventListener('visibilitychange', () => { if (document.hidden && mins != null && ready && BK) { const L = Recipe.steps(BK, BK.a, E); keepPick(L[Math.min(BK.i, L.length - 1)], mins); } });
const wheel = v => `<div class="wheel" id="wheel" tabindex="0" role="slider" aria-label="Minutes" aria-valuemin="1" aria-valuemax="${MAX}" aria-valuenow="${v}">${Array.from({ length: MAX }, (_, i) => `<div class="num">${i + 1} min</div>`).join('')}</div>`;
const onWheel = w => Math.max(1, Math.min(MAX, Math.round(w.scrollTop / ROW) + 1));
document.addEventListener('scroll', e => { if (e.target.id !== 'wheel') return; mins = onWheel(e.target); if ($('clockgo')) $('clockgo').href = clockUrl(mins); e.target.setAttribute('aria-valuenow', mins); }, true);
// ---------- the iPhone's own timer, through the shortcut SundayLoaf.shortcut
// On an iPhone "App + iPhone" starts that one, and it rings also during a video. The countdown here runs along with the same minutes but makes no
// sound: bake.phone[id] is the end time the iPhone rings at. A web page can't see whether the shortcut worked or which apps are installed, can't stop
// the iPhone's timer, and the shortcut's Start Timer takes no name (iOS 27.3). settings.clock: true = App + iPhone, 'app' = App only, else ask.
// The first choice is remembered and Settings changes it or sets up again. gotApp = "Get it" tapped; tapping "Add it" counts as set up.
// Inside Claude only web links open, so there the link goes by timer.html on the website, which starts the shortcut
const SITE = 'https://alecandreev.github.io/sunday-loaf/', IPHONE = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const clockUrl = m => cloud ? `${SITE}timer.html#${m}` : `shortcuts://run-shortcut?name=SundayLoaf&input=text&text=${m}`;
// How long a timer will run, never a clock time in the big figures: 9:20 looked like 9 minutes and 20 seconds
const lasts = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
const minsTo = t => Math.max(1, Math.round((t - now()) / 60e3));
const isPhone = (b, id) => !!b?.timers?.[id] && b.phone?.[id] === b.timers[id];
const ends = (t, q) => `Ends at ${hm(t)}${q ? '<br>Your iPhone rings' : ''}`;
// The first "Start timer" on an iPhone asks which of the two. Not set up yet: "App + iPhone" goes by the setup first
const isSet = () => S.gotApp && S.gotCut;
const startBtn = (a, k, m) => IPHONE && S.clock === true ? `<a class="btn" id="clockgo" href="${clockUrl(m)}" data-a="${a}:${k}">Start timer</a>` : `<button data-a="${a}:${k}">Start timer</button>`;
const SETUP = { clock: true, gotApp: true, gotCut: true };
function openTimer(m) {
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${lasts(m)} timer</h2>
  <div class="ways"><div class="way">${isSet() ? `<a class="btn go" href="${clockUrl(m)}" data-a="time:${m}">App + iPhone</a>` : `<button type="button" class="go" data-a="setup:${m}">App + iPhone</button>`}<span class="soft small">“Shortcuts” app required.</span></div>
  <div class="way"><button type="button" data-a="time:${m}:app">App only</button><span class="soft small">It won’t ring if you watch a video.</span></div></div>
  <p class="soft small" style="text-align:center">You can change it later in Settings.</p>
  <button type="button" class="quiet" data-a="close">Cancel</button></form>`;
  draft = null; if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true });
}
function openClock(m, again) {
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>Let your iPhone ring</h2><p class="soft">Only the first time. After this, Start timer is one tap.</p>
  ${!again && S.gotApp ? '' : `<div class="set"><div><b>Get Apple’s Shortcuts app</b><br><span class="soft small">Free. Skip this if you have it</span></div><a class="btn" href="https://apps.apple.com/app/shortcuts/id915249334" data-a="got:app">Get it</a></div>`}
  ${!again && S.gotCut ? '' : `<div class="set"><div><b>Add the shortcut</b><br><span class="soft small">Open the file, then tap Add Shortcut. It can take a few seconds</span></div><a class="btn" href="${SITE}SundayLoaf.shortcut" data-a="got:cut">Add it</a></div>`}
  <div class="btns">${m ? `<a class="btn go" href="${clockUrl(m)}" data-a="time:${m}">Start ${m} min timer</a>` : '<button type="button" class="go" data-a="ring:done">Done</button>'}<button type="button" data-a="close">Cancel</button></div></form>`;
  draft = null; if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true });
}
// ---------- timers that ring
// A phone puts a web page to sleep when its screen turns off, but not a sound that is already playing. So starting a timer starts
// one long sound: silence until the time is up, then the bell. It is made here, no sound file. Only a tap may start it.
let track = null, cue = 0, from = 0, trial = null, alarm = null, lock = null;
const RATE = 8000, RING = 60;
const running = () => [...(trial ? [{ k: '', id: 'trial', t: trial.t }] : []), ...SLOTS.flatMap(k => { const b = BKS[k]; return b && !b.hold && !b.cold ? Object.entries(b.timers || {}).filter(([id, t]) => !foldDone(b, id) && (!b.done?.[id] || rings(b, id, +t))).map(([id, t]) => ({ k, id, t: +t, q: isPhone(b, id) })) : []; })];
// A timer someone started keeps going, also when its step is ticked off by accident. The rest before a fold is over once the fold is done
const rings = (b, id, t) => t > now() - 10 * 60e3 && !foldDone(b, id);
const foldDone = (b, id) => !!(b.done || {})[id === 'rest3' ? 'fold' : id === 'bulk' ? (b.done?.divide ? 'divide' : 'shape') : /^x\d+r$/.test(id) ? id.slice(0, -1) : ''];
let bell = null, hush1 = null;
function bellPcm() {
  const p = new Int16Array(RATE * 3);
  [[0, 1318], [.17, 1568], [.34, 2093], [.8, 1318], [.97, 1568], [1.14, 2093]].forEach(([d, f]) => [[1, .42], [1.5, .1]].forEach(([m, v]) => {
    for (let i = 0, o = Math.round(d * RATE); i < RATE * .9; i++) p[o + i] += 32767 * v * Math.min(1, i / 40) * Math.exp(-i / RATE * 6) * (1 - i / (RATE * .9)) * Math.sin(2 * Math.PI * f * m * i / RATE) * .8;
  }));
  return new Blob([p]);
}
function wav(lead) { // the same second of silence again and again, so hours of it take no room
  bell ||= bellPcm(); hush1 ||= new Blob([new Int16Array(RATE)]); const n = (lead + RING) * RATE * 2, h = new DataView(new ArrayBuffer(44)), w = (o, t) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); h.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, RATE, true); h.setUint32(28, RATE * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, n, true);
  return new Blob([h.buffer, ...Array(lead).fill(hush1), ...Array(RING / 3).fill(bell)], { type: 'audio/wav' });
}
function sound() {
  const n = now(), x = alarm && !alarm.q && n - alarm.t < RING * 1e3 ? alarm : running().filter(x => !x.q && x.t > n && x.t - n < 4 * H).sort((a, b) => a.t - b.t)[0];
  if (!x) { cue = 0; track?.pause(); return; }
  if (!track) { track = new Audio(); track.addEventListener('ended', () => { cue = 0; sound(); }); }
  if (cue !== x.t) {
    const lead = Math.max(0, Math.ceil((x.t - n) / 1000)); cue = x.t; from = lead ? x.t - lead * 1e3 : n; if (track.src) URL.revokeObjectURL(track.src); track.src = URL.createObjectURL(wav(lead));
    try { const s = x.id === 'trial' ? 'Bell test' : ringName(x), m = navigator.mediaSession; m.metadata = new MediaMetadata({ title: s, artist: 'Rings at ' + hm(x.t), album: 'Sunday Loaf', artwork: [{ src: new URL('icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }] }); for (const k of ['pause', 'stop']) m.setActionHandler(k, () => alarm ? hush() : track.play().catch(() => {})); } catch {}
  }
  const at = (n - from) / 1000; if (at > 1.5 && Math.abs(track.currentTime - at) > 1.5) try { track.currentTime = at; } catch {}
  if (track.paused) track.play()?.catch(() => {});
}
const ringName = x => x.id === 'trial' ? 'The bell works' : Recipe.steps(BKS[x.k], BKS[x.k].a, E).find(s => s.id === x.id)?.up;
document.addEventListener('pointerdown', () => { if (ready && (alarm || running().length)) sound(); }, true);
function checkTimers() {
  if (!ready) return; const due = running().filter(x => x.t <= now() && now() - x.t < 12 * H), up = due.find(x => !x.q) || due[0];
  if (alarm && !running().some(x => x.k === alarm.k && x.id === alarm.id && x.t === alarm.t)) quietNow();
  if (alarm && !(alarm.q && up && !up.q) || !up) return; // one that rings goes before a silent one
  const s = ringName(up); if (!s) return; alarm = up;
  if (up.id === 'trial') saveS({ rang: { late: now() - up.t, off: document.hidden, at: track ? Math.round(track.currentTime * 10) / 10 : null, on: !!track && !track.paused } });
  $('alarm').innerHTML = `<div class="ring" role="alert"><div><b>Time’s up</b><br><span>${esc(s)}</span></div><button data-a="quiet">OK</button></div>`; sound();
}
function quietNow() { alarm = null; $('alarm').innerHTML = ''; }
function hush() { const x = alarm; if (!x) return; quietNow(); if (x.id === 'trial') { trial = null; sound(); render(); } else endTimer(x.k, x.id); }
const putTimers = (k, timers) => { const b = BKS[k]; if (!b) return; BKS[k] = { ...b, timers }; if (slot === k) BK = BKS[k]; store.set('state/' + k, BKS[k]); render(); };
function endTimer(k, id) { const d = { ...BKS[k]?.timers }; delete d[id]; putTimers(k, d); sound(); awake(); }
function startTimer(s, t, phone) { if (phone) { BK = BKS[slot] = { ...BK, phone: { ...BK.phone, [s.id]: t } }; } putTimers(slot, { ...BK.timers, [s.id]: t }); sound(); awake(); }
// For the short waits the screen stays on, so the bell can be heard
async function awake() {
  const want = !document.hidden && running().some(x => !x.q && x.t > now() && x.t - now() < 21 * 60e3);
  try { if (want && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null); } else if (!want && lock) { await lock.release(); lock = null; } } catch { lock = null; }
}
// ---------- a photo of the bread
// Made small on the phone before it is saved: at most 1200 px and about 100 kB, where the camera's own is 2 to 5 MB. Drawing it again also leaves out where it was taken.
// In Claude it is an asset of the artifact. On the website it is in the account, or in this browser (IndexedDB) without one. A bake and a bread only hold its id
// A bread has room for two, the shape and the crumb: `photo` and `photo2`. They are fields of their own, so one added on each of two phones are both kept
const PH = ['photo', 'photo2'], photosOf = b => PH.map(k => b?.[k]).filter(Boolean);
let pics = null, picBusy = null; const PURL = {}, PMAX = 100e3;
const picDb = () => new Promise((ok, no) => { const r = indexedDB.open('sunday-loaf', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const picDo = async (mode, fn) => { const d = await picDb(); try { return await new Promise((ok, no) => { const t = d.transaction('photos', mode), q = fn(t.objectStore('photos')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
const picSrc = { put: (b, id) => picDo('readwrite', o => o.put(b, id)), get: id => picDo('readonly', o => o.get(id)), del: id => picDo('readwrite', o => o.delete(id)) };
const blobPics = P => ({ put: async b => { const id = rid(); await P.put(b, id); PURL[id] = URL.createObjectURL(b); return id; }, del: id => P.del(id), get: id => P.get(id),
  url: id => { if (PURL[id] === undefined) { PURL[id] = ''; P.get(id).then(b => { if (b) { PURL[id] = URL.createObjectURL(b); picShow(); } }).catch(() => setTimeout(() => { delete PURL[id]; }, 15e3)); } return PURL[id]; } });
const cloudPics = A => ({ put: async b => (await A.upload(b)).id, del: id => A.delete(id), url: id => '/_blob/' + encodeURIComponent(id) });
async function shrink(file) {
  let im; try { im = await createImageBitmap(file); } catch { const u = URL.createObjectURL(file); try { im = new Image(); im.src = u; await im.decode(); } finally { URL.revokeObjectURL(u); } }
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, c = document.createElement('canvas'), x = c.getContext('2d'); let out, side = 0;
  for (const [px, q] of [[1200, .74], [1200, .64], [1080, .6], [960, .56], [800, .5], [640, .45]]) {
    if (px !== side) { const k = Math.min(1, px / Math.max(w, h)); side = px; c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); }
    const as = t => new Promise(ok => c.toBlob(ok, t, q)); out = await as('image/webp'); if (out?.type !== 'image/webp') out = await as('image/jpeg'); // Safari can't write WebP
    if (!out) throw Error('canvas'); if (out.size <= PMAX) break;
  }
  im.close?.(); return out;
}
const picImg = id => { const u = pics.url(id); return u ? `<img src="${esc(u)}" alt="Your bread" loading="lazy">` : ''; };
const CAM = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A1.5 1.5 0 0 1 4.500 7H8l1.500-2.500h5L16 7h3.500A1.500 1.500 0 0 1 21 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z"/><circle cx="12" cy="12.800" r="3.300"/></svg>';
// The two photos, and a button for the first free place
function picBox(b, at) {
  if (!pics) return ''; const off = picBusy ? ' disabled' : '', free = PH.find(k => !b[k]), busy = `<button type="button" class="addpic" disabled>${CAM}Saving the photo…</button>`;
  return PH.map(k => { const id = b[k], me = `${at}:${k}`; if (picBusy === me) return busy; if (!id) return k === free ? `<button type="button" class="addpic" data-a="pic:${me}"${off}>${CAM}${photosOf(b).length ? 'Add another photo' : 'Add a photo'}</button>` : '';
    return `<div class="set photo">${at === 'dlg' ? `<span class="thumb">${picImg(id)}</span>` : `<button type="button" class="thumb" data-a="see:${esc(id)}" aria-label="See the photo">${picImg(id)}</button>`}<div class="row"><button type="button" data-a="pic:${me}"${off}>Change</button><button type="button" data-a="nopic:${me}"${off}>Remove</button></div></div>`; }).join('');
}
function picShow() { render(); if (draft && $('ph')) { $('ph').innerHTML = picBox(draft, 'dlg'); if (['share', 'post'].includes(draft.kind) && photosOf(draft).length) $('err').textContent = ''; $('dlg').querySelector('[type=submit]').disabled = !!picBusy?.startsWith('dlg'); } }
// A photo nothing points at any more is deleted a little later, so Undo still has it
const picDrop = id => id && setTimeout(() => { if (photosOf(draft).includes(id)) return picDrop(id); if (![...SLOTS.map(k => BKS[k]), ...BREADS, ...TRASH, ...RECS].some(x => photosOf(x).includes(id))) { const u = PURL[id]; delete PURL[id]; if (u) URL.revokeObjectURL(u); pics.del(id).catch(() => {}); } }, 20e3);
const setPic = (k, f, id) => { BKS[k] = { ...BKS[k], [f]: id }; if (k === slot) BK = BKS[k]; store.set('state/' + k, BKS[k]); };
const picIn = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true, id: 'pic' }); document.body.append(picIn);
picIn.addEventListener('change', async () => {
  const f = picIn.files[0], [at, ph] = picIn.dataset.at.split(':'), k = slot, t = BK?.t, d = draft; picIn.value = ''; if (!f || picBusy || !pics) return; picBusy = picIn.dataset.at; picShow();
  let id = null, b; try { b = await shrink(f); } catch { toast('That picture can’t be opened. Try another one.'); }
  if (b) try { id = await pics.put(b); } catch (e) { toast(e?.code === 'quota_or_state' || e?.name === 'QuotaExceededError' ? 'There is no room for more photos' : 'The photo was not saved. Try again.'); }
  picBusy = null;
  if (id && at === 'dlg') { if (draft === d) { picDrop(d[ph]); d[ph] = id; } picDrop(id); }
  else if (id) { const done = BREADS.find(x => x.started === t); if (BKS[k]?.t === t) { picDrop(BKS[k][ph]); setPic(k, ph, id); } else if (done) { picDrop(done[ph]); putBread({ ...done, [ph]: id }); } else picDrop(id); } // the bake may be finished while it was saving
  picShow();
});
function seePic(id) { draft = null; $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>Your bread</h2><div class="big">${picImg(id)}</div><div class="btns"><button type="button" class="go" data-a="close">Close</button></div></form>`; if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true }); }

// ---------- dialogs
const dt = t => E.ymd(t) + 'T' + hm(t);
// Bread Results: every finished bread with how it came out and what went in, in grams per bread. A dough shared by two breads is saved whole
// A dough can be made into several breads, and some of them saved: `parts` is how many it was made into. Older bakes don't have it
const parts = b => b.parts || (b.loaves > 1 ? b.loaves : b.split || b.kept && b.a?.flour >= 1.5 * (b.mine?.flour || 400) ? 2 : 1), MOST = 12;
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], nBreads = (n, up) => { const t = n === 1 ? 'one bread' : `${NUM[n] || n} breads`; return up ? t[0].toUpperCase() + t.slice(1) : t; };
const moreSaid = b => moreEach(b).map(x => `${x.g ? `${gr(x.g)} g ` : ''}${low(x.n)}`).join(', '), moreEach = b => (b.a?.more || []).map(x => ({ ...x, g: x.g / parts(b) })), whole = b => { const g = each(b, 'whole'); return (g ? `<p class="soft small">${g} g of the flour is whole wheat</p>` : '') + (b.a?.more?.length ? `<p class="soft small">With ${moreText(moreEach(b))}</p>` : ''); }, each = (b, k) => Math.round((b.a?.[k] || 0) / parts(b)), came = b => resultsOf(b).find(r => r[0] === b.res);
function resultsOf(b) { return b.other ? [['good', 'It turned out well', 0], ['mid', 'It can be better', 0]] : Recipe.RESULTS; }
// In the list a result is a few words, and the "?" has all of it. Own words are summed up by Claude in notes/<bake>.short; until then the first words stand in
const SHORT = { good: 'Good', under: 'Dense', over: 'Flat', hot: 'Holes at the top', mid: 'Can be better' };
function brief(b, own) { const n = NOTES.find(n => n.id === b.id); if (n?.short && n.of === own) return n.short; return own.length <= 28 ? own : own.slice(0, 28).replace(/\s+\S*$/, '') + '…'; }
const bin = () => { const L = TRASH.filter(b => now() - b.del < KEEP); return L.length ? `<details class="bin" data-k="bin" ${opened.has('bin') ? 'open' : ''}><summary>Deleted breads (${L.length})</summary><p class="soft small">You can put a bread back for 30 days.</p>${L.map(b => `<div class="set"><div>${pday(b.t)}</div><button data-a="unbin:${esc(b.id)}">Put back</button></div>`).join('')}</details>` : ''; };
function breadLog() {
  const good = BREADS.filter(b => b.res === 'good').length, row = b => {
    const c = came(b), own = (b.say || '').trim(), sum = c ? SHORT[c[0]] + (own ? `: ${brief(b, own)}` : '') : brief(b, own), full = [c && !b.other && c[1], own && esc(own)].filter(Boolean).join('<br>');
    return `<li class="${b.res === 'good' ? 'good' : ''}${photosOf(b).length && pics ? ' pic' : ''}"><time>${pday(b.t)}</time><div>${b.other ? `<b>${esc(b.mine.title)}</b><p class="soft small">${b.loaves > 1 ? makes(b.loaves) + ': ' : ''}${moreText(b.a.list)}</p>` : ''}${b.other ? '' : `${b.loaves > 1 ? `<p class="soft small">${nBreads(b.loaves, 1)}, each with</p>` : ''}<div class="used">${['flour', 'water', 'starter'].map(k => `<div><b>${each(b, k)} g</b><span>${k}</span></div>`).join('')}</div>${whole(b)}${b.mine?.title ? `<p class="soft small">${esc(b.mine.title)}</p>` : ''}`}${sum ? say('br-' + b.id, esc(sum), full) : ''}${!who ? '' : b.shared ? `<button class="txt" data-a="unshare:${esc(b.id)}">Stop sharing</button>` : `<button style="justify-self:start" data-a="share:${esc(b.id)}">Share</button>`}</div><button data-a="bread:${esc(b.id)}">Edit</button>${photosOf(b).length && pics ? `<span class="thumbs">${photosOf(b).map(id => `<button class="thumb" data-a="see:${esc(id)}" aria-label="See the photo">${picImg(id)}</button>`).join('')}</span>` : ''}</li>`; };
  return fold('breads', 'Bread Results', BREADS.length ? `${BREADS.length} bake${BREADS.length > 1 ? 's' : ''}${good ? `, ${good} good` : ''}` : 'Nothing yet', (BREADS.length ? `<ul class="tl log breads">${BREADS.slice(0, allBreads ? 120 : 6).map(row).join('')}</ul>${BREADS.length > 6 && !allBreads ? '<button data-a="allbreads">Show older</button>' : ''}` : '<p class="soft">Every bread you finish in the recipe is saved here, with how it turned out and what you used.</p>') + bin());
}
function openBread(b) {
  if (!b) return; draft = { kind: 'bread', id: b.id, photo: b.photo || null, photo2: b.photo2 || null }; const two = parts(b) > 1, num = (k, l) => `<label>${l} (g)<input name="${k}" type="number" inputmode="numeric" min="0" max="2000" step="1" value="${each(b, k)}"></label>`;
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${b.other ? esc(b.mine.title) : 'Bread'} from ${pday(b.t)}</h2>
  <label>How it turned out<select name="res"><option value="">Not chosen</option>${resultsOf(b).map(r => `<option value="${r[0]}"${b.res === r[0] ? ' selected' : ''}>${r[1]}</option>`).join('')}</select></label>
  <label>In your own words<textarea name="say" rows="2" maxlength="600">${esc(b.say)}</textarea></label><div id="ph">${picBox(b, 'dlg')}</div>
  ${b.other ? '' : `<div class="three">${num('flour', 'Flour')}${num('water', 'Water')}${num('starter', 'Starter')}</div>${two ? '<p class="soft small">Grams for one bread.</p>' : ''}`}<p id="err" class="small" style="color:var(--red)" role="alert"></p>
  <div class="btns"><button class="go" type="submit" value="ok">Save</button><button type="button" class="bad" data-a="delbread">Delete</button><button type="button" data-a="close">Cancel</button></div></form>`;
  if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true });
}
const bare = ({ id, ...r }) => r, putBread = b => { const old = [...BREADS, ...TRASH].find(x => x.id === b.id); setBreads([...BREADS, ...TRASH].filter(x => x.id !== b.id).concat(b)); store.set('bakes/' + b.id, bare(b)); if (who) { if (b.shared && !b.del) postBread(b, old); else if (old?.shared && !old.del) dropPost('feed', b.id, [...photosOf(old), ...photosOf(b)]); } render(); };
function saveBread(f) {
  const b = BREADS.find(x => x.id === draft.id); if (!b) return closeDlg(); const a = { ...b.a }, ph = Object.fromEntries(PH.filter(k => draft[k] || b[k]).map(k => [k, draft[k]]));
  if (!b.other) for (const k of ['flour', 'water', 'starter']) { const g = Math.round(+f[k]); if (f[k] === '' || !(g > 0)) return $('err').textContent = 'Write how many grams of flour, water and starter.'; if (g !== each(b, k)) a[k] = g * parts(b); }
  if (!b.other) { if (a.whole > a.flour) a.whole = a.flour; a.pct = Math.round(a.starter / a.flour * 1000) / 10; } closeDlg();
  // The answer on the newest bread sets how long the next one rises, so a changed answer moves that too
  const n = { ...b, a, res: f.res || null, say: f.say.trim(), ...ph }, d = b.id === lastBread()?.id ? (came(n)?.[2] || 0) - (came(b)?.[2] || 0) : 0, was = S.adj || 0, adj = Math.max(-20, Math.min(20, was + d));
  if (!photosOf(n).length) delete n.shared;
  putBread(n); for (const k of PH) if (n[k] !== b[k]) picDrop(b[k]); if (adj !== was) saveS({ adj });
  toast(adj === was ? 'Changed' : `Changed. The next bread rises ${adj > was ? 'longer' : 'shorter'}`, () => { putBread(b); if (adj !== was) saveS({ adj: was }); });
}
// The starter logged for this bread, if no other bread was made with it. After a later feed the jar is known again, so putting it back changes nothing
const usedHere = () => BK?.logged && !otherUsed().includes(BK.usedId) && EV.find(e => e.id === BK.usedId && e.kind === 'used') || null;
const canReturn = u => u && u.g > 0 && !EV.some(e => (e.kind === 'feed' || e.kind === 'start') && e.t > u.t);
function open(kind, ev, vals) {
  const p = E.plan(EV, eff(), now()), x = p.steps[0], sug = ev || (p.short != null && x?.now ? { kept: Math.round(p.short), flour: topUp(p), water: wet(topUp(p)) } : x?.seed ? { kept: p.st.jar >= 5 && p.st.jar < x.seed ? Math.round(p.st.jar) : x.seed, flour: x.add, water: x.water } : { kept: 25, flour: 25, water: wet(25) });
  const k = ev ? ev.kind : kind, v = vals || {}, val = (n, d) => esc(v[n] ?? d ?? '');
  const num = (n, l, d) => `<label>${l}<input id="f-${n}" name="${n}" type="number" inputmode="numeric" min="0" max="2000" step="1" value="${val(n, d)}"></label>`;
  draft = { kind, id: ev?.id };
  const ask = kind === 'quit', tmp = kind === 'dough', jr = kind === 'jar';
  const title = ask ? 'End this recipe?' : tmp ? 'How warm is the dough inside?' : jr ? 'How warm is the starter?' : ev ? { feed: 'Fed the starter', used: 'Used some starter', start: 'Where you started', in: 'Into the fridge', out: 'Out of the fridge' }[k] : k === 'feed' ? 'What did you feed it?' : 'How much did you use?';
  // The heading takes the focus, so no keyboard or calendar opens until a field is tapped
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${title}</h2>
  ${ask ? `<p>${SLOTS.filter(live).length > 1 ? `This is the bread at “${breadName(BK)}”. ` : ''}Its steps and timers are cleared, and it isn’t added to your Bread Results.</p>${canReturn(usedHere()) ? `<fieldset><legend>Where are the ${+usedHere().g} g of starter?</legend>${[['gone', 'Used in the dough'], ['jar', 'Still in the jar']].map(([v, t], i) => `<label class="opt"><input type="radio" name="starter" value="${v}"${i ? '' : ' checked'}>${t}</label>`).join('')}</fieldset>` : '<p>Your Diary stays as it is.</p>'}` : k === 'feed' ? `<div class="three">${num('kept', 'Kept (g)', sug.kept)}${num('flour', 'Flour (g)', sug.flour)}${num('water', 'Water (g)', sug.water)}</div>${ev ? '' : `<label>How warm is it now? (°C)<input id="f-T" name="T" type="number" inputmode="decimal" min="10" max="35" step="any" value="${esc(v.T ?? (S.jar?.pre && now() - S.jar.t < 3 * H ? S.jar.T : ''))}"><span class="soft small">Leave it empty if you haven’t measured it.</span></label>`}` : tmp ? `<label>Temperature in the middle (°C)<input id="f-T" name="T" type="number" inputmode="decimal" min="5" max="40" step="any" value="${val('T', BK.temps?.length ? BK.temps[BK.temps.length - 1].T : '')}"></label>` : jr ? `<p>${jarWarm(p)[1]}.</p><label>New temperature in the middle (°C)<input id="f-T" name="T" type="number" inputmode="decimal" min="10" max="35" step="any"></label>${feedDue(p) ? `<fieldset><legend>When did you measure it?</legend>${[['after', 'After adding flour and water'], ['before', 'Before the feed']].map(([v, t], i) => `<label class="opt"><input type="radio" name="fed" value="${v}"${i ? '' : ' checked'}>${t}</label>`).join('')}</fieldset>` : '<p class="soft small">Best an hour or more after a feed. Right after one you mostly measure the water, so that only counts for that feed.</p>'}` : k === 'used' || k === 'start' ? num('g', 'Starter (g)', ev ? ev.g : p.need) : ''}
  ${ask || jr ? '' : `<label>${k === 'start' ? 'Last fed' : 'When'}<input id="f-t" name="t" type="datetime-local" max="${dt(now() + 60e3)}" value="${val('t', ev ? dt(ev.t) : '')}">${ev ? '' : '<span class="soft small">Leave it empty for right now.</span>'}</label>`}<p id="err" class="small" style="color:var(--red)" role="alert"></p>
  <div class="btns"><button class="go" type="submit" value="ok">${ask ? 'End the recipe' : 'Save'}</button>${ev ? '<button type="button" class="bad" data-a="del">Delete</button>' : ''}${tmp && BK.temps?.length ? '<button type="button" class="bad" data-a="undough">Remove last</button>' : ''}${jr && S.jar ? '<button type="button" data-a="unjar">Same as the kitchen</button>' : ''}<button type="button" data-a="close">Cancel</button></div></form>`;
  if (!$('dlg').open) $('dlg').showModal();
  $('dlgt').focus({ preventScroll: true });
}
const closeDlg = () => { draft = null; $('dlg').close(); };
document.addEventListener('touchstart', () => {}, { passive: true }); // lets iPhone show buttons as pressed
$('dlg').addEventListener('cancel', () => draft = null);
$('dlg').addEventListener('submit', e => {
  e.preventDefault(); if (!draft) return;
  if (draft.kind === 'quit') {
    const was = BK, k = slot, P = photosOf(was), u = usedHere(), back = canReturn(u) && new FormData(e.target).get('starter') === 'jar'; const q = Object.keys(was.timers || {}).some(id => was.timers[id] > now() && isPhone(was, id));
    closeDlg(); endBK(); P.forEach(picDrop);
    // Used up: marked, so a new dough soon after logs its own starter and doesn't take this for the same dough
    const putU = x => { EV = [...EV.filter(y => y.id !== u.id), x]; const { id, ...r } = x; store.set('events/' + id, r); };
    if (back) drop(u.id); else if (u) putU({ ...u, gone: true });
    render(); scrollTo(0, 0);
    return toast(q ? 'Recipe ended. Stop the timer in the Clock app too' : back ? `Recipe ended. ${+u.g} g is back in the jar` : 'Recipe ended', () => { const f = BKS[k] ? freeSlot() : k; if (!f) return toast('Bake or end another bread first'); if (u) putU(u); BKS[f] = was; store.set('state/' + f, was); slot = f; sel(); render(); });
  }
  if (draft.kind === 'account') return accountSend(Object.fromEntries(new FormData(e.target)));
  if (['bread', 'share', 'recipe', 'mine', 'post'].includes(draft.kind)) return ({ bread: saveBread, share: sendShare, recipe: sendRec, mine: sendMine, post: sendPost })[draft.kind](Object.fromEntries(new FormData(e.target)));
  const f = Object.fromEntries(new FormData(e.target)), old = draft.id && EV.find(x => x.id === draft.id), k = old ? old.kind : draft.kind, o = { kind: k };
  const t = f.t ? +new Date(f.t) : old ? old.t : now();
  if (!(t <= now() + 90e3)) return $('err').textContent = 'That time is in the future.';
  if (draft.kind === 'jar') { const err = saveJar(f.T, f.fed === 'after'); if (err) $('err').textContent = err; return; }
  if (draft.kind === 'dough') { const err = reading(f.T, t); if (err) $('err').textContent = err; return; }
  for (const n of k === 'feed' ? ['kept', 'flour', 'water'] : k === 'used' || k === 'start' ? ['g'] : []) {
    if (f[n] === '') { if (k === 'used') return $('err').textContent = 'Write how many grams.'; o[n] = null; } else o[n] = Math.round(+f[n]);
  }
  if (k === 'feed' && (o.flour === 0 || o.kept === 0)) return $('err').textContent = 'Kept and flour must be more than 0. Leave them empty if you don’t know.';
  const jT = !old && k === 'feed' && f.T ? Math.round(parseFloat(String(f.T).replace(',', '.')) * 2) / 2 : null; if (jT != null && !(jT >= 10 && jT <= 35)) return $('err').textContent = 'Write a temperature between 10 and 35.';
  o.t = old && f.t === dt(old.t) ? old.t : t; if (k === 'start') { o.loc = old.loc; if (old.guess && o.t === old.t) { o.guess = true; if (old.at) o.at = old.at; } } closeDlg();
  if (old) { EV = EV.map(x => x.id === old.id ? { id: old.id, ...o } : x); store.set('events/' + old.id, o); toast('Changed', () => { store.set('events/' + old.id, (({ id, ...r }) => r)(old)); }); render(); }
  else { if (jT != null) saveS({ jar: { T: jT, t: Math.max(o.t, Math.min(now(), o.t + .5 * H)), early: true, was: S.jar && E.steady(S) || null } }); log([o], k === 'feed' ? 'Feed logged' : `Logged ${o.g} g used`); }
});

// ---------- the step bar: tap a piece to see that step, or slide along it. It only looks: nothing is ticked, and timers keep running
let slide = null;
const barAt = x => { let best = null, d = 1e9; for (const p of document.querySelectorAll('.bar [data-i]')) { const q = p.getBoundingClientRect(), e = Math.abs(x - (q.left + q.right) / 2); if (e < d) { d = e; best = +p.dataset.i; } } return best; };
function look(x, save) {
  const i = barAt(x); if (i == null || !BK) return;
  if (i !== BK.i) { noPick(); for (const q of [...opened]) if (q.startsWith('q-') || q === 'odd') opened.delete(q); BK = BKS[slot] = { ...BK, i }; if (!save) render(); }
  if (save) i !== slide.i ? saveB({ i }) : render();
}
document.addEventListener('pointerdown', e => { if (ready && BK && e.isPrimary && e.target.closest?.('.bar')) slide = { id: e.pointerId, x: e.clientX, i: BK.i, on: false }; });
document.addEventListener('pointermove', e => { if (slide?.id !== e.pointerId) return; if (slide.on || Math.abs(e.clientX - slide.x) > 6) { slide.on = true; look(e.clientX); } });
document.addEventListener('pointerup', e => { if (slide?.id !== e.pointerId) return; look(e.clientX, true); slide = null; });
document.addEventListener('pointercancel', e => { if (slide?.id !== e.pointerId) return; const s = slide; slide = null; if (s.on && BK && BK.i !== s.i) saveB({ i: BK.i }); });

// ---------- actions
let typing = 0;
document.addEventListener('input', e => { if (e.target.id?.startsWith('say-')) { const k = e.target.id.slice(4), v = e.target.value; clearTimeout(typing); typing = setTimeout(() => { if (k === slot && BK) saveB({ say: v }); }, 700); } });
document.addEventListener('input', e => { if (su && e.target.id?.startsWith('su-')) su[e.target.id.slice(3)] = e.target.value; });
const LIM = { loaves: [1, MOST, 1], bl: [1, MOST, 1], uw: [100, 1200, 5], uf: [200, 1600, 5], cold: [-15, 15, 15], temp: [14, 30, .5], fridge: [1, 12, 1], starter: [20, 200, 5], bs: [20, 200, 5], morning: [5, 12, 1], mixEve: [17, 22, 1], feed: [5, 23, 1] };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const [a, k, v] = b.dataset.a.split(':');
  tap = b; setTimeout(() => tap = null);
  if (still) return e.preventDefault();
  if (a === 'close') return closeDlg(); if (acc(a, k)) return; if (!ready || gate) return; if (commDo(a, k, v)) return;
  if (pend && a !== 'loc') settle();
  const L = BK && Recipe.steps(BK, BK.a, E);
  if (a === 'undo') { undo?.(); $('toast').innerHTML = ''; }
  if (a === 'q') { const x = 'q-' + k; opened.has(x) ? opened.delete(x) : opened.add(x); render(); }
  if (['next', 'back', 'go', 'slot'].includes(a) && BK) noPick();
  if (['next', 'back', 'go', 'slot'].includes(a)) for (const x of [...opened]) if (x.startsWith('q-') || x === 'odd') opened.delete(x);
  if (a === 'day') { const was = E.bakeDays(S), days = was.includes(+k) ? was.filter(d => d !== +k) : [...was, +k]; if (days.length) saveS({ days, bakeDate: null, once: null }); }
  if (su && /^su/.test(a)) {
    document.activeElement?.id?.startsWith('su-') && document.activeElement.blur();
    if (a === 'su') { su[k] = k === 'loaves' ? +v : v; if (k === 'stay' && v === 'fridge') su.days = su.days.slice(0, 2); }
    if (a === 'suday') { const d = su.days.includes(+k) ? su.days.filter(x => x !== +k) : [...su.days, +k]; if (d.length) su.days = su.stay === 'fridge' ? d.slice(-2) : d; }
    if (a === 'sum' || a === 'sup') { const [lo, hi, st] = LIM[k]; su[k] = Math.max(lo, Math.min(hi, su[k] + (a === 'sup' ? st : -st))); }
    if (a === 'sudone') setupDone(); else render();
  }
  if (a === 'dlg') open(k);
  if (a === 'once') openOnce();
  if (a === 'od') { const o = odMove(k, +v); if (o) { Object.assign(od, o); const [f] = odSteps(odPlan()); if (f && f.t > od.feed + H / 4) od.feed = near(f.t); } return drawOnce(); }
  if (a === 'odsave' || a === 'odusual') { const was = S.once || null; closeDlg(); saveS({ once: a === 'odusual' ? null : { day: od.day, feed: od.feed, mix: od.mix } }); toast(a === 'odusual' ? 'Back to the usual times' : 'New times for this bread', () => saveS({ once: was })); }
  if (a === 'note') return openNote();
  if (a === 'bread') openBread(BREADS.find(x => x.id === k));
  if (a === 'delbread') { const b = BREADS.find(x => x.id === draft.id); closeDlg(); if (b) { putBread({ ...b, del: now() }); toast('Deleted', () => putBread(b)); } }
  if (a === 'unbin') { const b = TRASH.find(x => x.id === k); if (b) { const { del, shared, ...r } = b; putBread(r); toast('Back in your Bread Results', () => putBread(b)); } }
  if (a === 'allbreads') { allBreads = true; render(); }
  if (a === 'edit') open('edit', EV.find(x => x.id === k));
  if (a === 'del') { const o = EV.find(x => x.id === draft.id); closeDlg(); if (o) { drop(o.id); const { id, ...r } = o; toast('Deleted', () => { EV.push(o); store.set('events/' + id, r); render(); }); } }
  if (a === 'loc') place(k);
  if (a === 'in') log([{ kind: 'in' }], 'Moved to the fridge');
  if (a === 'notfed') saveS({ notFed: now() });
  if (a === 'stay') saveS({ stay: k, ...(k === 'counter' ? onCounter() : {}) });
  if (a === 'want') { saveS(wantBread(k)); scrollTo(0, 0); toast('Planned', () => saveS(noWant)); }
  if (a === 'fday') fridgeDay(+k);
  if (a === 'often') fridgeOften(+k);
  if (a === 'set') { saveS({ [k]: v, ...(k === 'mix' ? { once: null } : {}), ...(k === 'stay' && v === 'counter' ? onCounter() : {}) }); }
  if (a === 'untemp') saveS({ temp: null });
  if (a === 'unjar') { const was = { jar: S.jar }; closeDlg(); saveS({ jar: null }); jarTold('Counted as the kitchen', was); }
  if (a === 'unpace') saveS({ pace: null });
  if (a === 'saw') saw(k, L);
  if (a === 'feednow') { const f = refeed(); return open('feed', null, { kept: f.seed, flour: f.add, water: f.water }); }
  if (a === 'unadj') saveS({ adj: 0 });
  if (a === 'noskip') saveS({ bakeDate: k });
  if (a === 'skip' && E.plan(EV, eff(), now()).one) saveS(noWant);
  else if (a === 'skip' && E.plan(EV, eff(), now()).daily) saveS({ bakeDate: E.ymd(E.at(E.plan(EV, eff(), now()).day, 12, 1)) });
  else if (a === 'skip') { const p = E.plan(EV, eff(), now()); saveS({ bakeDate: E.ymd(E.nextDay(E.at(p.day, 0, 1), E.bakeDays(S))) }); }
  if (a === 'inc' || a === 'dec') { const [lo, hi0, s1] = LIM[k], hi = k === 'uw' || k === 'uf' ? hi0 * Math.max(1, breads() / 2) : k === 'loaves' && RX()?.other || k === 'bl' && BK.other ? 60 : hi0, st = k === 'uw' || k === 'uf' ? s1 * breads() : s1, cur = k === 'cold' ? 0 : k === 'temp' ? E.kitchen(S, now()) : k === 'feed' ? S.feed ?? 8 : k === 'starter' ? perLoaf() : k === 'bs' ? BK.a.starter / BK.loaves : k === 'bl' ? BK.loaves : k === 'uw' ? BK.a.water : k === 'uf' ? BK.a.flour : S[k] ?? 0, n = Math.max(lo, Math.min(hi, cur + (a === 'inc' ? st : -st))); k === 'cold' ? BK.cold && saveB({ cold: { t: Math.min(now(), Math.max(D0(), BK.cold.t + n * 60e3)) } }) : k === 'bs' ? resize(BK.loaves, n) : k === 'bl' ? resize(n, BK.a.starter / BK.loaves) : k === 'loaves' ? saveS(breadsFor(n)) : k === 'uw' ? used('water', n) : k === 'uf' ? used('flour', n) : saveS(k === 'temp' ? { temp: n, tempAt: now() } : { [k]: n, ...(k === MIXKEY() ? { once: null } : {}) }); }
  if (a === 'all') { showAll = true; render(); }
  if (a === 'bake') { pick(k); go('recipe'); }
  if (a === 'bakeit') { const was = BKS[k]; pick(k); saveB({ hold: false, i: 0 }); go('recipe'); toast('Start with the oven', () => { BKS[k] = was; store.set('state/' + k, was); picked = false; sel(); render(); }); }
  if (a === 'save') saveLoaf(L);
  if (a === 'slot') { pick(k); render(); }
  if (a === 'another') { const f = freeSlot(); if (f) { pick(f); go('recipe'); } }
  if (a === 'newdough') { const open = SLOTS.find(x => live(x) && !BKS[x].logged), f = open || freeSlot(); if (f) { pick(f); if (!open) begin(); } go('recipe'); }
  if (a === 'mkpick') { const was = S.rec || null, id = k === 'std' ? null : k; if (id !== was) saveS(recTo(id)); scrollTo(0, 0); }
  if (a === 'mkup' || a === 'mkdn') return mineStep(k, a === 'mkup');
  if (a === 'orig') { const { fl, wet, ww, starter, rat } = S; saveS({ fl: 0, wet: 0, ww: 0, rat: null, ...(fl && rat ? { starter: rat.s ?? null } : {}) }); toast('Back to the original', () => saveS({ fl, wet, ww, starter, rat })); }
  if (a === 'mkmore') { $('mixes').insertAdjacentHTML('beforeend', (draft.of === 'other' ? row2 : addRow)({}, draft.n++)); $('mixes').lastChild.querySelector('input').focus(); return; } if (a === 'mkless') { b.closest('[data-row]').remove(); draft.b = null; return mineHint(); } if (a === 'mkwater') { $('dlg').querySelector('[name=water]').value = k; draft.b = null; return mineHint(); }
  if (a === 'mkkind') return mineKind(k); if (a === 'mknew') return openMine(); if (a === 'mkedit') return openMine(k ? DOUGHS.find(r => r.id === k) : RX());
  if (a === 'mkdel') { const r = DOUGHS.find(r => r.id === draft.id); closeDlg(); if (r) { putDough({ ...r, del: now() }); saveS(recTo(null)); toast('Deleted', () => { putDough(r); saveS(recTo(r.id)); }); } }
  if (a === 'mkback') { const r = DBIN.find(r => r.id === k); if (r) { const { del, ...x } = r; putDough(x); toast('Your recipe is back'); } }
  if (a === 'begin') { begin(); scrollTo(0, 0); }
  if (a === 'next') {
    const s = L[BK.i], first = !BK.done[s.id] && s.id === 'weigh' && !BK.logged && BK.a.starter > 0, was = prior();
    saveB({ done: { ...BK.done, [s.id]: BK.done[s.id] || now() }, i: Math.min(L.length - 1, BK.i + 1) });
    if (first && was && !BK.recount) { saveB({ logged: true, mixAt: was.t, usedId: was.id }); if (BK.touched) relog(); }
    else if (first) { const [usedId] = log([{ id: 'u' + BK.t.toString(36), kind: 'used', g: BK.a.starter }], `Logged ${BK.a.starter} g of starter as used`); saveB({ logged: true, usedId }); }
    scrollTo(0, 0);
  }
  if (a === 'back') { saveB({ i: Math.max(0, BK.i - 1) }); scrollTo(0, 0); }
  if (a === 'go') { saveB({ i: +k }); scrollTo(0, 0); }
  // Not done after all: then nothing after it is done either
  if (a === 'untick') {
    const d = { ...BK.done }, tm = { ...BK.timers }, rest = L.slice(BK.i), n = rest.filter(s => d[s.id]).length - 1;
    for (const s of rest) { delete d[s.id]; if (!(tm[s.id] > now())) delete tm[s.id]; } // a timer that is running keeps running
    change({ done: d, timers: tm, res: null, ...(d.bulk ? {} : { over: false }) }, n > 0 ? `This step and ${n} after it are open again` : 'This step is open again');
  }
  if (a === 'iter' && k !== (S.iter || 'last')) { const { wet, fl, starter } = S; saveS(k === 'fresh' ? { iter: k, kept: { wet: wet || 0, fl: fl || 0, starter: starter || null }, ...FRESH } : { iter: k, ...S.kept, kept: null }); }
  if (a === 'unstarter') saveS({ starter: null });
  if (a === 'odd' || a === 'warm' || a === 'unextra') oddly(a === 'odd' ? k : a, v, L);
  if (a === 'recount') saveB({ recount: !BK.recount });
  if (a === 'wheel') { opened.add('q-wheel'); render(); const w = $('wheel'), v = minsFor(L[BK.i]); w.scrollTop = (v - 1) * ROW; w.focus({ preventScroll: true }); }
  if (a === 'time' || a === 'until') {
    const s = L[BK.i], w = $('wheel'), box = b.closest('#dlg'), m = a === 'until' ? minsTo(+k) : box ? +k : w ? onWheel(w) : +minsFor({ ...s, timer: k }), phone = !!b.href;
    if (IPHONE && !phone && v !== 'app' && S.clock !== 'app') { if (a === 'time') keepPick(s, m); return openTimer(m); }
    // The phone leaves the page with this tap and may not come back to it for a while, so all is saved now. Only the redraw waits, as the link has to
    // be there still when the phone follows it
    if (phone) { b.href = clockUrl(m); still = true; } begun = now();
    const end = a === 'until' && !phone ? +k : now() + m * 60e3; noPick(); opened.delete('q-wheel'); startTimer(s, end, phone);
    if (IPHONE && S.clock !== (phone || 'app')) saveS(phone ? SETUP : { clock: 'app' });
    if (phone) setTimeout(() => { still = false; if ($('dlg').open) closeDlg(); render(); }); else if ($('dlg').open) closeDlg();
  }
  if (a === 'setup') return openClock(+k);
  if (a === 'got') { b.closest('.set').classList.add('got'); saveS(k === 'app' ? { gotApp: true } : SETUP); }
  if (a === 'ring') { if (k === 'again') return openClock(0, true); if (k === 'phone' && !isSet() && S.clock !== true) return openClock(0); if (k === 'done') closeDlg(); saveS(k === 'app' ? { clock: 'app', ...(S.clock === true ? { gotApp: true, gotCut: true } : {}) } : SETUP); }
  if (a === 'stop' && now() - begun > 700) { const id = k || L[BK.i].id, q = isPhone(BK, id) && BK.timers[id] > now(); endTimer(slot, id); if (q) toast('Stop it in the Clock app too'); }
  if (a === 'quiet') hush();
  if (a === 'trial') { trial = { t: now() + 20e3 }; sound(); awake(); render(); }
  if (a === 'notrial') { trial = null; sound(); render(); }
  if (a === 'undough') { const temps = BK.temps.slice(0, -1); closeDlg(); change({ temps, dough: temps.length ? temps[temps.length - 1].T : BK.dough0 }, 'Reading removed'); }
  if (a === 'res') saveB({ res: k });
  if (a === 'quit') open('quit');
  if (a === 'pic') { picIn.dataset.at = `${k}:${v}`; picIn.click(); }
  if (a === 'nopic') { if (k === 'dlg') { draft[v] = null; picShow(); } else { const p = BK[v], t = BK.t, at = slot; setPic(slot, v, null); picDrop(p); render(); toast('Photo removed', () => { if (BKS[at]?.t === t) { setPic(at, v, p); render(); } }); } }
  if (a === 'see') seePic(k);
  // Named after the bake, not at random: finished on two phones it is still one bread, and its starter is only logged once
  if (a === 'finish') {
    clearTimeout(typing); const r = came(BK), ot = BK.other, said = ($('say-' + slot)?.value ?? BK.say ?? '').trim(), { timers, phone, i, on, logged, touched, hold: _h, saw: _w, rid, nt, jr, sp, set, share, ww, ...all } = BK, id = 'b' + BK.t.toString(36);
    const bread = JSON.parse(JSON.stringify({ ...all, t: now(), started: BK.t, res: BK.res || null, adj: BK.adj || 0, shift: E.shift(BK.dough, BK.a.pct, BK.adj, BK.a.k), wet: BK.recipe?.wet ?? S.wet ?? 0, flour: S.flour, ...(S.protein ? { protein: S.protein } : {}), say: said, next: (({ flour, water }) => ({ flour, water }))(nextA(madeOf() || null)) })); store.set('bakes/' + id, bread); if (share && who && photosOf(bread).length) shareBread({ id, ...bread }); if (r?.[2]) saveS({ adj: bend(r) }); endBK(); toast(ot ? 'Saved in Bread Results. Enjoy' : said && cloud ? 'Enjoy the bread. A note will be ready for the next one' : 'Enjoy the bread'); go('starter'); }
});
// Earliest time the dough can have gone into the fridge: after the last thing done to it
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

// ---------- the community, only with an account: breads day by day, and recipes. Nothing gets there by itself; what is shared is a copy (account.js, community)
let comm = 'breads', RECS = [], turn = Promise.resolve(); const FEED = { feed: null, cookbook: null }, STEP = 30, LIMIT = { feed: STEP, cookbook: STEP }, ears = {};
const KIND = () => comm === 'breads' ? 'feed' : 'cookbook', myName = () => (prof?.name || '').trim() || 'A baker';
let queued = 0; const inTurn = f => (queued++, turn = turn.then(f).catch(e => { console.warn(e); toast('That was not shared. Check your connection and try again.'); return e; }).finally(() => queued--)); // one after the other, so a slow photo can't bring back what was just taken away
const postBread = (b, old) => inTurn(() => C.community.post('feed', b.id, { t: b.t, name: myName(), flour: each(b, 'flour'), water: each(b, 'water'), starter: each(b, 'starter'), salt: each(b, 'salt'), ...(each(b, 'whole') ? { whole: each(b, 'whole') } : {}), ...(b.a?.more?.length ? { more: moreSaid(b).slice(0, 600) } : {}), two: b.loaves === 2 && !b.other, res: b.res || '', say: (b.say || '').trim().slice(0, 600) }, photosOf(b), photosOf(old).filter(p => !photosOf(b).includes(p))));
const dropPost = (kind, id, P) => inTurn(() => C.community.remove(kind, id, [...new Set(P)]));
// Shared only once the copy is on its way, so a bread never says it is shared when it isn't
async function shareBread(b) { if (await postBread(b)) return; const x = BREADS.find(y => y.id === b.id) || b; putBread({ ...x, shared: now() }); toast('Shared in the Community'); }
const noShare = ({ shared, ...b }) => b;
const listen = () => { const k = KIND(); if (!who || !C || !ready || ears[k] === LIMIT[k]) return; ears[k + 'x']?.(); ears[k] = LIMIT[k];
  ears[k + 'x'] = C.community.watch(k, LIMIT[k], (L, cached) => { if (cached && !L.length && !FEED[k]) return; FEED[k] = L; render(); }, () => { FEED[k] ||= 'lost'; render(); }); };
const shotUrl = id => { const k = 's:' + id; if (PURL[k] === undefined) { PURL[k] = ''; C.community.shot(id).then(b => { if (b) { PURL[k] = URL.createObjectURL(b); render(); } }).catch(() => setTimeout(() => { delete PURL[k]; }, 15e3)); } return PURL[k]; };
const shots = (p, what) => { const L = (p.photos || []).slice(0, 2); return L.length ? `<div class="shots" data-n="${L.length}">${L.map(id => { const u = shotUrl(id); return `<button type="button" data-a="shot:${esc(id)}" aria-label="See the photo">${u ? `<img src="${esc(u)}" alt="${esc(what)}">` : ''}</button>`; }).join('')}</div>` : ''; };
const amounts = p => `${(L => L.length ? `<div class="used all4">${L.map(k => `<div><b>${Math.round(+p[k] || 0)} g</b><span>${k}</span></div>`).join('')}</div>` : '')(['flour', 'water', 'starter', 'salt'].filter(k => +p[k]))}${+p.whole ? `<p class="soft small">${Math.round(+p.whole)} g of the flour is whole wheat</p>` : ''}${p.more ? `<p class="soft small">With ${esc(p.more)}</p>` : ''}`;
// Likes, bread reactions and comments (account.js: cheers and talk). A post is named <kind>/<id>. Only what belongs to the posts on screen is fetched
const EMO = [['like', 'Like'], ['loaf', 'Love it'], ['croissant', 'Wow'], ['toast', 'Yummy'], ['baguette', 'Cool'], ['pretzel', 'Funny']], CHEERS = {}, SAYS = {}, typed = {}; let heard = '', unhear = [];
function hear(kind, L) {
  const P = L.map(p => `${kind}/${p.id}`), key = P.join(); if (key === heard) return; heard = key; const old = unhear; unhear = [];
  for (let i = 0; i < P.length; i += 30) { const part = P.slice(i, i + 30); for (const [what, to] of [['cheers', CHEERS], ['talk', SAYS]]) unhear.push(C.community.hear(what, part, D => { for (const p of part) to[p] = []; for (const d of D) to[d.post]?.push(d); if (to === CHEERS) nameMine(D); render(); })); }
  old.forEach(f => f());
}
const HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.300C5.500 15.800 3 12.600 3 9.100A4.700 4.700 0 0 1 12 7.200a4.700 4.700 0 0 1 9 1.900c0 3.500-2.500 6.700-9 11.200z"/></svg>';
const face = k => k === 'like' ? HEART : `<img src="art/emo-${k}.webp" alt="" width="32" height="32" draggable="false">`, talkOf = id => [...(SAYS[id] || [])].sort((a, b) => a.t - b.t);
// The line under a post: Like, Comment, and what others gave. One reaction per person; the first version allowed several at once, and those stay until that person picks a new one
function chat(p, kind) {
  const id = `${kind}/${p.id}`, H = CHEERS[id] || [], mine = H.find(x => x.mine)?.on || [], k = EMO.map(e => e[0]).filter(x => mine.includes(x)).pop(), n = talkOf(id).length;
  const top = EMO.map(([x], i) => [x, H.filter(h => h.on?.includes(x)).length, i]).filter(x => x[1]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, 3);
  return `<div class="does"><button class="like" data-a="cheer:${esc(id)}" aria-pressed="${!!k}" aria-label="${k ? `${EMO.find(e => e[0] === k)[1]}, tap to take it back` : 'Like'}. Hold for more reactions" data-on="${k || ''}"><i>${face(k || 'like')}</i><span>${k ? EMO.find(e => e[0] === k)[1] : 'Like'}</span></button><button data-a="talks:${esc(id)}" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.500h16v11h-8.500L7 20.500v-4H4z"/></svg><span>${n ? `${n} comment${n > 1 ? 's' : ''}` : 'Comment'}</span></button>${top.length ? `<button class="got" data-a="whos:${esc(id)}" aria-haspopup="dialog" aria-label="${H.length} reaction${H.length > 1 ? 's' : ''}. See who">${top.map(x => `<i class="e-${x[0]}">${face(x[0])}</i>`).join('')}<b>${H.length}</b></button>` : ''}</div>`;
}
// What you see is changed at once, so two quick taps both count
function cheer(id, k) { const on = k ? [k] : []; CHEERS[id] = [...(CHEERS[id] || []).filter(x => !x.mine), ...(k ? [{ post: id, on, mine: 'x', name: myName() }] : [])]; render(); C.community.cheer(id, on, myName()); }
// Who gave what. The first reactions had no name with them: then it is looked up in what that person shared or wrote
const uidIn = id => String(id || '').split('_')[0];
const namer = h => h.mine ? myName() : h.name || [...Object.values(FEED).flatMap(L => Array.isArray(L) ? L : []), ...Object.values(SAYS).flat()].find(x => uidIn(x.id) === uidIn(h.id))?.name || 'A baker';
// My own from before get my name, once
const named = new Set(); function nameMine(D) { for (const d of D) if (d.mine && !d.name && d.on?.length && prof?.name && !named.has(d.post)) { named.add(d.post); C.community.cheer(d.post, d.on, myName()); } }

// ---------- the reactions: hold Like (or rest the mouse on it), slide to one and let go, or tap it
const FX = !matchMedia('(prefers-reduced-motion:reduce)').matches; let press = null, reacts = null, hover = 0, skip = 0;
const likeBtn = id => document.querySelector(`#app [data-a="cheer:${CSS.escape(id)}"]`);
function openReacts(b, focus) {
  closeReacts(); const id = b.dataset.a.slice(6), box = document.createElement('div'), on = b.dataset.on, r = b.getBoundingClientRect(); ls.set('sl-hold', 1);
  box.id = 'reacts'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Reactions'); box.innerHTML = EMO.map(([k, t], i) => `<button data-a="react:${esc(id)}:${k}" aria-label="${t}" aria-pressed="${k === on}" style="--i:${i}"><em>${t}</em><i class="e-${k}">${face(k)}</i></button>`).join('');
  document.body.append(box); const w = box.offsetWidth, h = box.offsetHeight, up = r.top - h - 10 > 34; box.style.left = Math.max(10, Math.min(document.documentElement.clientWidth - w - 10, r.left - 6)) + 'px'; box.style.top = (up ? r.top - h - 10 : r.bottom + 34) + 'px';
  reacts = { id, box, b }; navigator.vibrate?.(8); if (focus) box.firstChild.focus();
}
function closeReacts() { const x = reacts; if (!x) return; reacts = null; clearTimeout(hover); const back = x.box.contains(document.activeElement); x.box.removeAttribute('id'); x.box.className = 'gone'; x.box.inert = true; setTimeout(() => x.box.remove(), 160); if (back) likeBtn(x.id)?.focus({ preventScroll: true }); }
function react(id, k, from) { const at = (from || likeBtn(id))?.querySelector('i').getBoundingClientRect(); closeReacts(); cheer(id, k); if (at) fly(id, k, at); }
// Every bread has its own move: the loaf rises, the croissant jumps, the toast pops up, the baguette spins and the pretzel can't stop laughing
const MOVE = {
  like: [750, 'scale(1)', 'scale(1.6)', 'scale(1.15)', 'scale(1.75)', 'scale(1.4)'],
  loaf: [950, 'scale(1)', 'scale(2,.95)', 'scale(1.45,2.35)', 'scale(2.1,1.6)', 'scale(1.7,1.95)', 'scale(1.8)'],
  croissant: [950, 'scale(1)', 'translateY(6px) scale(1.9,1.3)', 'translateY(-46px) rotate(-28deg) scale(1.8)', 'translateY(-30px) rotate(26deg) scale(1.8)', 'translateY(0) rotate(-12deg) scale(1.95,1.6)', 'scale(1.8)'],
  toast: [1000, 'scale(1)', 'translateY(16px) scale(1.6,1.1)', 'translateY(-70px) rotate(190deg) scale(1.8)', 'translateY(0) rotate(360deg) scale(2,1.5)', 'translateY(-13px) rotate(352deg) scale(1.8)', 'rotate(360deg) scale(1.8)'],
  baguette: [950, 'scale(1)', 'rotate(-42deg) scale(1.7)', 'translateY(-24px) rotate(330deg) scale(1.9)', 'rotate(742deg) scale(1.85)', 'rotate(712deg) scale(1.8)', 'rotate(720deg) scale(1.8)'],
  pretzel: [950, 'scale(1)', 'rotate(-15deg) scale(1.8)', 'translateY(-6px) rotate(14deg) scale(1.9)', 'rotate(-14deg) scale(1.8)', 'translateY(-6px) rotate(12deg) scale(1.9)', 'rotate(-9deg) scale(1.8)', 'rotate(6deg) scale(1.8)', 'scale(1.8)'] };
function fly(id, k, at) {
  const icon = likeBtn(id)?.querySelector('i'); if (!FX || !icon?.animate) return; const to = icon.getBoundingClientRect(), [ms, ...m] = MOVE[k], land = 230, size = 32, x = at.left + at.width / 2 - size / 2, y = at.top + at.height / 2 - size / 2;
  const add = s => { const e = document.createElement('i'); e.className = 'fx e-' + k; e.innerHTML = face(k); e.style.cssText = `left:${x}px;top:${y}px;${s}`; document.body.append(e); return e; };
  const big = add(''); icon.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms + land - 30 });
  big.animate(m.map(t => ({ transform: t, easing: 'ease-in-out' })), { duration: ms, fill: 'forwards' }).onfinish = () => {
    big.animate([{ transform: m.at(-1) }, { transform: `translate(${to.left + to.width / 2 - x - size / 2}px,${to.top + to.height / 2 - y - size / 2}px) scale(${to.width / size})` }], { duration: land, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' }).onfinish = () => { big.remove(); likeBtn(id)?.querySelector('i').animate([{ transform: 'scale(.7)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); };
  };
  for (let i = 0; i < 7; i++) { const e = add('opacity:0'), a = (i / 7 + .04) * 2 * Math.PI, d = 44 + i % 3 * 11; e.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.5) rotate(${i % 2 ? 50 : -50}deg)`, opacity: 1, offset: .6 }, { transform: `translate(${Math.cos(a) * d * 1.15}px,${Math.sin(a) * d * 1.15 + 14}px) scale(.25) rotate(${i % 2 ? 80 : -80}deg)`, opacity: 0 }], { duration: 720, delay: ms * .42, easing: 'ease-out' }).onfinish = () => e.remove(); }
}
// A tap beside the breads only closes them: it must not also open the link or button behind
let eat = 0; document.addEventListener('click', e => { if (now() < eat) { eat = 0; e.preventDefault(); e.stopPropagation(); } }, true);
const under = e => { if (!reacts) return null; const r = reacts.box.getBoundingClientRect(); if (e.clientY < r.top - 60 || e.clientY > r.bottom + 70 || e.clientX < r.left - 24 || e.clientX > r.right + 24) return null; return [...reacts.box.children].find(b => e.clientX < b.getBoundingClientRect().right) || reacts.box.lastChild; };
document.addEventListener('pointerdown', e => {
  if (reacts && !reacts.box.contains(e.target) && !(e.pointerType === 'mouse' && reacts.b.contains(e.target))) { const same = reacts.b.contains(e.target); closeReacts(); if (e.pointerType !== 'mouse') eat = now() + 700; if (same) { skip = now() + 700; return; } }
  const b = e.isPrimary && !e.button && e.target.closest?.('.like'); if (b) press = { id: e.pointerId, b, x: e.clientX, y: e.clientY, t: setTimeout(() => { if (press) { press.open = true; openReacts(b); } }, 330) };
});
document.addEventListener('pointermove', e => {
  if (press?.id !== e.pointerId) return; const far = Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10;
  if (!press.open) { if (far) { clearTimeout(press.t); press = null; } return; }
  if (far) press.slid = true; if (!press.slid || !reacts) return; const o = under(e); for (const b of reacts.box.children) b.classList.toggle('at', b === o);
});
document.addEventListener('pointerup', e => { if (press?.id !== e.pointerId) return; const p = press; press = null; clearTimeout(p.t); if (!p.open) return; skip = now() + 700; if (!p.slid || !reacts) return; const o = under(e); if (o) react(reacts.id, o.dataset.a.split(':')[2], o); else closeReacts(); });
document.addEventListener('pointercancel', e => { if (press?.id !== e.pointerId) return; clearTimeout(press.t); if (press.open) closeReacts(); press = null; });
document.addEventListener('touchmove', e => { if (press?.open && e.cancelable) e.preventDefault(); }, { passive: false }); // sliding along the breads must not scroll the page
document.addEventListener('contextmenu', e => { if (e.target.closest?.('.like,#reacts')) e.preventDefault(); });
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse' || press) return; const b = e.target.closest?.('.like'), inside = b && reacts?.b === b || e.target.closest?.('#reacts'); if (inside) return clearTimeout(hover); clearTimeout(hover); if (b) hover = setTimeout(() => { if (b.isConnected) openReacts(b); }, 500); else if (reacts) hover = setTimeout(closeReacts, 400); });
document.addEventListener('scroll', e => { if ((e.target === document || e.target === document.body) && !press?.open) closeReacts(); }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'ArrowUp' && e.target.closest?.('.like')) { e.preventDefault(); openReacts(e.target.closest('.like'), true); }
  else if (reacts?.box.contains(e.target) && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); (e.key === 'ArrowLeft' ? e.target.previousSibling : e.target.nextSibling)?.focus(); }
  else if (e.key === 'Escape' && !$('dlg').open) { if (reacts) closeReacts(); else if (sheet) closeTalk(); }
});

// ---------- the comments, in a sheet over the page. Not a <dialog>: messages with Undo and "Delete this comment?" must be able to lie on top of it
let sheet = null, faces = false, grab = null, wasAt = 0; // faces: the sheet shows who reacted
const postAt = id => { const [k, x] = id.split('/'), L = FEED[k]; return Array.isArray(L) ? L.find(p => p.id === x) : null; };
function drawTalk() {
  if (!sheet) return; const p = postAt(sheet), id = sheet; if (!p || tab !== 'community') return closeTalk(); if (faces) return drawFaces(p, id); const L = talkOf(id), box = $('talks'), was = box.querySelector('.said'), low = !was || was.scrollHeight - was.scrollTop - was.clientHeight < 60, n = was?.querySelectorAll('.cmt').length;
  patch(box, `<div class="card" role="dialog" aria-modal="true" aria-labelledby="talkt"><div class="top"><span class="grip" aria-hidden="true"></span><div><h2 id="talkt" tabindex="-1">Comments</h2><p class="soft small">${id.startsWith('cookbook') ? esc(titleOf(p)) : p.mine ? 'On your bread' : `On the bread by ${esc(p.name)}`}</p></div><button data-a="shut">Close</button></div>
  <div class="said">${L.length ? L.map(c => `<div class="cmt" id="s-${esc(c.id)}"><div class="bub"><b>${esc(c.name)}</b><p class="lines">${esc(c.text)}</p></div><div class="meta"><span class="soft small">${dname(c.t)}</span>${c.mine || p.mine ? `<button class="txt" data-a="unsay:${esc(c.id)}">Delete</button>` : ''}</div></div>`).join('') : '<p class="soft none">No comments yet. Yours can be the first.</p>'}</div>
  <div class="sayit"><textarea id="c-${esc(id)}" rows="1" maxlength="500" placeholder="Write a comment" aria-label="Write a comment">${esc(typed[id])}</textarea><button class="go" data-a="talk:${esc(id)}">Send</button></div></div>`);
  const now_ = box.querySelector('.said'); if (low && now_.querySelectorAll('.cmt').length !== n) now_.scrollTop = now_.scrollHeight;
}
function drawFaces(p, id) {
  const last = h => EMO.map(e => e[0]).filter(k => h.on?.includes(k)).pop(), L = (CHEERS[id] || []).filter(last).sort((a, b) => !!b.mine - !!a.mine || namer(a).localeCompare(namer(b))); if (!L.length) return closeTalk();
  patch($('talks'), `<div class="card short" role="dialog" aria-modal="true" aria-labelledby="talkt"><div class="top"><span class="grip" aria-hidden="true"></span><div><h2 id="talkt" tabindex="-1">Reactions</h2><p class="soft small">${id.startsWith('cookbook') ? esc(titleOf(p)) : p.mine ? 'On your bread' : `On the bread by ${esc(p.name)}`}</p></div><button data-a="shut">Close</button></div>
  <div class="said">${L.map(h => { const k = last(h); return `<div class="gave"><i class="e-${k}">${face(k)}</i><b>${esc(namer(h))}</b><span class="soft small">${EMO.find(e => e[0] === k)[1]}</span></div>`; }).join('')}</div></div>`);
}
function openTalk(id, who_) { closeReacts(); faces = !!who_; sheet = id; wasAt = scrollY; const box = $('talks'); box.innerHTML = ''; box.hidden = false; box.className = ''; $('app').inert = document.querySelector('nav').inert = true; drawTalk(); fit(); $('talkt')?.focus({ preventScroll: true }); }
function closeTalk() { const id = sheet; if (!id) return; sheet = null; const box = $('talks'); $('app').inert = document.querySelector('nav').inert = false; box.className = 'out'; scrollTo(0, wasAt); setTimeout(() => { if (!sheet) { box.hidden = true; box.innerHTML = ''; } }, FX ? 220 : 0); document.querySelector(`#app [data-a="${faces ? 'whos' : 'talks'}:${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); }
// The keyboard lies over the page on an iPhone: lift the sheet to its top edge
document.addEventListener('click', e => { if (sheet && e.target === $('talks')) closeTalk(); });
const fit = () => { const v = visualViewport; if (v && sheet) { const kb = Math.max(0, $('talks').getBoundingClientRect().bottom - v.height - v.offsetTop); $('talks').style.setProperty('--kb', (kb > 60 ? kb : 0) + 'px'); $('talks').style.setProperty('--vh', v.height + 'px'); } };
visualViewport?.addEventListener('resize', fit); visualViewport?.addEventListener('scroll', fit);
// Pull the sheet down by its top to close it
document.addEventListener('pointerdown', e => { const t = sheet && e.isPrimary && !e.target.closest('button') && e.target.closest('#talks .top'); if (t) { grab = { id: e.pointerId, y: e.clientY, d: 0, card: t.parentNode }; grab.card.style.transition = 'none'; } });
document.addEventListener('pointermove', e => { if (grab?.id !== e.pointerId) return; grab.d = Math.max(0, e.clientY - grab.y); grab.card.style.transform = `translateY(${grab.d}px)`; });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, e => { if (grab?.id !== e.pointerId) return; const g = grab; grab = null; g.card.style.transition = ''; if (g.d > 90) closeTalk(); else g.card.style.transform = ''; });
document.addEventListener('input', e => { if (e.target.id?.startsWith('c-')) typed[e.target.id.slice(2)] = e.target.value; });
function postOf(p) {
  const c = came(p); return `<article class="post" id="p-${esc(p.id)}"><div class="who"><h3>${esc(p.name)}</h3>${!p.mine ? '' : RECS.some(r => r.post && r.id === p.mine) ? `<button class="txt" data-a="editpost:${esc(p.mine)}">Edit</button>` : `<button class="txt" data-a="unshare:${esc(p.mine)}">Stop sharing</button>`}</div>${p.flour == null ? `${p.say ? `<div class="told"><p class="lines">${esc(p.say)}</p></div>` : ''}${shots(p, `Photo by ${p.name}`)}` : `${shots(p, `Bread by ${p.name}`)}<div class="told">${p.two ? '<p class="soft small">Two breads, each with</p>' : ''}${amounts(p)}${c || p.say ? `<p>${c ? `<b>${SHORT[c[0]]}</b>${p.say ? '<br>' : ''}` : ''}${p.say ? `<span class="lines">${esc(p.say)}</span>` : ''}</p>` : ''}</div>`}${chat(p, 'feed')}</article>`;
}
// A recipe is a name, a link and notes. The first ones had ingredients, a method and photos instead: those are still shown
const linkOf = s => { try { const t = String(s || '').trim(), u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && /\.[a-z\d-]{2,}$/i.test(u.hostname) && u.href.length <= 500 ? u : null; } catch { return null; } };
// Someone put only a link where the method was: then that is the link
const asLink = r => r && !r.link && !r.ing && /^https?:\/\/\S+$/.test((r.how || '').trim()) ? { ...r, link: r.how.trim(), how: '' } : r;
// A recipe shared as a link is written out the next morning: Claude puts it in recipes.json on the website, { "<link>": { title, ing, how } or { no: why } }.
// The addresses wait in the database (account.js, wish). Shared without a name it is called what the page calls it
let WRITTEN = null, asked = 0; const NAMELESS = /^Recipe from \S+$/, wrote = p => { const u = p.link && linkOf(p.link); return u && WRITTEN?.[u.href] || null; }, titleOf = p => { p = asLink(p); return NAMELESS.test(p.title) && wrote(p)?.title || p.title; };
async function getWritten() { if (now() - asked < 5 * 60e3) return; asked = now(); try { const r = await fetch('recipes.json', { cache: 'no-cache' }); if (r.ok) { WRITTEN = await r.json(); render(); } } catch {} }
const wished = l => (ls.get('sl-wished') || '').split('\n').includes(l), wish = async l => { if (wished(l)) return; ls.set('sl-wished', [...(ls.get('sl-wished') || '').split('\n').filter(Boolean).slice(-100), l].join('\n')); try { await C.community.wish(l); } catch (e) { console.warn(e); ls.set('sl-wished', (ls.get('sl-wished') || '').split('\n').filter(x => x !== l).join('\n')); } };
// My own recipes that are only a link and not written out yet, also those from before this was possible
const wishMine = () => { if (!WRITTEN || !Array.isArray(FEED.cookbook)) return; for (const p of FEED.cookbook.map(asLink)) { const u = p.mine && p.link && !p.ing && !p.how && linkOf(p.link); if (u && !WRITTEN[u.href]) wish(u.href); } };
function recOf(p) {
  p = asLink(p); const w = wrote(p), own = p.ing || p.how; p = { ...p, title: titleOf(p), ...(!own && w && !w.no ? { ing: w.ing, how: w.how } : {}) };
  const u = p.link && linkOf(p.link), old = p.ing || p.how, soon = u && !old && WRITTEN ? w?.no ? w.no : now() - p.t < 3 * DAY ? 'It is written out here tomorrow morning.' : '' : '';
  return `<article class="post" id="r-${esc(p.id)}"><div class="who"><div><h3>${esc(p.title)}</h3><p class="soft small">${p.mine ? 'Yours' : `By ${esc(p.name)}`}</p></div>${p.mine ? `<button class="txt" data-a="editrec:${esc(p.mine)}">Edit</button>` : ''}</div>${shots(p, p.title)}${u || p.notes || old ? '<div class="told">' : ''}${u ? `<a class="btn" href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">Open the recipe</a><p class="soft small host">${esc(u.hostname.replace(/^www\./, ''))}</p>${soon ? `<p class="soft small">${esc(soon)}</p>` : ''}` : ''}${p.notes ? `<p class="lines">${esc(p.notes)}</p>` : ''}
  ${old ? `<details data-k="r-${esc(p.id)}" ${opened.has('r-' + p.id) ? 'open' : ''}><summary><b>The recipe</b></summary><div class="body">${p.ing ? `<h3>Ingredients</h3><p class="lines">${esc(p.ing)}</p>` : ''}${p.how ? `<h3>How to make it</h3><p class="lines">${esc(p.how)}</p>` : ''}</div></details>` : ''}${u || p.notes || old ? '</div>' : ''}${chat(p, 'cookbook')}</article>`;
}
function community() {
  const head = `<div class="hero"><div class="in"><div class="wide"><h1>The Bread Community</h1><p>See what everyone is baking, and share your best recipes.</p></div></div></div>`;
  if (!SITE_APP) return `${head}<section><div class="in"><p>The community is on the Sunday Loaf website, where you bake with your own account.</p><a class="btn go" href="${SITE}" target="_blank" rel="noopener">Open the website</a></div></section>`;
  if (!who) return `${head}<section><div class="in"><p>Create an account to join. Others only see what you choose to share.</p><div class="ways"><button class="go" data-a="acc:up">Create account</button><button data-a="acc:in">Log in</button></div></div></section>`;
  listen(); const k = KIND(), L = FEED[k], wait = L === 'lost' ? 'Can’t reach the community right now. Reload the page to try again.' : !L ? (navigator.onLine ? 'Loading…' : 'You need a connection to see this the first time.') : '';
  const tabs = `<div class="seg duo" role="group">${[['breads', 'Posts'], ['recipes', 'Recipes']].map(([x, t]) => `<button data-a="comm:${x}" aria-pressed="${comm === x}">${t}</button>`).join('')}</div>`, more = Array.isArray(L) && L.length >= LIMIT[k] && LIMIT[k] < 200 ? '<button data-a="older">Show older</button>' : '';
  let body = ''; if (Array.isArray(L)) hear(k, L);
  if (k === 'feed') {
    // Only the last bread is offered, and only until it is shared
    const b = BREADS[0] && !BREADS[0].shared && now() - BREADS[0].t < 7 * DAY ? BREADS[0] : null, gone = RECS.filter(r => r.post && r.del && now() - r.del < KEEP); let day = null;
    body = `<div class="cue new"><button class="mind" data-a="newpost"><span class="face" aria-hidden="true">${esc([...myName()][0].toUpperCase())}</span><span class="field">What’s on your mind?</span>${CAM}</button>${b ? `<div class="set"><div><b>${b.other ? `Share your ${esc(b.mine.title)}?` : 'Share your last bread?'}</b><br><span class="soft small">You baked it ${long(b.t)}</span></div><button data-a="share:${esc(b.id)}">Share</button></div>` : ''}</div>`
      + (wait ? `<p class="soft">${wait}</p>` : !L.length ? '<p class="soft">No posts yet. Yours can be the first.</p>' : L.map(p => { const d = dname(p.t), h = d === day ? '' : `<h2 class="day">${d}</h2>`; day = d; return h + postOf(p); }).join(''))
      + (gone.length ? `<details class="bin" data-k="postbin" ${opened.has('postbin') ? 'open' : ''}><summary>Deleted posts (${gone.length})</summary><p class="soft small">You can put a post back for 30 days.</p>${gone.map(r => `<div class="set"><div>${esc((r.say || 'Photo').slice(0, 60))}</div><button data-a="unpost:${esc(r.id)}">Put back</button></div>`).join('')}</details>` : '');
  } else {
    getWritten(); wishMine(); const gone = RECS.filter(r => !r.post && r.del && now() - r.del < KEEP);
    body = '<button class="go" data-a="newrec">Share a recipe</button>' + (wait ? `<p class="soft">${wait}</p>` : !L.length ? '<p class="soft">No recipes yet. Pancakes, crackers, your best loaf: anything goes.</p>' : L.map(recOf).join(''))
      + (gone.length ? `<details class="bin" data-k="recbin" ${opened.has('recbin') ? 'open' : ''}><summary>Deleted recipes (${gone.length})</summary><p class="soft small">You can put a recipe back for 30 days.</p>${gone.map(r => `<div class="set"><div>${esc(r.title)}</div><button data-a="unrec:${esc(r.id)}">Put back</button></div>`).join('')}</details>` : '');
  }
  return `${head}<section class="feed"><div class="in">${tabs}${body}${more}</div></section>`;
}
const show = html => { $('dlg').innerHTML = html; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; $('dlgt').focus({ preventScroll: true }); };
function openShare(b) {
  if (!b) return; draft = { kind: 'share', id: b.id, photo: b.photo || null, photo2: b.photo2 || null };
  show(`<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${b.other ? `Share ${esc(b.mine.title)}` : 'Share your bread'}</h2><div id="ph">${picBox(b, 'dlg')}</div>${b.loaves > 1 ? `<p class="soft small">${b.other ? 'Amounts for one' : b.loaves === 2 ? 'Two breads, each with' : 'Amounts for one bread'}</p>` : ''}${amounts({ flour: each(b, 'flour'), water: each(b, 'water'), starter: each(b, 'starter'), salt: each(b, 'salt'), whole: each(b, 'whole'), more: moreSaid(b) })}
  <label>In your own words<textarea name="say" rows="2" maxlength="600">${esc(b.say)}</textarea></label><p class="soft small">Everyone with an account can see this and your name, ${esc(myName())}.</p><p id="err" class="small" style="color:var(--red)" role="alert"></p>
  <div class="btns"><button class="go" type="submit" value="ok">Share</button><button type="button" data-a="close">Cancel</button></div></form>`);
}
function sendShare(f) {
  const d = draft, b = BREADS.find(x => x.id === d.id); if (!b) return closeDlg(); if (!photosOf(d).length) return $('err').textContent = 'Add a photo first.';
  const n = { ...b, say: f.say.trim(), ...Object.fromEntries(PH.filter(k => d[k] || b[k]).map(k => [k, d[k]])) }; closeDlg(); putBread(n); for (const k of PH) if (n[k] !== b[k]) picDrop(b[k]); shareBread(n);
}
// A post about anything: words, photos or both. Kept in the account too (recipes/<id> with post: 1), so it is never only in the community
const PDRAFT = () => 'sl-post-' + who.uid, putPost = (r, old) => { RECS = RECS.filter(x => x.id !== r.id).concat(r); store.set('recipes/' + r.id, bare(r)); if (r.del) dropPost('feed', r.id, photosOf(r)); else inTurn(() => C.community.post('feed', r.id, { t: r.t, name: myName(), say: r.say || '' }, photosOf(r), photosOf(old).filter(p => !photosOf(r).includes(p)))); render(); };
function postForm(r) {
  const say = r ? r.say || '' : ls.get(PDRAFT()) || ''; draft = { kind: 'post', id: r?.id, photo: r?.photo || null, photo2: r?.photo2 || null };
  show(`<form method="dialog" novalidate><h2 id="dlgt" tabindex="-1" autofocus>${r ? 'Edit your post' : 'New post'}</h2><textarea id="postsay" name="say" rows="4" maxlength="2000" placeholder="What’s on your mind?" aria-label="What’s on your mind?">${esc(say)}</textarea><div id="ph">${picBox(draft, 'dlg')}</div><p class="soft small">Everyone with an account can see this and your name, ${esc(myName())}.</p><p id="err" class="small" style="color:var(--red)" role="alert"></p><div class="btns"><button class="go" type="submit" value="ok">${r ? 'Save' : 'Post'}</button>${r ? `<button type="button" class="bad" data-a="delpost:${esc(r.id)}">Delete</button>` : ''}<button type="button" data-a="close">Cancel</button></div></form>`);
  if (!r) $('postsay').focus({ preventScroll: true });
}
function sendPost(f) {
  const d = draft, old = d.id && RECS.find(x => x.id === d.id), say = f.say.trim(); if (!say && !photosOf(d).length) return $('err').textContent = 'Write something or add a photo.';
  const r = { ...(old || { id: rid(), t: now(), post: 1 }), say, ...Object.fromEntries(PH.filter(k => d[k] || old?.[k]).map(k => [k, d[k]])) }; if (!old) ls.del(PDRAFT()); closeDlg(); if (!old && comm !== 'breads') comm = 'breads'; putPost(r, old); for (const k of PH) if (old && r[k] !== old[k]) picDrop(old[k]); toast(old ? 'Changed' : 'Posted');
}
document.addEventListener('input', e => { if (draft?.kind === 'post' && !draft.id && e.target.id === 'postsay') ls.set(PDRAFT(), e.target.value); });
// A recipe is kept in the account too, so it is never only in the community
const DRAFT = () => 'sl-recipe-' + who.uid, putRec = (r, old) => { RECS = RECS.filter(x => x.id !== r.id).concat(r); store.set('recipes/' + r.id, bare(r)); if (r.del) dropPost('cookbook', r.id, photosOf(r)); else inTurn(() => C.community.post('cookbook', r.id, { t: r.t, name: myName(), title: r.title, link: r.link || '', notes: r.notes || '', ...(r.ing ? { ing: r.ing } : {}), ...(r.how ? { how: r.how } : {}) }, photosOf(r), photosOf(old).filter(p => !photosOf(r).includes(p)))); render(); };
const notesOf = r => r.notes ?? [r.ing, r.how].filter(Boolean).join('\n\n');
function recForm(r) {
  let v = asLink(r); if (!r) try { v = JSON.parse(ls.get(DRAFT())); } catch {} v ||= {}; draft = { kind: 'recipe', id: r?.id }; const notes = notesOf(v);
  show(`<form method="dialog" novalidate><h2 id="dlgt" tabindex="-1" autofocus>${r ? 'Edit your recipe' : 'Share a recipe'}</h2>${r ? `<label>What is it called?<input name="title" type="text" maxlength="80" value="${esc(titleOf(v))}"></label>` : ''}<label>Link to the recipe<input name="link" type="url" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" value="${esc(v.link)}"></label><label>Notes<textarea name="notes" rows="3" maxlength="${Math.max(2000, notes.length)}">${esc(notes)}</textarea></label>
  <p class="soft small">${r ? '' : 'The recipe is written out here the next morning. '}Everyone with an account can see this and your name, ${esc(myName())}. The link itself is public.</p><p id="err" class="small" style="color:var(--red)" role="alert"></p><div class="btns"><button class="go" type="submit" value="ok">${r ? 'Save' : 'Share'}</button>${r ? `<button type="button" class="bad" data-a="delrec:${esc(r.id)}">Delete</button>` : ''}<button type="button" data-a="close">Cancel</button></div></form>`);
}
// What is typed is kept until it is shared, also if the page closes
document.addEventListener('input', () => { if (draft?.kind === 'recipe' && !draft.id) ls.set(DRAFT(), JSON.stringify(Object.fromEntries(new FormData($('dlg').querySelector('form'))))); });
function sendRec(f) {
  const d = draft, old = d.id && RECS.find(x => x.id === d.id), notes = f.notes.trim(), u = f.link.trim() ? linkOf(f.link) : null, title = f.title?.trim() ?? (u ? `Recipe from ${u.hostname.replace(/^www\./, '')}`.slice(0, 80) : ''), no = t => { $('err').textContent = t; };
  if (old && !title) return no('Give it a name.'); if (f.link.trim() && !u) return no('That link doesn’t look right. Copy it from the page with the recipe.'); if (!u && !(old && !old.link)) return no('Add a link to the recipe.');
  const { ing, how, ...was } = old || { id: rid(), t: now() }, r = { ...was, title, link: u ? u.href : '', notes }; closeDlg(); if (!old) ls.del(DRAFT()); putRec(r, old); if (u) wish(u.href); toast(old ? 'Changed' : 'Your recipe is shared', old ? () => putRec(old, r) : null);
}
function commDo(a, k, v) {
  if (a === 'comm') { comm = k; render(); return true; } if (a === 'shot') { const u = shotUrl(k); draft = null; if (u) show(`<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>Photo</h2><div class="big"><img src="${esc(u)}" alt=""></div><div class="btns"><button type="button" class="go" data-a="close">Close</button></div></form>`); return true; }
  if (!who) return false; const r = RECS.find(x => x.id === k);
  if (a === 'older') { LIMIT[KIND()] = Math.min(200, LIMIT[KIND()] + STEP); render(); }
  else if (a === 'share') openShare(BREADS.find(b => b.id === k));
  else if (a === 'unshare') { const b = BREADS.find(b => b.id === k), p = Array.isArray(FEED.feed) && FEED.feed.find(p => p.mine === k); if (b?.shared) { putBread(noShare(b)); toast('No longer shared', () => putBread(b)); } else if (p) dropPost('feed', k, p.photos.map(x => x.slice(who.uid.length + 1))); }
  else if (a === 'cheer') { if (now() < skip) { skip = 0; return true; } clearTimeout(hover); const has = (CHEERS[k] || []).some(x => x.mine); if (has) { closeReacts(); cheer(k, null); } else { react(k, 'like'); if (!ls.get('sl-hold')) { ls.set('sl-hold', 1); toast('Hold Like to pick a bread'); } } }
  else if (a === 'react') { const b = reacts && [...reacts.box.children].find(b => b.dataset.a.endsWith(':' + v)); react(k, v, b); }
  else if (a === 'talks') openTalk(k); else if (a === 'whos') openTalk(k, true); else if (a === 'shut') closeTalk();
  else if (a === 'talk') { const el = $('c-' + k), t = el.value.trim(); if (!t) { el.focus(); return true; } el.value = ''; delete typed[k]; C.community.say(k, t.slice(0, 500), myName()); render(); const l = document.querySelector('#talks .said'); if (l) l.scrollTop = l.scrollHeight; }
  else if (a === 'unsay') { const c = Object.values(SAYS).flat().find(c => c.id === k); if (c?.mine) { C.community.unsay(k); toast('Deleted', () => C.community.say(c.post, c.text, c.name, c.mine, c.t)); } else if (c) ask('Delete this comment?', `${esc(c.name)} wrote it on your post. It can’t be brought back.`, `<button type="button" class="go" data-a="unsayyes:${esc(k)}">Delete</button><button type="button" data-a="close">Cancel</button>`); }
  else if (a === 'unsayyes') { closeDlg(); C.community.unsay(k); toast('Deleted'); }
  else if (a === 'willshare') { saveB({ share: k === 'yes' }); }
  else if (a === 'newpost') postForm(); else if (a === 'editpost') { if (r) postForm(r); }
  else if (a === 'delpost') { closeDlg(); if (r) { putPost({ ...r, del: now() }, r); toast('Deleted', () => putPost(r)); } } else if (a === 'unpost') { if (r) { const { del, ...x } = r; putPost(x); toast('Your post is back'); } }
  else if (a === 'newrec') recForm(); else if (a === 'editrec') { if (r) recForm(r); }
  else if (a === 'delrec') { closeDlg(); if (r) { putRec({ ...r, del: now() }, r); toast('Deleted', () => putRec(r)); } } else if (a === 'unrec') { if (r) { const { del, ...x } = r; putRec(x); toast('Your recipe is shared again'); } }
  else return false; return true;
}

// ---------- account, only on the website: who you are, and everything saved online (account.js)
// Without an account all of it is only in this browser. `gate` is a page shown instead of the app: welcome, ask, moving, stuck
const SITE_APP = !window.claude, LOCAL = 'sunday-loaf', LEVELS = [['spontaneous', 'Spontaneous Baker'], ['enthusiast', 'Bread Enthusiast'], ['pro', 'Sourdough Pro']];
let gate = null, C = null, who = null, prof = null, synced = true, moved = '', found = null, copy = null;
const getC = async () => C ||= await import('./account.js');
const PATH = /^(state|events|bakes|notes|recipes)\/[\w-]{1,60}$/, SLOT = SLOTS.map(k => 'state/' + k);
const localData = () => { try { const d = JSON.parse(ls.get(LOCAL)); return d && Object.keys(d).length ? d : null; } catch { return null; } };
const count = (d, k) => Object.keys(d).filter(p => p.startsWith(k + '/') && !d[p]?.del).length, many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const inside = d => { const L = [count(d, 'bakes') && many(count(d, 'bakes'), 'bread', 'breads'), count(d, 'recipes') && many(count(d, 'recipes'), 'recipe', 'recipes'), count(d, 'events') && many(count(d, 'events'), 'diary line', 'diary lines')].filter(Boolean); return L.join(', ').replace(/, (?=[^,]*$)/, ' and ') || 'your settings'; };
const gatePage = () => ({
  welcome: `<div class="hero"><div class="in"><div class="wide"><h1>Welcome to Sunday&nbsp;Loaf</h1><p>Look after your sourdough starter and bake bread, one step at a time.</p></div></div></div>
    <section><div class="in"><p>With an account, your starter, breads and photos are saved online. You still have them if you change phone or clear your browser.</p><div class="ways"><button class="go" data-a="acc:up">Create account</button><button data-a="acc:in">Log in</button></div>
    ${navigator.standalone ? '<p class="soft small">Already logged in in Safari? Log in here too, just once. The app on your Home Screen keeps its own login.</p>' : ''}<button class="quiet" data-a="solo">Use it without an account</button><p class="soft small" style="text-align:center;margin-top:-10px">Then it’s only saved in this browser.</p></div></section>`,
  ask: `<div class="hero"><div class="in"><div class="wide"><h1>Add what’s in this browser?</h1><p>There ${/^1 /.test(found || '') && !/ and /.test(found) ? 'is' : 'are'} ${esc(found)} here from before you logged in.</p></div></div></div>
    <section><div class="in"><div class="ways"><button class="go" data-a="move">Add it</button><button data-a="leave">Not now</button></div><p class="soft small">Say “Not now” if it belongs to someone else. It stays in this browser.</p></div></section>`,
  moving: `<div class="hero"><div class="in"><div class="wide"><h1>Saving your breads online</h1><p>Keep this page open. ${esc(moved)}</p></div></div></div>`,
  stuck: `<div class="hero"><div class="in"><div class="wide"><h1>Not everything is online yet</h1><p>Nothing is lost. It’s still in this browser. Check your connection and try again.</p></div></div></div><section><div class="in"><button class="go" data-a="move">Try again</button></div></section>`,
}[gate] || '');
const saveOnline = () => !SITE_APP || who || !EV.length ? '' : `<section class="band"><div class="in"><h2>Save it online</h2><p>Right now everything is only in this browser. With an account you still have it if you change phone or clear your browser.</p><div class="ways"><button class="go" data-a="acc:up">Create account</button><button data-a="acc:in">Log in</button></div></div></section>`;
function accountBox() {
  if (!SITE_APP) return '';
  const lv = LEVELS.find(l => l[0] === prof?.level), me = who && `<div class="set"><div><b>${esc(prof?.name || 'You')}</b><br><span class="soft small">${lv ? lv[1] + '<br>' : ''}<span style="overflow-wrap:anywhere">${esc(who.email)}</span></span></div><button data-a="acc:me">Edit</button></div>
    <div class="set"><div><b>${synced ? 'Everything is saved online' : 'Saved on this phone'}</b>${synced ? '' : '<br><span class="soft small">It goes online when you have a connection</span>'}</div><button data-a="logout">Log out</button></div>`;
  return `<div class="gbox">${group(who ? 'Account' : 'Your data', `${me || ''}<div class="set"><div><b>Your own copy</b><br><span class="soft small">A file with everything, photos too</span></div><div class="row"><button data-a="copy">Save</button><button data-a="uncopy">Put back</button></div></div>`)}</div>`;
}
const WHY = { 'auth/email-already-in-use': 'That email already has an account. Log in instead.', 'auth/invalid-email': 'That email doesn’t look right.', 'auth/weak-password': 'Use a longer password.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.', 'auth/network-request-failed': 'No connection. Check it and try again.', 'auth/user-disabled': 'This account is closed.',
  ...Object.fromEntries(['invalid-credential', 'wrong-password', 'user-not-found', 'invalid-login-credentials'].map(k => ['auth/' + k, 'Wrong email or password.'])) };
function openAccount(mode, email = '') {
  draft = { kind: 'account', mode, level: mode === 'me' ? prof?.level : null };
  const field = (n, l, type, auto, v = '', more = '') => `<label>${l}<input name="${n}" type="${type}" autocomplete="${auto}" value="${esc(v)}" ${type === 'text' ? 'maxlength="60"' : 'autocapitalize="none" spellcheck="false" maxlength="200"'}>${more}</label>`;
  const level = () => `<fieldset><legend>What kind of baker are you?</legend>${LEVELS.map(([k, t]) => `<label class="opt"><input type="radio" name="level" value="${k}"${draft.level === k ? ' checked' : ''}>${t}</label>`).join('')}</fieldset>`;
  const T = { up: ['Create account', 'Create account'], in: ['Log in', 'Log in'], forgot: ['Forgot your password?', 'Send me a link'], me: ['Your account', 'Save'] }[mode];
  $('dlg').innerHTML = `<form method="dialog" novalidate><h2 id="dlgt" tabindex="-1" autofocus>${T[0]}</h2>${mode === 'forgot' ? '<p>I’ll email you a link to choose a new one.</p>' : ''}
  ${mode === 'up' || mode === 'me' ? field('name', 'Name', 'text', 'name', mode === 'me' ? prof?.name : '') + level() : ''}
  ${mode === 'me' ? '' : field('email', 'Email', 'email', mode === 'up' ? 'email' : 'username', email)}
  ${mode === 'up' ? field('pw', 'Password', 'password', 'new-password', '', '<span class="soft small">At least 8 characters</span>') + field('pw2', 'Password again', 'password', 'new-password') : mode === 'in' ? field('pw', 'Password', 'password', 'current-password') : ''}
  ${mode === 'up' ? '<p class="soft small">Your name, email, breads and photos are saved with Google Firebase. Other bakers only see your name and what you choose to share. The person who runs the app can see all of it.</p>' : ''}
  <p id="err" class="small" style="color:var(--red)" role="alert"></p><div class="btns"><button class="go" type="submit" value="ok">${T[1]}</button><button type="button" data-a="close">Cancel</button></div>
  ${mode === 'in' ? '<div class="row" style="justify-content:space-between"><button type="button" class="txt" data-a="acc:forgot">Forgot password?</button><button type="button" class="txt" data-a="acc:up">Create account</button></div>' : mode === 'up' ? '<button type="button" class="txt" data-a="acc:in">I already have an account</button>' : ''}</form>`;
  if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; $('dlgt').focus({ preventScroll: true });
}
async function accountSend(f) {
  const d = draft, m = d.mode, no = t => { if (draft === d) $('err').textContent = t; }, email = (f.email || '').trim(), name = (f.name || '').trim();
  if (d.busy) return; no('');
  if ((m === 'up' || m === 'me') && !name) return no('Write your name.');
  if ((m === 'up' || m === 'me') && !f.level) return no('Choose what kind of baker you are.');
  if (m === 'me') { const other = name !== prof?.name; prof = { ...prof, name, level: f.level }; store.set('state/profile', prof); if (other) C.community.rename(name).catch(() => {}); closeDlg(); toast('Changed'); return render(); }
  if (!/^\S+@\S+\.\S+$/.test(email)) return no(email ? WHY['auth/invalid-email'] : 'Write your email.');
  if (m !== 'forgot' && !f.pw) return no('Write your password.');
  if (m === 'up' && f.pw.length < 8) return no('The password needs at least 8 characters.');
  if (m === 'up' && f.pw !== f.pw2) return no('The two passwords are not the same.');
  const go = $('dlg').querySelector('[type=submit]'), was = go.textContent; d.busy = true; go.disabled = true; go.textContent = 'One moment…';
  try {
    const c = await getC();
    if (m === 'forgot') { await c.forgot(email); closeDlg(); return toast('If you have an account, a link is on its way. Check spam too.'); }
    const u = await (m === 'up' ? c.signUp : c.logIn)(email, f.pw);
    if (m === 'up') { ls.set('sl-profile', JSON.stringify({ uid: u.uid, name, level: f.level, t: now() })); ls.set('sl-new', u.uid); }
    ls.set('sl-user', u.uid); location.reload();
  } catch (e) { d.busy = false; go.disabled = false; go.textContent = was; no(WHY[e?.code] || (e instanceof TypeError ? WHY['auth/network-request-failed'] : 'That didn’t work. Try again.')); }
}
// Puts a whole set of data in without taking anything away: only what is missing is written. Settings only into an empty place. A bake in progress goes into a free slot
const canon = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort((a, b) => a[0] < b[0] ? -1 : 1)) : x);
async function merge(to, d, P, slots, step = () => {}) {
  const have = await to.read(true), L = [], empty = !have['state/settings'], n = P.length; let i = 0;
  for (const [id, b] of P) { step(`Photo ${++i} of ${n}.`); await to.putPhoto(id, b); } // photos first, so a bread never points at one that isn’t there
  for (const p of Object.keys(d)) if (PATH.test(p) && d[p] && typeof d[p] === 'object') {
    if (!p.startsWith('state/')) { if (!have[p] || (have[p].del && !d[p].del)) L.push([p, d[p]]); }
    else if (p === 'state/settings' && empty) L.push([p, d[p]]);
  }
  const free = SLOT.filter(p => !have[p]?.on), late = [];
  if (slots || empty) for (const p of SLOT) if (d[p]?.on && !SLOT.some(q => have[q]?.on && have[q].t === d[p].t)) { const q = free.includes(p) ? p : free[0]; if (!q) { late.push(p); continue; } free.splice(free.indexOf(q), 1); L.push([q, d[p]]); }
  L.sort((a, b) => a[0].startsWith('state/') - b[0].startsWith('state/')); // settings last: until they are there, trying again starts from the beginning
  step('Almost done.'); if (L.length) await to.write(L);
  const got = await to.read(true); for (const [p, v] of L) if (canon(got[p]) !== canon(v)) throw Error('not saved: ' + p);
  return { put: L.length, late };
}
const photoIds = d => [...new Set(Object.values(d).flatMap(photosOf).filter(x => typeof x === 'string' && /^[\w-]{1,60}$/.test(x)))];
const gather = async (d, src) => { const P = []; for (const id of photoIds(d)) { const b = await src.get(id); if (b) P.push([id, b]); } return P; };
// What was in this browser moves into the account. The browser keeps its copy under another name, so nothing is ever only in one place
async function moveIn() {
  gate = 'moving'; moved = ''; render();
  try {
    const raw = ls.get(LOCAL), d = localData(); if (d) { const r = await merge(C, d, window.indexedDB ? await gather(d, picSrc) : [], true, t => { moved = t; render(); });
      if (!ls.set(`${LOCAL}-moved-${now()}`, raw)) throw Error('full'); ls.del(LOCAL); if (r.late.length) setTimeout(() => toast('A bread in progress had no free place. It is still in this browser.'), 1500); }
    ls.del('sl-new'); openCloud();
  } catch (e) { console.warn(e); gate = 'stuck'; render(); }
}
function openCloud() {
  gate = null; const p = (() => { try { return JSON.parse(ls.get('sl-profile')); } catch { return null; } })();
  $('app').innerHTML = '<div class="hero"><div class="in"><h1>Sunday Loaf</h1><p class="wide">Loading your starter…</p></div></div>'; document.body.removeAttribute('data-gate');
  const db = C.db(); C.online(x => { if (x !== synced) { synced = x; render(); } }, e => { note = `That was not saved online (${e?.code || 'error'}). Reload the page and try again.`; render(); });
  pics = blobPics(C.photos); vault = C; dbStore(db);
  db.doc('state/profile').onSnapshot(x => { if (x.exists) { prof = x.data(); render(); } }, () => {});
  if (p?.uid === who.uid) { const { uid, ...o } = p; prof = o; C.store.set('state/profile', o); C.flush(60000).then(() => ls.del('sl-profile'), () => {}); }
}
async function siteBoot() {
  navigator.storage?.persist?.().catch(() => {});
  // sl-phone: someone has been logged in here. Then Firebase is asked, so a login that was missed once is found again
  const out = () => { if (!localData() && !ls.get('sl-solo')) gate = 'welcome'; return localStore(); }, was = ls.get('sl-user');
  if (!was && !ls.get('sl-phone')) return out();
  try { await getC(); who = await C.user(); } catch { if (!was) return out(); note = 'Can’t reach your account. Your breads are safe. Check your connection and reload the page.'; $('app').innerHTML = ''; return render(); }
  if (!who && !was) return out();
  if (!who && !ls.get('sl-again')) { ls.set('sl-again', 1); return location.reload(); } // the phone's storage can be slow to wake up: look twice before asking for the password
  ls.del('sl-again'); if (who) ls.set('sl-user', who.uid);
  if (!who) { ls.del('sl-user'); if (!localData()) gate = 'welcome'; localStore(); return toast('You’re logged out. Log in again.'); }
  C.onOut(() => { if (!leaving) location.reload(); });
  const d = localData(); if (!d) { ls.del('sl-new'); return openCloud(); }
  if (ls.get('sl-new') === who.uid) return moveIn(); if (ls.get('sl-left') === who.uid) return openCloud();
  found = inside(d); gate = 'ask'; render();
}
let leaving = false;
async function logOut() {
  toast('Logging out…'); leaving = true;
  try { await C.logOut(); } catch { leaving = false; return toast('Not everything is online yet. Connect to the internet, then log out.'); }
  for (const k of ['sl-user', 'sl-synced', 'sl-new']) ls.del(k); location.reload();
}
const blobText = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const ask = (title, text, btns) => { draft = null; $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${title}</h2><p>${text}</p><div class="btns">${btns}</div></form>`; if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true }); };
async function saveCopy() {
  toast('Getting everything together…');
  try {
    const docs = await vault.read(false), photos = {}; let missing = 0; for (const id of photoIds(docs)) { const b = await pics?.get(id).catch(() => null); if (b) photos[id] = await blobText(b); else missing++; }
    if (copy?.url) URL.revokeObjectURL(copy.url); const n = Object.keys(photos).length;
    copy = { url: URL.createObjectURL(new Blob([JSON.stringify({ app: 'sunday-loaf', v: 1, saved: new Date(now()).toISOString(), docs, photos })], { type: 'application/json' })) };
    ask('Your copy is ready', `It has ${inside(docs)}${n ? `, and ${many(n, 'photo', 'photos')}` : ''}.${missing ? ` ${many(missing, 'photo', 'photos')} could not be fetched. Try again when you have a connection.` : ''}`, `<a class="btn go" href="${copy.url}" download="Sunday Loaf ${E.ymd(now())}.json">Save the file</a><button type="button" data-a="close">Close</button>`);
  } catch { toast('The copy was not made. Check your connection and try again.'); }
}
const copyIn = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true, id: 'copy' }); document.body.append(copyIn);
copyIn.addEventListener('change', async () => {
  const f = copyIn.files[0]; copyIn.value = ''; if (!f) return;
  try { const x = JSON.parse(await f.text()); if (x.app !== 'sunday-loaf' || !x.docs) throw 0; copy = { ...copy, x }; ask('Put this copy back?', `It has ${inside(x.docs)} from ${pday(+new Date(x.saved))}. Only what you’re missing is added. Nothing you have now is removed.`, '<button type="button" class="go" data-a="putback">Put it back</button><button type="button" data-a="close">Cancel</button>'); }
  catch { toast('That file is not a copy from Sunday Loaf.'); }
});
async function putBack() {
  const x = copy?.x; closeDlg(); if (!x) return; toast('Putting it back…');
  try { const P = []; for (const id of photoIds(x.docs)) if (/^data:image\/(webp|jpeg|png);base64,/.test(x.photos?.[id])) P.push([id, await (await fetch(x.photos[id])).blob()]);
    const docs = Object.fromEntries(Object.entries(x.docs).map(([p, v]) => [p, v?.shared ? noShare(v) : v])), r = await merge(vault, docs, P, false); toast(r.put ? 'Your copy is back' : 'You already had all of it'); }
  catch { toast('Not all of it was put back. Check your connection and try again.'); }
}
function acc(a, k) {
  if (!SITE_APP) return false;
  if (a === 'acc') { openAccount(k, $('dlg').open ? $('dlg').querySelector('[name=email]')?.value : ''); return true; }
  if (a === 'solo') { ls.set('sl-solo', 1); gate = null; render(); scrollTo(0, 0); return true; }
  if (a === 'move') { moveIn(); return true; }
  if (a === 'leave') { ls.set('sl-left', who.uid); openCloud(); return true; }
  if (!ready) return false;
  if (a === 'logout') logOut(); else if (a === 'copy') saveCopy(); else if (a === 'uncopy') copyIn.click(); else if (a === 'putback') putBack(); else return false;
  return true;
}

// ---------- a new version comes by itself, on the website. stamp.sh writes BUILD here and in index.html at every commit.
// The page is only reloaded when nothing can be lost: no timer that this page must ring, nothing half written, open or unsaved
const BUILD = '3a8ba6f277da', FILES = ['engine.js', 'recipe.js', 'play.js', 'bake.js', 'app.js', 'merge.js', 'account.js']; let touched = now(), looked = 0, want = '', asking = false;
for (const t of ['pointerdown', 'keydown', 'input']) document.addEventListener(t, () => touched = now(), true);
document.addEventListener('click', e => { if (e.target.type === 'file') touched = now() + 3 * 60e3; }, true); // the camera hides the page: coming back with a photo is not a quiet moment
const calm = back => ready && !gate && (EV.length || who) && !running().some(x => !x.q) && !alarm && !trial && !$('dlg').open && !sheet && !reacts && !press && !pend && !still && !leaving && !queued && !$('toast').innerHTML && !(who && !synced)
  && !Object.values(typed).some(t => t?.trim()) && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !opened.has('q-wheel') && (document.hidden || now() - touched > (back ? 1500 : 60e3));
async function renew(back) {
  if (!SITE_APP || asking || !navigator.onLine) return; asking = true;
  try {
    if (!want && now() - looked > 60e3) { looked = now(); const v = (await (await fetch(`${location.pathname}?u=${now()}`, { cache: 'no-store' })).text()).match(/name="build" content="(\w+)"/)?.[1]; if (v && v !== BUILD) want = v; }
    if (!want || !calm(back)) return; const [v, t] = (ls.get('sl-build') || '').split(' '); if (v === want && now() - t < 10 * 60e3) return; // it was just tried: never round in circles
    // The phone keeps files for ten minutes. Fetch them all again first, or the old ones would open once more
    const [page, ...L] = await Promise.all([location.pathname, ...FILES].map(async f => { const x = await fetch(f, { cache: 'reload' }); if (!x.ok) throw Error(f); return x.text(); }));
    if (!page.includes(`content="${want}"`) || !L[FILES.indexOf('app.js')].includes(`BUILD = '${want}'`)) { want = ''; return; }
    if (!calm(back)) return; ls.set('sl-build', `${want} ${now()}`); ls.set('sl-at', `${now()} ${Math.round(scrollY)}`); location.reload();
  } catch {} finally { asking = false; }
}
if (SITE_APP) {
  setInterval(() => { if (!document.hidden) renew(); }, 60e3); setTimeout(() => renew(true), 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renew(true); });
  const [t, y] = (ls.get('sl-at') || '').split(' '); if (t) { ls.del('sl-at'); if (now() - t < 30e3) { const w = setInterval(() => { if (now() - t > 60e3) clearInterval(w); if (!ready) return; clearInterval(w); scrollTo(0, +y); if ((ls.get('sl-build') || '').startsWith(BUILD)) toast('Sunday Loaf is updated'); }, 100); } }
}

// A new version reloads the page: put a half-filled dialog back
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ tab, d: draft && $('dlg').open ? { ...draft, v: Object.fromEntries(new FormData($('dlg').querySelector('form'))) } : null }));
const boot = d => { if (d?.tab) tab = d.tab; if (d?.d) { const w = setInterval(() => { if (!ready) return; clearInterval(w); const ev = d.d.id && EV.find(x => x.id === d.d.id); if (!d.d.id || ev) open(d.d.kind, ev, d.d.v); }, 200); } };
fromHash(); hot?.ready ? hot.ready(boot) : boot(hot?.data);
if (window.claude?.use) claude.use('assets').then(A => { if (A) { pics = cloudPics(A); render(); } }).catch(() => {}); else if (window.indexedDB) pics = blobPics(picSrc);
if (window.claude?.use) claude.use('db').then(db => { if (db) dbStore(db); else { note = 'Your saved data isn’t available here. Open the page while signed in to Claude.'; render(); } });
else siteBoot();
setTimeout(() => { if (ready) sweep(); }, 20e3);
}
