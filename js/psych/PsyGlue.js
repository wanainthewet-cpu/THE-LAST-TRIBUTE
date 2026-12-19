window.TLT = window.TLT || {};

// Connects the mind system to GameScene and UIScene (loaded after MedGlue.js).
(function () {
  const GS = TLT.GameScene.prototype;
  const origInit = GS.initInventory;
  const origTick = GS.tickWorld;
  const origMed = GS.emitMed;
  const origCmd = GS.onSimCmd;

  // ----- GameScene -----

  GS.initInventory = function (rec) {
    origInit.call(this, rec);
    const sim = this.sim;
    const P = sim.psy;

    // the mind updates on the same 5-minute hook as the body and injuries
    const prev = sim.bodyHook;
    sim.bodyHook = (dt) => { if (prev) prev(dt); TLT.Psy.tick(this, dt, false); };

    // calm, safe work eases the mind
    const ev = this.game.events;
    const job = (id) => TLT.Psy.onJob(this, id);
    ev.on('tlt-job-done', job);
    this.events.once('shutdown', () => ev.off('tlt-job-done', job));

    this._psyAcc = 0;
    TLT.Psy.scanInjuries(this);
    TLT.Psy.refreshEff(this);
    if (P.isNew) {
      P.isNew = false;
      this.saveSim();
      this.time.delayedCall(16500, () =>
        this.toast('New: mind and morale! Fear, panic and loneliness now matter. Tap the MIND box.', 6000));
    }
    this.emitPsy();
  };

  // light threat scan, only while time runs
  GS.tickWorld = function (ms, time, delta) {
    origTick.call(this, ms, time, delta);
    if (!this.sim || !this.sim.psy || !(ms > 0)) return;
    this._psyAcc = (this._psyAcc || 0) + ms;
    if (this._psyAcc >= TLT.PsyConfig.NOTICE.scanMs) {
      this._psyAcc = 0;
      TLT.Psy.scan(this);
    }
  };

  // every injury change passes through emitMed, so new injuries are noticed here
  GS.emitMed = function () {
    origMed.call(this);
    if (this.sim && this.sim.psy && this.inventory) TLT.Psy.scanInjuries(this);
  };

  GS.emitPsy = function () {
    if (!this.sim || !this.sim.psy || !this.player) return;
    this.game.events.emit('tlt-psy-data', TLT.Psy.panelData(this));
  };

  GS.psyDev = function (what, val) {
    const sim = this.sim;
    const P = sim.psy;
    const cl = (v) => Math.max(0, Math.min(100, v));
    const p = String(what).split(':');
    if (p[0] === 'add') { P[p[1]] = cl(P[p[1]] + val); this.toast('Dev: ' + p[1] + ' +' + val); }
    else if (p[0] === 'set') { P[p[1]] = cl(val); this.toast('Dev: ' + p[1] + ' set to ' + val); }
    else if (p[0] === 'need') { sim.setNeed(p[1], val); this.toast('Dev: ' + p[1] + ' set to ' + val); }
    else if (p[0] === 'panic') { TLT.Psy.event(this, 'dev_panic', 1, 'Dev: panic event!'); }
    else if (p[0] === 'awake') { P.awakeH = val; this.toast('Dev: awake for ' + val + ' h'); }
    else if (p[0] === 'social') { TLT.Psy.social(this, 'dev'); }
    else if (p[0] === 'calm') { P.reset(); this.toast('Dev: psychology reset.'); }
    else if (p[0] === 'rest') {
      TLT.Psy.devRecover(this, val, p[1]);
      this.toast('Dev: ' + (val / 60) + ' game hours of ' + p[1] + ' applied to the mind.');
    } else if (p[0] === 'goto') {
      const spots = { camp: [5.5, 6.2], forest: [2.5, 4.5] };
      const a = spots[p[1]];
      if (a) {
        this.queue.clear();
        this.player.stop();
        this.player.gx = a[0];
        this.player.gy = a[1];
        this.player.syncPosition();
        this.toast('Dev: moved to the ' + p[1] + '.');
      }
    }
    TLT.Psy.refreshEff(this);
    this.emitPsy();
    this.saveSim();
  };

  GS.onSimCmd = function (cmd, arg, arg2) {
    if (this.sim && this.sim.psy && this.inventory) {
      switch (cmd) {
        case 'psy-refresh': this.emitPsy(); return;
        case 'psy-dev': this.psyDev(arg, arg2); this.emitSnapshot(); return;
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
    this.psyOpen = false;
    this.psyData = null;
    this.psyView = new TLT.PsyView(this);
    this.psyDevOpen = false;
    this.psyDevGroup = null;
    this.mindRect = null;
    this.mindUI = null;
    uCreate.call(this);

    const ev = this.game.events;
    const onData = (d) => { this.psyData = d; if (this.psyOpen) this.psyView.update(d); };
    ev.on('tlt-psy-data', onData);
    this.events.once('shutdown', () => {
      ev.off('tlt-psy-data', onData);
      this.psyView.destroy();
    });
  };

  UI.build = function () {
    if (this.psyOpen) this.closePsy(true);
    if (this.psyDevOpen) this.closePsyDev(true);
    uBuild.call(this);
    this.mindRect = null;
    this.mindUI = null;
    if (this.simMode && this.ui) {
      this.buildMindBox();
      if (this.huntRect) this.buildPsyDevButton();
    }
  };

  UI.hitTest = function (x, y) {
    if (this.psyOpen || this.psyDevOpen) return 'menu';
    const r = uHit.call(this, x, y);
    if (r) return r;
    const b = this.mindRect;
    if (b && x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return 'ui';
    return null;
  };

  UI.busy = function () {
    return (uBusy ? uBusy.call(this) : (this.invOpen || this.craftOpen || this.overlayOpen)) || this.psyOpen || this.psyDevOpen;
  };

  UI.applySnapshot = function (s) {
    uApply.call(this, s);
    this.updateMindBox(s.psy);
  };

  // MIND box under the HEALTH box (tap to open the mind screen)
  UI.buildMindBox = function () {
    const W = this.scale.width;
    const font = '"Courier New", monospace';
    const w = Math.min(200, Math.max(170, Math.round(W * 0.26)));
    const h = 34;
    const x = W - 8 - w;
    const y = 176;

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
      this.openPsy();
    });

    this.ui.add([bg, l1, l2]);
    this.mindUI = { l1: l1, l2: l2, key: '', max: w - 14 };
    this.mindRect = { x: x, y: y, w: w, h: h };
  };

  UI.updateMindBox = function (p) {
    const U = this.mindUI;
    if (!U || !p || !U.l1.active) return;
    const a = 'MIND ' + p.head.toUpperCase();
    const b = 'F' + Math.round(p.fear) + ' A' + Math.round(p.anxiety) + ' P' + Math.round(p.panic) + ' MF' + Math.round(p.mf);
    const key = a + '|' + b;
    if (key === U.key) return;
    U.key = key;
    const colors = ['#9fe0a0', '#ffd060', '#ffb27a', '#ff7a70', '#ff5a50'];
    const set = (t, str, color) => {
      t.setScale(1);
      t.setText(str);
      t.setColor(color);
      if (t.width > U.max) t.setScale(U.max / t.width);
    };
    set(U.l1, a, colors[Math.min(4, p.hl)]);
    set(U.l2, b, p.hl >= 2 ? '#ffd0a0' : '#8a93ad');
  };

  UI.openPsy = function () {
    if (this.busy() || !this.simMode) return;
    this.psyOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.psyView.open(this.psyData);
    this.game.events.emit('tlt-sim-cmd', 'psy-refresh');
  };

  UI.closePsy = function (resume) {
    if (!this.psyOpen) return;
    this.psyOpen = false;
    this.psyView.close();
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };

  // PSY dev button, after TRACK / HUNT dev / FISH dev / CLOTH dev / MED dev
  UI.buildPsyDevButton = function () {
    const H = this.scale.height;
    const top = H - TLT.Layout.panelHeight(H);
    const y = top - 22;
    const b = this.simButton(this.ui, 8 + 5 * 72 + 34, y, 68, 28, 'PSY dev', 11, () => this.openPsyDev());
    this.restyle(b, 0x4a3a6b, null, false);
    this.huntRect.w = 434;
  };

  UI.openPsyDev = function () {
    if (this.busy() || !this.simMode) return;
    this.psyDevOpen = true;
    this.game.events.emit('tlt-sim-cmd', 'menu-open');

    const W = this.scale.width;
    const H = this.scale.height;
    const font = '"Courier New", monospace';
    const g = this.add.container(0, 0).setDepth(60);
    this.psyDevGroup = g;
    g.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());

    const items = [
      ['FEAR +40', 'psy-dev', 'add:fear', 40], ['ANXIETY +40', 'psy-dev', 'add:anxiety', 40],
      ['PANIC EVENT', 'psy-dev', 'panic'], ['LONELY 80', 'psy-dev', 'set:loneliness', 80],
      ['SADNESS 60', 'psy-dev', 'set:sadness', 60], ['MENTAL FAT 85', 'psy-dev', 'set:mf', 85],
      ['AWAKE 24H', 'psy-dev', 'awake', 24], ['STRESS 80', 'psy-dev', 'need:stress', 80],
      ['MOOD 25', 'psy-dev', 'need:mood', 25], ['SOCIAL CONTACT', 'psy-dev', 'social'],
      ['CALM ALL', 'psy-dev', 'calm'], ['GO TO CAMP', 'psy-dev', 'goto:camp'],
      ['GO TO FOREST', 'psy-dev', 'goto:forest'], ['SPAWN WOLF', 'wild-spawn', 'wolf'],
      ['REST +6H', 'psy-dev', 'rest:resting', 360], ['SLEEP +6H', 'psy-dev', 'rest:sleeping', 360],
      ['AWAKE +6H', 'psy-dev', 'rest:idle', 360], ['MINOR CUT', 'med-dev', 'injure', 'cut:l_arm:1'],
      ['SEVERE INJURY', 'med-dev', 'injure', 'deep_cut:l_leg:3'], ['TAKE HIT', 'cloth-dev', 'hit'],
      ['STARVE (test)', 'starve'], ['PARCH (test)', 'parch'],
      ['STORM', 'env-weather', 'storm'], ['CLEAR', 'env-weather', 'clear'],
      ['> NIGHT 00:00', 'env-skip', 0], ['> NOON 12:00', 'env-skip', 12], ['> DAWN 06:00', 'env-skip', 6],
      ['SKILL +40', 'dev-skill', 40]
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
    g.add(this.add.text(W / 2, by + titleH / 2 + 2, 'MIND DEV TOOLS  (test only)', {
      fontFamily: font, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0'
    }).setOrigin(0.5));

    const top0 = by + titleH + 6 + gy;
    items.forEach((it, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const b = this.simButton(g, bx + 8 + col * (cw + 8) + cw / 2, top0 + row * (bh + gy) + bh / 2, cw, bh, it[0], 10, () => {
        this.time.delayedCall(0, () => {
          if (!this.psyDevOpen) return;
          this.closePsyDev(true);
          this.game.events.emit('tlt-sim-cmd', it[1], it[2], it[3]);
        });
      });
      this.restyle(b, 0x4a3a6b, null, false);
    });
    const closeRow = Math.ceil(items.length / cols);
    this.simButton(g, W / 2, top0 + closeRow * (bh + gy) + bh / 2, bw - 16, bh, 'CLOSE', 12, () => {
      this.time.delayedCall(0, () => this.closePsyDev(true));
    });
  };

  UI.closePsyDev = function (resume) {
    if (!this.psyDevOpen) return;
    this.psyDevOpen = false;
    if (this.psyDevGroup) { this.psyDevGroup.destroy(true); this.psyDevGroup = null; }
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };
})();
