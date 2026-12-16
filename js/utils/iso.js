window.TLT = window.TLT || {};

// Isometric math. Grid coordinates are continuous: tile (i, j) covers
// the area from (i, j) to (i + 1, j + 1).
TLT.Iso = {
  toScreen(gx, gy) {
    const c = TLT.CONFIG;
    return {
      x: (gx - gy) * (c.TILE_W / 2),
      y: (gx + gy) * (c.TILE_H / 2)
    };
  },

  toGrid(sx, sy) {
    const c = TLT.CONFIG;
    const a = sx / (c.TILE_W / 2);
    const b = sy / (c.TILE_H / 2);
    return {
      x: (a + b) / 2,
      y: (b - a) / 2
    };
  }
};