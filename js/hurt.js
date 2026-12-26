/* ============================================================
   THIS HURT — holding back an exercise that caused pain
   ------------------------------------------------------------
   One tap in the logger. Nothing goes up on that exercise until
   you've done it once without tapping it again, and when it keeps
   hurting the app offers other exercises for the same muscle.

   Kept in ih_private on this device, like cycle data: it's health
   information, and the synced Gist is readable by the household.
   ============================================================ */

const Hurt = {
  WINDOW_DAYS: 42,   // how far back "keeps hurting" looks
  KEEPS: 2,          // sessions in that window before a swap is offered

  dates(ex) {
    const all = Storage.getPrivate().hurts || [];
    if (!all.length) return [];
    const ix = Exercises.index(), id = ix.idOf(ex);
    return [...new Set(all.filter(h => ix.idOf(h) === id).map(h => h.date))].sort();
  },
  today(ex) { return Hurt.dates(ex).includes(isoDate()); },

  mark(ex) {
    const all = (Storage.getPrivate().hurts || []).filter(h => h.date >= daysAgo(180));
    Storage.savePrivate({ hurts: [...all, { exerciseDefId: ex.exerciseDefId || null, name: ex.name, equipment: ex.equipment, date: isoDate() }] });
  },
  unmark(ex) {
    const ix = Exercises.index(), id = ix.idOf(ex);
    Storage.savePrivate({ hurts: (Storage.getPrivate().hurts || []).filter(h => h.date !== isoDate() || ix.idOf(h) !== id) });
  },

  // Set while the latest session of this exercise hurt, otherwise null.
  active(ex, history) {
    const dates = Hurt.dates(ex), date = dates[dates.length - 1];
    if (!date || (history.length && history[history.length - 1].date > date)) return null;
    const times = dates.filter(d => daysBetween(d, date) <= Hurt.WINDOW_DAYS).length;
    return { date, times, keeps: times >= Hurt.KEEPS };
  },

  // The usual target, with nothing added while the exercise hurts.
  prescribe(ex, history, weekType) {
    const hurt = Hurt.active(ex, history);
    // Not the day to test a max on it either.
    const rx = Progression.nextPrescription(ex, history, hurt && weekType === 'peak' ? 'train' : weekType);
    if (!hurt || weekType === 'deload') return rx;
    // If you dropped the weight partway through, start from where you ended up.
    const last = history[history.length - 1], final = last?.sets?.filter(s => !s.advanced).pop();
    const cap = final?.weight > 0 && Progression.sameRange(last, ex) ? final.weight : Infinity;
    return Progression.prescribe(rx.hold.map(t => ({ weight: Math.min(t.weight, cap), reps: t.reps })), { label: 'Nothing added',
      note: `This hurt ${hurt.date === isoDate() ? 'today' : 'last time'}. Go lighter if you need to.` });
  },

  // Same muscle, trained another way: closest movement first, one for each
  // kind of equipment, and nothing that's on that day or hurting already.
  swaps(ex, dayList, limit = 3) {
    const ix = Exercises.index(), id = ix.idOf(ex), logs = Storage.getLogs();
    const taken = new Set([id, ...dayList.map(e => ix.idOf(e))]);
    const words = n => nameTokens(n).filter(w => !EQUIPMENT_WORDS.has(w));
    const ranked = Exercises.all()
      .filter(x => x.muscle === ex.muscle && !taken.has(x.id) && !Hurt.active(x, logsForExercise({ exerciseDefId: x.id, name: x.name }, logs)))
      .map(x => ({ x, score: wordOverlap(words(ex.name), words(x.name)).score
        + (x.type === ex.type ? 1 : 0) + (x.equipment !== ex.equipment ? 0.5 : 0) - (x.equipment === 'Barbell' ? 0.5 : 0) }))
      .sort((a, b) => b.score - a.score).map(r => r.x);
    const kinds = new Set();
    const varied = ranked.filter(x => !kinds.has(x.equipment) && kinds.add(x.equipment));
    return [...varied, ...ranked.filter(x => !varied.includes(x))].slice(0, limit);
  },

  count(hurt) { return `It has hurt in ${hurt.times} sessions in the last ${Math.round(Hurt.WINDOW_DAYS / 7)} weeks.`; },

  // The first exercise on a day that keeps hurting, for the Plan screen.
  planCardHTML(slots, logs) {
    const ex = slots.find(e => Hurt.active(e, logsForExercise(e, logs))?.keeps);
    if (!ex) return '';
    return `<section class="same-card">
      <h3>${escapeHtml(ex.name)} keeps hurting</h3>
      <p>${Hurt.count(Hurt.active(ex, logsForExercise(ex, logs)))} Another exercise for the same muscle may suit you better.</p>
      <div class="btn-pair"><button class="btn btn-primary" id="hurtSwapBtn" data-slot="${ex.id}">See swaps</button></div>
    </section>`;
  },

  noticeHTML(ex, history, canSwap, started) {
    const hurt = Hurt.active(ex, history);
    if (!hurt) return '';
    const today = hurt.date === isoDate();
    if (!today && !hurt.keeps) return '';
    return `<div class="hurt-note">
      <p>${today ? '<strong>Marked as hurting</strong>Nothing goes up next time. Stop if the pain is sharp or getting worse, and see a doctor or physio if it doesn’t settle. Only saved on this device.' : '<strong>This keeps hurting</strong>'}${hurt.keeps ? ` ${Hurt.count(hurt)}${canSwap && started ? ' You can swap it in Plan after this workout.' : ''}` : ''}</p>
      ${hurt.keeps && canSwap && !started ? '<button class="text-btn" id="wmHurtSwap">See swaps</button>' : ''}
    </div>`;
  }
};

// Offers replacements for a plan slot. onSaved gets the new slot's id.
function openHurtSwaps(slot, day, onSaved) {
  const options = Hurt.swaps(slot, Storage.getPlan().days[day] || []);
  openSheetModal(`Swap ${escapeHtml(slot.name)}`, (body, close) => {
    body.innerHTML = `
      <p class="helper-text">These train the same muscle another way. Start light, and stop if they hurt too.</p>
      ${options.map(x => `<button class="ex-item" data-id="${x.id}">${Kit.svg(x)}<span class="ex-item-main"><strong>${escapeHtml(x.name)}</strong><span>${exerciseSubtitle(x)}</span></span></button>`).join('')}
      <div class="sheet-actions"><button class="btn btn-big" id="hurtPickOther">Pick another exercise</button></div>`;
    const use = def => openExerciseSettings(def, day, { slot, replace: true, onSaved });
    $all('[data-id]', body).forEach(b => b.onclick = () => { close(); use(Exercises.get(b.dataset.id)); });
    $('#hurtPickOther', body).onclick = () => { close(); openExercisePicker(`Replace ${escapeHtml(slot.name)}`, use, day); };
  });
}
