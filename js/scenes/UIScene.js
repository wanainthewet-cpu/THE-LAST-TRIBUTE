window.TLT = window.TLT || {};

TLT.UIScene = class UIScene extends Phaser.Scene {
  constructor() {
    super('UIScene');
  }

  create() {
    this.simMode = !!TLT.Layout.simMode && !!TLT.Session.simTribute;
    this.tribute = this.simMode ? TLT.Session.simTribute : null;

    this.ready = false;
    this.ui = null;
    this.statusText = null;
    this.resText = null;
    this.toast = null;
    this.queueGroup = null;
    this.menuGroup = null;
    this.overlayGroup = null;
    this.overlayOpen = false;
    this.overlayTab = 0;
    this.invOpen = false;
    this.invData = null;
    this.invView = new TLT.InventoryView(this);
    this.craftOpen = false;
    this.craftData = null;
    this.craftView = new TLT.CraftingView(this);
    this.queueRows = [];
    this.panelRect = null;
    this.resRect = null;
    this.envRect = null;
    this.envUI = null;
    this.queueRect = null;
    this.menuRect = null;
    this.menuBtnRect = null;
    this.simUI = null;
    this.lastSnap = null;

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
    ev.on('tlt-sim-snapshot', this.onSnapshot, this);
    ev.on('tlt-inv-data', this.onInvData, this);
    ev.on('tlt-inv-close', this.onInvForceClose, this);
    ev.on('tlt-craft-data', this.onCraftData, this);
    ev.on('tlt-craft-open', this.onCraftOpen, this);
    ev.on('tlt-craft-close', this.onCraftClose, this);

    this.events.once('shutdown', () => {
      this.scale.off('resize', this.build, this);
      this.registry.events.off('changedata-playerStatus', this.onStatus, this);
      this.registry.events.off('changedata', this.onData, this);
      ev.off('tlt-open-menu', this.openMenu, this);
      ev.off('tlt-close-menu', this.closeMenu, this);
      ev.off('tlt-queue-changed', this.onQueueChanged, this);
      ev.off('tlt-toast', this.showToast, this);
      ev.off('tlt-sim-snapshot', this.onSnapshot, this);
      ev.off('tlt-inv-data', this.onInvData, this);
      ev.off('tlt-inv-close', this.onInvForceClose, this);
      ev.off('tlt-craft-data', this.onCraftData, this);
      ev.off('tlt-craft-open', this.onCraftOpen, this);
      ev.off('tlt-craft-close', this.onCraftClose, this);
      this.invView.destroy();
      this.craftView.destroy();
    });
  }

  onStatus(parent, value) {
    if (this.statusText && this.statusText.active) {
      this.statusText.setText('Status: ' + value);
    }
  }

  onData(parent, key) {
    if (!this.simMode && (key === 'berries' || key === 'wood')) this.updateResources();
  }

  onQueueChanged(rows) {
    this.queueRows = rows || [];
    this.buildQueue();
  }

  onSnapshot(snap) {
    this.lastSnap = snap;
    this.applySnapshot(snap);
  }

  onInvData(d) {
    this.invData = d;
    if (this.invOpen) this.invView.update(d);
  }

  // GameScene asks to close the inventory (e.g. after "Use")
  onInvForceClose() {
    this.time.delayedCall(0, () => this.closeInventory(true));
  }

  onCraftData(d) {
    this.craftData = d;
    if (this.craftOpen) this.craftView.update(d);
  }

  // The workbench action asks to open the crafting screen
  onCraftOpen() {
    this.time.delayedCall(0, () => this.openCrafting());
  }

  // GameScene queued a craft: close the screen and let time run again
  onCraftClose() {
    this.time.delayedCall(0, () => this.closeCrafting(true));
  }

  // Called by GameScene: what is under this screen point?
  // Returns 'menu', 'ui' or null.
  hitTest(x, y) {
    const inside = (r) => r && x >= r.x - 2 && x <= r.x + r.w + 2 &&
                               y >= r.y - 2 && y <= r.y + r.h + 2;
    if (this.overlayOpen || this.invOpen || this.craftOpen) return 'menu';
    if (inside(this.menuRect)) return 'menu';
    if (inside(this.panelRect) || inside(this.queueRect) || inside(this.resRect) ||
        inside(this.envRect) || inside(this.menuBtnRect)) return 'ui';
    return null;
  }

  // (Re)builds the static UI; called at start and on every resize
  build() {
    const W = this.scale.width;
    const H = this.scale.height;
    const ph = TLT.Layout.panelHeight(H);
    const top = H - ph;
    const font = '"Courier New", monospace';

    if (this.overlayOpen) this.closeOverlay(true);
    if (this.invOpen) this.closeInventory(true);
    if (this.craftOpen) this.closeCrafting(true);
    if (this.ui) this.ui.destroy(true);
    if (this.queueGroup) { this.queueGroup.destroy(true); this.queueGroup = null; }
    if (this.menuGroup) { this.menuGroup.destroy(true); this.menuGroup = null; }
    this.menuRect = null;
    this.queueRect = null;
    this.menuBtnRect = null;
    this.envRect = null;
    this.envUI = null;
    this.simUI = null;
    this.statusText = null;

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

    if (this.simMode) {
      this.buildSimPanel(W, H, ph, top, font);
    } else {
      this.buildDefaultPanel(W, H, ph, top, font);
    }

    this.panelRect = { x: 0, y: top, w: W, h: ph };

    this.buildResources(W, font);
    if (this.simMode) this.buildEnvBox(W, font);
    this.buildQueue();

    if (this.simMode && this.lastSnap) this.applySnapshot(this.lastSnap);
  }

  // The Phase 1/2 panel (unchanged)
  buildDefaultPanel(W, H, ph, top, font) {
    const ui = this.ui;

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

  // ---------- simulation HUD ----------

  // A button that can be restyled later. Added to `parent`.
  simButton(parent, cx, cy, w, h, label, size, onTap) {
    const font = '"Courier New", monospace';
    const bg = this.add.rectangle(cx, cy, w, h, 0x56688f)
      .setStrokeStyle(2, 0xb7c6e8)
      .setInteractive();
    const txt = this.add.text(cx, cy, label, {
      fontFamily: font, fontSize: size + 'px', fontStyle: 'bold', color: '#ffffff'
    }).setOrigin(0.5);
    if (txt.width > w - 6) txt.setScale((w - 6) / txt.width);
    const b = { bg: bg, txt: txt, fill: 0x56688f, pressed: false };

    bg.on('pointerdown', () => { b.pressed = true; bg.setFillStyle(0x3a486b); });
    bg.on('pointerout', () => { b.pressed = false; bg.setFillStyle(b.fill); });
    bg.on('pointerup', () => {
      if (!b.pressed) return;
      b.pressed = false;
      bg.setFillStyle(b.fill);
      onTap();
    });

    parent.add([bg, txt]);
    return b;
  }

  restyle(b, fill, label, dim) {
    b.fill = fill;
    b.bg.setFillStyle(fill);
    if (label !== null) b.txt.setText(label);
    b.txt.setColor(dim ? '#8a93ad' : '#ffffff');
  }

  buildSimPanel(W, H, ph, top, font) {
    const ui = this.ui;
    const ev = this.game.events;
    const t = this.tribute;
    const pad = 8;
    const gap = 4;
    const LW = 92;
    const RW = 160;
    const U = { cells: [], speedBtns: [], actBtns: {}, lastKey: {} };
    this.simUI = U;

    // Bars are drawn into one shared graphics object
    U.g = this.add.graphics();
    ui.add(U.g);

    // Left: portrait, name, clock
    const fs = Math.max(48, Math.min(64, ph - 48));
    const fcx = pad + LW / 2;
    ui.add(this.add.rectangle(fcx, top + pad + fs / 2, fs, fs, 0x1d2236).setStrokeStyle(2, 0x8fa3cc));
    const key = TLT.CharacterSprite.ensure(this, t.appearance);
    ui.add(this.add.image(fcx, top + pad + fs - 2, key).setOrigin(0.5, 1).setScale(fs >= 62 ? 2 : 1));

    const nm = t.identity.firstName + ' ' + (t.identity.lastName || '').charAt(0) + '.';
    const name = this.add.text(fcx, top + pad + fs + 3, nm, {
      fontFamily: font, fontSize: '11px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5, 0);
    if (name.width > LW) name.setScale(LW / name.width);
    U.clock = this.add.text(fcx, top + pad + fs + 16, '', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffffff'
    }).setOrigin(0.5, 0);
    ui.add([name, U.clock]);

    // Middle: seven need bars in two columns, plus a status cell
    const x0 = pad + LW + pad;
    const x1 = W - pad - RW - pad;
    const cw = Math.floor((x1 - x0 - 8) / 2);
    const rowH = Math.floor((ph - 2 * pad) / 4);
    const bh = rowH - 6;
    const labW = 52;
    const valW = 26;
    const defs = [
      ['hunger', 'HUNGER'], ['thirst', 'THIRST'], ['energy', 'ENERGY'], ['fatigue', 'FATIGUE'],
      ['health', 'HEALTH'], ['mood', 'MOOD'], ['stress', 'STRESS']
    ];

    defs.forEach((d, i) => {
      const col = i < 4 ? 0 : 1;
      const row = i < 4 ? i : i - 4;
      const cx = x0 + col * (cw + 8);
      const cy = top + pad + row * rowH + rowH / 2;
      const label = this.add.text(cx, cy, d[1], {
        fontFamily: font, fontSize: '11px', fontStyle: 'bold', color: '#ffe9a0'
      }).setOrigin(0, 0.5);
      const val = this.add.text(cx + cw, cy, '', {
        fontFamily: font, fontSize: '11px', fontStyle: 'bold', color: '#ffffff'
      }).setOrigin(1, 0.5);
      ui.add([label, val]);
      U.cells.push({
        key: d[0], label: label, val: val,
        bx: cx + labW, by: Math.round(cy - bh / 2), bw: cw - labW - valW, bh: bh,
        lastCol: '', lastVal: ''
      });
    });

    U.status = this.add.text(x0 + (cw + 8), top + pad + 3 * rowH + rowH / 2, '', {
      fontFamily: font, fontSize: '11px', fontStyle: 'bold', color: '#cfe0ff'
    }).setOrigin(0, 0.5);
    ui.add(U.status);

    // Right: speed buttons and action buttons
    const rx = W - pad - RW;
    const sh = 28;
    const sw = (RW - 3 * gap) / 4;
    ['II', '1x', '2x', '3x'].forEach((label, i) => {
      const b = this.simButton(ui, rx + i * (sw + gap) + sw / 2, top + pad + sh / 2, sw, sh, label, 13,
        () => ev.emit('tlt-sim-cmd', 'speed', TLT.SimConfig.SPEEDS[i]));
      U.speedBtns.push(b);
    });

    const ay = top + pad + sh + 6;
    const ah = Math.floor((top + ph - pad - 2 - ay - gap) / 2);
    const aw = (RW - gap) / 2;
    [['eat', 'EAT'], ['drink_water', 'DRINK'], ['rest', 'REST'], ['sleep', 'SLEEP']].forEach((a, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const b = this.simButton(ui, rx + col * (aw + gap) + aw / 2, ay + row * (ah + gap) + ah / 2, aw, ah, a[1], 12,
        () => ev.emit('tlt-sim-cmd', 'action', a[0]));
      U.actBtns[a[0]] = b;
    });

    // Top center: menu, pack and craft buttons
    this.simButton(ui, W / 2 - 74, 22, 70, 28, 'MENU', 13, () => this.openOverlay());
    this.simButton(ui, W / 2, 22, 70, 28, 'PACK', 13, () => this.openInventory());
    this.simButton(ui, W / 2 + 74, 22, 70, 28, 'CRAFT', 13, () => this.openCrafting());
    this.menuBtnRect = { x: W / 2 - 110, y: 8, w: 220, h: 28 };
  }

  applySnapshot(s) {
    const U = this.simUI;
    if (!U || !U.g || !U.g.active) return;
    const SP = TLT.SimConfig.SPEEDS;
    const GOLD = 0xb8902c;
    const BTN = 0x56688f;
    const OFF = 0x363c52;

    U.g.clear();
    U.cells.forEach((c) => {
      const v = s[c.key];
      const lvl = TLT.Needs.level(c.key, v);
      const col = lvl === 'critical' ? 0xd8504a : (lvl === 'warn' ? 0xe0b040 : 0x4a8a5a);

      U.g.fillStyle(0x1d2236, 1);
      U.g.fillRect(c.bx, c.by, c.bw, c.bh);
      U.g.lineStyle(1, 0x4a5a85, 1);
      U.g.strokeRect(c.bx, c.by, c.bw, c.bh);
      const fw = Math.round((c.bw - 4) * v / 100);
      if (fw > 0) {
        U.g.fillStyle(col, 1);
        U.g.fillRect(c.bx + 2, c.by + 2, fw, c.bh - 4);
      }

      const lc = lvl === 'critical' ? '#ff7a70' : (lvl === 'warn' ? '#ffd060' : '#ffe9a0');
      if (c.lastCol !== lc) { c.label.setColor(lc); c.lastCol = lc; }
      const vt = (lvl === 'critical' ? '!' : '') + Math.round(v);
      if (c.lastVal !== vt) {
        c.val.setText(vt);
        c.val.setColor(lvl === 'critical' ? '#ff7a70' : '#ffffff');
        c.lastVal = vt;
      }
    });

    if (U.clock.text !== s.clockText) U.clock.setText(s.clockText);

    const names = { idle: 'Idle', walking: 'Walking', working: 'Working', resting: 'Resting', sleeping: 'Sleeping' };
    let st = s.speed === 0 ? 'PAUSED' : (names[s.activity] || 'Idle') + ' ' + s.speed + 'x';
    if (s.efficiency < 0.9) st += ' SLOW';
    if (U.status.text !== st) U.status.setText(st);

    U.speedBtns.forEach((b, i) => {
      const k = 'sp' + (s.speed === SP[i]);
      if (U.lastKey['s' + i] !== k) {
        U.lastKey['s' + i] = k;
        this.restyle(b, s.speed === SP[i] ? GOLD : BTN, null, false);
      }
    });

    const acts = {
      eat: { label: 'EAT x' + s.food, dim: s.food <= 0 },
      drink_water: { label: 'DRINK x' + s.water, dim: s.water <= 0 },
      rest: { label: 'REST', dim: false },
      sleep: { label: 'SLEEP', dim: false }
    };
    Object.keys(acts).forEach((id) => {
      const a = acts[id];
      const active = s.activeAction === id;
      const k = a.label + '|' + a.dim + '|' + active;
      if (U.lastKey[id] !== k) {
        U.lastKey[id] = k;
        this.restyle(U.actBtns[id], active ? GOLD : (a.dim ? OFF : BTN), a.label, a.dim && !active);
      }
    });

    this.updateResources();
    this.updateEnv(s.env);
  }

  // ---------- environment box (top right, below the pack box) ----------

  buildEnvBox(W, font) {
    const w = Math.min(200, Math.max(170, Math.round(W * 0.26)));
    const h = 56;
    const x = W - 8 - w;
    const y = 40;

    const bg = this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x1d2236, 0.92)
      .setStrokeStyle(2, 0x8fa3cc)
      .setInteractive();
    const mk = (ly, color) => this.add.text(x + 8, y + ly, '', {
      fontFamily: font, fontSize: '11px', fontStyle: 'bold', color: color
    }).setOrigin(0, 0.5);
    const l1 = mk(11, '#ffe9a0');
    const l2 = mk(27, '#ffe9a0');
    const l3 = mk(43, '#cfe0ff');

    let pressed = false;
    bg.on('pointerdown', () => { pressed = true; bg.setFillStyle(0x2a3150, 0.95); });
    bg.on('pointerout', () => { pressed = false; bg.setFillStyle(0x1d2236, 0.92); });
    bg.on('pointerup', () => {
      bg.setFillStyle(0x1d2236, 0.92);
      if (!pressed) return;
      pressed = false;
      this.game.events.emit('tlt-sim-cmd', 'env-info');
    });

    this.ui.add([bg, l1, l2, l3]);
    this.envUI = { l1: l1, l2: l2, l3: l3, key: '', max: w - 14 };
    this.envRect = { x: x, y: y, w: w, h: h };
  }

  updateEnv(e) {
    const U = this.envUI;
    if (!U || !e || !U.l1.active) return;

    const a = e.phaseName.toUpperCase() + ' - ' + e.weatherName.toUpperCase();
    const b = Math.round(e.temp) + 'C ' + e.biomeName;
    const c = 'VIS ' + e.visLabel + '  GND ' + e.groundLabel;
    const key = a + '|' + b + '|' + c;
    if (key === U.key) return;
    U.key = key;

    const set = (t, str, color) => {
      t.setScale(1);
      t.setText(str);
      if (color) t.setColor(color);
      if (t.width > U.max) t.setScale(U.max / t.width);
    };
    set(U.l1, a, e.phaseId === 'night' ? '#a0b4ff' : (e.phaseId === 'dawn' || e.phaseId === 'evening' ? '#ffb27a' : '#ffe9a0'));
    set(U.l2, b, e.temp < 8 ? '#8ac4ff' : (e.temp > 25 ? '#ff9a6a' : '#ffe9a0'));
    set(U.l3, c, e.visibility < 0.45 ? '#ffd060' : '#cfe0ff');
  }

  // ---------- inventory ----------

  openInventory() {
    if (this.invOpen || this.overlayOpen || this.craftOpen || !this.simMode) return;
    this.invOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.invView.open(this.invData);
    this.game.events.emit('tlt-sim-cmd', 'inv-refresh');
  }

  closeInventory(resume) {
    if (!this.invOpen) return;
    this.invOpen = false;
    this.invView.close();
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  }

  // ---------- crafting ----------

  openCrafting() {
    if (this.craftOpen || this.invOpen || this.overlayOpen || !this.simMode) return;
    this.craftOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.craftView.open(this.craftData);
    this.game.events.emit('tlt-sim-cmd', 'craft-refresh');
  }

  closeCrafting(resume) {
    if (!this.craftOpen) return;
    this.craftOpen = false;
    this.craftView.close();
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  }

  // ---------- simulation menu overlay (tabbed) ----------

  openOverlay() {
    if (this.overlayOpen || this.invOpen || this.craftOpen || !this.simMode) return;
    this.overlayOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.buildOverlay();
  }

  buildOverlay() {
    if (this.overlayGroup) { this.overlayGroup.destroy(true); this.overlayGroup = null; }

    const W = this.scale.width;
    const H = this.scale.height;
    const font = '"Courier New", monospace';
    const g = this.add.container(0, 0).setDepth(60);
    this.overlayGroup = g;

    g.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());

    // [label, command, arg, arg2]. Tabs marked (dev) are development test tools.
    const fxLabel = 'FX: ' + TLT.EnvConfig.FX.quality.toUpperCase();
    const tabs = ['GAME', 'ITEMS dev', 'WORLD dev', 'NODES dev', 'CRAFT dev', 'WILD dev'];
    const lists = [
      [
        ['SAVE NOW', 'save'], ['STARVE (test)', 'starve'], ['PARCH (test)', 'parch'],
        ['EXHAUST (test)', 'exhaust'], ['RESET NEEDS', 'reset'], ['EXIT SIM', 'exit']
      ],
      [
        ['+2 FOOD', 'dev-add', 'canned_food', 2], ['+2 WATER', 'dev-add', 'water_bottle', 2],
        ['+10 WATER', 'dev-add', 'water_bottle', 10], ['+ALL ITEMS', 'dev-all'],
        ['CLEAR PACK', 'dev-clear'], ['RESET WORLD ITEMS', 'dev-world']
      ],
      [
        ['CLEAR', 'env-weather', 'clear'], ['CLOUDY', 'env-weather', 'cloudy'], ['RAIN', 'env-weather', 'rain'],
        ['FOG', 'env-weather', 'fog'], ['STORM', 'env-weather', 'storm'], ['> DAWN 06:00', 'env-skip', 6],
        ['> NOON 12:00', 'env-skip', 12], ['> DUSK 18:30', 'env-skip', 18.5], ['> NIGHT 00:00', 'env-skip', 0],
        ['COLD -20C', 'env-temp', -20], ['HEAT +25C', 'env-temp', 25], ['TEMP NORMAL', 'env-temp', 0],
        ['SOAK GROUND', 'env-ground', 'soak'], ['DRY GROUND', 'env-ground', 'dry'], [fxLabel, 'env-fx']
      ],
      [
        ['DEPLETE ALL', 'dev-nodes', 'deplete'], ['REFILL ALL', 'dev-nodes', 'refill'],
        ['REGEN +3H', 'dev-nodes', 'regen', 180], ['REGEN +12H', 'dev-nodes', 'regen', 720],
        ['+2 EMPTY BOTTLE', 'dev-add', 'empty_bottle', 2], ['+5 EMPTY BOTTLE', 'dev-add', 'empty_bottle', 5],
        ['SKILL +40', 'dev-skill', 40], ['SKILL NORMAL', 'dev-skill', 0]
      ],
      [
        ['+CRAFT KIT', 'dev-craftkit'], ['+2 ROPE', 'dev-add', 'rope', 2],
        ['+STONE KNIFE', 'dev-add', 'stone_knife', 1], ['+BACKPACK', 'dev-add', 'small_backpack', 1],
        ['DAMAGE TOOLS', 'dev-wear', 'damage'], ['BREAK TOOLS', 'dev-wear', 'break'],
        ['RESTORE TOOLS', 'dev-wear', 'restore'], ['UNLOCK RECIPES', 'dev-recipes', 'unlock'],
        ['RESET RECIPES', 'dev-recipes', 'reset'], ['SKILL +40', 'dev-skill', 40], ['SKILL NORMAL', 'dev-skill', 0]
      ],
      [
        ['SPAWN DEER', 'wild-spawn', 'deer'], ['SPAWN RABBIT', 'wild-spawn', 'rabbit'],
        ['SPAWN WOLF', 'wild-spawn', 'wolf'], ['SPAWN BIRD', 'wild-spawn', 'bird'],
        ['HUNGRY ALL', 'wild-needs', 'hunger'], ['THIRSTY ALL', 'wild-needs', 'thirst'],
        ['TIRED ALL', 'wild-needs', 'tired'], ['CALM ALL', 'wild-calm'],
        ['BANG! (noise)', 'wild-noise'], ['SHOW STATES', 'wild-debug'],
        ['WILDLIFE INFO', 'wild-info'], ['CLEAR ANIMALS', 'wild-clear'],
        ['RESET WILDLIFE', 'wild-reset'], ['SKILL +40', 'dev-skill', 40], ['SKILL NORMAL', 'dev-skill', 0]
      ]
    ];
    const items = lists[this.overlayTab];

    const cols = 4;
    const gy = 6;
    const titleH = 24;
    const tabH = 28;
    const rows = Math.ceil(items.length / cols) + 1;     // + close row
    const bw = Math.min(520, W - 16);
    const bh = Math.max(26, Math.min(34, Math.floor((H - 12 - titleH - tabH - 12 - gy * (rows + 1)) / rows)));
    const boxH = titleH + tabH + 10 + rows * (bh + gy) + gy;
    const bx = (W - bw) / 2;
    const by = Math.max(4, (H - boxH) / 2);

    g.add(this.add.rectangle(W / 2, by + boxH / 2, bw, boxH, 0x2c3550).setStrokeStyle(3, 0x8fa3cc));
    g.add(this.add.text(W / 2, by + titleH / 2 + 2, 'SIMULATION MENU    (purple = dev tools)', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5));

    // Tabs
    const tgap = 4;
    const tw = (bw - 16 - tgap * (tabs.length - 1)) / tabs.length;
    tabs.forEach((label, i) => {
      const tb = this.simButton(g, bx + 8 + i * (tw + tgap) + tw / 2, by + titleH + 2 + tabH / 2, tw, tabH - 2, label, 11, () => {
        this.time.delayedCall(0, () => {
          if (!this.overlayOpen) return;
          this.overlayTab = i;
          this.buildOverlay();
        });
      });
      this.restyle(tb, i === this.overlayTab ? 0xb8902c : 0x56688f, null, false);
    });

    // Buttons
    const cwid = (bw - 8 * (cols + 1)) / cols;
    const top0 = by + titleH + tabH + 10 + gy;
    items.forEach((it, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = bx + 8 + col * (cwid + 8) + cwid / 2;
      const cy = top0 + row * (bh + gy) + bh / 2;
      const b = this.simButton(g, cx, cy, cwid, bh, it[0], 11, () => {
        this.time.delayedCall(0, () => {
          if (!this.overlayOpen) return;
          if (it[1] === 'exit') {
            this.closeOverlay(false);
            this.game.events.emit('tlt-sim-cmd', 'exit');
          } else {
            this.closeOverlay(true);
            this.game.events.emit('tlt-sim-cmd', it[1], it[2], it[3]);
          }
        });
      });
      if (it[1] === 'exit') this.restyle(b, 0x8f3a3a, null, false);
      else if (this.overlayTab > 0) this.restyle(b, 0x4a3a6b, null, false);
    });

    // Close button
    const closeRow = Math.ceil(items.length / cols);
    this.simButton(g, W / 2, top0 + closeRow * (bh + gy) + bh / 2, bw - 16, bh, 'CLOSE', 12, () => {
      this.time.delayedCall(0, () => this.closeOverlay(true));
    });
  }

  closeOverlay(resume) {
    if (!this.overlayOpen) return;
    this.overlayOpen = false;
    if (this.overlayGroup) {
      this.overlayGroup.destroy(true);
      this.overlayGroup = null;
    }
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  }

  // ---------- shared panels ----------

  // Top-right box: test-reward counters (test arena) or pack weight (simulation)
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

    if (this.simMode) {
      const s = this.lastSnap;
      if (!s) { this.resText.setText('PACK --'); return; }
      const f = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };
      const t = 'PACK ' + f(s.weight) + '/' + f(s.capacity) + ' kg';
      if (this.resText.text !== t) this.resText.setText(t);
      this.resText.setColor(s.capacity > 0 && s.weight >= s.capacity * 0.9 ? '#ff7a70' : '#ffe9a0');
      return;
    }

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

      const label = this.add.text(x + 10, ry + rowH / 2, (i + 1) + '. ' + r.text, {
        fontFamily: font,
        fontSize: '12px',
        fontStyle: current ? 'bold' : 'normal',
        color: current ? '#ffe9a0' : '#cfe0ff'
      }).setOrigin(0, 0.5);
      const maxW = pw - 10 - (r.cancel ? 40 : 8);
      if (label.width > maxW) label.setScale(maxW / label.width);
      group.add(label);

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

    const title = this.add.text(mx + mw / 2, my + titleH / 2 + 1, data.name.toUpperCase(), {
      fontFamily: font, fontSize: '15px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5);
    if (title.width > mw - 12) title.setScale((mw - 12) / title.width);
    group.add(title);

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
      if (caption.width > mw - 20) caption.setScale((mw - 20) / caption.width);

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

    // While the inventory or crafting screen is open, show messages along the bottom edge
    const y = (this.invOpen || this.craftOpen) ? H - 4 : top - 12;
    const t = this.add.text(W / 2, y, String(msg), {
      fontFamily: '"Courier New", monospace',
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#161b2b',
      padding: { x: 10, y: 6 },
      align: 'center',
      wordWrap: { width: Math.round(W * 0.7) }
    }).setOrigin(0.5, 1).setDepth(100);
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