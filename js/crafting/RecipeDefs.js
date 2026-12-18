window.TLT = window.TLT || {};

// Recipe database. Items come from TLT.Items. Nothing here is saved per Tribute.
//   result   : { defId, qty }          mats : [{ defId, qty }] consumed on completion
//   skill / minSkill : Phase 3 skill id and the minimum level needed
//   tool     : { defId, wear } must be carried and working; loses `wear` durability per craft
//   station  : 'workbench' = you must be next to one
//   unlock   : null = known from the start, or { recipe: id } = learned by crafting that recipe
//   quality  : reserved for future use
TLT.Recipes = (function () {
  function def(o) {
    return {
      id: o.id, name: o.name, desc: o.desc, category: o.category,
      result: o.result, mats: o.mats, durationMin: o.durationMin,
      skill: o.skill || null, minSkill: o.minSkill || 0,
      tool: o.tool || null, station: o.station || null,
      unlock: o.unlock || null, quality: o.quality || null
    };
  }

  const list = [
    def({ id: 'rope', name: 'Rope', category: 'Survival',
      desc: 'Twist plant fibres into strong rope.',
      result: { defId: 'rope', qty: 1 },
      mats: [{ defId: 'wild_plant', qty: 6 }],
      durationMin: 30, skill: 'tailoring' }),

    def({ id: 'stone_knife', name: 'Stone Knife', category: 'Tools',
      desc: 'A sharp flake bound to a stick. Needed to shape wood.',
      result: { defId: 'stone_knife', qty: 1 },
      mats: [{ defId: 'stone', qty: 2 }, { defId: 'stick', qty: 1 }, { defId: 'wild_plant', qty: 2 }],
      durationMin: 30, skill: 'crafting' }),

    def({ id: 'bandage', name: 'Simple Bandage', category: 'Survival',
      desc: 'Plant fibre and crushed herb wrapped into dressings.',
      result: { defId: 'bandage', qty: 2 },
      mats: [{ defId: 'wild_plant', qty: 3 }, { defId: 'medicinal_herb', qty: 1 }],
      durationMin: 20, skill: 'tailoring' }),

    def({ id: 'container', name: 'Basic Container', category: 'Survival',
      desc: 'A woven, sealed vessel. It works exactly like an Empty Bottle.',
      result: { defId: 'empty_bottle', qty: 1 },
      mats: [{ defId: 'stick', qty: 3 }, { defId: 'wild_plant', qty: 3 }],
      durationMin: 25, skill: 'crafting' }),

    def({ id: 'wooden_spear', name: 'Wooden Spear', category: 'Weapons',
      desc: 'A branch sharpened with a stone tip. Weapons are not active yet.',
      result: { defId: 'wooden_spear', qty: 1 },
      mats: [{ defId: 'branch', qty: 1 }, { defId: 'stone', qty: 1 }, { defId: 'wild_plant', qty: 2 }],
      durationMin: 40, skill: 'crafting',
      tool: { defId: 'stone_knife', wear: 4 }, unlock: { recipe: 'stone_knife' } }),

    def({ id: 'stone_axe', name: 'Stone Axe', category: 'Tools',
      desc: 'A heavy stone head lashed to a branch. Needs a workbench.',
      result: { defId: 'stone_axe', qty: 1 },
      mats: [{ defId: 'stone', qty: 2 }, { defId: 'branch', qty: 1 }, { defId: 'rope', qty: 1 }],
      durationMin: 50, skill: 'crafting',
      tool: { defId: 'stone_knife', wear: 3 }, station: 'workbench', unlock: { recipe: 'stone_knife' } }),

    def({ id: 'firewood', name: 'Split Firewood', category: 'Materials',
      desc: 'Split branches into dry logs with an axe.',
      result: { defId: 'firewood', qty: 2 },
      mats: [{ defId: 'branch', qty: 2 }],
      durationMin: 20, skill: 'crafting',
      tool: { defId: 'stone_axe', wear: 2 }, unlock: { recipe: 'stone_axe' } }),

    def({ id: 'backpack', name: 'Simple Backpack', category: 'Equipment',
      desc: 'Sew a pack from rope and fibre. Equip it to carry more. Needs a workbench.',
      result: { defId: 'small_backpack', qty: 1 },
      mats: [{ defId: 'rope', qty: 2 }, { defId: 'wild_plant', qty: 6 }],
      durationMin: 60, skill: 'tailoring', minSkill: 10,
      station: 'workbench', unlock: { recipe: 'rope' } })
  ];

  const map = {};
  list.forEach(function (r) { map[r.id] = r; });

  return {
    list: list,
    get: function (id) { return map[id] || null; }
  };
})();
