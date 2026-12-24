/*
 * AXIOS demo rules engine
 * Source: "Axios split demos: frequency and equipment plan" (Dec 17, 2026)
 *
 * One file, no dependencies. Works in the browser (window.AxiosRules) and in Node (require).
 *
 *   AxiosRules.resolve(answers)   -> the assigned demo (split, days, tier, focus, week layout, screens, codes)
 *   AxiosRules.questions(answers) -> which survey questions apply, in order, given the answers so far
 *   AxiosRules.DATA               -> every table from the spec, as data
 *
 * Answer shape (all optional except goal, days, location):
 * {
 *   goal: 'muscle' | 'strength' | 'explosive' | 'fitness',
 *   days: 2 | 3 | 4,
 *   location: 'full' | 'commercial' | 'garage' | 'less',
 *   equipment: ['barbell','rack','bench','dumbbells','pullupBar','kettlebells','bands','cable','machines','platform'],
 *   experience: 'lt1' | '1to3' | '3plus',
 *   lifts: { squat, deadlift, bench: 'comfortable' | 'unsure' | 'pain' },
 *   pullups: '0-3' | '4-9' | '10+',
 *   gymKB: true | false,            // gym clients only
 *   kbPairs: true | false,
 *   kbComfort: 'new' | 'swings' | 'full',
 *   kbHeaviest: number (kg),
 *   sex: 'M' | 'F',
 *   rhythm: 'focus' | 'similar' | 'notsure',
 *   secondQuality: 'power' | 'hypertrophy'
 * }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AxiosRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Engine settings: places where the spec is silent or contradicts
   * itself. Each one is a single switch so JD can flip it.
   * ------------------------------------------------------------------ */
  const SETTINGS = {
    // Spec: "Jumps alone are also enough to keep power open." Taken literally, power is never
    // blocked in the barbell tiers. Set false to use only the squat / deadlift / KB test.
    jumpsKeepPowerOpen: true,
    // Spec gives "not sure" defaults only for overall fitness (hypertrophy) and explosive (power).
    // These cover build muscle and get stronger clients who land on concurrent via 3+ years.
    notSureDefault: { fitness: 'hypertrophy', explosive: 'power', muscle: 'hypertrophy', strength: 'power' },
  };

  /* ------------------------------------------------------------------ *
   * Data tables
   * ------------------------------------------------------------------ */
  const TIERS = {
    full:       { label: 'Full Gym',             code: 'Full',             barbell: true,  liftScreen: ['squat', 'deadlift', 'bench'] },
    commercial: { label: 'Commercial Gym',       code: 'Commercial',       barbell: true,  liftScreen: ['squat', 'bench'] },
    garage:     { label: 'Garage Gym',           code: 'Garage',           barbell: true,  liftScreen: ['squat', 'deadlift', 'bench'] },
    dbcm:       { label: 'DB / Cable / Machine', code: 'DB / Cable / Machine', barbell: false, liftScreen: [] },
    dbc:        { label: 'DB / Cable',           code: 'DB / Cable',       barbell: false, liftScreen: [] },
    dbkb:       { label: 'DB / KB',              code: 'DB / KB',          barbell: false, liftScreen: [] },
    kbcal:      { label: 'KB + Calisthenics',    code: 'KB + Calisthenics', barbell: false, liftScreen: [] },
    fallback:   { label: 'Calisthenics / Core / Mobility', code: 'Fallback', barbell: false, liftScreen: [] },
  };

  const SPLITS = {
    bodypart:   { label: 'Body Part',            brand: 'BODY PART SPLIT',assigned: true,  rhythm: false },
    totalbody:  { label: 'Total Body',           brand: 'TOTAL BODY',    assigned: true,  rhythm: true },
    upperlower: { label: 'Upper / Lower',        brand: 'UPPER / LOWER', assigned: true,  rhythm: true },
    ppl:        { label: 'PPL + Arms / Core',    brand: 'PUSH / PULL / LEGS',assigned: true,  rhythm: false },
    single:     { label: 'Single Lift Emphasis', brand: 'HALCYON',       assigned: false, rhythm: false },
    luta:       { label: 'LUTA',                 brand: 'BRICKYARD',     assigned: false, rhythm: false },
    dual:       { label: 'Dual Lift Emphasis',   brand: 'STRENGTH / SIZE',assigned: true,  rhythm: true },
    hybrid:     { label: 'Hybrid',               brand: 'POWER / STRENGTH',assigned: true,  rhythm: false },
    fallback:   { label: 'Calisthenics / Core / Mobility', brand: 'BODYWEIGHT + MOBILITY', assigned: true, rhythm: false },
  };

  const ALL7 = ['bodypart', 'totalbody', 'upperlower', 'ppl', 'single', 'luta', 'dual'];
  const NO_LIFT_EMPHASIS = ['bodypart', 'totalbody', 'upperlower', 'ppl', 'luta'];
  const VIABILITY = {
    full: ALL7,
    commercial: NO_LIFT_EMPHASIS,
    garage: ALL7,
    dbcm: NO_LIFT_EMPHASIS,
    dbc: NO_LIFT_EMPHASIS,
    dbkb: ['totalbody', 'upperlower', 'ppl', 'luta'],
    kbcal: ['totalbody', 'upperlower', 'luta'],
  };

  // At 2 days these concede to Total Body before the goal ranking applies.
  const TWO_DAY_CONCEDE = ['bodypart', 'ppl', 'luta'];

  const RANKING = {
    muscle: ['bodypart', 'ppl', 'upperlower'],
    strength: ['dual', 'single', 'upperlower'],
    explosive: ['hybrid', 'totalbody', 'upperlower'], // hybrid/totalbody chosen by rhythm + tier, see pickSplit
    fitness: ['totalbody', 'luta', 'upperlower'],
  };

  const GOAL_LABEL = { muscle: 'Build muscle', strength: 'Get stronger', explosive: 'Get more explosive', fitness: 'Overall fitness' };

  // Quality tokens: S strength, H hypertrophy, P power, B strength + hypertrophy blend (straight overall fitness)
  const QUALITY = { S: 'Strength', H: 'Hypertrophy', P: 'Power', B: 'Strength + Hypertrophy blend', G: 'General' };

  // Week layouts. Each split/day count is a list of weeks; each week is a list of [day label, quality].
  // '2' = the second quality (power or hypertrophy). 'X' = the straight quality for the goal.
  // Dual Lift Emphasis days carry two tokens: lead / second.
  const SP = 'Squat & Press', HR = 'Hinge & Row', PS = 'Press & Squat', RH = 'Row & Hinge';
  const A = 'A: Squat & Press', B = 'B: Hinge & Row';
  const LAYOUTS = {
    totalbody: {
      4: { straight: [[[SP, 'X'], [HR, 'X'], [PS, 'X'], [RH, 'X']]],
           concurrent: [[[SP, 'S'], [HR, '2'], [PS, '2'], [RH, 'S']]] },
      3: { straight: [[[A, 'X'], [B, 'X'], [A, 'X']], [[B, 'X'], [A, 'X'], [B, 'X']]],
           concurrent: [[[A, 'S'], [B, 'S'], [A, '2']], [[B, 'S'], [A, 'S'], [B, '2']]] },
      2: { straight: [[[A, 'X'], [B, 'X']]],
           concurrent: [[[A, 'S'], [B, '2']], [[A, '2'], [B, 'S']]] },
    },
    upperlower: {
      4: { straight: [[['Upper', 'X'], ['Lower', 'X'], ['Upper', 'X'], ['Lower', 'X']]],
           concurrent: [[['Upper', 'S'], ['Lower', '2'], ['Upper', '2'], ['Lower', 'S']]] },
      3: { straight: [[['Upper', 'X'], ['Lower', 'X'], ['Upper', 'X']], [['Lower', 'X'], ['Upper', 'X'], ['Lower', 'X']]],
           concurrent: [[['Upper', 'S'], ['Lower', 'S'], ['Upper', '2']], [['Lower', 'S'], ['Upper', 'S'], ['Lower', '2']]] },
      2: { straight: [[['Upper', 'X'], ['Lower', 'X']]],
           concurrent: [[['Upper', 'S'], ['Lower', '2']], [['Upper', '2'], ['Lower', 'S']]] },
    },
    dual: {
      4: { straight: [[['Squat / Bench', 'X/X'], ['Pull / Deadlift', 'X/X'], ['Bench / Squat', 'X/X'], ['Deadlift / Pull', 'X/X']]],
           concurrent: [[['Squat / Bench', 'S/2'], ['Pull / Deadlift', 'S/2'], ['Bench / Squat', 'S/2'], ['Deadlift / Pull', 'S/2']]] },
      3: { straight: [[['Squat / Bench', 'X/X'], ['Deadlift / Pull', 'X/X'], ['Bench / Squat', 'X/X']], [['Pull / Deadlift', 'X/X'], ['Squat / Bench', 'X/X'], ['Deadlift / Pull', 'X/X']]],
           concurrent: [[['Squat / Bench', 'S/2'], ['Deadlift / Pull', 'S/2'], ['Bench / Squat', 'S/2']], [['Pull / Deadlift', 'S/2'], ['Squat / Bench', 'S/2'], ['Deadlift / Pull', 'S/2']]] },
      2: { straight: [[['Squat / Bench', 'X/X'], ['Deadlift / Pull', 'X/X']], [['Bench / Squat', 'X/X'], ['Pull / Deadlift', 'X/X']]],
           concurrent: [[['Squat / Bench', 'S/2'], ['Deadlift / Pull', 'S/2']], [['Bench / Squat', 'S/2'], ['Pull / Deadlift', 'S/2']]] },
    },
    hybrid: {
      4: { fixed: [[['Lower', 'S'], ['Upper', 'S'], ['Lower', 'P'], ['Upper', 'H']]] },
      3: { fixed: [[['Upper', 'S'], ['Lower', 'P'], ['Upper', 'H']], [['Lower', 'S'], ['Upper', 'H'], ['Lower', 'P']]] },
      2: { fixed: [[['Upper', 'S/H'], ['Lower', 'P/S']]] },
    },
    bodypart: {
      4: { straight: [[['Chest / Triceps / Delts', 'X'], ['Back / Lats / Biceps', 'X'], ['Quads / Hams / Glutes', 'X'], ['Shoulders / Arms', 'X']]] },
      3: { straight: [[['Chest / Triceps / Delts', 'X'], ['Back / Biceps', 'X'], ['Legs / Core', 'X']]] },
    },
    ppl: {
      4: { straight: [[['Push', 'X'], ['Pull', 'X'], ['Legs', 'X'], ['Arms / Core', 'X']]] },
      3: { straight: [[['Push', 'X'], ['Pull', 'X'], ['Legs', 'X']]] },
    },
    luta: { // coach-only
      4: { straight: [[['Lower / Core', 'X'], ['Upper (Push / Pull)', 'X'], ['Total Body', 'X'], ['Arms / Shoulders', 'X']]] },
      3: { straight: [[['Lower / Core', 'X'], ['Upper (Push / Pull)', 'X'], ['Total Body', 'X']]] },
    },
    single: { // coach-only
      4: { straight: [
        [['Squat + Core', 'X'], ['Bench + Push', 'X'], ['Deadlift + Pull', 'X'], ['Core + Squat', 'X']],
        [['Squat + Core', 'X'], ['Bench + Push', 'X'], ['Deadlift + Pull', 'X'], ['Push + Bench', 'X']],
        [['Squat + Core', 'X'], ['Bench + Push', 'X'], ['Deadlift + Pull', 'X'], ['Pull + Deadlift', 'X']]] },
      3: { straight: [[['Squat + Core', 'X'], ['Bench + Push', 'X'], ['Deadlift + Pull', 'X']]] },
      2: { straight: [[['Squat + Core', 'X'], ['Bench + Push', 'X']], [['Deadlift + Pull', 'X'], ['Squat + Core', 'X']], [['Bench + Push', 'X'], ['Deadlift + Pull', 'X']]] },
    },
    // Fallback: the 4-day sample; 3 and 2 days drop days from the end, order kept (JD, Dec 18)
    fallback: {},
  };
  const FALLBACK_4 = [
    ['Total Body A: Squat, Push, Core', 'G'],
    ['Total Body B: Hinge, Pull, Core', 'G'],
    ['Mobility + Core', 'G'],
    ['Total Body C: Single-Leg, Push / Pull, Carries', 'G'],
  ];
  for (const d of [2, 3, 4]) LAYOUTS.fallback[d] = { straight: [FALLBACK_4.slice(0, d)] };

  // Survey copy. Option values match the answer shape at the top of this file.
  const QUESTIONS = {
    goal: { text: "What's your main goal right now?", options: [['muscle', 'Build muscle'], ['strength', 'Get stronger'], ['explosive', 'Get more explosive'], ['fitness', 'Overall fitness']] },
    days: { text: 'How many days a week can you lift?', options: [[2, '2 days'], [3, '3 days'], [4, '4 days']] },
    location: { text: 'Where do you train?', options: [['full', 'Full gym', 'Platforms, bumper plates, racks, machines, cables'], ['commercial', 'Commercial gym', 'Racks, machines and cables. Limited deadlift space'], ['garage', 'Home garage gym', 'Barbell, squat rack, bench, dumbbells'], ['less', 'Somewhere with less equipment', 'Dumbbells, kettlebells, bands or a pull-up bar']] },
    equipment: { text: 'Which of these do you have?', help: 'Select all that apply.', multi: true, options: [['barbell', 'Barbell and plates'], ['rack', 'Squat rack or stands'], ['bench', 'Bench'], ['dumbbells', 'Dumbbells'], ['pullupBar', 'Pull-up bar'], ['kettlebells', 'Kettlebells'], ['bands', 'Resistance bands'], ['cable', 'Cable or lat pulldown / low row station'], ['machines', 'Machines (leg press, chest press, leg curl)'], ['platform', 'Platform and bumper plates']] },
    experience: { text: 'How long have you been training consistently?', options: [['lt1', 'Under 1 year'], ['1to3', '1–3 years'], ['3plus', '3+ years']] },
    lift_squat: { text: 'How does the barbell back squat feel for you?', parts: ['How does the', 'barbell back squat', 'feel for you?'], lift: 'squat' },
    lift_deadlift: { text: 'How does the barbell deadlift feel for you?', parts: ['How does the', 'barbell deadlift', 'feel for you?'], lift: 'deadlift' },
    lift_bench: { text: 'How does the barbell bench press feel for you?', parts: ['How does the', 'barbell bench press', 'feel for you?'], lift: 'bench' },
    pullups: { text: 'How many strict pull-ups can you do in a row?', parts: ['How many', 'strict pull-ups', 'can you do in a row?'], options: [['0-3', '0–3'], ['4-9', '4–9'], ['10+', '10 or more']] },
    gym_kb: { text: 'Does your gym have kettlebells?', options: [[true, 'Yes'], [false, 'No']] },
    kb_pairs: { text: 'One kettlebell or pairs?', options: [[false, 'One bell (or singles only)'], [true, 'Pairs']] },
    kb_comfort: { text: 'How comfortable are you with kettlebells?', options: [['new', 'New to them'], ['swings', 'Comfortable with swings'], ['full', 'Comfortable with cleans, presses and snatches']] },
    sex: { text: 'Are you male or female?', help: 'This sets the kettlebell weight standards.', options: [['M', 'Male'], ['F', 'Female']] },
    kb_weight: { text: "What's your heaviest kettlebell?", options: [[12, 'Under 16 kg / 35 lb'], [20, '16–23 kg / 35–52 lb'], [24, '24 kg / 53 lb or more']] },
    rhythm: { text: 'How do you like your training week to feel?', options: [['focus', 'Each day has its own focus', 'Like a heavy day, a fast day and a higher-rep day'], ['similar', 'Days feel similar and build steadily', 'Week to week'], ['notsure', 'Not sure, pick for me']] },
    rhythm_followup: { text: 'Alongside your heavy days, would you rather have fast, explosive days or higher-rep muscle-building days?', options: [['power', 'Fast and explosive'], ['hypertrophy', 'Higher-rep muscle building']] },
  };
  const LIFT_OPTIONS = [['comfortable', 'Comfortable, I can train it heavy'], ['unsure', "Unsure of my technique, or I haven't done it"], ['pain', 'It causes pain or discomfort']];
  for (const k of ['lift_squat', 'lift_deadlift', 'lift_bench']) QUESTIONS[k].options = LIFT_OPTIONS;

  // Substitution key: primary / alternates per pattern per tier.
  const SUBSTITUTION = {
    squat:          { full: ['Back squat', 'Front squat'], commercial: ['Back squat', 'Hack squat', 'Leg press'], garage: ['Back squat', 'Front squat'], dbcm: ['DB rear-foot-elevated split squat', 'Leg press'], dbc: ['DB rear-foot-elevated split squat', 'Goblet squat'], dbkb: ['DB rear-foot-elevated split squat', 'Double KB front squat'], kbcal: ['Double KB front squat', 'Goblet squat', 'Pistol progression'] },
    hinge:          { full: ['Deadlift', 'RDL'], commercial: ['RDL', 'Trap bar deadlift (if available)'], garage: ['Deadlift', 'RDL'], dbcm: ['DB RDL', 'Cable pull-through', 'Back extension'], dbc: ['DB RDL', 'Cable pull-through'], dbkb: ['DB RDL', 'KB swing'], kbcal: ['KB deadlift', 'KB swing', 'Single-leg RDL'] },
    horizontalPress:{ full: ['Bench press', 'DB bench'], commercial: ['Bench press', 'Machine chest press'], garage: ['Bench press'], dbcm: ['DB bench', 'Machine chest press'], dbc: ['DB bench', 'Cable press'], dbkb: ['DB bench', 'KB floor press'], kbcal: ['Push-up variations', 'KB floor press'] },
    verticalPress:  { full: ['Overhead press', 'Push press'], commercial: ['Overhead press', 'Machine shoulder press'], garage: ['Overhead press', 'Push press'], dbcm: ['DB shoulder press', 'Machine press'], dbc: ['DB press', 'Half-kneeling cable press'], dbkb: ['DB or KB press'], kbcal: ['KB press', 'Pike push-up'] },
    horizontalPull: { full: ['Barbell or chest-supported row'], commercial: ['Chest-supported machine row', 'Cable row'], garage: ['Barbell row', 'DB row'], dbcm: ['Seated cable row', 'Machine row'], dbc: ['Cable row', 'DB row'], dbkb: ['DB row', 'KB gorilla row'], kbcal: ['Single-arm KB row'] },
    verticalPull:   { full: ['Pull-up (weighted at 10+)', 'Pulldown'], commercial: ['Pull-up', 'Pulldown'], garage: ['Pull-up', 'Barbell row'], dbcm: ['Lat pulldown'], dbc: ['High-cable pulldown'], dbkb: ['Pull-up', 'Chin-up'], kbcal: ['Pull-up', 'Chin-up'] },
    singleLeg:      { full: ['Split squat', 'Lunge variations'], commercial: ['Split squat', 'Lunge variations'], garage: ['Split squat', 'Lunge variations'], dbcm: ['DB split squat', 'Step-up'], dbc: ['DB split squat', 'Step-up'], dbkb: ['DB or KB split squat', 'Step-up'], kbcal: ['Bulgarian split squat', 'KB lunge'] },
    hamstringCurl:  { full: ['Machine leg curl'], commercial: ['Machine leg curl'], garage: ['Nordic', 'Slider curl'], dbcm: ['Machine leg curl'], dbc: ['Cable leg curl'], dbkb: ['Slider curl'], kbcal: ['Nordic', 'Slider curl'] },
    arms:           { full: ['Any'], commercial: ['Cable and machine curls and extensions'], garage: ['DB and band curls and extensions'], dbcm: ['Cable and machine curls and extensions'], dbc: ['Cable curls and extensions'], dbkb: ['DB curls and extensions'], kbcal: ['KB curls', 'Bodyweight triceps extension'] },
    core:           { full: ['Any'], commercial: ['Cable and machine core'], garage: ['Hanging and floor core'], dbcm: ['Cable and machine core'], dbc: ['Cable core'], dbkb: ['Floor core', 'KB carries'], kbcal: ['Hanging and floor core', 'KB carries'] },
    power:          { full: ['Jumps'], commercial: ['Jumps', 'KB swing'], garage: ['Jumps'], dbcm: ['Jumps', 'Loaded jumps'], dbc: ['Jumps', 'Loaded jumps'], dbkb: ['KB swing', 'KB snatch'], kbcal: ['KB swing', 'KB snatch', 'Plyometrics'] },
  };

  // Rep schemes and loading rules, as data for the program generator (demo page step).
  const PRESCRIPTIONS = {
    primary: {
      strength:    { barbell: '4 × 4–5', db: '4 × 6–8' },
      hypertrophy: { barbell: '3 × 8–12', db: '3 × 12–15', dbPress: '4 × 8–10' },
      blend:       { barbell: '3–4 × 6–8', db: '3–4 × 8–12' },
    },
    secondPrimaryHypertrophy: '2 × 8–10, then 2 × 6–8 (heavier)',
    secondSlotShift: 'lead +1 rep at each end (4 × 4–5 lead → 4 × 5–6)',
    deadliftBehindSquatOrBench: 'one rep lower than the lead (4 × 4–5 lead → 4 × 3–4)',
    deadliftCap: '5–7',
    rdl: { leadStrength: '4 × 5–7', secondSlot: '4 × 6–8', repFloor: 5 },
    pausedCap: '6–8',
    pausedOnPowerDay: '4 × 4–6',
    dbRearFootElevatedSplitSquat: '4 × 6–8 each leg',
    benchBehindSplitSquatHypertrophy: '3 × 10–12',
    pullups: { bodyweight: '4 × 5–10', weightedSecondHypertrophy: '2 × 6–8, then 2 × 4–6' },
    kbPress: { strength: '4 × 6–8 each arm', hypertrophy: '4 × 8–10' },
    lightBellNoHarderVersion: '3 × 12–15 or slow tempo',
    power: {
      openingJumps: '3–4 × 3, full rest',
      loadedJump: '3–4 × 3',
      speedLift: '2 × 4–6, 2 × 3–5, 2 × 2–4 @ 60 / 65 / 70%, 90 sec rest',
      kbSingle: '6 × 3–5, 90 sec rest',
      kbDouble: '6 × 4–8, 90 sec rest',
    },
    swings: { heavyTwoHand: '12–15', heavySingleArm: '8–10 each arm', light: '30–60 sec', setsPower: 4, setsAccessory: 3, maxPerWeek: 2 },
    kbComplex: { reps: '3–5 (max 5)', setsPrimary: 4, setsSecondary: 3 },
  };

  const LIFT_ALTERNATES = {
    squat:    { db: 'DB rear-foot-elevated split squat', secondary: { full: 'Leg press', commercial: 'Leg press' }, noDb: { unsure: 'Box squat', pain: 'Barbell split squat' }, barbell: 'Back squat' },
    bench:    { db: 'DB bench or DB incline bench', secondary: { full: 'Machine chest press', commercial: 'Machine chest press' }, noDb: { unsure: 'Barbell floor press', pain: 'Push-up' }, barbell: 'Bench press' },
    deadlift: { db: 'Barbell RDL', secondaryDb: 'DB single-leg RDL', noDb: { unsure: 'Barbell RDL', pain: 'Barbell RDL' }, barbell: 'Deadlift' },
  };

  const KB_HEAVY_KG = { M: 24, F: 16 };

  /* ------------------------------------------------------------------ *
   * Equipment
   * ------------------------------------------------------------------ */
  function resolveTier(a) {
    if (a.location === 'full') return { tier: 'full', route: 'gym' };
    if (a.location === 'commercial') return { tier: 'commercial', route: 'gym' };
    const e = new Set(a.equipment || []);
    const has = k => e.has(k);
    if (has('barbell') && has('rack')) return { tier: 'garage', route: 'barbell + rack' };
    if (has('dumbbells') && has('cable')) return { tier: has('machines') ? 'dbcm' : 'dbc', route: has('machines') ? 'DB + cable + machines' : 'DB + cable' };
    if (has('dumbbells') && has('kettlebells')) return { tier: 'dbkb', route: 'DB + KB' };
    // KB with no pull-up bar also lands here; the vertical pull slot becomes a KB row (JD, Dec 18)
    if (has('kettlebells')) return { tier: 'kbcal', route: has('pullupBar') ? 'KB + pull-up bar' : 'KB, no pull-up bar' };
    if (has('dumbbells')) return { tier: 'dbkb', route: 'DB only (KB options swapped to DB)', dbOnly: true };
    return { tier: 'fallback', route: e.size ? 'no tier reached' : 'no equipment' };
  }

  function equipmentProfile(a, tier) {
    if (tier === 'full' || tier === 'commercial') {
      return { barbell: true, rack: true, bench: true, db: true, pullupBar: true, cable: true, machines: true,
        bands: false, platform: tier === 'full', kb: !!a.gymKB, kbPairs: !!(a.gymKB && a.kbPairs) };
    }
    const e = new Set(a.equipment || []);
    return { barbell: e.has('barbell'), rack: e.has('rack'), bench: e.has('bench'), db: e.has('dumbbells'),
      pullupBar: e.has('pullupBar'), cable: e.has('cable'), machines: e.has('machines'), bands: e.has('bands'),
      platform: e.has('platform'), kb: e.has('kettlebells'), kbPairs: !!(e.has('kettlebells') && a.kbPairs) };
  }

  /* ------------------------------------------------------------------ *
   * Screens
   * ------------------------------------------------------------------ */
  function liftPlan(a, tier, eq) {
    const out = {};
    const T = TIERS[tier];
    for (const lift of ['squat', 'bench', 'deadlift']) {
      const alt = LIFT_ALTERNATES[lift];
      if (!T.barbell) { out[lift] = { status: 'n/a' }; continue; }
      if (tier === 'commercial' && lift === 'deadlift') {
        out[lift] = { status: 'not-primary', primary: 'RDL', note: 'Deadlift not a primary in Commercial Gym' };
        continue;
      }
      if (lift === 'bench' && !eq.bench) {
        out[lift] = { status: 'no-bench', primary: 'Overhead press leads the press slot', secondary: 'Push-ups or dips fill other bench slots' };
        continue;
      }
      const status = (a.lifts && a.lifts[lift]) || 'comfortable';
      if (status === 'comfortable') { out[lift] = { status, primary: alt.barbell, barbellPrimary: true }; continue; }
      let primary, secondary = null;
      if (lift === 'deadlift') {
        primary = 'Barbell RDL';
        secondary = eq.db ? alt.secondaryDb : null;
      } else if (eq.db) {
        primary = alt.db;
        secondary = (alt.secondary && alt.secondary[tier]) || null;
      } else {
        primary = alt.noDb[status];
      }
      out[lift] = {
        status, primary, secondary, barbellPrimary: false,
        removed: status === 'pain' ? `All barbell ${lift} variations (speed, paused, close-grip)` : `Barbell ${lift}`,
        medicalNote: status === 'pain',
      };
    }
    out.anySwap = ['squat', 'bench', 'deadlift'].some(l => out[l].status === 'unsure' || out[l].status === 'pain');
    out.deadliftPain = out.deadlift.status === 'pain';
    return out;
  }

  function verticalPullPlan(a, tier, eq) {
    const screen = eq.pullupBar || tier === 'full' || tier === 'commercial';
    if (!screen) {
      const slot = eq.cable ? 'Lat pulldown' : eq.db ? 'DB row' : eq.kb ? 'Single-arm KB row' : 'Extra core or mobility work';
      return { screened: false, primary: slot, note: 'No pull-up bar: vertical pull slot becomes a row' };
    }
    const ans = a.pullups || '0-3';
    if (ans === '4-9') return { screened: true, answer: ans, primary: 'Bodyweight pull-up', prescription: PRESCRIPTIONS.pullups.bodyweight };
    if (ans === '10+') return { screened: true, answer: ans, primary: 'Weighted pull-up', secondLeadChinUps: 'weighted' };
    let primary, second = null;
    if (eq.barbell) { primary = 'Barbell row'; second = eq.cable ? 'Lat pulldown' : null; }
    else if (eq.cable) primary = 'Lat pulldown';
    else if (eq.db) primary = 'DB row';
    else if (eq.kb) primary = 'Single-arm KB row';
    else primary = 'Extra core or mobility work';
    return { screened: true, answer: ans, primary, second, note: 'Pull-ups not programmed' };
  }

  function kbPlan(a, tier, eq, lifts) {
    if (tier === 'fallback' || !eq.kb) return { available: false };
    const deadliftPain = lifts.deadliftPain;
    const comfort = deadliftPain ? null : (a.kbComfort || 'new');
    const sex = a.sex || 'M';
    const heavy = typeof a.kbHeaviest === 'number' ? a.kbHeaviest >= KB_HEAVY_KG[sex] : false;
    return {
      available: true,
      pairs: eq.kbPairs,
      comfort,
      heavy,
      swings: deadliftPain ? 'removed (deadlift pain)' : comfort === 'new' ? 'built up from the KB deadlift' : heavy ? 'reps (12–15 two-hand, 8–10 single-arm)' : 'timed (30–60 sec)',
      swingAsStrengthAccessory: !deadliftPain && heavy && comfort !== 'new',
      fastLifts: !deadliftPain && comfort === 'full' ? 'cleans, snatches, complexes, clean and press' : 'held back',
      lightBellSwaps: !heavy && tier === 'kbcal' ? {
        goblet: 'KB front-rack rear-foot-elevated split squat or front-foot-elevated reverse lunge',
        kbDeadlift: 'Single-leg RDL',
        oneArmPress: comfort === 'full' ? 'One-arm KB clean and press' : 'One-arm KB press, slow tempo',
      } : null,
      backToBackAllowed: tier === 'dbkb' || tier === 'kbcal',
    };
  }

  /* ------------------------------------------------------------------ *
   * Split selection
   * ------------------------------------------------------------------ */
  function pickSplit(a, tier, days) {
    const T = TIERS[tier];
    if (a.goal === 'explosive') {
      if (!T.barbell) return { split: 'hybrid', why: 'Explosive goal in a non-barbell tier' };
      if (a.rhythm === 'focus') return { split: 'hybrid', why: 'Explosive goal, each day has its own focus' };
      return { split: 'totalbody', why: 'Explosive goal, days similar or not sure' };
    }
    if (a.goal === 'fitness' && a.rhythm === 'focus' && a.secondQuality === 'power') {
      return { split: 'hybrid', why: 'Overall fitness, own focus per day, chose fast and explosive' };
    }
    const viable = VIABILITY[tier];
    for (const s of RANKING[a.goal]) {
      if (!viable.includes(s)) continue;
      if (days === 2 && TWO_DAY_CONCEDE.includes(s)) return { split: 'totalbody', why: `${SPLITS[s].label} at 2 days concedes to Total Body` };
      return { split: s, why: `Highest-ranked ${GOAL_LABEL[a.goal].toLowerCase()} split available in ${T.label}` };
    }
    throw new Error('No split found: ' + JSON.stringify(a));
  }

  function powerOpen(tier, lifts, eq) {
    if (!TIERS[tier].barbell) return false; // non-barbell tiers train power only through Hybrid
    const lowerBarbell = (lifts.squat && lifts.squat.barbellPrimary) || (lifts.deadlift && lifts.deadlift.barbellPrimary);
    return !!(lowerBarbell || eq.kb || SETTINGS.jumpsKeepPowerOpen);
  }

  function speedWavePlan(split, tier, lifts) {
    if (!TIERS[tier].barbell) return 'none (DB, KB and plyometric power)';
    const sq = lifts.squat.barbellPrimary, dl = lifts.deadlift.barbellPrimary;
    if (split === 'hybrid') {
      if (sq && dl) return 'squat and deadlift alternate the speed wave weekly; the other runs paused 4 × 4–6';
      if (sq && tier === 'commercial') return 'squat takes the speed wave every week; hinge runs as RDL at strength reps' + ' ; KB swings add hinge power if kettlebells';
      if (sq) return 'squat takes the speed wave every week; deadlift alternate runs at strength reps';
      if (dl) return 'deadlift takes the speed wave every week; squat alternate runs at strength reps (DB reps)';
      return 'no barbell speed lift: jumps, then KB power or a loaded jump';
    }
    return 'first speed-trainable barbell lift of the day (deadlift on row- or pull-led days); other barbell lifts paused 4 × 4–6';
  }

  /* ------------------------------------------------------------------ *
   * Layout expansion
   * ------------------------------------------------------------------ */
  function expandLayout(split, days, mode, second, straightQ) {
    const def = LAYOUTS[split] && LAYOUTS[split][days];
    if (!def) return null;
    const src = def.fixed || (mode === 'concurrent' ? def.concurrent : def.straight);
    const sub = (tok, label) => {
      if (tok === 'X') return straightQ;
      if (tok === '2') {
        // Upper / Lower strength + power: power only on lower days, upper 2nd days run hypertrophy
        if (split === 'upperlower' && second === 'P' && label === 'Upper') return 'H';
        return second;
      }
      return tok;
    };
    return src.map((week, wi) => week.map(([label, tok], di) => {
      const parts = tok.split('/').map(t => sub(t, label));
      if (split === 'dual' && mode === 'concurrent' && second === 'P' && label === 'Deadlift / Pull') parts[1] = 'S'; // no power, pull at strength reps
      const day = { week: src.length > 1 ? String.fromCharCode(65 + wi) : null, day: di + 1, label, quality: parts.map(p => QUALITY[p]).join(' / ') };
      if (parts.includes('P')) day.opensWith = /^Press/.test(label) ? 'Plyo push-up 3–4 × 3 (lower-body jump if bench is swapped)' : 'Jumps 3–4 × 3';
      return day;
    }));
  }

  /* ------------------------------------------------------------------ *
   * Main resolve
   * ------------------------------------------------------------------ */
  function resolve(a) {
    const days = Number(a.days);
    if (![2, 3, 4].includes(days)) throw new Error('days must be 2, 3 or 4');
    if (!GOAL_LABEL[a.goal]) throw new Error('unknown goal ' + a.goal);
    const notes = [];
    const t = resolveTier(a);
    const tier = t.tier;
    const eq = equipmentProfile(a, tier);
    const lifts = liftPlan(a, tier, eq);

    let split, why, mode, second = null, straightQ = null;

    if (tier === 'fallback') {
      split = 'fallback'; why = 'Equipment reached no tier'; mode = 'straight'; straightQ = 'G';
    } else {
      ({ split, why } = pickSplit(a, tier, days));

      if (split === 'dual' && (lifts.anySwap || !eq.bench)) {
        split = 'upperlower';
        why = lifts.anySwap ? 'Dual Lift Emphasis falls back to Upper / Lower (lift screen swap)' : 'Dual Lift Emphasis falls back to Upper / Lower (no bench)';
      }

      if (split === 'hybrid') {
        mode = 'hybrid';
      } else if (SPLITS[split].rhythm) {
        let concurrent, q;
        if (a.goal === 'explosive') { concurrent = true; q = 'power'; }
        else if (a.rhythm === 'focus') { concurrent = true; q = a.secondQuality; }
        else if (a.rhythm === 'similar') concurrent = false;
        else { concurrent = a.experience === '3plus'; q = SETTINGS.notSureDefault[a.goal]; if (concurrent) notes.push('Not sure + 3+ years: concurrent, default second quality'); }
        if (concurrent) {
          if (!q) q = SETTINGS.notSureDefault[a.goal];
          if (q === 'power' && !powerOpen(tier, lifts, eq)) {
            q = 'hypertrophy';
            notes.push(TIERS[tier].barbell ? 'Power blocked by lift screen: second quality runs hypertrophy' : 'Non-barbell tier trains power only through Hybrid: second quality runs hypertrophy');
          }
          mode = 'concurrent'; second = q === 'power' ? 'P' : 'H';
        } else {
          mode = 'straight';
        }
      } else {
        mode = 'straight';
      }
      if (mode === 'straight') straightQ = a.goal === 'muscle' ? 'H' : a.goal === 'strength' ? 'S' : a.goal === 'fitness' ? 'B' : 'H';
      if (split === 'bodypart' || split === 'ppl') straightQ = 'H';
    }

    const focus = mode === 'hybrid' ? 'Strength + Power'
      : mode === 'concurrent' ? (second === 'P' ? 'Strength + Power' : 'Strength + Hypertrophy')
      : straightQ === 'S' ? 'Strength' : straightQ === 'H' ? 'Hypertrophy' : straightQ === 'B' ? 'Strength + Hypertrophy Blend' : 'General';

    const S = SPLITS[split], T = TIERS[tier];
    const vpull = verticalPullPlan(a, tier, eq);
    const kb = kbPlan(a, tier, eq, lifts);
    const usesPower = mode === 'hybrid' || second === 'P';

    const screenBits = [];
    if (T.barbell) for (const l of ['squat', 'bench', 'deadlift']) {
      const s = lifts[l].status;
      if (s === 'unsure' || s === 'pain' || s === 'no-bench') screenBits.push(`${l[0].toUpperCase() + l.slice(1)}: ${s}`);
    }
    screenBits.push(`Pull-ups: ${vpull.screened ? vpull.answer : 'no bar'}`);
    if (kb.available) screenBits.push(`KB: ${kb.pairs ? 'pairs' : 'single'}, ${kb.heavy ? 'heavy' : 'light'}, ${kb.comfort || 'swings removed'}`);

    const demoCode = ['AXIOS Demo', S.brand, `${days} Day`, T.code, focus].join(' · ');

    if (eq.db === false && tier === 'garage') notes.push('No dumbbells: barbell alternates used before core or mobility fallback');
    if (t.dbOnly) notes.push('DB only: run as DB / KB with KB options swapped to DB');
    if (lifts.squat && lifts.squat.status === 'pain' || lifts.bench && lifts.bench.status === 'pain' || lifts.deadlift && lifts.deadlift.status === 'pain') notes.push('Pain answer: advise checking with a doctor or physical therapist before training through pain');

    return {
      clientName: `${S.brand} · ${days} DAYS`,
      demoCode,
      demoKey: `${split}|${days}|${tier}`,
      screens: screenBits.join(' · '),
      split, splitLabel: S.label, brand: S.brand,
      days,
      tier, tierLabel: T.label, tierRoute: t.route,
      goal: a.goal,
      mode, focus,
      why,
      week: expandLayout(split, days, mode, second, straightQ),
      speedWave: usesPower ? speedWavePlan(split, tier, lifts) : null,
      equipment: eq,
      lifts, verticalPull: vpull, kettlebells: kb,
      notes,
      kit: { goal: GOAL_LABEL[a.goal], days: String(days), equipment: T.label, focus, split_brand: S.brand, demo_code: demoCode },
    };
  }

  /* ------------------------------------------------------------------ *
   * Survey flow: which questions apply given the answers so far
   * ------------------------------------------------------------------ */
  function questions(a) {
    const q = ['goal', 'days', 'location'];
    if (!a.location) return q;
    if (a.location === 'garage' || a.location === 'less') q.push('equipment');
    q.push('experience');
    const { tier } = resolveTier(a);
    const eq = equipmentProfile(a, tier);
    if (tier === 'fallback') {
      if (eq.pullupBar) q.push('pullups');
      return q;
    }
    for (const l of TIERS[tier].liftScreen) {
      if (l === 'bench' && !eq.bench) continue;
      q.push('lift_' + l);
    }
    q.push(...(eq.pullupBar || tier === 'full' || tier === 'commercial' ? ['pullups'] : []));
    if (a.location === 'full' || a.location === 'commercial') { q.push('gym_kb'); if (a.gymKB) q.push('kb_pairs'); }
    else if (eq.kb) q.push('kb_pairs');
    if (eq.kb) {
      const deadliftPain = a.lifts && a.lifts.deadlift === 'pain' && TIERS[tier].liftScreen.includes('deadlift');
      if (!deadliftPain) q.push('kb_comfort');
      q.push('sex', 'kb_weight');
    }
    if (!a.goal || !a.days) return q;
    // Rhythm: only when it can change the split or its setting
    const days = Number(a.days);
    let rhythmMatters;
    if (a.goal === 'explosive') rhythmMatters = TIERS[tier].barbell;
    else if (a.goal === 'fitness') rhythmMatters = true;
    else rhythmMatters = SPLITS[pickSplit({ ...a, rhythm: null }, tier, days).split].rhythm;
    if (rhythmMatters) {
      q.push('rhythm');
      if (a.rhythm === 'focus' && a.goal !== 'explosive') {
        // Fitness always sees it (power sends them to Hybrid). Others only where power can be trained.
        const lifts = liftPlan(a, tier, eq);
        if (a.goal === 'fitness' || powerOpen(tier, lifts, eq)) q.push('rhythm_followup');
      }
    }
    return q;
  }

  return { resolve, questions, resolveTier, SETTINGS, DATA: { QUESTIONS, TIERS, SPLITS, VIABILITY, TWO_DAY_CONCEDE, RANKING, LAYOUTS, SUBSTITUTION, PRESCRIPTIONS, LIFT_ALTERNATES, KB_HEAVY_KG, QUALITY } };
});
