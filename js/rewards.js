/* ============================================================
   REWARDS — real-life prizes, earned by keeping to your own plan
   ------------------------------------------------------------
   A finished week is worth the same to everyone, however many
   workouts are in their plan, and extra workouts earn nothing. So
   there's never a reason here to train more, or to skip a rest.

   Each person has one card (`rewards` in their profile) that only
   they write and the other person can read. It holds counts and
   prizes, never weights or a reason for resting.
   ============================================================ */

const REWARD_WEEK = 10;      // points for a finished week
const REWARD_TOGETHER = 5;   // added for each person when both finish
const PRIZE_SIZES = [
  { cost: 15, name: 'Small', time: 'about a week' },
  { cost: 45, name: 'Medium', time: 'about 3 weeks' },
  { cost: 90, name: 'Big', time: 'about 6 weeks' }
];
const PRIZE_IDEAS = ['Massage', 'Pick dinner', 'Breakfast in bed', 'Date night', 'Pick the movie', 'A lie-in'];

const Rewards = {
  points(week) {
    if (!week?.planned) return 0;
    if (!week.finished) return Math.round(REWARD_WEEK * Math.min(1, week.kept / week.planned));
    return REWARD_WEEK + (week.together ? REWARD_TOGETHER : 0);
  },

  balance(card) {
    const earned = Object.values(card.weeks).reduce((a, w) => a + Rewards.points(w), 0);
    return Math.max(0, earned - card.claims.reduce((a, c) => a + c.cost, 0));
  },

  mine() { return Storage.rewardCards()[Profiles.activeName()] || Storage.emptyRewards(); },
  others() { return Object.entries(Storage.rewardCards()).filter(([n]) => n !== Profiles.activeName()).map(([name, card]) => ({ name, card })); },
  thisWeek(card) { return card.weeks[mondayOf(isoDate())] || null; },

  // How one of your own weeks stands. `was` is what's saved for it already.
  weekFor(monday, was, logs) {
    const current = monday === mondayOf(isoDate()), next = shiftDays(monday, 7);
    const first = logs.reduce((a, l) => (l.date < a ? l.date : a), isoDate());
    const inPlan = Scheduler.weekAt(monday).filter(d => (d.exercises || []).length && d.date >= first).length;
    // Adding a day to the plan can't undo a week, and a past week keeps the
    // plan it had at the time.
    const planned = !was?.planned ? inPlan : current && inPlan ? Math.min(was.planned, inPlan) : was.planned;
    if (!planned) return null;
    const days = new Set([...logs.map(l => l.date), ...Object.keys(Storage.getRestDays())].filter(d => d >= monday && d < next));
    let kept = Math.min(planned, days.size);
    if (!current) kept = Math.max(kept, Math.min(planned, was?.kept || 0));
    const finished = kept >= planned || (!current && (!!was?.finished || Consistency.streak(logs).frozenWeek === monday));
    return { planned, kept, finished, together: finished && !!was?.together };
  },

  // Brings your card up to date with your logs. Saved without marking
  // anything as changed: it can be worked out again at any time, and a
  // phone that has only been opened must fetch before it sends.
  refresh() {
    if (!Profiles.activeName()) return;
    const card = Rewards.mine(), logs = Storage.getLogs(), others = Rewards.others();
    const now = mondayOf(isoDate()), before = JSON.stringify(card.weeks);
    const started = Object.keys(card.weeks).sort()[0] || now;
    // The last few weeks too, for workouts that arrive late from another phone.
    for (let w = [started, shiftDays(now, -28)].sort()[1]; w <= now; w = shiftDays(w, 7)) {
      const week = Rewards.weekFor(w, card.weeks[w], logs);
      if (week) card.weeks[w] = week;
    }
    Object.entries(card.weeks).forEach(([w, week]) => {
      if (week.finished && others.some(o => o.card.weeks[w]?.finished)) week.together = true;
    });
    if (JSON.stringify(card.weeks) !== before) Storage.saveRewards(card, { quiet: true });
  },

  claim(prize) {
    const card = Rewards.mine();
    if (Rewards.balance(card) < prize.cost) return false;
    card.claims.push({ id: uid(), prizeId: prize.id, title: prize.title, cost: prize.cost, at: isoDate(), gotAt: null });
    Storage.saveRewards(card);
    return true;
  },

  // The bar only balances when both sides are loaded: your week on the
  // left, theirs on the right, one plate for each planned workout.
  barSVG(mine, theirs, label) {
    const colors = ['red', 'blue', 'yellow', 'green', 'white'];
    const side = (week, dir) => {
      const n = Math.min(week?.planned || 0, 7), each = Math.min(25, 120 / Math.max(n, 1));
      return Array.from({ length: n }, (_, i) => {
        const h = 104 - i * 9, w = each - 3, x = dir < 0 ? 122 - (i + 1) * each + 1.5 : 228 + i * each + 1.5;
        const on = i < week.kept || week.finished;
        return `<rect x="${x}" y="${56 - h / 2}" width="${w}" height="${h}" rx="4.5" ${on ? `class="plate-in${dir < 0 ? ' from-left' : ''}" style="animation-delay:${i * 60}ms" fill="var(--plate-${colors[i % 5]})"` : 'class="plate-empty"'}/>`;
      }).join('');
    };
    return `<svg class="reward-bar" viewBox="0 0 350 112" role="img" aria-label="${label}">
      <rect x="0" y="50" width="350" height="12" rx="3" fill="var(--bar)"/>
      <rect x="123" y="52" width="104" height="8" fill="var(--bar)"/>
      <rect x="122" y="41" width="8" height="30" rx="2.5" fill="var(--bar-dark)"/><rect x="220" y="41" width="8" height="30" rx="2.5" fill="var(--bar-dark)"/>
      ${side(mine, -1)}${side(theirs, 1)}
    </svg>`;
  },

  progress(week) { return !week ? 'Nothing planned yet' : week.finished ? 'Week finished' : `${week.kept} of ${countOf(week.planned, 'workout')}`; },

  // On Today: a prize the other person is waiting for, or how the week
  // stands once today is done.
  rowHTML(todayDone) {
    const waiting = Rewards.others().flatMap(o => o.card.claims.filter(c => !c.gotAt).map(c => ({ name: o.name, title: c.title })));
    const card = Rewards.mine(), week = Rewards.thisWeek(card);
    const row = waiting.length
      ? [`${escapeHtml(waiting[0].name)} picked a reward`, `${escapeHtml(waiting[0].title)}${waiting.length > 1 ? ` and ${waiting.length - 1} more` : ''}`]
      : todayDone && week ? [`${countOf(Rewards.balance(card), 'point')} for rewards`, `${week.finished ? 'Week finished' : `${week.kept} of ${week.planned} this week`}`] : null;
    return row ? `<button class="recap-row" id="rewardsRow"><span><strong>${row[0]}</strong><span>${row[1]}</span></span>${icon('hold')}</button>` : '';
  }
};

