/* ============================================================
   LIFTS — the Progress screen
   ------------------------------------------------------------
   Answers one question first: am I getting stronger? Every lift
   is compared with where it stood at the start of the chosen
   period, sorted into going up, holding or slipping, and opens
   into its own chart, history and next target.
   ============================================================ */

const LIFT_RANGES = [[30, '1 month'], [90, '3 months'], [0, 'All time']];

const LIFT_STATUS = {
  up: { label: 'Going up', icon: 'up' },
  hold: { label: 'Holding', icon: 'hold' },
  down: { label: 'Slipping', icon: 'down' },
  new: { label: 'Just started', icon: null }
};

const Lifts = {
  // One lift over a period. Deload, test and easy days are left out, or a
  // planned light week would read as getting weaker.
  summarize(ex, logs, days) {
    const all = Progression.fullSessions(logsForExercise(ex, logs)).filter(e => e.sets?.length);
    const weighted = all.some(e => Progression.topSetOf(e).oneRm > 0);
    const points = all.map(e => {
      const top = Progression.topSetOf(e);
      return { date: e.date, y: weighted ? top.oneRm : Math.max(...e.sets.map(s => Number(Progression.normalizeSetForProgression(s).reps) || 0)) };
    }).filter(p => p.y > 0);
    const from = days ? daysAgo(days) : '';
    const inRange = points.filter(p => p.date >= from);
    const unit = weighted ? ex.unit : 'reps';
    const best = points.reduce((a, p) => (p.y > a.y ? p : a), { y: 0, date: null });
    const base = { ex, unit, weighted, points, inRange, best, entries: all };
    if (inRange.length < 3) return { ...base, status: 'new', now: points[points.length - 1]?.y || 0, change: 0, pct: 0 };
    const start = inRange[0].y;
    // The better of the last two, so one tired day doesn't read as a slide.
    const now = Math.max(...inRange.slice(-2).map(p => p.y));
    const change = now - start, pct = (change / start) * 100;
    // Under 1.5% is within what one rep more or less does to the estimate.
    return { ...base, now, start, change, pct, status: pct > 1.5 ? 'up' : pct < -1.5 ? 'down' : 'hold' };
  },

  advice(l) {
    if (l.status === 'up') return 'This is working. Keep going.';
    if (l.status === 'new') return 'Three normal sessions in this period and you’ll see which way it’s heading.';
    if (l.status === 'hold') return Progression.detectPlateau(l.entries) ? 'Your last 3 hard sessions didn’t move it. Try an extra rep before extra weight, or swap the exercise for a few weeks.' : 'Steady for now. One more rep per set is the next step.';
    return 'Lower than when this period started. Look at sleep, food and how close to failure you’re training before you change the plan.';
  }
};

function liftStatusHTML(status) {
  const s = LIFT_STATUS[status];
  return `<span class="lift-status ${status}">${s.icon ? icon(s.icon) : ''}${s.label}</span>`;
}

