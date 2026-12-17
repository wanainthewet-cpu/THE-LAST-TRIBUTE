window.TLT = window.TLT || {};

// Background choices. Every option has a narrative description and small
// structured modifiers (attributes, skills, and flags for future systems).
TLT.Backgrounds = (function () {
  const categories = [
    { id: 'family', label: 'Family', options: [
      { id: 'large_family', name: 'Large Family', desc: 'Raised among many siblings. You learned to share, cook and negotiate.',
        attributes: { endurance: 1 }, skills: { cooking: 3, negotiation: 3 }, flags: { siblings: 3 } },
      { id: 'only_child', name: 'Only Child', desc: 'Your parents focused all their hope and attention on you.',
        attributes: { intelligence: 1 }, skills: { crafting: 2 }, flags: { siblings: 0 } },
      { id: 'orphan', name: 'Orphaned', desc: 'You grew up on your own, hiding, scavenging and surviving.',
        attributes: { endurance: 1, perception: 1 }, skills: { stealth: 4, foraging: 3 }, flags: { siblings: 0, familySupport: -1 } },
      { id: 'single_parent', name: 'Single Parent Home', desc: 'One parent held everything together, and you helped fix and heal.',
        attributes: {}, skills: { repair: 3, firstaid: 3 }, flags: { siblings: 1 } },
      { id: 'trade_family', name: 'Trade Family', desc: 'A family business taught you to haggle and to build.',
        attributes: {}, skills: { negotiation: 4, crafting: 3 }, flags: { siblings: 2 } }
    ] },
    { id: 'economic', label: 'Economic Status', options: [
      { id: 'destitute', name: 'Destitute', desc: 'Hunger was a daily companion. You signed up for the most tesserae.',
        attributes: { endurance: 2, strength: -1 }, skills: { foraging: 4 }, flags: { tesserae: 12, startNutrition: -15 } },
      { id: 'poor', name: 'Poor', desc: 'Meals were thin and clothes were patched, but you got by.',
        attributes: { endurance: 1 }, skills: { foraging: 2 }, flags: { tesserae: 6, startNutrition: -8 } },
      { id: 'modest', name: 'Modest', desc: 'Not rich, not starving. Life was steady.',
        attributes: {}, skills: {}, flags: { tesserae: 2, startNutrition: 0 } },
      { id: 'comfortable', name: 'Comfortable', desc: 'You ate well and trained freely, but never learned to go without.',
        attributes: { strength: 1, endurance: -1 }, skills: { negotiation: 2 }, flags: { tesserae: 0, startNutrition: 10, sponsorAppeal: 1 } }
    ] },
    { id: 'childhood', label: 'Childhood', options: [
      { id: 'hunger_years', name: 'Hungry Years', desc: 'A long lean winter taught you every edible thing around.',
        attributes: { endurance: 1 }, skills: { foraging: 5, cooking: 2 }, flags: {} },
      { id: 'apprentice', name: 'Apprenticed', desc: 'You started working with your hands before you could drive a nail straight.',
        attributes: {}, skills: { crafting: 4, repair: 3 }, flags: {} },
      { id: 'woodland', name: 'Woodland Wanderer', desc: 'You slipped past the fences to roam the wild beyond.',
        attributes: { agility: 1 }, skills: { tracking: 3, hunting: 3, stealth: 2 }, flags: {} },
      { id: 'schooled', name: 'Well Schooled', desc: 'You stayed in class and learned to read people as well as books.',
        attributes: { intelligence: 2 }, skills: { negotiation: 3 }, flags: {} },
      { id: 'sheltered', name: 'Sheltered', desc: 'Kept close to home, you learned to cook and to tend the sick.',
        attributes: {}, skills: { firstaid: 3, cooking: 3 }, flags: {} }
    ] },
    { id: 'history', label: 'Personal History', options: [
      { id: 'elder', name: 'Elder Lessons', desc: 'A grandparent taught you which leaves heal and which harm.',
        attributes: {}, skills: { herbalism: 5, firstaid: 2 }, flags: {} },
      { id: 'loss', name: 'A Painful Loss', desc: 'You lost someone close. It hardened you and it still hurts.',
        attributes: { endurance: 1 }, skills: {}, flags: { emotionalBaseline: -5, resolve: 1 } },
      { id: 'standout', name: 'Local Standout', desc: 'You won a local contest and people remember your name.',
        attributes: { strength: 1, agility: 1 }, skills: { hunting: 2 }, flags: { publicProfile: 1 } },
      { id: 'secret', name: 'Keeper of Secrets', desc: 'You know things about others and have learned to stay quiet.',
        attributes: {}, skills: { stealth: 3, negotiation: 2 }, flags: {} },
      { id: 'quiet', name: 'Quiet Life', desc: 'A peaceful home life leaves you steadier than most.',
        attributes: {}, skills: { cooking: 2, crafting: 2 }, flags: { emotionalBaseline: 5 } }
    ] }
  ];

  function humanize(k) {
    return k.replace(/([A-Z])/g, ' $1').toLowerCase();
  }

  return {
    categories: categories,

    get: function (catId, optId) {
      for (let i = 0; i < categories.length; i++) {
        if (categories[i].id !== catId) continue;
        const opts = categories[i].options;
        for (let j = 0; j < opts.length; j++) if (opts[j].id === optId) return opts[j];
      }
      return null;
    },

    getCategory: function (catId) {
      for (let i = 0; i < categories.length; i++) if (categories[i].id === catId) return categories[i];
      return null;
    },

    // Readable modifier lines for the UI
    describe: function (o) {
      const out = [];
      const a = TLT.Stats.fmtAttrs(o.attributes);
      const s = TLT.Stats.fmtSkills(o.skills);
      if (a) out.push(a);
      if (s) out.push(s);
      const f = o.flags || {};
      const fs = Object.keys(f).map(function (k) { return humanize(k) + ' ' + (f[k] > 0 ? '+' : '') + f[k]; });
      if (fs.length) out.push(fs.join(', '));
      return out;
    }
  };
})();
