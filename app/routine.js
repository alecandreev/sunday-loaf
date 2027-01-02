// The first questions, bake days, and moving the jar between counter and fridge
// ---------- first time: what the starter and the routine are like
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
let su = null, suErr = '';
const setup0 = () => ({ stay: 'counter', loc: null, g: '', type: 'regular', fed: '', feed: 21, days: [0], mix: 'morning', morning: 8, mixEve: 21, loaves: 1, temp: E.kitchen(S, now()) });
const MIX = [['morning', 'Morning'], ['evening', 'Evening']], MIXSUB = { morning: 'It rises during the day. You bake the next day.', evening: 'It rises overnight. You shape it in the morning and bake that evening.' };
const clock = h => String(h).padStart(2, '0') + ':00';
// From the fridge the starter needs about two days on the counter before each dough, so there it is one or two bread days a week, never every day.
// The days for the counter are kept in `cdays` and come back with it
const onCounter = () => ({ often: null, back: null, ...(S.cdays ? { days: S.cdays, cdays: null, bakeDate: null, once: null } : {}) }), fromFridge = loc => loc === 'fridge' || S.stay === 'fridge' && E.bakeDays(S).length < 7, weekDays = () => { const d = E.bakeDays(S); return d.length === 7 ? [] : d; }, often = () => { const n = weekDays().length; return n > 2 ? null : S.often || n || 1; };
function fridgeDay(d) { const cur = weekDays().length > 2 ? [] : weekDays(), n = often() || 2, was = E.bakeDays(S), days = cur.includes(d) ? cur.length > 1 ? cur.filter(x => x !== d) : cur : [...cur, d].slice(-n); saveS({ stay: 'fridge', days, often: n, back: null, ...(was.length > 2 ? { cdays: was } : {}), bakeDate: null, once: null }); }
function fridgeOften(n) { const cur = weekDays(); saveS({ often: n, ...(n === 1 && cur.length === 2 ? { days: cur.slice(0, 1), bakeDate: null, once: null } : {}) }); }
const fridgeDays = () => { const d = weekDays(), n = often(), hint = !d.length ? 'Pick a day for bread every week' : d.length > 2 ? 'Twice a week is the most from the fridge. Pick your days again' : d.length < n ? 'Pick one more day' : '';
  return `<div class="set"><div><b>I bake</b><br><span class="soft small">The starter is kept in the fridge</span></div><div class="seg" role="group" aria-label="How often">${[[1, 'Once a week'], [2, 'Twice a week']].map(([k, t]) => `<button data-a="often:${k}" aria-pressed="${n === k}">${t}</button>`).join('')}</div></div><div class="set"><div><b>${n === 1 ? 'Bread day' : 'Bread days'}</b>${hint ? `<br><span class="soft small">${hint}</span>` : ''}</div>${dayPick('fday', d)}</div>`; };
