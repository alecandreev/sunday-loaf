// The Community page, and the forms for posts and recipes
function postOf(p) {
  const c = came(p); return `<article class="post" id="p-${esc(p.id)}"><div class="who"><h3>${esc(p.name)}</h3>${!p.mine ? '' : RECS.some(r => r.post && r.id === p.mine) ? `<button class="txt" data-a="editpost:${esc(p.mine)}">Edit</button>` : `<button class="txt" data-a="unshare:${esc(p.mine)}">Stop sharing</button>`}</div>${p.flour == null ? `${p.say ? `<div class="told"><p class="lines">${esc(p.say)}</p></div>` : ''}${shots(p, `Photo by ${p.name}`)}` : `${shots(p, `Bread by ${p.name}`)}<div class="told">${p.two ? '<p class="soft small">Two breads, each with</p>' : ''}${amounts(p)}${c || p.say ? `<p>${c ? `<b>${SHORT[c[0]]}</b>${p.say ? '<br>' : ''}` : ''}${p.say ? `<span class="lines">${esc(p.say)}</span>` : ''}</p>` : ''}</div>`}${chat(p, 'feed')}</article>`;
}
// A recipe is a name, a link and notes. The first ones had ingredients, a method and photos instead: those are still shown
const linkOf = s => { try { const t = String(s || '').trim(), u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && /\.[a-z\d-]{2,}$/i.test(u.hostname) && u.href.length <= 500 ? u : null; } catch { return null; } };
// Someone put only a link where the method was: then that is the link
const asLink = r => r && !r.link && !r.ing && /^https?:\/\/\S+$/.test((r.how || '').trim()) ? { ...r, link: r.how.trim(), how: '' } : r;
// A recipe shared as a link is written out the next morning: Claude puts it in recipes.json on the website, { "<link>": { title, ing, how } or { no: why } }.
// The addresses wait in the database (account.js, wish). Shared without a name it is called what the page calls it
let WRITTEN = null, asked = 0; const NAMELESS = /^Recipe from \S+$/, wrote = p => { const u = p.link && linkOf(p.link); return u && WRITTEN?.[u.href] || null; }, titleOf = p => { p = asLink(p); return NAMELESS.test(p.title) && wrote(p)?.title || p.title; };
async function getWritten() { if (now() - asked < 5 * 60e3) return; asked = now(); try { const r = await fetch('recipes.json', { cache: 'no-cache' }); if (r.ok) { WRITTEN = await r.json(); render(); } } catch {} }
const wished = l => (ls.get('sl-wished') || '').split('\n').includes(l), wish = async l => { if (wished(l)) return; ls.set('sl-wished', [...(ls.get('sl-wished') || '').split('\n').filter(Boolean).slice(-100), l].join('\n')); try { await C.community.wish(l); } catch (e) { console.warn(e); ls.set('sl-wished', (ls.get('sl-wished') || '').split('\n').filter(x => x !== l).join('\n')); } };
// My own recipes that are only a link and not written out yet, also those from before this was possible
const wishMine = () => { if (!WRITTEN || !Array.isArray(FEED.cookbook)) return; for (const p of FEED.cookbook.map(asLink)) { const u = p.mine && p.link && !p.ing && !p.how && linkOf(p.link); if (u && !WRITTEN[u.href]) wish(u.href); } };
function recOf(p) {
  p = asLink(p); const w = wrote(p), own = p.ing || p.how; p = { ...p, title: titleOf(p), ...(!own && w && !w.no ? { ing: w.ing, how: w.how } : {}) };
  const u = p.link && linkOf(p.link), old = p.ing || p.how, soon = u && !old && WRITTEN ? w?.no ? w.no : now() - p.t < 3 * DAY ? 'It is written out here tomorrow morning.' : '' : '';
  return `<article class="post" id="r-${esc(p.id)}"><div class="who"><div><h3>${esc(p.title)}</h3><p class="soft small">${p.mine ? 'Yours' : `By ${esc(p.name)}`}</p></div>${p.mine ? `<button class="txt" data-a="editrec:${esc(p.mine)}">Edit</button>` : ''}</div>${shots(p, p.title)}${u || p.notes || old ? '<div class="told">' : ''}${u ? `<a class="btn" href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">Open the recipe</a><p class="soft small host">${esc(u.hostname.replace(/^www\./, ''))}</p>${soon ? `<p class="soft small">${esc(soon)}</p>` : ''}` : ''}${p.notes ? `<p class="lines">${esc(p.notes)}</p>` : ''}
  ${old ? `<details data-k="r-${esc(p.id)}" ${opened.has('r-' + p.id) ? 'open' : ''}><summary><b>The recipe</b></summary><div class="body">${p.ing ? `<h3>Ingredients</h3><p class="lines">${esc(p.ing)}</p>` : ''}${p.how ? `<h3>How to make it</h3><p class="lines">${esc(p.how)}</p>` : ''}</div></details>` : ''}${u || p.notes || old ? '</div>' : ''}${chat(p, 'cookbook')}</article>`;
}
function community() {
  const head = `<div class="hero"><div class="in"><div class="wide"><h1>The Bread Community</h1><p>See what everyone is baking, and share your best recipes.</p></div></div></div>`;
  if (!SITE_APP) return `${head}<section><div class="in"><p>The community is on the Sunday Loaf website, where you bake with your own account.</p><a class="btn go" href="${SITE}" target="_blank" rel="noopener">Open the website</a></div></section>`;
  if (!who) return `${head}<section><div class="in"><p>Create an account to join. Others only see what you choose to share.</p><div class="ways"><button class="go" data-a="acc:up">Create account</button><button data-a="acc:in">Log in</button></div></div></section>`;
  listen(); const k = KIND(), L = FEED[k], wait = L === 'lost' ? 'Can’t reach the community right now. Reload the page to try again.' : !L ? (navigator.onLine ? 'Loading…' : 'You need a connection to see this the first time.') : '';
  const tabs = `<div class="seg duo" role="group">${[['breads', 'Posts'], ['recipes', 'Recipes']].map(([x, t]) => `<button data-a="comm:${x}" aria-pressed="${comm === x}">${t}</button>`).join('')}</div>`, more = Array.isArray(L) && L.length >= LIMIT[k] && LIMIT[k] < 200 ? '<button data-a="older">Show older</button>' : '';
  let body = ''; if (Array.isArray(L)) hear(k, L);
  if (k === 'feed') {
    // Only the last bread is offered, and only until it is shared
    const b = BREADS[0] && !BREADS[0].shared && now() - BREADS[0].t < 7 * DAY ? BREADS[0] : null, gone = RECS.filter(r => r.post && r.del && now() - r.del < KEEP); let day = null;
    body = `<div class="cue new"><button class="mind" data-a="newpost"><span class="face" aria-hidden="true">${esc([...myName()][0].toUpperCase())}</span><span class="field">What’s on your mind?</span>${CAM}</button>${b ? `<div class="set"><div><b>${b.other ? `Share your ${esc(b.mine.title)}?` : 'Share your last bread?'}</b><br><span class="soft small">You baked it ${long(b.t)}</span></div><button data-a="share:${esc(b.id)}">Share</button></div>` : ''}</div>`
      + (wait ? `<p class="soft">${wait}</p>` : !L.length ? '<p class="soft">No posts yet. Yours can be the first.</p>' : L.map(p => { const d = dname(p.t), h = d === day ? '' : `<h2 class="day">${d}</h2>`; day = d; return h + postOf(p); }).join(''))
      + (gone.length ? `<details class="bin" data-k="postbin" ${opened.has('postbin') ? 'open' : ''}><summary>Deleted posts (${gone.length})</summary><p class="soft small">You can put a post back for 30 days.</p>${gone.map(r => `<div class="set"><div>${esc((r.say || 'Photo').slice(0, 60))}</div><button data-a="unpost:${esc(r.id)}">Put back</button></div>`).join('')}</details>` : '');
  } else {
    getWritten(); wishMine(); const gone = RECS.filter(r => !r.post && r.del && now() - r.del < KEEP);
    body = '<button class="go" data-a="newrec">Share a recipe</button>' + (wait ? `<p class="soft">${wait}</p>` : !L.length ? '<p class="soft">No recipes yet. Pancakes, crackers, your best loaf: anything goes.</p>' : L.map(recOf).join(''))
      + (gone.length ? `<details class="bin" data-k="recbin" ${opened.has('recbin') ? 'open' : ''}><summary>Deleted recipes (${gone.length})</summary><p class="soft small">You can put a recipe back for 30 days.</p>${gone.map(r => `<div class="set"><div>${esc(r.title)}</div><button data-a="unrec:${esc(r.id)}">Put back</button></div>`).join('')}</details>` : '');
  }
  return `${head}<section class="feed"><div class="in">${tabs}${body}${more}</div></section>`;
}
const show = html => { $('dlg').innerHTML = html; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; $('dlgt').focus({ preventScroll: true }); };
function openShare(b) {
  if (!b) return; draft = { kind: 'share', id: b.id, photo: b.photo || null, photo2: b.photo2 || null };
  show(`<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>${b.other ? `Share ${esc(b.mine.title)}` : 'Share your bread'}</h2><div id="ph">${picBox(b, 'dlg')}</div>${b.loaves > 1 ? `<p class="soft small">${b.other ? 'Amounts for one' : b.loaves === 2 ? 'Two breads, each with' : 'Amounts for one bread'}</p>` : ''}${amounts({ flour: each(b, 'flour'), water: each(b, 'water'), starter: each(b, 'starter'), salt: each(b, 'salt'), whole: each(b, 'whole'), more: moreSaid(b) })}
  <label>In your own words<textarea name="say" rows="2" maxlength="600">${esc(b.say)}</textarea></label><p class="soft small">Everyone with an account can see this and your name, ${esc(myName())}.</p><p id="err" class="small" style="color:var(--red)" role="alert"></p>
  <div class="btns"><button class="go" type="submit" value="ok">Share</button><button type="button" data-a="close">Cancel</button></div></form>`);
}
function sendShare(f) {
  const d = draft, b = BREADS.find(x => x.id === d.id); if (!b) return closeDlg(); if (!photosOf(d).length) return $('err').textContent = 'Add a photo first.';
  const n = { ...b, say: f.say.trim(), ...Object.fromEntries(PH.filter(k => d[k] || b[k]).map(k => [k, d[k]])) }; closeDlg(); putBread(n); for (const k of PH) if (n[k] !== b[k]) picDrop(b[k]); shareBread(n);
}
// A post about anything: words, photos or both. Kept in the account too (recipes/<id> with post: 1), so it is never only in the community
const PDRAFT = () => 'sl-post-' + who.uid, putPost = (r, old) => { RECS = RECS.filter(x => x.id !== r.id).concat(r); store.set('recipes/' + r.id, bare(r)); if (r.del) dropPost('feed', r.id, photosOf(r)); else inTurn(() => C.community.post('feed', r.id, { t: r.t, name: myName(), say: r.say || '' }, photosOf(r), photosOf(old).filter(p => !photosOf(r).includes(p)))); render(); };
function postForm(r) {
  const say = r ? r.say || '' : ls.get(PDRAFT()) || ''; draft = { kind: 'post', id: r?.id, photo: r?.photo || null, photo2: r?.photo2 || null };
  show(`<form method="dialog" novalidate><h2 id="dlgt" tabindex="-1" autofocus>${r ? 'Edit your post' : 'New post'}</h2><textarea id="postsay" name="say" rows="4" maxlength="2000" placeholder="What’s on your mind?" aria-label="What’s on your mind?">${esc(say)}</textarea><div id="ph">${picBox(draft, 'dlg')}</div><p class="soft small">Everyone with an account can see this and your name, ${esc(myName())}.</p><p id="err" class="small" style="color:var(--red)" role="alert"></p><div class="btns"><button class="go" type="submit" value="ok">${r ? 'Save' : 'Post'}</button>${r ? `<button type="button" class="bad" data-a="delpost:${esc(r.id)}">Delete</button>` : ''}<button type="button" data-a="close">Cancel</button></div></form>`);
  if (!r) $('postsay').focus({ preventScroll: true });
}
function sendPost(f) {
  const d = draft, old = d.id && RECS.find(x => x.id === d.id), say = f.say.trim(); if (!say && !photosOf(d).length) return $('err').textContent = 'Write something or add a photo.';
  const r = { ...(old || { id: rid(), t: now(), post: 1 }), say, ...Object.fromEntries(PH.filter(k => d[k] || old?.[k]).map(k => [k, d[k]])) }; if (!old) ls.del(PDRAFT()); closeDlg(); if (!old && comm !== 'breads') comm = 'breads'; putPost(r, old); for (const k of PH) if (old && r[k] !== old[k]) picDrop(old[k]); toast(old ? 'Changed' : 'Posted');
}
document.addEventListener('input', e => { if (draft?.kind === 'post' && !draft.id && e.target.id === 'postsay') ls.set(PDRAFT(), e.target.value); });
// A recipe is kept in the account too, so it is never only in the community
const DRAFT = () => 'sl-recipe-' + who.uid, putRec = (r, old) => { RECS = RECS.filter(x => x.id !== r.id).concat(r); store.set('recipes/' + r.id, bare(r)); if (r.del) dropPost('cookbook', r.id, photosOf(r)); else inTurn(() => C.community.post('cookbook', r.id, { t: r.t, name: myName(), title: r.title, link: r.link || '', notes: r.notes || '', ...(r.ing ? { ing: r.ing } : {}), ...(r.how ? { how: r.how } : {}) }, photosOf(r), photosOf(old).filter(p => !photosOf(r).includes(p)))); render(); };
const notesOf = r => r.notes ?? [r.ing, r.how].filter(Boolean).join('\n\n');
function recForm(r) {
  let v = asLink(r); if (!r) try { v = JSON.parse(ls.get(DRAFT())); } catch {} v ||= {}; draft = { kind: 'recipe', id: r?.id }; const notes = notesOf(v);
  show(`<form method="dialog" novalidate><h2 id="dlgt" tabindex="-1" autofocus>${r ? 'Edit your recipe' : 'Share a recipe'}</h2>${r ? `<label>What is it called?<input name="title" type="text" maxlength="80" value="${esc(titleOf(v))}"></label>` : ''}<label>Link to the recipe<input name="link" type="url" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" value="${esc(v.link)}"></label><label>Notes<textarea name="notes" rows="3" maxlength="${Math.max(2000, notes.length)}">${esc(notes)}</textarea></label>
  <p class="soft small">${r ? '' : 'The recipe is written out here the next morning. '}Everyone with an account can see this and your name, ${esc(myName())}. The link itself is public.</p><p id="err" class="small" style="color:var(--red)" role="alert"></p><div class="btns"><button class="go" type="submit" value="ok">${r ? 'Save' : 'Share'}</button>${r ? `<button type="button" class="bad" data-a="delrec:${esc(r.id)}">Delete</button>` : ''}<button type="button" data-a="close">Cancel</button></div></form>`);
}
// What is typed is kept until it is shared, also if the page closes
document.addEventListener('input', () => { if (draft?.kind === 'recipe' && !draft.id) ls.set(DRAFT(), JSON.stringify(Object.fromEntries(new FormData($('dlg').querySelector('form'))))); });
function sendRec(f) {
  const d = draft, old = d.id && RECS.find(x => x.id === d.id), notes = f.notes.trim(), u = f.link.trim() ? linkOf(f.link) : null, title = f.title?.trim() ?? (u ? `Recipe from ${u.hostname.replace(/^www\./, '')}`.slice(0, 80) : ''), no = t => { $('err').textContent = t; };
  if (old && !title) return no('Give it a name.'); if (f.link.trim() && !u) return no('That link doesn’t look right. Copy it from the page with the recipe.'); if (!u && !(old && !old.link)) return no('Add a link to the recipe.');
  const { ing, how, ...was } = old || { id: rid(), t: now() }, r = { ...was, title, link: u ? u.href : '', notes }; closeDlg(); if (!old) ls.del(DRAFT()); putRec(r, old); if (u) wish(u.href); toast(old ? 'Changed' : 'Your recipe is shared', old ? () => putRec(old, r) : null);
}
function commDo(a, k, v) {
  if (a === 'comm') { comm = k; render(); return true; } if (a === 'shot') { const u = shotUrl(k); draft = null; if (u) show(`<form method="dialog"><h2 id="dlgt" tabindex="-1" autofocus>Photo</h2><div class="big"><img src="${esc(u)}" alt=""></div><div class="btns"><button type="button" class="go" data-a="close">Close</button></div></form>`); return true; }
  if (!who) return false; const r = RECS.find(x => x.id === k);
  if (a === 'older') { LIMIT[KIND()] = Math.min(200, LIMIT[KIND()] + STEP); render(); }
  else if (a === 'share') openShare(BREADS.find(b => b.id === k));
  else if (a === 'unshare') { const b = BREADS.find(b => b.id === k), p = Array.isArray(FEED.feed) && FEED.feed.find(p => p.mine === k); if (b?.shared) { putBread(noShare(b)); toast('No longer shared', () => putBread(b)); } else if (p) dropPost('feed', k, p.photos.map(x => x.slice(who.uid.length + 1))); }
  else if (a === 'cheer') { if (now() < skip) { skip = 0; return true; } clearTimeout(hover); const has = (CHEERS[k] || []).some(x => x.mine); if (has) { closeReacts(); cheer(k, null); } else { react(k, 'like'); if (!ls.get('sl-hold')) { ls.set('sl-hold', 1); toast('Hold Like to pick a bread'); } } }
  else if (a === 'react') { const b = reacts && [...reacts.box.children].find(b => b.dataset.a.endsWith(':' + v)); react(k, v, b); }
  else if (a === 'talks') openTalk(k); else if (a === 'whos') openTalk(k, true); else if (a === 'shut') closeTalk();
  else if (a === 'talk') { const el = $('c-' + k), t = el.value.trim(); if (!t) { el.focus(); return true; } el.value = ''; delete typed[k]; C.community.say(k, t.slice(0, 500), myName()); render(); const l = document.querySelector('#talks .said'); if (l) l.scrollTop = l.scrollHeight; }
  else if (a === 'unsay') { const c = Object.values(SAYS).flat().find(c => c.id === k); if (c?.mine) { C.community.unsay(k); toast('Deleted', () => C.community.say(c.post, c.text, c.name, c.mine, c.t)); } else if (c) ask('Delete this comment?', `${esc(c.name)} wrote it on your post. It can’t be brought back.`, `<button type="button" class="go" data-a="unsayyes:${esc(k)}">Delete</button><button type="button" data-a="close">Cancel</button>`); }
  else if (a === 'unsayyes') { closeDlg(); C.community.unsay(k); toast('Deleted'); }
  else if (a === 'willshare') { saveB({ share: k === 'yes' }); }
  else if (a === 'newpost') postForm(); else if (a === 'editpost') { if (r) postForm(r); }
  else if (a === 'delpost') { closeDlg(); if (r) { putPost({ ...r, del: now() }, r); toast('Deleted', () => putPost(r)); } } else if (a === 'unpost') { if (r) { const { del, ...x } = r; putPost(x); toast('Your post is back'); } }
  else if (a === 'newrec') recForm(); else if (a === 'editrec') { if (r) recForm(r); }
  else if (a === 'delrec') { closeDlg(); if (r) { putRec({ ...r, del: now() }, r); toast('Deleted', () => putRec(r)); } } else if (a === 'unrec') { if (r) { const { del, ...x } = r; putRec(x); toast('Your recipe is shared again'); } }
  else return false; return true;
}
