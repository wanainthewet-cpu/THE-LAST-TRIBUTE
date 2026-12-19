window.TLT = window.TLT || {};

// Every tunable hunting number lives here.
TLT.HuntConfig = {
  VERSION: 1,
  DMG_MULT: 4,                 // item props.damage x this = hit points of damage
  SNEAK: { dmg: 1.6, acc: 1.15, unaware: 0.6 },   // unaware = fear below cautionAt * 0.6
  HIT: {
    skillBase: 0.65, skillSpan: 0.5,     // Hunting skill 0..100 scales accuracy
    fleeing: 0.55, wary: 0.85, moving: 0.85, flank: 0.1, reachLoss: 0.25,
    minChance: 0.05, maxChance: 0.95, outOfReach: 1.35,
    effBase: 0.75, effSpan: 0.25         // fatigue (efficiency) lowers accuracy
  },
  DAMAGE: { skillBase: 0.8, skillSpan: 0.4, varMin: 0.8, varMax: 1.2 },

  SPECIES: {
    deer:   { hp: 40, hit: 1.0 },
    rabbit: { hp: 8,  hit: 0.85 },
    wolf:   { hp: 45, hit: 0.95 },
    bird:   { hp: 5,  hit: 0.7 }
  },

  // Bleeding: fraction of max hp lost per game minute, for a duration set by the wound
  BLEED: { minFrac: 0.12, rate: 0.004, baseMin: 60, perFrac: 120 },
  WOUND: { speedMin: 0.5, healPerHour: 0.04, wounded: 0.9 },

  CLUES: {
    stepTiles: 0.75, perAnimal: 36, total: 120, lifeMin: 420,
    searchRadius: 5, radiusPerSkill: 0.03, searchMin: 25, skillTime: 0.3,
    base: 0.35, skill: 0.5, agePerHour: 0.04, rain: 0.35, bloodRain: 1.4,
    night: 0.2, bloodBonus: 0.15, washRain: 2,
    terrain: { grassland: 0, forest: -0.05, lakeside: 0.08, riverbank: 0.12, rocky: -0.25 }
  },

  CARCASS: { goneMin: 2880, emptyGoneMin: 360 },

  // Meat spoilage (per-item rates are in ItemDefs props.perish)
  FRESH: { checkMin: 5, tempRef: 15, hotPerDeg: 0.08, coldBelow: 5, coldPerDeg: 0.06, coldMin: 0.4, rain: 0.1 },

  RULES: { skillTime: 0.3, yieldBase: 0.75, yieldSpan: 0.5, minMinutes: 5 },

  PARTS: {
    meat:     { label: 'Butcher Meat',  verb: 'Butchering',    noun: 'meat' },
    hide:     { label: 'Skin Hide',     verb: 'Skinning',      noun: 'hide' },
    bone:     { label: 'Collect Bone',  verb: 'Collecting bone', noun: 'bone' },
    teeth:    { label: 'Pull Teeth',    verb: 'Pulling teeth', noun: 'teeth' },
    feathers: { label: 'Pluck Feathers', verb: 'Plucking',     noun: 'feathers' }
  },

  // tool: 'cutter' = any working knife or axe (props.cutter); null = bare hands
  HARVEST: {
    deer: { parts: [
      { id: 'meat', item: 'raw_venison', min: 3, max: 5, minutes: 35, tool: 'cutter', wear: 2 },
      { id: 'hide', item: 'animal_hide', min: 1, max: 1, minutes: 30, tool: 'cutter', wear: 2 },
      { id: 'bone', item: 'bone', min: 2, max: 3, minutes: 15, tool: 'cutter', wear: 1 }
    ] },
    rabbit: { parts: [
      { id: 'meat', item: 'raw_rabbit_meat', min: 1, max: 2, minutes: 15, tool: 'cutter', wear: 1 },
      { id: 'hide', item: 'small_hide', min: 1, max: 1, minutes: 12, tool: 'cutter', wear: 1 }
    ] },
    wolf: { parts: [
      { id: 'meat', item: 'raw_wolf_meat', min: 2, max: 3, minutes: 30, tool: 'cutter', wear: 2 },
      { id: 'hide', item: 'wolf_hide', min: 1, max: 1, minutes: 35, tool: 'cutter', wear: 2 },
      { id: 'teeth', item: 'wolf_tooth', min: 2, max: 4, minutes: 10, tool: 'cutter', wear: 1 }
    ] },
    bird: { parts: [
      { id: 'meat', item: 'raw_bird_meat', min: 1, max: 1, minutes: 10, tool: null, wear: 0 },
      { id: 'feathers', item: 'feather', min: 3, max: 6, minutes: 8, tool: null, wear: 0 }
    ] }
  }
};

// Freshness helpers (condition 100 = fresh, 0 = spoiled)
TLT.Fresh = {
  value: function (c) { return (c === null || c === undefined || !isFinite(c)) ? 100 : Math.max(0, Math.min(100, c)); },
  label: function (c) {
    const v = TLT.Fresh.value(c);
    return v <= 0 ? 'Spoiled' : (v < 25 ? 'Going bad' : (v < 50 ? 'Aging' : (v < 75 ? 'Good' : 'Fresh')));
  },
  color: function (c) {
    const v = TLT.Fresh.value(c);
    return v < 25 ? '#ff9a6a' : (v < 50 ? '#ffd060' : '#9fe0a0');
  }
};