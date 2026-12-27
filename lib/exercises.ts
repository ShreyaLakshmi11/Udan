import type { Lang, SpokenLang } from "./lang";
import type { CatalogExercise, Equipment, MuscleGroup, Pattern } from "./types";
import type { Difficulty } from "./difficulty";

/**
 * The exercise catalog.
 *
 * One entry per exercise: its name in every language Udan can speak, the three
 * English steps shown on the card (setup, movement, the one mistake to avoid),
 * and the facts the session logic needs.
 *
 * The spoken coaching cue is not here: it comes from the movement family
 * (pattern) in lib/lines.ts, so a squat is cued the same way whether it is a
 * goblet squat or a bodyweight squat, in whichever language she picked.
 *
 * Adding a language: add a column to every name below, plus a column in
 * lib/lines.ts. Nothing in the session logic changes.
 */

type Names = Record<SpokenLang, string>;
type Steps = { setup: string; move: string; avoid: string };

function ex(
  id: string,
  names: [string, string, string, string, string],
  group: MuscleGroup,
  equipment: Equipment,
  pattern: Pattern,
  joints: string[],
  why: string,
  steps: [string, string, string],
): CatalogExercise {
  const [ta, hi, te, kn, ml] = names;
  const [setup, move, avoid] = steps;
  return {
    id,
    name: { ta, hi, te, kn, ml },
    group,
    equipment,
    pattern,
    joints,
    why_en: why,
    steps: { setup, move, avoid },
  };
}

