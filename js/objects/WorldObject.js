window.TLT = window.TLT || {};

// A placed, tappable object in the world. Built from TLT.ObjectTypes.
TLT.WorldObject = class WorldObject {
  constructor(scene, typeKey, gx, gy, opts) {
    opts = opts || {};
    const def = TLT.ObjectTypes[typeKey];
    if (!def) throw new Error('Unknown object type: ' + typeKey);

    TLT.WorldObject.nextId += 1;

    this.scene = scene;
    this.id = typeKey + '_' + TLT.WorldObject.nextId;
    this.typeKey = typeKey;
    this.def = def;
    this.name = def.name;
    this.gx = gx;                       // top-left tile of the footprint
    this.gy = gy;
    this.w = opts.w || def.footprint.w;
    this.h = opts.h || def.footprint.h;
    this.interactDistance = def.interactDistance;
    this.actions = def.actions.slice();
    this.state = def.initialState ? def.initialState() : {};
    this.isFlat = def.kind === 'flat';

    this.sprite = null;
    this.shadow = null;
    this.parts = [];
    this.depth = -999.5;

    this.build();
  }

  static ensureTexture(scene, typeKey, variant) {
    const def = TLT.ObjectTypes[typeKey];
    const key = 'obj-' + typeKey + '-' + variant;
    if (scene.textures.exists(key)) return key;

    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    const px = function (color, x, y, w, h) {
      g.fillStyle(color, 1);
      g.fillRect(x, y, w, h);
    };
    def.draw[variant](px);
    g.generateTexture(key, def.size.w, def.size.h);
    g.destroy();
    return key;
  }

  build() {
    const def = this.def;

    if (this.isFlat) {
      this.parts = def.createFlat(this.scene, this);
      return;
    }

    const c = this.getCenter();
    const p = TLT.Iso.toScreen(c.x, c.y);
    const x = Math.round(p.x);
    const baseY = Math.round(p.y + 4);

    this.depth = baseY;
    this.shadow = this.scene.add.ellipse(x, baseY - 2, def.shadow.w, def.shadow.h, 0x000000, 0.3)
      .setDepth(baseY - 1);

    const key = TLT.WorldObject.ensureTexture(this.scene, this.typeKey, this.getVariant());
    this.sprite = this.scene.add.image(x, baseY, key)
      .setOrigin(0.5, 1)
      .setScale(def.scale)
      .setDepth(baseY);
  }

  getVariant() {
    return this.def.variant ? this.def.variant(this) : 'normal';
  }

  // Call after the object's state changes
  refreshVisual() {
    if (!this.sprite) return;
    const key = TLT.WorldObject.ensureTexture(this.scene, this.typeKey, this.getVariant());
    this.sprite.setTexture(key);
  }

  getCenter() {
    return { x: this.gx + this.w / 2, y: this.gy + this.h / 2 };
  }

  // World-space point (and half-width) used to position the menu
  getAnchorWorld() {
    if (this.sprite) {
      return {
        x: this.sprite.x,
        y: this.sprite.y - this.sprite.displayHeight / 2,
        hw: this.sprite.displayWidth / 2
      };
    }
    const c = this.getCenter();
    const p = TLT.Iso.toScreen(c.x, c.y);
    return { x: p.x, y: p.y, hw: 24 };
  }

  // Did a tap land on this object? Uses the sprite box (plus padding for
  // fingers) and the tile footprint.
  hitTest(wx, wy, gx, gy) {
    if (this.sprite) {
      const b = this.sprite.getBounds();
      const pad = 10;
      if (wx >= b.x - pad && wx <= b.right + pad && wy >= b.y - pad && wy <= b.bottom + pad) {
        return true;
      }
    }
    return gx >= this.gx && gx < this.gx + this.w && gy >= this.gy && gy < this.gy + this.h;
  }

  nearestPoint(px, py) {
    return {
      x: Math.min(Math.max(px, this.gx), this.gx + this.w),
      y: Math.min(Math.max(py, this.gy), this.gy + this.h)
    };
  }

  distanceTo(px, py) {
    const n = this.nearestPoint(px, py);
    return Math.hypot(px - n.x, py - n.y);
  }

  inRange(px, py) {
    return this.distanceTo(px, py) <= this.interactDistance + 0.05;
  }

  // Where the character should stand: just outside the object, on the
  // side the character is coming from.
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

  isActionAvailable(actionId, ctx) {
    const a = TLT.ActionDefs[actionId];
    if (!a || this.actions.indexOf(actionId) === -1) return false;
    return !a.available || a.available(this, ctx);
  }

  // Only actions that can be done right now (used by the menu)
  getAvailableActions(ctx) {
    const out = [];
    for (let i = 0; i < this.actions.length; i++) {
      const id = this.actions[i];
      if (this.isActionAvailable(id, ctx)) {
        out.push({ id: id, label: TLT.ActionDefs[id].label });
      }
    }
    return out;
  }
};

TLT.WorldObject.nextId = 0;