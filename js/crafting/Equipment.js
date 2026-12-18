window.TLT = window.TLT || {};

// Which pack item is worn in which slot. Equipped items stay in the pack list
// (so weight and saving stay consistent); this only records the assignment.
TLT.Equipment = class Equipment {
  constructor(inventory) {
    this.inv = inventory;
    this.slots = { main_hand: null, off_hand: null, backpack: null };
  }

  static slotsOf(def) {
    return (def && def.props && Array.isArray(def.props.equip)) ? def.props.equip : [];
  }

  reset() {
    Object.keys(this.slots).forEach((k) => { this.slots[k] = null; });
  }

  // Loads saved assignments, ignoring anything that is no longer valid
  load(rec) {
    this.reset();
    if (!rec || typeof rec !== 'object') return;
    const used = {};
    Object.keys(this.slots).forEach((sl) => {
      const iid = rec[sl];
      if (typeof iid !== 'string' || used[iid]) return;
      const it = this.inv.get(iid);
      if (!it || it.qty !== 1) return;
      if (TLT.Equipment.slotsOf(TLT.Items.get(it.defId)).indexOf(sl) < 0) return;
      used[iid] = true;
      this.slots[sl] = iid;
    });
  }

  // Drops assignments whose item is gone. Never deletes items.
  validate() { this.load(this.toRecord()); }

  toRecord() {
    return { main_hand: this.slots.main_hand, off_hand: this.slots.off_hand, backpack: this.slots.backpack };
  }

  slotOf(iid) {
    const keys = Object.keys(this.slots);
    for (let i = 0; i < keys.length; i++) if (this.slots[keys[i]] === iid) return keys[i];
    return null;
  }

  isEquipped(iid) { return this.slotOf(iid) !== null; }

  // Extra carrying capacity (kg) from equipped items
  bonus() {
    let b = 0;
    Object.keys(this.slots).forEach((sl) => {
      const iid = this.slots[sl];
      const it = iid ? this.inv.get(iid) : null;
      if (!it) return;
      const d = TLT.Items.get(it.defId);
      b += (d && d.props.capacityBonus) || 0;
    });
    return Math.round(b * TLT.CraftConfig.BACKPACK.multiplier * 10) / 10;
  }

  // Returns { ok, reason } or { ok, slot, replaced }. The replaced item stays in the pack.
  equip(iid) {
    const it = this.inv.get(iid);
    if (!it) return { ok: false, reason: 'That item is not in your pack.' };
    const def = TLT.Items.get(it.defId);
    const allowed = TLT.Equipment.slotsOf(def);
    if (!allowed.length) return { ok: false, reason: def.name + ' cannot be equipped.' };
    if (this.isEquipped(iid)) return { ok: false, reason: def.name + ' is already equipped.' };
    if (it.qty !== 1) return { ok: false, reason: 'Only a single item can be equipped.' };

    let slot = null;
    for (let i = 0; i < allowed.length; i++) { if (!this.slots[allowed[i]]) { slot = allowed[i]; break; } }
    if (!slot) slot = allowed[0];

    const replaced = this.slots[slot];
    this.slots[slot] = iid;
    return { ok: true, slot: slot, replaced: replaced };
  }
};
