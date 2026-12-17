window.TLT = window.TLT || {};

// Every tunable simulation number lives here.
// Rates are per GAME HOUR unless stated otherwise.
TLT.SimConfig = {
  VERSION: 1,                    // saved as simulationVersion
  START_MINUTES: 8 * 60,         // Day 1, 08:00
  MINUTES_PER_SECOND: 2,         // game minutes per real second at 1x
  SPEEDS: [0, 1, 2, 3],          // 0 = paused
  STEP_MINUTES: 1,               // fixed simulation step (game minutes)
  MAX_FRAME_MS: 200,             // longest real frame accepted (tab switch, phone lock)
  MAX_STEPS_PER_FRAME: 10,
  AUTOSAVE_SECONDS: 20,          // real seconds of running time between autosaves
  SNAPSHOT_MS: 150,              // how often the HUD is refreshed

  START: { hunger: 15, thirst: 12, energy: 90, fatigue: 10, health: 100, stress: 10 },
  SUPPLIES: { food: 4, water: 4, max: 99, refill: 3 },
  ACTIONS: { foodHunger: 35, waterThirst: 40, riverThirst: 35 },

  RATES: { hunger: 4, thirst: 6 },

  // hunger/thirst: multiplier on RATES
  // fatigue/energy/stress: change per hour (positive = gain)
  ACTIVITY: {
    idle:     { hunger: 1.0, thirst: 1.0, fatigue: 5,   energy: -3.5, stress: 0,    physical: false, waiting: true },
    walking:  { hunger: 1.2, thirst: 1.3, fatigue: 8,   energy: -6,   stress: 0.3,  physical: true },
    working:  { hunger: 1.5, thirst: 1.6, fatigue: 10,  energy: -8,   stress: 1.5,  physical: true },
    resting:  { hunger: 0.8, thirst: 0.8, fatigue: -12, energy: 10,   stress: -6,   waiting: true, restful: true },
    sleeping: { hunger: 0.5, thirst: 0.5, fatigue: -16, energy: 14,   stress: -6,   restful: true, asleep: true }
  },

  ENDURANCE: { ref: 40, scale: 150, min: 0.75, max: 1.15 },
  EFFICIENCY: { fatigueStart: 60, energyBelow: 25, min: 0.5 },

  STRESS: {
    hungerStart: 60, hungerGain: 3,
    thirstStart: 55, thirstGain: 4,
    fatigueStart: 70, fatigueGain: 2,
    healthBelow: 40, healthGain: 2,
    idleRelax: 1.0
  },

  HEALTH: {
    hungerStart: 75, hungerDamage: 3,
    thirstStart: 65, thirstDamage: 6,
    fatigueStart: 85, fatigueDamage: 3,
    regen: 1.5, regenResting: 3, regenSleeping: 4.5,
    regenMaxHunger: 50, regenMaxThirst: 50, regenMaxFatigue: 75
  },

  MOOD: {
    base: 70, baselineScale: 1, approach: 0.35,
    hungerStart: 40, hungerW: 0.5,
    thirstStart: 40, thirstW: 0.6,
    fatigueStart: 50, fatigueW: 0.4,
    energyBelow: 40, energyW: 0.3,
    stressStart: 30, stressW: 0.5,
    healthBelow: 50, healthW: 0.4,
    restBonus: 5
  },

  // Colors in the HUD
  LEVELS: { badWarn: 60, badCritical: 80, goodWarn: 40, goodCritical: 20 }
};