/* ============================================================
   APP — tabs, rendering, event wiring
   ============================================================ */

let state = {
  activeTab: 'today',
  planDay: weekdayName(isoDate()),
  liftRange: 90,
  restTimers: {},
  openFolds: {}
};

function $(sel, root = document) { return root.querySelector(sel); }
function $all(sel, root = document) { return [...root.querySelectorAll(sel)]; }

let priorityPushTimer = null;
function pushImmediate() {
  if (!Storage.getSettings().githubToken) return;
  // Short enough that no one perceives this as a delay, long enough to
  // collapse a quick burst of actions (log cardio, set a date, log a set, all
  // within a couple seconds) into one gist revision instead of three.
  clearTimeout(priorityPushTimer);
  priorityPushTimer = setTimeout(() => Sync.push(), 800);
}

function toast(msg) {
  const el = $('#toast');
  el.innerHTML = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2800);
}

function fireConfetti() {
  const style = document.documentElement.dataset.style;
  if (style === 'sabrina') { fireFalling('sabrina-pr'); return; }
  if (style === 'taylor') { fireFalling('taylor-pr'); return; }
  const colors = ['#4C8DFF', '#F0559C', '#2FD4C0', '#FFA94D', '#8B7CF6', '#4ADE80'];
  const count = 24;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDelay = `${Math.random() * 0.3}s`;
    piece.style.animationDuration = `${1.4 + Math.random() * 0.8}s`;
    piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 2600);
  }
}

function avatarFor(name) {
  const profiles = getAllProfilesRaw();
  const emoji = profiles[name]?.settings?.avatarEmoji;
  return emoji || (name ? name.trim()[0].toUpperCase() : '?');
}

function fmtWeight(w, unit) { return `${w}${unit}`; }


function applyTheme() {
  const s = Storage.getSettings();
  const mode = s.style === 'neon' ? 'dark' : s.mode || 'dark'; // Neon has no light version
  document.documentElement.dataset.mode = mode;
  document.documentElement.dataset.style = s.style || 'iron';
  document.documentElement.dataset.font = s.fontStyle || 'modern';
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  applyAmbientEffect();
}

function renderProfileButton() {
  const { name } = Profiles.getActive();
  $('#profileBtn').setAttribute('aria-label', name ? `${name}: profile and settings` : 'Set up a profile');
  $('#profileAvatar').textContent = name ? avatarFor(name) : '+';
}

function toggleProfilePanel() {
  const panel = $('#profilePanel');
  if (panel.style.display === 'none') { renderProfilePanel(); panel.style.display = 'block'; }
  else panel.style.display = 'none';
}

function renderProfilePanel() {
  const panel = $('#profilePanel');
  const names = Profiles.list();
  const activeName = Profiles.activeName();
  panel.innerHTML = `
    ${names.length === 0 ? '<h2>Welcome to Iron Log</h2><p>Add your name to start. Everyone who shares this app gets their own plan and history.</p>' : ''}
    ${names.length ? '<h3>Profiles</h3>' : ''}
    <div class="profile-list" id="profileListWrap"></div>
    <div class="row" style="margin-bottom:10px;">
      <input id="newProfileName" placeholder="${names.length ? 'Add a person' : 'Your name'}" aria-label="Profile name">
      <button class="btn btn-sm btn-primary" id="createProfileBtn">${names.length ? 'Add' : 'Get started'}</button>
    </div>
    ${names.length > 1 ? `
    <h3>Copy my plan to</h3>
    <div class="row" style="margin-bottom:10px;">
      <select id="pushTargetSelect">${names.filter(n => n !== activeName).map(n => `<option>${n}</option>`).join('')}</select>
      <button class="btn btn-sm" id="pushPlanBtn">Copy plan</button>
    </div>` : ''}
    ${names.length > 0 ? `<button class="btn panel-settings" id="openSettingsBtn">${icon('settings')} Settings</button>` : ''}
  `;
  const listWrap = $('#profileListWrap');
  names.forEach(n => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '6px';
    row.style.alignItems = 'center';
    const b = document.createElement('button');
    b.style.flex = '1';
    b.className = n === activeName ? 'active' : '';
    b.innerHTML = `<span class="profile-avatar" style="width:20px;height:20px;font-size:9px;">${avatarFor(n)}</span> ${n}`;
    b.onclick = () => {
      Profiles.setActive(n);
      applyTheme();
      migrateExercisesToLibrary();
      $('#profilePanel').style.display = 'none';
      renderProfileButton();
      renderActiveTab();
      toast(`Switched to ${n}.`);
    };
    row.appendChild(b);
    if (n === activeName) {
      const rename = document.createElement('button');
      rename.className = 'btn btn-sm';
      rename.textContent = 'Rename';
      rename.title = `Rename ${n}`;
      rename.style.flex = '0 0 auto';
      rename.onclick = () => {
        const newName = prompt(`Rename "${n}" to:`, n);
        if (!newName || !newName.trim() || newName.trim() === n) return;
        const ok = Profiles.rename(n, newName.trim());
        if (ok) { pushImmediate(); applyTheme(); renderProfileButton(); renderActiveTab(); renderProfilePanel(); toast(`Renamed to "${newName.trim()}".`); }
        else toast("Couldn't rename — that name may already be taken.");
      };
      row.appendChild(rename);
    }
    if (names.length > 1) {
      const del = document.createElement('button');
      del.className = 'btn btn-sm btn-danger';
      del.textContent = 'Delete';
      del.title = `Delete ${n}`;
      del.style.flex = '0 0 auto';
      del.onclick = () => {
        if (!confirm(`Delete profile "${n}"? This permanently erases its plan and logged history. This cannot be undone.`)) return;
        const wasActive = n === activeName;
        const ok = Profiles.delete(n);
        if (ok) {
          toast(`Deleted "${n}".`);
          pushImmediate();
          if (wasActive) { applyTheme(); renderProfileButton(); renderActiveTab(); }
          renderProfilePanel();
        } else {
          toast("Couldn't delete — at least one profile has to remain.");
        }
      };
      row.appendChild(del);
    }
    listWrap.appendChild(row);
  });
  $('#createProfileBtn').onclick = () => {
    const name = $('#newProfileName').value.trim();
    if (!name) return;
    const wasEmpty = names.length === 0;
    const ok = Profiles.create(name);
    if (ok) {
      applyTheme();
      renderProfileButton();
      $('#profilePanel').style.display = 'none';
      renderActiveTab();
      toast(`Created profile "${name}".`);
      pushImmediate();
    } else {
      toast('That name is taken — try another.');
    }
  };
  const pushBtn = $('#pushPlanBtn');
  if (pushBtn) pushBtn.onclick = async () => {
    const target = $('#pushTargetSelect').value;
    if (!confirm(`Copy your current plan to ${target}? This replaces their existing plan.`)) return;
    pushBtn.disabled = true; pushBtn.textContent = 'Copying…';
    const ok = await Profiles.pushPlanTo(target);
    pushBtn.disabled = false; pushBtn.textContent = 'Copy plan';
    toast(ok ? `Copied your plan to ${target}.` : 'Could not copy the plan.');
  };
  const settingsBtn = $('#openSettingsBtn');
  if (settingsBtn) settingsBtn.onclick = () => { panel.style.display = 'none'; switchTab('settings'); };
}

const THEMES = { iron: 'Iron', girly: 'Girly', neon: 'Neon' };

// Theme, font, avatar and background pickers, shown in Settings.
function renderLookPickers(rerender) {
  const settings = Storage.getSettings();
  const pickStyle = t => {
    Storage.saveSettings({ style: t, stylesTried: [...new Set([...(settings.stylesTried || []), t])] });
    applyTheme();
    pushImmediate();
    rerender();
  };
  const option = (t, className, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className + ((settings.style || 'iron') === t ? ' active' : '');
    b.setAttribute('aria-pressed', (settings.style || 'iron') === t);
    b.setAttribute('aria-label', label);
    b.title = label;
    b.onclick = () => pickStyle(t);
    return b;
  };
  // Each card is drawn with the theme's own colors, so it shows what you'd get.
  const cardWrap = $('#themeCards');
  if (cardWrap) Object.entries(THEMES).forEach(([t, label]) => {
    const card = option(t, 'theme-card', label);
    const mode = t === 'neon' ? 'dark' : settings.mode || 'dark';
    card.innerHTML = `<span data-style="${t}" data-mode="${mode}"><b class="theme-sample">185</b>
      <em>${Object.keys(NAV_GROUPS).map(g => `<i data-style="${t}" data-mode="${mode}" data-section="${g}"></i>`).join('')}</em></span>${label}`;
    cardWrap.appendChild(card);
  });
  const swatchWrap = $('#themeSwatches');
  if (swatchWrap) {
    const swatchColors = { pink: '#B8346F', sunset: '#BF4226', forest: '#5EBF63', holiday: '#C23630', winter: '#6FC3E8', sabrina: '#C81F3C', taylor: '#C9A227' };
    Object.entries(swatchColors).forEach(([t, color]) => {
      const sw = option(t, 'theme-swatch', t.charAt(0).toUpperCase() + t.slice(1));
      sw.style.background = color;
      swatchWrap.appendChild(sw);
    });
  }
  const fontWrap = $('#fontSwatches');
  if (fontWrap) {
    const fontLabels = { modern: 'Modern', playful: 'Playful', classic: 'Classic', handwritten: 'Handwritten' };
    const fontFamilies = { modern: "'Archivo', sans-serif", playful: "'Baloo 2', sans-serif", classic: "'Fraunces', serif", handwritten: "'Caveat', cursive" };
    FONT_STYLES.forEach(f => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'builder-chip' + (settings.fontStyle === f ? ' selected' : '');
      chip.style.fontFamily = fontFamilies[f];
      chip.textContent = `Aa ${fontLabels[f]}`;
      chip.onclick = () => { Storage.saveSettings({ fontStyle: f }); applyTheme(); rerender(); };
      fontWrap.appendChild(chip);
    });
  }
  const ambientWrap = $('#ambientSwatches');
  if (ambientWrap) {
    const options = [{ key: 'none', label: 'Off' }, { key: 'snow', label: '❄️ Snow' }, { key: 'petals', label: '🌸 Petals' }, { key: 'hearts', label: '❤️ Hearts' }];
    options.forEach(o => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'builder-chip' + ((settings.ambientEffect || 'none') === o.key ? ' selected' : '');
      chip.textContent = o.label;
      chip.onclick = () => { Storage.saveSettings({ ambientEffect: o.key }); applyTheme(); rerender(); };
      ambientWrap.appendChild(chip);
    });
  }
  const avatarWrap = $('#avatarSwatches');
  if (avatarWrap) {
    const AVATAR_CHOICES = ['💪', '🔥', '⭐', '🌟', '🦋', '🌸', '👑', '🎯', '🏆', '💎', '🐱', '🌈'];
    AVATAR_CHOICES.forEach(e => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'builder-chip' + (settings.avatarEmoji === e ? ' selected' : '');
      chip.textContent = e;
      chip.style.fontSize = '16px';
      chip.onclick = () => { Storage.saveSettings({ avatarEmoji: e }); renderProfileButton(); rerender(); };
      avatarWrap.appendChild(chip);
    });
  }
}

