/* ============================================================
   PICKER — adding, editing and combining exercises
   ------------------------------------------------------------
   Pick from one searchable list instead of typing a name, so an
   exercise is called the same thing every time. Typing your own
   is still possible, after a "did you mean" check.
   ============================================================ */

function exerciseSubtitle(x) { return `${escapeHtml(x.muscle)}, ${escapeHtml((x.equipment || 'Other').toLowerCase())}`; }

// Opens the list and hands the chosen exercise to onPick.
// `day` marks what's already on that day.
function openExercisePicker(title, onPick, day) {
  const ix = Exercises.index(), used = Exercises.usedIds(ix);
  const onDay = new Set((Storage.getPlan().days[day] || []).map(e => ix.idOf(e)));
  let muscle = null, query = '';
  openSheetModal(title, (body, close) => {
    const pick = def => { close(); onPick(def); };

    function renderList() {
      body.innerHTML = `
        <input id="exSearch" type="search" placeholder="Search, for example incline press" aria-label="Search exercises" autocomplete="off" value="${escapeHtml(query)}">
        <div class="pick-muscles">${[null, ...MUSCLES].map(m => `<button class="builder-chip${m === muscle ? ' selected' : ''}" data-m="${m || ''}">${m || 'All'}</button>`).join('')}</div>
        <div id="exResults"></div>`;
      $('#exSearch', body).oninput = e => { query = e.target.value; renderResults(); };
      $all('[data-m]', body).forEach(b => b.onclick = () => {
        muscle = b.dataset.m || null;
        $all('[data-m]', body).forEach(o => o.classList.toggle('selected', o === b));
        renderResults();
      });
      renderResults();
    }

    function renderResults() {
      const found = Exercises.search(query, muscle, used);
      const mine = found.filter(x => used.has(x.id)), rest = found.filter(x => !used.has(x.id));
      const row = x => `<button class="ex-item" data-id="${x.id}">
        ${Kit.svg(x)}<span class="ex-item-main"><strong>${escapeHtml(x.name)}</strong><span>${exerciseSubtitle(x)}${x.standard ? '' : ', added by you'}${onDay.has(x.id) ? `. Already on ${day}` : ''}</span></span></button>`;
      const typed = query.trim();
      $('#exResults', body).innerHTML = `
        ${mine.length ? `<h3 class="sheet-sub">You already train</h3>${mine.map(row).join('')}` : ''}
        ${rest.length ? `<h3 class="sheet-sub">${mine.length ? 'More exercises' : 'Exercises'}</h3>${rest.map(row).join('')}` : ''}
        ${found.length ? '' : `<p class="empty-state">Nothing in the list matches${typed ? ` “${escapeHtml(typed)}”` : ''}.</p>`}
        <button class="btn btn-big" id="exCreate">${typed ? `Add “${escapeHtml(typed)}” as a new exercise` : 'Add an exercise that isn’t here'}</button>`;
      $all('[data-id]', body).forEach(b => b.onclick = () => pick(Exercises.get(b.dataset.id)));
      $('#exCreate', body).onclick = renderCreate;
    }

    function renderCreate() {
      const guess = Exercises.similar(query, 1)[0];
      const opts = (list, sel) => list.map(o => `<option${o === sel ? ' selected' : ''}>${o}</option>`).join('');
      body.innerHTML = `
        <label for="newDefName">Name</label>
        <input id="newDefName" maxlength="60" autocomplete="off" value="${escapeHtml(query.trim())}">
        <div class="row">
          <div><label for="newDefMuscle">Main muscle</label><select id="newDefMuscle">${opts(MUSCLES, muscle || guess?.muscle)}</select></div>
          <div><label for="newDefEquipment">Equipment</label><select id="newDefEquipment">${opts(EQUIPMENT_TYPES, 'Other')}</select></div>
        </div>
        <div class="row"><div><label for="newDefType">Works</label><select id="newDefType"><option value="compound">Several joints, like a press or squat</option><option value="isolation">One joint, like a curl or raise</option></select></div></div>
        <div id="didYouMean"></div>
        <div class="sheet-actions"><button class="btn btn-primary btn-big" id="saveDefBtn">Add it</button><button class="btn btn-big" id="backPickBtn">Back to the list</button></div>`;
      const nameEl = $('#newDefName', body), kitEl = $('#newDefEquipment', body);
      const kit = () => (kitEl.value === 'Other' ? undefined : kitEl.value);

      const check = () => {
        const name = nameEl.value.trim();
        const same = name && Exercises.find(name, kit());
        const close3 = same ? [same] : name ? Exercises.similar(name) : [];
        $('#didYouMean', body).innerHTML = close3.length ? `
          <h3 class="sheet-sub">${same ? 'Already in the list' : 'Did you mean one of these?'}</h3>
          <p class="helper-text">Picking it keeps all your numbers for this exercise together.</p>
          ${close3.map(x => `<button class="ex-item" data-id="${x.id}">${Kit.svg(x)}<span class="ex-item-main"><strong>${escapeHtml(x.name)}</strong><span>${exerciseSubtitle(x)}</span></span></button>`).join('')}` : '';
        $all('#didYouMean [data-id]', body).forEach(b => b.onclick = () => pick(Exercises.get(b.dataset.id)));
        $('#saveDefBtn', body).textContent = same ? `Use ${same.name}` : close3.length ? 'No, add mine' : 'Add it';
        return same;
      };
      nameEl.oninput = check;
      kitEl.onchange = check;
      check();
      $('#backPickBtn', body).onclick = renderList;
      $('#saveDefBtn', body).onclick = () => {
        const name = nameEl.value.trim();
        if (!name) { toast('Give it a name first.'); return; }
        const same = check();
        if (same) { pick(same); return; }
        const m = $('#newDefMuscle', body).value;
        const def = Storage.addLibraryExercise({ name, muscle: m, equipment: kitEl.value, type: $('#newDefType', body).value, lowerBody: LOWER_MUSCLES.includes(m) });
        pushImmediate();
        pick(def);
      };
    }
    renderList();
  });
}

