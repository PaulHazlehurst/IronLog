/* ============================================================
   GOALS — "bench 225", how close it is, and roughly when
   ------------------------------------------------------------
   Only the target is saved. Progress, the date and whether it has
   been reached are worked out from the logs each time, so fixing
   or deleting a workout fixes the goal too.
   ============================================================ */

const GOAL_WINDOW = 84;     // days of training the date is based on
const GOAL_FAR = 365;       // past this, a date would be a guess

const Goals = {
  // A goal with reps is compared by the one-rep max it implies.
  neededMax(goal) { return goal.weight > 0 ? Progression.estimateOneRM(goal.weight, goal.reps) : goal.reps; },

  label(goal) { return goal.weight > 0 ? `${goal.weight} ${goal.unit}${goal.reps > 1 ? ` × ${goal.reps}` : ''}` : `${goal.reps} reps`; },

  // The straight line through recent sessions, carried on to the target.
  // points: [{ date, y }], oldest first.
  forecast(points, now, need, today = isoDate()) {
    const from = new Date(today + 'T00:00:00');
    from.setDate(from.getDate() - GOAL_WINDOW);
    const recent = points.filter(p => p.date >= isoDate(from) && p.date <= today);
    if (!recent.length || daysBetween(recent[recent.length - 1].date, today) > 28) return { state: 'stale' };
    const xs = recent.map(p => daysBetween(recent[0].date, p.date)), span = xs[xs.length - 1];
    if (recent.length < 4 || span < 21) return { state: 'few', more: Math.max(0, 4 - recent.length) };
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = recent.reduce((a, p) => a + p.y, 0) / recent.length;
    const slope = xs.reduce((a, x, i) => a + (x - mx) * (recent[i].y - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    // Same 1.5% cut-off the Progress screen uses for "holding".
    if (slope * span < my * 0.015) return { state: 'flat' };
    const days = Math.ceil((need - now) / slope);
    if (days > GOAL_FAR) return { state: 'far' };
    const date = new Date(today + 'T00:00:00');
    date.setDate(date.getDate() + days);
    return { state: 'date', date: isoDate(date), days, perMonth: slope * 30 };
  },

  // The plan's version of the goal's exercise, or what was saved with it.
  exerciseFor(goal) {
    const id = Exercises.idOf(goal);
    return allPlanExercises().find(e => Exercises.idOf(e) === id) || goal;
  },

  status(goal, logs = Storage.getLogs()) {
    const ex = Goals.exerciseFor(goal), l = Lifts.summarize(ex, logs, GOAL_WINDOW);
    // Logs are in the unit of the plan's exercise; the goal stays as typed.
    const inGoal = v => (goal.weight > 0 ? Body.convertWeight(v, ex.unit || goal.unit, goal.unit) : v);
    const points = l.points.map(p => ({ date: p.date, y: inGoal(p.y) }));
    const comparable = goal.weight > 0 ? l.weighted : !l.weighted;
    const now = comparable && points.length ? Math.max(...points.slice(-2).map(p => p.y)) : 0;
    const need = Goals.neededMax(goal);
    const hit = logsForExercise(ex, logs).find(e => e.date >= goal.createdOn && Goals.meets(goal, e, inGoal));
    const forecast = hit ? { state: 'done', date: hit.date } : !now ? { state: 'none' } : now >= need ? { state: 'ready' } : Goals.forecast(points, now, need);
    return { goal, ex, now, need, points: comparable ? points : [], pct: hit ? 100 : Math.min(99, Math.floor((now / need) * 100)), forecast };
  },
  meets(goal, entry, inGoal) {
    return (entry.sets || []).map(Progression.normalizeSetForProgression).some(s => Number(s.reps) >= goal.reps && inGoal(Number(s.weight) || 0) >= goal.weight);
  },

  when(f) {
    if (f.state === 'done') return `Done ${shortDate(f.date)}`;
    if (f.state === 'date') return f.days <= 60 ? `Around ${shortDate(f.date)}` : `Around ${new Date(f.date + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
    return { ready: 'Ready to try', far: 'Over a year away', flat: 'No date yet', few: 'No date yet', stale: 'No date yet', none: 'Not started' }[f.state];
  },
  explain({ goal, forecast: f }) {
    const one = goal.weight > 0 ? ` ${goal.unit} on your max` : ' reps';
    switch (f.state) {
      case 'done': return 'You did it. Set the next one whenever you like.';
      case 'ready': return goal.weight > 0 ? 'Your recent sets say you can do this. Try it fresh, after a good warm-up, with a spotter or safety bars.' : 'Your recent sets say you can do this. Try it fresh.';
      case 'date': return `You’re adding about ${Math.max(0.1, Math.round(f.perMonth * 10) / 10)}${one} a month. Gains slow down as you get stronger, so it could take longer.`;
      case 'far': return 'At your current pace this is more than a year out. A closer goal on the way there would help.';
      case 'flat': return 'This lift isn’t climbing right now, so there’s no date. One more rep per set is the next step.';
      case 'few': return f.more ? `${f.more} more session${f.more === 1 ? '' : 's'} and you’ll see an estimated date.` : 'Keep logging. A date needs three weeks of sessions.';
      case 'stale': return 'No normal session on this in four weeks. Log it again to get a date.';
      default: return 'Log this exercise and your progress starts here.';
    }
  }
};

function goalsHTML() {
  const list = Storage.getGoals().map(g => Goals.status(g)).sort((a, b) => (a.forecast.state === 'done') - (b.forecast.state === 'done') || b.pct - a.pct);
  return `<div class="section-head"><h3>Goals</h3>${list.length ? '<button class="text-btn" data-new-goal>Add a goal</button>' : ''}</div>
    ${list.length ? `<div class="goal-list">${list.map(s => {
      const f = s.forecast, done = f.state === 'done', unit = s.goal.weight > 0 ? ` ${s.goal.unit}` : ' reps';
      return `<button class="goal-row${done ? ' done' : ''}" data-goal="${s.goal.id}">
        <span class="tier-top"><strong>${escapeHtml(s.ex.name)}</strong><strong>${Goals.label(s.goal)}</strong></span>
        <span class="muscle-bar-track"><span class="muscle-bar-fill" style="width:${s.pct}%"></span></span>
        <span class="tier-bottom"><span>${done ? 'Goal reached' : s.now ? `${s.goal.weight > 0 ? 'Max now about' : 'Best now'} ${Math.round(s.now)}${unit}${s.goal.reps > 1 && s.goal.weight > 0 ? `, needs ${s.need}` : ''}` : 'Not logged yet'}</span><span>${Goals.when(f)}</span></span>
      </button>`;
    }).join('')}</div>` : `<button class="btn goal-empty" data-new-goal>Set a lift goal</button>`}`;
}

function wireGoals(panel) {
  $all('[data-new-goal]', panel).forEach(b => b.onclick = () => openGoalSheet());
  $all('[data-goal]', panel).forEach(b => b.onclick = () => openGoalSheet({ goal: Storage.getGoals().find(g => g.id === b.dataset.goal) }));
}

// Adds a goal, or changes the one passed in. `ex` starts it on one exercise.
function openGoalSheet({ goal = null, ex = null } = {}) {
  const list = allPlanExercises();
  const current = goal ? Goals.status(goal) : null;
  openSheetModal(goal ? escapeHtml(current.ex.name) : 'Set a goal', (body, close) => {
    body.innerHTML = `
      ${current ? `<p class="sheet-lead"><strong>${Goals.when(current.forecast)}.</strong> ${Goals.explain(current)}</p><div class="sheet-chart"></div>` : `
      <label for="goalEx">Exercise</label>
      <select id="goalEx">${list.map((e, i) => `<option value="${i}" ${ex && Exercises.idOf(e) === Exercises.idOf(ex) ? 'selected' : ''}>${escapeHtml(e.name)}</option>`).join('')}</select>`}
      <div id="goalFields"></div>
      <div class="sheet-actions"><button class="btn btn-primary btn-big" id="saveGoal">${goal ? 'Save changes' : 'Set goal'}</button></div>
      ${goal ? '<button class="link-row" id="removeGoal">Remove this goal</button>' : ''}`;
    if (current?.points.length > 1) {
      Charts.mountLine($('.sheet-chart', body), current.points, { unit: goal.weight > 0 ? goal.unit : 'reps', label: `${current.ex.name}, ${goal.weight > 0 ? 'estimated max' : 'most reps'}` });
    }

    const chosen = () => (goal ? current.ex : list[Number($('#goalEx', body).value)]);
    const fields = () => {
      const e = chosen(), l = Lifts.summarize(e, Storage.getLogs(), GOAL_WINDOW), unit = goal?.unit || e.unit;
      const repsOnly = goal ? !goal.weight : !l.weighted && Progression.isBodyweight(e);
      const now = Math.round(l.now), step = unit === 'kg' ? 2.5 : 5;
      $('#goalFields', body).innerHTML = repsOnly ? `
        <label for="goalReps">Reps in one set</label><input id="goalReps" type="number" inputmode="numeric" min="1" value="${goal?.reps || ''}" placeholder="${now ? now + 2 : 10}">
        ${now ? `<p class="helper-text">Your best lately is ${now}.</p>` : ''}` : `
        <div class="row"><div><label for="goalWeight">Weight, ${unit}</label><input id="goalWeight" type="number" inputmode="decimal" min="0" step="any" value="${goal?.weight || ''}" placeholder="${now && !goal ? Math.ceil((now * 1.08) / step) * step : ''}"></div>
        <div><label for="goalReps">For how many reps</label><input id="goalReps" type="number" inputmode="numeric" min="1" max="20" value="${goal?.reps || 1}"></div></div>
        ${now && !goal ? `<p class="helper-text">Your max now is about ${now} ${unit}, going by your recent sets.</p>` : ''}`;
    };
    fields();
    if (!goal) $('#goalEx', body).onchange = fields;

    $('#saveGoal', body).onclick = () => {
      const e = chosen(), weightEl = $('#goalWeight', body);
      const weight = weightEl ? Number(weightEl.value) || 0 : 0, reps = Math.round(Number($('#goalReps', body).value) || 0);
      if (weightEl && !(weight > 0)) { toast('Enter the weight you’re aiming for.'); return; }
      if (reps < 1 || (weightEl && reps > 20)) { toast(weightEl ? 'Enter between 1 and 20 reps.' : 'Enter how many reps.'); return; }
      const next = { id: goal?.id || uid(), exerciseDefId: Exercises.idOf(e), name: e.name, equipment: e.equipment || null, unit: goal?.unit || e.unit, weight, reps, createdOn: isoDate() };
      if (goal && goal.weight === weight && goal.reps === reps) { close(); return; }
      const inGoal = v => (weight ? Body.convertWeight(v, e.unit || next.unit, next.unit) : v);
      if (logsForExercise(e, Storage.getLogs()).some(x => x.date >= daysAgo(GOAL_WINDOW) && Goals.meets(next, x, inGoal))) { toast('You’ve already done that lately. Aim higher.'); return; }
      const goals = Storage.getGoals();
      Storage.saveGoals(goal ? goals.map(g => (g.id === goal.id ? next : g)) : [...goals, next]);
      close();
      renderActiveTab();
      toast(goal ? 'Goal changed.' : 'Goal set.');
    };
    if (goal) $('#removeGoal', body).onclick = () => {
      Storage.saveGoals(Storage.getGoals().filter(g => g.id !== goal.id));
      close();
      renderActiveTab();
      toast('Goal removed.');
    };
  });
}
