// The recipe, written for the kitchen: only what you need while your hands are in the dough.
// Source: The Bread Code's video, checked against his book and other sources. Deviations are listed in NOTES.md, not shown in the app.
(function (root) {
  const g = n => n + ' g', span = h => (h = Math.abs(h), h === .5 ? 'half an hour' : h === 1 ? 'an hour' : h + ' hours');
  function steps(b, a, E) {
    // Only a list, for pizza and the like: weigh it, make it the baker's own way, and say how it went
    if (b.other) { const how = (b.mine?.how || '').split(/\n+/).map(x => x.trim()).filter(Boolean), safe = x => x.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); return [{ id: 'weigh', title: 'Weigh the ingredients', amounts: true, do: [] }, ...(how.length ? [{ id: 'make', title: 'Make it', do: how.map(safe) }] : []), { id: 'result', title: 'How did it turn out?', result: true, do: [] }]; }
    const N = b.loaves, two = N > 1, lots = N > 2, big = N === 2 || lots && a.flour > 600, W = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = W[N] || N, warm = b.spot === 'warm', T = b.dough;
    // Something one can see in the glass, always counted from the one mark: where the sample started
    const X0 = E.extras({ flour: a.flour, whole: a.whole, more: a.more }).p, high = (r => [['a third higher than', '3 cm becomes 4 cm'], ['1½ times as high as', '2 cm becomes 3 cm'], ['almost double the height of', '4 cm becomes 7 cm'], ['double the height of', '2 cm becomes 4 cm']][r < 38 ? 0 : r < 63 ? 1 : r < 88 ? 2 : 3])(E.rise(T) * (X0.rye >= 35 || X0.whole >= 60 ? .65 : 1)).join(' your mark. ');
    // A wait and the thing you do after it are always two steps
    const sides = ['With wet hands, lift one side up and fold it over the middle', 'Do the same with the other three sides'], L = [];
    // Other things in the dough (engine.js, extras). The steps stay the same ones: each thing is only named where it goes in
    const X = E.extras({ flour: a.flour, whole: a.whole, water: a.water, more: a.more }), of = f => X.L.filter(x => f(x, E.known(x.n) || {})), low = n => /^.[^A-ZÆØÅ]*$/.test(n) ? n[0].toLowerCase() + n.slice(1) : n;
    const the = L => 'the ' + L.map(x => low(x.n)).join(', ').replace(/, ([^,]*)$/, ' and $1'), if1 = (L, f) => L.length ? [f(the(L), L)] : [], P = X.p, many = L => L.length > 1 || /[^s]s$/.test(L[0].n) || /(er|erne)$/.test(L[0].n);
    const wet = of(x => x.k === 'liquid'), sweet = of(x => x.k === 'sweet'), dry = of(x => x.k === 'spice'), flours = of(x => x.k === 'flour'), fat = of(x => x.k === 'fat'), bits = of(x => x.k === 'bits'), soak = of((x, y) => y.soak), beer = of((x, y) => y.beer), gel = of((x, y) => y.gel);
    const slowest = (L => L.length ? L : X.L.slice(0, 1))(of((x, y) => (P.sugar > 2 && (y.sugar || x.k === 'sweet')) || y.beer || y.hush || (P.fat > 5 && x.k === 'fat')));
    const grain = P.whole + P.rye >= 30, sticky = P.rye >= 25, soft = P.spelt >= 30, butter = fat.length && P.fat > 3, dark = P.sugar >= 5 || P.milk >= 15, heavy = P.rye >= 35 || P.whole >= 60;
    const add = (id, title, o) => L.push({ id, title, ...o });

    // Each line is short and complete. No "?" here: that is only for the messages about times.
    add('ready', 'Check the starter', { do: [
      a.stiff ? 'It has doubled and feels airy inside' : 'It has doubled and is full of bubbles',
      `You have ${g(a.starter)}, plus 30 g to keep`] });

    add('weigh', 'Weigh everything', { amounts: true, do: [
      ...(a.water ? [`Water at about ${a.waterT} °C`] : []),
      ...if1(beer, t => `Pour ${t} now, so ${beer.length > 1 ? 'they go' : 'it goes'} flat and isn’t cold`), ...if1(wet.filter(x => !beer.includes(x)), t => `Take ${t} out of the fridge now`),
      ...if1(soak, t => `Cover ${t} with warm water`), ...if1(gel, t => `Pour a little boiling water over ${t} and let it cool`), ...(butter ? [`Leave ${the(fat)} out to soften`] : [])] });

    // What to do with it depends on the plan for the starter, so app.js writes this one (restOf)
    add('jar', 'The rest of the starter', { jar: true, do: [] });

    add('mix', 'Mix by hand', { vid: 558, used: true, time: big ? 'About 4 minutes' : 'About 2 minutes', do: [
      a.stiff ? `Break the starter up in ${a.water ? 'the water' : the(wet)}, then add the salt` : `Stir starter, salt and ${a.water ? 'water' : the(wet).slice(4)}`,
      ...if1([...(a.water ? wet : []), ...sweet, ...(butter ? [] : fat)], t => `Stir in ${t}`),
      a.whole || flours.length ? (flours.length + (a.whole ? 1 : 0) > 1 ? 'Add all the flours' : 'Add both flours') : 'Add the flour', ...if1(dry, t => `Add ${t} with the flour`),
      'Squeeze until no dry flour is left', ...(lots && a.flour > 1200 ? ['Too much for one bowl? Split it between two'] : [])] });

    add('rest1', 'Rest', { timer: grain ? 30 : 15, tl: 'Rest', do: ['Cover the bowl and leave it', ...(grain ? ['Whole grain takes longer to drink the water'] : [])] });

    add('knead', 'Knead in the bowl', { vid: 704, timer: (big ? 8 : 5) - (sticky || soft ? 2 : 0) + (butter ? 5 : 0), tl: 'Kneading', do: [
      'With wet hands, fold the dough over itself',
      'Turn the bowl and repeat',
      ...(butter ? [`After ${big ? 8 : 5} minutes, work in ${the(fat)} a little at a time`] : []),
      sticky ? 'Stop when it holds together. With rye it stays sticky' : soft ? 'Be gentle and stop when it holds together. Spelt tears easily' : 'Stop when it is elastic and lifts in one piece',
      'Tears or stays like batter? Use “Not going to plan?”'] });

    add('rest2', 'Rest', { timer: 15, tl: 'Rest', do: ['Cover the bowl and leave it'] });

    add('test', 'Test the dough', { vid: 750, do: [
      'Stretch a small piece of the dough',
      ...(sticky || grain || soft ? ['Stretches a little before it tears? Go on', 'It won’t go see-through with this flour'] : ['Almost see-through? Go on',
      'Tears at once? Knead 2 to 3 minutes more'])] });

    add('sample', 'Take a sample', { vid: 765, temp: true, do: [
      'Press a small piece of dough flat in a narrow glass',
      'Mark how high it reaches',
      'Keep the glass next to the dough. It shows when the dough has risen enough'] });

    add('round', 'Make it round', { vid: 863, temp: true, do: [
      'Tip the dough out on a clean counter, no flour',
      'With wet hands, drag it towards you until the top is smooth',
      'Tears or falls apart? Use “Not going to plan?”',
      'Put it back in the bowl and cover it',
      warm ? 'Put bowl and glass in a warm place, about 25 °C' : 'Leave bowl and glass on the counter'] });

    add('rest3', 'Let it rest', { foldwait: true, temp: true, do: ['Leave it covered', 'It slowly spreads out flat, that is fine'] });

    add('fold', 'Stretch and fold', { vid: 927, foldstep: true, do: [
      ...if1(soak, t => `Drain ${t} well and pat dry`), ...if1(bits, t => `Spread ${t} over the dough`), ...sides, ...(bits.length ? ['Fold until it is spread all through', 'The glass stays plain, so it still shows the rise'] : [])] });

    add('bulk', 'Let it rise', { bulk: true, temp: true, do: [
      b.eve ? 'Cover it and leave it on the counter for the night' : warm ? 'Cover it and put it back in the warm place' : 'Cover it and leave it on the counter',
      `${b.adj < 0 ? 'Go on just before' : 'Wait until'} the sample is ${high}`,
      ...(b.adj > 0 ? [`Then give it ${span(E.shift(T, a.pct, b.adj, a.k))} more`] : []),
      'The dough is puffy, wobbles and has bubbles at the edges',
      ...(b.slow ? ['Slow dough? Put it somewhere at 25 °C and give it time. It is the glass that counts, not the clock'] : []),
      ...((a.k || 1) >= 1.05 ? [`It takes longer with ${the(slowest)}`] : a.whole || P.whole || P.rye ? [`${P.rye ? 'Rye' : a.whole ? 'Whole wheat' : 'Whole grain'} can rise faster, so look a little early`] : []),
      ...(b.colds?.length ? ['The middle may still be cold from the fridge'] : [])] });

    if (two) add('divide', `Divide in ${word}`, { vid: 1101, timer: 15, tl: 'Rest', do: [
      `Flour the table and cut the dough in ${word} equal pieces${lots ? `, about ${Math.round((a.flour + a.water + a.starter + a.salt + (a.more || []).reduce((t, x) => t + (x.k === 'flour' ? 0 : x.g), 0)) / N / 10) * 10} g each` : ''}`,
      'Pull each piece gently into a ball',
      'Let them rest for 15 minutes'] });

    const tidy = bits.length ? ['Push in what sticks out, it burns easily'] : [], tinTip = heavy && !b.tin ? ['Won’t hold its shape? Bake it in a tin, see “Not going to plan?”'] : [];
    if (b.tin) add('shape', two ? 'Into the tins' : 'Into the tin', { do: [
      'Grease the tin well',
      `With wet hands, lay ${lots ? 'one piece' : two ? 'one half' : 'the dough'} in. Half full is right`,
      'Smooth the top with a wet hand', ...tidy,
      ...(two ? [lots ? 'Do the same with the others' : 'Do the same with the second', lots ? 'Not enough tins? Keep the rest covered in the fridge' : 'Only one tin? Keep that half covered in the fridge'] : [])] });
    else add('shape', lots ? `Shape all ${word} breads` : two ? 'Shape both breads' : 'Shape the bread', { vid: 995, do: [
      two ? 'Turn one piece over on a floured table, sticky side up' : 'Flour the top and tip it out, sticky side up',
      'Fold one side to the middle, then the other over it',
      'Roll it up tight from the top',
      ...tidy, 'Flour the outside and put it in the basket, seam up', ...tinTip,
      ...(two ? [lots ? 'Do the same with the others' : 'Do the same with the second'] : [])] });

    if (b.mode === 'same') {
      add('proof', 'Second rise', { vid: 1162, timer: b.over ? 30 : 60, tl: 'Second rise', do: [
        `Cover it and leave it out for ${b.over ? '30 minutes' : '1 hour'}`,
        'Press a floured finger 1 cm in', 'Dent still there after a minute? It is ready',
        `Springs back? Test every 15 minutes${b.over ? '' : ', up to 3 hours'}`,
        `Turn the oven on when it is close, it needs ${b.tin ? 30 : 45} minutes`] });
    } else {
      add('fridge', 'Into the fridge', { cold: true, do: [lots ? 'Cover them all, straight into the fridge' : two ? 'Cover both, straight into the fridge' : 'Cover it, straight into the fridge'] });
      // The long wait gets a page of its own, and is not counted as a step. Everything after it belongs to baking day
      add('night', 'The dough sleeps', { sleep: true, do: [] });
    }

    const oven = 'Oven at 230 °C, top and bottom heat, no fan';
    if (b.tin) add('heat', 'Heat the oven', { timer: 30, tl: 'Until the oven is hot', chilled: true, do: [
      oven, b.mode === 'same' ? 'Leave the tin on the counter meanwhile' : 'Keep the tin in the fridge until it is hot'] });
    else add('heat', 'Heat the oven and pot', { timer: 45, tl: 'Until the pot is hot', chilled: true, do: [
      'Put the empty pot and lid in the oven', oven,
      b.mode === 'same' ? 'Dough in the freezer for the last 30 minutes' : 'Keep the dough in the fridge until the pot is hot'] });

    if (!b.tin) add('score', 'Turn out and cut', { vid: 1465, do: [
      two ? 'Turn one bread out onto baking paper' : 'Turn it out onto baking paper', ...(two ? [lots ? b.mode === 'same' ? 'Move the others from the freezer to the fridge' : 'The others stay in the fridge' : b.mode === 'same' ? 'Move the other from the freezer to the fridge' : 'The other stays in the fridge'] : []),
      'Cut one long line, 1 cm deep and a little off centre, blade almost flat'] });

    const brown = [...(dark ? ['Turn the oven down to 210 °C. It browns fast when it is sweet or has milk in it'] : []), dark ? 'Bake until golden brown, 15 to 25 minutes' : 'Bake until deep brown, 15 to 25 minutes', '96 to 98 °C in the middle'];
    const bake = (n, x) => {
      if (b.tin) {
        add('lid' + n, x + 'Bake it covered', { timer: 30, tl: 'In the oven', do: ['Cover the tin loosely with foil', 'Bake at 230 °C', 'Keep the foil on until the middle is 85 to 90 °C', ...(two && n === '1' ? [lots ? 'More tins? Bake as many at once as the oven has room for' : 'Two tins? Bake both breads at once'] : [])] });
        add('open' + n, x + 'Bake it uncovered', { timer: 20, tl: 'In the oven', do: ['Take the foil off', ...brown, 'Tip it out of the tin straight away'] });
        return;
      }
      add('lid' + n, x + 'Bake with the lid on', { timer: 30, tl: 'In the oven', do: [
        'With thick gloves, lift the dough into the pot by the paper',
        'Lid on straight away', 'Bake at 230 °C', 'Keep the lid on until the middle is 85 to 90 °C'] });
      add('open' + n, x + 'Bake with the lid off', { timer: 20, tl: 'In the oven', do: ['Take the lid off', ...brown] });
    };
    bake('1', two ? 'Bread 1: ' : '');
    // From three on, the rest are baked the same way in one step, or the list would be endless
    if (lots) add('others', `Bake the other ${W[N - 1]}`, { timer: 30, tl: 'In the oven', do: b.tin
      ? ['Put the next one in, covered loosely with foil', dark ? 'Turn the oven back up to 230 °C' : 'Bake at 230 °C', '30 minutes with foil, then 15 to 25 minutes without', 'Do the same until all are baked']
      : [`Heat the empty pot for 15 minutes${dark ? ', with the oven back at 230 °C' : ''}`, 'Turn out and cut the next one, straight from the fridge', '30 minutes with the lid on, then 15 to 25 minutes without', 'Do the same until all are baked', 'Two pots? Bake two at once'] });
    else if (two) {
      if (!b.tin) add('heat2', 'Bread 2: Heat the pot again', { timer: 15, tl: 'Until the pot is hot', do: [dark ? 'Put the empty pot and lid back in, and turn the oven up to 230 °C again' : 'Put the empty pot and lid back in the oven', 'Then turn out and cut the other bread, straight from the fridge', 'Two pots? Bake both breads at once'] });
      bake('2', 'Bread 2: ');
    }
    add('cool', 'Let it cool', { timer: 90, tl: 'Cooling', do: ['Put it on a rack', P.rye >= 35 ? 'With this much rye, wait until the next day' : 'Wait 1 to 2 hours before you cut it'] });
    add('result', 'How did it turn out?', { result: true, do: ['Cut it open and pick the closest match'] });
    // A loaf saved in the fridge starts at the oven: everything before that is done
    if (b.kept) L.splice(0, L.findIndex(s => s.id === 'heat'));
    // Steps added along the way sit right before the step they were added from
    const z = L.findIndex(s => s.id === 'heat'); L.forEach((s, j) => { if (j >= z) s.bake = true; });
    let n = 0;
    for (const x of b.extra || []) {
      const at = L.findIndex(s => s.id === x.at), k = x.kind === 'fold' ? ++n : 0; if (at < 0) continue;
      if (x.kind === 'fold') { L.splice(at, 0, { id: x.id + 'r', of: x.id, added: true, kind: 'foldrest', title: `Rest before extra fold ${k}`, timer: 30, tl: 'Rest', do: ['Cover it and leave it'] },
        { id: x.id, of: x.id, added: true, kind: 'fold', title: `Extra fold ${k}`, do: [
          ...sides, 'Stop if it starts to tear',
          ...(k === 2 ? [`Still like batter? Fold in ${20 * b.loaves} g flour`] : []),
          ...(k >= 3 ? ['Still not firm? Go on, and bake it in a loaf tin'] : [])] }); continue; }
      L.splice(at, 0, { id: x.id, of: x.id, added: true, kind: x.kind, ...(x.kind === 'relax' ? { title: 'Let it relax', timer: 20, tl: 'Rest', do: ['Cover it and leave it 20 minutes', 'Use a little more flour, then try again', 'Still slack? Cool it in the fridge for an hour'] }
        : { title: 'Wait for the starter', timer: 60, tl: 'Wait', do: ['Put the jar somewhere warm, around 25 °C', 'Look again in an hour', 'Nothing after three hours? Feed it and wait until it has doubled'] }) });
    }
    // What to do when its timer rings
    const UP = { rest1: 'Time to knead', knead: 'Stop kneading', rest2: 'Test the dough', rest3: 'Fold the dough', foldrest: 'Fold the dough', divide: 'Shape the breads', proof: 'See if the dough is ready', heat: b.tin ? 'The oven is hot' : 'The pot is hot', heat2: 'The pot is hot', lid: b.tin ? 'Take the foil off' : 'Take the lid off', others: b.tin ? 'Take the foil off' : 'Take the lid off', open: 'The bread is done baking', cool: 'The bread is ready to cut', bulk: 'Look at the sample', relax: 'Try shaping again', wait: 'Look at the starter' };
    for (const s of L) if (s.timer || s.foldwait || s.bulk) { const one = /^Bread \d: /.exec(s.title)?.[0] || '', id = s.id.replace(/\d$/, ''); s.up = one + (one && id === 'open' ? 'Done baking' : UP[s.kind] || UP[s.id] || UP[id]); }
    return L;
  }
  const RESULTS = [
    ['good', 'Even holes, good height', 0, 'Same again next time'],
    ['under', 'Dense, with a few huge holes', 10, '', 'It rose too little. Also check that the starter had doubled.'],
    ['over', 'Flat, with tiny holes all over', -10, '', 'It rose too long.'],
    ['hot', 'Big holes just under the crust', 0, 'Next time: 220 °C', 'The crust probably set too early. Keep the lid on for the full 30 minutes.']];
  const EARLY = ['knead', 'rest2', 'test', 'sample', 'round', 'rest3', 'fold'], REST = ['rest1', ...EARLY, 'bulk', 'divide', 'shape'];
  const SPLIT = ['proof', 'score', 'lid1', 'open1', 'heat2', 'others'];
  function options(s, b) {
    const o = [], id = s.id;
    if (EARLY.includes(id)) o.push(['soft', 'It’s soft, sticky or tearing'], ['folded', 'I already gave it an extra fold']);
    if (id === 'bulk') o.push(['slow', 'It rises too slowly'], ['over', 'It rose too far']);
    if (id === 'divide' || id === 'shape') { if (!b.tin) o.push(['relax', 'It’s tight or sticky to handle'], ['tin', 'It won’t hold its shape']); else o.push(['untin', 'It holds its shape after all']); }
    if (REST.includes(id) || (s.added && s.kind !== 'wait')) o.push(['cold', 'I have to stop for now']);
    if (id === 'proof') o.push(['mode:night', b.eve ? 'I’ll bake it later' : 'I can’t bake it today']);
    if (id === 'fridge') o.push(['mode:same', b.eve ? 'Bake it without the fridge' : 'I want to bake it today']);
    if (SPLIT.includes(id) && b.loaves > 1) o.push(['save', id === 'others' ? 'I’ll bake the others another day' : id === 'heat2' ? 'I’ll bake the other one another day' : b.loaves > 2 ? 'Save the other breads for another day' : 'Save the other bread for another day']);
    return o;
  }
  root.Recipe = { steps, options, RESULTS, span };
})(typeof module === 'object' ? module.exports : window);