function renderRewardsTab() {
  Rewards.refresh();
  const panel = $('#panel-rewards'), me = Profiles.activeName();
  const card = Rewards.mine(), balance = Rewards.balance(card), week = Rewards.thisWeek(card);
  const others = Rewards.others();
  const partner = others.find(o => Rewards.thisWeek(o.card)) || others[0] || null;
  const theirs = partner && Rewards.thisWeek(partner.card);
  const them = partner ? escapeHtml(partner.name) : '';

  const prizes = [{ name: me, card }, ...others].flatMap(o => o.card.prizes.map(p => ({ ...p, by: o.name }))).sort((a, b) => a.cost - b.cost);
  const waiting = [{ name: me, card }, ...others].flatMap(o => o.card.claims.filter(c => !c.gotAt).map(c => ({ ...c, by: o.name })));
  const got = card.claims.filter(c => c.gotAt).slice(-5).reverse();

  const line = !week ? 'Add workouts to your plan and finishing them earns points.'
    : week.finished && week.together ? `You both finished this week. That’s ${REWARD_WEEK + REWARD_TOGETHER} points each.`
    : week.finished ? `Your week is finished.${partner ? ` ${REWARD_TOGETHER} more when ${them} finishes too.` : ''}`
    : `Finish this week for ${REWARD_WEEK} points${partner ? `, or ${REWARD_WEEK + REWARD_TOGETHER} if ${them} finishes too` : ''}.`;

  panel.innerHTML = `
    <section class="hero rewards-hero">
      <div class="big-weight">${balance}<small>point${balance === 1 ? '' : 's'}</small></div>
      <p>${line}</p>
      ${Rewards.barSVG(week, theirs, `This week: you ${Rewards.progress(week)}${partner ? `, ${them} ${Rewards.progress(theirs)}` : ''}`)}
      <div class="reward-sides">
        <span><strong>You</strong>${Rewards.progress(week)}</span>
        ${partner ? `<span><strong>${them}</strong>${theirs ? Rewards.progress(theirs) : 'Not started yet'}</span>` : ''}
      </div>
    </section>
    ${partner ? '' : '<p class="helper-text">Finishing a week together earns extra. Add the other person from the profile button at the top.</p>'}

    ${waiting.length ? `<div class="section-head"><h3>Picked</h3></div>
    <div class="ex-list">${waiting.map((c, i) => `<div class="ex-item">
      <span class="ex-item-main"><strong>${escapeHtml(c.title)}</strong><span>${c.by === me ? 'Yours, waiting to happen' : `For ${escapeHtml(c.by)}`}</span></span>
      ${c.by === me ? `<button class="btn btn-sm" data-claim="${i}">Got it?</button>` : ''}
    </div>`).join('')}</div>` : ''}

    <div class="section-head"><h3>Rewards</h3>${prizes.length ? '<button class="text-btn" data-add-prize>Add a reward</button>' : ''}</div>
    ${prizes.length ? `<div class="ex-list">${prizes.map((p, i) => `<button class="ex-item" data-prize="${i}">
      <span class="ex-item-main"><strong>${escapeHtml(p.title)}</strong><span>${p.by === me ? 'Added by you' : `Added by ${escapeHtml(p.by)}`}</span></span>
      <span class="ex-item-target"><strong class="${balance >= p.cost ? 'can-pick' : ''}">${p.cost} points</strong><span>${balance >= p.cost ? 'Ready to pick' : `${p.cost - balance} to go`}</span></span>
    </button>`).join('')}</div>`
    : `<p class="helper-text">Nothing here yet. Add something you’d both enjoy earning, like a massage or picking dinner.</p>
      <button class="btn btn-primary btn-big" data-add-prize>Add a reward</button>`}

    ${got.length ? `<div class="section-head"><h3>Enjoyed</h3></div>
    <div class="ex-list">${got.map(c => `<div class="ex-item"><span class="ex-item-main"><strong>${escapeHtml(c.title)}</strong></span><span class="ex-item-target"><span>${shortDate(c.gotAt)}</span></span></div>`).join('')}</div>` : ''}

    <details class="fold rewards-how">
      <summary>How points work</summary>
      <div class="fold-body">
        <p>A finished week is ${REWARD_WEEK} points, whether your plan has two workouts or five. Finish part of it and you get that share. If you both finish, you each get ${REWARD_TOGETHER} more.</p>
        <p>Deload weeks, lighter days and no-equipment days count in full. So does a workout you cut short because something hurt.</p>
        <p>Too sore, sick or worn out to train? Tap “Change today’s plan” on Today, then “Rest today instead”. It counts the same. A week covered by your streak freeze counts as finished.</p>
        <p>Extra workouts don’t earn extra. Points never expire.</p>
      </div>
    </details>`;

  $all('[data-add-prize]', panel).forEach(b => b.onclick = () => openPrizeForm());
  $all('[data-prize]', panel).forEach(b => b.onclick = () => openPrizeSheet(prizes[Number(b.dataset.prize)]));
  $all('[data-claim]', panel).forEach(b => b.onclick = () => openClaimSheet(waiting[Number(b.dataset.claim)]));
}