function allPlanExercises() {
  const plan = Storage.getPlan(), ix = Exercises.index();
  const seen = new Map();
  Object.entries(plan.days).forEach(([day, list]) => {
    (list || []).forEach(ex => {
      const key = ix.idOf(ex);
      if (!seen.has(key)) seen.set(key, { ...ex, day });
    });
  });
  return [...seen.values()];
}

// Every time this exercise was logged, on any day of the week, oldest first.
function logsForExercise(ex, logs) {
  const cycle = untilSaved('cycle', Storage.getCycle), ix = Exercises.index();
  const id = ix.idOf(ex);
  return logs
    .flatMap(l => (l.exercises || [])
      .filter(e => ix.idOf(e) === id)
      .map(e => ({ date: l.date, offPlan: Progression.offPlanFor(l, cycle), ...e })))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Today's target for a plan slot, before how you feel is taken into account.
function targetFor(ex, logs) {
  const cycle = untilSaved('cycle', Storage.getCycle);
  return Hurt.prescribe(ex, logsForExercise(ex, logs), Progression.weekType(cycle, Progression.weekNumberFor(cycle, isoDate())));
}

// The heaviest weight lifted on anything that counts toward a strength level.
function bestForLift(lift, plan, logs) {
  const ix = Exercises.index();
  const ids = new Set(Object.values(plan.days).flat().filter(e => e.standardLift === lift).map(e => ix.idOf(e)));
  return Math.max(0, ...logs.flatMap(l => (l.exercises || []).filter(e => ids.has(ix.idOf(e))).map(e => Progression.topSetOf(e).weight)));
}

function bestOneRmEver(ex, logs) {
  const entries = logsForExercise(ex, logs);
  let best = { oneRm: 0, date: null };
  entries.forEach(e => {
    const top = Progression.topSetOf(e);
    if (top.oneRm > best.oneRm) best = { oneRm: top.oneRm, date: e.date };
  });
  return best;
}

/* ---------------- TAB SWITCHING ---------------- */
// Four places in the bar; the screens inside each one share a sub-tab row.
// Settings lives behind the profile button, so it belongs to no group.
const NAV_GROUPS = {
  today: { label: 'Today', tabs: { today: 'Today' } },
  plan: { label: 'Plan', tabs: { plan: 'Plan' } },
  progress: { label: 'Progress', tabs: { progress: 'Lifts', stats: 'Strength', recovery: 'Recovery' } },
  body: { label: 'Body', tabs: { fuel: 'Fuel', measure: 'Measurements', cycle: 'Cycle' } }
};
const lastTabInGroup = {};

function tabsIn(group) {
  const tabs = Object.entries(NAV_GROUPS[group].tabs);
  return Storage.getSettings().gender === 'female' ? tabs : tabs.filter(([t]) => t !== 'cycle');
}

function groupOf(tab) { return Object.keys(NAV_GROUPS).find(g => tab in NAV_GROUPS[g].tabs) || null; }

function renderNav() {
  const active = groupOf(state.activeTab);
  // Each section wears the color of one competition plate (see SECTION COLORS in style.css).
  document.documentElement.dataset.section = active || 'settings';
  if (active) lastTabInGroup[active] = state.activeTab;
  $('#tabNav').innerHTML = `<div class="wordmark">Iron Log</div>` + Object.entries(NAV_GROUPS).map(([key, g]) => `
    <button class="tab-btn${key === active ? ' active' : ''}" data-group="${key}" ${key === active ? 'aria-current="page"' : ''}>
      <span class="tab-disc">${icon(key)}</span><span>${g.label}</span>
    </button>`).join('');
  $all('#tabNav .tab-btn').forEach(b => b.onclick = () => {
    const g = b.dataset.group;
    switchTab(g === active ? Object.keys(NAV_GROUPS[g].tabs)[0] : lastTabInGroup[g] || Object.keys(NAV_GROUPS[g].tabs)[0]);
  });

  const tabs = active ? tabsIn(active) : [];
  $('#subNav').innerHTML = tabs.length > 1
    ? `<div class="segmented">${tabs.map(([t, label]) => `<button class="${t === state.activeTab ? 'active' : ''}" data-tab="${t}">${label}</button>`).join('')}</div>` : '';
  $all('#subNav button').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
}

function switchTab(tab) {
  state.activeTab = tab;
  $all('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
  window.scrollTo(0, 0);
  renderActiveTab();
  // The plate in the panel rolls into place when you arrive, not on every redraw.
  const panel = $(`#panel-${state.activeTab}`);
  panel.classList.add('arriving');
  setTimeout(() => panel.classList.remove('arriving'), 700);
}

function renderActiveTab() {
  if (state.activeTab === 'cycle' && Storage.getSettings().gender !== 'female') { switchTab('fuel'); return; }
  if (state.activeTab === 'plan') renderPlanTab();
  if (state.activeTab === 'today') renderTodayTab();
  if (state.activeTab === 'recovery') renderRecoveryTab();
  if (state.activeTab === 'progress') renderProgressTab();
  if (state.activeTab === 'stats') renderStatsTab();
  if (state.activeTab === 'fuel') renderFuelTab();
  if (state.activeTab === 'measure') renderMeasureTab();
  if (state.activeTab === 'cycle') renderCycleTab();
  if (state.activeTab === 'settings') renderSettingsTab();
  renderNav();
  renderPageTitle();
  askForBodyIfMissing();
}

/* ---------------- PAGE TITLE (header) ---------------- */
function renderPageTitle() {
  const group = groupOf(state.activeTab);
  const title = $('#pageTitle'), sub = $('#pageSub');
  title.textContent = group === 'today' ? weekdayName(isoDate()) : group ? NAV_GROUPS[group].label : 'Settings';
  if (group !== 'today') { sub.textContent = ''; return; }
  const cycle = Storage.getCycle();
  const wk = Progression.weekNumberFor(cycle, isoDate());
  const type = Progression.weekType(cycle, wk);
  const kind = { train: '', deload: ', deload week', peak: ', test week' }[type];
  sub.textContent = `${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}, training week ${wk}${kind}`;
}

/* ---------------- PLAN TAB ---------------- */
// Generic bottom-sheet modal.
function openSheetModal(title, bodyBuilder) {
  const overlay = document.createElement('div');
  overlay.className = 'sheet-overlay';
  overlay.innerHTML = `
    <div class="sheet-modal">
      <div class="sheet-handle"></div>
      <div class="sheet-header">
        <h3>${title}</h3>
        <button class="sheet-close" aria-label="Close">✕</button>
      </div>
      <div class="sheet-body"></div>
    </div>
  `;
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
  overlay.querySelector('.sheet-close').onclick = () => overlay.remove();
  document.body.appendChild(overlay);
  bodyBuilder(overlay.querySelector('.sheet-body'), () => overlay.remove());
  return overlay;
}

function fireFalling(kind) {
  const symbolSets = {
    'sabrina-pr': ['🎀', '⭐', '💗', '✨'],
    'taylor-pr': ['⭐', '✨', '🏆']
  };
  const symbols = symbolSets[kind] || ['🌸'];
  const count = 22;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'falling-emoji';
    el.textContent = symbols[Math.floor(Math.random() * symbols.length)];
    el.style.left = `${Math.random() * 100}vw`;
    el.style.animationDelay = `${Math.random() * 0.6}s`;
    el.style.animationDuration = `${3 + Math.random() * 2}s`;
    el.style.fontSize = `${20 + Math.random() * 16}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 6000);
  }
}

let ambientInterval = null;
let currentAmbientEffect = null;
function applyAmbientEffect() {
  const s = Storage.getSettings();
  const effect = s.ambientEffect || 'none';
  if (effect === currentAmbientEffect) return; // nothing changed, don't flicker existing particles
  currentAmbientEffect = effect;
  clearInterval(ambientInterval);
  document.querySelectorAll('.ambient-particle').forEach(el => el.remove());
  if (effect === 'none') return;
  const symbol = effect === 'snow' ? '❄️' : effect === 'petals' ? '🌸' : '❤️';
  ambientInterval = setInterval(() => {
    const el = document.createElement('div');
    el.className = 'ambient-particle';
    el.textContent = symbol;
    el.style.left = `${Math.random() * 100}vw`;
    el.style.animationDuration = `${8 + Math.random() * 6}s`;
    el.style.fontSize = `${10 + Math.random() * 10}px`;
    el.style.opacity = 0.4 + Math.random() * 0.3;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 15000);
  }, 900);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ["Chest", "Back", "Triceps"] to "Chest, back and triceps"
function sentenceList(words) {
  const w = words.map((x, i) => (i ? x.toLowerCase() : x));
  return escapeHtml(w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0] || '');
}

function renderPlanTab() {
  const plan = Storage.getPlan();
  const panel = $('#panel-plan');
  const dayExercises = plan.days[state.planDay] || [];
  const daySets = dayExercises.reduce((a, e) => a + Number(e.sets || 0), 0);
  const pairs = Exercises.possibleDuplicates();
  panel.innerHTML = `
    <section class="plan-hero hero">
      <div class="day-tabs" id="planDayTabs"></div>
      <h2 class="big-word">${state.planDay}</h2>
      <p>${dayExercises.length ? `${dayExercises.length} exercise${dayExercises.length === 1 ? '' : 's'}, ${daySets} sets. ${sentenceList([...new Set(dayExercises.map(e => e.muscle))])}.` : 'Rest day'}</p>
    </section>
    <div class="ex-list" id="planExerciseList"></div>
    <div class="btn-pair">
      <button class="btn btn-primary" id="addExerciseBtn">Add exercise</button>
      <button class="btn" id="copyDayBtn">Copy a day</button>
    </div>
    ${Hurt.planCardHTML(dayExercises, Storage.getLogs())}
    ${duplicateCardHTML(pairs)}
    ${combinedExercises().length ? '<button class="link-row" id="combinedBtn"><span>Combined exercises</span></button>' : ''}
    <div class="section-head"><h3>Plan tools</h3></div>
    <div class="card">
      <h3>Review my week</h3>
      <p class="helper-text">Checks volume, recovery gaps, missing muscles and repeated exercises.</p>
      <div class="btn-pair"><button class="btn" id="reviewPlanBtn">Review</button></div>
      <div id="planReviewResults"></div>
      <div class="inline-form">
        <select id="presetQuestionSelect" aria-label="Ask about your plan">
          <option value="">Ask a question</option>
          <option value="recovery">How does my recovery time look?</option>
          <option value="split">How does my split look?</option>
          <option value="alignment">Are all my exercises aligned?</option>
        </select>
        <button class="btn" id="askPresetBtn">Ask</button>
      </div>
      <div id="presetQuestionResult"></div>
    </div>
    <div class="card">
      <h3>Build a plan with AI</h3>
      <p class="helper-text">Answer a few questions and preview a full week before it replaces anything.</p>
      <div class="btn-pair"><button class="btn" id="openBuilderBtn">Build a plan</button></div>
      <div id="planBuilderForm"></div>
    </div>
  `;
  wireDuplicateCard(pairs);
  if ($('#hurtSwapBtn')) $('#hurtSwapBtn').onclick = e => openHurtSwaps(dayExercises.find(x => x.id === e.target.dataset.slot), state.planDay);
  if ($('#combinedBtn')) $('#combinedBtn').onclick = openCombinedSheet;
  $('#openBuilderBtn').onclick = () => renderPlanBuilderForm();
  $('#reviewPlanBtn').onclick = () => runPlanReview(plan);
  $('#askPresetBtn').onclick = () => askPresetQuestion(plan);
  if (reviewState.findings) renderReviewResults(false);
  renderPresetQuestionResult();

  const dayTabs = $('#planDayTabs');
  DAYS.forEach(d => {
    const b = document.createElement('button');
    const planned = (plan.days[d] || []).length > 0;
    b.innerHTML = `${d.slice(0, 3)}<i class="${planned ? 'planned' : ''}"></i>`;
    b.setAttribute('aria-label', `${d}, ${planned ? 'training' : 'rest'}`);
    b.className = d === state.planDay ? 'active' : '';
    b.onclick = () => { state.planDay = d; renderPlanTab(); };
    dayTabs.appendChild(b);
  });

  $('#copyDayBtn').onclick = () => {
    const sources = DAYS.filter(d => d !== state.planDay && (plan.days[d] || []).length);
    if (!sources.length) { toast('No other day has exercises yet.'); return; }
    openActionSheet(`Copy into ${state.planDay}`, sources.map(d => [d, plan.days[d].map(e => escapeHtml(e.name)).join(', '), () => {
      if (dayExercises.length && !confirm(`This replaces ${state.planDay}'s current exercises with ${d}'s. Continue?`)) return;
      plan.days[state.planDay] = plan.days[d].map(ex => ({ ...ex, id: uid() }));
      Storage.savePlan(plan);
      renderPlanTab();
      toast(`Copied ${d} into ${state.planDay}.`);
    }]));
  };

  const list = $('#planExerciseList');
  const save = () => { Storage.savePlan(plan); renderPlanTab(); };
  const day = state.planDay, logs = Storage.getLogs(), ix = Exercises.index(), settings = Storage.getSettings();
  const edit = ex => openExerciseSettings({ ...ex, ...(ix.get(ix.idOf(ex)) || {}) }, day, { slot: ex });
  const replace = ex => openExercisePicker(`Replace ${escapeHtml(ex.name)}`, def => openExerciseSettings(def, day, { slot: ex, replace: true }), day);
  if (dayExercises.length === 0) list.innerHTML = `<p class="empty-state">Nothing here yet. Add an exercise to train on ${state.planDay}s.</p>`;
  dayExercises.forEach((ex, idx) => {
    const row = document.createElement('button');
    const also = DAYS.filter(d => d !== day && (plan.days[d] || []).some(e => ix.idOf(e) === ix.idOf(ex))).map(d => d.slice(0, 3));
    const next = targetFor(ex, logs), mate = Supersets.partner(ex, dayExercises), hurt = Hurt.active(ex, logsForExercise(ex, logs));
    row.className = 'ex-item' + Supersets.rowClass(ex, dayExercises);
    row.innerHTML = `
      ${Kit.svg(ex, next.weight, settings)}
      <span class="ex-item-main"><strong>${escapeHtml(ex.name)}</strong><span>${escapeHtml(ex.muscle)}${also.length ? `, also ${also.join(' and ')}` : ''}${mate ? ', superset' : ''}${hurt ? `. <b class="hurt-tag">Hurt ${relativeDay(hurt.date)}</b>` : ''}</span></span>
      <span class="ex-item-target"><strong>${ex.sets} × ${ex.repLow}–${ex.repHigh}</strong><span>${next.weight > 0 ? `next ${next.weight} ${ex.unit}` : 'Bodyweight'}</span></span>`;
    row.onclick = () => {
      const reorder = list => { plan.days[day] = list; save(); };
      const up = Supersets.move(dayExercises, ex.id, -1), down = Supersets.move(dayExercises, ex.id, 1);
      const options = [
        ['Edit sets, reps and weight', '', () => edit(ex)],
        ['Replace with another exercise', '', () => replace(ex)]
      ];
      if (hurt) options.push(['Swap it because it hurts', 'Other exercises for the same muscle', () => openHurtSwaps(ex, day)]);
      // Pairing isn't a new plan, so the deload countdown carries on.
      options.push(...supersetOptions(ex, dayExercises, list => { plan.days[day] = list; Storage.savePlanLinks(plan); renderPlanTab(); }));
      if (mate) options.push([`Start with ${escapeHtml((idx < dayExercises.indexOf(mate) ? mate : ex).name)}`, 'Changes which one of the pair goes first', () => reorder(Supersets.flipOrder(dayExercises, ex.id))]);
      if (up) options.push([mate ? 'Move the pair up' : 'Move up', '', () => reorder(up)]);
      if (down) options.push([mate ? 'Move the pair down' : 'Move down', '', () => reorder(down)]);
      options.push([`Remove from ${state.planDay}`, '', () => {
        if (!confirm(`Remove ${ex.name} from ${state.planDay}?`)) return;
        plan.days[state.planDay] = Supersets.unpair(plan.days[state.planDay], ex.id).filter(e => e.id !== ex.id);
        save();
      }, 'danger']);
      openActionSheet(escapeHtml(ex.name), options);
    };
    list.appendChild(row);
  });

  $('#addExerciseBtn').onclick = () => openExercisePicker(`Add to ${day}`, def => openExerciseSettings(def, day), day);
}

const EQUIPMENT_OPTIONS = ['Barbell', 'Dumbbells', 'Machines', 'Cables', 'Bodyweight only', 'Kettlebells', 'Bands'];
let builderState = { equipment: ['Barbell', 'Dumbbells', 'Machines', 'Cables'], days: 4, focus: [] };

function renderPlanBuilderForm() {
  const container = $('#planBuilderForm');
  if (!Storage.getSettings().aiEnabled) {
    container.innerHTML = `<p class="helper-text">Turn on AI in Settings and add a Gemini key to use the plan builder.</p>`;
    return;
  }
  container.innerHTML = `
    <div style="margin-top:10px;">
      <label>Equipment you have access to</label>
      <div class="builder-chip-group" id="builderEquipment"></div>
    </div>
    <div class="row" style="margin-top:12px;">
      <div><label>Days per week</label><input id="builderDays" type="number" min="1" max="7" value="${builderState.days}"></div>
    </div>
    <div style="margin-top:12px;">
      <label>Muscle groups to focus on (optional — leave blank for a balanced plan)</label>
      <div class="builder-chip-group" id="builderFocus"></div>
    </div>
    <button class="btn btn-primary btn-sm" id="generatePlanBtn" style="margin-top:12px;">Generate plan</button>
    <div id="builderResult"></div>
  `;
  const eqWrap = $('#builderEquipment');
  EQUIPMENT_OPTIONS.forEach(eq => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'builder-chip' + (builderState.equipment.includes(eq) ? ' selected' : '');
    chip.textContent = eq;
    chip.onclick = () => {
      builderState.equipment = builderState.equipment.includes(eq)
        ? builderState.equipment.filter(e => e !== eq)
        : [...builderState.equipment, eq];
      chip.classList.toggle('selected');
    };
    eqWrap.appendChild(chip);
  });
  const focusWrap = $('#builderFocus');
  MUSCLES.forEach(m => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'builder-chip' + (builderState.focus.includes(m) ? ' selected' : '');
    chip.textContent = m;
    chip.onclick = () => {
      builderState.focus = builderState.focus.includes(m)
        ? builderState.focus.filter(x => x !== m)
        : [...builderState.focus, m];
      chip.classList.toggle('selected');
    };
    focusWrap.appendChild(chip);
  });
  $('#builderDays').onchange = (e) => { builderState.days = Math.max(1, Math.min(7, Number(e.target.value) || 4)); };

  $('#generatePlanBtn').onclick = async () => {
    builderState.days = Math.max(1, Math.min(7, Number($('#builderDays').value) || 4));
    const btn = $('#generatePlanBtn');
    btn.disabled = true; btn.textContent = 'Generating…';
    const settings = Storage.getSettings();
    const result = await AI.buildPlan({
      equipment: builderState.equipment.length ? builderState.equipment : ['Bodyweight only'],
      days: builderState.days,
      focus: builderState.focus,
      units: settings.units
    });
    btn.disabled = false; btn.textContent = 'Generate plan';
    const resultEl = $('#builderResult');
    if (!result.ok) {
      resultEl.innerHTML = `<div class="plateau-banner">${result.message}</div>`;
      return;
    }
    renderBuilderPreview(resultEl, result.plan, settings.units);
  };
}

// Ensures an exercise object is backed by a library definition — finds a
// matching one by name or creates a new one, and returns the exercise
// with exerciseDefId (and identity fields normalized to the definition)
// attached. Used anywhere exercises get created outside the manual
// picker flow: the AI plan builder and AI suggestion "add" actions.
function linkExerciseToLibrary(ex) {
  const def = Storage.findOrCreateLibraryExercise(ex);
  return { ...ex, exerciseDefId: def.id, name: def.name, muscle: def.muscle, equipment: def.equipment, type: def.type, lowerBody: def.lowerBody, standardLift: ex.standardLift || def.standardLift || null };
}

function linkPlanToLibrary(plan) {
  Object.keys(plan.days).forEach(day => {
    plan.days[day] = (plan.days[day] || []).map(linkExerciseToLibrary);
  });
  return plan;
}

function renderBuilderPreview(container, generatedPlan, unit) {
  const dayCards = DAYS.map(day => {
    const list = generatedPlan.days[day] || [];
    if (list.length === 0) return '';
    return `<div class="builder-preview-day"><div class="bp-day-title">${day}</div>${list.map(ex =>
      `<div class="builder-preview-ex">${ex.name} — ${ex.muscle}, ${ex.sets}×${ex.repLow}-${ex.repHigh} @ ${ex.currentWeight}${unit}</div>`
    ).join('')}</div>`;
  }).join('');
  container.innerHTML = `
    <div class="card" style="margin-top:12px;background:var(--surface-2);">
      <h3>Preview</h3>
      ${dayCards || '<p class="helper-text">The AI returned an empty plan — try generating again.</p>'}
      <div class="row" style="margin-top:10px;">
        <button class="btn btn-primary btn-sm" id="applyBuilderPlanBtn">Apply — replace my current plan</button>
        <button class="btn btn-sm" id="discardBuilderPlanBtn">Discard</button>
      </div>
    </div>
  `;
  $('#applyBuilderPlanBtn').onclick = () => {
    if (!confirm('This replaces every day in your current plan. Continue?')) return;
    Storage.savePlan(linkPlanToLibrary(generatedPlan));
    pushImmediate();
    $('#planBuilderForm').innerHTML = '';
    renderPlanTab();
    toast('New plan applied.');
  };
  $('#discardBuilderPlanBtn').onclick = () => { container.innerHTML = ''; };
}

let reviewState = { findings: null, summary: '', suggestions: [] };
let presetQuestionState = { questionLabel: '', question: '', answer: '', suggestions: [] };

function renderPresetQuestionResult() {
  const resultEl = $('#presetQuestionResult');
  const select = $('#presetQuestionSelect');
  if (!resultEl) return;
  if (select && presetQuestionState.question) select.value = presetQuestionState.question;
  if (!presetQuestionState.answer) { resultEl.innerHTML = ''; return; }
  resultEl.innerHTML = `<div class="ai-tip"><span class="tag">${escapeHtml(presetQuestionState.questionLabel)}</span>${escapeHtml(presetQuestionState.answer)}</div><div id="presetSuggestionList"></div>`;
  const listWrap = $('#presetSuggestionList');
  presetQuestionState.suggestions.forEach(s => listWrap.appendChild(renderSuggestionCard(s)));
}

async function askPresetQuestion(plan) {
  const select = $('#presetQuestionSelect');
  const question = select.value;
  if (!question) { toast('Pick a question first.'); return; }
  presetQuestionState.question = question;
  presetQuestionState.questionLabel = select.options[select.selectedIndex].text;

  if (question === 'alignment') {
    const findings = PlanReview.checkAlignment(plan);
    presetQuestionState.answer = findings.length
      ? findings.join(' ')
      : 'Everything lines up — no naming or muscle-group mismatches found across repeated exercises.';
    presetQuestionState.suggestions = [];
    renderPresetQuestionResult();
    return;
  }

  const askBtn = $('#askPresetBtn');
  askBtn.disabled = true; askBtn.textContent = 'Asking…';
  $('#presetQuestionResult').innerHTML = `<p class="helper-text">Thinking…</p>`;
  const findings = PlanReview.analyze(plan);
  const summary = PlanReview.toPromptSummary(plan, findings);
  const res = await AI.answerPresetQuestion(question, summary);
  askBtn.disabled = false; askBtn.textContent = 'Ask';
  if (res.ok) {
    presetQuestionState.answer = res.answer;
    presetQuestionState.suggestions = res.suggestions;
  } else {
    presetQuestionState.answer = res.message;
    presetQuestionState.suggestions = [];
  }
  renderPresetQuestionResult();
}

function runPlanReview(plan) {
  reviewState.findings = PlanReview.analyze(plan);
  reviewState.summary = '';
  reviewState.suggestions = [];
  renderReviewResults(true);
  const summaryText = PlanReview.toPromptSummary(plan, reviewState.findings);
  AI.reviewPlan(summaryText).then(res => {
    if (res.ok) {
      reviewState.summary = res.summary;
      reviewState.suggestions = res.suggestions;
    } else {
      reviewState.summary = res.message;
      reviewState.suggestions = [];
    }
    renderReviewResults(false);
  });
}

function renderReviewResults(loading) {
  const resultsEl = $('#planReviewResults');
  if (!resultsEl || !reviewState.findings) return;
  resultsEl.innerHTML = PlanReview.renderHTML(reviewState.findings) + `<div id="aiReviewSlot"></div>`;
  const slot = $('#aiReviewSlot');
  if (loading) {
    slot.innerHTML = `<p class="helper-text">Checking against training science…</p>`;
    return;
  }
  if (reviewState.summary) {
    slot.innerHTML = `<div class="ai-tip"><span class="tag">AI summary</span>${escapeHtml(reviewState.summary)}</div>`;
  }
  const listWrap = document.createElement('div');
  listWrap.id = 'suggestionList';
  slot.appendChild(listWrap);
  reviewState.suggestions.forEach(s => listWrap.appendChild(renderSuggestionCard(s)));
}

function renderSuggestionCard(s) {
  const card = document.createElement('div');
  card.className = 'card suggestion-card';
  const badgeMap = { remove: 'sugg-remove', add: 'sugg-add', adjust: 'sugg-adjust', move: 'sugg-adjust', swap_days: 'sugg-adjust' };
  const labelMap = { remove: 'Remove', add: 'Add', adjust: 'Adjust', move: 'Move', swap_days: 'Swap days' };
  const badgeClass = badgeMap[s.action] || 'sugg-adjust';
  const badgeLabel = labelMap[s.action] || 'Change';
  let title = '';
  if (s.action === 'add') title = `${s.newExercise.name} — ${s.day}`;
  else if (s.action === 'remove') title = `${s.exerciseName} — ${s.day}`;
  else if (s.action === 'move') title = `${s.exerciseName}: ${s.day} → ${s.toDay}`;
  else if (s.action === 'swap_days') title = `Swap ${s.day} and ${s.dayB}`;
  else title = `${s.exerciseName} — ${s.day} (${Object.entries(s.changes).map(([k, v]) => `${k}: ${v}`).join(', ')})`;

  card.innerHTML = `
    <div class="row" style="justify-content:space-between;align-items:flex-start;">
      <div>
        <span class="pill ${badgeClass}">${badgeLabel}</span>
        <div class="exercise-name" style="margin-top:6px;">${escapeHtml(title)}</div>
        <div class="exercise-meta">${escapeHtml(s.reason)}</div>
      </div>
    </div>
    <div class="row" style="margin-top:10px;flex:0 0 auto;" id="suggActions-${s.id}"></div>
  `;
  const actions = card.querySelector(`#suggActions-${s.id}`);
  if (s.status === 'applied') {
    actions.innerHTML = `<span class="helper-text" style="color:var(--success);">✓ Applied</span>`;
  } else if (s.status === 'dismissed') {
    actions.innerHTML = `<span class="helper-text">Dismissed</span>`;
  } else {
    const acceptBtn = document.createElement('button');
    acceptBtn.className = 'btn btn-sm btn-primary';
    acceptBtn.textContent = 'Accept';
    acceptBtn.onclick = () => {
      const result = applySuggestion(s);
      if (result.ok) {
        s.status = 'applied';
        renderPlanTab();
        toast('Applied to your plan.');
      } else {
        toast(result.message);
      }
    };
    const dismissBtn = document.createElement('button');
    dismissBtn.className = 'btn btn-sm';
    dismissBtn.textContent = 'Dismiss';
    dismissBtn.onclick = () => { s.status = 'dismissed'; renderPlanTab(); };
    actions.appendChild(acceptBtn);
    actions.appendChild(dismissBtn);
  }
  return card;
}

function applySuggestion(s) {
  const plan = Storage.getPlan();

  if (s.action === 'swap_days') {
    const a = plan.days[s.day] || [];
    const b = plan.days[s.dayB] || [];
    plan.days[s.day] = b;
    plan.days[s.dayB] = a;
    Storage.savePlan(plan);
    return { ok: true };
  }

  const list = plan.days[s.day] || (plan.days[s.day] = []);
  if (s.action === 'add') {
    const settings = Storage.getSettings();
    const linked = linkExerciseToLibrary(s.newExercise);
    list.push({ id: uid(), standardLift: null, unit: settings.units, ...linked });
    Storage.savePlan(plan);
    return { ok: true };
  }
  const idx = list.findIndex(e => e.name.trim().toLowerCase() === s.exerciseName.trim().toLowerCase());
  if (idx === -1) return { ok: false, message: `Couldn't find "${s.exerciseName}" on ${s.day} anymore — it may already have changed.` };
  if (s.action === 'remove') {
    list.splice(idx, 1);
  } else if (s.action === 'adjust') {
    Object.assign(list[idx], s.changes);
  } else if (s.action === 'move') {
    const [moved] = list.splice(idx, 1);
    if (!plan.days[s.toDay]) plan.days[s.toDay] = [];
    plan.days[s.toDay].push(moved);
  }
  Storage.savePlan(plan);
  return { ok: true };
}

/* ---------------- LOG A DIFFERENT WORKOUT ---------------- */
// Lets you describe a workout that wasn't the planned one in plain
// language and have the AI turn it into a real logged session — for
// whenever you trained but did something completely different from
// what was scheduled and still want it to count.
function openAdHocWorkoutModal(settings) {
  openSheetModal('Log something else', (body, close) => {
    body.innerHTML = `
      <p class="helper-text">Describe what you actually did today — traditional exercises with weight/reps, a class or cardio activity like Pilates, Zumba, or yoga, or a mix of both. The AI will turn it into a logged session.</p>
      <textarea id="adhocDescription" rows="4" placeholder="e.g. Did 3 sets of bench press at 135 for 8, then a 45 minute Zumba class"></textarea>
      <button class="btn btn-primary btn-sm" id="adhocParseBtn" style="margin-top:8px;">Parse it</button>
      <div id="adhocResult" style="margin-top:12px;"></div>
    `;
    $('#adhocParseBtn', body).onclick = async () => {
      const description = $('#adhocDescription', body).value;
      const btn = $('#adhocParseBtn', body);
      btn.disabled = true; btn.textContent = 'Thinking…';
      const res = await AI.parseAdHocWorkout(description, settings.units);
      btn.disabled = false; btn.textContent = 'Parse it';
      const resultEl = $('#adhocResult', body);
      if (!res.ok) { resultEl.innerHTML = `<p class="helper-text">${escapeHtml(res.message)}</p>`; return; }
      resultEl.innerHTML = `
        <p class="helper-text"><strong>Here's what I found — check it over:</strong></p>
        ${res.exercises.map(ex => `
          <div class="exercise-row">
            <div>
              <div class="exercise-name">${escapeHtml(ex.name)} <span class="exercise-meta">· ${ex.muscle}</span></div>
              <div class="exercise-meta">${ex.sets.map(s => `${s.weight}${settings.units}×${s.reps}`).join(', ')}</div>
            </div>
          </div>
        `).join('')}
        ${res.cardioActivities.map(c => `
          <div class="exercise-row">
            <div>
              <div class="exercise-name">${escapeHtml(c.type)} <span class="exercise-meta">· cardio</span></div>
              <div class="exercise-meta">${c.minutes} minutes</div>
            </div>
          </div>
        `).join('')}
        <div class="row" style="margin-top:10px;">
          <button class="btn btn-sm btn-primary" id="adhocConfirmBtn">Looks right — log it</button>
          <button class="btn btn-sm" id="adhocRetryBtn">Try describing it again</button>
        </div>
      `;
      $('#adhocConfirmBtn', resultEl).onclick = () => { commitAdHocWorkout(res.exercises, res.cardioActivities, settings); close(); };
      $('#adhocRetryBtn', resultEl).onclick = () => { resultEl.innerHTML = ''; };
    };
  });
}

function commitAdHocWorkout(parsedExercises, cardioActivities, settings) {
  const plan = Storage.getPlan();
  const logs = Storage.getLogs();
  let prCount = 0;
  const entry = { date: isoDate(), day: 'Off-plan session', offPlan: null, exercises: [] };

  parsedExercises.forEach(ex => {
    const lowerBody = ['Quads', 'Hamstrings', 'Glutes', 'Calves'].includes(ex.muscle);
    const def = Storage.findOrCreateLibraryExercise({ name: ex.name, muscle: ex.muscle, equipment: 'Other', type: 'compound', lowerBody });
    const priorBest = bestOneRmEver({ exerciseDefId: def.id, name: def.name }, logs).oneRm;
    const newTop = Progression.topSetOf({ sets: ex.sets });
    if (newTop.oneRm > priorBest && priorBest > 0) prCount++;
    entry.exercises.push({ exerciseId: uid(), exerciseDefId: def.id, name: def.name, muscle: def.muscle, sets: ex.sets });
  });

  // Always logs an entry for today, even if it ends up with zero
  // traditional exercises — a purely cardio/class description (a Pilates
  // or Zumba session) still counts as today's workout, same as if it had
  // been weighted sets.
  Storage.addLog(entry);

  if (prCount > 0) { fireConfetti(); playChime('pr'); }

  (cardioActivities || []).forEach(c => Storage.addCardioSession(c.type, c.minutes));

  todaySetsCache = {};
  Storage.clearTodayDraft();
  pushImmediate();
  toast('Logged.');
  renderTodayTab();
}

/* ---------------- BACKGROUND SYNC ---------------- */
let lastAutoSyncCheck = 0;
function hasOpenTransientForm() {
  return ['planBuilderForm', 'planReviewResults', 'presetQuestionResult'].some(id => {
    const el = document.getElementById(id);
    return el && el.innerHTML.trim() !== '';
  });
}

// True while the logger is open. A silent background sync must never
// re-render the screen out from under a set being entered.
function isLoggingWorkout() {
  return !!document.querySelector('#workoutModeOverlay');
}

async function syncNow(silent) {
  const s = Storage.getSettings();
  if (!s.githubToken) return;
  if (Sync.hasPendingLocalChanges()) {
    if (!silent) toast('Pushing unsynced changes to GitHub…');
    await Sync.push();
  } else {
    if (!silent) toast('Checking GitHub for updates…');
    const res = await Sync.pull();
    if (res.ok) {
      applyTheme();
      renderProfileButton();
      // A silent background sync shouldn't yank the screen out from under
      // someone mid-typing into a form (e.g. the plan builder), or reset
      // a rest timer that's actively counting down between sets — the
      // fresh data is already saved locally either way, it'll just show up
      // next time this tab naturally re-renders instead of right this second.
      const activeEl = document.activeElement;
      const isTyping = activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName);
      const hasRunningTimer = !!document.querySelector('#restCountdown');
      if (!silent || !(isTyping || hasRunningTimer || hasOpenTransientForm() || isLoggingWorkout())) renderActiveTab();
    }
  }
}

// Shared throttle so the visibility-change trigger and the periodic timer
// below don't double up on the same short window.
function maybeAutoSync() {
  if (!Storage.hasAnyProfile() || document.visibilityState !== 'visible') return;
  const now = Date.now();
  if (now - lastAutoSyncCheck < 6000) return;
  lastAutoSyncCheck = now;
  syncNow(true);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if ($('#workoutModeOverlay')) requestWakeLock();
  maybeAutoSync();
});

