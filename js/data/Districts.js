window.TLT = window.TLT || {};

// The twelve districts. Suggested occupations are only hints:
// the player may choose any occupation.
TLT.Districts = (function () {
  const list = [
    { num: 1, name: 'Gilded District', industry: 'Luxury Goods',
      desc: 'Jewelers and fine-cloth makers serve distant markets. Prosperous, proud and well trained.',
      suggested: ['trader', 'seamstress', 'cook'],
      skills: { negotiation: 8, tailoring: 5, crafting: 3 } },
    { num: 2, name: 'Stone District', industry: 'Masonry and Defense',
      desc: 'Quarries and forges supply stone and arms. A hard, disciplined upbringing is common.',
      suggested: ['laborer', 'mechanic', 'hunter'],
      skills: { hunting: 6, repair: 5, crafting: 4 } },
    { num: 3, name: 'Circuit District', industry: 'Technology',
      desc: 'Workshops build electronics and machines. Clever hands and sharp minds are prized.',
      suggested: ['mechanic', 'trader', 'medic'],
      skills: { repair: 10, crafting: 5 } },
    { num: 4, name: 'Harbor District', industry: 'Fishing',
      desc: 'Fishing fleets and salt-worn docks. Folk read the water and mend nets from childhood.',
      suggested: ['fisher', 'cook', 'trader'],
      skills: { fishing: 10, crafting: 3, cooking: 3 } },
    { num: 5, name: 'Power District', industry: 'Energy',
      desc: 'Plants and cables keep far-off cities lit while the district itself makes do.',
      suggested: ['mechanic', 'laborer', 'miner'],
      skills: { repair: 8, crafting: 4 } },
    { num: 6, name: 'Rail District', industry: 'Transportation',
      desc: 'Trains and depots move the nation\'s goods. Travelers learn to bargain and to slip away.',
      suggested: ['mechanic', 'trader', 'laborer'],
      skills: { repair: 6, negotiation: 4, stealth: 3 } },
    { num: 7, name: 'Timber District', industry: 'Lumber',
      desc: 'Endless forests and loud sawmills. Children learn axes, knots and the quiet of the woods.',
      suggested: ['laborer', 'hunter', 'forager'],
      skills: { crafting: 6, hunting: 4, stealth: 4 } },
    { num: 8, name: 'Loom District', industry: 'Textiles',
      desc: 'Mills weave cloth and uniforms. Long shifts build patience and nimble fingers.',
      suggested: ['seamstress', 'trader', 'laborer'],
      skills: { tailoring: 10, crafting: 4 } },
    { num: 9, name: 'Grain District', industry: 'Grain',
      desc: 'Wide fields and silos feed the nation, yet families here often stretch every loaf.',
      suggested: ['farmer', 'cook', 'forager'],
      skills: { foraging: 6, cooking: 5, herbalism: 3 } },
    { num: 10, name: 'Pasture District', industry: 'Livestock',
      desc: 'Herders raise cattle and sheep, and learn animal medicine early.',
      suggested: ['farmer', 'medic', 'trader'],
      skills: { firstaid: 5, cooking: 4, herbalism: 4 } },
    { num: 11, name: 'Orchard District', industry: 'Agriculture',
      desc: 'Orchards and farms run under watchful guards. Workers learn to forage and stay unseen.',
      suggested: ['farmer', 'forager', 'laborer'],
      skills: { foraging: 8, herbalism: 5, stealth: 3 } },
    { num: 12, name: 'Ember District', industry: 'Coal Mining',
      desc: 'Deep coal mines and hard poverty. Miners are tough, resourceful and used to hunger.',
      suggested: ['miner', 'laborer', 'forager'],
      skills: { crafting: 5, foraging: 4, stealth: 4, repair: 3 } }
  ];

  return {
    list: list,
    get: function (num) {
      for (let i = 0; i < list.length; i++) if (list[i].num === num) return list[i];
      return null;
    }
  };
})();
