// Account, login, moving in, logging out and copies of everything
// ---------- account, only on the website: who you are, and everything saved online (account.js)
// Without an account all of it is only in this browser. `gate` is a page shown instead of the app: welcome, ask, moving, stuck
const SITE_APP = !window.claude, LOCAL = 'sunday-loaf', LEVELS = [['spontaneous', 'Spontaneous Baker'], ['enthusiast', 'Bread Enthusiast'], ['pro', 'Sourdough Pro']];
let gate = null, C = null, who = null, prof = null, synced = true, moved = '', found = null, copy = null;
const getC = async () => C ||= await import('../account.js');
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