function renderProgressTab() {
  const logs = Storage.getLogs(), plan = Storage.getPlan(), settings = Storage.getSettings();
  const panel = $('#panel-progress');
  const days = state.liftRange;
  const lifts = allPlanExercises().map(ex => Lifts.summarize(ex, logs, days));
  const rated = lifts.filter(l => l.status !== 'new');
  const count = s => lifts.filter(l => l.status === s).length;
  const avg = rated.length ? rated.reduce((a, l) => a + l.pct, 0) / rated.length : 0;
  const shown = Math.abs(avg) < 0.5 ? 0 : Math.round(avg);
  const badges = computeBadges(logs, plan, settings);
  const adherence = Consistency.adherenceLast7Days(logs, plan);
  const period = days === 30 ? 'over the last month' : days === 90 ? 'over the last 3 months' : 'since you started';

  const row = l => `<button class="ex-item lift-row ${l.status}" data-lift="${l.ex.id}">
      <span class="ex-item-main"><strong>${escapeHtml(l.ex.name)}</strong><span>${l.now ? `${l.now} ${l.unit}${l.weighted ? ' max' : ''}` : 'Not logged yet'}</span></span>
      ${Charts.spark(l.inRange.map(p => p.y))}
      <span class="ex-item-target"><strong>${l.status === 'new' ? '' : l.change === 0 ? '0' : `${signed(l.change)}`}</strong><span>${l.status === 'new' ? `${l.inRange.length} of 3 sessions` : l.unit}</span></span>
    </button>`;

  panel.innerHTML = lifts.length === 0 ? '<p class="empty-state">Add exercises in Plan and your strength will show up here.</p>' : `
    <div class="pill-row" id="rangePick">${LIFT_RANGES.map(([d, l]) => `<button class="builder-chip" data-days="${d}">${l}</button>`).join('')}</div>
    <section class="lift-hero hero">
      ${rated.length ? `
        <div class="hero-head"><h2>${shown > 0 ? 'You’re getting stronger' : shown < 0 ? 'You’ve slipped a little' : 'You’re holding steady'}</h2>
        ${Plate.face([...Array(count('up')).fill('on'), ...Array(count('hold')).fill('half'), ...Array(count('down')).fill('off')], count('up'), `of ${rated.length} up`, `${count('up')} going up, ${count('hold')} holding, ${count('down')} slipping`)}</div>
        <div class="big-weight">${signed(shown)}%</div>
        <p>Average change in max across ${rated.length} lift${rated.length === 1 ? '' : 's'} ${period}.</p>
        <div class="split-key">${['up', 'hold', 'down'].map(s => `<span class="${s}"><strong>${count(s)}</strong> ${LIFT_STATUS[s].label.toLowerCase()}</span>`).join('')}</div>`
      : `<h2>Not enough sessions yet</h2><p>Log a lift three times in this period and you’ll see which way it’s going.</p>`}
    </section>
    ${goalsHTML()}
    ${['up', 'hold', 'down', 'new'].map(s => {
      const group = lifts.filter(l => l.status === s).sort((a, b) => b.pct - a.pct);
      return group.length ? `<div class="section-head"><h3>${liftStatusHTML(s)}</h3></div><div class="ex-list">${group.map(row).join('')}</div>` : '';
    }).join('')}
    <p class="helper-text">Max is the most you could likely lift once, estimated from your heaviest set. Deload, test and easy days don’t count against you.</p>
    <div class="stat-row">
      <div><strong>${Consistency.currentStreakWeeks(logs)}</strong><span>week streak</span></div>
      <div><strong>${Consistency.totalSessions(logs)}</strong><span>sessions</span></div>
      <div><strong>${adherence === null ? '–' : `${adherence}%`}</strong><span>of plan, last 7 days</span></div>
    </div>
    <details class="fold" data-fold="Trophies"${state.openFolds['Trophies'] ? ' open' : ''}><summary>Trophies, ${badges.filter(b => b.unlocked).length} of ${badges.length}</summary><div class="fold-body">
    <div class="badge-grid">
      ${badges.map(b => `
        <div class="badge-tile${b.unlocked ? ' unlocked' : ''}">
          <div class="badge-icon">${b.icon}</div>
          <div class="badge-label">${b.label}</div>
          ${b.hint ? `<div class="badge-hint">${b.hint}</div>` : ''}
        </div>`).join('')}
    </div></div></details>`;

  $all('.fold', panel).forEach(d => d.addEventListener('toggle', () => { state.openFolds[d.dataset.fold] = d.open; }));
  $all('#rangePick button').forEach(b => {
    b.classList.toggle('selected', Number(b.dataset.days) === days);
    b.onclick = () => { state.liftRange = Number(b.dataset.days); renderProgressTab(); };
  });
  wireGoals(panel);
  $all('[data-lift]', panel).forEach(b => b.onclick = () => openLiftSheet(lifts.find(l => l.ex.id === b.dataset.lift)));
}

function openLiftSheet(l) {
  const { ex, unit } = l;
  const history = logsForExercise(ex, Storage.getLogs());
  const rx = targetFor(ex, Storage.getLogs());
  const ranks = Ranks.summary(), rank = ranks.lifts.find(r => r.lift === Ranks.liftOf(ex));
  const goal = Storage.getGoals().find(g => Exercises.idOf(g) === Exercises.idOf(ex));
  openSheetModal(escapeHtml(ex.name), (el, close) => {
    el.innerHTML = `
      ${liftStatusHTML(l.status)}
      <p class="sheet-lead">${Lifts.advice(l)}</p>
      ${l.now ? `<div class="stat-row">
        <div><strong>${l.now}</strong><span>${unit} now</span></div>
        <div><strong>${l.start ?? '–'}</strong><span>${l.start ? `${unit} at the start` : 'at the start'}</span></div>
        <div><strong>${l.best.y}</strong><span>best, ${shortDate(l.best.date)}</span></div>
      </div>` : ''}
      <div class="sheet-chart"></div>
      <dl class="facts">
        <div><dt>Next target</dt><dd>${escapeHtml(summarizeSets(rx.targets, ex.unit, countedIn(ex)))}</dd></div>
        ${rank ? `<div><dt>Strength rank</dt><dd>${RANKS[rank.level].name}${rank.next ? `, ${rank.toNext} ${ranks.units} to ${rank.next.name}` : ''}</dd></div>` : ''}
        ${goal ? `<div><dt>Goal</dt><dd>${Goals.label(goal)}. ${Goals.when(Goals.status(goal).forecast)}</dd></div>` : ''}
      </dl>
      <button class="btn goal-open">${goal ? 'See your goal' : 'Set a goal'}</button>
      ${history.length ? `<h3 class="sheet-sub">Recent sessions</h3><dl class="facts">${history.slice(-5).reverse().map(e => `<div><dt>${shortDate(e.date)}${e.offPlan ? `, ${e.offPlan}` : ''}</dt><dd>${escapeHtml(summarizeSets(e.sets, ex.unit, countedIn(ex)))}</dd></div>`).join('')}</dl>` : ''}`;
    $('.goal-open', el).onclick = () => { close(); openGoalSheet({ goal, ex }); };
    Charts.mountLine($('.sheet-chart', el), l.inRange.length > 1 ? l.inRange : l.points, { unit, label: `${ex.name}, ${l.weighted ? 'estimated max' : 'most reps'}` });
  });
}
