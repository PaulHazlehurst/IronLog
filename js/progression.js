/* ============================================================
   PROGRESSIVE OVERLOAD ENGINE
   ------------------------------------------------------------
   Built on well-established, broadly-agreed resistance training
   principles rather than any single study:
     - Double progression within a target rep range
     - RPE / RIR based autoregulation (how close to failure a
       set was, not just the numbers on the bar)
     - Periodized deload weeks to manage fatigue
     - Optional periodic "peak" week to retest a working max
   This is a rules engine, not a citation of specific papers —
   treat its output as a smart, adjustable default, not gospel.
   ============================================================ */

/* ---------------- WEIGHTS YOU CAN ACTUALLY LOAD ---------------- */
const Loads = {
  settingsFor(ex) {
    const s = untilSaved('settings', Storage.getSettings), kg = ex.unit === 'kg';
    // Plates and steps are entered in the profile's unit. An exercise saved
    // in the other one gets the usual steps for its own unit.
    const own = s.units === ex.unit;
    return {
      bar: own && Barbell.isBarbellLift(ex) ? s : null,
      plate: own && s.availablePlates.length ? Math.min(...s.availablePlates) : kg ? 1.25 : 2.5,
      dumbbell: (own && s.dumbbellStep) || (kg ? 2 : 5),
      machine: (own && s.machineStep) || (kg ? 2.5 : 5),
      custom: (own && s.exerciseJumps?.[Exercises.idOf(ex)]) || null
    };
  },

  // The smallest change in weight this exercise allows.
  step(ex, s = Loads.settingsFor(ex)) {
    if (s.custom) return s.custom;
    if (s.bar || ex.equipment === 'Barbell') return s.plate * 2;
    if (['Dumbbell', 'Kettlebell', 'Free Weight'].includes(ex.equipment)) return s.dumbbell;
    if (['Machine', 'Cable'].includes(ex.equipment)) return s.machine;
    return ex.type === 'isolation' || ex.equipment === 'Bodyweight' ? (ex.unit === 'kg' ? 1.25 : 2.5) : (ex.unit === 'kg' ? 2.5 : 5);
  },

  // The heaviest weight you can set up that isn't over `target`. `from` is a
  // weight already used, so stacks and dumbbells that don't start at zero
  // still land on real numbers.
  atMost(ex, target, from) {
    const s = Loads.settingsFor(ex), step = Loads.step(ex, s);
    if (s.bar && !s.custom && from >= s.bar.barWeight) {
      for (let w = Math.floor(target * 4) / 4; w > s.bar.barWeight; w -= 0.25) {
        if (calcPlates(w, s.bar).leftover < 0.001) return w;
      }
      return s.bar.barWeight;
    }
    return +Math.max(0, from + Math.floor((target - from) / step + 0.001) * step).toFixed(2);
  },

  // The next weight up. Big lifts move by a bigger jump, as before.
  up(ex, w) {
    const s = Loads.settingsFor(ex), step = Loads.step(ex, s), kg = ex.unit === 'kg';
    const fixed = s.custom || ['Dumbbell', 'Kettlebell', 'Free Weight', 'Bodyweight'].includes(ex.equipment) && !s.bar;
    const want = fixed || ex.type === 'isolation' ? step : ex.lowerBody ? (kg ? 5 : 10) : (kg ? 2.5 : 5);
    if (s.bar && !s.custom && w >= s.bar.barWeight) {
      for (let c = Math.ceil((w + want) * 4) / 4; c < w + 100; c += 0.25) if (calcPlates(c, s.bar).leftover < 0.001) return c;
    }
    return +(w + Math.max(1, Math.ceil(want / step - 0.001)) * step).toFixed(2);
  },

  // Roughly `factor` of w, and always at least one step lighter.
  down(ex, w, factor) {
    if (!w) return w;
    const near = Loads.atMost(ex, w * factor + Loads.step(ex) / 2, w);
    const lower = near < w ? near : Loads.atMost(ex, w - 0.01, w);
    return lower > 0 ? lower : w;
  }
};

