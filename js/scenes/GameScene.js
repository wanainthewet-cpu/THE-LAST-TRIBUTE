window.TLT = window.TLT || {};

TLT.GameScene = class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  // data.tribute (optional): a read-only profile clone -> simulation mode
  init(data) {
    this.tribute = (data && data.tribute) || null;
  }

  create() {
    const N = TLT.CONFIG.MAP_SIZE;
    const ev = this.game.events;

    this.alive = true;
    this.marker = null;
    this.selection = null;
    this.menuObject = null;
    this.objects = [];
    this.sim = null;
    this.snapTimer = 0;
    this.saveTimer = 0;
    this.menuResume = null;

    TLT.Layout.simMode = !!this.tribute;
    TLT.Session.simTribute = this.tribute;

    const back = document.getElementById('backBtn');
    if (back && this.tribute) back.style.display = 'none';

    this.cameras.main.setBackgroundColor('#12101a');

    // Temporary test resources (shown in the top-right counter)
    this.registry.set('berries', 0);
    this.registry.set('wood', 0);

    this.drawMap();
    this.spawnObjects();

    const tex = this.tribute ? TLT.CharacterSprite.ensure(this, this.tribute.appearance) : undefined;
    this.player = new TLT.Player(this, N / 2, N / 2, tex);
    this.queue = new TLT.ActionQueue(this, this.player);

    this.registry.set('playerStatus', 'Idle');

    this.input.on('pointerdown', this.onTap, this);
    ev.on('tlt-choose-action', this.onChooseAction, this);
    ev.on('tlt-cancel-job', this.onCancelJob, this);
    ev.on('tlt-cancel-all', this.onCancelAll, this);
    ev.on('tlt-sim-cmd', this.onSimCmd, this);
    ev.on('tlt-job-done', this.onJobDone, this);

    // Save when Safari goes to the background or the page closes
    this.onHide = () => { if (document.hidden) this.saveSim(); };
    this.onPageHide = () => { this.saveSim(); };
    if (this.tribute) {
      document.addEventListener('visibilitychange', this.onHide);
      window.addEventListener('pagehide', this.onPageHide);
    }

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => {
      this.saveSim();
      this.alive = false;
      this.scale.off('resize', this.layout, this);
      ev.off('tlt-choose-action', this.onChooseAction, this);
      ev.off('tlt-cancel-job', this.onCancelJob, this);
      ev.off('tlt-cancel-all', this.onCancelAll, this);
      ev.off('tlt-sim-cmd', this.onSimCmd, this);
      ev.off('tlt-job-done', this.onJobDone, this);
      document.removeEventListener('visibilitychange', this.onHide);
      window.removeEventListener('pagehide', this.onPageHide);
      TLT.Layout.simMode = false;
      TLT.Session.simTribute = null;
    });

    this.layout();
    this.scene.launch('UIScene');

    if (this.tribute) this.loadSim();
  }

  // ---------- simulation ----------

  loadSim() {
    TLT.Store.getSim(this.tribute.id)
      .catch((e) => { console.error(e); return null; })
      .then((rec) => {
        if (!this.alive) return;
        try {
          this.sim = new TLT.Simulation(this.tribute, rec);
        } catch (e) {
          console.error(e);
          this.sim = new TLT.Simulation(this.tribute, null);
        }
        this.queue.ctx.sim = this.sim;
        this.emitSnapshot();
        const msg = this.sim.fromSave
          ? 'Saved simulation loaded. Time is paused. Tap 1x to start.'
          : 'New simulation. Time is paused. Tap 1x to start.';
        this.time.delayedCall(400, () => this.toast(msg));
      });
  }

  saveSim() {
    if (!this.sim) return Promise.resolve(false);
    return TLT.Store.saveSim(this.sim.toRecord()).then(
      () => true,
      (e) => { console.error(e); return false; }
    );
  }

  emitSnapshot() {
    if (!this.sim) return;
    const snap = this.sim.snapshot();
    const j = this.queue.jobs[0];
    snap.activeAction = (j && !j.obj && this.queue.phase === 'act') ? j.actionId : null;
    this.game.events.emit('tlt-sim-snapshot', snap);
  }

  // What the character is doing right now (drives need rates)
  currentActivity() {
    if (this.queue.selfActivity) return this.queue.selfActivity;
    if (this.player.working) return 'working';
    if (this.player.moving) return 'walking';
    return 'idle';
  }

  onJobDone() {
    if (this.sim) this.saveSim();
  }

  onSimCmd(cmd, arg) {
    const sim = this.sim;
    if (!sim) return;

    switch (cmd) {
      case 'speed':
        sim.clock.setSpeed(arg);
        if (arg === 0) this.saveSim();
        break;

      case 'action': {
        const r = this.queue.enqueue(null, arg);
        if (!r.ok) this.toast(r.reason);
        else if (sim.clock.speed === 0) this.toast('Time is paused. Tap 1x to start.');
        break;
      }

      case 'menu-open':
        this.menuResume = sim.clock.speed;
        sim.clock.setSpeed(0);
        break;

      case 'menu-close':
        if (this.menuResume !== null) {
          sim.clock.setSpeed(this.menuResume);
          this.menuResume = null;
        }
        break;

      case 'save':
        this.saveSim().then((ok) => this.toast(ok ? 'Simulation saved.' : 'Save failed. Try again.'));
        break;

      case 'supplies':
        sim.addSupplies(TLT.SimConfig.SUPPLIES.refill);
        this.toast('+' + TLT.SimConfig.SUPPLIES.refill + ' food and water (test supplies)');
        this.saveSim();
        break;

      case 'starve':
        sim.setNeed('hunger', 92);
        this.toast('Test: hunger set to 92');
        break;

      case 'parch':
        sim.setNeed('thirst', 92);
        this.toast('Test: thirst set to 92');
        break;

      case 'exhaust':
        sim.setNeed('fatigue', 92);
        sim.setNeed('energy', 12);
        this.toast('Test: fatigue 92, energy 12');
        break;

      case 'reset':
        sim.resetNeeds();
        this.toast('Needs reset to starting values');
        break;

      case 'exit':
        this.menuResume = null;
        this.exitSim();
        return;
    }
    this.emitSnapshot();
  }

  // Save, then return to the Tribute summary
  exitSim() {
    this.queue.clear();
    this.scene.stop('UIScene');
    this.scene.start('SummaryScene');    // shutdown handler saves the state
  }

  // ---------- frame update ----------

  update(time, delta) {
    const sim = this.sim;
    if (this.tribute && !sim) return;      // simulation still loading

    let ms = delta;
    let eff = 1;

    if (sim) {
      sim.setActivity(this.currentActivity());
      ms = sim.advance(delta);             // 0 while paused
      eff = sim.efficiency();
      this.afterSimStep(delta);
    }

    // Without a simulation this is exactly the Phase 2 behavior
    if (!sim || ms > 0) {
      this.player.update(ms * eff);
      this.queue.update(ms, eff);
    }

    const p = this.player;
    const status = p.working ? 'Working'
      : p.moving ? 'Walking'
      : p.hidden ? 'Hiding'
      : 'Idle';
    if (status !== this.registry.get('playerStatus')) {
      this.registry.set('playerStatus', status);
    }
  }

  afterSimStep(delta) {
    const sim = this.sim;
    const C = TLT.SimConfig;

    const alert = sim.takeAlert();
    if (alert) this.toast(alert);

    this.snapTimer += delta;
    if (this.snapTimer >= C.SNAPSHOT_MS) {
      this.snapTimer = 0;
      this.emitSnapshot();
    }

    if (sim.clock.speed > 0) {
      this.saveTimer += Math.min(delta, C.MAX_FRAME_MS);
      if (this.saveTimer >= C.AUTOSAVE_SECONDS * 1000) {
        this.saveTimer = 0;
        this.saveSim();
      }
    }
  }

  toast(msg) {
    this.game.events.emit('tlt-toast', msg);
  }

  // Fits the whole arena into the area above the bottom panel
  layout() {
    const c = TLT.CONFIG;
    const w = this.scale.width;
    const h = this.scale.height;
    const viewH = h - TLT.Layout.panelHeight(h);

    const mapW = c.MAP_SIZE * c.TILE_W;
    const mapH = c.MAP_SIZE * c.TILE_H + c.EDGE_DEPTH;
    const margin = 24;

    const zoom = Math.min((w - margin) / mapW, (viewH - margin) / mapH);

    const cam = this.cameras.main;
    cam.setViewport(0, 0, w, viewH);
    cam.setZoom(Math.max(0.2, zoom));
    cam.centerOn(0, mapH / 2);

    // Menu position would be stale after a resize
    if (this.menuObject) this.closeMenu();
  }

  drawMap() {
    const c = TLT.CONFIG;
    const N = c.MAP_SIZE;
    const D = c.EDGE_DEPTH;
    const iso = (x, y) => TLT.Iso.toScreen(x, y);

    const g = this.add.graphics().setDepth(-1000);

    // Ground slab edges (front-left and front-right faces)
    const left = iso(0, N);
    const bottom = iso(N, N);
    const right = iso(N, 0);

    g.fillStyle(0x5a3b22, 1);
    g.fillPoints([
      { x: left.x, y: left.y },
      { x: bottom.x, y: bottom.y },
      { x: bottom.x, y: bottom.y + D },
      { x: left.x, y: left.y + D }
    ], true);

    g.fillStyle(0x432a17, 1);
    g.fillPoints([
      { x: bottom.x, y: bottom.y },
      { x: right.x, y: right.y },
      { x: right.x, y: right.y + D },
      { x: bottom.x, y: bottom.y + D }
    ], true);

    // Grass tiles
    const greens = [0x4f8a3c, 0x5a9644, 0x477f36, 0x538f40];
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const shade = greens[(i * 7 + j * 13 + ((i + j) % 2) * 3) % greens.length];
        const pts = [iso(i, j), iso(i + 1, j), iso(i + 1, j + 1), iso(i, j + 1)];

        g.fillStyle(shade, 1);
        g.fillPoints(pts, true);
        g.lineStyle(1, 0x2f5a24, 0.5);
        g.strokePoints(pts, true);
      }
    }
  }

  // Fixed test layout (random generation comes in a later phase)
  spawnObjects() {
    const layout = [
      ['river', 0, 2, { w: 1, h: 8 }],
      ['tree', 3, 3],
      ['tree', 9, 2],
      ['tree', 8, 9],
      ['bush', 3, 6],
      ['bush', 7, 4],
      ['rock', 6, 9],
      ['rock', 10, 5],
      ['woodpile', 5, 2]
    ];

    this.objects = layout.map((e) => new TLT.WorldObject(this, e[0], e[1], e[2], e[3]));
  }

  // ---------- tap handling ----------

  onTap(pointer) {
    const cam = this.cameras.main;
    const ui = this.scene.get('UIScene');
    const hit = (ui && ui.ready) ? ui.hitTest(pointer.x, pointer.y) : null;

    // Tap on the open menu or overlay: its own buttons handle it
    if (hit === 'menu') return;

    // Tap on the bottom panel or other UI: close the menu, do nothing else
    if (hit === 'ui' || pointer.y >= cam.height) {
      if (this.menuObject) this.closeMenu();
      return;
    }

    const wp = cam.getWorldPoint(pointer.x, pointer.y);
    const grid = TLT.Iso.toGrid(wp.x, wp.y);

    const previous = this.menuObject;
    if (previous) this.closeMenu();

    // Tapped an object?
    const obj = this.pickObject(wp.x, wp.y, grid.x, grid.y);
    if (obj) {
      if (obj !== previous) this.openMenu(obj, pointer);
      return;
    }

    // A tap outside the menu only closes it
    if (previous) return;

    const N = TLT.CONFIG.MAP_SIZE;
    if (grid.x < 0 || grid.y < 0 || grid.x >= N || grid.y >= N) return;

    // Walking by hand cancels any queued actions
    if (this.queue.clear() > 0) this.toast('Queue cleared');

    const tx = Math.floor(grid.x) + 0.5;
    const ty = Math.floor(grid.y) + 0.5;
    this.player.setTarget(tx, ty);
    this.showMarker(tx, ty);
  }

  // Frontmost object under the tap
  pickObject(wx, wy, gx, gy) {
    let best = null;
    for (let i = 0; i < this.objects.length; i++) {
      const o = this.objects[i];
      if (o.hitTest(wx, wy, gx, gy) && (!best || o.depth > best.depth)) best = o;
    }
    return best;
  }

  // ---------- contextual menu ----------

  openMenu(obj, pointer) {
    const actions = obj.getAvailableActions(this.queue.ctx);
    if (actions.length === 0) {
      this.toast('Nothing to do with the ' + obj.name.toLowerCase() + ' right now.');
      return;
    }

    const cam = this.cameras.main;
    const view = cam.worldView;
    const sx = cam.width / view.width;
    const sy = cam.height / view.height;

    let anchor;
    if (obj.isFlat) {
      // Long objects (river): put the menu next to the finger
      anchor = { x: pointer.x, y: pointer.y, hw: 22 };
    } else {
      const a = obj.getAnchorWorld();
      anchor = {
        x: (a.x - view.x) * sx,
        y: (a.y - view.y) * sy,
        hw: a.hw * sx + 4
      };
    }

    this.menuObject = obj;
    this.showSelection(obj);
    this.game.events.emit('tlt-open-menu', {
      objectId: obj.id,
      name: obj.name,
      actions: actions,
      anchor: anchor
    });
  }

  closeMenu() {
    this.menuObject = null;
    this.clearSelection();
    this.game.events.emit('tlt-close-menu');
  }

  onChooseAction(objectId, actionId) {
    const obj = this.objects.find((o) => o.id === objectId);
    this.closeMenu();
    if (!obj) return;

    const result = this.queue.enqueue(obj, actionId);
    if (!result.ok) this.toast(result.reason);
  }

  onCancelJob(jobId) {
    this.queue.cancelJob(jobId);
  }

  onCancelAll() {
    if (this.queue.clear() > 0) this.toast('Queue cleared');
  }

  // ---------- visual feedback ----------

  // Pulsing outline around the selected object's tiles
  showSelection(obj) {
    this.clearSelection();
    const iso = (x, y) => TLT.Iso.toScreen(x, y);
    const pts = [
      iso(obj.gx, obj.gy),
      iso(obj.gx + obj.w, obj.gy),
      iso(obj.gx + obj.w, obj.gy + obj.h),
      iso(obj.gx, obj.gy + obj.h)
    ];

    const g = this.add.graphics().setDepth(-998);
    g.lineStyle(3, 0xffe9a0, 1);
    g.strokePoints(pts, true);
    this.selection = g;

    this.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0.35 },
      duration: 450,
      yoyo: true,
      repeat: -1
    });
  }

  clearSelection() {
    if (!this.selection) return;
    this.tweens.killTweensOf(this.selection);
    this.selection.destroy();
    this.selection = null;
  }

  // Tile outline that fades out where the player tapped
  showMarker(gx, gy) {
    const c = TLT.CONFIG;
    const p = TLT.Iso.toScreen(gx, gy);
    const hw = c.TILE_W / 2;
    const hh = c.TILE_H / 2;

    if (this.marker) {
      this.tweens.killTweensOf(this.marker);
      this.marker.destroy();
      this.marker = null;
    }

    const m = this.add.graphics({ x: p.x, y: p.y }).setDepth(-999);
    m.lineStyle(2, 0xffe9a0, 1);
    m.strokePoints([
      { x: 0, y: -hh },
      { x: hw, y: 0 },
      { x: 0, y: hh },
      { x: -hw, y: 0 }
    ], true);
    this.marker = m;

    this.tweens.add({
      targets: m,
      alpha: { from: 1, to: 0 },
      duration: 700,
      onComplete: () => {
        if (this.marker === m) this.marker = null;
        m.destroy();
      }
    });
  }
};