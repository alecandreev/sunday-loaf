// The Community: what is fetched and sent
// ---------- the community, only with an account: breads day by day, and recipes. Nothing gets there by itself; what is shared is a copy (account.js, community)
let comm = 'breads', RECS = [], turn = Promise.resolve(); const FEED = { feed: null, cookbook: null }, STEP = 30, LIMIT = { feed: STEP, cookbook: STEP }, ears = {};
const KIND = () => comm === 'breads' ? 'feed' : 'cookbook', myName = () => (prof?.name || '').trim() || 'A baker';
let queued = 0; const inTurn = f => (queued++, turn = turn.then(f).catch(e => { console.warn(e); toast('That was not shared. Check your connection and try again.'); return e; }).finally(() => queued--)); // one after the other, so a slow photo can't bring back what was just taken away
const postBread = (b, old) => inTurn(() => C.community.post('feed', b.id, { t: b.t, name: myName(), flour: each(b, 'flour'), water: each(b, 'water'), starter: each(b, 'starter'), salt: each(b, 'salt'), ...(each(b, 'whole') ? { whole: each(b, 'whole') } : {}), ...(b.a?.more?.length ? { more: moreSaid(b).slice(0, 600) } : {}), two: b.loaves === 2 && !b.other, res: b.res || '', say: (b.say || '').trim().slice(0, 600) }, photosOf(b), photosOf(old).filter(p => !photosOf(b).includes(p))));
const dropPost = (kind, id, P) => inTurn(() => C.community.remove(kind, id, [...new Set(P)]));
// Shared only once the copy is on its way, so a bread never says it is shared when it isn't
async function shareBread(b) { if (await postBread(b)) return; const x = BREADS.find(y => y.id === b.id) || b; putBread({ ...x, shared: now() }); toast('Shared in the Community'); }
const noShare = ({ shared, ...b }) => b;
const listen = () => { const k = KIND(); if (!who || !C || !ready || ears[k] === LIMIT[k]) return; ears[k + 'x']?.(); ears[k] = LIMIT[k];
  ears[k + 'x'] = C.community.watch(k, LIMIT[k], (L, cached) => { if (cached && !L.length && !FEED[k]) return; FEED[k] = L; render(); }, () => { FEED[k] ||= 'lost'; render(); }); };
const shotUrl = id => { const k = 's:' + id; if (PURL[k] === undefined) { PURL[k] = ''; C.community.shot(id).then(b => { if (b) { PURL[k] = URL.createObjectURL(b); render(); } }).catch(() => setTimeout(() => { delete PURL[k]; }, 15e3)); } return PURL[k]; };
const shots = (p, what) => { const L = (p.photos || []).slice(0, 2); return L.length ? `<div class="shots" data-n="${L.length}">${L.map(id => { const u = shotUrl(id); return `<button type="button" data-a="shot:${esc(id)}" aria-label="See the photo">${u ? `<img src="${esc(u)}" alt="${esc(what)}">` : ''}</button>`; }).join('')}</div>` : ''; };
const amounts = p => `${(L => L.length ? `<div class="used all4">${L.map(k => `<div><b>${Math.round(+p[k] || 0)} g</b><span>${k}</span></div>`).join('')}</div>` : '')(['flour', 'water', 'starter', 'salt'].filter(k => +p[k]))}${+p.whole ? `<p class="soft small">${Math.round(+p.whole)} g of the flour is whole wheat</p>` : ''}${p.more ? `<p class="soft small">With ${esc(p.more)}</p>` : ''}`;
// Likes, bread reactions and comments (account.js: cheers and talk). A post is named <kind>/<id>. Only what belongs to the posts on screen is fetched
const EMO = [['like', 'Like'], ['loaf', 'Love it'], ['croissant', 'Wow'], ['toast', 'Yummy'], ['baguette', 'Cool'], ['pretzel', 'Funny']], CHEERS = {}, SAYS = {}, typed = {}; let heard = '', unhear = [];
function hear(kind, L) {
  const P = L.map(p => `${kind}/${p.id}`), key = P.join(); if (key === heard) return; heard = key; const old = unhear; unhear = [];
  for (let i = 0; i < P.length; i += 30) { const part = P.slice(i, i + 30); for (const [what, to] of [['cheers', CHEERS], ['talk', SAYS]]) unhear.push(C.community.hear(what, part, D => { for (const p of part) to[p] = []; for (const d of D) to[d.post]?.push(d); if (to === CHEERS) nameMine(D); render(); })); }
  old.forEach(f => f());
}
const HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.300C5.500 15.800 3 12.600 3 9.100A4.700 4.700 0 0 1 12 7.200a4.700 4.700 0 0 1 9 1.900c0 3.500-2.500 6.700-9 11.200z"/></svg>';
const face = k => k === 'like' ? HEART : `<img src="art/emo-${k}.webp" alt="" width="32" height="32" draggable="false">`, talkOf = id => [...(SAYS[id] || [])].sort((a, b) => a.t - b.t);
// The line under a post: Like, Comment, and what others gave. One reaction per person; the first version allowed several at once, and those stay until that person picks a new one
function chat(p, kind) {
  const id = `${kind}/${p.id}`, H = CHEERS[id] || [], mine = H.find(x => x.mine)?.on || [], k = EMO.map(e => e[0]).filter(x => mine.includes(x)).pop(), n = talkOf(id).length;
  const top = EMO.map(([x], i) => [x, H.filter(h => h.on?.includes(x)).length, i]).filter(x => x[1]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, 3);
  return `<div class="does"><button class="like" data-a="cheer:${esc(id)}" aria-pressed="${!!k}" aria-label="${k ? `${EMO.find(e => e[0] === k)[1]}, tap to take it back` : 'Like'}. Hold for more reactions" data-on="${k || ''}"><i>${face(k || 'like')}</i><span>${k ? EMO.find(e => e[0] === k)[1] : 'Like'}</span></button><button data-a="talks:${esc(id)}" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.500h16v11h-8.500L7 20.500v-4H4z"/></svg><span>${n ? `${n} comment${n > 1 ? 's' : ''}` : 'Comment'}</span></button>${top.length ? `<button class="got" data-a="whos:${esc(id)}" aria-haspopup="dialog" aria-label="${H.length} reaction${H.length > 1 ? 's' : ''}. See who">${top.map(x => `<i class="e-${x[0]}">${face(x[0])}</i>`).join('')}<b>${H.length}</b></button>` : ''}</div>`;
}
// What you see is changed at once, so two quick taps both count
function cheer(id, k) { const on = k ? [k] : []; CHEERS[id] = [...(CHEERS[id] || []).filter(x => !x.mine), ...(k ? [{ post: id, on, mine: 'x', name: myName() }] : [])]; render(); C.community.cheer(id, on, myName()); }
// Who gave what. The first reactions had no name with them: then it is looked up in what that person shared or wrote
const uidIn = id => String(id || '').split('_')[0];
const namer = h => h.mine ? myName() : h.name || [...Object.values(FEED).flatMap(L => Array.isArray(L) ? L : []), ...Object.values(SAYS).flat()].find(x => uidIn(x.id) === uidIn(h.id))?.name || 'A baker';
// My own from before get my name, once
const named = new Set(); function nameMine(D) { for (const d of D) if (d.mine && !d.name && d.on?.length && prof?.name && !named.has(d.post)) { named.add(d.post); C.community.cheer(d.post, d.on, myName()); } }
