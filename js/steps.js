/* ============================================================
   STEPS
   ------------------------------------------------------------
   Browsers can't read Apple Health or Android's Health Connect;
   only apps installed from a store can. So steps get in three ways:
     - an iPhone Shortcut the person sets up once. It reads Health
       and writes steps__<profile>.txt next to the synced data;
     - counting a walk here, from the motion sensor, while the
       screen is on;
     - typing the number in.
   ============================================================ */

const Steps = {
  // Lines like "2026-12-25 8,123". Anything else in the text is ignored.
  importText(text) {
    const saved = Storage.getBody().steps;
    let count = 0;
    for (const [, date, raw] of String(text).matchAll(/(\d{4}-\d{2}-\d{2})\D+?(\d[\d,]*)/g)) {
      const n = Number(raw.replace(/,/g, ''));
      if (date > isoDate() || n > 200000) continue;
      count++;
      if (saved[date]?.src === 'phone' && saved[date].n >= n) continue; // an older or unchanged reading
      Storage.setSteps(date, n, 'phone');
    }
    return count;
  },

  addWalk(n) {
    const today = Storage.getBody().steps[isoDate()];
    // The phone counts the same walk itself, so adding it would double it.
    if (today?.src === 'phone') return false;
    Storage.setSteps(isoDate(), (today?.n || 0) + n, 'manual');
    return true;
  },

  sectionHTML() {
    const { steps, stepGoal } = Storage.getBody();
    const today = steps[isoDate()]?.n || 0;
    const days = Array.from({ length: 7 }, (_, i) => daysAgo(6 - i)).map(d => ({
      value: steps[d]?.n || 0,
      label: new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'narrow' }),
      full: `${shortDate(d)}: ${steps[d] ? `${steps[d].n.toLocaleString()} steps` : 'nothing recorded'}`
    }));
    return `<section class="steps">
      <div class="section-head"><h3>Steps</h3><button class="text-btn" id="stepGoalBtn">Goal ${stepGoal.toLocaleString()}</button></div>
      <div class="big-weight">${today.toLocaleString()}<small>today</small></div>${today >= stepGoal ? '<p class="goal-met">Goal met.</p>' : ''}
      ${Charts.week(days, stepGoal)}
      <div class="btn-pair"><button class="btn" id="walkBtn">Count a walk</button><button class="btn" id="typeStepsBtn">Type them in</button></div>
      <button class="link-row" id="healthBtn"><span>Get steps from my iPhone automatically</span></button>
    </section>`;
  },

  wire(panel) {
    $('#walkBtn', panel).onclick = openWalkSheet;
    $('#healthBtn', panel).onclick = openHealthSheet;
    $('#typeStepsBtn', panel).onclick = () => openNumberSheet('Steps today', 'Copy the total from your phone’s health app or your watch.', Storage.getBody().steps[isoDate()]?.n || '', n => {
      Storage.setSteps(isoDate(), n, 'manual');
      renderFuelTab();
    });
    $('#stepGoalBtn', panel).onclick = () => openNumberSheet('Daily step goal', 'In a 2025 review, people walking 7,000 steps a day had about half the risk of dying early of those at 2,000. That’s a link, not proof of cause, but it’s a sound goal.', Storage.getBody().stepGoal, n => {
      Storage.updateBody(b => { b.stepGoal = Math.max(1000, Math.round(n)); });
      renderFuelTab();
    });
  }
};

function openNumberSheet(title, help, value, onSave) {
  openSheetModal(title, (el, close) => {
    el.innerHTML = `<p class="helper-text">${help}</p><form class="inline-form"><input type="number" inputmode="numeric" value="${value}" aria-label="${title}"><button class="btn btn-primary">Save</button></form>`;
    $('form', el).onsubmit = e => {
      e.preventDefault();
      const n = Number($('input', el).value);
      if (!(n > 0) || n > 200000) { toast('Enter a number first.'); return; }
      close();
      onSave(n);
    };
  });
}

