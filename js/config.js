window.TLT = window.TLT || {};

TLT.CONFIG = {
  VERSION: '0.1.0',
  TILE_W: 64,        // isometric tile width in pixels
  TILE_H: 32,        // isometric tile height in pixels
  MAP_SIZE: 12,      // test arena is MAP_SIZE x MAP_SIZE tiles
  EDGE_DEPTH: 14,    // thickness of the ground slab edge
  PLAYER_SPEED: 3    // tiles per second
};

TLT.Layout = {
  // Height of the bottom UI panel, shared by both scenes
  panelHeight(viewHeight) {
    return Math.round(Math.min(120, Math.max(72, viewHeight * 0.26)));
  }
};