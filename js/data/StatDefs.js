window.TLT = window.TLT || {};

// Attribute and skill definitions plus the balance constants.
TLT.Stats = (function () {
  const ATTRIBUTES = [
    { id: 'strength',     name: 'Strength',     short: 'STR', desc: 'Raw power for carrying, fighting and heavy work.' },
    { id: 'agility',      name: 'Agility',      short: 'AGI', desc: 'Speed, balance and reflexes.' },
    { id: 'endurance',    name: 'Endurance',    short: 'END', desc: 'Stamina and resistance to hunger, cold and injury.' },
    { id: 'intelligence', name: 'Intelligence', short: 'INT', desc: 'Learning, planning and problem solving.' },
    { id: 'perception',   name: 'Perception',   short: 'PER', desc: 'Noticing tracks, danger and hidden things.' }
  ];

  const SKILLS = [
    { id: 'hunting',     name: 'Hunting' },
    { id: 'fishing',     name: 'Fishing' },
    { id: 'foraging',    name: 'Foraging' },
    { id: 'tracking',    name: 'Tracking' },
    { id: 'stealth',     name: 'Stealth' },
    { id: 'firstaid',    name: 'First Aid' },
    { id: 'crafting',    name: 'Crafting' },
    { id: 'cooking',     name: 'Cooking' },
    { id: 'tailoring',   name: 'Tailoring' },
    { id: 'repair',      name: 'Repair' },
    { id: 'herbalism',   name: 'Herbalism' },
    { id: 'negotiation', name: 'Negotiation' }
  ];

  const attrMap = {};
  const skillMap = {};
  ATTRIBUTES.forEach(function (a) { attrMap[a.id] = a; });
  SKILLS.forEach(function (s) { skillMap[s.id] = s; });

  function signed(n) { return (n > 0 ? '+' : '') + n; }

  return {
    ATTRIBUTES: ATTRIBUTES,
    SKILLS: SKILLS,
    ATTR_IDS: ATTRIBUTES.map(function (a) { return a.id; }),
    SKILL_IDS: SKILLS.map(function (s) { return s.id; }),

    // Balance rules
    ATTR_BASE: 30,          // every attribute starts here
    ATTR_POOL: 15,          // points the player must spend
    ATTR_POINT_VALUE: 2,    // each point adds this much
    ATTR_MAX_POINTS: 5,     // max points in one attribute
    SKILL_BASE: 5,
    INTEREST_BONUS: 5,
    MAX_INTERESTS: 2,

    attr: function (id) { return attrMap[id]; },
    skill: function (id) { return skillMap[id]; },

    // { strength: 4, agility: -1 } -> "STR +4  AGI -1"
    fmtAttrs: function (m) {
      m = m || {};
      return Object.keys(m).filter(function (k) { return m[k] && attrMap[k]; })
        .map(function (k) { return attrMap[k].short + ' ' + signed(m[k]); }).join('  ');
    },

    // { hunting: 25 } -> "Hunting +25, ..."
    fmtSkills: function (m) {
      m = m || {};
      return Object.keys(m).filter(function (k) { return m[k] && skillMap[k]; })
        .map(function (k) { return skillMap[k].name + ' ' + signed(m[k]); }).join(', ');
    }
  };
})();