/* ---------------- COUNTING A WALK ---------------- */
// A step shows up as a bump in total acceleration. A slow average tracks
// gravity, a quick one smooths jitter, and a step is counted each time the
// quick one rises clearly above the slow one. Four evenly paced bumps are
// needed before counting starts, so picking up the phone doesn't count.
function createStepCounter() {
  let slow = 9.81, quick = 9.81, above = false, lastAt = 0, run = 0, total = 0;
  return {
    get total() { return total; },
    sample(x, y, z, now) {
      const a = Math.hypot(x, y, z);
      slow += (a - slow) * 0.02;
      quick += (a - quick) * 0.35;
      const lift = quick - slow;
      if (above) { if (lift < 0.2) above = false; return; }
      if (lift < 0.9) return;
      above = true;
      const gap = now - lastAt;
      if (gap < 250) return;
      lastAt = now;
      run = gap < 1500 ? run + 1 : 1;
      if (run === 4) total += 4;
      else if (run > 4) total++;
    }
  };
}

async function openWalkSheet() {
  if (!('DeviceMotionEvent' in window)) { toast('This device has no motion sensor to count with.'); return; }
  // iPhones ask permission, and only straight after a tap.
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    const answer = await DeviceMotionEvent.requestPermission().catch(() => 'denied');
    if (answer !== 'granted') { toast('Motion access is off, so steps can’t be counted. Close and reopen the app to be asked again.'); return; }
  }
  const counter = createStepCounter();
  let heard = false;
  const onMotion = e => {
    const g = e.accelerationIncludingGravity;
    if (!g || g.x === null) return;
    heard = true;
    counter.sample(g.x, g.y, g.z, performance.now());
    const out = $('#walkCount');
    if (out) out.textContent = counter.total.toLocaleString();
  };
  const overlay = openSheetModal('Counting your walk', (el, close) => {
    el.innerHTML = `<div class="big-weight walk-count"><span id="walkCount">0</span><small>steps</small></div>
      <p class="helper-text" id="walkHelp">Keep Iron Log open with the screen on, in your hand or a pocket. It can’t count once the phone locks.</p>
      <div class="sheet-actions"><button class="btn btn-primary btn-big">Finish and save</button></div>`;
    $('.btn', el).onclick = () => { finish(true); close(); };
  });
  const finish = (save) => {
    window.removeEventListener('devicemotion', onMotion);
    releaseWakeLock();
    if (!save) return;
    if (!counter.total) { toast('No steps counted.'); return; }
    toast(Steps.addWalk(counter.total) ? `${counter.total.toLocaleString()} steps added.` : 'Your phone already counts these, so they weren’t added twice.');
    renderActiveTab();
  };
  window.addEventListener('devicemotion', onMotion);
  requestWakeLock();
  overlay.onclick = null; // a stray tap shouldn't lose the walk
  $('.sheet-close', overlay).onclick = () => {
    if (counter.total && !confirm('Close without saving this walk?')) return;
    finish(false);
    overlay.remove();
  };
  setTimeout(() => { const help = $('#walkHelp'); if (!heard && help) help.textContent = 'No motion data is coming through, so this device can’t count steps.'; }, 3000);
}

