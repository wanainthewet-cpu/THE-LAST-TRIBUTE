window.TLT = window.TLT || {};

// Draws the 12x12 ground tiles. In simulation mode tiles take their biome's
// palette and darken when wet. The plain test arena keeps the original greens.
TLT.GroundLayer = class GroundLayer {
  constructor(scene, useBiomes) {
    this.scene = scene;
    this.useBiomes = !!useBiomes;
    this.key = null;
    this.g = scene.add.graphics().setDepth(-1000);
    this.draw({});
  }

  // Redraws only when the wetness (rounded to steps) changed
  update(wetMap) {
    if (!this.useBiomes) return false;
    const steps = TLT.EnvConfig.GROUND.steps;
    let key = '';
    TLT.Biomes.ids.forEach(function (id) { key += Math.round(((wetMap && wetMap[id]) || 0) * steps) + ','; });
    if (key === this.key) return false;
    this.key = key;
    this.draw(wetMap || {});
    return true;
  }

  draw(wetMap) {
    const N = TLT.CONFIG.MAP_SIZE;
    const iso = (x, y) => TLT.Iso.toScreen(x, y);
    const M = TLT.EnvMath;
    const g = this.g;
    g.clear();

    const original = [0x4f8a3c, 0x5a9644, 0x477f36, 0x538f40];

    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        let pal = original;
        let line = 0x2f5a24;
        let w = 0;
        if (this.useBiomes) {
          const b = TLT.Biomes.get(TLT.Biomes.at(i, j));
          pal = b.palette;
          line = b.line;
          w = wetMap[b.id] || 0;
        }

        let col = pal[(i * 7 + j * 13 + ((i + j) % 2) * 3) % pal.length];
        if (w > 0) {
          col = M.lerpColor(col, 0x1c3550, 0.45 * w);
          col = M.lerpColor(col, 0x000000, 0.12 * w);
        }

        const pts = [iso(i, j), iso(i + 1, j), iso(i + 1, j + 1), iso(i, j + 1)];
        g.fillStyle(col, 1);
        g.fillPoints(pts, true);
        g.lineStyle(1, line, 0.5);
        g.strokePoints(pts, true);

        // Puddle glints on very wet tiles
        if (w > 0.5 && (i * 3 + j * 5) % 4 === 0) {
          const c = iso(i + 0.5, j + 0.5);
          g.fillStyle(0x9fc8ee, 0.35 * (w - 0.4));
          g.fillRect(Math.round(c.x - 9), Math.round(c.y - 3), 12, 3);
          g.fillRect(Math.round(c.x + 1), Math.round(c.y + 3), 7, 2);
        }
      }
    }
  }

  destroy() {
    if (this.g) { this.g.destroy(); this.g = null; }
  }
};