function openPrizeSheet(prize) {
  const own = prize.by === Profiles.activeName(), balance = Rewards.balance(Rewards.mine()), short = prize.cost - balance;
  openSheetModal(escapeHtml(prize.title), (body, close) => {
    body.innerHTML = `
      <p class="sheet-lead">${short > 0 ? `This costs ${prize.cost} points and you have ${balance}. ${short} to go.` : `This costs ${prize.cost} of your ${balance} points.`}</p>
      <div class="sheet-actions">
        <button class="btn btn-primary btn-big" id="pickPrize" ${short > 0 ? 'disabled' : ''}>Pick this reward</button>
        ${own ? '<button class="btn btn-big" id="editPrize">Change it</button>' : ''}
      </div>`;
    $('#pickPrize', body).onclick = () => {
      if (!Rewards.claim(prize)) { toast('You don’t have enough points for that yet.'); return; }
      pushImmediate();
      close();
      renderRewardsTab();
      fireConfetti();
      toast(`${escapeHtml(prize.title)} is yours. Enjoy it.`);
    };
    if (own) $('#editPrize', body).onclick = () => { close(); openPrizeForm(prize); };
  });
}

function openClaimSheet(claim) {
  const change = (mutate, message, close) => {
    const card = Rewards.mine();
    mutate(card);
    Storage.saveRewards(card);
    pushImmediate();
    close();
    renderRewardsTab();
    toast(message);
  };
  openSheetModal(escapeHtml(claim.title), (body, close) => {
    body.innerHTML = `
      <p class="sheet-lead">Did you get to enjoy it?</p>
      <div class="sheet-actions">
        <button class="btn btn-primary btn-big" id="claimGot">Yes, it happened</button>
        <button class="btn btn-big" id="claimBack">Put it back for ${claim.cost} points</button>
      </div>`;
    $('#claimGot', body).onclick = () => change(card => { const c = card.claims.find(x => x.id === claim.id); if (c) c.gotAt = isoDate(); }, 'Good. You earned it.', close);
    $('#claimBack', body).onclick = () => change(card => { card.claims = card.claims.filter(x => x.id !== claim.id); }, 'Put back. You have the points again.', close);
  });
}

