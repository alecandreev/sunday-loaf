// Choosing a time, the clock on the iPhone, and the bell
// ---------- how long the timer runs: a wheel that starts on the recipe's own time. `mins` is what was picked, until the timer starts or the step is left
let mins = null; const ROW = 44, MAX = 180;
// Going to Shortcuts and back can reload the page, so what was picked is also kept with the bake (bake.pick) until the timer starts or the step is left
const minsFor = s => mins ?? (BK?.pick?.id === s.id ? BK.pick.m : s.timer);
const keepPick = (s, m) => { if (s?.timer && m !== (BK.pick?.id === s.id ? BK.pick.m : s.timer)) saveB({ pick: { id: s.id, m } }); };
const noPick = () => { mins = null; if (BK?.pick) BK = BKS[slot] = { ...BK, pick: null }; };
document.addEventListener('visibilitychange', () => { if (document.hidden && mins != null && ready && BK) { const L = Recipe.steps(BK, BK.a, E); keepPick(L[Math.min(BK.i, L.length - 1)], mins); } });
const wheel = v => `<div class="wheel" id="wheel" tabindex="0" role="slider" aria-label="Minutes" aria-valuemin="1" aria-valuemax="${MAX}" aria-valuenow="${v}">${Array.from({ length: MAX }, (_, i) => `<div class="num">${i + 1} min</div>`).join('')}</div>`;
const onWheel = w => Math.max(1, Math.min(MAX, Math.round(w.scrollTop / ROW) + 1));
document.addEventListener('scroll', e => { if (e.target.id !== 'wheel') return; mins = onWheel(e.target); if ($('clockgo')) $('clockgo').href = clockUrl(mins); e.target.setAttribute('aria-valuenow', mins); }, true);
// ---------- the iPhone's own timer, through the shortcut SundayLoaf.shortcut
// On an iPhone "App + iPhone" starts that one, and it rings also during a video. The countdown here runs along with the same minutes but makes no
// sound: bake.phone[id] is the end time the iPhone rings at. A web page can't see whether the shortcut worked or which apps are installed, can't stop
// the iPhone's timer, and the shortcut's Start Timer takes no name (iOS 27.3). settings.clock: true = App + iPhone, 'app' = App only, else ask.
// The first choice is remembered and Settings changes it or sets up again. gotApp = "Get it" tapped; tapping "Add it" counts as set up.
// Inside Claude only web links open, so there the link goes by timer.html on the website, which starts the shortcut
const SITE = 'https://alecandreev.github.io/sunday-loaf/', IPHONE = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const clockUrl = m => cloud ? `${SITE}timer.html#${m}` : `shortcuts://run-shortcut?name=SundayLoaf&input=text&text=${m}`;
// How long a timer will run, never a clock time in the big figures: 9:20 looked like 9 minutes and 20 seconds
const lasts = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
const minsTo = t => Math.max(1, Math.round((t - now()) / 60e3));
const isPhone = (b, id) => !!b?.timers?.[id] && b.phone?.[id] === b.timers[id];
const ends = (t, q) => `Ends at ${hm(t)}${q ? '<br>Your iPhone rings' : ''}`;
// The first "Start timer" on an iPhone asks which of the two. Not set up yet: "App + iPhone" goes by the setup first
const isSet = () => S.gotApp && S.gotCut;
const startBtn = (a, k, m) => IPHONE && S.clock === true ? `<a class="btn" id="clockgo" href="${clockUrl(m)}" data-a="${a}:${k}">Start timer</a>` : `<button data-a="${a}:${k}">Start timer</button>`;
const SETUP = { clock: true, gotApp: true, gotCut: true };
function openTimer(m) {
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${lasts(m)} timer</h2>
  <div class="ways"><div class="way">${isSet() ? `<a class="btn go" href="${clockUrl(m)}" data-a="time:${m}">App + iPhone</a>` : `<button type="button" class="go" data-a="setup:${m}">App + iPhone</button>`}<span class="soft small">“Shortcuts” app required.</span></div>
  <div class="way"><button type="button" data-a="time:${m}:app">App only</button><span class="soft small">It won’t ring if you watch a video.</span></div></div>
  <p class="soft small" style="text-align:center">You can change it later in Settings.</p>
  <button type="button" class="quiet" data-a="close">Cancel</button></form>`;
  draft = null; if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true });
}
function openClock(m, again) {
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>Let your iPhone ring</h2><p class="soft">Only the first time. After this, Start timer is one tap.</p>
  ${!again && S.gotApp ? '' : `<div class="set"><div><b>Get Apple’s Shortcuts app</b><br><span class="soft small">Free. Skip this if you have it</span></div><a class="btn" href="https://apps.apple.com/app/shortcuts/id915249334" data-a="got:app">Get it</a></div>`}
  ${!again && S.gotCut ? '' : `<div class="set"><div><b>Add the shortcut</b><br><span class="soft small">Open the file, then tap Add Shortcut. It can take a few seconds</span></div><a class="btn" href="${SITE}SundayLoaf.shortcut" data-a="got:cut">Add it</a></div>`}
  <div class="btns">${m ? `<a class="btn go" href="${clockUrl(m)}" data-a="time:${m}">Start ${m} min timer</a>` : '<button type="button" class="go" data-a="ring:done">Done</button>'}<button type="button" data-a="close">Cancel</button></div></form>`;
  draft = null; if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true });
}
// ---------- timers that ring
// A phone puts a web page to sleep when its screen turns off, but not a sound that is already playing. So starting a timer starts
// one long sound: silence until the time is up, then the bell. It is made here, no sound file. Only a tap may start it.
let track = null, cue = 0, from = 0, trial = null, alarm = null, lock = null;
const RATE = 8000, RING = 60;
const running = () => [...(trial ? [{ k: '', id: 'trial', t: trial.t }] : []), ...SLOTS.flatMap(k => { const b = BKS[k]; return b && !b.hold && !b.cold ? Object.entries(b.timers || {}).filter(([id, t]) => !foldDone(b, id) && (!b.done?.[id] || rings(b, id, +t))).map(([id, t]) => ({ k, id, t: +t, q: isPhone(b, id) })) : []; })];
// A timer someone started keeps going, also when its step is ticked off by accident. The rest before a fold is over once the fold is done
const rings = (b, id, t) => t > now() - 10 * 60e3 && !foldDone(b, id);
const foldDone = (b, id) => !!(b.done || {})[id === 'rest3' ? 'fold' : id === 'bulk' ? (b.done?.divide ? 'divide' : 'shape') : /^x\d+r$/.test(id) ? id.slice(0, -1) : ''];
let bell = null, hush1 = null;
function bellPcm() {
  const p = new Int16Array(RATE * 3);
  [[0, 1318], [.17, 1568], [.34, 2093], [.8, 1318], [.97, 1568], [1.14, 2093]].forEach(([d, f]) => [[1, .42], [1.5, .1]].forEach(([m, v]) => {
    for (let i = 0, o = Math.round(d * RATE); i < RATE * .9; i++) p[o + i] += 32767 * v * Math.min(1, i / 40) * Math.exp(-i / RATE * 6) * (1 - i / (RATE * .9)) * Math.sin(2 * Math.PI * f * m * i / RATE) * .8;
  }));
  return new Blob([p]);
}
function wav(lead) { // the same second of silence again and again, so hours of it take no room
  bell ||= bellPcm(); hush1 ||= new Blob([new Int16Array(RATE)]); const n = (lead + RING) * RATE * 2, h = new DataView(new ArrayBuffer(44)), w = (o, t) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); h.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, RATE, true); h.setUint32(28, RATE * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, n, true);
  return new Blob([h.buffer, ...Array(lead).fill(hush1), ...Array(RING / 3).fill(bell)], { type: 'audio/wav' });
}
function sound() {
  const n = now(), x = alarm && !alarm.q && n - alarm.t < RING * 1e3 ? alarm : running().filter(x => !x.q && x.t > n && x.t - n < 4 * H).sort((a, b) => a.t - b.t)[0];
  if (!x) { cue = 0; track?.pause(); return; }
  if (!track) { track = new Audio(); track.addEventListener('ended', () => { cue = 0; sound(); }); }
  if (cue !== x.t) {
    const lead = Math.max(0, Math.ceil((x.t - n) / 1000)); cue = x.t; from = lead ? x.t - lead * 1e3 : n; if (track.src) URL.revokeObjectURL(track.src); track.src = URL.createObjectURL(wav(lead));
    try { const s = x.id === 'trial' ? 'Bell test' : ringName(x), m = navigator.mediaSession; m.metadata = new MediaMetadata({ title: s, artist: 'Rings at ' + hm(x.t), album: 'Sunday Loaf', artwork: [{ src: new URL('icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }] }); for (const k of ['pause', 'stop']) m.setActionHandler(k, () => alarm ? hush() : track.play().catch(() => {})); } catch {}
  }
  const at = (n - from) / 1000; if (at > 1.5 && Math.abs(track.currentTime - at) > 1.5) try { track.currentTime = at; } catch {}
  if (track.paused) track.play()?.catch(() => {});
}
const ringName = x => x.id === 'trial' ? 'The bell works' : Recipe.steps(BKS[x.k], BKS[x.k].a, E).find(s => s.id === x.id)?.up;
document.addEventListener('pointerdown', () => { if (ready && (alarm || running().length)) sound(); }, true);
function checkTimers() {
  if (!ready) return; const due = running().filter(x => x.t <= now() && now() - x.t < 12 * H), up = due.find(x => !x.q) || due[0];
  if (alarm && !running().some(x => x.k === alarm.k && x.id === alarm.id && x.t === alarm.t)) quietNow();
  if (alarm && !(alarm.q && up && !up.q) || !up) return; // one that rings goes before a silent one
  const s = ringName(up); if (!s) return; alarm = up;
  if (up.id === 'trial') saveS({ rang: { late: now() - up.t, off: document.hidden, at: track ? Math.round(track.currentTime * 10) / 10 : null, on: !!track && !track.paused } });
  $('alarm').innerHTML = `<div class="ring" role="alert"><div><b>Time’s up</b><br><span>${esc(s)}</span></div><button data-a="quiet">OK</button></div>`; sound();
}
function quietNow() { alarm = null; $('alarm').innerHTML = ''; }
function hush() { const x = alarm; if (!x) return; quietNow(); if (x.id === 'trial') { trial = null; sound(); render(); } else endTimer(x.k, x.id); }
const putTimers = (k, timers) => { const b = BKS[k]; if (!b) return; BKS[k] = { ...b, timers }; if (slot === k) BK = BKS[k]; store.set('state/' + k, BKS[k]); render(); };
function endTimer(k, id) { const d = { ...BKS[k]?.timers }; delete d[id]; putTimers(k, d); sound(); awake(); }
function startTimer(s, t, phone) { if (phone) { BK = BKS[slot] = { ...BK, phone: { ...BK.phone, [s.id]: t } }; } putTimers(slot, { ...BK.timers, [s.id]: t }); sound(); awake(); }
// For the short waits the screen stays on, so the bell can be heard
async function awake() {
  const want = !document.hidden && running().some(x => !x.q && x.t > now() && x.t - now() < 21 * 60e3);
  try { if (want && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null); } else if (!want && lock) { await lock.release(); lock = null; } } catch { lock = null; }
}
