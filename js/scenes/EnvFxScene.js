window.TLT = window.TLT || {};

// Lighting, rain, fog, visibility and lightning drawn over the world only.
// It sits between GameScene and UIScene, so the HUD is never darkened.
TLT.EnvFxScene = class EnvFxScene extends Phaser.Scene {
  constructor() {
    super('EnvFxScene');
  }

  create() {
    this.gs = this.scene.get('GameScene');
    this.objs = [];
    this.primed = false;
    this.d = { color: 0xffffff, alpha: 0, dim: 0, fog: 0, vig: 0, glow: 0, rain: 0, tint: 0x0c1020 };
    this.flashAt = 6000;
    this.fpsAcc = 0;
    this.lowSecs = 0;

    this.makeTextures();
    this.build();
    this.scale.on('resize', this.build, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.build, this);
      this.objs.forEach((o) => { if (o && o.destroy) o.destroy(); });
      this.objs = [];
    });
  }

  // Small canvas textures, built once and shared
  makeTextures() {
    const tm = this.textures;

    if (!tm.exists('env-rain')) {
      const t = tm.createCanvas('env-rain', 64, 64);
      const c = t.getContext();
      c.fillStyle = 'rgba(205,224,255,0.9)';
      [[8, 2], [22, 26], [36, 10], [50, 38], [58, 6], [14, 44], [44, 52], [30, 40]].forEach(function (s) {
        for (let k = 0; k < 3; k++) c.fillRect(s[0] - k, s[1] + k * 3, 1, 3);
      });
      t.refresh();
    }

    if (!tm.exists('env-fog')) {
      const t = tm.createCanvas('env-fog', 128, 128);
      const c = t.getContext();
      const rnd = TLT.EnvMath.mulberry32(777);
      for (let n = 0; n < 9; n++) {
        const x = rnd() * 128;
        const y = rnd() * 128;
        const r = 28 + rnd() * 26;
        for (let ox = -128; ox <= 128; ox += 128) {
          for (let oy = -128; oy <= 128; oy += 128) {
            const gx = x + ox;
            const gy = y + oy;
            const gr = c.createRadialGradient(gx, gy, 0, gx, gy, r);
            gr.addColorStop(0, 'rgba(255,255,255,0.55)');
            gr.addColorStop(1, 'rgba(255,255,255,0)');
            c.fillStyle = gr;
            c.fillRect(gx - r, gy - r, r * 2, r * 2);
          }
        }
      }
      t.refresh();
    }

    if (!tm.exists('env-vig')) {
      const t = tm.createCanvas('env-vig', 256, 256);
      const c = t.getContext();
      const gr = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.3, 'rgba(255,255,255,0)');
      gr.addColorStop(1, 'rgba(255,255,255,1)');
      c.fillStyle = gr;
      c.fillRect(0, 0, 256, 256);
      t.refresh();
    }

    if (!tm.exists('env-glow')) {
      const t = tm.createCanvas('env-glow', 128, 128);
      const c = t.getContext();
      const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,225,160,0.9)');
      gr.addColorStop(1, 'rgba(255,225,160,0)');
      c.fillStyle = gr;
      c.fillRect(0, 0, 128, 128);
      t.refresh();
    }
  }

  // (Re)creates the layers for the current screen size
  build() {
    this.objs.forEach((o) => { if (o && o.destroy) o.destroy(); });
    this.objs = [];

    const W = this.scale.width;
    const H = this.scale.height;
    const viewH = H - TLT.Layout.panelHeight(H);
    this.W = W;
    this.viewH = viewH;
    this.cameras.main.setViewport(0, 0, W, viewH);

    const add = (o) => { this.objs.push(o); return o; };

    this.ambient = add(this.add.rectangle(0, 0, W, viewH, 0x000000, 1).setOrigin(0, 0).setDepth(1).setAlpha(0));
    this.dimRect = add(this.add.rectangle(0, 0, W, viewH, 0x1a2233, 1).setOrigin(0, 0).setDepth(2).setAlpha(0));

    this.fog = add(this.add.tileSprite(0, 0, W, viewH, 'env-fog').setOrigin(0, 0).setDepth(3).setAlpha(0));
    this.fog.setTileScale(3, 3);
    this.fog.setTint(0xd0d8de);

    this.vig = add(this.add.image(0, 0, 'env-vig').setDepth(4).setAlpha(0));
    this.glow = add(this.add.image(0, 0, 'env-glow').setDepth(5).setAlpha(0));
    this.glow.setBlendMode(Phaser.BlendModes.ADD);

    this.rain1 = add(this.add.tileSprite(0, 0, W, viewH, 'env-rain').setOrigin(0, 0).setDepth(6).setAlpha(0));
    this.rain1.setTileScale(2, 2);
    this.rain2 = add(this.add.tileSprite(0, 0, W, viewH, 'env-rain').setOrigin(0, 0).setDepth(6).setAlpha(0));
    this.rain2.setTileScale(3, 3);
    this.rain2.tilePositionX = 20;
    this.rain2.tilePositionY = 31;

    this.flash = add(this.add.rectangle(0, 0, W, viewH, 0xdfe8ff, 1).setOrigin(0, 0).setDepth(7).setAlpha(0));
  }

  update(time, delta) {
    const gs = this.gs;
    if (!gs || !gs.sim || !gs.sim.environment || !gs.player || !this.ambient) return;

    const M = TLT.EnvMath;
    const FX = TLT.EnvConfig.FX;
    const env = gs.sim.environment;
    const paused = gs.sim.clock.speed === 0;
    const reduced = FX.quality === 'reduced';
    const view = env.view(gs.sim.clock.minutes);
    const L = view.light;
    const cur = view.cur;
    const b = view.biome;

    // ----- targets -----
    const tAlpha = M.clamp(L.alpha + (b.ambientFx.shade || 0), 0, FX.ambientMax);
    const tDim = cur.dim * (0.4 + 0.6 * L.daylight);
    const tFog = M.clamp(cur.fog + (b.ambientFx.mist || 0) * (1 - 0.6 * L.daylight), 0, 1);
    const tVig = M.clamp((1 - view.vis) * FX.vigScale, 0, FX.vigMax);
    const fogMix = M.clamp(cur.fog * 1.4, 0, 1) * (0.35 + 0.65 * L.daylight);
    const tTint = M.lerpColor(0x0c1020, 0xaab4bf, fogMix);
    const tGlow = FX.glowMax * (1 - L.daylight) * (1 - 0.5 * tFog);
    const tRain = cur.rain * FX.rainAlpha * (reduced ? 0.7 : 1);

    // ----- ease the displayed values (smooth even after a time skip) -----
    const d = this.d;
    let f = 1 - Math.exp(-delta / 1000 * FX.smooth);
    if (!this.primed) { f = 1; this.primed = true; }
    d.color = M.lerpColor(d.color, L.color, f);
    d.alpha += (tAlpha - d.alpha) * f;
    d.dim += (tDim - d.dim) * f;
    d.fog += (tFog - d.fog) * f;
    d.vig += (tVig - d.vig) * f;
    d.glow += (tGlow - d.glow) * f;
    d.rain += (tRain - d.rain) * f;
    d.tint = M.lerpColor(d.tint, tTint, f);

    // ----- apply -----
    this.ambient.setFillStyle(d.color, 1);
    this.ambient.setAlpha(d.alpha);
    this.dimRect.setAlpha(d.dim);

    this.fog.setVisible(!reduced);
    this.fog.setAlpha(d.fog * FX.fogAlphaMax);

    // Character position on screen
    const cam = gs.cameras.main;
    const v = cam.worldView;
    const sc = cam.width / v.width;
    const px = (gs.player.sprite.x - v.x) * sc;
    const py = (gs.player.sprite.y - 18 - v.y) * sc;

    const diag = Math.hypot(this.W, this.viewH);
    const vsize = diag * (0.7 + 1.5 * view.vis);
    this.vig.setPosition(px, py);
    this.vig.setDisplaySize(vsize, vsize);
    this.vig.setTint(d.tint);
    this.vig.setAlpha(d.vig);

    const gsize = 260 * cam.zoom;
    this.glow.setPosition(px, py);
    this.glow.setDisplaySize(gsize, gsize);
    this.glow.setAlpha(d.glow);

    // Rain falls and leans with the wind. Frozen while paused.
    this.rain1.setAlpha(d.rain);
    this.rain2.setVisible(!reduced);
    this.rain2.setAlpha(d.rain * 0.7);
    if (!paused) {
      const wind = cur.wind;
      const fall = 0.4 * (0.7 + 0.6 * cur.rain);
      this.rain1.tilePositionY -= delta * fall;
      this.rain1.tilePositionX += delta * (0.05 + wind * 0.25);
      this.rain2.tilePositionY -= delta * fall * 0.7;
      this.rain2.tilePositionX += delta * (0.04 + wind * 0.18);
      this.fog.tilePositionX += delta * 0.01 * (0.3 + wind);
    }

    // ----- lightning -----
    if (!paused && !reduced && env.period.weather === 'storm' && cur.rain > 0.6) {
      this.flashAt -= delta;
      if (this.flashAt <= 0) {
        this.flashAt = FX.flashMinMs + Math.random() * (FX.flashMaxMs - FX.flashMinMs);
        this.doFlash();
      }
    }

    // ----- performance safeguard -----
    this.fpsAcc += delta;
    if (this.fpsAcc >= 2000) {
      this.fpsAcc = 0;
      const fps = this.game.loop.actualFps;
      if (FX.quality === 'full' && (cur.rain > 0.1 || cur.fog > 0.1) && fps > 0 && fps < FX.autoReduceFps) {
        this.lowSecs += 2;
        if (this.lowSecs >= 6) {
          TLT.EnvConfig.setQuality('reduced');
          this.lowSecs = 0;
          this.game.events.emit('tlt-toast', 'Low frame rate: weather effects reduced.');
        }
      } else {
        this.lowSecs = 0;
      }
    }
  }

  doFlash() {
    this.tweens.killTweensOf(this.flash);
    this.flash.setAlpha(0.45);
    this.tweens.add({ targets: this.flash, alpha: 0, duration: 260 });
    this.time.delayedCall(330, () => {
      if (!this.flash || !this.flash.active) return;
      this.flash.setAlpha(0.3);
      this.tweens.add({ targets: this.flash, alpha: 0, duration: 320 });
    });
  }
};