// While the app is open and visible, quietly check for updates every so
// often — this is what gets a partner's change to show up without needing
// to background/foreground the app or force-quit and reopen it.
setInterval(maybeAutoSync, 12000);

function calcPlates(targetWeight, settings) {
  const perSideNeeded = (targetWeight - settings.barWeight) / 2;
  if (perSideNeeded < 0) return { error: `Target is lighter than the bar (${settings.barWeight}${settings.units}) — use a lighter bar or dumbbells.` };
  const plates = [...settings.availablePlates].sort((a, b) => b - a);
  let remaining = perSideNeeded;
  const used = [];
  plates.forEach(p => {
    while (remaining + 0.001 >= p) { used.push(p); remaining -= p; }
  });
  return { perSide: used, leftover: remaining };
}


function formatClock(s) { const m = Math.floor(s / 60); const sec = s % 60; return `${m}:${sec.toString().padStart(2, '0')}`; }

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.15, ctx.currentTime);
    o.start(); o.stop(ctx.currentTime + 0.3);
  } catch (e) { /* audio not available, ignore */ }
}

// Small synthesized sound effects — no audio files, no libraries, just a
// few oscillator notes per chime. Opt-in via Settings (off by default).
function playChime(type) {
  if (!Storage.getSettings().soundEffects) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    const note = (freq, start, dur, peak = 0.12) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, now + start);
      g.gain.linearRampToValueAtTime(peak, now + start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      o.start(now + start);
      o.stop(now + start + dur + 0.05);
    };
    if (type === 'pr') {
      note(523.25, 0, 0.14); note(659.25, 0.1, 0.14); note(783.99, 0.2, 0.22);
    }
  } catch (e) { /* audio not available, ignore */ }
}

