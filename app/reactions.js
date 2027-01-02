// The reactions: hold Like and pick a bread
// ---------- the reactions: hold Like (or rest the mouse on it), slide to one and let go, or tap it
const FX = !matchMedia('(prefers-reduced-motion:reduce)').matches; let press = null, reacts = null, hover = 0, skip = 0;
const likeBtn = id => document.querySelector(`#app [data-a="cheer:${CSS.escape(id)}"]`);
function openReacts(b, focus) {
  closeReacts(); const id = b.dataset.a.slice(6), box = document.createElement('div'), on = b.dataset.on, r = b.getBoundingClientRect(); ls.set('sl-hold', 1);
  box.id = 'reacts'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Reactions'); box.innerHTML = EMO.map(([k, t], i) => `<button data-a="react:${esc(id)}:${k}" aria-label="${t}" aria-pressed="${k === on}" style="--i:${i}"><em>${t}</em><i class="e-${k}">${face(k)}</i></button>`).join('');
  document.body.append(box); const w = box.offsetWidth, h = box.offsetHeight, up = r.top - h - 10 > 34; box.style.left = Math.max(10, Math.min(document.documentElement.clientWidth - w - 10, r.left - 6)) + 'px'; box.style.top = (up ? r.top - h - 10 : r.bottom + 34) + 'px';
  reacts = { id, box, b }; navigator.vibrate?.(8); if (focus) box.firstChild.focus();
}
function closeReacts() { const x = reacts; if (!x) return; reacts = null; clearTimeout(hover); const back = x.box.contains(document.activeElement); x.box.removeAttribute('id'); x.box.className = 'gone'; x.box.inert = true; setTimeout(() => x.box.remove(), 160); if (back) likeBtn(x.id)?.focus({ preventScroll: true }); }
function react(id, k, from) { const at = (from || likeBtn(id))?.querySelector('i').getBoundingClientRect(); closeReacts(); cheer(id, k); if (at) fly(id, k, at); }
// Every bread has its own move: the loaf rises, the croissant jumps, the toast pops up, the baguette spins and the pretzel can't stop laughing
const MOVE = {
  like: [750, 'scale(1)', 'scale(1.6)', 'scale(1.15)', 'scale(1.75)', 'scale(1.4)'],
  loaf: [950, 'scale(1)', 'scale(2,.95)', 'scale(1.45,2.35)', 'scale(2.1,1.6)', 'scale(1.7,1.95)', 'scale(1.8)'],
  croissant: [950, 'scale(1)', 'translateY(6px) scale(1.9,1.3)', 'translateY(-46px) rotate(-28deg) scale(1.8)', 'translateY(-30px) rotate(26deg) scale(1.8)', 'translateY(0) rotate(-12deg) scale(1.95,1.6)', 'scale(1.8)'],
  toast: [1000, 'scale(1)', 'translateY(16px) scale(1.6,1.1)', 'translateY(-70px) rotate(190deg) scale(1.8)', 'translateY(0) rotate(360deg) scale(2,1.5)', 'translateY(-13px) rotate(352deg) scale(1.8)', 'rotate(360deg) scale(1.8)'],
  baguette: [950, 'scale(1)', 'rotate(-42deg) scale(1.7)', 'translateY(-24px) rotate(330deg) scale(1.9)', 'rotate(742deg) scale(1.85)', 'rotate(712deg) scale(1.8)', 'rotate(720deg) scale(1.8)'],
  pretzel: [950, 'scale(1)', 'rotate(-15deg) scale(1.8)', 'translateY(-6px) rotate(14deg) scale(1.9)', 'rotate(-14deg) scale(1.8)', 'translateY(-6px) rotate(12deg) scale(1.9)', 'rotate(-9deg) scale(1.8)', 'rotate(6deg) scale(1.8)', 'scale(1.8)'] };
