/* ============================================================
   EXERCISES — one shared list, and one identity per exercise
   ------------------------------------------------------------
   Everything that needs to know "is this the same exercise?"
   asks Exercises.idOf(). Monday's bench and Tuesday's bench get
   the same answer even if they were typed differently, added on
   different phones, or logged before the library existed.

   Past logs are never rewritten. The match is worked out when
   they're read, so combining two exercises can be undone.
   ============================================================ */

// name | other names | muscle | equipment | c(ompound) or i(solation) | reps | strength lift
// The id is built from the name, and logs store it. Don't rename a row:
// add the new wording to "other names" instead.
const STANDARD_EXERCISES = `
Barbell bench press|bench press, bench, flat bench press, flat barbell bench press|Chest|Barbell|c|6-10|Bench
Incline barbell bench press|incline bench press, incline bench, incline barbell press|Chest|Barbell|c|6-10
Decline barbell bench press|decline bench press, decline bench|Chest|Barbell|c|6-10
Close-grip bench press|close grip barbell bench press, close grip bench|Triceps|Barbell|c|6-10
Dumbbell bench press|dumbbell bench, dumbbell chest press, flat dumbbell press, flat dumbbell bench press|Chest|Dumbbell|c|8-12
Incline dumbbell press|incline dumbbell bench press, incline dumbbell bench, incline dumbbell chest press|Chest|Dumbbell|c|8-12
Decline dumbbell press|decline dumbbell bench press|Chest|Dumbbell|c|8-12
Machine chest press|chest press machine, seated chest press, machine bench press|Chest|Machine|c|8-12
Machine incline press|incline machine press, machine incline chest press, incline chest press machine|Chest|Machine|c|8-12
Smith machine bench press|smith bench press, smith bench|Chest|Machine|c|8-12
Smith machine incline press|smith incline press, smith machine incline bench press, smith incline bench press|Chest|Machine|c|8-12
Pec deck|pec dec, pec deck fly, machine fly, machine chest fly, chest fly machine, pec fly machine|Chest|Machine|i|10-15
Cable fly|cable crossover, cable chest fly, cable crossovers, standing cable fly|Chest|Cable|i|10-15
Low-to-high cable fly|low cable fly, incline cable fly|Chest|Cable|i|10-15
Dumbbell fly|dumbbell chest fly, flat dumbbell fly|Chest|Dumbbell|i|10-15
Incline dumbbell fly|incline dumbbell chest fly|Chest|Dumbbell|i|10-15
Push-up|press up|Chest|Bodyweight|c|10-20
Incline push-up|elevated push up|Chest|Bodyweight|c|10-20
Dip|chest dip, parallel bar dip, triceps dip, bodyweight dip|Chest|Bodyweight|c|6-12
Deadlift|barbell deadlift, conventional deadlift|Back|Barbell|c|3-6|Deadlift
Sumo deadlift|barbell sumo deadlift|Glutes|Barbell|c|3-6|Deadlift
Trap bar deadlift|hex bar deadlift|Back|Barbell|c|4-8
Rack pull|barbell rack pull|Back|Barbell|c|4-8
Barbell row|bent over row, bent over barbell row, barbell bent row|Back|Barbell|c|6-10|Row
Pendlay row|barbell pendlay row|Back|Barbell|c|5-8|Row
T-bar row|landmine row|Back|Barbell|c|8-12
Dumbbell row|one arm dumbbell row, single arm dumbbell row, bent over dumbbell row|Back|Dumbbell|c|8-12
Chest-supported dumbbell row|incline dumbbell row, chest supported row|Back|Dumbbell|c|8-12
Seated cable row|cable row, seated row, low row, low cable row|Back|Cable|c|8-12
Machine row|seated machine row, row machine, chest supported machine row|Back|Machine|c|8-12
Lat pulldown|cable lat pulldown, lat pulldown machine, wide grip lat pulldown, pulldown, cable pulldown|Back|Cable|c|8-12
Close-grip lat pulldown|close grip pulldown, neutral grip lat pulldown, v bar pulldown|Back|Cable|c|8-12
Straight-arm pulldown|cable straight arm pulldown, lat prayer, cable pullover|Back|Cable|i|10-15
Pull-up|wide grip pull up, bodyweight pull up|Back|Bodyweight|c|5-12
Chin-up|bodyweight chin up|Back|Bodyweight|c|5-12
Inverted row|bodyweight row, australian pull up|Back|Bodyweight|c|8-15
Back extension|hyperextension, 45 degree back extension|Back|Bodyweight|i|10-15
Barbell shrug|shrug|Back|Barbell|i|8-12
Dumbbell shrug||Back|Dumbbell|i|10-15
Dumbbell pullover||Back|Dumbbell|i|10-15
Overhead press|barbell overhead press, military press, barbell shoulder press, standing overhead press, standing barbell press|Shoulders|Barbell|c|5-8|OHP
Seated barbell shoulder press|seated barbell press, seated barbell overhead press, seated military press|Shoulders|Barbell|c|6-10
Push press|barbell push press|Shoulders|Barbell|c|3-6
Dumbbell shoulder press|seated dumbbell shoulder press, seated dumbbell press, dumbbell overhead press, seated dumbbell overhead press|Shoulders|Dumbbell|c|8-12
Arnold press|dumbbell arnold press|Shoulders|Dumbbell|c|8-12
Machine shoulder press|machine overhead press, seated machine shoulder press|Shoulders|Machine|c|8-12
Smith machine shoulder press|smith shoulder press, smith machine overhead press|Shoulders|Machine|c|8-12
Dumbbell lateral raise|lateral raise, side raise, side lateral raise, dumbbell side raise, lat raise, dumbbell lat raise|Shoulders|Dumbbell|i|12-20
Cable lateral raise|cable side raise, cable lat raise|Shoulders|Cable|i|12-20
Machine lateral raise|machine side raise, machine lat raise|Shoulders|Machine|i|12-20
Dumbbell front raise|front raise|Shoulders|Dumbbell|i|10-15
Cable front raise||Shoulders|Cable|i|10-15
Dumbbell rear delt fly|rear delt fly, reverse fly, reverse dumbbell fly, bent over reverse fly, rear delt raise, bent over lateral raise|Shoulders|Dumbbell|i|12-20
Reverse pec deck|machine rear delt fly, machine reverse fly, rear delt machine, reverse pec dec|Shoulders|Machine|i|12-20
Cable rear delt fly|cable reverse fly|Shoulders|Cable|i|12-20
Face pull|cable face pull, rope face pull|Shoulders|Cable|i|12-20
Upright row|barbell upright row|Shoulders|Barbell|c|8-12
Pike push-up||Shoulders|Bodyweight|c|8-15
Barbell curl|barbell biceps curl, standing barbell curl|Biceps|Barbell|i|8-12
EZ-bar curl|ez curl, ez bar biceps curl|Biceps|Barbell|i|8-12
Dumbbell curl|dumbbell biceps curl, biceps curl, standing dumbbell curl, alternating dumbbell curl|Biceps|Dumbbell|i|8-12
Hammer curl|dumbbell hammer curl|Biceps|Dumbbell|i|8-12
Incline dumbbell curl|incline curl, incline dumbbell biceps curl|Biceps|Dumbbell|i|8-12
Concentration curl|dumbbell concentration curl|Biceps|Dumbbell|i|10-15
Preacher curl|ez bar preacher curl, barbell preacher curl|Biceps|Barbell|i|8-12
Dumbbell preacher curl||Biceps|Dumbbell|i|8-12
Machine preacher curl|machine biceps curl, machine curl, preacher curl machine|Biceps|Machine|i|8-12
Cable curl|cable biceps curl, standing cable curl|Biceps|Cable|i|10-15
Rope hammer curl|cable hammer curl, cable rope hammer curl|Biceps|Cable|i|10-15
Bayesian curl|cable bayesian curl, behind the back cable curl|Biceps|Cable|i|10-15
Reverse curl|barbell reverse curl, ez bar reverse curl|Biceps|Barbell|i|10-15
Triceps pushdown|cable pushdown, cable triceps pushdown, triceps pressdown, straight bar pushdown, triceps cable pushdown|Triceps|Cable|i|10-15
Rope pushdown|rope triceps pushdown, cable rope pushdown, triceps rope pushdown, rope pressdown|Triceps|Cable|i|10-15
Cable overhead triceps extension|overhead cable extension, rope overhead extension, overhead rope extension, overhead cable triceps extension|Triceps|Cable|i|10-15
Dumbbell overhead triceps extension|overhead triceps extension, dumbbell overhead extension, seated overhead triceps extension|Triceps|Dumbbell|i|10-15
Skull crusher|skullcrusher, lying triceps extension, ez bar skull crusher, barbell skull crusher|Triceps|Barbell|i|8-12
Machine triceps extension|triceps extension machine, triceps machine|Triceps|Machine|i|10-15
Machine dip|seated dip machine, triceps dip machine|Triceps|Machine|c|8-12
Dumbbell kickback|triceps kickback, dumbbell triceps kickback|Triceps|Dumbbell|i|12-15
Bench dip||Triceps|Bodyweight|c|10-20
Diamond push-up|close grip push up|Triceps|Bodyweight|c|8-15
Barbell back squat|squat, back squat, barbell squat|Quads|Barbell|c|5-8|Squat
Front squat|barbell front squat|Quads|Barbell|c|5-8
Goblet squat|dumbbell goblet squat, kettlebell goblet squat|Quads|Dumbbell|c|8-15
Smith machine squat|smith squat|Quads|Machine|c|8-12
Hack squat|machine hack squat, hack squat machine|Quads|Machine|c|8-12
Pendulum squat|pendulum squat machine|Quads|Machine|c|8-12
Leg press|machine leg press, seated leg press, 45 degree leg press|Quads|Machine|c|8-15
Leg extension|machine leg extension, quad extension, seated leg extension|Quads|Machine|i|10-15
Bulgarian split squat|dumbbell bulgarian split squat, rear foot elevated split squat|Quads|Dumbbell|c|8-12
Dumbbell split squat|split squat|Quads|Dumbbell|c|8-12
Dumbbell lunge|lunge, forward lunge|Quads|Dumbbell|c|8-12
Walking lunge|dumbbell walking lunge|Quads|Dumbbell|c|10-16
Reverse lunge|dumbbell reverse lunge|Quads|Dumbbell|c|8-12
Step-up|dumbbell step up|Quads|Dumbbell|c|8-12
Bodyweight squat|air squat|Quads|Bodyweight|c|15-25
Romanian deadlift|barbell romanian deadlift|Hamstrings|Barbell|c|6-10
Dumbbell Romanian deadlift||Hamstrings|Dumbbell|c|8-12
Stiff-leg deadlift|stiff legged deadlift, barbell stiff leg deadlift, straight leg deadlift|Hamstrings|Barbell|c|6-10
Good morning|barbell good morning|Hamstrings|Barbell|c|8-12
Lying leg curl|machine lying leg curl, prone leg curl, lying hamstring curl|Hamstrings|Machine|i|8-12
Seated leg curl|machine seated leg curl, seated hamstring curl|Hamstrings|Machine|i|10-15
Nordic curl|nordic hamstring curl|Hamstrings|Bodyweight|i|4-10
Hip thrust|barbell hip thrust|Glutes|Barbell|c|8-12
Machine hip thrust|hip thrust machine, glute drive|Glutes|Machine|c|8-12
Barbell glute bridge||Glutes|Barbell|c|8-12
Glute bridge|bodyweight glute bridge|Glutes|Bodyweight|c|15-25
Single-leg glute bridge|one leg glute bridge|Glutes|Bodyweight|c|10-20
Cable glute kickback|glute kickback, cable kickback|Glutes|Cable|i|12-15
Cable pull-through|pull through|Glutes|Cable|c|10-15
Hip abduction|hip abduction machine, abductor machine, machine hip abduction|Glutes|Machine|i|12-20
Hip adduction|hip adduction machine, adductor machine, machine hip adduction|Glutes|Machine|i|12-20
Kettlebell swing||Glutes|Kettlebell|c|12-20
Standing calf raise|machine standing calf raise, machine calf raise, standing machine calf raise|Calves|Machine|i|10-15
Seated calf raise|machine seated calf raise|Calves|Machine|i|12-20
Leg press calf raise|calf press, leg press calf press|Calves|Machine|i|10-15
Dumbbell calf raise|standing dumbbell calf raise, single leg dumbbell calf raise|Calves|Dumbbell|i|12-20
Bodyweight calf raise||Calves|Bodyweight|i|15-25
Cable crunch|kneeling cable crunch, rope crunch|Abs|Cable|i|10-15
Machine crunch|ab crunch machine, ab machine|Abs|Machine|i|10-15
Crunch|bodyweight crunch, ab crunch|Abs|Bodyweight|i|15-25
Bicycle crunch||Abs|Bodyweight|i|15-30
Decline sit-up|decline crunch|Abs|Bodyweight|i|10-20
Sit-up||Abs|Bodyweight|i|15-25
Hanging leg raise|hanging straight leg raise|Abs|Bodyweight|i|8-15
Hanging knee raise|captains chair knee raise|Abs|Bodyweight|i|10-20
Lying leg raise|floor leg raise|Abs|Bodyweight|i|10-20
Ab wheel rollout|ab wheel, ab rollout|Abs|Bodyweight|i|8-15
Russian twist||Abs|Bodyweight|i|15-30
Cable woodchop|wood chop, cable wood chopper|Abs|Cable|i|10-15
Plank (seconds)|plank, front plank, plank hold|Abs|Bodyweight|i|30-60
Side plank (seconds)|side plank|Abs|Bodyweight|i|20-45
`;

