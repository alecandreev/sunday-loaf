// The Recipe page: before the start, and step by step
// The standard recipe can carry changes from earlier bakes (settings.fl, wet, ww)
const changed = () => { const w = x => E.amounts({ ...conf(null), loaves: 1, ...x }), a = w({}), b = w({ fl: 0, wet: 0, ww: 0 }); return a.flour !== b.flour || a.water !== b.water || !!a.whole; };
function recipe() {
  const on = SLOTS.filter(live), kr = keptRows(), saved = kr ? `<section class="part tint"><div class="in"><div class="rows">${kr}</div></div></section>` : '', sw = on.length < (BK ? 2 : 1) ? '' : `<div class="where sw" role="group" aria-label="Which bread">${on.map(k => `<button data-a="slot:${k}" aria-pressed="${k === slot}">${esc(tabName(k, on))}</button>`).join('')}${BK ? '' : '<button aria-pressed="true">New recipe</button>'}</div>`; // in the coloured top, like the switch on the Starter page
  if (!BK) {
    const rx = RX(), c = conf(), a = E.amounts(c), d = spot() === 'warm' ? 24 : c.kitchenT, h = E.bulkHours(d, a.pct, a.k) + E.shift(d, a.pct, S.adj, a.k), sub = t => `<br><span class="small">${t}</span>`;
    if (rx?.other) return `<div class="hero with"><div class="in">${sw}<div class="top"><span>Your next bake</span></div><div class="say"><h1 class="name${rx.title.length > 24 ? ' long' : ''}">${esc(rx.title)}</h1><p>${makes(S.loaves)}</p><button class="txt" data-a="mkedit">Edit recipe</button></div>${bakeArt.html()}<div class="wide">${plain(otherA(rx, S.loaves).list)}<div class="extra how">${manyRow()}</div>
    <div class="row"><button class="go" data-a="begin">Start baking</button></div></div></div></div>
    ${saved}${chooser(rx)}${rx.how ? `<section><div class="in"><h2>How to make it</h2>${list(howOf(rx).map(esc))}</div></section>` : ''}`;
    return `<div class="hero with"><div class="in">${sw}<div class="top"><span>Your next bread</span>${noteBtn()}</div><div class="say"><h1 class="name${rx?.title.length > 24 ? ' long' : ''}">${rx ? esc(rx.title) : 'Standard recipe'}</h1><p>Amounts for ${nBreads(S.loaves)}</p>${rx ? '<button class="txt" data-a="mkedit">Edit recipe</button>' : ''}</div>${bakeArt.html()}<div class="wide">${table(a)}${!rx && changed() ? '<p class="small">With your own changes. <button class="txt" data-a="orig">Use the original</button></p>' : ''}<div class="extra how">
    ${manyRow()}
    ${c.eve ? `<div class="set"><div><b>Rises on the counter overnight</b>${sub(`About ${h} hours at ${deg(d)}`)}</div></div>` : `<div class="set"><div><b>Rises in</b>${sub(`About ${h} hours at ${deg(d)}`)}</div>${seg('spot', [['warm', 'Warm place'], ['counter', 'Counter']], S.spot)}</div>`}
    <div class="set"><div><b>Bake it</b>${sub(S.mode === 'same' ? '1 to 3 hours after it has risen' : c.eve ? `After at least ${restH(0)} hours in the fridge` : 'After a night in the fridge')}</div>${seg('mode', c.eve ? [['night', 'From the fridge'], ['same', 'Without fridge']] : [['night', 'Next day'], ['same', 'Same day']], S.mode || 'night')}</div></div>
    <div class="row"><button class="go" data-a="begin">Start baking</button></div></div></div></div>
    ${saved}${chooser(rx)}
    <section><div class="in">${fold('steps', 'All steps', '', `<ol class="do">${Recipe.steps({ ...S, spot: spot(), eve: c.eve, dough: d, mode: S.mode || 'night' }, a, E).slice(0, -1).map(s => `<li>${s.title}${s.time || s.timer ? ` <span class="soft small">${s.time || (s.timer >= 60 ? s.timer / 60 + ' h' : s.timer + ' min')}</span>` : ''}</li>`).join('')}</ol>`)}<p class="soft small">Based on <a href="https://youtu.be/msqU-ylXWUs">The Bread Code’s recipe</a>.</p></div></section>`;
  }
  const L = Recipe.steps(BK, BK.a, E), i = Math.min(BK.i, L.length - 1), s = L[i], done = BK.done || {}, tick = (BK.timers || {})[s.id];
  const D = E.dough(BK, now());
  if (BK.cold) return chilled(D, s, sw);
  if (s.sleep) return asleep(D, s, sw);
  let extra = '', amt = '', res = '';
  if (s.amounts) {
    const was = !BK.logged && prior(), per = BK.a.starter / BK.loaves;
    amt += BK.other ? plain(BK.a.list) + `<div class="set many"><div><b>How many</b></div>${stepper('bl', BK.loaves)}${BK.logged || !BK.a.starter || was && !BK.recount ? '' : jarFor(BK.a.starter)}</div>` : table(BK.a) + (BK.split ? say('split', `Made as ${nBreads(parts(BK))}`) : '') + (BK.split ? '' : `<div class="set many"><div><b>How many breads</b></div>${stepper('bl', BK.loaves)}${BK.logged || was && !BK.recount ? '' : jarFor(BK.a.starter)}</div><div class="set"><div><b>Starter per bread</b>${BK.loaves > 1 ? `<br><span class="soft small">${BK.a.starter} g in total</span>` : ''}</div>${stepper('bs', `${per} g`)}</div>`);
    if (BK.a.starter) amt += BK.logged ? say('logged', 'Starter is logged as used') : was ? `<div class="set"><div>${BK.recount ? `<b>${BK.a.starter} g starter is logged when you go on</b>` : `<b>${+was.g} g starter already logged at ${hm(was.t)}</b>`}</div><button data-a="recount">${BK.recount ? 'It’s the same dough' : 'This is another dough'}</button></div>` : say('log', `${BK.a.starter} g starter is logged when you go on`);
  }
  if (s.id === 'ready' && !done.ready) extra += starterBox();
  const jar = s.jar ? restOf() : null;
  if ((s.foldwait || s.foldstep) && !done[s.id]) extra += foldWhen(D, tick, s);
  if (s.bulk && D.risen) extra += D.risen > now() ? say('risen', `Likely ready around ${when(D.risen)}`, `Counted from ${when(D.m0)}${D.coldH ? ', with the time in the fridge taken into account' : ''}. Start looking an hour before.${nightTip(D)}`) : say('risen', 'It should be ready by now', `It was due around ${when(D.risen)}, so look at the sample.${D.late ? ' If it has risen too far, go on straight away.' : ''}`);
  if (s.bulk) extra += lookTimer(D, tick, !!done.bulk);
  if (s.temp) extra += doughTemp(D, s);
  if (s.cold) { const t = D.shaped || Math.max(now(), !done.bulk && D.risen || 0); extra += say('bakewin', `Bake it between ${span(t + D.from * H, t + D.to * H)}`, BK.over || D.coldH ? 'Shorter than usual, because of ' + (BK.over ? 'how far it rose' : 'the time it already spent in the fridge') + '.' : ''); }
  if (s.chilled && BK.mode !== 'same' && D.shaped && !done[s.id]) extra += now() < D.bakeFrom ? say('bakewin', `The dough is best from ${when(D.bakeFrom)}`, 'You can bake it now, but it will be paler and milder.') : now() > D.bakeTo ? say('bakewin', 'Bake it as soon as you can', 'It has been in the fridge longer than planned. It may come out a little flatter.') : say('bakewin', `Ready to bake, until about ${when(D.bakeTo)}`);
  if ((s.cold || s.chilled) && BK.mode !== 'same' && !(s.chilled && done[s.id])) extra += BK.loaves > 1 ? `<div class="set"><div><b>Baking only one now?</b><br><span class="soft small">${BK.loaves > 2 ? 'The others' : 'The other'} can wait in the fridge for up to ${restH(1) >= 24 ? `${Math.floor(restH(1) / 12)} days` : `${restH(1) * 2} hours`}</span></div><button data-a="save">${BK.loaves > 2 ? 'Save the others' : 'Save the other'}</button></div>` : `<div class="set"><div><b>Not baking it yet?</b></div><button data-a="save">Save for later</button></div>`;
  if (s.kind === 'fold' && D.late) extra += say('late', 'The dough has been out a long time', 'If it is soft and full of bubbles, it has risen too far, and folding won’t bring it back. Go on to shaping, or bake it in a tin.');
  const ring = s.timer || ((s.foldwait || s.bulk) && !done[s.id] && tick);
  const T1 = !s.timer ? '' : `<div class="timer">${tick ? `<div>${s.tl ? `<b>${s.tl}</b>` : ''}<div class="num" data-end="${+tick}">${left(tick)}</div><span class="soft small">${ends(tick, isPhone(BK, s.id))}</span></div><button data-a="stop">Clear</button>` : `<div>${s.tl ? `<b>${s.tl}</b>` : ''}${opened.has('q-wheel') ? wheel(minsFor(s)) : `<button class="num len" id="len" data-a="wheel" aria-label="${minsFor(s)} minutes. Change it">${minsFor(s)} min<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 10l4-4 4 4M8 14l4 4 4-4"/></svg></button>`}</div>${startBtn("time", s.timer, minsFor(s))}`}</div>`;
  extra += T1;
  const bell = !(ring && !S.rang && !IPHONE) ? '' : trial ? `<div class="set"><div><b>Lock the phone now</b><br><span class="soft small">It rings in a moment</span></div><button data-a="notrial">Cancel</button></div>` : `<div class="set"><div><b>Try the bell with the screen off</b><br><span class="soft small">Tap, then lock the phone. It rings after 20 seconds</span></div><button data-a="trial">Try it</button></div>`;
  extra += bell;
  if (s.result) res += `<div class="pick">${resultsOf(BK).map(r => `<button data-a="res:${r[0]}" aria-pressed="${BK.res === r[0]}">${r[1]}</button>`).join('')}<textarea id="say-${slot}" rows="1" maxlength="600" placeholder="Your own notes" aria-label="Your own notes">${esc(BK.say)}</textarea></div>${BK.res && !BK.other ? (r => r ? say('res-' + r[0], nextRise(r), r[4]) : '')(Recipe.RESULTS.find(r => r[0] === BK.res)) : ''}${pics ? `<div class="phrow">${picBox(BK, 'bake')}</div>` : ''}${who && photosOf(BK).length ? `<div class="set"><div><b>Share in the Community</b></div><div class="seg" role="group" aria-label="Share in the Community">${[['no', 'No'], ['yes', 'Yes']].map(([k, t]) => `<button data-a="willshare:${k}" aria-pressed="${(k === 'yes') === !!BK.share}">${t}</button>`).join('')}</div></div>` : ''}`;
  const op = Recipe.options(s, BK), opts = op.length ? fold('odd', 'Not going to plan?', '', op.map(([k, t]) => `<button class="opt" data-a="odd:${k}">${t}</button>`).join('')) : '';
  const vid = s.vid ? `<a href="https://youtu.be/msqU-ylXWUs?t=${s.vid}">Watch how (${Math.floor(s.vid / 60)}:${String(s.vid % 60).padStart(2, '0')})</a>` : '';
  return `<div class="hero with"><div class="in">${sw}<div class="top"><span>${stepNo(L, i)}</span>${noteBtn()}<span>${done[s.id] ? 'Done ' + hm(done[s.id]) : BK.other ? makes(BK.loaves) : nBreads(BK.loaves, 1)}</span></div><div class="say"><h1>${s.title}</h1>${s.time ? `<p>${s.time}</p>` : ''}</div>${bakeArt.html(s, BK, slot, risenPart(D))}<div class="wide"><div class="bar" aria-hidden="true">${L.map((x, j) => x.sleep ? '' : `${x.bake && j && !L[j - 1].bake ? '<span class="cut"></span>' : ''}<i data-i="${j}" class="${j === i ? 'c' : done[x.id] ? 'd' : ''}${x.bake ? ' b' : ''}"></i>`).join('')}</div></div></div></div>
  ${(jar?.do || s.do).length ? `<section class="part"><div class="in">${list(jar ? jar.do : s.do)}${vid}</div></section>` : ''}
  ${part('Amounts', amt)}${jar?.body ? part(jar.label, jar.body, 'tint') : ''}${part((s.timer || s.foldwait) && extra.startsWith('<div class="timer">') ? 'Timer' : s.id === 'ready' ? 'Your starter' : s.temp && !s.bulk ? 'The dough' : s.foldstep ? '' : 'Times', extra, 'tint')}${part(BK.other ? 'How it went' : 'Your bread', res)}${s.used ? usedBox() : ''}${s.result ? nextBox() : ''}
  <section class="part"><div class="in"><div class="nav2"><button data-a="back" ${i ? '' : 'disabled'}>Back</button>${s.result ? '<button class="go" data-a="finish">Finish this bake</button>' : `<button class="go" data-a="next">${done[s.id] ? 'Next step' : s.kind === 'fold' ? 'Folded, go on' : 'Done, next step'}</button>`}</div>${s.kind === 'fold' && !done[s.id] ? '<button data-a="odd:more">Folded, but still soft</button>' : ''}${s.added && !done[s.id] ? '<button class="txt" data-a="unextra">Remove this step</button>' : ''}${done[s.id] ? '<button class="txt" data-a="untick">Mark this step as not done</button>' : ''}</div></section>
  ${BK.other ? '' : `<section class="part"><div class="in">${opts}${fold('all', 'All steps', '', `<ol class="all">${L.map((x, j) => `<li><button data-a="go:${j}" ${j === i ? 'aria-current="step"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" ${done[x.id] ? 'fill="currentColor"' : ''}/>${done[x.id] ? '<path d="M7 12.5l3.5 3.5L17 9" stroke="var(--bg)" stroke-width="2.6"/>' : ''}</svg><span>${x.title}${done[x.id] ? '<span class="soft small"> done</span>' : ahead(x, D)}</span></button></li>`).join('')}</ol>`)}</div></section>`}${saved}${endRow}`;
}
// The clock time a coming step is expected at. It moves with everything told along the way.
const ahead = (x, D) => { const t = x.foldstep ? !D.noFold && D.foldAt : x.bulk ? D.risen : null; return t && t > now() ? `<span class="soft small"> ${x.bulk ? 'until' : ''} about ${when(t)}</span>` : x.chilled && BK.mode !== 'same' && D.bakeFrom ? `<span class="soft small"> from ${when(D.bakeFrom)}</span>` : ''; };
// How far the dough should have risen by now, 0 to 1
const risenPart = D => (BK.done || {}).bulk ? 1 : D.risen && D.m0 ? Math.min(1, Math.max(0, (now() - D.m0) / (D.risen - D.m0))) : 0;
// The rest before the fold, with its timer (s.foldwait), and the fold itself, which only says something when it is early or can be skipped
function foldWhen(D, tick, s) {
  const n = D.folds, wait = s.foldwait, why = [n ? 'Counted from your last extra fold.' : '', D.tight ? 'Moved forward, so it comes before the dough has finished rising.' : ''].filter(Boolean).join(' ');
  const bits = !wait && (BK.a.more || []).some(x => x.k === 'bits'); if (bits && (D.noFold || n >= 3)) return say('fold', 'Fold it gently, just enough to get everything in');
  if (D.noFold) return say('fold', wait ? 'You can skip this rest and the next fold' : 'You can skip this fold', 'The dough is almost done rising, and folding now would knock the air out.');
  if (n >= 3) return say('fold', wait ? 'You can probably skip this rest and the next fold' : 'You can probably skip this fold', `It has had ${n} extra rounds. Only fold it if it has spread out flat.`);
  if (!wait) return D.foldAt > now() + 10 * 60e3 ? say('fold', `Fold it around ${hm(near(D.foldAt))}`) : '';
  if (!D.foldAt) return say('fold', BK.eve ? 'Fold it about 45 minutes after you made it round' : 'Fold it about 2 hours after you made it round');
  if (tick) return `<div class="timer"><div><b>Rest before the fold</b><div class="num" data-end="${+tick}">${left(tick)}</div><span class="soft small">${ends(tick, isPhone(BK, s.id))}</span></div><button data-a="stop">Clear</button></div>`;
  return D.foldAt > now() + 60e3 ? `<div class="timer"><div>${q('fold', 'Rest before the fold', why)}<div class="num">${lasts(minsTo(D.foldAt))}</div><span class="soft small">${ends(D.foldAt)}</span></div>${startBtn("until", Math.round(D.foldAt), minsTo(D.foldAt))}</div>` : say('fold', 'It has rested long enough, go on and fold it');
}
// The timer for the sample: it rings an hour before the dough is likely ready, and after that it is half an hour at a time. It follows the dough (reading)
const LOOK = 30, lookAt = D => D.risen && D.risen - H > now() + 60e3 ? Math.ceil((D.risen - H) / 300e3) * 300e3 : null;
function lookTimer(D, tick, done) {
  const at = lookAt(D), q = isPhone(BK, 'bulk');
  if (tick) return `<div class="timer"><div><b>Look at the sample</b><div class="num" data-end="${+tick}">${left(tick)}</div><span class="soft small">${ends(tick, q)}${!q && tick - now() > 4 * H ? '<br>Open the app once before then, so it can ring' : ''}</span></div><button data-a="stop">Clear</button></div>${q && at && Math.abs(at - tick) > 15 * 60e3 ? say('look', `Better to look around ${when(at)} instead`, 'Your iPhone still rings at the old time. Clear the timer and start a new one.') : ''}`;
  if (done || !D.risen) return '';
  return `<div class="timer"><div><b>${at ? 'Look at the sample' : 'Look now, and again in'}</b><div class="num">${lasts(at ? minsTo(at) : LOOK)}</div>${at ? `<span class="soft small">${ends(at)}</span>` : ''}</div>${at ? startBtn('until', at, minsTo(at)) : startBtn('time', LOOK, LOOK)}</div>`;
}
const nightTip = D => (h => h >= 23 || h < 6)(new Date(D.risen).getHours()) ? BK.eve ? ' Too early for you? Leave the bowl somewhere cooler overnight.' : ' Too late for you? Use “I have to stop for now” below and put it in the fridge.' : '';
// How warm the dough is inside, and what that does to the rest
function doughTemp(D, s) {
  const r = D.read, n = now(), up = D.risen > n;
  const row = `<div class="set"><div><b>Dough temperature</b><br><span class="soft small">${r ? `${deg(r.T)} at ${when0(r.t)}` : `Not measured, assuming ${deg(BK.dough)}`}</span></div><button data-a="dlg:dough">${r ? 'Measure again' : 'Add reading'}</button></div>`;
  if (!r) return row;
  let x = '';
  if (!s.bulk) x += up ? say('risen', `Risen enough around ${when(D.risen)}`, nightTip(D).trim()) : say('risen', 'It should have risen enough by now, look at the sample');
  if (D.warmAt && !(BK.done || {})[s.id]) x += say('warm', `Somewhere at 25 °C it would be around ${when(D.warmAt)} instead`, 'Take the glass along. Measure again in an hour or two, and the times follow.');
  if (r.T > 28) x += say('hot', 'That is too warm', 'Move it somewhere cooler, and look at the sample often.');
  return x + row;
}
const when0 = t => `${hm(t)}${dayDiff(t) === -1 ? ' yesterday' : dayDiff(t) ? ' ' + long(t) : ''}`;
// The page between making the dough and baking it
function asleep(D, s, sw = '') {
  const n = now(), h = new Date(n).getHours(), from = D.bakeFrom, ready = from && n >= from, morrow = from && dayDiff(from) > 0;
  const title = ready ? h >= 4 && h < 11 ? 'Good morning' : 'The dough is ready' : h < 4 || (h >= 18 && morrow) ? 'Good night' : morrow ? 'See you tomorrow' : 'See you later';
  const text = !from ? `The dough rises slowly in the fridge. Bake it after ${restH(0)} to ${restH(1)} hours.` : n > D.bakeTo ? 'It has slept long enough. Bake it as soon as you can.' : ready ? `Bake it before ${when(D.bakeTo)}.` : `The dough rises slowly in the fridge. Bake it between ${span(from, D.bakeTo)}.`;
  return `<div class="night"><div class="sky" aria-hidden="true"><img class="moon" src="art/night0.webp" alt="">${[[12, 9, 34, 2], [40, 5, 20, 4], [30, 19, 24, 3], [8, 30, 18, 4], [84, 33, 26, 3], [52, 25, 16, 4]].map(([x, y, w, i], k) => `<img class="star" style="left:${x}%;top:${y}%;width:${w * 2}px;animation-delay:${-k * 1.3}s" src="art/night${i}.webp" alt="">`).join('')}</div>
  ${sw && `<div class="in pickb">${sw}</div>`}<div class="in">${bakeArt.html(s, BK, slot, from ? Math.min(1, Math.max(0, (n - D.shaped) / (from - D.shaped))) : 0)}<div class="wide"><h1>${title}</h1><p>${text}</p></div><div class="nav2"><button data-a="back">Back</button><button class="go" data-a="next">${ready ? 'Let’s bake' : 'Go on to baking'}</button></div><button class="ghost" data-a="quit">End this recipe</button></div></div>`;
}
// The dough is paused in the fridge in the middle of the recipe
function chilled(D, s, sw = '') {
  const t = BK.cold.t, by = t + Math.max(12 * E.chill(), 24 * E.chill() - D.coldH) * H, h = D.leftH == null ? null : Math.round(D.leftH * 2) / 2, before = !(BK.done || {}).bulk;
  return `<div class="hero with"><div class="in">${sw}<div class="top"><span>Paused</span><span>${nBreads(BK.loaves, 1)}</span></div><div class="say"><h1>The dough is in the fridge</h1></div>${bakeArt.cold(s, BK, slot)}<div class="wide"><p>${now() > by ? 'It has been there a long time. Go on as soon as you can.' : `Go on before ${when(by)}.`}</p><div class="row"><button class="go" data-a="warm">I took it out</button></div></div></div></div>
  <section class="part"><div class="in">${list(['Cover it well', ...(before && BK.done?.sample ? ['Put the glass in the fridge too'] : []), !before ? 'It has risen, so shape it straight from the fridge' : h == null ? 'It rises very slowly in there' : h < .75 ? 'Probably risen enough by now, check it when you take it out' : `It needs about ${h} more hours once it is out`])}</div></section>
  ${part('Times', `<div class="set"><div><b>In the fridge since</b></div>${stepper('cold', `${dayDiff(t) ? dname(t) + ' ' : ''}${hm(t)}`)}</div><div><b>Next:</b> ${s.title}</div>`, 'tint')}${endRow}`;
}
