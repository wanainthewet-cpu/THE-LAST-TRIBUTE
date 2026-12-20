window.TLT = window.TLT || {};

// Connects stealth and sound to GameScene and UIScene (loaded after PsyGlue.js).
(function () {
  const GS = TLT.GameScene.prototype;
  const origInit = GS.initInventory;
  const origTick = GS.tickWorld;
  const origCmd = GS.onSimCmd;

  // ----- GameScene -----

  GS.initInventory = function (rec) {
    origInit.call(this, rec);
    const sim = this.sim;
    this.noise = new TLT.NoiseBus(this);
    this.stealth = {
      mode: sim.stealthMode || 'walk', lvl: 0, key: '', step: TLT.StealthConfig.STEP_MS, work: 0, job: -1, entry: null,
      rings: [], showRings: false, ringAt: 0, gDirty: false, uiAcc: 0, block: null,
      alertReal: 0, alertTxt: '', reportAt: -1e9, g: this.add.graphics().setDepth(-996)
    };
    TLT.Stealth.buildLos(this);
    TLT.Stealth.applyMode(this);

    // running costs energy on the same 5-minute hook as the body model
    const prev = sim.bodyHook;
    sim.bodyHook = (dt) => { if (prev) prev(dt); TLT.Stealth.tick(this, dt); };

    // detection messages (throttled, no exact positions)
    const ev = this.game.events;
    const onAlert = (d) => {
      const st = this.stealth;
      if (!st || !this.noise) return;
      st.alertReal = Date.now();
      st.alertTxt = d.known ? d.name.toUpperCase() : 'SOMETHING';
      st.key = '';
      if (this.noise.now - st.reportAt >= TLT.StealthConfig.REPORT_GAP) {
        st.reportAt = this.noise.now;
        this.toast(TLT.Stealth.describe(d), 3200);
      }
    };
    ev.on('tlt-stealth-alert', onAlert);
    this.events.once('shutdown', () => ev.off('tlt-stealth-alert', onAlert));
  };

  GS.tickWorld = function (ms, time, delta) {
    origTick.call(this, ms, time, delta);
    if (!this.stealth || !this.sim || !this.noise) return;
    if (ms > 0) TLT.Stealth.update(this, ms);
    TLT.Stealth.uiTick(this, delta);
  };

  GS.stealthDev = function (what, arg) {
    const st = this.stealth;
    const bus = this.noise;
    if (what === 'noise') {
      const e = TLT.Stealth.make(this, 'dev', arg);
      this.toast(e ? 'Dev: noise ' + e.i.toFixed(2) + ': radius ' + e.r.toFixed(1) + ' tiles, ' + e.eff.toFixed(1) +
        ' after weather and terrain (x' + e.mod.toFixed(2) + ').' : 'Dev: nothing emitted.', 4500);
    } else if (what === 'rings') {
      st.showRings = !st.showRings;
      this.toast('Dev: noise rings for every sound ' + (st.showRings ? 'ON' : 'OFF'));
    } else if (what === 'info') {
      const l = bus.last;
      this.toast('Noise: mode ' + st.mode + ', ' + bus.list.length + ' live event(s), ' + bus.emitted + ' emitted. ' +
        (l ? 'Last: ' + l.kind + ' i=' + l.i.toFixed(2) + ' radius ' + l.eff.toFixed(1) + ' tiles.' : 'No sound yet.'), 5000);
    } else if (what === 'clear') {
      bus.list.length = 0;
      this.toast('Dev: live noise events cleared.');
    } else if (what === 'bush') {
      this.queue.clear();
      this.player.stop();
      this.player.gx = 4.5;
      this.player.gy = 6.5;
      this.player.syncPosition();
      this.toast('Dev: moved next to a berry bush. Tap it and choose Hide.');
    }
  };

  GS.onSimCmd = function (cmd, arg, arg2) {
    if (this.sim && this.stealth && this.noise) {
      switch (cmd) {
        case 'stealth-mode': TLT.Stealth.toggle(this, arg); this.emitSnapshot(); return;
        case 'stealth-dev': this.stealthDev(arg, arg2); return;
      }
    }
    return origCmd.call(this, cmd, arg, arg2);
  };

  // ----- UIScene -----

  const UI = TLT.UIScene.prototype;
  const uCreate = UI.create;
  const uBuild = UI.build;
  const uHit = UI.hitTest;
  const uBusy = UI.busy;

  UI.create = function () {
    this.stealthData = null;
    this.stealthUI = null;
    this.stealthRect = null;
    this.stealthDevOpen = false;
    this.stealthDevGroup = null;
    uCreate.call(this);

    const ev = this.game.events;
    const onUi = (d) => this.updateStealth(d);
    ev.on('tlt-stealth-ui', onUi);
    this.events.once('shutdown', () => ev.off('tlt-stealth-ui', onUi));
  };

  UI.build = function () {
    if (this.stealthDevOpen) this.closeStealthDev(true);
    uBuild.call(this);
    this.stealthUI = null;
    this.stealthRect = null;
    if (this.simMode && this.ui) {
      this.buildStealthBox();
      if (this.huntRect) this.buildStealthDevButton();
    }
  };

  UI.hitTest = function (x, y) {
    if (this.stealthDevOpen) return 'menu';
    const r = uHit.call(this, x, y);
    if (r) return r;
    const b = this.stealthRect;
    if (b && x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return 'ui';
    return null;
  };

  UI.busy = function () {
    return (uBusy ? uBusy.call(this) : (this.invOpen || this.craftOpen || this.overlayOpen)) || this.stealthDevOpen;
  };

  // SNEAK / RUN buttons and the NOISE meter, bottom left above the HUD
  UI.buildStealthBox = function () {
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);
    const y = top - 58;
    const font = '"Courier New", monospace';
    const ev = this.game.events;
    const sb = this.simButton(this.ui, 8 + 40, y, 80, 30, 'SNEAK', 12, () => ev.emit('tlt-sim-cmd', 'stealth-mode', 'sneak'));
    const rb = this.simButton(this.ui, 8 + 80 + 4 + 28, y, 56, 30, 'RUN', 12, () => ev.emit('tlt-sim-cmd', 'stealth-mode', 'run'));
    const x0 = 8 + 80 + 4 + 56 + 8;
    const w = 84;
    const lab = this.add.text(x0, y - 17, 'NOISE', { fontFamily: font, fontSize: '9px', fontStyle: 'bold', color: '#8a93ad' });
    const g = this.add.graphics();
    const msg = this.add.text(x0, y + 8, '', { fontFamily: font, fontSize: '10px', fontStyle: 'bold', color: '#8a93ad' });
    this.ui.add([lab, g, msg]);
    this.stealthUI = { sb: sb, rb: rb, g: g, msg: msg, x0: x0, w: w, y: y };
    this.stealthRect = { x: 8, y: y - 22, w: x0 + w - 8, h: 46 };
    this.updateStealth(this.stealthData || { mode: 'walk', lvl: 0, alert: false, txt: '' });
  };

  UI.updateStealth = function (d) {
    this.stealthData = d;
    const U = this.stealthUI;
    if (!U || !U.g.active) return;
    this.restyle(U.sb, d.mode === 'sneak' ? 0xb8902c : 0x56688f, null, false);
    this.restyle(U.rb, d.mode === 'run' ? 0xb8902c : 0x56688f, null, false);
    const g = U.g;
    g.clear();
    g.fillStyle(0x14182a, 1);
    g.fillRect(U.x0, U.y - 5, U.w, 10);
    g.lineStyle(1, 0x4a5a85, 1);
    g.strokeRect(U.x0, U.y - 5, U.w, 10);
    const f = Math.round((U.w - 4) * Math.max(0, Math.min(1, d.lvl)));
    if (f > 0) {
      g.fillStyle(d.lvl < 0.3 ? 0x4a8a5a : (d.lvl < 0.6 ? 0xe0b040 : 0xd8504a), 1);
      g.fillRect(U.x0 + 2, U.y - 3, f, 6);
    }
    if (d.alert) { U.msg.setText(d.txt + ' HEARD YOU'); U.msg.setColor('#ff7a70'); }
    else {
      U.msg.setText(d.mode === 'sneak' ? 'sneaking' : (d.mode === 'run' ? 'running' : 'walking'));
      U.msg.setColor(d.mode === 'walk' ? '#8a93ad' : '#ffd060');
    }
  };

  // STEALTH dev button, after TRACK / HUNT / FISH / CLOTH / MED / PSY dev
  UI.buildStealthDevButton = function () {
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);
    const y = top - 22;
    const b = this.simButton(this.ui, 8 + 6 * 72 + 34, y, 68, 28, 'SND dev', 11, () => this.openStealthDev());
    this.restyle(b, 0x4a3a6b, null, false);
    this.huntRect.w = 500;
  };

  UI.openStealthDev = function () {
    if (this.busy() || !this.simMode) return;
    this.stealthDevOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');

    const W = this.scale.width;
    const H = this.scale.height;
    const font = '"Courier New", monospace';
    const g = this.add.container(0, 0).setDepth(60);
    this.stealthDevGroup = g;
    g.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());

    const items = [
      ['SPAWN DEER', 'wild-spawn', 'deer'], ['SPAWN RABBIT', 'wild-spawn', 'rabbit'],
      ['SPAWN WOLF', 'wild-spawn', 'wolf'], ['SPAWN BIRD', 'wild-spawn', 'bird'],
      ['NOISE SOFT .1', 'stealth-dev', 'noise', 0.1], ['NOISE MID .4', 'stealth-dev', 'noise', 0.4],
      ['NOISE LOUD .9', 'stealth-dev', 'noise', 0.9], ['BANG!', 'wild-noise'],
      ['SHOW RINGS', 'stealth-dev', 'rings'], ['NOISE INFO', 'stealth-dev', 'info'],
      ['CLEAR NOISE', 'stealth-dev', 'clear'], ['CALM ALL', 'wild-calm'],
      ['SHOW STATES', 'wild-debug'], ['WILDLIFE INFO', 'wild-info'],
      ['GO NEAR BUSH', 'stealth-dev', 'bush'], ['+SPEAR', 'dev-add', 'wooden_spear', 1],
      ['CLEAR', 'env-weather', 'clear'], ['RAIN', 'env-weather', 'rain'],
      ['STORM', 'env-weather', 'storm'], ['FOG', 'env-weather', 'fog'],
      ['> NIGHT 00:00', 'env-skip', 0], ['> NOON 12:00', 'env-skip', 12],
      ['SKILL +40', 'dev-skill', 40], ['SKILL NORMAL', 'dev-skill', 0]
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
    g.add(this.add.text(W / 2, by + titleH / 2 + 2, 'SOUND & STEALTH DEV TOOLS  (test only)', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5));

    const top0 = by + titleH + 6 + gy;
    items.forEach((it, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const b = this.simButton(g, bx + 8 + col * (cw + 8) + cw / 2, top0 + row * (bh + gy) + bh / 2, cw, bh, it[0], 10, () => {
        this.time.delayedCall(0, () => {
          if (!this.stealthDevOpen) return;
          this.closeStealthDev(true);
          this.game.events.emit('tlt-sim-cmd', it[1], it[2], it[3]);
        });
      });
      this.restyle(b, 0x4a3a6b, null, false);
    });
    const closeRow = Math.ceil(items.length / cols);
    this.simButton(g, W / 2, top0 + closeRow * (bh + gy) + bh / 2, bw - 16, bh, 'CLOSE', 12, () => {
      this.time.delayedCall(0, () => this.closeStealthDev(true));
    });
  };

  UI.closeStealthDev = function (resume) {
    if (!this.stealthDevOpen) return;
    this.stealthDevOpen = false;
    if (this.stealthDevGroup) { this.stealthDevGroup.destroy(true); this.stealthDevGroup = null; }
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };
})();