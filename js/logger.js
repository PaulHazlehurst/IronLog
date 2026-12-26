/* ============================================================
   TODAY + LOGGER
   ------------------------------------------------------------
   Today is the overview: what's on, what's done, one button.
   The logger is the only place sets are entered: one exercise
   per screen, one active set at a time. Both read and write the
   same draft (todaySetsCache), so leaving mid-workout and coming
   back never loses a set.
   ============================================================ */

// Keyed by exercise id. Reset whenever the profile or calendar date changes.
let todaySetsCache = {};
let todaySetsCacheDate = null;
let todaySetsCacheProfile = null;
let logAnotherToday = false;

function loadTodayCache() {
  const today = isoDate();
  const { name } = Profiles.getActive();
  if (todaySetsCacheDate === today && todaySetsCacheProfile === name) return;
  todaySetsCache = Storage.getTodayDraft(name, today) || {};
  todaySetsCacheDate = today;
  todaySetsCacheProfile = name;
  logAnotherToday = false;
}

function captureExerciseSetsToCache(exId, setsWrap) {
  const rows = $all('.set-row', setsWrap);
  todaySetsCache[exId] = rows.map(row => {
    const done = row.classList.contains('done');
    if (row.classList.contains('set-row-advanced')) {
      return {
        done,
        advancedType: row.dataset.advancedType,
        stages: $all('.adv-stage-row', row).map(sr => ({
          weight: sr.querySelector('.adv-stage-weight').value,
          reps: sr.querySelector('.adv-stage-reps').value
        }))
      };
    }
    return {
      done,
      weightVal: row.querySelector('.set-weight').value,
      repsVal: row.querySelector('.set-reps').value,
      rpeVal: row.querySelector('.set-rpe').value,
      weightPh: row.querySelector('.set-weight').placeholder,
      repsPh: row.querySelector('.set-reps').placeholder,
      rpePh: row.querySelector('.set-rpe').placeholder
    };
  });
  Storage.saveTodayDraft(todaySetsCacheProfile, todaySetsCacheDate, todaySetsCache);
}

// The draft rows an exercise starts with before anything is typed.
function plannedRows(ex, rx) {
  const style = ex.defaultSetStyle;
  const hasAdvanced = style && style !== 'standard';
  const standardCount = hasAdvanced ? Math.max(0, rx.sets - 1) : rx.sets;
  const rows = rx.targets.slice(0, standardCount).map(t => ({
    done: false, weightVal: '', repsVal: '', rpeVal: '',
    weightPh: String(t.weight), repsPh: String(t.reps), rpePh: '8'
  }));
  if (hasAdvanced) rows.push({ done: false, advancedType: style, stages: [{ weight: '', reps: '' }, { weight: '', reps: '' }] });
  return rows;
}

function draftRowsFor(ex, rx) {
  const cached = todaySetsCache[ex.id];
  return cached && cached.length ? cached : plannedRows(ex, rx);
}

// Draft row -> the shape that gets stored in the log. A blank field means
// "as suggested", so it falls back to its placeholder; a typed 0 stays 0.
function draftRowToSet(r) {
  if (r.advancedType) {
    return {
      advanced: r.advancedType,
      stages: r.stages.map(s => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0 })).filter(s => s.weight > 0 || s.reps > 0)
    };
  }
  const read = (val, ph) => (String(val).trim() !== '' ? Number(val) || 0 : Number(ph) || 0);
  return { weight: read(r.weightVal, r.weightPh), reps: read(r.repsVal, r.repsPh), rpe: read(r.rpeVal, r.rpePh) || 8 };
}

/* ---------------- TODAY ---------------- */
// One exercise with its history, today's target and what's been typed so far.
function todayItem(ex, logs, weekType) {
  const history = logsForExercise(ex, logs);
  const rx = CheckIn.adjust(ex, history, weekType);
  const rows = draftRowsFor(ex, rx);
  return { ex, history, rx, rows, done: rows.filter(r => r.done).length };
}

function todayContext() {
  loadTodayCache();
  const today = isoDate();
  const { templateDay, exercises, isVacation } = Scheduler.effectiveDayFor(today);
  const cycle = Storage.getCycle();
  const weekType = Progression.weekType(cycle, Progression.weekNumberFor(cycle, today));
  const logs = Storage.getLogs();
  const items = (exercises || []).map(ex => todayItem(ex, logs, weekType));
  const lightened = CheckIn.level() ? 'easy' : weekType === 'deload' ? 'deload' : weekType === 'peak' ? 'test' : null;
  return { today, templateDay, isVacation, weekType, offPlan: lightened, logs, items, settings: Storage.getSettings() };
}

function setVolume(s) {
  if (s.advanced) return (s.stages || []).reduce((a, st) => a + st.weight * st.reps, 0);
  return (Number(s.weight) || 0) * (Number(s.reps) || 0);
}

function weekStripHTML(logs) {
  const today = isoDate();
  const logged = new Set(logs.map(l => l.date));
  return `<div class="week-strip">${Scheduler.weekAt(today).map(d => {
    const planned = (d.exercises || []).length > 0;
    const status = logged.has(d.date) ? 'trained' : planned ? 'planned' : 'rest';
    const day = new Date(d.date + 'T00:00:00');
    return `<div class="week-day ${status}${d.date === today ? ' is-today' : ''}" title="${weekdayName(d.date)}: ${status}">
      <span>${day.toLocaleDateString(undefined, { weekday: 'narrow' })}</span><i></i></div>`;
  }).join('')}</div>`;
}

