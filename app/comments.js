// The comments, in a sheet over the page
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
