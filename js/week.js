/* ============================================================
   WEEK — the small things around Today's workout
   ------------------------------------------------------------
   Days together, the training streak and its freeze, cardio, and
   the weekly recap: one look at last week (Monday to Sunday) that
   ends in a single thing to focus on.
   ============================================================ */

function shiftDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

function countOf(n, word) { return `${n} ${word}${n === 1 ? '' : 's'}`; }

/* ---------------- RECAP ---------------- */
const Recap = {
  // Everything about the week starting on `monday`, or null when there was
  // no training around then to look back on.
  build(monday) {
    const logs = Storage.getLogs(), next = shiftDays(monday, 7);
    const earlier = logs.filter(l => l.date < next);
    const week = earlier.filter(l => l.date >= monday);
    const cardio = Storage.getCardioLog().filter(c => c.date >= monday && c.date < next);
    const recent = earlier.some(l => l.date >= shiftDays(monday, -14));
    if (!recent && !cardio.length) return null;

    const done = new Set(week.map(l => l.date)).size;
    const first = earlier.reduce((a, l) => (l.date < a ? l.date : a), next);
    // A day rested on purpose isn't a missed one.
    const rested = Storage.getRestDays();
    const planned = Scheduler.weekAt(monday).filter(d => (d.exercises || []).length && d.date >= first && !rested[d.date]);
    // Each workout ticks off one planned session: the one it was, even if it
    // was moved to another day, or else the one planned for that date.
    const open = [...planned];
    const tick = match => { const i = open.findIndex(match); if (i >= 0) open.splice(i, 1); return i >= 0; };
    const extra = week.filter(l => !tick(d => d.templateDay === l.day));
    const unmatched = extra.filter(l => !tick(d => d.date === l.date));
    const missed = done < planned.length ? open[unmatched.length] || open[0] || null : null;

    const lifts = Recap.lifts(week, earlier, monday);
    const recap = {
      monday, done, planned: planned.length, missed, cardio,
      up: lifts.filter(l => l.status === 'up'),
      down: lifts.filter(l => l.status === 'down'),
      stuck: lifts.find(l => l.stuck) || null,
      light: week.length > 0 && week.every(l => Progression.offPlanFor(l, Storage.getCycle())),
      frozen: Consistency.streak(logs).frozenWeek === monday
    };
    recap.focus = Recap.focus(recap);
    return recap;
  },

  // Each lift's best set last week next to the session before it. Deload,
  // test and easy days are left out: they're meant to be different.
  lifts(week, logs, monday) {
    const ix = Exercises.index(), seen = new Set(), out = [];
    week.flatMap(l => l.exercises || []).forEach(ex => {
      const id = ix.idOf(ex);
      if (seen.has(id)) return;
      seen.add(id);
      const entries = Progression.fullSessions(logsForExercise(ex, logs)).filter(e => e.sets?.length);
      const before = entries.filter(e => e.date < monday).pop();
      const now = entries.filter(e => e.date >= monday);
      if (!before || !now.length) return;
      const score = e => { const t = Progression.topSetOf(e); return t.oneRm || t.reps; };
      const reps = e => e.sets.map(Progression.normalizeSetForProgression).reduce((a, s) => a + (Number(s.reps) || 0), 0);
      const best = now.reduce((a, e) => (score(e) > score(a) ? e : a));
      const top = Progression.topSetOf(best), was = Progression.topSetOf(before);
      if (!score(before)) return;
      const change = score(best) / score(before) - 1;
      const extraReps = top.weight === was.weight && best.sets.length === before.sets.length ? reps(best) - reps(before) : 0;
      const status = change > 0.001 || (change >= 0 && extraReps > 0) ? 'up' : change < -0.015 ? 'down' : 'hold';
      out.push({ ex, top, was, change, extraReps, status, stuck: status !== 'up' && !!Progression.detectPlateau(entries) });
    });
    return out.sort((a, b) => b.change - a.change);
  },

  setText(t) { return t.weight > 0 ? `${t.weight} ${Storage.getSettings().units} for ${t.reps}` : `${t.reps} reps`; },

  // One thing only. Showing up comes first, then a lift that's slipping,
  // then one that's stuck.
  focus(r) {
    if (r.done === 0) return { title: 'Get one workout in', text: 'Pick the shortest one on your plan. One is enough to get going again.' };
    if (r.missed) {
      const muscles = sentenceList([...new Set(r.missed.exercises.map(e => e.muscle))].slice(0, 3));
      return { title: `Make ${r.missed.templateDay} happen`, text: `It’s the workout you missed${muscles ? `: ${muscles.toLowerCase()}` : ''}. If the day doesn’t suit you, move it from Today.` };
    }
    const slip = r.down[r.down.length - 1];
    if (slip) return { title: `Bring ${slip.ex.name} back`, text: `It went from ${Recap.setText(slip.was)} to ${Recap.setText(slip.top)}. Match the old set before adding anything.` };
    if (r.stuck) return { title: `Get ${r.stuck.ex.name} moving`, text: 'It hasn’t moved in three sessions. Go for one more rep before more weight.' };
    if (r.light) return { title: 'Back to normal weights', text: 'Last week was a lighter one, so you should feel fresh.' };
    return { title: 'Do the same again', text: 'You did what you planned and nothing slipped. Hit this week’s targets and you’re on track.' };
  },

  lastMonday() { return shiftDays(mondayOf(isoDate()), -7); },
  isNew() { return Storage.getPrivate().recapSeen !== Recap.lastMonday(); },

  headline(r) { return r.planned && r.done <= r.planned ? `${r.done} of ${countOf(r.planned, 'workout')}` : countOf(r.done, 'workout'); },

  rowHTML() {
    const r = Recap.isNew() ? Recap.build(Recap.lastMonday()) : null;
    if (!r) return '';
    return `<button class="recap-row" id="recapRow">
      <span><strong>Last week in review</strong><span>${Recap.headline(r)}${r.up.length ? `, ${countOf(r.up.length, 'lift')} up` : ''}</span></span>${icon('next')}
    </button>`;
  },

  open() {
    const r = Recap.build(Recap.lastMonday());
    if (!r) { toast('Your first recap comes the Monday after your first workout.'); return; }
    Storage.savePrivate({ recapSeen: r.monday });
    const fmt = d => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
    const settings = Storage.getSettings();
    const minutes = r.cardio.reduce((a, c) => a + (Number(c.minutes) || 0), 0);
    openSheetModal('Last week in review', body => {
      body.innerHTML = `
        <p class="sheet-lead">${fmt(r.monday)} to ${fmt(shiftDays(r.monday, 6))}</p>
        <section class="hero recap-hero">
          <h2 class="big-word">${r.done}${r.planned && r.done <= r.planned ? ` of ${r.planned}` : ''}</h2>
          <p>${r.planned && r.done <= r.planned ? `planned workout${r.planned === 1 ? '' : 's'} done` : `workout${r.done === 1 ? '' : 's'} done`}${minutes ? `, plus ${minutes} minutes of cardio` : ''}.${r.frozen ? ' Your freeze kept the streak.' : ''}</p>
          ${Barbell.tally(r.done, `One plate for each of your ${countOf(r.done, 'workout')}`)}
        </section>
        <div class="recap-focus"><span>This week’s focus</span><h3>${escapeHtml(r.focus.title)}</h3><p>${escapeHtml(r.focus.text)}</p></div>
        ${r.up.length ? `
          <div class="section-head"><h3>Went up</h3><span>${countOf(r.up.length, 'lift')}</span></div>
          <div class="ex-list">${r.up.slice(0, 6).map(l => `
            <div class="ex-item">
              ${Kit.svg(l.ex, l.top.weight, settings)}
              <span class="ex-item-main"><strong>${escapeHtml(l.ex.name)}</strong><span>${l.change > 0.001 ? `was ${Recap.setText(l.was)}` : `same weight, ${countOf(l.extraReps, 'more rep')}`}</span></span>
              <span class="ex-item-target"><strong>${Recap.setText(l.top)}</strong></span>
            </div>`).join('')}</div>
          ${r.up.length > 6 ? `<p class="helper-text">And ${r.up.length - 6} more.</p>` : ''}`
        : r.done && !r.light ? '<p class="helper-text">No lift went up last week. That’s normal from one week to the next.</p>' : ''}`;
    });
    // Seen now, so the row on Today goes away.
    $('#recapRow')?.remove();
  }
};

