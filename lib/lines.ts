import { DEFAULT_LANG, langOption, type Lang, type SpokenLang } from "./lang";

/**
 * Every line the coach says, written once per language.
 *
 *   en   - what the screen shows (always English)
 *   line - the spoken version in the language she picked
 *
 * Templates use {placeholders}. Adding a language means adding one column to
 * SPOKEN and one to PATTERN_CUE; nothing else in the app has to change.
 */

export interface Line {
  en: string;
  ta: string;
}

export type LineKey =
  | "intro"
  | "nextSet"
  | "sessionDone"
  | "skip"
  | "skipLast"
  | "finish"
  | "pain"
  | "swap"
  | "repeat"
  | "logged"
  | "chat"
  | "paused"
  | "resumed"
  | "nextExercise"
  | "timeUp"
  | "startSet"
  | "greeting"
  | "helloSession"
  | "loggedWeight"
  | "loggedReps"
  | "undone"
  | "backOne"
  | "restarted"
  | "setsLeft"
  | "timeLeft"
  | "askWeight"
  | "sameAgain"
  | "adjusted";

/**
 * Mid-set lines. One clause each, said between reps rather than instead of
 * them: a coach in the room does not give a speech at 70 kilos.
 */
export const MOTIVATION: Record<Lang, string[]> = {
  en: [
    "Two more. Stay tight.",
    "Halfway.",
    "Breathe out.",
    "Good. Keep going.",
    "Last two.",
    "Same speed. No rush.",
  ],
  ta: [
    "இன்னும் ரெண்டு. இறுக்கமா இருங்க.",
    "பாதி ஆயிடுச்சு.",
    "மூச்சு விடுங்க.",
    "நல்லா இருக்கு. தொடருங்க.",
    "கடைசி ரெண்டு.",
    "வேகம் அவசியம் இல்ல.",
  ],
  hi: [
    "Do aur. Tight rakho.",
    "Aadha ho gaya.",
    "Saans chhodo.",
    "Achha ja raha hai.",
    "Aakhri do.",
    "Raftaar mat badhao.",
  ],
  te: [
    "Inka rendu. Gattiga undandi.",
    "Sagam aipoyindi.",
    "Goota teesukondi.",
    "Baagundi. Continue cheyandi.",
    "Chivari rendu.",
    "Vegam akkarledu.",
  ],
  kn: [
    "Innu eradu. Gatti iri.",
    "Ardha aaytu.",
    "Usir eledu.",
    "Chennagi ide. Munde saagisi.",
    "Kone eradu.",
    "Vega beda.",
  ],
  ml: [
    "Ini randu. Muttichu nilkkuka.",
    "Pakuthi aayi.",
    "Shwasam edukkan.",
    "Nannayi pokunnu.",
    "Avasana randu.",
    "Vegam venda.",
  ],
};

/** One line that is never the one just said. */
export function motivationLine(lang: Lang, avoid: string | null): string {
  const pool = MOTIVATION[lang] ?? MOTIVATION.en;
  const options = pool.filter((l) => l !== avoid);
  return options[Math.floor(Math.random() * options.length)] ?? pool[0];
}

const EN: Record<LineKey, string> = {
  intro: '{title}. First up: {ex}. {sets} sets of {reps}. Say "ready" when you are set.',
  nextSet: "Rest over. {ex}, set {set} of {sets}, {reps}. Ready?",
  sessionDone: "Session done. Good work!",
  skip: "No problem, we skip {ex}. On to the next exercise.",
  skipLast: "No problem, we skip the last one. That's the session done.",
  finish: "Okay, that's today. Good work. Go rest.",
  pain: "Stop that movement. Don't push through pain. We'll swap it for something safe.",
  swap: "Sure, swapping that exercise.",
  repeat: "Right now: {ex}, {reps}.",
  logged: "{reps}. Nice. Rest up.",
  chat: "Got it. Ready for the next set? Tell me the reps when you're done.",
  paused: "Timer paused. Say go when you're ready.",
  resumed: "Timer running. Go.",
  nextExercise: "Moving on to the next exercise.",
  timeUp: "Time's up. Tell me your {unit}.",
  startSet: "Timer started. Go.",
  greeting: "Hello {name}. Good to see you. Ready to train?",
  helloSession: "{name}, {hello}. {title}. Say ready when you are set.",
  loggedWeight: "{weight} kilos, {reps}. Logged.",
  loggedReps: "{reps}. Logged.",
  undone: "Taken back. {set} of {sets} again.",
  backOne: "Back to {ex}, set {set}.",
  restarted: "Restarting {ex}. Set one.",
  setsLeft: "{sets} sets left here.",
  timeLeft: "{time} left.",
  askWeight: "Last set was {weight} kilos.",
  sameAgain: "Same again. {weight} kilos, {reps}.",
  adjusted: "{weight} kilos now. {reps}.",
};

