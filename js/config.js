window.TLT = window.TLT || {};

TLT.CONFIG = {
  VERSION: '0.14.0',
  TILE_W: 64,        // isometric tile width in pixels
  TILE_H: 32,        // isometric tile height in pixels
  MAP_SIZE: 12,      // test arena is MAP_SIZE x MAP_SIZE tiles
  EDGE_DEPTH: 14,    // thickness of the ground slab edge
  PLAYER_SPEED: 3    // tiles per second
};

TLT.Layout = {
  // Set by GameScene while a simulation is running (needs a taller panel)
  simMode: false,

  // Height of the bottom UI panel, shared by all scenes
  panelHeight(viewHeight) {
    if (TLT.Layout.simMode) {
      return Math.round(Math.min(136, Math.max(112, viewHeight * 0.36)));
    }
    return Math.round(Math.min(120, Math.max(72, viewHeight * 0.26)));
  }
};
