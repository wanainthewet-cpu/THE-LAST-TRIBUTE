window.TLT = window.TLT || {};

// Every tunable fishing number lives here.
TLT.FishConfig = {
  VERSION: 1,

  // Fish availability per water location (units of fish)
  SPOTS: {
    river: { name: 'River', max: 14, regenPerHour: 1.2 },
    lake:  { name: 'Lake',  max: 10, regenPerHour: 0.8 }
  },
  RAIN_REGEN: 0.5,                 // regrowth is this much faster in full rain
  AVAIL: { plentiful: 0.7, fair: 0.4, scarce: 0.15 },

  // Game minutes per cast
  CAST: { baseMin: 30, skillTime: 0.25, improvisedMult: 1.3, minMinutes: 10 },

  BITE: {
    base: 0.42,
    skillBase: 0.6, skillSpan: 0.8,          // Fishing skill 0..100 -> x0.6 .. x1.4
    baitOn: 1.3, baitOff: 0.7, baitImprov: 1.0,
    availFloor: 0.2,                         // an empty pool still gives 20%
    wearFloor: 0.8, wearSpan: 0.2,           // a worn rod bites a little less
    min: 0.04, max: 0.92
  },

  TIME: { dawn: 1.25, morning: 1.05, afternoon: 0.9, evening: 1.2, night: 0.8 },
  WEATHER: { clear: 1, cloudy: 1.05, rain: 1.15, fog: 0.95, storm: 0 },
  BLOCK_WEATHER: ['storm'],

  // After a bite: chance the fish is landed = 1 - difficulty * (1 - skillHalf * skill/100)
  LAND: { skillHalf: 0.5, min: 0.2 },
  RARITY: { common: 1, uncommon: 0.6, rare: 0.3 }
};