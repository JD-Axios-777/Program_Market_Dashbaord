/*
 * AXIOS demo program generator
 * Turns a resolve() result into exercises, order and prescriptions, using the 19 pattern skeletons,
 * the tier names, and the slot rules from the spec. Load after axios-rules.js.
 *
 *   AxiosRules.buildProgram(result) -> [{ week, days: [{ day, label, quality, lifts: [{ slot, name, rx, note }] }] }]
 *
 * Defaults JD can change: 2 primaries + 4 accessories / core per session; accessory rx below.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./axios-rules.js'));
  else factory(root.AxiosRules);
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';

  const REST = { main: '90–120 sec', other: '60–90 sec' };
  // Rep zones (JD, Dec 24): no overlap, so the two main lifts never share a feel.
  const ZONES = ['3–5', '6–8', '10–12', '15–20']; // Heavy, Strong, Build, Burn
  // Set ranges: the second number is optional (taken only if the last set hit the target at the week's reps left)
  const SETS = { lead: '4–5', second: '3–4', acc: '2–3' };
  // Zone index per day quality and slot. The second main lift always sits at least one zone above the lead.
  const ZONE_FOR = { S: { lead: 0, second: 1, acc: 2, iso: 2 }, P: { lead: 0, second: 1, acc: 2, iso: 2 }, B: { lead: 0, second: 2, acc: 2, iso: 2 }, H: { lead: 1, second: 2, acc: 2, iso: 3 } };
  const ISOLATION = ['biceps', 'biceps2', 'triceps', 'triceps2', 'fly', 'lateral', 'reardelt', 'hamcurl'];

  /* ---------------- 19 skeletons: slots per day label ----------------
   * role: lead | second | acc | core.  Pattern names map to the NAMES table below. */
  const L = (pat, role) => ({ pat, role });
  const UPPER = [L('hpress', 'lead'), L('upull', 'second'), L('vpress', 'acc'), L('hpull', 'acc'), L('biceps', 'acc'), L('triceps', 'acc')];
  const LOWER = [L('squat', 'lead'), L('hinge', 'second'), L('knee', 'acc'), L('hamcurl', 'acc'), L('core', 'core'), L('core2', 'core')];
  const SQ_PRESS = [L('knee', 'acc'), L('vpress', 'acc'), L('hamcurl', 'acc'), L('core', 'core')];
  const HINGE_ROW = [L('hipacc', 'acc'), L('hpull', 'acc'), L('biceps', 'acc'), L('core', 'core')];
  const SKELETONS = {
    // Total Body
    'Squat & Press': [L('squat', 'lead'), L('hpress', 'second'), ...SQ_PRESS],
    'Press & Squat': [L('hpress', 'lead'), L('squat', 'second'), ...SQ_PRESS],
    'Hinge & Row': [L('hinge', 'lead'), L('upull', 'second'), ...HINGE_ROW],
    'Row & Hinge': [L('upull', 'lead'), L('hinge', 'second'), ...HINGE_ROW],
    // Upper / Lower and Hybrid
    'Upper': UPPER, 'Lower': LOWER,
    // Dual Lift Emphasis
    'Squat / Bench': [L('squat', 'lead'), L('hpress', 'second'), L('knee', 'acc'), L('vpress', 'acc'), L('triceps', 'acc'), L('core', 'core')],
    'Bench / Squat': [L('hpress', 'lead'), L('squat', 'second'), L('knee', 'acc'), L('vpress', 'acc'), L('triceps', 'acc'), L('core', 'core')],
    'Pull / Deadlift': [L('upull', 'lead'), L('hinge', 'second'), ...HINGE_ROW],
    'Deadlift / Pull': [L('hinge', 'lead'), L('upull', 'second'), ...HINGE_ROW],
    // Body Part
    'Chest / Triceps / Delts': [L('hpress', 'lead'), L('incline', 'second'), L('fly', 'acc'), L('lateral', 'acc'), L('triceps', 'acc'), L('triceps2', 'acc')],
    'Back / Lats / Biceps': [L('upull', 'lead'), L('hpull', 'second'), L('vpullacc', 'acc'), L('reardelt', 'acc'), L('biceps', 'acc'), L('biceps2', 'acc')],
    'Back / Biceps': [L('upull', 'lead'), L('hpull', 'second'), L('vpullacc', 'acc'), L('reardelt', 'acc'), L('biceps', 'acc'), L('biceps2', 'acc')],
    'Quads / Hams / Glutes': LOWER, 'Legs / Core': LOWER,
    'Shoulders / Arms': [L('vpress', 'lead'), L('lateral', 'acc'), L('reardelt', 'acc'), L('biceps', 'acc'), L('triceps', 'acc'), L('core', 'core')],
    // PPL
    'Push': [L('hpress', 'lead'), L('vpress', 'second'), L('fly', 'acc'), L('lateral', 'acc'), L('triceps', 'acc'), L('core', 'core')],
    'Pull': [L('upull', 'lead'), L('hpull', 'second'), L('reardelt', 'acc'), L('biceps', 'acc'), L('biceps2', 'acc'), L('core', 'core')],
    'Legs': LOWER,
    'Arms / Core': [L('biceps', 'acc'), L('triceps', 'acc'), L('biceps2', 'acc'), L('triceps2', 'acc'), L('core', 'core'), L('core2', 'core')],
  };

  /* ---------------- Exercise names per tier ---------------- */
  const T = (full, commercial, garage, dbcm, dbc, dbkb, kbcal) => ({ full, commercial, garage, dbcm, dbc, dbkb, kbcal });
  const NAMES = {
    squat:    T('Back squat', 'Back squat', 'Back squat', 'DB rear-foot-elevated split squat', 'DB rear-foot-elevated split squat', 'DB rear-foot-elevated split squat', 'Double KB front squat'),
    hinge:    T('Deadlift', 'Barbell RDL', 'Deadlift', 'DB RDL', 'DB RDL', 'DB RDL', 'KB deadlift'),
    hpress:   T('Bench press', 'Bench press', 'Bench press', 'DB bench press', 'DB bench press', 'DB bench press', 'Push-up'),
    incline:  T('DB incline press', 'DB incline press', 'DB incline press', 'DB incline press', 'DB incline press', 'DB incline press', 'Feet-elevated push-up'),
    vpress:   T('Overhead press', 'Overhead press', 'Overhead press', 'DB shoulder press', 'DB shoulder press', 'DB shoulder press', 'One-arm KB press'),
    hpull:    T('Chest-supported row', 'Chest-supported machine row', 'DB row', 'Seated cable row', 'Cable row', 'DB row', 'Single-arm KB row'),
    vpullacc: T('Lat pulldown', 'Lat pulldown', 'Chin-up', 'Lat pulldown', 'High-cable pulldown', 'Chin-up', 'Chin-up'),
    knee:     T('DB split squat', 'Leg press', 'DB split squat', 'Leg press', 'Goblet squat', 'Goblet squat', 'Bulgarian split squat'),
    hamcurl:  T('Machine leg curl', 'Machine leg curl', 'Slider leg curl', 'Machine leg curl', 'Cable leg curl', 'Slider leg curl', 'Slider leg curl'),
    hipacc:   T('DB single-leg RDL', 'Back extension', 'DB single-leg RDL', 'Back extension', 'DB single-leg RDL', 'DB single-leg RDL', 'KB single-leg RDL'),
    biceps:   T('Cable curl', 'Cable curl', 'DB curl', 'Cable curl', 'Cable curl', 'DB curl', 'KB curl'),
    biceps2:  T('DB hammer curl', 'Machine preacher curl', 'DB hammer curl', 'Machine preacher curl', 'Cable hammer curl', 'DB hammer curl', 'KB hammer curl'),
    triceps:  T('Cable triceps pressdown', 'Cable triceps pressdown', 'DB overhead triceps extension', 'Cable triceps pressdown', 'Cable triceps pressdown', 'DB overhead triceps extension', 'Bodyweight triceps extension'),
    triceps2: T('Dip', 'Machine dip', 'DB skull crusher', 'Machine dip', 'Cable overhead triceps extension', 'DB skull crusher', 'Close-grip push-up'),
    fly:      T('Cable fly', 'Cable fly', 'DB fly', 'Machine fly', 'Cable fly', 'DB fly', 'KB floor press'),
    lateral:  T('Cable lateral raise', 'Cable lateral raise', 'DB lateral raise', 'Machine lateral raise', 'Cable lateral raise', 'DB lateral raise', 'Pike push-up'),
    reardelt: T('Cable face pull', 'Cable face pull', 'DB rear delt fly', 'Reverse pec deck', 'Cable face pull', 'DB rear delt fly', 'KB high pull'),
    core:     T('Hanging knee raise', 'Plank', 'Hanging knee raise', 'Plank', 'Plank', 'Dead bug', 'Hanging knee raise'),
    core2:    T('Cable crunch', 'Cable crunch', 'Plank', 'Cable crunch', 'Cable crunch', 'DB suitcase carry', 'KB suitcase carry'),
  };

  const ALTS = {
    fly: ['Deficit push-up', 'Push-up', 'DB fly', 'Band chest fly'],
    lateral: ['Pike push-up', 'Band lateral raise', 'DB lateral raise'],
    reardelt: ['Band face pull', 'Prone Y-T-W raise'],
    triceps: ['Barbell skull crusher', 'Close-grip push-up', 'Band triceps pressdown', 'Bench dip'],
    triceps2: ['Close-grip push-up', 'Barbell skull crusher', 'Bench dip', 'Band triceps pressdown'],
    biceps: ['Reverse-grip barbell curl', 'Band curl', 'DB hammer curl', 'KB hammer curl'],
    biceps2: ['Reverse-grip barbell curl', 'Band hammer curl', 'Band curl', 'KB hammer curl'],
    hpull: ['DB row', 'Underhand barbell row', 'Two-hand KB row', 'Inverted row', 'Band row'],
    vpullacc: ['Straight-arm cable pulldown', 'Chin-up', 'Underhand barbell row', 'Band pulldown', 'DB pullover'],
    vpress: ['DB shoulder press', 'Pike push-up'],
    hipacc: ['Single-leg glute bridge', 'Back extension'],
    core: ['Dead bug', 'Side plank', 'Hollow hold', 'Plank'],
  };
  // Day types that share a skeleton count as the same type for the repeat rules
  const FAMILY = { 'Squat & Press': 'SQ', 'Press & Squat': 'SQ', 'Squat / Bench': 'SQ', 'Bench / Squat': 'SQ',
    'Hinge & Row': 'HG', 'Row & Hinge': 'HG', 'Pull / Deadlift': 'HG', 'Deadlift / Pull': 'HG', 'Legs / Core': 'Lower', 'Legs': 'Lower', 'Quads / Hams / Glutes': 'Lower' };
  // Rule 3: body-part days own their arm and delt exercises
  const OWN = {
    'Arms / Core': (t, eq) => ({ biceps: eq.bench ? 'DB incline curl' : 'DB concentration curl', biceps2: eq.bench ? 'DB concentration curl' : 'Cross-body hammer curl', triceps: 'DB skull crusher', triceps2: 'Close-grip push-up' }),
    'Chest / Triceps / Delts': (t, eq) => ({ triceps: eq.cable ? 'Cable overhead triceps extension' : 'DB overhead triceps extension', triceps2: t === 'full' || t === 'commercial' ? 'Dip' : t === 'dbcm' ? 'Machine dip' : 'DB skull crusher' }),
    'Shoulders / Arms': (t, eq) => ({ lateral: eq.machines ? 'Machine lateral raise' : 'DB lateral raise', biceps: eq.machines ? 'Machine preacher curl' : 'DB incline curl', triceps: eq.cable ? 'Cable triceps pressdown' : 'Bench dip', reardelt: eq.machines ? 'Reverse pec deck' : eq.cable ? 'DB rear delt fly' : 'Prone Y-T-W raise' }),
  };
  const BARBELL = /^(Back squat|Front squat|Paused back squat|Speed back squat|Box squat|Barbell split squat|Bench press|Close-grip bench press|Paused bench press|Speed bench press|Barbell floor press|Deadlift|Paused deadlift|Speed deadlift|Barbell RDL|Overhead press|Barbell row|Incline bench press|Underhand barbell row)$/;
  const MACHINE = /^(Leg press|Hack squat|Machine|Lat pulldown|Chest-supported machine row|Seated cable row)/;
  const SINGLE_LEG = /split squat|lunge|single-leg|step-up|Bulgarian/i;
  const DB_PRESS = /^(DB (bench|incline|shoulder) press|DB bench or DB incline bench)/;
  const KB_PRESS = /KB press|clean and press/;

  /* ---------------- helpers ---------------- */
  // rep ranges only (the part after ×), never the set count
  const shift = rx => rx.replace(/× (\d+)–(\d+)/, (_, a, b) => `× ${+a + 1}–${+b + 1}`);
  const down = rx => rx.replace(/× (\d+)–(\d+)/, (_, a, b) => `× ${+a - 1}–${+b - 1}`);
  const tok = q => ({ Strength: 'S', Hypertrophy: 'H', Power: 'P', 'Strength + Hypertrophy blend': 'B', General: 'G' }[q]);

  function buildProgram(res) {
    if (res.split === 'fallback') return fallbackProgram(res);
    const tier = res.tier, eq = res.equipment, lifts = res.lifts, kb = res.kettlebells, vp = res.verticalPull;
    const tb = R.DATA.TIERS[tier].barbell;
    const dbOnly = /DB only/.test(res.tierRoute);

    // ---- names after screens ----
    function baseName(pat) {
      let n = NAMES[pat][tier];
      if (tier === 'kbcal') {
        const light = !kb.heavy, pairs = kb.pairs;
        if (pat === 'squat') n = light ? 'KB front-rack rear-foot-elevated split squat' : pairs ? 'Double KB front squat' : 'Goblet squat';
        if (pat === 'hinge') n = light ? 'KB single-leg RDL' : pairs ? 'Double KB deadlift' : 'KB deadlift';
        if (pat === 'vpress') n = pairs && !light ? 'Double KB press' : light && kb.comfort === 'full' ? 'One-arm KB clean and press' : 'One-arm KB press';
      }
      if (tier === 'dbkb' && pat === 'knee' && kb.available && kb.pairs) n = 'Double KB front squat';
      if (dbOnly) n = n.replace(/^Double KB front squat$/, 'Goblet squat').replace(/^KB /, 'DB ');
      if (tb) {
        if (pat === 'squat' && lifts.squat.barbellPrimary === false) n = lifts.squat.primary;
        if (pat === 'hinge' && lifts.deadlift.barbellPrimary === false) n = lifts.deadlift.primary;
        if (pat === 'hinge' && lifts.deadlift.status === 'pain' && tier !== 'commercial') n = 'Barbell RDL';
        if (pat === 'hpress' && lifts.bench.status === 'no-bench') n = 'Overhead press';
        else if (pat === 'hpress' && lifts.bench.barbellPrimary === false) n = lifts.bench.primary === 'DB bench or DB incline bench' ? 'DB bench press' : lifts.bench.primary;
        if (pat === 'incline' && !eq.bench) n = 'Weighted push-up';
        if (pat === 'knee' && lifts.squat.barbellPrimary === false) n = (tier === 'full' || tier === 'commercial') ? 'Leg press' : eq.kb && kb.pairs ? 'Double KB front squat' : 'Goblet squat';
        if (pat === 'hipacc' && lifts.deadlift.barbellPrimary === false && eq.db) n = 'DB single-leg RDL';
        if (!eq.db && tier === 'garage') n = n.replace(/^DB split squat$/, 'Barbell split squat').replace(/^DB row$/, 'Barbell row').replace(/^DB single-leg RDL$/, 'Single-leg glute bridge').replace(/^DB (curl|hammer curl)$/, eq.bands ? 'Band curl' : 'Barbell curl').replace(/^DB (overhead triceps extension|skull crusher)$/, eq.bands ? 'Band triceps pressdown' : 'Barbell skull crusher').replace(/^DB (fly|lateral raise|rear delt fly)$/, eq.bands ? 'Band $1' : 'Push-up');
        if (!eq.pullupBar && tier === 'garage') n = n.replace(/^Hanging knee raise$/, 'Dead bug').replace(/^Chin-up$/, eq.db ? 'DB row' : 'Barbell row');
      }
      if (pat === 'hamcurl' && n === 'Slider leg curl') n = eq.bands ? 'Band leg curl' : 'Hip iso bridge';
      return n;
    }
    const canDo = n => !((/^DB /.test(n) && !eq.db) || (/^Band /.test(n) && !eq.bands) || (/Cable|pulldown/.test(n) && !eq.cable) || (/^(Barbell|Underhand barbell)/.test(n) && !eq.barbell) || (/^Feet-elevated pike/.test(n) && !eq.bench) || (/^Plate front raise/.test(n) && !eq.barbell) || (/KB/.test(n) && !eq.kb) || (/^(Chin-up|Hanging)/.test(n) && !eq.pullupBar) || (/^Machine|Reverse pec/.test(n) && !eq.machines) || (/^(Leg press|Back extension)/.test(n) && !eq.machines && tier !== 'full' && tier !== 'commercial') || (/^(DB step-up|Heels-elevated|Half-kneeling one-arm DB|DB incline curl|DB concentration curl|Cross-body hammer curl|Two-arm DB)/.test(n) && !eq.db) || (/^Bench dip|DB incline curl/.test(n) && !eq.bench) || (/^Dip$/.test(n) && tier !== 'full' && tier !== 'commercial'));
    const upullName = () => vp.primary === 'Bodyweight pull-up' ? 'Pull-up' : vp.primary;

    // Press order: bench -> close-grip -> incline -> overhead (JD, Dec 24), adjusted for screens and equipment
    const PRESS = (() => {
      if (tier === 'kbcal') return ['Push-up', 'Deficit push-up', 'Feet-elevated push-up'];
      if (!tb) return ['DB bench press', 'DB incline press', 'DB shoulder press'];
      const b = lifts.bench;
      if (b.status === 'no-bench') return ['Overhead press', 'Weighted push-up'];
      if (b.barbellPrimary === false) return eq.db ? ['DB bench press', 'DB incline press', 'Overhead press'] : [b.primary, 'Overhead press'];
      return ['Bench press', 'Close-grip bench press', 'Incline bench press', 'Overhead press'];
    })();
    // Pull planes: vertical options follow the pull-up screen; horizontal options follow the tier
    const PULL = (() => {
      let V = [];
      if (vp.screened && vp.answer === '10+') V = ['Weighted pull-up', 'Weighted chin-up'];
      else if (vp.screened && vp.answer === '4-9') V = ['Pull-up', 'Chin-up'];
      else if (eq.cable) V = ['Lat pulldown', 'Neutral-grip lat pulldown'];
      const H = { full: ['Barbell row', 'Chest-supported row'], commercial: ['Barbell row', 'Chest-supported machine row'],
        garage: eq.db ? ['Barbell row', 'DB row'] : ['Barbell row', 'Underhand barbell row'], dbcm: ['Seated cable row', 'Machine row'],
        dbc: ['Cable row', 'DB row'], dbkb: eq.kb && !dbOnly ? ['DB row', 'Two-hand KB row'] : ['DB row', 'Two-arm DB row'],
        kbcal: ['Single-arm KB row', 'Two-hand KB row'] }[tier];
      return { V, H };
    })();
    // Rule 1 pairs: [first time, second time] for each accessory pattern, by setup
    const gym = tier === 'full' || tier === 'commercial', home = tier === 'garage' || tier === 'dbkb';
    const squatSwapped = tb && lifts.squat.barbellPrimary === false;
    const PAIRS = {
      knee: squatSwapped && gym ? ['Leg press', 'Goblet squat']
        : tier === 'full' ? ['DB split squat', 'Leg press'] : tier === 'commercial' ? ['Leg press', 'DB split squat']
        : tier === 'garage' ? ['DB split squat', 'DB step-up'] : tier === 'dbcm' ? ['Leg press', 'Goblet squat']
        : tier === 'dbc' ? ['Goblet squat', 'Heels-elevated goblet squat'] : tier === 'dbkb' ? [kb.available && kb.pairs ? 'Double KB front squat' : 'Goblet squat', 'Heels-elevated goblet squat']
        : ['Bulgarian split squat', 'KB reverse lunge'],
      hipacc: tier === 'full' ? ['DB single-leg RDL', 'Back extension'] : tier === 'commercial' || tier === 'dbcm' ? ['Back extension', 'DB single-leg RDL']
        : tier === 'kbcal' ? ['KB single-leg RDL', 'Single-leg glute bridge'] : ['DB single-leg RDL', 'Single-leg glute bridge'],
      hamcurl: (gym || tier === 'dbcm') ? ['Machine leg curl', 'Cable leg curl'] : tier === 'dbc' ? ['Cable leg curl', 'Hamstring bridge walkout'] : eq.bands ? ['Band leg curl', 'Hamstring bridge walkout'] : ['Hip iso bridge', 'Hamstring bridge walkout'],
      vpress: tier === 'kbcal' ? [null, 'Pike push-up'] : [null, eq.db ? 'Half-kneeling one-arm DB press' : null],
      hpull: { full: ['Chest-supported row', 'Cable row'], commercial: ['Chest-supported machine row', 'Cable row'], garage: ['DB row', 'Two-arm DB row'], dbcm: ['Seated cable row', 'Machine row'], dbc: ['Cable row', 'DB row'], dbkb: ['DB row', 'Two-arm DB row'], kbcal: ['Single-arm KB row', 'Two-hand KB row'] }[tier],
      biceps: eq.cable ? ['Cable curl', tier === 'dbc' ? 'Cable hammer curl' : 'DB hammer curl'] : tier === 'kbcal' ? ['KB curl', 'KB hammer curl'] : ['DB curl', 'DB hammer curl'],
      triceps: eq.cable ? ['Cable triceps pressdown', 'Cable overhead triceps extension'] : tier === 'kbcal' ? ['Bodyweight triceps extension', 'Close-grip push-up'] : ['DB overhead triceps extension', 'DB skull crusher'],
    };
    // a slot's pair: only when its current name is the pair's first option (or the first option is "whatever it already is")
    // second options for names that only show up in thin setups (no DB, light bells)
    const NAME_PAIRS = { 'Barbell split squat': 'Barbell reverse lunge', 'Single-leg glute bridge': 'Hamstring bridge walkout', 'Pike push-up': ['Feet-elevated pike push-up', 'Plate front raise'],
      'Barbell curl': 'Reverse-grip barbell curl', 'Barbell skull crusher': 'Close-grip push-up', 'Push-up': 'Deficit push-up', 'Barbell row': 'Underhand barbell row', 'Dead bug': 'Bird dog' };
    const pairFor = (pat, name) => { const p = PAIRS[pat]; if (p && p[1] && (p[0] === null || p[0] === name)) return [name, p[1]]; const np = NAME_PAIRS[name]; if (!np) return null; const opt = [].concat(np).find(n => canDo(n)); return opt ? [name, opt] : null; };
    // Rule 2 core picks: brace, crunch, side or carry
    const coreFor = i => [
      tier === 'dbkb' || tier === 'kbcal' ? 'Dead bug' : 'Plank',
      eq.pullupBar ? 'Hanging knee raise' : eq.cable ? 'Cable crunch' : 'Reverse crunch',
      eq.kb && !dbOnly ? 'KB suitcase carry' : eq.db ? 'DB suitcase carry' : 'Side plank',
    ][i];

    const weeksOut = [];
    const swingDays = [];
    let hybridPowerDays = 0;
    let dayIndex = 0;
    for (const week of res.week) {
      const leadCount = {};
      let rfessPrimary = 0, lowerDays = 0, pressIdx = 0;
      const famCount = {}, weekUse = {};
      let weekSwings = 0;
      const pull = { V: 0, H: 0, last: null };
      const days = week.map((d, di) => {
        const qparts = d.quality.split(' / ').map(tok);
        const qLead = qparts[0], qSecond = qparts[1] || qparts[0];
        const isPower = qparts.includes('P');
        const key = d.label.replace(/^[AB]: /, '');
        let slots = (SKELETONS[key] || []).map(s => ({ ...s }));

        // name each slot
        for (const s of slots) s.name = s.pat === 'upull' ? upullName() : baseName(s.pat);
        // avoid the same row twice (row primary + row accessory)
        for (const s of slots) if (s.pat === 'hpull' && slots.some(o => o !== s && o.name === s.name)) s.name = tier === 'full' ? 'Chest-supported row' : NAMES.hpull[tier] === s.name ? (eq.cable ? 'Cable row' : eq.db ? 'DB row' : 'Single-arm KB row') : NAMES.hpull[tier];

        // no exercise twice in a session: swap a repeat for the next option the equipment allows
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i];
          if (!slots.slice(0, i).some(o => o.name === s.name)) continue;
          const used = new Set(slots.map(o => o.name));
          const pick = (ALTS[s.pat] || []).concat(ALTS.core).find(n => !used.has(n) && canDo(n));
          if (pick) { s.name = pick; if (ALTS.core.includes(pick) && s.role === 'acc') s.role = 'core'; }
        }
        const lead = slots.find(s => s.role === 'lead'), second = slots.find(s => s.role === 'second');
        // squat swapped: deadlift leads lower days, squat alternate second
        if (/^(Lower|Legs|Quads|Legs \/ Core)/.test(key) && lead && second && lead.pat === 'squat' && !BARBELL.test(lead.name) && second.name === 'Deadlift') { lead.role = 'second'; second.role = 'lead'; slots = [second, lead, ...slots.filter(s => s !== lead && s !== second)]; }
        // second lower day of the week with both barbell lifts: deadlift leads heavy, a squat variation runs second
        if (/^(Lower|Legs|Quads)/.test(key) && slots[0] && slots[0].pat === 'squat' && slots[0].name === 'Back squat' && slots[1] && slots[1].name === 'Deadlift' && !isPower) {
          lowerDays++;
          if (lowerDays === 2) { const sq = slots[0], dl = slots[1]; sq.role = 'second'; dl.role = 'lead'; sq.name = tier === 'commercial' ? 'Hack squat' : 'Front squat'; slots = [dl, sq, ...slots.slice(2)]; }
        }
        // DB rear-foot-elevated split squat once a week as a primary; later squat primaries use the FFE reverse lunge
        for (const s of slots) if ((s.role === 'lead' || s.role === 'second') && /rear-foot-elevated split squat/.test(s.name)) { rfessPrimary++; if (rfessPrimary > 1) s.name = s.name.replace(/(KB front-rack|DB) rear-foot-elevated split squat/, '$1 front-foot-elevated reverse lunge'); }
        // repeat-lead variations: the second time a lift leads in a week
        const REPEAT = { 'Back squat': 'Paused back squat', 'Deadlift': 'Barbell RDL' };
        const L0 = slots.find(s => s.role === 'lead');
        if (L0) { leadCount[L0.name] = (leadCount[L0.name] || 0) + 1; if (leadCount[L0.name] === 2 && REPEAT[L0.name]) L0.name = REPEAT[L0.name]; }

        // Press rotation (JD, Dec 24): each heavy horizontal press in the week takes the next variation
        for (const s of slots) if ((s.role === 'lead' || s.role === 'second') && s.pat === 'hpress') {
          let v = PRESS[pressIdx % PRESS.length];
          const otherOverhead = slots.some(o => o !== s && o.pat === 'vpress' && (o.role === 'lead' || o.role === 'second'));
          if (otherOverhead && /Overhead|shoulder press/.test(v)) { pressIdx++; v = PRESS[pressIdx % PRESS.length]; }
          s.name = v; pressIdx++;
        }
        // Pull rotation: each heavy pull switches plane from the last one (vertical <-> horizontal), then the variation
        for (const s of slots) if ((s.role === 'lead' || s.role === 'second') && (s.pat === 'upull' || s.pat === 'hpull')) {
          let plane = pull.last ? (pull.last === 'V' ? 'H' : 'V') : (/pull-up|chin-up|pulldown/i.test(s.name) ? 'V' : 'H');
          if (plane === 'V' && !PULL.V.length) plane = 'H';
          s.name = PULL[plane][pull[plane] % PULL[plane].length];
          pull[plane]++; pull.last = plane;
        }
        // a rotated main lift can match an accessory: swap the accessory
        for (const s of slots) if ((s.role === 'acc' || s.role === 'core') && slots.some(o => o !== s && (o.role === 'lead' || o.role === 'second') && o.name === s.name)) {
          const used = new Set(slots.map(o => o.name));
          const pick = (ALTS[s.pat] || []).concat(ALTS.core).find(n => !used.has(n) && canDo(n));
          if (pick) s.name = pick;
        }

        // ===== Repeat rules (JD, Dec 24) =====
        const fam = FAMILY[key] || key;
        const occ = famCount[fam] || 0; famCount[fam] = occ + 1;
        // Rule 3: body-part days own their arm and delt picks
        const own = OWN[key] && OWN[key](tier, eq);
        if (own) for (const s of slots) if (s.role === 'acc' && own[s.pat] && canDo(own[s.pat])) s.name = own[s.pat];
        // Rule 1: the second time a day type comes up in the week, accessories take their second option
        for (const s of slots) if (s.role === 'acc') {
          const pr = pairFor(s.pat, s.name);
          if (pr && occ % 2 === 1 && canDo(pr[1]) && !slots.some(o => o !== s && o.name === pr[1])) s.name = pr[1];
        }
        // Rule 2: core rotates by type across the week's training days (brace, crunch, side or carry)
        const coreSlots = slots.filter(s => s.role === 'core');
        coreSlots.forEach((s, ci) => { const pick = coreFor((di + ci) % 3); if (pick && !slots.some(o => o !== s && o.name === pick)) s.name = pick; });
        // A second Plank in the week becomes a Supine Leg Raise (JD, Dec 24)
        for (const s of slots) if (s.name === 'Plank' && weekUse['Plank'] && !slots.some(o => o.name === 'Supine leg raise')) s.name = 'Supine leg raise';
        // Rule 4: no accessory more than twice a week, and never twice on the same day type
        for (const s of slots) if (s.role === 'acc' || s.role === 'core') {
          const u = weekUse[s.name];
          if (u && (u.n >= 2 || u.fams.has(fam))) {
            const used = new Set(slots.map(o => o.name));
            const pr = pairFor(s.pat, s.name) || [];
            const pool = pr.concat(ALTS[s.pat] || [], s.role === 'core' ? ALTS.core : []);
            const pick = pool.find(n => n !== s.name && !used.has(n) && canDo(n) && !(weekUse[n] && (weekUse[n].n >= 2 || weekUse[n].fams.has(fam))));
            if (pick) s.name = pick;
          }
        }
        for (const s of slots) if (s.role === 'acc' || s.role === 'core') { const u = weekUse[s.name] || (weekUse[s.name] = { n: 0, fams: new Set() }); u.n++; u.fams.add(fam); }

        // 0–3 pull-ups with a bar: a path to the first pull-up. One accessory on each pull day becomes negatives.
        if (eq.pullupBar && vp.screened && vp.answer === '0-3' && slots.some(o => (o.role === 'lead' || o.role === 'second') && (o.pat === 'upull' || o.pat === 'hpull'))) {
          const t = ['biceps', 'vpullacc', 'hpull', 'biceps2'].map(p => slots.find(o => o.role === 'acc' && o.pat === p)).find(Boolean);
          if (t) { t.name = 'Negative pull-up'; t.neg = true; }
        }

        // ---- prescriptions ----
        const P = R.DATA.PRESCRIPTIONS;
        const isDB = n => !BARBELL.test(n) && !MACHINE.test(n) && !/^Weighted (pull|chin)-up$/.test(n);
        // Main-lift prescription from the zone table. DB / KB main lifts move up one zone (lighter loads).
        let leadZone = null;
        function primaryRx(s, q, slotRole) {
          const n = s.name, sets = SETS[slotRole];
          if (q === 'G') return `${sets} × 8–15`;
          // bodyweight main lifts: reps set by the week's reps left, counted as the Strong zone for spacing
          if (/^(Pull-up|Chin-up)$/.test(n)) { if (slotRole === 'lead') leadZone = 1; return `${sets} × 5–10`; }
          if (/push-up/i.test(n) && !/Weighted/.test(n)) { if (slotRole === 'lead') leadZone = 1; return `${sets} × 8–15`; }
          let z = ZONE_FOR[q][slotRole];
          if (isDB(n) && z === 0) z = 1;                                   // no 3–5 rep sets with DB / KB loads
          if (/RDL/.test(n) && z === 0) z = 1;                             // RDL rep floor of 5
          if (slotRole === 'second' && leadZone !== null) z = Math.max(z, Math.min(leadZone + 1, 2)); // always one zone above the lead
          if (/^Paused/.test(n)) z = Math.min(z, 1);
          if (slotRole === 'lead') leadZone = z;
          if (n === 'Deadlift' && z > 0) {
            if (res.split === 'dual') return `${sets} × 5–7`; // the deadlift is the point of Dual Lift Emphasis: cap it, don't swap it
            s.name = 'Barbell RDL';
          }
          const each = KB_PRESS.test(n) || /one-arm|single-arm/i.test(n) ? ' each arm' : SINGLE_LEG.test(n) ? ' each leg' : '';
          return `${sets} × ${ZONES[z]}${each}`;
        }

        const out = [];
        // power work
        if (isPower) {
          const speedable = s => (s.role === 'lead' || s.role === 'second') && /^(Back squat|Paused back squat|Bench press|Close-grip bench press|Deadlift)$/.test(s.name);
          let candidates = slots.filter(speedable);
          // Dual: power is on the second lift; Deadlift / Pull has no power
          if (res.split === 'dual') candidates = key === 'Deadlift / Pull' ? [] : candidates.filter(s => s.role === 'second');
          // Hybrid lower power days: Week 1 runs the squat for speed (the deadlift takes it next week)
          let speed = candidates[0] || null;
          if (res.split === 'hybrid' && key === 'Lower' && candidates.length > 1) { speed = candidates.find(s => s.pat === (hybridPowerDays % 2 ? 'hinge' : 'squat')) || speed; hybridPowerDays++; }
          const pressLedPower = slots[0] && slots[0].pat === 'hpress' && speed && speed.pat === 'hpress';
          const benchSwapped = tb && lifts.bench.barbellPrimary === false;
          if (res.split !== 'dual' || speed) out.push({ role: 'power', name: pressLedPower && !benchSwapped ? 'Plyo push-up' : 'Box jump', rx: '3–4 × 3' });
          if (speed) {
            speed.rx = P.power.speedLift.replace(' @ 60 / 65 / 70%, 90 sec rest', '');
            speed.note = 'Add a little weight each pair of sets. Every rep fast';
            speed.name = 'Speed ' + speed.name.toLowerCase().replace(/^(paused|close-grip) /, '');
            speed.done = true;
            const hybrid2 = res.split === 'hybrid' && res.days === 2;
            for (const s of slots) if (s !== speed && (s.role === 'lead' || s.role === 'second') && BARBELL.test(s.name) && !s.done && !(res.split === 'dual' && s.role === 'lead')) {
              if (hybrid2 || (res.split === 'hybrid' && lifts.squat.barbellPrimary !== lifts.deadlift.barbellPrimary) || res.tier === 'commercial') { s.rx = `${SETS[s.role]} × ${s.name === 'Deadlift' ? '3–5' : '6–8'}`; s.done = true; }
              else if (/squat|bench|Deadlift|deadlift/.test(s.name) && !/RDL|Overhead/.test(s.name)) { s.name = 'Paused ' + s.name.toLowerCase().replace(/^(paused|close-grip) /, ''); s.rx = `${SETS[s.role]} × 4–6`; s.done = true; }
            }
            if (res.split === 'hybrid' && key === 'Lower' && lifts.squat.barbellPrimary && lifts.deadlift.barbellPrimary && tier !== 'commercial') speed.note += speed.pat === 'squat' ? ' · the deadlift takes the speed wave next week' : ' · the squat takes the speed wave next week';
          } else {
            const swingOK = kb.available && !lifts.deadliftPain && kb.comfort && kb.comfort !== 'new';
            if (swingOK) out.push(kb.comfort === 'full'
              ? { role: 'power', name: 'KB snatch', rx: P.power.kbSingle.replace(', 90 sec rest', '') + ' each arm', note: 'Fast and crisp' }
              : { role: 'power', name: 'KB swing', rx: kb.heavy ? '4 × 12–15' : '4 × 30–60 sec', note: 'Fast and crisp' });
            else out.push({ role: 'power', name: dbOnly || eq.db ? 'DB squat jump' : 'Jump squat', rx: P.power.loadedJump });
          }
        }
        // KB swings as an accessory: hinge, lower and Total Body days, max 2 a week, never on back-to-back days
        const swingDay = /Hinge|Lower|Legs|Quads|Squat & Press|Press & Squat|Deadlift/.test(key) && !isPower;
        if (swingDay && kb.available && !lifts.deadliftPain && swingDays.filter(x => x >= dayIndex - 6).length < 2 && !swingDays.includes(dayIndex - 1)) {
          const c = slots.filter(s => s.role === 'core').pop() || slots[slots.length - 1];
          weekSwings++;
          // the second swing of the week alternates hands (JD, Dec 24)
          c.name = kb.comfort === 'new' ? 'KB deadlift (swing build-up)' : dbOnly ? c.name : weekSwings === 2 ? 'Alternating one-arm KB swing' : 'KB swing';
          c.role = 'acc'; c.swing = kb.comfort !== 'new';
          swingDays.push(dayIndex);
        }
        // primaries + accessories
        const leadS = slots.find(s => s.role === 'lead');
        for (const s of slots) {
          if (!s.rx) {
            const qL = qLead === 'P' ? 'S' : qLead, qS = qSecond === 'P' ? 'S' : qSecond;
            const A = SETS.acc, each = SINGLE_LEG.test(s.name) ? ' each leg' : /one-arm|single-arm/i.test(s.name) ? ' each arm' : '';
            if (s.role === 'lead') s.rx = primaryRx(s, qL, 'lead');
            else if (s.role === 'second') s.rx = primaryRx(s, qS, 'second');
            else if (s.swing) s.rx = kb.heavy ? (/single-arm|one-arm/i.test(s.name) ? `${A} × 8–10 each arm` : `${A} × 12–15`) : `${A} × 30–60 sec`;
            else if (/KB deadlift \(swing/.test(s.name)) s.rx = `${A} × 8–10`;
            else if (/^Hip iso bridge/.test(s.name)) s.rx = `${A} × 30–45 sec`;
            else if (/^Side plank/.test(s.name)) s.rx = `${A} × 20–30 sec each side`;
            else if (/^Hollow hold/.test(s.name)) s.rx = `${A} × 20–30 sec`;
            else if (/^Hamstring bridge walkout/.test(s.name)) s.rx = `${A} × 6–10`;
            else if (s.neg) { s.rx = `${A} × 3–5`; s.note = 'Jump or step to the top, then lower yourself for 5 seconds'; }
            else if (/carry/i.test(s.name)) s.rx = `${A} × 30–40 m each side`;
            else if (/^Plank|Pallof/.test(s.name)) s.rx = /Plank/.test(s.name) ? `${A} × 30–45 sec` : `${A} × 10–12 each side`;
            else if (s.role === 'core') s.rx = `${A} × 10–15`;
            else if (/^Nordic/.test(s.name)) s.rx = s.name === 'Nordic curl' ? `${A} × 4–6` : `${A} × 6–10`;
            else {
              // accessories follow the day's main quality (Dual: the second lift's quality)
              const qa = res.split === 'dual' ? qS : qL, zt = ZONE_FOR[qa] || ZONE_FOR.S;
              const iso = ISOLATION.includes(s.pat) && !/Dip|Close-grip push-up/i.test(s.name);
              s.rx = `${A} × ${ZONES[iso ? zt.iso : zt.acc]}${each}`;
              s.ladder = qa;
            }
          }
          out.push(s);
        }
        dayIndex++;
        return { day: d.day, label: d.label, quality: d.quality, lifts: letter(out.map(o => ({ name: o.name, rx: o.rx, note: o.note || '', role: o.role, ladder: o.ladder }))) };
      });
      weeksOut.push({ week: week[0] && week[0].week, days });
    }
    return weeksOut;
  }

  // Slot letters: opening power work = A, lead = next, second = next, then accessories in pairs
  function letter(list) {
    let g = 0, i = 0;
    const L = n => String.fromCharCode(65 + n);
    const pw = list.filter(x => x.role === 'power');
    pw.forEach((x, k) => { x.slot = L(g) + (k + 1); });
    if (pw.length) g++;
    const rest = list.filter(x => x.role !== 'power');
    for (const x of rest) {
      if (x.role === 'lead' || x.role === 'second') { x.slot = L(g++) + '1'; continue; }
      x.slot = L(g) + (i % 2 + 1); i++; if (i % 2 === 0) g++;
    }
    // Accessory rep ladder (JD, Dec 24): pairs step up one rung, and the next pair starts where the last one ended.
    // C1 = base, C2 = base + 1, D1 = base + 1, D2 = base + 2 ... Base: 8–10 on strength and power days, 10–12 on hypertrophy days.
    const accLetters = [...new Set(list.filter(x => x.role !== 'power' && x.role !== 'lead' && x.role !== 'second').map(x => x.slot[0]))];
    for (const x of list) if (x.ladder) {
      const g = accLetters.indexOf(x.slot[0]), p = +x.slot[1] - 1;
      const base = x.ladder === 'H' ? 1 : 0;
      const [lo, hi] = rungBand(x.name);
      const idx = Math.max(lo, Math.min(hi, base + g + p));
      x.rung = idx;
    }
    // if limits leave both halves of a pair on the same rung, split them: first one down if it can, else second one up
    for (const g of accLetters) {
      const pair = list.filter(x => x.ladder && x.slot[0] === g);
      if (pair.length === 2 && pair[0].rung === pair[1].rung) {
        const [a, b] = pair, [alo] = rungBand(a.name), [, bhi] = rungBand(b.name);
        if (a.rung - 1 >= alo) a.rung--; else if (b.rung + 1 <= bhi) b.rung++;
      }
    }
    for (const x of list) if (x.ladder) x.rx = x.rx.replace(/× \d+–\d+/, `× ${LADDER[x.rung]}`);
    // Rest: a main lift (or power opener) alone on its letter gets 90–120 sec; everything else 60–90 sec
    const groupSize = {};
    for (const x of list) { const g = x.slot[0]; groupSize[g] = (groupSize[g] || 0) + 1; }
    for (const x of list) x.rest = (x.role === 'power' || ((x.role === 'lead' || x.role === 'second') && groupSize[x.slot[0]] === 1)) ? REST.main : REST.other;
    for (const x of list) { x.effort = effortFor(x); if (!x.note && CUE[x.name]) x.note = CUE[x.name]; x.name = titleCase(x.name); }
    return list.map(({ slot, name, rx, note, rest, effort }) => ({ slot, name, rx, note, rest, effort }));
  }

  const LADDER = ['8–10', '10–12', '12–15', '15–20'];
  // Which rungs suit a movement: small isolation work starts at 10–12; compound and single-leg work tops out at 12–15
  function rungBand(name) {
    if (/lateral raise|rear delt|face pull|reverse pec deck|fly\b|y-t-w|pull-apart|front raise|high pull/i.test(name)) return [1, 3];
    if (/split squat|step-up|lunge|goblet|front squat|row\b|row$|press|single-leg rdl|pulldown|pullover|push-up|dip|chin-up|leg press|back extension/i.test(name)) return [0, 2];
    return [0, 3];
  }

  // One-line cues for moves most people won't know (JD, Dec 24)
  const CUE = {
    'Slider leg curl': 'Heels on a towel or slider, hips up, pull your heels in',
    'Band leg curl': 'Face down, band around your ankles anchored low, curl your heels in',
    'Hip iso bridge': 'Bridge up and hold, squeezing glutes and hamstrings',
    'Hamstring bridge walkout': 'From a bridge, walk your heels out a few steps, then back',
    'Heels-elevated goblet squat': 'Heels on a plate or wedge, hold the weight at your chest',
    'Half-kneeling one-arm DB press': 'One knee down, press one dumbbell overhead, ribs down',
    'Reverse crunch': 'On your back, curl your knees toward your chest, lift your hips',
    'Alternating one-arm KB swing': 'One hand on the bell, switch hands at the top of each rep',
    'Supine leg raise': 'On your back, low back pressed down, lower straight legs slowly, then lift',
    'Feet-elevated pike push-up': 'Feet on a bench, hips high, lower your head between your hands',
    'Plate front raise': 'Hold a plate at both edges, raise it to eye level with straight arms',
    'Dead bug': 'On your back, slowly lower the opposite arm and leg',
    'Hollow hold': 'On your back, press your low back down, lift arms and legs, hold',
    'Bird dog': 'On hands and knees, reach one arm and the opposite leg long',
    'Prone Y-T-W raise': 'Face down, lift your arms into a Y, then a T, then a W',
    'Superman hold': 'Face down, lift arms and legs off the floor and hold',
    'Inverted row': 'Under a bar at waist height, pull your chest to the bar',
    'Single-leg glute bridge': 'On your back, one foot down, drive your hips up',
    'Two-hand KB row': 'Hinge forward, row the bell to your belly with both hands',
    'Straight-arm cable pulldown': 'Arms straight, pull the bar down to your thighs',
    'Back extension': 'Hips on the pad, lower your chest, then lift back to straight',
    "World's greatest stretch": 'Lunge forward, elbow toward the floor, then rotate and reach up',
    '90/90 hip switch': 'Sit with both knees bent to one side, then swing them to the other',
    'Cat-camel': 'On hands and knees, round your back, then arch it',
    'Thoracic rotation': 'On hands and knees, hand behind your head, rotate your elbow up',
    'Glute bridge march': 'Hold a bridge and lift one foot at a time',
    'Bear crawl': 'Hands and feet, knees just off the floor, crawl forward',
    'Pike push-up': 'Hips high, lower your head toward the floor between your hands',
  };

  // Exercise names in title case (JD, Dec 24): DB Bench Press, Pull-Up, KB Swing (Build-Up). Abbreviations stay upper case.
  const KEEP_UPPER = /^(DB|KB|RDL|BW|Y-T-W)$/i, SMALL = /^(and|or|of|the|a|to|in|on|with|sec)$/;
  function titleCase(name) {
    return String(name).split(' ').map((w, i) => {
      const core = w.replace(/^[(]/, '');
      if (KEEP_UPPER.test(core)) return w.replace(core, core.toUpperCase());
      if (i > 0 && SMALL.test(core)) return w;
      return w.split('-').map(part => part.replace(/^([(]?)([a-z])/, (_, p, c) => p + c.toUpperCase())).join('-');
    }).join(' ');
  }

  // Effort (JD, Dec 24): how the first reps feel (from the rep zone) -> how the set finishes (from the slot)
  const FINISH = { lead: '1–2 left', second: '2–3 left', acc: '0–1 left', core: '0–1 left' };
  const BODYWEIGHT = /^(Supine leg raise|Feet-elevated pike push-up|Hip iso bridge|Hamstring bridge walkout|Reverse crunch|Slider leg curl|Negative pull-up|Pull-up|Chin-up|Push-up|Deficit push-up|Feet-elevated push-up|Close-grip push-up|Pike push-up|Inverted row|Bench dip|Nordic|Dead bug|Hollow|Side plank|Plank|Hanging|Ab wheel|Bodyweight|Prone|Superman|Bird dog|Glute bridge|Single-leg glute bridge|Bear crawl)/;
  function effortFor(x) {
    if (x.role === 'power' || /^Speed /.test(x.name)) return 'Light and fast → stop before a rep slows';
    const finish = FINISH[x.role] || '0–1 left';
    if (BODYWEIGHT.test(x.name) || /sec|m each| m$/.test(x.rx)) return `Steady → ${finish}`;
    const m = String(x.rx).match(/× (\d+)–(\d+)/);
    const top = m ? +m[2] : 12;
    const start = top <= 5 ? 'Heavy' : top <= 8 ? 'Moderately heavy' : top <= 12 ? 'Moderate' : 'Comfortable';
    return `${start} → ${finish}`;
  }

  /* ---------------- Calisthenics / Core / Mobility fallback ---------------- */
  function fallbackProgram(res) {
    const eq = res.equipment, vp = res.verticalPull;
    const pull = eq.pullupBar && vp.screened && vp.answer !== '0-3'
      ? { name: vp.answer === '10+' ? 'Weighted pull-up' : 'Pull-up', rx: '4 × 5–10' }
      : eq.bands ? { name: 'Band row', rx: '3 × 12–15' } : { name: 'Prone Y-T-W raise', rx: '3 × 8 each' };
    const pull2 = eq.pullupBar ? { name: 'Hanging knee raise', rx: '3 × 10–15' } : eq.bands ? { name: 'Band pull-apart', rx: '3 × 15–20' } : { name: 'Superman hold', rx: '3 × 20–30 sec' };
    const DAYS = [
      [{ name: 'Bodyweight squat', rx: '4 × 12–20' }, { name: 'Push-up', rx: '4 × 8–15' }, { name: 'Reverse lunge', rx: '3 × 8–12 each leg' }, { name: 'Pike push-up', rx: '3 × 6–10' }, { name: 'Dead bug', rx: '3 × 8 each side' }, { name: 'Plank', rx: '3 × 30–45 sec' }],
      [{ name: 'Single-leg RDL (bodyweight)', rx: '4 × 8–12 each leg' }, pull, { name: 'Glute bridge', rx: '3 × 12–15' }, pull2, { name: 'Side plank', rx: '3 × 20–30 sec each side' }, { name: 'Bird dog', rx: '3 × 8 each side' }],
      [{ name: "World's greatest stretch", rx: '2 × 5 each side' }, { name: '90/90 hip switch', rx: '2 × 8 each side' }, { name: 'Cat-camel', rx: '2 × 10' }, { name: 'Thoracic rotation', rx: '2 × 8 each side' }, { name: 'Hollow hold', rx: '3 × 20–30 sec' }, { name: 'Glute bridge march', rx: '3 × 8 each side' }],
      [{ name: 'Bulgarian split squat (bodyweight)', rx: '4 × 8–12 each leg' }, { name: 'Tempo push-up, 3-second lower', rx: '3 × 8–12' }, eq.bands ? { name: 'Band pull-apart', rx: '3 × 15–20' } : pull, { name: 'Step-up', rx: '3 × 10 each leg' }, { name: 'Bear crawl', rx: '3 × 20 m' }, { name: 'Hollow hold', rx: '3 × 20–30 sec' }],
    ];
    return res.week.map(week => ({ week: null, days: week.map((d, i) => ({ day: d.day, label: d.label, quality: d.quality,
      lifts: DAYS[i].map((x, k) => ({ slot: String.fromCharCode(65 + Math.floor(k / 2)) + (k % 2 + 1), name: titleCase(x.name), rx: x.rx, note: x.note || CUE[x.name] || '', rest: /Mobility/.test(d.label) ? 'As needed' : REST.other, effort: /Mobility/.test(d.label) ? 'Easy → smooth and controlled' : `Steady → ${k < 2 ? '1–2' : '0–1'} left` })) })) }));
  }

  R.buildProgram = buildProgram;
  R.DATA.SKELETONS = SKELETONS;
  R.DATA.NAMES = NAMES;
  return R;
});
