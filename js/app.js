/* ============================================================
   APP — tabs, rendering, event wiring
   ============================================================ */

let state = {
  activeTab: 'today',
  planDay: weekdayName(isoDate()),
  progressExerciseId: null,
  restTimers: {},
  shopViewing: null,
  shopCategory: 'all',
  shopCardIndex: 0,
  wellnessSection: 'water',
  libraryViewing: null,
  editingSpecialDate: false,
  feedVisibleCount: 15,
  openFolds: {}
};

const FEED_PAGE_SIZE = 15;

function $(sel, root = document) { return root.querySelector(sel); }
function $all(sel, root = document) { return [...root.querySelectorAll(sel)]; }

let priorityPushTimer = null;
function pushImmediate() {
  if (!Storage.getSettings().githubToken) return;
  // Short enough that no one perceives this as a delay, long enough to
  // collapse a quick burst of actions (post, then react, then redeem, all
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

const MODE_BG_COLORS = { dark: '#1D2023', light: '#EEF0F1', night: '#000000' };

function applyTheme() {
  const s = Storage.getSettings();
  const mode = s.mode || 'dark';
  document.documentElement.dataset.mode = mode;
  document.documentElement.dataset.style = s.style || 'iron';
  document.documentElement.dataset.font = s.fontStyle || 'modern';
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.setAttribute('content', MODE_BG_COLORS[mode] || MODE_BG_COLORS.dark);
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

// Accent, font, avatar and background pickers, shown in Settings.
function renderLookPickers(rerender) {
  const settings = Storage.getSettings();
  const swatchWrap = $('#themeSwatches');
  if (swatchWrap) {
    const swatchColors = { iron: 'var(--text)', pink: '#F0559C', sunset: '#FF6B4A', neon: '#B14CFF', forest: '#5EBF63', holiday: '#E0483F', winter: '#6FC3E8', sabrina: '#C81F3C', taylor: '#C9A227' };
    STYLES.forEach(t => {
      const sw = document.createElement('div');
      sw.className = 'theme-swatch' + (settings.style === t ? ' active' : '');
      sw.style.background = swatchColors[t];
      sw.title = t === 'iron' ? 'Iron (default)' : t.charAt(0).toUpperCase() + t.slice(1);
      sw.onclick = () => {
        const tried = [...new Set([...(settings.stylesTried || []), t])];
        Storage.saveSettings({ style: t, stylesTried: tried });
        applyTheme();
        pushImmediate();
        rerender();
      };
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
  const tagWrap = $('#tagColorSwatches');
  if (tagWrap) {
    TAG_COLORS.forEach(c => {
      const sw = document.createElement('div');
      sw.className = 'theme-swatch' + (settings.tagColor === c ? ' active' : '');
      sw.style.background = c;
      sw.onclick = () => { Storage.saveSettings({ tagColor: c }); rerender(); };
      tagWrap.appendChild(sw);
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
  const plan = Storage.getPlan();
  const seen = new Map();
  Object.entries(plan.days).forEach(([day, list]) => {
    (list || []).forEach(ex => {
      const key = ex.exerciseDefId || normalizedExerciseName(ex.name);
      if (!seen.has(key)) seen.set(key, { ...ex, day });
    });
  });
  return [...seen.values()];
}

function normalizedExerciseName(name) { return (name || '').trim().toLowerCase(); }

// Every exercise slot across the whole plan that shares this identity —
// e.g. "Chest Press" on Monday, Wednesday, and Friday are three separate
// plan entries (three separate IDs) but the same real exercise, so their
// history needs to be pooled for progression/PRs to actually work right.
function exerciseIdsForName(name, plan) {
  const target = normalizedExerciseName(name);
  const ids = [];
  Object.values(plan.days).forEach(dayList => {
    (dayList || []).forEach(e => { if (normalizedExerciseName(e.name) === target) ids.push(e.id); });
  });
  return ids;
}

// Prefers exerciseDefId (set by anything added through the exercise
// library going forward) — a stable, unambiguous link that survives even
// if the exercise's display name or plan slot ever changes. Falls back to
// name-matching for older entries created before the library existed.
function logsForExercise(ex, logs, plan) {
  if (ex.exerciseDefId) {
    const direct = logs
      .flatMap(l => (l.exercises || [])
        .filter(e => e.exerciseDefId === ex.exerciseDefId)
        .map(e => ({ date: l.date, ...e })));
    return direct.sort((a, b) => new Date(a.date) - new Date(b.date));
  }
  const idSet = new Set(exerciseIdsForName(ex.name, plan));
  return logs
    .flatMap(l => (l.exercises || [])
      .filter(e => idSet.has(e.exerciseId))
      .map(e => ({ date: l.date, ...e })))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

function bestOneRmEver(ex, logs, plan) {
  const entries = logsForExercise(ex, logs, plan);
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
  progress: { label: 'Progress', tabs: { progress: 'Trends', stats: 'Strength', recovery: 'Recovery' } },
  together: { label: 'Together', tabs: { home: 'Feed', shop: 'Rewards', wellness: 'Habits' } }
};
const lastTabInGroup = {};

function groupOf(tab) { return Object.keys(NAV_GROUPS).find(g => tab in NAV_GROUPS[g].tabs) || null; }

function renderNav() {
  const active = groupOf(state.activeTab);
  if (active) lastTabInGroup[active] = state.activeTab;
  $('#tabNav').innerHTML = `<div class="wordmark">Iron Log</div>` + Object.entries(NAV_GROUPS).map(([key, g]) => `
    <button class="tab-btn${key === active ? ' active' : ''}" data-group="${key}" ${key === active ? 'aria-current="page"' : ''}>
      ${icon(key)}<span>${g.label}</span>${key === 'together' && active !== key && hasUnseenPosts() ? '<i class="nav-dot" title="New activity"></i>' : ''}
    </button>`).join('');
  $all('#tabNav .tab-btn').forEach(b => b.onclick = () => {
    const g = b.dataset.group;
    switchTab(g === active ? Object.keys(NAV_GROUPS[g].tabs)[0] : lastTabInGroup[g] || Object.keys(NAV_GROUPS[g].tabs)[0]);
  });

  const tabs = active ? Object.entries(NAV_GROUPS[active].tabs) : [];
  $('#subNav').innerHTML = tabs.length > 1
    ? `<div class="segmented">${tabs.map(([t, label]) => `<button class="${t === state.activeTab ? 'active' : ''}" data-tab="${t}">${label}</button>`).join('')}</div>` : '';
  $all('#subNav button').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
}

function hasUnseenPosts() {
  if (!Storage.hasAnyProfile()) return false;
  const { name } = Profiles.getActive();
  const seen = Storage.getLastSeenPostsAt(name);
  return Storage.getPosts().some(p => p.authorProfile !== name && (!seen || new Date(p.createdAt) > new Date(seen)));
}

function switchTab(tab) {
  state.activeTab = tab;
  $all('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
  window.scrollTo(0, 0);
  renderActiveTab();
}

function renderActiveTab() {
  if (state.activeTab === 'home') renderHomeTab();
  if (state.activeTab === 'shop') renderShopTab();
  if (state.activeTab === 'wellness') renderWellnessTab();
  if (state.activeTab === 'plan') renderPlanTab();
  if (state.activeTab === 'today') renderTodayTab();
  if (state.activeTab === 'recovery') renderRecoveryTab();
  if (state.activeTab === 'progress') renderProgressTab();
  if (state.activeTab === 'stats') renderStatsTab();
  if (state.activeTab === 'settings') renderSettingsTab();
  renderNav();
  renderPageTitle();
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
const POST_EMOJIS = ['💪', '🔥', '❤️', '👏'];

function timeAgo(iso) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

function notifPermissionButtonHTML() {
  if (!('Notification' in window)) return '';
  if (Notification.permission === 'granted') {
    return `<p class="helper-text">Notifications are on for this device.</p><button class="btn btn-sm" id="testNotifBtn">Send myself a test notification</button>`;
  }
  if (Notification.permission === 'denied') return `<p class="helper-text">Notifications are blocked for this site in your browser settings.</p>`;
  return `<button class="btn btn-sm" id="enableNotifBtn">Enable notifications on this device</button>`;
}

let pendingPhotoDataUrl = null;
const GIFT_TYPES = {
  rose: { emoji: '🌹', label: 'Rose', defaultText: 'sent you a rose 🌹' },
  flowers: { emoji: '💐', label: 'Flowers', defaultText: 'sent you flowers 💐' },
  kiss: { emoji: '💋', label: 'Kiss', defaultText: 'sent you a kiss 💋' },
  heart: { emoji: '❤️', label: 'Love', defaultText: 'sent you some love ❤️' },
  hug: { emoji: '🤗', label: 'Hug', defaultText: 'sent you a hug 🤗' },
  hype: { emoji: '🔥', label: 'Hype', defaultText: 'is hyping you up 🔥' }
};

const APPRECIATION_MESSAGES = [
  "is really proud of you today, no reason needed 💛",
  "wants you to know you're doing great, in and out of the gym 🌷",
  "thinks you make hard days easier just by being around 🤍",
  "is grateful to have you on this team 🫶",
  "wants to remind you how much you're appreciated ✨",
  "thinks you deserve a break and a good cup of something nice today ☕",
  "is sending you a little reminder that you're loved 💗",
  "just wanted to say: you've got this, whatever today looks like 🌼"
];

const SURPRISE_IDEAS = [
  "🍳 Cook a meal neither of you has made before.",
  "🎬 Pick a movie neither of you has seen and no peeking at reviews first.",
  "🌇 Watch the sunset somewhere you've never been for it.",
  "🎲 Board game night — loser makes breakfast tomorrow.",
  "🚶 Take a walk with no destination and see where you end up.",
  "📸 Recreate a photo from early in your relationship.",
  "🧩 Do a puzzle together, no phones until it's done.",
  "🎨 Try a craft or art project you'd both be bad at.",
  "🌌 Find somewhere dark enough to actually see the stars.",
  "☕ Try a coffee shop or restaurant you've driven past a hundred times but never gone in.",
  "📖 Read the same book and talk about it as you go.",
  "🚴 Go somewhere on bikes instead of the car for once.",
  "🕯️ Have a no-plans night — candles, music, just talk.",
  "🎤 Karaoke, even if it's just in the kitchen.",
  "🗺️ Plan a trip you might not take yet, just for the fun of planning it."
];

function resizeImageFile(file, maxWidth = 480, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderCompetitionChipsHTML(activeName) {
  const profiles = getAllProfilesRaw();
  const names = Object.keys(profiles);
  if (names.length < 2) return '';

  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rows = names.map(name => {
    const logs = profiles[name].logs || [];
    const sessionsThisMonth = Consistency.sessionDates(logs).filter(d => d.startsWith(monthKey)).length;
    const color = profiles[name].settings?.tagColor || 'var(--accent)';
    return { name, sessionsThisMonth, color };
  });
  const maxSessions = Math.max(...rows.map(r => r.sessionsThisMonth));

  return `
    <div class="stat-chip stat-chip-wide">
      <div class="stat-chip-lbl">This month</div>
      <div class="stat-chip-competition">
        ${rows.map(r => `<span><span class="stat-chip-dot" style="background:${r.color};"></span>${r.name === activeName ? 'You' : escapeHtml(r.name)} ${r.sessionsThisMonth}${r.sessionsThisMonth === maxSessions && maxSessions > 0 ? ' ★' : ''}</span>`).join('')}
      </div>
    </div>`;
}

function renderDaysTogetherChipHTML(specialDate) {
  if (!specialDate) {
    return `<button class="stat-chip stat-chip-action" id="setDateChip"><div class="stat-chip-lbl">+ Add a date</div></button>`;
  }
  const days = Math.floor((new Date(isoDate() + 'T00:00:00') - new Date(specialDate + 'T00:00:00')) / (24 * 3600 * 1000));
  return `
    <button class="stat-chip" id="setDateChip">
      <div class="stat-chip-num">${Math.abs(days)}</div>
      <div class="stat-chip-lbl">day${Math.abs(days) === 1 ? '' : 's'} ${days >= 0 ? 'together' : 'to go'}</div>
    </button>`;
}

let blackjack = { deck: [], hands: [], activeHandIndex: 0, dealerCards: [], status: 'idle' };

function freshShuffledDeck() {
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const suits = ['\u2660', '\u2665', '\u2666', '\u2663'];
  const deck = [];
  suits.forEach(suit => ranks.forEach(rank => deck.push({ rank, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function cardValue(rank) {
  if (rank === 'A') return 11;
  if (['J', 'Q', 'K'].includes(rank)) return 10;
  return Number(rank);
}

function handTotal(cards) {
  let total = cards.reduce((sum, c) => sum + cardValue(c.rank), 0);
  let aces = cards.filter(c => c.rank === 'A').length;
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

function isBlackjackHand(cards) { return cards.length === 2 && handTotal(cards) === 21; }

function cardHTML(card, hidden, delay) {
  const style = delay ? ` style="animation-delay:${delay}s;"` : '';
  if (hidden) return `<div class="bj-card bj-card-back"${style}>?</div>`;
  const isRed = card.suit === '\u2665' || card.suit === '\u2666';
  return `<div class="bj-card${isRed ? ' bj-card-red' : ''}"${style}>${card.rank}${card.suit}</div>`;
}

function activeHand() { return blackjack.hands[blackjack.activeHandIndex]; }
function canDouble(hand) { return hand.cards.length === 2 && hand.status === 'active'; }
function canSplit(hand) {
  return hand.cards.length === 2 && hand.status === 'active' && blackjack.hands.length === 1 &&
    cardValue(hand.cards[0].rank) === cardValue(hand.cards[1].rank);
}

function updateBalanceDisplays() {
  const newBalance = Storage.getTokens();
  const balanceNumEl = $('.token-teaser-num', panelShopEl());
  if (balanceNumEl) balanceNumEl.textContent = newBalance;
}

function renderBlackjackTable() {
  const area = $('#blackjackArea');
  if (!area) return;
  const dealerHidden = blackjack.status === 'playing';
  const dealerTotal = dealerHidden ? cardValue(blackjack.dealerCards[0].rank) : handTotal(blackjack.dealerCards);
  const multiHand = blackjack.hands.length > 1;

  const handHTML = (hand, i) => {
    const total = handTotal(hand.cards);
    const isActive = blackjack.status === 'playing' && i === blackjack.activeHandIndex;
    const statusTag = hand.status === 'bust' ? ' — bust' : hand.status === 'blackjack' ? ' — blackjack!' : '';
    return `
      <div class="bj-row${isActive ? ' bj-row-active' : ''}">
        <div class="bj-label">${multiHand ? `Hand ${i + 1}` : 'You'} (${total})${statusTag}</div>
        <div class="bj-hand">${hand.cards.map((c, ci) => cardHTML(c, false, ci * 0.08)).join('')}</div>
      </div>`;
  };

  area.innerHTML = `
    <div class="bj-row">
      <div class="bj-label">Dealer${dealerHidden ? '' : ` (${dealerTotal})`}</div>
      <div class="bj-hand">${blackjack.dealerCards.map((c, i) => cardHTML(c, dealerHidden && i === 1, i * 0.08)).join('')}</div>
    </div>
    ${blackjack.hands.map(handHTML).join('')}
    <div id="bjResult" class="helper-text" style="min-height:20px;text-align:center;margin-top:8px;"></div>
    <div class="row" style="justify-content:center;margin-top:10px;flex-wrap:wrap;" id="bjActions"></div>
  `;

  const actions = $('#bjActions');
  if (blackjack.status === 'playing') {
    const hand = activeHand();
    const mkBtn = (label, primary, onclick) => {
      const b = document.createElement('button');
      b.className = 'btn btn-sm' + (primary ? ' btn-primary' : '');
      b.textContent = label;
      b.onclick = onclick;
      return b;
    };
    actions.appendChild(mkBtn('Hit', true, () => bjHit()));
    actions.appendChild(mkBtn('Stand', false, () => bjStand()));
    if (canDouble(hand) && hand.wager <= Storage.getTokens()) actions.appendChild(mkBtn('Double down', false, () => bjDouble()));
    if (canSplit(hand) && hand.wager <= Storage.getTokens()) actions.appendChild(mkBtn('Split', false, () => bjSplit()));
  } else if (blackjack.status === 'done') {
    const newBtn = document.createElement('button');
    newBtn.className = 'btn btn-sm btn-primary';
    newBtn.textContent = 'New hand';
    newBtn.onclick = () => { blackjack = { deck: [], hands: [], activeHandIndex: 0, dealerCards: [], status: 'idle' }; renderShopTab(); };
    actions.appendChild(newBtn);
  }
}

function bjHit() {
  const hand = activeHand();
  hand.cards.push(blackjack.deck.pop());
  if (handTotal(hand.cards) > 21) { hand.status = 'bust'; advanceOrResolve(); }
  else renderBlackjackTable();
}

function bjStand() {
  activeHand().status = 'stood';
  advanceOrResolve();
}

function bjDouble() {
  const hand = activeHand();
  if (hand.wager > Storage.getTokens()) { toast("You don't have enough tokens to double."); return; }
  Storage.addTokens(-hand.wager, 'Blackjack double down');
  hand.wager *= 2;
  hand.cards.push(blackjack.deck.pop());
  hand.status = handTotal(hand.cards) > 21 ? 'bust' : 'stood';
  updateBalanceDisplays();
  advanceOrResolve();
}

function bjSplit() {
  const hand = activeHand();
  if (hand.wager > Storage.getTokens()) { toast("You don't have enough tokens to split."); return; }
  Storage.addTokens(-hand.wager, 'Blackjack split');
  const isAces = hand.cards[0].rank === 'A';
  const hand1 = { cards: [hand.cards[0], blackjack.deck.pop()], wager: hand.wager, status: 'active', fromSplit: true };
  const hand2 = { cards: [hand.cards[1], blackjack.deck.pop()], wager: hand.wager, status: 'active', fromSplit: true };
  if (isAces) { hand1.status = 'stood'; hand2.status = 'stood'; } // standard rule: split aces get one card each, then must stand
  blackjack.hands = [hand1, hand2];
  blackjack.activeHandIndex = 0;
  updateBalanceDisplays();
  if (hand1.status !== 'active') advanceOrResolve();
  else renderBlackjackTable();
}

// Moves to the next hand still awaiting a decision, or — once every hand
// is stood/bust/blackjack — plays out the dealer and resolves everything.
function advanceOrResolve() {
  const nextIdx = blackjack.hands.findIndex((h, i) => i > blackjack.activeHandIndex && h.status === 'active');
  if (nextIdx !== -1) { blackjack.activeHandIndex = nextIdx; renderBlackjackTable(); return; }
  if (blackjack.hands.some(h => h.status === 'active')) { renderBlackjackTable(); return; }

  const allBust = blackjack.hands.every(h => h.status === 'bust');
  if (!allBust) while (handTotal(blackjack.dealerCards) < 17) blackjack.dealerCards.push(blackjack.deck.pop());
  blackjack.status = 'done';
  resolveAllHands();
}

function resolveAllHands() {
  const dealerTotal = handTotal(blackjack.dealerCards);
  const dealerBJ = isBlackjackHand(blackjack.dealerCards);
  const multiHand = blackjack.hands.length > 1;
  let totalCredit = 0;
  const lines = [];
  let anyBigWin = false;

  blackjack.hands.forEach((hand, i) => {
    const label = multiHand ? `Hand ${i + 1}: ` : '';
    const playerTotal = handTotal(hand.cards);
    // A blackjack only pays the 3:2 natural bonus if it wasn't reached via
    // a split — a split-into-21 is a strong hand but not a "natural".
    const isNaturalBJ = hand.status === 'blackjack' && !hand.fromSplit;
    const dealerHasNatural = dealerBJ && !multiHand;
    let credit = 0, color = 'var(--text)', text = '';

    if (hand.status === 'bust') {
      text = `${label}Bust at ${playerTotal} \u2014 lost ${hand.wager}.`;
      color = 'var(--amber)';
    } else if (isNaturalBJ && dealerHasNatural) {
      credit = hand.wager;
      text = `${label}Both blackjack \u2014 push, ${hand.wager} returned.`;
    } else if (isNaturalBJ) {
      credit = Math.round(hand.wager * 2.5);
      text = `${label}Blackjack! \ud83c\udf89 Bet ${hand.wager}, paid 3:2 \u2014 ${credit} total.`;
      color = 'var(--gold)';
      anyBigWin = true;
    } else if (dealerHasNatural) {
      text = `${label}Dealer blackjack \u2014 lost ${hand.wager}.`;
      color = 'var(--amber)';
    } else if (dealerTotal > 21) {
      credit = hand.wager * 2;
      text = `${label}Dealer busts at ${dealerTotal} \u2014 bet ${hand.wager} back, ${credit} total.`;
      color = 'var(--success)';
    } else if (playerTotal > dealerTotal) {
      credit = hand.wager * 2;
      text = `${label}Win, ${playerTotal} to ${dealerTotal} \u2014 bet ${hand.wager} back, ${credit} total.`;
      color = 'var(--success)';
    } else if (playerTotal === dealerTotal) {
      credit = hand.wager;
      text = `${label}Push, ${playerTotal} to ${dealerTotal} \u2014 ${hand.wager} returned.`;
    } else {
      text = `${label}Lost, ${dealerTotal} to ${playerTotal} \u2014 lost ${hand.wager}.`;
      color = 'var(--amber)';
    }
    totalCredit += credit;
    lines.push(`<div style="color:${color};">${text}</div>`);
  });

  if (totalCredit > 0) Storage.addTokens(totalCredit, `Blackjack result`);
  if (anyBigWin) { fireConfetti(); playChime('jackpot'); }
  else if (totalCredit > 0) playChime('pr');

  renderBlackjackTable();
  const resultEl = $('#bjResult');
  if (resultEl) resultEl.innerHTML = lines.join('');
  updateBalanceDisplays();
  pushImmediate();
}

function startBlackjackHand() {
  const wagerInput = $('#wagerInput');
  const dealBtn = $('#dealBtn');
  const wager = Math.floor(Number(wagerInput.value));
  const balance = Storage.getTokens();
  if (!wager || wager < 1) { toast('Enter a wager first.'); return; }
  if (wager > balance) { toast("You don't have that many tokens."); return; }

  Storage.addTokens(-wager, 'Blackjack wager');
  const deck = freshShuffledDeck();
  const playerCards = [deck.pop(), deck.pop()];
  const dealerCards = [deck.pop(), deck.pop()];
  blackjack = {
    deck,
    hands: [{ cards: playerCards, wager, status: isBlackjackHand(playerCards) ? 'blackjack' : 'active', fromSplit: false }],
    activeHandIndex: 0,
    dealerCards,
    status: 'playing'
  };

  dealBtn.style.display = 'none';
  wagerInput.disabled = true;
  $('#blackjackArea').style.display = 'block';
  updateBalanceDisplays();

  if (blackjack.hands[0].status === 'blackjack') advanceOrResolve();
  else renderBlackjackTable();
}

function renderShopTab() {
  const panel = $('#panel-shop');
  const { name: activeName } = Profiles.getActive();
  const tokens = Storage.getTokens();
  const settings = Storage.getSettings();
  const otherNames = Object.keys(getAllProfilesRaw()).filter(n => n !== activeName);

  panel.innerHTML = `
    <div class="token-hero">
      <div class="big-weight">${tokens}<small>tokens</small></div>
      <div class="helper-text">+${settings.tokensPerWorkout} per workout, +${settings.tokensPerPR} per PR</div>
      ${otherNames.length > 0 ? `<button class="btn btn-sm" id="openSendTokensBtn" style="margin-top:8px;">Send tokens</button>` : ''}
      <div id="sendTokensForm"></div>
    </div>
    <div class="card">
      <h3>Shop</h3>
      <div id="shopSection"></div>
    </div>
    <div class="card" style="text-align:center;">
      <h3>Blackjack</h3>
      <p class="helper-text">Win returns your wager plus a matching profit; a natural blackjack pays 3:2. Play as much as you want.</p>
      <div class="row" style="justify-content:center;margin-top:10px;max-width:260px;margin-left:auto;margin-right:auto;">
        <input id="wagerInput" type="number" min="1" max="${Math.max(1, tokens)}" value="${Math.min(10, Math.max(1, tokens))}" ${tokens < 1 || blackjack.status !== 'idle' ? 'disabled' : ''}>
        <button class="btn btn-primary btn-sm" id="dealBtn" ${tokens < 1 || blackjack.status !== 'idle' ? 'disabled' : ''} style="${blackjack.status !== 'idle' ? 'display:none;' : ''}">Deal</button>
      </div>
      <div id="blackjackArea" style="display:none;margin-top:14px;"></div>
    </div>
  `;

  $('#dealBtn').onclick = () => startBlackjackHand();
  renderShopSection($('#shopSection'), activeName);

  // A silent background sync (or just switching tabs and back) would
  // otherwise reset an in-progress hand to the idle "Deal" screen even
  // though the game state is still sitting in memory — restore it instead.
  if (blackjack.status !== 'idle') {
    $('#blackjackArea').style.display = 'block';
    renderBlackjackTable();
  }

  const openSendBtn = $('#openSendTokensBtn');
  if (openSendBtn) openSendBtn.onclick = () => {
    const formEl = $('#sendTokensForm');
    if (formEl.innerHTML) { formEl.innerHTML = ''; return; }
    formEl.innerHTML = `
      <div class="row" style="margin-top:10px;">
        <select id="sendTokensTarget">${otherNames.map(n => `<option>${escapeHtml(n)}</option>`).join('')}</select>
        <input id="sendTokensAmount" type="number" min="1" max="${tokens}" placeholder="Amount">
      </div>
      <button class="btn btn-sm btn-primary" id="confirmSendTokensBtn" style="margin-top:8px;">Send</button>
    `;
    $('#confirmSendTokensBtn').onclick = async () => {
      const target = $('#sendTokensTarget').value;
      const amount = Math.floor(Number($('#sendTokensAmount').value));
      if (!amount || amount < 1) { toast('Enter an amount first.'); return; }
      if (amount > Storage.getTokens()) { toast("You don't have that many tokens."); return; }
      if (!confirm(`Send ${amount} tokens to ${target}?`)) return;
      const btn = $('#confirmSendTokensBtn');
      btn.disabled = true; btn.textContent = 'Sending\u2026';
      const res = await Profiles.sendTokensTo(target, amount);
      toast(res.ok ? `Sent ${amount} tokens to ${target}! \ud83e\udea9` : res.message);
      renderShopTab();
    };
  };
}

function panelShopEl() { return $('#panel-shop'); }


const SHOP_CATEGORIES = {
  tried: 'Have you ever tried this one?',
  dating: 'The Dating Game',
  shopping: 'Shopping Spree',
  anything: 'Anything For You'
};
const SHOP_ICONS = ['🎁', '💐', '🌹', '🍽️', '🎬', '💰', '🛍️', '✨', '🎉', '💎', '🏖️', '☕', '🍷', '🎮', '💆', '🚗', '🎂', '🍫', '📖', '🎵'];

function renderShopSection(container, activeName) {
  const profiles = getAllProfilesRaw();
  const otherNames = Object.keys(profiles).filter(n => n !== activeName);

  // Which shop are we looking at — defaults to a partner's if one exists.
  if (!state.shopViewing || !profiles[state.shopViewing]) {
    state.shopViewing = otherNames[0] || activeName;
  }
  const isOwnShop = state.shopViewing === activeName;
  const items = Storage.getShop(state.shopViewing);
  state.shopCategory = state.shopCategory || 'all';

  const filtered = state.shopCategory === 'all' ? items : items.filter(i => (i.category || 'anything') === state.shopCategory);
  if (state.shopCardIndex === undefined || state.shopCardIndex >= filtered.length) state.shopCardIndex = 0;
  if (state.shopCardIndex < 0) state.shopCardIndex = 0;

  container.innerHTML = `
    <div class="shop-switcher">
      <button class="btn btn-sm${isOwnShop ? ' active' : ''}" data-shop-target="${escapeHtml(activeName)}">My Shop</button>
      ${otherNames.map(n => `<button class="btn btn-sm${state.shopViewing === n ? ' active' : ''}" data-shop-target="${escapeHtml(n)}">${escapeHtml(n)}'s Shop</button>`).join('')}
    </div>
    ${isOwnShop ? `<p class="helper-text">Items you're offering — your partner spends their own tokens to redeem these.</p>` : `<p class="helper-text">Spend your own tokens to redeem from ${escapeHtml(state.shopViewing)}'s shop.</p>`}
    <div class="shop-category-filter">
      <button class="builder-chip${state.shopCategory === 'all' ? ' selected' : ''}" data-cat="all">All</button>
      ${Object.entries(SHOP_CATEGORIES).map(([key, label]) => `<button class="builder-chip${state.shopCategory === key ? ' selected' : ''}" data-cat="${key}">${label}</button>`).join('')}
    </div>
    <div id="shopCardArea"></div>
    ${isOwnShop ? `<button class="btn btn-primary btn-sm" id="addShopItemBtn" style="margin-top:12px;">+ Add item</button>` : ''}
    <div id="addShopItemForm"></div>
  `;

  $all('[data-shop-target]', container).forEach(btn => {
    btn.onclick = () => {
      state.shopViewing = btn.dataset.shopTarget;
      state.shopCategory = 'all';
      state.shopCardIndex = 0;
      renderShopSection(container, activeName);
    };
  });
  $all('[data-cat]', container).forEach(btn => {
    btn.onclick = () => {
      state.shopCategory = btn.dataset.cat;
      state.shopCardIndex = 0;
      renderShopSection(container, activeName);
    };
  });

  renderShopCardArea(container, activeName, isOwnShop, filtered);

  const addBtn = $('#addShopItemBtn', container);
  if (addBtn) addBtn.onclick = () => renderShopItemForm(container, activeName, null);
}

function renderShopCardArea(container, activeName, isOwnShop, filtered) {
  const area = $('#shopCardArea', container);
  if (filtered.length === 0) {
    area.innerHTML = `<div class="empty-state">${isOwnShop ? 'Nothing in this category yet — add something.' : 'Nothing here yet.'}</div>`;
    return;
  }
  const item = filtered[state.shopCardIndex];
  const catLabel = SHOP_CATEGORIES[item.category] || SHOP_CATEGORIES.anything;

  area.innerHTML = `
    <div class="shop-card">
      <div class="shop-card-nav-btn shop-card-prev" ${filtered.length < 2 ? 'style="visibility:hidden;"' : ''} aria-label="Previous item">‹</div>
      <div class="shop-card-inner">
        <div class="shop-card-icon">${item.icon || '🎁'}</div>
        <div class="shop-card-name">${escapeHtml(item.name)}</div>
        <div class="shop-card-cost"><span class="coin-badge" style="width:16px;height:16px;"></span> ${item.cost}</div>
        ${item.description ? `<div class="shop-card-desc">${escapeHtml(item.description)}</div>` : ''}
        <div class="pill shop-card-category">${catLabel}</div>
        <div class="row" style="justify-content:center;margin-top:14px;">
          ${isOwnShop
            ? `<button class="btn btn-sm" id="shopCardEditBtn">Edit</button><button class="btn btn-sm btn-danger" id="shopCardRemoveBtn">Remove</button>`
            : `<button class="btn btn-primary btn-sm" id="shopCardRedeemBtn">Redeem</button>`}
        </div>
      </div>
      <div class="shop-card-nav-btn shop-card-next" ${filtered.length < 2 ? 'style="visibility:hidden;"' : ''} aria-label="Next item">›</div>
    </div>
    <div class="shop-card-position">${state.shopCardIndex + 1} / ${filtered.length}</div>
  `;

  const goPrev = () => { state.shopCardIndex = (state.shopCardIndex - 1 + filtered.length) % filtered.length; renderShopCardArea(container, activeName, isOwnShop, filtered); };
  const goNext = () => { state.shopCardIndex = (state.shopCardIndex + 1) % filtered.length; renderShopCardArea(container, activeName, isOwnShop, filtered); };
  $('.shop-card-prev', area).onclick = goPrev;
  $('.shop-card-next', area).onclick = goNext;

  // Swipe support, with the prev/next buttons above as the accessible fallback.
  const cardEl = $('.shop-card', area);
  let touchStartX = null;
  cardEl.addEventListener('touchstart', (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
  cardEl.addEventListener('touchend', (e) => {
    if (touchStartX === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (dx > 50) goPrev();
    else if (dx < -50) goNext();
    touchStartX = null;
  }, { passive: true });

  const editBtn = $('#shopCardEditBtn', area);
  if (editBtn) editBtn.onclick = () => renderShopItemForm(container, activeName, item);
  const removeBtn = $('#shopCardRemoveBtn', area);
  if (removeBtn) removeBtn.onclick = () => {
    if (!confirm(`Remove "${item.name}" from your shop?`)) return;
    Storage.saveShop(Storage.getShop(activeName).filter(i => i.id !== item.id));
    pushImmediate();
    renderShopSection(container, activeName);
  };
  const redeemBtn = $('#shopCardRedeemBtn', area);
  if (redeemBtn) redeemBtn.onclick = () => {
    if (!confirm(`Redeem "${item.name}" for ${item.cost} tokens?`)) return;
    const res = Storage.redeemReward(state.shopViewing, item.id);
    toast(res.ok ? `Redeemed "${item.name}"! 🎁` : res.message);
    if (res.ok) { pushImmediate(); renderShopTab(); }
  };
}

function renderShopItemForm(container, activeName, existing) {
  const formEl = $('#addShopItemForm', container);
  const myShop = Storage.getShop(activeName);
  formEl.innerHTML = `
    <div class="card" style="margin-top:12px;">
      <h3>${existing ? 'Edit item' : 'New item'}</h3>
      <div class="row">
        <input id="newItemName" placeholder="Item name" value="${existing ? escapeHtml(existing.name) : ''}">
        <input id="newItemCost" type="number" placeholder="Cost in tokens" min="1" value="${existing ? existing.cost : ''}">
      </div>
      <input id="newItemDesc" placeholder="Description (optional)" style="margin-top:6px;" value="${existing ? escapeHtml(existing.description || '') : ''}">
      <label style="margin-top:10px;">Icon</label>
      <div class="builder-chip-group" id="newItemIcons"></div>
      <label style="margin-top:10px;">Category</label>
      <div class="builder-chip-group" id="newItemCategory"></div>
      <div class="row" style="margin-top:10px;">
        <button class="btn btn-sm btn-primary" id="saveNewItemBtn">${existing ? 'Save changes' : 'Save item'}</button>
        <button class="btn btn-sm" id="cancelNewItemBtn">Cancel</button>
      </div>
    </div>
  `;
  let pickedIcon = existing?.icon || SHOP_ICONS[0];
  let pickedCategory = existing?.category || 'anything';

  const iconWrap = $('#newItemIcons', formEl);
  SHOP_ICONS.forEach(icon => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'builder-chip' + (pickedIcon === icon ? ' selected' : '');
    chip.style.fontSize = '16px';
    chip.textContent = icon;
    chip.onclick = () => { pickedIcon = icon; $all('.builder-chip', iconWrap).forEach(c => c.classList.toggle('selected', c === chip)); };
    iconWrap.appendChild(chip);
  });
  const catWrap = $('#newItemCategory', formEl);
  Object.entries(SHOP_CATEGORIES).forEach(([key, label]) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'builder-chip' + (pickedCategory === key ? ' selected' : '');
    chip.textContent = label;
    chip.onclick = () => { pickedCategory = key; $all('.builder-chip', catWrap).forEach(c => c.classList.toggle('selected', c === chip)); };
    catWrap.appendChild(chip);
  });

  $('#saveNewItemBtn', formEl).onclick = () => {
    const name = $('#newItemName', formEl).value.trim();
    const cost = Number($('#newItemCost', formEl).value) || 0;
    const desc = $('#newItemDesc', formEl).value.trim();
    if (!name || cost <= 0) { toast('Give it a name and a cost above 0.'); return; }
    const newItem = { id: existing?.id || uid(), name, cost, description: desc, icon: pickedIcon, category: pickedCategory };
    const updated = existing ? myShop.map(i => i.id === existing.id ? newItem : i) : [...myShop, newItem];
    Storage.saveShop(updated);
    pushImmediate();
    formEl.innerHTML = '';
    state.shopCategory = 'all';
    state.shopCardIndex = updated.length - 1;
    renderShopSection(container, activeName);
  };
  $('#cancelNewItemBtn', formEl).onclick = () => { formEl.innerHTML = ''; };
}

const WELLNESS_SECTIONS = { water: 'Water', library: 'Reading', study: 'Study', cardio: 'Cardio' };

function renderWellnessTab() {
  const panel = $('#panel-wellness');
  const { name: activeName } = Profiles.getActive();

  panel.innerHTML = `
    <div class="shop-category-filter">
      ${Object.entries(WELLNESS_SECTIONS).map(([key, label]) => `<button class="builder-chip${state.wellnessSection === key ? ' selected' : ''}" data-wsec="${key}">${label}</button>`).join('')}
    </div>
    <div id="wellnessSectionArea"></div>
  `;
  $all('[data-wsec]', panel).forEach(btn => {
    btn.onclick = () => { state.wellnessSection = btn.dataset.wsec; renderWellnessTab(); };
  });

  const area = $('#wellnessSectionArea');
  if (state.wellnessSection === 'water') renderWaterSection(area, activeName);
  if (state.wellnessSection === 'library') renderLibrarySection(area, activeName);
  if (state.wellnessSection === 'study') renderStudySection(area, activeName);
  if (state.wellnessSection === 'cardio') renderCardioSection(area, activeName);
}

/* ---------------- WATER ---------------- */
function renderWaterSection(area, activeName) {
  const done = Storage.hasRedeemedWaterToday();
  area.innerHTML = `
    <div class="card" style="text-align:center;">
      <h3>Water</h3>
      <p class="helper-text">Women: 11.5 cups · Men: 15.5 cups</p>
      ${done
        ? `<p class="helper-text" style="color:var(--success);margin-top:10px;">✓ Already redeemed today — nice.</p>`
        : `<button class="btn btn-primary" id="redeemWaterBtn" style="margin-top:8px;">Redeem +10 <span class="coin-badge" style="width:13px;height:13px;"></span></button>`}
      <p class="helper-text" style="margin-top:10px;">Once per day, per person.</p>
    </div>
  `;
  const btn = $('#redeemWaterBtn');
  if (btn) btn.onclick = () => {
    const ok = confirm('Are you sure you drank enough water today?\n\nWomen: 11.5 cups\nMen: 15.5 cups');
    if (!ok) return;
    const res = Storage.redeemWater();
    if (res.ok) { toast('+10 tokens 💧'); pushImmediate(); renderWaterSection(area, activeName); }
    else toast(res.message);
  };
}

/* ---------------- LIBRARY ---------------- */
function renderLibrarySection(area, activeName) {
  const profiles = getAllProfilesRaw();
  const otherNames = Object.keys(profiles).filter(n => n !== activeName);
  if (!state.libraryViewing || !profiles[state.libraryViewing]) state.libraryViewing = activeName;
  const isOwn = state.libraryViewing === activeName;
  const books = Storage.getLibrary(state.libraryViewing);

  area.innerHTML = `
    <div class="shop-switcher">
      <button class="btn btn-sm${isOwn ? ' active' : ''}" data-lib-target="${escapeHtml(activeName)}">My Library</button>
      ${otherNames.map(n => `<button class="btn btn-sm${state.libraryViewing === n ? ' active' : ''}" data-lib-target="${escapeHtml(n)}">${escapeHtml(n)}'s Library</button>`).join('')}
    </div>
    <div id="bookshelf" class="bookshelf"></div>
    ${isOwn ? `<button class="btn btn-primary btn-sm" id="addBookBtn" style="margin-top:10px;">+ Add book</button>` : ''}
    <div id="addBookForm"></div>
  `;
  $all('[data-lib-target]', area).forEach(btn => {
    btn.onclick = () => { state.libraryViewing = btn.dataset.libTarget; renderLibrarySection(area, activeName); };
  });

  const shelf = $('#bookshelf', area);
  if (books.length === 0) {
    shelf.innerHTML = `<div class="empty-state">${isOwn ? 'No books yet — add one to start earning tokens by the page.' : 'No books on this shelf yet.'}</div>`;
  } else {
    shelf.innerHTML = '';
    books.forEach(book => {
      const pct = Math.round((book.pagesRead / book.totalPages) * 100);
      const card = document.createElement('div');
      card.className = 'book-card';
      card.innerHTML = `
        <div class="book-title">${escapeHtml(book.title)}</div>
        <div class="exercise-meta">${escapeHtml(book.author || 'Unknown author')}</div>
        <div class="muscle-bar-track" style="margin-top:8px;"><div class="muscle-bar-fill" style="width:${pct}%;background:var(--accent);"></div></div>
        <div class="book-progress-text">${book.pagesRead} / ${book.totalPages} pages (${pct}%)</div>
        <div id="bookDetail-${book.id}"></div>
      `;
      if (isOwn) {
        const editRow = document.createElement('div');
        editRow.className = 'row';
        editRow.style.marginTop = '8px';
        editRow.innerHTML = `
          <input type="number" min="0" max="${book.totalPages}" value="${book.pagesRead}" id="pagesInput-${book.id}">
          <button class="btn btn-sm">Update</button>
          <button class="btn btn-sm btn-danger" style="flex:0 0 auto;">✕</button>
        `;
        const buttons = editRow.querySelectorAll('button');
        buttons[0].onclick = () => {
          const val = Number($(`#pagesInput-${book.id}`, editRow).value);
          const res = Storage.updateBookProgress(book.id, val);
          if (res.ok) {
            toast(res.delta > 0 ? `+${res.delta} tokens 📖` : 'Updated.');
            pushImmediate();
            renderLibrarySection(area, activeName);
          }
        };
        buttons[1].onclick = () => {
          if (!confirm(`Remove "${book.title}" from your shelf? This doesn't refund tokens already earned.`)) return;
          Storage.removeBook(book.id);
          pushImmediate();
          renderLibrarySection(area, activeName);
        };
        card.appendChild(editRow);
      } else {
        card.style.cursor = 'pointer';
        card.onclick = () => {
          const detail = $(`#bookDetail-${book.id}`, card);
          detail.innerHTML = detail.innerHTML
            ? ''
            : `<p class="helper-text" style="margin-top:6px;">${book.pagesRead} of ${book.totalPages} pages read — ${pct}% through.</p>`;
        };
      }
      shelf.appendChild(card);
    });
  }

  const addBtn = $('#addBookBtn', area);
  if (addBtn) addBtn.onclick = () => {
    const formEl = $('#addBookForm', area);
    formEl.innerHTML = `
      <div class="card" style="margin-top:10px;">
        <h3>New book</h3>
        <input id="newBookTitle" placeholder="Title" style="margin-bottom:8px;">
        <input id="newBookAuthor" placeholder="Author" style="margin-bottom:8px;">
        <input id="newBookPages" type="number" min="1" placeholder="Total pages">
        <div class="row" style="margin-top:10px;">
          <button class="btn btn-sm btn-primary" id="saveBookBtn">Save book</button>
          <button class="btn btn-sm" id="cancelBookBtn">Cancel</button>
        </div>
      </div>
    `;
    $('#saveBookBtn', formEl).onclick = () => {
      const title = $('#newBookTitle', formEl).value.trim();
      const author = $('#newBookAuthor', formEl).value.trim();
      const pages = Number($('#newBookPages', formEl).value) || 0;
      if (!title || pages < 1) { toast('Give it a title and a page count.'); return; }
      Storage.addBook(title, author, pages);
      pushImmediate();
      renderLibrarySection(area, activeName);
    };
    $('#cancelBookBtn', formEl).onclick = () => { formEl.innerHTML = ''; };
  };
}

/* ---------------- STUDY ---------------- */
function renderStudySection(area, activeName) {
  const log = Storage.getStudyLog();
  area.innerHTML = `
    <div class="card">
      <h3>Log a study session</h3>
      <input id="studySubject" placeholder="What did you study?" style="margin-bottom:8px;">
      <input id="studyMinutes" type="number" min="1" placeholder="Minutes">
      <p class="helper-text">5 tokens per 10 minutes, plus up to 50 bonus tokens if AI evaluates your recall.</p>
      <button class="btn btn-primary btn-sm" id="logStudyBtn">Log session</button>
      <div id="studyRecallArea"></div>
    </div>
    <div class="card">
      <h3>History</h3>
      <div id="studyHistory"></div>
    </div>
  `;
  const historyEl = $('#studyHistory', area);
  if (log.length === 0) {
    historyEl.innerHTML = `<div class="empty-state">No study sessions logged yet.</div>`;
  } else {
    historyEl.innerHTML = '';
    log.slice(0, 20).forEach(s => {
      const row = document.createElement('div');
      row.className = 'exercise-row';
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      if (s.feedback || s.recallText) row.style.cursor = 'pointer';
      row.innerHTML = `
        <div>
          <div class="exercise-name">${escapeHtml(s.subject)}</div>
          <div class="exercise-meta">${s.minutes}m · ${s.date}${s.bonus ? ` · +${s.bonus} recall bonus` : ''}${s.feedback ? ' · tap to see why' : ''}</div>
        </div>
        <div class="study-recall-detail" style="display:none;"></div>
      `;
      if (s.feedback || s.recallText) {
        row.onclick = () => {
          const detail = row.querySelector('.study-recall-detail');
          const open = detail.style.display !== 'none';
          detail.style.display = open ? 'none' : 'block';
          if (!open) {
            detail.innerHTML = `
              ${s.recallText ? `<p class="helper-text" style="margin-top:8px;"><strong>What you wrote:</strong> ${escapeHtml(s.recallText)}</p>` : ''}
              ${s.feedback ? `<p class="helper-text" style="margin-top:6px;"><strong>Why it scored ${s.bonus}/50:</strong> ${escapeHtml(s.feedback)}</p>` : ''}
            `;
          }
        };
      }
      historyEl.appendChild(row);
    });
  }

  $('#logStudyBtn', area).onclick = () => {
    const subject = $('#studySubject', area).value.trim();
    const minutes = Number($('#studyMinutes', area).value);
    if (!subject || !minutes || minutes < 1) { toast('Enter a subject and a duration.'); return; }
    const recallArea = $('#studyRecallArea', area);
    recallArea.innerHTML = `
      <div class="rx-box" style="margin-top:10px;">
        Session logged for the base reward. Now tell me what you learned for a shot at up to 50 bonus tokens:
      </div>
      <textarea id="studyRecallInput" rows="3" placeholder="What do you remember from this session?" style="margin-top:8px;"></textarea>
      <div class="row" style="margin-top:8px;">
        <button class="btn btn-sm btn-primary" id="submitRecallBtn">Submit recall</button>
        <button class="btn btn-sm" id="skipRecallBtn">Skip bonus</button>
      </div>
    `;
    $('#submitRecallBtn', recallArea).onclick = async () => {
      const recallText = $('#studyRecallInput', recallArea).value.trim();
      const btn = $('#submitRecallBtn', recallArea);
      btn.disabled = true; btn.textContent = 'Evaluating…';
      const result = await AI.evaluateStudyRecall(subject, minutes, recallText);
      const bonus = result.ok ? result.score : 0;
      const total = Storage.addStudySession(subject, minutes, recallText, bonus, result.ok ? result.feedback : '');
      pushImmediate();
      toast(result.ok
        ? `+${total} tokens total (${bonus} recall bonus). ${result.feedback || ''}`
        : `Logged — ${result.message}`);
      renderStudySection(area, activeName);
    };
    $('#skipRecallBtn', recallArea).onclick = () => {
      const total = Storage.addStudySession(subject, minutes, '', 0);
      pushImmediate();
      toast(`+${total} tokens.`);
      renderStudySection(area, activeName);
    };
  };
}

/* ---------------- CARDIO ---------------- */
function renderCardioSection(area, activeName) {
  const log = Storage.getCardioLog();
  const CARDIO_TYPES = ['Walking', 'Running', 'Swimming', 'Cycling', 'Rowing', 'Other'];
  area.innerHTML = `
    <div class="card">
      <h3>Log cardio</h3>
      <div class="builder-chip-group" id="cardioTypeChips"></div>
      <input id="cardioMinutes" type="number" min="1" placeholder="Minutes" style="margin-top:10px;">
      <p class="helper-text">1 token per 2 minutes.</p>
      <button class="btn btn-primary btn-sm" id="logCardioBtn">Log cardio</button>
    </div>
    <div class="card">
      <h3>History</h3>
      <div id="cardioHistory"></div>
    </div>
  `;
  let pickedType = CARDIO_TYPES[0];
  const chipWrap = $('#cardioTypeChips', area);
  CARDIO_TYPES.forEach(t => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'builder-chip' + (t === pickedType ? ' selected' : '');
    chip.textContent = t;
    chip.onclick = () => { pickedType = t; $all('.builder-chip', chipWrap).forEach(c => c.classList.toggle('selected', c === chip)); };
    chipWrap.appendChild(chip);
  });

  const historyEl = $('#cardioHistory', area);
  if (log.length === 0) {
    historyEl.innerHTML = `<div class="empty-state">No cardio logged yet.</div>`;
  } else {
    historyEl.innerHTML = log.slice(0, 20).map(c => `
      <div class="exercise-row">
        <div>
          <div class="exercise-name">${escapeHtml(c.type)}</div>
          <div class="exercise-meta">${c.minutes}m · ${c.date}</div>
        </div>
      </div>
    `).join('');
  }

  $('#logCardioBtn', area).onclick = () => {
    const minutes = Number($('#cardioMinutes', area).value);
    if (!minutes || minutes < 1) { toast('Enter a duration first.'); return; }
    const coins = Storage.addCardioSession(pickedType, minutes);
    pushImmediate();
    toast(`+${coins} tokens 🏃`);
    renderCardioSection(area, activeName);
  };
}

function openPhotoViewer(dataUrl) {
  const overlay = document.createElement('div');
  overlay.className = 'photo-viewer-overlay';
  overlay.innerHTML = `<img src="${dataUrl}" class="photo-viewer-img"><button class="photo-viewer-close" aria-label="Close">✕</button>`;
  overlay.onclick = () => overlay.remove();
  document.body.appendChild(overlay);
}

// Generic bottom-sheet modal — used to tuck occasional-use Home features
// (Reasons Why, Surprise Us, Photos) behind a single tap instead of
// leaving every one of them permanently expanded on the page.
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

const GARDEN_STAGES = [
  { threshold: 0, emoji: '🌱', label: 'Just planted' },
  { threshold: 20, emoji: '🌿', label: 'Sprouting' },
  { threshold: 50, emoji: '🪴', label: 'Growing' },
  { threshold: 100, emoji: '🌳', label: 'Thriving' },
  { threshold: 180, emoji: '🌸', label: 'Blooming' },
  { threshold: 300, emoji: '🌺', label: 'Full bloom' }
];

function computeGardenStage() {
  const profiles = getAllProfilesRaw();
  let totalSessions = 0;
  Object.values(profiles).forEach(p => { totalSessions += (p.logs || []).length; });
  const posts = Storage.getPosts();
  const totalGifts = posts.filter(p => p.type === 'gift').length;
  const keepsakes = Storage.getKeepsakes().length;
  const jointStreak = Storage.jointStreakWeeks();

  const score = totalSessions * 2 + posts.length + totalGifts * 3 + keepsakes * 4 + jointStreak * 10;

  let stageIdx = 0;
  for (let i = 0; i < GARDEN_STAGES.length; i++) if (score >= GARDEN_STAGES[i].threshold) stageIdx = i;
  const stage = GARDEN_STAGES[stageIdx];
  const next = GARDEN_STAGES[stageIdx + 1];
  const progress = next ? Math.round(((score - stage.threshold) / (next.threshold - stage.threshold)) * 100) : 100;
  return { score, stage, next, progress };
}

function renderGardenCardHTML() {
  const { stage, next, progress } = computeGardenStage();
  return `
    <div class="garden-card">
      <span class="garden-emoji">${stage.emoji}</span>
      <div>
        <div class="garden-label">Your garden: ${stage.label.toLowerCase()}</div>
        ${next ? `<div class="muscle-bar-track"><div class="muscle-bar-fill" style="width:${progress}%;background:var(--success);"></div></div>` : ''}
        <div class="helper-text">Grows with every workout, post and gift.</div>
      </div>
    </div>`;
}

function renderHomeTab() {
  const panel = $('#panel-home');
  const posts = Storage.getPosts();
  const { name: activeName } = Profiles.getActive();
  const settings = Storage.getSettings();
  const jointStreak = Storage.jointStreakWeeks();
  const tokens = Storage.getTokens();

  const lastSeen = Storage.getLastSeenPostsAt(activeName);
  const unseenGift = posts.find(p => p.giftType && p.authorProfile !== activeName && (!lastSeen || new Date(p.createdAt) > new Date(lastSeen)));

  const QUICK_ACTIONS = [
    { key: 'photo', emoji: '📷', label: 'Photo' },
    { key: 'rose', emoji: '🌹', label: 'Rose' },
    { key: 'flowers', emoji: '💐', label: 'Flowers' },
    { key: 'kiss', emoji: '💋', label: 'Kiss' },
    { key: 'hug', emoji: '🤗', label: 'Hug' },
    { key: 'heart', emoji: '❤️', label: 'Love' },
    { key: 'hype', emoji: '🔥', label: 'Hype' },
    { key: 'appreciation', emoji: '💌', label: 'Thanks' }
  ];

  panel.innerHTML = `
    <div class="ig-stats-strip">
      ${renderDaysTogetherChipHTML(settings.specialDate)}
      ${jointStreak > 0 ? `<div class="stat-chip"><div class="stat-chip-num">${jointStreak}</div><div class="stat-chip-lbl">week streak</div></div>` : ''}
      <button class="stat-chip" id="tokenChip"><div class="stat-chip-num">${tokens}</div><div class="stat-chip-lbl">tokens</div></button>
      ${renderCompetitionChipsHTML(activeName)}
    </div>
    <div id="specialDateEditArea"></div>
    <div class="ig-composer">
      <span class="post-avatar ig-composer-avatar" style="background:${settings.tagColor || 'var(--accent)'};">${avatarFor(activeName)}</span>
      <div class="ig-composer-input-wrap">
        <textarea id="postComposer" rows="1" placeholder="Say something"></textarea>
        <div id="photoPreviewWrap"></div>
      </div>
      <button class="ig-send-btn" id="postBtn" aria-label="Post">${icon('send')}</button>
    </div>
    <input type="file" id="photoInput" accept="image/*" style="display:none;">

    <div class="ig-qa-row">
      ${QUICK_ACTIONS.map(qa => `
        <button class="qa-item" data-qa="${qa.key}">
          <span class="qa-circle">${qa.emoji}</span>
          <span class="qa-label">${qa.label}</span>
        </button>
      `).join('')}
    </div>

    ${renderGardenCardHTML()}

    <div class="home-shortcuts-row">
      <button class="home-shortcut-btn" id="openReasonsBtn">Reasons why</button>
      <button class="home-shortcut-btn" id="openSurpriseBtn">Surprise us</button>
      ${posts.some(p => p.photoDataUrl) ? `<button class="home-shortcut-btn" id="openPhotosBtn">Photos</button>` : ''}
    </div>

    <div id="postsFeed" class="ig-feed"></div>
    ${notifPermissionButtonHTML() ? `<div class="notif-note">${notifPermissionButtonHTML()}</div>` : ''}
  `;

  const dateChip = $('#setDateChip');
  if (dateChip) dateChip.onclick = () => { state.editingSpecialDate = !state.editingSpecialDate; renderHomeTab(); };
  if (state.editingSpecialDate) {
    $('#specialDateEditArea').innerHTML = `
      <div class="card">
        <label>Special date</label>
        <div class="row">
          <input type="date" id="specialDateInput" value="${settings.specialDate || ''}">
          <button class="btn btn-sm btn-primary" id="saveSpecialDateBtn">Save</button>
        </div>
      </div>`;
    $('#saveSpecialDateBtn').onclick = () => {
      const val = $('#specialDateInput').value;
      if (!val) { toast('Pick a date first.'); return; }
      Storage.saveSettings({ specialDate: val });
      pushImmediate();
      state.editingSpecialDate = false;
      renderHomeTab();
    };
  }

  $('#tokenChip').onclick = () => switchTab('shop');

  $('#openSurpriseBtn').onclick = () => {
    openSheetModal('Surprise us', (body) => {
      body.innerHTML = `
        <p class="helper-text">A random idea for the two of you, whenever you're out of ideas.</p>
        <button class="btn btn-primary btn-sm" id="surpriseBtn">Surprise us</button>
        <div id="surpriseResult" class="rx-box" style="display:none;margin-top:12px;text-align:left;"></div>
      `;
      body.querySelector('#surpriseBtn').onclick = () => {
        const idea = SURPRISE_IDEAS[Math.floor(Math.random() * SURPRISE_IDEAS.length)];
        const resultEl = body.querySelector('#surpriseResult');
        resultEl.style.display = 'block';
        resultEl.textContent = idea;
      };
    });
  };

  const openPhotosBtn = $('#openPhotosBtn');
  if (openPhotosBtn) openPhotosBtn.onclick = () => {
    openSheetModal('Our photos', (body) => {
      body.innerHTML = `<div class="photo-gallery photo-gallery-modal" id="modalPhotoGallery"></div>`;
      const galleryEl = body.querySelector('#modalPhotoGallery');
      posts.filter(p => p.photoDataUrl).forEach(p => {
        const img = document.createElement('img');
        img.className = 'photo-gallery-thumb';
        img.src = p.photoDataUrl;
        img.onclick = () => openPhotoViewer(p.photoDataUrl);
        galleryEl.appendChild(img);
      });
    });
  };

  $('#openReasonsBtn').onclick = () => {
    openSheetModal('Reasons why', (body) => {
      body.innerHTML = `
        <p class="helper-text">A running, permanent list — unlike the feed, nothing here ever scrolls away.</p>
        <div class="row">
          <input id="keepsakeInput" placeholder="One reason, big or small…" maxlength="140">
          <button class="btn btn-sm btn-primary" id="addKeepsakeBtn" style="flex:0 0 auto;">Add</button>
        </div>
        <div id="keepsakeList" class="keepsake-list"></div>
      `;
      const renderKeepsakeList = () => {
        const listEl = body.querySelector('#keepsakeList');
        const keepsakes = Storage.getKeepsakes();
        if (keepsakes.length === 0) {
          listEl.innerHTML = `<p class="helper-text">Nothing yet — add the first one.</p>`;
          return;
        }
        listEl.innerHTML = '';
        keepsakes.forEach(k => {
          const row = document.createElement('div');
          row.className = 'keepsake-row';
          row.innerHTML = `
            <span class="post-avatar" style="background:${k.authorColor || 'var(--accent)'};width:20px;height:20px;font-size:9px;">${k.authorProfile ? avatarFor(k.authorProfile) : '?'}</span>
            <span class="keepsake-text">${escapeHtml(k.text)}</span>
            ${k.authorProfile === activeName ? '<button class="keepsake-remove" title="Remove">×</button>' : ''}
          `;
          const removeBtn = row.querySelector('.keepsake-remove');
          if (removeBtn) removeBtn.onclick = () => { Storage.removeKeepsake(k.id, activeName); pushImmediate(); renderKeepsakeList(); };
          listEl.appendChild(row);
        });
      };
      renderKeepsakeList();
      body.querySelector('#addKeepsakeBtn').onclick = () => {
        const input = body.querySelector('#keepsakeInput');
        const text = input.value.trim();
        if (!text) return;
        Storage.addKeepsake(text, activeName, settings.tagColor);
        input.value = '';
        pushImmediate();
        renderKeepsakeList();
      };
      body.querySelector('#keepsakeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') body.querySelector('#addKeepsakeBtn').click(); });
    });
  };

  const renderPhotoPreview = () => {
    const wrap = $('#photoPreviewWrap');
    wrap.innerHTML = pendingPhotoDataUrl
      ? `<div style="position:relative;display:inline-block;margin-top:8px;"><img src="${pendingPhotoDataUrl}" class="photo-preview-img"><button id="removePhotoBtn" class="btn btn-sm" style="position:absolute;top:4px;right:4px;">✕</button></div>`
      : '';
    const removeBtn = $('#removePhotoBtn');
    if (removeBtn) removeBtn.onclick = () => { pendingPhotoDataUrl = null; renderPhotoPreview(); };
  };
  renderPhotoPreview();

  $('#photoInput').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      pendingPhotoDataUrl = await resizeImageFile(file);
      renderPhotoPreview();
    } catch (err) {
      toast("Couldn't read that image — try a different photo.");
    }
  };

  $('#postBtn').onclick = () => {
    const text = $('#postComposer').value.trim();
    if (!text && !pendingPhotoDataUrl) return;
    Storage.addPost({ type: 'comment', authorProfile: activeName, authorColor: settings.tagColor, text, photoDataUrl: pendingPhotoDataUrl || null });
    pendingPhotoDataUrl = null;
    pushImmediate();
    renderHomeTab();
  };

  $all('.qa-item', panel).forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.qa;
      if (key === 'photo') { $('#photoInput').click(); return; }
      if (key === 'appreciation') {
        const msg = APPRECIATION_MESSAGES[Math.floor(Math.random() * APPRECIATION_MESSAGES.length)];
        Storage.addPost({ type: 'appreciation', authorProfile: activeName, authorColor: settings.tagColor, text: `${activeName} ${msg}` });
        fireFalling('heart');
        toast('💌 Sent!');
        pushImmediate();
        renderHomeTab();
        return;
      }
      const gift = GIFT_TYPES[key];
      if (!gift) return;
      const customText = $('#postComposer').value.trim();
      Storage.addPost({ type: 'gift', giftType: key, authorProfile: activeName, authorColor: settings.tagColor, text: customText || gift.defaultText });
      if (key === 'kiss') fireKissMarks();
      else if (key === 'hug') fireHugPulse();
      else if (key === 'hype') fireHypeBurst();
      else fireFalling(key);
      playChime('gift');
      toast(`${gift.emoji} Sent!`);
      pushImmediate();
      renderHomeTab();
    };
  });

  const notifBtn = $('#enableNotifBtn');
  if (notifBtn) notifBtn.onclick = async () => {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') Storage.setLastNotifiedAt(activeName, new Date().toISOString());
    toast(perm === 'granted' ? 'Notifications enabled on this device.' : 'Notifications not enabled.');
    renderHomeTab();
  };
  const testNotifBtn = $('#testNotifBtn');
  if (testNotifBtn) testNotifBtn.onclick = () => {
    const body = 'This is a test — if you see this, notifications are working on this device.';
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then(reg => reg.showNotification('Iron Log', { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' }));
    } else {
      new Notification('Iron Log', { body });
    }
    toast('Test notification sent.');
  };

  const feed = $('#postsFeed');
  if (posts.length === 0) {
    feed.innerHTML = `<div class="empty-state">No activity yet — post something, or complete a workout to share it here.</div>`;
  } else {
    feed.innerHTML = '';
    const visible = posts.slice(0, state.feedVisibleCount);
    visible.forEach(p => feed.appendChild(renderPostCard(p, activeName)));
    if (posts.length > visible.length) {
      const loadMoreBtn = document.createElement('button');
      loadMoreBtn.className = 'btn btn-sm';
      loadMoreBtn.style.margin = '4px auto 0';
      loadMoreBtn.style.display = 'block';
      loadMoreBtn.textContent = `Load more (${posts.length - visible.length} older)`;
      loadMoreBtn.onclick = () => { state.feedVisibleCount += FEED_PAGE_SIZE; renderHomeTab(); };
      feed.appendChild(loadMoreBtn);
    }
  }

  if (unseenGift) {
    if (unseenGift.giftType === 'kiss') fireKissMarks();
    else if (unseenGift.giftType === 'hug') fireHugPulse();
    else if (unseenGift.giftType === 'hype') fireHypeBurst();
    else fireFalling(unseenGift.giftType);
  }
  Storage.setLastSeenPostsAt(activeName, new Date().toISOString());
}

function renderPostCard(p, activeName) {
  const card = document.createElement('div');
  const isWorkout = p.type === 'workout_complete';
  const isGift = p.type === 'gift';
  const isRedemption = p.type === 'redemption';
  const isAppreciation = p.type === 'appreciation';
  card.className = 'ig-post' + (isGift || isRedemption || isAppreciation ? ' ig-post-special' : '');
  card.style.setProperty('--author-color', p.authorColor || 'var(--accent)');
  card.innerHTML = `
    <div class="ig-post-header">
      <span class="post-avatar ig-post-avatar" style="background:${p.authorColor || 'var(--accent)'};">${p.authorProfile ? avatarFor(p.authorProfile) : '?'}</span>
      <div class="ig-post-meta">
        <span class="ig-post-author">${escapeHtml(p.authorProfile || 'Someone')}</span>
        <span class="ig-post-time">${timeAgo(p.createdAt)}</span>
      </div>
    </div>
    <div class="ig-post-body">${isWorkout ? '🏋️ ' : ''}${isGift ? `${GIFT_TYPES[p.giftType]?.emoji || '🎁'} ` : ''}${isAppreciation ? '💌 ' : ''}${escapeHtml(p.text)}</div>
    ${p.photoDataUrl ? `<img src="${p.photoDataUrl}" class="post-photo">` : ''}
    <div class="ig-post-actions" id="reactions-${p.id}"></div>
  `;

  const refreshReactions = () => {
    const fresh = Storage.getPosts().find(x => x.id === p.id) || p;
    const wrap = card.querySelector('.ig-post-actions');
    wrap.innerHTML = '';
    POST_EMOJIS.forEach(emoji => {
      const users = (fresh.reactions && fresh.reactions[emoji]) || [];
      const btn = document.createElement('button');
      btn.className = 'reaction-chip' + (users.includes(activeName) ? ' active' : '');
      btn.textContent = `${emoji}${users.length ? ' ' + users.length : ''}`;
      btn.onclick = () => { Storage.toggleReaction(p.id, emoji, activeName); pushImmediate(); refreshReactions(); };
      wrap.appendChild(btn);
    });
  };
  refreshReactions();

  // Double-tap the post body/photo to heart-react, Instagram-style.
  let lastTap = 0;
  const bodyEl = card.querySelector('.ig-post-body');
  const tapTargets = [bodyEl, card.querySelector('.post-photo')].filter(Boolean);
  tapTargets.forEach(el => {
    el.addEventListener('click', () => {
      const now = Date.now();
      if (now - lastTap < 350) {
        Storage.toggleReaction(p.id, '❤️', activeName);
        pushImmediate();
        refreshReactions();
        burstHeart(card);
      }
      lastTap = now;
    });
  });

  return card;
}

function burstHeart(anchorEl) {
  const heart = document.createElement('div');
  heart.className = 'heart-burst';
  heart.textContent = '❤️';
  anchorEl.style.position = anchorEl.style.position || 'relative';
  anchorEl.appendChild(heart);
  setTimeout(() => heart.remove(), 900);
}

function fireFalling(kind) {
  const symbolSets = {
    rose: ['🌹'], flowers: ['💐', '🌷', '🌼', '🌸'], heart: ['❤️', '💕', '💖'],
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

// A distinct "stamp" effect for kisses — big lip marks that pop onto the
// screen at random spots and fade, rather than falling like the other gifts.
function fireKissMarks() {
  const count = 6;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'kiss-mark';
    el.textContent = '💋';
    el.style.left = `${10 + Math.random() * 70}vw`;
    el.style.top = `${12 + Math.random() * 55}vh`;
    el.style.setProperty('--r', `${-25 + Math.random() * 50}deg`);
    el.style.animationDelay = `${i * 0.12}s`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2400 + i * 120);
  }
}

// A warm expanding-ring pulse from screen center, distinct from the
// particle-based effects — meant to feel like an actual embrace.
function fireHugPulse() {
  for (let i = 0; i < 3; i++) {
    const ring = document.createElement('div');
    ring.className = 'hug-ring';
    ring.style.animationDelay = `${i * 0.25}s`;
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 2000);
  }
  const emoji = document.createElement('div');
  emoji.className = 'hug-emoji';
  emoji.textContent = '🤗';
  document.body.appendChild(emoji);
  setTimeout(() => emoji.remove(), 1600);
}

// A full-circle fire burst plus a quick screen shake — more energetic than
// the romantic gifts, meant to feel like a hype-man moment, not a bouquet.
function fireHypeBurst() {
  document.body.classList.add('hype-shake');
  setTimeout(() => document.body.classList.remove('hype-shake'), 450);
  const count = 10;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'hype-fire';
    const angle = (i / count) * 360 + Math.random() * 20;
    const dist = 110 + Math.random() * 60;
    el.style.setProperty('--dx', `${Math.cos(angle * Math.PI / 180) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(angle * Math.PI / 180) * dist}px`);
    el.style.animationDelay = `${Math.random() * 0.15}s`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1300);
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

function checkForNewActivity() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const { name: activeName } = Profiles.getActive();
  const lastNotified = Storage.getLastNotifiedAt(activeName);
  const posts = Storage.getPosts();
  const fresh = posts.filter(p => p.authorProfile !== activeName && (!lastNotified || new Date(p.createdAt) > new Date(lastNotified)));
  if (fresh.length === 0) return;
  const body = fresh.length === 1
    ? (fresh[0].giftType ? `${GIFT_TYPES[fresh[0].giftType]?.emoji || '🎁'} ${fresh[0].authorProfile} ${fresh[0].text}` : `${fresh[0].authorProfile}: ${fresh[0].text}`)
    : `${fresh.length} new updates from your household`;
  if (navigator.serviceWorker && navigator.serviceWorker.ready) {
    navigator.serviceWorker.ready.then(reg => reg.showNotification('Iron Log', { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' }));
  } else {
    new Notification('Iron Log', { body });
  }
  const newest = fresh.reduce((a, p) => (new Date(p.createdAt) > new Date(a) ? p.createdAt : a), fresh[0].createdAt);
  Storage.setLastNotifiedAt(activeName, newest);
}

function renderPlanTab() {
  const plan = Storage.getPlan();
  const panel = $('#panel-plan');
  const dayExercises = plan.days[state.planDay] || [];
  const daySets = dayExercises.reduce((a, e) => a + Number(e.sets || 0), 0);
  panel.innerHTML = `
    <div class="day-tabs" id="planDayTabs"></div>
    <div class="section-head"><h2>${state.planDay}</h2><span>${dayExercises.length ? `${dayExercises.length} exercise${dayExercises.length === 1 ? '' : 's'}, ${daySets} sets` : 'Rest day'}</span></div>
    <div class="ex-list" id="planExerciseList"></div>
    <div class="btn-pair">
      <button class="btn btn-primary" id="addExerciseBtn">Add exercise</button>
      <button class="btn" id="copyDayBtn">Copy a day</button>
    </div>
    <div id="addExerciseForm"></div>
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
  const openForm = (ex, replace) => {
    renderAddExerciseForm(ex, replace);
    $('#addExerciseForm').scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  if (dayExercises.length === 0) list.innerHTML = `<p class="empty-state">Nothing here yet. Add an exercise to train on ${state.planDay}s.</p>`;
  dayExercises.forEach((ex, idx) => {
    const row = document.createElement('button');
    row.className = 'ex-item';
    row.innerHTML = `
      <span class="ex-item-main"><strong>${escapeHtml(ex.name)}</strong><span>${escapeHtml(ex.muscle)}</span></span>
      <span class="ex-item-target"><strong>${ex.sets} × ${ex.repLow}–${ex.repHigh}</strong><span>${Number(ex.currentWeight) > 0 ? `from ${ex.currentWeight} ${ex.unit}` : 'Bodyweight'}</span></span>`;
    row.onclick = () => {
      const swap = (to) => { const arr = plan.days[state.planDay]; [arr[idx], arr[to]] = [arr[to], arr[idx]]; save(); };
      const options = [
        ['Edit sets, reps and weight', '', () => openForm(ex)],
        ['Replace with another exercise', '', () => openForm(ex, true)]
      ];
      if (idx > 0) options.push(['Move up', '', () => swap(idx - 1)]);
      if (idx < dayExercises.length - 1) options.push(['Move down', '', () => swap(idx + 1)]);
      options.push([`Remove from ${state.planDay}`, '', () => {
        if (!confirm(`Remove ${ex.name} from ${state.planDay}?`)) return;
        plan.days[state.planDay] = plan.days[state.planDay].filter(e => e.id !== ex.id);
        save();
      }, 'danger']);
      openActionSheet(escapeHtml(ex.name), options);
    };
    list.appendChild(row);
  });

  $('#addExerciseBtn').onclick = () => openForm();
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
  const def = Storage.findOrCreateLibraryExercise({
    name: ex.name, muscle: ex.muscle, equipment: ex.equipment, type: ex.type, lowerBody: ex.lowerBody
  });
  return { ...ex, exerciseDefId: def.id, name: def.name, muscle: def.muscle, equipment: def.equipment, type: def.type, lowerBody: def.lowerBody };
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

function renderAddExerciseForm(existing, replaceMode) {
  const settings = Storage.getSettings();
  const container = $('#addExerciseForm');
  const isEdit = !!existing && !replaceMode;
  const isReplace = !!existing && replaceMode;

  // Local wizard state — not global app state, this form's lifecycle is
  // short and self-contained.
  let pickedDef = (isEdit && !isReplace && existing?.exerciseDefId) ? Storage.getLibraryExercise(existing.exerciseDefId) : null;
  let pickedMuscle = pickedDef?.muscle || null;
  let creatingNew = false;

  function render() {
    // Editing day-specific fields on an already-linked exercise skips the
    // picker entirely — identity is locked unless you hit Replace.
    if (isEdit && pickedDef) { renderDayFieldsStep(pickedDef, existing); return; }
    if (isEdit && !pickedDef && !pickedMuscle && existing?.muscle) {
      // Legacy exercise (or one whose library link no longer exists) —
      // let editing it also link it in, using its current muscle as a
      // head start into the picker.
      pickedMuscle = existing.muscle;
    }
    if (creatingNew) { renderCreateStep(); return; }
    if (!pickedMuscle) { renderMuscleStep(); return; }
    if (!pickedDef) { renderPickStep(); return; }
    renderDayFieldsStep(pickedDef, existing);
  }

  function renderMuscleStep() {
    container.innerHTML = `
      <div class="card">
        <h3>${isReplace ? 'Replace exercise' : isEdit ? 'Link this exercise' : 'Add exercise'}, ${state.planDay}</h3>
        ${isEdit && !isReplace ? `<p class="helper-text">This exercise (${escapeHtml(existing.name)}) isn't linked to your library yet — pick a matching exercise below, or create it, so progress tracks correctly across days.</p>` : ''}
        <label>What body part are you training?</label>
        <div class="builder-chip-group" id="muscleChips"></div>
        <button class="btn btn-sm" id="cancelExerciseBtn" style="margin-top:10px;">Cancel</button>
      </div>
    `;
    const wrap = $('#muscleChips', container);
    MUSCLES.forEach(m => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'builder-chip';
      chip.textContent = m;
      chip.onclick = () => { pickedMuscle = m; render(); };
      wrap.appendChild(chip);
    });
    $('#cancelExerciseBtn').onclick = () => { container.innerHTML = ''; };
  }

  function renderPickStep() {
    const options = Storage.getExerciseLibrary().filter(d => d.muscle === pickedMuscle);
    container.innerHTML = `
      <div class="card">
        <h3>${isReplace ? 'Replace exercise' : 'Add exercise'}, ${pickedMuscle.toLowerCase()}</h3>
        ${options.length === 0
          ? `<p class="helper-text">Nothing in your library for ${pickedMuscle} yet — create the first one.</p>`
          : `<label>Pick from your library</label><div class="builder-chip-group" id="defChips"></div>`}
        <button class="btn btn-sm btn-primary" id="createNewDefBtn" style="margin-top:10px;">+ Create new ${pickedMuscle} exercise</button>
        <button class="btn btn-sm" id="backMuscleBtn" style="margin-top:6px;">← Different body part</button>
        <button class="btn btn-sm" id="cancelExerciseBtn" style="margin-top:6px;">Cancel</button>
      </div>
    `;
    if (options.length > 0) {
      const wrap = $('#defChips', container);
      options.forEach(d => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'builder-chip';
        chip.textContent = `${d.name} (${d.equipment})`;
        chip.onclick = () => { pickedDef = d; render(); };
        wrap.appendChild(chip);
      });
    }
    $('#createNewDefBtn').onclick = () => { creatingNew = true; render(); };
    $('#backMuscleBtn').onclick = () => { pickedMuscle = null; render(); };
    $('#cancelExerciseBtn').onclick = () => { container.innerHTML = ''; };
  }

  function renderCreateStep() {
    container.innerHTML = `
      <div class="card">
        <h3>New ${pickedMuscle} exercise</h3>
        <p class="helper-text">This gets added to your exercise library — you'll be able to pick it again on any day, and its progress will always be pooled together.</p>
        <input id="newDefName" placeholder="Exercise name, e.g. Incline dumbbell press" style="margin-bottom:8px;">
        <div class="row">
          <div><label>Equipment</label>
            <select id="newDefEquipment">${EQUIPMENT_TYPES.map(eq => `<option>${eq}</option>`).join('')}</select>
          </div>
          <div><label>Type</label>
            <select id="newDefType">
              <option value="compound">Compound</option>
              <option value="isolation">Isolation</option>
            </select>
          </div>
        </div>
        <div class="row">
          <div><label>Lower body?</label>
            <select id="newDefLower">
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          </div>
        </div>
        <div class="row" style="margin-top:8px;">
          <button class="btn btn-sm btn-primary" id="saveDefBtn">Create & select</button>
          <button class="btn btn-sm" id="backPickBtn">← Back</button>
        </div>
      </div>
    `;
    $('#saveDefBtn').onclick = () => {
      const name = $('#newDefName', container).value.trim();
      if (!name) { toast('Give it a name first.'); return; }
      const def = Storage.addLibraryExercise({
        name, muscle: pickedMuscle,
        equipment: $('#newDefEquipment', container).value,
        type: $('#newDefType', container).value,
        lowerBody: $('#newDefLower', container).value === 'true'
      });
      pushImmediate();
      pickedDef = def;
      creatingNew = false;
      render();
    };
    $('#backPickBtn').onclick = () => { creatingNew = false; render(); };
  }

  function renderDayFieldsStep(def, prior) {
    const suggested = ADVANCED_SET_SUGGESTIONS[def.muscle];
    container.innerHTML = `
      <div class="card">
        <h3>${isEdit && !isReplace ? 'Edit' : isReplace ? 'Replace with' : 'Add'}, ${state.planDay}</h3>
        <div class="exercise-name">${escapeHtml(def.name)}</div>
        <div class="exercise-meta">${def.muscle} · ${def.equipment} · ${def.type}${!isEdit || isReplace ? ` — <a href="#" id="changeDefLink">change</a>` : ''}</div>
        <div class="row" style="margin-top:10px;">
          <div><label>Sets</label><input id="exSets" type="number" value="${prior?.sets ?? 3}" min="1"></div>
          <div><label>Rep range low</label><input id="exRepLow" type="number" value="${prior?.repLow ?? 8}" min="1"></div>
          <div><label>Rep range high</label><input id="exRepHigh" type="number" value="${prior?.repHigh ?? 12}" min="1"></div>
          <div><label>${prior ? 'Current' : 'Starting'} weight (${settings.units})</label><input id="exWeight" type="number" value="${prior?.currentWeight ?? 45}" min="0"></div>
        </div>
        <div class="row">
          <div><label>Counts toward tier (optional)</label>
            <select id="exStandard">
              <option value="">None</option>
              ${Standards.allLifts().map(l => `<option ${prior?.standardLift === l ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          <div><label>Default set style</label>
            <select id="exSetStyle">
              <option value="standard" ${(!prior?.defaultSetStyle || prior.defaultSetStyle === 'standard') ? 'selected' : ''}>Standard</option>
              ${Object.entries(ADVANCED_SET_LABELS).map(([key, label]) => `<option value="${key}" ${prior?.defaultSetStyle === key ? 'selected' : ''}>${label}${key === suggested ? ' ⭐ suggested' : ''}</option>`).join('')}
            </select>
          </div>
        </div>
        <p class="helper-text">If set to a technique other than Standard, this exercise's last set defaults to that type automatically whenever you log it — no RPE tracked on it, and it still counts as one set.</p>
        <div class="row" style="margin-top:8px;">
          <button class="btn btn-primary" id="saveExerciseBtn">${isEdit && !isReplace ? 'Save changes' : isReplace ? 'Replace' : 'Save exercise'}</button>
          <button class="btn" id="cancelExerciseBtn">Cancel</button>
        </div>
      </div>
    `;
    const changeLink = $('#changeDefLink', container);
    if (changeLink) changeLink.onclick = (e) => { e.preventDefault(); pickedDef = null; pickedMuscle = null; render(); };

    $('#saveExerciseBtn').onclick = () => {
      const plan = Storage.getPlan();
      const data = {
        exerciseDefId: def.id,
        name: def.name,
        muscle: def.muscle,
        equipment: def.equipment,
        type: def.type,
        lowerBody: def.lowerBody,
        standardLift: $('#exStandard', container).value || null,
        defaultSetStyle: $('#exSetStyle', container).value || 'standard',
        sets: Number($('#exSets', container).value) || 3,
        repLow: Number($('#exRepLow', container).value) || 8,
        repHigh: Number($('#exRepHigh', container).value) || 12,
        currentWeight: Number($('#exWeight', container).value) || 45,
        unit: settings.units
      };
      if (isEdit || isReplace) {
        const arr = plan.days[state.planDay];
        const idx = arr.findIndex(e => e.id === existing.id);
        arr[idx] = { ...existing, ...data };
      } else {
        if (!plan.days[state.planDay]) plan.days[state.planDay] = [];
        plan.days[state.planDay].push({ id: uid(), ...data });
      }
      Storage.savePlan(plan);
      pushImmediate();
      container.innerHTML = '';
      renderPlanTab();
      toast(isEdit ? 'Exercise updated.' : isReplace ? 'Replaced.' : `Exercise added — it repeats every ${state.planDay} until you change it.`);
    };
    $('#cancelExerciseBtn').onclick = () => { container.innerHTML = ''; };
  }

  render();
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
  const entry = { date: isoDate(), day: 'Off-plan session', exercises: [] };

  parsedExercises.forEach(ex => {
    const lowerBody = ['Quads', 'Hamstrings', 'Glutes', 'Calves'].includes(ex.muscle);
    const def = Storage.findOrCreateLibraryExercise({ name: ex.name, muscle: ex.muscle, equipment: 'Other', type: 'compound', lowerBody });
    const priorBest = bestOneRmEver({ exerciseDefId: def.id, name: def.name }, logs, plan).oneRm;
    const newTop = Progression.topSetOf({ sets: ex.sets });
    if (newTop.oneRm > priorBest && priorBest > 0) prCount++;
    entry.exercises.push({ exerciseId: uid(), exerciseDefId: def.id, name: def.name, muscle: def.muscle, sets: ex.sets });
  });

  // Always logs an entry for today, even if it ends up with zero
  // traditional exercises — a purely cardio/class description (a Pilates
  // or Zumba session) still counts as today's workout, same as if it had
  // been weighted sets.
  Storage.addLog(entry);

  const tokensEarned = (settings.tokensPerWorkout || 10) + prCount * (settings.tokensPerPR || 15);
  Storage.addTokens(tokensEarned, `Logged an off-plan workout${prCount > 0 ? ` + ${prCount} PR${prCount > 1 ? 's' : ''}` : ''}`);
  if (prCount > 0) { fireConfetti(); playChime('pr'); }

  let cardioTokens = 0;
  (cardioActivities || []).forEach(c => { cardioTokens += Storage.addCardioSession(c.type, c.minutes); });

  const parts = [...parsedExercises.map(e => e.name), ...(cardioActivities || []).map(c => `${c.type} (${c.minutes}m)`)];
  const { name: activeName } = Profiles.getActive();
  Storage.addPost({ type: 'workout_complete', authorProfile: activeName, authorColor: settings.tagColor, text: `did an off-plan workout today (${parts.join(', ')})${prCount > 0 ? ` — ${prCount} new PR${prCount > 1 ? 's' : ''} 🎉` : ''}` });

  todaySetsCache = {};
  Storage.clearTodayDraft();
  pushImmediate();
  toast(`+${tokensEarned + cardioTokens} tokens — logged.`);
  renderTodayTab();
}

/* ---------------- BACKGROUND SYNC ---------------- */
let lastAutoSyncCheck = 0;
function hasOpenTransientForm() {
  return ['addShopItemForm', 'planBuilderForm', 'addExerciseForm', 'addBookForm', 'studyRecallArea', 'planReviewResults', 'presetQuestionResult'].some(id => {
    const el = document.getElementById(id);
    return el && el.innerHTML.trim() !== '';
  });
}

// True while the logger is open. A silent background sync must never
// re-render the screen out from under a set being entered.
function isLoggingWorkout() {
  return !!document.querySelector('#workoutModeOverlay');
}

// A hand in progress (or just finished, showing its result) shouldn't get
// silently reset by a background sync — same reasoning as protecting an
// open form or in-progress workout log.
function isPlayingBlackjack() {
  return blackjack.status !== 'idle';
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
      checkForNewActivity();
      // A silent background sync shouldn't yank the screen out from under
      // someone mid-typing into a form (e.g. adding a shop item), or reset
      // a rest timer that's actively counting down between sets — the
      // fresh data is already saved locally either way, it'll just show up
      // next time this tab naturally re-renders instead of right this second.
      const activeEl = document.activeElement;
      const isTyping = activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName);
      const hasRunningTimer = !!document.querySelector('#restCountdown');
      if (!silent || !(isTyping || hasRunningTimer || hasOpenTransientForm() || isLoggingWorkout() || isPlayingBlackjack())) renderActiveTab();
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
    if (type === 'gift') {
      note(880, 0, 0.18); note(1174.66, 0.09, 0.22);
    } else if (type === 'pr') {
      note(523.25, 0, 0.14); note(659.25, 0.1, 0.14); note(783.99, 0.2, 0.22);
    } else if (type === 'jackpot') {
      note(523.25, 0, 0.12); note(659.25, 0.08, 0.12); note(783.99, 0.16, 0.12); note(1046.5, 0.24, 0.3, 0.16);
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
    <div class="headline">
      <h2>${resting.length === 0 ? 'Everything is ready to train' : resting.length === MUSCLES.length ? 'Everything is still recovering' : `${MUSCLES.length - resting.length} of ${MUSCLES.length} muscles are ready`}</h2>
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
  const bestByExercise = {};
  let prCount = 0;
  const sorted = [...logs].sort((a, b) => new Date(a.date) - new Date(b.date));
  sorted.forEach(l => {
    (l.exercises || []).forEach(e => {
      const top = Progression.topSetOf(e);
      const key = e.exerciseDefId || normalizedExerciseName(e.name);
      const prior = bestByExercise[key] || 0;
      if (prior > 0 && top.oneRm > prior) prCount++;
      if (top.oneRm > prior) bestByExercise[key] = top.oneRm;
    });
  });
  return prCount;
}

function hasAdvancedTier(plan, logs, settings) {
  return Standards.allLifts().some(lift => {
    const taggedIds = Object.values(plan.days).flat().filter(e => e.standardLift === lift).map(e => e.id);
    let best = 0;
    logs.forEach(l => (l.exercises || []).forEach(e => {
      if (taggedIds.includes(e.exerciseId)) (e.sets || []).forEach(s => { if (s.weight > best) best = s.weight; });
    }));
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
  return [
    { icon: '🎯', label: 'First Rep', unlocked: total >= 1 },
    { icon: '🔥', label: 'On a Roll', unlocked: streak >= 3, hint: '3-week streak' },
    { icon: '🌋', label: 'Unstoppable', unlocked: streak >= 8, hint: '8-week streak' },
    { icon: '💯', label: 'Century', unlocked: total >= 10, hint: '10 sessions' },
    { icon: '🏋️', label: 'Iron Regular', unlocked: total >= 50, hint: '50 sessions' },
    { icon: '🥇', label: 'New Max', unlocked: prCount >= 1, hint: 'Any PR' },
    { icon: '⚡', label: 'Serial PR Setter', unlocked: prCount >= 5, hint: '5 PRs' },
    { icon: '📈', label: 'Advanced Tier', unlocked: hasAdvancedTier(plan, logs, settings), hint: 'Advanced+ on any lift' },
    { icon: '🎨', label: 'Explorer', unlocked: (settings.stylesTried || []).length >= 3, hint: 'Try 3 styles' }
  ];
}

function renderProgressTab() {
  const logs = Storage.getLogs();
  const plan = Storage.getPlan();
  const settings = Storage.getSettings();
  const panel = $('#panel-progress');
  const adherence = Consistency.adherenceLast7Days(logs, plan);
  const badges = computeBadges(logs, plan, settings);
  const exercises = allPlanExercises();
  if (!exercises.find(e => e.id === state.progressExerciseId)) state.progressExerciseId = exercises[0]?.id || null;

  panel.innerHTML = `
    <section class="trend" id="trend"></section>
    <div class="stat-row">
      <div><strong>${Consistency.currentStreakWeeks(logs)}</strong><span>week streak</span></div>
      <div><strong>${Consistency.totalSessions(logs)}</strong><span>sessions</span></div>
      <div><strong>${adherence === null ? '–' : `${adherence}%`}</strong><span>of plan, last 7 days</span></div>
    </div>
    <div class="section-head"><h3>Trophies</h3><span>${badges.filter(b => b.unlocked).length} of ${badges.length}</span></div>
    <div class="badge-grid">
      ${badges.map(b => `
        <div class="badge-tile${b.unlocked ? ' unlocked' : ''}">
          <div class="badge-icon">${b.icon}</div>
          <div class="badge-label">${b.label}</div>
          ${b.hint ? `<div class="badge-hint">${b.hint}</div>` : ''}
        </div>`).join('')}
    </div>`;

  const trend = $('#trend');
  const chosen = exercises.find(e => e.id === state.progressExerciseId);
  if (!chosen) {
    trend.innerHTML = '<p class="empty-state">Add exercises in Plan and your strength trend will show up here.</p>';
    return;
  }
  const points = logsForExercise(chosen, logs, plan)
    .map(e => ({ date: e.date, y: Progression.topSetOf(e).oneRm }))
    .filter(p => p.y > 0);
  const best = bestOneRmEver(chosen, logs, plan);
  const gain = points.length > 1 ? points[points.length - 1].y - points[0].y : 0;
  trend.innerHTML = `
    <select id="trendPicker" class="title-select" aria-label="Exercise">${exercises.map(e => `<option value="${e.id}" ${e.id === chosen.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`).join('')}</select>
    ${best.oneRm > 0 ? `
      <div class="big-weight">${best.oneRm}<small>${chosen.unit}</small></div>
      <p>Best estimated one-rep max${gain ? `. ${gain > 0 ? 'Up' : 'Down'} ${Math.abs(gain)} ${chosen.unit} since you started.` : ''}</p>` : ''}
    <div id="progressChart"></div>`;
  $('#trendPicker').onchange = (e) => { state.progressExerciseId = e.target.value; renderProgressTab(); };
  Charts.mountLine($('#progressChart'), points, { unit: chosen.unit, label: `${chosen.name}, estimated one-rep max` });
}

/* ---------------- STATS TAB ---------------- */
function renderStatsTab() {
  const settings = Storage.getSettings();
  const logs = Storage.getLogs();
  const plan = Storage.getPlan();
  const manual = settings.manualLifts || {};
  const panel = $('#panel-stats');
  panel.innerHTML = `
    <div id="tierCards" class="tier-list"></div>
    <div class="inline-fields">
      <div><label for="statBw">Bodyweight, ${settings.units}</label><input id="statBw" type="number" inputmode="decimal" value="${settings.bodyweight}"></div>
      <div><label for="statGender">Compare with</label><select id="statGender"><option value="male" ${settings.gender === 'male' ? 'selected' : ''}>Men</option><option value="female" ${settings.gender === 'female' ? 'selected' : ''}>Women</option></select></div>
    </div>
    <div class="section-head"><h3>Weekly sets per muscle</h3></div>
    <div id="volumeRows" class="meter-list"></div>
    <p class="helper-text">Based on your plan and general effective-volume ranges. A guide, not a rule.</p>
  `;

  $('#statBw').onchange = (e) => { const s = Storage.getSettings(); s.bodyweight = Number(e.target.value) || s.bodyweight; Storage.saveSettings(s); renderStatsTab(); };
  $('#statGender').onchange = (e) => { const s = Storage.getSettings(); s.gender = e.target.value; Storage.saveSettings(s); renderStatsTab(); };

  const cardsWrap = $('#tierCards');
  Standards.allLifts().forEach(lift => {
    const taggedIds = Object.values(plan.days).flat().filter(e => e.standardLift === lift).map(e => e.id);
    let best = 0;
    logs.forEach(l => (l.exercises || []).forEach(e => {
      if (taggedIds.includes(e.exerciseId)) {
        (e.sets || []).forEach(s => { if (s.weight > best) best = s.weight; });
      }
    }));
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
      <label>Mode</label>
      <div class="segmented" id="modeToggleRow"></div>
      <label>Accent</label>
      <div class="theme-swatches" id="themeSwatches"></div>
      <label>Font</label>
      <div class="builder-chip-group" id="fontSwatches"></div>
      <label>Background effect</label>
      <div class="builder-chip-group" id="ambientSwatches"></div>
      <label>Your avatar</label>
      <div class="builder-chip-group" id="avatarSwatches"></div>
      <label>Your color in the feed</label>
      <div class="theme-swatches" id="tagColorSwatches"></div>
      </div>
    </details>
    <details class="fold" data-fold="Units and bodyweight"${state.openFolds['Units and bodyweight'] ? ' open' : ''}>
      <summary>Units and bodyweight</summary>
      <div class="fold-body">
      <div class="row">
        <div><label>Units</label><select id="setUnits"><option value="lb" ${s.units==='lb'?'selected':''}>lb</option><option value="kg" ${s.units==='kg'?'selected':''}>kg</option></select></div>
        <div><label>Bodyweight</label><input id="setBw" type="number" value="${s.bodyweight}"></div>
      </div>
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
    <details class="fold" data-fold="Tokens"${state.openFolds['Tokens'] ? ' open' : ''}>
      <summary>Tokens</summary>
      <div class="fold-body">
      <div class="row">
        <div><label>Tokens per workout</label><input id="setTokensWorkout" type="number" min="0" value="${s.tokensPerWorkout}"></div>
        <div><label>Bonus tokens per PR</label><input id="setTokensPR" type="number" min="0" value="${s.tokensPerPR}"></div>
      </div>
      <p class="helper-text">Shared rate for everyone in the household — changing it here changes it for both of you.</p>
      </div>
    </details>
    <details class="fold" data-fold="Barbell, plates and sounds"${state.openFolds['Barbell, plates and sounds'] ? ' open' : ''}>
      <summary>Barbell, plates and sounds</summary>
      <div class="fold-body">
      <div class="row">
        <div><label>Bar weight (${s.units})</label><input id="setBar" type="number" value="${s.barWeight}"></div>
        <div><label>Plates you own (comma separated, ${s.units})</label><input id="setPlates" value="${s.availablePlates.join(', ')}"></div>
      </div>
      <div class="row">
        <div><label>Rest timer sound</label><select id="setRestSound"><option value="true" ${s.restTimerSound?'selected':''}>On</option><option value="false" ${!s.restTimerSound?'selected':''}>Off</option></select></div>
        <div><label>Sound effects (gifts, PRs, jackpots)</label><select id="setSoundEffects"><option value="false" ${!s.soundEffects?'selected':''}>Off</option><option value="true" ${s.soundEffects?'selected':''}>On</option></select></div>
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
    <div style="text-align:center;padding:20px 0;">
      <span id="secretCoinBtn" class="secret-coin-dot" title=""></span>
    </div>
  `;

  $all('.fold', panel).forEach(d => d.addEventListener('toggle', () => { state.openFolds[d.dataset.fold] = d.open; }));

  $('#secretCoinBtn').onclick = () => {
    Storage.addTokens(10, 'Found a secret');
    pushImmediate();
    playChime('pr');
    fireConfetti();
    toast('🪙 +10 tokens — you found the secret.');
  };

  const save = (mut) => { const cur = Storage.getSettings(); mut(cur); Storage.saveSettings(cur); toast('Saved.'); };

  const MODE_OPTIONS = [
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
    { key: 'night', label: 'Night' }
  ];
  const modeWrap = $('#modeToggleRow');
  MODE_OPTIONS.forEach(m => {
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

  $('#setUnits').onchange = e => save(s => s.units = e.target.value);
  $('#setBw').onchange = e => save(s => s.bodyweight = Number(e.target.value) || s.bodyweight);
  $('#setTokensWorkout').onchange = e => save(s => s.tokensPerWorkout = Math.max(0, Number(e.target.value) || 0));
  $('#setTokensPR').onchange = e => save(s => s.tokensPerPR = Math.max(0, Number(e.target.value) || 0));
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
    if (res.ok) checkForNewActivity();
    renderActiveTab();
  };
  $('#pushNowBtn').onclick = async () => {
    $('#syncStatus').textContent = 'Pushing…';
    const res = await Sync.push();
    toast(res.message);
    renderSettingsTab();
  };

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
  together: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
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
  migrateThemeSettings();
  applyTheme();
  if (Storage.hasAnyProfile()) {
    migrateExercisesToLibrary();
    if (!hadProfile) switchTab('today');
  }
});

// One-time, per-profile: links any plan exercise created before the
// exercise library existed into it, so progression/PR pooling is backed
// by a stable defId for everyone, not just exercises added going forward.
function migrateExercisesToLibrary() {
  const plan = Storage.getPlan();
  let changed = false;
  Object.keys(plan.days).forEach(day => {
    plan.days[day] = (plan.days[day] || []).map(ex => {
      if (ex.exerciseDefId) return ex;
      changed = true;
      return linkExerciseToLibrary(ex);
    });
  });
  if (changed) { Storage.savePlan(plan); pushImmediate(); }
}