const LOWER_MUSCLES = ['Quads', 'Hamstrings', 'Glutes', 'Calves'];

/* ---------------- COMPARING NAMES ---------------- */
const NAME_PHRASES = [
  [/\b(pull|push|chin|sit|step) ups?\b/g, '$1up'], [/\bpull downs?\b/g, 'pulldown'], [/\b(push|press) downs?\b/g, '$1down'],
  [/\bdead lifts?\b/g, 'deadlift'], [/\bpec decs?\b/g, 'pec deck'], [/\bohp\b/g, 'overhead press'], [/\brdls?\b/g, 'romanian deadlift'],
  [/\bbent over\b/g, 'bentover'], [/\b(1|one|single) (arm|leg)(?:g?ed)?\b/g, 'single$2'], [/\bskull crushers?\b/g, 'skullcrusher']
];
const NAME_WORDS = { db: 'dumbbell', dbs: 'dumbbell', dumbell: 'dumbbell', dumbells: 'dumbbell', dumbel: 'dumbbell', dumbels: 'dumbbell', bb: 'barbell', kb: 'kettlebell', bw: 'bodyweight', bicep: 'biceps', tricep: 'triceps', flye: 'fly', flyes: 'fly', flies: 'fly', flys: 'fly', calves: 'calf', delts: 'delt', abs: 'ab', pressdown: 'pushdown', legged: 'leg' };
const NAME_FILLER = new Set(['the', 'a', 'an', 'with', 'on', 'and', 'exercise']);
const EQUIPMENT_WORDS = new Set(['barbell', 'dumbbell', 'machine', 'cable', 'kettlebell', 'bodyweight', 'band', 'smith']);
// Words that make it a different exercise when only one name has them.
const VARIANT_WORDS = new Set(['incline', 'decline', 'flat', 'close', 'wide', 'neutral', 'reverse', 'front', 'back', 'side', 'rear', 'seated', 'standing', 'lying', 'hanging', 'kneeling', 'singlearm', 'singleleg', 'arm', 'leg', 'overhead', 'hammer', 'preacher', 'sumo', 'romanian', 'stiff', 'bulgarian', 'split', 'walking', 'goblet', 'hack', 'smith', 'rope', 'low', 'high', 'supported', 'bentover', 'straight', 'grip', 'press', 'row', 'curl', 'fly', 'raise', 'extension', 'squat', 'deadlift', 'lunge', 'pulldown', 'pushdown', 'pullup', 'pushup', 'chinup', 'dip', 'crunch', 'thrust', 'bridge', 'shrug', 'kickback']);

