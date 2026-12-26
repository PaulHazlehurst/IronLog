/* ============================================================
   ROUTINES — morning, mobility and yoga, and the pre-lift warmup
   ------------------------------------------------------------
   Gemini chooses the moves; this file decides everything that has
   to be right: the exact length, the instructions for every move it
   knows, and what a routine can honestly do for you. The ready-made
   ones need no key and work offline.

   Only the words typed in the box, the length and the style go to
   Gemini. Never cycle data, pain marks or anything from the profile.
   ============================================================ */

// name | areas | y(oga), m(obility) or b(oth) | 2 = done on each side | how
// Saved routines carry their own copy, so a row can be reworded safely.
const MOVE_LINES = `
March on the spot|whole|m|1|Lift your knees to a comfortable height and swing your arms. Breathe through your nose if you can.
Easy cardio|whole|m|1|Bike, rower, brisk walk or marching on the spot. You should be warm but still able to talk.
Standing side bend|back,shoulders|b|2|Reach one arm overhead and lean away from it. Keep both feet heavy.
Overhead reach|shoulders,back|b|1|Link your fingers, turn your palms up and grow tall. Breathe in as you reach, out as you relax.
Shoulder rolls|shoulders,neck|m|1|Slow, big circles backward. Lift, squeeze back, then let them drop.
Arm circles|shoulders,chest|m|1|Start small and make them bigger. Go forward for half the time, then backward.
Arm swings|chest,shoulders,upperback|m|1|Swing your arms wide open, then across your chest like a hug. Swap which arm is on top.
Wall slides|shoulders,upperback,posture|m|1|Back and forearms against a wall, elbows bent. Slide your arms up, then down, ribs staying low.
Wall angel hold|posture,shoulders|m|1|Stand against a wall with your arms in a goalpost shape. Gently press your arms and head back.
Scapular push-up|shoulders,chest,posture|m|1|Hold a push-up position, or kneel. Keep your elbows straight, let your chest sink, then push the floor away.
Incline push-up, easy|chest,shoulders,arms|m|1|Hands on a bench or wall. Slow, easy reps that warm up your chest and elbows.
Prone Y raise|posture,upperback,shoulders|m|1|Lie face down with your arms in a Y, thumbs up. Lift them slightly, hold a second, then lower.
Doorway chest stretch|chest,posture|m|2|Forearm on a door frame, elbow at shoulder height. Turn your chest away until you feel the front stretch.
Chin tuck|neck,posture,jaw|m|1|Slide your head straight back as if making a double chin. Hold 3 seconds, relax, repeat. Eyes stay level.
Neck side stretch|neck|b|2|Let one ear drop toward your shoulder. Keep the other shoulder down and don’t pull on your head.
Slow head turns|neck|m|1|Turn to look over one shoulder, then the other. Stay in the range that feels easy.
Thread the needle|upperback,shoulders|b|2|On hands and knees, slide one arm under your body and rest that shoulder down. Breathe into your upper back.
Open book|upperback,chest|m|2|Lie on your side with your knees bent. Open your top arm like a page and follow your hand with your eyes.
Quadruped rotation|upperback|m|2|On hands and knees, one hand behind your head. Turn that elbow down toward the floor, then up to the ceiling.
Standing upper back turn|upperback,back|m|1|Arms crossed on your chest, hips facing forward. Turn your ribs left and right, a little further each time.
Cat-cow|back,upperback|b|1|On hands and knees, round your back up, then let it sink. Move slowly with your breath.
Pelvic tilt|back,abs|m|1|Lie on your back with your knees bent. Gently press your lower back down, then let it go.
Knee-to-chest rock|back|b|2|Lie on your back and hug one knee toward your chest. Rock it gently.
Lying twist|back,glutes|b|2|Lie on your back, drop your bent knees to one side and look the other way. Let both shoulders stay down.
Bird dog|back,abs,posture|m|1|On hands and knees, reach one arm and the opposite leg long. Hold 3 seconds, then switch.
Dead bug|abs,back|m|1|Lie on your back, arms up, knees over hips. Lower the opposite arm and leg slowly. Lower back stays down.
Glute bridge, slow|glutes,back|m|1|Lie on your back with your feet flat. Lift your hips, squeeze for 2 seconds, then lower.
Hip circles|hips|m|1|Hands on your hips, make slow, big circles. Change direction halfway.
Standing knee circle|hips|m|2|Lift one knee and draw a big, slow circle with it. Hold a wall for balance.
Leg swings, front to back|hips,hamstrings|m|2|Hold something steady and swing one leg like a pendulum. Let it rise a little more each time.
Leg swings, side to side|hips,adductors|m|2|Face a wall and swing one leg across your body, then out. Stay tall.
Half-kneeling hip flexor stretch|hips,quads|m|2|One knee down, tuck your hips under and squeeze that glute. Shift forward a little until the front of the hip stretches.
90/90 hip switch|hips|m|1|Sit with both knees bent to one side, then roll them slowly to the other. Lean on your hands if you need to.
90/90 hip hold|hips,glutes|m|2|Sit with your front and back legs both bent at right angles. Lean your chest over the front shin, back long.
Figure four stretch|glutes,hips|b|2|Lie on your back, ankle over the other knee. Pull that thigh toward you until your glute stretches.
Butterfly|adductors,hips|b|1|Sit tall with the soles of your feet together. Let your knees sink, and don’t push them down.
Frog rock|adductors,hips|m|1|On hands and knees with your knees wide, rock your hips slowly back and forward.
Side lunge shift|adductors,hips|m|1|Take a wide stance and shift your weight from one bent leg to the other. Keep both heels down.
Deep squat hold|hips,ankles|m|1|Sit as low as is comfortable, heels down or on a book. Hold a door frame if you need balance.
Bodyweight squat, slow|quads,glutes,hips|m|1|Feet shoulder width. Go a little deeper with each rep and push through your whole foot.
World’s greatest stretch|hips,upperback,hamstrings|m|2|Step into a long lunge with both hands down. Turn and reach the hand by your front foot to the ceiling, then repeat.
Hip hinge|hamstrings,glutes,back|m|1|Hands on your hips and knees soft. Push your hips back with a flat back, then stand tall.
Couch stretch|quads,hips|m|2|Back knee on the floor by a wall or sofa, shin up against it. Stay tall and squeeze that glute.
Standing quad stretch|quads|b|2|Hold one ankle behind you with your knees close together. Hold a wall and stay tall.
Lying hamstring stretch|hamstrings|b|2|Lie on your back, one leg up, hands or a towel behind the thigh. Straighten the knee until it pulls gently.
Calf stretch at the wall|calves,ankles|m|2|Hands on a wall, one leg back with the heel down and knee straight. Lean in.
Knee-over-toe ankle rock|ankles,calves|m|2|One foot a hand’s width from a wall. Push your knee to the wall and back, with your heel down.
Calf raise, slow|calves,ankles|m|1|Rise as high as you can, pause, and lower slowly. Hold a wall for balance.
Ankle circles|ankles|m|2|Lift one foot and draw slow, big circles. Change direction halfway.
Toe spread and curl|feet,ankles|m|1|Spread your toes wide for 3 seconds, then curl them for 3. Keep switching.
Wrist circles|wrists|m|1|Slow circles with loose fists. Change direction halfway.
Wrist rock|wrists|m|1|On hands and knees, rock your weight gently over your hands. Then turn your fingers toward you and repeat, lightly.
Mountain pose|whole,posture|y|1|Stand tall with your feet under your hips and arms relaxed. Breathe slowly and grow through the top of your head.
Child’s pose|back,hips,shoulders|y|1|Knees wide, sit back toward your heels and reach your arms long. Breathe into your back.
Downward dog|hamstrings,calves,shoulders|y|1|Hands and feet down, hips high. Bend your knees as much as you need to keep your back long.
Low lunge|hips,quads|y|2|One foot forward, back knee down. Sink your hips and lift your chest.
Crescent lunge|hips,quads,shoulders|y|2|Long lunge with your back heel lifted and arms up. Keep your front knee over your foot.
Warrior two|hips,adductors,shoulders|y|2|Wide stance, front knee bent, arms long. Look over your front hand.
Triangle pose|hamstrings,adductors,back|y|2|Legs wide and straight. Reach over your front leg, rest your hand on your shin and open your chest.
Pigeon pose|glutes,hips|y|2|Front shin across your mat, back leg long. Lower your chest as far as is comfortable. Skip it if your knee complains.
Cobra|back,chest,abs|y|1|Lie face down with your hands under your shoulders. Lift your chest with your back, only lightly pushing.
Sphinx|back,abs|y|1|Lie face down on your forearms, elbows under your shoulders. Let your belly relax and breathe.
Seated forward fold|hamstrings,back|y|1|Sit with your legs long and knees soft. Fold from your hips and let your head hang.
Happy baby|hips,adductors|y|1|Lie on your back and hold your feet or shins, knees wide. Rock gently side to side.
Legs up the wall|hamstrings,whole|y|1|Lie on your back with your legs resting up a wall. Let your breath slow down.
Rest pose|whole|y|1|Lie on your back with your eyes closed. Let the floor hold you and breathe out slowly.
Belly breathing|whole|b|1|One hand on your belly. Breathe in through your nose so your hand rises, then out for longer than you breathed in.
Resisted jaw opening|jaw|m|1|Fist under your chin. Open your mouth slowly against light pressure, hold 3 seconds, then close.
Resisted jaw side press|jaw|m|2|Two fingers on the side of your jaw. Push your jaw into them without letting it move, 5 seconds on, 5 off.
Tongue-up jaw opening|jaw|m|1|Tongue on the roof of your mouth, behind your teeth. Open and close slowly and straight, without clicking.
Jaw release|jaw|m|1|Teeth apart, lips closed. Rub slow circles into the muscle in front of your ears.
Neck press, front and back|neck,jaw|m|1|Palm on your forehead, press lightly for 5 seconds without moving. Then the back of your head. Keep swapping.
`;