function renderTodayTab() {
  const ctx = todayContext();
  const panel = $('#panel-today');
  const loggedToday = ctx.logs.filter(l => l.date === ctx.today);
  if (loggedToday.length && !logAnotherToday) { renderTodayComplete(panel, ctx, loggedToday); return; }

  const wasReshuffled = !!Storage.getWeekOverrides()[mondayOf(ctx.today)];
  if (ctx.items.length === 0) {
    panel.innerHTML = `
      ${weekStripHTML(ctx.logs)}
      <div class="rest-day hero">
        <h2>Rest day</h2>
        <p>Nothing is planned for today.</p>
        ${Barbell.svg([], ctx.settings.units)}
        <button class="btn" id="goPlanBtn">Open plan</button>
      </div>
      <button class="link-row" id="todayOptionsBtn"><span>Trained anyway?</span></button>`;
    $('#goPlanBtn').onclick = () => { state.planDay = weekdayName(ctx.today); switchTab('plan'); };
    $('#todayOptionsBtn').onclick = () => openTodayOptions(ctx, wasReshuffled);
    return;
  }

  const totalSets = ctx.items.reduce((a, i) => a + i.rows.length, 0);
  const doneSets = ctx.items.reduce((a, i) => a + i.done, 0);
  const allDone = doneSets === totalSets;
  const nextIdx = Supersets.turn(ctx.items, Math.max(0, ctx.items.findIndex(i => i.done < i.rows.length)));
  const slots = ctx.items.map(i => i.ex), nextMate = Supersets.partner(ctx.items[nextIdx].ex, slots);
  const next = ctx.items[nextIdx];
  // One weight for every set fits in the headline; otherwise it's spelled out below.
  const oneLoad = next.rx.targets.every(t => t.weight === next.rx.weight);
  const minutes = Math.round((ctx.items.reduce((a, i) =>
    a + (i.rows.length - i.done) * (Progression.suggestedRestSeconds(i.ex.repLow, i.ex.type) + 40), 0) - Supersets.secondsSaved(ctx.items)) / 300) * 5;

  panel.innerHTML = `
    ${weekStripHTML(ctx.logs)}
    ${CheckIn.rowHTML()}
    <section class="up-next hero">
      <div class="up-next-head">
        <h2>${escapeHtml(next.ex.name)}</h2>
        <p>${allDone ? 'Every set is logged' : `${doneSets ? 'Up next' : 'First up'}, ${next.rows.length} set${next.rows.length === 1 ? '' : 's'}${nextMate ? `, superset with ${escapeHtml(nextMate.name)}` : ''}`}</p>
      </div>
      <div class="big-weight">${next.rx.weight > 0 ? `${next.rx.weight}<small>${next.ex.unit}${oneLoad ? ` × ${next.rx.targets.map(t => t.reps).join(', ')}` : ''}</small>` : `${next.rx.reps}<small>${countedIn(next.ex)}${next.rx.targets.length > 1 ? `, then ${next.rx.targets.slice(1).map(t => t.reps).join(', ')}` : ''}</small>`}</div>
      ${barbellBlockHTML(next.ex, next.rx.weight, ctx.settings)}
      ${allDone ? '' : overloadHTML(next, ctx.weekType, !oneLoad)}
      <button class="btn btn-primary btn-big" id="startWorkoutBtn">${allDone ? 'Finish workout' : doneSets ? 'Continue workout' : 'Start workout'}</button>
    </section>
    <div class="section-head"><h3>${ctx.isVacation ? 'No-equipment session' : ctx.templateDay === weekdayName(ctx.today) ? 'Today’s exercises' : `${ctx.templateDay}’s exercises`}</h3><span>${doneSets ? `${doneSets} of ${totalSets} sets` : `about ${minutes} min`}</span></div>
    <div class="ex-list">
      ${ctx.items.map((i, idx) => `
        <button class="ex-item${i.done === i.rows.length ? ' complete' : ''}${Supersets.rowClass(i.ex, slots)}" data-idx="${idx}">
          ${Kit.svg(i.ex, i.rx.weight, ctx.settings)}
          <span class="ex-item-main"><strong>${escapeHtml(i.ex.name)}</strong><span>${escapeHtml(i.ex.muscle)}${Supersets.partner(i.ex, slots) ? ', superset' : ''}</span></span>
          <span class="ex-item-target"><strong>${i.rx.weight > 0 ? `${i.rx.weight} ${i.ex.unit}` : 'Bodyweight'}</strong><span>${i.done ? `${i.done} of ${i.rows.length} sets` : repsLine(i.rx.targets)}</span></span>
        </button>`).join('')}
    </div>
    <button class="link-row" id="todayOptionsBtn"><span>Change today’s plan</span></button>
  `;
  CheckIn.wire(panel);
  $('#startWorkoutBtn').onclick = () => { enterWorkoutMode(ctx, nextIdx); if (allDone) openFinishSheet(); };
  $all('.ex-item', panel).forEach(b => b.onclick = () => enterWorkoutMode(ctx, Number(b.dataset.idx)));
  $('#todayOptionsBtn').onclick = () => openTodayOptions(ctx, wasReshuffled);
}

