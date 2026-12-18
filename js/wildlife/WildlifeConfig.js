window.TLT = window.TLT || {};

// Every tunable wildlife number lives here.
TLT.WildConfig = {
  VERSION: 1,
  MAX_TOTAL: 8,            // animals alive at once
  DEV_EXTRA: 4,            // extra allowed for dev spawning
  THINK_MS: 400,           // game-speed milliseconds between AI decisions
  MOVE_TIMEOUT: 15000,     // give up on a walk after this long
  CHECK_MIN: 30,           // game minutes between spawn/leave checks
  MAX_DT_MIN: 45,          // largest game-minute step used for animal needs
  MIN_SPAWN_DIST: 4,       // tiles from the player
  SPAWN_TRIES: 16,
  SPAWN_CHANCE: 0.6,
  LEAVE_CHANCE: 0.3,
  SEPARATION: 1.3,         // minimum spacing at spawn (tiles)
  UNSEEN_DIST: 8,          // an animal may only leave when hidden or at least this far

  // How well the player can be seen / heard, by what the player is doing
  SIGHT: { walking: 1, working: 0.7, idle: 0.5, resting: 0.35, sleeping: 0.2, hidden: 0.35 },
  NOISE: { walking: 1, working: 0.6, idle: 0.2, resting: 0.1, sleeping: 0.05, hidden: 0.4, rainMask: 0.5 },

  // Need relief per second of game-speed time while acting
  ACT: { graze: 4, forage: 5, drink: 9, rest: 6 },

  // [min, max] milliseconds
  TIMING: {
    idle: [1500, 4000], graze: [7000, 12000], forage: [5000, 9000],
    drink: [5000, 8000], rest: [9000, 16000], look: [2500, 4000]
  },

  TRACK: { base: 0.35, perSkill: 0.6, min: 0.1, max: 0.95, skillTime: 0.3, durationMin: 40, followMin: 180 },
  OBSERVE: { durationMin: 15 }
};