const dayPick = (a, on) => `<div class="seg days" role="group" aria-label="Bake days">${DAYS.map(([d, t]) => `<button data-a="${a}:${d}" aria-pressed="${on.includes(d)}">${t}</button>`).join('')}</div>`;
const daysText = d => d.length === 7 ? 'every day' : DAYS.filter(x => d.includes(x[0])).map(x => x[1]).join(', ');
function setup() {
  su = su || setup0();
  const pick = (k, o, v) => `<div class="seg" role="group">${o.map(([x, t]) => `<button data-a="su:${k}:${x}" aria-pressed="${String(x) === String(v)}">${t}</button>`).join('')}</div>`;
  const step = (k, t) => `<div class="step"><button data-a="sum:${k}" aria-label="Lower">−</button><b>${t}</b><button data-a="sup:${k}" aria-label="Higher">+</button></div>`;
  const row = (t, sub, c) => `<div class="set"><div><b>${t}</b>${sub ? `<br><span class="soft small">${sub}</span>` : ''}</div>${c}</div>`, place = [['counter', 'Counter'], ['fridge', 'Fridge']];
  return `<div class="hero"><div class="in"><div class="wide"><h1>Tell me about your starter</h1><p>Then I’ll plan when to feed it, make dough and bake. You can change it all later.</p></div></div></div>
  ${part('Your starter', row('Where do you usually keep it?', '', pick('stay', place, su.stay)) + row('Where is it right now?', '', pick('loc', place, su.loc || su.stay))
    + row('How much do you have?', 'Leave it empty if you’re not sure', `<label class="unit"><input id="su-g" type="number" inputmode="numeric" min="1" max="2000" value="${esc(su.g)}" aria-label="Grams of starter"> g</label>`)
    + row('Is it regular or stiff?', 'Regular is fed equal flour and water. Stiff gets half as much water and feels like dough.', pick('type', [['regular', 'Regular'], ['stiff', 'Stiff']], su.type))
    + row('When did you last feed it?', 'Leave it empty if you don’t remember', `<input id="su-fed" type="datetime-local" max="${dt(now())}" value="${esc(su.fed)}" aria-label="Last fed">`))}
  ${part('Your routine', row('Which days do you bake?', su.stay === 'fridge' ? 'Once or twice a week, when it lives in the fridge' : '', dayPick('suday', su.days))
    + row('When do you mix the dough?', `<span class="alt">${MIX.map(([k]) => `<span${k === su.mix ? '' : ' aria-hidden="true"'}>${MIXSUB[k]}</span>`).join('')}</span>`, pick('mix', MIX, su.mix)) + row('What time?', '', su.mix === 'evening' ? step('mixEve', clock(su.mixEve)) : step('morning', clock(su.morning)))
    + (su.days.length === 7 ? '' : row('When do you like to feed it?', su.stay === 'fridge' ? 'Only when you’re going to bake, not in the fridge' : 'On days without dough', step('feed', clock(su.feed))))
    + row('How many breads at a time?', '', pick('loaves', [[1, '1'], [2, '2']], su.loaves))
    + row('How warm is your kitchen?', '', step('temp', deg(su.temp))), 'tint')}
  <section class="part"><div class="in">${suErr ? `<p class="warn" role="alert">${suErr}</p>` : ''}<button class="go" data-a="sudone">Make my plan</button>${SITE_APP ? '<button class="txt" style="justify-self:center" data-a="uncopy">Have a copy from before? Put it back</button>' : ''}</div></section>`;
}
function setupDone() {
  const g = su.g === '' ? null : Math.round(+su.g), t = su.fed ? +new Date(su.fed) : null, loc = su.loc || su.stay, n = now();
  suErr = g != null && !(g >= 1 && g <= 2000) ? 'Write the amount in grams, between 1 and 2000, or leave it empty.' : t != null && !(t <= n + 90e3) ? 'The last feed can’t be in the future.' : '';
  if (suErr) return render();
  const est = E.kitchenEst(n);
  saveS({ stay: su.stay, type: su.type, feed: su.feed, days: su.days, mix: su.mix, mixEve: su.mixEve, morning: su.morning, loaves: su.loaves, ...(su.temp !== est ? { temp: su.temp, tempAt: n, tempOff: su.temp - est } : {}) });
  log([{ kind: 'start', t: t ?? n - (loc === 'fridge' ? 7 : 1) * DAY, g, loc, ...(t == null ? { guess: true, at: n } : {}) }], 'Your plan is ready'); scrollTo(0, 0);
}
// Counter or fridge: shown at once, but logged only after three seconds, so a look costs nothing. Tapping back in that time leaves no trace
let pend = null;
function place(k) {
  const was = E.derive(EV, now()).loc; if (pend) clearTimeout(pend.timer);
  if (k === was) { pend = null; return render(); } if (pend?.k === k) { pend.timer = setTimeout(settle, 3000); return; }
  pend = { k, ev: { id: '~', kind: k === 'fridge' ? 'in' : 'out', t: now() }, timer: setTimeout(settle, 3000) }; render();
}
function settle() {
  const x = pend; if (!x) return; clearTimeout(x.timer); pend = null;
  if (E.derive(EV, now()).loc === x.k) return render();
  const rest = x.k === 'fridge' && E.bakeDays(S).length === 7;
  log([{ kind: x.ev.kind, t: x.ev.t }], x.k !== 'fridge' ? 'Moved to the counter' : rest ? 'In the fridge. Pick a day when you want bread' : 'Moved to the fridge');
}
