// Accounts and online storage for the website (Google Firebase). app.js loads this file only when someone has an account or makes one; the private Claude version never does.
// These keys only say which project to talk to, they are not secret: firestore.rules decides who can read what.
const V = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-', [A, B, F] = await Promise.all(['app', 'auth', 'firestore'].map(x => import(`${V}${x}.js`)));
const app = A.initializeApp({ apiKey: 'AIzaSyDEzRRE-L_k8hzqfGsncJTvsJu_z3oAaUc', authDomain: 'sunday-loaf.firebaseapp.com', projectId: 'sunday-loaf', appId: '1:869778347710:web:b9ac32d89a42319a6670ef' });
const auth = B.initializeAuth(app, { persistence: [B.indexedDBLocalPersistence, B.browserLocalPersistence] });
// Everything is also kept on the phone, so the app works without a connection and sends the rest later
const fs = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
if (globalThis.EMU) { B.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(fs, '127.0.0.1', 8080); }

const KINDS = ['state', 'events', 'bakes', 'notes'], uid = () => auth.currentUser.uid;
const ref = p => F.doc(fs, 'users', uid(), ...p.split('/')), col = c => F.collection(fs, 'users', uid(), c);
// Saved as text, so it comes back exactly as it was. `t` is outside to sort by
const box = v => ({ t: Number(v?.t) || Date.now(), j: JSON.stringify(v ?? null) }), unbox = d => JSON.parse(d.data().j);
const within = (p, ms = 30000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(Error('slow'), { code: 'slow' })), ms))]);

export const user = async () => { await auth.authStateReady(); return auth.currentUser; };
export const onOut = f => B.onAuthStateChanged(auth, u => u || f());
export const signUp = (email, pw) => B.createUserWithEmailAndPassword(auth, email, pw).then(r => r.user);
export const logIn = (email, pw) => B.signInWithEmailAndPassword(auth, email, pw).then(r => r.user);
export const forgot = email => B.sendPasswordResetEmail(auth, email);
export const flush = ms => within(F.waitForPendingWrites(fs), ms);
export async function logOut() { await flush(10000); await B.signOut(auth); await F.terminate(fs); await F.clearIndexedDbPersistence(fs).catch(() => {}); }

let open = 0, tell = () => {}, fail = () => {};
export const online = (f, bad) => { tell = f; fail = bad; f(open === 0); F.waitForPendingWrites(fs).then(() => tell(open === 0)); };
const track = p => { open++; tell(false); return p.catch(fail).finally(() => { open--; tell(open === 0); }); };
// Written on the phone at once. Nothing waits for the answer: without a connection it only comes when the phone is online again
export const store = { set: (p, v) => { track(F.setDoc(ref(p), box(v))); }, del: p => { track(F.deleteDoc(ref(p))); } };

// The same shape as the database in Claude, so app.js reads both in the same way.
// What the phone remembers counts once everything has been fetched here before. Empty settings from memory never do: then it waits for the real ones
export function db() {
  const key = 'sl-synced', id = uid(), need = new Set(['state/settings', 'state/bake', 'state/bakeB', 'state/bakeC', 'events']); let known = false; try { known = localStorage.getItem(key) === id; } catch {}
  const sure = (p, m, empty) => { if (!m.fromCache) { need.delete(p); if (!need.size && !known) { known = true; try { localStorage.setItem(key, id); } catch {} } return { fromCache: false }; } return { fromCache: !known || empty }; };
  const all = { includeMetadataChanges: true };
  return { store,
    doc: p => ({ onSnapshot: (f, bad) => F.onSnapshot(ref(p), all, d => { const v = d.exists() ? unbox(d) : null; f({ exists: v != null, data: () => v, metadata: sure(p, d.metadata, p === 'state/settings' && v == null) }); }, bad) }),
    collection: c => ({ orderBy: (k, dir) => ({ limit: n => ({ onSnapshot: (f, bad) => F.onSnapshot(F.query(col(c), F.orderBy(k, dir), F.limit(n)), all, q => f({ docs: q.docs.map(d => ({ id: d.id, data: () => unbox(d) })), metadata: sure(c, q.metadata, false) }), bad) }) }) }) };
}

// A photo is at most 100 kB, so it fits in the database itself
export const photos = {
  put: async (b, id) => { const r = ref('photos/' + id); track(F.setDoc(r, { t: Date.now(), type: b.type, b: F.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer())) })); await F.getDocFromCache(r); },
  get: async id => { const r = ref('photos/' + id); let d; try { d = await F.getDocFromCache(r); } catch { d = await F.getDoc(r); } return d.exists() ? new Blob([d.data().b.toUint8Array()], { type: d.data().type }) : null; },
  del: id => track(F.deleteDoc(ref('photos/' + id))) };

// Everything at once: for a copy, and for putting things into the account. `sure` asks the server and never the phone's memory
export const read = async sure => Object.fromEntries((await within(Promise.all(KINDS.map(async c => (await (sure ? F.getDocsFromServer : F.getDocs)(col(c))).docs.map(d => [c + '/' + d.id, unbox(d)]))))).flat());
export async function write(list) { for (let i = 0; i < list.length; i += 300) { const b = F.writeBatch(fs); for (const [p, v] of list.slice(i, i + 300)) b.set(ref(p), box(v)); await within(b.commit()); } }
export const putPhoto = async (id, b) => within(F.setDoc(ref('photos/' + id), { t: Date.now(), type: b.type, b: F.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer())) }), 60000);
