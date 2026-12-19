window.TLT = window.TLT || {};

// Central item database. Definitions only: inventories save just defId + quantity.
//   use      : action id run by "Use" (null = no effect implemented yet)
//   useNote  : message shown when Use has no effect yet
//   props    : numbers for gameplay systems (hunger/thirst are used now;
//              plant, leaves, container; maxDurability = wears with use;
//              equip = slots it can be worn in; capacityBonus = extra kg when equipped;
//              weapon = { range, acc, wear, time } hunting stats; cutter = skins and butchers;
//              perish = { perHour } freshness lost per game hour (item condition = freshness),
//              spoilsInto = item it turns into at 0; cook = reserved for a cooking phase)
TLT.Items = (function () {
  const CATEGORIES = {
    food:     { name: 'Food',     color: 0x6ec96a },
    drink:    { name: 'Drink',    color: 0x5aa8e8 },
    medical:  { name: 'Medical',  color: 0xe0605a },
    weapon:   { name: 'Weapon',   color: 0xc0a070 },
    tool:     { name: 'Tool',     color: 0xb0b0c0 },
    material: { name: 'Material', color: 0xc9955a },
    clothing: { name: 'Clothing', color: 0x9a8ad0 },
    misc:     { name: 'Misc',     color: 0x9aa0b0 }
  };

  const SLOT_NAMES = { main_hand: 'Main Hand', off_hand: 'Off Hand', backpack: 'Backpack' };

  function def(o) {
    return {
      id: o.id,
      name: o.name,
      desc: o.desc,
      category: o.category || 'misc',
      icon: o.icon || o.id,
      weight: o.weight,
      maxStack: o.maxStack || 1,
      consumable: !!o.consumable,
      usable: !!o.usable,
      use: o.use || null,
      useNote: o.useNote || '',
      droppable: o.droppable !== false,
      collectible: o.collectible !== false,
      props: o.props || {}
    };
  }

  const list = [
    def({ id: 'canned_food', name: 'Canned Food', category: 'food',
      desc: 'Sealed tinned rations from the relief stores. Filling and long lasting.',
      weight: 0.4, maxStack: 10, consumable: true, usable: true, use: 'eat',
      props: { hunger: 35 } }),

    def({ id: 'water_bottle', name: 'Water Bottle', category: 'drink',
      desc: 'A plastic bottle of clean drinking water. Leaves an empty bottle behind.',
      weight: 0.6, maxStack: 10, consumable: true, usable: true, use: 'drink_water',
      props: { thirst: 40, leaves: 'empty_bottle' } }),

    def({ id: 'bandage', name: 'Bandage', category: 'medical',
      desc: 'A roll of clean cloth for dressing wounds.',
      weight: 0.05, maxStack: 20, consumable: true, usable: true, use: null,
      useNote: 'Bandage: medical treatment is not available yet.',
      props: { heal: 15 } }),

    def({ id: 'kitchen_knife', name: 'Kitchen Knife', category: 'weapon',
      desc: 'A sharp knife. Handy for cutting, and for worse.',
      weight: 0.3, maxStack: 1,
      props: { damage: 4, maxDurability: 100, equip: ['main_hand', 'off_hand'], cutter: true,
        weapon: { range: 1.1, acc: 0.8, wear: 1, time: 1.5 } } }),

    def({ id: 'rope', name: 'Rope', category: 'material',
      desc: 'A sturdy length of rope. Useful for snares and shelter.',
      weight: 0.5, maxStack: 5 }),

    def({ id: 'small_backpack', name: 'Small Backpack', category: 'clothing',
      desc: 'A worn canvas backpack. Equip it in the Backpack slot to carry more.',
      weight: 0.8, maxStack: 1,
      props: { capacityBonus: 4, equip: ['backpack'] } }),

    def({ id: 'wild_berries', name: 'Wild Berries', category: 'food',
      desc: 'Red berries picked from a bush. Sweet, but not very filling.',
      weight: 0.05, maxStack: 30, consumable: true, usable: true, use: 'eat',
      props: { hunger: 8, plant: 'edible' } }),

    def({ id: 'firewood', name: 'Firewood', category: 'material',
      desc: 'Dry chopped logs. Good for a future fire.',
      weight: 1.2, maxStack: 10 }),

    def({ id: 'empty_bottle', name: 'Empty Bottle', category: 'tool',
      desc: 'An empty plastic bottle. Fill it at a river or lake.',
      weight: 0.1, maxStack: 10,
      props: { container: true } }),

    def({ id: 'wild_fruit', name: 'Wild Fruit', category: 'food',
      desc: 'Ripe orange fruit from a shrub. Sweet and juicy.',
      weight: 0.15, maxStack: 20, consumable: true, usable: true, use: 'eat',
      props: { hunger: 15, plant: 'edible' } }),

    def({ id: 'medicinal_herb', name: 'Medicinal Herb', category: 'medical',
      desc: 'Leafy herbs with a sharp smell. Not for eating. Useful for medicine later.',
      weight: 0.03, maxStack: 30, usable: true, use: null,
      useNote: 'Medicinal Herb: preparing medicine is not available yet.',
      props: { heal: 6, plant: 'medicinal' } }),

    def({ id: 'wild_plant', name: 'Wild Plant', category: 'material',
      desc: 'Common green plants. You cannot tell if any are safe to eat, so do not. The fibres are good for binding.',
      weight: 0.04, maxStack: 30,
      props: { plant: 'unknown' } }),

    def({ id: 'branch', name: 'Branch', category: 'material',
      desc: 'A heavy branch. Good for building later.',
      weight: 0.8, maxStack: 8 }),

    def({ id: 'stick', name: 'Stick', category: 'material',
      desc: 'A thin dry stick. Good for kindling.',
      weight: 0.1, maxStack: 30 }),

    def({ id: 'stone', name: 'Stone', category: 'material',
      desc: 'A hand-sized stone. Heavy, but useful.',
      weight: 0.5, maxStack: 10 }),

    // ----- Phase 8 -----

    def({ id: 'stone_knife', name: 'Stone Knife', category: 'tool',
      desc: 'A sharp stone flake bound to a stick. Cuts and shapes wood, skins animals, and wears out with use.',
      weight: 0.25, maxStack: 1,
      props: { damage: 3, maxDurability: 40, equip: ['main_hand', 'off_hand'], cutter: true,
        weapon: { range: 1.0, acc: 0.75, wear: 2, time: 1.5 } } }),

    def({ id: 'stone_axe', name: 'Stone Axe', category: 'tool',
      desc: 'A heavy stone head lashed to a branch. Splits wood, butchers animals, and wears out with use.',
      weight: 1.2, maxStack: 1,
      props: { damage: 6, maxDurability: 60, equip: ['main_hand'], cutter: true,
        weapon: { range: 1.3, acc: 0.65, wear: 2, time: 3 } } }),

    def({ id: 'wooden_spear', name: 'Wooden Spear', category: 'weapon',
      desc: 'A sharpened branch with a stone tip. Long reach, good for hunting.',
      weight: 1.0, maxStack: 1,
      props: { damage: 5, maxDurability: 30, equip: ['main_hand'],
        weapon: { range: 2.3, acc: 0.75, wear: 3, time: 2.5 } } }),

    // ----- Phase 10: hunting -----

    def({ id: 'raw_venison', name: 'Raw Venison', category: 'food',
      desc: 'Fresh deer meat. It spoils quickly, so eat or cook it soon.',
      weight: 0.5, maxStack: 10, consumable: true, usable: true, use: 'eat',
      props: { hunger: 22, raw: true, perish: { perHour: 2.5 }, spoilsInto: 'spoiled_meat',
        cook: { result: 'cooked_venison', hunger: 45 } } }),

    def({ id: 'raw_rabbit_meat', name: 'Raw Rabbit Meat', category: 'food',
      desc: 'Small, lean rabbit meat. It spoils quickly.',
      weight: 0.25, maxStack: 10, consumable: true, usable: true, use: 'eat',
      props: { hunger: 12, raw: true, perish: { perHour: 3.5 }, spoilsInto: 'spoiled_meat',
        cook: { result: 'cooked_rabbit', hunger: 28 } } }),

    def({ id: 'raw_wolf_meat', name: 'Raw Wolf Meat', category: 'food',
      desc: 'Tough, gamey wolf meat. It spoils quickly.',
      weight: 0.5, maxStack: 10, consumable: true, usable: true, use: 'eat',
      props: { hunger: 14, raw: true, perish: { perHour: 3.0 }, spoilsInto: 'spoiled_meat',
        cook: { result: 'cooked_wolf', hunger: 34 } } }),

    def({ id: 'raw_bird_meat', name: 'Raw Bird Meat', category: 'food',
      desc: 'A scrap of bird meat. It spoils very quickly.',
      weight: 0.15, maxStack: 10, consumable: true, usable: true, use: 'eat',
      props: { hunger: 8, raw: true, perish: { perHour: 4.0 }, spoilsInto: 'spoiled_meat',
        cook: { result: 'cooked_bird', hunger: 18 } } }),

    def({ id: 'spoiled_meat', name: 'Spoiled Meat', category: 'material',
      desc: 'Rotten meat. It stinks, crawls with flies and cannot be eaten.',
      weight: 0.4, maxStack: 20 }),

    def({ id: 'animal_hide', name: 'Animal Hide', category: 'material',
      desc: 'A large deer skin. Useful for clothing later.',
      weight: 0.9, maxStack: 6 }),

    def({ id: 'small_hide', name: 'Small Hide', category: 'material',
      desc: 'A small rabbit pelt.',
      weight: 0.2, maxStack: 10 }),

    def({ id: 'wolf_hide', name: 'Wolf Hide', category: 'material',
      desc: 'A thick grey wolf pelt. Warm and hard-wearing.',
      weight: 1.1, maxStack: 4 }),

    def({ id: 'bone', name: 'Bone', category: 'material',
      desc: 'A clean, strong bone. Can be carved into tools later.',
      weight: 0.3, maxStack: 20 }),

    def({ id: 'wolf_tooth', name: 'Wolf Tooth', category: 'material',
      desc: 'A sharp wolf fang.',
      weight: 0.02, maxStack: 30 }),

    def({ id: 'feather', name: 'Feather', category: 'material',
      desc: 'A light blue feather. Useful for arrows later.',
      weight: 0.01, maxStack: 50 })
  ];

  const map = {};
  list.forEach(function (d) { map[d.id] = d; });

  function r2(n) { return Math.round(n * 100) / 100; }

  return {
    CATEGORIES: CATEGORIES,
    list: list,
    ids: list.map(function (d) { return d.id; }),
    get: function (id) { return map[id] || null; },
    has: function (id) { return !!map[id]; },
    categoryName: function (id) { return (CATEGORIES[id] || CATEGORIES.misc).name; },
    categoryColor: function (id) { return (CATEGORIES[id] || CATEGORIES.misc).color; },

    // Readable property lines (used by Inspect)
    describe: function (d) {
      const out = [];
      const p = d.props || {};
      if (p.plant === 'edible') out.push('Edible plant food');
      else if (p.plant === 'medicinal') out.push('Medicinal plant (not edible)');
      else if (p.plant === 'unknown') out.push('Unidentified plant (not edible)');
      if (p.raw) out.push('Raw meat (cooking comes in a later phase)');
      if (p.hunger) out.push('Reduces hunger by ' + p.hunger);
      if (p.thirst) out.push('Reduces thirst by ' + p.thirst);
      if (p.perish) out.push('Spoils: loses about ' + p.perish.perHour + '% freshness per hour (faster when hot)');
      if (p.leaves) {
        const lf = map[p.leaves];
        out.push('Leaves a ' + (lf ? lf.name : 'container') + ' when used');
      }
      if (p.container) out.push('Container: fill it at a river or lake');
      if (p.heal) out.push('Healing: ' + p.heal + ' (not active yet)');
      if (p.damage) out.push('Damage: ' + p.damage);
      if (p.weapon) {
        out.push('Reach ' + p.weapon.range + ' tiles, accuracy ' + Math.round(p.weapon.acc * 100) + '%, wear ' + p.weapon.wear + ' per swing');
      }
      if (p.cutter) out.push('Cutting tool: skins and butchers animals');
      if (p.maxDurability) out.push('Durability: up to ' + p.maxDurability + ' (wears with use)');
      if (p.equip) out.push('Equips to: ' + p.equip.map(function (s) { return SLOT_NAMES[s] || s; }).join(' / '));
      if (p.capacityBonus) out.push('Carry capacity +' + p.capacityBonus + ' kg while equipped');
      out.push('Max stack: ' + d.maxStack + '   ' + (d.consumable ? 'Consumable' : 'Reusable'));
      out.push('Weight: ' + r2(d.weight) + ' kg each');
      return out;
    }
  };
})();