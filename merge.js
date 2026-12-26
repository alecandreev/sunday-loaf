// Two phones, one bread. Nothing is saved as a whole: each phone only writes the parts it changed, each with the time, and only in its own column. So nobody can write over anybody.
// Whoever reads puts the columns together: for every part the newest change counts. The order they arrive in makes no difference, so all phones end up with the same.
// A part ("leaf") is [time, value as text], or [time] when it was taken away. "!" says whether the whole thing was deleted, "@..." are notes that are not part of the thing itself.
const MAPS = ['done', 'timers', 'phone'], LISTS = { temps: 't', colds: 't', extra: 'id' }; // every tick, timer, reading, pause and extra fold is a part of its own
const hidden = p => p[0] === '!' || p[0] === '@', isMap = v => v && typeof v === 'object' && !Array.isArray(v), str = v => JSON.stringify(v);

export function flat(v) {
  const o = {};
  for (const k of Object.keys(v || {})) {
    const x = v[k]; if (x === undefined) continue;
    if (MAPS.includes(k) && isMap(x)) { o[k] = '{}'; for (const s of Object.keys(x)) if (x[s] !== undefined) o[k + '.' + s] = str(x[s]); }
    else if (LISTS[k] && Array.isArray(x) && x.every(e => e?.[LISTS[k]] != null)) { o[k] = str(x.map(e => String(e[LISTS[k]]))); for (const e of x) o[k + '.' + e[LISTS[k]]] = str(e); }
    else o[k] = str(x);
  }
  return o;
}
const newer = (a, b) => !a || b[0] > a[0] || (b[0] === a[0] && String(b[1]) > String(a[1]));
export function join(...views) { const o = {}; for (const w of views) for (const p in w) if (newer(o[p], w[p])) o[p] = w[p]; return o; }
export const mine = (parts, phone) => { const { '@i': i, ...o } = parts; return i ? { ...o, ['@i.' + phone]: i } : o; }; // one phone's column, as it is joined with the others
// Deleted, unless something was changed after that: then it comes back whole
export const gone = w => w['!']?.[1] === '1' && !Object.keys(w).some(p => !hidden(p) && w[p][0] > w['!'][0]);
// How far the recipe is: the newest wins here too, so going back works. But when two phones went on without knowing of each other, the one that got furthest does.
// "@i" is that step with what the phone knew when it wrote it; it is kept once per phone ("@i.<phone>")
const steps = w => Object.keys(w).filter(p => p.startsWith('@i.')).map(p => w[p]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
const far = w => { const L = steps(w); return L.length ? Math.max(...L.filter((x, n) => !n || x[0] > L[0][2]).map(x => x[1])) : null; };
// `was` is what the app had before, for settings: a value nobody touched is only the app's own standard and gives way to a real choice
// Photos: "@p.<id>" says one was put here, "@x.<id>" that it was taken away on purpose. Two phones that each fill the first place without knowing: the other photo moves to the free one
const PH = ['photo', 'photo2'];
export function diff(w, v, time, was) {
  const f = flat(v), b = was && flat(was), o = {}; for (const p in f) if (p !== 'i' && w[p]?.[1] !== f[p]) o[p] = [b && b[p] === f[p] ? 1 : time, f[p]];
  if ('i' in f && String(far(w) ?? w.i?.[1]) !== f.i) { o.i = [time, f.i]; o['@i'] = [time, v.i, steps(w)[0]?.[0] || 0]; }
  for (const p in w) if (!hidden(p) && w[p].length > 1 && !(p in f)) o[p] = [time];
  const pics = x => PH.map(k => x[k]).filter(i => typeof i === 'string'), had = pics(build(w)), has = pics(v || {});
  for (const i of has) if (!had.includes(i)) o['@p.' + i] = [time, '1']; for (const i of had) if (!has.includes(i)) o['@x.' + i] = [time, '1'];
  if (w['!']?.[1] === '1') o['!'] = [time, '0'];
  return o;
}
export function build(w) {
  const o = {}, subs = {}, has = p => w[p]?.length > 1;
  for (const p in w) if (!hidden(p) && p.includes('.') && has(p)) { const i = p.indexOf('.'); (subs[p.slice(0, i)] ||= {})[p.slice(i + 1)] = JSON.parse(w[p][1]); }
  for (const p in w) if (!hidden(p) && !p.includes('.') && has(p)) o[p] = JSON.parse(w[p][1]);
  for (const k of new Set([...Object.keys(subs), ...Object.keys(o)])) {
    const s = subs[k];
    if (MAPS.includes(k)) { if (s) o[k] = s; }
    else if (LISTS[k] && (s || Array.isArray(o[k]))) { const L = Array.isArray(o[k]) ? o[k] : [], x = s || {}; o[k] = [...L.filter(i => i in x), ...Object.keys(x).filter(i => !L.includes(i)).sort()].map(i => x[i]); if (LISTS[k] === 't') o[k].sort((a, b) => a.t - b.t); }
  }
  const lost = Object.keys(w).filter(p => p.startsWith('@p.') && !(w['@x.' + p.slice(3)]?.[0] >= w[p][0])).map(p => p.slice(3)).filter(i => !PH.some(k => o[k] === i)).sort();
  for (const k of PH) if (!o[k] && lost.length) o[k] = lost.shift();
  const i = far(w); if (i != null && 'i' in o) o.i = i;
  return o;
}
