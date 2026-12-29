// Accounts and online storage for the website (Google Firebase). app.js loads this file only when someone has an account or makes one; the private Claude version never does.
// These keys only say which project to talk to, they are not secret: firestore.rules decides who can read what.
import { flat, join, mine, gone, diff, build } from './merge.js';
const V = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-', [A, B, F] = await Promise.all(['app', 'auth', 'firestore'].map(x => import(`${V}${x}.js`)));
const app = A.initializeApp({ apiKey: 'AIzaSyDEzRRE-L_k8hzqfGsncJTvsJu_z3oAaUc', authDomain: 'sunday-loaf.firebaseapp.com', projectId: 'sunday-loaf', appId: '1:869778347710:web:b9ac32d89a42319a6670ef' });
const auth = B.initializeAuth(app, { persistence: [B.indexedDBLocalPersistence, B.browserLocalPersistence] });
// Everything is also kept on the phone, so the app works without a connection and sends the rest later
const fs = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
if (globalThis.EMU) { B.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(fs, '127.0.0.1', 8080); }

const KINDS = ['state', 'events', 'bakes', 'notes', 'recipes'], SLOTS = ['bake', 'bakeB', 'bakeC', 'bakeD', 'bakeE'], MONTH = 30 * 864e5, uid = () => me;
// The page belongs to the account it was opened with. If someone else logs in in another tab, it starts over and can never write in theirs
let me = null;
const ref = p => F.doc(fs, 'users', uid(), ...p.split('/')), col = c => F.collection(fs, 'users', uid(), c);
const get = k => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const within = (p, ms = 30000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(Error('slow'), { code: 'slow' })), ms))]);

export const user = async () => { await auth.authStateReady(); me = auth.currentUser?.uid; return auth.currentUser; };
export const onOut = f => B.onAuthStateChanged(auth, u => u?.uid === me || f());
export const signUp = (email, pw) => B.createUserWithEmailAndPassword(auth, email, pw).then(r => r.user);
export const logIn = (email, pw) => B.signInWithEmailAndPassword(auth, email, pw).then(r => r.user);
export const forgot = email => B.sendPasswordResetEmail(auth, email);
export const flush = ms => within(F.waitForPendingWrites(fs), ms);
export async function logOut() { await flush(10000); await B.signOut(auth); await F.terminate(fs); await F.clearIndexedDbPersistence(fs).catch(() => {}); }

let open = 0, tell = () => {}, fail = () => {};
export const online = (f, bad) => { tell = f; fail = bad; f(open === 0); F.waitForPendingWrites(fs).then(() => tell(open === 0)); };
const track = p => { open++; tell(false); return p.catch(fail).finally(() => { open--; tell(open === 0); }); };

// ---------- what is saved, and how two phones share it (merge.js)
// D holds everything seen so far as parts with times. In the database a document is { t: to sort by, w: { <phone>: { <part>: "[time, value]" } } }, `j` is the first version's whole text
const phone = get('sl-phone') || (keep('sl-phone', Math.random().toString(36).slice(2, 10)), get('sl-phone')) || Math.random().toString(36).slice(2, 10);
const D = {}; let top = 0;
const tick = () => top = Math.max(Date.now(), top + 1); // always after everything seen, also when the other phone's clock is ahead
const old = v => Object.fromEntries(Object.entries(flat(v)).map(([p, x]) => [p, [0, x]]));
function take(p, d) {
  const cols = Object.entries(d.w || {}).map(([who, c]) => mine(Object.fromEntries(Object.entries(c).map(([k, x]) => [k, JSON.parse(x)])), who));
  D[p] = join(D[p] || {}, ...(d.j ? [old(JSON.parse(d.j))] : []), ...cols); for (const k in D[p]) top = Math.max(top, D[p][k][0]);
}
const ok = (p, v) => p.startsWith('events/') ? !!v.kind : p.startsWith('bakes/') || p.startsWith('state/b~') ? !!v.a : Object.keys(v).length > 0; // half a thing, left after the rest was cleared out, is not shown
const see = p => { if (!D[p] || gone(D[p])) return null; const v = build(D[p]); return ok(p, v) ? v : null; };
const put = (p, parts) => { D[p] = join(D[p] || {}, mine(parts, phone)); return [ref(p), { t: Number(see(p)?.t) || Date.now(), w: { [phone]: Object.fromEntries(Object.entries(parts).map(([k, x]) => [k, JSON.stringify(x)])) } }]; };