/* ---------------- IPHONE SHORTCUT ---------------- */
function openHealthSheet() {
  if (Cloud.linked()) { openCloudHealthSheet(); return; }
  const d = getDeviceRaw();
  openSheetModal('Steps from your iPhone', el => {
    if (!d.githubToken || !d.githubGistId) {
      el.innerHTML = `<p>Iron Log is a website, and Apple only lets App Store apps read Health. An iPhone Shortcut can pass your steps on instead, using your login.</p>
        <p class="helper-text">Create a login in Settings first, then come back here.</p>
        <div class="sheet-actions"><button class="btn btn-primary btn-big">Open Settings</button></div>`;
      $('.btn', el).onclick = () => { el.closest('.sheet-overlay').remove(); state.openFolds['Your login'] = true; switchTab('settings'); };
      return;
    }
    const file = stepsFileFor(Profiles.activeName());
    const url = `https://api.github.com/gists/${d.githubGistId}`;
    el.innerHTML = `
      <p>Apple only lets App Store apps read Health, so a Shortcut on your iPhone reads your steps and passes them on. It takes about five minutes, once.</p>
      <ol class="how-to">
        <li>In the Shortcuts app, make a new shortcut and add <strong>Find Health Samples</strong>. Set the type to Steps, the start date to today, and group by day.</li>
        <li>Add <strong>Format Date</strong> on the current date, with this custom format. ${copyRow('Date format', 'yyyy-MM-dd')}</li>
        <li>Add <strong>Text</strong> holding the formatted date, a space, then the health samples.</li>
        <li>Add <strong>Get Contents of URL</strong> with this address and the method PATCH. ${copyRow('Address', url)}</li>
        <li>Add a header called <strong>Authorization</strong> with the word Bearer, a space, and your GitHub token.</li>
        <li>For the body pick JSON. Add a dictionary called <strong>files</strong>, inside it a dictionary with this name, and inside that a text field called <strong>content</strong> set to your Text. ${copyRow('File name', file)}</li>
        <li>Under Automation, run it at a time of day when you’re usually on your phone, and choose Run Immediately. Health can’t be read while the phone is locked.</li>
      </ol>
      <p class="helper-text">Your token is inside this shortcut, so don’t share the shortcut with anyone. Steps show up the next time Iron Log syncs. On Android there’s no built-in way to do this, so type them in or count a walk.</p>`;
    wireCopyRows(el);
  });
}

const copyRow = (label, value) => `<button class="copy-row" data-copy="${escapeHtml(value)}"><span>${label}</span><code>${escapeHtml(value)}</code></button>`;
function wireCopyRows(el) {
  $all('.copy-row', el).forEach(b => b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied.'); } catch (e) { toast('Couldn’t copy. Press and hold the text instead.'); }
  });
}

// With a login the Shortcut sends steps to Supabase. Its key can add steps for
// this person and nothing else.
function openCloudHealthSheet() {
  openSheetModal('Steps from your iPhone', async el => {
    el.innerHTML = '<p>One moment…</p>';
    let key;
    try { key = await Cloud.stepKey(); } catch (e) { el.innerHTML = `<p>${escapeHtml(e.message)}</p>`; return; }
    el.innerHTML = `
      <p>Apple only lets App Store apps read Health, so a Shortcut on your iPhone reads your steps and passes them on. It takes about five minutes, once. If you made one for GitHub sync, it needs these new steps.</p>
      <ol class="how-to">
        <li>In the Shortcuts app, make a new shortcut and add <strong>Find Health Samples</strong>. Set the type to Steps, the start date to today, and group by day.</li>
        <li>Add <strong>Format Date</strong> on the current date, with this custom format. ${copyRow('Date format', 'yyyy-MM-dd')}</li>
        <li>Add <strong>Text</strong> holding the formatted date, a space, then the health samples.</li>
        <li>Add <strong>Get Contents of URL</strong> with this address and the method POST. ${copyRow('Address', CLOUD_CONFIG.url + '/rest/v1/rpc/add_steps')}</li>
        <li>Add a header called <strong>apikey</strong> with this value. ${copyRow('apikey', CLOUD_CONFIG.key)}</li>
        <li>For the body pick JSON and add two text fields: <strong>steps</strong>, set to your Text, and <strong>step_key</strong>, set to this. ${copyRow('step_key', key)}</li>
        <li>Under Automation, run it at a time of day when you’re usually on your phone, and choose Run Immediately. Health can’t be read while the phone is locked.</li>
      </ol>
      <p class="helper-text">Steps show up the next time Iron Log syncs.</p>`;
    wireCopyRows(el);
  });
}