export const CATALOG: CatalogExercise[] = [
  // ---------- legs ----------
  ex("bodyweight_squat",
    ["பாடிவெயிட் ஸ்குவாட்", "बॉडीवेट स्क्वाट", "బాడీవెయిట్ స్క్వాట్", "ಬಾಡೀವೇಟ್ ಸ್ಕ್ವಾಟ್", "ബോഡിവെയ്റ്റ് സ്ക്വാട്ട്"],
    "legs", "none", "squat", ["knee", "hip"],
    "Quads and glutes together. A good warm-up.",
    ["Feet shoulder width, toes slightly out.", "Push your hips back and sit down, then stand tall.", "Knees caving inward."]),
  ex("goblet_squat",
    ["கோப்லெட் ஸ்குவாட்", "गोब्लेट स्क्वाट", "గోబ్లెట్ స్క్వాట్", "ಗೋಬ್ಲೆಟ್ ಸ್ಕ್ವಾಟ್", "ഗോബ്ലെറ്റ് സ്ക്വാട്ട്"],
    "legs", "dumbbell", "squat", ["knee", "hip"],
    "Holding the weight at your chest keeps your back upright.",
    ["Hold one dumbbell upright against your chest.", "Sit down between your knees, elbows inside them.", "Letting the chest drop forward."]),
  ex("leg_press",
    ["லெக் பிரஸ்", "लेग प्रेस", "లెగ్ ప్రెస్", "ಲೆಗ್ ಪ್ರೆಸ್", "ലെഗ് പ്രസ്"],
    "legs", "machine", "squat", ["knee"],
    "Loads your legs without loading your back.",
    ["Feet flat on the platform, back against the pad.", "Lower until your knees reach 90 degrees, press back up.", "Locking the knees at the top."]),
  ex("romanian_deadlift",
    ["ருமேனியன் டெட்லிஃப்ட்", "रोमानियन डेडलिफ्ट", "రొమేనియన్ డెడ్‌లిఫ్ట్", "ರೊಮೇನಿಯನ್ ಡೆಡ್‌ಲಿಫ್ಟ್", "റൊമാനിയൻ ഡെഡ്‌ലിഫ്റ്റ്"],
    "legs", "barbell", "hinge", ["back", "hip"],
    "The best builder for hamstrings.",
    ["Stand tall, bar against your thighs, back flat.", "Push your hips back and slide the bar down your legs.", "Rounding the lower back."]),
  ex("hip_thrust",
    ["ஹிப் த்ரஸ்ட்", "हिप थ्रस्ट", "హిప్ త్రస్ట్", "ಹಿಪ್ ಥ್ರಸ್ಟ್", "ഹിപ്പ് ത്രസ്റ്റ്"],
    "legs", "barbell", "hinge", ["hip"],
    "Nothing beats it for glute strength.",
    ["Upper back on a bench, bar over your hips.", "Drive your hips up and squeeze for a second.", "Overarching the lower back at the top."]),
  ex("walking_lunge",
    ["வாக்கிங் லஞ்ச்", "वॉकिंग लंज", "వాకింగ్ లంజ్", "ವಾಕಿಂಗ್ ಲಂಜ್", "വാക്കിംഗ് ലഞ്ച്"],
    "legs", "dumbbell", "lunge", ["knee", "hip"],
    "Single-leg balance and thigh strength at once.",
    ["Dumbbells at your sides, stand tall.", "Step forward and drop the back knee toward the floor.", "Letting the front knee shoot past the toes."]),
  ex("calf_raise",
    ["காஃப் ரைஸ்", "काफ रेज़", "కాఫ్ రైజ్", "ಕಾಫ್ ರೈಸ್", "കാൽഫ് റെയ്സ്"],
    "legs", "machine", "calf", ["ankle"],
    "Calf strength that carries into running.",
    ["Balls of the feet on the platform, heels free.", "Rise onto your toes, pause, lower slowly.", "Bouncing at the bottom."]),
  ex("leg_curl",
    ["லெக் கர்ல்", "लेग कर्ल", "లెగ్ కర్ల్", "ಲೆಗ್ ಕರ್ಲ್", "ലെഗ് കർൾ"],
    "legs", "machine", "hinge", ["knee"],
    "Isolates the hamstring.",
    ["Pad just above the heels, knees off the edge.", "Curl your heels toward your glutes.", "Swinging the weight with momentum."]),
  ex("glute_bridge",
    ["குளூட் பிரிட்ஜ்", "ग्लूट ब्रिज", "గ్లూట్ బ్రిడ్జ్", "ಗ್ಲೂಟ್ ಬ್ರಿಡ್ಜ್", "ഗ്ലൂട്ട് ബ്രിഡ്ജ്"],
    "legs", "none", "hinge", ["hip"],
    "Back-friendly glute work.",
    ["Lie on your back, knees bent, feet flat.", "Lift your hips until knees, hips and shoulders line up.", "Arching the lower back instead of using the glutes."]),

  // ---------- push ----------
  ex("bench_press",
    ["பெஞ்ச் பிரஸ்", "बेंच प्रेस", "బెంచ్ ప్రెస్", "ಬೆಂಚ್ ಪ್ರೆಸ್", "ബെഞ്ച് പ്രസ്"],
    "push", "barbell", "press", ["chest", "shoulder"],
    "The base for chest and shoulders.",
    ["Feet planted, shoulder blades squeezed together.", "Lower the bar to your chest, press back up.", "Flaring the elbows straight out to the sides."]),
  ex("dumbbell_press",
    ["டம்பெல் பெஞ்ச் பிரஸ்", "डम्बल बेंच प्रेस", "డంబెల్ బెంచ్ ప్రెస్", "ಡಂಬೆಲ್ ಬೆಂಚ್ ಪ್ರೆಸ್", "ഡംബെൽ ബെഞ്ച് പ്രസ്"],
    "push", "dumbbell", "press", ["chest", "shoulder"],
    "Free hands, deeper stretch in the chest.",
    ["Lie flat, dumbbells over your chest.", "Lower until they touch your chest, press up.", "Letting the wrists roll back."]),
  ex("incline_db_press",
    ["இன்க்லைன் டம்பெல் பிரஸ்", "इनक्लाइन डम्बल प्रेस", "ఇన్‌క్లైన్ డంబెల్ ప్రెస్", "ಇನ್‌ಕ್ಲೈನ್ ಡಂಬೆಲ್ ಪ್ರೆಸ್", "ഇൻക്ലൈൻ ഡംബെൽ പ്രസ്"],
    "push", "dumbbell", "press", ["chest", "shoulder"],
    "This one is for the upper chest.",
    ["Set the bench to 30 degrees.", "Press up and slightly back over the shoulders.", "Setting the bench too steep, which turns it into a shoulder press."]),
  ex("pushup",
    ["புஷ்-அப்", "पुश-अप", "పుష్-అప్", "ಪುಶ್-ಅಪ್", "പുഷ്-അപ്പ്"],
    "push", "none", "press", ["chest", "shoulder"],
    "Anywhere, and it hits chest and core.",
    ["Hands under the shoulders, body in one line.", "Lower your chest to a fist off the floor, press up.", "Hips sagging or sticking up."]),
  ex("shoulder_press",
    ["ஷோல்டர் பிரஸ்", "शोल्डर प्रेस", "షోల్డర్ ప్రెస్", "ಶೋಲ್ಡರ್ ಪ್ರೆಸ್", "ഷോൾഡർ പ്രസ്"],
    "push", "dumbbell", "press", ["shoulder"],
    "Shoulder strength for anything overhead.",
    ["Sit or stand tall, dumbbells at shoulder height.", "Press overhead until the arms are straight.", "Leaning back to force the weight up."]),
  ex("lateral_raise",
    ["லேட்டரல் ரைஸ்", "लेटरल रेज़", "లేటరల్ రైజ్", "ಲ್ಯಾಟರಲ್ ರೈಸ್", "ലാറ്ററൽ റെയ്സ്"],
    "push", "dumbbell", "raise", ["shoulder"],
    "Shoulder width, and it shows.",
    ["Stand tall, small bend in the elbows.", "Lift out to the sides to shoulder height.", "Swinging the weights up with your body."]),
  ex("cable_fly",
    ["கேபிள் ஃப்ளை", "केबल फ्लाई", "కేబుల్ ఫ్లై", "ಕೇಬಲ್ ಫ್ಲೈ", "കേബിൾ ഫ്ലൈ"],
    "push", "cable", "press", ["chest"],
    "Stretches and squeezes the chest.",
    ["One handle in each hand, step forward, slight lean.", "Bring your hands together in front of your chest.", "Bending the elbows into a press."]),
  ex("tricep_pushdown",
    ["ட்ரைசெப்ஸ் புஷ்டவுன்", "ट्राइसेप्स पुशडाउन", "ట్రైసెప్స్ పుష్‌డౌన్", "ಟ್ರೈಸೆಪ್ಸ್ ಪುಶ್‌ಡೌನ್", "ട്രൈസെപ്സ് പുഷ്‌ഡൗൺ"],
    "push", "cable", "press", ["elbow"],
    "Builds the back of the arm.",
    ["Elbows pinned to your sides, rope in hand.", "Push down until the arms are straight.", "Letting the elbows drift forward."]),
  ex("overhead_tricep",
    ["ஓவர்ஹெட் ட்ரைசெப்ஸ்", "ओवरहेड ट्राइसेप्स", "ఓవర్‌హెడ్ ట్రైసెప్స్", "ಓವರ್‌ಹೆಡ್ ಟ್ರೈಸೆಪ್ಸ್", "ഓവർഹെഡ് ട്രൈസെപ്സ്"],
    "push", "dumbbell", "press", ["elbow"],
    "Works the triceps in a stretched position.",
    ["One dumbbell overhead in both hands.", "Lower it behind your head, then straighten.", "Elbows flaring wide."]),

  // ---------- pull ----------
  ex("lat_pulldown",
    ["லேட் புல்டவுன்", "लैट पुलडाउन", "ల్యాట్ పుల్‌డౌన్", "ಲ್ಯಾಟ್ ಪುಲ್‌ಡೌನ್", "ലാറ്റ് പുൾഡൗൺ"],
    "pull", "machine", "pull", ["back", "shoulder"],
    "Back width, the V shape.",
    ["Grip slightly wider than shoulders, chest up.", "Pull the bar to your chest, elbows down.", "Leaning back and using body weight."]),
  ex("barbell_row",
    ["பார்பெல் ரோ", "बारबेल रो", "బార్‌బెల్ రో", "ಬಾರ್‌ಬೆಲ್ ರೋ", "ബാർബെൽ റോ"],
    "pull", "barbell", "pull", ["back"],
    "Back thickness and spine support.",
    ["Hinge forward, back flat, bar hanging.", "Pull the bar to your belly, elbows back.", "Yanking with the lower back."]),
  ex("seated_cable_row",
    ["சீட்டட் கேபிள் ரோ", "सीटेड केबल रो", "సీటెడ్ కేబుల్ రో", "ಸೀಟೆಡ್ ಕೇಬಲ್ ರೋ", "സീറ്റഡ് കേബിൾ റോ"],
    "pull", "cable", "pull", ["back"],
    "Good for the middle of your back.",
    ["Sit tall, knees soft, handle in both hands.", "Pull to your stomach, squeeze the shoulder blades.", "Rocking your torso back and forth."]),
  ex("bicep_curl",
    ["பைசெப்ஸ் கர்ல்", "बाइसेप कर्ल", "బైసెప్ కర్ల్", "ಬೈಸೆಪ್ ಕರ್ಲ್", "ബൈസെപ്പ് കർൾ"],
    "pull", "dumbbell", "curl", ["elbow"],
    "Builds the front of the arm.",
    ["Stand tall, palms forward, elbows at your sides.", "Curl up, lower slowly.", "Swinging the elbows forward."]),
  ex("hammer_curl",
    ["ஹேமர் கர்ல்", "हैमर कर्ल", "హామర్ కర్ల్", "ಹ್ಯಾಮರ್ ಕರ್ಲ್", "ഹാമർ കർൾ"],
    "pull", "dumbbell", "curl", ["elbow"],
    "Works the side of the arm.",
    ["Palms facing each other, elbows in.", "Curl up without turning the wrist.", "Using the shoulders to lift."]),
  ex("face_pull",
    ["ஃபேஸ் புல்", "फेस पुल", "ఫేస్ పుల్", "ಫೇಸ್ ಪುಲ್", "ഫേസ് പുൾ"],
    "pull", "cable", "pull", ["shoulder"],
    "Shoulder health. Important if you bench.",
    ["Rope at face height, step back to load it.", "Pull the rope apart toward your face, elbows high.", "Shrugging the shoulders up."]),

  // ---------- core ----------
  ex("plank",
    ["பிளாங்க்", "प्लैंक", "ప్లాంక్", "ಪ್ಲ್ಯಾಂಕ್", "പ്ലാങ്ക്"],
    "core", "none", "core", ["core"],
    "Core stability, the base of every lift.",
    ["Forearms down, elbows under the shoulders.", "Brace your abs and hold one straight line.", "Hips dropping or hiking up."]),
  ex("leg_raise",
    ["லெக் ரைஸ்", "लेग रेज़", "లెగ్ రైజ్", "ಲೆಗ್ ರೈಸ್", "ലെഗ് റെയ്സ്"],
    "core", "none", "core", ["core"],
    "Works the lower abs.",
    ["Lie flat, hands under your hips.", "Lift straight legs to 90 degrees, lower slowly.", "Letting the lower back arch off the floor."]),
  ex("dead_bug",
    ["டெட் பக்", "डेड बग", "డెడ్ బగ్", "ಡೆಡ್ ಬಗ್", "ഡെഡ് ബഗ്"],
    "core", "none", "core", ["core"],
    "Core control, and kind to your back.",
    ["Lie on your back, arms and knees up.", "Lower the opposite arm and leg, return, swap.", "Letting the back lift off the floor."]),
  ex("russian_twist",
    ["ரஷ்யன் ட்விஸ்ட்", "रशियन ट्विस्ट", "రష్యన్ ట్విస్ట్", "ರಶಿಯನ್ ಟ್ವಿಸ್ಟ್", "റഷ്യൻ ട്വിസ്റ്റ്"],
    "core", "none", "core", ["core"],
    "Works the sides of your waist.",
    ["Sit, lean back slightly, feet light.", "Turn your ribs side to side, slowly.", "Flinging your arms for speed."]),

  // ---------- full body ----------
  ex("treadmill_walk",
    ["ட்ரெட்மில் வாக்", "ट्रेडमिल वॉक", "ట్రెడ్‌మిల్ వాక్", "ಟ್ರೆಡ್‌ಮಿಲ್ ವಾಕ್", "ട്രെഡ്മിൽ വാക്ക്"],
    "full", "machine", "cardio", ["knee"],
    "Warm-up or cool-down.",
    ["Start at an easy pace.", "Walk five minutes, arms relaxed.", "Holding the rails and leaning."]),
  ex("burpee",
    ["பர்பி", "बर्पी", "బర్పీ", "ಬರ್ಪಿ", "ബർപ്പി"],
    "full", "none", "cardio", ["knee", "shoulder"],
    "Whole body and lungs together.",
    ["Stand, then crouch with hands down.", "Jump the feet back, then forward, and stand.", "Rushing before the form is clean."]),
];

