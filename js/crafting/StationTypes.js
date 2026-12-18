window.TLT = window.TLT || {};

// The workbench: an ordinary world object, so taps, the menu and the queue work unchanged.
TLT.ObjectTypes.workbench = {
  name: 'Workbench',
  kind: 'sprite',
  size: { w: 28, h: 20 },
  scale: 2,
  shadow: { w: 46, h: 14 },
  footprint: { w: 1, h: 1 },
  interactDistance: 1.2,
  station: 'workbench',
  actions: ['inspect', 'use_workbench'],
  initialState: function () { return {}; },
  inspectText: 'A sturdy workbench with a saw and a hammer. Some recipes can only be crafted here.',
  searchTexts: [],
  variant: function () { return 'normal'; },
  draw: {
    normal: function (px) {
      px(0x4a3018, 3, 12, 3, 8);
      px(0x4a3018, 22, 12, 3, 8);
      px(0x6a4a2a, 5, 15, 18, 2);
      px(0x9a6a3a, 1, 8, 26, 4);
      px(0xc9955a, 1, 8, 26, 1);
      px(0x6a4426, 1, 11, 26, 1);
      px(0xb0b4bc, 4, 5, 8, 2);
      px(0x5a3b22, 3, 4, 2, 4);
      px(0x5a3b22, 16, 6, 6, 2);
      px(0x888890, 20, 4, 3, 4);
      px(0xc9955a, 12, 6, 3, 2);
    }
  }
};
