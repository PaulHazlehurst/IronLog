/* ============================================================
   VOLUME — how many weekly sets each muscle gets, and whether
   that's in a useful range. Strength ranks are in js/ranks.js.
   ============================================================ */

// Weekly working-set landmarks per muscle group, in the spirit of the
// widely-discussed MEV/MAV/MRV framework (minimum effective, maximum
// adaptive, maximum recoverable volume) — approximate general ranges, not
// individualized prescriptions.
const VOLUME_LANDMARKS = {
  Chest: { mev: 8, mav: 16, mrv: 22 }, Back: { mev: 10, mav: 18, mrv: 25 },
  Shoulders: { mev: 8, mav: 16, mrv: 24 }, Biceps: { mev: 6, mav: 14, mrv: 20 },
  Triceps: { mev: 6, mav: 14, mrv: 20 }, Quads: { mev: 8, mav: 16, mrv: 22 },
  Hamstrings: { mev: 6, mav: 12, mrv: 18 }, Glutes: { mev: 6, mav: 12, mrv: 18 },
  Calves: { mev: 6, mav: 14, mrv: 20 }, Abs: { mev: 0, mav: 12, mrv: 20 }
};

const Volume = {
  weeklySetsByMuscle(plan) {
    const totals = Object.fromEntries(MUSCLES.map(m => [m, 0]));
    Object.values(plan.days).forEach(dayExercises => {
      (dayExercises || []).forEach(ex => { totals[ex.muscle] = (totals[ex.muscle] || 0) + Number(ex.sets || 0); });
    });
    return totals;
  },
  classify(muscle, sets) {
    const lm = VOLUME_LANDMARKS[muscle];
    if (!lm) return { label: 'Unknown', short: '', color: 'var(--text-dim)' };
    if (sets < lm.mev) return { label: 'Below minimum', short: 'low', color: 'var(--text-dim)' };
    if (sets <= lm.mav) return { label: 'In range', short: 'good', color: 'var(--success)' };
    if (sets <= lm.mrv) return { label: 'High but tolerable', short: 'high', color: 'var(--amber)' };
    return { label: 'Likely excessive', short: 'too much', color: 'var(--danger)' };
  }
};
