// One dough at another time, and whether there is starter enough
// One dough at other times, for a day that doesn't fit. The settings are not touched
let od = null;
// Is there starter for 1, or for as many as were chosen? Always one line under the choice, so nothing moves when it changes. 2 may need a feed first, and that moves the dough
function starterFor() {
  const n = now(), rx = RX(), N = rx?.other ? 1 : S.loaves; if (rx?.other && !otherA(rx, S.loaves).starter) return '';
  const P = (rx?.other ? [1, 1] : [1, Math.max(2, N)]).map(k => E.plan(EV, { ...eff(), loaves: k }, n)), p = P[N > 1 ? 1 : 0]; if (p.paused || !p.st.loc) return '';
  const [f] = odSteps(p), [f1] = odSteps(P[0]), [f2, m2] = odSteps(P[1]), at = `${long(m2.t)} at ${hm(near(m2.t))}`;
  const only2 = !rx?.other && p.st.jar != null && !f1 && P[0].short == null && !E.enoughFor(p.st.jar, P[1].need);
  if (only2 && f2) return N > 1 ? `Not enough starter yet. Feed it first, then mix ${at}` : `You have starter for 1. For 2, feed it first and mix ${at}`;
  if (p.short != null) return 'Not enough starter yet';
  return f ? `The next feed makes enough starter${p.need > 300 ? '. Use a big bowl or jar' : ''}` : p.st.jar == null ? '' : only2 ? 'You have starter for 1' : 'You have enough starter';
}
const manyRow = () => { const t = starterFor(); return `<div class="set many"><div><b>${RX()?.other ? 'How many' : 'How many breads'}</b></div>${stepper('loaves', S.loaves)}${t ? `<p class="soft small">${t}</p>` : ''}</div>`; };
// The same in the recipe's own amounts, before the starter is logged
function jarFor(g) { const j = E.plan(EV, eff(), now()).st.jar; return j == null ? '' : `<p class="soft small">You have about ${Math.round(j)} g of starter${j < g ? ` but need ${g} g` : E.enoughFor(j, g) ? '' : '. Too little will be left to go on with'}</p>`; }
// The starter is fed already: how long it stays strong enough for this dough. The same limits as the plan itself (engine.js, daily and early)
function lastMix(p) {
  const e = p.st.feed; if (!e || p.st.loc !== 'counter' || p.st.usedSince) return null;
  const r = e.kept ? Math.max(1, Math.min(5, e.flour / e.kept)) : 3, eve = E.isEve(S), k = 1.6;
  const max = Math.min(E.at(p.m0, eve ? 23 : 17), Math.floor((e.t / H + k * E.kitPeak(S, r, p.Tc)) * 2) / 2 * H), day = E.ymd(p.m0);
  // Never later than the plan goes along with: the evening before, it asks for another feed sooner than on the day itself
  let ok = null;
  for (let t = Math.ceil(odSteps(p)[1].t / (H / 2)) * H / 2; t <= max; t += H / 2) { const [f, m] = odSteps(E.plan(EV, { ...eff(), once: { day, feed: null, mix: t } }, now())); if (f || Math.abs(m.t - t) > .51 * H) break; ok = t; }
  return ok;
}
function odPlan() { return E.plan(EV, { ...eff(), once: { day: od.day, feed: od.feed, mix: od.mix } }, now()); }
const odSteps = p => { const i = p.steps.findIndex(x => x.kind === 'mix'); return [p.steps.slice(0, i).filter(x => x.kind === 'build').at(-1), p.steps[i]]; };
function openOnce() {
  const p = E.plan(EV, eff(), now()), [f, m] = odSteps(p); od = { day: E.ymd(p.m0), m0: p.m0, feed: f ? near(f.t) : null, mix: near(m.t), T: p.T, last: f ? undefined : lastMix(p) }; draft = null; drawOnce();
  if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true });
}
// What a tap gives: the other time gives way only when the hours between get too few for the starter to rise
function odMove(k, d) {
  const h = H / 2, lo = Math.ceil(.9 * E.kitPeak(S, 1, od.T) * 2) * h, hi = Math.floor(2 * E.kitPeak(S, 5, od.T) * 2) * h, first = Math.ceil(now() / h) * h, eve = E.isEve(S), a = E.at(od.m0, eve ? 12 : 5), z = E.at(od.m0, eve ? 23 : 17);
  let { feed, mix } = od; const half = t => d > 0 ? Math.floor(t / h + 1e-6) * h + h : Math.ceil(t / h - 1e-6) * h - h;
  if (k === 'feed') { feed = half(feed); if (feed < first) return null; mix = Math.min(Math.max(mix, feed + lo), feed + hi); } else { mix = half(mix); if (feed != null) feed = Math.max(first, Math.max(Math.min(feed, mix - lo), mix - hi)); }
  return mix < a || mix > z || k === 'mix' && d > 0 && od.last !== undefined && mix > (od.last || 0) || mix < now() || feed != null && mix - feed < lo ? null : { feed, mix };
}
function drawOnce() {
  const p = odPlan(), [f, m] = odSteps(p), usual = E.plan(EV, { ...eff(), once: null }, now()), D = t => `${dname(t)} ${hm(near(t))}`;
  const st = (k, title, t) => `<div class="set"><div><b>${title}</b><br><span class="soft small">${dname(t)}</span></div><div class="step"><button type="button" data-a="od:${k}:-1" aria-label="Earlier"${odMove(k, -1) ? '' : ' disabled'}>−</button><b>${hm(near(t))}</b><button type="button" data-a="od:${k}:1" aria-label="Later"${odMove(k, 1) ? '' : ' disabled'}>+</button></div></div>`;
  const pk = f && E.kitPeak(S, f.r, od.T) * H, w = f ? { best: f.t + pk } : E.ready(p.st, S, now());
  const html = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>When will you mix the dough?</h2>
  ${f ? st('feed', 'Feed the starter', f.t) : ''}${st('mix', 'Mix the dough', m.t)}
  ${w ? `<p><b>The starter is best around ${when(w.best)}.</b><br>${offBest(w, m.t) || 'Your time fits.'}</p>` : ''}${od.last !== undefined && !odMove('mix', 1) ? '<p>Don’t mix it any later.<br>The starter is getting weak.</p>' : ''}
  ${f ? `<p class="soft">${line(f).replace(/ Makes.*/, '')}</p>` : ''}
  <p class="soft small">This only changes the timing of this bread.</p>
  <div class="btns"><button type="button" class="go" data-a="odsave">Save</button>${S.once?.day === od.day ? `<button type="button" data-a="odusual">Back to the usual times</button>` : ''}<button type="button" data-a="close">Cancel</button></div></form>`;
  const had = document.activeElement?.dataset?.a; $('dlg').innerHTML = html; if (had?.startsWith('od:')) $('dlg').querySelector(`[data-a="${had}"]`)?.focus({ preventScroll: true });
}