function renderTodayComplete(panel, ctx, loggedToday) {
  const { name: activeName } = Profiles.getActive();
  const entries = loggedToday.flatMap(l => l.exercises || []);
  const sets = entries.flatMap(e => e.sets || []);
  const volume = Math.round(sets.reduce((a, s) => a + setVolume(s), 0));
  const earlier = ctx.logs.filter(l => l.date < ctx.today).flatMap(l => l.exercises || []);
  const identity = Exercises.index().idOf;
  const isBest = e => {
    const prior = Math.max(0, ...earlier.filter(p => identity(p) === identity(e)).map(p => Progression.topSetOf(p).oneRm));
    return prior > 0 && Progression.topSetOf(e).oneRm > prior;
  };
  const units = ctx.settings.units;
  const hasHousehold = Profiles.list().length > 1;
  const NUDGES = ['Your turn! 💪', 'Beat my numbers today 😏', "Let's go, keep the streak alive! 🔥"];

  panel.innerHTML = `
    ${weekStripHTML(ctx.logs)}
    <section class="done-hero hero">
      <h2>Workout done</h2>
      <div class="big-weight">${volume > 0 ? `${volume.toLocaleString()}<small>${units} lifted</small>` : `${sets.length}<small>sets done</small>`}</div>
      <p>${sets.length} sets across ${entries.length} exercise${entries.length === 1 ? '' : 's'}.</p>
      ${Barbell.tally(entries.length, `One plate for each of your ${entries.length} exercises`)}
    </section>
    <div class="ex-list">
      ${entries.map(e => {
        const top = Progression.topSetOf(e);
        return `<div class="ex-item">
          ${Kit.svg(e, top.weight, ctx.settings)}
          <span class="ex-item-main"><strong>${escapeHtml(e.name)}</strong><span>${isBest(e) ? '<b class="pb">New best</b>' : escapeHtml(e.muscle || '')}</span></span>
          <span class="ex-item-target"><strong>${top.weight > 0 ? `${top.weight} ${units}` : `${top.reps} reps`}</strong><span>${top.weight > 0 ? `top set, ${top.reps} reps` : `${e.sets.length} sets`}</span></span>
        </div>`;
      }).join('')}
    </div>
    ${hasHousehold ? `<div class="section-head"><h3>Send a nudge</h3></div>
    <div class="builder-chip-group">${NUDGES.map(m => `<button class="builder-chip nudge-btn">${m}</button>`).join('')}</div>` : ''}
    <button class="link-row" id="logAnotherBtn"><span>Log another session today</span></button>
  `;
  $all('.nudge-btn', panel).forEach(btn => {
    btn.onclick = () => {
      Storage.addPost({ type: 'comment', authorProfile: activeName, authorColor: ctx.settings.tagColor, text: btn.textContent });
      pushImmediate();
      toast('Sent!');
    };
  });
  $('#logAnotherBtn').onclick = () => { logAnotherToday = true; renderTodayTab(); };
}

function openTodayOptions(ctx, wasReshuffled) {
  const options = [];
  if (ctx.isVacation) {
    options.push(['Go back to the normal plan', 'Drops the no-equipment version', () => {
      Storage.clearVacationOverride(ctx.today); pushImmediate(); renderTodayTab();
    }]);
  } else if (ctx.items.length) {
    options.push(['Move it to later this week', 'The rest of the week shifts to fit', () => {
      const ok = Scheduler.markMissed(ctx.today);
      toast(ok ? 'Moved. The rest of the week shifted to fit.' : 'There’s no day left this week to move it to.');
      renderTodayTab();
    }]);
    options.push(['Train without equipment', 'Swaps in bodyweight exercises for today only', () => {
      const subs = Storage.buildVacationSubstitutes(ctx.items.map(i => i.ex), ctx.settings.units);
      if (subs.length === 0) { toast('No bodyweight substitutes for today’s muscle groups.'); return; }
      Storage.setVacationOverride(ctx.today, subs);
      pushImmediate();
      renderTodayTab();
    }]);
  }
  if (ctx.items.length && !Cycle.isOn()) {
    options.push(CheckIn.level()
      ? ['Go back to normal targets', 'Drops today’s lighter version', () => { CheckIn.set(0); renderTodayTab(); }]
      : ['Go lighter today', 'Tired, sore or run down? Less weight and fewer sets, just for today', () => { CheckIn.set(2); renderTodayTab(); }]);
  }
  options.push(['Log something else', 'Describe a class, a run or a different session', () => openAdHocWorkoutModal(ctx.settings)]);
  if (wasReshuffled) options.push(['Undo this week’s changes', 'Puts every session back on its usual day', () => { Scheduler.resetWeek(ctx.today); renderTodayTab(); }]);
  openActionSheet('Change today’s plan', options);
}

// A bottom sheet that is just a list of choices: [title, detail, action].
function openActionSheet(title, options) {
  openSheetModal(title, (body, close) => {
    options.forEach(([label, detail, action, tone]) => {
      const b = document.createElement('button');
      b.className = 'sheet-option' + (tone ? ` ${tone}` : '');
      b.innerHTML = `<strong>${label}</strong>${detail ? `<span>${detail}</span>` : ''}`;
      b.onclick = () => { close(); action(); };
      body.appendChild(b);
    });
  });
}

/* ---------------- SAVING ---------------- */
// Returns the name of the first exercise that has no sets, or a set with
// missing numbers. Weight may be 0 only where the plan itself has none.
function findIncompleteExercise(exercises, getSetsForExercise) {
  for (const ex of exercises) {
    const sets = getSetsForExercise(ex.id) || [];
    if (sets.length === 0) return ex.name;
    const bodyweight = Progression.isBodyweight(ex);
    const invalid = sets.some(s => {
      if (s.advanced) return !s.stages || s.stages.length < 2 || s.stages.some(st => !st.weight || !st.reps);
      return (!s.weight && !bodyweight) || !s.reps;
    });
    if (invalid) return ex.name;
  }
  return null;
}

