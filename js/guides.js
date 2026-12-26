/* ============================================================
   GUIDES — how to do each exercise
   ------------------------------------------------------------
   Three short steps for everything on the standard list, and two
   drawings (the two ends of the movement) where there is one that
   really shows that exercise. No drawing beats a wrong one.

   The steps were written for this app. The drawings in guides/ are
   by Everkinetic, CC BY-SA 4.0; the credit under them has to stay. See guides/CREDITS.md.
   ============================================================ */

// name on the standard list | drawing number, if any (svg unless it says png) | steps, split by " / "
const GUIDE_LINES = `
Barbell bench press|0042|Lie with your eyes under the bar, feet flat and shoulder blades squeezed together. / Lower the bar to your mid chest, elbows a little below shoulder height. / Press it back up over your shoulders without lifting your hips.
Incline barbell bench press|0043|Set the bench to about 30 degrees and squeeze your shoulder blades together. / Lower the bar to your upper chest, just below the collarbones. / Press straight up until your arms are long.
Decline barbell bench press|0051|Hook your legs in and take the bar over your lower chest. A spotter helps here. / Lower it to the bottom of your chest with your elbows slightly tucked. / Press back up and rerack before you sit up.
Close-grip bench press|0049|Grip the bar about shoulder width, not closer, so your wrists stay straight. / Lower it to your lower chest with your elbows close to your sides. / Press up until your elbows are straight.
Dumbbell bench press|0055|Bring the dumbbells up from your thighs and squeeze your shoulder blades together. / Lower them beside your chest, wrists over elbows. / Press up and slightly in, without banging them together.
Incline dumbbell press|0061|Set the bench to about 30 degrees and hold the dumbbells at your shoulders. / Lower them until you feel a stretch across your upper chest. / Press up over your shoulders, keeping your back on the bench.
Decline dumbbell press|0052|Hook your legs in before you lie back with the dumbbells. / Lower them beside your lower chest, forearms upright. / Press up until your arms are long, then bring them to your chest before sitting up.
Machine chest press|0066|Set the seat so the handles line up with your mid chest. / Push the handles away until your arms are nearly straight. / Come back slowly until you feel a stretch, keeping your shoulders on the pad.
Machine incline press|0084.png|Set the seat so the handles start level with your upper chest. / Press up and away, keeping your back on the pad. / Lower slowly and stop just before the weights touch down.
Smith machine bench press|0078|Place the bench so the bar comes down to your mid chest. / Turn the bar to unlock it, then lower it under control. / Press up, and turn the bar back onto its hooks when you finish.
Smith machine incline press|0081|Set the bench to about 30 degrees with the bar over your upper chest. / Unlock the bar and lower it to just below your collarbones. / Press up, and lock the bar on its hooks when you finish.
Pec deck|0047.png|Set the seat so your upper arms are level with your chest. / Bring the handles together in front of you with a slight bend in your elbows. / Open back up slowly until you feel a stretch, not further.
Cable fly|0048|Set both pulleys high and step forward with one foot. / With elbows slightly bent, sweep your hands down and together in front of you. / Let them open slowly in the same arc.
Low-to-high cable fly||Set both pulleys low and step forward, hands by your hips. / Sweep your hands up and together to chest height, elbows slightly bent. / Lower them slowly along the same path.
Dumbbell fly|0056|Lie flat with the dumbbells over your chest, palms facing in, elbows slightly bent. / Open your arms wide until you feel a stretch in your chest. / Bring them back up as if hugging a barrel.
Incline dumbbell fly|0062|Set the bench to about 30 degrees, dumbbells over your upper chest, palms facing in. / Open your arms wide with a fixed, slight bend in the elbows. / Squeeze your upper chest to bring them back together.
Push-up|0077|Hands a little wider than your shoulders, body straight from head to heels. / Lower your chest to just above the floor, elbows angled back. / Push the floor away without letting your hips sag.
Incline push-up||Put your hands on a sturdy bench or box and walk your feet back. / Lower your chest to the edge with your body in one straight line. / Push back up. A higher surface makes it easier.
Dip|0054|Hold yourself up on the bars, shoulders pulled down away from your ears. / Lean forward slightly and lower until your upper arms are about level with the floor. / Push back up. Stop higher if your shoulders complain.
Deadlift|0099|Stand with the bar over the middle of your feet and grip it just outside your legs. / Lift your chest, flatten your back and take the slack out of the bar. / Push the floor away and stand tall, then lower it close to your legs.
Sumo deadlift||Stand wide with your toes turned out and grip the bar inside your knees. / Push your knees out, lift your chest and pull the slack out of the bar. / Stand up with the bar close to you, then lower it under control.
Trap bar deadlift||Stand in the middle of the bar and hold the center of the handles. / Drop your hips, lift your chest and keep your back flat. / Push the floor away until you stand tall, then lower it the same way.
Rack pull||Set the pins so the bar starts around knee height. / Brace, keep your back flat and hold the bar close to your legs. / Drive your hips forward to stand tall, then lower it back to the pins.
Barbell row||Hinge at your hips with a flat back until the bar hangs below your knees. / Pull it to your lower ribs, elbows going back. / Lower it all the way without letting your chest rise.
Pendlay row||Bend over until your back is about level with the floor, bar on the ground. / Pull it fast to your lower chest without moving your torso. / Put it back on the floor and stop completely before every rep.
T-bar row|0029|Stand over the bar, hinge at your hips and keep your back flat. / Pull the handles to your upper stomach. / Lower until your arms are long, without rounding your back.
Dumbbell row||Put one hand and knee on a bench, back flat, dumbbell hanging from the other hand. / Pull it toward your hip, elbow close to your side. / Lower until your arm is long. Do all reps, then switch.
Chest-supported dumbbell row||Lie face down on an incline bench with a dumbbell in each hand. / Pull your elbows back and squeeze your shoulder blades together. / Lower until your arms are long, keeping your chest on the bench.
Seated cable row|0025|Sit tall with your knees slightly bent and your arms long. / Pull the handle to your stomach, elbows close to your sides. / Let it go back slowly without rocking your body.
Machine row||Set the seat so the handles are at mid chest and your chest is on the pad. / Pull your elbows back and squeeze your shoulder blades together. / Return slowly until your arms are long.
Lat pulldown||Tuck your thighs under the pad and hold the bar wider than your shoulders. / Lean back slightly and pull the bar to your upper chest, elbows down. / Let it rise slowly until your arms are long.
Close-grip lat pulldown|0096|Hold the close handle with your palms facing each other, thighs under the pad. / Pull it to your upper chest, elbows down past your ribs. / Let it rise slowly until you feel a stretch.
Straight-arm pulldown|0092|Stand back from a high pulley with your arms long and a slight lean forward. / Keep your elbows almost straight and sweep the bar down to your thighs. / Let it rise slowly to about eye level.
Pull-up|0087|Hang from the bar with your palms facing away, a little wider than your shoulders. / Pull your elbows down until your chin clears the bar. / Lower all the way to a full hang, without swinging.
Chin-up|0089.png|Hang from the bar with your palms facing you, hands shoulder width. / Pull your chest toward the bar until your chin clears it. / Lower slowly until your arms are straight.
Inverted row|0086|Hang under a fixed bar at waist height, body straight, heels on the floor. / Pull your chest to the bar. / Lower until your arms are straight. Bend your knees to make it easier.
Back extension|0103|Set the pad just below your hip bones so you can bend freely. / Fold at the hips with a flat back until you feel your hamstrings. / Squeeze your glutes to come up until your body is straight, not beyond.
Barbell shrug|0030|Stand tall with the bar in front of your thighs, arms straight. / Lift your shoulders straight up toward your ears and hold for a moment. / Lower slowly. Don’t roll your shoulders.
Dumbbell shrug|0005|Stand tall with a dumbbell at each side, arms straight. / Lift your shoulders straight up toward your ears and hold for a moment. / Lower slowly until you feel a stretch.
Dumbbell pullover|0079|Lie on a bench holding one dumbbell over your chest with both hands. / With elbows slightly bent, lower it behind your head until you feel a stretch. / Pull it back over your chest along the same arc.
Overhead press||Stand with the bar on your front shoulders, hands just outside them. / Brace, squeeze your glutes and press straight up, moving your head out of the way. / Finish with the bar over your mid foot, then lower it to your shoulders.
Seated barbell shoulder press|0004|Sit with your back on the pad and the bar at your upper chest. / Press it straight up until your arms are long. / Lower it to about chin height, forearms upright.
Push press||Stand with the bar on your front shoulders and brace. / Dip a few inches at the knees, then drive up hard with your legs. / Use that push to press the bar overhead, then lower it to your shoulders.
Dumbbell shoulder press|0012.png|Sit tall with the dumbbells at ear height, palms facing forward. / Press them up until your arms are long. / Lower them back to your ears without arching your back.
Arnold press||Start with the dumbbells in front of your shoulders, palms facing you. / Turn your palms forward as you press overhead. / Turn them back toward you on the way down.
Machine shoulder press|0003.png|Set the seat so the handles are around shoulder height. / Press up until your arms are nearly straight, back on the pad. / Lower slowly and stop before the weights touch down.
Smith machine shoulder press||Place an upright bench so the bar comes down just in front of your face. / Unlock the bar and press it up. / Lower it to about chin height, and lock it on its hooks when you finish.
Dumbbell lateral raise|0018|Stand with the dumbbells at your sides, elbows slightly bent. / Raise your arms out to the sides until they’re at shoulder height. / Lower slowly. If you have to swing, go lighter.
Cable lateral raise||Stand side-on to a low pulley and hold the handle in your far hand. / Raise your arm out to the side to shoulder height, elbow slightly bent. / Lower slowly. Do all reps, then switch.
Machine lateral raise||Set the seat so your shoulders line up with the machine’s pivots. / Push the pads up with your elbows to shoulder height. / Lower slowly, keeping your shoulders down.
Dumbbell front raise|0033|Stand with the dumbbells in front of your thighs. / Raise them forward to shoulder height, elbows slightly bent. / Lower slowly without leaning back.
Cable front raise|0008|Stand facing away from a low pulley, handle in one hand. / Raise your arm forward to shoulder height. / Lower slowly. Do all reps, then switch.
Dumbbell rear delt fly||Hinge at your hips with a flat back, dumbbells hanging below you. / Open your arms out to the sides, elbows slightly bent. / Lower slowly without swinging your body.
Reverse pec deck||Sit facing the pad with the handles at shoulder height. / Sweep your arms out and back, elbows slightly bent. / Return slowly, keeping your chest on the pad.
Cable rear delt fly||Set the pulleys at shoulder height and hold the left cable in your right hand and the right in your left. / Open your arms out and back until they’re in line with your shoulders. / Let them cross back slowly in front of you.
Face pull||Set a rope at about face height and step back, arms long. / Pull it toward your forehead, elbows high and hands apart. / Return slowly until your arms are long.
Upright row|0014|Hold the bar in front of your thighs, hands about shoulder width. / Pull it up close to your body, leading with your elbows. / Stop when your elbows reach shoulder height, then lower slowly.
Pike push-up||From a push-up position, walk your feet in until your hips are high. / Bend your elbows and lower the top of your head toward the floor. / Push back up until your arms are straight.
Barbell curl|0211|Stand tall with the bar at your thighs, palms facing forward. / Curl it up, keeping your elbows at your sides. / Lower all the way without leaning back.
EZ-bar curl|0226|Stand tall and hold the angled parts of the bar, palms up. / Curl it up, keeping your elbows at your sides. / Lower slowly until your arms are straight.
Dumbbell curl|0224|Stand with a dumbbell at each side. / Curl up, turning your palms toward your shoulders, elbows still. / Lower slowly until your arms are straight.
Hammer curl|0227|Stand with a dumbbell at each side, palms facing in. / Curl up without turning your hands. / Lower slowly, elbows staying at your sides.
Incline dumbbell curl|0214|Sit back on a bench set to 45 to 60 degrees, arms hanging straight down. / Curl up without letting your elbows drift forward. / Lower all the way to feel the stretch.
Concentration curl|0220|Sit and rest the back of your upper arm against your inner thigh. / Curl the dumbbell toward your shoulder. / Lower until your arm is straight. Do all reps, then switch.
Preacher curl|0239|Set the pad so your armpits rest at the top of it. / Curl the bar up with your upper arms flat on the pad. / Lower slowly until your arms are nearly straight.
Dumbbell preacher curl|0249|Rest your upper arms flat on the pad, palms up. / Curl the dumbbells toward your shoulders. / Lower slowly until your arms are nearly straight.
Machine preacher curl|0236|Set the seat so your upper arms lie flat and your elbows line up with the pivot. / Curl the handles up. / Lower slowly and stop before the weights touch down.
Cable curl|0212|Stand facing a low pulley with a bar, palms up. / Curl it toward your shoulders, elbows at your sides. / Lower slowly until your arms are straight.
Rope hammer curl|0216|Stand facing a low pulley and hold the rope with your palms facing in. / Curl it up, elbows at your sides. / Lower slowly until your arms are straight.
Bayesian curl||Stand facing away from a low pulley, handle in one hand, arm slightly behind you. / Curl it up without letting your elbow swing forward. / Lower until you feel the stretch. Do all reps, then switch.
Reverse curl||Stand tall with the bar at your thighs, palms facing you. / Curl it up with your wrists straight. / Lower slowly. Expect to use less than on a normal curl.
Triceps pushdown|0205|Stand facing a high pulley with your elbows tucked at your sides. / Push the bar down until your arms are straight. / Let it rise slowly to about chest height, elbows still.
Rope pushdown|0206|Stand facing a high pulley and hold the rope, elbows at your sides. / Push down and spread the ends apart at the bottom. / Let it rise slowly without moving your elbows.
Cable overhead triceps extension||Face away from the pulley with the rope behind your head, elbows pointing forward. / Straighten your arms up and forward. / Bend your elbows slowly until you feel a stretch.
Dumbbell overhead triceps extension|0198|Hold one dumbbell overhead with both hands. / Bend your elbows to lower it behind your head, elbows pointing up. / Straighten your arms without arching your back.
Skull crusher|0183|Lie on a bench with the bar over your shoulders, arms straight. / Bend only your elbows to lower it toward your forehead or just behind it. / Straighten your arms again, upper arms still.
Machine triceps extension|0210|Set the seat so your elbows line up with the machine’s pivot. / Push the handles until your arms are straight. / Return slowly and stop before the weights touch down.
Machine dip|0171|Sit with your back on the pad and hold the handles beside you. / Push down until your arms are nearly straight. / Let the handles rise slowly, shoulders staying down.
Dumbbell kickback|0204|Hinge forward with a flat back and one hand on a bench, upper arm level with your body. / Straighten your arm behind you. / Bend back slowly without dropping your elbow.
Bench dip|0162|Sit on the edge of a bench, hands beside your hips, then slide your hips off. / Lower until your elbows are at about a right angle. / Push back up. Stop higher if your shoulders complain.
Diamond push-up|0188|Get into a push-up position with your hands close together under your chest. / Lower your chest to your hands, elbows close to your sides. / Push back up in one straight line.
Barbell back squat|0122|Rest the bar on your upper back, feet about shoulder width, toes slightly out. / Brace, then sit down between your hips, knees following your toes. / Go as deep as you can with a flat back, then drive up through your whole foot.
Front squat|0138|Rest the bar on your front shoulders with your elbows high. / Squat down with your chest tall and knees following your toes. / Drive up, elbows first, so the bar doesn’t roll forward.
Goblet squat||Hold a dumbbell upright against your chest. / Squat between your knees, chest tall. / Push through your whole foot to stand up.
Smith machine squat|0124|Set the bar on your upper back with your feet slightly in front of it. / Unlock it and squat down, knees following your toes. / Drive up, and lock the bar on its hooks when you finish.
Hack squat|0123|Stand with your back and shoulders against the pads, feet shoulder width. / Release the safeties and lower until your thighs are about level with the platform. / Push through your whole foot, hips and back staying on the pad.
Pendulum squat||Set your shoulders under the pads with your feet mid platform. / Release the safety and sit down slowly, as deep as your hips stay on the pad. / Push through your whole foot, and set the safety when you finish.
Leg press|0127|Sit back with your feet about shoulder width on the platform. / Lower it until your knees are at about a right angle, lower back on the pad. / Push it away without snapping your knees straight.
Leg extension|0142|Set the seat so your knees line up with the pivot and the pad sits above your feet. / Straighten your legs and hold for a moment. / Lower slowly.
Bulgarian split squat||Stand a long step in front of a bench with your back foot resting on it. / Drop straight down until your front thigh is about level with the floor. / Push up through your front foot. Do all reps, then switch.
Dumbbell split squat||Stand in a long stride with a dumbbell at each side. / Drop your back knee toward the floor, chest tall. / Push up through your front foot. Do all reps, then switch.
Dumbbell lunge|0115|Stand tall with a dumbbell at each side. / Step forward and lower until your back knee is just above the floor. / Push off your front foot to step back, then switch legs.
Walking lunge|0121|Stand tall with a dumbbell at each side. / Step forward and lower until your back knee is just above the floor. / Push up through your front foot and step straight into the next one.
Reverse lunge|0129|Stand tall with a dumbbell at each side. / Step back and lower until your back knee is just above the floor. / Push through your front foot to stand up, then switch legs.
Step-up|0137|Put one whole foot on a sturdy box or bench. / Push through that foot to stand up on it, without bouncing off the back leg. / Step down slowly. Do all reps, then switch.
Bodyweight squat||Stand with your feet about shoulder width, toes slightly out. / Sit down between your hips, chest tall, knees following your toes. / Push through your whole foot to stand up.
Romanian deadlift||Stand tall with the bar at your thighs, knees slightly bent. / Push your hips back and slide the bar down your legs with a flat back. / Stop when you feel your hamstrings stretch, then drive your hips forward.
Dumbbell Romanian deadlift||Stand tall with the dumbbells in front of your thighs, knees slightly bent. / Push your hips back and lower them close to your legs, back flat. / Stop when you feel your hamstrings stretch, then drive your hips forward.
Stiff-leg deadlift||Stand with the bar at your thighs, legs almost straight. / Bend at your hips with a flat back and lower the bar toward your shins. / Stop when your hamstrings are tight, then stand back up.
Good morning|0101|Rest a light bar on your upper back, knees slightly bent. / Push your hips back and lean forward with a flat back. / Stop when you feel your hamstrings stretch, then stand tall.
Lying leg curl|0117|Lie face down with your knees just off the bench and the pad above your heels. / Curl your heels toward your glutes, hips staying down. / Lower slowly until your legs are nearly straight.
Seated leg curl|0119|Line your knees up with the pivot and lower the thigh pad until it’s snug. / Curl your heels down and back as far as they go. / Return slowly until your legs are nearly straight.
Nordic curl||Kneel on something soft with your ankles held down. / Lower your body forward as slowly as you can, straight from knees to head. / Catch yourself with your hands and push off to get back up.
Hip thrust||Sit with your shoulder blades against a bench and a padded bar over your hips. / Drive your hips up until your body is level from shoulders to knees. / Squeeze your glutes, then lower slowly. Keep your chin tucked.
Machine hip thrust||Sit against the back pad and fasten the belt or pad over your hips. / Push through your feet until your hips are fully straight. / Squeeze your glutes, then lower slowly.
Barbell glute bridge||Lie on the floor with your knees bent and a padded bar over your hips. / Push through your heels and lift your hips until they’re straight. / Squeeze for a moment, then lower slowly.
Glute bridge|0109|Lie on your back with your knees bent and feet flat. / Push through your heels and lift your hips until they’re straight. / Squeeze your glutes for a moment, then lower slowly.
Single-leg glute bridge||Lie on your back with one foot flat and the other leg lifted. / Push through your heel and lift your hips, keeping them level. / Lower slowly. Do all reps, then switch.
Cable glute kickback|0112|Fasten the ankle strap to a low pulley and hold the frame for balance. / Push your leg back by squeezing your glute, without arching your back. / Bring it back slowly. Do all reps, then switch.
Cable pull-through||Stand facing away from a low pulley with the rope between your legs. / Push your hips back with a flat back until you feel your hamstrings. / Drive your hips forward to stand tall, arms relaxed.
Hip abduction|0156|Sit with the pads on the outside of your knees, back on the seat. / Push your knees apart as far as they go. / Return slowly without letting the weights drop.
Hip adduction|0157|Sit with the pads on the inside of your knees, back on the seat. / Squeeze your knees together. / Open slowly until you feel a comfortable stretch.
Kettlebell swing||Stand with the kettlebell a foot in front of you, hinge and grip it with a flat back. / Swing it back between your legs, then snap your hips forward. / Let it float to chest height. Your hips lift it, not your arms.
Standing calf raise|0282|Stand with the balls of your feet on the edge and the pads on your shoulders. / Rise as high as you can and hold for a moment. / Lower slowly until your heels are below the edge.
Seated calf raise|0279|Sit with the pad just above your knees and the balls of your feet on the edge. / Lift your heels as high as you can and hold for a moment. / Lower slowly until you feel a stretch.
Leg press calf raise|0273|Put the balls of your feet on the bottom edge of the platform, knees almost straight. / Push with your toes as far as you can. / Let your toes come back slowly until you feel a stretch. Keep the safeties on.
Dumbbell calf raise||Stand with the balls of your feet on a step, dumbbells at your sides. / Rise as high as you can and hold for a moment. / Lower slowly until your heels are below the step.
Bodyweight calf raise||Stand with the balls of your feet on a step, one hand on a wall for balance. / Rise as high as you can and hold for a moment. / Lower slowly. One leg at a time is harder.
Cable crunch||Kneel facing a high pulley with the rope beside your head. / Curl your ribs toward your hips, rounding your back. / Rise slowly. Your hips stay still the whole time.
Machine crunch||Set the seat so the pads sit on your chest or shoulders. / Curl your ribs toward your hips. / Come back slowly without letting the weights drop.
Crunch|0291|Lie on your back with your knees bent or your calves on a bench. / Curl your shoulders off the floor, lower back staying down. / Lower slowly. Don’t pull on your neck.
Bicycle crunch|0284|Lie on your back with your hands by your ears and legs lifted. / Bring one elbow toward the opposite knee while the other leg straightens. / Switch sides slowly. Don’t pull on your neck.
Decline sit-up|0292|Hook your feet in and lie back with your arms across your chest. / Curl up, ribs toward your hips. / Lower slowly, one part of your back at a time.
Sit-up||Lie on your back with your knees bent and feet flat. / Curl up until your chest is near your thighs. / Lower slowly. Don’t pull on your neck.
Hanging leg raise||Hang from a bar with your legs straight. / Lift your legs to hip height or higher, curling your hips up. / Lower slowly without swinging.
Hanging knee raise||Hang from a bar, or rest your forearms on the pads. / Pull your knees toward your chest, curling your hips up. / Lower slowly without swinging.
Lying leg raise||Lie on your back with your legs straight and lower back pressed down. / Lift your legs until they point at the ceiling. / Lower them slowly, and stop before your back lifts off the floor.
Ab wheel rollout||Kneel with the wheel under your shoulders and squeeze your abs and glutes. / Roll forward only as far as your lower back stays flat. / Pull back to where you started.
Russian twist||Sit with your knees bent and lean back until your abs work. / Turn your chest to one side, then the other. / Go slowly. Your chest turns, not just your arms.
Cable woodchop||Stand side-on to a high pulley and hold the handle with both hands. / Pull it down and across to your opposite knee, turning your chest. / Return slowly. Do all reps, then switch.
Plank (seconds)||Rest on your forearms and toes, elbows under your shoulders. / Squeeze your glutes and abs so your body is one straight line. / Keep breathing, and stop when your hips start to sag.
Side plank (seconds)|0113|Lie on your side with your elbow under your shoulder. / Lift your hips until your body is one straight line. / Hold and keep breathing, then switch sides.
`;

