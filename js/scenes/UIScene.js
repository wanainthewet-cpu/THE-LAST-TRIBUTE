window.TLT = window.TLT || {};

TLT.UIScene = class UIScene extends Phaser.Scene {
  constructor() {
    super('UIScene');
  }

  create() {
    this.ready = false;
    this.ui = null;
    this.statusText = null;
    this.resText = null;
    this.toast = null;
    this.queueGroup = null;
    this.menuGroup = null;
    this.queueRows = [];
    this.panelRect = null;
    this.resRect = null;
    this.queueRect = null;
    this.menuRect = null;

    this.build();
    this.ready = true;

    const ev = this.game.events;
    this.scale.on('resize', this.build, this);
    this.registry.events.on('changedata-playerStatus', this.onStatus, this);
    this.registry.events.on('changedata', this.onData, this);
    ev.on('tlt-open-menu', this.openMenu, this);
    ev.on('tlt-close-menu', this.closeMenu, this);
    ev.on('tlt-queue-changed', this.onQueueChanged, this);
    ev.on('tlt-toast', this.showToast, this);

    this.events.once('shutdown', () => {
      this.scale.off('resize', this.build, this);
      this.registry.events.off('changedata-playerStatus', this.onStatus, this);
      this.registry.events.off('changedata', this.onData, this);
      ev.off('tlt-open-menu', this.openMenu, this);
      ev.off('tlt-close-menu', this.closeMenu, this);
      ev.off('tlt-queue-changed', this.onQueueChanged, this);
      ev.off('tlt-toast', this.showToast, this);
    });
  }

  onStatus(parent, value) {
    if (this.statusText && this.statusText.active) {
      this.statusText.setText('Status: ' + value);
    }
  }

  onData(parent, key) {
    if (key === 'berries' || key === 'wood') this.updateResources();
  }

  onQueueChanged(rows) {
    this.queueRows = rows || [];
    this.buildQueue();
  }

  // Called by GameScene: what is under this screen point?
  // Returns 'menu', 'ui' or null.
  hitTest(x, y) {
    const inside = (r) => r && x >= r.x - 2 && x <= r.x + r.w + 2 &&
                               y >= r.y - 2 && y <= r.y + r.h + 2;
    if (inside(this.menuRect)) return 'menu';
    if (inside(this.panelRect) || inside(this.queueRect) || inside(this.resRect)) return 'ui';
    return null;
  }

  // (Re)builds the static UI; called at start and on every resize
  build() {
    const W = this.scale.width;
    const H = this.scale.height;
    const ph = TLT.Layout.panelHeight(H);
    const top = H - ph;
    const font = '"Courier New", monospace';

    if (this.ui) this.ui.destroy(true);
    if (this.queueGroup) { this.queueGroup.destroy(true); this.queueGroup = null; }
    if (this.menuGroup) { this.menuGroup.destroy(true); this.menuGroup = null; }
    this.menuRect = null;
    this.queueRect = null;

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

    this.panelRect = { x: 0, y: top, w: W, h: ph };

    this.buildResources(W, font);
    this.buildQueue();
  }

  // Test-reward counters (top-right)
  buildResources(W, font) {
    const w = Math.min(200, Math.max(170, Math.round(W * 0.26)));
    const h = 28;
    const x = W - 8 - w;
    const y = 8;

    const bg = this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x1d2236, 0.92)
      .setStrokeStyle(2, 0x8fa3cc);
    this.resText = this.add.text(x + w / 2, y + h / 2, '', {
      fontFamily: font, fontSize: '13px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5);

    this.ui.add([bg, this.resText]);
    this.resRect = { x: x, y: y, w: w, h: h };
    this.updateResources();
  }

  updateResources() {
    if (!this.resText || !this.resText.active) return;
    this.resText.setText(
      'BERRIES ' + (this.registry.get('berries') || 0) +
      '  WOOD ' + (this.registry.get('wood') || 0)
    );
  }

  // Action queue panel (top-left). Hidden when the queue is empty.
  buildQueue() {
    if (this.queueGroup) { this.queueGroup.destroy(true); this.queueGroup = null; }
    this.queueRect = null;

    const rows = this.queueRows;
    if (!rows || rows.length === 0) return;

    const W = this.scale.width;
    const font = '"Courier New", monospace';
    const pw = Math.min(210, Math.max(180, Math.round(W * 0.32)));
    const headH = 24;
    const rowH = 24;
    const ph = headH + rows.length * rowH + 6;
    const x = 8;
    const y = 8;

    const group = this.add.container(0, 0).setDepth(10);
    this.queueGroup = group;

    const bg = this.add.graphics();
    bg.fillStyle(0x1d2236, 0.9);
    bg.fillRect(x, y, pw, ph);
    bg.lineStyle(2, 0x8fa3cc, 1);
    bg.strokeRect(x, y, pw, ph);
    group.add(bg);

    group.add(this.add.text(x + 8, y + 12, 'ACTION QUEUE', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0, 0.5));

    const clearBtn = this.add.rectangle(x + pw - 36, y + 12, 58, 18, 0x56688f)
      .setStrokeStyle(1, 0xb7c6e8)
      .setInteractive();
    const clearTxt = this.add.text(x + pw - 36, y + 12, 'CLEAR', {
      fontFamily: font, fontSize: '11px', fontStyle: 'bold', color: '#ffffff'
    }).setOrigin(0.5);
    clearBtn.on('pointerup', () => this.game.events.emit('tlt-cancel-all'));
    group.add([clearBtn, clearTxt]);

    rows.forEach((r, i) => {
      const ry = y + headH + i * rowH;
      const current = r.state === 'current';

      if (current) {
        group.add(this.add.rectangle(x + pw / 2, ry + rowH / 2, pw - 8, rowH - 2, 0x3a486b));
      }

      group.add(this.add.text(x + 10, ry + rowH / 2, (i + 1) + '. ' + r.text, {
        fontFamily: font,
        fontSize: '12px',
        fontStyle: current ? 'bold' : 'normal',
        color: current ? '#ffe9a0' : '#cfe0ff'
      }).setOrigin(0, 0.5));

      if (r.cancel) {
        const xb = this.add.rectangle(x + pw - 20, ry + rowH / 2, 28, 21, 0x8f3a3a)
          .setStrokeStyle(1, 0xe8b7b7)
          .setInteractive();
        const xt = this.add.text(x + pw - 20, ry + rowH / 2, 'X', {
          fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5);
        xb.on('pointerup', () => this.game.events.emit('tlt-cancel-job', r.jobId));
        group.add([xb, xt]);
      }
    });

    this.queueRect = { x: x, y: y, w: pw, h: ph };
  }

  // Contextual menu. data = { objectId, name, actions[{id,label}], anchor{x,y,hw} }
  openMenu(data) {
    this.closeMenu();

    const W = this.scale.width;
    const H = this.scale.height;
    const viewH = H - TLT.Layout.panelHeight(H);
    const font = '"Courier New", monospace';
    const acts = data.actions;
    const n = acts.length;

    const titleH = 28;
    const pad = 6;
    const gap = 4;
    const avail = viewH - 16 - titleH - pad * 2;
    const rowH = Math.max(30, Math.min(40, Math.floor((avail - gap * (n - 1)) / n)));
    const mw = Math.min(176, Math.round(W * 0.3));
    const mh = titleH + pad + n * rowH + (n - 1) * gap + pad;

    // Place beside the object; flip to the other side if there is no room
    let mx = data.anchor.x + data.anchor.hw + 10;
    if (mx + mw > W - 8) mx = data.anchor.x - data.anchor.hw - 10 - mw;
    mx = Math.max(8, Math.min(mx, W - 8 - mw));
    let my = data.anchor.y - mh / 2;
    my = Math.max(8, Math.min(my, Math.max(8, viewH - 8 - mh)));

    const group = this.add.container(0, 0).setDepth(20);
    this.menuGroup = group;

    const bg = this.add.graphics();
    bg.fillStyle(0x2c3550, 0.97);
    bg.fillRect(mx, my, mw, mh);
    bg.fillStyle(0x7f93bf, 1);
    bg.fillRect(mx, my, mw, 2);
    bg.lineStyle(2, 0x8fa3cc, 1);
    bg.strokeRect(mx, my, mw, mh);
    bg.fillStyle(0x161b2b, 1);
    bg.fillRect(mx + 6, my + titleH, mw - 12, 2);
    group.add(bg);

    group.add(this.add.text(mx + mw / 2, my + titleH / 2 + 1, data.name.toUpperCase(), {
      fontFamily: font, fontSize: '15px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5));

    const y0 = my + titleH + pad;
    acts.forEach((a, i) => {
      const cy = y0 + i * (rowH + gap) + rowH / 2;
      const cx = mx + mw / 2;

      const btn = this.add.rectangle(cx, cy, mw - 12, rowH, 0x56688f)
        .setStrokeStyle(2, 0xb7c6e8)
        .setInteractive();
      const caption = this.add.text(cx, cy, a.label, {
        fontFamily: font, fontSize: '14px', fontStyle: 'bold', color: '#ffffff'
      }).setOrigin(0.5);

      // Only count a tap that started on this button
      let pressed = false;
      btn.on('pointerdown', () => { pressed = true; btn.setFillStyle(0x3a486b); });
      btn.on('pointerout', () => { pressed = false; btn.setFillStyle(0x56688f); });
      btn.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        this.game.events.emit('tlt-choose-action', data.objectId, a.id);
      });

      group.add([btn, caption]);
    });

    this.menuRect = { x: mx, y: my, w: mw, h: mh };
  }

  closeMenu() {
    if (this.menuGroup) {
      this.menuGroup.destroy(true);
      this.menuGroup = null;
    }
    this.menuRect = null;
  }

  showToast(msg, hold) {
    const W = this.scale.width;
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);

    if (this.toast) {
      this.tweens.killTweensOf(this.toast);
      this.toast.destroy();
      this.toast = null;
    }

    const t = this.add.text(W / 2, top - 12, String(msg), {
      fontFamily: '"Courier New", monospace',
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#161b2b',
      padding: { x: 10, y: 6 },
      align: 'center',
      wordWrap: { width: Math.round(W * 0.7) }
    }).setOrigin(0.5, 1).setDepth(50);
    this.toast = t;

    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: typeof hold === 'number' ? hold : 1800,
      duration: 400,
      onComplete: () => {
        if (this.toast === t) this.toast = null;
        t.destroy();
      }
    });
  }
};