/* ---------------- STREAK ---------------- */
function openStreakSheet() {
  const s = Consistency.streak(Storage.getLogs());
  openSheetModal(s.weeks ? `${s.weeks} week streak` : 'No streak yet', (body, close) => {
    body.innerHTML = `
      <p class="sheet-lead">Every week with at least one workout adds to it. ${s.trainedThisWeek ? 'This week already counts.' : s.weeks ? 'This week counts as soon as you train.' : 'Your next workout starts one.'}</p>
      <div class="freeze-line${s.freeze ? ' ready' : ''}">${icon('snow')}<div>
        <strong>${s.freeze ? 'Streak freeze ready' : 'Streak freeze used'}</strong>
        <p>${s.freeze ? 'Miss one whole week, for a holiday or a cold, and your streak stays.' : `It covered the week of ${new Date(s.frozenWeek + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}. You get it back after ${countOf(s.untilFreeze, 'more training week')}.`}</p>
      </div></div>
      <div class="sheet-actions"><button class="btn btn-big" id="openRecapBtn">See last week</button></div>`;
    $('#openRecapBtn', body).onclick = () => { close(); Recap.open(); };
  });
}

/* ---------------- DAYS TOGETHER ---------------- */
function openDaysTogetherSheet() {
  const { specialDate } = Storage.getSettings();
  openSheetModal('Days together', (body, close) => {
    body.innerHTML = `
      <label for="specialDateInput">Count from</label>
      <input type="date" id="specialDateInput" value="${specialDate || ''}">
      <p class="helper-text">Everyone who syncs with you sees the same count.</p>
      <div class="sheet-actions"><button class="btn btn-primary btn-big" id="saveSpecialDateBtn">Save date</button></div>`;
    $('#saveSpecialDateBtn', body).onclick = () => {
      const val = $('#specialDateInput', body).value;
      if (!val) { toast('Pick a date first.'); return; }
      Storage.saveSettings({ specialDate: val });
      pushImmediate();
      close();
      renderTodayTab();
    };
  });
}

/* ---------------- CARDIO ---------------- */
const CARDIO_TYPES = ['Walking', 'Running', 'Cycling', 'Swimming', 'Rowing', 'Other'];

function cardioDate(dateStr) {
  if (dateStr === isoDate()) return 'Today';
  if (dateStr === shiftDays(isoDate(), -1)) return 'Yesterday';
  return new Date(dateStr + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

function openCardioSheet() {
  let type = Storage.getCardioLog()[0]?.type;
  if (!CARDIO_TYPES.includes(type)) type = CARDIO_TYPES[0];
  openSheetModal('Log cardio', (body, close) => {
    const log = Storage.getCardioLog();
    body.innerHTML = `
      <div class="builder-chip-group" id="cardioTypeChips">${CARDIO_TYPES.map(t => `<button class="builder-chip${t === type ? ' selected' : ''}" aria-pressed="${t === type}">${t}</button>`).join('')}</div>
      <label for="cardioMinutes" class="cardio-label">Minutes</label>
      <input id="cardioMinutes" type="number" inputmode="numeric" min="1" max="1440">
      <div class="sheet-actions"><button class="btn btn-primary btn-big" id="logCardioBtn">Log cardio</button></div>
      ${log.length ? `<div class="section-head"><h3>Earlier</h3></div>
      <div class="ex-list">${log.slice(0, 20).map(c => `<div class="ex-item"><span class="ex-item-main"><strong>${escapeHtml(c.type)}</strong><span>${cardioDate(c.date)}</span></span><span class="ex-item-target"><strong>${Number(c.minutes) || 0} min</strong></span></div>`).join('')}</div>` : ''}`;
    $all('#cardioTypeChips .builder-chip', body).forEach(chip => chip.onclick = () => {
      type = chip.textContent;
      $all('#cardioTypeChips .builder-chip', body).forEach(c => { c.classList.toggle('selected', c === chip); c.setAttribute('aria-pressed', c === chip); });
    });
    $('#logCardioBtn', body).onclick = () => {
      const minutes = Math.round(Number($('#cardioMinutes', body).value));
      if (!(minutes >= 1 && minutes <= 1440)) { toast('Enter how many minutes it took.'); return; }
      Storage.addCardioSession(type, minutes);
      pushImmediate();
      close();
      toast('Cardio logged.');
      renderTodayTab();
    };
  });
}

/* ---------------- WHERE THEY SIT ON TODAY ---------------- */
function todayTopHTML(logs) {
  const { specialDate } = Storage.getSettings();
  const streak = Consistency.streak(logs);
  const days = specialDate ? Math.round((new Date(isoDate() + 'T00:00:00') - new Date(specialDate + 'T00:00:00')) / 86400000) : null;
  return `
    ${weekStripHTML(logs)}
    <div class="today-facts">
      <button id="daysTogetherBtn">${days === null ? 'Count your days together' : `<strong>${Math.abs(days).toLocaleString()}</strong> day${Math.abs(days) === 1 ? '' : 's'} ${days >= 0 ? 'together' : 'to go'}`}</button>
      <button id="streakBtn" class="${streak.freeze ? 'ready' : ''}">${streak.weeks ? `<strong>${streak.weeks}</strong> week streak` : 'No streak yet'}${streak.weeks ? `<span title="${streak.freeze ? 'Streak freeze ready' : 'Streak freeze used'}">${icon('snow')}</span>` : ''}</button>
    </div>
    ${Recap.rowHTML()}`;
}

// Everything around the workout, as quiet rows. `extra` is the row that
// belongs to the state Today is in, such as changing today's plan.
function todayRowsHTML(...extra) {
  const cardio = Storage.getCardioLog().filter(c => c.date === isoDate()).reduce((a, c) => a + (Number(c.minutes) || 0), 0);
  return rowsHTML([
    ...extra,
    typeof renderRoutinesPage === 'function' && ['openRoutines', PAGES.routines.title, routinesRowText()],
    ['openCardioBtn', 'Cardio', cardio ? `${cardio} min today` : ''],
    typeof renderRewardsPage === 'function' && ['openRewards', PAGES.rewards.title, rewardsRowText()]
  ]);
}

function wireTodayExtras(panel) {
  $('#daysTogetherBtn', panel).onclick = openDaysTogetherSheet;
  $('#streakBtn', panel).onclick = openStreakSheet;
  $('#openCardioBtn', panel).onclick = openCardioSheet;
  const routines = $('#openRoutines', panel), rewards = $('#openRewards', panel);
  if (routines) routines.onclick = () => switchTab('routines');
  if (rewards) rewards.onclick = () => switchTab('rewards');
  const recap = $('#recapRow', panel);
  if (recap) recap.onclick = () => Recap.open();
}

/* ---------------- OLD POSTS (from the Together tab) ---------------- */
// The tab is gone but nothing in it was deleted. This is the way back in,
// from Settings, Backup.
function openOldPosts() {
  openSheetModal('Old posts and photos', body => {
    const when = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    const items = [...Storage.getPosts(), ...Storage.getKeepsakes()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    body.innerHTML = items.map(p => `
      <div class="old-post"><p><strong>${escapeHtml(p.authorProfile || 'Someone')}</strong> ${escapeHtml(p.text || '')}</p>
      <span>${when(p.createdAt)}</span></div>`).join('');
    $all('.old-post', body).forEach((row, i) => {
      const src = items[i].photoDataUrl;
      if (!/^data:image\//.test(src || '')) return;
      const img = document.createElement('img');
      img.src = src; img.alt = 'Photo from this post'; img.loading = 'lazy';
      row.appendChild(img);
    });
  });
}
