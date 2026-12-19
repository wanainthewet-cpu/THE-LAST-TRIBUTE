window.TLT = window.TLT || {};

// props.cloth = {
//   slot, ins (warmth 0-1), rain (rain proof 0-1), cool (heat resistance 0-1), phys (protection 0-1),
//   absorb (how fast it soaks), dry (how fast it dries), look (overlay drawing), colors [main, accent],
//   cover { slots, v } = also shields other slots from rain (raincoat) }
(function () {
  const I = TLT.Items;
  const extra = {};

  function def(o) {
    return {
      id: o.id, name: o.name, desc: o.desc, category: o.category || 'misc', icon: o.icon || o.id,
      weight: o.weight, maxStack: o.maxStack || 1, consumable: false, usable: false, use: null, useNote: '',
      droppable: true, collectible: true, props: o.props || {}
    };
  }
  function reg(o) {
    const d = def(o);
    extra[d.id] = d;
    I.list.push(d);
    I.ids.push(d.id);
  }
  function cloth(id, name, slot, weight, dur, c, desc) {
    reg({ id: id, name: name, category: 'clothing', desc: desc, weight: weight,
      props: { maxDurability: dur, equip: [slot], cloth: Object.assign({ slot: slot, absorb: 1, dry: 1 }, c) } });
  }

  cloth('basic_cap', 'Basic Cap', 'head', 0.1, 40,
    { ins: 0.25, rain: 0.15, cool: 0.5, phys: 0.10, dry: 1.3, look: 'cap', colors: [0x4a78a8, 0x3a5a88] },
    'A light cloth cap. Shades the sun and keeps off a little rain.');
  cloth('warm_hat', 'Warm Hat', 'head', 0.15, 50,
    { ins: 0.8, rain: 0.1, cool: 0, phys: 0.10, absorb: 1.2, dry: 0.8, look: 'hat', colors: [0xb04a3a, 0xe8e0d0] },
    'A knitted hat. Very warm, and far too hot in summer.');
  cloth('basic_shirt', 'Basic Shirt', 'torso', 0.25, 40,
    { ins: 0.3, rain: 0, cool: 0.4, phys: 0.05, dry: 1.2, look: 'shirt', colors: [0x6a8a5a, 0x4a6a3a] },
    'A thin cotton shirt. Light and quick to dry.');
  cloth('thick_shirt', 'Thick Shirt', 'torso', 0.5, 60,
    { ins: 0.6, rain: 0, cool: 0.1, phys: 0.10, absorb: 1.3, dry: 0.7, look: 'thick', colors: [0xa07a4a, 0x7a5a30] },
    'A heavy wool shirt. Warm, but slow to dry once soaked.');
  cloth('jacket', 'Jacket', 'torso', 1.0, 90,
    { ins: 0.85, rain: 0.35, cool: 0, phys: 0.35, absorb: 0.7, dry: 0.7, look: 'jacket', colors: [0x4a5a6a, 0xc0c0c8] },
    'A sturdy padded jacket. The warmest torso piece, with some protection.');
  cloth('raincoat', 'Raincoat', 'torso', 0.7, 60,
    { ins: 0.45, rain: 0.95, cool: 0.05, phys: 0.15, absorb: 0.25, dry: 1.0, look: 'raincoat', colors: [0xe0b830, 0xc09820],
      cover: { slots: ['head', 'legs'], v: 0.45 } },
    'A waxed yellow raincoat. It sheds rain and also keeps your head and legs drier.');
  cloth('basic_pants', 'Basic Pants', 'legs', 0.35, 50,
    { ins: 0.3, rain: 0, cool: 0.35, phys: 0.10, look: 'pants', colors: [0x4a5a7a, 0x3a4a6a] },
    'Plain work trousers.');
  cloth('thick_pants', 'Thick Pants', 'legs', 0.7, 80,
    { ins: 0.7, rain: 0, cool: 0.1, phys: 0.25, absorb: 1.2, dry: 0.7, look: 'thick_pants', colors: [0x6a5a3a, 0x4a3a22] },
    'Heavy lined trousers. Warm and tough.');
  cloth('basic_shoes', 'Basic Shoes', 'feet', 0.4, 50,
    { ins: 0.3, rain: 0.1, cool: 0.2, phys: 0.15, look: 'shoes', colors: [0x5a4a3a, 0x2a2018] },
    'Worn canvas shoes. Better than bare feet.');
  cloth('boots', 'Boots', 'feet', 0.9, 100,
    { ins: 0.6, rain: 0.6, cool: 0, phys: 0.40, absorb: 0.5, dry: 0.8, look: 'boots', colors: [0x5a3a22, 0x8a6a42] },
    'Tall leather boots. Warm, waterproof and protective.');
  cloth('gloves', 'Gloves', 'hands', 0.15, 40,
    { ins: 0.6, rain: 0.1, cool: 0, phys: 0.15, look: 'gloves', colors: [0xc9a35a, 0x8a6a30] },
    'Leather work gloves. They keep fingers warm and protected.');

  reg({ id: 'sewing_needle', name: 'Sewing Needle', category: 'tool',
    desc: 'A fine bone needle for mending clothes. It is not used up, but it wears out.',
    weight: 0.01, maxStack: 1, props: { maxDurability: 25, mendTool: true } });
  reg({ id: 'thread', name: 'Thread', category: 'material',
    desc: 'Twisted plant-fibre thread. One is used for each mend.', weight: 0.02, maxStack: 20 });
  reg({ id: 'fabric_scraps', name: 'Fabric Scraps', category: 'material',
    desc: 'Patches of cloth or soft hide. Two are used for each mend.', weight: 0.05, maxStack: 30 });

  // ---------- register into the central item database ----------
  const og = I.get;
  const oh = I.has;
  const od = I.describe;
  I.get = function (id) { return extra[id] || og(id); };
  I.has = function (id) { return !!extra[id] || oh(id); };
  I.describe = function (d) {
    let out = od.call(I, d);
    const c = d.props && d.props.cloth;
    if (c) {
      const sl = TLT.ClothConfig.SLOTS.find(function (s) { return s.id === c.slot; });
      out = out.filter(function (l) { return l.indexOf('Equips to:') !== 0; });
      out.push('Worn on: ' + (sl ? sl.name : c.slot));
      out.push('Warmth ' + Math.round(c.ins * 100) + '%, rain proof ' + Math.round(c.rain * 100) + '%, heat resistance ' +
        Math.round(c.cool * 100) + '%, protection ' + Math.round(c.phys * 100) + '%');
      out.push(c.absorb < 0.6 ? 'Sheds water, stays dry' : (c.absorb > 1.1 ? 'Soaks up water quickly' : 'Gets wet in rain'));
      if (c.cover) out.push('Also keeps ' + c.cover.slots.join(' and ') + ' drier in rain');
      out.push('Wet clothing loses warmth. Damaged clothing protects less.');
    }
    if (d.props && d.props.mendTool) out.push('Mending tool: needed to repair clothing');
    return out;
  };

  // ---------- recipes (added before the crafting system builds its actions) ----------
  const R = TLT.Recipes;
  const rx = {};
  function rec(o) {
    const r = { id: o.id, name: o.name, desc: o.desc, category: 'Tailoring', result: o.result, mats: o.mats,
      durationMin: o.durationMin, skill: o.skill || null, minSkill: 0, tool: o.tool || null,
      station: null, unlock: null, quality: null };
    rx[r.id] = r;
    R.list.push(r);
  }
  const rg = R.get;
  R.get = function (id) { return rx[id] || rg(id); };

  rec({ id: 'sewing_needle', name: 'Sewing Needle', desc: 'Carve a needle from a bone. Needs a Stone Knife.',
    result: { defId: 'sewing_needle', qty: 1 }, mats: [{ defId: 'bone', qty: 1 }],
    durationMin: 20, skill: 'crafting', tool: { defId: 'stone_knife', wear: 1 } });
  rec({ id: 'thread', name: 'Thread', desc: 'Twist plant fibres into thread.',
    result: { defId: 'thread', qty: 3 }, mats: [{ defId: 'wild_plant', qty: 3 }],
    durationMin: 15, skill: 'tailoring' });
  rec({ id: 'fabric_plants', name: 'Fabric Scraps (plants)', desc: 'Weave plant fibres into rough patches.',
    result: { defId: 'fabric_scraps', qty: 2 }, mats: [{ defId: 'wild_plant', qty: 5 }],
    durationMin: 20, skill: 'tailoring' });
  rec({ id: 'fabric_hide', name: 'Fabric Scraps (hide)', desc: 'Cut a small hide into patches. Needs a Stone Knife.',
    result: { defId: 'fabric_scraps', qty: 3 }, mats: [{ defId: 'small_hide', qty: 1 }],
    durationMin: 15, skill: 'tailoring', tool: { defId: 'stone_knife', wear: 1 } });
})();