/* ============================================================
   BODY — profile numbers, calorie target, weight and measurements
   ------------------------------------------------------------
   Everything here is an estimate built from published equations
   and ranges. Where each number comes from:
     - Resting energy: Mifflin-St Jeor equation (1990).
     - Activity: a multiplier from steps and sessions per week.
       The size of each step is a rule of thumb, which is why the
       target corrects itself from real weigh-ins.
     - Protein 1.6 to 2.2 g/kg: Morton 2018, Iraki 2019.
     - Surplus of 10% and gaining 0.25 to 0.5% a week: Iraki 2019,
       Helms 2023.
     - Deficit capped at 500 kcal: Murphy & Koehler 2022.
   No targets under 18, no deficit for anyone already underweight.
   ============================================================ */

const GOALS = { build: 'Build muscle', lose: 'Lose fat', maintain: 'Maintain' };

const MEASURE_SITES = {
  Neck: 'Just below the Adam’s apple, tape level.',
  Shoulders: 'Around the widest point, arms relaxed at your sides.',
  Chest: 'At nipple height, after a normal breath out.',
  'Upper arm': 'Halfway between shoulder and elbow. Pick flexed or relaxed and stick to it.',
  Forearm: 'Around the thickest part, hand open.',
  Waist: 'At belly button height, relaxed, after a normal breath out.',
  Hips: 'Around the widest point of your glutes, feet together.',
  Thigh: 'Halfway between hip and knee, weight on both feet.',
  Calf: 'Around the thickest part, standing.'
};

