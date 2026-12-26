/* ============================================================
   RANKS — Bronze to Grandmaster, on the Strength screen
   ------------------------------------------------------------
   A rank is an estimate of how many adults of your sex, age and
   weight you out-lift. Nobody has tested the general public on
   these lifts, so the estimate blends two groups:

     people who strength train   how many: CDC survey, by age and sex
                                 how strong: Strength Level's lifters
     everyone else               how strong: untrained adults, tested
                                 on a chest press (Stanelle 2021)

   Only the chest press was measured in untrained people. The other
   lifts assume they trail lifters by the same amount there. The
   sources are linked on the screen, and README has the checks.
   ============================================================ */

// `from` is the share of adults you need to out-lift.
const RANKS = [
  { name: 'Bronze', from: 0, fill: '#C07A42', edge: '#6E3E1B' },
  { name: 'Silver', from: 40, fill: '#BCC5CC', edge: '#5F6A73' },
  { name: 'Gold', from: 60, fill: '#EBBB3F', edge: '#7D5A0C' },
  { name: 'Platinum', from: 75, fill: '#7FD6CB', edge: '#1F655D' },
  { name: 'Diamond', from: 88, fill: '#7DB2FF', edge: '#1F4B8F' },
  { name: 'Master', from: 95, fill: '#B07CF0', edge: '#4E2488' },
  { name: 'Grandmaster', from: 99, fill: '#EE5548', edge: '#7A1710' }
];

const RANK_LIFTS = { Squat: 'Squat', Bench: 'Bench press', Deadlift: 'Deadlift', OHP: 'Overhead press', Row: 'Barbell row' };

// Lifters' one-rep maxes: √(max in lb) = mid + perWeight × ln(bodyweight ÷ ref) + spread × z.
// Fitted to Strength Level's 5, 20, 50, 80 and 95% marks for light, middle
// and heavy bodyweights, and within 1 lb of every one of them.
const LIFTER_MAXES = {
  male: { ref: 180, Squat: [17.26, 8.41, 2.58], Bench: [14.83, 7.15, 2.17], Deadlift: [18.65, 8.37, 2.72], OHP: [11.84, 5.93, 1.94], Row: [14.08, 6.81, 2.23] },
  female: { ref: 140, Squat: [12.86, 4.51, 2.58], Bench: [10.40, 4.16, 2.29], Deadlift: [14.01, 4.39, 2.65], OHP: [8.36, 3.06, 1.82], Row: [9.84, 2.72, 2.07] }
};
// Untrained adults on that same scale. Men pressed 70.1 ± 18.1 kg at 96.5 kg
// bodyweight, women 33.3 ± 8.3 kg at 79.3 kg.
const UNTRAINED = { male: { mean: -1.65, sd: 0.74 }, female: { mean: -1.20, sd: 0.47 } };
// Share who do muscle-strengthening at least twice a week. The survey groups
// ages 18-44, 45-64 and 65+; these are the middles, so a birthday never jumps.
const TRAINING_SHARE = { male: [[31, 0.445], [55, 0.299], [75, 0.220]], female: [[31, 0.341], [55, 0.238], [75, 0.172]] };
// Bench press for bodyweight against under-40s, from the Cooper Clinic norms.
const AGE_STRENGTH = [[35, 1], [45, 0.85], [55, 0.75], [65, 0.70]];

// Share of a normal distribution below z (Abramowitz and Stegun 7.1.26).
function normalBelow(z) {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  const tail = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x) / 2;
  return z > 0 ? 1 - tail : tail;
}

// Reads a value off a list of [age, value], in a straight line between points.
function atAge(list, age) {
  if (!age || age <= list[0][0]) return list[0][1];
  const i = list.findIndex(([a]) => a >= age);
  if (i === -1) return list[list.length - 1][1];
  const [a0, v0] = list[i - 1], [a1, v1] = list[i];
  return v0 + ((age - a0) / (a1 - a0)) * (v1 - v0);
}

