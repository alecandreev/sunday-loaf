// Drawing the page again so only what changed is touched
const left = t => { const d = Math.max(0, Math.ceil((t - now()) / 1000)); return d ? (d >= 3600 ? Math.floor(d / 3600) + ':' + String(Math.floor(d % 3600 / 60)).padStart(2, '0') : Math.floor(d / 60)) + ':' + String(d % 60).padStart(2, '0') : 'Time’s up'; };

// Change only what is different, so nothing blinks and buttons stay the same buttons
const keyOf = n => n.nodeName + (n.id || n.dataset?.k || '');
function sync(a, b) {
  if (a.dataset?.own && a.dataset.own === b.dataset?.own) { a.dataset.p = b.dataset.p; return; } // bake.js looks after what is inside
  if (a.isEqualNode(b)) { if (a.nodeName === 'INPUT') setVal(a, b); else if (a.firstElementChild) a.querySelectorAll('input').forEach((x, i) => setVal(x, b.querySelectorAll('input')[i])); return; }
  if (a.nodeType !== 1) { a.nodeValue = b.nodeValue; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.nodeName === 'INPUT') setVal(a, b); else kids(a, b);
}
const setVal = (a, b) => { const v = b.getAttribute('value') || ''; if (a.value !== v && a !== document.activeElement) a.value = v; };
function kids(a, b) {
  const want = [...b.childNodes];
  want.forEach((w, i) => {
    const h = a.childNodes[i];
    if (!h) a.append(w);
    else if (keyOf(h) === keyOf(w)) sync(h, w);
    else { const m = (w.id || w.dataset?.k) && [...a.childNodes].slice(i + 1).find(x => keyOf(x) === keyOf(w)); a.insertBefore(m || w, h); if (m) sync(m, w); }
  });
  while (a.childNodes.length > want.length) a.lastChild.remove();
}
function patch(el, html) { const x = document.createElement('template'); x.innerHTML = html; kids(el, x.content); }
// Whatever is under the finger stays there, even when something above it grows or shrinks
let tap = null;
function hold() {
  const el = tap?.isConnected && $('app').contains(tap) ? tap : [...$('app').querySelectorAll('section,.set,li,button')].find(x => x.getBoundingClientRect().top >= 0);
  if (!el || scrollY < 1) return () => {};
  const y = el.getBoundingClientRect().top, a = el.dataset.a;
  return () => { const e = el.isConnected && el.dataset.a === a ? el : a && document.querySelector(`#app [data-a="${CSS.escape(a)}"]`), d = e ? e.getBoundingClientRect().top - y : 0; if (Math.abs(d) >= 1) scrollBy({ top: d, behavior: 'instant' }); };
}

let still = false, begun = 0; // no redraw while a tapped link is being followed; a double tap must not start two, or clear what it just started
function render() { E.fridge = S.fridge;
  if (still) return;
  if (!ready && !EV.length && !note && !gate) return;
  const f = document.activeElement; if (f?.id === 'bake' || f?.id?.startsWith('su-')) return;
  const id = f?.id, act = f?.dataset?.a;
  const keep = hold();
  patch($('note'), note ? `<div class="in" style="padding-block:12px"><p class="warn">${esc(note)}</p></div>` : '');
  document.body.toggleAttribute('data-gate', !!gate);
  if (gate) patch($('app'), gatePage()); else if (ready || EV.length) patch($('app'), tab === 'starter' ? starter() : tab === 'community' ? community() : recipe());
  for (const t of ['starter', 'recipe', 'community']) document.documentElement.dataset.page = tab, tab === t ? $('tab-' + t).setAttribute('aria-current', 'page') : $('tab-' + t).removeAttribute('aria-current');
  { const s = !gate && tab === 'recipe' && BK && !BK.cold ? (L => L[Math.min(BK.i, L.length - 1)])(Recipe.steps(BK, BK.a, E)) : null; document.documentElement.dataset.half = s?.sleep ? 'night' : s?.bake ? 'bake' : ''; } // baking day has its own colours
  { const c = getComputedStyle($('app').querySelector('.night, .hero') || document.body).backgroundColor, m = document.querySelector('meta[name=theme-color]'); if (m && m.content !== c) m.content = c; } // behind the clock: the same colour as the top of the page
  keep(); drawTalk(); window.jarPlay?.arm(); window.bakeArt?.arm();
  if (f?.isConnected && f.id === (id || '') && f.dataset?.a === act) return;
  if (id && $(id)) $(id).focus({ preventScroll: true }); else if (act) document.querySelector(`#app [data-a="${CSS.escape(act)}"]`)?.focus({ preventScroll: true });
}
const go = t => { tab = t; if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t); render(); scrollTo(0, 0); };
