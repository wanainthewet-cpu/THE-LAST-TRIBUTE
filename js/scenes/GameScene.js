window.TLT = window.TLT || {};

TLT.GameScene = class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    const N = TLT.CONFIG.MAP_SIZE;
    const ev = this.game.events;

    this.marker = null;
    this.selection = null;
    this.menuObject = null;
    this.objects = [];

    this.cameras.main.setBackgroundColor('#12101a');

    // Temporary test resources (shown in the top-right counter)
    this.registry.set('berries', 0);
    this.registry.set('wood', 0);

    this.drawMap();
    this.spawnObjects();
    this.player = new TLT.Player(this, N / 2, N / 2);
    this.queue = new TLT.ActionQueue(this, this.player);

    this.registry.set('playerStatus', 'Idle');

    this.input.on('pointerdown', this.onTap, this);
    ev.on('tlt-choose-action', this.onChooseAction, this);
    ev.on('tlt-cancel-job', this.onCancelJob, this);
    ev.on('tlt-cancel-all', this.onCancelAll, this);

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layout, this);
      ev.off('tlt-choose-action', this.onChooseAction, this);
      ev.off('tlt-cancel-job', this.onCancelJob, this);
      ev.off('tlt-cancel-all', this.onCancelAll, this);
    });

    this.layout();
    this.scene.launch('UIScene');
  }

  update(time, delta) {
    this.player.update(delta);
    this.queue.update(delta);

    const p = this.player;
    const status = p.working ? 'Working'
      : p.moving ? 'Walking'
      : p.hidden ? 'Hiding'
      : 'Idle';
    if (status !== this.registry.get('playerStatus')) {
      this.registry.set('playerStatus', status);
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

    // Tap on the open menu: its own buttons handle it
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