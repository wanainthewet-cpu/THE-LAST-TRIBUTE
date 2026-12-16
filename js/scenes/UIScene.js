window.TLT = window.TLT || {};

TLT.UIScene = class UIScene extends Phaser.Scene {
  constructor() {
    super('UIScene');
  }

  create() {
    this.ui = null;
    this.statusText = null;
    this.toast = null;

    this.build();

    this.scale.on('resize', this.build, this);
    this.registry.events.on('changedata-playerStatus', this.onStatus, this);

    this.events.once('shutdown', () => {
      this.scale.off('resize', this.build, this);
      this.registry.events.off('changedata-playerStatus', this.onStatus, this);
    });
  }

  onStatus(parent, value) {
    if (this.statusText && this.statusText.active) {
      this.statusText.setText('Status: ' + value);
    }
  }

  // (Re)builds the whole panel; called at start and on every resize
  build() {
    const W = this.scale.width;
    const H = this.scale.height;
    const ph = TLT.Layout.panelHeight(H);
    const top = H - ph;
    const font = '"Courier New", monospace';

    if (this.ui) this.ui.destroy(true);
    const ui = this.add.container(0, 0);
    this.ui = ui;

    // Panel background with a classic beveled look
    const bg = this.add.graphics();
    bg.fillStyle(0x2c3550, 1);
    bg.fillRect(0, top, W, ph);
    bg.fillStyle(0x7f93bf, 1);
    bg.fillRect(0, top, W, 2);
    bg.fillStyle(0x4a5a85, 1);
    bg.fillRect(0, top + 2, W, 2);
    bg.fillStyle(0x161b2b, 1);
    bg.fillRect(0, H - 3, W, 3);
    ui.add(bg);

    // Portrait frame
    const s = ph - 16;
    const fx = 8;
    const fy = top + 8;
    const frame = this.add.rectangle(fx + s / 2, fy + s / 2, s, s, 0x1d2236)
      .setStrokeStyle(2, 0x8fa3cc);
    const imgScale = Math.max(1, Math.floor((s - 8) / 20));
    const face = this.add.image(fx + s / 2, fy + s / 2, 'player-placeholder')
      .setScale(imgScale);
    ui.add([frame, face]);

    // Name and status
    const fs = Math.max(12, Math.round(ph * 0.15));
    const tx = fx + s + 12;
    const name = this.add.text(tx, top + 12, 'TRIBUTE', {
      fontFamily: font, fontSize: fs + 'px', fontStyle: 'bold', color: '#ffe9a0'
    });
    this.statusText = this.add.text(
      tx, top + 12 + fs + 8,
      'Status: ' + (this.registry.get('playerStatus') || 'Idle'),
      { fontFamily: font, fontSize: fs + 'px', color: '#cfe0ff' }
    );
    const ver = this.add.text(tx, top + ph - fs - 8, 'v' + TLT.CONFIG.VERSION, {
      fontFamily: font, fontSize: Math.max(10, fs - 3) + 'px', color: '#7f93bf'
    });
    ui.add([name, this.statusText, ver]);

    // Touch-friendly buttons (placeholders for later phases)
    const labels = ['ACTIONS', 'ITEMS', 'MAP', 'MENU'];
    const x0 = Math.max(tx + 150, W * 0.38);
    const gap = 6;
    const areaW = W - 8 - x0;
    const bw = (areaW - gap * (labels.length - 1)) / labels.length;
    const bh = Math.min(ph - 16, 64);
    const by = top + ph / 2;

    labels.forEach((text, i) => {
      const bx = x0 + i * (bw + gap) + bw / 2;
      const btn = this.add.rectangle(bx, by, bw, bh, 0x56688f)
        .setStrokeStyle(2, 0xb7c6e8)
        .setInteractive();
      const caption = this.add.text(bx, by, text, {
        fontFamily: font, fontSize: '13px', fontStyle: 'bold', color: '#ffffff'
      }).setOrigin(0.5);

      btn.on('pointerdown', () => btn.setFillStyle(0x3a486b));
      btn.on('pointerout', () => btn.setFillStyle(0x56688f));
      btn.on('pointerup', () => {
        btn.setFillStyle(0x56688f);
        this.showToast(text + ': coming in a later phase');
      });

      ui.add([btn, caption]);
    });
  }

  showToast(msg) {
    const W = this.scale.width;
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);

    if (this.toast) {
      this.tweens.killTweensOf(this.toast);
      this.toast.destroy();
      this.toast = null;
    }

    const t = this.add.text(W / 2, top - 12, msg, {
      fontFamily: '"Courier New", monospace',
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#161b2b',
      padding: { x: 10, y: 6 }
    }).setOrigin(0.5, 1);
    this.toast = t;

    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: 1200,
      duration: 400,
      onComplete: () => {
        if (this.toast === t) this.toast = null;
        t.destroy();
      }
    });
  }
};