// Muscle -> which advanced technique is commonly recommended for it.
// Not a hard rule, just a starting-point suggestion shown in the picker:
// drop sets suit isolation/accessory work where you can quickly reduce
// weight (dumbbells, cables, machines); rest-pause suits compound lifts
// where changing the load mid-set is impractical (barbell/machine presses,
// rows); cluster sets suit heavier compound strength work, since the
// intra-set rest lets you handle more load for more total quality reps.
const ADVANCED_SET_SUGGESTIONS = {
  Chest: 'restpause', Back: 'restpause',
  Quads: 'cluster', Hamstrings: 'cluster', Glutes: 'cluster',
  Shoulders: 'drop', Biceps: 'drop', Triceps: 'drop', Calves: 'drop', Abs: 'drop'
};
const ADVANCED_SET_LABELS = { drop: 'Drop set', cluster: 'Cluster set', restpause: 'Rest-pause' };

// Formats one logged set for display, whether standard or advanced.
function formatSetForDisplay(s, unit) {
  if (s.advanced && s.stages) {
    return `${s.stages.map(st => `${st.weight} × ${st.reps}`).join(', ')} (${ADVANCED_SET_LABELS[s.advanced] || s.advanced})`;
  }
  return `${s.weight} ${unit} × ${s.reps}`;
}

