window.TLT = window.TLT || {};

// Every tunable crafting and equipment number lives here.
TLT.CraftConfig = {
  VERSION: 1,

  // Crafting time: at skill 100 it takes (1 - time) of the base time, never below minFactor
  SKILL: { time: 0.35, minFactor: 0.55, minMinutes: 5 },

  // Crafted tools start at max durability * (durabilityMin + (1 - durabilityMin) * skill/100)
  QUALITY: { durabilityMin: 0.7 },

  // Scales an equipped item's props.capacityBonus (kg)
  BACKPACK: { multiplier: 1 },

  SLOTS: [
    { id: 'main_hand', name: 'Main Hand', short: 'MAIN' },
    { id: 'off_hand', name: 'Off Hand', short: 'OFF' },
    { id: 'backpack', name: 'Backpack', short: 'PACK' }
  ],

  // Workbench position (simulation only, tile coordinates)
  WORKBENCH: { tx: 5, ty: 7 }
};
