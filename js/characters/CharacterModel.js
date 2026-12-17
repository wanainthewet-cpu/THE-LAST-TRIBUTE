window.TLT = window.TLT || {};

// Shared state between the menu, creator and summary scenes.
TLT.Session = { draft: null, step: 0, mode: null };

// The character data schema, balance calculation and validation.
TLT.Character = (function () {
  const S = TLT.Stats;
  const SCHEMA_VERSION = 1;

  const GENDERS = [
    { id: 'male', name: 'Male' },
    { id: 'female', name: 'Female' },
    { id: 'nonbinary', name: 'Non-binary' }
  ];
  const PRONOUNS = [
    { id: 'he/him', name: 'he/him' },
    { id: 'she/her', name: 'she/her' },
    { id: 'they/them', name: 'they/them' }
  ];
  const STEP_NAMES = ['Identity', 'Appearance', 'District', 'Occupation',
    'Personality', 'Attributes', 'Skills', 'Background'];

  let NAME_RE;
  try {
    NAME_RE = new RegExp("^[\\p{L}][\\p{L} '\\-]{0,15}$", 'u');
  } catch (e) {
    NAME_RE = /^[A-Za-z][A-Za-z '\-]{0,15}$/;
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function inList(list, id) { return list.some(function (o) { return o.id === id; }); }
  function clone(c) { return JSON.parse(JSON.stringify(c)); }

  function newId() {
    return 'tribute_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function zeroAlloc() {
    const o = {};
    S.ATTR_IDS.forEach(function (id) { o[id] = 0; });
    return o;
  }

  function cleanName(s, max) {
    return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function validName(v, max) {
    return typeof v === 'string' && v.length >= 1 && v.length <= max && NAME_RE.test(v);
  }

  // Full empty schema. Future systems get their own placeholder slots.
  function blank() {
    const now = Date.now();
    return {
      id: newId(),
      schemaVersion: SCHEMA_VERSION,
      status: 'draft',                 // 'draft' | 'completed'
      createdAt: now,
      updatedAt: now,
      identity: { firstName: '', lastName: '', nickname: '', age: 16, gender: 'female', pronouns: 'she/her' },
      appearance: { hairstyle: 'short', hairColor: 'brown', skinTone: 'light', face: 'plain',
        bodyType: 'average', height: 'medium', clothing: 'tunic' },
      district: { number: null },
      occupation: { id: null },
      personality: { positive: [], negative: [], modifiers: {} },
      attributes: { allocation: zeroAlloc(), values: {}, breakdown: {} },
      skills: { interests: [], values: {} },
      background: { family: null, economic: null, childhood: null, history: null, note: '', derived: { flags: {} } },
      // Reserved for later phases (not implemented yet)
      future: { inventory: [], health: null, nutrition: null, emotions: null, ai: null }
    };
  }

  function traitsOf(c) {
    return c.personality.positive.concat(c.personality.negative)
      .map(function (id) { return TLT.Traits.get(id); }).filter(Boolean);
  }

  function bgOptionsOf(c) {
    return TLT.Backgrounds.categories
      .map(function (cat) { return TLT.Backgrounds.get(cat.id, c.background[cat.id]); })
      .filter(Boolean);
  }

  function pointsSpent(c) {
    return S.ATTR_IDS.reduce(function (n, id) { return n + (c.attributes.allocation[id] || 0); }, 0);
  }

  // Recalculates every derived value from the player's choices.
  function compute(c) {
    const occ = TLT.Occupations.get(c.occupation.id);
    const dist = TLT.Districts.get(c.district.number);
    const traits = traitsOf(c);
    const bg = bgOptionsOf(c);

    // Attributes: base + occupation + traits + background + spent points
    const vals = {};
    const parts = {};
    S.ATTR_IDS.forEach(function (id) {
      let tr = 0;
      let bk = 0;
      traits.forEach(function (t) { tr += (t.effects.attributes || {})[id] || 0; });
      bg.forEach(function (o) { bk += (o.attributes || {})[id] || 0; });
      const job = (occ && occ.attributes[id]) || 0;
      const pts = (c.attributes.allocation[id] || 0) * S.ATTR_POINT_VALUE;
      vals[id] = clamp(S.ATTR_BASE + job + tr + bk + pts, 0, 100);
      parts[id] = { base: S.ATTR_BASE, job: job, traits: tr, background: bk, points: pts };
    });
    c.attributes.values = vals;
    c.attributes.breakdown = parts;

    // Skills: base + occupation + district + traits + background + interests
    const sv = {};
    S.SKILL_IDS.forEach(function (id) {
      let v = S.SKILL_BASE;
      if (occ) v += occ.skills[id] || 0;
      if (dist) v += dist.skills[id] || 0;
      traits.forEach(function (t) { v += (t.effects.skills || {})[id] || 0; });
      bg.forEach(function (o) { v += (o.skills || {})[id] || 0; });
      if (c.skills.interests.indexOf(id) > -1) v += S.INTEREST_BONUS;
      sv[id] = clamp(v, 0, 100);
    });
    c.skills.values = sv;

    // Hooks for future systems
    const mods = {};
    traits.forEach(function (t) {
      const m = t.effects.modifiers || {};
      Object.keys(m).forEach(function (k) { mods[k] = (mods[k] || 0) + m[k]; });
    });
    c.personality.modifiers = mods;

    const flags = {};
    bg.forEach(function (o) {
      const f = o.flags || {};
      Object.keys(f).forEach(function (k) { flags[k] = (flags[k] || 0) + f[k]; });
    });
    c.background.derived = { flags: flags };

    return c;
  }

  // Name of a selected trait that conflicts with traitId, or null
  function traitConflict(c, traitId) {
    const t = TLT.Traits.get(traitId);
    if (!t) return null;
    const chosen = c.personality.positive.concat(c.personality.negative);
    for (let i = 0; i < chosen.length; i++) {
      if (chosen[i] === traitId) continue;
      const o = TLT.Traits.get(chosen[i]);
      if (o && (t.conflicts.indexOf(o.id) > -1 || o.conflicts.indexOf(traitId) > -1)) return o.name;
    }
    return null;
  }

  // Spends the point pool, favoring the occupation's strengths
  function autoAllocate(c) {
    const occ = TLT.Occupations.get(c.occupation.id);
    const alloc = zeroAlloc();
    const weight = {};
    S.ATTR_IDS.forEach(function (id) { weight[id] = 1 + ((occ && occ.attributes[id]) || 0); });

    for (let p = 0; p < S.ATTR_POOL; p++) {
      let best = null;
      let bestScore = -1;
      S.ATTR_IDS.forEach(function (id) {
        if (alloc[id] >= S.ATTR_MAX_POINTS) return;
        const score = weight[id] / (alloc[id] + 1);
        if (score > bestScore) { bestScore = score; best = id; }
      });
      if (!best) break;
      alloc[best] += 1;
    }
    c.attributes.allocation = alloc;
  }

  // Returns an error message for one step, or null when it is valid
  function validateStep(c, i) {
    switch (i) {
      case 0: {
        const id = c.identity;
        if (!validName(id.firstName, 16)) return 'Enter a first name (letters only, max 16).';
        if (!validName(id.lastName, 16)) return 'Enter a last name (letters only, max 16).';
        if (id.nickname && !validName(id.nickname, 12)) return 'Nickname: letters only, max 12.';
        if (!(Number.isInteger(id.age) && id.age >= 12 && id.age <= 18)) return 'Age must be 12 to 18.';
        if (!inList(GENDERS, id.gender)) return 'Choose a gender.';
        if (!inList(PRONOUNS, id.pronouns)) return 'Choose pronouns.';
        return null;
      }
      case 1: {
        const A = TLT.Appearance;
        const a = c.appearance;
        const checks = [['hairstyle', 'hairstyles'], ['hairColor', 'hairColors'], ['skinTone', 'skinTones'],
          ['face', 'faces'], ['bodyType', 'bodyTypes'], ['height', 'heights'], ['clothing', 'clothing']];
        for (let k = 0; k < checks.length; k++) {
          if (!inList(A[checks[k][1]], a[checks[k][0]])) return 'Invalid appearance choice: ' + checks[k][0] + '.';
        }
        return null;
      }
      case 2: {
        const n = c.district.number;
        if (!(Number.isInteger(n) && n >= 1 && n <= 12)) return 'Choose a district.';
        return null;
      }
      case 3: {
        if (!TLT.Occupations.get(c.occupation.id)) return 'Choose an occupation.';
        return null;
      }
      case 4: {
        const P = c.personality;
        if (P.positive.length !== 2) return 'Choose exactly 2 positive traits.';
        if (P.negative.length !== 1) return 'Choose exactly 1 negative trait.';
        if (P.positive[0] === P.positive[1]) return 'Positive traits must be different.';
        for (let k = 0; k < 2; k++) {
          const t = TLT.Traits.get(P.positive[k]);
          if (!t || t.type !== 'positive') return 'Invalid positive trait.';
        }
        const n = TLT.Traits.get(P.negative[0]);
        if (!n || n.type !== 'negative') return 'Invalid negative trait.';
        const all = P.positive.concat(P.negative);
        for (let k = 0; k < all.length; k++) {
          const cf = traitConflict(c, all[k]);
          if (cf) return TLT.Traits.get(all[k]).name + ' conflicts with ' + cf + '.';
        }
        return null;
      }
      case 5: {
        let sum = 0;
        for (let k = 0; k < S.ATTR_IDS.length; k++) {
          const v = c.attributes.allocation[S.ATTR_IDS[k]];
          if (!(Number.isInteger(v) && v >= 0 && v <= S.ATTR_MAX_POINTS)) return 'Invalid attribute points.';
          sum += v;
        }
        if (sum !== S.ATTR_POOL) return 'Spend all ' + S.ATTR_POOL + ' attribute points (' + (S.ATTR_POOL - sum) + ' left).';
        return null;
      }
      case 6: {
        const I = c.skills.interests;
        if (I.length > S.MAX_INTERESTS) return 'Choose at most ' + S.MAX_INTERESTS + ' interests.';
        for (let k = 0; k < I.length; k++) {
          if (!S.skill(I[k]) || I.indexOf(I[k]) !== k) return 'Invalid interest.';
        }
        return null;
      }
      case 7: {
        const cats = TLT.Backgrounds.categories;
        for (let k = 0; k < cats.length; k++) {
          if (!TLT.Backgrounds.get(cats[k].id, c.background[cats[k].id])) return 'Choose your ' + cats[k].label + '.';
        }
        if (String(c.background.note || '').length > 120) return 'Note is too long (max 120).';
        return null;
      }
    }
    return null;
  }

  // First invalid step as { step, msg }, or null when everything is valid
  function validateAll(c) {
    for (let i = 0; i < 8; i++) {
      const msg = validateStep(c, i);
      if (msg) return { step: i, msg: msg };
    }
    return null;
  }

  function fullName(c) {
    const id = c.identity;
    const nick = id.nickname ? ' "' + id.nickname + '" ' : ' ';
    return (id.firstName + nick + id.lastName).replace(/\s+/g, ' ').trim();
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    GENDERS: GENDERS,
    PRONOUNS: PRONOUNS,
    STEP_NAMES: STEP_NAMES,
    blank: blank,
    clone: clone,
    cleanName: cleanName,
    validName: validName,
    compute: compute,
    pointsSpent: pointsSpent,
    traitConflict: traitConflict,
    autoAllocate: autoAllocate,
    validateStep: validateStep,
    validateAll: validateAll,
    fullName: fullName
  };
})();
