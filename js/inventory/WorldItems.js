window.TLT = window.TLT || {};

// An item lying on the ground. It has the same interface as TLT.WorldObject,
// so the existing tap, menu and action queue code works with it unchanged.
TLT.WorldItem = class WorldItem {
  constructor(scene, rec) {
    this.scene = scene;
    this.id = rec.wid;
    this.isItem = true;
    this.priority = 1;               // items win over objects when both are tapped
    this.defId = rec.defId;
    this.itemDef = TLT.Items.get(rec.defId);
    this.qty = rec.qty;
    this.durability = TLT.Inventory.num(rec.durability);
    this.condition = TLT.Inventory.num(rec.condition);
    this.data = (rec.data && typeof rec.data === 'object') ? rec.data : {};
    this.tx = rec.tx;
    this.ty = rec.ty;
    this.gx = rec.tx;
    this.gy = rec.ty;
    this.w = 1;
    this.h = 1;
    this.isFlat = false;
    this.interactDistance = 0.8;
    this.actions = ['pickup', 'pickup_one'];
    this.removed = false;
    this.depth = 0;
    this.sprite = null;
    this.shadow = null;
    this.label = null;
    this.build();
  }

  get name() { return this.itemDef.name; }
  get menuTitle() { return this.qty > 1 ? this.itemDef.name + ' x' + this.qty : this.itemDef.name; }

  build() {
    const c = this.getCenter();
    const p = TLT.Iso.toScreen(c.x, c.y);
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    this.depth = y - 0.5;

    this.shadow = this.scene.add.ellipse(x, y + 2, 26, 10, 0x000000, 0.3).setDepth(y - 1.5);
    const key = TLT.ItemIcons.ensure(this.scene, this.defId);
    this.sprite = this.scene.add.image(x, y + 4, key).setOrigin(0.5, 1).setScale(2).setDepth(this.depth);
    this.label = this.scene.add.text(x + 10, y + 6, '', {
      fontFamily: '"Courier New", monospace', fontSize: '13px', fontStyle: 'bold',
      color: '#ffffff', stroke: '#000000', strokeThickness: 3
    }).setOrigin(0, 0.5).setDepth(this.depth + 0.1);
    this.refreshVisual();
  }

  refreshVisual() {
    if (this.removed || !this.label) return;
    this.label.setText(this.qty > 1 ? 'x' + this.qty : '');
  }

  destroy() {
    this.removed = true;
    if (this.sprite) { this.sprite.destroy(); this.sprite = null; }
    if (this.shadow) { this.shadow.destroy(); this.shadow = null; }
    if (this.label) { this.label.destroy(); this.label = null; }
  }

  infoText() {
    const d = this.itemDef;
    const r = function (n) { return Math.round(n * 100) / 100; };
    let s = this.menuTitle + ': ' + d.desc + ' Weight: ' + r(d.weight) + ' kg' +
      (this.qty > 1 ? ' each (' + r(d.weight * this.qty) + ' kg total).' : '.');
    if (this.condition !== null) s += ' Condition ' + this.condition + '%.';
    if (this.durability !== null) s += ' Durability ' + this.durability + '%.';
    return s;
  }

  // ----- geometry (same contract as WorldObject) -----

  getCenter() { return { x: this.tx + 0.5, y: this.ty + 0.5 }; }

  getAnchorWorld() {
    if (!this.sprite) return { x: 0, y: 0, hw: 16 };
    return { x: this.sprite.x, y: this.sprite.y - this.sprite.displayHeight / 2, hw: this.sprite.displayWidth / 2 };
  }

  hitTest(wx, wy, gx, gy) {
    if (this.removed || !this.sprite) return false;
    const b = this.sprite.getBounds();
    const pad = 14;
    if (wx >= b.x - pad && wx <= b.right + pad && wy >= b.y - pad && wy <= b.bottom + pad) return true;
    return gx >= this.tx && gx < this.tx + 1 && gy >= this.ty && gy < this.ty + 1;
  }

  nearestPoint(px, py) {
    return {
      x: Math.min(Math.max(px, this.tx), this.tx + 1),
      y: Math.min(Math.max(py, this.ty), this.ty + 1)
    };
  }

  distanceTo(px, py) {
    const n = this.nearestPoint(px, py);
    return Math.hypot(px - n.x, py - n.y);
  }

  inRange(px, py) {
    return this.distanceTo(px, py) <= this.interactDistance + 0.05;
  }

  getInteractionPoint(px, py) {
    const n = this.nearestPoint(px, py);
    let dx = px - n.x;
    let dy = py - n.y;
    let d = Math.hypot(dx, dy);
    if (d < 0.001) {
      const c = this.getCenter();
      dx = px - c.x;
      dy = py - c.y;
      d = Math.hypot(dx, dy);
      if (d < 0.001) { dx = 1; dy = 1; d = Math.SQRT2; }
    }
    const standOff = this.interactDistance * 0.6;
    const max = TLT.CONFIG.MAP_SIZE - 0.3;
    return {
      x: Math.min(Math.max(n.x + (dx / d) * standOff, 0.3), max),
      y: Math.min(Math.max(n.y + (dy / d) * standOff, 0.3), max)
    };
  }

  // ----- actions -----

  isActionAvailable(actionId, ctx) {
    if (this.removed || !this.itemDef.collectible) return false;
    const a = TLT.ActionDefs[actionId];
    if (!a || this.actions.indexOf(actionId) === -1) return false;
    return !a.available || a.available(this, ctx);
  }

  getAvailableActions(ctx) {
    const out = [];
    if (this.isActionAvailable('pickup', ctx)) {
      out.push({ id: 'pickup', label: this.qty > 1 ? 'Pick Up All' : 'Pick Up' });
    }
    if (this.isActionAvailable('pickup_one', ctx)) out.push({ id: 'pickup_one', label: 'Pick Up 1' });
    return out;
  }
};

