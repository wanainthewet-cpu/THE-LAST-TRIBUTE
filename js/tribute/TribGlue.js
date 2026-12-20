window.TLT = window.TLT || {};

// Connects Tributes to GameScene and UIScene (loaded after StealthGlue.js).
(function () {
  const GS = TLT.GameScene.prototype;
  const origInit = GS.initInventory;
  const origRec = GS.invRecord;
  const origTick = GS.tickWorld;
  const origCmd = GS.onSimCmd;
  const origSel = GS.showSelection;

  // ----- GameScene -----

  GS.initInventory = function (rec) {
    origInit.call(this, rec);
    const failed = !!(rec && rec.__error);
    const trec = (rec && !failed && rec.world) ? rec.world.tributes : null;
    this.tribs = new TLT.Tributes(this);
    this._tMin = null;
    this.tribs.start(trec);
    if (!trec) {
      this.saveInv();
      this.time.delayedCall(22500, () =>
        this.toast('New: other Tributes roam the arena and survive on their own. Tap one to observe.', 6000));
    }
  };

  GS.invRecord = function () {
    const r = origRec.call(this);
    if (this.tribs && r.world) r.world.tributes = this.tribs.toRecord();
    return r;
  };

  // Tributes live on the same clock: nothing moves or changes while paused
  GS.tickWorld = function (ms, time, delta) {
    origTick.call(this, ms, time, delta);
    if (!this.tribs || !this.sim) return;
    const m = this.sim.clock.minutes;
    let dt = 0;
    if (this._tMin === null || this._tMin === undefined) this._tMin = m;
    else { dt = m - this._tMin; this._tMin = m; }
    this.tribs.update(ms, Math.max(0, dt), time, delta);
  };

  // a selection ring that follows a walking Tribute
  GS.showSelection = function (obj) {
    if (!obj.isTribute) return origSel.call(this, obj);
    this.clearSelection();
    const ring = this.add.graphics().setDepth(-998);
    ring.lineStyle(3, 0xffe9a0, 1);
    ring.strokeEllipse(0, 0, 46, 22);
    this.selection = ring;
    this.selectionFollow = obj;
    this.followSelection();
    this.tweens.add({ targets: ring, alpha: { from: 1, to: 0.35 }, duration: 450, yoyo: true, repeat: -1 });
  };

  GS.tribDebug = function (idx) {
    const m = this.tribs;
    if (!m || !m.list.length) return { n: 0, idx: 0, id: null, text: 'No Tributes in this arena.\nTap SPAWN NEW.' };
    const n = m.list.length;
    idx = ((idx % n) + n) % n;
    const t = m.list[idx];
    return { n: n, idx: idx, id: t.id, text: '(' + (idx + 1) + '/' + n + ')  ' + t.debugText() };
  };

  GS.tribDev = function (what, id) {
    const m = this.tribs;
    if (what === 'spawn') {
      const t = m.spawn({ near: true });
      this.toast(t ? 'Dev: ' + t.fullName + ' appeared nearby.' : 'Dev: no room or Tribute limit reached.');
      this.saveInv();
      return;
    }
    const t = m.list.find(function (x) { return x.id === id; }) || m.list[0];
    if (!t) { this.toast('Dev: no Tribute.'); return; }
    const S = t.st;
    const cl = function (v) { return Math.max(0, Math.min(100, v)); };
    switch (what) {
      case 'remove': m.remove(t); this.toast('Dev: Tribute removed.'); this.saveInv(); return;
      case 'hungry': S.hunger = 88; break;
      case 'thirsty': S.thirst = 88; break;
      case 'tired': S.fatigue = 85; S.energy = 20; break;
      case 'hurt': S.health = 30; break;
      case 'reset': {
        const init = TLT.Needs.initialState(t.mods);
        Object.keys(init).forEach(function (k) { S[k] = init[k]; });
        t.psy.fear = 0; t.psy.mf = 10;
        break;
      }
      case 'food': t.inv.add('canned_food', 2, Infinity); break;
      case 'water': t.inv.add('water_bottle', 2, Infinity); break;
      case 'empty': t.inv.items = t.inv.items.filter(function (i) { return t.equipment.isEquipped(i.iid); }); break;
      case 'fear': t.psy.fear = cl(t.psy.fear + 60); break;
      case 'bang': this.noise.emit('world', 'dev', t.gx, t.gy, 0.9, { threat: true }); break;
      case 'tome': {
        const f = this.wildlife.nearestFree(this.player.gx + 2, this.player.gy + 2);
        if (f) { t.gx = f.x; t.gy = f.y; t.goal = null; t.hidden = false; }
        break;
      }
    }
    t.thinkMs = TLT.TribConfig.THINK_MS + 1000;
    this.toast('Dev: ' + what + ' applied to ' + t.name + '.');
  };

  GS.onSimCmd = function (cmd, arg, arg2) {
    if (this.sim && this.tribs && cmd === 'trib-dev') { this.tribDev(arg, arg2); return; }
    return origCmd.call(this, cmd, arg, arg2);
  };

  // ----- UIScene -----

  const UI = TLT.UIScene.prototype;
  const uCreate = UI.create;
  const uBuild = UI.build;
  const uHit = UI.hitTest;
  const uBusy = UI.busy;

  UI.create = function () {
    this.tribDevOpen = false;
    this.tribDevGroup = null;
    this.tribRect = null;
    this.tribIdx = 0;
    this.tribId = null;
    this.tribTxt = null;
    this.tribTimer = null;
    uCreate.call(this);
    this.events.once('shutdown', () => { if (this.tribTimer) this.tribTimer.remove(false); });
  };

  UI.build = function () {
    if (this.tribDevOpen) this.closeTribDev();
    uBuild.call(this);
    this.tribRect = null;
    if (this.simMode && this.ui) this.buildTribDevButton();
  };

  UI.hitTest = function (x, y) {
    if (this.tribDevOpen) return 'menu';
    const r = uHit.call(this, x, y);
    if (r) return r;
    const b = this.tribRect;
    if (b && x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return 'ui';
    return null;
  };

  UI.busy = function () {
    return (uBusy ? uBusy.call(this) : (this.invOpen || this.craftOpen || this.overlayOpen)) || this.tribDevOpen;
  };

  // TRIB dev button: upper row, right of the SNEAK / RUN / NOISE widgets
  UI.buildTribDevButton = function () {
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);
    const y = top - 58;
    const b = this.simButton(this.ui, 292 + 34, y, 68, 30, 'TRIB dev', 11, () => this.openTribDev());
    this.restyle(b, 0x4a3a6b, null, false);
    this.tribRect = { x: 292, y: y - 15, w: 68, h: 30 };
  };

  // Inspector + tools. It does NOT pause the game, so you can watch the AI think.
  UI.openTribDev = function () {
    if (this.busy() || !this.simMode) return;
    this.tribDevOpen = true;
    const W = this.scale.width;
    const H = this.scale.height;
    const font = '"Courier New", monospace';
    const g = this.add.container(0, 0).setDepth(60);
    this.tribDevGroup = g;
    g.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.5).setInteractive());

    const bw = Math.min(W - 12, 590);
    const bh = Math.min(H - 8, 334);
    const bx = (W - bw) / 2;
    const by = 4;
    const rightW = 184;
    const leftW = bw - rightW - 24;
    g.add(this.add.rectangle(W / 2, by + bh / 2, bw, bh, 0x2c3550).setStrokeStyle(3, 0x8fa3cc));
    g.add(this.add.text(bx + 10, by + 8, 'TRIBUTE INSPECTOR  (dev, game keeps running)', { fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0' }));

    this.tribTxt = this.add.text(bx + 10, by + 28, '', {
      fontFamily: font, fontSize: '10px', color: '#cfe0ff', wordWrap: { width: leftW - 4 }, lineSpacing: 2
    });
    g.add(this.tribTxt);

    const tools = [
      ['SPAWN NEW', 'trib-dev', 'spawn'], ['REMOVE', 'trib-dev', 'remove'],
      ['HUNGRY', 'trib-dev', 'hungry'], ['THIRSTY', 'trib-dev', 'thirsty'],
      ['TIRED', 'trib-dev', 'tired'], ['HURT (hp 30)', 'trib-dev', 'hurt'],
      ['RESET NEEDS', 'trib-dev', 'reset'], ['FEAR +60', 'trib-dev', 'fear'],
      ['+FOOD PACK', 'trib-dev', 'food'], ['+WATER PACK', 'trib-dev', 'water'],
      ['EMPTY PACK', 'trib-dev', 'empty'], ['BANG HERE', 'trib-dev', 'bang'],
      ['TO ME', 'trib-dev', 'tome'], ['STORM', 'env-weather', 'storm'],
      ['CLEAR', 'env-weather', 'clear'], ['> NIGHT 00:00', 'env-skip', 0],
      ['> NOON 12:00', 'env-skip', 12], ['SPAWN WOLF', 'wild-spawn', 'wolf']
    ];
    const cw = (rightW - 6) / 2;
    const rx = bx + bw - rightW - 8;
    tools.forEach((it, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const b = this.simButton(g, rx + col * (cw + 4) + cw / 2, by + 36 + row * 25, cw, 22, it[0], 9, () => {
        if (it[1] === 'trib-dev') this.game.events.emit('tlt-sim-cmd', it[1], it[2], this.tribId);
        else this.game.events.emit('tlt-sim-cmd', it[1], it[2]);
        this.time.delayedCall(80, () => this.refreshTrib());
      });
      this.restyle(b, 0x4a3a6b, null, false);
    });

    const yb = by + bh - 18;
    this.simButton(g, bx + 50, yb, 86, 26, '< PREV', 11, () => { this.tribIdx -= 1; this.refreshTrib(); });
    this.simButton(g, bx + 144, yb, 86, 26, 'NEXT >', 11, () => { this.tribIdx += 1; this.refreshTrib(); });
    this.simButton(g, bx + bw - 54, yb, 92, 26, 'CLOSE', 12, () => this.time.delayedCall(0, () => this.closeTribDev()));

    this.tribTimer = this.time.addEvent({ delay: 500, loop: true, callback: () => this.refreshTrib() });
    this.refreshTrib();
  };

  UI.refreshTrib = function () {
    if (!this.tribDevOpen || !this.tribTxt || !this.tribTxt.active) return;
    const gs = this.scene.get('GameScene');
    if (!gs || !gs.tribDebug) return;
    const d = gs.tribDebug(this.tribIdx);
    this.tribId = d.id;
    this.tribIdx = d.idx;
    this.tribTxt.setText(d.text);
  };

  UI.closeTribDev = function () {
    if (!this.tribDevOpen) return;
    this.tribDevOpen = false;
    if (this.tribTimer) { this.tribTimer.remove(false); this.tribTimer = null; }
    if (this.tribDevGroup) { this.tribDevGroup.destroy(true); this.tribDevGroup = null; }
    this.tribTxt = null;
  };
})();