const Ranks = {
  // Who someone is compared with.
  person() {
    const s = Storage.getSettings();
    return { sex: s.gender === 'female' ? 'female' : 'male', age: Body.age(), lb: Body.kg() * 2.20462 };
  },
  trainingShare({ sex, age }) { return atAge(TRAINING_SHARE[sex], age); },
  ageFactor(age) { return atAge(AGE_STRENGTH, age); },

  zFor(lift, maxLb, who) {
    const t = LIFTER_MAXES[who.sex], [mid, perWeight, spread] = t[lift];
    return (Math.sqrt(maxLb / Ranks.ageFactor(who.age)) - mid - perWeight * Math.log(who.lb / t.ref)) / spread;
  },
  publicBelow(z, who) {
    const share = Ranks.trainingShare(who), u = UNTRAINED[who.sex];
    return 100 * (share * normalBelow(z) + (1 - share) * normalBelow((z - u.mean) / u.sd));
  },
  // The one-rep max, in lb, that out-lifts `pct` percent of the public.
  maxFor(lift, pct, who) {
    let lo = -6, hi = 6;
    for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (Ranks.publicBelow(m, who) < pct) lo = m; else hi = m; }
    const t = LIFTER_MAXES[who.sex], [mid, perWeight, spread] = t[lift];
    return Math.max(0, mid + perWeight * Math.log(who.lb / t.ref) + spread * hi) ** 2 * Ranks.ageFactor(who.age);
  },
  levelFor(pct) { return RANKS.reduce((best, r, i) => (pct >= r.from ? i : best), 0); },

  // Which of the five lifts an exercise counts toward, or null.
  liftOf(ex) { return ex.standardLift || Exercises.get(Exercises.idOf(ex))?.standardLift || null; },

  // Best estimated max per lift in the profile's unit, from every log, even
  // for exercises no longer in the plan. A typed-in max counts if it's higher.
  bests() {
    const s = Storage.getSettings(), ix = Exercises.index(), logs = Storage.getLogs();
    const slots = new Map();
    Object.values(Storage.getPlan().days).flat().forEach(e => {
      if (!e) return;
      const id = ix.idOf(e), known = slots.get(id);
      slots.set(id, { unit: e.unit || known?.unit, standardLift: e.standardLift || known?.standardLift });
    });
    const best = {};
    Object.keys(RANK_LIFTS).forEach(lift => { if (s.manualLifts?.[lift] > 0) best[lift] = { max: s.manualLifts[lift], typed: true }; });
    logs.forEach(l => (l.exercises || []).forEach(e => {
      const id = ix.idOf(e), lift = slots.get(id)?.standardLift || ix.get(id)?.standardLift;
      if (!RANK_LIFTS[lift]) return;
      (e.sets || []).map(Progression.normalizeSetForProgression).forEach(set => {
        // High-rep sets make the estimate run high, so reps past 12 add nothing.
        const raw = Progression.estimateOneRM(Number(set.weight), Math.min(12, Number(set.reps)));
        const max = Body.convertWeight(raw, slots.get(id)?.unit || s.units, s.units);
        if (max > (best[lift]?.max || 0)) best[lift] = { max, set, unit: slots.get(id)?.unit || s.units, date: l.date };
      });
    }));
    return best;
  },

  // Everything the screens need. `lifts` holds only lifts with a number.
  summary() {
    const who = Ranks.person(), { units } = Storage.getSettings(), bests = Ranks.bests();
    const lifts = Object.keys(RANK_LIFTS).filter(k => bests[k]).map(lift => {
      const b = bests[lift], z = Ranks.zFor(lift, Body.convertWeight(b.max, units, 'lb'), who);
      const pct = Ranks.publicBelow(z, who), level = Ranks.levelFor(pct), next = RANKS[level + 1] || null;
      const need = next && Math.ceil(Ranks.maxFor(lift, next.from, who) / (units === 'kg' ? 2.20462 : 1));
      return { lift, name: RANK_LIFTS[lift], ...b, pct, lifters: 100 * normalBelow(z), level, next, need, toNext: next && Math.max(1, Math.ceil(need - b.max)) };
    });
    const pct = lifts.length ? lifts.reduce((a, l) => a + l.pct, 0) / lifts.length : 0;
    return { who, units, lifts, pct, level: Ranks.levelFor(pct) };
  },

  percent(p) { return `${Math.max(1, Math.min(99, Math.floor(p)))}%`; },
  people({ sex }) { return sex === 'female' ? 'women' : 'men'; },

  // A plate in the rank's metal, with one bolt for each rank earned.
  plate(level, size, label = '') {
    const r = RANKS[level];
    const bolts = Array.from({ length: level + 1 }, (_, i) => {
      const a = (i / (level + 1)) * 2 * Math.PI - Math.PI / 2;
      return `<circle cx="${(50 + 34 * Math.cos(a)).toFixed(1)}" cy="${(50 + 34 * Math.sin(a)).toFixed(1)}" r="4.6" fill="${r.edge}"/>`;
    }).join('');
    return `<svg class="rank-plate" viewBox="0 0 100 100" width="${size}" height="${size}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
      <circle cx="50" cy="50" r="47" fill="${r.fill}" stroke="${r.edge}" stroke-width="4"/>
      <circle cx="50" cy="50" r="21" fill="none" stroke="${r.edge}" stroke-width="3"/>${bolts}
      <circle cx="50" cy="50" r="8" fill="${r.edge}"/>
    </svg>`;
  }
};