const SPOKEN: Record<SpokenLang, Record<LineKey, string>> = {
  ta: {
    intro: "{title}. முதல் எக்ஸர்சைஸ் {ex}. {sets} செட், {reps}. ரெடியா?",
    nextSet: "ரெஸ்ட் முடிஞ்சது. {ex}, {set} வது செட், {reps}. ரெடியா?",
    sessionDone: "செஷன் முடிஞ்சது. நல்ல வேலை!",
    skip: "பரவாயில்ல, {ex} விட்டுடுவோம். அடுத்த எக்ஸர்சைஸ் போகலாம்.",
    skipLast: "சரி, கடைசி ஒன்னு விட்டுடுவோம். செஷன் முடிஞ்சது.",
    finish: "சரி, இன்னிக்கு இவ்ளோ தான். நல்ல வேலை, ரெஸ்ட் எடுங்க.",
    pain: "நிறுத்துங்க, அந்த மூவ்மென்ட் வேண்டாம். வலி இருக்கும்போது தள்ளக்கூடாது. வேற எக்ஸர்சைஸ் மாத்திடலாம்.",
    swap: "சரி, வேற எக்ஸர்சைஸ் போடுறேன்.",
    repeat: "இப்போ {ex}, {reps}. செய்யுங்க.",
    logged: "{reps}, சூப்பர். ரெஸ்ட் எடுங்க.",
    chat: "சரி. அடுத்த செட் ரெடியா? ரெப் முடிஞ்சா எண்ணை சொல்லுங்க.",
    paused: "டைமர் நிறுத்திட்டேன். ரெடியா னா சொல்லுங்க.",
    resumed: "டைமர் ஓடுது. போங்க.",
    nextExercise: "அடுத்த எக்ஸர்சைஸ் போகலாம்.",
    timeUp: "டைம் முடிஞ்சது. {unit} எண்ணை சொல்லுங்க.",
    startSet: "டைமர் ஆரம்பிச்சது. போங்க.",
    greeting: "வணக்கம் {name}. நல்லா இருக்கீங்களா? ட்ரெய்னிங் ரெடியா?",
    helloSession: "{name}, {hello}. {title}. ரெடியா? 'ரெடி' சொல்லுங்க.",
    loggedWeight: "{weight} கிலோ, {reps}. லாக் ஆச்சு.",
    loggedReps: "{reps}. லாக் ஆச்சு.",
    undone: "வாபஸ் எடுத்துட்டேன். {set} வது செட், மறுபடியும்.",
    backOne: "{ex}, {set} வது செட். போங்க.",
    restarted: "{ex} ரீஸ்டார்ட். முதல் செட்.",
    setsLeft: "இங்க {sets} செட் பாக்கி.",
    timeLeft: "{time} பாக்கி.",
    askWeight: "கடைசி செட் {weight} கிலோ.",
    sameAgain: "அதே தான். {weight} கிலோ, {reps}.",
    adjusted: "இப்போ {weight} கிலோ. {reps}.",
  },
  hi: {
    intro: "{title}. Pehla exercise {ex}. {sets} set, {reps}. Ready ho?",
    nextSet: "Rest khatam. {ex}, {set} set, {reps}. Ready?",
    sessionDone: "Session khatam. Bahut badhiya!",
    skip: "Koi baat nahi, {ex} chhod dete hain. Agla exercise.",
    skipLast: "Theek hai, aakhri wala chhod dete hain. Session khatam.",
    finish: "Theek hai, aaj itna hi. Bahut badhiya, aaram karo.",
    pain: "Woh movement band karo. Dard ke saath zabardasti mat karo. Doosra exercise le lete hain.",
    swap: "Theek hai, doosra exercise lagata hoon.",
    repeat: "Abhi {ex}, {reps}.",
    logged: "{reps}, badhiya. Rest karo.",
    chat: "Samajh gaya. Agla set ready? Rep ho jayein to number batao.",
    paused: "Timer roka. Ready ho to bolo.",
    resumed: "Timer chal raha hai. Chalo.",
    nextExercise: "Ab agla exercise.",
    timeUp: "Time ho gaya. {unit} batao.",
    startSet: "Timer chalu. Chalo.",
    greeting: "Namaste {name}. Kaise ho? Training ready hai?",
    helloSession: "{name}, {hello}. {title}. Taiyaar ho to 'ready' bolo.",
    loggedWeight: "{weight} kilo, {reps}. Log ho gaya.",
    loggedReps: "{reps}. Log ho gaya.",
    undone: "Wapas le liya. {set} set, phir se.",
    backOne: "{ex}, {set} set. Chalo.",
    restarted: "{ex} restart. Pehla set.",
    setsLeft: "Yahan {sets} set baaki.",
    timeLeft: "{time} baaki.",
    askWeight: "Pichla set {weight} kilo tha.",
    sameAgain: "Wahi. {weight} kilo, {reps}.",
    adjusted: "Ab {weight} kilo. {reps}.",
  },
  te: {
    intro: "{title}. Modati exercise {ex}. {sets} set, {reps}. Ready aa?",
    nextSet: "Rest aipoindi. {ex}, {set} set, {reps}. Ready aa?",
    sessionDone: "Session aipoindi. Chala bagundi!",
    skip: "Parvaledu, {ex} vadilestam. Taruvata exercise ki veldam.",
    skipLast: "Sare, chivari di vadilestam. Session aipoindi.",
    finish: "Sare, eeroju intha varake. Chala bagundi, rest teesukondi.",
    pain: "Aa movement aapesi. Noppi unte nokkakandi. Vere exercise chesukundam.",
    swap: "Sare, vere exercise pedutunna.",
    repeat: "Ippudu {ex}, {reps}.",
    logged: "{reps}, super. Rest teesukondi.",
    chat: "Sare. Taruvata set ready aa? Rep ayyaka number cheppandi.",
    paused: "Timer aapesa. Ready ayithe cheppandi.",
    resumed: "Timer nadustundi. Podayandi.",
    nextExercise: "Ippudu taruvata exercise ki veldam.",
    timeUp: "Time aipoindi. {unit} cheppandi.",
    startSet: "Timer start. Podayandi.",
    greeting: "Namaskaram {name}. Baagunnara? Training ready aa?",
    helloSession: "{name}, {hello}. {title}. Ready aithey 'ready' cheppandi.",
    loggedWeight: "{weight} kilo, {reps}. Log ayyindi.",
    loggedReps: "{reps}. Log ayyindi.",
    undone: "Vennakki teesukunna. {set} set, malli.",
    backOne: "{ex}, {set} set. Podayandi.",
    restarted: "{ex} restart. Modati set.",
    setsLeft: "Ikkada {sets} set migilayi.",
    timeLeft: "{time} migilayi.",
    askWeight: "Chivari set {weight} kilo.",
    sameAgain: "Adhe. {weight} kilo, {reps}.",
    adjusted: "Ippudu {weight} kilo. {reps}.",
  },
  kn: {
    intro: "{title}. Modala exercise {ex}. {sets} set, {reps}. Ready na?",
    nextSet: "Rest mugitu. {ex}, {set} set, {reps}. Ready na?",
    sessionDone: "Session mugitu. Chennagi madidri!",
    skip: "Parvagilla, {ex} bittu bidona. Munde exercise ge hogona.",
    skipLast: "Sari, koneyadu bittu bidona. Session mugitu.",
    finish: "Sari, ivattu ishtu. Chennagi madidri, rest tegedukolli.",
    pain: "Aa movement nilsi. Nove iddaga ottabedi. Bere exercise hakona.",
    swap: "Sari, bere exercise haakthini.",
    repeat: "Iga {ex}, {reps}.",
    logged: "{reps}, chennagide. Rest tegedukolli.",
    chat: "Sari. Munda set ready na? Rep aadmele number heli.",
    paused: "Timer nilsidde. Ready iddre heli.",
    resumed: "Timer naditide. Hogi.",
    nextExercise: "Iga munde exercise ge hogona.",
    timeUp: "Time mugitu. {unit} heli.",
    startSet: "Timer start. Hogi.",
    greeting: "Namaskara {name}. Chennagiddira? Training ready na?",
    helloSession: "{name}, {hello}. {title}. Ready aadaga 'ready' heli.",
    loggedWeight: "{weight} kilo, {reps}. Log aaytu.",
    loggedReps: "{reps}. Log aaytu.",
    undone: "Hindakke tegedu konda. {set} set, matte.",
    backOne: "{ex}, {set} set. Hogi.",
    restarted: "{ex} restart. Modala set.",
    setsLeft: "Illi {sets} set ide.",
    timeLeft: "{time} ide.",
    askWeight: "Kade set {weight} kilo.",
    sameAgain: "Adhe. {weight} kilo, {reps}.",
    adjusted: "Iga {weight} kilo. {reps}.",
  },
  ml: {
    intro: "{title}. Aadya exercise {ex}. {sets} set, {reps}. Ready aano?",
    nextSet: "Rest kazhinju. {ex}, {set} set, {reps}. Ready aano?",
    sessionDone: "Session kazhinju. Nalla reethiyil cheythu!",
    skip: "Kuzhappamilla, {ex} ozhivakkam. Adutha exercise ilekku pokam.",
    skipLast: "Sheri, avasanathe ozhivakkam. Session kazhinju.",
    finish: "Sheri, innu ithu vare. Nalla reethiyil cheythu, rest edukku.",
    pain: "Aa movement nirthu. Vedi ulla samayathu thallaruthu. Vere exercise mattiyidam.",
    swap: "Sheri, vere exercise idunnu.",
    repeat: "Ippol {ex}, {reps}.",
    logged: "{reps}, kidu. Rest edukku.",
    chat: "Manassilayi. Adutha set ready aano? Rep kazhinjaal ennam parayuka.",
    paused: "Timer nirthi. Ready aayaal parayuka.",
    resumed: "Timer odunnu. Pokuka.",
    nextExercise: "Ippol adutha exercise ilekku pokam.",
    timeUp: "Time kazhinju. {unit} parayuka.",
    startSet: "Timer start. Pokuka.",
    greeting: "നമസ്കാരം {name}. സുഖമാണോ? ട്രെയിനിംഗ് റെഡിയാണോ?",
    helloSession: "{name}, {hello}. {title}. Ready aanenkil 'ready' parayu.",
    loggedWeight: "{weight} കിലോ, {reps}. ലോഗ് ആയി.",
    loggedReps: "{reps}. ലോഗ് ആയി.",
    undone: "തിരികെ എടുത്തു. {set} സെറ്റ്, വീണ്ടും.",
    backOne: "{ex}, {set} സെറ്റ്. പോകാം.",
    restarted: "{ex} റീസ്റ്റാർട്ട്. ആദ്യ സെറ്റ്.",
    setsLeft: "ഇവിടെ {sets} സെറ്റ് ബാക്കി.",
    timeLeft: "{time} ബാക്കി.",
    askWeight: "കഴിഞ്ഞ സെറ്റ് {weight} കിലോ.",
    sameAgain: "അതേ. {weight} കിലോ, {reps}.",
    adjusted: "ഇപ്പോൾ {weight} കിലോ. {reps}.",
  },
};

