window.TLT = window.TLT || {};

// The remains of a defeated animal. Same interface as WorldItem / WorldObject,
// so taps, the contextual menu and the action queue work unchanged.
TLT.Carcass = class Carcass {
  constructor(scene, rec) {
    const sp = TLT.Animals.get(rec.sp);
    this.scene = scene;
    this.sp = sp;
    this.spId = sp.id;
    this.id = rec.id;
    this.isCarcass = true;
    this.priority = 2;
    this.px = rec.x;
    this.py = rec.y;
    this.gx = Math.floor(rec.x);
    this.gy = Math.floor(rec.y);
    this.w = 1;
    this.h = 1;
    this.isFlat = false;
    this.removed = false;
    this.interactDistance = 1.2;
    this.fresh = rec.fresh;
    this.age = rec.age;
    this.done = {};
    Object.keys(rec.done || {}).forEach((k) => { if (rec.done[k] === true) this.done[k] = true; });
    this.parts = TLT.HuntConfig.HARVEST[sp.id].parts;
    this.actions = ['harvest_menu', 'examine_remains'].concat(this.parts.map((p) => 'harvest_' + p.id));
    this.alpha = 1;
    this._tint = -1;

    const p = TLT.Iso.toScreen(this.px, this.py);
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    this.depth = y;
    this.pool = scene.add.ellipse(x, y + 1, 30, 11, 0x701010, 0.55).setDepth(y - 1.5);
    this.sprite = scene.add.image(x, y + 2, sp.tex).setOrigin(0.5, 1).setScale(sp.scale)
      .setFlipY(true).setDepth(y);
    this.look();
  }

  get name() { return this.sp.name + (this.leftCount() ? ' Carcass' : ' Remains'); }
  get menuTitle() { return this.name; }

  part(id) {
    for (let i = 0; i < this.parts.length; i++) if (this.parts[i].id === id) return this.parts[i];
    return null;
  }

  leftCount() {
    let n = 0;
    this.parts.forEach((p) => { if (!this.done[p.id]) n++; });
    return n;
  }

  // Rotting colour
  look() {
    const t = this.fresh >= 50 ? 0xb8a8a8 : (this.fresh >= 15 ? 0xa8b090 : 0x8a9a70);
    if (t !== this._tint && this.sprite) { this._tint = t; this.sprite.setTint(t); }
  }

  setAlpha(a) {
    this.alpha = a;
    if (!this.sprite) return;
    this.sprite.setVisible(a > 0.02);
    this.pool.setVisible(a > 0.02);
    this.sprite.setAlpha(a);
    this.pool.setAlpha(0.55 * a);
  }

  // Meat spoils; hide and bone do not
  tick(dtMin, mult) {
    this.age += dtMin;
    const meat = this.part('meat');
    const it = meat ? TLT.Items.get(meat.item) : null;
    const rate = (it && it.props.perish) ? it.props.perish.perHour : 2.5;
    this.fresh = Math.max(0, Math.round((this.fresh - rate * mult * dtMin / 60) * 10) / 10);
    this.look();
  }

  destroy() {
    this.removed = true;
    if (this.sprite) { this.sprite.destroy(); this.sprite = null; }
    if (this.pool) { this.pool.destroy(); this.pool = null; }
  }

  // ---------- the world-object interface ----------

  getCenter() { return { x: this.px, y: this.py }; }

  getAnchorWorld() {
    if (!this.sprite) return { x: 0, y: 0, hw: 16 };
    return { x: this.sprite.x, y: this.sprite.y - this.sprite.displayHeight / 2, hw: this.sprite.displayWidth / 2 };
  }

  hitTest(wx, wy) {
    if (this.removed || !this.sprite || this.alpha < 0.3) return false;
    const b = this.sprite.getBounds();
    const pad = 14;
    return wx >= b.x - pad && wx <= b.right + pad && wy >= b.y - pad && wy <= b.bottom + pad;
  }

  nearestPoint() { return { x: this.px, y: this.py }; }
  distanceTo(x, y) { return Math.hypot(x - this.px, y - this.py); }
  inRange(x, y) { return this.distanceTo(x, y) <= this.interactDistance + 0.05; }

  getInteractionPoint(x, y) {
    let dx = x - this.px;
    let dy = y - this.py;
    let d = Math.hypot(dx, dy);
    if (d < 0.001) { dx = 1; dy = 1; d = Math.SQRT2; }
    const off = this.interactDistance * 0.5;
    const max = TLT.CONFIG.MAP_SIZE - 0.3;
    return {
      x: Math.min(Math.max(this.px + dx / d * off, 0.3), max),
      y: Math.min(Math.max(this.py + dy / d * off, 0.3), max)
    };
  }

  isActionAvailable(actionId, ctx) {
    if (this.removed || this.actions.indexOf(actionId) < 0) return false;
    const a = TLT.ActionDefs[actionId];
    return !!a && (!a.available || a.available(this, ctx));
  }

  getAvailableActions(ctx) {
    const out = [];
    if (this.isActionAvailable('harvest_menu', ctx)) out.push({ id: 'harvest_menu', label: 'Harvest...' });
    if (this.isActionAvailable('examine_remains', ctx)) out.push({ id: 'examine_remains', label: 'Examine' });
    return out;
  }

  refreshVisual() {}

  // ---------- text ----------

  static ageText(min) {
    return min < 90 ? Math.round(min) + ' min' : Math.round(min / 60) + ' h';
  }

  infoText() {
    const left = this.parts.filter((p) => !this.done[p.id]).map((p) => TLT.HuntConfig.PARTS[p.id].noun);
    return this.sp.name.toUpperCase() + ' REMAINS: died about ' + TLT.Carcass.ageText(this.age) + ' ago. Meat is ' +
      TLT.Fresh.label(this.fresh).toLowerCase() + ' (' + Math.round(this.fresh) + '%). ' +
      (left.length ? 'Still to harvest: ' + left.join(', ') + '.' : 'Picked clean.');
  }

  toRecord() {
    const r = function (v) { return Math.round(v * 100) / 100; };
    return { id: this.id, sp: this.spId, x: r(this.px), y: r(this.py), fresh: this.fresh, age: r(this.age),
      done: JSON.parse(JSON.stringify(this.done)) };
  }
};