// Adds a reward, or changes one of your own.
function openPrizeForm(prize = null) {
  let cost = prize?.cost || PRIZE_SIZES[0].cost;
  openSheetModal(prize ? 'Change reward' : 'Add a reward', (body, close) => {
    body.innerHTML = `
      <label for="prizeTitle">What is it?</label>
      <input id="prizeTitle" maxlength="60" autocomplete="off" value="${escapeHtml(prize?.title || '')}">
      ${prize ? '' : `<div class="builder-chip-group" id="prizeIdeas">${PRIZE_IDEAS.map(t => `<button class="builder-chip">${t}</button>`).join('')}</div>`}
      <label class="cardio-label">How big is it?</label>
      <div class="segmented prize-sizes">${PRIZE_SIZES.map(s => `<button data-cost="${s.cost}">${s.name}<span>${s.cost} points</span></button>`).join('')}</div>
      <p class="helper-text" id="prizeTime"></p>
      <div class="sheet-actions"><button class="btn btn-primary btn-big" id="savePrize">${prize ? 'Save changes' : 'Add reward'}</button></div>
      ${prize ? '<button class="link-row" id="removePrize">Remove this reward</button>' : ''}`;
    const paint = () => {
      $all('[data-cost]', body).forEach(b => { const on = Number(b.dataset.cost) === cost; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
      $('#prizeTime', body).textContent = `Takes ${PRIZE_SIZES.find(s => s.cost === cost)?.time || 'a while'} when you both finish. Either of you can pick it.`;
    };
    paint();
    $all('[data-cost]', body).forEach(b => b.onclick = () => { cost = Number(b.dataset.cost); paint(); });
    $all('#prizeIdeas button', body).forEach(b => b.onclick = () => { $('#prizeTitle', body).value = b.textContent; });
    $('#savePrize', body).onclick = () => {
      const title = $('#prizeTitle', body).value.trim();
      if (!title) { toast('Say what the reward is.'); return; }
      const card = Rewards.mine();
      if (prize) card.prizes = card.prizes.map(p => (p.id === prize.id ? { ...p, title, cost } : p));
      else card.prizes.push({ id: uid(), title, cost, addedAt: isoDate() });
      Storage.saveRewards(card);
      pushImmediate();
      close();
      renderRewardsTab();
      toast(prize ? 'Reward changed.' : 'Reward added.');
    };
    if (prize) $('#removePrize', body).onclick = () => {
      const card = Rewards.mine();
      card.prizes = card.prizes.filter(p => p.id !== prize.id);
      Storage.saveRewards(card);
      pushImmediate();
      close();
      renderRewardsTab();
      toast('Reward removed.');
    };
  });
}
