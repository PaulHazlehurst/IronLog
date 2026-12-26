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
    return `<svg class="barbell" viewBox="0 0 350 132" preserveAspectRatio="xMinYMid meet" role="img" aria-label="Load the bar: ${words}">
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
  }
};
