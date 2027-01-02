// The start of it all, loaded last: the files in app/ must be there first. index.html has the order
// A file that didn't arrive would leave a hole in the app, so then nothing starts and nothing is saved
if (window.lost) { document.querySelector('nav').remove(); document.getElementById('app').innerHTML = '<div class="hero"><div class="in"><h1>Sunday Loaf</h1><p class="wide">A part of the app didn’t arrive. Your breads are safe.</p><div class="row"><button class="go" onclick="location.reload()">Try again</button></div></div></div>'; throw Error('Missing ' + window.lost); }
// ---------- a new version comes by itself, on the website. stamp.sh writes BUILD here and in index.html at every commit.
// The page is only reloaded when nothing can be lost: no timer that this page must ring, nothing half written, open or unsaved
const BUILD = '3160ff5ec4b6', FILES = [...[...document.querySelectorAll('script[src]')].map(s => s.getAttribute('src')).filter(f => !f.includes(':')), 'merge.js', 'account.js']; let touched = now(), looked = 0, want = '', asking = false;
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