function finalizeSession(templateDay, exercises, logs, getSetsForExercise, chirp, offPlan = null) {
  const entry = { date: isoDate(), day: templateDay, offPlan, exercises: [] };
  let prCount = 0;
  exercises.forEach(ex => {
    const sets = getSetsForExercise(ex.id) || [];
    const priorBest = bestOneRmEver(ex, logs).oneRm;
    const newTop = Progression.topSetOf({ sets });
    if (newTop.oneRm > priorBest && priorBest > 0) prCount++;
    entry.exercises.push({
      exerciseId: ex.id, exerciseDefId: ex.exerciseDefId || null, name: ex.name, muscle: ex.muscle, sets,
      target: { sets: Number(ex.sets), repLow: Number(ex.repLow), repHigh: Number(ex.repHigh) }
    });
  });
  Storage.addLog(entry);
  const { name: activeName } = Profiles.getActive();
  const settings = Storage.getSettings();

  const prLine = prCount > 0 ? ` (${prCount} new PR${prCount > 1 ? 's' : ''} 🎉)` : '';
  const chirpLine = chirp && chirp.trim() ? ` — "${chirp.trim()}"` : '';
  Storage.addPost({
    type: 'workout_complete',
    authorProfile: activeName,
    authorColor: settings.tagColor,
    text: `completed ${templateDay}'s workout${prLine}${chirpLine}`
  });
  toast(prCount > 0
    ? `Session saved. <span class="pr-toast-badge">${prCount} New PR${prCount > 1 ? 's' : ''}!</span>`
    : `Session saved. Your next targets will update from this.`);
  if (prCount > 0) { fireConfetti(); playChime('pr'); }
  pushImmediate();
  return { prCount };
}

/* ---------------- LOGGER ---------------- */
let workoutMode = { idx: 0, ctx: null, rest: null, lastLoad: {}, showBar: {} };
let wakeLockSentinel = null;

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) wakeLockSentinel = await navigator.wakeLock.request('screen');
  } catch (e) { console.error('Wake lock request failed', e); }
}
function releaseWakeLock() {
  if (wakeLockSentinel) { wakeLockSentinel.release().catch(() => {}); wakeLockSentinel = null; }
}

function enterWorkoutMode(ctx, idx) {
  workoutMode = { idx, ctx, rest: null, lastLoad: {}, showBar: {}, beforeHurt: {} };
  const overlay = document.createElement('div');
  overlay.id = 'workoutModeOverlay';
  overlay.className = 'logger';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Log workout');
  document.body.appendChild(overlay);
  document.body.classList.add('logger-open');
  requestWakeLock();
  renderLogger();
}

function exitWorkoutMode() {
  releaseWakeLock();
  stopRest();
  $('#workoutModeOverlay')?.remove();
  document.body.classList.remove('logger-open');
  renderTodayTab();
}

function barbellBlockHTML(ex, weight, settings, previous) {
  if (!Barbell.isBarbellLift(ex) && !workoutMode.showBar[ex.id]) return '';
  const load = calcPlates(weight, settings);
  if (load.error) return `<p class="bar-caption">${load.error}</p>`;
  const short = load.leftover > 0.001 ? `, ${+(load.leftover * 2).toFixed(2)} ${settings.units} short with your plates` : '';
  return `${Barbell.svg(load.perSide, settings.units, previous)}
    <p class="bar-caption">${load.perSide.length ? `${Barbell.describe(load.perSide)} each side` : 'Empty bar'}${short}</p>`;
}

// Planks and other holds are logged as seconds in the reps field.
function countedIn(ex) { return /\bseconds\b/i.test(ex.name) ? 'seconds' : 'reps'; }

// "10, 10, 9" or, when every set is the same, "3 × 10".
function repsLine(targets) {
  return targets.every(t => t.reps === targets[0].reps) ? `${targets.length} × ${targets[0].reps}` : targets.map(t => t.reps).join(', ');
}

// "yesterday", "Monday" within the last week, otherwise the date.
function relativeDay(date) {
  const days = daysBetween(date, isoDate());
  return days === 0 ? 'earlier today' : days === 1 ? 'yesterday' : days < 7 ? weekdayName(date) : shortDate(date);
}

// The one instruction for an exercise: what you did, what to do now, and
// what that earns you.
function overloadHTML({ ex, rx, history }, weekType, showToday = true) {
  const last = history[history.length - 1];
  const label = rx.label || (last && weekType === 'deload' ? 'Deload week' : last && weekType === 'peak' && rx.weight > 0 ? 'Test week' : '');
  const lastNote = last?.offPlan ? `, ${{ deload: 'deload', test: 'test week', easy: 'easy day' }[last.offPlan] || last.offPlan}` : '';
  return `<div class="overload">
    ${last ? `<div><span>Last time, ${relativeDay(last.date)}${lastNote}</span><strong>${escapeHtml(summarizeSets(last.sets, ex.unit, countedIn(ex)))}</strong></div>` : ''}
    ${showToday ? `<div class="now"><span>Today</span><strong>${escapeHtml(summarizeSets(rx.targets, ex.unit, countedIn(ex)))}</strong></div>` : ''}
    <p>${label ? `<b>${label}.</b> ` : ''}${escapeHtml(rx.note)}</p>
  </div>`;
}

function currentItem() { return workoutMode.ctx.items[workoutMode.idx]; }

function refreshItem(item) {
  item.rows = draftRowsFor(item.ex, item.rx);
  item.done = item.rows.filter(r => r.done).length;
}

