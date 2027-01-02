// Times, dates, grams and the jar, as text and picture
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
