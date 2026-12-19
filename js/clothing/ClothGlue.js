window.TLT = window.TLT || {};

// Connects clothing and the body to GameScene and UIScene (loaded after FishGlue.js).
(function () {
  const GS = TLT.GameScene.prototype;
  const origInit = GS.initInventory;
  const origRec = GS.invRecord;
  const origAfter = GS.afterInvChange;
  const origCmd = GS.onSimCmd;
  const origSlot = GS.slotName;

  const ALL = ['basic_cap', 'warm_hat', 'basic_shirt', 'thick_shirt', 'jacket', 'raincoat',
    'basic_pants', 'thick_pants', 'basic_shoes', 'boots', 'gloves'];
  const CACHE = ALL.concat(['sewing_needle', 'thread', 'thread', 'thread', 'fabric_scraps', 'fabric_scraps', 'fabric_scraps', 'fabric_scraps']);
  const ANCHORS = [[6.5, 6.5], [7.5, 6.5], [6.5, 7.5], [4.5, 6.5], [5.5, 5.5]];

  // ----- GameScene -----

  GS.initInventory = function (rec) {
    origInit.call(this, rec);
    const failed = !!(rec && rec.__error);
    const brand = !rec;
    const migrate = !!rec && !failed && !rec.cloth;

    // the body reads the pack every few game minutes
    this.sim.bodyHook = (dt) => TLT.Cloth.tick(this, dt);

    // work wears clothing
    const ev = this.game.events;
    const wear = (id) => TLT.Cloth.workWear(this, id);
    ev.on('tlt-job-done', wear);
    this.events.once('shutdown', () => ev.off('tlt-job-done', wear));

    if (brand) {
      ['basic_shirt', 'basic_pants', 'basic_shoes'].forEach((id) => {
        this.inventory.add(id, 1, Infinity);
        const it = this.inventory.findByDef(id);
        if (it) this.equipment.equip(it.iid);
      });
    }
    if (brand || migrate) {
      let i = 0;
      CACHE.forEach((id) => {
        const a = ANCHORS[i++ % ANCHORS.length];
        const spot = this.world.findDropSpot(id, {}, a[0], a[1]);
        if (spot) this.world.commitDrop(spot, id, 1, {});
      });
      this.afterInvChange();
      this.saveInv();
      this.time.delayedCall(5200, () =>
        this.toast('New: clothing and body temperature! A clothing cache lies near the center. Tap the BODY box.', 6000));
    }
    TLT.Cloth.refreshVisual(this);
    this.emitCloth();
  };

  GS.invRecord = function () {
    const r = origRec.call(this);
    r.cloth = { v: TLT.ClothConfig.VERSION };
    return r;
  };

  GS.afterInvChange = function () {
    origAfter.call(this);
    if (this.equipment && this.sim) {
      TLT.Cloth.refreshVisual(this);
      this.emitCloth();
    }
  };

  GS.slotName = function (id) {
    const s = TLT.ClothConfig.SLOTS.find((x) => x.id === id);
    return s ? s.name : origSlot.call(this, id);
  };

  GS.emitCloth = function () {
    if (!this.sim || !this.inventory || !this.equipment) return;
    this.game.events.emit('tlt-cloth-data', TLT.Cloth.panelData(this));
  };

  GS.repairClothing = function (iid) {
    const why = TLT.Cloth.repairCheck(this, iid);
    if (why) { this.toast(why); this.emitCloth(); return; }
    const r = this.queue.enqueue(null, 'repair_cloth', { iid: iid });
    if (!r.ok) { this.toast(r.reason); this.emitCloth(); return; }
    this.game.events.emit('tlt-cloth-close');
    const speed = this.menuResume !== null ? this.menuResume : this.sim.clock.speed;
    this.toast(speed === 0 ? 'Queued mending. Time is paused: tap 1x to start.' : 'Mending...');
  };

  GS.clothDev = function (what, arg) {
    const inv = this.inventory;
    if (what === 'kit') {
      let n = 0;
      ALL.concat(['sewing_needle']).forEach((id) => { n += this.giveItem(id, 1).added; });
      this.giveItem('thread', 4);
      this.giveItem('fabric_scraps', 6);
      this.toast('Dev: clothing and mending kit added (limited by weight): ' + n + ' pieces.');
      return;
    }
    if (what === 'repairkit') {
      this.giveItem('sewing_needle', 1);
      this.giveItem('thread', 4);
      this.giveItem('fabric_scraps', 6);
      this.toast('Dev: needle, thread and fabric added.');
      return;
    }
    if (what === 'hit') { this.toast(TLT.Cloth.takeHit(this, 15), 5000); return; }
    if (what === 'bodytemp') {
      this.sim.body.setTemp(arg);
      this.toast('Dev: body temperature set to ' + arg + 'C (it drifts back toward its target).');
      return;
    }
    const list = TLT.Cloth.worn(this);
    list.forEach((e) => {
      if (what === 'wet') TLT.Cloth.setWet(e.inst, 1);
      else if (what === 'dry') TLT.Cloth.setWet(e.inst, 0);
      else if (what === 'damage') e.inst.durability = Math.max(1, Math.round(TLT.Dur.max(e.def) * 0.25));
      else if (what === 'break') e.inst.durability = 0;
      else if (what === 'restore') e.inst.durability = null;
    });
    this.afterInvChange();
    this.toast('Dev: ' + what + ' applied to ' + list.length + ' worn piece(s).');
  };

  GS.onSimCmd = function (cmd, arg, arg2) {
    if (this.sim && this.inventory && this.equipment) {
      switch (cmd) {
        case 'cloth-refresh': this.emitCloth(); return;
        case 'cloth-equip': this.equipItem(arg); this.emitCloth(); return;
        case 'cloth-unequip': this.unequipItem(arg); this.emitCloth(); return;
        case 'cloth-repair': this.repairClothing(arg); this.emitSnapshot(); return;
        case 'cloth-dev': this.clothDev(arg, arg2); this.emitSnapshot(); return;
      }
    }
    return origCmd.call(this, cmd, arg, arg2);
  };

  // ----- UIScene -----

  const UI = TLT.UIScene.prototype;
  const uCreate = UI.create;
  const uBuild = UI.build;
  const uHit = UI.hitTest;
  const uApply = UI.applySnapshot;
  const uBusy = UI.busy;

  UI.create = function () {
    this.clothOpen = false;
    this.clothData = null;
    this.clothView = new TLT.ClothView(this);
    this.clothDevOpen = false;
    this.clothDevGroup = null;
    this.bodyRect = null;
    this.bodyUI = null;
    uCreate.call(this);

    const ev = this.game.events;
    const onData = (d) => { this.clothData = d; if (this.clothOpen) this.clothView.update(d); };
    const onClose = () => this.time.delayedCall(0, () => this.closeCloth(true));
    ev.on('tlt-cloth-data', onData);
    ev.on('tlt-cloth-close', onClose);
    this.events.once('shutdown', () => {
      ev.off('tlt-cloth-data', onData);
      ev.off('tlt-cloth-close', onClose);
      this.clothView.destroy();
    });
  };

  UI.build = function () {
    if (this.clothOpen) this.closeCloth(true);
    if (this.clothDevOpen) this.closeClothDev(true);
    uBuild.call(this);
    this.bodyRect = null;
    this.bodyUI = null;
    if (this.simMode && this.ui) {
      this.buildBodyBox();
      if (this.huntRect) this.buildClothButton();
    }
  };

  UI.hitTest = function (x, y) {
    if (this.clothOpen || this.clothDevOpen) return 'menu';
    const r = uHit.call(this, x, y);
    if (r) return r;
    const b = this.bodyRect;
    if (b && x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return 'ui';
    return null;
  };

  UI.busy = function () {
    return (uBusy ? uBusy.call(this) : (this.invOpen || this.craftOpen || this.overlayOpen)) || this.clothOpen || this.clothDevOpen;
  };

  UI.applySnapshot = function (s) {
    uApply.call(this, s);
    this.updateBodyBox(s.body);
  };

  // Body box under the environment box (tap to open the clothing screen)
  UI.buildBodyBox = function () {
    const W = this.scale.width;
    const font = '"Courier New", monospace';
    const w = Math.min(200, Math.max(170, Math.round(W * 0.26)));
    const h = 34;
    const x = W - 8 - w;
    const y = 100;

    const bg = this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x1d2236, 0.92).setStrokeStyle(2, 0x8fa3cc).setInteractive();
    const l1 = this.add.text(x + 8, y + 10, '', { fontFamily: font, fontSize: '11px', fontStyle: 'bold', color: '#9fe0a0' }).setOrigin(0, 0.5);
    const l2 = this.add.text(x + 8, y + 25, 'tap: clothing', { fontFamily: font, fontSize: '10px', color: '#8a93ad' }).setOrigin(0, 0.5);

    let pressed = false;
    bg.on('pointerdown', () => { pressed = true; bg.setFillStyle(0x2a3150, 0.95); });
    bg.on('pointerout', () => { pressed = false; bg.setFillStyle(0x1d2236, 0.92); });
    bg.on('pointerup', () => {
      bg.setFillStyle(0x1d2236, 0.92);
      if (!pressed) return;
      pressed = false;
      this.openCloth();
    });

    this.ui.add([bg, l1, l2]);
    this.bodyUI = { l1: l1, l2: l2, key: '', max: w - 14 };
    this.bodyRect = { x: x, y: y, w: w, h: h };
  };

  UI.updateBodyBox = function (b) {
    const U = this.bodyUI;
    if (!U || !b || !U.l1.active) return;
    const a = 'BODY ' + b.temp.toFixed(1) + 'C ' + b.label.toUpperCase();
    const key = a;
    if (key === U.key) return;
    U.key = key;
    U.l1.setScale(1);
    U.l1.setText(a);
    U.l1.setColor(b.kind === 'cold' ? (b.level >= 3 ? '#7ab0ff' : '#9ac8ff')
      : (b.kind === 'heat' ? (b.level >= 3 ? '#ff7a5a' : '#ffb27a') : '#9fe0a0'));
    if (U.l1.width > U.max) U.l1.setScale(U.max / U.l1.width);
  };

  UI.openCloth = function () {
    if (this.busy() || !this.simMode) return;
    this.clothOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.clothView.open(this.clothData);
    this.game.events.emit('tlt-sim-cmd', 'cloth-refresh');
  };

  UI.closeCloth = function (resume) {
    if (!this.clothOpen) return;
    this.clothOpen = false;
    this.clothView.close();
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };

  // CLOTH dev button, next to TRACK / HUNT dev / FISH dev
  UI.buildClothButton = function () {
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);
    const y = top - 22;
    const b = this.simButton(this.ui, 8 + 3 * 72 + 34, y, 68, 28, 'CLOTH dev', 10, () => this.openClothDev());
    this.restyle(b, 0x4a3a6b, null, false);
    this.huntRect.w = 290;
  };

  UI.openClothDev = function () {
    if (this.busy() || !this.simMode) return;
    this.clothDevOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');

    const W = this.scale.width;
    const H = this.scale.height;
    const font = '"Courier New", monospace';
    const g = this.add.container(0, 0).setDepth(60);
    this.clothDevGroup = g;
    g.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());

    const items = [
      ['+CLOTHES KIT', 'cloth-dev', 'kit'], ['+MEND KIT', 'cloth-dev', 'repairkit'],
      ['+STONE KNIFE', 'dev-add', 'stone_knife', 1], ['+CRAFT KIT', 'dev-craftkit'],
      ['WET ALL', 'cloth-dev', 'wet'], ['DRY ALL', 'cloth-dev', 'dry'],
      ['DAMAGE WORN', 'cloth-dev', 'damage'], ['BREAK WORN', 'cloth-dev', 'break'],
      ['RESTORE WORN', 'cloth-dev', 'restore'], ['TAKE HIT', 'cloth-dev', 'hit'],
      ['BODY 33.5C', 'cloth-dev', 'bodytemp', 33.5], ['BODY 35.2C', 'cloth-dev', 'bodytemp', 35.2],
      ['BODY 38.6C', 'cloth-dev', 'bodytemp', 38.6], ['BODY 39.9C', 'cloth-dev', 'bodytemp', 39.9],
      ['BODY 37C', 'cloth-dev', 'bodytemp', 37], ['COLD -20C', 'env-temp', -20],
      ['HEAT +25C', 'env-temp', 25], ['TEMP NORMAL', 'env-temp', 0],
      ['CLEAR', 'env-weather', 'clear'], ['RAIN', 'env-weather', 'rain'],
      ['STORM', 'env-weather', 'storm'], ['> NOON 12:00', 'env-skip', 12],
      ['> NIGHT 00:00', 'env-skip', 0], ['SKILL +40', 'dev-skill', 40], ['SKILL NORMAL', 'dev-skill', 0]
    ];
    const cols = 4;
    const gy = 6;
    const titleH = 24;
    const rows = Math.ceil(items.length / cols) + 1;
    const bw = Math.min(520, W - 16);
    const bh = Math.max(22, Math.min(30, Math.floor((H - 12 - titleH - 10 - gy * (rows + 1)) / rows)));
    const boxH = titleH + 6 + rows * (bh + gy) + gy;
    const bx = (W - bw) / 2;
    const by = Math.max(2, (H - boxH) / 2);
    const cw = (bw - 8 * (cols + 1)) / cols;

    g.add(this.add.rectangle(W / 2, by + boxH / 2, bw, boxH, 0x2c3550).setStrokeStyle(3, 0x8fa3cc));
    g.add(this.add.text(W / 2, by + titleH / 2 + 2, 'CLOTHING DEV TOOLS  (test only)', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5));

    const top0 = by + titleH + 6 + gy;
    items.forEach((it, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const b = this.simButton(g, bx + 8 + col * (cw + 8) + cw / 2, top0 + row * (bh + gy) + bh / 2, cw, bh, it[0], 10, () => {
        this.time.delayedCall(0, () => {
          if (!this.clothDevOpen) return;
          this.closeClothDev(true);
          this.game.events.emit('tlt-sim-cmd', it[1], it[2], it[3]);
        });
      });
      this.restyle(b, 0x4a3a6b, null, false);
    });
    const closeRow = Math.ceil(items.length / cols);
    this.simButton(g, W / 2, top0 + closeRow * (bh + gy) + bh / 2, bw - 16, bh, 'CLOSE', 12, () => {
      this.time.delayedCall(0, () => this.closeClothDev(true));
    });
  };

  UI.closeClothDev = function (resume) {
    if (!this.clothDevOpen) return;
    this.clothDevOpen = false;
    if (this.clothDevGroup) { this.clothDevGroup.destroy(true); this.clothDevGroup = null; }
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };
})();