function renderLogger() {
  const overlay = $('#workoutModeOverlay');
  if (!overlay) return;
  const { items, settings, weekType } = workoutMode.ctx;
  const { ex, rx, history } = currentItem();
  const plateau = !Hurt.active(ex, history) && Progression.detectPlateau(history);
  const started = currentItem().done > 0;
  const ramp = ex.type === 'compound' ? Progression.warmupRamp(ex, rx.weight) : [];

  overlay.innerHTML = `
    <header class="logger-top">
      <button class="icon-btn" id="wmExitBtn" aria-label="Back to today">${icon('close')}</button>
      <div class="logger-steps" id="wmSteps">${items.map((it, i) => `<button data-idx="${i}" aria-label="${escapeHtml(it.ex.name)}"><i></i></button>`).join('')}</div>
      <button class="icon-btn" id="wmMoreBtn" aria-label="More options">${icon('more')}</button>
    </header>
    ${Supersets.stripHTML(items, workoutMode.idx)}
    <div class="logger-body">
      <h2>${escapeHtml(ex.name)}</h2>
      ${overloadHTML({ ex, rx, history }, weekType)}
      <div id="wmBar"></div>
      <div class="sets-log" id="wmSetsLog"></div>
      <div class="logger-actions">
        <button class="text-btn" id="wmAddSetBtn">Add a set</button>
        <button class="text-btn" id="wmHurtBtn">${Hurt.today(ex) ? 'Undo “This hurt”' : 'This hurt'}</button>
      </div>
      ${Hurt.noticeHTML(ex, history, !workoutMode.ctx.isVacation, started)}
      <div class="logger-notes">
        ${ramp.length ? `<p><strong>Warm up</strong> ${ramp.map(r => `${r.weight} × ${r.reps}`).join(', ')}</p>` : ''}
        ${plateau ? `<p class="warn"><strong>Plateau</strong> ${plateau} <button class="text-btn" id="wmSwapBtn">Suggest a swap</button></p>` : ''}
        <div id="wmCue"></div>
      </div>
    </div>
    <footer class="logger-foot">
      <div id="wmRestSlot"></div>
      <button class="btn btn-primary btn-big" id="wmMainBtn"></button>
    </footer>
  `;

  const wrap = $('#wmSetsLog');
  wrap.dataset.step = Loads.step(ex);
  wrap.dataset.counted = countedIn(ex) === 'seconds' ? 'Seconds' : 'Reps';
  draftRowsFor(ex, rx).forEach(r => addDraftRow(wrap, r, ex.unit));
  activateRow(wrap, wrap.querySelector('.set-row:not(.done)'));

  const changed = () => {
    captureExerciseSetsToCache(ex.id, wrap);
    refreshItem(currentItem());
    updateLoggerChrome();
  };
  workoutMode.changed = changed;
  wrap.addEventListener('input', changed);
  // Nothing is saved until something changes, so an exercise you only
  // looked at still follows today's target.
  updateLoggerChrome();

  $('#wmExitBtn').onclick = exitWorkoutMode;
  $all('#wmSteps button').forEach(b => b.onclick = () => goToExercise(Number(b.dataset.idx)));
  $('#wmAddSetBtn').onclick = () => {
    const rows = $all('.set-row:not(.set-row-advanced)', wrap);
    const prev = rows[rows.length - 1];
    addDraftRow(wrap, {
      weightVal: '', repsVal: '', rpeVal: '', rpePh: '8',
      weightPh: prev ? String(readNumberInput(prev.querySelector('.set-weight'))) : String(rx.weight),
      repsPh: String(rx.reps)
    }, ex.unit);
    if (!wrap.querySelector('.set-row.active')) activateRow(wrap, wrap.lastElementChild);
    changed();
  };
  $('#wmMoreBtn').onclick = openLoggerOptions;
  $all('[data-pair]', overlay).forEach(b => b.onclick = () => goToExercise(Number(b.dataset.pair)));
  $('#wmHurtBtn').onclick = toggleHurt;
  const hurtSwap = $('#wmHurtSwap');
  if (hurtSwap) hurtSwap.onclick = () => openHurtSwaps(ex, workoutMode.ctx.templateDay, refreshLoggerPlan);
  const swapBtn = $('#wmSwapBtn');
  if (swapBtn) swapBtn.onclick = () => showCoachNote(() => AI.suggestExercise(ex.muscle, '', ex.name));
  $('#wmMainBtn').onclick = onLoggerMainButton;
  renderRest();
}

// "185 lb × 8, 8, 7" when the weight never changed, otherwise every set in full.
function summarizeSets(sets, unit, counted = 'reps') {
  const plain = (sets || []).every(s => !s.advanced && s.weight === sets[0].weight);
  if (plain && sets?.length) return `${sets[0].weight > 0 ? `${sets[0].weight} ${unit} × ` : ''}${sets.map(s => s.reps).join(', ')}${sets[0].weight > 0 ? '' : ` ${counted}`}`;
  return (sets || []).map(s => formatSetForDisplay(s, unit)).join(', ');
}

function goToExercise(idx) {
  workoutMode.idx = idx;
  renderLogger();
}

// Picks up a change to today's plan made from inside the logger. Anything
// already logged stays, even if its exercise is no longer in the plan.
function refreshLoggerPlan(showId) {
  const { ctx } = workoutMode;
  const slots = Storage.getPlan().days[ctx.templateDay] || [];
  const known = new Map(ctx.items.map(i => [i.ex.id, i]));
  const items = slots.map(ex => (known.has(ex.id) ? Object.assign(known.get(ex.id), { ex }) : todayItem(ex, ctx.logs, ctx.weekType)));
  ctx.items = [...items, ...ctx.items.filter(i => i.done && !items.includes(i))];
  goToExercise(Math.max(0, ctx.items.findIndex(i => i.ex.id === showId)));
}