// Owns every item lying in the world for the running simulation.
TLT.WorldItems = class WorldItems {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
  }

  spawn(rec) {
    const w = new TLT.WorldItem(this.scene, rec);
    this.list.push(w);
    this.scene.objects.push(w);
    return w;
  }

  remove(w) {
    w.destroy();
    let i = this.list.indexOf(w);
    if (i > -1) this.list.splice(i, 1);
    i = this.scene.objects.indexOf(w);
    if (i > -1) this.scene.objects.splice(i, 1);
  }

  clear() {
    this.list.slice().forEach((w) => this.remove(w));
  }

  // Loads saved records (invalid ones are skipped)
  load(records) {
    this.clear();
    const N = TLT.CONFIG.MAP_SIZE;
    const seen = {};
    (Array.isArray(records) ? records : []).forEach((r) => {
      if (!r || typeof r !== 'object' || !TLT.Items.has(r.defId)) return;
      const qty = Math.floor(Number(r.qty));
      if (!(qty >= 1)) return;
      if (!(Number.isInteger(r.tx) && Number.isInteger(r.ty) && r.tx >= 0 && r.ty >= 0 && r.tx < N && r.ty < N)) return;
      const wid = (typeof r.wid === 'string' && r.wid) ? r.wid : TLT.newId('w');
      if (seen[wid]) return;
      seen[wid] = true;
      const o = TLT.Inventory.cleanOpts(r);
      this.spawn({ wid: wid, defId: r.defId, qty: qty, tx: r.tx, ty: r.ty,
        durability: o.durability, condition: o.condition, data: o.data });
    });
  }

  // Replaces everything with the configured starting items
  seed(spawns) {
    this.clear();
    spawns.forEach((s) => {
      const o = TLT.Inventory.cleanOpts(s);
      this.spawn({ wid: TLT.newId('w'), defId: s.defId, qty: s.qty, tx: s.tx, ty: s.ty,
        durability: o.durability, condition: o.condition, data: o.data });
    });
  }

  toRecords() {
    return this.list.map((w) => ({
      wid: w.id, defId: w.defId, qty: w.qty, tx: w.tx, ty: w.ty,
      durability: w.durability, condition: w.condition,
      data: JSON.parse(JSON.stringify(w.data || {}))
    }));
  }

  itemAt(tx, ty) {
    for (let i = 0; i < this.list.length; i++) {
      if (this.list[i].tx === tx && this.list[i].ty === ty) return this.list[i];
    }
    return null;
  }

  blockedByObject(tx, ty) {
    return this.scene.objects.some((o) =>
      !o.isItem && tx >= o.gx && tx < o.gx + o.w && ty >= o.gy && ty < o.gy + o.h);
  }

  // Nearest tile that is free or already holds an identical stack.
  // Returns { tx, ty, existing } or null when there is no room.
  findDropSpot(defId, opts, px, py) {
    const N = TLT.CONFIG.MAP_SIZE;
    const R = TLT.InvConfig.DROP_SEARCH_RADIUS;
    const o = TLT.Inventory.cleanOpts(opts);
    const key = TLT.Inventory.stackKey({ defId: defId, durability: o.durability, condition: o.condition, data: o.data });
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    const cand = [];

    for (let dx = -R; dx <= R; dx++) {
      for (let dy = -R; dy <= R; dy++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 0 || ty < 0 || tx >= N || ty >= N) continue;
        cand.push({ tx: tx, ty: ty, d: dx * dx + dy * dy });
      }
    }
    cand.sort(function (a, b) { return a.d - b.d; });

    for (let i = 0; i < cand.length; i++) {
      const c = cand[i];
      if (this.blockedByObject(c.tx, c.ty)) continue;
      const ex = this.itemAt(c.tx, c.ty);
      if (ex) {
        if (TLT.Inventory.stackKey(ex) === key) return { tx: c.tx, ty: c.ty, existing: ex };
        continue;
      }
      return { tx: c.tx, ty: c.ty, existing: null };
    }
    return null;
  }

  commitDrop(spot, defId, qty, opts) {
    if (spot.existing) {
      spot.existing.qty += qty;
      spot.existing.refreshVisual();
      return spot.existing;
    }
    const o = TLT.Inventory.cleanOpts(opts);
    return this.spawn({ wid: TLT.newId('w'), defId: defId, qty: qty, tx: spot.tx, ty: spot.ty,
      durability: o.durability, condition: o.condition, data: o.data });
  }
};