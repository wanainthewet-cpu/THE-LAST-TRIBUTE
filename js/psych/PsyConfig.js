window.TLT = window.TLT || {};

// Every tunable psychological number lives here. Fictional game balance, not clinical.
// All variables use a 0-100 scale. Rates are per GAME HOUR unless stated.
TLT.PsyConfig = {
  VERSION: 1,
  START: { fear: 0, anxiety: 8, loneliness: 10, sadness: 0, panic: 0, mf: 10, awakeH: 4 },

  LEVELS: {
    fear:    { edges: [25, 50, 75], names: ['Calm', 'Uneasy', 'Afraid', 'Terrified'] },
    anxiety: { edges: [25, 50, 75], names: ['Relaxed', 'Concerned', 'Anxious', 'Highly Anxious'] },
    panic:   { edges: [20, 45, 75], names: ['Stable', 'Distressed', 'Panic', 'Severe Panic'] },
    mf:      { edges: [30, 55, 80], names: ['Sharp', 'Alert', 'Weary', 'Exhausted'] }
  },

  PREDATORS: ['wolf'],
  NOTICE: { radius: 7, closeRadius: 3.5, cooldown: 90, scanMs: 500, minAlpha: 0.3 },
  CAMP_R: 3,                       // tiles from the workbench that count as camp
  PLACE: { forest: 0.35, rocky: 0.2, riverbank: 0.1, grassland: 0.1, lakeside: 0 },

  // safety 0..1 (labels: Safe >= .75, Quiet >= .5, Uneasy >= .3, else Dangerous)
  SAFE: { base: 0.6, camp: 0.35, placeMin: 0.4, placeDark: 0.6, pred: 0.5, predRange: 10,
    storm: 0.2, dark: 0.15, hidden: 0.15 },

  FEAR:   { dark: 10, storm: 8, place: 8, predator: 40, pain: 6, decay: 5 },
  ANX:    { stress: 8, fear: 8, hunger: 4, thirst: 5, pain: 5, wound: 4, awake: 5, lonely: 2, decay: 3 },
  LONELY: { rate: 0.9, cap: 75 },
  SAD:    { lonely: 2.5, mood: 3, hurt: 1.5, starve: 1, decay: 2.2 },
  PANIC:  { fear: 30, stress: 20, wound: 8, decay: 22 },
  MENTAL: { awake: 2.2, work: 1.4, stress: 2, fear: 1.5, deprive: 3, rest: 7, sleep: 14 },

  // how the values feed back into the existing Mood and Stress
  EFFECT: { moodSad: 0.05, moodLonely: 0.025, moodAnx: 0.012, stressFear: 0.035, stressAnx: 0.035, stressPanic: 0.07,
    panicLoss: 0.3, fearLoss: 0.12, mfLoss: 0.2, lossCap: 0.35 },

  // rest quality = base + span * safety, then reduced by the factors in Psy.restQuality
  REST: { base: 0.75, span: 0.45, mfCut: 0.25, stressCut: 0.3, fearCut: 0.3, min: 0.4, max: 1.2 },

  BIG_HIT: 12, NEAR_DEATH: 20, DEPRIVED_H: 20, NOTIFY_GAP: 12, SAFE_ACT_GAP: 30,
  SAFE_ACT_RX: /^(craft_|gather_|collect_water|cast_|repair_cloth|treat_)/,

  EVENTS: {
    predator_sight: { fear: 16, anx: 8, panic: 10 },
    predator_close: { fear: 26, anx: 8, panic: 25, stress: 5 },
    injury_minor:   { fear: 3, anx: 5 },
    injury_serious: { fear: 10, anx: 10, panic: 18, stress: 7, sad: 3 },
    injury_severe:  { fear: 16, anx: 12, panic: 32, stress: 12, sad: 7 },
    big_hit:        { fear: 10, anx: 6, panic: 18, stress: 6 },
    near_death:     { fear: 14, panic: 25, sad: 6, msg: 'You are close to collapse!' },
    storm_start:    { fear: 8, anx: 6, panic: 5, msg: 'A violent storm breaks overhead.' },
    sleep_deprived: { anx: 8, sad: 3, msg: 'You have been awake far too long. Find a safe place to sleep.' },
    safe_activity:  { fear: -4, anx: -4, mood: 2, mf: -2 },
    social_contact: { lonely: -25, sad: -10, mood: 8, anx: -5, fear: -5, msg: 'Company lifts your spirits.' },
    dev_panic:      { fear: 30, anx: 20, panic: 60, stress: 10 }
  },

  MSG: {
    fear:  [null, null, 'You are afraid. Find somewhere safe.', 'You are terrified!'],
    anx:   [null, null, 'You feel anxious. Rest somewhere calm.', 'You are highly anxious.'],
    panic: [null, 'You are distressed. Take slow, careful steps.', 'PANIC! You are rattled and slower.', 'SEVERE PANIC! Get to safety.'],
    mf:    [null, null, 'Your mind is weary. Rest or sleep soon.', 'Mental exhaustion. You can barely think.'],
    calm: 'You feel calmer now.'
  }
};
