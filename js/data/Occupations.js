window.TLT = window.TLT || {};

// Every occupation gives +12 attribute points in total, so none is
// stronger than another. Skill bonuses differ per occupation.
TLT.Occupations = (function () {
  const list = [
    { id: 'hunter', name: 'Hunter',
      desc: 'Stalks game with bow and snare. Fast, watchful and patient in the wild.',
      attributes: { strength: 4, agility: 4, perception: 4 },
      skills: { hunting: 25, tracking: 12, stealth: 8 } },
    { id: 'fisher', name: 'Fisher',
      desc: 'Lives by lines, nets and tides. Knows water and can wait out a long day.',
      attributes: { endurance: 4, perception: 4, agility: 4 },
      skills: { fishing: 25, cooking: 8, crafting: 8 } },
    { id: 'farmer', name: 'Farmer',
      desc: 'Grows food from hard soil. Strong, steady and knows which plants are safe.',
      attributes: { endurance: 5, strength: 4, perception: 3 },
      skills: { foraging: 20, herbalism: 12, cooking: 10 } },
    { id: 'miner', name: 'Miner',
      desc: 'Digs deep for ore and coal. Powerful, tireless and at home in the dark.',
      attributes: { strength: 5, endurance: 5, perception: 2 },
      skills: { crafting: 18, repair: 12, stealth: 6 } },
    { id: 'seamstress', name: 'Seamstress',
      desc: 'Stitches and mends fabric. Precise hands and a keen eye for detail.',
      attributes: { agility: 4, intelligence: 4, perception: 4 },
      skills: { tailoring: 25, crafting: 12, negotiation: 6 } },
    { id: 'medic', name: 'Medic',
      desc: 'Treats wounds and illness. Calm, learned and trusted in a crisis.',
      attributes: { intelligence: 6, perception: 3, endurance: 3 },
      skills: { firstaid: 25, herbalism: 15, negotiation: 6 } },
    { id: 'mechanic', name: 'Mechanic',
      desc: 'Fixes engines and gadgets. Practical, inventive and good with tools.',
      attributes: { intelligence: 5, strength: 3, agility: 4 },
      skills: { repair: 25, crafting: 15, negotiation: 5 } },
    { id: 'cook', name: 'Cook',
      desc: 'Turns scraps into meals. Notices what is fresh, spoiled or poisonous.',
      attributes: { endurance: 3, intelligence: 4, perception: 5 },
      skills: { cooking: 25, foraging: 10, negotiation: 8 } },
    { id: 'forager', name: 'Forager',
      desc: 'Finds food and medicine where others see weeds. Light-footed and observant.',
      attributes: { perception: 5, endurance: 3, agility: 4 },
      skills: { foraging: 25, herbalism: 15, stealth: 8 } },
    { id: 'laborer', name: 'Laborer',
      desc: 'Hauls, builds and breaks. Strong, enduring and used to long days.',
      attributes: { strength: 6, endurance: 6 },
      skills: { crafting: 15, repair: 10, firstaid: 5 } },
    { id: 'trader', name: 'Trader',
      desc: 'Buys, sells and talks. Reads people and prices with equal skill.',
      attributes: { intelligence: 6, perception: 4, agility: 2 },
      skills: { negotiation: 25, tailoring: 6, cooking: 6 } },
    { id: 'tracker', name: 'Tracker',
      desc: 'Follows prints, broken twigs and faint trails. Quiet and relentless.',
      attributes: { perception: 6, agility: 3, endurance: 3 },
      skills: { tracking: 25, hunting: 12, stealth: 12 } }
  ];

  return {
    list: list,
    get: function (id) {
      for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }
  };
})();
