// What the app remembers: the settings, the bakes in progress and the finished breads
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