// Marks the exercise as hurting, or takes it back. Sets still to come drop
// to last time's numbers, except where you've typed your own.
function toggleHurt() {
  const item = currentItem(), { ex } = item, saved = workoutMode.beforeHurt;
  const undo = Hurt.today(ex);
  if (undo) Hurt.unmark(ex); else Hurt.mark(ex);
  item.rx = CheckIn.adjust(ex, item.history, workoutMode.ctx.weekType);

  const rows = todaySetsCache[ex.id];
  if (rows?.length) {
    const open = r => !r.done && !r.advancedType;
    if (undo) {
      (saved[ex.id] || []).forEach((old, i) => { if (rows[i] && open(rows[i]) && open(old)) Object.assign(rows[i], { weightPh: old.weightPh, repsPh: old.repsPh }); });
    } else {
      saved[ex.id] = rows.map(r => ({ ...r }));
      rows.forEach((r, i) => {
        const t = item.rx.targets[Math.min(i, item.rx.targets.length - 1)];
        if (!open(r) || r.weightVal !== '' || t.weight > Number(r.weightPh)) return;
        if (t.weight < Number(r.weightPh) || t.reps < Number(r.repsPh)) Object.assign(r, { weightPh: String(t.weight), repsPh: String(t.reps) });
      });
    }
    Storage.saveTodayDraft(todaySetsCacheProfile, todaySetsCacheDate, todaySetsCache);
  }
  if (undo) delete saved[ex.id];
  refreshItem(item);
  renderLogger();
  $('.hurt-note')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function updateLoggerChrome() {
  const { items, settings } = workoutMode.ctx;
  const { ex } = currentItem();
  const wrap = $('#wmSetsLog');
  $all('#wmSteps button').forEach((b, i) => {
    b.classList.toggle('current', i === workoutMode.idx);
    b.firstElementChild.style.setProperty('--fill', `${items[i].rows.length ? (items[i].done / items[i].rows.length) * 100 : 0}%`);
  });

  $all('[data-pair]').forEach(b => { const it = items[b.dataset.pair]; b.lastElementChild.textContent = `${it.done} of ${it.rows.length}`; });

  const row = wrap.querySelector('.set-row.active') || wrap.querySelector('.set-row:not(.set-row-advanced)');
  const weightInput = row?.querySelector('.set-weight, .adv-stage-weight');
  const weight = weightInput ? readNumberInput(weightInput) : 0;
  const load = calcPlates(weight, settings);
  const key = JSON.stringify([weight, load.perSide || load.error]);
  if (workoutMode.lastLoad.key !== key || workoutMode.lastLoad.ex !== ex.id || !$('#wmBar').innerHTML) {
    const previous = workoutMode.lastLoad.ex === ex.id ? workoutMode.lastLoad.perSide : [];
    $('#wmBar').innerHTML = weight > 0 ? barbellBlockHTML(ex, weight, settings, previous || []) : '';
    workoutMode.lastLoad = { key, ex: ex.id, perSide: load.perSide || [] };
  }

  const active = wrap.querySelector('.set-row.active');
  const main = $('#wmMainBtn');
  if (active) {
    main.textContent = `${active.classList.contains('done') ? 'Update' : 'Log'} set ${$all('.set-row', wrap).indexOf(active) + 1}`;
  } else {
    const nextIdx = nextUnfinishedIdx();
    main.textContent = nextIdx === -1 ? 'Finish workout' : `Next: ${items[nextIdx].ex.name}`;
  }
}

// The next exercise with sets left: the other half of a superset, then
// looking forward, then wrapping.
function nextUnfinishedIdx() {
  const { items } = workoutMode.ctx;
  const mate = Supersets.partnerIdx(items, workoutMode.idx);
  if (mate !== -1 && items[mate].done < items[mate].rows.length) return mate;
  for (let step = 1; step < items.length; step++) {
    const i = (workoutMode.idx + step) % items.length;
    if (items[i].done < items[i].rows.length) return i;
  }
  return -1;
}

function onLoggerMainButton() {
  const wrap = $('#wmSetsLog');
  const row = wrap.querySelector('.set-row.active');
  if (!row) {
    const nextIdx = nextUnfinishedIdx();
    if (nextIdx === -1) openFinishSheet(); else goToExercise(nextIdx);
    return;
  }
  const { ex } = currentItem();
  const wasDone = row.classList.contains('done');
  const set = readSetRow(row);
  if (findIncompleteExercise([ex], () => [set])) {
    toast(set.advanced ? 'Fill in weight and reps for at least two stages.' : 'Enter a weight and reps first.');
    return;
  }
  if (!set.advanced) {
    const planned = row.querySelector('.set-weight').placeholder;
    // Pin the numbers so a logged set can't drift if the suggestion changes.
    row.querySelector('.set-weight').value = set.weight;
    row.querySelector('.set-reps').value = set.reps;
    row.querySelector('.set-rpe').value = set.rpe;
    // Carry the weight you actually used into the sets still to come, where
    // they were meant to be the same weight.
    $all('.set-row:not(.done):not(.set-row-advanced) .set-weight', wrap).forEach(i => { if (i.value === '' && i.placeholder === planned) i.placeholder = set.weight; });
  }
  row.classList.add('done');
  syncRowSummary(row, ex.unit);
  if (!wasDone && navigator.vibrate) navigator.vibrate(15);
  activateRow(wrap, wrap.querySelector('.set-row:not(.done)'));
  workoutMode.changed();
  const sessionOver = !wrap.querySelector('.set-row:not(.done)') && nextUnfinishedIdx() === -1;
  if (sessionOver) { stopRest(); return; }
  if (wasDone) return;
  const { items } = workoutMode.ctx, mateIdx = Supersets.partnerIdx(items, workoutMode.idx);
  if (mateIdx === -1) { startRest(Supersets.restSeconds(ex)); return; }
  const then = Supersets.afterSet(currentItem(), items[mateIdx]);
  if (then.rest) startRest(Supersets.restSeconds(ex, items[mateIdx].ex)); else stopRest();
  if (then.flip) { goToExercise(mateIdx); $('.logger-body').classList.add('flip-in'); }
  // The rest bar takes some of the screen, so bring the set back into view.
  $('#wmSetsLog .set-row.active')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function openLoggerOptions() {
  const { ex, history } = currentItem();
  const wrap = $('#wmSetsLog');
  const last = history[history.length - 1];
  const options = [];
  if (last) options.push(['Use last time’s numbers', escapeHtml(summarizeSets(last.sets, ex.unit, countedIn(ex))), () => {
    if (wrap.querySelector('.set-row.done') && !confirm('This replaces the sets you’ve already logged for this exercise. Continue?')) return;
    wrap.innerHTML = '';
    last.sets.forEach(s => addDraftRow(wrap, s.advanced
      ? { advancedType: s.advanced, stages: s.stages }
      : { weightVal: '', repsVal: '', rpeVal: '', weightPh: String(s.weight), repsPh: String(s.reps), rpePh: String(s.rpe ?? 8) }, ex.unit));
    activateRow(wrap, wrap.querySelector('.set-row'));
    workoutMode.changed();
  }]);
  const suggested = ADVANCED_SET_SUGGESTIONS[ex.muscle];
  options.push(['Add a drop, cluster or rest-pause set', 'Counts as one set, however many stages', () => {
    openActionSheet('Add an advanced set', Object.entries(ADVANCED_SET_LABELS).map(([key, label]) => [
      label, key === suggested ? `Suggested for ${ex.muscle.toLowerCase()}` : '', () => {
        addDraftRow(wrap, { advancedType: key, stages: [{ weight: '', reps: '' }, { weight: '', reps: '' }] }, ex.unit);
        activateRow(wrap, wrap.lastElementChild);
        workoutMode.changed();
      }]));
  }]);
  const { ctx } = workoutMode;
  if (!ctx.isVacation) options.push(...supersetOptions(ex, ctx.items.map(i => i.ex), list => {
    const plan = Storage.getPlan(), slots = plan.days[ctx.templateDay] || [];
    const inOrder = list.flatMap(e => { const slot = slots.find(o => o.id === e.id); return slot ? [{ ...slot, superset: e.superset }] : []; });
    plan.days[ctx.templateDay] = [...inOrder, ...slots.filter(o => !list.some(e => e.id === o.id))];
    Storage.savePlanLinks(plan);
    refreshLoggerPlan(ex.id);
  }));
  options.push(['Get a form cue', 'One thing to focus on', () => showCoachNote(() => AI.mindMuscleCue(ex.name, ex.muscle))]);
  options.push(['Start a rest timer', formatClock(Progression.suggestedRestSeconds(ex.repLow, ex.type)), () => startRest(Progression.suggestedRestSeconds(ex.repLow, ex.type))]);
  if (!Barbell.isBarbellLift(ex)) {
    const on = !!workoutMode.showBar[ex.id];
    options.push([on ? 'Hide the barbell' : 'Show barbell plates', '', () => { workoutMode.showBar[ex.id] = !on; workoutMode.lastLoad = {}; updateLoggerChrome(); }]);
  }
  options.push(['Finish workout now', '', openFinishSheet]);
  openActionSheet(escapeHtml(ex.name), options);
}

async function showCoachNote(ask) {
  const slot = $('#wmCue');
  slot.innerHTML = '<p>Thinking…</p>';
  slot.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const note = await ask();
  if (!slot.isConnected) return;
  slot.innerHTML = `<p><strong>${note.source === 'ai' ? 'AI coach' : 'Tip'}</strong> ${note.text}</p>`;
  slot.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function openFinishSheet() {
  const { items, logs, templateDay } = workoutMode.ctx;
  items.forEach(refreshItem);
  const total = items.reduce((a, i) => a + i.rows.length, 0);
  const done = items.reduce((a, i) => a + i.done, 0);
  const CHIRPS = ['Your turn! 💪', 'Beat that 😏', 'Feeling strong today 🔥'];

  openSheetModal('Finish workout', (body, close) => {
    body.innerHTML = `
      <p class="sheet-lead">${done === total ? `All ${total} sets logged.` : done ? `${done} of ${total} sets logged.` : 'No sets logged yet.'}</p>
      <label for="finishNote">Note for your household (optional)</label>
      <input id="finishNote" maxlength="80" placeholder="Shown with your workout in Together">
      <div class="builder-chip-group">${CHIRPS.map(c => `<button class="builder-chip">${c}</button>`).join('')}</div>
      <div class="sheet-actions">
        ${done ? `<button class="btn btn-primary btn-big" id="saveLoggedBtn">${done === total ? 'Save workout' : `Save the ${done} I logged`}</button>` : ''}
        ${done < total ? `<button class="btn btn-big" id="saveAllBtn">Save all ${total} at target numbers</button>` : ''}
      </div>`;
    $all('.builder-chip', body).forEach(c => c.onclick = () => { $('#finishNote', body).value = c.textContent; });

    const save = (onlyLogged) => {
      const setsFor = {};
      items.forEach(i => { setsFor[i.ex.id] = i.rows.filter(r => !onlyLogged || r.done).map(draftRowToSet); });
      const exercises = items.map(i => i.ex).filter(ex => !onlyLogged || setsFor[ex.id].length);
      const incomplete = findIncompleteExercise(exercises, id => setsFor[id]);
      if (incomplete) {
        close();
        goToExercise(items.findIndex(i => i.ex.name === incomplete));
        toast(`${escapeHtml(incomplete)} is missing a weight or reps.`);
        return;
      }
      finalizeSession(templateDay, exercises, logs, id => setsFor[id], $('#finishNote', body).value, workoutMode.ctx.offPlan);
      todaySetsCache = {};
      Storage.clearTodayDraft();
      logAnotherToday = false;
      close();
      exitWorkoutMode();
      window.scrollTo(0, 0);
    };
    const savedLogged = $('#saveLoggedBtn', body);
    if (savedLogged) savedLogged.onclick = () => save(true);
    const saveAll = $('#saveAllBtn', body);
    if (saveAll) saveAll.onclick = () => save(false);
  });
}

/* ---------------- REST TIMER ---------------- */
// Counts from an end time rather than ticking down, so it stays right when
// the phone throttles the page between sets.
function startRest(seconds) {
  stopRest();
  workoutMode.rest = { endsAt: Date.now() + seconds * 1000, total: seconds, timer: setInterval(tickRest, 250) };
  renderRest();
}

function stopRest() {
  if (workoutMode.rest) clearInterval(workoutMode.rest.timer);
  workoutMode.rest = null;
  const slot = $('#wmRestSlot');
  if (slot) slot.innerHTML = '';
}

function renderRest() {
  const slot = $('#wmRestSlot');
  if (!slot || !workoutMode.rest) return;
  slot.innerHTML = `
    <div class="rest-bar">
      <i id="restFill"></i>
      <span>Rest</span><strong id="restCountdown" role="timer"></strong>
      <button class="text-btn" id="restMore">+30s</button><button class="text-btn" id="restSkip">Skip</button>
    </div>`;
  $('#restMore').onclick = () => { workoutMode.rest.endsAt += 30000; workoutMode.rest.total += 30; tickRest(); };
  $('#restSkip').onclick = stopRest;
  tickRest();
}

function tickRest() {
  const rest = workoutMode.rest;
  if (!rest) return;
  const left = Math.ceil((rest.endsAt - Date.now()) / 1000);
  if (left <= 0) {
    stopRest();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if (Storage.getSettings().restTimerSound) beep();
    toast('Rest is up.');
    return;
  }
  const clock = $('#restCountdown');
  if (!clock) return;
  clock.textContent = formatClock(left);
  $('#restFill').style.transform = `scaleX(${Math.max(0, (rest.endsAt - Date.now()) / 1000 / rest.total)})`;
}

/* ---------------- SET ROWS ---------------- */
function activateRow(wrap, row) {
  $all('.set-row', wrap).forEach(r => {
    const on = r === row;
    r.classList.toggle('active', on);
    $all('input', r).forEach(i => { i.tabIndex = on ? 0 : -1; });
  });
  row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function renumberSets(wrap) {
  $all('.set-row', wrap).forEach((row, i) => {
    row.querySelector('.set-number').textContent = i + 1;
    row.querySelector('.set-open').setAttribute('aria-label', `Edit set ${i + 1}`);
  });
}

function stepperHTML(cls, label, value, placeholder, mode) {
  return `
    <div class="field field-${cls}">
      <span class="field-label">${label}</span>
      <div class="stepper">
        <button type="button" data-dir="-1" aria-label="Less ${label.toLowerCase()}">${icon('minus')}</button>
        <input class="set-${cls}" type="number" min="0" step="any" inputmode="${mode}" aria-label="${label}" value="${value}" placeholder="${placeholder}">
        <button type="button" data-dir="1" aria-label="More ${label.toLowerCase()}">${icon('plus')}</button>
      </div>
    </div>`;
}

function addDraftRow(wrap, r, unit) {
  const row = document.createElement('div');
  row.className = 'set-row' + (r.done ? ' done' : '') + (r.advancedType ? ' set-row-advanced' : '');
  row.innerHTML = `
    <button type="button" class="set-open"><span class="set-number"></span><span class="set-summary"></span><span class="set-check">${icon('check')}</span></button>
    <div class="set-edit">
      ${r.advancedType
        ? `<div class="adv-stages"></div><button type="button" class="text-btn adv-add-stage-btn">Add a stage</button>`
        : `<div class="set-main">
             ${stepperHTML('weight', `Weight, ${unit}`, r.weightVal, r.weightPh, 'decimal')}
             ${stepperHTML('reps', wrap.dataset.counted || 'Reps', r.repsVal, r.repsPh, 'numeric')}
           </div>
           ${stepperHTML('rpe', 'Effort, out of 10', r.rpeVal, r.rpePh, 'decimal')}`}
      <button type="button" class="text-btn set-remove">Remove set</button>
    </div>`;

  if (r.advancedType) {
    row.dataset.advancedType = r.advancedType;
    const stages = row.querySelector('.adv-stages');
    r.stages.forEach(s => addAdvancedStageRow(stages, unit, s.weight, s.reps, r.advancedType));
    row.querySelector('.adv-add-stage-btn').onclick = () => { addAdvancedStageRow(stages, unit, '', '', r.advancedType); workoutMode.changed(); };
  }

  $all('.stepper', row).forEach(st => {
    const input = st.querySelector('input');
    const step = input.classList.contains('set-weight') ? Number(wrap.dataset.step) : input.classList.contains('set-rpe') ? 0.5 : 1;
    $all('button', st).forEach(b => b.onclick = () => {
      let v = Math.max(0, readNumberInput(input) + step * Number(b.dataset.dir));
      if (input.classList.contains('set-rpe')) v = Math.min(10, Math.max(1, v));
      input.value = +v.toFixed(2);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  row.addEventListener('input', () => syncRowSummary(row, unit));
  row.querySelector('.set-open').onclick = () => {
    activateRow(wrap, row.classList.contains('active') ? null : row);
    updateLoggerChrome();
  };
  row.querySelector('.set-remove').onclick = () => {
    if ($all('.set-row', wrap).length === 1) { toast('Keep at least one set. You can skip the exercise when you finish.'); return; }
    row.remove();
    renumberSets(wrap);
    activateRow(wrap, wrap.querySelector('.set-row:not(.done)'));
    workoutMode.changed();
  };
  wrap.appendChild(row);
  renumberSets(wrap);
  syncRowSummary(row, unit);
}

function syncRowSummary(row, unit) {
  const s = readSetRow(row);
  row.querySelector('.set-summary').innerHTML = s.advanced
    ? `<strong>${ADVANCED_SET_LABELS[s.advanced]}</strong><span>${s.stages.map(st => `${st.weight} × ${st.reps}`).join(', ')}</span>`
    : `<strong>${s.weight > 0 ? `${s.weight} ${unit}` : 'Bodyweight'} × ${s.reps}</strong><span>effort ${s.rpe}</span>`;
}
