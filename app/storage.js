// Reading and saving: the database in Claude, or this browser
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
