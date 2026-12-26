/* ============================================================
   LOGIN — the screens around js/cloud.js and js/reminders.js
   ============================================================ */

const cloudTime = iso => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'not yet');

/* ---------------- SIGNING IN ---------------- */
function openLogin(creating) {
  openSheetModal(creating ? 'Create your login' : 'Sign in', (el, close) => {
    el.innerHTML = `
      <p class="helper-text">${creating ? 'Your workouts and body data move to an account only you can open. This phone keeps its own copy, so the app still works offline.' : 'Your workouts and body data come to this device.'}</p>
      <form class="login-form">
        <label for="loginEmail">Email</label><input id="loginEmail" type="email" autocomplete="username" required>
        <label for="loginPassword">Password</label><input id="loginPassword" type="password" autocomplete="${creating ? 'new-password' : 'current-password'}" minlength="${creating ? 8 : 1}" required>
        ${creating ? '<label for="loginInvite">Invite code</label><input id="loginInvite" autocomplete="off" autocapitalize="characters" spellcheck="false" required>' : ''}
        <p class="form-error" role="alert"></p>
        <div class="sheet-actions"><button class="btn btn-primary btn-big">${creating ? 'Create login' : 'Sign in'}</button></div>
      </form>
      <button class="link-row" type="button" id="loginOther">${creating ? 'I already have a login' : 'I need to create a login'}</button>`;
    $('#loginOther', el).onclick = () => { close(); openLogin(!creating); };
    $('form', el).onsubmit = async e => {
      e.preventDefault();
      const btn = $('form .btn', el), error = $('.form-error', el), label = btn.textContent;
      btn.disabled = true; btn.textContent = 'One moment…'; error.textContent = '';
      try {
        const email = $('#loginEmail', el).value.trim(), password = $('#loginPassword', el).value;
        if (creating) await Cloud.signUp(email, password, $('#loginInvite', el).value.trim());
        else await Cloud.signIn(email, password);
        await moveIn(el, close);
      } catch (err) {
        error.textContent = loginMessage(err, creating);
        btn.disabled = false; btn.textContent = label;
      }
    };
  });
}

function loginMessage(err, creating) {
  if (/invite code/i.test(err.message)) return 'That invite code isn’t right.';
  if (/already registered|already exists/i.test(err.message)) return 'That email already has a login. Sign in instead.';
  if (/invalid login/i.test(err.message)) return 'That email and password don’t match.';
  if (err.kind === 'offline' && creating) return 'Couldn’t reach the database. Check your connection and try again.';
  return err.message;
}

