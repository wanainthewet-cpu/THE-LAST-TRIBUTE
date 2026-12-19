window.TLT = window.TLT || {};

// Extends the equipment architecture with the five clothing slots. The weapon and
// backpack slots, equip(), load() and bonus() are inherited unchanged.
(function () {
  const Base = TLT.Equipment;

  class ClothEquipment extends Base {
    constructor(inventory) {
      super(inventory);
      TLT.ClothConfig.SLOTS.forEach((s) => { if (!(s.id in this.slots)) this.slots[s.id] = null; });
    }

    // Saves every slot, not just the original three
    toRecord() {
      const r = {};
      Object.keys(this.slots).forEach((k) => { r[k] = this.slots[k]; });
      return r;
    }
  }

  TLT.BaseEquipment = Base;
  TLT.Equipment = ClothEquipment;
})();