// An advanced set (drop/cluster/rest-pause) counts as exactly ONE set
// toward the exercise's set count — it's one array element here, same as
// a standard set — but holds a sequence of stages instead of a single
// weight/reps/rpe. No RPE field: the whole point of these techniques is
// training at or near failure, so RPE would just always read ~9-10.

function addAdvancedStageRow(stagesWrap, unit, weight, reps, type) {
  const stageRow = document.createElement('div');
  stageRow.className = 'adv-stage-row';
  const stageLabel = type === 'drop'
    ? (stagesWrap.children.length === 0 ? 'Start' : 'Drop to')
    : `Stage ${stagesWrap.children.length + 1}`;
  stageRow.innerHTML = `
    <span class="adv-stage-label">${stageLabel}</span>
    <input class="adv-stage-weight" type="number" placeholder="${unit}" value="${weight}">
    <span class="adv-stage-x">×</span>
    <input class="adv-stage-reps" type="number" placeholder="reps" value="${reps}">
    <button type="button" class="adv-stage-remove" aria-label="Remove stage" title="Remove stage">×</button>
  `;
  stageRow.querySelector('.adv-stage-remove').onclick = () => {
    if (stagesWrap.querySelectorAll('.adv-stage-row').length <= 1) return; // always keep at least one stage
    stageRow.remove();
    stagesWrap.dispatchEvent(new Event('input', { bubbles: true }));
  };
  stagesWrap.appendChild(stageRow);
}