function fly(id, k, at) {
  const icon = likeBtn(id)?.querySelector('i'); if (!FX || !icon?.animate) return; const to = icon.getBoundingClientRect(), [ms, ...m] = MOVE[k], land = 230, size = 32, x = at.left + at.width / 2 - size / 2, y = at.top + at.height / 2 - size / 2;
  const add = s => { const e = document.createElement('i'); e.className = 'fx e-' + k; e.innerHTML = face(k); e.style.cssText = `left:${x}px;top:${y}px;${s}`; document.body.append(e); return e; };
  const big = add(''); icon.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms + land - 30 });
  big.animate(m.map(t => ({ transform: t, easing: 'ease-in-out' })), { duration: ms, fill: 'forwards' }).onfinish = () => {
    big.animate([{ transform: m.at(-1) }, { transform: `translate(${to.left + to.width / 2 - x - size / 2}px,${to.top + to.height / 2 - y - size / 2}px) scale(${to.width / size})` }], { duration: land, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' }).onfinish = () => { big.remove(); likeBtn(id)?.querySelector('i').animate([{ transform: 'scale(.7)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); };
  };
  for (let i = 0; i < 7; i++) { const e = add('opacity:0'), a = (i / 7 + .04) * 2 * Math.PI, d = 44 + i % 3 * 11; e.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.5) rotate(${i % 2 ? 50 : -50}deg)`, opacity: 1, offset: .6 }, { transform: `translate(${Math.cos(a) * d * 1.15}px,${Math.sin(a) * d * 1.15 + 14}px) scale(.25) rotate(${i % 2 ? 80 : -80}deg)`, opacity: 0 }], { duration: 720, delay: ms * .42, easing: 'ease-out' }).onfinish = () => e.remove(); }
}
// A tap beside the breads only closes them: it must not also open the link or button behind
let eat = 0; document.addEventListener('click', e => { if (now() < eat) { eat = 0; e.preventDefault(); e.stopPropagation(); } }, true);
const under = e => { if (!reacts) return null; const r = reacts.box.getBoundingClientRect(); if (e.clientY < r.top - 60 || e.clientY > r.bottom + 70 || e.clientX < r.left - 24 || e.clientX > r.right + 24) return null; return [...reacts.box.children].find(b => e.clientX < b.getBoundingClientRect().right) || reacts.box.lastChild; };
document.addEventListener('pointerdown', e => {
  if (reacts && !reacts.box.contains(e.target) && !(e.pointerType === 'mouse' && reacts.b.contains(e.target))) { const same = reacts.b.contains(e.target); closeReacts(); if (e.pointerType !== 'mouse') eat = now() + 700; if (same) { skip = now() + 700; return; } }
  const b = e.isPrimary && !e.button && e.target.closest?.('.like'); if (b) press = { id: e.pointerId, b, x: e.clientX, y: e.clientY, t: setTimeout(() => { if (press) { press.open = true; openReacts(b); } }, 330) };
});
document.addEventListener('pointermove', e => {
  if (press?.id !== e.pointerId) return; const far = Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10;
  if (!press.open) { if (far) { clearTimeout(press.t); press = null; } return; }
  if (far) press.slid = true; if (!press.slid || !reacts) return; const o = under(e); for (const b of reacts.box.children) b.classList.toggle('at', b === o);
});
document.addEventListener('pointerup', e => { if (press?.id !== e.pointerId) return; const p = press; press = null; clearTimeout(p.t); if (!p.open) return; skip = now() + 700; if (!p.slid || !reacts) return; const o = under(e); if (o) react(reacts.id, o.dataset.a.split(':')[2], o); else closeReacts(); });
document.addEventListener('pointercancel', e => { if (press?.id !== e.pointerId) return; clearTimeout(press.t); if (press.open) closeReacts(); press = null; });
document.addEventListener('touchmove', e => { if (press?.open && e.cancelable) e.preventDefault(); }, { passive: false }); // sliding along the breads must not scroll the page
document.addEventListener('contextmenu', e => { if (e.target.closest?.('.like,#reacts')) e.preventDefault(); });
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse' || press) return; const b = e.target.closest?.('.like'), inside = b && reacts?.b === b || e.target.closest?.('#reacts'); if (inside) return clearTimeout(hover); clearTimeout(hover); if (b) hover = setTimeout(() => { if (b.isConnected) openReacts(b); }, 500); else if (reacts) hover = setTimeout(closeReacts, 400); });
document.addEventListener('scroll', e => { if ((e.target === document || e.target === document.body) && !press?.open) closeReacts(); }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'ArrowUp' && e.target.closest?.('.like')) { e.preventDefault(); openReacts(e.target.closest('.like'), true); }
  else if (reacts?.box.contains(e.target) && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); (e.key === 'ArrowLeft' ? e.target.previousSibling : e.target.nextSibling)?.focus(); }
  else if (e.key === 'Escape' && !$('dlg').open) { if (reacts) closeReacts(); else if (sheet) closeTalk(); }
});
