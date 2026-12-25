/* ============================================================
   BARBELL — draws one loaded end of the bar for a given weight,
   using competition plate colors, so the number on screen and
   what you put on the bar are the same picture.
   ============================================================ */

const PLATE_LOOKS = {
  lb: {
    55: { fill: 'red', h: 124, w: 27 }, 45: { fill: 'blue', h: 124, w: 25 }, 35: { fill: 'yellow', h: 106, w: 23 },
    25: { fill: 'green', h: 88, w: 21 }, 10: { fill: 'white', h: 66, w: 18 }, 5: { fill: 'red', h: 52, w: 15 },
    2.5: { fill: 'grey', h: 42, w: 13 }, 1.25: { fill: 'grey', h: 34, w: 11 }
  },
  kg: {
    25: { fill: 'red', h: 124, w: 27 }, 20: { fill: 'blue', h: 124, w: 25 }, 15: { fill: 'yellow', h: 110, w: 23 },
    10: { fill: 'green', h: 92, w: 21 }, 5: { fill: 'white', h: 68, w: 18 }, 2.5: { fill: 'red', h: 54, w: 15 },
    2: { fill: 'blue', h: 50, w: 14 }, 1.25: { fill: 'grey', h: 42, w: 13 }, 1: { fill: 'green', h: 40, w: 12 }, 0.5: { fill: 'grey', h: 34, w: 11 }
  }
};

const Barbell = {
  // Dumbbell, machine and bodyweight work has no bar to load. Exercises from
  // before "Barbell" was an equipment choice are recognized by name.
  isBarbellLift(ex) {
    const name = (ex.name || '').toLowerCase();
    if (['Machine', 'Cable', 'Bodyweight', 'Band', 'Dumbbell', 'Kettlebell'].includes(ex.equipment)) return false;
    // These use their own bar, which doesn't weigh what the straight one does.
    if (/\bez\b|trap bar|hex bar|t-bar|landmine|skull|preacher/.test(name)) return false;
    if (ex.equipment === 'Barbell') return true;
    if (/dumbbell|\bdb\b|kettlebell|machine|cable|leg press|goblet|split squat|lunge|pull-?ups?|pull ?down|chin-?ups?|\bdips?\b|push-?ups?|band/.test(name)) return false;
    return /barbell|bench press|squat|deadlift|overhead press|military|\bohp\b|bent.?over row|power clean|hip thrust|\brdl\b/.test(name);
  },

  look(plate, units) {
    return PLATE_LOOKS[units]?.[plate] || { fill: 'grey', h: Math.min(124, 40 + plate * 1.8), w: 16 };
  },

  // `previous` is the last drawn load: only plates that differ slide on.
  svg(perSide, units, previous = null) {
    const looks = perSide.map(p => ({ plate: p, ...Barbell.look(p, units) }));
    const gap = 2, sleeveStart = 96, sleeveEnd = 344;
    const total = looks.reduce((a, l) => a + l.w + gap, 0);
    const squeeze = Math.min(1, (sleeveEnd - sleeveStart - 22) / Math.max(total, 1));
    let x = sleeveStart;
    let changedAt = 0;
    if (previous) while (changedAt < perSide.length && previous[changedAt] === perSide[changedAt]) changedAt++;
    const plates = looks.map((l, i) => {
      const w = l.w * squeeze;
      const y = 66 - l.h / 2;
      const cx = x + w / 2;
      const moving = previous && i >= changedAt;
      const label = w >= 12 ? `<text x="${cx}" y="66" transform="rotate(-90 ${cx} 66)" text-anchor="middle" dominant-baseline="central" class="plate-num plate-num-${l.fill}" font-size="${l.w >= 18 ? 14 : 10}">${l.plate}</text>` : '';
      const out = `<g class="${moving ? 'plate-in' : ''}" style="animation-delay:${moving ? (i - changedAt) * 45 : 0}ms">
        <rect x="${x}" y="${y}" width="${w}" height="${l.h}" rx="4.5" fill="var(--plate-${l.fill})"/>
        <rect x="${x + 2}" y="${y + 5}" width="2" height="${l.h - 10}" rx="1" fill="#fff" opacity="0.28"/>
        ${label}</g>`;
      x += w + gap;
      return out;
    }).join('');
    const clip = perSide.length ? `<rect x="${x + 1}" y="55" width="8" height="22" rx="2.5" fill="var(--bar-dark)"/>` : '';
    const words = perSide.length ? `${perSide.join(', ')} ${units} on each side` : 'empty bar';
    return `<svg class="barbell" viewBox="${perSide.length ? '0 0 350 132' : '0 44 350 44'}" preserveAspectRatio="xMinYMid meet" role="img" aria-label="Load the bar: ${words}">
      <rect x="-6" y="62" width="96" height="8" fill="var(--bar)"/>
      <rect x="${sleeveStart - 6}" y="59.5" width="${sleeveEnd - sleeveStart + 6}" height="13" rx="3" fill="var(--bar)"/>
      <rect x="84" y="51" width="10" height="30" rx="2.5" fill="var(--bar-dark)"/>
      ${plates}${clip}
    </svg>`;
  },

  // Collapses [45, 45, 10] to "2 × 45 + 10".
  describe(perSide) {
    const counts = [];
    perSide.forEach(p => {
      const last = counts[counts.length - 1];
      if (last && last.p === p) last.n++; else counts.push({ p, n: 1 });
    });
    return counts.map(c => (c.n > 1 ? `${c.n} × ${c.p}` : `${c.p}`)).join(' + ');
  },

  // The end of a bar with one plate for each thing done, biggest first.
  tally(n, label) {
    const plates = ['red', 'blue', 'yellow', 'green', 'white'];
    const each = Math.min(28, 214 / Math.max(n, 1));
    const g = Array.from({ length: n }, (_, i) => {
      const h = Math.max(58, 124 - i * 8), x = 98 + i * each;
      return `<rect class="plate-in" style="animation-delay:${i * 60}ms" x="${x}" y="${66 - h / 2}" width="${each - 2}" height="${h}" rx="4.5" fill="var(--plate-${plates[i % 5]})"/>`;
    }).join('');
    return `<svg class="barbell" viewBox="0 0 350 132" role="img" aria-label="${label}">
      <rect x="-6" y="62" width="96" height="8" fill="var(--bar)"/>
      <rect x="90" y="59.5" width="254" height="13" rx="3" fill="var(--bar)"/>
      <rect x="84" y="51" width="10" height="30" rx="2.5" fill="var(--bar-dark)"/>${g}
    </svg>`;
  }
};