const moveKey = name => String(name || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const MOVES = new Map(MOVE_LINES.trim().split('\n').map(line => {
  const [name, areas, style, sides, how] = line.split('|');
  return [moveKey(name), { name, areas: areas.split(','), style, sides: sides === '2', how }];
}));

// id | when | title | topic | moves in order. A star marks the ones that
// stay in when there isn't time for all of them.
const READY_ROUTINES = `
wake|morning|Wake up|wake|*March on the spot, Shoulder rolls, *Overhead reach, *Standing side bend, Hip circles, *Cat-cow, Glute bridge, slow, *Half-kneeling hip flexor stretch, Bodyweight squat, slow, Belly breathing
stiff-back|morning|Stiff back|back|*March on the spot, *Pelvic tilt, *Cat-cow, Glute bridge, slow, *Bird dog, Thread the needle, *Half-kneeling hip flexor stretch, Sphinx, Standing upper back turn
stand-tall|morning|Stand taller|posture|Shoulder rolls, *Chin tuck, *Wall slides, *Doorway chest stretch, Quadruped rotation, *Prone Y raise, Bird dog, Wall angel hold
sun|morning|Morning yoga|flex|*Mountain pose, Overhead reach, *Cat-cow, *Downward dog, *Low lunge, Cobra, *Warrior two, Triangle pose, Child’s pose, Belly breathing
hips|mobility|Looser hips|flex|Hip circles, *90/90 hip switch, *Half-kneeling hip flexor stretch, *90/90 hip hold, Frog rock, *Figure four stretch, Butterfly, Deep squat hold
hamstrings|mobility|Hamstrings and lower back|flex|*Cat-cow, Hip hinge, Leg swings, front to back, *Lying hamstring stretch, Downward dog, *Figure four stretch, *Lying twist, Child’s pose
shoulders|mobility|Shoulders and upper back|flex|Arm circles, *Thread the needle, *Open book, *Doorway chest stretch, Wall slides, Quadruped rotation, *Child’s pose, Neck side stretch
squat|mobility|Deeper squat|flex|*Knee-over-toe ankle rock, Calf stretch at the wall, *90/90 hip switch, Side lunge shift, *Half-kneeling hip flexor stretch, *Deep squat hold, Bodyweight squat, slow
posture|mobility|Better posture|posture|*Chin tuck, Quadruped rotation, *Doorway chest stretch, *Wall slides, *Prone Y raise, Bird dog, Open book, Wall angel hold
jaw|mobility|Jaw and neck|jaw|*Jaw release, *Tongue-up jaw opening, *Resisted jaw opening, *Resisted jaw side press, Chin tuck, Neck press, front and back, Neck side stretch, Slow head turns
yoga|mobility|Full body yoga|flex|*Child’s pose, *Cat-cow, *Downward dog, *Low lunge, Crescent lunge, *Warrior two, Triangle pose, Cobra, *Pigeon pose, Lying twist, Rest pose
wind-down|mobility|Wind down yoga|calm|*Child’s pose, Thread the needle, *Seated forward fold, Butterfly, *Figure four stretch, Happy baby, *Lying twist, *Legs up the wall, Rest pose
`;

// What the research supports, checked December 2026. These replace whatever
// Gemini would say about the same subject.
const ROUTINE_TOPICS = {
  jaw: {
    test: /\bjaw|\bchew|masseter|mewing|double chin/i,
    note: 'This can make your jaw muscles stronger: ten minutes of gum a day raised bite force by about 23% in four weeks, in a study of 19 people. There’s no good evidence that it changes the shape of your face. Keep it gentle, and stop if your jaw clicks, locks or aches.',
    sources: [['Shirai 2018', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5893462/'], ['Jaw exerciser case report', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11681191/']]
  },
  posture: {
    test: /postur|slouch|hunch|rounded shoulder|forward head|text neck|tech neck|stand(ing)? (up )?(taller|straight)/i,
    note: 'Weeks of regular exercise did reduce forward head and rounded shoulders in studies, though results varied a lot. Most of those people did 30 minutes or more, two or three times a week. So keep at it, and count your rows as part of it.',
    sources: [['Sepehri 2024', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10832142']]
  },
  back: {
    test: /\bback\b|spine|lumbar/i,
    note: 'Gentle movement should ease ordinary stiffness. In one trial of 85 people with long-term back pain, bending forward less in the early morning reduced their pain, so save toe touches for later in the day.',
    sources: [['Snook 1998', 'https://pubmed.ncbi.nlm.nih.gov/9854759/']]
  },
  flex: {
    test: /hip|hamstring|split|flexib|stretch|loose|tight|shoulder|ankle|calf|calves|squat|groin|quad|touch my toes|yoga/i,
    note: 'Stretching does make you more flexible. The gains level off at about 10 minutes a week for each muscle, so short and regular is enough.',
    sources: [['Ingram 2024, 189 studies', 'https://link.springer.com/article/10.1007/s40279-024-02143-9']]
  },
  wake: { note: 'An easy way to loosen up and get moving. Don’t expect more from it than that. It has no deep forward bends, which are best left until later in the day.', sources: [] },
  calm: { test: /sleep|relax|calm|stress|wind down|unwind/i, note: 'Slow stretches and long breaths to end the day. Go easier than you would in a workout.', sources: [] }
};
const READY_FOR_TEXT = [
  [ROUTINE_TOPICS.jaw.test, 'jaw', 'jaw'], [ROUTINE_TOPICS.posture.test, 'stand-tall', 'posture'],
  [/squat|ankle|calf|calves/i, 'squat', 'squat'], [/hamstring|toes/i, 'hamstrings', 'hamstrings'],
  [/shoulder|upper back|neck/i, 'shoulders', 'shoulders'], [/hip|groin|split|glute/i, 'hips', 'hips'],
  [ROUTINE_TOPICS.back.test, 'stiff-back', 'hamstrings'], [ROUTINE_TOPICS.calm.test, 'wind-down', 'wind-down'],
  [/yoga|flexib|stretch/i, 'sun', 'yoga'], [/energy|wake|morning/i, 'wake', 'wake']
];
const SEE_SOMEONE = /pain|hurt|\bache|aching|injur|numb|tingl|sciatic|hernia|slipped|surgery|pregnan|tmj|tmd|arthritis|dizz/i;

const Routines = {
  GAP: 5,            // seconds to get into the next move or change sides
  MIN: 30, MAX: 60,  // seconds on one move, per side
  SHORTEST: 3, LONGEST: 60,

  /* ---------------- LENGTH ---------------- */
  cost(s, secs = s.secs) { return (secs + Routines.GAP) * (s.sides ? 2 : 1); },
  length(steps) { return steps.reduce((a, s) => a + Routines.cost(s), 0); },
  minutes(r) { return Math.max(1, Math.round(Routines.length(r.steps) / 60)); },

  // Makes a list of moves last the time that was asked for: leaves out the
  // least important ones, goes round again if there are too few, then shares
  // out what's left in steps of 5 seconds.
  fit(moves, minutes) {
    const { MIN, MAX, cost } = Routines, target = minutes * 60;
    const total = (list, secs) => list.reduce((a, s) => a + cost(s, secs), 0);
    let list = moves.map(m => ({ ...m }));
    while (list.length > 1 && total(list, MIN) > target) {
      const spare = list.map((s, i) => i).filter(i => !list[i].key);
      list.splice(spare.length ? spare[spare.length - 1] : list.length - 1, 1);
    }
    const once = [...list];
    while (total(list, MAX) < target) {
      const room = target - total(list, MIN), round = [];
      once.forEach(s => { if (total([...round, s], MIN) <= room) round.push({ ...s }); });
      if (!round.length) break;
      list = [...list, ...round];
    }
    list.forEach(s => { s.secs = MIN; });
    let left = target - total(list, MIN), grew = true;
    while (grew) {
      grew = false;
      list.forEach(s => {
        const extra = s.sides ? 10 : 5;
        if (s.secs < MAX && extra <= left) { s.secs += 5; left -= extra; grew = true; }
      });
    }
    return list.map(({ name, how, sides, secs }) => ({ name, how, sides: !!sides, secs }));
  },

  /* ---------------- READY-MADE ---------------- */
  ready: READY_ROUTINES.trim().split('\n').map(line => {
    const [id, kind, title, topic, names] = line.split('|');
    // Some names have a comma in them, so match the longest one that fits.
    const parts = names.split(', '), moves = [];
    for (let i = 0; i < parts.length; i++) {
      const key = parts[i].startsWith('*'), one = parts[i].replace('*', ''), two = `${one}, ${parts[i + 1]}`;
      const both = MOVES.get(moveKey(two)), move = both || MOVES.get(moveKey(one));
      if (both) i++;
      if (move) moves.push({ ...move, key }); else console.error('Unknown move', one);
    }
    return { id, kind, title, topic, moves };
  }),

  build(id, minutes) {
    const r = Routines.ready.find(x => x.id === id);
    return { id: r.id, kind: r.kind, title: r.title, topic: r.topic, by: 'app', steps: Routines.fit(r.moves, minutes) };
  },

  /* ---------------- GEMINI ---------------- */
  topicOf(text) { return Object.keys(ROUTINE_TOPICS).find(k => ROUTINE_TOPICS[k].test?.test(text)) || null; },
  readyFor(text, kind) {
    const hit = READY_FOR_TEXT.find(([test]) => test.test(text));
    return hit ? hit[kind === 'morning' ? 1 : 2] : null;
  },

  prompt({ goal, minutes, kind, yoga }) {
    const about = Math.max(3, Math.round(minutes * 60 / 70));
    const known = [...MOVES.values()].filter(m => yoga || m.style !== 'y' || /yoga/i.test(goal)).map(m => m.name);
    return `You plan short ${kind === 'morning' ? 'morning' : yoga ? 'yoga' : 'mobility'} routines for a healthy adult to do at home with no equipment.

What they want help with, in their own words: ${JSON.stringify(goal)}
Length: ${minutes} minutes, so about ${Math.min(about, 24)} moves.
${kind === 'morning' ? 'They have just got out of bed: start with easy movement, and leave out deep forward bends and long holds at the start.' : ''}
${yoga ? 'Make it a yoga flow, where each pose leads naturally into the next.' : ''}

Rules:
- Every move must help with what they asked for, or prepare for one that does.
- Use these move names exactly wherever one fits: ${known.join('; ')}.
- Only if none of those fits, add a move of your own that is safe without supervision, with instructions.
- No neck bridges, no forcing or bouncing into a stretch, no breath holding, no jaw devices.
- Order the moves so they flow, with few changes between standing and the floor.
- "note" says honestly what this can and can't do for their goal, based on research, and says so when the evidence is weak. Never promise to fix, cure or treat anything, or to change the shape of their face or bones.
- If the request isn't something movement can help with, or a routine could be unsafe, return an empty "moves" list and say why in "note".

Respond with ONLY valid JSON, no markdown fences:
{"title":"2 to 4 plain words","note":"at most 2 short sentences","moves":[{"name":"Move name","each_side":false,"essential":true,"how":"at most 2 short sentences"}]}`;
  },

  // Never trusted as it comes back: known moves get this app's own
  // instructions, and the length is always worked out here.
  read(text, { goal, minutes, kind }) {
    const raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
    const note = clean(raw.note, 320);
    const moves = (Array.isArray(raw.moves) ? raw.moves : []).slice(0, 40).map(m => {
      const known = MOVES.get(moveKey(m?.name));
      const move = known || { name: clean(m?.name, 50), how: clean(m?.how, 220), sides: m?.each_side === true };
      return { ...move, key: m?.essential === true };
    }).filter(m => m.name && m.how);
    if (!moves.length && note) return { ok: false, message: note, declined: true };
    if (moves.length < 2) throw new Error('Too few usable moves');
    const topic = Routines.topicOf(goal);
    return { ok: true, routine: {
      id: uid(), kind, title: clean(raw.title, 40) || 'My routine', topic, by: 'gemini',
      ...(topic ? {} : { note }), ...(SEE_SOMEONE.test(goal) ? { care: true } : {}),
      steps: Routines.fit(moves, minutes)
    } };
  },

  async ask(request) {
    const useReady = why => {
      const id = Routines.readyFor(request.goal, request.kind);
      if (!id) return { ok: false, message: why };
      const routine = Routines.build(id, request.minutes);
      if (SEE_SOMEONE.test(request.goal)) routine.care = true;
      return { ok: true, routine, message: `${why} This ready-made one is the closest.` };
    };
    if (!AI.isConfigured()) return useReady('Routines made for you need a Gemini key, in Settings.');
    try {
      return Routines.read(await AI.callGemini(Routines.prompt(request)), request);
    } catch (e) {
      console.error(e);
      return useReady('Gemini didn’t answer properly. Try again in a moment.');
    }
  },

  /* ---------------- SAVED ---------------- */
  save(r) {
    const saved = { ...r, id: uid(), savedOn: new Date().toISOString() };
    Storage.updateRoutines(d => { d.saved = [saved, ...d.saved.filter(s => JSON.stringify(s.steps) !== JSON.stringify(r.steps))].slice(0, 30); });
    return saved;
  },
  isSaved(r) { return Storage.getRoutines().saved.some(s => s.id === r.id); },
  remove(id) { Storage.updateRoutines(d => { d.saved = d.saved.filter(s => s.id !== id); }); },
  finished(r) {
    Storage.updateRoutines(d => { d.done = [...d.done, { id: uid(), date: isoDate(), title: r.title, minutes: Routines.minutes(r) }].slice(-100); });
  },

  /* ---------------- WARMUP ---------------- */
  // Standing moves first, because gym floors are busy.
  WARMUP: {
    Chest: ['Arm swings', 'Incline push-up, easy', 'Scapular push-up'],
    Shoulders: ['Arm circles', 'Wall slides', 'Scapular push-up'],
    Back: ['Standing upper back turn', 'Arm swings', 'Cat-cow'],
    Biceps: ['Arm circles', 'Wrist circles'],
    Triceps: ['Arm circles', 'Incline push-up, easy'],
    Quads: ['Bodyweight squat, slow', 'Leg swings, front to back', 'Knee-over-toe ankle rock'],
    Hamstrings: ['Hip hinge', 'Leg swings, front to back', 'World’s greatest stretch'],
    Glutes: ['Bodyweight squat, slow', 'Leg swings, side to side', 'Glute bridge, slow'],
    Calves: ['Calf raise, slow', 'Knee-over-toe ankle rock'],
    Abs: ['Standing upper back turn', 'Dead bug']
  },

  // One minute to get warm, then up to four moves for today's muscles. The
  // muscles you train most get the first pick.
  warmup(items) {
    const sets = {};
    items.forEach(i => { sets[i.ex.muscle] = (sets[i.ex.muscle] || 0) + (Number(i.ex.sets) || 1); });
    const muscles = Object.keys(sets).filter(m => Routines.WARMUP[m]).sort((a, b) => sets[b] - sets[a]);
    const names = [];
    for (let round = 0; round < 3; round++) muscles.forEach(m => {
      const next = Routines.WARMUP[m][round];
      if (next && !names.includes(next) && names.length < 4) names.push(next);
    });
    const step = (name, secs) => { const { how, sides } = MOVES.get(moveKey(name)); return { name, how, sides, secs }; };
    return { title: 'Warmup', muscles, steps: [step('Easy cardio', 60), ...names.map(n => step(n, MOVES.get(moveKey(n)).sides ? 20 : 30))] };
  },

  // The lighter sets the logger already lists for the first lift still to do.
  firstRamp(items) {
    const item = items.find(i => i.ex.type === 'compound' && (i.done || 0) === 0 && Progression.warmupRamp(i.ex, i.rx.weight).length);
    return item ? { ex: item.ex, sets: Progression.warmupRamp(item.ex, item.rx.weight) } : null;
  }
};

/* ---------------- THE PAGE ---------------- */
let routinesView = { kind: null, minutes: 10, yoga: false, goal: '', busy: false, message: '' };

// A short line for the row on Today.
function routinesRowText() {
  const { saved, done } = Storage.getRoutines();
  const today = done.filter(d => d.date === isoDate()).pop();
  if (today) return `${today.title}, done today`;
  return saved.length ? `${Routines.minutes(saved[0])} min ${saved[0].title}, saved` : '';
}

const ROUTINE_IDEAS = {
  morning: ['More energy', 'Stiff back', 'Better posture'],
  mobility: ['Looser hips', 'Better posture', 'Stronger jaw', 'Deeper squat']
};

function routineRowHTML(r, attr) {
  return `<button class="ex-item" ${attr}><span class="ex-item-main"><strong>${escapeHtml(r.title)}</strong><span>${countOf(new Set(r.steps.map(s => s.name)).size, 'move')}</span></span><span class="ex-item-target"><strong>${Routines.minutes(r)} min</strong></span></button>`;
}

function renderRoutinesPage(panel) {
  const v = routinesView;
  v.kind = v.kind || (new Date().getHours() < 11 ? 'morning' : 'mobility');
  const saved = Storage.getRoutines().saved.filter(r => r.kind === v.kind);
  const ready = Routines.ready.filter(r => r.kind === v.kind).map(r => Routines.build(r.id, v.minutes));
  const { SHORTEST, LONGEST } = Routines;

  panel.innerHTML = `
    <div class="segmented routine-kind">${[['morning', 'Morning'], ['mobility', 'Mobility and yoga']].map(([k, label]) => `<button data-kind="${k}" class="${k === v.kind ? 'active' : ''}" aria-pressed="${k === v.kind}">${label}</button>`).join('')}</div>
    ${saved.length ? `<div class="ex-list routine-saved" aria-label="Saved routines">${saved.map(r => routineRowHTML(r, `data-saved="${escapeHtml(r.id)}"`)).join('')}</div>` : ''}
    <section class="hero routine-ask">
      <h2>What do you want help with?</h2>
      <input id="routineGoal" maxlength="200" aria-label="What do you want help with?" placeholder="Type anything, like looser hips" enterkeyhint="done">
      <div class="builder-chip-group">${ROUTINE_IDEAS[v.kind].map(t => `<button class="builder-chip" data-idea="${t}">${t}</button>`).join('')}</div>
      <div class="routine-length">
        <label for="routineMinutes">Minutes</label>
        <div class="stepper">
          <button type="button" data-min="-5" aria-label="5 minutes less">${icon('minus')}</button>
          <input id="routineMinutes" type="number" inputmode="numeric" min="${SHORTEST}" max="${LONGEST}" value="${v.minutes}">
          <button type="button" data-min="5" aria-label="5 minutes more">${icon('plus')}</button>
        </div>
      </div>
      ${v.kind === 'mobility' ? `<label class="routine-yoga"><input type="checkbox" id="routineYoga" ${v.yoga ? 'checked' : ''}> Make it yoga</label>` : ''}
      <button class="btn btn-primary btn-big" id="routineAskBtn" ${v.busy ? 'disabled' : ''}>${v.busy ? 'Building it…' : 'Build my routine'}</button>
      <p class="routine-message" role="status">${escapeHtml(v.message)}</p>
    </section>
    <div class="section-head"><h3>Ready-made</h3></div>
    <div class="ex-list">${ready.map(r => routineRowHTML(r, `data-ready="${r.id}"`)).join('')}</div>`;

  const redraw = () => renderRoutinesPage(panel);
  const goal = $('#routineGoal', panel), minutes = $('#routineMinutes', panel);
  goal.value = v.goal;
  goal.oninput = () => { v.goal = goal.value; };
  $all('[data-kind]', panel).forEach(b => b.onclick = () => { v.kind = b.dataset.kind; v.message = ''; redraw(); });
  $all('[data-idea]', panel).forEach(b => b.onclick = () => { v.goal = goal.value = b.dataset.idea; });
  const setMinutes = n => { v.minutes = Math.min(LONGEST, Math.max(SHORTEST, Math.round(n) || 10)); redraw(); };
  minutes.onchange = () => setMinutes(Number(minutes.value));
  // From 3 the next step up is 5, not 8.
  $all('[data-min]', panel).forEach(b => b.onclick = () => {
    const by = Number(b.dataset.min);
    setMinutes(by > 0 ? Math.floor(v.minutes / 5) * 5 + 5 : Math.ceil(v.minutes / 5) * 5 - 5 || SHORTEST);
  });
  const yoga = $('#routineYoga', panel);
  if (yoga) yoga.onchange = () => { v.yoga = yoga.checked; };
  $all('[data-ready]', panel).forEach(b => b.onclick = () => openRoutine(Routines.build(b.dataset.ready, v.minutes), redraw));
  $all('[data-saved]', panel).forEach((b, i) => b.onclick = () => openRoutine(saved[i], redraw));

  $('#routineAskBtn', panel).onclick = async () => {
    if (!v.goal.trim()) { toast('Say what you want help with first.'); goal.focus(); return; }
    v.busy = true; v.message = ''; redraw();
    const person = Profiles.activeName();
    const res = await Routines.ask({ goal: v.goal.trim(), minutes: v.minutes, kind: v.kind, yoga: v.kind === 'mobility' && v.yoga });
    v.busy = false;
    if (Profiles.activeName() !== person) return;
    v.message = res.message || '';
    redraw();
    // Don't open it over whatever they went to do in the meantime.
    if (!res.ok || !panel.classList.contains('active') || $('.sheet-overlay') || $('.logger')) return;
    openRoutine(res.routine, redraw);
  };
}

/* ---------------- ONE ROUTINE ---------------- */
function routineStepsHTML(steps) {
  let round = 1;
  return `<ol class="routine-steps">${steps.map((s, i) => `${i && s.name === steps[0].name ? `<li class="routine-round">Round ${++round}</li>` : ''}<li><div><strong>${escapeHtml(s.name)}</strong><span>${s.secs} sec${s.sides ? ' each side' : ''}</span></div><p>${escapeHtml(s.how)}</p></li>`).join('')}</ol>`;
}

function openRoutine(routine, onChange) {
  openSheetModal(escapeHtml(routine.title), (body, close) => {
    let r = routine;
    const draw = () => {
      const topic = ROUTINE_TOPICS[r.topic], kept = Routines.isSaved(r), note = topic?.note || r.note;
      body.innerHTML = `
        <p class="sheet-lead">${Routines.minutes(r)} minutes, no equipment${r.by === 'gemini' ? '. Moves chosen by Gemini' : ''}.</p>
        <div class="sheet-actions routine-actions">
          <button class="btn btn-primary btn-big" id="routineStart">Start</button>
          <button class="btn" id="routineKeep">${kept ? 'Remove from saved' : 'Save'}</button>
        </div>
        ${r.care ? '<p class="routine-care"><strong>This isn’t treatment.</strong> See a doctor or physio about pain that is sharp, spreading, getting worse or not settling, or any numbness.</p>' : ''}
        ${note ? `<div class="routine-note"><strong>What to expect</strong><p>${escapeHtml(note)}</p>${topic?.sources.length ? `<p class="helper-text">${topic.sources.map(([t, url]) => `<a href="${url}" target="_blank" rel="noopener">${t}</a>`).join(', ')}</p>` : ''}</div>` : ''}
        ${routineStepsHTML(r.steps)}
        <p class="helper-text">Stretches should feel like a mild pull, never pain.</p>`;
      $('#routineStart', body).onclick = () => { close(); RoutinePlayer.start(r, { onDone: () => { Routines.finished(r); onChange?.(); } }); };
      $('#routineKeep', body).onclick = () => {
        if (kept) { Routines.remove(r.id); toast('Removed.'); } else { r = Routines.save(r); toast('Saved.'); }
        draw();
        onChange?.();
      };
    };
    draw();
  });
}

/* ---------------- WARMUP ---------------- */
// items: today's exercises, as in todayContext().items.
function openWarmup(items) {
  const w = Routines.warmup(items), ramp = Routines.firstRamp(items);
  const rampText = ramp ? `${ramp.sets.map(s => `${s.weight} ${ramp.ex.unit} × ${s.reps}`).join(', ')}` : '';
  const lift = () => {
    const ctx = todayContext();
    if (ctx.items.length) enterWorkoutMode(ctx, Supersets.turn(ctx.items, Math.max(0, ctx.items.findIndex(i => i.done < i.rows.length))));
  };
  openSheetModal('Warm up', (body, close) => {
    body.innerHTML = `
      <p class="sheet-lead">About ${countOf(Routines.minutes(w), 'minute')}${w.muscles.length ? ` for ${sentenceList(w.muscles.slice(0, 3)).toLowerCase()}` : ''}.</p>
      <div class="sheet-actions routine-actions"><button class="btn btn-primary btn-big" id="warmupStart">Start warmup</button></div>
      ${routineStepsHTML(w.steps)}
      ${ramp ? `<div class="routine-note"><strong>Then your lighter sets</strong><p>${escapeHtml(ramp.ex.name)}: ${escapeHtml(rampText)}. These matter most, so do them even if you skip the rest.</p></div>` : ''}`;
    $('#warmupStart', body).onclick = () => {
      close();
      RoutinePlayer.start(w, { doneText: ramp ? `Now your lighter sets. ${ramp.ex.name}: ${rampText}.` : 'You’re ready to lift.', next: ['Start workout', lift] });
    };
  });
}

/* ---------------- PLAYER ---------------- */
// One move per screen with a countdown. It pauses itself when the phone
// locks or you leave the app, so you never come back halfway through.
const RoutinePlayer = {
  run: null,

  start(routine, { onDone, doneText, next } = {}) {
    RoutinePlayer.close();
    const parts = routine.steps.flatMap(s => (s.sides ? ['Left side', 'Right side'] : ['']).map(side => ({ ...s, side })));
    const el = document.createElement('div');
    el.className = 'logger player';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', routine.title);
    document.body.appendChild(el);
    document.body.classList.add('logger-open');
    let audio = null;
    // Made here because iPhones only allow sound that starts from a tap.
    if (Storage.getSettings().restTimerSound) try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no sound */ }
    RoutinePlayer.run = { routine, parts, el, audio, onDone, doneText, next, idx: 0, paused: false, timer: setInterval(RoutinePlayer.tick, 200) };
    document.addEventListener('visibilitychange', RoutinePlayer.onHide);
    requestWakeLock();
    RoutinePlayer.go(0);
  },

  close() {
    const run = RoutinePlayer.run;
    if (!run) return;
    clearInterval(run.timer);
    run.audio?.close().catch(() => {});
    document.removeEventListener('visibilitychange', RoutinePlayer.onHide);
    releaseWakeLock();
    run.el.remove();
    document.body.classList.remove('logger-open');
    RoutinePlayer.run = null;
  },

  onHide() { if (document.hidden && RoutinePlayer.run && !RoutinePlayer.run.paused) RoutinePlayer.pause(); },

  tone(freq, secs = 0.18) {
    const ctx = RoutinePlayer.run?.audio;
    if (!ctx) return;
    try {
      ctx.resume();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.14, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + secs);
      o.start(); o.stop(ctx.currentTime + secs);
    } catch (e) { /* no sound */ }
  },

  phase(name, secs) { Object.assign(RoutinePlayer.run, { phase: name, total: secs, left: secs, at: Date.now() }); },

  go(idx) {
    const run = RoutinePlayer.run;
    if (idx >= run.parts.length) { RoutinePlayer.finish(); return; }
    run.idx = Math.max(0, idx);
    RoutinePlayer.phase('ready', Routines.GAP);
    RoutinePlayer.draw();
  },

  tick() {
    const run = RoutinePlayer.run;
    if (!run || run.paused || run.phase === 'done') return;
    const now = Date.now();
    run.left -= (now - run.at) / 1000;
    run.at = now;
    if (run.left <= 0) {
      if (run.phase === 'ready') {
        RoutinePlayer.phase('move', run.parts[run.idx].secs);
        RoutinePlayer.tone(880);
        if (navigator.vibrate) navigator.vibrate(40);
      } else {
        RoutinePlayer.tone(590);
        if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
        RoutinePlayer.go(run.idx + 1);
        return;
      }
    }
    RoutinePlayer.clock();
  },

  pause() {
    const run = RoutinePlayer.run;
    if (run.phase === 'done') return;
    run.paused = !run.paused;
    run.at = Date.now();
    if (run.paused) releaseWakeLock(); else requestWakeLock();
    RoutinePlayer.clock();
  },

  clock() {
    const run = RoutinePlayer.run, { el } = run;
    const ready = run.phase === 'ready', left = Math.max(0, Math.ceil(run.left));
    $('.player-clock', el).textContent = ready ? left : formatClock(left);
    $('.player-state', el).textContent = run.paused ? 'Paused' : ready ? 'Get ready' : 'Go';
    $('.player-bar i', el).style.transform = `scaleX(${ready ? 0 : Math.min(1, 1 - run.left / run.total)})`;
    $('#playerPause', el).textContent = run.paused ? 'Carry on' : 'Pause';
  },

  draw() {
    const run = RoutinePlayer.run, { el, parts, idx } = run, p = parts[idx], after = parts[idx + 1];
    const rest = parts.slice(idx).reduce((a, x) => a + x.secs + Routines.GAP, 0);
    el.innerHTML = `
      <header class="logger-top">
        <button class="icon-btn" id="playerExit" aria-label="Stop">${icon('close')}</button>
        <p class="player-count">${idx + 1} of ${parts.length}, ${rest < 60 ? 'under a minute' : `${Math.round(rest / 60)} min`} left</p>
        <span class="icon-btn"></span>
      </header>
      <div class="logger-body player-body">
        <div aria-live="polite"><h2>${escapeHtml(p.name)}</h2>${p.side ? `<p class="player-side">${p.side}</p>` : ''}</div>
        <p class="player-how">${escapeHtml(p.how)}</p>
        <section class="hero player-time"><span class="player-state"></span><div class="player-clock" role="timer"></div><div class="player-bar"><i></i></div></section>
        <p class="player-next">${after ? `Next: ${after.name === p.name && after.side ? after.side.toLowerCase() : escapeHtml(after.name)}` : 'Last one'}</p>
      </div>
      <footer class="logger-foot"><div class="btn-pair player-buttons">
        <button class="btn" id="playerBack" ${idx ? '' : 'disabled'}>Back</button>
        <button class="btn btn-primary" id="playerPause"></button>
        <button class="btn" id="playerSkip">Skip</button>
      </div></footer>`;
    $('#playerExit', el).onclick = RoutinePlayer.close;
    $('#playerPause', el).onclick = RoutinePlayer.pause;
    $('#playerBack', el).onclick = () => RoutinePlayer.go(idx - 1);
    $('#playerSkip', el).onclick = () => { run.skipped = (run.skipped || 0) + 1; RoutinePlayer.go(idx + 1); };
    RoutinePlayer.clock();
  },

  finish() {
    const run = RoutinePlayer.run, { el, next, onDone, parts } = run;
    // Skipping straight through doesn't count as doing it.
    const counts = (run.skipped || 0) <= parts.length / 2;
    run.phase = 'done';
    clearInterval(run.timer);
    releaseWakeLock();
    el.innerHTML = `
      <div class="logger-body player-body player-done">
        <section class="hero"><h2 class="big-word">${next ? 'Warmed up' : 'Done'}</h2><p>${escapeHtml(run.doneText || `${run.routine.title}, ${countOf(Routines.minutes(run.routine), 'minute')}.`)}</p></section>
      </div>
      <footer class="logger-foot"><button class="btn btn-primary btn-big" id="playerDone">${next ? next[0] : 'Close'}</button>${next ? '<button class="btn btn-big" id="playerExit">Not yet</button>' : ''}</footer>`;
    $('#playerDone', el).onclick = () => { RoutinePlayer.close(); if (next) next[1](); };
    if (next) $('#playerExit', el).onclick = RoutinePlayer.close;
    if (counts) onDone?.();
  }
};
