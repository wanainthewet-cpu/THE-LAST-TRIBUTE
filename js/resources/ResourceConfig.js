window.TLT = window.TLT || {};

// Every tunable gathering number, plus the fixed node layout.
TLT.ResConfig = {
  VERSION: 1,

  GATHER: {
    skillTime: 0.30,        // at skill 100, gathering takes 30% less time
    minTimeFactor: 0.6,
    skillFail: 0.70,        // at skill 100, "found nothing" chance is cut by 70%
    minFail: 0.02,
    rainFail: 0.05,         // extra fail chance for weather-sensitive plants
    stormFail: 0.10,
    skillYieldBonus: 0.006, // chance of +1 item = skill * this
    nightSlow: 0.25,        // time multiplier at full darkness
    rainSlow: 0.30,
    fogSlow: 0.15,
    windSlow: 0.10,
    minMinutes: 5
  },

  REGEN_RAIN_BOOST: 0.5,    // regrowth runs this much faster in full rain

  // Given once to brand-new Tributes (on top of TLT.InvConfig.STARTER)
  STARTER_EXTRA: [
    { defId: 'empty_bottle', qty: 1 }
  ],

  // Dropped once into the world of Tributes saved before Phase 7
  MIGRATION_ITEMS: [
    { defId: 'empty_bottle', qty: 2, tx: 6, ty: 5 }
  ],

  // Extra water sources (simulation only)
  WATER: [
    { type: 'lake', tx: 0, ty: 0, w: 2, h: 2 }
  ],

  // Resource nodes. The id is the permanent identity saved with the Tribute.
  NODES: [
    { id: 'berry1', type: 'berry_bush', tx: 3, ty: 6 },
    { id: 'berry2', type: 'berry_bush', tx: 7, ty: 4 },
    { id: 'berry3', type: 'berry_bush', tx: 6, ty: 6 },
    { id: 'fruit1', type: 'fruit_plant', tx: 4, ty: 4 },
    { id: 'fruit2', type: 'fruit_plant', tx: 10, ty: 1 },
    { id: 'herb1', type: 'herb_patch', tx: 2, ty: 3 },
    { id: 'herb2', type: 'herb_patch', tx: 9, ty: 0 },
    { id: 'herb3', type: 'herb_patch', tx: 5, ty: 4 },
    { id: 'plant1', type: 'plant_patch', tx: 4, ty: 10 },
    { id: 'plant2', type: 'plant_patch', tx: 6, ty: 1 },
    { id: 'branch1', type: 'fallen_branches', tx: 3, ty: 2 },
    { id: 'branch2', type: 'fallen_branches', tx: 8, ty: 10 },
    { id: 'stick1', type: 'stick_patch', tx: 9, ty: 4 },
    { id: 'stick2', type: 'stick_patch', tx: 5, ty: 3 },
    { id: 'stone1', type: 'stone_pile', tx: 5, ty: 10 },
    { id: 'stone2', type: 'stone_pile', tx: 10, ty: 10 },
    { id: 'stone3', type: 'stone_pile', tx: 1, ty: 5 }
  ]
};