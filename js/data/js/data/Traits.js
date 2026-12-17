window.TLT = window.TLT || {};

// Personality traits. effects holds structured data for future systems:
//   attributes / skills : applied at creation
//   modifiers           : named multipliers read later by survival, emotion and AI systems
TLT.Traits = (function () {
  const positive = [
    { id: 'brave', name: 'Brave', type: 'positive', conflicts: ['cowardly'],
      desc: 'Faces danger when others freeze.',
      effects: { attributes: { endurance: 2 }, skills: {}, modifiers: { fearResistance: 0.25, panicChance: -0.2 } } },
    { id: 'observant', name: 'Observant', type: 'positive', conflicts: [],
      desc: 'Notices small details others miss.',
      effects: { attributes: { perception: 3 }, skills: { tracking: 3 }, modifiers: { noticeRange: 0.2 } } },
    { id: 'patient', name: 'Patient', type: 'positive', conflicts: ['impulsive'],
      desc: 'Can wait for the perfect moment.',
      effects: { attributes: { endurance: 1 }, skills: { fishing: 3, hunting: 2 }, modifiers: { waitTolerance: 0.3 } } },
    { id: 'resourceful', name: 'Resourceful', type: 'positive', conflicts: [],
      desc: 'Makes the most of whatever is at hand.',
      effects: { attributes: { intelligence: 2 }, skills: { crafting: 3, foraging: 2 }, modifiers: { craftWasteReduction: 0.15 } } },
    { id: 'calm', name: 'Calm', type: 'positive', conflicts: ['anxious', 'irritable'],
      desc: 'Stays steady under pressure.',
      effects: { attributes: { endurance: 1, intelligence: 1 }, skills: { firstaid: 2, stealth: 2 }, modifiers: { stressGain: -0.2 } } },
    { id: 'intelligent', name: 'Intelligent', type: 'positive', conflicts: [],
      desc: 'Learns quickly and solves problems.',
      effects: { attributes: { intelligence: 4 }, skills: {}, modifiers: { learningSpeed: 0.15 } } },
    { id: 'charismatic', name: 'Charismatic', type: 'positive', conflicts: ['distrustful'],
      desc: 'People listen, and sponsors notice.',
      effects: { attributes: {}, skills: { negotiation: 6 }, modifiers: { sponsorAppeal: 0.2, allianceChance: 0.15 } } }
  ];

  const negative = [
    { id: 'cowardly', name: 'Cowardly', type: 'negative', conflicts: ['brave'],
      desc: 'Runs first and thinks later.',
      effects: { attributes: { strength: -2 }, skills: {}, modifiers: { fearResistance: -0.25, fleeChance: 0.3 } } },
    { id: 'impulsive', name: 'Impulsive', type: 'negative', conflicts: ['patient'],
      desc: 'Acts before thinking it through.',
      effects: { attributes: { intelligence: -2 }, skills: { stealth: -3 }, modifiers: { rashActionChance: 0.25 } } },
    { id: 'greedy', name: 'Greedy', type: 'negative', conflicts: [],
      desc: 'Hoards supplies and hates sharing.',
      effects: { attributes: {}, skills: { negotiation: -2 }, modifiers: { hoardTendency: 0.3, shareWillingness: -0.3 } } },
    { id: 'anxious', name: 'Anxious', type: 'negative', conflicts: ['calm'],
      desc: 'Worries constantly and sleeps badly.',
      effects: { attributes: { endurance: -2 }, skills: {}, modifiers: { stressGain: 0.25, sleepQuality: -0.2 } } },
    { id: 'stubborn', name: 'Stubborn', type: 'negative', conflicts: [],
      desc: 'Refuses advice, but rarely gives up.',
      effects: { attributes: {}, skills: { negotiation: -4 }, modifiers: { adviceAcceptance: -0.3, willpower: 0.15 } } },
    { id: 'irritable', name: 'Irritable', type: 'negative', conflicts: ['calm'],
      desc: 'Quick to anger, slow to forgive.',
      effects: { attributes: {}, skills: { negotiation: -3 }, modifiers: { angerGain: 0.3, allianceChance: -0.15 } } },
    { id: 'distrustful', name: 'Distrustful', type: 'negative', conflicts: ['charismatic'],
      desc: 'Expects betrayal from everyone.',
      effects: { attributes: { perception: 1 }, skills: { negotiation: -3 }, modifiers: { allianceChance: -0.25, betrayalWariness: 0.3 } } }
  ];

  const all = positive.concat(negative);

  function humanize(k) {
    return k.replace(/([A-Z])/g, ' $1').toLowerCase();
  }

  function pct(v) {
    return (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
  }

  return {
    positive: positive,
    negative: negative,
    all: all,

    get: function (id) {
      for (let i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      return null;
    },

    // Readable lines for the UI
    describeEffects: function (e) {
      const out = [];
      const a = TLT.Stats.fmtAttrs(e.attributes);
      const s = TLT.Stats.fmtSkills(e.skills);
      if (a) out.push(a);
      if (s) out.push(s);
      const m = e.modifiers || {};
      const ms = Object.keys(m).map(function (k) { return humanize(k) + ' ' + pct(m[k]); });
      if (ms.length) out.push(ms.join(', '));
      return out;
    }
  };
})();
