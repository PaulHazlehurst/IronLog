/* ============================================================
   MENSTRUAL CYCLE AND DAILY CHECK-IN
   ------------------------------------------------------------
   What the research supports, and so what this does:
     - McNulty 2020 (78 studies): performance may be trivially lower
       in the first days of a period; results vary a lot by person.
     - Niering 2024 (22 studies): strength tends to be lowest early
       and highest in the days before ovulation, by a small amount
       for ordinary lifts.
     - Colenso-Semple 2023 and 2025: no effect of cycle phase on
       muscle growth, and phase-based programs aren't supported.
   So the stage alone never cuts the workout. In the first days it
   holds a planned weight increase for one session. How the person
   actually feels is what lowers weight and sets.

   Everything here stays in this browser (Storage.getPrivate). It is
   never synced, exported, posted, or sent to Gemini.
   ============================================================ */

const CYCLE_STAGES = {
  period: { label: 'Period', when: 'The first 5 days or so',
    today: 'If a lift was due to go up, it waits one session.',
    hold: 'A weight increase was due. It waits until your next session, because strength can dip very slightly in the first days of a period. Feeling good? Tap Good on Today and the increase is back.' },
  follicular: { label: 'After your period', when: 'Up to ovulation',
    today: 'Normal targets. Strength tends to be at its best toward the end of this stage, so go for an extra rep if it’s there.' },
  ovulation: { label: 'Around ovulation', when: 'About the middle of your cycle',
    today: 'Normal targets. A good time to try for a best if you feel strong.' },
  luteal: { label: 'Before your next period', when: 'The last two weeks or so',
    today: 'Normal targets. If PMS or poor sleep catches up with you, say so on Today and they’ll ease off.' }
};