/** One coaching cue per movement family, per language. Spoken, not shown. */
const PATTERN_CUE: Record<SpokenLang, Record<string, string>> = {
  ta: {
    squat: "இடுப்பை பின்னாடி தள்ளி உக்காருங்க. முழங்கால் கால் விரலுக்கு மேல.",
    hinge: "முதுகை நேரா வச்சு, இடுப்பை பின்னாடி தள்ளுங்க.",
    press: "மெதுவா தள்ளுங்க, முழங்கையை கட்டுப்படுத்துங்க.",
    pull: "தோளை கீழ வச்சு, முதுகால இழுங்க.",
    curl: "முழங்கையை அசைக்காம, மெதுவா வளைங்க.",
    raise: "மெதுவா தூக்குங்க, ஆட்டம் வேண்டாம்.",
    core: "வயிற்றை இறுக்கி, முதுகை நேரா வைங்க.",
    lunge: "நேரா அடி எடுத்து வைங்க, முழங்கால் தரையை தொடாத மாதிரி.",
    calf: "மேல நின்னு ஒரு நொடி நிறுத்துங்க.",
    cardio: "மூச்சு விடுங்க, வேகத்தை விட ஃபார்ம் முக்கியம்.",
  },
  hi: {
    squat: "Hips peeche karke baitho. Ghutne panje ke upar rakho.",
    hinge: "Peeth seedhi rakho, hips ko peeche dhakelo.",
    press: "Dheere se push karo, kohni control mein rakho.",
    pull: "Kandhe neeche rakho, peeth se kheencho.",
    curl: "Kohni ko hilao mat, dheere se modho.",
    raise: "Dheere se uthao, jhoola mat do.",
    core: "Pet ko kaso, peeth seedhi rakho.",
    lunge: "Aage kadam rakho, ghutna zameen ko na chhue.",
    calf: "Upar ruk kar ek second thehro.",
    cardio: "Saans lo, speed se zyada form zaroori hai.",
  },
  te: {
    squat: "Hips venakki tosi kurchondi. Mokaalu kaalivelu meeda undali.",
    hinge: "Vipu neraga unchandi, hips venakki nettandi.",
    press: "Nidhananga tondi, mochha control lo unchandi.",
    pull: "Bhujalu kinda unchandi, vipu tho laagandi.",
    curl: "Mochha kadalakunda, nidhananga dimpandi.",
    raise: "Nidhananga etthandi, uyyaladdu.",
    core: "Kadupu tight cheyandi, vipu neraga unchandi.",
    lunge: "Munduku adugu veyandi, mochha nela thakaku.",
    calf: "Pai nunchi oka second aagandi.",
    cardio: "Gali teesukondi, vegam kanna form mukhyam.",
  },
  kn: {
    squat: "Hips hindakke thalli koorithu. Mola kaal beral mele irali.",
    hinge: "Benu neraagi ittu, hips hindakke thalli.",
    press: "Nidhanavagi thalli, mone control madiri.",
    pull: "Bhuja kelage ittu, benininda eledu.",
    curl: "Mone aadadiru, nidhanavagi madachiri.",
    raise: "Nidhanavagi ettiri, aadadiru.",
    core: "Hotte tight madiri, benu neraagi irali.",
    lunge: "Mundakke hejje hakiri, mone nela muththadiru.",
    calf: "Mele nintu ondu second nilsi.",
    cardio: "Usir thogolli, vega kinta form mukhya.",
  },
  ml: {
    squat: "Hip pinneottu thalli irikkuka. Muttu kaal viralinu melil.",
    hinge: "Muthu nere aayi vekkuka, hip pinneottu thalluka.",
    press: "Poku thalluka, munnu control il vekkuka.",
    pull: "Thol thazhe vekkuka, muthil ninnu valikkuka.",
    curl: "Munnu aattaruthu, pokuthu valaykkuka.",
    raise: "Poku uyarthuka, aattaruthu.",
    core: "Vayaru tight aakkuka, muthu nere aayi vekkuka.",
    lunge: "Munnottu kaal vekkuka, munnu nila thodaruthu.",
    calf: "Melil ninnu oru second nilkkuka.",
    cardio: "Shwasam edukkuka, vegathinekkal form mukhyam.",
  },
};

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ""));
}

