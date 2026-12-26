/* ============================================================
   FOOD — a diary of each day, meal by meal
   ------------------------------------------------------------
   Product numbers come from Open Food Facts, a database anyone can
   edit, so entries can be missing, half empty or wrong. Rules here:
     - A missing value is never treated as zero.
     - You always see the label values and can correct them.
     - Your corrected numbers are used the next time you scan it.
   Their data is under the ODbL: the credit in Food.CREDIT has to
   stay. At most 15 lookups a minute are allowed for each person.

   Foods without a barcode come from the USDA's survey database, which
   is public domain and ships with the app in data/. Their online
   search needs a private key, and this code is public.

   iPhones have no built-in barcode reader for web apps, so every
   phone uses the one in vendor/, loaded the first time you scan.
   ============================================================ */

const FOOD_DAYS_KEPT = 60; // The sync file has a size limit, so old days are dropped.

const MEALS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };

const Food = {
  CREDIT: {
    usda: 'Averages from <a href="https://fdc.nal.usda.gov" target="_blank" rel="noopener">USDA FoodData Central</a>. What’s on your plate will differ a little.',
    off: 'Product data from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">Open Database License</a>.'
  },

  /* ---------------- THE LOG ---------------- */
  // An entry is { id, meal, name, kcal, protein }, where kcal and protein are for
  // what was eaten and protein is null when unknown. A scanned or searched food
  // also has { src: 'off' | 'usda', code, amount, portions: [[label, amount]],
  // per: { amount, unit, kcal, protein } }, so the amount can be changed later.
  day: null, // The day on screen, or null for today, so it moves on at midnight.
  date() { return Food.day || isoDate(); },
  entries() { return (Storage.getBody().food || {})[Food.date()] || []; },
  save(entry) {
    Storage.updateBody(b => {
      const oldest = daysAgo(FOOD_DAYS_KEPT), day = Food.date();
      const food = Object.fromEntries(Object.entries(b.food || {}).filter(([d]) => d >= oldest));
      const list = food[day] || [];
      food[day] = list.some(e => e.id === entry.id) ? list.map(e => (e.id === entry.id ? entry : e)) : [...list, entry];
      b.food = food;
    });
  },
  remove(id) {
    Storage.updateBody(b => { b.food = { ...b.food, [Food.date()]: Food.entries().filter(e => e.id !== id) }; });
  },
  mealNow() {
    const h = new Date().getHours();
    return h >= 4 && h < 11 ? 'breakfast' : h >= 11 && h < 15 ? 'lunch' : h >= 17 && h < 22 ? 'dinner' : 'snack';
  },
  mealPickerHTML(meal = Food.mealNow()) {
    return `<p class="meal-label">Meal</p><div class="segmented meal-pick">${Object.entries(MEALS).map(([k, l]) => `<button type="button" data-meal="${k}" class="${k === meal ? 'active' : ''}" aria-pressed="${k === meal}">${k === 'snack' ? 'Snack' : l}</button>`).join('')}</div>`;
  },
  wireMealPicker(el) {
    $all('.meal-pick button', el).forEach(b => b.onclick = () => $all('.meal-pick button', el).forEach(o => { o.classList.toggle('active', o === b); o.setAttribute('aria-pressed', o === b); }));
  },
  pickedMeal(el) { return $('.meal-pick .active', el).dataset.meal; },
  totals(list) {
    return {
      kcal: Math.round(list.reduce((a, e) => a + e.kcal, 0)),
      protein: Math.round(list.reduce((a, e) => a + (e.protein ?? 0), 0)),
      unknownProtein: list.filter(e => e.protein === null).length
    };
  },
  // Newest first, each food once.
  recent() {
    const seen = new Set();
    return Object.entries(Storage.getBody().food || {}).sort(([a], [b]) => b.localeCompare(a)).flatMap(([, list]) => list.slice().reverse())
      .filter(e => { const key = e.code || e.name.toLowerCase(); return !seen.has(key) && seen.add(key); });
  },
  scale(per, amount) {
    const by = v => (v === null ? null : Math.round(v * amount / per.amount * 10) / 10);
    return { kcal: Math.round(per.kcal * amount / per.amount), protein: by(per.protein) };
  },

  /* ---------------- BARCODES ---------------- */
  checkDigitOk(code) {
    const sum = [...code].reverse().reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0;
  },
  // The 8-digit UPC-E on small American packs is a squeezed 12-digit code.
  expandUpcE(c) {
    const [n, a, b, x, y, z, last, check] = c;
    const middle = last <= '2' ? `${a}${b}${last}0000${x}${y}${z}` : last === '3' ? `${a}${b}${x}00000${y}${z}`
      : last === '4' ? `${a}${b}${x}${y}00000${z}` : `${a}${b}${x}${y}${z}0000${last}`;
    return `${n}${middle}${check}`;
  },
  // The number to look up, or null if it can't be a real product barcode.
  cleanCode(text) {
    const code = String(text).replace(/[\s-]/g, '');
    if (!/^(\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return null;
    if (Food.checkDigitOk(code)) return code;
    if (code.length !== 8 || code[0] > '1') return null;
    const long = Food.expandUpcE(code);
    return Food.checkDigitOk(long) ? long : null;
  },

  // Turns an Open Food Facts product into the shape the sheet uses.
  readProduct(p, code) {
    const n = p.nutriments || {};
    const num = v => (v === undefined || v === null || v === '' || !(Number(v) >= 0) ? null : Number(v));
    const tenth = v => (v === null ? null : Math.round(v * 10) / 10);
    const values = end => {
      const kj = num(n[`energy-kj${end}`]) ?? num(n[`energy${end}`]);
      const kcal = num(n[`energy-kcal${end}`]) ?? (kj === null ? null : kj / 4.184);
      return { kcal: tenth(kcal), protein: tenth(num(n[`proteins${end}`])) };
    };
    const ends = ['_100g', '_serving', '_prepared_100g', '_prepared_serving'];
    const score = end => Object.values(values(end)).filter(v => v !== null).length;
    const end = ends.reduce((best, e) => (score(e) > score(best) ? e : best));
    const quantity = v => (num(v) > 0 ? num(v) : null);
    const serving = quantity(p.serving_quantity);
    const liquid = [p.product_quantity_unit, p.serving_quantity_unit].includes('ml') || p.nutrition_data_per === '100ml';
    const unit = liquid ? 'ml' : 'g';
    const base = !end.endsWith('_serving') ? { amount: 100, unit } : serving ? { amount: serving, unit } : { amount: 1, unit: 'serving' };
    const brand = String(p.brands || '').split(',')[0].trim();
    const title = String(p.product_name_en || p.product_name || '').trim();
    return {
      code, name: [title, brand && !title.toLowerCase().includes(brand.toLowerCase()) ? brand : ''].filter(Boolean).join(', ').slice(0, 80),
      per: { ...base, ...values(end) }, prepared: end.includes('prepared') && score(end) > 0,
      src: 'off', portions: base.unit === 'serving' ? [] : [['1 serving', serving], ['Whole pack', quantity(p.product_quantity)]].filter(([, v]) => v)
    };
  },

  async lookup(code) {
    const fields = 'product_name,product_name_en,brands,nutriments,nutrition_data_per,serving_quantity,serving_quantity_unit,product_quantity,product_quantity_unit';
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
    try {
      // 3.4 is the last version with the flat nutriments list. They convert newer entries for it.
      const res = await fetch(`https://world.openfoodfacts.org/api/v3.4/product/${code}?fields=${fields}&app_name=IronLog&app_version=1`, { signal: stop.signal });
      if (res.status === 429 || res.status === 503) return { problem: 'Open Food Facts is busy. Try again in a minute, or type the label in.' };
      const data = await res.json();
      if (data.product && data.result?.id === 'product_found') return { product: Food.readProduct(data.product, code) };
      if (data.result?.id === 'product_found_with_a_different_product_type') return { problem: 'That barcode isn’t listed as a food.' };
      if (res.status === 404 || data.result?.id === 'product_not_found') return { missing: true };
      return { problem: 'Open Food Facts had a problem. Try again, or type the label in.' };
    } catch (e) {
      return { problem: 'Couldn’t reach Open Food Facts. Check your connection, or type the label in.' };
    } finally { clearTimeout(timer); }
  },

  // Values no real food can have, usually kJ typed as kcal or a slipped decimal.
  looksWrong(per) {
    const { kcal, protein } = per;
    if (kcal === null || protein === null) return per.unit !== 'serving' && ((kcal ?? 0) / per.amount > 9.1 || (protein ?? 0) / per.amount > 1);
    return protein * 4 > kcal * 1.25 + 10 || (per.unit !== 'serving' && (kcal / per.amount > 9.1 || protein / per.amount > 1));
  },

  /* ---------------- SEARCH ---------------- */
  list: null,
  // Each row in the file is [name, kcal, protein, [[label, grams], ...]], per 100 g.
  loadList() {
    if (!Food.list) {
      Food.list = fetch('data/usda-foods-2024-10.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(rows => rows.map(([name, kcal, protein, portions]) => ({
          name, src: 'usda', portions, per: { amount: 100, unit: 'g', kcal, protein }, words: Food.words(name)
        })));
      Food.list.catch(() => { Food.list = null; });
    }
    return Food.list;
  },
  // Lowercase words without plurals, so "eggs" finds "Egg, whole".
  words(text) {
    return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map(w => (w.length < 4 || w.endsWith('ss') ? w
      : w.replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/s$/, '')));
  },
  // Every word has to match. Foods that start with what you typed, and
  // plainer names, come first.
  search(foods, query, limit = 25) {
    const want = Food.words(query);
    if (!want.length) return [];
    return foods.map(f => {
      const words = f.words || Food.words(f.name);
      if (!want.every(q => words.some(w => w.startsWith(q)))) return null;
      const exact = want.filter(q => words.includes(q)).length;
      // "Rice, cooked" is rice. "Rice cake" is something else.
      const plain = Food.words(f.name.split(',')[0]).every(w => want.some(q => w.startsWith(q)));
      return { f, rank: (plain ? 0 : 5) + (words[0].startsWith(want[0]) ? 0 : 6) + (want.length - exact) * 4 + words.length };
    }).filter(Boolean).sort((a, b) => a.rank - b.rank).slice(0, limit).map(r => r.f);
  },

  /* ---------------- THE READER ---------------- */
  reader: null,
  loadReader() {
    if (!Food.reader) {
      Food.reader = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'vendor/zxing-reader-3.1.9.js';
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      }).then(() => ZXingWASM.prepareZXingModule({
        overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? 'vendor/zxing-reader-3.1.9.wasm' : prefix + path) }, fireImmediately: true
      }));
      Food.reader.catch(() => { Food.reader = null; }); // so the next try can load it again
    }
    return Food.reader;
  },
  async readImage(image) {
    const found = await ZXingWASM.readBarcodes(image, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 });
    return found[0]?.isValid ? Food.cleanCode(found[0].text) : null;
  },

  // Reads from the live camera until it has the same number twice in a row.
  // Closing the sheet, or replacing what's in it, turns the camera off.
  async watch(video, onCode, onStatus) {
    if (!navigator.mediaDevices?.getUserMedia) { onStatus('This browser can’t open the camera here. Type the number, or use a photo.', true); return; }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      onStatus(e.name === 'NotAllowedError' ? 'The camera is blocked for this app. Allow it in your phone’s settings, or type the number below.' : 'Couldn’t open the camera. Type the number, or use a photo.', true);
      return;
    }
    const off = () => stream.getTracks().forEach(t => t.stop());
    if (!video.isConnected) { off(); return; }
    video.srcObject = stream;
    try {
      await video.play();
      await Food.loadReader();
    } catch (e) {
      off();
      if (video.isConnected) onStatus('The barcode reader didn’t load. Check your connection, or type the number.', true);
      return;
    }
    onStatus('Hold the barcode about a hand’s length away.');
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true });
    let last = null;
    while (video.isConnected) {
      if (video.videoWidth) {
        // Only the middle band, where the guide lines are.
        const w = video.videoWidth, h = video.videoHeight, band = h * 0.6, fit = Math.min(1, 1280 / w);
        canvas.width = Math.round(w * fit); canvas.height = Math.round(band * fit);
        c.drawImage(video, 0, (h - band) / 2, w, band, 0, 0, canvas.width, canvas.height);
        const code = await Food.readImage(c.getImageData(0, 0, canvas.width, canvas.height)).catch(() => null);
        if (code && code === last && video.isConnected) { off(); onCode(code); return; }
        last = code;
      }
      await new Promise(r => setTimeout(r, 90));
    }
    off();
  },

  /* ---------------- SCREENS ---------------- */
  // The day, what's left of the target, then every meal with its own total.
  diaryHTML(target) {
    const list = Food.entries(), sum = Food.totals(list), day = Food.date(), isToday = day === isoDate();
    const left = target.kcal - sum.kcal;
    const label = isToday ? 'Today' : day === daysAgo(1) ? 'Yesterday' : new Date(day + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
    const row = e => `<button class="ex-item" data-food="${escapeHtml(e.id)}">
          <span class="ex-item-main"><strong>${escapeHtml(e.name)}</strong><span>${e.per ? Food.amountLabel(e.amount, e.per.unit) : 'Typed in'}</span></span>
          <span class="ex-item-target"><strong>${e.kcal.toLocaleString()} kcal</strong><span>${e.protein === null ? 'protein unknown' : `${e.protein} g protein`}</span></span></button>`;
    const meter = (name, have, want, unit) => `<div class="food-meter"><div><span>${name}</span><strong>${have.toLocaleString()} <small>of ${want.toLocaleString()} ${unit}</small></strong></div>
      <div class="food-track"><i style="width:${Math.min(100, have / want * 100)}%"></i></div></div>`;
    return `<div class="day-nav"><button class="icon-btn" id="dayBack" aria-label="The day before"${day <= daysAgo(FOOD_DAYS_KEPT) ? ' disabled' : ''}>${icon('back')}</button>
        <h2 aria-live="polite">${label}</h2>
        <button class="icon-btn" id="dayNext" aria-label="The day after"${isToday ? ' disabled' : ''}>${icon('next')}</button></div>
      <section class="hero food-hero">
        <h2>${left >= 0 ? 'Calories left' : 'Calories over'}</h2>
        <div class="big-weight">${Math.abs(left).toLocaleString()}<small>kcal</small></div>
        ${target.underweight ? '<p class="warn-text">You’re already light for your height, so this holds your weight instead of cutting it.</p>' : ''}
        <div class="food-meters">${meter('Eaten', sum.kcal, target.kcal, 'kcal')}${meter('Protein', sum.protein, target.protein, 'g or more')}</div>
        ${sum.unknownProtein ? `<p>${sum.unknownProtein === 1 ? 'One food has' : `${sum.unknownProtein} foods have`} no protein value, so your real total is higher.</p>` : ''}
      </section>
      ${Object.entries(MEALS).map(([k, name]) => {
        const foods = list.filter(e => (MEALS[e.meal] ? e.meal : 'snack') === k);
        return `<section class="ex-list meal"><div class="meal-head"><h3>${name}</h3>${foods.length ? `<strong>${Food.totals(foods).kcal.toLocaleString()} kcal</strong>` : ''}</div>
          ${foods.map(row).join('')}<button class="meal-add" data-add="${k}" aria-label="Add food to ${name.toLowerCase()}">${icon('plus')}Add food</button></section>`;
      }).join('')}`;
  },
  amountLabel(amount, unit) { return unit === 'serving' ? `${amount} ${amount === 1 ? 'serving' : 'servings'}` : `${amount} ${unit}`; },

  wire(panel, rerender) {
    const done = message => { toast(message); rerender(); };
    const move = by => { const d = new Date(Food.date() + 'T12:00:00'); d.setDate(d.getDate() + by); const to = isoDate(d); Food.day = to >= isoDate() ? null : to; rerender(); };
    $('#dayBack', panel).onclick = () => move(-1);
    $('#dayNext', panel).onclick = () => move(1);
    $all('[data-add]', panel).forEach(b => b.onclick = () => Food.openSearch(done, b.dataset.add));
    $all('[data-food]', panel).forEach(b => b.onclick = () => {
      const entry = Food.entries().find(e => e.id === b.dataset.food);
      if (!entry) return;
      if (!entry.per) { Food.openTyped(done, entry); return; }
      openSheetModal('Change this food', (el, close) => Food.productForm(el, close, entry, done, { entry }));
    });
  },

  openScanner(done, meal) {
    openSheetModal('Scan a barcode', (el, close) => {
      el.innerHTML = `
        <div class="scan-view"><video playsinline muted></video><span></span></div>
        <p class="scan-status" role="status">Opening the camera…</p>
        <form class="inline-form" novalidate><input inputmode="numeric" autocomplete="off" maxlength="20" placeholder="Or type the number" aria-label="Barcode number"><button class="btn btn-primary">Look up</button></form>
        <label class="btn scan-photo">Use a photo instead<input type="file" accept="image/*" capture="environment"></label>
        <p class="helper-text">Only the barcode number is sent to Open Food Facts.</p>`;
      const status = $('.scan-status', el), input = $('form input', el), view = $('.scan-view', el);
      const say = (text, noCamera) => { status.textContent = text; if (noCamera) view.remove(); };
      const go = async code => {
        const mine = Food.recent().find(e => e.code === code && e.protein !== null);
        el.innerHTML = '<p class="empty-state" role="status">Looking it up…</p>';
        if (mine) { Food.productForm(el, close, mine, done, { meal, note: 'These are your numbers from last time.' }); return; }
        const found = await Food.lookup(code);
        if (!el.isConnected) return;
        const blank = { code, name: '', per: { amount: 100, unit: 'g', kcal: null, protein: null } };
        if (found.product) Food.productForm(el, close, found.product, done, { meal });
        else Food.productForm(el, close, blank, done, { meal, warn: found.missing
          ? 'Open Food Facts doesn’t have this product. Copy the numbers from the label, for 100 g or for one serving, and the app will know it next time.' : found.problem,
          retry: found.missing ? null : () => go(code) });
      };
      $('form', el).onsubmit = e => {
        e.preventDefault();
        const code = Food.cleanCode(input.value);
        if (code) go(code); else say('That number isn’t a full barcode. Type every digit under the bars, including the small ones at each end.');
      };
      $('.scan-photo input', el).onchange = async e => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        say('Reading the photo…');
        const code = await Food.loadReader().then(() => Food.readImage(file)).catch(() => null);
        if (!status.isConnected) return;
        if (code) go(code); else say('No barcode found in that photo. Get closer, keep it sharp, or type the number.');
      };
      Food.watch($('video', el), go, say);
    });
  },

  // One product: how much you had, and the label numbers it's worked out from.
  productForm(el, close, p, done, { entry = null, meal = entry?.meal, note = '', warn = '', retry = null } = {}) {
    const { per } = p, unit = per.unit;
    const gaps = [per.kcal === null && 'calories', per.protein === null && 'protein'].filter(Boolean);
    const warnings = [
      warn,
      !warn && !entry && p.src === 'off' && gaps.length ? `Open Food Facts has no ${gaps.join(' or ')} for this product. Copy ${gaps.length > 1 ? 'them' : 'it'} from the label.` : '',
      !warn && Food.looksWrong(per) ? 'These numbers don’t add up. Check them against the label.' : '',
      p.prepared ? 'These numbers are for the product once it’s prepared, so enter the prepared amount.' : ''
    ].filter(Boolean);
    const chips = unit === 'serving' ? [] : p.portions || [];
    const value = v => (v === null || v === undefined ? '' : v);
    el.innerHTML = `
      ${warnings.map(w => `<p class="food-warning warn-text">${escapeHtml(w)}</p>`).join('')}
      ${retry ? '<button class="text-btn" id="fdRetry">Try again</button>' : ''}
      ${note ? `<p class="helper-text">${escapeHtml(note)}</p>` : ''}
      <form novalidate>
        <label for="fdName">Food</label><input id="fdName" maxlength="80" autocomplete="off" value="${escapeHtml(p.name)}" placeholder="What is it?">
        <label class="spaced" for="fdAmount">How much you had, ${unit === 'serving' ? 'servings' : unit}</label>
        <input id="fdAmount" type="number" inputmode="decimal" step="any" min="0" value="${p.amount || (unit === 'serving' ? 1 : p.portions?.[0]?.[1] || 100)}">
        ${chips.length ? `<div class="builder-chip-group">${chips.map(([l, v]) => `<button type="button" class="builder-chip" data-amount="${v}">${escapeHtml(l)}, ${v} ${unit}</button>`).join('')}</div>` : ''}
        ${Food.mealPickerHTML(meal)}
        <h3 class="sheet-sub">${p.src === 'usda' ? 'Average values' : 'On the label'}${unit === 'serving' ? ', per serving' : ''}</h3>
        <div class="row trio">${unit === 'serving' ? '' : `<div><label for="fdPer">Per, ${unit}</label><input id="fdPer" type="number" inputmode="decimal" step="any" min="0" value="${per.amount}"></div>`}
          <div><label for="fdKcal">Calories</label><input id="fdKcal" type="number" inputmode="decimal" step="any" min="0" value="${value(per.kcal)}" placeholder="Missing"></div>
          <div><label for="fdProtein">Protein, g</label><input id="fdProtein" type="number" inputmode="decimal" step="any" min="0" value="${value(per.protein)}" placeholder="Missing"></div></div>
        <p class="food-total" role="status"></p>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-primary btn-big">${entry ? 'Save' : 'Add food'}</button>
        ${entry ? '<button type="button" class="btn btn-big food-remove">Remove</button>' : ''}
      </form>
      ${p.src ? `<p class="helper-text">${p.src === 'off' && !entry ? 'Anyone can edit these entries, so check them against the label. ' : ''}${Food.CREDIT[p.src]}</p>` : ''}`;
    Food.wireMealPicker(el);
    const read = id => { const v = $(id, el).value.trim(); return v === '' || !(Number(v) >= 0) ? null : Number(v); };
    const current = () => ({ amount: read('#fdAmount'), per: { amount: unit === 'serving' ? 1 : read('#fdPer'), unit, kcal: read('#fdKcal'), protein: read('#fdProtein') } });
    const show = () => {
      const now = current();
      $('.form-error', el).textContent = '';
      if (!now.amount || !now.per.amount || now.per.kcal === null) { $('.food-total', el).textContent = ''; return; }
      const sum = Food.scale(now.per, now.amount);
      $('.food-total', el).innerHTML = `<strong>${sum.kcal.toLocaleString()} kcal</strong> ${sum.protein === null ? 'and protein unknown' : `and ${sum.protein} g protein`}`;
    };
    $('form', el).oninput = show;
    $all('[data-amount]', el).forEach(b => b.onclick = () => { $('#fdAmount', el).value = b.dataset.amount; show(); });
    show();
    if (retry) $('#fdRetry', el).onclick = retry;
    if (entry) $('.food-remove', el).onclick = () => { Food.remove(entry.id); close(); done('Removed.'); };
    $('form', el).onsubmit = e => {
      e.preventDefault();
      const name = $('#fdName', el).value.trim(), now = current();
      const error = !name ? 'Give it a name.' : !now.amount ? 'Enter how much you had.' : !now.per.amount ? `Enter how many ${unit} the label numbers are for.` : now.per.kcal === null ? 'Enter the calories from the label.' : '';
      if (error) { $('.form-error', el).textContent = error; return; }
      const meal = Food.pickedMeal(el);
      Food.save({
        id: entry?.id || uid(), meal, name, ...(p.src ? { src: p.src } : {}), ...(p.code ? { code: p.code } : {}),
        amount: now.amount, per: now.per, ...Food.scale(now.per, now.amount), ...(p.portions?.length ? { portions: p.portions } : {})
      });
      close();
      done(entry ? 'Saved.' : now.per.protein === null ? 'Added, without a protein value.' : Food.addedTo(meal));
    };
  },

  addedTo(meal) { return `Added to ${MEALS[meal].toLowerCase()}.`; },

  openSearch(done, meal) {
    openSheetModal(`Add to ${MEALS[meal].toLowerCase()}`, (el, close) => {
      el.innerHTML = `<input id="fsQuery" type="search" placeholder="Search, for example chicken breast" aria-label="Search foods" autocomplete="off">
        <div class="btn-pair"><button class="btn" id="fsScan">Scan a barcode</button><button class="btn fs-own">Type it in</button></div>
        <div id="fsResults"></div>`;
      const box = $('#fsQuery', el), out = $('#fsResults', el), 
        mine = Food.recent().sort((a, b) => (b.meal === meal) - (a.meal === meal)); // what you usually have for this meal first
      let foods = [], failed = false;
      const row = (f, own, i) => {
        const v = own ? f : f.per;
        return `<button class="ex-item" data-${own ? 'own' : 'found'}="${i}"><span class="ex-item-main"><strong>${escapeHtml(f.name)}</strong><span>${!own ? 'Per 100 g' : f.per ? Food.amountLabel(f.amount, f.per.unit) : 'Same as last time'}</span></span>
          <span class="ex-item-target"><strong>${Math.round(v.kcal).toLocaleString()} kcal</strong><span>${v.protein === null ? 'protein unknown' : `${v.protein} g protein`}</span></span></button>`;
      };
      const show = () => {
        const q = box.value.trim(), own = q ? Food.search(mine, q, 5) : mine.slice(0, 6), found = Food.search(foods, q);
        out.innerHTML = `${own.length ? `<h3 class="sheet-sub">Have it again</h3>${own.map((f, i) => row(f, true, i)).join('')}` : ''}
          ${found.length ? `<h3 class="sheet-sub">Foods</h3>${found.map((f, i) => row(f, false, i)).join('')}<p class="helper-text">${Food.CREDIT.usda}</p>` : ''}
          ${q && !found.length && !own.length ? `<p class="empty-state">${failed ? 'The food list didn’t load. Check your connection.' : foods.length ? 'Nothing matches. Try a simpler word, such as “rice”.' : 'Loading the food list…'}</p>` : ''}`;
        $all('[data-found]', out).forEach(b => b.onclick = () => Food.productForm(el, close, found[b.dataset.found], done, { meal }));
        $all('[data-own]', out).forEach(b => b.onclick = () => {
          Food.save({ ...own[b.dataset.own], id: uid(), meal });
          close();
          done(Food.addedTo(meal));
        });
      };
      box.oninput = show;
      show();
      Food.loadList().then(l => { foods = l; }, () => { failed = true; }).then(() => { if (box.isConnected) show(); });
      $('#fsScan', el).onclick = () => { close(); Food.openScanner(done, meal); };
      $('.fs-own', el).onclick = () => { const name = box.value.trim(); close(); Food.openTyped(done, null, name, meal); };
    });
  },

  // A food you know the numbers for.
  openTyped(done, entry = null, name = '', meal = entry?.meal) {
    openSheetModal(entry ? 'Change this food' : 'Type a food', (el, close) => {
      el.innerHTML = `
        <form novalidate>
          <label for="ftName">Food</label><input id="ftName" maxlength="80" autocomplete="off" value="${escapeHtml(entry?.name || name)}" placeholder="Chicken and rice">
          <div class="row"><div><label for="ftKcal">Calories, kcal</label><input id="ftKcal" type="number" inputmode="numeric" min="0" step="any" value="${entry ? entry.kcal : ''}"></div>
            <div><label for="ftProtein">Protein, g (if you know it)</label><input id="ftProtein" type="number" inputmode="decimal" min="0" step="any" value="${entry?.protein ?? ''}"></div></div>
          ${Food.mealPickerHTML(meal)}
          <p class="form-error" role="alert"></p>
          <button class="btn btn-primary btn-big">${entry ? 'Save' : 'Add food'}</button>
          ${entry ? '<button type="button" class="btn btn-big food-remove">Remove</button>' : ''}
        </form>`;
      Food.wireMealPicker(el);
      if (entry) $('.food-remove', el).onclick = () => { Food.remove(entry.id); close(); done('Removed.'); };
      $('form', el).onsubmit = e => {
        e.preventDefault();
        const name = $('#ftName', el).value.trim(), kcal = $('#ftKcal', el).value.trim(), protein = $('#ftProtein', el).value.trim();
        const error = !name ? 'Give it a name.' : kcal === '' || !(Number(kcal) >= 0) ? 'Enter the calories.' : protein !== '' && !(Number(protein) >= 0) ? 'Check the protein.' : '';
        if (error) { $('.form-error', el).textContent = error; return; }
        const picked = Food.pickedMeal(el);
        Food.save({ id: entry?.id || uid(), meal: picked, name, kcal: Math.round(Number(kcal)), protein: protein === '' ? null : Math.round(Number(protein) * 10) / 10 });
        close();
        done(entry ? 'Saved.' : Food.addedTo(picked));
      };
    });
  }
};
