// Bread Results: the list and the form for one bread
const dt = t => E.ymd(t) + 'T' + hm(t);
// Bread Results: every finished bread with how it came out and what went in, in grams per bread. A dough shared by two breads is saved whole
// A dough can be made into several breads, and some of them saved: `parts` is how many it was made into. Older bakes don't have it
const parts = b => b.parts || (b.loaves > 1 ? b.loaves : b.split || b.kept && b.a?.flour >= 1.5 * (b.mine?.flour || 400) ? 2 : 1), MOST = 12;
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], nBreads = (n, up) => { const t = n === 1 ? 'one bread' : `${NUM[n] || n} breads`; return up ? t[0].toUpperCase() + t.slice(1) : t; };
const moreSaid = b => moreEach(b).map(x => `${x.g ? `${gr(x.g)} g ` : ''}${low(x.n)}`).join(', '), moreEach = b => (b.a?.more || []).map(x => ({ ...x, g: x.g / parts(b) })), whole = b => { const g = each(b, 'whole'); return (g ? `<p class="soft small">${g} g of the flour is whole wheat</p>` : '') + (b.a?.more?.length ? `<p class="soft small">With ${moreText(moreEach(b))}</p>` : ''); }, each = (b, k) => Math.round((b.a?.[k] || 0) / parts(b)), came = b => resultsOf(b).find(r => r[0] === b.res);
function resultsOf(b) { return b.other ? [['good', 'It turned out well', 0], ['mid', 'It can be better', 0]] : Recipe.RESULTS; }
// In the list a result is a few words, and the "?" has all of it. Own words are summed up by Claude in notes/<bake>.short; until then the first words stand in
const SHORT = { good: 'Good', under: 'Dense', over: 'Flat', hot: 'Holes at the top', mid: 'Can be better' };
function brief(b, own) { const n = NOTES.find(n => n.id === b.id); if (n?.short && n.of === own) return n.short; return own.length <= 28 ? own : own.slice(0, 28).replace(/\s+\S*$/, '') + '…'; }
const bin = () => { const L = TRASH.filter(b => now() - b.del < KEEP); return L.length ? `<details class="bin" data-k="bin" ${opened.has('bin') ? 'open' : ''}><summary>Deleted breads (${L.length})</summary><p class="soft small">You can put a bread back for 30 days.</p>${L.map(b => `<div class="set"><div>${pday(b.t)}</div><button data-a="unbin:${esc(b.id)}">Put back</button></div>`).join('')}</details>` : ''; };
function breadLog() {
  const good = BREADS.filter(b => b.res === 'good').length, row = b => {
    const c = came(b), own = (b.say || '').trim(), sum = c ? SHORT[c[0]] + (own ? `: ${brief(b, own)}` : '') : brief(b, own), full = [c && !b.other && c[1], own && esc(own)].filter(Boolean).join('<br>');
    return `<li class="${b.res === 'good' ? 'good' : ''}${photosOf(b).length && pics ? ' pic' : ''}"><time>${pday(b.t)}</time><div>${b.other ? `<b>${esc(b.mine.title)}</b><p class="soft small">${b.loaves > 1 ? makes(b.loaves) + ': ' : ''}${moreText(b.a.list)}</p>` : ''}${b.other ? '' : `${b.loaves > 1 ? `<p class="soft small">${nBreads(b.loaves, 1)}, each with</p>` : ''}<div class="used">${['flour', 'water', 'starter'].map(k => `<div><b>${each(b, k)} g</b><span>${k}</span></div>`).join('')}</div>${whole(b)}${b.mine?.title ? `<p class="soft small">${esc(b.mine.title)}</p>` : ''}`}${sum ? say('br-' + b.id, esc(sum), full) : ''}${!who ? '' : b.shared ? `<button class="txt" data-a="unshare:${esc(b.id)}">Stop sharing</button>` : `<button style="justify-self:start" data-a="share:${esc(b.id)}">Share</button>`}</div><button data-a="bread:${esc(b.id)}">Edit</button>${photosOf(b).length && pics ? `<span class="thumbs">${photosOf(b).map(id => `<button class="thumb" data-a="see:${esc(id)}" aria-label="See the photo">${picImg(id)}</button>`).join('')}</span>` : ''}</li>`; };
  return fold('breads', 'Bread Results', BREADS.length ? `${BREADS.length} bake${BREADS.length > 1 ? 's' : ''}${good ? `, ${good} good` : ''}` : 'Nothing yet', (BREADS.length ? `<ul class="tl log breads">${BREADS.slice(0, allBreads ? 120 : 6).map(row).join('')}</ul>${BREADS.length > 6 && !allBreads ? '<button data-a="allbreads">Show older</button>' : ''}` : '<p class="soft">Every bread you finish in the recipe is saved here, with how it turned out and what you used.</p>') + bin());
}
function openBread(b) {
  if (!b) return; draft = { kind: 'bread', id: b.id, photo: b.photo || null, photo2: b.photo2 || null }; const two = parts(b) > 1, num = (k, l) => `<label>${l} (g)<input name="${k}" type="number" inputmode="numeric" min="0" max="2000" step="1" value="${each(b, k)}"></label>`;
  $('dlg').innerHTML = `<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${b.other ? esc(b.mine.title) : 'Bread'} from ${pday(b.t)}</h2>
  <label>How it turned out<select name="res"><option value="">Not chosen</option>${resultsOf(b).map(r => `<option value="${r[0]}"${b.res === r[0] ? ' selected' : ''}>${r[1]}</option>`).join('')}</select></label>
  <label>In your own words<textarea name="say" rows="2" maxlength="600">${esc(b.say)}</textarea></label><div id="ph">${picBox(b, 'dlg')}</div>
  ${b.other ? '' : `<div class="three">${num('flour', 'Flour')}${num('water', 'Water')}${num('starter', 'Starter')}</div>${two ? '<p class="soft small">Grams for one bread.</p>' : ''}`}<p id="err" class="small" style="color:var(--red)" role="alert"></p>
  <div class="btns"><button class="go" type="submit" value="ok">Save</button><button type="button" class="bad" data-a="delbread">Delete</button><button type="button" data-a="close">Cancel</button></div></form>`;
  if (!$('dlg').open) $('dlg').showModal(); $('dlgt').focus({ preventScroll: true });
}
const bare = ({ id, ...r }) => r, putBread = b => { const old = [...BREADS, ...TRASH].find(x => x.id === b.id); setBreads([...BREADS, ...TRASH].filter(x => x.id !== b.id).concat(b)); store.set('bakes/' + b.id, bare(b)); if (who) { if (b.shared && !b.del) postBread(b, old); else if (old?.shared && !old.del) dropPost('feed', b.id, [...photosOf(old), ...photosOf(b)]); } render(); };
function saveBread(f) {
  const b = BREADS.find(x => x.id === draft.id); if (!b) return closeDlg(); const a = { ...b.a }, ph = Object.fromEntries(PH.filter(k => draft[k] || b[k]).map(k => [k, draft[k]]));
  if (!b.other) for (const k of ['flour', 'water', 'starter']) { const g = Math.round(+f[k]); if (f[k] === '' || !(g > 0)) return $('err').textContent = 'Write how many grams of flour, water and starter.'; if (g !== each(b, k)) a[k] = g * parts(b); }
  if (!b.other) { if (a.whole > a.flour) a.whole = a.flour; a.pct = Math.round(a.starter / a.flour * 1000) / 10; } closeDlg();
  // The answer on the newest bread sets how long the next one rises, so a changed answer moves that too
  const n = { ...b, a, res: f.res || null, say: f.say.trim(), ...ph }, d = b.id === lastBread()?.id ? (came(n)?.[2] || 0) - (came(b)?.[2] || 0) : 0, was = S.adj || 0, adj = Math.max(-20, Math.min(20, was + d));
  if (!photosOf(n).length) delete n.shared;
  putBread(n); for (const k of PH) if (n[k] !== b[k]) picDrop(b[k]); if (adj !== was) saveS({ adj });
  toast(adj === was ? 'Changed' : `Changed. The next bread rises ${adj > was ? 'longer' : 'shorter'}`, () => { putBread(b); if (adj !== was) saveS({ adj: was }); });
}
