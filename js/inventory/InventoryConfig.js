window.TLT = window.TLT || {};

// Every tunable inventory number lives here.
TLT.InvConfig = {
  VERSION: 1,

  // Carrying capacity in kg = base + perStrength * Strength attribute
  CARRY: { base: 5, perStrength: 0.2 },

  // Given ONCE per Tribute (a saved record prevents repeats)
  STARTER: [
    { defId: 'canned_food', qty: 2 },
    { defId: 'water_bottle', qty: 2 },
    { defId: 'bandage', qty: 1 }
  ],

  // World items placed the first time a Tribute enters the simulation.
  // tx/ty are tile coordinates (0-11). condition/durability are optional.
  WORLD_SPAWNS: [
    { defId: 'canned_food', qty: 3, tx: 5, ty: 5 },
    { defId: 'canned_food', qty: 2, tx: 3, ty: 9, condition: 60 },
    { defId: 'water_bottle', qty: 2, tx: 7, ty: 7 },
    { defId: 'water_bottle', qty: 1, tx: 6, ty: 3 },
    { defId: 'bandage', qty: 2, tx: 4, ty: 8 },
    { defId: 'kitchen_knife', qty: 1, tx: 9, ty: 6, durability: 80 },
    { defId: 'rope', qty: 1, tx: 2, ty: 4 },
    { defId: 'small_backpack', qty: 1, tx: 8, ty: 3 }
  ],

  DROP_SEARCH_RADIUS: 4   // tiles searched for a free spot when dropping
};