const RESEARCH = {
  mifflin: ['Frankenfield 2013, the Mifflin-St Jeor equation is within 10% for 82% of people', 'https://pubmed.ncbi.nlm.nih.gov/23631843/'],
  morton: ['Morton 2018, protein and muscle: benefits level off near 1.6 g/kg', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5867436/'],
  iraki: ['Iraki 2019, off-season nutrition: 10 to 20% surplus, 0.25 to 0.5% a week', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6680710/'],
  helms: ['Helms 2023, small and large surpluses compared (17 lifters)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10620361/'],
  benito: ['Benito 2020, muscle gained from lifting in men, 111 studies', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7068252/'],
  hagstrom: ['Hagstrom 2020, strength and muscle gained from lifting in women', 'https://link.springer.com/article/10.1007/s40279-019-01247-x'],
  murphy: ['Murphy and Koehler 2022, energy deficits and lean mass', 'https://pubmed.ncbi.nlm.nih.gov/34623696/'],
  steps: ['Ding 2025, daily steps and health, Lancet Public Health', 'https://pubmed.ncbi.nlm.nih.gov/40713949/'],
  cdcStrength: ['CDC 2020, share of adults who do strength training, by age and sex', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9098242/'],
  strengthLevel: ['Strength Level, lifts logged by its users, by bodyweight', 'https://strengthlevel.com/strength-standards'],
  untrained: ['Stanelle 2021, chest press max in 147 untrained adults', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9219326'],
  cooper: ['Cooper Institute 2013, bench press for bodyweight by age', 'https://fitnessnorms.com/strength/cooper-bench-press/']
};

function researchListHTML(keys) {
  return `<ul class="source-list">${keys.map(k => `<li><a href="${RESEARCH[k][1]}" target="_blank" rel="noopener">${RESEARCH[k][0]}</a></li>`).join('')}</ul>`;
}

function shortDate(d) { return new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d); }
function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }
function signed(n) { return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`; }

const Body = {
  convertWeight(v, from, to) {
    if (from === to) return v;
    return Math.round((to === 'kg' ? v / 2.20462 : v * 2.20462) * 10) / 10;
  },
  convertLength(v, from, to) {
    if (from === to) return v;
    return Math.round((to === 'cm' ? v * 2.54 : v / 2.54) * 10) / 10;
  },
  lengthUnit() { return Storage.getSettings().units === 'kg' ? 'cm' : 'in'; },
  kg() { const s = Storage.getSettings(); return s.units === 'kg' ? s.bodyweight : s.bodyweight / 2.20462; },

  // Age is saved with the day it was entered, so it keeps up without a
  // full date of birth ever being stored or synced.
  age() {
    const s = Storage.getSettings();
    return s.age ? s.age + Math.floor(daysBetween(s.ageSetOn || isoDate(), isoDate()) / 365.25) : null;
  },
  formatHeight() {
    const { heightCm, units } = Storage.getSettings();
    if (units === 'kg') return `${Math.round(heightCm)} cm`;
    const inches = Math.round(heightCm / 2.54);
    return `${Math.floor(inches / 12)} ft ${inches % 12} in`;
  },
  isComplete() {
    const s = Storage.getSettings();
    return !!(s.age && s.heightCm && Storage.getBody().weighIns.length);
  },

  weights() {
    const { units } = Storage.getSettings();
    return Storage.getBody().weighIns.map(w => ({ date: w.date, y: Body.convertWeight(w.v, w.u, units) }));
  },
  measures(site) {
    const u = Body.lengthUnit();
    return (Storage.getBody().measures[site] || []).map(m => ({ date: m.date, y: Body.convertLength(m.v, m.u, u) }));
  },

  // Percent of bodyweight gained or lost per week, from a straight line
  // through the last six weeks. Null until there's enough to trust.
  weeklyRate() {
    const pts = Body.weights().filter(p => p.date >= daysAgo(42));
    if (pts.length < 3 || daysBetween(pts[0].date, pts[pts.length - 1].date) < 14) return null;
    const xs = pts.map(p => daysBetween(pts[0].date, p.date) / 7);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    const slope = xs.reduce((a, x, i) => a + (x - mx) * (pts[i].y - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    return (slope / my) * 100;
  }
};

const Fuel = {
  averageSteps() {
    const days = Object.entries(Storage.getBody().steps).filter(([d]) => d >= daysAgo(14) && d < isoDate()).map(([, s]) => s.n);
    return days.length >= 3 ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null;
  },

  target() {
    const s = Storage.getSettings(), body = Storage.getBody();
    const kg = Body.kg(), m = s.heightCm / 100, bmi = kg / (m * m);
    const female = s.gender === 'female';
    const steps = Fuel.averageSteps();
    const sessions = Math.min(7, Consistency.sessionDates(Storage.getLogs()).filter(d => d > daysAgo(28)).length / 4);
    const resting = 10 * kg + 6.25 * s.heightCm - 5 * Body.age() + (female ? -161 : 5);
    const activity = 1.35 + Math.min(15000, steps ?? 5000) / 1000 * 0.02 + sessions * 0.02;
    const maintenance = resting * activity + body.kcalAdjust;

    const wanted = body.goal || 'maintain';
    const underweight = bmi < 18.5;
    const goal = wanted === 'lose' && underweight ? 'maintain' : wanted;
    const change = goal === 'build' ? maintenance * 0.10 : goal === 'lose' ? -Math.min(500, maintenance * 0.20) : 0;
    const floor = female ? 1200 : 1500;
    // Protein needs follow lean mass, so weight above a BMI of 27 isn't counted.
    const proteinKg = Math.min(kg, 27 * m * m);
    return {
      goal, underweight: wanted === 'lose' && underweight, steps, sessions, resting, activity,
      maintenance: Math.round(maintenance / 10) * 10,
      kcal: Math.max(floor, Math.round((maintenance + change) / 10) * 10),
      protein: Math.round(proteinKg * (goal === 'lose' ? 2.0 : 1.6) / 5) * 5,
      adjust: body.kcalAdjust
    };
  },

  // What the scale says about the target: on track, or change it by 150.
  check(goal) {
    const rate = Body.weeklyRate();
    if (rate === null) return null;
    const pace = `${Math.abs(rate).toFixed(1)}% of your bodyweight a week`;
    const moving = Math.abs(rate) < 0.05 ? 'Your weight is steady.' : `You’re ${rate > 0 ? 'gaining' : 'losing'} ${pace}.`;
    const R = {
      build: rate > 0.6 ? [-150, 'That’s faster than muscle grows, so more of it will be fat.'] : rate < 0.1 ? [150, 'Muscle needs a little more to build with.'] : [0, 'That’s the pace to aim for.'],
      lose: rate < -1 ? [150, 'That’s fast enough to cost you muscle.'] : rate > -0.2 ? [-150, 'A slightly bigger gap should get it moving.'] : [0, 'That’s a pace that protects muscle.'],
      maintain: rate > 0.25 ? [-150, ''] : rate < -0.25 ? [150, ''] : [0, 'Right where it should be.']
    }[goal];
    const since = Storage.getBody().kcalAdjustedOn;
    const settling = since && daysBetween(since, isoDate()) < 14;
    return { text: `${moving} ${settling && R[0] ? 'Give your last change two weeks to show.' : R[1]}`.trim(), change: settling ? 0 : R[0] };
  },

  daysOnTarget(days) {
    const log = Storage.getBody().onTarget;
    return Array.from({ length: days }, (_, i) => daysAgo(i)).filter(d => log[d]).length;
  },

  // Waist against muscle: the honest way to see if a bulk is working.
  proof() {
    const change = site => {
      const pts = Body.measures(site);
      return pts.length > 1 ? { site, from: pts[0].date, by: Math.round((pts[pts.length - 1].y - pts[0].y) * 10) / 10 } : null;
    };
    const waist = change('Waist');
    const muscle = Storage.getBody().tracked.filter(s => s !== 'Waist' && s !== 'Hips').map(change).filter(Boolean).sort((a, b) => b.by - a.by)[0];
    return waist && muscle ? { waist, muscle } : null;
  }
};

/* ---------------- FIRST-TIME QUESTIONS ---------------- */
let bodyAskReady = false;
function askForBodyIfMissing() {
  if (!bodyAskReady || !Storage.hasAnyProfile() || Body.isComplete()) return;
  if ($('.sheet-overlay') || $('#workoutModeOverlay') || $('#profilePanel').style.display !== 'none') return;
  openBodySetup({ required: true, onDone: renderActiveTab });
}

function openBodySetup({ required = false, onDone } = {}) {
  const s = Storage.getSettings(), body = Storage.getBody();
  const metric = s.units === 'kg';
  const inches = s.heightCm ? Math.round(s.heightCm / 2.54) : null;
  const knownWeight = body.weighIns.length || s.bodyweight !== 180 ? s.bodyweight : '';
  const overlay = openSheetModal('About you', (el, close) => {
    el.innerHTML = `
      <p class="helper-text">Used for your calorie target and strength levels. You can change it later in Settings.</p>
      <form id="bodyForm" novalidate>
        <div class="row">
          <div><label for="bsAge">Age</label><input id="bsAge" type="number" inputmode="numeric" value="${Body.age() || ''}"></div>
          <div><label for="bsWeight">Weight, ${s.units}</label><input id="bsWeight" type="number" inputmode="decimal" step="any" value="${knownWeight}"></div>
        </div>
        <div class="row">
          ${metric
            ? `<div><label for="bsCm">Height, cm</label><input id="bsCm" type="number" inputmode="numeric" value="${s.heightCm ? Math.round(s.heightCm) : ''}"></div>`
            : `<div><label for="bsFt">Height, feet</label><input id="bsFt" type="number" inputmode="numeric" value="${inches ? Math.floor(inches / 12) : ''}"></div>
               <div><label for="bsIn">and inches</label><input id="bsIn" type="number" inputmode="numeric" value="${inches ? inches % 12 : ''}"></div>`}
        </div>
        <label class="spaced">Sex, for the calorie equation and strength levels</label>
        <div class="segmented" id="bsSex">${[['female', 'Female'], ['male', 'Male']].map(([k, l]) => `<button type="button" data-v="${k}" class="${(body.weighIns.length || s.heightCm) && s.gender === k ? 'active' : ''}">${l}</button>`).join('')}</div>
        <label class="spaced">Goal</label>
        <div class="segmented" id="bsGoal">${Object.entries(GOALS).map(([k, l]) => `<button type="button" data-v="${k}" class="${body.goal === k ? 'active' : ''}">${l}</button>`).join('')}</div>
        <p class="form-error" id="bsError" role="alert"></p>
        <button class="btn btn-primary btn-big" type="submit">Save</button>
      </form>`;
    ['#bsSex', '#bsGoal'].forEach(id => $all(`${id} button`, el).forEach(b => b.onclick = () => {
      $all(`${id} button`, el).forEach(x => x.classList.toggle('active', x === b));
    }));
    $('#bodyForm', el).onsubmit = (e) => {
      e.preventDefault();
      const num = id => Number($(id, el)?.value) || 0;
      const age = Math.round(num('#bsAge')), weight = num('#bsWeight');
      const heightCm = metric ? num('#bsCm') : (num('#bsFt') * 12 + num('#bsIn')) * 2.54;
      const sex = $('#bsSex .active', el)?.dataset.v, goal = $('#bsGoal .active', el)?.dataset.v;
      const kg = Body.convertWeight(weight, s.units, 'kg');
      const error = age < 13 || age > 100 ? 'Enter an age between 13 and 100.'
        : kg < 25 || kg > 350 ? `Check your weight. It should be in ${s.units}.`
        : heightCm < 100 || heightCm > 250 ? 'Check your height.'
        : !sex ? 'Pick female or male.' : !goal ? 'Pick a goal.' : '';
      if (error) { $('#bsError', el).textContent = error; return; }
      Storage.saveSettings({ age, ageSetOn: isoDate(), heightCm: Math.round(heightCm * 10) / 10, gender: sex });
      if (weight !== s.bodyweight || !body.weighIns.length) Storage.setBodyweight(weight);
      if (goal !== body.goal) Storage.updateBody(b => { b.goal = goal; });
      pushImmediate();
      close();
      onDone?.();
      if (required && sex === 'female' && !Storage.getPrivate().cycle) openCycleSetup({ first: true });
    };
  });
  if (required) {
    overlay.onclick = null;
    $('.sheet-close', overlay).remove();
  }
}

/* ---------------- FUEL TAB ---------------- */
function geminiBoxHTML(res) {
  if (!res.ok) return `<p class="helper-text">${escapeHtml(res.message)}</p>`;
  return `<div class="ai-answer">
    <p>${escapeHtml(res.text).replace(/\n+/g, '<br>')}</p>
    ${res.sources.length ? `<ul class="source-list">${res.sources.slice(0, 6).map(w => `<li><a href="${encodeURI(decodeURI(w.uri)).replace(/"/g, '%22')}" target="_blank" rel="noopener">${escapeHtml(w.title || 'Source')}</a></li>`).join('')}</ul>` : ''}
    <div class="search-slot"></div>
    <p class="helper-text">Written by Gemini${res.sources.length ? ' from a Google search' : ' without a web search, so it has no links to check'}. It can be wrong.</p>
  </div>`;
}
// Google asks for its search suggestions to be shown as sent. They're
// someone else's HTML, so they go in a sandboxed frame.
function showGemini(slot, res) {
  slot.innerHTML = geminiBoxHTML(res);
  if (!res.searchHtml) return;
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
  f.title = 'Google Search suggestions';
  f.srcdoc = `<base target="_blank">${res.searchHtml}`;
  $('.search-slot', slot).appendChild(f);
}
async function runGemini(btn, slot, ask) {
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Asking Gemini…';
  const res = await ask();
  btn.disabled = false; btn.textContent = label;
  if (slot.isConnected) showGemini(slot, res);
}

function weightWord(kg) {
  return Storage.getSettings().units === 'kg' ? `${kg.toFixed(1)} kg` : `${(kg * 2.20462).toFixed(1)} lb`;
}

function goalStoryHTML(t) {
  const s = Storage.getSettings(), u = s.units;
  if (t.goal === 'build') {
    const lo = Math.round(s.bodyweight * 0.0025 * 12), hi = Math.round(s.bodyweight * 0.005 * 12);
    const p = Fuel.proof(), lu = Body.lengthUnit();
    return `<h3>Growing without the belly</h3>
      <p>${s.gender === 'female'
        ? 'Women gain real muscle from lifting: 24 trials found big jumps in strength and a clear increase in muscle size.'
        : `Men in lifting trials gained about ${weightWord(1.53)} of muscle on average, in studies from 2 weeks to a year long.`}
        Gaining weight quickly mostly adds fat, not extra muscle. In a small 8-week trial, lifters eating 15% extra gained more fat than those at maintenance and no clear extra muscle.</p>
      <p>So your target is only 10% over maintenance. At that pace the scale should rise about ${lo} to ${hi} ${u} in 12 weeks. A little fat can come along, but it stays small.</p>
      ${p ? `<p class="proof"><strong>Your proof so far</strong> Waist ${signed(p.waist.by)} ${lu}, ${p.muscle.site.toLowerCase()} ${signed(p.muscle.by)} ${lu} since ${shortDate(p.muscle.from > p.waist.from ? p.muscle.from : p.waist.from)}.</p>`
          : `<p><button class="text-btn" data-go="measure">Track your waist and arms</button> to see it for yourself. If your arms grow and your waist holds, it’s working.</p>`}`;
  }
  if (t.goal === 'lose') return `<h3>Losing fat, keeping muscle</h3>
      <p>Across studies, lifters in a calorie deficit gained about as much strength as those who weren’t. Muscle is where it costs you: gains stopped at a gap of around 500 kcal a day. Your target never cuts more than that, and the higher protein helps you hold on to what you’ve built.</p>`;
  return `<h3>Staying where you are</h3>
      <p>Eat at maintenance, keep the protein up and let the lifting do the work. Muscle comes more slowly than with a small surplus, but your weight stays put.</p>`;
}

function renderFuelTab() {
  const panel = $('#panel-fuel');
  if (!Body.isComplete()) {
    panel.innerHTML = `<div class="rest-day hero"><h2>First, a few numbers</h2><p>Your age, height and weight set your calorie target.</p><button class="btn btn-primary" id="fuelSetup">Add them</button></div>${Steps.sectionHTML()}`;
    $('#fuelSetup').onclick = () => openBodySetup({ onDone: renderActiveTab });
    Steps.wire(panel);
    return;
  }
  if (Body.age() < 18) {
    panel.innerHTML = `<div class="rest-day hero"><h2>Eat enough to grow</h2><p>These equations are for adults, so there’s no calorie target here until you’re 18. Regular meals with some protein in each cover what training needs. For a plan, ask a doctor or a sports dietitian.</p></div>${Steps.sectionHTML()}`;
    Steps.wire(panel);
    return;
  }

  const s = Storage.getSettings(), body = Storage.getBody(), t = Fuel.target(), check = Fuel.check(t.goal);
  const ateToday = !!body.onTarget[isoDate()];
  const onTarget = Fuel.daysOnTarget(7);
  panel.innerHTML = `
    <div class="pill-row" id="goalPick">${Object.entries(GOALS).map(([k, l]) => `<button data-v="${k}" class="builder-chip${(body.goal || 'maintain') === k ? ' selected' : ''}">${l}</button>`).join('')}</div>
    <section class="fuel-hero hero">
      <div class="hero-head"><h2>Daily target</h2>
      ${Plate.face(Array.from({ length: 7 }, (_, i) => (body.onTarget[daysAgo(6 - i)] ? 'on' : 'off')), onTarget, 'of 7 days', `${onTarget} of the last 7 days on target`)}</div>
      <div class="big-weight">${t.kcal.toLocaleString()}<small>kcal</small></div>
      <p>With at least ${t.protein} g of protein. ${t.goal === 'maintain' ? 'That holds your weight steady.' : `Maintenance is about ${t.maintenance.toLocaleString()}.`}</p>
      ${t.underweight ? '<p class="warn-text">You’re already light for your height, so this holds your weight instead of cutting it.</p>' : ''}
      <button class="btn btn-big${ateToday ? '' : ' btn-primary'} fuel-tick" id="ateBtn" aria-pressed="${ateToday}">${ateToday ? 'Ate on target today' : 'I ate on target today'}</button>
    </section>
    ${Food.sectionHTML(t)}
    ${check ? `<div class="notice"><p>${check.text}</p>${check.change ? `<button class="btn btn-sm" id="adjustBtn">${check.change > 0 ? 'Add' : 'Take off'} 150 kcal</button>` : ''}</div>`
            : '<p class="helper-text">Weigh in a few times over the next two weeks and this will correct itself to you.</p>'}
    ${Steps.sectionHTML()}
    <details class="fold food-fold" data-fold="Story"${state.openFolds['Story'] ? ' open' : ''}><summary>Why this amount works</summary><div class="fold-body"><section class="story">${goalStoryHTML(t)}</section></div></details>
    <details class="fold" data-fold="FoodAI"${state.openFolds['FoodAI'] ? ' open' : ''}><summary>Ask Gemini</summary><div class="fold-body">
    <div class="ask-row">
      <input id="mealLikes" maxlength="80" placeholder="Foods you like or avoid (optional)" aria-label="Foods you like or avoid">
      <button class="btn btn-sm" id="mealBtn">Plan a day of meals</button>
      <button class="btn btn-sm" id="fuelResearchBtn">Check the latest research</button>
    </div>
    <p class="helper-text">Gemini only gets the calorie and protein numbers, what you type here, and your goal. Not your name, weight or measurements.</p>
    <div id="fuelGemini"></div></div></details>
    <details class="fold fuel-how"><summary>How this is worked out</summary><div class="fold-body">
      <p>Your body burns about ${Math.round(t.resting).toLocaleString()} kcal at rest, from your age, height, weight and sex. Multiplied by ${t.activity.toFixed(2)} for ${t.steps ? `${t.steps.toLocaleString()} steps a day` : 'an assumed 5,000 steps a day'} and ${t.sessions.toFixed(1)} sessions a week${t.adjust ? `, then ${signed(t.adjust)} kcal from your weigh-ins` : ''}, that’s about ${t.maintenance.toLocaleString()} to stay the same.</p>
      <p>The resting part is within 10% for about 8 in 10 people, and activity is a rougher guess, which is why your weigh-ins matter more than the formula.</p>
      <p>Not for use while pregnant or breastfeeding, or with a condition that affects how you eat. Ask your doctor instead. If tracking food makes eating stressful, skip this page.</p>
      ${researchListHTML(['mifflin', 'morton', t.goal === 'lose' ? 'murphy' : 'iraki', ...(t.goal === 'build' ? ['helms', s.gender === 'female' ? 'hagstrom' : 'benito'] : []), 'steps'])}
    </div></details>`;

  $all('#goalPick button').forEach(b => b.onclick = () => { Storage.updateBody(x => { x.goal = b.dataset.v; }); renderFuelTab(); });
  const adjust = $('#adjustBtn');
  if (adjust) adjust.onclick = () => {
    Storage.updateBody(b => { b.kcalAdjust = Math.max(-600, Math.min(600, b.kcalAdjust + check.change)); b.kcalAdjustedOn = isoDate(); });
    toast('Target updated.');
    renderFuelTab();
  };
  $('#ateBtn').onclick = () => {
    Storage.updateBody(b => { b.onTarget = { ...b.onTarget }; if (ateToday) delete b.onTarget[isoDate()]; else b.onTarget[isoDate()] = true; });
    const n = Fuel.daysOnTarget(7);
    if (!ateToday) toast(n === 7 ? 'Seven days straight. That’s what progress is made of.' : `${n} of the last 7 days on target.`);
    renderFuelTab();
  };
  $all('.fold[data-fold]', panel).forEach(d => d.addEventListener('toggle', () => { state.openFolds[d.dataset.fold] = d.open; }));
  $all('[data-go]', panel).forEach(b => b.onclick = () => switchTab(b.dataset.go));
  Steps.wire(panel);
  Food.wire(panel, renderFuelTab);
  $('#mealBtn').onclick = e => runGemini(e.target, $('#fuelGemini'), () => AI.mealIdeas(t.kcal, t.protein, $('#mealLikes').value.trim()));
  $('#fuelResearchBtn').onclick = e => runGemini(e.target, $('#fuelGemini'), () => AI.askResearch({
    build: 'What does the latest research say about how large a calorie surplus resistance-trained adults should eat to gain muscle with little fat, and how much protein?',
    lose: 'What does the latest research say about how large a calorie deficit resistance-training adults can use while keeping muscle, and how much protein?',
    maintain: 'What does the latest research say about gaining muscle and losing fat at the same time while eating at maintenance calories?'
  }[t.goal]));
}

/* ---------------- MEASUREMENTS TAB ---------------- */
function renderMeasureTab() {
  const panel = $('#panel-measure');
  const { units } = Storage.getSettings();
  const body = Storage.getBody(), pts = Body.weights(), lu = Body.lengthUnit();
  const last = pts[pts.length - 1];
  const change = pts.length > 1 ? Math.round((last.y - pts[0].y) * 10) / 10 : 0;
  panel.innerHTML = `
    <section class="trend hero">
      <h2>Bodyweight</h2>
      ${last ? `<div class="big-weight">${last.y}<small>${units}</small></div><p>${pts.length > 1 ? `${change === 0 ? 'No change' : `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} ${units}`} since ${shortDate(pts[0].date)}.` : `Weighed ${last.date === isoDate() ? 'today' : shortDate(last.date)}.`}</p>` : ''}
      <div id="weightChart"></div>
      <form class="inline-form" id="weighForm"><input type="number" inputmode="decimal" step="any" id="weighInput" placeholder="Today’s weight, ${units}" aria-label="Today’s weight in ${units}"><button class="btn btn-primary">Save</button></form>
      <p class="helper-text">Same time of day works best, such as mornings before breakfast.</p>
    </section>
    <div class="section-head"><h3>Muscles and waist</h3><button class="text-btn" id="pickSites">Choose</button></div>
    <div class="ex-list">${body.tracked.length ? body.tracked.map(site => {
      const m = Body.measures(site), end = m[m.length - 1];
      const by = m.length > 1 ? Math.round((end.y - m[0].y) * 10) / 10 : null;
      return `<button class="ex-item" data-site="${site}">
        <span class="ex-item-main"><strong>${site}</strong><span>${end ? `Measured ${shortDate(end.date)}` : 'Not measured yet'}</span></span>
        ${Charts.spark(m.map(p => p.y))}
        <span class="ex-item-target"><strong>${end ? `${end.y} ${lu}` : 'Add'}</strong><span>${by === null ? '' : by === 0 ? 'no change' : `${signed(by)} ${lu}`}</span></span>
      </button>`;
    }).join('') : '<p class="empty-state">Choose the muscles you want to follow.</p>'}</div>
    <p class="helper-text">Every 2 to 4 weeks is enough. ${Cloud.linked() ? 'Only your login can open this and the foods you log.' : 'If you use GitHub sync, this and the foods you log are saved in the same Gist as your workouts, which anyone sharing that account can open. A login in Settings keeps it private.'}</p>
    ${Storage.getSettings().gender === 'female' ? rowsHTML([['openCycle', 'Cycle', Cycle.isOn() ? 'On' : 'Set it up']]) : ''}`;
  if ($('#openCycle')) $('#openCycle').onclick = () => switchTab('cycle');
  Charts.mountLine($('#weightChart'), pts, { unit: units, label: 'Bodyweight', minStep: 0.5, empty: 'Add your weight to start the line.', one: 'One more weigh-in and your line starts here.' });
  $('#weighForm').onsubmit = e => {
    e.preventDefault();
    const v = Number($('#weighInput').value);
    if (!(v > 0)) { toast('Enter your weight first.'); return; }
    Storage.setBodyweight(v);
    toast('Weight saved.');
    renderMeasureTab();
  };
  $all('[data-site]', panel).forEach(b => b.onclick = () => openMeasureSheet(b.dataset.site));
  $('#pickSites').onclick = () => {
    const sheet = openSheetModal('What do you want to measure?', el => {
      el.innerHTML = `<div class="builder-chip-group">${Object.keys(MEASURE_SITES).map(s => `<button class="builder-chip${body.tracked.includes(s) ? ' selected' : ''}" aria-pressed="${body.tracked.includes(s)}">${s}</button>`).join('')}</div>
        <p class="helper-text">Keep the waist on if you’re building. It shows whether the weight is going to the right places.</p>
        <div class="sheet-actions"><button class="btn btn-primary btn-big">Done</button></div>`;
      $all('.builder-chip', el).forEach(c => c.onclick = () => c.setAttribute('aria-pressed', c.classList.toggle('selected')));
      $('.btn', el).onclick = () => {
        const chosen = $all('.builder-chip.selected', el).map(c => c.textContent);
        Storage.updateBody(b => { b.tracked = chosen; });
        sheet.remove();
        renderMeasureTab();
      };
    });
  };
}

function openMeasureSheet(site) {
  const lu = Body.lengthUnit(), pts = Body.measures(site);
  openSheetModal(site, (el, close) => {
    el.innerHTML = `
      <p class="helper-text">${MEASURE_SITES[site]}</p>
      <form class="inline-form"><input type="number" inputmode="decimal" step="any" placeholder="${pts.length ? `Last ${pts[pts.length - 1].y} ${lu}` : `Size in ${lu}`}" aria-label="${site} in ${lu}"><button class="btn btn-primary">Save</button></form>
      <div class="sheet-chart"></div>`;
    $('form', el).onsubmit = e => {
      e.preventDefault();
      const v = Number($('input', el).value);
      if (!(v > 0)) { toast('Enter a size first.'); return; }
      Storage.addMeasure(site, v, lu);
      close();
      toast(`${site} saved.`);
      renderMeasureTab();
    };
    if (pts.length) Charts.mountLine($('.sheet-chart', el), pts, { unit: lu, label: site, minStep: 0.2, one: 'One more measurement and the line starts here.' });
  });
}
