window.TLT = window.TLT || {};

// Every tunable clothing / body-temperature number lives here.
// Body temperature unit: degrees C (normal 37.0). This is a game model, not medical science.
TLT.ClothConfig = {
  VERSION: 1,

  // w = how much of the body each slot covers (sums to 1)
  SLOTS: [
    { id: 'head',  name: 'Head',  short: 'HEAD',  w: 0.15 },
    { id: 'torso', name: 'Torso', short: 'TORSO', w: 0.38 },
    { id: 'legs',  name: 'Legs',  short: 'LEGS',  w: 0.27 },
    { id: 'feet',  name: 'Feet',  short: 'FEET',  w: 0.12 },
    { id: 'hands', name: 'Hands', short: 'HANDS', w: 0.08 }
  ],

  BODY: {
    normal: 37, min: 31, max: 41,
    stepMin: 5,                 // game minutes between body updates
    tc0: 22,                    // comfortable air temperature with no clothes (C)
    tcPerIns: 14,               // each 1.0 of total warmth lowers it by this much
    dead: 3,                    // C either side of comfort with no body change
    coldSlope: 0.09,            // body C lost per C of air below comfort
    heatSlope: 0.08,            // body C gained per C of air above comfort
    heatCool: 0.5,              // heat resistance cuts heat gain by up to this
    windChill: 4, windShield: 0.5,
    rainChill: 3, wetChill: 4,
    tauAway: 1.6, tauBack: 0.8, // game hours to drift away from / back to normal
    // heat the body makes: higher = needs less warmth
    act: { idle: 0, walking: 3, working: 4, resting: -0.5, sleeping: -2.5 },
    // condition thresholds. Level = how many edges you are past.
    coldEdges: [36.4, 35.8, 35.0, 34.0], coldTo: 33.0,
    heatEdges: [37.4, 38.0, 38.8, 39.6], heatTo: 39.8,
    coldNames: ['Comfortable', 'Chilly', 'Cold', 'Very Cold', 'Hypothermia Risk'],
    heatNames: ['Comfortable', 'Warm', 'Hot', 'Very Hot', 'Heat Exhaustion Risk']
  },

  // Extra needs effects on top of the existing Phase 6 exposure hooks
  EFFECT: { coldEnergy: 6, heatEnergy: 3, effLoss: 0.3, effStart: 0.5 },

  WET: {
    rainGain: 1.8,              // wetness per game hour in full rain, no protection
    windBoost: 0.5,
    dryBase: 0.10, dryTemp: 0.012, drySun: 0.25,
    insLoss: 0.65,              // fully wet clothing keeps (1 - this) of its warmth
    canopy: { forest: 0.3 }     // biomes that shelter you from rain
  },

  DUR: {
    brokenFactor: 0.1,          // protection of a broken item
    base: 0.4, span: 0.6,       // worn items give base + span * condition
    workChance: 0.4,            // chance a work job wears a clothing piece
    stormWear: 0.04             // chance per body update in a storm
  },

  // Chance a blow lands on each area, and how much a hit wears the piece
  HIT: { areas: { torso: 0.4, legs: 0.25, head: 0.1, feet: 0.1, hands: 0.15 }, wear: [3, 5], maxProt: 0.85 },

  REPAIR: { thread: 1, fabric: 2, minutes: 30, skillTime: 0.3, restoreBase: 0.35, restoreSkill: 0.35, needleWear: 1, minMinutes: 10 }
};