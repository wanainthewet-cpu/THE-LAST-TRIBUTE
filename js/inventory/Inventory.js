window.TLT = window.TLT || {};

// Unique ids for item instances and world items
TLT.newId = (function () {
  let seq = 0;
  return function (prefix) {
    seq += 1;
    return prefix + '_' + Date.now().toString(36) + '_' + seq.toString(36) +
      Math.random().toString(36).slice(2, 6);
  };
})();

// Carrying capacity rule (uses the existing Strength attribute)
TLT.Carry = {
  capacity: function (profile) {
    const C = TLT.InvConfig.CARRY;
    const a = profile && profile.attributes && profile.attributes.values;
    const str = a && typeof a.strength === 'number' ? a.strength : 30;
    return Math.round((C.base + C.perStrength * str) * 10) / 10;
  }
};

// A list of item instances: { iid, defId, qty, durability, condition, data }
// Never touches the UI, the scene or the database.
TLT.Inventory = class Inventory {
  constructor() {
    this.items = [];
  }

  static num(v) {
    return (typeof v === 'number' && isFinite(v)) ? v : null;
  }

  static cleanOpts(o) {
    o = o || {};
    let data = {};
    if (o.data && typeof o.data === 'object') data = JSON.parse(JSON.stringify(o.data));
    return { durability: Inventory.num(o.durability), condition: Inventory.num(o.condition), data: data };
  }

  // Two things stack only if this key is identical
  static stackKey(o) {
    const n = function (v) { return (v === null || v === undefined) ? '' : v; };
    return o.defId + '|' + n(o.durability) + '|' + n(o.condition) + '|' + JSON.stringify(o.data || {});
  }

  static weightReason(def, capacity, current) {
    const free = Math.max(0, Math.round((capacity - current) * 100) / 100);
    return 'Too heavy! ' + def.name + ' weighs ' + (Math.round(def.weight * 100) / 100) +
      ' kg, but only ' + free + ' kg of your ' + capacity + ' kg limit is free.';
  }

  // Builds a clean inventory from saved data (ignores anything invalid)
  static fromJSON(arr) {
    const inv = new Inventory();
    const seen = {};
    (Array.isArray(arr) ? arr : []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      const def = TLT.Items.get(r.defId);
      if (!def) { console.warn('Unknown item skipped:', r.defId); return; }
      let qty = Math.floor(Number(r.qty));
      if (!(qty >= 1)) return;

      let iid = (typeof r.iid === 'string' && r.iid) ? r.iid : TLT.newId('i');
      if (seen[iid]) { console.warn('Duplicate item instance skipped:', iid); return; }

      const o = Inventory.cleanOpts(r);
      while (qty > 0) {
        const n = Math.min(qty, def.maxStack);
        seen[iid] = true;
        inv.items.push({ iid: iid, defId: def.id, qty: n, durability: o.durability, condition: o.condition,
          data: JSON.parse(JSON.stringify(o.data)) });
        qty -= n;
        iid = TLT.newId('i');
      }
    });
    return inv;
  }

  toJSON() {
    return this.items.map(function (i) {
      return { iid: i.iid, defId: i.defId, qty: i.qty, durability: i.durability, condition: i.condition,
        data: JSON.parse(JSON.stringify(i.data || {})) };
    });
  }

  get(iid) {
    for (let i = 0; i < this.items.length; i++) if (this.items[i].iid === iid) return this.items[i];
    return null;
  }

  findByDef(defId) {
    for (let i = 0; i < this.items.length; i++) if (this.items[i].defId === defId) return this.items[i];
    return null;
  }

  count(defId) {
    let n = 0;
    this.items.forEach(function (i) { if (i.defId === defId) n += i.qty; });
    return n;
  }

  // Total quantity of items whose definition has props[prop] > 0
  sumProp(prop) {
    let n = 0;
    this.items.forEach(function (i) {
      const d = TLT.Items.get(i.defId);
      if (d && d.props[prop] > 0) n += i.qty;
    });
    return n;
  }

  // The stack with the strongest props[prop]
  bestForProp(prop) {
    let best = null;
    let bv = 0;
    this.items.forEach(function (i) {
      const d = TLT.Items.get(i.defId);
      if (d && d.props[prop] > bv) { bv = d.props[prop]; best = i; }
    });
    return best;
  }

  totalWeight() {
    let w = 0;
    this.items.forEach(function (i) {
      const d = TLT.Items.get(i.defId);
      if (d) w += d.weight * i.qty;
    });
    return Math.round(w * 100) / 100;
  }

  // How many of qty fit under the weight limit
  maxAddable(defId, qty, capacity) {
    const def = TLT.Items.get(defId);
    qty = Math.floor(Number(qty));
    if (!def || !(qty >= 1)) return 0;
    if (def.weight <= 0) return qty;
    const free = capacity - this.totalWeight();
    const n = Math.floor((free + 1e-6) / def.weight);
    return Math.max(0, Math.min(qty, n));
  }

  // Adds as many as the weight limit allows. Returns { added, reason }.
  add(defId, qty, capacity, opts) {
    const def = TLT.Items.get(defId);
    if (!def) return { added: 0, reason: 'Unknown item.' };
    qty = Math.floor(Number(qty));
    if (!(qty >= 1)) return { added: 0, reason: 'Invalid quantity.' };
    if (!def.collectible) return { added: 0, reason: def.name + ' cannot be carried.' };

    const cap = (capacity === undefined || capacity === null) ? Infinity : capacity;
    const can = this.maxAddable(defId, qty, cap);
    const reason = can < qty ? Inventory.weightReason(def, cap, this.totalWeight()) : null;
    if (can <= 0) return { added: 0, reason: reason };

    const o = Inventory.cleanOpts(opts);
    const key = Inventory.stackKey({ defId: defId, durability: o.durability, condition: o.condition, data: o.data });
    let left = can;

    for (let i = 0; i < this.items.length && left > 0; i++) {
      const it = this.items[i];
      if (it.qty < def.maxStack && Inventory.stackKey(it) === key) {
        const take = Math.min(left, def.maxStack - it.qty);
        it.qty += take;
        left -= take;
      }
    }
    while (left > 0) {
      const take = Math.min(left, def.maxStack);
      this.items.push({ iid: TLT.newId('i'), defId: defId, qty: take, durability: o.durability,
        condition: o.condition, data: JSON.parse(JSON.stringify(o.data)) });
      left -= take;
    }
    return { added: can, reason: reason };
  }

  // Removes up to qty from one stack. Returns how many were removed.
  remove(iid, qty) {
    let idx = -1;
    for (let i = 0; i < this.items.length; i++) if (this.items[i].iid === iid) { idx = i; break; }
    qty = Math.floor(Number(qty));
    if (idx < 0 || !(qty >= 1)) return 0;

    const it = this.items[idx];
    const n = Math.min(qty, it.qty);
    it.qty -= n;
    if (it.qty <= 0) this.items.splice(idx, 1);
    return n;
  }
};