// Reads whichever kind of row this is — a standard {weight,reps,rpe} set
// or an advanced {advanced, stages} set — from its actual DOM state.
function readSetRow(row) {
  if (row.classList.contains('set-row-advanced')) {
    const stages = $all('.adv-stage-row', row)
      .map(sr => ({
        weight: Number(sr.querySelector('.adv-stage-weight').value) || 0,
        reps: Number(sr.querySelector('.adv-stage-reps').value) || 0
      }))
      .filter(s => s.weight > 0 || s.reps > 0);
    return { advanced: row.dataset.advancedType, stages };
  }
  return {
    weight: readNumberInput(row.querySelector('.set-weight')),
    reps: readNumberInput(row.querySelector('.set-reps')),
    rpe: readNumberInput(row.querySelector('.set-rpe')) || 8
  };
}

// Reads a number input's typed value, falling back to its placeholder
// (the suggested/prescribed number) when left blank — so accepting a
// suggestion silently still saves the right number, but typing "0"
// explicitly is still respected rather than treated as "empty".
function readNumberInput(inputEl) {
  if (!inputEl) return 0;
  const raw = inputEl.value.trim();
  if (raw !== '') return Number(raw) || 0;
  return Number(inputEl.placeholder) || 0;
}

/* ---------------- RECOVERY TAB ---------------- */
function renderRecoveryTab() {
  const percents = Recovery.allPercents(Storage.getLogs());
  const byNeed = [...MUSCLES].sort((a, b) => percents[a] - percents[b]);
  const resting = byNeed.filter(m => percents[m] < 100);
  $('#panel-recovery').innerHTML = `
    <div class="headline hero">
      <div class="hero-head"><h2>${resting.length === 0 ? 'Everything is ready to train' : resting.length === MUSCLES.length ? 'Everything is still recovering' : `${MUSCLES.length - resting.length} of ${MUSCLES.length} muscles are ready`}</h2>
      ${Plate.face(byNeed.map(m => (percents[m] >= 100 ? 'on' : percents[m] >= 50 ? 'half' : 'off')).reverse(), MUSCLES.length - resting.length, 'ready', `${MUSCLES.length - resting.length} of ${MUSCLES.length} muscles ready`)}</div>
      <p>${resting.length ? `${resting[0]} needs the most rest.` : 'No muscle group is still recovering.'}</p>
    </div>
    <div class="bodymap-wrap">${BodyMap.render(percents)}</div>
    <div class="meter-list">
      ${byNeed.map(m => `
        <div class="meter-row">
          <span>${m}</span>
          <div class="muscle-bar-track"><div class="muscle-bar-fill" style="width:${percents[m]}%;background:${Recovery.colorFor(percents[m])};"></div></div>
          <span class="meter-value">${percents[m] >= 100 ? 'Ready' : `${percents[m]}%`}</span>
        </div>`).join('')}
    </div>
    <p class="helper-text">An estimate from how long ago and how hard you trained each muscle, not a measurement.</p>`;
}

/* ---------------- PROGRESS TAB ---------------- */
function countAllTimePRs(logs) {
  const bestByExercise = {}, ix = Exercises.index();
  let prCount = 0;
  const sorted = [...logs].sort((a, b) => new Date(a.date) - new Date(b.date));
  sorted.forEach(l => {
    (l.exercises || []).forEach(e => {
      const top = Progression.topSetOf(e);
      const key = ix.idOf(e);
      const prior = bestByExercise[key] || 0;
      if (prior > 0 && top.oneRm > prior) prCount++;
      if (top.oneRm > prior) bestByExercise[key] = top.oneRm;
    });
  });
  return prCount;
}

function hasAdvancedTier(plan, logs, settings) {
  return Standards.allLifts().some(lift => {
    const best = bestForLift(lift, plan, logs);
    const manual = settings.manualLifts?.[lift] || 0;
    const lifted = best || manual;
    if (!lifted) return false;
    const result = Standards.tierFor(lift, settings.gender, settings.bodyweight, lifted);
    return result.tier === 'Advanced' || result.tier === 'Elite';
  });
}

function computeBadges(logs, plan, settings) {
  const total = Consistency.totalSessions(logs);
  const streak = Consistency.currentStreakWeeks(logs);
  const prCount = countAllTimePRs(logs);
  const body = Storage.getBody();
  return [
    { icon: '🎯', label: 'First Rep', unlocked: total >= 1 },
    { icon: '🔥', label: 'On a Roll', unlocked: streak >= 3, hint: '3-week streak' },
    { icon: '🌋', label: 'Unstoppable', unlocked: streak >= 8, hint: '8-week streak' },
    { icon: '💯', label: 'Century', unlocked: total >= 10, hint: '10 sessions' },
    { icon: '🏋️', label: 'Iron Regular', unlocked: total >= 50, hint: '50 sessions' },
    { icon: '🥇', label: 'New Max', unlocked: prCount >= 1, hint: 'Any PR' },
    { icon: '⚡', label: 'Serial PR Setter', unlocked: prCount >= 5, hint: '5 PRs' },
    { icon: '📈', label: 'Advanced Tier', unlocked: hasAdvancedTier(plan, logs, settings), hint: 'Advanced+ on any lift' },
    { icon: '🍽️', label: 'Well Fed', unlocked: Object.keys(body.onTarget).length >= 14, hint: '14 days on target' },
    { icon: '👟', label: 'On Foot', unlocked: Object.values(body.steps).filter(d => d.n >= body.stepGoal).length >= 14, hint: '14 step goals met' },
    { icon: '📏', label: 'Measured Up', unlocked: Object.values(body.measures).some(m => m.length >= 3), hint: 'Measure a muscle 3 times' },
    { icon: '🎨', label: 'Explorer', unlocked: (settings.stylesTried || []).length >= 3, hint: 'Try 3 styles' }
  ];
}

/* ---------------- STATS TAB ---------------- */
function renderStatsTab() {
  const settings = Storage.getSettings();
  const logs = Storage.getLogs();
  const plan = Storage.getPlan();
  const manual = settings.manualLifts || {};
  const panel = $('#panel-stats');
  const ranked = Standards.allLifts().map(lift => {
    const lifted = bestForLift(lift, plan, logs) || manual[lift] || 0;
    const r = Standards.tierFor(lift, settings.gender, settings.bodyweight, lifted);
    return { lift, lifted, ...r, level: TIER_ORDER.indexOf(r.tier) };
  }).filter(r => r.lifted).sort((a, b) => b.level - a.level);
  const top = ranked[0], steps = TIER_ORDER.length - 1;
  panel.innerHTML = `
    ${top ? `<section class="hero">
      <div class="hero-head"><h2>Best for your size: ${top.lift.toLowerCase() === 'ohp' ? 'overhead press' : top.lift.toLowerCase()}</h2>
      ${Plate.face(Array.from({ length: steps }, (_, i) => (i < top.level ? 'on' : 'off')), top.level, `of ${steps}`, `Level ${top.level} of ${steps}`)}</div>
      <div class="big-word tier-word">${top.tier}</div>
      <p>${top.nextTier ? `${top.toNext} ${settings.units} more gets you to ${top.nextTier}.` : 'That’s the top level.'}</p>
    </section>` : ''}
    <div id="tierCards" class="tier-list"></div>
    <button class="link-row" id="statEdit"><span>Compared with ${settings.gender === 'female' ? 'women' : 'men'} at ${settings.bodyweight} ${settings.units}. Change</span></button>
    <div class="section-head"><h3>Weekly sets per muscle</h3></div>
    <div id="volumeRows" class="meter-list"></div>
    <p class="helper-text">Based on your plan and general effective-volume ranges. A guide, not a rule.</p>
  `;

  $('#statEdit').onclick = () => openBodySetup({ onDone: renderActiveTab });

  const cardsWrap = $('#tierCards');
  Standards.allLifts().forEach(lift => {
    const best = bestForLift(lift, plan, logs);
    const usingManual = best === 0;
    const lifted = usingManual ? (manual[lift] || 0) : best;
    const s = Storage.getSettings();
    const result = Standards.tierFor(lift, s.gender, s.bodyweight, lifted);
    const card = document.createElement('div');
    const level = TIER_ORDER.indexOf(result.tier);
    card.className = 'tier-row';
    card.innerHTML = `
      <div class="tier-top"><strong>${lift}</strong><span>${lifted ? `${lifted} ${s.units}` : ''}</span></div>
      <div class="tier-scale" role="img" aria-label="${result.tier}">${TIER_ORDER.slice(1).map((t, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</div>
      <div class="tier-bottom"><span>${lifted ? result.tier : 'Not logged yet'}</span><span>${lifted && result.nextTier ? `${result.toNext} ${s.units} to ${result.nextTier}` : ''}</span></div>
      ${usingManual ? `<input type="number" inputmode="decimal" placeholder="Enter your best, ${s.units}" aria-label="Your best ${lift}" value="${manual[lift] || ''}" data-lift="${lift}" class="manual-lift-input">` : ''}
    `;
    cardsWrap.appendChild(card);
  });

  $all('.manual-lift-input', cardsWrap).forEach(input => {
    input.onchange = (e) => {
      const s = Storage.getSettings();
      s.manualLifts = s.manualLifts || {};
      s.manualLifts[e.target.dataset.lift] = Number(e.target.value) || 0;
      Storage.saveSettings(s);
      renderStatsTab();
    };
  });

  const volumes = Volume.weeklySetsByMuscle(plan);
  const volWrap = $('#volumeRows');
  MUSCLES.forEach(m => {
    const sets = volumes[m] || 0;
    const lm = VOLUME_LANDMARKS[m];
    const status = Volume.classify(m, sets);
    const row = document.createElement('div');
    row.className = 'meter-row';
    row.innerHTML = `
      <span>${m}</span>
      ${Charts.bar(sets, lm.mrv, status.color)}
      <span class="meter-value" title="${status.label}">${sets}<small>${status.short}</small></span>
    `;
    volWrap.appendChild(row);
  });
}

