window.TLT = window.TLT || {};

// Connects injuries and treatment to GameScene and UIScene (loaded after ClothGlue.js).
(function () {
  const GS = TLT.GameScene.prototype;
  const origInit = GS.initInventory;
  const origAfter = GS.afterInvChange;
  const origCmd = GS.onSimCmd;

  const CACHE = [['bandage', 3], ['antiseptic', 2], ['splint', 1], ['herbal_poultice', 2]];
  const ANCHORS = [[4.5, 7.5], [5.5, 8.5], [6.5, 4.5], [7.5, 5.5], [4.5, 4.5]];

  // ----- GameScene -----

  GS.initInventory = function (rec) {
    origInit.call(this, rec);
    const sim = this.sim;
    const m = sim.med;

    // the medical update runs on the same 5-minute hook as the body model
    const prev = sim.bodyHook;
    sim.bodyHook = (dt) => { if (prev) prev(dt); TLT.Med.tick(this, dt); };

    // work can hurt
    const ev = this.game.events;
    const job = (id) => TLT.Med.onJob(this, id);
    ev.on('tlt-job-done', job);
    this.events.once('shutdown', () => ev.off('tlt-job-done', job));

    this.player.moveMul = m.legFactor;

    if (m.isNew) {
      m.isNew = false;
      let i = 0;
      CACHE.forEach((c) => {
        const a = ANCHORS[i++ % ANCHORS.length];
        const spot = this.world.findDropSpot(c[0], {}, a[0], a[1]);
        if (spot) this.world.commitDrop(spot, c[0], c[1], {});
      });
      this.afterInvChange();
      this.saveSim();
      this.saveInv();
      this.time.delayedCall(11500, () =>
        this.toast('New: injuries and first aid! Supplies lie near the center. Tap the HEALTH box.', 6000));
    }
    this.emitMed();
  };

  GS.afterInvChange = function () {
    origAfter.call(this);
    if (this.sim && this.sim.med && this.inventory) this.emitMed();
  };

  GS.emitMed = function () {
    if (!this.sim || !this.sim.med || !this.inventory || !this.queue) return;
    this.game.events.emit('tlt-med-data', TLT.Med.panelData(this));
  };

  // Validates, then queues the treatment in the existing action queue
  GS.treatInjury = function (id, tid) {
    const why = TLT.Med.treatCheck(this, id, tid);
    if (why) { this.toast(why); this.emitMed(); return; }
    if (this.queue.jobs.some((j) => !j.obj && j.actionId === 'treat_' + tid && j.data && j.data.id === id)) {
      this.toast('That treatment is already queued.');
      return;
    }
    const r = this.queue.enqueue(null, 'treat_' + tid, { id: id });
    if (!r.ok) { this.toast(r.reason); this.emitMed(); return; }
    this.emitMed();
    const speed = this.menuResume !== null ? this.menuResume : this.sim.clock.speed;
    this.toast('Queued: ' + TLT.MedConfig.TREAT[tid].name + '. Queue more or CLOSE to start.' +
      (speed === 0 ? ' Time is paused: tap 1x.' : ''));
  };

  GS.medDev = function (what, arg) {
    const m = this.sim.med;
    if (what === 'injure') {
      const p = String(arg).split(':');
      const inj = TLT.Med.add(this, p[0], p[1], parseInt(p[2], 10) || 1);
      this.toast(inj ? 'Dev: ' + TLT.Med.newText(inj, true) : 'Dev: could not add (injury limit reached).');
    } else if (what === 'healall') {
      m.inj = [];
      m.bloodLoss = 0;
      this.toast('Dev: all injuries healed.');
    } else if (what === 'supplies') {
      this.giveItem('bandage', 5);
      this.giveItem('antiseptic', 3);
      this.giveItem('splint', 2);
      this.giveItem('herbal_poultice', 3);
      this.giveItem('first_aid_kit', 1);
      this.toast('Dev: first aid supplies added (limited by weight).');
    } else if (what === 'herbs') {
      this.giveItem('medicinal_herb', 6);
      this.giveItem('wild_plant', 8);
      this.giveItem('stick', 4);
      this.giveItem('water_bottle', 1);
      this.toast('Dev: herbs, plants, sticks and water added for crafting.');
    } else if (what === 'infect') {
      m.inj.forEach((i) => { if (TLT.MedConfig.INJ[i.type].open) i.inf = Math.max(i.inf, 40); });
      this.toast('Dev: open wounds infected to 40%.');
    } else if (what === 'blood') {
      m.bloodLoss = 55;
      this.toast('Dev: blood loss set to 55%.');
    } else if (what === 'clearblood') {
      m.bloodLoss = 0;
      this.toast('Dev: blood loss cleared.');
    } else if (what === 'recover') {
      TLT.Med.devRecover(this, arg);
      this.toast('Dev: ' + (arg / 60) + ' game hours of recovery applied.');
    }
    m.recompute();
    this.player.moveMul = m.legFactor;
    this.afterInvChange();
    this.saveSim();
  };

  GS.onSimCmd = function (cmd, arg, arg2) {
    if (this.sim && this.sim.med && this.inventory) {
      switch (cmd) {
        case 'med-refresh': this.emitMed(); return;
        case 'med-treat': this.treatInjury(arg, arg2); this.emitSnapshot(); return;
        case 'med-dev': this.medDev(arg, arg2); this.emitSnapshot(); return;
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
    this.medOpen = false;
    this.medData = null;
    this.medView = new TLT.MedView(this);
    this.medDevOpen = false;
    this.medDevGroup = null;
    this.medRect = null;
    this.medUI = null;
    uCreate.call(this);

    const ev = this.game.events;
    const onData = (d) => { this.medData = d; if (this.medOpen) this.medView.update(d); };
    ev.on('tlt-med-data', onData);
    this.events.once('shutdown', () => {
      ev.off('tlt-med-data', onData);
      this.medView.destroy();
    });
  };

  UI.build = function () {
    if (this.medOpen) this.closeMed(true);
    if (this.medDevOpen) this.closeMedDev(true);
    uBuild.call(this);
    this.medRect = null;
    this.medUI = null;
    if (this.simMode && this.ui) {
      this.buildMedBox();
      if (this.huntRect) this.buildMedDevButton();
    }
  };

  UI.hitTest = function (x, y) {
    if (this.medOpen || this.medDevOpen) return 'menu';
    const r = uHit.call(this, x, y);
    if (r) return r;
    const b = this.medRect;
    if (b && x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return 'ui';
    return null;
  };

  UI.busy = function () {
    return (uBusy ? uBusy.call(this) : (this.invOpen || this.craftOpen || this.overlayOpen)) || this.medOpen || this.medDevOpen;
  };

  UI.applySnapshot = function (s) {
    uApply.call(this, s);
    this.updateMedBox(s.med, s.health);
  };

  // HEALTH box under the BODY box (tap to open the injury screen)
  UI.buildMedBox = function () {
    const W = this.scale.width;
    const font = '"Courier New", monospace';
    const w = Math.min(200, Math.max(170, Math.round(W * 0.26)));
    const h = 34;
    const x = W - 8 - w;
    const y = 138;

    const bg = this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x1d2236, 0.92).setStrokeStyle(2, 0x8fa3cc).setInteractive();
    const l1 = this.add.text(x + 8, y + 10, '', { fontFamily: font, fontSize: '11px', fontStyle: 'bold', color: '#9fe0a0' }).setOrigin(0, 0.5);
    const l2 = this.add.text(x + 8, y + 25, '', { fontFamily: font, fontSize: '10px', fontStyle: 'bold', color: '#8a93ad' }).setOrigin(0, 0.5);

    let pressed = false;
    bg.on('pointerdown', () => { pressed = true; bg.setFillStyle(0x2a3150, 0.95); });
    bg.on('pointerout', () => { pressed = false; bg.setFillStyle(0x1d2236, 0.92); });
    bg.on('pointerup', () => {
      bg.setFillStyle(0x1d2236, 0.92);
      if (!pressed) return;
      pressed = false;
      this.openMed();
    });

    this.ui.add([bg, l1, l2]);
    this.medUI = { l1: l1, l2: l2, key: '', max: w - 14 };
    this.medRect = { x: x, y: y, w: w, h: h };
  };

  UI.updateMedBox = function (m, health) {
    const U = this.medUI;
    if (!U || !m || !U.l1.active) return;
    const a = 'HEALTH ' + Math.round(health) + '  PAIN ' + m.painLabel.toUpperCase();
    let b;
    let bc = '#8a93ad';
    if (!m.count && m.bloodLoss < 1) { b = 'no injuries (tap)'; }
    else {
      b = m.count + ' INJURY' + (m.count === 1 ? '' : 'S') + (m.bleeding ? ' BLEED' : '') + (m.infection >= 5 ? ' INFECT' : '');
      bc = m.bleeding ? '#ff7a70' : (m.infection >= 5 ? '#ffb27a' : '#ffd060');
    }
    const key = a + '|' + b + '|' + bc;
    if (key === U.key) return;
    U.key = key;
    const set = (t, str, color) => {
      t.setScale(1);
      t.setText(str);
      t.setColor(color);
      if (t.width > U.max) t.setScale(U.max / t.width);
    };
    set(U.l1, a, (m.bleeding || health < 30) ? '#ff7a70' : (m.count ? '#ffd060' : '#9fe0a0'));
    set(U.l2, b, bc);
  };

  UI.openMed = function () {
    if (this.busy() || !this.simMode) return;
    this.medOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.medView.open(this.medData);
    this.game.events.emit('tlt-sim-cmd', 'med-refresh');
  };

  UI.closeMed = function (resume) {
    if (!this.medOpen) return;
    this.medOpen = false;
    this.medView.close();
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };

  // MED dev button, next to TRACK / HUNT dev / FISH dev / CLOTH dev
  UI.buildMedDevButton = function () {
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);
    const y = top - 22;
    const b = this.simButton(this.ui, 8 + 4 * 72 + 34, y, 68, 28, 'MED dev', 11, () => this.openMedDev());
    this.restyle(b, 0x4a3a6b, null, false);
    this.huntRect.w = 362;
  };

  UI.openMedDev = function () {
    if (this.busy() || !this.simMode) return;
    this.medDevOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');

    const W = this.scale.width;
    const H = this.scale.height;
    const font = '"Courier New", monospace';
    const g = this.add.container(0, 0).setDepth(60);
    this.medDevGroup = g;
    g.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());

    const items = [
      ['CUT L ARM', 'med-dev', 'injure', 'cut:l_arm:1'], ['DEEP CUT TORSO', 'med-dev', 'injure', 'deep_cut:torso:2'],
      ['SEVERE DEEP CUT', 'med-dev', 'injure', 'deep_cut:l_leg:3'], ['BRUISE HEAD', 'med-dev', 'injure', 'bruise:head:1'],
      ['SPRAIN R LEG', 'med-dev', 'injure', 'sprain:r_leg:2'], ['FRACTURE L LEG', 'med-dev', 'injure', 'fracture:l_leg:2'],
      ['FRACTURE R ARM', 'med-dev', 'injure', 'fracture:r_arm:2'], ['BURN R ARM', 'med-dev', 'injure', 'burn:r_arm:2'],
      ['BITE L LEG', 'med-dev', 'injure', 'bite:l_leg:2'], ['TAKE HIT', 'cloth-dev', 'hit'],
      ['+FIRST AID', 'med-dev', 'supplies'], ['+HERBS & MATS', 'med-dev', 'herbs'],
      ['+CRAFT KIT', 'dev-craftkit'], ['+CLOTHES KIT', 'cloth-dev', 'kit'],
      ['INFECT WOUNDS', 'med-dev', 'infect'], ['BLOOD LOSS 55', 'med-dev', 'blood'],
      ['CLEAR BLOOD', 'med-dev', 'clearblood'], ['HEAL ALL', 'med-dev', 'healall'],
      ['RECOVER +6H', 'med-dev', 'recover', 360], ['RECOVER +24H', 'med-dev', 'recover', 1440],
      ['RECOVER +72H', 'med-dev', 'recover', 4320], ['STARVE (test)', 'starve'],
      ['RAIN', 'env-weather', 'rain'], ['STORM', 'env-weather', 'storm'],
      ['> NIGHT 00:00', 'env-skip', 0], ['SKILL +40', 'dev-skill', 40], ['SKILL NORMAL', 'dev-skill', 0],
      ['TEMP NORMAL', 'env-temp', 0]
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
    g.add(this.add.text(W / 2, by + titleH / 2 + 2, 'MEDICAL DEV TOOLS  (test only)', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5));

    const top0 = by + titleH + 6 + gy;
    items.forEach((it, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const b = this.simButton(g, bx + 8 + col * (cw + 8) + cw / 2, top0 + row * (bh + gy) + bh / 2, cw, bh, it[0], 10, () => {
        this.time.delayedCall(0, () => {
          if (!this.medDevOpen) return;
          this.closeMedDev(true);
          this.game.events.emit('tlt-sim-cmd', it[1], it[2], it[3]);
        });
      });
      this.restyle(b, 0x4a3a6b, null, false);
    });
    const closeRow = Math.ceil(items.length / cols);
    this.simButton(g, W / 2, top0 + closeRow * (bh + gy) + bh / 2, bw - 16, bh, 'CLOSE', 12, () => {
      this.time.delayedCall(0, () => this.closeMedDev(true));
    });
  };

  UI.closeMedDev = function (resume) {
    if (!this.medDevOpen) return;
    this.medDevOpen = false;
    if (this.medDevGroup) { this.medDevGroup.destroy(true); this.medDevGroup = null; }
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };
})();