// Sets, reps and weight for one exercise on one day. `slot` is the plan
// entry being edited or replaced; leave it out to add a new one.
// onSaved gets the saved slot's id.
function openExerciseSettings(def, day, { slot = null, replace = false, onSaved = null } = {}) {
  const settings = Storage.getSettings(), plan = Storage.getPlan(), ix = Exercises.index();
  const isEdit = slot && !replace;
  const id = isEdit ? ix.idOf(slot) : def.id;
  // The same exercise on another day already says how it's trained.
  const elsewhere = Object.values(plan.days).flat().find(e => e && e.id !== slot?.id && ix.idOf(e) === id);
  const from = isEdit ? slot : elsewhere || { sets: 3, repLow: def.repLow || (def.type === 'isolation' ? 10 : 8), repHigh: def.repHigh || (def.type === 'isolation' ? 15 : 12), standardLift: def.standardLift };
  const bodyweight = def.equipment === 'Bodyweight';
  const unit = isEdit ? slot.unit : settings.units;
  const probe = { ...def, exerciseDefId: id, unit };
  const history = logsForExercise(probe, Storage.getLogs());
  const last = history[history.length - 1];

  openSheetModal(escapeHtml(def.name), (body, close) => {
    body.innerHTML = `
      ${Guides.for(probe) ? '<button class="text-btn guide-open" id="exGuideBtn">How to do it</button>' : ''}
      <p class="helper-text">${exerciseSubtitle(def)}. ${isEdit ? `On ${day}s.` : `${replace ? `Replaces ${escapeHtml(slot.name)} on` : 'Repeats every'} ${day}${replace ? 's' : ''}.`}</p>
      ${last ? `<p class="picked-up"><strong>Picks up from ${relativeDay(last.date)}</strong>${escapeHtml(summarizeSets(last.sets, unit, countedIn(def)))}</p>` : ''}
      <div class="row trio">
        <div><label for="exSets">Sets</label><input id="exSets" type="number" inputmode="numeric" min="1" max="12" value="${from.sets}"></div>
        <div><label for="exRepLow">Reps from</label><input id="exRepLow" type="number" inputmode="numeric" min="1" value="${from.repLow}"></div>
        <div><label for="exRepHigh">to</label><input id="exRepHigh" type="number" inputmode="numeric" min="1" value="${from.repHigh}"></div>
      </div>
      ${last ? '' : `<div class="row"><div><label for="exWeight">Starting weight, ${unit}${bodyweight ? ' (0 for just you)' : ''}</label><input id="exWeight" type="number" inputmode="decimal" min="0" value="${from.currentWeight ?? (bodyweight ? 0 : '')}" placeholder="A weight you could lift ${from.repHigh} times"></div></div>`}
      <details class="fold sheet-fold"><summary>More options</summary><div class="fold-body">
        ${bodyweight ? '' : `<label for="exJump">Smallest weight jump, ${unit}</label><input id="exJump" type="number" inputmode="decimal" min="0" step="any" value="${settings.exerciseJumps?.[id] ?? ''}" placeholder="${Loads.step({ ...probe, exerciseDefId: `${id}-default` })}">
        <p class="helper-text">Leave empty to use your plates, dumbbells and machines from Settings.</p>`}
        <div class="row">
          <div><label for="exStandard">Counts toward strength rank</label>
            <select id="exStandard"><option value="">None</option>${Object.entries(RANK_LIFTS).map(([l, name]) => `<option value="${l}" ${from.standardLift === l ? 'selected' : ''}>${name}</option>`).join('')}</select></div>
          <div><label for="exSetStyle">Last set</label>
            <select id="exSetStyle"><option value="standard">Normal</option>${Object.entries(ADVANCED_SET_LABELS).map(([key, label]) => `<option value="${key}" ${from.defaultSetStyle === key ? 'selected' : ''}>${label}${key === ADVANCED_SET_SUGGESTIONS[def.muscle] ? ', suggested' : ''}</option>`).join('')}</select></div>
        </div>
      </div></details>
      <div class="sheet-actions"><button class="btn btn-primary btn-big" id="saveExerciseBtn">${isEdit ? 'Save' : replace ? 'Replace' : `Add to ${day}`}</button></div>`;

    const guideBtn = $('#exGuideBtn', body);
    if (guideBtn) guideBtn.onclick = () => Guides.open(probe);
    $('#saveExerciseBtn', body).onclick = () => {
      const num = sel => Math.round(Number($(sel, body)?.value) || 0);
      const sets = num('#exSets'), repLow = num('#exRepLow'), repHigh = num('#exRepHigh');
      if (sets < 1 || sets > 12) { toast('Enter between 1 and 12 sets.'); return; }
      if (repLow < 1 || repHigh < repLow) { toast('The second rep number has to be at least the first.'); return; }
      const weightEl = $('#exWeight', body);
      if (weightEl && !bodyweight && !(Number(weightEl.value) > 0)) { toast('Enter a starting weight.'); return; }

      const jumpEl = $('#exJump', body);
      if (jumpEl) {
        const jumps = { ...(Storage.getSettings().exerciseJumps || {}) }, jump = Number(jumpEl.value);
        if (jump > 0) jumps[id] = jump; else delete jumps[id];
        Storage.saveSettings({ exerciseJumps: jumps });
      }
      const fresh = Storage.getPlan();
      const data = {
        exerciseDefId: id, name: def.name, muscle: isEdit ? slot.muscle : def.muscle, equipment: def.equipment, type: def.type, lowerBody: def.lowerBody,
        standardLift: $('#exStandard', body).value || null, defaultSetStyle: $('#exSetStyle', body).value,
        sets, repLow, repHigh, unit,
        currentWeight: weightEl ? Math.max(0, Number(weightEl.value) || 0) : isEdit ? slot.currentWeight : Progression.topSetOf(last).weight
      };
      const list = fresh.days[day] || (fresh.days[day] = []);
      const at = slot ? list.findIndex(e => e.id === slot.id) : -1;
      // A replaced exercise gets a new slot id, so nothing typed for the old one carries over.
      // It does take over the old one's superset.
      const saved = { ...(at < 0 ? {} : isEdit ? list[at] : { superset: list[at].superset }), ...data, id: isEdit ? slot.id : uid() };
      if (at >= 0) list[at] = saved; else list.push(saved);
      Storage.savePlan(fresh);
      pushImmediate();
      close();
      renderPlanTab();
      toast(isEdit ? 'Saved.' : replace ? 'Replaced.' : `Added to ${day}.`);
      if (onSaved) onSaved(saved.id);
    };
  });
}