// After signing in: find out which profile on this device is theirs, copy it
// up, then read it back to be sure it arrived.
async function moveIn(el, close) {
  if (Cloud.active()) { // the same person coming back
    close();
    const res = await Cloud.sync();
    toast(res.ok ? 'Signed in and synced.' : res.message);
    redrawAfterLogin();
    return;
  }
  let staleGist = false;
  if (!Cloud.linked() && getDeviceRaw().githubToken) {
    // Start from the newest copy: send what's waiting, or fetch what's there.
    staleGist = !(await (Sync.hasPendingLocalChanges() ? Sync.push() : Sync.pull())).ok;
  }
  const [hasData, members] = await Promise.all([Cloud.hasData(), Cloud.members()]);
  const me = members.find(m => m.user_id === Cloud.session().userId);
  const names = Profiles.list();

  const go = async (local, name) => {
    el.innerHTML = '<p>Copying everything over. Keep Iron Log open for a moment.</p>';
    try {
      const res = await Cloud.link(local, name);
      if (!res.ok) throw new Error(res.message);
      showCheck(el, close, await Cloud.check(), staleGist);
      redrawAfterLogin();
    } catch (err) {
      el.innerHTML = `<p>${escapeHtml(err.message)}</p><p class="helper-text">Nothing on this phone was lost. ${Cloud.linked() ? 'The rest is sent by itself once the connection is back.' : 'You can try again.'}</p>
        <div class="sheet-actions"><button class="btn btn-primary btn-big">${Cloud.linked() ? 'OK' : 'Try again'}</button></div>`;
      $('.btn', el).onclick = () => { if (Cloud.linked()) { close(); redrawAfterLogin(); } else go(local, name); };
    }
  };

  if (hasData && me && names.includes(me.name)) return go(me.name);
  if (names.length) {
    el.innerHTML = `<p><strong>Which of these is you?</strong></p>
      <p class="helper-text">${hasData ? 'Anything only this device has is added to your login. Where they differ, your login wins.' : 'Only the one you pick is copied to your login. Anyone else on this phone makes their own.'}</p>
      <div class="ex-list">${names.map((n, i) => `<button class="ex-item" data-i="${i}"><span class="ex-item-main"><strong>${escapeHtml(n)}</strong><span>${countText(getAllProfilesRaw()[n].logs?.length || 0, 'workout')}</span></span></button>`).join('')}</div>
      <button class="link-row" type="button" id="moveNone">${hasData ? 'None of these' : 'None of these, start fresh'}</button>`;
    $all('[data-i]', el).forEach(b => b.onclick = () => go(names[b.dataset.i]));
    $('#moveNone', el).onclick = () => (hasData ? go(null, me?.name || 'Me') : askName(el, go));
    return;
  }
  if (hasData) return go(null, me?.name || 'Me');
  askName(el, go);
}

function askName(el, go) {
  el.innerHTML = '<p>What should Iron Log call you?</p><form class="inline-form"><input aria-label="Your name" maxlength="40" required><button class="btn btn-primary">Start</button></form>';
  $('form', el).onsubmit = e => { e.preventDefault(); const name = $('input', el).value.trim(); if (name) go(null, name); };
}

function countText(n, word) { return `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`; }

function showCheck(el, close, check, staleGist) {
  const ok = check.matching === check.total;
  el.innerHTML = `
    <p><strong>${ok ? 'Everything arrived.' : `${check.matching.toLocaleString()} of ${check.total.toLocaleString()} records have arrived so far.`}</strong></p>
    <p>Your login now has ${countText(check.workouts, 'workout')}, ${countText(check.weighIns, 'weigh-in')} and ${countText(check.planDays, 'training day')} in your plan.${ok ? ' Each was read back and matches this phone.' : ' The rest is sent in the background.'}</p>
    ${staleGist ? '<p class="helper-text">GitHub couldn’t be reached first, so this is the copy from this phone. If another device has newer workouts, sign in there too.</p>' : ''}
    <p class="helper-text">Your old copy is untouched${getDeviceRaw().githubToken ? ' on GitHub, and' : '. It’s'} saved on this phone too, under Settings, Your login. Cycle data and “This hurt” marks stay on this phone only.</p>
    <div class="sheet-actions"><button class="btn btn-primary btn-big">Done</button></div>`;
  $('.btn', el).onclick = close;
}

function redrawAfterLogin() {
  applyTheme();
  renderProfileButton();
  $('#profilePanel').style.display = 'none';
  if (Storage.hasAnyProfile()) { renderActiveTab(); askForBodyIfMissing(); }
}

/* ---------------- SETTINGS ---------------- */
function loginStatus() {
  const last = Cloud.state()?.lastSync;
  if (Cloud.problem?.kind === 'offline') return `${Cloud.problem.message} Your changes are saved on this phone and go up later. Last synced: ${cloudTime(last)}.`;
  if (Cloud.problem) return `${Cloud.problem.message} Last synced: ${cloudTime(last)}.`;
  return `Last synced: ${cloudTime(last)}.`;
}

