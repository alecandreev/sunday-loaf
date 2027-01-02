// What every button does
// ---------- actions
let typing = 0;
document.addEventListener('input', e => { if (e.target.id?.startsWith('say-')) { const k = e.target.id.slice(4), v = e.target.value; clearTimeout(typing); typing = setTimeout(() => { if (k === slot && BK) saveB({ say: v }); }, 700); } });
document.addEventListener('input', e => { if (su && e.target.id?.startsWith('su-')) su[e.target.id.slice(3)] = e.target.value; });
const LIM = { loaves: [1, MOST, 1], bl: [1, MOST, 1], uw: [100, 1200, 5], uf: [200, 1600, 5], cold: [-15, 15, 15], temp: [14, 30, .5], fridge: [1, 12, 1], starter: [20, 200, 5], bs: [20, 200, 5], morning: [5, 12, 1], mixEve: [17, 22, 1], feed: [5, 23, 1] };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const [a, k, v] = b.dataset.a.split(':');
  tap = b; setTimeout(() => tap = null);
  if (still) return e.preventDefault();
  if (a === 'close') return closeDlg(); if (acc(a, k)) return; if (!ready || gate) return; if (commDo(a, k, v)) return;
  if (pend && a !== 'loc') settle();
  const L = BK && Recipe.steps(BK, BK.a, E);
  if (a === 'undo') { undo?.(); $('toast').innerHTML = ''; }
  if (a === 'q') { const x = 'q-' + k; opened.has(x) ? opened.delete(x) : opened.add(x); render(); }
  if (['next', 'back', 'go', 'slot'].includes(a) && BK) noPick();
  if (['next', 'back', 'go', 'slot'].includes(a)) for (const x of [...opened]) if (x.startsWith('q-') || x === 'odd') opened.delete(x);
  if (a === 'day') { const was = E.bakeDays(S), days = was.includes(+k) ? was.filter(d => d !== +k) : [...was, +k]; if (days.length) saveS({ days, bakeDate: null, once: null }); }
  if (su && /^su/.test(a)) {
    document.activeElement?.id?.startsWith('su-') && document.activeElement.blur();
    if (a === 'su') { su[k] = k === 'loaves' ? +v : v; if (k === 'stay' && v === 'fridge') su.days = su.days.slice(0, 2); }
    if (a === 'suday') { const d = su.days.includes(+k) ? su.days.filter(x => x !== +k) : [...su.days, +k]; if (d.length) su.days = su.stay === 'fridge' ? d.slice(-2) : d; }
    if (a === 'sum' || a === 'sup') { const [lo, hi, st] = LIM[k]; su[k] = Math.max(lo, Math.min(hi, su[k] + (a === 'sup' ? st : -st))); }
    if (a === 'sudone') setupDone(); else render();
  }
  if (a === 'dlg') open(k);
  if (a === 'once') openOnce();
  if (a === 'od') { const o = odMove(k, +v); if (o) { Object.assign(od, o); const [f] = odSteps(odPlan()); if (f && f.t > od.feed + H / 4) od.feed = near(f.t); } return drawOnce(); }
  if (a === 'odsave' || a === 'odusual') { const was = S.once || null; closeDlg(); saveS({ once: a === 'odusual' ? null : { day: od.day, feed: od.feed, mix: od.mix } }); toast(a === 'odusual' ? 'Back to the usual times' : 'New times for this bread', () => saveS({ once: was })); }
  if (a === 'note') return openNote();
  if (a === 'bread') openBread(BREADS.find(x => x.id === k));
  if (a === 'delbread') { const b = BREADS.find(x => x.id === draft.id); closeDlg(); if (b) { putBread({ ...b, del: now() }); toast('Deleted', () => putBread(b)); } }
  if (a === 'unbin') { const b = TRASH.find(x => x.id === k); if (b) { const { del, shared, ...r } = b; putBread(r); toast('Back in your Bread Results', () => putBread(b)); } }
  if (a === 'allbreads') { allBreads = true; render(); }
  if (a === 'edit') open('edit', EV.find(x => x.id === k));
  if (a === 'del') { const o = EV.find(x => x.id === draft.id); closeDlg(); if (o) { drop(o.id); const { id, ...r } = o; toast('Deleted', () => { EV.push(o); store.set('events/' + id, r); render(); }); } }
  if (a === 'loc') place(k);
  if (a === 'in') log([{ kind: 'in' }], 'Moved to the fridge');
  if (a === 'notfed') saveS({ notFed: now() });
  if (a === 'stay') saveS({ stay: k, ...(k === 'counter' ? onCounter() : {}) });
  if (a === 'want') { saveS(wantBread(k)); scrollTo(0, 0); toast('Planned', () => saveS(noWant)); }
  if (a === 'fday') fridgeDay(+k);
  if (a === 'often') fridgeOften(+k);
  if (a === 'set') { saveS({ [k]: v, ...(k === 'mix' ? { once: null } : {}), ...(k === 'stay' && v === 'counter' ? onCounter() : {}) }); }
  if (a === 'untemp') saveS({ temp: null });
  if (a === 'unjar') { const was = { jar: S.jar }; closeDlg(); saveS({ jar: null }); jarTold('Counted as the kitchen', was); }
  if (a === 'unpace') saveS({ pace: null });
  if (a === 'saw') saw(k, L);
  if (a === 'feednow') { const f = refeed(); return open('feed', null, { kept: f.seed, flour: f.add, water: f.water }); }
  if (a === 'unadj') saveS({ adj: 0 });
  if (a === 'noskip') saveS({ bakeDate: k });
  if (a === 'skip' && E.plan(EV, eff(), now()).one) saveS(noWant);
  else if (a === 'skip' && E.plan(EV, eff(), now()).daily) saveS({ bakeDate: E.ymd(E.at(E.plan(EV, eff(), now()).day, 12, 1)) });
  else if (a === 'skip') { const p = E.plan(EV, eff(), now()); saveS({ bakeDate: E.ymd(E.nextDay(E.at(p.day, 0, 1), E.bakeDays(S))) }); }
  if (a === 'inc' || a === 'dec') { const [lo, hi0, s1] = LIM[k], hi = k === 'uw' || k === 'uf' ? hi0 * Math.max(1, breads() / 2) : k === 'loaves' && RX()?.other || k === 'bl' && BK.other ? 60 : hi0, st = k === 'uw' || k === 'uf' ? s1 * breads() : s1, cur = k === 'cold' ? 0 : k === 'temp' ? E.kitchen(S, now()) : k === 'feed' ? S.feed ?? 8 : k === 'starter' ? perLoaf() : k === 'bs' ? BK.a.starter / BK.loaves : k === 'bl' ? BK.loaves : k === 'uw' ? BK.a.water : k === 'uf' ? BK.a.flour : S[k] ?? 0, n = Math.max(lo, Math.min(hi, cur + (a === 'inc' ? st : -st))); k === 'cold' ? BK.cold && saveB({ cold: { t: Math.min(now(), Math.max(D0(), BK.cold.t + n * 60e3)) } }) : k === 'bs' ? resize(BK.loaves, n) : k === 'bl' ? resize(n, BK.a.starter / BK.loaves) : k === 'loaves' ? saveS(breadsFor(n)) : k === 'uw' ? used('water', n) : k === 'uf' ? used('flour', n) : saveS(k === 'temp' ? { temp: n, tempAt: now() } : { [k]: n, ...(k === MIXKEY() ? { once: null } : {}) }); }
  if (a === 'all') { showAll = true; render(); }
  if (a === 'bake') { pick(k); go('recipe'); }
  if (a === 'bakeit') { const was = BKS[k]; pick(k); saveB({ hold: false, i: 0 }); go('recipe'); toast('Start with the oven', () => { BKS[k] = was; store.set('state/' + k, was); picked = false; sel(); render(); }); }
  if (a === 'save') saveLoaf(L);
  if (a === 'slot') { pick(k); render(); }
  if (a === 'another') { const f = freeSlot(); if (f) { pick(f); go('recipe'); } }
  if (a === 'newdough') { const open = SLOTS.find(x => live(x) && !BKS[x].logged), f = open || freeSlot(); if (f) { pick(f); if (!open) begin(); } go('recipe'); }
  if (a === 'mkpick') { const was = S.rec || null, id = k === 'std' ? null : k; if (id !== was) saveS(recTo(id)); scrollTo(0, 0); }
  if (a === 'mkup' || a === 'mkdn') return mineStep(k, a === 'mkup');
  if (a === 'orig') { const { fl, wet, ww, starter, rat } = S; saveS({ fl: 0, wet: 0, ww: 0, rat: null, ...(fl && rat ? { starter: rat.s ?? null } : {}) }); toast('Back to the original', () => saveS({ fl, wet, ww, starter, rat })); }
  if (a === 'mkmore') { $('mixes').insertAdjacentHTML('beforeend', (draft.of === 'other' ? row2 : addRow)({}, draft.n++)); $('mixes').lastChild.querySelector('input').focus(); return; } if (a === 'mkless') { b.closest('[data-row]').remove(); draft.b = null; return mineHint(); } if (a === 'mkwater') { $('dlg').querySelector('[name=water]').value = k; draft.b = null; return mineHint(); }
  if (a === 'mkkind') return mineKind(k); if (a === 'mknew') return openMine(); if (a === 'mkedit') return openMine(k ? DOUGHS.find(r => r.id === k) : RX());
  if (a === 'mkdel') { const r = DOUGHS.find(r => r.id === draft.id); closeDlg(); if (r) { putDough({ ...r, del: now() }); saveS(recTo(null)); toast('Deleted', () => { putDough(r); saveS(recTo(r.id)); }); } }
  if (a === 'mkback') { const r = DBIN.find(r => r.id === k); if (r) { const { del, ...x } = r; putDough(x); toast('Your recipe is back'); } }
  if (a === 'begin') { begin(); scrollTo(0, 0); }
  if (a === 'next') {
    const s = L[BK.i], first = !BK.done[s.id] && s.id === 'weigh' && !BK.logged && BK.a.starter > 0, was = prior();
    saveB({ done: { ...BK.done, [s.id]: BK.done[s.id] || now() }, i: Math.min(L.length - 1, BK.i + 1) });
    if (first && was && !BK.recount) { saveB({ logged: true, mixAt: was.t, usedId: was.id }); if (BK.touched) relog(); }
    else if (first) { const [usedId] = log([{ id: 'u' + BK.t.toString(36), kind: 'used', g: BK.a.starter }], `Logged ${BK.a.starter} g of starter as used`); saveB({ logged: true, usedId }); }
    scrollTo(0, 0);
  }
  if (a === 'back') { saveB({ i: Math.max(0, BK.i - 1) }); scrollTo(0, 0); }
  if (a === 'go') { saveB({ i: +k }); scrollTo(0, 0); }
  // Not done after all: then nothing after it is done either
  if (a === 'untick') {
    const d = { ...BK.done }, tm = { ...BK.timers }, rest = L.slice(BK.i), n = rest.filter(s => d[s.id]).length - 1;
    for (const s of rest) { delete d[s.id]; if (!(tm[s.id] > now())) delete tm[s.id]; } // a timer that is running keeps running
    change({ done: d, timers: tm, res: null, ...(d.bulk ? {} : { over: false }) }, n > 0 ? `This step and ${n} after it are open again` : 'This step is open again');
  }
  if (a === 'iter' && k !== (S.iter || 'last')) { const { wet, fl, starter } = S; saveS(k === 'fresh' ? { iter: k, kept: { wet: wet || 0, fl: fl || 0, starter: starter || null }, ...FRESH } : { iter: k, ...S.kept, kept: null }); }
  if (a === 'unstarter') saveS({ starter: null });
  if (a === 'odd' || a === 'warm' || a === 'unextra') oddly(a === 'odd' ? k : a, v, L);
  if (a === 'recount') saveB({ recount: !BK.recount });
  if (a === 'wheel') { opened.add('q-wheel'); render(); const w = $('wheel'), v = minsFor(L[BK.i]); w.scrollTop = (v - 1) * ROW; w.focus({ preventScroll: true }); }
  if (a === 'time' || a === 'until') {
    const s = L[BK.i], w = $('wheel'), box = b.closest('#dlg'), m = a === 'until' ? minsTo(+k) : box ? +k : w ? onWheel(w) : +minsFor({ ...s, timer: k }), phone = !!b.href;
    if (IPHONE && !phone && v !== 'app' && S.clock !== 'app') { if (a === 'time') keepPick(s, m); return openTimer(m); }
    // The phone leaves the page with this tap and may not come back to it for a while, so all is saved now. Only the redraw waits, as the link has to
    // be there still when the phone follows it
    if (phone) { b.href = clockUrl(m); still = true; } begun = now();
    const end = a === 'until' && !phone ? +k : now() + m * 60e3; noPick(); opened.delete('q-wheel'); startTimer(s, end, phone);
    if (IPHONE && S.clock !== (phone || 'app')) saveS(phone ? SETUP : { clock: 'app' });
    if (phone) setTimeout(() => { still = false; if ($('dlg').open) closeDlg(); render(); }); else if ($('dlg').open) closeDlg();
  }
  if (a === 'setup') return openClock(+k);
  if (a === 'got') { b.closest('.set').classList.add('got'); saveS(k === 'app' ? { gotApp: true } : SETUP); }
  if (a === 'ring') { if (k === 'again') return openClock(0, true); if (k === 'phone' && !isSet() && S.clock !== true) return openClock(0); if (k === 'done') closeDlg(); saveS(k === 'app' ? { clock: 'app', ...(S.clock === true ? { gotApp: true, gotCut: true } : {}) } : SETUP); }
  if (a === 'stop' && now() - begun > 700) { const id = k || L[BK.i].id, q = isPhone(BK, id) && BK.timers[id] > now(); endTimer(slot, id); if (q) toast('Stop it in the Clock app too'); }
  if (a === 'quiet') hush();
  if (a === 'trial') { trial = { t: now() + 20e3 }; sound(); awake(); render(); }
  if (a === 'notrial') { trial = null; sound(); render(); }
  if (a === 'undough') { const temps = BK.temps.slice(0, -1); closeDlg(); change({ temps, dough: temps.length ? temps[temps.length - 1].T : BK.dough0 }, 'Reading removed'); }
  if (a === 'res') saveB({ res: k });
  if (a === 'quit') open('quit');
  if (a === 'pic') { picIn.dataset.at = `${k}:${v}`; picIn.click(); }
  if (a === 'nopic') { if (k === 'dlg') { draft[v] = null; picShow(); } else { const p = BK[v], t = BK.t, at = slot; setPic(slot, v, null); picDrop(p); render(); toast('Photo removed', () => { if (BKS[at]?.t === t) { setPic(at, v, p); render(); } }); } }
  if (a === 'see') seePic(k);
  // Named after the bake, not at random: finished on two phones it is still one bread, and its starter is only logged once
  if (a === 'finish') {
    clearTimeout(typing); const r = came(BK), ot = BK.other, said = ($('say-' + slot)?.value ?? BK.say ?? '').trim(), { timers, phone, i, on, logged, touched, hold: _h, saw: _w, rid, nt, jr, sp, set, share, ww, ...all } = BK, id = 'b' + BK.t.toString(36);
    const bread = JSON.parse(JSON.stringify({ ...all, t: now(), started: BK.t, res: BK.res || null, adj: BK.adj || 0, shift: E.shift(BK.dough, BK.a.pct, BK.adj, BK.a.k), wet: BK.recipe?.wet ?? S.wet ?? 0, flour: S.flour, ...(S.protein ? { protein: S.protein } : {}), say: said, next: (({ flour, water }) => ({ flour, water }))(nextA(madeOf() || null)) })); store.set('bakes/' + id, bread); if (share && who && photosOf(bread).length) shareBread({ id, ...bread }); if (r?.[2]) saveS({ adj: bend(r) }); endBK(); toast(ot ? 'Saved in Bread Results. Enjoy' : said && cloud ? 'Enjoy the bread. A note will be ready for the next one' : 'Enjoy the bread'); go('starter'); }
});
// Earliest time the dough can have gone into the fridge: after the last thing done to it
