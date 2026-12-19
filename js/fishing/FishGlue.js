window.TLT = window.TLT || {};

// Connects fishing to GameScene and UIScene (loaded after both, and after HuntGlue.js).
(function () {
  const GS = TLT.GameScene.prototype;
  const origInit = GS.initInventory;
  const origRec = GS.invRecord;
  const origTick = GS.tickWorld;
  const origCmd = GS.onSimCmd;

  // ----- GameScene -----

  GS.initInventory = function (rec) {
    origInit.call(this, rec);
    const ok = !!(rec && !rec.__error && rec.world);
    this.fishing = TLT.FishSpots.load(ok ? rec.world.fish : null);
    this._fMin = null;
    this.fishTarget = null;
    this.fishLast = '';

    this.queue.ctx.openFishing = (o) => {
      this.fishTarget = o;
      this.game.events.emit('tlt-fish-open');
    };

    // every water source can be fished and describes its fishing when tapped
    this.objects.forEach((o) => {
      if (!o.def || o.def.resource !== 'water') return;
      ['cast_bait', 'cast_plain'].forEach((a) => { if (o.actions.indexOf(a) < 0) o.actions.push(a); });
      o.infoText = (c) => TLT.Gather.waterInfo(o, c) + '\n' + TLT.Fish.spotLine(o, c);
    });

    if (!rec) {
      this.saveInv();
    } else if (ok && !rec.world.fish) {
      // Saved before Phase 11: full fish pools, once
      this.saveInv();
      this.time.delayedCall(4600, () =>
        this.toast('New: fishing! Craft a rod (CRAFT), then tap the river or lake and choose Fish...', 5500));
    }
  };

  GS.invRecord = function () {
    const r = origRec.call(this);
    if (this.fishing && r.world) r.world.fish = this.fishing.toRecord();
    return r;
  };

  // Fish recover with game time: nothing happens while paused
  GS.tickWorld = function (ms, time, delta) {
    origTick.call(this, ms, time, delta);
    if (!this.fishing || !this.sim) return;
    const m = this.sim.clock.minutes;
    let dt = 0;
    if (this._fMin === null || this._fMin === undefined) this._fMin = m;
    else { dt = m - this._fMin; this._fMin = m; }
    if (dt > 0) this.fishing.regen(dt, this.sim.environment.cur.rain);
  };

  GS.emitFish = function () {
    const o = this.fishTarget;
    if (!o || o.removed || !this.fishing) { this.game.events.emit('tlt-fish-close'); return; }
    this.game.events.emit('tlt-fish-data', TLT.Fish.panelData(o, this.queue.ctx));
  };

  // Queues n casts in the existing action queue
  GS.castLine = function (mode, n) {
    const o = this.fishTarget;
    if (!o || o.removed) { this.toast('There is no water to fish in.'); return; }
    const a = mode === 'bait' ? 'cast_bait' : 'cast_plain';
    let ok = 0;
    let why = null;
    for (let i = 0; i < (n || 1); i++) {
      const r = this.queue.enqueue(o, a);
      if (r.ok) ok++; else { why = r.reason; break; }
    }
    if (!ok) { this.toast(why || 'You cannot fish right now.'); this.emitFish(); return; }
    this.game.events.emit('tlt-fish-close');
    const speed = this.menuResume !== null ? this.menuResume : this.sim.clock.speed;
    let msg = speed === 0 ? 'Queued ' + ok + ' cast' + (ok > 1 ? 's' : '') + '. Time is paused: tap 1x to start.'
      : 'Fishing...';
    if (why && ok < n) msg += ' (' + why + ')';
    this.toast(msg);
  };

  GS.fishDev = function (what, arg) {
    const f = this.fishing;
    if (what === 'deplete') { f.empty(); this.toast('Dev: all fish pools emptied.'); }
    else if (what === 'refill') { f.fill(); this.toast('Dev: all fish pools refilled.'); }
    else if (what === 'regen') { f.regen(arg, 0); this.toast('Dev: fish recovered for ' + (arg / 60) + ' game hours.'); }
    else if (what === 'samples') {
      this.giveItem('fish_trout_m', 2, { condition: 100 });
      this.giveItem('fish_bass_l', 1, { condition: 45 });
      this.giveItem('fish_small_fish_m', 2, { condition: 15 });
      this.giveItem('spoiled_fish', 1);
      this.toast('Dev: fish samples added (fresh, aging, going bad, spoiled).');
    } else if (what === 'gear') {
      this.giveItem('fishing_rod', 1);
      this.giveItem('fishing_bait', 10);
      this.giveItem('fishing_line', 2);
      this.giveItem('fishing_hook', 3);
      this.toast('Dev: fishing rod, 10 bait, line and hooks added.');
    }
    this.saveInv();
  };

  GS.onSimCmd = function (cmd, arg, arg2) {
    if (this.sim && this.fishing) {
      switch (cmd) {
        case 'fish-refresh': this.emitFish(); return;
        case 'fish-cast': this.castLine(arg, arg2); this.emitSnapshot(); return;
        case 'fish-dev': this.fishDev(arg, arg2); this.emitSnapshot(); return;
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
    this.fishOpen = false;
    this.fishData = null;
    this.fishView = new TLT.FishView(this);
    this.fishDevOpen = false;
    this.fishDevGroup = null;
    uCreate.call(this);

    const ev = this.game.events;
    const onData = (d) => { this.fishData = d; if (this.fishOpen) this.fishView.update(d); };
    const onOpen = () => this.time.delayedCall(0, () => this.openFishing());
    const onClose = () => this.time.delayedCall(0, () => this.closeFishing(true));
    ev.on('tlt-fish-data', onData);
    ev.on('tlt-fish-open', onOpen);
    ev.on('tlt-fish-close', onClose);
    this.events.once('shutdown', () => {
      ev.off('tlt-fish-data', onData);
      ev.off('tlt-fish-open', onOpen);
      ev.off('tlt-fish-close', onClose);
      this.fishView.destroy();
    });
  };

  UI.build = function () {
    if (this.fishOpen) this.closeFishing(true);
    if (this.fishDevOpen) this.closeFishDev(true);
    uBuild.call(this);
    if (this.simMode && this.ui && this.huntRect) this.buildFishButton();
  };

  UI.hitTest = function (x, y) {
    if (this.fishOpen || this.fishDevOpen) return 'menu';
    return uHit.call(this, x, y);
  };

  // FISH dev button, next to TRACK and HUNT dev (bottom left, above the HUD)
  UI.buildFishButton = function () {
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);
    const y = top - 22;
    const b = this.simButton(this.ui, 8 + 68 + 4 + 68 + 4 + 34, y, 68, 28, 'FISH dev', 11, () => this.openFishDev());
    this.restyle(b, 0x4a3a6b, null, false);
    this.huntRect.w = 214;
  };

  UI.busy = function () {
    return this.fishOpen || this.fishDevOpen || this.harvestOpen || this.huntDevOpen ||
      this.invOpen || this.craftOpen || this.overlayOpen;
  };

  UI.openFishing = function () {
    if (this.busy() || !this.simMode) return;
    this.fishOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.fishView.open(this.fishData);
    this.game.events.emit('tlt-sim-cmd', 'fish-refresh');
  };

  UI.closeFishing = function (resume) {
    if (!this.fishOpen) return;
    this.fishOpen = false;
    this.fishView.close();
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };

  UI.openFishDev = function () {
    if (this.busy() || !this.simMode) return;
    this.fishDevOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');

    const W = this.scale.width;
    const H = this.scale.height;
    const font = '"Courier New", monospace';
    const g = this.add.container(0, 0).setDepth(60);
    this.fishDevGroup = g;
    g.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());

    const items = [
      ['+FISH KIT', 'fish-dev', 'gear'], ['+IMPROV ROD', 'dev-add', 'improvised_rod', 1],
      ['+LINE x2', 'dev-add', 'fishing_line', 2], ['+HOOK x3', 'dev-add', 'fishing_hook', 3],
      ['+BAIT x10', 'dev-add', 'fishing_bait', 10], ['+FISH SAMPLES', 'fish-dev', 'samples'],
      ['+STONE KNIFE', 'dev-add', 'stone_knife', 1], ['+CRAFT KIT', 'dev-craftkit'],
      ['DEPLETE FISH', 'fish-dev', 'deplete'], ['REFILL FISH', 'fish-dev', 'refill'],
      ['RECOVER +3H', 'fish-dev', 'regen', 180], ['RECOVER +12H', 'fish-dev', 'regen', 720],
      ['AGE FISH +6H', 'hunt-dev', 'age', 360], ['AGE FISH +24H', 'hunt-dev', 'age', 1440],
      ['BREAK TOOLS', 'dev-wear', 'break'], ['RESTORE TOOLS', 'dev-wear', 'restore'],
      ['SKILL +40', 'dev-skill', 40], ['SKILL NORMAL', 'dev-skill', 0],
      ['CLEAR', 'env-weather', 'clear'], ['RAIN', 'env-weather', 'rain'],
      ['STORM', 'env-weather', 'storm'], ['> DAWN 06:00', 'env-skip', 6],
      ['> NOON 12:00', 'env-skip', 12], ['> NIGHT 00:00', 'env-skip', 0]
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
    g.add(this.add.text(W / 2, by + titleH / 2 + 2, 'FISHING DEV TOOLS  (test only)', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5));

    const top0 = by + titleH + 6 + gy;
    items.forEach((it, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const b = this.simButton(g, bx + 8 + col * (cw + 8) + cw / 2, top0 + row * (bh + gy) + bh / 2, cw, bh, it[0], 10, () => {
        this.time.delayedCall(0, () => {
          if (!this.fishDevOpen) return;
          this.closeFishDev(true);
          this.game.events.emit('tlt-sim-cmd', it[1], it[2], it[3]);
        });
      });
      this.restyle(b, 0x4a3a6b, null, false);
    });
    const closeRow = Math.ceil(items.length / cols);
    this.simButton(g, W / 2, top0 + closeRow * (bh + gy) + bh / 2, bw - 16, bh, 'CLOSE', 12, () => {
      this.time.delayedCall(0, () => this.closeFishDev(true));
    });
  };

  UI.closeFishDev = function (resume) {
    if (!this.fishDevOpen) return;
    this.fishDevOpen = false;
    if (this.fishDevGroup) { this.fishDevGroup.destroy(true); this.fishDevGroup = null; }
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };
})();