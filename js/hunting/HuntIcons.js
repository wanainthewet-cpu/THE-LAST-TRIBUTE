window.TLT = window.TLT || {};

// Icons for the new hunting items, drawn in code (wraps the existing icon builder).
(function () {
  const extra = {
    raw_venison: function (px) {
      px(0xa02a2a, 3, 5, 10, 8); px(0xc04848, 4, 6, 6, 3); px(0xe8d8c0, 11, 4, 3, 3);
      px(0xf0e8d8, 12, 3, 2, 1); px(0x7a1818, 3, 12, 10, 1);
    },
    raw_rabbit_meat: function (px) {
      px(0xd06a6a, 4, 6, 8, 6); px(0xe89090, 5, 7, 4, 2); px(0xf0e8d8, 11, 7, 2, 2); px(0xa04848, 4, 11, 8, 1);
    },
    raw_wolf_meat: function (px) {
      px(0x8a1c28, 3, 5, 10, 8); px(0xa83040, 4, 6, 6, 3); px(0xe8d8c0, 11, 5, 3, 3); px(0x5a1018, 3, 12, 10, 1);
    },
    raw_bird_meat: function (px) {
      px(0xe0a090, 4, 4, 7, 7); px(0xf0c0b0, 5, 5, 3, 2); px(0xf0e8d8, 10, 9, 2, 4); px(0xf0e8d8, 11, 12, 3, 2);
    },
    animal_hide: function (px) {
      px(0x8a5e38, 2, 4, 12, 9); px(0xa87848, 4, 5, 8, 6); px(0x6a4426, 2, 4, 2, 2); px(0x6a4426, 12, 4, 2, 2);
      px(0x6a4426, 2, 11, 2, 2); px(0x6a4426, 12, 11, 2, 2);
    },
    small_hide: function (px) {
      px(0xb8a890, 4, 5, 8, 6); px(0xd8ccb8, 5, 6, 5, 3); px(0x8a7a62, 4, 5, 1, 1); px(0x8a7a62, 11, 10, 1, 1);
    },
    wolf_hide: function (px) {
      px(0x5a5a64, 2, 4, 12, 9); px(0x7a7a84, 4, 5, 8, 6); px(0x44444e, 2, 4, 2, 2); px(0x44444e, 12, 4, 2, 2);
      px(0x9a9aa6, 6, 7, 4, 2);
    },
    bone: function (px) {
      px(0xece4d0, 5, 6, 6, 4); px(0xece4d0, 3, 5, 3, 3); px(0xece4d0, 3, 9, 3, 3);
      px(0xece4d0, 10, 5, 3, 3); px(0xece4d0, 10, 9, 3, 3); px(0xc8c0a8, 6, 9, 4, 1);
    },
    wolf_tooth: function (px) {
      px(0xf4f0e0, 6, 3, 4, 3); px(0xf4f0e0, 7, 6, 2, 4); px(0xf4f0e0, 7, 10, 1, 2); px(0xc8c0a8, 9, 4, 1, 4);
    },
    feather: function (px) {
      px(0x4a78c8, 8, 2, 3, 9); px(0x3a5a9a, 6, 5, 3, 6); px(0x8ab0e8, 9, 3, 1, 5);
      px(0xe8e0d0, 7, 11, 1, 3); px(0xe8e0d0, 8, 13, 1, 2);
    },
    spoiled_meat: function (px) {
      px(0x5a6a3a, 3, 5, 10, 8); px(0x7a8a4a, 4, 6, 6, 3); px(0x3a4a28, 3, 12, 10, 1);
      px(0x222222, 10, 4, 1, 1); px(0x222222, 12, 3, 1, 1); px(0xa8c060, 6, 8, 2, 2);
    }
  };

  const base = TLT.ItemIcons.ensure;
  TLT.ItemIcons.ensure = function (scene, defId) {
    const d = TLT.Items.get(defId);
    const icon = d && d.icon;
    if (!icon || !extra[icon]) return base.call(TLT.ItemIcons, scene, defId);

    const key = 'icon-' + icon;
    if (!scene.textures.exists(key)) {
      const g = scene.make.graphics({ x: 0, y: 0, add: false });
      const px = function (color, x, y, w, h) { g.fillStyle(color, 1); g.fillRect(x, y, w, h); };
      extra[icon](px);
      g.generateTexture(key, 16, 16);
      g.destroy();
    }
    return key;
  };
})();