function renderStatsTab() {
  const s = Storage.getSettings(), panel = $('#panel-stats');
  const { who, units, lifts, pct, level } = Ranks.summary();
  const people = Ranks.people(who), share = Math.round(Ranks.trainingShare(who) * 100);
  const closest = lifts.filter(l => l.next).sort((a, b) => a.toNext / a.max - b.toNext / b.max)[0];
  const missing = Object.keys(RANK_LIFTS).filter(k => !lifts.some(l => l.lift === k));
  const input = (lift, value = '') => `<input type="number" inputmode="decimal" min="0" placeholder="Enter your best single, ${units}" aria-label="Your best single, ${RANK_LIFTS[lift]}" value="${value}" data-lift="${lift}" class="manual-lift-input">`;

  panel.innerHTML = `
    <section class="hero rank-hero">
      ${lifts.length ? `
        <div class="hero-head"><h2>Your strength rank</h2>${Ranks.plate(level, 84)}</div>
        <div class="big-word tier-word">${RANKS[level].name}</div>
        <p>Stronger than an estimated ${Ranks.percent(pct)} of ${people} your age and weight, averaged over ${lifts.length} of 5 lifts.</p>
        ${closest ? `<p class="rank-closest">Closest step up: ${closest.toNext} ${units} more on your ${closest.name.toLowerCase()} max makes that lift ${closest.next.name}.</p>` : ''}`
      : `<h2>No rank yet</h2><p>Log a squat, bench press, deadlift, overhead press or barbell row, or enter your best below.</p>`}
    </section>
    <div class="tier-list">
      ${lifts.map(l => {
        const from = RANKS[l.level].from, to = l.next ? l.next.from : 100;
        return `<div class="rank-row">
          ${Ranks.plate(l.level, 44)}
          <div>
            <div class="tier-top"><strong>${l.name}</strong><span>${RANKS[l.level].name}</span></div>
            <div class="muscle-bar-track"><div class="muscle-bar-fill" style="width:${l.next ? Math.max(3, Math.min(100, ((l.pct - from) / (to - from)) * 100)) : 100}%"></div></div>
            <div class="tier-bottom"><span>Max ${l.typed ? '' : 'about '}${Math.round(l.max)} ${units}</span><span>${l.next ? `${l.toNext} ${units} to ${l.next.name}` : 'Top rank'}</span></div>
            <p class="rank-versus">Beats about ${Ranks.percent(l.pct)} of ${people}, and ${Ranks.percent(l.lifters)} of ${people} who lift.</p>
            ${l.typed ? input(l.lift, l.max) : `<p class="rank-versus">From ${l.set.weight} ${l.unit} × ${l.set.reps} on ${shortDate(l.date)}.</p>`}
          </div>
        </div>`;
      }).join('')}
      ${missing.map(k => `<div class="rank-row unranked"><span class="rank-blank"></span><div><div class="tier-top"><strong>${RANK_LIFTS[k]}</strong><span>Not ranked</span></div>${input(k)}</div></div>`).join('')}
    </div>
    <button class="link-row" id="statEdit"><span>Compared with ${people}${who.age ? ` aged ${who.age}` : ''} at ${s.bodyweight} ${units}. Change</span></button>
    <details class="fold" data-fold="Ranks"${state.openFolds['Ranks'] ? ' open' : ''}><summary>All seven ranks</summary><div class="fold-body rank-ladder">
      ${RANKS.map((r, i) => `<div class="${lifts.length && i === level ? 'now' : ''}">${Ranks.plate(i, 34)}<strong>${r.name}</strong><span>${r.from ? `Beats ${r.from}%` : 'Everyone starts here'}</span></div>`).reverse().join('')}
    </div></details>
    <details class="fold" data-fold="RankSources"${state.openFolds['RankSources'] ? ' open' : ''}><summary>Who you’re compared with</summary><div class="fold-body rank-how">
      <p>This is an estimate. Nobody has tested the general public on these lifts, so it combines what has been measured.</p>
      <p>About ${share}% of US ${people} your age do strength training twice a week. They’re treated as being as strong as the ${people} who log lifts on Strength Level, which is a tougher crowd than most.</p>
      <p>Everyone else is treated as being as strong as untrained adults in a lab study of 147 people. That study tested a chest press machine, so the other four lifts assume the same gap.</p>
      <p>${who.age > 35 ? 'Your age is allowed for, using how bench press changes with age at one large clinic. ' : ''}${who.age && who.age < 18 ? 'The numbers are for adults, so they’re a tough comparison under 18. ' : ''}The top ranks are more reliable than the lower ones, where the estimate is probably generous.</p>
      ${researchListHTML(['cdcStrength', 'strengthLevel', 'untrained', 'cooper'])}
    </div></details>
    <div class="section-head"><h3>Weekly sets per muscle</h3></div>
    <div id="volumeRows" class="meter-list"></div>
    <p class="helper-text">Based on your plan and general effective-volume ranges. A guide, not a rule.</p>`;

  $('#statEdit').onclick = () => openBodySetup({ onDone: renderActiveTab });
  $all('details[data-fold]', panel).forEach(d => d.ontoggle = () => { state.openFolds[d.dataset.fold] = d.open; });
  $all('.manual-lift-input', panel).forEach(el => {
    el.onchange = () => {
      Storage.saveSettings({ manualLifts: { ...(Storage.getSettings().manualLifts || {}), [el.dataset.lift]: Math.max(0, Number(el.value) || 0) } });
      renderStatsTab();
    };
  });

  const volumes = Volume.weeklySetsByMuscle(Storage.getPlan());
  $('#volumeRows').innerHTML = MUSCLES.map(m => {
    const sets = volumes[m] || 0, status = Volume.classify(m, sets);
    return `<div class="meter-row"><span>${m}</span>${Charts.bar(sets, VOLUME_LANDMARKS[m].mrv, status.color)}<span class="meter-value" title="${status.label}">${sets}<small>${status.short}</small></span></div>`;
  }).join('');
}