/**
 * One line in both languages: English for the screen, spoken for the voice.
 *
 * Names differ by language, so the English side takes its own variable map.
 * Pass `varsEn` whenever a {placeholder} is an exercise or session name.
 */
/** "12 reps" or "30 seconds": the dose in the unit the movement actually uses. */
export function unitWord(lang: Lang, unit: "reps" | "sec" | undefined): string {
  const sec = unit === "sec";
  if (lang === "ta") return sec ? "\u0bb5\u0bbf\u0ba9\u0bbe\u0b9f\u0bbf" : "\u0bb0\u0bc6\u0baa\u0bcd";
  if (lang === "hi") return sec ? "second" : "rep";
  return sec ? "seconds" : "reps";
}

export function dose(reps: string | number, unit: "reps" | "sec" | undefined, lang: Lang): string {
  return `${reps} ${unitWord(lang, unit)}`;
}

export function line(
  lang: Lang,
  key: LineKey,
  vars: Record<string, string | number> = {},
  varsEn: Record<string, string | number> = vars,
): Line {
  // English replies in English: the same words the screen already shows.
  if (lang === "en") {
    return { en: fill(EN[key], varsEn), ta: fill(EN[key], varsEn) };
  }
  const spokenTable = SPOKEN[lang as SpokenLang] ?? SPOKEN[DEFAULT_LANG as SpokenLang];
  return {
    en: fill(EN[key], varsEn),
    ta: fill(spokenTable[key] ?? SPOKEN[DEFAULT_LANG as SpokenLang][key], vars),
  };
}

