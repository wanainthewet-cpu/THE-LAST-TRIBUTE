window.TLT = window.TLT || {};

TLT.Player = class Player {
  // textureKey is optional: a created Tribute passes its own texture
  constructor(scene, gx, gy, textureKey) {
    this.scene = scene;
    this.gx = gx;
    this.gy = gy;
    this.target = null;
    this.moving = false;
    this.bobTime = 0;

    // Phase 2 states
    this.working = false;
    this.hidden = false;
    this.hiddenIn = null;

    // Height of floating labels above the feet
    this.headY = textureKey ? 76 : 56;

    TLT.Player.ensureTexture(scene);

    this.shadow = scene.add.ellipse(0, 0, 22, 10, 0x000000, 0.35);
    this.sprite = scene.add.image(0, 0, textureKey || 'player-placeholder')
      .setOrigin(0.5, 1)
      .setScale(2);

    this.syncPosition();
  }

  // Builds a small pixel-art placeholder figure (12x20) in code,
  // so no image files or copyrighted assets are needed.
  static ensureTexture(scene) {
    const key = 'player-placeholder';
    if (scene.textures.exists(key)) return;

    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    const px = (color, x, y, w, h) => {
      g.fillStyle(color, 1);
      g.fillRect(x, y, w, h);
    };

    px(0x3a2412, 3, 0, 6, 3);    // hair
    px(0xf1c27d, 3, 3, 6, 4);    // face
    px(0x222222, 4, 5, 1, 1);    // left eye
    px(0x222222, 7, 5, 1, 1);    // right eye
    px(0xb23a3a, 2, 7, 8, 6);    // shirt
    px(0xf1c27d, 1, 8, 1, 4);    // left arm
    px(0xf1c27d, 10, 8, 1, 4);   // right arm
    px(0x2f4f8f, 3, 13, 3, 5);   // left leg
    px(0x2f4f8f, 6, 13, 3, 5);   // right leg
    px(0x1b1b1b, 3, 18, 3, 2);   // left shoe
    px(0x1b1b1b, 6, 18, 3, 2);   // right shoe

    g.generateTexture(key, 12, 20);
    g.destroy();
  }

  setTarget(gx, gy) {
    this.setHidden(false);       // moving always leaves a hiding spot
    this.target = { x: gx, y: gy };
    this.moving = true;
  }

  // Stop walking immediately
  stop() {
    this.target = null;
    this.moving = false;
    this.bobTime = 0;
    this.syncPosition();
  }

  // Face a point in grid space (left/right on screen)
  faceTowards(gx, gy) {
    const screenDx = (gx - this.gx) - (gy - this.gy);
    if (Math.abs(screenDx) > 0.01) {
      this.sprite.setFlipX(screenDx < 0);
    }
  }

  setWorking(value) {
    this.working = !!value;
    if (!this.working) this.bobTime = 0;
    this.syncPosition();
  }

  setHidden(value, objectId) {
    this.hidden = !!value;
    this.hiddenIn = value ? (objectId || null) : null;
    this.sprite.setAlpha(this.hidden ? 0.45 : 1);
    this.shadow.setAlpha(this.hidden ? 0.4 : 1);
  }

  update(delta) {
    if (this.working) {
      this.bobTime += delta / 1000;
      this.syncPosition();
    }

    if (!this.target) return;

    const dx = this.target.x - this.gx;
    const dy = this.target.y - this.gy;
    const dist = Math.hypot(dx, dy);
    const step = TLT.CONFIG.PLAYER_SPEED * delta / 1000;

    if (dist <= step) {
      this.gx = this.target.x;
      this.gy = this.target.y;
      this.target = null;
      this.moving = false;
      this.bobTime = 0;
    } else {
      this.gx += (dx / dist) * step;
      this.gy += (dy / dist) * step;
      this.moving = true;
      this.bobTime += delta / 1000;

      // Face left/right depending on the on-screen direction
      const screenDx = dx - dy;
      if (Math.abs(screenDx) > 0.01) {
        this.sprite.setFlipX(screenDx < 0);
      }
    }

    this.syncPosition();
  }

  syncPosition() {
    const p = TLT.Iso.toScreen(this.gx, this.gy);
    let bob = 0;
    if (this.moving) {
      bob = -Math.abs(Math.sin(this.bobTime * 12)) * 3;
    } else if (this.working) {
      bob = -Math.abs(Math.sin(this.bobTime * 8)) * 2;
    }
    const x = Math.round(p.x);
    const y = Math.round(p.y);

    this.shadow.setPosition(x, y);
    this.shadow.setDepth(p.y - 1);
    this.sprite.setPosition(x, y + Math.round(bob));
    this.sprite.setDepth(p.y);
  }
};