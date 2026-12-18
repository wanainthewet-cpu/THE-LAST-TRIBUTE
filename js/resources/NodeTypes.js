window.TLT = window.TLT || {};

(function () {
  const OT = TLT.ObjectTypes;
  const act = function (rid) { return TLT.Resources.get(rid).actionId; };
  const variant = function (obj) { return (obj.node && obj.node.qty <= 0) ? 'empty' : 'normal'; };

  function sprite(o) {
    return {
      name: o.name, kind: 'sprite', size: o.size, scale: 2, shadow: o.shadow,
      footprint: { w: 1, h: 1 }, interactDistance: 1.0, resource: o.resource,
      actions: o.actions,
      initialState: function () { return {}; },
      inspectText: o.inspect, searchTexts: o.search || [],
      variant: variant, draw: o.draw
    };
  }

  // Berry bush: reuses the Phase 2 bush art
  OT.berry_bush = sprite({
    name: 'Berry Bush', resource: 'berries', size: { w: 20, h: 14 }, shadow: { w: 34, h: 12 },
    actions: ['inspect', 'search', act('berries'), 'hide'],
    inspect: 'A dense bush with red berries between the leaves.',
    search: ['You rummage through the leaves. Just a few twigs.', 'A small beetle scurries away.', 'You find a bird feather. Not useful.'],
    draw: OT.bush.draw
  });

  const crown = function (px) {
    px(0x5a3b22, 9, 15, 4, 9);
    px(0x3f2916, 11, 15, 2, 9);
    px(0x2f6b2a, 2, 8, 18, 9);
    px(0x2f6b2a, 5, 3, 12, 7);
    px(0x3f8a36, 3, 9, 15, 7);
    px(0x3f8a36, 6, 4, 9, 6);
    px(0x5fae48, 5, 6, 3, 2);
  };
  OT.fruit_plant = sprite({
    name: 'Fruit Shrub', resource: 'fruit', size: { w: 22, h: 24 }, shadow: { w: 36, h: 13 },
    actions: ['inspect', act('fruit')],
    inspect: 'A small tree with ripe orange fruit hanging from it.',
    draw: {
      normal: function (px) {
        crown(px);
        px(0xf0a030, 4, 10, 3, 3);
        px(0xf0a030, 13, 8, 3, 3);
        px(0xf0a030, 9, 13, 3, 3);
        px(0xf0a030, 16, 12, 3, 3);
        px(0xf8c860, 8, 6, 2, 2);
      },
      empty: function (px) { crown(px); }
    }
  });

  OT.herb_patch = sprite({
    name: 'Herb Patch', resource: 'herbs', size: { w: 20, h: 12 }, shadow: { w: 32, h: 11 },
    actions: ['inspect', act('herbs')],
    inspect: 'A patch of leafy herbs with small purple flowers.',
    draw: {
      normal: function (px) {
        px(0x3f8a36, 2, 6, 16, 6);
        px(0x5fae48, 3, 4, 3, 4);
        px(0x5fae48, 8, 3, 3, 5);
        px(0x5fae48, 13, 4, 3, 4);
        px(0xa070d0, 4, 2, 2, 2);
        px(0xa070d0, 9, 1, 2, 2);
        px(0xa070d0, 14, 2, 2, 2);
        px(0xd8c0f0, 9, 1, 1, 1);
      },
      empty: function (px) {
        px(0x3f8a36, 2, 8, 16, 4);
        px(0x5fae48, 5, 6, 2, 3);
        px(0x5fae48, 11, 6, 2, 3);
      }
    }
  });

  OT.plant_patch = sprite({
    name: 'Wild Plants', resource: 'plants', size: { w: 20, h: 12 }, shadow: { w: 32, h: 11 },
    actions: ['inspect', act('plants')],
    inspect: 'Ordinary green plants. You cannot tell if they are safe to eat.',
    draw: {
      normal: function (px) {
        px(0x6a8a3a, 2, 6, 16, 6);
        px(0x8aaa4a, 3, 3, 2, 5);
        px(0x8aaa4a, 7, 2, 2, 6);
        px(0x8aaa4a, 11, 3, 2, 5);
        px(0x8aaa4a, 15, 4, 2, 4);
        px(0xc8c060, 7, 1, 2, 1);
        px(0xc8c060, 11, 2, 2, 1);
      },
      empty: function (px) { px(0x6a8a3a, 2, 9, 16, 3); }
    }
  });

  OT.fallen_branches = sprite({
    name: 'Fallen Branches', resource: 'branches', size: { w: 24, h: 12 }, shadow: { w: 38, h: 11 },
    actions: ['inspect', act('branches')],
    inspect: 'Heavy branches brought down by wind.',
    draw: {
      normal: function (px) {
        px(0x5a3b22, 2, 8, 20, 3);
        px(0x7a5230, 4, 5, 16, 3);
        px(0x8a5e38, 8, 2, 12, 3);
        px(0xc9955a, 2, 8, 2, 3);
        px(0xc9955a, 4, 5, 2, 3);
        px(0xc9955a, 8, 2, 2, 3);
        px(0x5a3b22, 17, 0, 1, 3);
      },
      empty: function (px) {
        px(0x4a3a22, 5, 9, 12, 2);
        px(0x7a5230, 8, 8, 4, 1);
      }
    }
  });

  OT.stick_patch = sprite({
    name: 'Dry Sticks', resource: 'sticks', size: { w: 22, h: 12 }, shadow: { w: 34, h: 11 },
    actions: ['inspect', act('sticks')],
    inspect: 'A scatter of thin dry sticks.',
    draw: {
      normal: function (px) {
        px(0x8a6a3a, 2, 9, 16, 1);
        px(0x8a6a3a, 5, 6, 14, 1);
        px(0x7a5230, 3, 4, 10, 1);
        px(0x9a7a4a, 8, 2, 9, 1);
        px(0x7a5230, 12, 8, 8, 1);
        px(0x4a7a2a, 16, 5, 2, 2);
      },
      empty: function (px) { px(0x4a3a22, 5, 10, 8, 1); }
    }
  });

  OT.stone_pile = sprite({
    name: 'Loose Stones', resource: 'stones', size: { w: 20, h: 12 }, shadow: { w: 32, h: 11 },
    actions: ['inspect', act('stones')],
    inspect: 'A heap of hand-sized stones.',
    draw: {
      normal: function (px) {
        px(0x4e4e58, 2, 8, 16, 4);
        px(0x6e6e78, 3, 5, 6, 5);
        px(0x8f8f9a, 4, 5, 3, 2);
        px(0x7e7e88, 10, 6, 7, 5);
        px(0x9a9aa6, 11, 6, 3, 2);
        px(0x6e6e78, 7, 3, 5, 4);
      },
      empty: function (px) {
        px(0x6a5a40, 3, 9, 14, 3);
        px(0x8f8f9a, 8, 9, 2, 2);
      }
    }
  });

  // Water: the river is a water source, and a lake is a copy of it
  OT.river.resource = 'water';
  OT.lake = Object.assign({}, OT.river, {
    name: 'Lake',
    inspectText: 'A calm lake. The water is clear and cold.'
  });
})();