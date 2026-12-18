window.TLT = window.TLT || {};

// Species database.
//   active : 'diurnal' | 'nocturnal' | 'crepuscular'
//   cap    : population per species   spawnMinActivity : needed activity to appear
//   speed  : tiles per second (fly = birds)
//   detect / hear : tiles   nightVision 0..1   fearLevel 0..1 (how easily scared)
//   needs  : per game hour rates and thresholds
//   ai     : fear thresholds (0-100) and behaviour weights
TLT.Animals = (function () {
  const VERBS = {
    IDLE: 'stands still, watching',
    WANDER: 'wanders about',
    FORAGE: 'searches the ground for food',
    GRAZE: 'grazes',
    DRINK: 'drinks at the water',
    REST: 'rests',
    FLEE: 'is running away',
    INVESTIGATE: 'is checking something out'
  };

  const list = {
    deer: {
      id: 'deer', name: 'Deer',
      desc: 'A slender deer with a russet coat. It grazes quietly and bolts at the first sign of danger.',
      habit: 'Deer are most active at dawn and dusk. They drink daily, shelter in forest from rain and flee if you come close.',
      preferred: 'Forest edges and grassland',
      biomes: ['forest', 'grassland'], foodBiomes: ['grassland', 'forest'],
      active: 'crepuscular', cap: 2, spawnMinActivity: 0.3, leaveBelow: 0, leaveStorm: false, minSpawnDist: 4,
      speed: { walk: 1.1, run: 4.0 },
      detect: 6, hear: 7, nightVision: 0.6, fearLevel: 0.7, startle: 1.6,
      shelter: 0.6, shelterBiomes: ['forest'], canFly: false, zigzag: false,
      needs: { hungerPerH: 8, thirstPerH: 9, energyPerH: 4, hungerGo: 55, thirstGo: 60, restBelow: 25, drinks: true, eats: 'graze' },
      ai: { fearGain: 70, fearDecay: 6, cautionAt: 30, fleeAt: 60, calmAt: 20, safeDist: 7, fleeDist: 6, stormFear: 12,
        idleP: 0.3, investigateP: 0.12, wanderMin: 1.5, wanderMax: 4, flyP: 0, retreat: false, curious: 0 },
      verbs: { GRAZE: 'grazes with its head low', REST: 'lies down to rest', INVESTIGATE: 'stares, ears forward', FLEE: 'is bounding away' },
      tex: 'animal-deer', scale: 2, shadow: { w: 30, h: 10 }
    },

    rabbit: {
      id: 'rabbit', name: 'Rabbit',
      desc: 'A small grey-brown rabbit with twitching ears. It nibbles plants and darts away at any threat.',
      habit: 'Rabbits forage near plants, freeze when unsure, then bolt in zigzags. They shelter early in rain.',
      preferred: 'Grassland and forest',
      biomes: ['grassland', 'forest'], foodBiomes: ['grassland', 'forest'],
      active: 'crepuscular', cap: 3, spawnMinActivity: 0.3, leaveBelow: 0, leaveStorm: false, minSpawnDist: 4,
      speed: { walk: 1.4, run: 5.5 },
      detect: 5, hear: 6, nightVision: 0.5, fearLevel: 1.0, startle: 2.0,
      shelter: 0.9, shelterBiomes: ['forest'], canFly: false, zigzag: true,
      needs: { hungerPerH: 10, thirstPerH: 11, energyPerH: 5, hungerGo: 50, thirstGo: 65, restBelow: 30, drinks: true, eats: 'forage' },
      ai: { fearGain: 70, fearDecay: 5, cautionAt: 25, fleeAt: 45, calmAt: 20, safeDist: 6, fleeDist: 5, stormFear: 12,
        idleP: 0.35, investigateP: 0.1, wanderMin: 1, wanderMax: 3, flyP: 0, retreat: false, curious: 0 },
      verbs: { FORAGE: 'nibbles at plants', REST: 'sits curled up', INVESTIGATE: 'freezes, nose twitching', FLEE: 'is darting away' },
      tex: 'animal-rabbit', scale: 2, shadow: { w: 18, h: 7 }
    },

    wolf: {
      id: 'wolf', name: 'Wolf',
      desc: 'A grey wolf with pale eyes. It keeps its distance and watches. It does not attack yet.',
      habit: 'Wolves roam at night, scavenge and shadow intruders at a distance. They back off if you approach.',
      preferred: 'Forest and rocky ground',
      biomes: ['forest', 'rocky'], foodBiomes: ['forest', 'rocky', 'grassland'],
      active: 'nocturnal', cap: 1, spawnMinActivity: 0.35, leaveBelow: 0.3, leaveStorm: false, minSpawnDist: 6,
      speed: { walk: 1.4, run: 5.0 },
      detect: 8, hear: 9, nightVision: 1.0, fearLevel: 0.3, startle: 1.2,
      shelter: 0.4, shelterBiomes: ['forest'], canFly: false, zigzag: false,
      needs: { hungerPerH: 4, thirstPerH: 6, energyPerH: 3, hungerGo: 60, thirstGo: 60, restBelow: 25, drinks: true, eats: 'scavenge' },
      ai: { fearGain: 70, fearDecay: 6, cautionAt: 40, fleeAt: 85, calmAt: 25, safeDist: 6, fleeDist: 6, stormFear: 0,
        idleP: 0.25, investigateP: 0.25, wanderMin: 3, wanderMax: 7, flyP: 0,
        retreat: true, keepDist: 3.5, shadowDist: 5.5, curious: 0.6 },
      verbs: { WANDER: 'prowls', FORAGE: 'sniffs around for scraps', REST: 'lies down, ears up', INVESTIGATE: 'watches you warily', FLEE: 'is backing away' },
      tex: 'animal-wolf', scale: 2, shadow: { w: 36, h: 11 }
    },

    bird: {
      id: 'bird', name: 'Bird',
      desc: 'A small blue songbird. It hops about, pecks at the ground and takes off at any movement.',
      habit: 'Birds are active by day, rest on trees and fly off at the slightest threat. They leave during storms.',
      preferred: 'Forest, lakeside and grassland',
      biomes: ['forest', 'lakeside', 'grassland'], foodBiomes: ['forest', 'lakeside', 'grassland'],
      active: 'diurnal', cap: 2, spawnMinActivity: 0.4, leaveBelow: 0, leaveStorm: true, minSpawnDist: 4,
      speed: { walk: 1.2, run: 4.5, fly: 4.5 },
      detect: 5, hear: 6, nightVision: 0.4, fearLevel: 0.9, startle: 2.2,
      shelter: 1.0, shelterBiomes: ['forest'], canFly: true, zigzag: false,
      needs: { hungerPerH: 9, thirstPerH: 8, energyPerH: 4, hungerGo: 50, thirstGo: 60, restBelow: 25, drinks: true, eats: 'forage' },
      ai: { fearGain: 70, fearDecay: 5, cautionAt: 25, fleeAt: 40, calmAt: 20, safeDist: 6, fleeDist: 6.5, stormFear: 15,
        idleP: 0.3, investigateP: 0.1, wanderMin: 1, wanderMax: 3, flyP: 0.45, retreat: false, curious: 0 },
      verbs: { FORAGE: 'pecks at the ground', REST: 'sits fluffed up', WANDER: 'hops about', FLEE: 'has taken flight' },
      tex: 'animal-bird', scale: 2, shadow: { w: 16, h: 6 }
    }
  };

  // 0..1 how active a species is at the current daylight (0 night, 1 day)
  function activity(sp, dl) {
    if (sp.active === 'diurnal') return 0.15 + 0.85 * dl;
    if (sp.active === 'nocturnal') return 1 - 0.8 * dl;
    const tw = 1 - Math.abs(dl - 0.5) * 2;      // peaks at dawn and dusk
    return 0.45 + 0.55 * tw;
  }

  return {
    VERBS: VERBS,
    list: list,
    ids: Object.keys(list),
    get: function (id) { return list[id] || null; },
    activity: activity
  };
})();