const byId = new Map<string, CatalogExercise>(CATALOG.map((e) => [e.id, e]));

export function getExercise(id: string): CatalogExercise | undefined {
  return byId.get(id);
}

export function nameIn(ex: CatalogExercise, lang: Lang): string {
  if (lang === "en") return nameEn(ex);
  return ex.name[lang] ?? ex.name.ta;
}

/**
 * Alternatives for a swap: same movement family, never one already used, and
 * never one that loads a joint she just said hurts.
 */
export function alternativesFor(
  current: CatalogExercise,
  excludeIds: string[],
  avoidJoints: string[] = [],
): CatalogExercise[] {
  const samePattern = CATALOG.filter(
    (e) =>
      e.id !== current.id &&
      !excludeIds.includes(e.id) &&
      !avoidJoints.some((j) => e.joints.includes(j)) &&
      (e.pattern === current.pattern || e.group === current.group),
  );
  if (samePattern.length > 0) return samePattern;
  return CATALOG.filter(
    (e) => e.id !== current.id && !excludeIds.includes(e.id) && !avoidJoints.some((j) => e.joints.includes(j)),
  );
}

/** Compact catalog listing for prompts: id, group, equipment, joints. */
/**
 * How hard an exercise is to do well.
 *
 * The level is about the movement, not the person: a barbell row needs a hinge
 * and a brace a first-month lifter has not built yet, while a machine row does
 * the balancing for her. Anything not named here takes its level from its
 * equipment, which is a fair proxy: bodyweight and machines are the entry, free
 * weights are the step up, a barbell is the top.
 */
