window.TLT = window.TLT || {};

// The redesigned simulation interface. Loaded last. It wraps GameScene and UIScene methods:
// the TEST ARENA (no Tribute) keeps the original screen untouched.
(function () {
  const T = TLT.Theme;
  const GS = TLT.GameScene.prototype;
  const UI = TLT.UIScene.prototype;
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  // no permanent bottom panel while simulating: the world fills the screen
  const oph = TLT.Layout.panelHeight;
  TLT.Layout.panelHeight = function (h) { return TLT.Layout.simMode ? 0 : oph.call(TLT.Layout, h); };

  const SKILL_INFO = {
    hunting: 'Hit chance, damage and harvest speed and yield with animals.',
    fishing: 'Bite chance and how many hooked fish you land.',
    foraging: 'Faster, more reliable gathering of berries, fruit and plants.',
    tracking: 'Find and read animal signs, and notice threats from farther away.',
    stealth: 'Quieter movement, harder to notice. Used by Tributes too.',
    firstaid: 'Treatments work faster and stronger.',
    crafting: 'Faster crafting, sturdier tools, fewer slips.',
    cooking: 'Not used yet (cooking comes in a later phase).',
    tailoring: 'Mending clothes and making rope, thread and bandages.',
    repair: 'Mending clothes.',
    herbalism: 'Finding herbs and making poultices and antiseptic.',
    negotiation: 'Not used yet (dealing with people comes later).'
  };

  // =============================== GameScene ===============================

  const gInit = GS.initInventory;
  const gTap = GS.onTap;
  const gTick = GS.tickWorld;
  const gCmd = GS.onSimCmd;

  GS.initInventory = function (rec) {
    gInit.call(this, rec);
    this._tripPrev = null;
    if (this.stealth && this.sim.stealthMode === 'run') TLT.Stealth.setMode(this, 'walk', true);
    this.time.delayedCall(1200, () => this.toast('Tap yourself for menus. Tap the ground to move.', 4500));
  };

  // a temporary Run / Sneak trip ends when you stop
  GS.tickWorld = function (ms, time, delta) {
    gTick.call(this, ms, time, delta);
    if (this._tripPrev && this.player && !this.player.moving && !this.player.target) {
      const m = this._tripPrev;
      this._tripPrev = null;
      if (this.stealth && this.stealth.mode !== m) TLT.Stealth.setMode(this, m, true);
    }
  };

  GS.hitPlayer = function (wx, wy) {
    const s = this.player.sprite;
    if (!s) return false;
    const b = s.getBounds();
    const pad = 8;
    return wx >= b.x - pad && wx <= b.right + pad && wy >= b.y - pad && wy <= b.bottom + pad;
  };

  GS.markGround = function (tx, ty) {
    this.clearSelection();
    const c = TLT.CONFIG;
    const p = TLT.Iso.toScreen(tx + 0.5, ty + 0.5);
    const hw = c.TILE_W / 2;
    const hh = c.TILE_H / 2;
    const g = this.add.graphics({ x: p.x, y: p.y }).setDepth(-998);
    g.lineStyle(3, 0xffe9a0, 1);
    g.strokePoints([{ x: 0, y: -hh }, { x: hw, y: 0 }, { x: 0, y: hh }, { x: -hw, y: 0 }], true);
    this.selection = g;
    this.tweens.add({ targets: g, alpha: { from: 1, to: 0.35 }, duration: 450, yoyo: true, repeat: -1 });
  };

  GS.openGroundMenu = function (tx, ty, pointer) {
    this.markGround(tx, ty);
    this.menuObject = { isGround: true };
    const z = this.cameras.main.zoom;
    this.game.events.emit('tlt-open-ground', { tx: tx, ty: ty, x: pointer.x, y: pointer.y, hw: 32 * z + 8 });
  };

  GS.openPlayerMenu = function () {
    this.clearSelection();
    const ring = this.add.graphics().setDepth(-998);
    ring.lineStyle(3, 0xffe9a0, 1);
    ring.strokeEllipse(0, 0, 46, 22);
    this.selection = ring;
    this.selectionFollow = this.player;
    this.followSelection();
    this.tweens.add({ targets: ring, alpha: { from: 1, to: 0.35 }, duration: 450, yoyo: true, repeat: -1 });
    this.menuObject = { isPlayerMenu: true };
    const cam = this.cameras.main;
    const v = cam.worldView;
    const k = cam.width / v.width;
    const sp = this.player.sprite;
    this.game.events.emit('tlt-open-player', { x: (sp.x - v.x) * k, y: (sp.y - sp.displayHeight / 2 - v.y) * k, hw: sp.displayWidth / 2 * k + 4 });
  };

  // Simulation taps: yourself, objects, or the ground. Nothing moves until a menu choice.
  GS.onTap = function (pointer) {
    if (!this.tribute) return gTap.call(this, pointer);
    if (!this.sim || !this.wildlife || !this.player) return;

    const cam = this.cameras.main;
    const ui = this.scene.get('UIScene');
    const hit = (ui && ui.ready) ? ui.hitTest(pointer.x, pointer.y) : null;
    if (hit === 'menu') return;
    if (hit === 'ui') { if (this.menuObject) this.closeMenu(); return; }

    const wp = cam.getWorldPoint(pointer.x, pointer.y);
    const g = TLT.Iso.toGrid(wp.x, wp.y);
    const previous = this.menuObject;
    if (previous) this.closeMenu();

    if (this.hitPlayer(wp.x, wp.y)) {
      if (!(previous && previous.isPlayerMenu)) this.openPlayerMenu();
      return;
    }
    const obj = this.pickObject(wp.x, wp.y, g.x, g.y);
    if (obj) {
      if (obj !== previous) this.openMenu(obj, pointer);
      return;
    }
    if (previous) return;                      // a tap elsewhere only closes the open menu

    const N = TLT.CONFIG.MAP_SIZE;
    const tx = Math.floor(g.x);
    const ty = Math.floor(g.y);
    if (tx < 0 || ty < 0 || tx >= N || ty >= N) return;
    if (this.hunting) {
      const clue = this.hunting.inspectClueAt(g.x, g.y);
      if (clue) this.toast(clue, 4200);
    }
    if (!this.wildlife.freeTile(tx, ty)) { this.toast("You can't walk there.", 1600); return; }
    this.openGroundMenu(tx, ty, pointer);
  };

  GS.goTo = function (o) {
    if (!o) return;
    const N = TLT.CONFIG.MAP_SIZE;
    if (!(o.tx >= 0 && o.ty >= 0 && o.tx < N && o.ty < N)) return;
    if (this.wildlife && !this.wildlife.freeTile(o.tx, o.ty)) { this.toast("You can't walk there."); return; }

    const st = this.stealth;
    if (st) {
      let persistent = this._tripPrev || st.mode;
      if (persistent === 'run') persistent = 'walk';
      const m = o.mode === 'run' ? 'run' : (o.mode === 'sneak' ? 'sneak' : (persistent === 'sneak' ? 'sneak' : 'walk'));
      this._tripPrev = (m !== persistent) ? persistent : null;
      if (st.mode !== m) TLT.Stealth.setMode(this, m, true);
    }
    if (this.queue.clear() > 0) this.toast('Queue cleared');
    this.player.setTarget(o.tx + 0.5, o.ty + 0.5);
    this.showMarker(o.tx + 0.5, o.ty + 0.5);
    if (this.sim.clock.speed === 0 && this.menuResume === null) this.toast('Time is paused. Tap 1x to start.');
  };

  GS.onSimCmd = function (cmd, arg, arg2) {
    if (this.sim && this.tribute) {
      if (cmd === 'go-to') { this.goTo(arg); return; }
      if (cmd === 'pop-closed') { this.menuObject = null; this.clearSelection(); return; }
    }
    return gCmd.call(this, cmd, arg, arg2);
  };

  // =============================== UIScene ===============================

  const uCreate = UI.create;
  const uBuild = UI.build;
  const uHit = UI.hitTest;
  const uBusy = UI.busy;
  const uApply = UI.applySnapshot;
  const uStatus = UI.onStatus;
  const uStealth = UI.updateStealth;
  const uOpenMenu = UI.openMenu;
  const uCloseMenu = UI.closeMenu;
  const uQueue = UI.buildQueue;

  UI.create = function () {
    this.uwOpen = false; this.uw = null; this.uwGroup = null;
    this.popGroup = null; this.popStack = null; this.popSpec = null; this.popAt = 0;
    this.hud = null; this.hudRects = []; this.hudSnap = null;
    this.skillSel = null; this.setPage = 'main'; this.tribWinId = null;
    uCreate.call(this);
    const ev = this.game.events;
    const og = (d) => this.showPop({ title: 'Move', entries: this.groundEntries(d), anchor: { x: d.x, y: d.y, hw: d.hw } });
    const op = (d) => this.showPop({ title: this.tribute ? this.tribute.identity.firstName : 'You', entries: () => this.playerEntries(), anchor: d });
    ev.on('tlt-open-ground', og);
    ev.on('tlt-open-player', op);
    this.events.once('shutdown', () => { ev.off('tlt-open-ground', og); ev.off('tlt-open-player', op); });
  };

  UI.build = function () {
    if (!this.simMode) return uBuild.call(this);
    this.buildClean();
  };

  UI.hitTest = function (x, y) {
    if (this.uwOpen) return 'menu';
    const r = uHit.call(this, x, y);
    if (r) return r;
    const rs = this.hudRects || [];
    for (let i = 0; i < rs.length; i++) {
      const b = rs[i];
      if (!b.hidden && x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return 'ui';
    }
    return null;
  };

  UI.busy = function () {
    return (uBusy ? uBusy.call(this) : false) || this.uwOpen;
  };

  UI.applySnapshot = function (s) {
    uApply.call(this, s);
    if (this.simMode) this.updateHud(s);
  };
  UI.onStatus = function (p, v) { uStatus.call(this, p, v); if (this.simMode) this.updatePill(); };
  UI.updateStealth = function (d) { uStealth.call(this, d); if (this.simMode) this.updatePill(); };
  UI.buildQueue = function () {
    if (!this.simMode) return uQueue.call(this);
    this.queueRect = null;
    this.updatePill();
  };

  // ---------- the clean HUD ----------

  UI.buildClean = function () {
    const W = this.scale.width;
    const ev = this.game.events;
    [['overlayOpen', 'closeOverlay'], ['invOpen', 'closeInventory'], ['craftOpen', 'closeCrafting'], ['harvestOpen', 'closeHarvest'],
      ['fishOpen', 'closeFishing'], ['clothOpen', 'closeCloth'], ['medOpen', 'closeMed'], ['psyOpen', 'closePsy'],
      ['huntDevOpen', 'closeHuntDev'], ['fishDevOpen', 'closeFishDev'], ['clothDevOpen', 'closeClothDev'], ['medDevOpen', 'closeMedDev'],
      ['psyDevOpen', 'closePsyDev'], ['stealthDevOpen', 'closeStealthDev'], ['tribDevOpen', 'closeTribDev']].forEach((p) => {
      if (this[p[0]] && this[p[1]]) this[p[1]](true);
    });
    this.destroyPop();
    if (this.uwOpen) this.closeWin(true);
    if (this.ui) this.ui.destroy(true);
    if (this.queueGroup) { this.queueGroup.destroy(true); this.queueGroup = null; }
    if (this.menuGroup) { this.menuGroup.destroy(true); this.menuGroup = null; }
    this.menuRect = null; this.queueRect = null; this.menuBtnRect = null; this.envRect = null; this.resRect = null;
    this.panelRect = null; this.simUI = null; this.statusText = null; this.resText = null;

    const ui = this.add.container(0, 0);
    this.ui = ui;
    const hud = { spd: [], chipKey: null, pillMax: 206 - 16 - 28 };
    this.hud = hud;
    this.hudRects = [];

    // clock + speed
    const g1 = this.add.graphics();
    T.pill(g1, 8, 8, 206, 30);
    ui.add(g1);
    hud.clock = this.add.text(16, 23, '', { fontFamily: T.FONT, fontSize: '11px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0, 0.5);
    ui.add(hud.clock);
    ['II', '1x', '2x', '3x'].forEach((l, i) => {
      hud.spd.push(T.button(this, ui, 94 + i * 30 + 13, 23, 26, 22, l, 11, { pad: 4, r: 6,
        onTap: () => ev.emit('tlt-sim-cmd', 'speed', TLT.SimConfig.SPEEDS[i]) }));
    });

    // activity pill
    const g2 = this.add.graphics();
    T.pill(g2, 8, 42, 206, 24);
    ui.add(g2);
    hud.pill = this.add.text(16, 54, '', { fontFamily: T.FONT, fontSize: '11px', fontStyle: 'bold', color: '#ffe9a0' }).setOrigin(0, 0.5);
    ui.add(hud.pill);
    hud.cancel = T.button(this, ui, 214 - 16, 54, 22, 18, 'x', 11, { pad: 2, r: 5, fill: T.C.danger,
      onTap: () => ev.emit('tlt-cancel-all') });
    hud.cancel.setVisible(false);

    // attention chip (only when something needs you)
    hud.chip = T.button(this, ui, 8 + 103, 81, 206, 22, '', 11, { fill: T.C.danger, pad: 10, r: 11,
      onTap: () => this.openWin('needs', 'NEEDS & CONDITION', this.winNeeds) });
    hud.chip.setVisible(false);

    // settings
    T.button(this, ui, W - 8 - 32, 23, 64, 28, 'MENU', 12, { onTap: () => { this.setPage = 'main'; this.openWin('settings', 'MENU', this.winSettings); } });

    this.hudRects = [{ x: 8, y: 8, w: 206, h: 58 }, hud.chipRect = { x: 8, y: 70, w: 206, h: 22, hidden: true },
      { x: W - 72, y: 8, w: 64, h: 30 }];
    this.updateHud();
  };

  UI.updateHud = function (s) {
    const H = this.hud;
    if (!H || !H.clock || !H.clock.active) return;
    if (s) this.hudSnap = s;
    s = this.hudSnap;
    if (!s) { this.updatePill(); return; }
    if (H.clock.text !== s.clockText) H.clock.setText(s.clockText);
    const SP = TLT.SimConfig.SPEEDS;
    H.spd.forEach((b, i) => {
      const f = s.speed === SP[i] ? T.C.gold : T.C.btn;
      if (b.fill !== f) { b.fill = f; b.draw(); }
    });

    const a = [];
    if (s.thirst >= 80) a.push('THIRSTY');
    if (s.hunger >= 80) a.push('HUNGRY');
    if (s.fatigue >= 85) a.push('EXHAUSTED');
    if (s.health <= 30) a.push('HURT');
    if (s.med && s.med.bleeding) a.push('BLEEDING');
    if (s.body && s.body.level >= 3) a.push(s.body.kind === 'cold' ? 'FREEZING' : 'OVERHEATED');
    if (s.psy && s.psy.hl >= 3) a.push('PANIC');
    const key = a.join(',');
    if (key !== H.chipKey) {
      H.chipKey = key;
      if (a.length) { H.chip.setLabel('! ' + a.slice(0, 2).join(', ')); H.chip.setVisible(true); H.chipRect.hidden = false; }
      else { H.chip.setVisible(false); H.chipRect.hidden = true; }
    }
    this.updatePill();
  };

  UI.updatePill = function () {
    const H = this.hud;
    if (!H || !H.pill || !H.pill.active) return;
    const s = this.hudSnap;
    const rows = this.queueRows || [];
    const st = this.registry.get('playerStatus') || 'Idle';
    const sd = this.stealthData || {};
    let t = rows.length ? rows[0].text : st;
    if (!rows.length && st === 'Walking') t = sd.mode === 'sneak' ? 'Sneaking' : (sd.mode === 'run' ? 'Running' : 'Walking');
    if (sd.mode === 'sneak' && rows.length) t += ' [sneak]';
    if (rows.length > 1) t += ' +' + (rows.length - 1);
    let txt = (this.tribute ? this.tribute.identity.firstName : 'You') + ': ' + t;
    if (s && s.speed === 0) txt = 'PAUSED  ' + txt;
    if (sd.alert) txt += '  ! HEARD';
    if (txt !== H.pillTxt) {
      H.pillTxt = txt;
      H.pill.setScale(1);
      H.pill.setText(txt);
      if (H.pill.width > H.pillMax) H.pill.setScale(H.pillMax / H.pill.width);
    }
    H.pill.setColor(sd.alert ? '#ff7a70' : ((s && s.speed === 0) ? '#ffd060' : '#ffe9a0'));
    H.cancel.setVisible(rows.length > 0);
  };

  // ---------- pop-up menus (yourself, ground, objects) ----------

  UI.destroyPop = function () {
    if (this.popGroup) { this.popGroup.destroy(true); this.popGroup = null; }
    this.popStack = null;
    this.menuRect = null;
  };

  UI.closeMenu = function () {
    this.destroyPop();
    uCloseMenu.call(this);
  };

  UI.showPop = function (spec) {
    this.destroyPop();
    this.popSpec = spec;
    this.popStack = [{ title: spec.title, entries: spec.entries }];
    this.renderPop();
  };

  UI.popTap = function (e) {
    if (Date.now() - this.popAt < 140) return;
    if (!this.popStack) return;
    if (e.back) { this.popStack.pop(); this.renderPop(); return; }
    if (e.children) { this.popStack.push({ title: e.label, entries: e.children }); this.renderPop(); return; }
    this.destroyPop();
    this.game.events.emit('tlt-sim-cmd', 'pop-closed');
    if (e.fn) e.fn();
  };

  UI.renderPop = function () {
    if (this.popGroup) { this.popGroup.destroy(true); this.popGroup = null; }
    const st = this.popStack;
    if (!st) return;
    const lvl = st[st.length - 1];
    const entries = (typeof lvl.entries === 'function' ? lvl.entries() : lvl.entries).slice();
    if (st.length > 1) entries.unshift({ label: '< Back', back: true });

    const W = this.scale.width;
    const H = this.scale.height;
    const a = this.popSpec.anchor;
    const n = entries.length;
    const titleH = 26;
    const gap = 4;
    const rowH = clamp(Math.floor((H - 16 - titleH - 14 - (n - 1) * gap) / n), 24, 34);
    const pw = Math.min(204, Math.max(158, Math.round(W * 0.34)));
    const ph = titleH + 8 + n * rowH + (n - 1) * gap + 8;
    let px = a.x + a.hw + 12;
    if (px + pw > W - 6) px = a.x - a.hw - 12 - pw;
    px = clamp(px, 6, W - 6 - pw);
    const py = clamp(a.y - ph / 2, 6, Math.max(6, H - 6 - ph));

    const g = this.add.container(0, 0).setDepth(30);
    this.popGroup = g;
    const bg = this.add.graphics();
    T.panel(bg, px, py, pw, ph, 12);
    g.add(bg);
    const title = this.add.text(px + pw / 2, py + titleH / 2 + 3, String(lvl.title).toUpperCase(),
      { fontFamily: T.FONT, fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0' }).setOrigin(0.5);
    if (title.width > pw - 16) title.setScale((pw - 16) / title.width);
    g.add(title);

    entries.forEach((e, i) => {
      const cy = py + titleH + 8 + i * (rowH + gap) + rowH / 2;
      const en = e.enabled !== false;
      let label = e.label;
      if (e.children) label += '  >';
      if (!en && e.note) label += ' (' + e.note + ')';
      T.button(this, g, px + pw / 2, cy, pw - 16, rowH, label, 12, {
        fill: e.back ? 0x4a5a85 : T.C.btn, enabled: en, pad: e.dot ? 28 : 10,
        onTap: () => this.popTap(e),
        onOff: () => { if (e.note) this.game.events.emit('tlt-toast', e.label + ': ' + e.note); }
      });
      if (e.dot) {
        const d = this.add.graphics();
        d.fillStyle(e.dot, 1); d.fillCircle(px + 16, cy, 4);
        d.lineStyle(1, 0x000000, 0.6); d.strokeCircle(px + 16, cy, 4);
        g.add(d);
      }
    });
    this.menuRect = { x: px, y: py, w: pw, h: ph };
    this.popAt = Date.now();
    g.setAlpha(0);
    this.tweens.add({ targets: g, alpha: 1, duration: 110 });
  };

  // Phase 2 object menus, in the new style
  UI.openMenu = function (d) {
    if (!this.simMode) return uOpenMenu.call(this, d);
    this.destroyPop();
    const gs = this.scene.get('GameScene');
    const o = gs && gs.objects.find((x) => x.id === d.objectId);
    const entries = d.actions.map((a) => ({ label: a.label, fn: () => this.game.events.emit('tlt-choose-action', d.objectId, a.id) }));
    if (o && o.isTribute) {
      entries.push({ label: 'Character Info', dot: 0x7aa8ff, fn: () => { this.tribWinId = o.id; this.openWin('trib', 'TRIBUTE', this.winTrib); } });
    }
    this.showPop({ title: d.name, entries: entries, anchor: d.anchor });
  };

  UI.groundEntries = function (d) {
    const s = this.lastSnap || {};
    const sn = this.stealthData && this.stealthData.mode === 'sneak';
    const tired = (s.energy !== undefined && s.energy < 15) || (s.fatigue !== undefined && s.fatigue > 90);
    const go = (mode) => () => this.game.events.emit('tlt-sim-cmd', 'go-to', { tx: d.tx, ty: d.ty, mode: mode });
    return [
      { label: sn ? 'Walk Here (sneaking)' : 'Walk Here', dot: 0x6ec96a, fn: go('walk') },
      { label: 'Run Here', dot: 0xe0b040, enabled: !tired, note: 'too tired', fn: go('run') },
      { label: 'Sneak Here', dot: 0x7aa8ff, fn: go('sneak') }
    ];
  };

  UI.playerEntries = function () {
    return [
      { label: 'Personal Info', dot: 0x7aa8ff, fn: () => this.openWin('info', 'PERSONAL INFORMATION', this.winInfo) },
      { label: 'Needs & Condition', dot: 0xff7a70, fn: () => this.openWin('needs', 'NEEDS & CONDITION', this.winNeeds) },
      { label: 'Inventory', dot: 0xe0b040, fn: () => this.openInventory() },
      { label: 'Crafting', dot: 0xc9955a, fn: () => this.openCrafting() },
      { label: 'Skills & Attributes', dot: 0x6ec96a, fn: () => this.openWin('skills', 'SKILLS & ATTRIBUTES', this.winSkills) },
      { label: 'Equipment & Clothes', dot: 0xb07aff, children: [
        { label: 'Clothing & Body', fn: () => this.openCloth() },
        { label: 'Weapons & Tools', fn: () => this.openInventory() }
      ] },
      { label: 'Actions', dot: 0x5ad0ff, children: () => this.actionEntries() }
    ];
  };

  UI.actionEntries = function () {
    const s = this.lastSnap || {};
    const cmd = (a, b) => () => this.game.events.emit('tlt-sim-cmd', a, b);
    const sn = this.stealthData && this.stealthData.mode === 'sneak';
    return [
      { label: 'Eat', enabled: (s.food || 0) > 0, note: 'no food', fn: cmd('action', 'eat') },
      { label: 'Drink', enabled: (s.water || 0) > 0, note: 'no water', fn: cmd('action', 'drink_water') },
      { label: 'Rest (1h)', fn: cmd('action', 'rest') },
      { label: 'Sleep', fn: cmd('action', 'sleep') },
      { label: sn ? 'Stop Sneaking' : 'Sneak', fn: cmd('stealth-mode', 'sneak') },
      { label: 'Search for Tracks', fn: cmd('hunt-search') },
      { label: 'Treat Injuries', enabled: !!(s.med && s.med.count > 0), note: 'not hurt', fn: () => this.openMed() }
    ];
  };

  // ---------- windows ----------

  UI.openWin = function (key, title, draw) {
    if (!this.simMode) return;
    if (!this.uwOpen && this.busy()) return;
    const first = !this.uwOpen;
    this.uw = { key: key, title: title, draw: draw };
    this.uwOpen = true;
    if (first) this.game.events.emit('tlt-sim-cmd', 'menu-open');
    this.renderWin(first);
  };

  UI.closeWin = function (resume) {
    if (!this.uwOpen) return;
    this.uwOpen = false;
    this.uw = null;
    if (this.uwGroup) { this.uwGroup.destroy(true); this.uwGroup = null; }
    if (resume) this.game.events.emit('tlt-sim-cmd', 'menu-close');
  };

  UI.renderWin = function (fade) {
    if (this.uwGroup) { this.uwGroup.destroy(true); this.uwGroup = null; }
    if (!this.uwOpen || !this.uw) return;
    const W = this.scale.width;
    const H = this.scale.height;
    const g = this.add.container(0, 0).setDepth(80);
    this.uwGroup = g;

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55).setInteractive();
    let pressed = false;
    dim.on('pointerdown', () => { pressed = true; });
    dim.on('pointerout', () => { pressed = false; });
    dim.on('pointerup', () => { if (!pressed) return; pressed = false; this.time.delayedCall(0, () => this.closeWin(true)); });
    g.add(dim);

    const bw = Math.min(W - 16, 560);
    const bh = Math.min(H - 10, 310);
    const bx = Math.round((W - bw) / 2);
    const by = Math.round((H - bh) / 2);
    const bg = this.add.graphics();
    T.panel(bg, bx, by, bw, bh, 14);
    g.add(bg);
    g.add(this.add.rectangle(bx + bw / 2, by + bh / 2, bw, bh, 0x000000, 0.01).setInteractive());
    const tt = this.add.text(bx + 14, by + 20, this.uw.title, { fontFamily: T.FONT, fontSize: '14px', fontStyle: 'bold', color: '#ffe9a0' }).setOrigin(0, 0.5);
    if (tt.width > bw - 80) tt.setScale((bw - 80) / tt.width);
    g.add(tt);
    T.button(this, g, bx + bw - 28, by + 20, 40, 26, 'X', 13, { fill: T.C.danger, pad: 4, onTap: () => this.closeWin(true) });

    this.uw.draw.call(this, g, { x: bx + 12, y: by + 40, w: bw - 24, h: bh - 48 });
    if (fade) { g.setAlpha(0); this.tweens.add({ targets: g, alpha: 1, duration: 120 }); }
  };

  UI.uT = function (g, x, y, s, size, color, bold, wrap, ox) {
    const st = { fontFamily: T.FONT, fontSize: size + 'px', fontStyle: bold ? 'bold' : 'normal', color: color || '#cfe0ff', lineSpacing: 2 };
    if (wrap) st.wordWrap = { width: wrap };
    const t = this.add.text(x, y, String(s), st);
    if (ox) t.setOrigin(ox, 0);
    g.add(t);
    return t;
  };
  UI.uFit = function (t, w) { if (t.width > w) t.setScale(w / t.width); return t; };
  UI.uBar = function (g, x, y, w, h, frac, col) {
    const b = this.add.graphics();
    b.fillStyle(0x14182a, 1); b.fillRoundedRect(x, y, w, h, 3);
    const f = Math.round((w - 2) * clamp(frac, 0, 1));
    if (f > 2) { b.fillStyle(col, 1); b.fillRoundedRect(x + 1, y + 1, f, h - 2, 2); }
    b.lineStyle(1, 0x4a5a85, 1); b.strokeRoundedRect(x, y, w, h, 3);
    g.add(b);
  };
  UI.selRow = function (g, x, y, w, h, sel, key) {
    const b = this.add.graphics();
    b.fillStyle(sel ? 0x3a486b : 0x232a42, 1); b.fillRoundedRect(x, y, w, h, 5);
    if (sel) { b.lineStyle(2, 0xffe9a0, 1); b.strokeRoundedRect(x, y, w, h, 5); }
    g.add(b);
    const hit = this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x000000, 0.01).setInteractive();
    let p = false;
    hit.on('pointerdown', () => { p = true; });
    hit.on('pointerout', () => { p = false; });
    hit.on('pointerup', () => { if (!p) return; p = false; this.time.delayedCall(0, () => { this.skillSel = key; this.renderWin(false); }); });
    g.add(hit);
  };

  // Personal information (your own profile)
  UI.winInfo = function (g, r) {
    const t = this.tribute;
    const id = t.identity;
    const C = TLT.Character;
    const gn = C.GENDERS.find((o) => o.id === id.gender);
    const dist = TLT.Districts.get(t.district.number);
    const occ = TLT.Occupations.get(t.occupation.id);

    const pb = this.add.graphics();
    pb.fillStyle(0x1d2236, 1); pb.fillRoundedRect(r.x, r.y, 80, 100, 8);
    pb.lineStyle(2, 0x8fa3cc, 1); pb.strokeRoundedRect(r.x, r.y, 80, 100, 8);
    g.add(pb);
    g.add(this.add.image(r.x + 40, r.y + 94, TLT.CharacterSprite.ensure(this, t.appearance)).setOrigin(0.5, 1).setScale(3));
    this.uFit(this.uT(g, r.x + 88, r.y + 2, C.fullName(t), 12, '#ffe9a0', true), 100);
    this.uT(g, r.x + 88, r.y + 20, 'Age ' + id.age, 10, '#ffffff', true);
    this.uT(g, r.x + 88, r.y + 34, (gn ? gn.name : '') + ' (' + id.pronouns + ')', 10, '#cfe0ff', false, 100);
    this.uT(g, r.x, r.y + 108, 'DISTRICT ' + t.district.number + ': ' + (dist ? dist.name + ' (' + dist.industry + ')' : ''), 10, '#ffffff', true, 186);
    this.uT(g, r.x, r.y + 134, 'OCCUPATION: ' + (occ ? occ.name : ''), 10, '#ffffff', true, 186);
    if (occ) this.uT(g, r.x, r.y + 148, occ.desc, 9, '#8a93ad', false, 186);

    const x2 = r.x + 200;
    const w2 = r.w - 200;
    let y = r.y;
    this.uT(g, x2, y, 'PERSONALITY', 11, '#ffe9a0', true);
    y += 14;
    t.personality.positive.concat(t.personality.negative).forEach((tid) => {
      const tr = TLT.Traits.get(tid);
      if (!tr) return;
      const tx = this.uT(g, x2, y, tr.name + ' - ' + tr.desc, 9, tr.type === 'positive' ? '#ffffff' : '#ffb0b0', false, w2);
      y += tx.height + 3;
    });
    y += 4;
    this.uT(g, x2, y, 'BACKGROUND', 11, '#ffe9a0', true);
    y += 14;
    TLT.Backgrounds.categories.forEach((cat) => {
      const o = TLT.Backgrounds.get(cat.id, t.background[cat.id]);
      if (!o) return;
      const tx = this.uT(g, x2, y, cat.label.replace('Economic Status', 'Economy').replace('Personal History', 'History') + ': ' + o.name + ' - ' + o.desc, 9, '#cfe0ff', false, w2);
      y += tx.height + 3;
    });
    if (t.background.note) this.uT(g, x2, y, 'Note: ' + t.background.note, 9, '#8a93ad', false, w2);
  };

  UI.needRow = function (g, x, y, w, name, v, col, word, wcol) {
    this.uFit(this.uT(g, x, y + 3, name, 10, '#ffe9a0', true), 76);
    this.uBar(g, x + 80, y + 4, w - 80 - 74, 10, v / 100, col);
    this.uT(g, x + w, y + 3, Math.round(v) + ' ' + word, 10, wcol || '#cfe0ff', true, null, 1);
  };

  // Needs, mind, body, injuries and surroundings in one window
  UI.winNeeds = function (g, r) {
    const s = this.lastSnap;
    if (!s) { this.uT(g, r.x, r.y, 'Loading...', 12); return; }
    const colw = (r.w - 12) / 2;
    const rowH = 21;
    const core = [['hunger', 'HUNGER'], ['thirst', 'THIRST'], ['energy', 'ENERGY'], ['fatigue', 'FATIGUE'],
      ['health', 'HEALTH'], ['mood', 'MOOD'], ['stress', 'STRESS']];
    const good = { energy: 1, health: 1, mood: 1 };
    core.forEach((c, i) => {
      const v = s[c[0]];
      const lv = TLT.Needs.level(c[0], v);
      const col = lv === 'critical' ? 0xd8504a : (lv === 'warn' ? 0xe0b040 : 0x4a8a5a);
      const word = lv === 'critical' ? 'CRITICAL' : (lv === 'warn' ? (good[c[0]] ? 'LOW' : 'HIGH') : 'OK');
      this.needRow(g, r.x, r.y + i * rowH, colw, c[1], v, col, word, lv === 'critical' ? '#ff7a70' : '#cfe0ff');
    });
    const rows = (this.psyData && this.psyData.rows) || [];
    let k = 0;
    ['FEAR', 'ANXIETY', 'LONELY', 'PANIC', 'MENTAL FAT', 'SADNESS'].forEach((n) => {
      const row = rows.find((x) => x.name === n);
      if (!row) return;
      this.needRow(g, r.x + colw + 12, r.y + k * rowH, colw, n, row.v, parseInt(row.color.slice(1), 16), row.label.toUpperCase(), row.color);
      k++;
    });
    if (s.body) this.uFit(this.uT(g, r.x + colw + 12, r.y + k * rowH + 4, 'BODY ' + s.body.temp.toFixed(1) + 'C  ' + s.body.label.toUpperCase(), 10,
      s.body.level >= 2 ? '#ffb27a' : '#9fe0a0', true), colw);

    let y = r.y + 7 * rowH + 6;
    const m = s.med;
    let inj = 'No injuries.';
    if (m && (m.count || m.bloodLoss >= 5)) {
      inj = 'Injuries: ' + m.count + ', pain ' + String(m.painLabel).toLowerCase() + (m.bleeding ? ', BLEEDING' : '') +
        (m.infection >= 5 ? ', infection' : '') + (m.bloodLoss >= 5 ? ', blood loss ' + Math.round(m.bloodLoss) + '%' : '');
    }
    y += this.uT(g, r.x, y, inj, 10, m && (m.bleeding || m.count) ? '#ffd060' : '#9fe0a0', true, r.w).height + 3;
    const e = s.env;
    if (e) {
      this.uT(g, r.x, y, e.phaseName + ', ' + e.weatherName + ', ' + Math.round(e.temp) + 'C (' + e.tempLabel + ') | ' + e.biomeName +
        ' | visibility ' + e.visLabel + ' | ground ' + e.groundLabel, 9, '#8a93ad', false, r.w);
    }

    const bw = (r.w - 16) / 3;
    const by = r.y + r.h - 16;
    [['INJURIES', () => this.openMed()], ['MIND', () => this.openPsy()], ['CLOTHING', () => this.openCloth()]].forEach((b, i) => {
      T.button(this, g, r.x + i * (bw + 8) + bw / 2, by, bw, 28, b[0], 11, { fill: T.C.good, onTap: () => { this.closeWin(false); b[1](); } });
    });
  };

  // Attributes and skills (read-only; there is no experience system)
  UI.winSkills = function (g, r) {
    const t = this.tribute;
    const S = TLT.Stats;
    const av = t.attributes.values;
    const sv = t.skills.values;
    const ints = t.skills.interests || [];
    const aw = 176;
    this.uT(g, r.x, r.y, 'ATTRIBUTES', 11, '#ffe9a0', true);
    S.ATTRIBUTES.forEach((a, i) => {
      const y = r.y + 18 + i * 24;
      this.selRow(g, r.x, y, aw, 22, this.skillSel === 'a:' + a.id, 'a:' + a.id);
      this.uFit(this.uT(g, r.x + 6, y + 5, a.name, 10, '#ffffff', true), 62);
      this.uBar(g, r.x + 70, y + 6, aw - 70 - 34, 10, av[a.id] / 100, 0x4a8a5a);
      this.uT(g, r.x + aw - 5, y + 4, String(av[a.id]), 11, '#ffe9a0', true, null, 1);
    });

    const x0 = r.x + aw + 14;
    const cw = (r.w - aw - 14 - 8) / 2;
    this.uT(g, x0, r.y, 'SKILLS   (* = interest)', 11, '#ffe9a0', true);
    S.SKILLS.forEach((s, i) => {
      const col = Math.floor(i / 6);
      const y = r.y + 18 + (i % 6) * 24;
      const x = x0 + col * (cw + 8);
      this.selRow(g, x, y, cw, 22, this.skillSel === 's:' + s.id, 's:' + s.id);
      this.uFit(this.uT(g, x + 5, y + 5, (ints.indexOf(s.id) > -1 ? '* ' : '') + s.name, 10, '#ffffff', true), cw - 70);
      this.uBar(g, x + cw - 64, y + 6, 36, 10, sv[s.id] / 100, 0x3f6f4f);
      this.uT(g, x + cw - 5, y + 4, String(sv[s.id]), 11, '#ffe9a0', true, null, 1);
    });

    let d = 'Tap an attribute or skill for details. Skills come from your background and do not level up in this version.';
    const k = this.skillSel;
    if (k && k.indexOf('a:') === 0) { const a = S.attr(k.slice(2)); if (a) d = a.name + ': ' + a.desc; }
    else if (k && k.indexOf('s:') === 0) { const s = S.skill(k.slice(2)); if (s) d = s.name + ' ' + sv[s.id] + ': ' + SKILL_INFO[s.id]; }
    this.uT(g, r.x, r.y + r.h - 42, d, 10, '#cfe0ff', false, r.w);
  };

  // A Tribute: only what you can see
  UI.winTrib = function (g, r) {
    const gs = this.scene.get('GameScene');
    const o = gs && gs.objects.find((x) => x.id === this.tribWinId);
    if (!o || o.removed) { this.uT(g, r.x, r.y, 'They are out of sight.', 12, '#cfe0ff', true); return; }
    const p = o.profile;
    const dist = TLT.Districts.get(p.district.number);
    const occ = TLT.Occupations.get(p.occupation.id);
    const pb = this.add.graphics();
    pb.fillStyle(0x1d2236, 1); pb.fillRoundedRect(r.x, r.y, 90, 110, 8);
    pb.lineStyle(2, 0x8fa3cc, 1); pb.strokeRoundedRect(r.x, r.y, 90, 110, 8);
    g.add(pb);
    g.add(this.add.image(r.x + 45, r.y + 104, TLT.CharacterSprite.ensure(this, p.appearance)).setOrigin(0.5, 1).setScale(3.2));
    const x2 = r.x + 104;
    const w2 = r.w - 104;
    this.uFit(this.uT(g, x2, r.y, o.fullName, 13, '#ffe9a0', true), w2);
    let y = r.y + 20;
    const line = (t, c, b) => { y += this.uT(g, x2, y, t, 10, c || '#cfe0ff', !!b, w2).height + 4; };
    line('Age ' + p.identity.age + ' (' + p.identity.pronouns + ')', '#ffffff', true);
    line('District ' + p.district.number + (dist ? ': ' + dist.name : '') + (occ ? '  -  ' + occ.name : ''), '#ffffff');
    line('Doing: they ' + o.stateText() + '.');
    line('Looks: ' + o.condWords() + '.');
    line('Wearing: ' + o.gearWords() + '.');
    line('Seems ' + (o.psy.fear > 40 ? 'on edge' : 'composed') + '.');
    line('You can only judge what you can see.', '#8a93ad');
    T.button(this, g, r.x + 70, r.y + r.h - 16, 120, 28, 'OBSERVE', 12, { fill: T.C.good,
      onTap: () => { this.closeWin(true); this.game.events.emit('tlt-choose-action', o.id, 'observe_tribute'); } });
  };

  // MENU: save, exit, help and the developer tools that used to clutter the screen
  UI.winSettings = function (g, r) {
    const ev = this.game.events;
    const bw = (r.w - 8) / 2;
    const bh = 30;
    const place = (i, y0) => ({ x: r.x + (i % 2) * (bw + 8) + bw / 2, y: y0 + Math.floor(i / 2) * (bh + 6) + bh / 2 });
    const add = (i, y0, label, fill, fn) => { const p = place(i, y0); T.button(this, g, p.x, p.y, bw, bh, label, 12, { fill: fill, onTap: fn }); };

    if (this.setPage === 'dev') {
      this.uT(g, r.x, r.y, 'DEVELOPER TOOLS (test only; each opens its own panel)', 10, '#ffe9a0', true);
      const list = [['HUNTING', 'openHuntDev'], ['FISHING', 'openFishDev'], ['CLOTHING', 'openClothDev'], ['MEDICAL', 'openMedDev'],
        ['MIND', 'openPsyDev'], ['SOUND / STEALTH', 'openStealthDev'], ['TRIBUTE INSPECTOR', 'openTribDev'], ['WORLD / NODES / ITEMS', 'openOverlay']];
      list.forEach((d, i) => add(i, r.y + 18, d[0], 0x4a3a6b, () => { this.closeWin(false); if (this[d[1]]) this[d[1]](); }));
      add(list.length, r.y + 18, '< BACK', T.C.btn, () => { this.setPage = 'main'; this.renderWin(false); });
      return;
    }
    this.uT(g, r.x, r.y, 'Tap yourself: menus, needs, inventory, skills, actions.\nTap the ground: Walk, Run or Sneak Here.\n' +
      'Tap an object, item, animal or Tribute for what you can do with it.', 10, '#cfe0ff', false, r.w);
    add(0, r.y + 60, 'SAVE NOW', T.C.good, () => { ev.emit('tlt-sim-cmd', 'save'); this.closeWin(true); });
    add(1, r.y + 60, 'DEVELOPER TOOLS >', 0x4a3a6b, () => { this.setPage = 'dev'; this.renderWin(false); });
    add(2, r.y + 60, 'EXIT TO SUMMARY', T.C.danger, () => { this.closeWin(false); ev.emit('tlt-sim-cmd', 'exit'); });
    add(3, r.y + 60, 'CLOSE', T.C.btn, () => this.closeWin(true));
  };
})();