window.TLT = window.TLT || {};

// Data definitions for every kind of world object.
//   kind: 'sprite' (pixel-art image) or 'flat' (drawn on the ground)
//   footprint: size in tiles; interactDistance: tiles from the object's edge
//   actions: action ids from ActionDefs (menu order)
//   variant(obj): picks which texture to show (e.g. depleted bush)
//   draw[variant](px): pixel-art drawing, px(color, x, y, w, h)
TLT.ObjectTypes = {

  tree: {
    name: 'Tree',
    kind: 'sprite',
    size: { w: 24, h: 36 },
    scale: 2,
    shadow: { w: 36, h: 14 },
    footprint: { w: 1, h: 1 },
    interactDistance: 1.0,
    actions: ['inspect', 'search'],
    initialState: function () { return {}; },
    inspectText: 'A tall pine tree with rough, sturdy bark.',
    searchTexts: [
      'You search around the roots and find nothing useful.',
      'Only pine needles and dirt at the base of the tree.',
      'You check the low branches. Nothing there.'
    ],
    variant: function () { return 'normal'; },
    draw: {
      normal: function (px) {
        px(0x5a3b22, 10, 22, 4, 14);
        px(0x3f2916, 12, 22, 2, 14);
        px(0x2f6b2a, 3, 12, 18, 10);
        px(0x2f6b2a, 6, 6, 12, 8);
        px(0x2f6b2a, 8, 1, 8, 7);
        px(0x3f8a36, 4, 12, 14, 8);
        px(0x3f8a36, 7, 6, 9, 7);
        px(0x3f8a36, 9, 2, 5, 5);
        px(0x5fae48, 6, 8, 4, 3);
        px(0x5fae48, 5, 13, 4, 3);
        px(0x5fae48, 10, 3, 3, 2);
      }
    }
  },

  bush: {
    name: 'Bush',
    kind: 'sprite',
    size: { w: 20, h: 14 },
    scale: 2,
    shadow: { w: 34, h: 12 },
    footprint: { w: 1, h: 1 },
    interactDistance: 1.0,
    actions: ['inspect', 'search', 'collect_berries', 'hide'],
    initialState: function () { return { berries: 3 }; },
    inspectText: 'A dense bush. Red berries hang between the leaves.',
    searchTexts: [
      'You rummage through the leaves. Just a few twigs.',
      'A small beetle scurries away. Nothing else.',
      'You find a bird feather. Not useful.'
    ],
    variant: function (obj) { return obj.state.berries > 0 ? 'normal' : 'empty'; },
    draw: {
      normal: function (px) {
        px(0x2f6b2a, 1, 6, 18, 8);
        px(0x2f6b2a, 4, 2, 12, 6);
        px(0x3f8a36, 2, 7, 15, 6);
        px(0x3f8a36, 5, 3, 9, 5);
        px(0x5fae48, 5, 4, 3, 2);
        px(0x5fae48, 3, 8, 3, 2);
        px(0xc0283a, 4, 9, 2, 2);
        px(0xc0283a, 9, 5, 2, 2);
        px(0xc0283a, 13, 8, 2, 2);
        px(0xc0283a, 8, 10, 2, 2);
        px(0xc0283a, 15, 11, 2, 2);
      },
      empty: function (px) {
        px(0x2f6b2a, 1, 6, 18, 8);
        px(0x2f6b2a, 4, 2, 12, 6);
        px(0x3f8a36, 2, 7, 15, 6);
        px(0x3f8a36, 5, 3, 9, 5);
        px(0x5fae48, 5, 4, 3, 2);
        px(0x5fae48, 3, 8, 3, 2);
      }
    }
  },

  rock: {
    name: 'Rock',
    kind: 'sprite',
    size: { w: 18, h: 12 },
    scale: 2,
    shadow: { w: 32, h: 12 },
    footprint: { w: 1, h: 1 },
    interactDistance: 1.0,
    actions: ['inspect', 'search'],
    initialState: function () { return {}; },
    inspectText: 'A large grey rock, cold and heavy.',
    searchTexts: [
      'You look under the rock. Only pale worms.',
      'You search the crevices. Nothing but moss.',
      'You find a sharp pebble. Not useful yet.'
    ],
    variant: function () { return 'normal'; },
    draw: {
      normal: function (px) {
        px(0x4e4e58, 1, 9, 16, 3);
        px(0x6e6e78, 2, 4, 14, 6);
        px(0x6e6e78, 5, 2, 9, 3);
        px(0x8f8f9a, 5, 3, 5, 2);
        px(0x8f8f9a, 3, 5, 4, 3);
        px(0x4e4e58, 11, 7, 5, 3);
      }
    }
  },

  woodpile: {
    name: 'Wood Pile',
    kind: 'sprite',
    size: { w: 22, h: 14 },
    scale: 2,
    shadow: { w: 38, h: 12 },
    footprint: { w: 1, h: 1 },
    interactDistance: 1.0,
    actions: ['inspect', 'collect_wood'],
    initialState: function () { return { wood: 4 }; },
    inspectText: 'A neat stack of chopped logs, left by a previous tribute.',
    searchTexts: [],
    variant: function (obj) { return obj.state.wood > 0 ? 'normal' : 'empty'; },
    draw: {
      normal: function (px) {
        px(0x7a5230, 1, 9, 20, 4);
        px(0x5a3b22, 1, 12, 20, 1);
        px(0xc9955a, 1, 9, 2, 4);
        px(0xc9955a, 19, 9, 2, 4);
        px(0x8a5e38, 3, 5, 16, 4);
        px(0xc9955a, 3, 5, 2, 4);
        px(0xc9955a, 17, 5, 2, 4);
        px(0x7a5230, 6, 1, 10, 4);
        px(0xc9955a, 6, 1, 2, 4);
        px(0xc9955a, 14, 1, 2, 4);
      },
      empty: function (px) {
        px(0x7a5230, 4, 10, 12, 3);
        px(0xc9955a, 4, 10, 2, 3);
        px(0x8a5e38, 14, 11, 5, 2);
      }
    }
  },

  river: {
    name: 'River',
    kind: 'flat',
    footprint: { w: 1, h: 1 },   // overridden per instance (opts.w / opts.h)
    interactDistance: 1.2,
    actions: ['drink', 'fish'],
    initialState: function () { return {}; },
    inspectText: 'Clear, flowing water.',
    searchTexts: [],
    createFlat: function (scene, obj) {
      const iso = function (x, y) { return TLT.Iso.toScreen(x, y); };
      const base = scene.add.graphics().setDepth(-999.5);
      const shimmer = scene.add.graphics().setDepth(-999.4);

      for (let i = 0; i < obj.w; i++) {
        for (let j = 0; j < obj.h; j++) {
          const gx = obj.gx + i;
          const gy = obj.gy + j;
          const pts = [iso(gx, gy), iso(gx + 1, gy), iso(gx + 1, gy + 1), iso(gx, gy + 1)];

          base.fillStyle(((i + j) % 2 === 0) ? 0x3b78c4 : 0x4486d2, 1);
          base.fillPoints(pts, true);
          base.lineStyle(1, 0x2a5a96, 0.6);
          base.strokePoints(pts, true);

          const c = iso(gx + 0.5, gy + 0.5);
          const k = (gx * 5 + gy * 3) % 4;
          shimmer.fillStyle(0xcfe8ff, 0.9);
          shimmer.fillRect(Math.round(c.x - 10 + k * 3), Math.round(c.y - 3), 10, 2);
          shimmer.fillRect(Math.round(c.x + 2 - k * 2), Math.round(c.y + 4), 8, 2);
        }
      }

      scene.tweens.add({
        targets: shimmer,
        alpha: { from: 0.25, to: 0.85 },
        duration: 1400,
        yoyo: true,
        repeat: -1
      });

      return [base, shimmer];
    }
  }
};