function loginFoldHTML() {
  if (!Cloud.available()) return '';
  const s = Cloud.session();
  let body;
  if (Cloud.active()) body = `
      <p>Signed in as <strong>${escapeHtml(s.email)}</strong></p>
      <p class="helper-text" id="cloudStatus">${escapeHtml(loginStatus())}</p>
      <div class="row"><button class="btn btn-sm" id="cloudSyncBtn">Sync now</button><button class="btn btn-sm" id="cloudPasswordBtn">Change password</button><button class="btn btn-sm" id="cloudOutBtn">Sign out</button></div>
      <p class="helper-text">Only you can open your workouts and body data. The days-together date and old posts are shared with the other person here. Cycle data and “This hurt” marks never leave this phone.</p>
      <button class="link-row" id="oldCopyBtn" hidden>Download the copy from before the move</button>`;
  else if (s && !Cloud.linked()) body = '<p>You’re signed in, but nothing has been copied yet.</p><div class="row"><button class="btn btn-primary" id="cloudFinishBtn">Finish setting up</button></div>';
  else if (Cloud.linked()) body = `
      <p>You’re signed out. Everything is still on this phone, but it isn’t syncing.</p>
      <div class="row"><button class="btn btn-primary" id="cloudInBtn">Sign in</button></div>
      ${getDeviceRaw().githubToken ? '<button class="link-row" id="cloudUnlinkBtn">Go back to GitHub sync on this phone</button>' : ''}
      <button class="link-row" id="oldCopyBtn" hidden>Download the copy from before the move</button>`;
  else body = `
      <p>Get a private login, so nobody else can open your workouts and body data, and your devices can’t overwrite each other.</p>
      <div class="row"><button class="btn btn-primary" id="cloudUpBtn">Create my login</button><button class="btn" id="cloudInBtn">Sign in</button></div>
      <p class="helper-text">Your current data stays where it is as well.</p>`;
  return foldHTML('Your login', body) + (Cloud.active() ? foldHTML('Reminders', remindersHTML()) : '');
}
function foldHTML(name, body) {
  return `<details class="fold" data-fold="${name}"${state.openFolds[name] ? ' open' : ''}><summary>${name}</summary><div class="fold-body">${body}</div></details>`;
}

function wireLoginFold(panel) {
  const on = (id, fn) => { const b = $(`#${id}`, panel); if (b) b.onclick = () => fn(b); };
  on('cloudUpBtn', () => openLogin(true));
  on('cloudInBtn', () => openLogin(false));
  on('cloudFinishBtn', () => openSheetModal('Your login', (el, close) => {
    el.innerHTML = '<p>One moment…</p>';
    moveIn(el, close).catch(e => { el.innerHTML = `<p>${escapeHtml(e.message)}</p>`; });
  }));
  on('cloudSyncBtn', async b => { b.disabled = true; b.textContent = 'Syncing…'; const res = await Cloud.sync(); toast(res.message); renderSettingsTab(); });
  on('cloudOutBtn', async b => {
    if (!confirm('Sign out? Your data stays on this phone, and stops syncing until you sign in again.')) return;
    b.disabled = true;
    await Cloud.sync(); // send anything still waiting
    await Cloud.signOut();
    renderSettingsTab();
  });
  on('cloudUnlinkBtn', () => {
    if (!confirm('Go back to GitHub sync? This phone’s current data replaces your profile in the Gist, and stops matching your login.')) return;
    Cloud.unlink(); Cloud.endSession();
    notifyChanged(); // so this phone's newer copy goes up instead of being replaced
    renderSettingsTab();
  });
  on('cloudPasswordBtn', () => openSheetModal('Change password', (el, close) => {
    el.innerHTML = '<form class="login-form"><label for="newPassword">New password</label><input id="newPassword" type="password" autocomplete="new-password" minlength="8" required><p class="form-error" role="alert"></p><div class="sheet-actions"><button class="btn btn-primary btn-big">Save</button></div></form>';
    $('form', el).onsubmit = async e => {
      e.preventDefault();
      try { await Cloud.changePassword($('#newPassword', el).value); close(); toast('Password changed.'); } catch (err) { $('.form-error', el).textContent = err.message; }
    };
  }));
  const old = $('#oldCopyBtn', panel);
  if (old) getOldCopy().then(copy => {
    if (!copy) return;
    old.hidden = false;
    old.onclick = () => downloadJSON(copy, `iron-log-before-move-${copy.savedAt.slice(0, 10)}.json`);
  });
  wireReminders(panel);
}

