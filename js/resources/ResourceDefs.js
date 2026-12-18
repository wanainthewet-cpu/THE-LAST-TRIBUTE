window.TLT = window.TLT || {};

// Central resource database.
//   itemId      : inventory item given (from TLT.Items)
//   maxQty      : units a node holds (infinite: true = unlimited, e.g. water)
//   yield       : units per gather; skill adds a chance of +1
//   skill       : Phase 3 skill id (or null)   tool: item that must be carried (not used up)
//   container   : { empty, filled } items swapped when collecting (water)
//   regen       : { delayMin, everyMin, amount, rainBoost } in GAME minutes, or null
//   biomes      : where nodes of this resource may be placed
//   blockedWeather : weather ids where gathering is refused
//   edibility   : 'edible' | 'medicinal' | 'unknown' | null
TLT.Resources = (function () {
  function def(o) {
    return {
      id: o.id, name: o.name, desc: o.desc, category: o.category, itemId: o.itemId,
      maxQty: o.maxQty || 0, infinite: !!o.infinite, durationMin: o.durationMin,
      yield: o.yield || { min: 1, max: 1 }, skill: o.skill || null, tool: o.tool || null,
      container: o.container || null, failChance: o.failChance || 0,
      weatherSensitive: !!o.weatherSensitive,
      blockedWeather: o.blockedWeather || [],
      blockedText: o.blockedText || 'The weather is too bad for that.',
      regen: o.regen || null, biomes: o.biomes || [], edibility: o.edibility || null,
      actionId: o.actionId, label: o.label, verb: o.verb, popupName: o.popupName || o.name,
      failTexts: o.failTexts || ['You find nothing useful.']
    };
  }

  const list = [
    def({ id: 'berries', name: 'Wild Berries', category: 'food', itemId: 'wild_berries',
      desc: 'Red berries on a bush.',
      maxQty: 8, durationMin: 25, yield: { min: 1, max: 2 }, skill: 'foraging', failChance: 0.15,
      weatherSensitive: true, blockedWeather: ['storm'], blockedText: 'It is too stormy to forage.',
      regen: { delayMin: 120, everyMin: 90, amount: 1, rainBoost: true },
      biomes: ['grassland', 'forest', 'riverbank', 'lakeside'], edibility: 'edible',
      actionId: 'gather_berries', label: 'Pick Berries', verb: 'Picking berries', popupName: 'Berries',
      failTexts: ['You search the branches but find only unripe berries.', 'The best berries are out of reach. Nothing this time.'] }),

    def({ id: 'fruit', name: 'Wild Fruit', category: 'food', itemId: 'wild_fruit',
      desc: 'Ripe orange fruit.',
      maxQty: 5, durationMin: 30, yield: { min: 1, max: 2 }, skill: 'foraging', failChance: 0.20,
      weatherSensitive: true, blockedWeather: ['storm'], blockedText: 'It is too stormy to forage.',
      regen: { delayMin: 240, everyMin: 180, amount: 1, rainBoost: true },
      biomes: ['forest', 'grassland'], edibility: 'edible',
      actionId: 'gather_fruit', label: 'Pick Fruit', verb: 'Picking fruit', popupName: 'Fruit',
      failTexts: ['The fruit you can reach is bruised and spoiled.', 'You pick around but find nothing ripe.'] }),

    def({ id: 'herbs', name: 'Medicinal Herbs', category: 'plant', itemId: 'medicinal_herb',
      desc: 'Leafy herbs with a sharp smell.',
      maxQty: 5, durationMin: 35, yield: { min: 1, max: 1 }, skill: 'herbalism', failChance: 0.30,
      weatherSensitive: true, blockedWeather: ['storm'], blockedText: 'It is too stormy to look for herbs.',
      regen: { delayMin: 360, everyMin: 300, amount: 1, rainBoost: true },
      biomes: ['forest', 'grassland', 'lakeside', 'riverbank'], edibility: 'medicinal',
      actionId: 'gather_herbs', label: 'Gather Herbs', verb: 'Gathering herbs', popupName: 'Herbs',
      failTexts: ['You cannot tell the useful leaves from the weeds.', 'Nothing here looks worth taking.'] }),

    def({ id: 'plants', name: 'Common Wild Plants', category: 'plant', itemId: 'wild_plant',
      desc: 'Ordinary green plants. You cannot tell if they are safe to eat.',
      maxQty: 8, durationMin: 20, yield: { min: 1, max: 3 }, skill: 'foraging', failChance: 0.10,
      weatherSensitive: true, blockedWeather: ['storm'], blockedText: 'It is too stormy to forage.',
      regen: { delayMin: 120, everyMin: 120, amount: 1, rainBoost: true },
      biomes: ['grassland', 'riverbank', 'lakeside', 'forest'], edibility: 'unknown',
      actionId: 'gather_plants', label: 'Gather Plants', verb: 'Gathering plants', popupName: 'Plants',
      failTexts: ['The stems are too tough and snap apart. Nothing gathered.'] }),

    def({ id: 'branches', name: 'Fallen Branches', category: 'material', itemId: 'branch',
      desc: 'Heavy branches on the ground.',
      maxQty: 6, durationMin: 20, yield: { min: 1, max: 2 },
      biomes: ['forest', 'grassland'],
      actionId: 'gather_branches', label: 'Collect Branches', verb: 'Collecting branches', popupName: 'Branches' }),

    def({ id: 'sticks', name: 'Dry Sticks', category: 'material', itemId: 'stick',
      desc: 'Thin dry sticks.',
      maxQty: 10, durationMin: 15, yield: { min: 2, max: 4 },
      biomes: ['forest', 'grassland', 'riverbank'],
      actionId: 'gather_sticks', label: 'Collect Sticks', verb: 'Collecting sticks', popupName: 'Sticks' }),

    def({ id: 'stones', name: 'Loose Stones', category: 'material', itemId: 'stone',
      desc: 'Hand-sized stones.',
      maxQty: 8, durationMin: 25, yield: { min: 1, max: 2 },
      biomes: ['rocky', 'riverbank'],
      actionId: 'gather_stones', label: 'Collect Stones', verb: 'Collecting stones', popupName: 'Stones' }),

    def({ id: 'water', name: 'Water', category: 'water', itemId: 'water_bottle',
      desc: 'Fresh water.', infinite: true, durationMin: 10,
      container: { empty: 'empty_bottle', filled: 'water_bottle' },
      biomes: ['riverbank', 'lakeside'],
      actionId: 'collect_water', label: 'Collect Water', verb: 'Filling bottle', popupName: 'Water' })
  ];

  const map = {};
  list.forEach(function (d) { map[d.id] = d; });

  return {
    list: list,
    defs: map,
    get: function (id) { return map[id] || null; }
  };
})();