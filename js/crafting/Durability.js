window.TLT = window.TLT || {};

// Durability helpers. A null durability on an instance means "full".
TLT.Dur = {
  max: function (def) { return (def && def.props && def.props.maxDurability) || 0; },
  has: function (def) { return TLT.Dur.max(def) > 0; },

  // Current durability, or null for items that do not wear
  value: function (inst, def) {
    const m = TLT.Dur.max(def);
    if (!m) return null;
    let v = inst.durability;
    if (v === null || v === undefined || !isFinite(v)) v = m;
    return Math.max(0, Math.min(m, v));
  },

  broken: function (inst, def) {
    const v = TLT.Dur.value(inst, def);
    return v !== null && v <= 0;
  },

  // Splits one unit off a stack so wear never affects the others
  isolate: function (inv, inst) {
    if (inst.qty < 2) return inst;
    inst.qty -= 1;
    const n = {
      iid: TLT.newId('i'), defId: inst.defId, qty: 1,
      durability: inst.durability, condition: inst.condition,
      data: JSON.parse(JSON.stringify(inst.data || {}))
    };
    inv.items.push(n);
    return n;
  },

  // Reduces one instance's durability. Returns { left, max, broken }.
  wear: function (inv, inst, amount) {
    const def = TLT.Items.get(inst.defId);
    const m = TLT.Dur.max(def);
    if (!m) return { left: null, max: 0, broken: false };
    const one = TLT.Dur.isolate(inv, inst);
    one.durability = Math.max(0, TLT.Dur.value(one, def) - amount);
    return { left: one.durability, max: m, broken: one.durability <= 0 };
  },

  // Starting durability of a crafted item, from the maker's skill (0-100)
  quality: function (def, skill) {
    const q = TLT.CraftConfig.QUALITY.durabilityMin;
    const s = Math.max(0, Math.min(100, skill || 0));
    return Math.max(1, Math.round(TLT.Dur.max(def) * (q + (1 - q) * s / 100)));
  }
};