/* ---------------- REMINDERS ---------------- */
function remindersHTML() {
  if (!Reminders.supported()) {
    const iPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return iPhone && !navigator.standalone
      ? '<p>On an iPhone, reminders only work from the home screen. In Safari, tap Share, then Add to Home Screen, and open Iron Log from there.</p>'
      : '<p>This browser can’t show notifications.</p>';
  }
  const on = Reminders.onHere(), { at } = Reminders.local();
  return `<p>${on ? 'This phone reminds you on days with a workout in your plan. It stays quiet on rest days and once you’ve logged.' : 'Get a notification on days with a workout in your plan, unless you’ve already logged it.'}</p>
    <label for="reminderTime">Time</label><input id="reminderTime" type="time" value="${at}" required>
    <div class="row" style="margin-top:12px;">${on ? '<button class="btn" id="reminderTest">Send a test</button><button class="btn" id="reminderOff">Turn off on this phone</button>' : '<button class="btn btn-primary" id="reminderOn">Turn on reminders</button>'}</div>`;
}

function wireReminders(panel) {
  const run = (id, fn) => {
    const b = $(`#${id}`, panel);
    if (b) b.onclick = async () => {
      const label = b.textContent;
      b.disabled = true; b.textContent = 'One moment…';
      try { await fn(); } catch (e) { toast(escapeHtml(e.message)); }
      b.disabled = false; b.textContent = label;
    };
  };
  const time = $('#reminderTime', panel);
  if (time) time.onchange = async () => {
    if (!time.value || !Reminders.onHere()) return;
    try { await Reminders.setTime(time.value); toast('Saved.'); } catch (e) { toast(escapeHtml(e.message)); }
  };
  run('reminderOn', async () => { await Reminders.turnOn(time.value || '17:00'); toast('Reminders are on.'); renderSettingsTab(); });
  run('reminderOff', async () => { await Reminders.turnOff(); renderSettingsTab(); });
  run('reminderTest', async () => { const { sent } = await Reminders.test(); toast(sent ? 'Sent. It should show up in a few seconds.' : 'It couldn’t be delivered. Turn reminders off and on again.'); });
}

/* ---------------- A PLAN FROM THE OTHER PERSON ---------------- */
let planOfferOpen = false;
async function offerWaitingPlans() {
  if (!Cloud.active() || planOfferOpen || isLoggingWorkout() || document.querySelector('.sheet-overlay')) return;
  let plan;
  try { [plan] = await Cloud.waitingPlans(); } catch (e) { return; }
  if (!plan || planOfferOpen || isLoggingWorkout() || document.querySelector('.sheet-overlay')) return;
  planOfferOpen = true; // asked once each time the app opens
  openSheetModal(`${escapeHtml(plan.name)} sent you a plan`, (el, close) => {
    const days = DAYS.filter(d => plan.plan?.days?.[d]?.length);
    el.innerHTML = `<p>It trains on ${days.length ? days.join(', ') : 'no days yet'}. Using it replaces your current plan. Your history stays.</p>
      <div class="btn-pair"><button class="btn btn-primary" data-use="1">Use it</button><button class="btn">No thanks</button></div>`;
    $all('.btn', el).forEach(b => b.onclick = async () => {
      if (b.dataset.use) {
        Storage.savePlan({ ...plan.plan, days: { ...emptyPlan().days, ...plan.plan.days } });
        Exercises.tidyPlan();
        renderActiveTab();
        toast('Your plan is updated.');
      }
      close();
      try { await Cloud.clearPlan(plan.from_user); } catch (e) { /* asked again next time */ }
    });
  });
}