const Progression = {

  // Advanced sets (drop/cluster/rest-pause) store a sequence of stages
  // instead of one weight/reps/rpe. For any progression math, the first
  // stage — the heaviest, closest-to-fresh effort — is the representative
  // one. RPE isn't tracked for these (the whole point is training at or
  // near failure), so it's fixed at 9: hard, but not automatically an
  // "over the top, regress" signal.
  normalizeSetForProgression(s) {
    if (s.advanced && s.stages && s.stages.length > 0) {
      const first = s.stages[0];
      return { weight: first.weight, reps: first.reps, rpe: 9 };
    }
    return s;
  },

  // Epley formula — a common, simple way to estimate a 1-rep max from a
  // higher-rep set. Rough by nature; treat it as a trend line, not a fact.
  estimateOneRM(weight, reps) {
    if (!weight || !reps) return 0;
    if (reps === 1) return weight;
    return Math.round(weight * (1 + reps / 30));
  },

  // Best top-set weight logged in an entry (used for trend charts / PRs).
  topSetOf(entry) {
    if (!entry?.sets?.length) return { weight: 0, reps: 0, oneRm: 0 };
    const normalized = entry.sets.map(Progression.normalizeSetForProgression);
    const best = normalized.reduce((a, s) => (s.weight > a.weight || (s.weight === a.weight && s.reps > a.reps) ? s : a), normalized[0]);
    return { weight: best.weight, reps: best.reps, oneRm: Progression.estimateOneRM(best.weight, best.reps) };
  },

  // Deload, test and easy sessions are deliberately not a normal effort, so
  // they never set the next target or count as a stall. Without this, the
  // week after a deload was calculated from the lightened weights.
  fullSessions(entries) { return (entries || []).filter(e => !e.offPlan); },

  // Why a logged session wasn't a normal one, or null. Sessions saved before
  // this was recorded are worked out from the training cycle they fell in.
  offPlanFor(log, cycle) {
    if ('offPlan' in log) return log.offPlan;
    if (!cycle?.startDate || log.date < cycle.startDate) return null;
    const type = Progression.weekType(cycle, Progression.weekNumberFor(cycle, log.date));
    return type === 'deload' ? 'deload' : type === 'peak' ? 'test' : null;
  },

  // Looks at the last 3 sessions for an exercise: if estimated 1RM hasn't
  // meaningfully improved and effort (RPE) hasn't dropped, that's a plateau.
  detectPlateau(logEntries) {
    const recentLogEntries = Progression.fullSessions(logEntries);
    if (recentLogEntries.length < 3) return null;
    const last3 = recentLogEntries.slice(-3);
    const oneRms = last3.map(e => Progression.topSetOf(e).oneRm);
    // Bringing the later sets up is progress too, even while the best set
    // stays the same: 10, 9, 8 becoming 10, 10, 10.
    const work = last3.map(e => (e.sets || []).map(Progression.normalizeSetForProgression).reduce((a, s) => a + (Number(s.weight) || 1) * (Number(s.reps) || 0), 0));
    const improving = oneRms[2] > oneRms[0] * 1.01 || (oneRms[2] >= oneRms[0] && work[2] > work[0] * 1.01); // >1% up over 3 sessions
    const avgRpeLast = last3[2].sets?.length
      ? last3[2].sets.map(Progression.normalizeSetForProgression).reduce((a, s) => a + (Number(s.rpe) || 8), 0) / last3[2].sets.length
      : 8;
    if (!improving && avgRpeLast >= 8) {
      return 'No real progress across your last 3 sessions here despite solid effort — a classic plateau. Consider an extra deload, swapping the exercise for a few weeks, or double-checking recovery/nutrition around this lift.';
    }
    return null;
  },

  // Determine which "week type" the upcoming week is: train / deload / peak
  weekType(cycle, weekNumber) {
    if (cycle.peakEvery && cycle.peakEvery > 0 && weekNumber % cycle.peakEvery === 0) {
      return 'peak';
    }
    if (cycle.deloadEvery && weekNumber % cycle.deloadEvery === 0) {
      return 'deload';
    }
    return 'train';
  },

  weekNumberFor(cycle, dateStr) {
    const start = new Date(cycle.startDate + 'T00:00:00');
    const now = new Date(mondayOf(dateStr) + 'T00:00:00');
    const diffWeeks = Math.round((now - start) / (7 * 24 * 3600 * 1000)) + 1;
    return Math.max(1, diffWeeks);
  },

  isBodyweight(ex) { return ex.equipment === 'Bodyweight' || ex.type === 'bodyweight' || Number(ex.currentWeight) === 0; },

  // Whether a session was done in (roughly) the rep range this day uses.
  // Heavy fives on Monday and tens on Thursday share one history, but the
  // fives aren't a failed set of ten.
  sameRange(entry, ex) {
    const middle = (Number(ex.repLow) + Number(ex.repHigh)) / 2;
    if (entry.target) return Math.abs((entry.target.repLow + entry.target.repHigh) / 2 - middle) <= 3;
    const reps = (entry.sets || []).map(s => Number(Progression.normalizeSetForProgression(s).reps) || 0).sort((a, b) => a - b);
    const typical = reps[Math.floor(reps.length / 2)] || 0;
    return typical >= ex.repLow - 2 && typical <= Number(ex.repHigh) + 5;
  },

  // A prescription from a list of { weight, reps }, one per set.
  // `hold` is the same day without any progression, for easing off.
  prescribe(targets, extra = {}) {
    return { targets, hold: targets, weight: Math.max(...targets.map(t => t.weight)), reps: targets[0].reps, sets: targets.length, note: '', ...extra };
  },

  // Look at the most recent completed sets for this exercise and decide
  // exactly what each set should be next time, and why.
  nextPrescription(exercise, recentLogEntries, weekTypeUpcoming) {
    const low = Number(exercise.repLow), high = Math.max(low, Number(exercise.repHigh)), count = Math.max(1, Number(exercise.sets) || 1);
    const flat = (weight, reps, sets = count) => Array.from({ length: sets }, () => ({ weight, reps }));
    const logged = (recentLogEntries || []).filter(e => e.sets?.length);

    // No history yet — just hand back the plan's starting point.
    if (!logged.length) {
      return Progression.prescribe(flat(Number(exercise.currentWeight) || 0, low), {
        note: 'First time, so start here. Change the weight if it feels wrong, and your next target follows what you log.'
      });
    }

    const full = Progression.fullSessions(logged);
    const pool = full.length ? full : logged;
    const latest = pool[pool.length - 1];
    const bodyOnly = Progression.isBodyweight(exercise) && !latest.sets.some(s => Progression.normalizeSetForProgression(s).weight > 0);
    const inRange = bodyOnly ? pool : pool.filter(e => Progression.sameRange(e, exercise));
    const base = inRange[inRange.length - 1];
    const top = e => Math.max(...e.sets.map(s => Number(Progression.normalizeSetForProgression(s).weight) || 0));
    const working = top(base || latest);

    // Upcoming deload: cut load and volume, cap effort.
    if (weekTypeUpcoming === 'deload') {
      const reps = bodyOnly ? Math.max(3, Math.round(low * 0.6)) : Math.max(low - 2, 5);
      return Progression.prescribe(flat(Loads.down(exercise, working, 0.85), reps, Math.max(1, Math.ceil(count * 0.6))), {
        note: `Lighter and shorter on purpose, so you come back fresh. Stop with at least 4 reps left.`
      });
    }

    // Upcoming peak/test week: go heavier, lower reps, fewer sets.
    if (weekTypeUpcoming === 'peak' && !bodyOnly) {
      const heavy = Loads.atMost(exercise, working * 1.05 + Loads.step(exercise) / 2, working);
      return Progression.prescribe(flat(heavy, 3, Math.min(count, 3)), {
        note: 'Work up to a strong set of about 3 reps to see where your max is. Leave 1 rep in reserve.'
      });
    }

    // Another day of the week trains this in a different rep range, and this
    // range has no numbers of its own yet: convert that session.
    if (!base) return Progression.convert(exercise, latest, flat);
    const next = Progression.progress(exercise, base, inRange[inRange.length - 2], count, low, high, bodyOnly);
    if (base === latest) return next;
    // Both ranges have numbers. What you really did in this one counts most,
    // so a better session on the other day moves it up by one jump at most.
    const earlier = pool.slice(0, pool.indexOf(base)).filter(e => !inRange.includes(e)).pop();
    const improved = !earlier || Progression.capacity(latest).max > Progression.capacity(earlier).max;
    const converted = Progression.convert(exercise, latest, flat);
    if (!improved || next.raisedFrom !== undefined || converted.weight <= next.weight) return next;
    const best = Progression.capacity(latest);
    const weight = Math.min(converted.weight, Loads.up(exercise, next.weight));
    return Progression.prescribe(flat(weight, low), {
      hold: next.hold, raisedFrom: next.weight,
      note: `Your ${best.weight} × ${best.reps} on ${weekdayName(latest.date)} shows you’re ready for more, so the weight goes up here too.`
    });
  },

  // The set that shows the most strength, counting reps left in the tank.
  capacity(entry) {
    return entry.sets.map(Progression.normalizeSetForProgression).map(s => {
      const spare = Math.min(4, Math.max(0, 10 - (Number(s.rpe) || 8)));
      return { ...s, max: s.weight * (1 + (Number(s.reps) + spare) / 30) };
    }).reduce((a, s) => (s.max > a.max ? s : a));
  },

  convert(exercise, entry, flat) {
    const low = Number(exercise.repLow);
    const best = Progression.capacity(entry);
    const weight = Loads.atMost(exercise, best.max / (1 + (low + 2) / 30), best.weight);
    return Progression.prescribe(flat(weight, low), {
      note: `Worked out from your ${best.weight} × ${best.reps} on ${weekdayName(entry.date)}, for this day’s ${low} to ${exercise.repHigh} reps.`
    });
  },

  // Double progression, one set at a time: build every set up to the top of
  // the range, then add weight and start again from the bottom.
  progress(exercise, last, before, count, low, high, bodyOnly) {
    const unit = exercise.unit;
    const advanced = last.sets.filter(s => s.advanced).length;
    const plain = last.sets.filter(s => !s.advanced);
    const done = (plain.length ? plain : last.sets).map(Progression.normalizeSetForProgression)
      .map(s => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0, rpe: Number(s.rpe) || 8 }));
    const planned = Math.max(1, (last.target?.sets || done.length + advanced) - (plain.length ? advanced : 0));
    const sets = Array.from({ length: count }, (_, i) => done[Math.min(i, done.length - 1)]);
    const weight = Math.max(...done.map(s => s.weight));
    const oneWeight = done.every(s => s.weight === weight);
    const effort = done.reduce((a, s) => a + s.rpe, 0) / done.length;
    const finishedAll = done.length >= planned;

    // Seconds held, like a plank, climb by 5 rather than 1.
    const plus = low >= 20 && /seconds/i.test(exercise.name) ? 5 : 1;
    if (bodyOnly) {
      const reached = done.every(s => s.reps >= high) && finishedAll;
      const best = Math.max(...sets.map(s => s.reps)), even = sets.every(s => s.reps === best);
      const targets = sets.map((s, i) => ({ weight: 0, reps: effort >= 9.5 ? s.reps : s.reps < best || (even && (effort <= 8 || i === 0)) ? s.reps + plus : s.reps }));
      const word = plus === 5 ? 'seconds' : 'reps';
      return Progression.prescribe(targets, {
        hold: sets.map(s => ({ weight: 0, reps: s.reps })),
        note: effort >= 9.5 ? 'That was all-out last time. Match it with a little to spare.'
          : reached ? `You’re past ${high} on every set. Keep adding ${word}, or move to a harder version.`
          : `No weight to add here, so you add ${word}. Aim for ${high} on every set.`
      });
    }

    const heavier = Loads.up(exercise, weight);
    const goal = Progression.goalReps(weight, heavier, low, high);
    const hold = sets.map(s => ({ weight: s.weight, reps: Math.min(goal, s.reps) }));
    const promise = oneWeight
      ? `Hit ${goal} on every set and next time is ${heavier} ${unit}.${goal > high ? ` ${heavier} is a big jump from ${weight}, so earn a few extra reps first.` : ''}`
      : `Hit ${goal} on every set and the weight goes up next time.`;

    if (finishedAll && done.every(s => s.reps >= goal)) {
      return Progression.prescribe(sets.map(s => ({ weight: Loads.up(exercise, s.weight), reps: low })), {
        hold, raisedFrom: weight,
        note: `You hit ${goal} on every set last time, so the weight goes up. Get ${low} or more on each set.`
      });
    }

    if (done[0].reps < low) {
      const stuck = before && before.sets.length && Progression.topSetOf(before).weight === weight
        && Progression.normalizeSetForProgression(before.sets[0]).reps < low && done[0].reps <= Progression.normalizeSetForProgression(before.sets[0]).reps;
      if (stuck || done[0].reps < low - 2) {
        const targets = sets.map(s => ({ weight: Loads.down(exercise, s.weight, 0.92), reps: low }));
        return Progression.prescribe(targets, { note: `Last time fell short of ${low} reps, so it’s lighter today to build back up.` });
      }
      return Progression.prescribe(sets.map(s => ({ weight: s.weight, reps: s.reps + 1 })), {
        hold, note: `Same weight. Get every set back to ${low} reps first.`
      });
    }

    if (effort >= 9.5) return Progression.prescribe(hold, { note: `That was all-out last time. Match it with a rep to spare. ${promise}` });

    const best = Math.max(...sets.map(s => s.reps));
    const even = !oneWeight || sets.every(s => s.reps === best);
    const targets = sets.map((s, i) => {
      const add = even ? effort <= 8 || i === 0 : s.reps < best || effort <= 7;
      return { weight: s.weight, reps: Math.min(goal, s.reps + (add ? 1 : 0)) };
    });
    return Progression.prescribe(targets, { hold, note: promise });
  },

  // Reps to reach before the weight goes up. Normally the top of the range,
  // but 15 to 20 lb is a third heavier, so a jump like that needs a few more.
  goalReps(weight, heavier, low, high) {
    if (!weight) return high;
    const needed = Math.ceil(30 * ((heavier / weight) * (1 + (low - 2) / 30) - 1) - 0.001);
    return Math.min(high + 6, Math.max(high, needed));
  },

  // Eases a target for how someone feels today. level 1: a bit off, 2: rough.
  // The sizes are a rule of thumb: enough to make the session manageable
  // while still training every lift.
  ease(exercise, rx, level) {
    if (!level) return rx;
    const kept = rx.hold.slice(0, Math.max(1, rx.sets - 1));
    if (level === 1) {
      return Progression.prescribe(kept, { label: 'Eased for today',
        note: 'One set fewer and nothing added. Stop with about 3 reps left. Your normal targets are back next time.' });
    }
    return Progression.prescribe(kept.map(t => (t.weight > 0 ? { weight: Loads.down(exercise, t.weight, 0.9), reps: t.reps } : { weight: 0, reps: Math.max(1, Math.round(t.reps * 0.8)) })), { label: 'Eased for today',
      note: 'About 10% lighter and one set fewer. Stop with about 4 reps left. This session won’t lower your next targets.' });
  },

  // Puts off a planned weight increase by one session.
  holdIncrease(exercise, rx, why) {
    if (rx.raisedFrom === undefined) return rx;
    return Progression.prescribe(rx.hold, { label: 'Holding the weight today', note: why });
  },

  // A standard percentage-based warm-up ramp for compound lifts, so you're
  // not jumping straight from empty bar to working weight.
  warmupRamp(exercise, workingWeight) {
    if (!workingWeight) return [];
    const steps = [
      { pct: 0.4, reps: 8 },
      { pct: 0.6, reps: 5 },
      { pct: 0.8, reps: 3 }
    ];
    return steps
      .map(s => ({ weight: Loads.atMost(exercise, workingWeight * s.pct + Loads.step(exercise) / 2, workingWeight), reps: s.reps }))
      .filter((s, i, all) => s.weight > 0 && s.weight < workingWeight && s.weight !== all[i - 1]?.weight);
  },

  // Suggested rest, in seconds, based on the rep range — heavier/lower-rep
  // work needs more recovery between sets than higher-rep hypertrophy work.
  suggestedRestSeconds(repLow, exerciseType) {
    if (repLow <= 5) return exerciseType === 'compound' ? 210 : 150;
    if (repLow <= 8) return 120;
    if (repLow <= 12) return 90;
    return 60;
  }
};