const GUIDES = new Map(GUIDE_LINES.trim().split('\n').map(line => {
  const [name, drawing, steps] = line.split('|');
  return [CATALOG.find(c => c.name === name)?.id, { drawing: drawing || null, steps: steps.split(' / ') }];
}));

const Guides = {
  // Null for exercises you typed in yourself that aren't on the standard list.
  for(ex) { return GUIDES.get(Exercises.idOf(ex)) || null; },

  html(ex) {
    const g = Guides.for(ex);
    const [number, type = 'svg'] = (g.drawing || '').split('.');
    const file = end => `${number}-${end}.${type}`;
    const pictures = g.drawing ? `<figure class="guide-figure">
        <div>${['relaxation', 'tension'].map((end, i) => `<img src="guides/${file(end)}" alt="${escapeHtml(ex.name)}, ${i ? 'other' : 'one'} end of the movement">`).join('')}</div>
        <figcaption>Drawings by <a href="https://github.com/everkinetic/data" target="_blank" rel="noopener">Everkinetic</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a></figcaption>
      </figure>` : '';
    return `${pictures}<ol class="guide-steps">${g.steps.map(s => `<li>${s}</li>`).join('')}</ol>`;
  },

  open(ex) {
    openSheetModal(escapeHtml(ex.name), el => {
      el.innerHTML = Guides.html(ex);
      // Offline and never opened before: the steps are enough on their own.
      $all('.guide-figure img', el).forEach(img => { img.onerror = () => $('.guide-figure', el)?.remove(); });
    });
  }
};
