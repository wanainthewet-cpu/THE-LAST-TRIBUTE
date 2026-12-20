window.TLT = window.TLT || {};

// Every tunable stealth / sound number lives here.
// Noise intensity is 0..1; its radius in tiles = intensity * RADIUS_MAX, then scaled by the environment.
TLT.StealthConfig = {
  VERSION: 1,
  RADIUS_MAX: 16,
  HEAR_REF: 6.5,            // an animal with hear = 6.5 hears a noise at exactly its radius
  POS_ERR: 0.18,            // heard position error as a fraction of distance
  PROX: 1.8,                // closer than this, an animal always notices you (no invisibility)
  STEP_MS: 650,             // game-speed ms between footstep sounds
  MAX_EVENTS: 24,
  HIDDEN_NOISE: 0.6,        // hiding in vegetation muffles what you do
  REPORT_GAP: 6000,         // game-speed ms between detection messages
  ALERT_SHOW_MS: 4000,      // real ms the HEARD indicator stays up
  LIFE: { step: 1200, gather: 2000, harvest: 2000, craft: 2000, fish: 2500, combat: 3500, misc: 2500, dev: 2500, def: 2500 },

  MODE: {
    sneak: { speed: 0.55, step: 0.07, sight: 0.65, work: 0.8 },
    walk:  { speed: 1,    step: 0.22, sight: 1,    work: 1 },
    run:   { speed: 1.5,  step: 0.5,  sight: 1.25, work: 1 }
  },
  RUN: { fatigue: 10, energy: 7, thirst: 1.5, stopEnergy: 15, stopFatigue: 90 },

  // weather and terrain effect on how far a sound carries (multipliers)
  ENV: { rain: 0.5, storm: 0.55, wind: 0.25, night: 0.15, min: 0.2, max: 1.4,
    biome: { forest: 0.85, grassland: 1, rocky: 1.15, lakeside: 0.9, riverbank: 0.9 } },

  // cover when hidden: extra sight multiplier by object type (the existing hide already cuts sight)
  COVER: { bush: 1, berry_bush: 1, fruit_plant: 0.85 },

  // trees and rocks partly block the view between animal and player
  LOS: { blockers: ['tree', 'rock'], per: 0.6, min: 0.35, step: 0.5 },

  // noise from queued jobs: first match wins. every = repeat interval in game-speed ms (0 = once at start)
  JOBS: [
    { rx: /^search_tracks|^track_animal|^observe/, kind: 'misc', i: 0.04, every: 0 },
    { rx: /^gather_stones/, kind: 'gather', i: 0.32, every: 2200 },
    { rx: /^gather_(branches|sticks)/, kind: 'gather', i: 0.30, every: 2200 },
    { rx: /^(gather_|collect_)/, kind: 'gather', i: 0.20, every: 2500 },
    { rx: /^harvest_/, kind: 'harvest', i: 0.30, every: 2000 },
    { rx: /^craft_/, kind: 'craft', i: 0.38, every: 1500 },
    { rx: /^cast_/, kind: 'fish', i: 0.12, every: 3500 },
    { rx: /^use_workbench/, kind: 'craft', i: 0.15, every: 0 },
    { rx: /^pickup/, kind: 'misc', i: 0.10, every: 0 },
    { rx: /^repair_cloth/, kind: 'misc', i: 0.10, every: 3000 },
    { rx: /^treat_/, kind: 'misc', i: 0.05, every: 0 },
    { rx: /^search$/, kind: 'misc', i: 0.12, every: 0 },
    { rx: /^(inspect|hide)/, kind: 'misc', i: 0.06, every: 0 },
    { rx: /^(drink|drink_water|eat)$/, kind: 'misc', i: 0.07, every: 0 },
    { rx: /^(rest|sleep)$/, kind: 'misc', i: 0.02, every: 0 }
  ],

  // combat noise by weapon item (times COMBAT.base)
  COMBAT: { base: 0.85, weapon: { wooden_spear: 0.8, stone_axe: 1.0, kitchen_knife: 0.7, stone_knife: 0.7 }, def: 0.8 },

  // how each species reacts to sound
  //   gain = fear added at full strength (x species fearLevel)   investigate = chance to go and look
  //   approach = how close to the sound it will come   hearMul = hearing quality
  SOUND: {
    deer:   { gain: 30, investigate: 0.14, approach: 4.5, hearMul: 1.0 },
    rabbit: { gain: 46, investigate: 0.05, approach: 5.0, hearMul: 1.1 },
    wolf:   { gain: 14, investigate: 0.55, approach: 5.5, hearMul: 1.3 },
    bird:   { gain: 42, investigate: 0.07, approach: 5.0, hearMul: 1.0 },
    def:    { gain: 30, investigate: 0.1,  approach: 5.0, hearMul: 1.0 }
  },

  RINGS: { minI: 0.2, gapMs: 900, lifeMs: 900, maxR: 9 }
};