function nameTokens(name) {
  let s = ` ${String(name || '').toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  NAME_PHRASES.forEach(([from, to]) => { s = s.replace(from, to); });
  const words = s.trim().split(/\s+/).filter(w => w && !NAME_FILLER.has(w)).map(w => {
    if (NAME_WORDS[w]) return NAME_WORDS[w];
    if (w === 'biceps' || w === 'triceps') return w;
    return w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
  });
  return [...new Set(words)];
}
// "DB Bench Press", "dumbbell bench-press" and "Bench press, dumbbell" share a key.
const nameKeys = new Map();
function nameKey(name) {
  if (!nameKeys.has(name)) nameKeys.set(name, nameTokens(name).sort().join(' ') || String(name || '').trim().toLowerCase());
  return nameKeys.get(name);
}

function editDistance(a, b) {
  let before = null, row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // Two swapped letters are one slip, not two.
      if (before && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length];
}
function sameWord(a, b) {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  return shorter >= 4 && editDistance(a, b) <= (shorter >= 8 ? 2 : 1);
}
// 0 to 1: how much two lists of words overlap, forgiving small typos.
function wordOverlap(a, b) {
  if (!a.length || !b.length) return { score: 0, extra: [...a, ...b] };
  const left = [...b], extra = [];
  a.forEach(w => { const i = left.findIndex(x => sameWord(w, x)); if (i === -1) extra.push(w); else left.splice(i, 1); });
  return { score: (2 * (a.length - extra.length)) / (a.length + b.length), extra: [...extra, ...left] };
}
function sameKit(a, b) {
  if (!a || !b || a === b || a === 'Other' || b === 'Other') return true;
  const free = ['Free Weight', 'Barbell', 'Dumbbell', 'Kettlebell'], stack = ['Machine', 'Cable'];
  // People file pulldowns and pushdowns under either of these.
  if (stack.includes(a) && stack.includes(b)) return true;
  return (a === 'Free Weight' && free.includes(b)) || (b === 'Free Weight' && free.includes(a));
}

/* ---------------- THE LIST ---------------- */
const CATALOG = STANDARD_EXERCISES.trim().split('\n').map(line => {
  const [name, others, muscle, equipment, type, reps, standardLift] = line.split('|');
  const [repLow, repHigh] = reps.split('-').map(Number);
  return {
    id: 'std-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''),
    name, others: others ? others.split(', ') : [], muscle, equipment,
    type: type === 'c' ? 'compound' : 'isolation', lowerBody: LOWER_MUSCLES.includes(muscle),
    repLow, repHigh, standardLift: standardLift || null, standard: true
  };
});
const CATALOG_BY_ID = new Map(CATALOG.map(c => [c.id, c]));
const CATALOG_BY_KEY = new Map();
CATALOG.forEach(c => [c.name, ...c.others].forEach(n => { const k = nameKey(n); if (!CATALOG_BY_KEY.has(k)) CATALOG_BY_KEY.set(k, c); }));

const Exercises = {
  inCatalog(name, equipment) {
    const specific = equipment && !['Other', 'Free Weight'].includes(equipment) ? CATALOG_BY_KEY.get(nameKey(`${equipment} ${name}`)) : null;
    const hit = specific || CATALOG_BY_KEY.get(nameKey(name));
    return hit && sameKit(equipment, hit.equipment) ? hit : null;
  },

  // Answers "which exercise is this?" for one profile's library. Build it
  // once and reuse it when walking through many logs.
  index() { return untilSaved('exercises', Exercises.buildIndex); },
  buildIndex() {
    const library = Storage.getExerciseLibrary();
    const defs = new Map(library.map(d => [d.id, d]));
    const byKey = new Map();
    library.forEach(d => { const k = nameKey(d.name); byKey.set(k, [...(byKey.get(k) || []), d]); });
    const known = new Map();
    const follow = (def, seen = new Set()) => {
      if (known.has(def.id)) return known.get(def.id);
      if (seen.has(def.id)) return def.id;
      seen.add(def.id);
      const apart = def.notSame || [];
      let id = def.id;
      if (def.mergedInto && (CATALOG_BY_ID.has(def.mergedInto) || defs.has(def.mergedInto))) {
        id = CATALOG_BY_ID.has(def.mergedInto) ? def.mergedInto : follow(defs.get(def.mergedInto), seen);
      } else {
        const standard = Exercises.inCatalog(def.name, def.equipment);
        const twin = byKey.get(nameKey(def.name)).find(d => d.id !== def.id && library.indexOf(d) < library.indexOf(def) && sameKit(d.equipment, def.equipment));
        if (standard && !apart.includes(standard.id)) id = standard.id;
        else if (twin && !apart.includes(twin.id) && !(twin.notSame || []).includes(def.id)) id = follow(twin, seen);
      }
      known.set(def.id, id);
      return id;
    };
    const idOf = e => {
      if (CATALOG_BY_ID.has(e.exerciseDefId)) return e.exerciseDefId;
      if (defs.has(e.exerciseDefId)) return follow(defs.get(e.exerciseDefId));
      // No link, or a link from someone else's library: go by the name.
      const own = (byKey.get(nameKey(e.name)) || []).find(d => sameKit(d.equipment, e.equipment));
      if (own) return follow(own);
      return Exercises.inCatalog(e.name, e.equipment)?.id || `name:${nameKey(e.name)}`;
    };
    return { idOf, get: id => CATALOG_BY_ID.get(id) || defs.get(id) || null };
  },
  idOf(e) { return Exercises.index().idOf(e); },
  get(id) { return CATALOG_BY_ID.get(id) || Storage.getExerciseLibrary().find(d => d.id === id) || null; },

  // Finds the entry for a name, or null.
  find(name, equipment) {
    const ix = Exercises.index();
    return ix.get(ix.idOf({ name, equipment }));
  },

  // Everything that can be picked: the standard list plus this profile's
  // own exercises, without the ones that are really another entry.
  all() {
    const ix = Exercises.index();
    return [...CATALOG, ...Storage.getExerciseLibrary().filter(d => ix.idOf({ exerciseDefId: d.id }) === d.id)];
  },

  search(query, muscle, usedIds = new Set()) {
    const raw = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean), clean = nameTokens(query);
    const hits = Exercises.all().filter(x => (!muscle || x.muscle === muscle)).map(x => {
      const text = [x.name, ...(x.others || []), x.muscle, x.equipment];
      const words = [...text.join(' ').toLowerCase().split(/[^\p{L}\p{N}]+/u), ...text.flatMap(nameTokens)];
      const all = list => list.length > 0 && list.every(q => words.some(w => w.startsWith(q)));
      const match = !raw.length || all(raw) || all(clean);
      const inName = raw.length && raw.every(q => x.name.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => w.startsWith(q)));
      return match ? { x, rank: (usedIds.has(x.id) ? 0 : 2) + (inName ? 0 : 1) } : null;
    }).filter(Boolean).sort((a, b) => a.rank - b.rank).map(h => h.x);
    return hits.length || !raw.length ? hits : Exercises.similar(query).filter(x => !muscle || x.muscle === muscle);
  },

  // "Did you mean": the closest few entries to a typed name.
  similar(name, limit = 3) {
    const words = nameTokens(name);
    return Exercises.all()
      .map(x => ({ x, score: Math.max(...[x.name, ...(x.others || [])].map(n => wordOverlap(words, nameTokens(n)).score)) }))
      .filter(s => s.score >= 0.6).sort((a, b) => b.score - a.score).slice(0, limit).map(s => s.x);
  },

  // Exercises this profile typed in that look like another one it could
  // share history with. Only ever a question, never combined on its own.
  possibleDuplicates() {
    const ix = Exercises.index();
    const used = Exercises.usedIds(ix), pairs = [], seen = new Set();
    const pool = Exercises.all();
    pool.filter(x => !x.standard && used.has(x.id)).forEach(own => {
      const best = pool.filter(o => o.id !== own.id && o.muscle === own.muscle && sameKit(o.equipment, own.equipment)
          && !(own.notSame || []).includes(o.id) && !(o.notSame || []).includes(own.id))
        .map(o => ({ o, score: Math.max(...[o.name, ...(o.others || [])].map(n => {
          const strip = t => t.filter(w => !EQUIPMENT_WORDS.has(w) || w === 'smith');
          const r = wordOverlap(strip(nameTokens(own.name)), strip(nameTokens(n)));
          return r.extra.some(w => VARIANT_WORDS.has(w)) ? 0 : r.score;
        })) + (used.has(o.id) ? 0.01 : 0) }))
        .filter(s => s.score >= 0.75).sort((a, b) => b.score - a.score)[0]?.o;
      if (!best) return;
      const pair = [own.id, best.id].sort().join();
      if (!seen.has(pair)) { seen.add(pair); pairs.push({ own, other: best }); }
    });
    return pairs;
  },

  usedIds(ix = Exercises.index()) {
    const ids = new Set();
    Object.values(Storage.getPlan().days).flat().forEach(e => { if (e) ids.add(ix.idOf(e)); });
    Storage.getLogs().forEach(l => (l.exercises || []).forEach(e => ids.add(ix.idOf(e))));
    return ids;
  },

  // Points every plan slot at its entry and gives it that entry's name, so
  // the same exercise reads the same on every day. Sets, reps, muscle and
  // weights stay as they are, and so do all past logs.
  tidyPlan() {
    const plan = Storage.getPlan();
    let changed = false;
    Object.keys(plan.days).forEach(day => {
      plan.days[day] = (plan.days[day] || []).map(ex => {
        const ix = Exercises.index();
        const def = ix.get(ix.idOf(ex)) || Storage.addLibraryExercise(ex);
        const equipment = def.equipment && def.equipment !== 'Other' ? def.equipment : ex.equipment;
        if (ex.exerciseDefId === def.id && ex.name === def.name && ex.equipment === equipment) return ex;
        changed = true;
        return { ...ex, exerciseDefId: def.id, name: def.name, equipment };
      });
    });
    if (changed) Storage.savePlanLinks(plan);
    return changed;
  },

  combine(ownId, targetId) {
    const ix = Exercises.index();
    const slots = Object.values(Storage.getPlan().days).flat().filter(e => e && ix.idOf(e) === ownId).map(e => e.id);
    Storage.updateLibraryExercise(ownId, { mergedInto: targetId, mergedSlots: slots });
    Exercises.tidyPlan();
  },
  separate(ownId) {
    const def = Exercises.get(ownId);
    Storage.updateLibraryExercise(ownId, { mergedInto: null, mergedSlots: null, notSame: [...(def.notSame || []), def.mergedInto] });
    const plan = Storage.getPlan();
    Object.keys(plan.days).forEach(day => {
      plan.days[day] = (plan.days[day] || []).map(e => (def.mergedSlots || []).includes(e.id) && e.exerciseDefId === def.mergedInto
        ? { ...e, exerciseDefId: def.id, name: def.name, equipment: def.equipment } : e);
    });
    Storage.savePlanLinks(plan);
  },
  keepApart(ownId, otherId) {
    Storage.updateLibraryExercise(ownId, { notSame: [...(Exercises.get(ownId).notSame || []), otherId] });
  }
};