/* ---------------- COMBINING ---------------- */
function duplicateCardHTML(pairs) {
  if (!pairs.length) return '';
  const { own, other } = pairs[0];
  return `<section class="same-card">
    <h3>Are these the same exercise?</h3>
    <p><strong>${escapeHtml(own.name)}</strong> and <strong>${escapeHtml(other.name)}</strong>. Combining them puts all their history and targets together on every day.</p>
    <div class="btn-pair"><button class="btn btn-primary" id="combineBtn">Combine</button><button class="btn" id="apartBtn">They’re different</button></div>
  </section>`;
}

function wireDuplicateCard(pairs) {
  if (!pairs.length) return;
  const { own, other } = pairs[0];
  $('#combineBtn').onclick = () => {
    Exercises.combine(own.id, other.id);
    pushImmediate(); renderPlanTab();
    toast('Combined. You can undo this under Combined exercises.');
  };
  $('#apartBtn').onclick = () => { Exercises.keepApart(own.id, other.id); pushImmediate(); renderPlanTab(); };
}

function combinedExercises() { return Storage.getExerciseLibrary().filter(d => d.mergedInto && Exercises.get(d.mergedInto)); }

function openCombinedSheet() {
  openActionSheet('Combined exercises', combinedExercises().map(d => [
    `Separate ${escapeHtml(d.name)}`, `Now part of ${escapeHtml(Exercises.get(d.mergedInto).name)}`, () => {
      Exercises.separate(d.id);
      pushImmediate(); renderPlanTab();
      toast('Separated. Each has its own history again.');
    }]));
}
