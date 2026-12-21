// Default exercise library. Seeded per user on registration and fully editable afterwards.
// Rep ranges follow the programme rules: compound 8–12, isolation 10–15, calves 15–25.

const C = [8, 12];
const I = [10, 15];
const CALF = [15, 25];

function x(key, name, primary, secondary, equipment, category, reps, extra = {}) {
  return {
    key,
    name,
    primary,
    secondary,
    equipment,
    category,
    repMin: reps[0],
    repMax: reps[1],
    difficulty: extra.difficulty || 'intermediate',
    loadType: extra.loadType || 'weighted',
    instructions: extra.do || [],
    tips: extra.tips || [],
    mistakes: extra.avoid || [],
    variations: extra.variations || [],
    alternatives: extra.alt || [],
  };
}

export const EXERCISES = [
  // ---------------- Shoulders ----------------
  x('standing-lateral-raise', 'Standing Lateral Raise', 'shoulders', ['traps'], 'dumbbell', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Stand tall with a dumbbell in each hand at your sides, slight bend in the elbows.',
      'Raise the arms out to the side until the hands reach shoulder height, leading with the elbows.',
      'Pause briefly, then lower under control over about two seconds.',
    ],
    tips: ['Think "push the dumbbells out to the walls", not up.', 'Keep the torso still; a light lean forward is fine.'],
    avoid: ['Shrugging the weight up with the traps.', 'Swinging the body to start each rep.'],
    variations: ['Seated lateral raise', 'Lean-away lateral raise', 'Partial-range lateral raise'],
    alt: ['cable-lateral-raise', 'machine-lateral-raise'],
  }),
  x('bent-over-lateral-raise', 'Bent-Over Lateral Raise', 'shoulders', ['back', 'traps'], 'dumbbell', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Hinge at the hips until the torso is close to parallel with the floor, dumbbells hanging below the chest.',
      'With soft elbows, sweep the arms out and back until they are level with the torso.',
      'Lower slowly without letting the weights touch.',
    ],
    tips: ['Lead with the pinkies to keep tension on the rear delts.', 'Keep the neck neutral and the back flat.'],
    avoid: ['Squeezing the shoulder blades hard together, which shifts work to the mid-back.', 'Using momentum from the hips.'],
    variations: ['Chest-supported rear delt raise', 'Seated bent-over raise'],
    alt: ['reverse-pec-deck', 'face-pull'],
  }),
  x('shoulder-press', 'Shoulder Press', 'shoulders', ['triceps'], 'dumbbell', 'compound', C, {
    do: [
      'Sit on a bench with back support, dumbbells at shoulder height, palms forward.',
      'Press up until the arms are almost straight above the head.',
      'Lower until the dumbbells are level with the ears or slightly below.',
    ],
    tips: ['Keep the ribs down and glutes on the seat.', 'Bring the elbows slightly in front of the body for comfortable shoulders.'],
    avoid: ['Arching the lower back to turn it into an incline press.', 'Cutting the range short at the bottom.'],
    variations: ['Seated dumbbell press', 'Machine shoulder press', 'Smith machine press'],
    alt: ['machine-shoulder-press', 'barbell-overhead-press', 'arnold-press'],
  }),
  x('dumbbell-front-raise', 'Dumbbell Front Raise', 'shoulders', ['chest'], 'dumbbell', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Stand holding dumbbells in front of the thighs, palms facing the body or each other.',
      'Raise the weights forward to shoulder height with a slight elbow bend.',
      'Lower under control back to the thighs.',
    ],
    tips: ['Brace the core so the torso stays still.', 'Alternate arms if you need better control.'],
    avoid: ['Raising above eye level with a swinging motion.', 'Leaning back to lift heavier weight.'],
    variations: ['Cable front raise', 'Plate front raise', 'Alternating front raise'],
    alt: ['shoulder-press'],
  }),
  x('cable-lateral-raise', 'Cable Lateral Raise', 'shoulders', ['traps'], 'cable', 'isolation', I, {
    do: [
      'Set a pulley at the lowest position and stand side-on, holding the handle with the far hand.',
      'Raise the arm out to the side to shoulder height.',
      'Lower slowly, keeping tension in the bottom of the movement.',
    ],
    tips: ['Stand slightly away from the stack so the cable pulls across the body.', 'A cuff attachment keeps the grip relaxed.'],
    avoid: ['Turning the torso as the arm rises.', 'Letting the weight stack crash between reps.'],
    variations: ['Behind-the-back cable raise', 'Cuff lateral raise', 'Y-raise'],
    alt: ['standing-lateral-raise', 'machine-lateral-raise'],
  }),
  x('dumbbell-shrug', 'Dumbbell Shrug', 'traps', ['forearms'], 'dumbbell', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Stand tall with heavy dumbbells at your sides.',
      'Lift the shoulders straight up towards the ears.',
      'Hold for a second at the top, then lower fully.',
    ],
    tips: ['Use straps if grip limits the set.', 'Think "shoulders to ears", not rolling them.'],
    avoid: ['Rolling the shoulders in circles.', 'Bending the elbows to help the lift.'],
    variations: ['Barbell shrug', 'Smith machine shrug', 'Trap bar shrug'],
    alt: ['barbell-shrug'],
  }),
  x('machine-lateral-raise', 'Machine Lateral Raise', 'shoulders', [], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Adjust the seat so the pivot lines up with the shoulder joint.',
      'Press the pads out and up to shoulder height.',
      'Lower under control until the weight almost touches the stack.',
    ],
    tips: ['Keep the chest against the pad.'],
    avoid: ['Shrugging at the top.'],
    alt: ['standing-lateral-raise', 'cable-lateral-raise'],
  }),
  x('machine-shoulder-press', 'Machine Shoulder Press', 'shoulders', ['triceps'], 'machine', 'compound', C, {
    difficulty: 'beginner',
    do: [
      'Set the seat so the handles start around shoulder height.',
      'Press up until the arms are nearly locked.',
      'Return slowly to the start position.',
    ],
    tips: ['Keep the back against the pad throughout.'],
    avoid: ['Letting the stack bounce at the bottom.'],
    alt: ['shoulder-press', 'barbell-overhead-press'],
  }),
  x('barbell-overhead-press', 'Barbell Overhead Press', 'shoulders', ['triceps', 'traps'], 'barbell', 'compound', C, {
    difficulty: 'advanced',
    do: [
      'Unrack the bar at collarbone height with a grip just outside shoulder width.',
      'Brace the core and glutes, then press the bar straight up, moving the head back slightly to clear it.',
      'Finish with the bar over the mid-foot, then lower to the collarbones.',
    ],
    tips: ['Squeeze the glutes to protect the lower back.'],
    avoid: ['Leaning back excessively.', 'Pressing the bar forward away from the body.'],
    alt: ['shoulder-press', 'machine-shoulder-press'],
  }),
  x('arnold-press', 'Arnold Press', 'shoulders', ['triceps'], 'dumbbell', 'compound', C, {
    do: [
      'Start seated with dumbbells in front of the shoulders, palms facing you.',
      'Rotate the palms forward while pressing the dumbbells overhead.',
      'Reverse the rotation on the way down.',
    ],
    tips: ['Use a lighter weight than a standard press.'],
    avoid: ['Rushing the rotation.'],
    alt: ['shoulder-press'],
  }),
  x('barbell-shrug', 'Barbell Shrug', 'traps', ['forearms'], 'barbell', 'isolation', I, {
    do: ['Hold the bar at hip height with a shoulder-width grip.', 'Lift the shoulders straight up.', 'Lower fully under control.'],
    tips: ['Straps help when grip gives out first.'],
    avoid: ['Using the legs to bounce the bar.'],
    alt: ['dumbbell-shrug'],
  }),
  x('face-pull', 'Face Pull', 'shoulders', ['back', 'traps'], 'cable', 'isolation', I, {
    do: [
      'Set a rope at upper-chest to face height.',
      'Pull the rope towards the face, separating the hands and rotating the knuckles back.',
      'Return slowly to straight arms.',
    ],
    tips: ['Finish with the hands beside the ears.'],
    avoid: ['Leaning back to move more weight.'],
    alt: ['bent-over-lateral-raise', 'reverse-pec-deck'],
  }),
  x('reverse-pec-deck', 'Reverse Pec Deck', 'shoulders', ['back'], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: ['Face the pad with the handles set at shoulder height.', 'Sweep the arms back in a wide arc.', 'Return slowly until the hands meet.'],
    tips: ['Keep a small bend in the elbows.'],
    avoid: ['Pulling with the hands instead of the elbows.'],
    alt: ['bent-over-lateral-raise', 'face-pull'],
  }),

  // ---------------- Legs ----------------
  x('smith-machine-squat', 'Smith Machine Squat', 'quads', ['glutes', 'adductors'], 'smith', 'compound', C, {
    do: [
      'Set the bar on the upper back with the feet slightly in front of the bar, shoulder width apart.',
      'Unlock the bar, brace, and sit down between the heels until the thighs are at least parallel.',
      'Drive up through the whole foot to standing.',
    ],
    tips: ['Feet further forward = more glutes; closer = more quads.', 'Keep the knees tracking over the toes.'],
    avoid: ['Letting the knees cave inward.', 'Bouncing out of the bottom.'],
    variations: ['High-bar position', 'Heels-elevated Smith squat'],
    alt: ['hack-squat', 'leg-press', 'barbell-back-squat'],
  }),
  x('hack-squat', 'Hack Squat', 'quads', ['glutes', 'adductors'], 'machine', 'compound', C, {
    do: [
      'Stand on the platform with the back flat against the pad and shoulders under the pads.',
      'Release the safeties and lower until the knees are deeply bent.',
      'Press through the mid-foot back to the start without locking the knees hard.',
    ],
    tips: ['A lower foot placement emphasises the quads.', 'Control the descent for about two seconds.'],
    avoid: ['Lifting the heels off the platform.', 'Rounding the lower back off the pad at the bottom.'],
    variations: ['Narrow-stance hack squat', 'Reverse hack squat'],
    alt: ['smith-machine-squat', 'leg-press'],
  }),
  x('hip-abduction-machine', 'Machine Hip Abduction', 'glutes', [], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Sit with the pads against the outside of the knees.',
      'Push the knees apart as far as you can control.',
      'Return slowly without letting the stack touch.',
    ],
    tips: ['Leaning slightly forward targets the upper glutes more.'],
    avoid: ['Using momentum to bounce the pads apart.'],
    alt: ['cable-hip-abduction'],
  }),
  x('hip-adduction-machine', 'Machine Hip Adduction', 'adductors', [], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Sit with the pads against the inside of the knees, legs open.',
      'Squeeze the legs together until the pads meet.',
      'Open slowly back to a comfortable stretch.',
    ],
    tips: ['Set the starting width so you feel a stretch without pain.'],
    avoid: ['Letting the weight pull the legs open quickly.'],
    alt: [],
  }),
  x('romanian-deadlift', 'Romanian Deadlift', 'hamstrings', ['glutes', 'back'], 'barbell', 'compound', C, {
    difficulty: 'advanced',
    do: [
      'Stand holding the bar at hip height, feet hip-width, knees softly bent.',
      'Push the hips back and slide the bar down the thighs until you feel a strong hamstring stretch.',
      'Drive the hips forward to return to standing.',
    ],
    tips: ['Keep the bar in contact with the legs.', 'Stop where the back would have to round.'],
    avoid: ['Turning it into a squat by bending the knees more.', 'Rounding the lower back.'],
    variations: ['Dumbbell RDL', 'Smith machine RDL', 'Single-leg RDL'],
    alt: ['dumbbell-rdl', 'leg-curl'],
  }),
  x('dumbbell-rdl', 'Dumbbell Romanian Deadlift', 'hamstrings', ['glutes', 'back'], 'dumbbell', 'compound', C, {
    do: ['Hold dumbbells in front of the thighs.', 'Hinge back until the hamstrings are stretched.', 'Drive the hips forward to stand.'],
    tips: ['Keep the dumbbells close to the legs.'],
    avoid: ['Rounding the back at the bottom.'],
    alt: ['romanian-deadlift'],
  }),
  x('leg-extension', 'Leg Extension', 'quads', [], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Sit with the knee joint aligned to the machine pivot and the pad on the lower shin.',
      'Extend the legs until straight and squeeze the quads.',
      'Lower slowly to a deep knee bend.',
    ],
    tips: ['Hold the handles to keep the hips down.', 'Pause for a second at the top.'],
    avoid: ['Kicking the weight up with momentum.', 'Lifting the hips off the seat.'],
    variations: ['Single-leg extension', 'Toes-out / toes-in emphasis'],
    alt: [],
  }),
  x('leg-curl', 'Leg Curl', 'hamstrings', ['calves'], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Set the machine so the knees line up with the pivot and the pad sits above the heels.',
      'Curl the heels towards the glutes as far as possible.',
      'Lower under control to almost straight legs.',
    ],
    tips: ['Seated curls train the hamstrings in a longer position.', 'Point the toes slightly to reduce calf involvement.'],
    avoid: ['Lifting the hips (lying curl) to finish the rep.', 'Dropping the weight on the way down.'],
    variations: ['Seated leg curl', 'Lying leg curl', 'Single-leg curl'],
    alt: ['romanian-deadlift'],
  }),
  x('hip-thrust', 'Hip Thrust', 'glutes', ['hamstrings'], 'barbell', 'compound', C, {
    do: [
      'Sit with the upper back against a bench and a padded bar across the hips.',
      'Drive through the heels to lift the hips until the torso is parallel to the floor.',
      'Hold briefly with the chin tucked, then lower.',
    ],
    tips: ['Shins should be vertical at the top.', 'Tuck the pelvis slightly at lockout.'],
    avoid: ['Over-arching the lower back at the top.', 'Pushing through the toes.'],
    variations: ['Smith machine hip thrust', 'Machine hip thrust', 'Single-leg hip thrust'],
    alt: ['glute-bridge'],
  }),
  x('glute-bridge', 'Glute Bridge', 'glutes', ['hamstrings'], 'bodyweight', 'isolation', I, {
    difficulty: 'beginner',
    loadType: 'bodyweight',
    do: ['Lie on your back with knees bent.', 'Drive the hips up by squeezing the glutes.', 'Lower slowly.'],
    tips: ['Add a dumbbell on the hips to progress.'],
    avoid: ['Arching the lower back.'],
    alt: ['hip-thrust'],
  }),
  x('seated-calf-raise', 'Seated Calf Raise', 'calves', [], 'machine', 'isolation', CALF, {
    difficulty: 'beginner',
    do: [
      'Sit with the balls of the feet on the platform and the pad on the lower thighs.',
      'Lower the heels to a full stretch and pause.',
      'Rise onto the toes as high as possible and squeeze.',
    ],
    tips: ['Pause one to two seconds in the stretch to remove bounce.'],
    avoid: ['Short, bouncing reps.'],
    alt: ['standing-calf-raise'],
  }),
  x('standing-calf-raise', 'Standing Calf Raise', 'calves', [], 'machine', 'isolation', CALF, {
    difficulty: 'beginner',
    do: [
      'Stand under the shoulder pads with the balls of the feet on the step.',
      'Lower the heels to a deep stretch.',
      'Rise as high as possible on the toes, then lower slowly.',
    ],
    tips: ['Keep the knees straight but not locked.'],
    avoid: ['Bending the knees to bounce the weight.'],
    alt: ['hack-squat-calf-raise', 'seated-calf-raise'],
  }),
  x('hack-squat-calf-raise', 'Hack Squat Machine Calf Raise', 'calves', [], 'machine', 'isolation', CALF, {
    do: [
      'Stand on the hack squat platform with only the balls of the feet on the bottom edge.',
      'With straight legs, lower the heels to a stretch.',
      'Press up onto the toes and squeeze.',
    ],
    tips: ['Keep the safeties engaged where the machine allows.'],
    avoid: ['Letting the knees bend.'],
    alt: ['standing-calf-raise'],
  }),
  x('leg-press', 'Leg Press', 'quads', ['glutes', 'adductors'], 'plate-loaded', 'compound', C, {
    difficulty: 'beginner',
    do: ['Sit with feet shoulder-width on the platform.', 'Lower until the knees are deeply bent.', 'Press back up without locking the knees.'],
    tips: ['Keep the lower back on the pad.'],
    avoid: ['Letting the hips roll off the seat at the bottom.'],
    alt: ['hack-squat', 'smith-machine-squat'],
  }),
  x('barbell-back-squat', 'Barbell Back Squat', 'quads', ['glutes', 'adductors', 'back'], 'barbell', 'compound', C, {
    difficulty: 'advanced',
    do: ['Set the bar on the upper back and walk it out.', 'Brace and squat to at least parallel.', 'Drive up through the mid-foot.'],
    tips: ['Use safety pins when training alone.'],
    avoid: ['Knees caving inward.'],
    alt: ['smith-machine-squat', 'hack-squat'],
  }),
  x('bulgarian-split-squat', 'Bulgarian Split Squat', 'quads', ['glutes'], 'dumbbell', 'compound', C, {
    do: ['Rear foot on a bench, dumbbells at your sides.', 'Lower the back knee towards the floor.', 'Drive through the front foot to stand.'],
    tips: ['A longer stance shifts work to the glutes.'],
    avoid: ['Pushing off the back foot.'],
    alt: ['smith-machine-squat'],
  }),

  // ---------------- Chest ----------------
  x('incline-bench-press', 'Incline Bench Press', 'chest', ['shoulders', 'triceps'], 'barbell', 'compound', C, {
    do: [
      'Set the bench to 30–45°. Grip the bar slightly wider than shoulder width.',
      'Lower the bar to the upper chest with the elbows about 45–60° from the body.',
      'Press up and slightly back to straight arms.',
    ],
    tips: ['Retract the shoulder blades and keep the feet planted.', 'Use a spotter or safeties near failure.'],
    avoid: ['Flaring the elbows to 90°.', 'Bouncing the bar off the chest.'],
    variations: ['Incline dumbbell press', 'Smith incline press', 'Incline machine press'],
    alt: ['incline-dumbbell-press', 'machine-chest-press'],
  }),
  x('decline-bench-press', 'Decline Bench Press', 'chest', ['triceps', 'shoulders'], 'barbell', 'compound', C, {
    do: [
      'Lock the legs into the decline bench and unrack with a slightly wider-than-shoulder grip.',
      'Lower the bar to the lower chest.',
      'Press back up over the lower chest.',
    ],
    tips: ['Have a spotter help with the unrack.'],
    avoid: ['Letting the bar drift towards the neck.'],
    variations: ['Decline dumbbell press', 'Decline Smith press'],
    alt: ['flat-barbell-bench-press', 'machine-chest-press'],
  }),
  x('pec-deck-fly', 'Pec Deck Fly', 'chest', ['shoulders'], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Sit with the handles at chest height and a slight bend in the elbows.',
      'Bring the handles together in a wide arc, squeezing the chest.',
      'Open slowly to a comfortable stretch.',
    ],
    tips: ['Keep the shoulder blades pinned back.'],
    avoid: ['Letting the shoulders roll forward as the hands meet.'],
    alt: ['standing-cable-fly', 'high-to-low-cable-fly'],
  }),
  x('high-to-low-cable-fly', 'High-to-Low Cable Fly', 'chest', ['shoulders'], 'cable', 'isolation', I, {
    do: [
      'Set the pulleys high and take a split stance in the middle.',
      'Bring the handles down and together in front of the lower chest.',
      'Return along the same arc to a stretch.',
    ],
    tips: ['Lean slightly forward and keep the elbows soft.'],
    avoid: ['Turning the fly into a press by bending the elbows more.'],
    alt: ['pec-deck-fly', 'standing-cable-fly'],
  }),
  x('low-to-high-cable-fly', 'Low-to-High Cable Fly', 'chest', ['shoulders'], 'cable', 'isolation', I, {
    do: [
      'Set the pulleys low and stand in the middle.',
      'Sweep the handles up and together to upper-chest height.',
      'Lower slowly back to the start.',
    ],
    tips: ['Think about bringing the biceps towards each other.'],
    avoid: ['Shrugging the shoulders at the top.'],
    alt: ['incline-dumbbell-press'],
  }),
  x('machine-chest-press', 'Flat Machine Chest Press', 'chest', ['triceps', 'shoulders'], 'machine', 'compound', C, {
    difficulty: 'beginner',
    do: [
      'Adjust the seat so the handles line up with mid-chest.',
      'Press forward until the arms are almost straight.',
      'Return slowly until you feel a stretch across the chest.',
    ],
    tips: ['Keep the upper back against the pad.'],
    avoid: ['Letting the weight stack slam.'],
    alt: ['flat-barbell-bench-press', 'flat-dumbbell-press'],
  }),
  x('standing-cable-fly', 'Standing Cable Chest Fly', 'chest', ['shoulders'], 'cable', 'isolation', I, {
    do: [
      'Set the pulleys at shoulder height and stand in a split stance.',
      'Bring the handles together in front of the chest.',
      'Return slowly to a stretch.',
    ],
    tips: ['Keep a fixed elbow angle throughout.'],
    avoid: ['Using the body to swing the handles.'],
    alt: ['pec-deck-fly'],
  }),
  x('flat-barbell-bench-press', 'Flat Barbell Bench Press', 'chest', ['triceps', 'shoulders'], 'barbell', 'compound', C, {
    do: ['Lie with eyes under the bar.', 'Lower to mid-chest.', 'Press to straight arms.'],
    tips: ['Use safeties or a spotter.'],
    avoid: ['Lifting the hips off the bench.'],
    alt: ['machine-chest-press', 'flat-dumbbell-press'],
  }),
  x('flat-dumbbell-press', 'Flat Dumbbell Press', 'chest', ['triceps', 'shoulders'], 'dumbbell', 'compound', C, {
    do: ['Lie on a flat bench with dumbbells over the chest.', 'Lower to the sides of the chest.', 'Press back up.'],
    tips: ['Turn the palms slightly in to ease the shoulders.'],
    avoid: ['Dropping the dumbbells too deep.'],
    alt: ['machine-chest-press'],
  }),
  x('incline-dumbbell-press', 'Incline Dumbbell Press', 'chest', ['shoulders', 'triceps'], 'dumbbell', 'compound', C, {
    do: ['Set the bench to 30°.', 'Lower the dumbbells to the upper chest.', 'Press up and slightly together.'],
    tips: ['Kick the dumbbells up from the knees to start.'],
    avoid: ['Arching off the bench.'],
    alt: ['incline-bench-press'],
  }),
  x('push-up', 'Push-Up', 'chest', ['triceps', 'shoulders'], 'bodyweight', 'compound', I, {
    difficulty: 'beginner',
    loadType: 'bodyweight',
    do: ['Hands slightly wider than shoulders, body in a straight line.', 'Lower the chest to just above the floor.', 'Push back up.'],
    tips: ['Add a weight plate on the back to progress.'],
    avoid: ['Sagging hips.'],
    alt: ['machine-chest-press'],
  }),

  // ---------------- Biceps ----------------
  x('standing-dumbbell-curl', 'Standing Dumbbell Curl', 'biceps', ['forearms'], 'dumbbell', 'isolation', I, {
    difficulty: 'beginner',
    do: [
      'Stand with dumbbells at your sides, palms forward.',
      'Curl the weights up while keeping the elbows by your sides.',
      'Lower slowly to full extension.',
    ],
    tips: ['Squeeze at the top, control the bottom.'],
    avoid: ['Swinging the torso.', 'Letting the elbows drift forward.'],
    variations: ['Alternating curl', 'Supinating curl'],
    alt: ['incline-dumbbell-curl', 'cable-bicep-curl'],
  }),
  x('incline-dumbbell-curl', 'Incline Dumbbell Curl', 'biceps', ['forearms'], 'dumbbell', 'isolation', I, {
    do: [
      'Sit back on a bench set to 45–60° with arms hanging straight down.',
      'Curl the dumbbells without moving the upper arms forward.',
      'Lower fully into the stretch.',
    ],
    tips: ['Use lighter weight than standing curls; the stretch is the point.'],
    avoid: ['Lifting the shoulders off the bench.'],
    alt: ['standing-dumbbell-curl'],
  }),
  x('cable-bicep-curl', 'Cable Bicep Curl', 'biceps', ['forearms'], 'cable', 'isolation', I, {
    difficulty: 'beginner',
    do: ['Hold a straight or EZ handle at the low pulley.', 'Curl up with the elbows fixed.', 'Lower under tension.'],
    tips: ['Step back slightly so the cable pulls at the bottom.'],
    avoid: ['Leaning back to finish reps.'],
    alt: ['standing-dumbbell-curl'],
  }),
  x('dumbbell-hammer-curl', 'Dumbbell Hammer Curl', 'biceps', ['forearms'], 'dumbbell', 'isolation', I, {
    difficulty: 'beginner',
    do: ['Hold dumbbells with palms facing each other.', 'Curl up keeping the neutral grip.', 'Lower slowly.'],
    tips: ['Trains the brachialis and brachioradialis hard.'],
    avoid: ['Swinging the weights.'],
    alt: ['rope-hammer-curl'],
  }),
  x('rope-hammer-curl', 'Rope Hammer Curl', 'biceps', ['forearms'], 'cable', 'isolation', I, {
    difficulty: 'beginner',
    do: ['Hold a rope at the low pulley with a neutral grip.', 'Curl the rope up, keeping elbows pinned.', 'Lower under control.'],
    tips: ['Pull the rope ends apart slightly at the top.'],
    avoid: ['Letting the elbows move forward.'],
    alt: ['dumbbell-hammer-curl'],
  }),
  x('preacher-curl', 'Bicep Preacher Curl', 'biceps', [], 'ez-bar', 'isolation', I, {
    do: [
      'Sit with the back of the upper arms flat on the preacher pad.',
      'Curl the bar up until the forearms are nearly vertical.',
      'Lower slowly to almost full extension.',
    ],
    tips: ['Do not fully relax at the bottom; keep a little tension.'],
    avoid: ['Dropping quickly into the bottom position under load.'],
    variations: ['Machine preacher curl', 'Single-arm dumbbell preacher'],
    alt: ['cable-bicep-curl'],
  }),
  x('ez-bar-curl', 'EZ-Bar Curl', 'biceps', ['forearms'], 'ez-bar', 'isolation', C, {
    do: ['Hold the EZ-bar on the angled grips.', 'Curl up with elbows at your sides.', 'Lower to full extension.'],
    tips: ['21s: 7 bottom-half, 7 top-half, 7 full reps.'],
    avoid: ['Using the hips to swing the bar.'],
    alt: ['barbell-curl'],
  }),
  x('barbell-curl', 'Barbell Curl', 'biceps', ['forearms'], 'barbell', 'isolation', C, {
    do: ['Hold a straight bar at shoulder width, palms up.', 'Curl to the shoulders.', 'Lower slowly.'],
    tips: ['Keep the wrists neutral.'],
    avoid: ['Leaning back.'],
    alt: ['ez-bar-curl'],
  }),

  // ---------------- Forearms ----------------
  x('ez-bar-reverse-curl', 'EZ-Bar Reverse Curl', 'forearms', ['biceps'], 'ez-bar', 'isolation', I, {
    do: ['Hold the EZ-bar with an overhand grip.', 'Curl up keeping the wrists straight.', 'Lower slowly.'],
    tips: ['Use the angled part of the bar to reduce wrist strain.'],
    avoid: ['Letting the wrists bend back.'],
    alt: ['dumbbell-hammer-curl'],
  }),
  x('barbell-wrist-curl', 'Barbell Standing Front Wrist Curl', 'forearms', [], 'barbell', 'isolation', I, {
    do: [
      'Stand holding a barbell behind or in front of the thighs, palms facing forward/up.',
      'Curl the wrists up as far as possible.',
      'Lower and let the bar roll to the fingers if comfortable.',
    ],
    tips: ['Move only at the wrists.'],
    avoid: ['Bending the elbows to help.'],
    alt: ['kb-forward-wrist-curl'],
  }),
  x('barbell-reverse-wrist-curl', 'Barbell Back Wrist Curl', 'forearms', [], 'barbell', 'isolation', I, {
    do: ['Hold the bar with an overhand grip in front of the thighs.', 'Lift the backs of the hands towards you.', 'Lower slowly.'],
    tips: ['Use a light weight; the extensors are small.'],
    avoid: ['Jerking the bar up.'],
    alt: ['kb-backward-wrist-curl'],
  }),
  x('kb-forward-wrist-curl', 'Kettlebell Neutral-Grip Forward Wrist Curl', 'forearms', [], 'kettlebell', 'isolation', I, {
    do: ['Hold a kettlebell by the handle with a neutral grip, arm at your side.', 'Tilt the bell forward and up using only the wrist.', 'Return slowly.'],
    tips: ['Keep the elbow straight and still.'],
    avoid: ['Rotating the forearm.'],
    alt: ['barbell-wrist-curl'],
  }),
  x('kb-backward-wrist-curl', 'Kettlebell Neutral-Grip Backward Wrist Curl', 'forearms', [], 'kettlebell', 'isolation', I, {
    do: ['Hold the kettlebell with a neutral grip at your side.', 'Tilt the bell backwards using the wrist.', 'Return slowly.'],
    tips: ['Pair with the forward wrist curl as a superset.'],
    avoid: ['Swinging the arm.'],
    alt: ['barbell-reverse-wrist-curl'],
  }),
  x('dumbbell-wrist-twist', 'Dumbbell Wrist Twist', 'forearms', [], 'dumbbell', 'isolation', I, {
    do: [
      'Hold a dumbbell at one end with the forearm supported on your thigh or a bench.',
      'Rotate the forearm slowly from palm-down to palm-up.',
      'Rotate back under control.',
    ],
    tips: ['Moving the hand further from the weighted end makes it harder.'],
    avoid: ['Using the shoulder to rotate.'],
    alt: [],
  }),

  // ---------------- Back ----------------
  x('pull-up', 'Pull-Up', 'back', ['biceps', 'forearms'], 'bodyweight', 'compound', C, {
    loadType: 'bodyweight',
    do: [
      'Hang from the bar with an overhand grip slightly wider than shoulders.',
      'Pull the elbows down to bring the chest towards the bar.',
      'Lower to a full hang under control.',
    ],
    tips: ['Log added weight (belt/vest) in the weight field; 0 = bodyweight.', 'Start each rep by pulling the shoulders down.'],
    avoid: ['Kipping or half reps.', 'Shrugging at the top.'],
    variations: ['Neutral-grip pull-up', 'Chin-up', 'Weighted pull-up'],
    alt: ['neutral-grip-lat-pulldown', 'assisted-pull-up', 'lat-pulldown'],
  }),
  x('tbar-row-close', 'Chest-Supported T-Bar Row (Close Neutral Handle)', 'back', ['biceps', 'shoulders'], 'plate-loaded', 'compound', C, {
    do: [
      'Lie chest-down on the pad and grab the close neutral handle.',
      'Row the handle towards the lower chest, driving the elbows back.',
      'Lower to full stretch without lifting off the pad.',
    ],
    tips: ['The close grip biases the lats; keep the elbows tight.'],
    avoid: ['Lifting the chest off the pad to finish the rep.'],
    alt: ['seated-cable-row', 'one-arm-dumbbell-row'],
  }),
  x('tbar-row-wide', 'Chest-Supported T-Bar Row (Wide Handle)', 'back', ['shoulders', 'biceps', 'traps'], 'plate-loaded', 'compound', C, {
    do: [
      'On the same machine, switch to the wide overhand handle.',
      'Row with the elbows flared to about 60° from the body.',
      'Lower to a full stretch.',
    ],
    tips: ['The wide grip biases the upper back and rear delts.'],
    avoid: ['Shrugging the weight up.'],
    alt: ['bent-over-barbell-row'],
  }),
  x('neutral-grip-lat-pulldown', 'Neutral-Grip Lat Pulldown', 'back', ['biceps'], 'cable', 'compound', C, {
    difficulty: 'beginner',
    do: [
      'Sit with the thighs under the pads and hold the neutral handle.',
      'Pull the handle to the upper chest, driving the elbows down and back.',
      'Return slowly to a full stretch overhead.',
    ],
    tips: ['Lean back only slightly.'],
    avoid: ['Pulling with the hands instead of the elbows.', 'Swinging the torso.'],
    alt: ['pull-up', 'lat-pulldown'],
  }),
  x('seated-cable-row', 'Seated Cable Row', 'back', ['biceps', 'shoulders'], 'cable', 'compound', C, {
    difficulty: 'beginner',
    do: ['Sit with feet on the platform, chest tall, holding the handle.', 'Row the handle to the stomach.', 'Return to a full stretch.'],
    tips: ['Let the shoulder blades move forward in the stretch.'],
    avoid: ['Rocking back and forth with the torso.'],
    alt: ['bent-over-barbell-row', 'tbar-row-close'],
  }),
  x('bent-over-barbell-row', 'Bent-Over Barbell Row', 'back', ['biceps', 'shoulders', 'hamstrings'], 'barbell', 'compound', C, {
    difficulty: 'advanced',
    do: ['Hinge to about 45° holding the bar at arm length.', 'Row the bar to the lower ribs.', 'Lower under control.'],
    tips: ['Brace hard to keep the torso angle fixed.'],
    avoid: ['Standing up as you row.'],
    alt: ['seated-cable-row'],
  }),
  x('rope-straight-arm-pulldown', 'Rope Straight-Arm Pulldown', 'back', [], 'cable', 'isolation', I, {
    do: [
      'Set a rope at the high pulley and hinge slightly forward.',
      'With straight arms, pull the rope down to the thighs.',
      'Return slowly to overhead.',
    ],
    tips: ['Spread the rope ends at the bottom.'],
    avoid: ['Bending the elbows to turn it into a pushdown.'],
    alt: ['neutral-grip-lat-pulldown'],
  }),
  x('hyperextension', 'Hyperextension', 'back', ['glutes', 'hamstrings'], 'bodyweight', 'isolation', I, {
    difficulty: 'beginner',
    loadType: 'bodyweight',
    do: ['Set the pad just below the hip bones.', 'Lower the torso until you feel a hamstring stretch.', 'Raise to a straight line with the legs.'],
    tips: ['Hold a plate to the chest to progress; log it as added weight.'],
    avoid: ['Hyperextending past straight.'],
    alt: [],
  }),
  x('single-arm-cable-pulldown', 'Single-Arm Cable Lat Pulldown', 'back', ['biceps'], 'cable', 'compound', I, {
    do: ['Kneel or sit facing a high pulley with one handle.', 'Pull the elbow down to the side of the ribs.', 'Return to a full stretch.'],
    tips: ['Lean slightly towards the working side.'],
    avoid: ['Twisting the torso to finish.'],
    alt: ['neutral-grip-lat-pulldown'],
  }),
  x('lat-pulldown', 'Wide-Grip Lat Pulldown', 'back', ['biceps'], 'cable', 'compound', C, {
    difficulty: 'beginner',
    do: ['Grip the bar wider than shoulders.', 'Pull to the upper chest.', 'Return to a full stretch.'],
    tips: ['Drive the elbows down to the pockets.'],
    avoid: ['Pulling behind the neck.'],
    alt: ['pull-up', 'neutral-grip-lat-pulldown'],
  }),
  x('assisted-pull-up', 'Assisted Pull-Up', 'back', ['biceps'], 'machine', 'compound', C, {
    difficulty: 'beginner',
    do: ['Kneel on the assist pad.', 'Pull up until the chin clears the bar.', 'Lower fully.'],
    tips: ['Less assistance over time is progress; log the assist weight in notes.'],
    avoid: ['Half reps.'],
    alt: ['pull-up'],
  }),
  x('one-arm-dumbbell-row', 'One-Arm Dumbbell Row', 'back', ['biceps', 'shoulders'], 'dumbbell', 'compound', C, {
    do: ['Support one hand and knee on a bench.', 'Row the dumbbell to the hip.', 'Lower to a full stretch.'],
    tips: ['Pull towards the hip, not the shoulder.'],
    avoid: ['Rotating the torso open.'],
    alt: ['seated-cable-row'],
  }),

  // ---------------- Triceps ----------------
  x('vhandle-overhead-extension', 'V-Handle Overhead Cable Triceps Extension', 'triceps', [], 'cable', 'isolation', I, {
    do: [
      'Face away from a high pulley holding the V-handle behind the head.',
      'Extend the elbows to push the handle forward and up.',
      'Return slowly into a deep stretch.',
    ],
    tips: ['Keep the elbows pointing forward.', 'The overhead position trains the long head in a stretch.'],
    avoid: ['Letting the elbows flare wide.', 'Arching the lower back.'],
    alt: ['skull-crusher'],
  }),
  x('rope-pushdown', 'Rope Triceps Pushdown', 'triceps', [], 'cable', 'isolation', I, {
    difficulty: 'beginner',
    do: ['Hold the rope at the high pulley with elbows at your sides.', 'Push down and spread the rope at the bottom.', 'Return until forearms are just above parallel.'],
    tips: ['Lock the elbows in place.'],
    avoid: ['Leaning over the rope to use bodyweight.'],
    alt: ['straight-bar-pushdown'],
  }),
  x('straight-bar-pushdown', 'Straight-Bar Triceps Pushdown', 'triceps', [], 'cable', 'isolation', I, {
    difficulty: 'beginner',
    do: ['Hold the bar with an overhand grip.', 'Push down to full extension.', 'Return under control.'],
    tips: ['Keep the wrists straight.'],
    avoid: ['Elbows drifting forward.'],
    alt: ['rope-pushdown'],
  }),
  x('cable-kickback', 'Cable Triceps Kickback', 'triceps', [], 'cable', 'isolation', I, {
    do: [
      'Hinge forward holding a low cable with the upper arm parallel to the floor.',
      'Extend the elbow until the arm is straight.',
      'Return slowly without moving the upper arm.',
    ],
    tips: ['Use a cuff or grab the cable ball directly.'],
    avoid: ['Swinging the upper arm.'],
    alt: ['rope-pushdown'],
  }),
  x('reverse-grip-pushdown', 'Reverse-Grip Triceps Pushdown', 'triceps', ['forearms'], 'cable', 'isolation', I, {
    do: ['Hold a straight bar with an underhand grip.', 'Push down to full extension.', 'Return slowly.'],
    tips: ['Use a lighter weight than standard pushdowns.'],
    avoid: ['Letting the wrists bend back.'],
    alt: ['triceps-dip'],
  }),
  x('triceps-dip', 'Triceps Dip', 'triceps', ['chest', 'shoulders'], 'bodyweight', 'compound', C, {
    loadType: 'bodyweight',
    do: ['Support yourself on parallel bars with straight arms.', 'Lower until the elbows reach about 90°.', 'Press back up.'],
    tips: ['Stay upright to keep the focus on triceps. Log added weight; 0 = bodyweight.'],
    avoid: ['Dropping too deep with rounded shoulders.'],
    alt: ['reverse-grip-pushdown'],
  }),
  x('skull-crusher', 'EZ-Bar Skull Crusher', 'triceps', [], 'ez-bar', 'isolation', I, {
    do: ['Lie on a bench holding the EZ-bar over the chest.', 'Bend the elbows to lower the bar behind the head.', 'Extend back up.'],
    tips: ['Let the upper arms drift back slightly for more stretch.'],
    avoid: ['Flaring the elbows.'],
    alt: ['vhandle-overhead-extension'],
  }),
  x('close-grip-bench-press', 'Close-Grip Bench Press', 'triceps', ['chest', 'shoulders'], 'barbell', 'compound', C, {
    do: ['Grip the bar about shoulder width.', 'Lower to the lower chest with elbows tucked.', 'Press up.'],
    tips: ['Keep the wrists stacked over the elbows.'],
    avoid: ['Gripping too narrow.'],
    alt: ['triceps-dip'],
  }),

  // ---------------- Abs ----------------
  x('machine-ab-crunch', 'Machine Ab Crunch (Straight)', 'abs', [], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: ['Sit in the crunch machine holding the handles or pads.', 'Curl the ribs down towards the pelvis.', 'Return slowly.'],
    tips: ['Exhale fully at the bottom of each crunch.'],
    avoid: ['Pulling with the arms.'],
    alt: ['cable-crunch'],
  }),
  x('machine-side-crunch', 'Machine Side Crunch', 'abs', [], 'machine', 'isolation', I, {
    difficulty: 'beginner',
    do: ['Use the crunch machine with a rotated or side-bend position.', 'Crunch down and to the side.', 'Return slowly and repeat on the other side.'],
    tips: ['Log reps per side.'],
    avoid: ['Using momentum.'],
    alt: ['russian-twist'],
  }),
  x('incline-situp', 'Incline Bench Sit-Up', 'abs', [], 'bodyweight', 'isolation', I, {
    difficulty: 'beginner',
    loadType: 'bodyweight',
    do: ['Hook the feet on a decline/incline bench.', 'Curl up until the torso is upright.', 'Lower slowly.'],
    tips: ['Hold a plate to progress; log it as added weight.'],
    avoid: ['Pulling on the neck.'],
    alt: ['cable-crunch'],
  }),
  x('russian-twist', 'Russian Twist', 'abs', [], 'bodyweight', 'isolation', I, {
    difficulty: 'beginner',
    loadType: 'bodyweight',
    do: ['Sit with knees bent and lean back slightly.', 'Rotate the torso side to side.', 'Keep the chest up throughout.'],
    tips: ['Count reps per side. Hold a plate or dumbbell to progress.'],
    avoid: ['Only moving the arms.'],
    alt: ['machine-side-crunch'],
  }),
  x('cable-crunch', 'Cable Crunch', 'abs', [], 'cable', 'isolation', I, {
    do: ['Kneel facing a high pulley, rope beside the head.', 'Crunch the ribs down towards the hips.', 'Return slowly.'],
    tips: ['Keep the hips still; only the spine flexes.'],
    avoid: ['Sitting back on the heels to move the weight.'],
    alt: ['machine-ab-crunch'],
  }),
  x('hanging-knee-raise', 'Hanging Knee Raise', 'abs', [], 'bodyweight', 'isolation', I, {
    loadType: 'bodyweight',
    do: ['Hang from a bar or use a captain’s chair.', 'Raise the knees towards the chest, curling the pelvis.', 'Lower slowly without swinging.'],
    tips: ['Tilt the pelvis up at the top for full ab contraction.'],
    avoid: ['Swinging the legs.'],
    alt: ['cable-crunch'],
  }),
  x('cable-hip-abduction', 'Cable Hip Abduction', 'glutes', [], 'cable', 'isolation', I, {
    do: ['Attach a cuff at the ankle on a low pulley.', 'Raise the leg out to the side.', 'Return slowly.'],
    tips: ['Hold the machine for balance.'],
    avoid: ['Leaning the torso away.'],
    alt: ['hip-abduction-machine'],
  }),

  // ---------------- Cardio ----------------
  x('cardio-treadmill', 'Treadmill', 'cardio', [], 'cardio-machine', 'cardio', [10, 20], {
    difficulty: 'beginner',
    loadType: 'duration',
    do: ['Warm up for 2–3 minutes at a slow pace.', 'Hold a steady pace you can sustain for the session.', 'Cool down for the last 2 minutes.'],
    tips: ['Log distance, speed and incline for better tracking.'],
    avoid: ['Holding the handrails at high incline.'],
  }),
  x('cardio-incline-walk', 'Incline Walking', 'cardio', [], 'cardio-machine', 'cardio', [10, 20], {
    difficulty: 'beginner',
    loadType: 'duration',
    do: ['Set an incline of 8–12% and a brisk walking speed.', 'Walk with an upright posture.', 'Keep a steady effort.'],
    tips: ['Low-impact and easy to recover from after lifting.'],
    avoid: ['Leaning on the handrails.'],
  }),
  x('cardio-cycling', 'Stationary Cycling', 'cardio', [], 'cardio-machine', 'cardio', [10, 20], {
    difficulty: 'beginner',
    loadType: 'duration',
    do: ['Adjust the seat to hip height.', 'Pedal at a steady cadence.', 'Increase resistance to raise effort.'],
    tips: ['Good choice after heavy leg days if knees allow.'],
    avoid: ['Seat too low.'],
  }),
  x('cardio-elliptical', 'Elliptical', 'cardio', [], 'cardio-machine', 'cardio', [10, 20], {
    difficulty: 'beginner',
    loadType: 'duration',
    do: ['Step on and start at low resistance.', 'Keep a smooth stride.', 'Raise resistance gradually.'],
    tips: ['Use the handles to involve the upper body.'],
    avoid: ['Leaning heavily on the handles.'],
  }),
  x('cardio-stair-climber', 'Stair Climber', 'cardio', [], 'cardio-machine', 'cardio', [10, 20], {
    loadType: 'duration',
    do: ['Start slow and find a rhythm.', 'Step with the whole foot.', 'Stay upright.'],
    tips: ['Lightly touch the rails for balance only.'],
    avoid: ['Hanging on the rails.'],
  }),
];

export const EXERCISE_BY_KEY = Object.fromEntries(EXERCISES.map((e) => [e.key, e]));
