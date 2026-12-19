window.TLT = window.TLT || {};

// Icons for the medical items, drawn in code (wraps the existing icon builder).
(function () {
  const extra = {
    antiseptic: function (px) {
      px(0x2f6fb5, 6, 1, 4, 2); px(0xcfe8ff, 5, 3, 6, 2); px(0xa8d8c8, 4, 5, 8, 9); px(0xe8f8f0, 5, 6, 1, 6);
      px(0xffffff, 6, 8, 4, 2); px(0xc03040, 7, 7, 2, 4); px(0xc03040, 6, 8, 4, 2); px(0x6a9a88, 4, 14, 8, 1);
    },
    splint: function (px) {
      px(0x8a6a3a, 2, 4, 12, 2); px(0x7a5a2a, 2, 9, 12, 2); px(0x9a7a4a, 3, 6, 10, 3);
      px(0xe8e0c8, 4, 4, 1, 7); px(0xe8e0c8, 8, 4, 1, 7); px(0xe8e0c8, 12, 4, 1, 7);
    },
    herbal_poultice: function (px) {
      px(0x5a8a3a, 3, 5, 10, 7); px(0x7aaa4a, 4, 6, 4, 3); px(0x3f6a2a, 9, 8, 4, 3);
      px(0x9a7a4a, 3, 11, 10, 2); px(0xa070d0, 7, 4, 2, 2);
    },
    first_aid_kit: function (px) {
      px(0xe8e8f0, 2, 4, 12, 9); px(0xb8b8c8, 2, 4, 12, 1); px(0x888898, 6, 2, 4, 2);
      px(0xc03040, 7, 6, 2, 5); px(0xc03040, 5, 8, 6, 2); px(0x888898, 2, 12, 12, 1);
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