const EXERCISE_LEVEL: Record<string, Difficulty> = {
  barbell_row: "advanced",
  romanian_deadlift: "advanced",
  deadlift: "advanced",
  barbell_squat: "advanced",
  overhead_press: "advanced",
  pullup: "advanced",
  dip: "advanced",
  hip_thrust: "intermediate",
  goblet_squat: "intermediate",
  dumbbell_press: "intermediate",
  shoulder_press: "intermediate",
  walking_lunge: "intermediate",
  lateral_raise: "intermediate",
  bicep_curl: "intermediate",
  face_pull: "intermediate",
  pushup: "beginner",
  russian_twist: "intermediate",
};

const RANK: Record<Difficulty, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** Movements that are held for a time, not counted in reps. */
const HOLD_IDS = new Set([
  "plank",
  "side_plank",
  "wall_sit",
  "hollow_hold",
  "farmers_carry",
  "dead_hang",
]);

export function unitFor(id: string): "reps" | "sec" {
  return HOLD_IDS.has(id) ? "sec" : "reps";
}

export function levelOf(id: string): Difficulty {
  const named = EXERCISE_LEVEL[id];
  if (named) return named;
  const found = getExercise(id);
  if (!found) return "beginner";
  if (found.equipment === "barbell") return "advanced";
  if (found.equipment === "dumbbell") return "intermediate";
  return "beginner";
}

