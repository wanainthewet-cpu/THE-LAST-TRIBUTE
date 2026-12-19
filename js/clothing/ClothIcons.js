window.TLT = window.TLT || {};

// Icons for clothing items, drawn in code (wraps the existing icon builder).
(function () {
  const extra = {
    basic_cap: function (px) { px(0x4a78a8, 3, 5, 9, 4); px(0x6a98c8, 4, 5, 3, 1); px(0x3a5a88, 3, 8, 9, 1); px(0x3a5a88, 10, 9, 5, 1); },
    warm_hat: function (px) { px(0xb04a3a, 3, 5, 10, 6); px(0xd06a5a, 4, 6, 3, 1); px(0xe8e0d0, 3, 10, 10, 2); px(0xe8e0d0, 7, 2, 3, 3); },
    basic_shirt: function (px) { px(0x6a8a5a, 3, 4, 10, 9); px(0x6a8a5a, 1, 4, 2, 4); px(0x6a8a5a, 13, 4, 2, 4); px(0x4a6a3a, 6, 4, 4, 1); },
    thick_shirt: function (px) { px(0xa07a4a, 3, 4, 10, 9); px(0xa07a4a, 1, 4, 2, 7); px(0xa07a4a, 13, 4, 2, 7); px(0x7a5a30, 3, 8, 10, 1); px(0x7a5a30, 6, 4, 4, 1); },
    jacket: function (px) { px(0x4a5a6a, 3, 3, 10, 11); px(0x4a5a6a, 1, 4, 2, 8); px(0x4a5a6a, 13, 4, 2, 8); px(0xc0c0c8, 8, 3, 1, 11); px(0x3a4a5a, 4, 10, 3, 2); },
    raincoat: function (px) { px(0xe0b830, 3, 3, 10, 12); px(0xe0b830, 1, 4, 2, 9); px(0xe0b830, 13, 4, 2, 9); px(0xc09820, 5, 2, 6, 3); px(0x8a6a10, 8, 5, 1, 9); },
    basic_pants: function (px) { px(0x4a5a7a, 4, 3, 8, 3); px(0x4a5a7a, 4, 6, 3, 8); px(0x4a5a7a, 9, 6, 3, 8); px(0x3a4a6a, 4, 3, 8, 1); },
    thick_pants: function (px) { px(0x6a5a3a, 4, 3, 8, 3); px(0x6a5a3a, 4, 6, 3, 8); px(0x6a5a3a, 9, 6, 3, 8); px(0x4a3a22, 4, 9, 3, 1); px(0x4a3a22, 9, 9, 3, 1); },
    basic_shoes: function (px) { px(0x5a4a3a, 2, 8, 5, 4); px(0x5a4a3a, 9, 8, 5, 4); px(0x2a2018, 2, 12, 6, 1); px(0x2a2018, 9, 12, 6, 1); },
    boots: function (px) { px(0x5a3a22, 3, 3, 4, 10); px(0x5a3a22, 9, 3, 4, 10); px(0x8a6a42, 3, 3, 4, 2); px(0x8a6a42, 9, 3, 4, 2); px(0x2a2018, 2, 12, 6, 2); px(0x2a2018, 8, 12, 6, 2); },
    gloves: function (px) { px(0xc9a35a, 3, 6, 4, 7); px(0xc9a35a, 9, 6, 4, 7); px(0x8a6a30, 3, 5, 4, 1); px(0x8a6a30, 9, 5, 4, 1); px(0xe0c080, 4, 8, 1, 3); },
    sewing_needle: function (px) {
      for (let i = 0; i < 9; i++) px(0xd0d4dc, 3 + i, 12 - i, 1, 1);
      px(0x8a8a94, 11, 3, 2, 1); px(0xe8e8f0, 12, 2, 1, 1);
    },
    thread: function (px) { px(0xc9a35a, 4, 3, 8, 2); px(0xc9a35a, 4, 11, 8, 2); px(0xc03040, 5, 5, 6, 6); px(0xe05060, 6, 6, 2, 4); },
    fabric_scraps: function (px) { px(0x9a7ab0, 3, 5, 7, 6); px(0x7a9ab0, 7, 8, 6, 5); px(0x6a5a8a, 3, 10, 2, 1); px(0xb09ac8, 4, 6, 3, 1); }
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