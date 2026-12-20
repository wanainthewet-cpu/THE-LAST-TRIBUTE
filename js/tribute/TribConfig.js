window.TLT = window.TLT || {};

// Every tunable Tribute AI number lives here. Times are GAME MINUTES unless stated.
TLT.TribConfig = {
  VERSION: 1,
  COUNT: 2,                 // Tributes created the first time a world loads
  MAX: 4,                   // hard cap (iPhone performance)
  SPEED: 2.3,               // tiles per second of game-speed time
  FLEE_MULT: 1.7,
  THINK_MS: 1000,           // game-speed ms between decisions (per Tribute, staggered)
  THINK_JIT: 500,
  NEEDS_MIN: 5,             // game minutes between needs / mind updates
  MAX_DT: 30,               // largest game-minute step accepted per frame
  MIN_SPAWN_DIST: 4,
  SPAWN_SEP: 2.5,
  SIGHT: { base: 7, minDay: 0.5, tracking: 0.25, hidden: 0.35, avoidDist: 3.5 },
  START: { water: 1, res: 3 },          // places a Tribute already knows at the start
  MEM: { res: 14, water: 5, rest: 4, danger: 5, sounds: 5, dangerLife: 240, soundLife: 25, depletedLife: 150 },
  NOISE: { stepMs: 900, step: 0.2, fastMul: 2.2, work: 3, sneakMul: 0.45, skillCut: 0.3, posErr: 1.5 },
  ALERT: { min: 3, cool: 6, bump: 0.15 },
  DUR: { eat: 12, drinkPack: 5, drinkWater: 8, pick: 1, treat: 6, idleMin: 2, idleMax: 6,
    hide: 20, shelter: 60, investigate: 3, explore: 2 },
  REST: { fatigue: 62, keepFatigue: 28, energy: 35, keepEnergy: 70, mf: 72, keepMf: 35,
    health: 45, keepHealth: 70, maxRest: 120, maxSleep: 420 },
  WEIGHT_FULL: 0.75,        // stop gathering above this share of carrying capacity
  WARM: [['basic_shirt', 1], ['basic_pants', 1], ['basic_shoes', 1]],
  EXTRA: { cap: 0.3, jacket: 0.3, knife: 0.3, bottle: 0.5, bandage: 0.5, food: 0.8 }
};