// Photos: making them small, keeping them, showing them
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
