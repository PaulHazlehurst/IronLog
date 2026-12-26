/* ============================================================
   AI ASSIST
   ------------------------------------------------------------
   Your API key lives only in this browser's localStorage. Every
   call goes straight from your device to Google's Gemini API —
   nothing passes through any server of mine. Google's free tier
   covers this kind of light, occasional use.
   Get a free key: https://aistudio.google.com/apikey
   If no key is set, everything still works via the curated tips
   below — no AI required.
   ============================================================ */

const FALLBACK_TIPS = {
  Chest: ['Lead with the elbows, not the hands — squeeze the chest together at the top rather than just locking out the arms.', 'Slow the lowering phase down; a controlled stretch under load recruits more fibers than a fast bounce off the chest.'],
  Back: ['Think "elbows to hips" on rows and pulldowns instead of just curling the weight up — it shifts the work off the arms.', 'Pause and squeeze the shoulder blades together for a beat at the top of every rep.'],
  Shoulders: ['Keep the reps a bit slower and lighter than you think you need — shoulders respond well to control, not ego load.', 'Lead laterals with the elbow, thinking about pouring water out of a jug, to keep tension on the side delt.'],
  Biceps: ['Keep elbows pinned to your sides; letting them drift forward turns curls into a shoulder exercise.', 'Add a one-second squeeze at the top of each rep to feel the peak contraction.'],
  Triceps: ['Keep the upper arm still and let the forearm do the moving — swinging the elbow steals tension from the triceps.', 'Full lockout matters here more than most muscles — that\'s where triceps get most of their work.'],
  Quads: ['Drive through the whole foot, not just the heel, and think about pushing the knees forward over the toes on squats.', 'Pause a beat at the bottom instead of bouncing out of the hole — it keeps tension on the quads instead of the tendons.'],
  Hamstrings: ['On hinges, think about pushing the hips back rather than bending the knees — that\'s what loads the hamstring.', 'Control the lowering portion of RDLs; hamstrings grow a lot from that eccentric stretch.'],
  Glutes: ['Squeeze the glutes hard at the top of hip thrusts and pause briefly — most people cut this rep short.', 'Point the toes slightly out and drive the knees out on squats to get the glutes more involved.'],
  Calves: ['Get a real stretch at the bottom of every rep — calves respond strongly to range of motion, not just weight.', 'Slow down the tempo; calves are used to fast, repetitive movement all day and need a different stimulus to grow.'],
  Abs: ['Focus on curling the ribcage toward the pelvis rather than just lifting the shoulders off the floor.', 'Exhale hard at the point of peak contraction — it helps you actually feel the muscle working instead of just moving the weight.']
};

// Shared by reviewPlan and answerPresetQuestion — validates and sanitizes
// AI-proposed plan changes. Supports: remove, add, adjust (sets/reps),
// move (relocate one exercise to a different day), and swap_days (swap
// two entire days' contents).
function sanitizeSuggestions(rawSuggestions, allowedActions) {
  const validDays = new Set(DAYS);
  return (Array.isArray(rawSuggestions) ? rawSuggestions : [])
    .filter(s => s && allowedActions.includes(s.action) && validDays.has(s.day))
    .slice(0, 5)
    .map(s => {
      const base = { id: uid(), action: s.action, day: s.day, reason: String(s.reason || '').slice(0, 220), status: 'pending' };
      if (s.action === 'add') {
        const ex = s.newExercise || {};
        if (!ex.name || !MUSCLES.includes(ex.muscle)) return null;
        base.newExercise = {
          name: String(ex.name).slice(0, 60),
          muscle: ex.muscle,
          equipment: EQUIPMENT_TYPES.includes(ex.equipment) ? ex.equipment : 'Other',
          type: ex.type === 'isolation' ? 'isolation' : 'compound',
          lowerBody: !!ex.lowerBody,
          sets: Math.max(1, Math.min(8, Number(ex.sets) || 3)),
          repLow: Math.max(1, Math.min(30, Number(ex.repLow) || 8)),
          repHigh: Math.max(1, Math.min(30, Number(ex.repHigh) || 12)),
          currentWeight: Math.max(0, Number(ex.currentWeight) || 45)
        };
      } else if (s.action === 'swap_days') {
        if (!validDays.has(s.dayB) || s.dayB === s.day) return null;
        base.dayB = s.dayB;
      } else if (s.action === 'move') {
        if (!s.exerciseName || !validDays.has(s.toDay) || s.toDay === s.day) return null;
        base.exerciseName = String(s.exerciseName).slice(0, 60);
        base.toDay = s.toDay;
      } else {
        if (!s.exerciseName) return null;
        base.exerciseName = String(s.exerciseName).slice(0, 60);
        if (s.action === 'adjust') {
          const c = s.changes || {};
          base.changes = {};
          if (c.sets !== undefined) base.changes.sets = Math.max(1, Math.min(8, Number(c.sets) || 3));
          if (c.repLow !== undefined) base.changes.repLow = Math.max(1, Math.min(30, Number(c.repLow) || 8));
          if (c.repHigh !== undefined) base.changes.repHigh = Math.max(1, Math.min(30, Number(c.repHigh) || 12));
          if (Object.keys(base.changes).length === 0) return null;
        }
      }
      return base;
    })
    .filter(Boolean);
}