const CYCLE_RESEARCH = [
  ['McNulty 2020, cycle phase and performance, 78 studies', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7497427/'],
  ['Niering 2024, cycle phase and maximal strength, 22 studies', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10818650'],
  ['Colenso-Semple 2023, review of cycle-based lifting programs', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10076834'],
  ['Colenso-Semple 2025, cycle phase and muscle building', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11870050/']
];

const Cycle = {
  get() { return Storage.getPrivate().cycle || null; },
  isOn() { return Storage.getSettings().gender === 'female' && !!Cycle.get(); },

  // { stage, day } for a date, or null when there's no cycle to follow or
  // the dates are too old to say.
  stageOn(date = isoDate()) {
    const c = Cycle.get();
    if (!c || c.mode !== 'track') return null;
    const day = c.start ? daysBetween(c.start, date) + 1 : null;
    // A stage picked by hand wins for a few days, unless a newer period was logged.
    if (c.picked && date >= c.picked.date && daysBetween(c.picked.date, date) < 5 && !(c.start > c.picked.date)) {
      return { stage: c.picked.stage, day: null };
    }
    if (day === null || day < 1 || day > c.length + 7) return null;
    const ovulation = c.length - 14;
    const stage = day <= 5 ? 'period' : day < ovulation - 1 ? 'follicular' : day <= ovulation + 1 ? 'ovulation' : 'luteal';
    return { stage, day };
  }
};

const FEELINGS = [['good', 'Good'], ['off', 'A bit off'], ['rough', 'Rough']];

const CheckIn = {
  feeling() {
    const f = Storage.getPrivate().feel;
    return f && f.date === isoDate() ? f.v : null;
  },
  level() { return { off: 1, rough: 2 }[CheckIn.feeling()] || 0; },
  set(level) { Storage.savePrivate({ feel: { date: isoDate(), v: ['good', 'off', 'rough'][level] } }); },

  // The target for today, after how today feels and where the cycle is.
  adjust(ex, history, weekType) {
    const level = CheckIn.level();
    // Nobody should be testing a max on a day they feel run down.
    const rx = Progression.nextPrescription(ex, history, level && weekType === 'peak' ? 'train' : weekType);
    if (level) {
      if (weekType === 'deload') return Progression.prescribe(rx.targets.slice(0, Math.max(1, rx.sets - (level === 2 ? 1 : 0))), { note: rx.note });
      return Progression.ease(ex, rx, level);
    }
    if (Cycle.isOn() && CheckIn.feeling() !== 'good' && Cycle.stageOn()?.stage === 'period') {
      return Progression.holdIncrease(ex, rx, CYCLE_STAGES.period.hold);
    }
    return rx;
  },

  rowHTML() {
    if (!Cycle.isOn()) return '';
    const now = Cycle.stageOn(), feeling = CheckIn.feeling();
    const text = feeling === 'off' ? 'One set fewer today, and no weight increases.'
      : feeling === 'rough' ? 'About 10% lighter and one set fewer today.'
      : now ? CYCLE_STAGES[now.stage].today : 'Your targets ease off if you need it.';
    return `<section class="checkin">
      <div class="checkin-head"><h3>How do you feel?</h3>${now ? `<button class="text-btn" id="stageBtn">${CYCLE_STAGES[now.stage].label}${now.day ? `, day ${now.day}` : ''}</button>` : Cycle.get().mode === 'track' ? '<button class="text-btn" id="stageBtn">Update cycle</button>' : ''}</div>
      <div class="segmented">${FEELINGS.map(([k, l]) => `<button data-feel="${k}" class="${feeling === k ? 'active' : ''}" aria-pressed="${feeling === k}">${l}</button>`).join('')}</div>
      <p class="helper-text">${text}</p>
    </section>`;
  },
  wire(panel) {
    $all('[data-feel]', panel).forEach((b, i) => b.onclick = () => { CheckIn.set(i); renderTodayTab(); });
    const stage = $('#stageBtn', panel);
    if (stage) stage.onclick = () => switchTab('cycle');
  }
};

function openCycleSetup({ first = false } = {}) {
  const c = Cycle.get() || {};
  openSheetModal(first ? 'Your cycle' : 'Cycle dates', (el, close) => {
    el.innerHTML = `
      <p class="helper-text">Lets Iron Log show your stage and ease a workout when you need it. This stays on this phone. It’s never synced, posted or sent to anyone, so your partner won’t see it from their device.</p>
      <div class="row">
        <div><label for="cyStart">First day of your last period</label><input id="cyStart" type="date" max="${isoDate()}" value="${c.start || ''}"></div>
        <div><label for="cyLen">Usual length, days</label><input id="cyLen" type="number" inputmode="numeric" min="20" max="45" value="${c.length || 28}"></div>
      </div>
      <div class="sheet-actions">
        <button class="btn btn-primary btn-big" id="cySave">Save</button>
        <button class="btn btn-big" id="cyNone">I don’t have a regular cycle</button>
        ${first ? '<button class="text-btn" id="cySkip">Skip</button>' : ''}
      </div>
      <p class="helper-text">Pick the second one for hormonal birth control, pregnancy, menopause or irregular periods. You’ll still get the daily check-in. If you’re pregnant, follow your doctor or midwife’s advice on training first.</p>`;
    $('#cySave', el).onclick = () => {
      const start = $('#cyStart', el).value, length = Math.round(Number($('#cyLen', el).value));
      if (!start || start > isoDate()) { toast('Pick the first day of your last period.'); return; }
      if (length < 20 || length > 45) { toast('Enter a length between 20 and 45 days.'); return; }
      Storage.savePrivate({ cycle: { mode: 'track', start, length } });
      close(); renderActiveTab();
    };
    $('#cyNone', el).onclick = () => { Storage.savePrivate({ cycle: { mode: 'none' } }); close(); renderActiveTab(); };
    const skip = $('#cySkip', el);
    if (skip) skip.onclick = close;
  });
}

function renderCycleTab() {
  const panel = $('#panel-cycle');
  const c = Cycle.get();
  if (!c) {
    panel.innerHTML = `<div class="rest-day"><h2>Train with your cycle</h2><p>Add your dates to see your stage, and tell the app how you feel to get lighter targets on the days you need them.</p><button class="btn btn-primary" id="cycleStart">Set it up</button></div>
      <p class="helper-text">Stays on this phone. Never synced, posted or sent to anyone.</p>`;
    $('#cycleStart').onclick = () => openCycleSetup();
    return;
  }
  const now = Cycle.stageOn();
  const track = c.mode === 'track';
  panel.innerHTML = `
    <div class="headline">
      <h2>${now ? CYCLE_STAGES[now.stage].label : track ? 'Time to update your dates' : 'Daily check-in is on'}</h2>
      <p>${now ? `${now.day ? `Day ${now.day} of about ${c.length}. ` : ''}${CYCLE_STAGES[now.stage].today}` : track ? 'It’s been longer than your usual cycle. Add your new start date, or pick your stage below.' : 'Tell Today how you feel and your targets follow.'}</p>
    </div>
    ${track && now?.day ? `<div class="cycle-line" role="img" aria-label="Day ${now.day} of ${c.length}">${Array.from({ length: c.length }, (_, i) => `<i class="${i + 1 === now.day ? 'now' : i + 1 < now.day ? 'past' : ''}"></i>`).join('')}</div>` : ''}
    ${track ? `
    <div class="btn-pair"><button class="btn btn-primary" id="periodToday">Started today</button><button class="btn" id="cycleEdit">Edit dates</button></div>
    <div class="section-head"><h3>Or pick your stage</h3></div>
    <div class="ex-list">${Object.entries(CYCLE_STAGES).map(([k, s]) => `
      <button class="ex-item" data-stage="${k}" aria-pressed="${now?.stage === k}"><span class="ex-item-main"><strong>${s.label}</strong><span>${s.when}</span></span>${now?.stage === k ? icon('check') : ''}</button>`).join('')}</div>`
    : '<button class="btn" id="cycleEdit" style="margin-top:18px;">Add cycle dates</button>'}
    <section class="story">
      <h3>What the research says</h3>
      <p>Less than social media does. Strength can dip very slightly in the first days of a period and tends to be best just before ovulation, but the differences are small and vary a lot between women. Muscle building doesn’t seem to change with the stage. The reviews recommend going by how you feel, so that’s what changes your weight and sets here.</p>
      <ul class="source-list">${CYCLE_RESEARCH.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join('')}</ul>
    </section>
    <button class="btn btn-sm" id="cycleResearch">Ask Gemini for the latest research</button>
    <p class="helper-text">This sends one general question about all four stages. Your dates, stage and how you feel are never sent.</p>
    <div id="cycleGemini"></div>
    <button class="link-row" id="cycleOff"><span>Delete my cycle data</span></button>`;

  const setCycle = patch => { Storage.savePrivate({ cycle: { ...c, ...patch } }); renderCycleTab(); };
  $('#cycleEdit').onclick = () => openCycleSetup();
  if (track) {
    $('#periodToday').onclick = () => { setCycle({ start: isoDate(), picked: null }); toast('Saved.'); };
    $all('[data-stage]', panel).forEach(b => b.onclick = () => setCycle({ picked: { stage: b.dataset.stage, date: isoDate() } }));
  }
  $('#cycleResearch').onclick = e => runGemini(e.target, $('#cycleGemini'), () => AI.askResearch('What does the latest research say about adjusting resistance training weight and reps across the four stages of the menstrual cycle (menstruation, follicular, ovulation, luteal)?'));
  $('#cycleOff').onclick = () => {
    if (!confirm('Delete your cycle dates and turn the check-in off?')) return;
    Storage.savePrivate({ cycle: null, feel: null });
    renderCycleTab();
  };
}
