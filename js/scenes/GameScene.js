window.TLT = window.TLT || {};

TLT.GameScene = class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    const N = TLT.CONFIG.MAP_SIZE;

    this.marker = null;
    this.cameras.main.setBackgroundColor('#12101a');

    this.drawMap();
    this.player = new TLT.Player(this, N / 2, N / 2);

    this.registry.set('playerStatus', 'Idle');

    this.input.on('pointerdown', this.onTap, this);

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layout, this);
    });

    this.layout();
    this.scene.launch('UIScene');
  }

  update(time, delta) {
    this.player.update(delta);

    const status = this.player.moving ? 'Walking' : 'Idle';
    if (status !== this.registry.get('playerStatus')) {
      this.registry.set('playerStatus', status);
    }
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

  onTap(pointer) {
    const cam = this.cameras.main;

    // Ignore taps on the bottom UI panel
    if (pointer.y >= cam.height) return;

    const N = TLT.CONFIG.MAP_SIZE;
    const wp = cam.getWorldPoint(pointer.x, pointer.y);
    const grid = TLT.Iso.toGrid(wp.x, wp.y);

    // Ignore taps outside the arena
    if (grid.x < 0 || grid.y < 0 || grid.x >= N || grid.y >= N) return;

    // Snap to the center of the tapped tile
    const tx = Math.floor(grid.x) + 0.5;
    const ty = Math.floor(grid.y) + 0.5;

    this.player.setTarget(tx, ty);
    this.showMarker(tx, ty);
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