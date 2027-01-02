// The forms in the Diary and for ending a recipe, and the step bar
// The starter logged for this bread, if no other bread was made with it. After a later feed the jar is known again, so putting it back changes nothing
const usedHere = () => BK?.logged && !otherUsed().includes(BK.usedId) && EV.find(e => e.id === BK.usedId && e.kind === 'used') || null;
const canReturn = u => u && u.g > 0 && !EV.some(e => (e.kind === 'feed' || e.kind === 'start') && e.t > u.t);
const open = (kind, ev, vals) => { // a const, so the browser’s own window.open stays
  const p = E.plan(EV, eff(), now()), x = p.steps[0], sug = ev || (p.short != null && x?.now ? { kept: Math.round(p.short), flour: topUp(p), water: wet(topUp(p)) } : x?.seed ? { kept: p.st.jar >= 5 && p.st.jar < x.seed ? Math.round(p.st.jar) : x.seed, flour: x.add, water: x.water } : { kept: 25, flour: 25, water: wet(25) });
  const k = ev ? ev.kind : kind, v = vals || {}, val = (n, d) => esc(v[n] ?? d ?? '');
  const num = (n, l, d) => `<label>${l}<input id="f-${n}" name="${n}" type="number" inputmode="numeric" min="0" max="2000" step="1" value="${val(n, d)}"></label>`;
  draft = { kind, id: ev?.id };
  const ask = kind === 'quit', tmp = kind === 'dough', jr = kind === 'jar';
  const title = ask ? 'End this recipe?' : tmp ? 'How warm is the dough inside?' : jr ? 'How warm is the starter?' : ev ? { feed: 'Fed the starter', used: 'Used some starter', start: 'Where you started', in: 'Into the fridge', out: 'Out of the fridge' }[k] : k === 'feed' ? 'What did you feed it?' : 'How much did you use?';
  // The heading takes the focus, so no keyboard or calendar opens until a field is tapped
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${title}</h2>
  ${ask ? `<p>${SLOTS.filter(live).length > 1 ? `This is the bread at “${breadName(BK)}”. ` : ''}Its steps and timers are cleared, and it isn’t added to your Bread Results.</p>${canReturn(usedHere()) ? `<fieldset><legend>Where are the ${+usedHere().g} g of starter?</legend>${[['gone', 'Used in the dough'], ['jar', 'Still in the jar']].map(([v, t], i) => `<label class="opt"><input type="radio" name="starter" value="${v}"${i ? '' : ' checked'}>${t}</label>`).join('')}</fieldset>` : '<p>Your Diary stays as it is.</p>'}` : k === 'feed' ? `<div class="three">${num('kept', 'Kept (g)', sug.kept)}${num('flour', 'Flour (g)', sug.flour)}${num('water', 'Water (g)', sug.water)}</div>${ev ? '' : `<label>How warm is it now? (°C)<input id="f-T" name="T" type="number" inputmode="decimal" min="10" max="35" step="any" value="${esc(v.T ?? (S.jar?.pre && now() - S.jar.t < 3 * H ? S.jar.T : ''))}"><span class="soft small">Leave it empty if you haven’t measured it.</span></label>`}` : tmp ? `<label>Temperature in the middle (°C)<input id="f-T" name="T" type="number" inputmode="decimal" min="5" max="40" step="any" value="${val('T', BK.temps?.length ? BK.temps[BK.temps.length - 1].T : '')}"></label>` : jr ? `<p>${jarWarm(p)[1]}.</p><label>New temperature in the middle (°C)<input id="f-T" name="T" type="number" inputmode="decimal" min="10" max="35" step="any"></label>${feedDue(p) ? `<fieldset><legend>When did you measure it?</legend>${[['after', 'After adding flour and water'], ['before', 'Before the feed']].map(([v, t], i) => `<label class="opt"><input type="radio" name="fed" value="${v}"${i ? '' : ' checked'}>${t}</label>`).join('')}</fieldset>` : '<p class="soft small">Best an hour or more after a feed. Right after one you mostly measure the water, so that only counts for that feed.</p>'}` : k === 'used' || k === 'start' ? num('g', 'Starter (g)', ev ? ev.g : p.need) : ''}
  ${ask || jr ? '' : `<label>${k === 'start' ? 'Last fed' : 'When'}<input id="f-t" name="t" type="datetime-local" max="${dt(now() + 60e3)}" value="${val('t', ev ? dt(ev.t) : '')}">${ev ? '' : '<span class="soft small">Leave it empty for right now.</span>'}</label>`}<p id="err" class="small" style="color:var(--red)" role="alert"></p>
  <div class="btns"><button class="go" type="submit" value="ok">${ask ? 'End the recipe' : 'Save'}</button>${ev ? '<button type="button" class="bad" data-a="del">Delete</button>' : ''}${tmp && BK.temps?.length ? '<button type="button" class="bad" data-a="undough">Remove last</button>' : ''}${jr && S.jar ? '<button type="button" data-a="unjar">Same as the kitchen</button>' : ''}<button type="button" data-a="close">Cancel</button></div></form>`;
  if (!$('dlg').open) $('dlg').showModal();
  $('dlgt').focus({ preventScroll: true });
};
const closeDlg = () => { draft = null; $('dlg').close(); };
document.addEventListener('touchstart', () => {}, { passive: true }); // lets iPhone show buttons as pressed
$('dlg').addEventListener('cancel', () => draft = null);
$('dlg').addEventListener('submit', e => {
  e.preventDefault(); if (!draft) return;
  if (draft.kind === 'quit') {
    const was = BK, k = slot, P = photosOf(was), u = usedHere(), back = canReturn(u) && new FormData(e.target).get('starter') === 'jar'; const q = Object.keys(was.timers || {}).some(id => was.timers[id] > now() && isPhone(was, id));
    closeDlg(); endBK(); P.forEach(picDrop);
    // Used up: marked, so a new dough soon after logs its own starter and doesn't take this for the same dough
    const putU = x => { EV = [...EV.filter(y => y.id !== u.id), x]; const { id, ...r } = x; store.set('events/' + id, r); };
    if (back) drop(u.id); else if (u) putU({ ...u, gone: true });
    render(); scrollTo(0, 0);
    return toast(q ? 'Recipe ended. Stop the timer in the Clock app too' : back ? `Recipe ended. ${+u.g} g is back in the jar` : 'Recipe ended', () => { const f = BKS[k] ? freeSlot() : k; if (!f) return toast('Bake or end another bread first'); if (u) putU(u); BKS[f] = was; store.set('state/' + f, was); slot = f; sel(); render(); });
  }
  if (draft.kind === 'account') return accountSend(Object.fromEntries(new FormData(e.target)));
  if (['bread', 'share', 'recipe', 'mine', 'post'].includes(draft.kind)) return ({ bread: saveBread, share: sendShare, recipe: sendRec, mine: sendMine, post: sendPost })[draft.kind](Object.fromEntries(new FormData(e.target)));
  const f = Object.fromEntries(new FormData(e.target)), old = draft.id && EV.find(x => x.id === draft.id), k = old ? old.kind : draft.kind, o = { kind: k };
  const t = f.t ? +new Date(f.t) : old ? old.t : now();
  if (!(t <= now() + 90e3)) return $('err').textContent = 'That time is in the future.';
  if (draft.kind === 'jar') { const err = saveJar(f.T, f.fed === 'after'); if (err) $('err').textContent = err; return; }
  if (draft.kind === 'dough') { const err = reading(f.T, t); if (err) $('err').textContent = err; return; }
  for (const n of k === 'feed' ? ['kept', 'flour', 'water'] : k === 'used' || k === 'start' ? ['g'] : []) {
    if (f[n] === '') { if (k === 'used') return $('err').textContent = 'Write how many grams.'; o[n] = null; } else o[n] = Math.round(+f[n]);
  }
  if (k === 'feed' && (o.flour === 0 || o.kept === 0)) return $('err').textContent = 'Kept and flour must be more than 0. Leave them empty if you don’t know.';
  const jT = !old && k === 'feed' && f.T ? Math.round(parseFloat(String(f.T).replace(',', '.')) * 2) / 2 : null; if (jT != null && !(jT >= 10 && jT <= 35)) return $('err').textContent = 'Write a temperature between 10 and 35.';
  o.t = old && f.t === dt(old.t) ? old.t : t; if (k === 'start') { o.loc = old.loc; if (old.guess && o.t === old.t) { o.guess = true; if (old.at) o.at = old.at; } } closeDlg();
  if (old) { EV = EV.map(x => x.id === old.id ? { id: old.id, ...o } : x); store.set('events/' + old.id, o); toast('Changed', () => { store.set('events/' + old.id, (({ id, ...r }) => r)(old)); }); render(); }
  else { if (jT != null) saveS({ jar: { T: jT, t: Math.max(o.t, Math.min(now(), o.t + .5 * H)), early: true, was: S.jar && E.steady(S) || null } }); log([o], k === 'feed' ? 'Feed logged' : `Logged ${o.g} g used`); }
});

// ---------- the step bar: tap a piece to see that step, or slide along it. It only looks: nothing is ticked, and timers keep running
let slide = null;
const barAt = x => { let best = null, d = 1e9; for (const p of document.querySelectorAll('.bar [data-i]')) { const q = p.getBoundingClientRect(), e = Math.abs(x - (q.left + q.right) / 2); if (e < d) { d = e; best = +p.dataset.i; } } return best; };
function look(x, save) {
  const i = barAt(x); if (i == null || !BK) return;
  if (i !== BK.i) { noPick(); for (const q of [...opened]) if (q.startsWith('q-') || q === 'odd') opened.delete(q); BK = BKS[slot] = { ...BK, i }; if (!save) render(); }
  if (save) i !== slide.i ? saveB({ i }) : render();
}
document.addEventListener('pointerdown', e => { if (ready && BK && e.isPrimary && e.target.closest?.('.bar')) slide = { id: e.pointerId, x: e.clientX, i: BK.i, on: false }; });
document.addEventListener('pointermove', e => { if (slide?.id !== e.pointerId) return; if (slide.on || Math.abs(e.clientX - slide.x) > 6) { slide.on = true; look(e.clientX); } });
document.addEventListener('pointerup', e => { if (slide?.id !== e.pointerId) return; look(e.clientX, true); slide = null; });
document.addEventListener('pointercancel', e => { if (slide?.id !== e.pointerId) return; const s = slide; slide = null; if (s.on && BK && BK.i !== s.i) saveB({ i: BK.i }); });