/* ---------------- SETTINGS TAB ---------------- */
function renderSettingsTab() {
  const s = Storage.getSettings();
  const cycle = Storage.getCycle();
  const panel = $('#panel-settings');
  panel.innerHTML = `
    <details class="fold" data-fold="Appearance"${state.openFolds['Appearance'] ? ' open' : ''}>
      <summary>Appearance</summary>
      <div class="fold-body">
      <label>Theme</label>
      <div class="theme-cards" id="themeCards"></div>
      <label>Or one color everywhere</label>
      <div class="theme-swatches" id="themeSwatches"></div>
      <label>Mode</label>
      ${s.style === 'neon' ? '<p>Neon is always dark.</p>' : '<div class="segmented" id="modeToggleRow"></div>'}
      <label>Font</label>
      <div class="builder-chip-group" id="fontSwatches"></div>
      <label>Background effect</label>
      <div class="builder-chip-group" id="ambientSwatches"></div>
      <label>Your avatar</label>
      <div class="builder-chip-group" id="avatarSwatches"></div>
      </div>
    </details>
    <details class="fold" data-fold="You"${state.openFolds['You'] ? ' open' : ''}>
      <summary>You</summary>
      <div class="fold-body">
      <div class="row">
        <div><label>Units</label><select id="setUnits"><option value="lb" ${s.units==='lb'?'selected':''}>lb</option><option value="kg" ${s.units==='kg'?'selected':''}>kg</option></select></div>
        <div><label>Bodyweight, ${s.units}</label><input id="setBw" type="number" inputmode="decimal" value="${s.bodyweight}"></div>
      </div>
      <p class="helper-text">${Body.isComplete() ? `Age ${Body.age()}, ${Body.formatHeight()}.` : 'Age and height are missing.'}</p>
      <button class="btn btn-sm" id="editBodyBtn">Edit age and height</button>
      </div>
    </details>
    <details class="fold" data-fold="Deload and test weeks"${state.openFolds['Deload and test weeks'] ? ' open' : ''}>
      <summary>Deload and test weeks</summary>
      <div class="fold-body">
      <div class="row">
        <div><label>Deload every N weeks</label><input id="setDeload" type="number" min="2" value="${cycle.deloadEvery}"></div>
        <div><label>Peak/test week every N weeks (0 = off)</label><input id="setPeak" type="number" min="0" value="${cycle.peakEvery}"></div>
      </div>
      <p class="helper-text">Deload weeks automatically lighten load and volume; peak weeks suggest a heavier, low-rep top set to re-test your working max.</p>
      </div>
    </details>
    <details class="fold" data-fold="Weights, plates and sounds"${state.openFolds['Weights, plates and sounds'] ? ' open' : ''}>
      <summary>Weights, plates and sounds</summary>
      <div class="fold-body">
      <div class="row">
        <div><label>Bar weight (${s.units})</label><input id="setBar" type="number" value="${s.barWeight}"></div>
        <div><label>Plates you own (comma separated, ${s.units})</label><input id="setPlates" value="${s.availablePlates.join(', ')}"></div>
      </div>
      <div class="row">
        <div><label>Dumbbells go up by, ${s.units}</label><input id="setDumbbellStep" type="number" inputmode="decimal" min="0" step="any" value="${s.dumbbellStep || ''}" placeholder="${s.units === 'kg' ? 2 : 5}"></div>
        <div><label>Machines go up by, ${s.units}</label><input id="setMachineStep" type="number" inputmode="decimal" min="0" step="any" value="${s.machineStep || ''}" placeholder="${s.units === 'kg' ? 2.5 : 5}"></div>
      </div>
      <p class="helper-text">Your targets only use weights you can load. If one machine is different, set its own jump in Plan, under Edit.</p>
      <div class="row">
        <div><label>Rest timer sound</label><select id="setRestSound"><option value="true" ${s.restTimerSound?'selected':''}>On</option><option value="false" ${!s.restTimerSound?'selected':''}>Off</option></select></div>
        <div><label>Sound for a new best</label><select id="setSoundEffects"><option value="false" ${!s.soundEffects?'selected':''}>Off</option><option value="true" ${s.soundEffects?'selected':''}>On</option></select></div>
      </div>
      </div>
    </details>
    <details class="fold" data-fold="AI assist"${state.openFolds['AI assist'] ? ' open' : ''}>
      <summary>AI assist</summary>
      <div class="fold-body">
      <p class="helper-text">Used for exercise suggestions, form/mind-muscle cues, plan review, and the AI plan builder. <strong>This key stays only on this device</strong> — it is never synced, never written into your shared Gist, and never shared with other profiles or devices. That's intentional: GitHub scans gist content (even "secret" ones) for exposed API keys and Google auto-revokes anything it finds, so a key stored inside synced data will always eventually get killed. Each person/device needs to enter their own free key. Calls go directly from the browser to Google's API — nothing passes through any server of mine. Get a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>.</p>
      <p class="helper-text" style="color:var(--amber);"><strong>Never paste this key anywhere else</strong> — not into a code file, a GitHub issue, a commit, or a gist (public or secret). Only ever paste it here.</p>
      <div class="row">
        <div><label>Enable AI</label><select id="setAiEnabled"><option value="false" ${!s.aiEnabled?'selected':''}>Off</option><option value="true" ${s.aiEnabled?'selected':''}>On</option></select></div>
        <div><label>Gemini API key</label><input id="setAiKey" type="password" value="${s.aiApiKey||''}" placeholder="Paste your key"></div>
      </div>
      <button class="btn btn-sm" id="testAiBtn" style="margin-top:8px;">Test connection</button>
      <div id="aiTestResult"></div>
      </div>
    </details>
    <details class="fold" data-fold="Sync between devices"${state.openFolds['Sync between devices'] ? ' open' : ''}>
      <summary>Sync between devices</summary>
      <div class="fold-body">
      <p class="helper-text">Stores your plan and logs in a private Gist on your GitHub account. Any device with the same token stays in sync automatically — never your API keys. Create a token at
        <a href="https://github.com/settings/tokens/new?description=Iron%20Log%20sync&scopes=gist" target="_blank" rel="noopener">github.com/settings/tokens/new</a>
        — check only the <strong>gist</strong> scope, set an expiration you're comfortable with, generate, and paste it below.</p>
      <div class="row">
        <div><label>GitHub personal access token</label><input id="setGithubToken" type="password" value="${s.githubToken || ''}" placeholder="ghp_..."></div>
      </div>
      <div class="row" style="margin-top:8px;">
        <button class="btn btn-sm" id="pullNowBtn">Pull latest</button>
        <button class="btn btn-sm" id="pushNowBtn">Push now</button>
      </div>
      <p class="helper-text" id="syncStatus">${s.githubLastSync ? `Last synced: ${new Date(s.githubLastSync).toLocaleString()}` : 'Not synced yet.'}</p>
      </div>
    </details>
    <details class="fold" data-fold="Backup"${state.openFolds['Backup'] ? ' open' : ''}>
      <summary>Backup</summary>
      <div class="fold-body">
      <div class="row">
        <button class="btn" id="exportBtn">Export this profile (.json)</button>
        <button class="btn" id="importBtn">Import a profile</button>
        <input type="file" id="importFile" accept="application/json" style="display:none;">
      </div>
      <p class="helper-text">Exports only your currently active profile (${Profiles.activeName() || 'none selected'}). Importing adds it as a new profile rather than overwriting — handy for moving a profile to a fresh browser.</p>
      ${Storage.getPosts().length || Storage.getKeepsakes().length ? `<p class="helper-text">Everything from the old Together tab is still saved.</p><button class="btn btn-sm" id="oldPostsBtn">Old posts and photos</button>` : ''}
      </div>
    </details>
    <details class="fold" data-fold="App updates"${state.openFolds['App updates'] ? ' open' : ''}>
      <summary>App updates</summary>
      <div class="fold-body">
      <p class="helper-text">The app checks for updates automatically, but iPhone's home-screen apps can be slow to notice new versions. If something feels out of date, tap this — no need to delete and re-add the app.</p>
      <button class="btn btn-sm" id="forceRefreshBtn">Check for updates now</button>
      </div>
    </details>
    <details class="fold" data-fold="Emergency restore"${state.openFolds['Emergency restore'] ? ' open' : ''}>
      <summary>Emergency restore</summary>
      <div class="fold-body">
      <p class="helper-text">If sync data was ever accidentally overwritten: go to your Gist on github.com → click the <strong>Revisions</strong> tab → find the version from before the overwrite → open the file → copy its full contents → paste below.</p>
      <textarea id="restoreTextarea" rows="4" placeholder="Paste the raw JSON from a gist revision here…"></textarea>
      <button class="btn btn-sm" id="restoreBtn" style="margin-top:8px;">Restore from pasted data</button>
      </div>
    </details>
    <details class="fold" data-fold="Danger zone"${state.openFolds['Danger zone'] ? ' open' : ''}>
      <summary>Danger zone</summary>
      <div class="fold-body">
      <button class="btn btn-danger" id="wipeBtn">Erase all profiles &amp; data on this device</button>
      </div>
    </details>
  `;

  $all('.fold', panel).forEach(d => d.addEventListener('toggle', () => { state.openFolds[d.dataset.fold] = d.open; }));

  const save = (mut) => { const cur = Storage.getSettings(); mut(cur); Storage.saveSettings(cur); toast('Saved.'); };

  const MODE_OPTIONS = [
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
    { key: 'night', label: 'Night' }
  ];
  const modeWrap = $('#modeToggleRow');
  if (modeWrap) MODE_OPTIONS.forEach(m => {
    const btn = document.createElement('button');
    btn.className = (s.mode || 'dark') === m.key ? 'active' : '';
    btn.textContent = m.label;
    btn.onclick = () => {
      Storage.saveSettings({ mode: m.key });
      applyTheme();
      pushImmediate();
      renderSettingsTab();
    };
    modeWrap.appendChild(btn);
  });

  renderLookPickers(renderSettingsTab);

  $('#setUnits').onchange = e => {
    save(s => { s.bodyweight = Body.convertWeight(s.bodyweight, s.units, e.target.value); s.units = e.target.value; });
    renderSettingsTab();
  };
  $('#setBw').onchange = e => { if (Number(e.target.value) > 0) { Storage.setBodyweight(Number(e.target.value)); toast('Saved.'); } };
  $('#editBodyBtn').onclick = () => openBodySetup({ onDone: renderSettingsTab });
  $('#setAiEnabled').onchange = e => save(s => s.aiEnabled = e.target.value === 'true');
  $('#setAiKey').onchange = e => save(s => s.aiApiKey = e.target.value.trim());
  $('#testAiBtn').onclick = async () => {
    const resultEl = $('#aiTestResult');
    const btn = $('#testAiBtn');
    btn.disabled = true; btn.textContent = 'Testing…';
    resultEl.innerHTML = '';
    if (!Storage.getSettings().aiEnabled) {
      resultEl.innerHTML = `<p class="helper-text" style="color:var(--amber);">AI is set to Off — turn it on above first.</p>`;
    } else if (!Storage.getSettings().aiApiKey) {
      resultEl.innerHTML = `<p class="helper-text" style="color:var(--amber);">No key entered yet.</p>`;
    } else {
      try {
        const text = await AI.callGemini("Reply with exactly one word: connected");
        resultEl.innerHTML = `<p class="helper-text" style="color:var(--success);">✓ Working — Gemini replied: "${escapeHtml(text.slice(0,60))}"</p>`;
      } catch (err) {
        const hint = err.message.includes('401')
          ? ' This usually means the key was revoked — check your email for a notice from Google about it being found exposed somewhere public, and generate a fresh one if so.'
          : '';
        resultEl.innerHTML = `<p class="helper-text" style="color:var(--danger);">✗ Failed: ${escapeHtml(err.message)}${hint}</p>`;
      }
    }
    btn.disabled = false; btn.textContent = 'Test connection';
  };
  $('#setBar').onchange = e => save(s => s.barWeight = Number(e.target.value) || s.barWeight);
  $('#setPlates').onchange = e => save(s => s.availablePlates = e.target.value.split(',').map(v => Number(v.trim())).filter(Boolean).sort((a,b)=>b-a));
  $('#setDumbbellStep').onchange = e => save(s => s.dumbbellStep = Number(e.target.value) > 0 ? Number(e.target.value) : null);
  $('#setMachineStep').onchange = e => save(s => s.machineStep = Number(e.target.value) > 0 ? Number(e.target.value) : null);
  $('#setRestSound').onchange = e => save(s => s.restTimerSound = e.target.value === 'true');
  $('#setSoundEffects').onchange = e => save(s => s.soundEffects = e.target.value === 'true');
  $('#setDeload').onchange = e => { const c = Storage.getCycle(); c.deloadEvery = Math.max(2, Number(e.target.value) || 5); Storage.saveCycle(c); renderPageTitle(); toast('Saved.'); };
  $('#setPeak').onchange = e => { const c = Storage.getCycle(); c.peakEvery = Math.max(0, Number(e.target.value) || 0); Storage.saveCycle(c); toast('Saved.'); };

  $('#setGithubToken').onchange = async (e) => {
    const token = e.target.value.trim();
    const cur = Storage.getSettings();
    const hadToken = !!cur.githubToken;
    cur.githubToken = token;
    Storage.saveSettingsSilent(cur);
    if (!token) { toast('GitHub sync disconnected.'); renderSettingsTab(); return; }
    if (hadToken) { toast('Token updated.'); return; }
    toast('Connecting to GitHub…');
    // First-time connection always tries to pull any existing shared data
    // first — pulling is now safe (it merges rather than replaces), so this
    // is the right default whether you're the first person connecting or
    // joining someone who already set things up.
    const pullRes = await Sync.pull();
    if (pullRes.ok) {
      toast('Synced with the shared store on GitHub.');
      applyTheme();
      renderProfileButton();
      renderActiveTab();
    } else {
      const pushRes = await Sync.push();
      toast(pushRes.ok ? 'No existing shared data found — created a new sync store with what you have.' : pushRes.message);
    }
    renderSettingsTab();
  };
  $('#pullNowBtn').onclick = async () => {
    if (Sync.hasPendingLocalChanges() && !confirm('You have local changes not yet pushed to GitHub. Pulling now will overwrite them with the GitHub copy. Continue anyway?')) return;
    $('#syncStatus').textContent = 'Pulling…';
    const res = await Sync.pull();
    toast(res.message);
    renderActiveTab();
  };
  $('#pushNowBtn').onclick = async () => {
    $('#syncStatus').textContent = 'Pushing…';
    const res = await Sync.push();
    toast(res.message);
    renderSettingsTab();
  };

  const oldPosts = $('#oldPostsBtn');
  if (oldPosts) oldPosts.onclick = openOldPosts;
  $('#exportBtn').onclick = () => Storage.exportAll();
  $('#importBtn').onclick = () => $('#importFile').click();
  $('#importFile').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = Storage.importAll(reader.result);
      toast(ok ? 'Import successful.' : 'Import failed — check the file.');
      renderActiveTab();
    };
    reader.readAsText(file);
  };
  $('#forceRefreshBtn').onclick = async () => {
    toast('Clearing cache and checking for updates…');
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map(n => caches.delete(n)));
      }
    } catch (e) { console.error(e); }
    window.location.reload();
  };
  $('#restoreBtn').onclick = () => {
    const text = $('#restoreTextarea').value.trim();
    if (!text) { toast('Paste the JSON first.'); return; }
    const result = Storage.restoreFromRawBackup(text);
    if (result.ok) {
      toast(`Restored ${result.count} profile${result.count === 1 ? '' : 's'}. Push to GitHub in the sync card above to make it official.`);
      $('#restoreTextarea').value = '';
      applyTheme();
      renderProfileButton();
      renderActiveTab();
      renderSettingsTab();
    } else {
      toast(result.message);
    }
  };
  $('#wipeBtn').onclick = () => {
    if (confirm('This erases every profile, plan, log, and setting on this device. This cannot be undone. Continue?')) {
      Storage.wipeAll();
      toast('All data erased.');
      applyTheme();
      renderProfileButton();
      renderProfilePanel();
      $('#profilePanel').style.display = 'block';
      renderActiveTab();
    }
  };
}