// A bake is a document of its own, named after when it began. The app has three places for bakes: which one it stands in is only decided on this phone.
// So when two phones each begin a bread without a connection, both breads are there afterwards
const at = {}, idOf = v => 'state/b~' + Number(v.t).toString(36);
function places() {
  const L = Object.keys(D).filter(p => p.startsWith('state/b~')).map(p => [p, see(p)]).filter(x => x[1]?.on).sort((a, b) => a[1].t - b[1].t), open = L.map(x => x[0]);
  for (const k of SLOTS) if (!open.includes(at[k])) at[k] = null;
  for (const p of open) if (!SLOTS.some(k => at[k] === p)) { const want = D[p]['@slot'] && JSON.parse(D[p]['@slot'][1]), k = at[want] === null ? want : SLOTS.find(k => !at[k]); if (k) at[k] = p; }
}
const slotOf = p => p.startsWith('state/') && SLOTS.includes(p.slice(6)) ? p.slice(6) : null;
const value = p => { const k = slotOf(p); return k ? (at[k] ? see(at[k]) : null) : see(p); };
// From "save this" to the parts that are new
function plan(p, v, was0) {
  const k = slotOf(p), time = tick(), end = q => put(q, { on: [time, 'false'] });
  if (!k) { const x = diff(D[p] || {}, v || {}, time, was0); return Object.keys(x).length ? [put(p, x)] : []; }
  if (!v?.on) { const q = at[k]; at[k] = null; return q ? [end(q)] : []; }
  const q = idOf(v), was = at[k], out = []; for (const s of SLOTS) if (at[s] === q) at[s] = null; at[k] = q;
  if (was && was !== q && !SLOTS.some(s => at[s] === was)) out.push(end(was));
  const x = diff(D[q] || {}, v, time); if (!D[q]) x['@slot'] = [time, JSON.stringify(k)]; if (Object.keys(x).length) out.push(put(q, x)); return out;
}
const send = L => { for (const [r, d] of L) track(F.setDoc(r, d, { merge: true })); };
// Written on the phone at once. Nothing waits for the answer: without a connection it only comes when the phone is online again
export const store = { set: (p, v, was) => send(plan(p, v, was)),
  del: p => { if (p.startsWith('bakes/')) { delete D[p]; track(F.deleteDoc(ref(p))); } else send([put(p, { '!': [tick(), '1'] })]); } };
// The first version kept a bake in one of three fixed documents: move it to its own
function upgrade(id, d) { if (!d.j || !SLOTS.includes(id)) return; const v = JSON.parse(d.j); if (v?.on && !D[idOf(v)]) send([put(idOf(v), { ...Object.fromEntries(Object.entries(flat(v)).map(([p, x]) => [p, [1, x]])), '@slot': [1, JSON.stringify(id)] })]); track(F.deleteDoc(ref('state/' + id))); }
// What was deleted or ended more than 30 days ago is cleared out
const clear = () => { for (const p in D) { const w = D[p], dead = gone(w) ? w['!'][0] : p.startsWith('state/b~') && w.on?.[1] === 'false' ? w.on[0] : 0; if (dead && Date.now() - dead > MONTH) { delete D[p]; track(F.deleteDoc(ref(p))); } } };

// The same shape as the database in Claude, so app.js reads both in the same way.
// What the phone remembers counts once everything has been fetched here before. Empty settings from memory never do: then it waits for the real ones
export function db() {
  const key = 'sl-synced', id = uid(), need = new Set(['state', 'events']), subs = []; let swept = false, known = get(key) === id, meta = null;
  const sure = (c, m) => { if (m.fromCache) return !known; need.delete(c); if (!need.size) { if (!known) { known = true; keep(key, id); } if (!swept) { swept = true; setTimeout(clear, 15000); } } return false; };
  const tellOne = s => { if (!meta) return; const v = value(s.p), fromCache = meta.guess || (meta.cache && s.p === 'state/settings' && !v), now = JSON.stringify([v, fromCache]); if (now === s.last) return; s.last = now; s.f({ exists: v != null, data: () => value(s.p), metadata: { fromCache } }); };
  let started = false; const start = bad => { if (started) return; started = true; F.onSnapshot(col('state'), { includeMetadataChanges: true }, q => {
    for (const d of q.docs) if (SLOTS.includes(d.id)) upgrade(d.id, d.data()); else take('state/' + d.id, d.data());
    places(); meta = { guess: sure('state', q.metadata), cache: q.metadata.fromCache }; subs.forEach(tellOne); }, bad); };
  return { store,
    doc: p => ({ onSnapshot: (f, bad) => { const s = { p, f }; subs.push(s); start(bad); tellOne(s); } }),
    collection: c => ({ orderBy: (k, dir) => ({ limit: n => ({ onSnapshot: (f, bad) => F.onSnapshot(F.query(col(c), F.orderBy(k, dir), F.limit(n)), { includeMetadataChanges: true }, q => {
      for (const d of q.docs) take(c + '/' + d.id, d.data()); const L = q.docs.map(d => [d.id, see(c + '/' + d.id)]).filter(x => x[1]).sort((a, b) => b[1].t - a[1].t);
      f({ docs: L.map(([id, v]) => ({ id, data: () => v })), metadata: { fromCache: sure(c, q.metadata) } }); }, bad) }) }) }) };
}

// A photo is at most 100 kB, so it fits in the database itself
export const photos = {
  put: async (b, id) => { const r = ref('photos/' + id); track(F.setDoc(r, { t: Date.now(), type: b.type, b: F.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer())) })); await F.getDocFromCache(r); },
  get: async id => { const r = ref('photos/' + id); let d; try { d = await F.getDocFromCache(r); } catch { d = await F.getDoc(r); } return d.exists() ? new Blob([d.data().b.toUint8Array()], { type: d.data().type }) : null; },
  del: id => track(F.deleteDoc(ref('photos/' + id))) };