/* ============================================================
   PLATE — a plate seen from the front, used as a gauge. Its rim is
   cut into segments and each one stands for something real: a lift,
   a day, a set. `rim` is a list of 'on', 'half', 'off' or 'now'.
   ============================================================ */
const Plate = {
  face(rim, value, caption, label) {
    const n = rim.length, gap = n > 1 ? Math.min(0.4, n * 0.0105) : 0;
    return `<svg class="plate-face" viewBox="0 0 120 120" role="img" aria-label="${label}">
      <circle cx="60" cy="60" r="43" class="plate-dish"/>
      <g class="plate-rim">${rim.map((s, i) => `<circle cx="60" cy="60" r="${s === 'now' ? 51 : 53}" pathLength="${n}" stroke-dasharray="${1 - gap} ${n - 1 + gap}" stroke-dashoffset="${-i - gap / 2}" class="${s}"/>`).join('')}</g>
      <text x="60" y="${caption ? 58 : 62}" class="plate-value">${value}</text>
      ${caption ? `<text x="60" y="80" class="plate-caption">${caption}</text>` : ''}
    </svg>`;
  }
};

/* ============================================================
   KIT — a small picture of what an exercise uses, so a list can be
   scanned without reading it. Barbell lifts show their real plates.
   ============================================================ */
const KIT_SHAPES = {
  Dumbbell: '<path d="M14 20h12M9 11.5v17M14 8.5v23M26 8.5v23M31 11.5v17"/>',
  Kettlebell: '<path d="M14.5 17c-2.5-5-1.5-9.5 5.5-9.5s8 4.5 5.5 9.5"/><circle cx="20" cy="24" r="9"/>',
  Machine: '<path d="M20 5v9M10 14h20v6H10zM10 23.5h20M10 28h20M10 32.5h20"/>',
  Cable: '<path d="M9 34V7h17v11M20 25l6-7 6 7zM5 34h8"/>',
  Bodyweight: '<circle cx="20" cy="9" r="4"/><path d="M8 16h24M20 16v9M20 25l-6 9M20 25l6 9"/>',
  Band: '<path d="M13 8c-6 4-6 20 0 24M27 8c6 4 6 20 0 24M13 8c5 4 9 4 14 0M13 32c5-4 9-4 14 0"/>',
  Plate: '<circle cx="20" cy="20" r="14"/><circle cx="20" cy="20" r="8.5"/><circle cx="20" cy="20" r="2"/>'
};
const Kit = {
  kind(ex) {
    if (Barbell.isBarbellLift(ex)) return 'Barbell';
    if (KIT_SHAPES[ex.equipment]) return ex.equipment;
    const name = (ex.name || '').toLowerCase();
    if (/dumbbell|\bdb\b|goblet/.test(name)) return 'Dumbbell';
    if (/kettlebell/.test(name)) return 'Kettlebell';
    if (/cable|push-?down|pull ?down|face pull/.test(name)) return 'Cable';
    if (/machine|leg press|leg curl|leg extension/.test(name)) return 'Machine';
    if (/push-?ups?|pull-?ups?|chin-?ups?|\bdips?\b|plank|inverted row|superman|sit-?ups?|crunch/.test(name)) return 'Bodyweight';
    return /\bband\b/.test(name) ? 'Band' : 'Plate';
  },
  svg(ex, weight, settings) {
    const kind = Kit.kind(ex);
    if (kind !== 'Barbell') return `<svg class="kit" viewBox="0 0 40 40" aria-hidden="true">${KIT_SHAPES[kind]}</svg>`;
    const load = weight > 0 ? calcPlates(weight, settings) : {};
    // Without a weight yet it's just a loaded bar, in grey.
    const plates = load.perSide ? load.perSide.slice(0, 5).map(p => Barbell.look(p, settings.units)) : [{ fill: 'grey', h: 112 }, { fill: 'grey', h: 80 }];
    let x = 10;
    return `<svg class="kit kit-bar" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="1" y="18.5" width="38" height="3" rx="1.5" fill="var(--bar)"/><rect x="6" y="14.5" width="2.5" height="11" rx="1" fill="var(--bar-dark)"/>
      ${plates.map(l => { const h = Math.max(12, l.h * 0.29), r = `<rect x="${x}" y="${20 - h / 2}" width="4.6" height="${h}" rx="1.4" fill="var(--plate-${l.fill})"/>`; x += 5.4; return r; }).join('')}
    </svg>`;
  }
};