/** The spoken coaching cue for a movement family, in her language. */
const CUE_EN: Record<string, string> = {
  squat: "Sit down between your feet, chest up, knees tracking out.",
  hinge: "Push your hips back, keep the back flat, stand tall.",
  press: "Elbows under the bar, press up, ribs down.",
  pull: "Pull with your back, not your arms, and squeeze at the top.",
  curl: "Elbows still, curl up, lower slowly.",
  raise: "Small movement, no swinging, stop at shoulder height.",
  core: "Brace your middle, keep breathing, stay steady.",
  lunge: "Front knee over the foot, chest tall, push through the heel.",
  calf: "Full stretch at the bottom, pause at the top.",
  cardio: "Steady pace, breathe, keep the effort even.",
};

export function patternCue(lang: Lang, pattern: string): string {
  if (lang === "en") return CUE_EN[pattern] ?? CUE_EN.core;
  const table = PATTERN_CUE[lang as SpokenLang] ?? PATTERN_CUE[DEFAULT_LANG as SpokenLang];
  return table[pattern] ?? table.core;
}

/** A spoken sentence that introduces a line the model wrote, in her language. */
export function spokenLangName(lang: Lang): string {
  return langOption(lang).promptName;
}

export const LANG_LIST = SPOKEN;


/* ---------------------------------------------------------------- daypart --- */

export type DayPart = "morning" | "afternoon" | "evening";

/**
 * How the coach says hello. The spoken table is the one that gets read aloud,
 * so it is written the way a person greets someone, not translated word for
 * word from English.
 */
export const DAYPART: Record<Lang, Record<DayPart, string>> = {
  en: { morning: "good morning", afternoon: "good afternoon", evening: "good evening" },
  ta: { morning: "காலை வணக்கம்", afternoon: "மதிய வணக்கம்", evening: "மாலை வணக்கம்" },
  hi: { morning: "सुप्रभात", afternoon: "नमस्कार", evening: "शुभ संध्या" },
  te: { morning: "శుభోదయం", afternoon: "శుభ మధ్యాహ్నం", evening: "శుభ సాయంత్రం" },
  kn: { morning: "ಶುಭೋದಯ", afternoon: "ಶುಭ ಮಧ್ಯಾಹ್ನ", evening: "ಶುಭ ಸಂಜೆ" },
  ml: { morning: "സുപ്രഭാതം", afternoon: "ശുഭ ഉച്ചയ്ക്ക്", evening: "ശുഭ സായാഹ്നം" },
};

export function dayPartAt(now = new Date()): DayPart {
  const h = now.getHours();
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
}