const AI = {
  isConfigured() {
    const s = Storage.getSettings();
    return !!(s.aiEnabled && s.aiApiKey);
  },

  async callGemini(prompt) {
    const s = Storage.getSettings();
    const key = s.aiApiKey;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini request failed (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
    return text.trim();
  },

  // Asks a general question with Google Search switched on, so the answer can
  // use current research and comes back with its sources. Falls back to a
  // plain answer if this key can't use search. Only ever send general
  // questions here, never anything about the person asking.
  async askResearch(question) {
    if (!AI.isConfigured()) return { ok: false, message: 'Turn on AI in Settings and add a Gemini key to ask this.' };
    const s = Storage.getSettings();
    const prompt = `${question}\n\nUse peer-reviewed research, preferring systematic reviews and meta-analyses, and name the authors and year. Say plainly where the evidence is weak or mixed. Do not give medical advice. Answer in under 130 words of plain text with no markdown.`;
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.aiApiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] })
      });
      if (res.ok) {
        const c = (await res.json())?.candidates?.[0];
        const text = (c?.content?.parts || []).map(p => p.text || '').join('').trim();
        const meta = c?.groundingMetadata || {};
        const sources = (meta.groundingChunks || []).map(g => g.web).filter(w => w && /^https:\/\//.test(w.uri));
        if (text) return { ok: true, text, sources, searchHtml: meta.searchEntryPoint?.renderedContent || '' };
      }
      return { ok: true, text: await AI.callGemini(prompt), sources: [], searchHtml: '' };
    } catch (e) {
      console.error(e);
      return { ok: false, message: 'Gemini didn’t answer. Try again in a moment.' };
    }
  },

  async mealIdeas(kcal, protein, likes) {
    if (!AI.isConfigured()) return { ok: false, message: 'Turn on AI in Settings and add a Gemini key to get meal ideas.' };
    try {
      const text = await AI.callGemini(`Suggest one simple day of eating of about ${kcal} kcal with at least ${protein} g of protein, mostly minimally processed food.${likes ? ` Preferences: ${likes}.` : ''} Give breakfast, lunch, dinner and one or two snacks, one line each with rough kcal and protein. Plain text, no markdown, no introduction.`);
      return { ok: true, text, sources: [], searchHtml: '' };
    } catch (e) {
      console.error(e);
      return { ok: false, message: 'Gemini didn’t answer. Try again in a moment.' };
    }
  },

  async mindMuscleCue(exerciseName, muscle) {
    if (!AI.isConfigured()) {
      const pool = FALLBACK_TIPS[muscle] || ['Slow down the rep, focus on the target muscle, and keep tension on it through the full range of motion.'];
      return { text: pool[Math.floor(Math.random() * pool.length)], source: 'offline' };
    }
    try {
      const prompt = `In 2 short sentences, give a science-informed mind-muscle-connection cue and a technique tip for the exercise "${exerciseName}" (primary muscle: ${muscle}). Be specific and practical, no fluff, no disclaimers.`;
      const text = await AI.callGemini(prompt);
      return { text, source: 'ai' };
    } catch (e) {
      console.error(e);
      const pool = FALLBACK_TIPS[muscle] || ['Slow down the rep and keep tension on the target muscle through the full range of motion.'];
      return { text: pool[0] + ' (AI call failed — showing an offline tip instead.)', source: 'offline' };
    }
  },

  async buildPlan({ equipment, days, focus, units }) {
    if (!AI.isConfigured()) {
      return { ok: false, message: 'Turn on AI in Settings and add a Gemini key to use the plan builder.' };
    }
    const muscleList = MUSCLES.join(', ');
    const dayList = DAYS.join(', ');
    const focusLine = focus && focus.length ? `Give extra emphasis (more sets, and/or an extra exercise) to: ${focus.join(', ')}.` : 'Aim for a balanced spread across all major muscle groups.';
    const prompt = `You are an experienced strength coach building a weekly training plan.

Equipment available: ${equipment.join(', ')}.
Train ${days} day(s) per week — pick which ${days} of these 7 days to use: ${dayList}. Leave the other days as empty arrays.
${focusLine}
Use only these muscle names exactly: ${muscleList}.
Where one of these standard exercise names fits, use it exactly: ${CATALOG.map(c => c.name).join(', ')}.
Weight unit: ${units}. Use conservative, sensible starting weights a lifter of unknown current strength could safely handle for each exercise's rep range (it's fine to guess moderate/light).

Respond with ONLY valid JSON, no markdown fences, no commentary, matching exactly this shape:
{"days":{"Monday":[{"name":"Exercise name","muscle":"Chest","equipment":"Machine","type":"compound","lowerBody":false,"sets":3,"repLow":8,"repHigh":12,"currentWeight":45}],"Tuesday":[],"Wednesday":[],"Thursday":[],"Friday":[],"Saturday":[],"Sunday":[]}}
"equipment" must be exactly one of: ${EQUIPMENT_TYPES.join(', ')}. "type" must be "compound" or "isolation". "lowerBody" must be true or false. Every one of the 7 day keys must be present, using an empty array for rest days.`;

    try {
      const text = await AI.callGemini(prompt);
      const cleaned = text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      if (!parsed.days) throw new Error('Missing "days" in AI response.');
      const sanitized = { days: {} };
      DAYS.forEach(day => {
        const list = Array.isArray(parsed.days[day]) ? parsed.days[day] : [];
        sanitized.days[day] = list
          .filter(ex => ex && ex.name && MUSCLES.includes(ex.muscle))
          .map(ex => ({
            id: uid(),
            name: String(ex.name).slice(0, 60),
            muscle: ex.muscle,
            equipment: EQUIPMENT_TYPES.includes(ex.equipment) ? ex.equipment : 'Other',
            type: ex.type === 'isolation' ? 'isolation' : 'compound',
            lowerBody: !!ex.lowerBody,
            standardLift: null,
            sets: Math.max(1, Math.min(8, Number(ex.sets) || 3)),
            repLow: Math.max(1, Math.min(30, Number(ex.repLow) || 8)),
            repHigh: Math.max(1, Math.min(30, Number(ex.repHigh) || 12)),
            currentWeight: Math.max(0, Number(ex.currentWeight) || 0),
            unit: units
          }));
      });
      return { ok: true, plan: sanitized };
    } catch (e) {
      console.error(e);
      return { ok: false, message: 'AI plan generation failed — try again in a moment.' };
    }
  },

  async parseAdHocWorkout(description, units) {
    if (!AI.isConfigured()) {
      return { ok: false, message: 'Turn on AI in Settings and add a Gemini key to use this.' };
    }
    if (!description || !description.trim()) return { ok: false, message: 'Describe what you did first.' };
    const muscleList = MUSCLES.join(', ');
    const prompt = `Someone did a workout or physical activity today that wasn't their planned session, and is describing it in their own words. This could be traditional weight training, a cardio/class-style activity with no discrete weighted sets (Pilates, Zumba, yoga, spin class, swimming, running, walking, hiking, etc.), or both.

For weight training: extract every distinct exercise with its muscle group and every individual set (weight and reps) — expand shorthand like "3 sets of 8 at 135" into 3 separate sets. Assume weights are in ${units} unless stated otherwise.
For cardio/class-style activities with no discrete sets: extract the activity name and a duration in minutes — if they don't give an exact time, estimate a reasonable one for that kind of activity (e.g. a "Zumba class" is usually about 45 minutes) rather than skipping it.

If a detail is genuinely ambiguous, use your best reasonable interpretation rather than refusing.

Description: "${description.trim()}"

Respond with ONLY valid JSON, no markdown fences: {"exercises":[{"name":"Exercise name","muscle":"Chest","sets":[{"weight":135,"reps":8},{"weight":135,"reps":8}]}],"cardioActivities":[{"type":"Zumba","minutes":45}]}
"muscle" must be exactly one of: ${muscleList}. Use an empty array for whichever category doesn't apply — most descriptions will only need one. If you truly can't find anything identifiable in either category, respond with {"exercises":[],"cardioActivities":[]}.`;

    try {
      const text = await AI.callGemini(prompt);
      const cleaned = text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      const exercises = (Array.isArray(parsed.exercises) ? parsed.exercises : [])
        .filter(ex => ex && ex.name && MUSCLES.includes(ex.muscle) && Array.isArray(ex.sets) && ex.sets.length > 0)
        .map(ex => ({
          name: String(ex.name).slice(0, 60),
          muscle: ex.muscle,
          sets: ex.sets
            .filter(s => Number(s.weight) >= 0 && Number(s.reps) > 0)
            .slice(0, 12)
            .map(s => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0 }))
        }))
        .filter(ex => ex.sets.length > 0)
        .slice(0, 15);
      const cardioActivities = (Array.isArray(parsed.cardioActivities) ? parsed.cardioActivities : [])
        .filter(c => c && c.type && Number(c.minutes) > 0)
        .map(c => ({ type: String(c.type).slice(0, 40), minutes: Math.round(Number(c.minutes)) }))
        .slice(0, 8);
      if (exercises.length === 0 && cardioActivities.length === 0) {
        return { ok: false, message: "Couldn't find anything identifiable in that — try naming what you did (an exercise, or an activity like Pilates/Zumba/yoga) and roughly how much of it." };
      }
      return { ok: true, exercises, cardioActivities };
    } catch (e) {
      console.error(e);
      return { ok: false, message: 'AI parsing failed — try again in a moment, or phrase it a bit more plainly.' };
    }
  },

  async evaluateStudyRecall(subject, minutes, recallText) {
    if (!AI.isConfigured()) {
      return { ok: false, message: 'Turn on AI in Settings and add a Gemini key to get feedback.' };
    }
    if (!recallText || !recallText.trim()) return { ok: true, feedback: '' };
    const prompt = `A student studied "${subject}" for ${minutes} minutes. Here is what they say they recall/learned:\n\n"${recallText.trim()}"\n\nCheck how accurate and specific this recall is. Be honest and do not flatter. Respond with ONLY valid JSON, no markdown fences: {"feedback": "1-2 plain-language sentences naming something specific they got right and something wrong or missing"}`;
    try {
      const text = await AI.callGemini(prompt);
      const cleaned = text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      return { ok: true, feedback: String(parsed.feedback || '').slice(0, 200) };
    } catch (e) {
      console.error(e);
      return { ok: false, message: 'The AI feedback didn’t come through.' };
    }
  },

  async answerPresetQuestion(questionKey, planSummary) {
    if (!AI.isConfigured()) {
      return { ok: false, message: 'Turn on AI in Settings and add a Gemini key to ask this.' };
    }
    const muscleList = MUSCLES.join(', ');
    const dayList = DAYS.join(', ');
    const focusText = {
      recovery: 'how the recovery time between sessions looks for each muscle group — call out any muscle trained on days too close together for its typical recovery window, and confirm what looks fine',
      split: "how this split is structured (e.g. push/pull/legs, upper/lower, full body) and whether the balance across days is reasonable — not too much crammed into one day, nothing important starved of attention"
    }[questionKey];
    if (!focusText) return { ok: false, message: 'Unknown question.' };

    const prompt = `You are an experienced strength coach. Here is a lifter's weekly plan and some automatically-detected flags:

${planSummary}

Answer specifically: ${focusText}. Base any suggestion strictly on well-established resistance-training science (recovery windows, specificity, periodization) — don't invent problems if the plan is already reasonable.

Respond with ONLY valid JSON, no markdown fences, no commentary, matching exactly this shape:
{"answer":"2-4 plain-language sentences answering the question directly, no disclaimers","suggestions":[{"action":"remove","day":"Monday","exerciseName":"Exact existing exercise name","reason":"..."},{"action":"add","day":"Tuesday","newExercise":{"name":"Exercise name","muscle":"Back","equipment":"Machine","type":"compound","lowerBody":false,"sets":3,"repLow":8,"repHigh":12,"currentWeight":45},"reason":"..."},{"action":"move","day":"Thursday","exerciseName":"Exact existing exercise name","toDay":"Friday","reason":"..."},{"action":"swap_days","day":"Tuesday","dayB":"Thursday","reason":"..."}]}
Valid "action" values: "remove", "add", "move" (relocate one exercise to a different day), "swap_days" (swap two entire days' workouts). "day"/"dayB"/"toDay" must be exactly one of: ${dayList}. "muscle" (for add) must be exactly one of: ${muscleList}. "equipment" (for add) must be exactly one of: ${EQUIPMENT_TYPES.join(", ")}. "exerciseName" must exactly match an exercise name that appears in the plan above. At most 3 suggestions, only include ones that would genuinely help — use an empty array if nothing needs to change.`;

    try {
      const text = await AI.callGemini(prompt);
      const cleaned = text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      const suggestions = sanitizeSuggestions(parsed.suggestions, ['remove', 'add', 'move', 'swap_days']);
      return { ok: true, answer: String(parsed.answer || '').slice(0, 500), suggestions };
    } catch (e) {
      console.error(e);
      return { ok: false, message: 'AI call failed — try again in a moment.' };
    }
  },

  async reviewPlan(planSummary) {
    if (!AI.isConfigured()) {
      return { ok: false, message: 'Turn on AI in Settings and add a free Gemini key for prioritized, actionable suggestions on top of the checks above.' };
    }
    const muscleList = MUSCLES.join(', ');
    const dayList = DAYS.join(', ');
    const prompt = `You are an experienced strength coach reviewing a lifter's weekly training plan. Base every suggestion strictly on well-established, mainstream resistance-training science — progressive overload, training specificity, recovery/volume landmarks (MEV/MAV/MRV), periodization, and exercise variety within a rep range. Do not invent claims, cite fad techniques, or suggest anything you can't ground in one of those principles. If the plan is already reasonable, say so and suggest few or no changes rather than inventing issues.

Here is the plan and a list of automatically-detected flags:

${planSummary}

Respond with ONLY valid JSON, no markdown fences, no commentary, matching exactly this shape:
{"summary":"1-2 plain-language sentences on overall plan quality","suggestions":[{"action":"remove","day":"Monday","exerciseName":"Exact existing exercise name","reason":"One concise sentence naming the principle and why"},{"action":"add","day":"Tuesday","newExercise":{"name":"Exercise name","muscle":"Back","equipment":"Machine","type":"compound","lowerBody":false,"sets":3,"repLow":8,"repHigh":12,"currentWeight":45},"reason":"..."},{"action":"adjust","day":"Wednesday","exerciseName":"Exact existing exercise name","changes":{"sets":4,"repLow":6,"repHigh":10},"reason":"..."},{"action":"move","day":"Thursday","exerciseName":"Exact existing exercise name","toDay":"Friday","reason":"..."},{"action":"swap_days","day":"Tuesday","dayB":"Thursday","reason":"..."}]}
Valid "action" values: "remove", "add", "adjust", "move" (relocate one exercise to a different day), "swap_days" (swap two entire days' workouts). "day"/"dayB"/"toDay" must be exactly one of: ${dayList}. "muscle" (for add) must be exactly one of: ${muscleList}. "equipment" (for add) must be exactly one of: ${EQUIPMENT_TYPES.join(", ")}. "exerciseName" for remove/adjust/move must exactly match an exercise name that appears in the plan above. Only include fields that are changing inside "changes" for adjust. Limit to at most 5 suggestions, prioritized by importance. Use an empty array if you have no changes to suggest.`;

    try {
      const text = await AI.callGemini(prompt);
      const cleaned = text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      const suggestions = sanitizeSuggestions(parsed.suggestions, ['remove', 'add', 'adjust', 'move', 'swap_days']);
      return { ok: true, summary: String(parsed.summary || '').slice(0, 400), suggestions };
    } catch (e) {
      console.error(e);
      return { ok: false, message: 'AI review failed — the checks above still stand on their own.' };
    }
  },

  async suggestExercise(muscle, equipment, avoid) {
    const fallbackMap = {
      Chest: 'Incline dumbbell press', Back: 'Chest-supported row', Shoulders: 'Seated dumbbell lateral raise',
      Biceps: 'Incline dumbbell curl', Triceps: 'Overhead rope extension', Quads: 'Leg press',
      Hamstrings: 'Romanian deadlift', Glutes: 'Barbell hip thrust', Calves: 'Standing calf raise', Abs: 'Cable crunch'
    };
    if (!AI.isConfigured()) {
      return { text: `${fallbackMap[muscle] || 'Compound movement for ' + muscle} — a solid default for ${muscle}. Turn on AI in Settings for tailored suggestions based on your equipment.`, source: 'offline' };
    }
    try {
      const prompt = `Suggest ONE specific exercise for training the ${muscle}, given available equipment: ${equipment || 'standard gym'}. ${avoid ? `Avoid: ${avoid}.` : ''} Reply in 2 short sentences: the exercise name, then one line on why it's a good current choice for hypertrophy.`;
      const text = await AI.callGemini(prompt);
      return { text, source: 'ai' };
    } catch (e) {
      console.error(e);
      return { text: `${fallbackMap[muscle] || 'Compound movement for ' + muscle} (AI call failed — showing an offline suggestion instead.)`, source: 'offline' };
    }
  }
};