/** True when this movement belongs at, or below, the level she trains at. */
export function fitsLevel(id: string, level: Difficulty): boolean {
  return RANK[levelOf(id)] <= RANK[level];
}

export function catalogForPrompt(level?: Difficulty): string {
  const list = level ? CATALOG.filter((e) => fitsLevel(e.id, level)) : CATALOG;
  return list
    .map((e) => `${e.id} | ${e.group} | ${e.equipment} | level:${levelOf(e.id)} | joints:${e.joints.join(",")}`)
    .join("\n");
}

/** English names, shown on screen. */
const NAME_EN: Record<string, string> = {
  bodyweight_squat: "Bodyweight squat",
  goblet_squat: "Goblet squat",
  leg_press: "Leg press",
  romanian_deadlift: "Romanian deadlift",
  hip_thrust: "Hip thrust",
  walking_lunge: "Walking lunge",
  calf_raise: "Calf raise",
  leg_curl: "Leg curl",
  glute_bridge: "Glute bridge",
  bench_press: "Bench press",
  dumbbell_press: "Dumbbell bench press",
  incline_db_press: "Incline dumbbell press",
  pushup: "Push-up",
  shoulder_press: "Shoulder press",
  lateral_raise: "Lateral raise",
  cable_fly: "Cable fly",
  tricep_pushdown: "Tricep pushdown",
  overhead_tricep: "Overhead tricep extension",
  lat_pulldown: "Lat pulldown",
  barbell_row: "Barbell row",
  seated_cable_row: "Seated cable row",
  bicep_curl: "Bicep curl",
  hammer_curl: "Hammer curl",
  face_pull: "Face pull",
  plank: "Plank",
  leg_raise: "Leg raise",
  dead_bug: "Dead bug",
  russian_twist: "Russian twist",
  treadmill_walk: "Treadmill walk",
  burpee: "Burpee",
};

export function nameEn(ex: CatalogExercise): string {
  return NAME_EN[ex.id] ?? ex.id.replace(/_/g, " ");
}

export const GROUP_EN: Record<string, string> = {
  legs: "Legs",
  push: "Chest & shoulders",
  pull: "Back & arms",
  core: "Core",
  full: "Full body",
};
