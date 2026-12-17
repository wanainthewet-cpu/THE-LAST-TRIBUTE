window.TLT = window.TLT || {};

// Biome definitions and the zone map laid over the existing 12x12 test arena.
// Sound settings are data only (the project has no audio yet).
TLT.Biomes = (function () {
  const defs = {
    grassland: {
      id: 'grassland', name: 'Grassland', ground: 'grass', temp: 0,
      desc: 'Open grass with little cover. Dries quickly in the sun.',
      wetRate: 1.0, dryRate: 1.0, visMod: 0, ambientFx: { shade: 0, mist: 0 },
      sound: { id: 'grass_wind', volume: 0.3 },
      palette: [0x4f8a3c, 0x5a9644, 0x477f36, 0x538f40], line: 0x2f5a24
    },
    forest: {
      id: 'forest', name: 'Forest', ground: 'soil', temp: -2,
      desc: 'Dense trees give shade and shelter from rain, but block the view.',
      wetRate: 0.8, dryRate: 0.7, visMod: -0.10, ambientFx: { shade: 0.06, mist: 0 },
      sound: { id: 'forest_birds', volume: 0.35 },
      palette: [0x2f6a30, 0x377538, 0x2a5e2b, 0x32703a], line: 0x1f4a22
    },
    lakeside: {
      id: 'lakeside', name: 'Lakeside', ground: 'mud', temp: -1,
      desc: 'Cool, damp shore where mist gathers. The ground stays wet longer.',
      wetRate: 1.2, dryRate: 0.7, visMod: -0.05, ambientFx: { shade: 0, mist: 0.10 },
      sound: { id: 'lake_water', volume: 0.35 },
      palette: [0x4a8a5a, 0x3f8a6a, 0x56967a, 0x468260], line: 0x2a5a48
    },
    riverbank: {
      id: 'riverbank', name: 'Riverbank', ground: 'mud', temp: -1,
      desc: 'Soft ground beside flowing water. Slightly cooler, with light mist.',
      wetRate: 1.2, dryRate: 0.8, visMod: -0.03, ambientFx: { shade: 0, mist: 0.06 },
      sound: { id: 'river_flow', volume: 0.4 },
      palette: [0x6a8a3c, 0x7a9446, 0x62803a, 0x728f42], line: 0x44582a
    },
    rocky: {
      id: 'rocky', name: 'Rocky Ground', ground: 'rock', temp: 1,
      desc: 'Bare stone with wide views. It holds heat and sheds water.',
      wetRate: 0.6, dryRate: 1.4, visMod: 0.05, ambientFx: { shade: 0, mist: 0 },
      sound: { id: 'rock_wind', volume: 0.3 },
      palette: [0x7a7466, 0x857e70, 0x6e685c, 0x7d776a], line: 0x4a463e
    }
  };

  const ids = Object.keys(defs);
  const N = TLT.CONFIG.MAP_SIZE;

  // First matching zone wins. Everything else is grassland.
  const zones = [
    { b: 'riverbank', x: 0, y: 2, w: 2, h: 8 },
    { b: 'lakeside', x: 0, y: 0, w: 3, h: 2 },
    { b: 'lakeside', x: 0, y: 10, w: 4, h: 2 },
    { b: 'forest', x: 2, y: 2, w: 3, h: 3 },
    { b: 'forest', x: 8, y: 0, w: 4, h: 4 },
    { b: 'forest', x: 7, y: 8, w: 3, h: 3 },
    { b: 'rocky', x: 5, y: 8, w: 7, h: 4 },
    { b: 'rocky', x: 10, y: 4, w: 2, h: 3 }
  ];

  const grid = [];
  for (let ty = 0; ty < N; ty++) {
    const row = [];
    for (let tx = 0; tx < N; tx++) {
      let id = 'grassland';
      for (let k = 0; k < zones.length; k++) {
        const z = zones[k];
        if (tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h) { id = z.b; break; }
      }
      row.push(id);
    }
    grid.push(row);
  }

  return {
    ids: ids,
    defs: defs,
    get: function (id) { return defs[id] || defs.grassland; },
    at: function (tx, ty) {
      const x = Math.max(0, Math.min(N - 1, Math.floor(tx)));
      const y = Math.max(0, Math.min(N - 1, Math.floor(ty)));
      return grid[y][x];
    }
  };
})();