/* ---------------- INIT ---------------- */
// Hand-authored line icons (Feather/Lucide-style stroke icons), inlined
// directly rather than imported — no external request, no extra
// service-worker cache surface, and stroke="currentColor" means they
// automatically pick up whichever mode/style is active with zero JS.
const ICONS = {
  today: '<path d="M6.5 6v12M17.5 6v12M3 9v6M21 9v6M6.5 12h11"/>',
  plan: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  progress: '<path d="M3 17l6-6 4 4 8-8"/>',
  body: '<circle cx="12" cy="5" r="2.5"/><path d="M5 10.5c4.5 1.6 9.5 1.6 14 0M9.5 11.5V21M14.5 11.5V21M9.5 16h5"/>',
  up: '<path d="M5 17L17 5M8 5h9v9"/>',
  hold: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  down: '<path d="M5 7l12 12M8 19h9v-9"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  minus: '<path d="M6 12h12"/>',
  plus: '<path d="M6 12h12M12 6v12"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>'
};

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

document.addEventListener('DOMContentLoaded', async () => {
  $('#profileBtn').onclick = () => toggleProfilePanel();
  document.addEventListener('click', (e) => {
    const panel = $('#profilePanel');
    const btn = $('#profileBtn');
    if (panel.style.display !== 'none' && !panel.contains(e.target) && !btn.contains(e.target)) {
      if (Storage.hasAnyProfile()) panel.style.display = 'none';
    }
  });

  // Must run before applyTheme() — otherwise an existing user's saved
  // theme hasn't been migrated to mode+style yet and this would flash
  // the default look before correcting itself.
  Storage.hasAnyProfile();
  applyTheme();
  renderProfileButton();

  if (!Storage.hasAnyProfile()) {
    renderProfilePanel();
    $('#profilePanel').style.display = 'block';
  }

  // Show what's on this device right away; sync redraws it if anything changed.
  const hadProfile = Storage.hasAnyProfile();
  if (hadProfile) switchTab('today');

  lastAutoSyncCheck = Date.now();
  await syncNow(false);
  // Only ask once sync has had its chance to bring the answers in.
  bodyAskReady = true;
  migrateThemeSettings();
  applyTheme();
  if (Storage.hasAnyProfile()) {
    if (Exercises.tidyPlan()) { pushImmediate(); if (hadProfile && !isLoggingWorkout()) renderActiveTab(); }
    if (!hadProfile) switchTab('today');
    askForBodyIfMissing();
  }
});
