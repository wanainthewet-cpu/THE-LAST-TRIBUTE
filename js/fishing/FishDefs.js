window.TLT = window.TLT || {};

// ---------- species ----------
//   range      : kg weight range, shown to the player; small/normal/large grades span it
//   locations  : spawn weight per water location (0 or missing = not found there)
//   bias       : time-of-day multiplier on being caught
//   difficulty : 0..1 chance the fish escapes after biting (halved by a high Fishing skill)
//   perish     : freshness lost per game hour (item condition = freshness, as in Phase 10)
TLT.FishSpecies = (function () {
  const rnd = function (x) { return Math.max(0.05, Math.round(x * 20) / 20); };

  const specs = {
    small_fish: {
      name: 'Small Fish', icon: 'fish_small_fish', rarity: 'common', single: true,
      desc: 'Tiny silver fish that school in shallow water. Bony, but better than nothing.',
      prefers: 'Shallow water, river and lake', range: [0.05, 0.2], hungerPerKg: 50,
      difficulty: 0.08, perish: 4.0, locations: { river: 1.0, lake: 0.9 }, bias: {}
    },
    trout: {
      name: 'Trout', icon: 'fish_trout', rarity: 'common',
      desc: 'A speckled river trout with a pink stripe. Quick and cautious.',
      prefers: 'Cool, flowing river water', range: [0.3, 1.4], hungerPerKg: 24,
      difficulty: 0.35, perish: 2.8, locations: { river: 0.9, lake: 0.2 },
      bias: { dawn: 1.5, morning: 1.1, afternoon: 0.8, evening: 1.5, night: 0.5 }
    },
    bass: {
      name: 'Bass', icon: 'fish_bass', rarity: 'uncommon',
      desc: 'A strong green bass that lurks near cover. A fighter.',
      prefers: 'Calm lake water', range: [0.5, 2.2], hungerPerKg: 20,
      difficulty: 0.45, perish: 2.6, locations: { river: 0.2, lake: 0.9 },
      bias: { dawn: 1.1, morning: 1.3, afternoon: 0.9, evening: 1.3, night: 0.6 }
    },
    catfish: {
      name: 'Catfish', icon: 'fish_catfish', rarity: 'rare',
      desc: 'A heavy, whiskered catfish from the deep. Feeds at night.',
      prefers: 'Deep, still lake water', range: [1.0, 4.0], hungerPerKg: 12,
      difficulty: 0.6, perish: 2.4, locations: { lake: 0.7 },
      bias: { dawn: 0.9, morning: 0.6, afternoon: 0.5, evening: 1.2, night: 1.8 }
    }
  };

  const SIZES = [
    { key: 's', label: 'Small ', f: 0.15, p: 0.35 },
    { key: 'm', label: '', f: 0.5, p: 0.5 },
    { key: 'l', label: 'Large ', f: 0.9, p: 0.15 }
  ];

  const list = [];
  Object.keys(specs).forEach(function (id) {
    const sp = specs[id];
    sp.id = id;
    sp.grades = [];
    (sp.single ? [{ key: 'm', label: '', f: 0.5, p: 1 }] : SIZES).forEach(function (z) {
      const w = rnd(sp.range[0] + (sp.range[1] - sp.range[0]) * z.f);
      sp.grades.push({
        key: z.key, id: 'fish_' + id + '_' + z.key, name: z.label + sp.name, w: w, p: z.p,
        hunger: Math.max(3, Math.round(w * sp.hungerPerKg))
      });
    });
    list.push(sp);
  });

  return {
    list: list,
    get: function (id) { return specs[id] || null; }
  };
})();

