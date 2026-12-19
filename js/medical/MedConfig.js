window.TLT = window.TLT || {};

// Every tunable medical number lives here. Fictional game balance, not medical advice.
// bleed = blood-loss percent per game hour at the start; clot = fraction that clots per hour.
TLT.MedConfig = {
  VERSION: 1,
  MAX_INJ: 8,
  SEV: {
    names: ['', 'Minor', 'Moderate', 'Severe'],
    pain: [0, 0.7, 1, 1.4], time: [0, 0.6, 1, 1.6], bleed: [0, 0.6, 1, 1.7], inf: [0, 0.7, 1, 1.4]
  },
  SUPPORT_MULT: 0.6,           // a splinted/wrapped injury hinders you this much less
  MIN_LEG: 0.35, MIN_ARM: 0.4, // slowest walking / working speed from injuries

  PARTS: {
    head:  { name: 'Head',      short: 'HEAD',  kind: 'head',  stress: 2.0, energy: 1.5, bleed: 1.15, infect: 1.0 },
    torso: { name: 'Torso',     short: 'TORSO', kind: 'torso', stress: 0,   energy: 0,   bleed: 1.25, infect: 1.2 },
    l_arm: { name: 'Left Arm',  short: 'L ARM', kind: 'arm',   stress: 0,   energy: 0,   bleed: 1.0,  infect: 1.0 },
    r_arm: { name: 'Right Arm', short: 'R ARM', kind: 'arm',   stress: 0,   energy: 0,   bleed: 1.0,  infect: 1.0 },
    l_leg: { name: 'Left Leg',  short: 'L LEG', kind: 'leg',   stress: 0,   energy: 0,   bleed: 1.0,  infect: 1.0 },
    r_leg: { name: 'Right Leg', short: 'R LEG', kind: 'leg',   stress: 0,   energy: 0,   bleed: 1.0,  infect: 1.0 }
  },

  // pain 0-100 | move = leg slowdown | work = arm slowdown | core = torso efficiency loss
  // infect = infection risk per hour while open | dressH = hours a dressing lasts
  INJ: {
    cut: { name: 'Cut', desc: 'A shallow cut. It bleeds a little and can get dirty.',
      pain: 15, bleed: 5, clot: 0.35, infect: 0.02, move: 0.08, work: 0.12, core: 0.02, recoverH: 30, open: true, dressH: 14,
      parts: ['head', 'torso', 'l_arm', 'r_arm', 'l_leg', 'r_leg'], treat: ['clean', 'bandage', 'poultice', 'kit'] },
    deep_cut: { name: 'Deep Cut', desc: 'A deep gash. It bleeds heavily and needs proper dressing.',
      pain: 30, bleed: 9, clot: 0.07, infect: 0.025, move: 0.22, work: 0.30, core: 0.08, recoverH: 72, open: true, dressH: 8,
      parts: ['torso', 'l_arm', 'r_arm', 'l_leg', 'r_leg'], treat: ['clean', 'bandage', 'poultice', 'kit'] },
    bruise: { name: 'Bruise', desc: 'A dark, tender bruise. It only needs time.',
      pain: 10, bleed: 0, clot: 0, infect: 0, move: 0.08, work: 0.10, core: 0.02, recoverH: 24, open: false, dressH: 0,
      parts: ['head', 'torso', 'l_arm', 'r_arm', 'l_leg', 'r_leg'], treat: ['poultice'] },
    sprain: { name: 'Sprain', desc: 'A twisted joint. Support it and rest.',
      pain: 28, bleed: 0, clot: 0, infect: 0, move: 0.32, work: 0.30, core: 0, recoverH: 48, open: false, dressH: 0,
      parts: ['l_arm', 'r_arm', 'l_leg', 'r_leg'], treat: ['bandage', 'splint', 'poultice', 'kit'] },
    fracture: { name: 'Fracture', desc: 'A broken bone. It needs a splint and a long rest.',
      pain: 55, bleed: 0, clot: 0, infect: 0, move: 0.6, work: 0.65, core: 0, recoverH: 120, open: false, dressH: 0,
      parts: ['l_arm', 'r_arm', 'l_leg', 'r_leg'], treat: ['splint'] },
    burn: { name: 'Burn', desc: 'A painful burn. Keep it clean and covered.',
      pain: 35, bleed: 0, clot: 0, infect: 0.03, move: 0.15, work: 0.20, core: 0.04, recoverH: 60, open: true, dressH: 14,
      parts: ['torso', 'l_arm', 'r_arm', 'l_leg', 'r_leg'], treat: ['clean', 'bandage', 'poultice', 'kit'] },
    bite: { name: 'Animal Bite', desc: 'Puncture wounds from an animal. Clean and dress them, and watch for infection.',
      pain: 35, bleed: 6, clot: 0.15, infect: 0.035, move: 0.25, work: 0.28, core: 0.1, recoverH: 72, open: true, dressH: 10,
      parts: ['torso', 'l_arm', 'r_arm', 'l_leg', 'r_leg'], treat: ['clean', 'bandage', 'poultice', 'kit'] }
  },

  // item = inventory item used; skill = existing Phase 3 skill that speeds and strengthens it
  TREAT: {
    clean:    { name: 'Clean Wound',     item: 'antiseptic',      minutes: 10, skill: 'firstaid' },
    bandage:  { name: 'Apply Bandage',   item: 'bandage',         minutes: 12, skill: 'firstaid' },
    splint:   { name: 'Apply Splint',    item: 'splint',          minutes: 20, skill: 'firstaid' },
    poultice: { name: 'Herbal Poultice', item: 'herbal_poultice', minutes: 15, skill: 'herbalism' },
    kit:      { name: 'First Aid Kit',   item: 'first_aid_kit',   minutes: 20, skill: 'firstaid' }
  },

  PAIN: { stress: 6, labels: [10, 30, 55, 80], names: ['None', 'Mild', 'Moderate', 'Severe', 'Extreme'] },
  BLOOD: { weakAt: 25, hurtAt: 50, hurtBase: 2, hurtSpan: 5, fatigue: 4, energy: 5, recover: 1.2 },
  INF: { start: 6, grow: 8, cure: 2, cleanGrow: 0.55, dressGrow: 0.75, pouGrow: 0.7,
    hurtAt: 30, hurt: 3, crit: 3, fatigue: 5, openUntil: 0.6, closeRisk: 0.3 },
  REC: { rest: 1.4, sleep: 1.8, walkStrain: 0.75, starved: 0.4, fed: 1.1, weak: 0.6, strong: 1.1, cold: 0.7,
    bleeding: 0.6, infected: 0.4, fractureBare: 0.25, sprainBare: 0.6, sprainSup: 1.2, dressed: 1.3, openBare: 0.7, poultice: 1.3 },

  // Chance an action finishes with an injury (arms). gloves = gloves reduce it, skill = this skill reduces it
  EVENTS: [
    { rx: /^harvest_/, type: 'cut', skill: 'hunting', p: 0.06, gloves: true },
    { rx: /^craft_/, type: 'cut', skill: 'crafting', p: 0.025, gloves: true },
    { rx: /^gather_stones/, type: 'bruise', skill: null, p: 0.04, gloves: true },
    { rx: /^gather_(branches|sticks)/, type: 'cut', skill: null, p: 0.03, gloves: true },
    { rx: /^repair_cloth/, type: 'cut', skill: 'tailoring', p: 0.03, gloves: false }
  ],
  // per 5 game minutes of walking
  WALK: { p: 0.012, dark: 0.8, wet: 1.4, rocky: 1.4, tired: 1.5, feet: 0.5 },
  STORM: { p: 0.015 },
  // a wounded animal at close range may lash out when you hit it
  LASH: {
    wolf: { p: 0.14, type: 'bite', text: 'The wounded wolf snaps at you in desperation!' },
    deer: { p: 0.08, type: 'bruise', text: 'The wounded deer kicks out as it bolts!' }
  },
  HIT: { minDmg: 3 }
};