// Everything at once: for a copy, and for putting things into the account. `sure` asks the server and never the phone's memory
export async function read(sure) {
  const got = await within(Promise.all(KINDS.map(async c => [c, (await (sure ? F.getDocsFromServer : F.getDocs)(col(c))).docs]))), o = {};
  for (const [c, L] of got) for (const d of L) if (c === 'state' && SLOTS.includes(d.id)) upgrade(d.id, d.data()); else take(c + '/' + d.id, d.data());
  places(); for (const p of [...Object.keys(D).filter(p => !p.startsWith('state/b~')), ...SLOTS.map(k => 'state/' + k)]) { const v = value(p); if (v) o[p] = v; }
  return o;
}
export async function write(list) { const L = list.flatMap(([p, v]) => plan(p, v)); for (let i = 0; i < L.length; i += 300) { const b = F.writeBatch(fs); for (const [r, d] of L.slice(i, i + 300)) b.set(r, d, { merge: true }); await within(b.commit()); } }
export const putPhoto = async (id, b) => within(F.setDoc(ref('photos/' + id), { t: Date.now(), type: b.type, b: F.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer())) }), 60000);

// ---------- the community: copies of what someone chose to share, open to everyone who is logged in
// feed = breads, cookbook = recipes, shots = their photos, cheers = likes and reactions, talk = comments. A name starts with the owner's id, and firestore.rules lets nobody else write there. The rest of an account stays closed
const own = id => `${uid()}_${id}`, sent = new Set();
export const community = {
  async post(kind, id, d, pics, old = []) {
    const B = []; for (const p of pics) if (!sent.has(p)) { const b = await photos.get(p); if (!b) throw Error('no photo'); B.push([p, b.type, F.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer()))]); }
    for (const [p, type, b] of B) { sent.add(p); track(F.setDoc(F.doc(fs, 'shots', own(p)), { t: Date.now(), type, b })); } // photos first, so a post never points at one that isn't there
    track(F.setDoc(F.doc(fs, kind, own(id)), { ...d, photos: pics.map(own) })); this.drop(old);
  },
  drop: L => { for (const p of L) { sent.delete(p); track(F.deleteDoc(F.doc(fs, 'shots', own(p)))); } },
  remove(kind, id, pics) { track(F.deleteDoc(F.doc(fs, kind, own(id)))); this.drop(pics); },
  watch: (kind, n, f, bad) => F.onSnapshot(F.query(F.collection(fs, kind), F.orderBy('t', 'desc'), F.limit(n)), { includeMetadataChanges: true }, q => f(q.docs.map(d => ({ ...d.data(), id: d.id, mine: d.id.startsWith(uid() + '_') ? d.id.slice(uid().length + 1) : null })), q.metadata.fromCache), bad),
  shot: async id => { const r = F.doc(fs, 'shots', id); let d; try { d = await F.getDocFromCache(r); } catch { d = await F.getDoc(r); } return d.exists() ? new Blob([d.data().b.toUint8Array()], { type: d.data().type }) : null; },
  // cheers = who likes a post and with which breads, one document per person and post. talk = comments. `post` is <kind>/<id>
  hear: (what, posts, f) => F.onSnapshot(F.query(F.collection(fs, what), F.where('post', 'in', posts), F.limit(500)), q => f(q.docs.map(d => ({ ...d.data(), id: d.id, mine: d.id.startsWith(uid() + '_') ? d.id.slice(uid().length + 1) : null }))), e => console.warn(e)),
  cheer(post, on, name) { const r = F.doc(fs, 'cheers', own(post.replace('/', '-'))); track(on.length ? F.setDoc(r, { t: Date.now(), post, on, ...(name ? { name } : {}) }) : F.deleteDoc(r)); },
  say: (post, text, name, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7), t = Date.now()) => track(F.setDoc(F.doc(fs, 'talk', own(id)), { t, post, name, text })),
  unsay: id => track(F.deleteDoc(F.doc(fs, 'talk', id))),
  // A link someone shares is put on the list of recipes to write out (firestore.rules, links). Only the address: no name, nothing about who
  wish: link => F.setDoc(F.doc(fs, 'links', Date.now().toString(36) + Math.random().toString(36).slice(2, 12)), { t: Date.now(), link }),
  // When a post is gone for good, so is what was said about it
  async clear(kind, id) { for (const what of ['cheers', 'talk']) { const q = await F.getDocs(F.query(F.collection(fs, what), F.where('post', '==', `${kind}/${own(id)}`), F.limit(500))); for (const d of q.docs) track(F.deleteDoc(d.ref)); } },
  // A new name also goes on what was shared and said before
  async rename(name) { const I = F.documentId(); for (const k of ['feed', 'cookbook', 'talk', 'cheers']) { const q = await F.getDocs(F.query(F.collection(fs, k), F.where(I, '>=', uid() + '_'), F.where(I, '<', uid() + '`'), F.limit(100))); for (const d of q.docs) track(F.setDoc(d.ref, { name }, { merge: true })); } },
};