// ---------- items (registered into the central item database) ----------
(function () {
  const I = TLT.Items;
  const extra = {};

  function def(o) {
    return {
      id: o.id, name: o.name, desc: o.desc, category: o.category || 'misc', icon: o.icon || o.id,
      weight: o.weight, maxStack: o.maxStack || 1, consumable: !!o.consumable, usable: !!o.usable,
      use: o.use || null, useNote: o.useNote || '', droppable: o.droppable !== false,
      collectible: o.collectible !== false, props: o.props || {}
    };
  }
  function reg(o) {
    const d = def(o);
    extra[d.id] = d;
    I.list.push(d);
    I.ids.push(d.id);
    return d;
  }

  const og = I.get;
  const oh = I.has;
  const od = I.describe;
  I.get = function (id) { return extra[id] || og(id); };
  I.has = function (id) { return !!extra[id] || oh(id); };
  I.describe = function (d) {
    const out = od.call(I, d);
    const p = d.props || {};
    if (p.fish) {
      for (let i = 0; i < out.length; i++) {
        if (out[i].indexOf('Raw meat') === 0) out[i] = 'Raw fish (cooking comes in a later phase)';
      }
    }
    if (p.rod) {
      out.push('Fishing rod: ' + Math.round(p.rod.quality * 100) + '% quality, wear ' + p.rod.wear + ' per cast' +
        (p.rod.improvised ? ', always needs bait' : ', bait optional'));
    }
    if (p.bait) out.push('Bait: raises the bite chance, one is used per cast');
    if (p.fishGear) out.push('Fishing part: used to craft a fishing rod');
    return out;
  };

  // fish: one item per size grade, so each has its true weight
  TLT.FishSpecies.list.forEach(function (sp) {
    sp.grades.forEach(function (g) {
      reg({
        id: g.id, name: g.name, category: 'food', icon: sp.icon,
        desc: sp.desc + ' This one weighs ' + g.w + ' kg. It spoils quickly.',
        weight: g.w, maxStack: 5, consumable: true, usable: true, use: 'eat',
        props: { hunger: g.hunger, raw: true, fish: sp.id, perish: { perHour: sp.perish },
          spoilsInto: 'spoiled_fish', cook: { result: 'cooked_fish', hunger: g.hunger * 2 } }
      });
    });
  });

  reg({ id: 'spoiled_fish', name: 'Spoiled Fish', category: 'material', icon: 'spoiled_fish',
    desc: 'Rotten fish. It stinks and cannot be eaten, but fish still go for it as bait.',
    weight: 0.2, maxStack: 20 });

  reg({ id: 'fishing_line', name: 'Fishing Line', category: 'material',
    desc: 'Twisted plant-fibre line, strong enough for fish.',
    weight: 0.03, maxStack: 10, props: { fishGear: 'line' } });

  reg({ id: 'fishing_hook', name: 'Fishing Hook', category: 'material',
    desc: 'A small barbed hook carved from bone or wood.',
    weight: 0.02, maxStack: 20, props: { fishGear: 'hook' } });

  reg({ id: 'fishing_bait', name: 'Fishing Bait', category: 'material',
    desc: 'Worms, grubs and scraps. Fish love it. One is used up with each baited cast.',
    weight: 0.02, maxStack: 30, props: { bait: true } });

  reg({ id: 'fishing_rod', name: 'Fishing Rod', category: 'tool',
    desc: 'A proper rod with line and hook. Carry it to fish at a river or lake. It wears with use.',
    weight: 0.7, maxStack: 1, props: { maxDurability: 80, rod: { quality: 1.0, wear: 1 } } });

  reg({ id: 'improvised_rod', name: 'Improvised Fishing Rod', category: 'tool',
    desc: 'A branch with plant-fibre line and a sharpened tip. It only works with bait and wears out fast.',
    weight: 0.8, maxStack: 1, props: { maxDurability: 25, rod: { quality: 0.6, wear: 2, improvised: true } } });
})();

// ---------- recipes (added before the crafting system builds its actions) ----------
(function () {
  const R = TLT.Recipes;
  const extra = {};
  function rec(o) {
    const r = {
      id: o.id, name: o.name, desc: o.desc, category: 'Fishing', result: o.result, mats: o.mats,
      durationMin: o.durationMin, skill: o.skill || null, minSkill: 0, tool: o.tool || null,
      station: null, unlock: null, quality: null
    };
    extra[r.id] = r;
    R.list.push(r);
  }
  const og = R.get;
  R.get = function (id) { return extra[id] || og(id); };

  rec({ id: 'fishing_line', name: 'Fishing Line', desc: 'Twist plant fibres into fishing line.',
    result: { defId: 'fishing_line', qty: 2 }, mats: [{ defId: 'wild_plant', qty: 4 }],
    durationMin: 20, skill: 'tailoring' });

  rec({ id: 'fishing_hook', name: 'Bone Hook', desc: 'Carve two hooks from a bone. Needs a Stone Knife.',
    result: { defId: 'fishing_hook', qty: 2 }, mats: [{ defId: 'bone', qty: 1 }],
    durationMin: 15, skill: 'crafting', tool: { defId: 'stone_knife', wear: 2 } });

  rec({ id: 'hook_thorn', name: 'Thorn Hook', desc: 'Whittle a crude hook from sticks. Needs a Stone Knife.',
    result: { defId: 'fishing_hook', qty: 1 }, mats: [{ defId: 'stick', qty: 2 }, { defId: 'wild_plant', qty: 1 }],
    durationMin: 15, skill: 'crafting', tool: { defId: 'stone_knife', wear: 1 } });

  rec({ id: 'fishing_rod', name: 'Fishing Rod', desc: 'A proper rod. Needs a Stone Knife, a line and a hook.',
    result: { defId: 'fishing_rod', qty: 1 },
    mats: [{ defId: 'branch', qty: 1 }, { defId: 'stick', qty: 1 }, { defId: 'fishing_line', qty: 1 }, { defId: 'fishing_hook', qty: 1 }],
    durationMin: 40, skill: 'crafting', tool: { defId: 'stone_knife', wear: 2 } });

  rec({ id: 'improvised_rod', name: 'Improvised Rod', desc: 'A branch and plant-fibre line. Works only with bait.',
    result: { defId: 'improvised_rod', qty: 1 }, mats: [{ defId: 'branch', qty: 1 }, { defId: 'wild_plant', qty: 4 }],
    durationMin: 25, skill: 'crafting' });

  rec({ id: 'bait', name: 'Bait (plants)', desc: 'Mash plants and grubs into bait.',
    result: { defId: 'fishing_bait', qty: 3 }, mats: [{ defId: 'wild_plant', qty: 2 }],
    durationMin: 10, skill: 'crafting' });

  rec({ id: 'bait_rot', name: 'Bait (rotten meat)', desc: 'Spoiled meat makes strong-smelling bait.',
    result: { defId: 'fishing_bait', qty: 3 }, mats: [{ defId: 'spoiled_meat', qty: 1 }],
    durationMin: 10, skill: 'crafting' });

  rec({ id: 'bait_fish', name: 'Bait (rotten fish)', desc: 'Spoiled fish makes strong-smelling bait.',
    result: { defId: 'fishing_bait', qty: 3 }, mats: [{ defId: 'spoiled_fish', qty: 1 }],
    durationMin: 10, skill: 'crafting' });
})();