window.TLT = window.TLT || {};

// Connects hunting to GameScene and UIScene (loaded after both). It wraps a few of their
// methods and adds new ones; the original behaviour is kept for everything else.
(function () {
  const GS = TLT.GameScene.prototype;
  const origInit = GS.initInventory;
  const origRec = GS.invRecord;
  const origTick = GS.tickWorld;
  const origCmd = GS.onSimCmd;
  const origTap = GS.onTap;

  // ----- GameScene -----

  GS.initInventory = function (rec) {
    origInit.call(this, rec);
    const ok = !!(rec && !rec.__error && rec.world);
    this.hunting = new TLT.Hunting(this);
    this.hunting.load(ok ? rec.world.hunt : null);
    this._hMin = null;
    this.harvestTarget = null;

    const ctx = this.queue.ctx;
    ctx.hunting = this.hunting;
    ctx.openHarvest = (c) => {
      this.harvestTarget = c;
      this.game.events.emit('tlt-harvest-open');
    };

    if (ok && !rec.world.hunt) {
      // Saved before Phase 10: nothing to convert, hunting simply starts now
      this.saveInv();
      this.time.delayedCall(3800, () =>
        this.toast('New: hunting! Equip a weapon, sneak up on an animal, then tap it. TRACK reads signs.', 5500));
    }
  };

  GS.invRecord = function () {
    const r = origRec.call(this);
    if (this.hunting && r.world) r.world.hunt = this.hunting.toRecord();
    return r;
  };

  GS.tickWorld = function (ms, time, delta) {
    origTick.call(this, ms, time, delta);
    if (!this.hunting || !this.sim) return;
    const m = this.sim.clock.minutes;
    let dt = 0;
    if (this._hMin === null || this._hMin === undefined) this._hMin = m;
    else { dt = m - this._hMin; this._hMin = m; }
    this.hunting.update(ms, Math.max(0, dt), delta);
  };

  // Tapping near a revealed sign tells you about it (the character still walks there)
  GS.onTap = function (pointer) {
    origTap.call(this, pointer);
    if (!this.hunting || !this.sim) return;
    const ui = this.scene.get('UIScene');
    if (ui && ui.ready && ui.hitTest(pointer.x, pointer.y)) return;
    const cam = this.cameras.main;
    if (pointer.y >= cam.height) return;
    const wp = cam.getWorldPoint(pointer.x, pointer.y);
    const g = TLT.Iso.toGrid(wp.x, wp.y);
    const t = this.hunting.inspectClueAt(g.x, g.y);
    if (t) this.toast(t, 4200);
  };

  GS.queuedHarvests = function (c, pid) {
    return this.queue.jobs.filter((j) => j.obj === c && j.actionId === 'harvest_' + pid).length;
  };

  GS.emitHarvest = function () {
    const c = this.harvestTarget;
    if (!c || c.removed || !this.hunting) { this.game.events.emit('tlt-harvest-close'); return; }
    this.game.events.emit('tlt-harvest-data',
      TLT.Hunt.harvestData(c, this.queue.ctx, (pid) => this.queuedHarvests(c, pid)));
  };

  GS.harvestPart = function (pid) {
    const c = this.harvestTarget;
    if (!c || c.removed) { this.toast('The remains are gone.'); return; }
    const r = this.queue.enqueue(c, 'harvest_' + pid);
    if (!r.ok) { this.toast(r.reason); this.emitHarvest(); return; }
    this.game.events.emit('tlt-harvest-close');
    const speed = this.menuResume !== null ? this.menuResume : this.sim.clock.speed;
    this.toast(speed === 0 ? 'Queued. Time is paused: tap 1x to start.' : 'Working on the remains...');
  };

  GS.harvestAll = function () {
    const c = this.harvestTarget;
    if (!c || c.removed) { this.toast('The remains are gone.'); return; }
    let n = 0;
    let why = null;
    c.parts.forEach((p) => {
      if (c.done[p.id]) return;
      const r = this.queue.enqueue(c, 'harvest_' + p.id);
      if (r.ok) n++; else if (!why) why = r.reason;
    });
    if (!n) { this.toast(why || 'Nothing left to harvest.'); this.emitHarvest(); return; }
    this.game.events.emit('tlt-harvest-close');
    const speed = this.menuResume !== null ? this.menuResume : this.sim.clock.speed;
    this.toast(speed === 0 ? 'Queued ' + n + ' jobs. Time is paused: tap 1x to start.' : 'Working on the remains...');
  };

  // ----- development tools -----

  GS.huntDev = function (what, arg) {
    const h = this.hunting;
    const p = this.player;
    const C = TLT.HuntConfig;

    if (what === 'hurt') {
      let n = 0;
      this.wildlife.list.forEach((a) => {
        if (!a.hurt || a.dying) return;
        a.hp = Math.max(1, a.maxHp * 0.45);
        a.bleedRate = C.BLEED.rate;
        a.bleedMin = 120;
        a.alert(p.gx, p.gy);
        n++;
      });
      this.toast('Dev: ' + n + ' animal(s) wounded and bleeding. Wait, then use TRACK.');
    } else if (what === 'kill') {
      let best = null;
      let bd = Infinity;
      this.wildlife.list.forEach((a) => {
        if (a.dying || !a.die) return;
        const d = Math.hypot(a.gx - p.gx, a.gy - p.gy);
        if (d < bd) { bd = d; best = a; }
      });
      if (!best) { this.toast('Dev: no animal to remove.'); return; }
      best.deathNote = 'dev';
      best.die();
      h.processDeaths();
      this.toast('Dev: the nearest animal died. Tap its remains.');
    } else if (what === 'carcass') {
      const spot = this.wildlife.nearestFree(p.gx + 1.8, p.gy + 1.8) || this.wildlife.nearestFree(p.gx - 1.8, p.gy - 1.8);
      if (!spot) { this.toast('Dev: no free spot nearby.'); return; }
      h.spawnCarcass(arg, spot.x, spot.y, 100);
      this.saveInv();
      this.toast('Dev: ' + arg + ' remains placed nearby.');
    } else if (what === 'age') {
      h.step(arg);
      this.afterInvChange();
      this.toast('Dev: aged meat and tracks by ' + (arg / 60) + ' game hours.');
    } else if (what === 'reveal') {
      h.clues.forEach((c) => { c.rev = true; });
      h.dirty = true;
      h.drawClues();
      this.toast('Dev: all ' + h.clues.length + ' track(s) revealed.');
    } else if (what === 'clearclues') {
      h.clues = [];
      h.dirty = true;
      h.drawClues();
      this.toast('Dev: tracks cleared.');
    } else if (what === 'meat') {
      this.giveItem('raw_venison', 2, { condition: 100 });
      this.giveItem('raw_rabbit_meat', 2, { condition: 40 });
      this.giveItem('spoiled_meat', 1);
      this.toast('Dev: meat samples added (fresh, aging and spoiled).');
    }
  };

  GS.onSimCmd = function (cmd, arg, arg2) {
    if (this.sim && this.hunting) {
      switch (cmd) {
        case 'hunt-search': {
          const r = this.queue.enqueue(null, 'search_tracks');
          if (!r.ok) this.toast(r.reason);
          else if (this.sim.clock.speed === 0 && this.menuResume === null) this.toast('Time is paused. Tap 1x to start.');
          return;
        }
        case 'harvest-refresh': this.emitHarvest(); return;
        case 'harvest-do': this.harvestPart(arg); this.emitSnapshot(); return;
        case 'harvest-all': this.harvestAll(); this.emitSnapshot(); return;
        case 'hunt-dev': this.huntDev(arg, arg2); this.emitSnapshot(); return;
      }
    }
    return origCmd.call(this, cmd, arg, arg2);
  };

  // ----- UIScene -----

  const UI = TLT.UIScene.prototype;
  const uCreate = UI.create;
  const uBuild = UI.build;
  const uHit = UI.hitTest;

  UI.create = function () {
    this.harvestOpen = false;
    this.harvestData = null;
    this.harvestView = new TLT.HarvestView(this);
    this.huntDevOpen = false;
    this.huntDevGroup = null;
    this.huntRect = null;
    uCreate.call(this);

    const ev = this.game.events;
    const onData = (d) => { this.harvestData = d; if (this.harvestOpen) this.harvestView.update(d); };
    const onOpen = () => this.time.delayedCall(0, () => this.openHarvest());
    const onClose = () => this.time.delayedCall(0, () => this.closeHarvest(true));
    ev.on('tlt-harvest-data', onData);
    ev.on('tlt-harvest-open', onOpen);
    ev.on('tlt-harvest-close', onClose);
    this.events.once('shutdown', () => {
      ev.off('tlt-harvest-data', onData);
      ev.off('tlt-harvest-open', onOpen);
      ev.off('tlt-harvest-close', onClose);
      this.harvestView.destroy();
    });
  };

  UI.build = function () {
    if (this.harvestOpen) this.closeHarvest(true);
    if (this.huntDevOpen) this.closeHuntDev(true);
    uBuild.call(this);
    this.huntRect = null;
    if (this.simMode && this.ui) this.buildHuntButtons();
  };

  UI.hitTest = function (x, y) {
    if (this.harvestOpen || this.huntDevOpen) return 'menu';
    const r = uHit.call(this, x, y);
    if (r) return r;
    const h = this.huntRect;
    if (h && x >= h.x - 2 && x <= h.x + h.w + 2 && y >= h.y - 2 && y <= h.y + h.h + 2) return 'ui';
    return null;
  };

  // TRACK and HUNT dev buttons, bottom left above the panel
  UI.buildHuntButtons = function () {
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);
    const y = top - 22;
    this.simButton(this.ui, 8 + 34, y, 68, 28, 'TRACK', 12, () => this.game.events.emit('tlt-sim-cmd', 'hunt-search'));
    const d = this.simButton(this.ui, 8 + 68 + 4 + 34, y, 68, 28, 'HUNT dev', 11, () => this.openHuntDev());
    this.restyle(d, 0x4a3a6b, null, false);
    this.huntRect = { x: 8, y: y - 14, w: 140, h: 28 };
  };

  UI.openHarvest = function () {
    if (this.harvestOpen || this.invOpen || this.craftOpen || this.overlayOpen || this.huntDevOpen || !this.simMode) return;
    this.harvestOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.harvestView.open(this.harvestData);
    this.game.events.emit('tlt-sim-cmd', 'harvest-refresh');
  };

  UI.closeHarvest = function (resume) {
    if (!this.harvestOpen) return;
    this.harvestOpen = false;
    this.harvestView.close();
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };

  UI.openHuntDev = function () {
    if (this.huntDevOpen || this.harvestOpen || this.invOpen || this.craftOpen || this.overlayOpen || !this.simMode) return;
    this.huntDevOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');

    const W = this.scale.width;
    const H = this.scale.height;
    const font = '"Courier New", monospace';
    const g = this.add.container(0, 0).setDepth(60);
    this.huntDevGroup = g;
    g.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());

    const items = [
      ['+SPEAR', 'dev-add', 'wooden_spear', 1], ['+KITCHEN KNIFE', 'dev-add', 'kitchen_knife', 1],
      ['+STONE AXE', 'dev-add', 'stone_axe', 1], ['+STONE KNIFE', 'dev-add', 'stone_knife', 1],
      ['SPAWN DEER', 'wild-spawn', 'deer'], ['SPAWN RABBIT', 'wild-spawn', 'rabbit'],
      ['SPAWN WOLF', 'wild-spawn', 'wolf'], ['SPAWN BIRD', 'wild-spawn', 'bird'],
      ['HURT ALL', 'hunt-dev', 'hurt'], ['KILL NEAREST', 'hunt-dev', 'kill'],
      ['BREAK TOOLS', 'dev-wear', 'break'], ['RESTORE TOOLS', 'dev-wear', 'restore'],
      ['DEER REMAINS', 'hunt-dev', 'carcass', 'deer'], ['RABBIT REMAINS', 'hunt-dev', 'carcass', 'rabbit'],
      ['WOLF REMAINS', 'hunt-dev', 'carcass', 'wolf'], ['BIRD REMAINS', 'hunt-dev', 'carcass', 'bird'],
      ['+MEAT SAMPLES', 'hunt-dev', 'meat'], ['AGE MEAT +6H', 'hunt-dev', 'age', 360],
      ['AGE MEAT +24H', 'hunt-dev', 'age', 1440], ['REVEAL TRACKS', 'hunt-dev', 'reveal'],
      ['CLEAR TRACKS', 'hunt-dev', 'clearclues'], ['SKILL +40', 'dev-skill', 40], ['SKILL NORMAL', 'dev-skill', 0],
      ['RAIN', 'env-weather', 'rain']
    ];
    const cols = 4;
    const gy = 6;
    const titleH = 24;
    const rows = Math.ceil(items.length / cols) + 1;
    const bw = Math.min(520, W - 16);
    const bh = Math.max(24, Math.min(32, Math.floor((H - 12 - titleH - 10 - gy * (rows + 1)) / rows)));
    const boxH = titleH + 6 + rows * (bh + gy) + gy;
    const bx = (W - bw) / 2;
    const by = Math.max(2, (H - boxH) / 2);
    const cw = (bw - 8 * (cols + 1)) / cols;

    g.add(this.add.rectangle(W / 2, by + boxH / 2, bw, boxH, 0x2c3550).setStrokeStyle(3, 0x8fa3cc));
    g.add(this.add.text(W / 2, by + titleH / 2 + 2, 'HUNTING DEV TOOLS  (test only)', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5));

    const top0 = by + titleH + 6 + gy;
    items.forEach((it, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const b = this.simButton(g, bx + 8 + col * (cw + 8) + cw / 2, top0 + row * (bh + gy) + bh / 2, cw, bh, it[0], 10, () => {
        this.time.delayedCall(0, () => {
          if (!this.huntDevOpen) return;
          this.closeHuntDev(true);
          this.game.events.emit('tlt-sim-cmd', it[1], it[2], it[3]);
        });
      });
      this.restyle(b, 0x4a3a6b, null, false);
    });
    const closeRow = Math.ceil(items.length / cols);
    this.simButton(g, W / 2, top0 + closeRow * (bh + gy) + bh / 2, bw - 16, bh, 'CLOSE', 12, () => {
      this.time.delayedCall(0, () => this.closeHuntDev(true));
    });
  };

  UI.closeHuntDev = function (resume) {
    if (!this.huntDevOpen) return;
    this.huntDevOpen = false;
    if (this.huntDevGroup) { this.huntDevGroup.destroy(true); this.huntDevGroup = null; }
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };
})();