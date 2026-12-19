window.TLT = window.TLT || {};

// Icons for the fishing items, drawn in code (wraps the existing icon builder).
(function () {
  const extra = {
    fish_trout: function (px) {
      px(0x6f8f7f, 3, 6, 9, 5); px(0xd8e0d0, 4, 10, 7, 1); px(0xe08a90, 4, 8, 8, 1);
      px(0x5a7a6a, 1, 5, 2, 7); px(0x7fa090, 11, 6, 3, 4); px(0x111111, 12, 7, 1, 1);
      px(0x5a7a6a, 6, 4, 3, 2); px(0x3a5a4a, 4, 7, 1, 1); px(0x3a5a4a, 7, 7, 1, 1);
    },
    fish_bass: function (px) {
      px(0x5a7a3a, 2, 5, 11, 6); px(0xd0d8a0, 3, 10, 9, 2); px(0x3a5a22, 3, 7, 9, 1);
      px(0x4a6a2a, 1, 4, 2, 8); px(0x6a8a4a, 12, 5, 2, 5); px(0x111111, 12, 7, 1, 1); px(0x3a5a22, 5, 3, 5, 2);
    },
    fish_catfish: function (px) {
      px(0x5a5a64, 2, 6, 11, 5); px(0x7a7a84, 3, 6, 8, 2); px(0x44444e, 1, 5, 2, 7);
      px(0x6a6a74, 12, 6, 3, 5); px(0x111111, 13, 7, 1, 1); px(0xc0c0c8, 14, 9, 1, 3); px(0xc0c0c8, 12, 11, 2, 1);
    },
    fish_small_fish: function (px) {
      px(0xc8d4dc, 4, 7, 7, 3); px(0xe8f0f4, 5, 7, 5, 1); px(0xa8b4bc, 2, 6, 2, 5);
      px(0xc8d4dc, 11, 7, 2, 3); px(0x111111, 11, 8, 1, 1);
    },
    spoiled_fish: function (px) {
      px(0x7a8a5a, 3, 6, 9, 5); px(0x5a6a3a, 4, 10, 7, 1); px(0x4a5a2a, 1, 5, 2, 7);
      px(0x222222, 11, 7, 1, 1); px(0x222222, 12, 8, 1, 1); px(0xa8c060, 6, 7, 2, 2);
    },
    fishing_rod: function (px) {
      px(0x7a5230, 2, 13, 2, 2); px(0x7a5230, 4, 11, 2, 2); px(0x7a5230, 6, 9, 2, 2); px(0x7a5230, 8, 7, 2, 2);
      px(0x8a6a3a, 10, 5, 2, 2); px(0x8a6a3a, 12, 3, 2, 2); px(0xdddddd, 14, 3, 1, 7); px(0xb0b0bc, 13, 10, 2, 1);
    },
    improvised_rod: function (px) {
      px(0x5a3b22, 2, 13, 3, 2); px(0x5a3b22, 4, 11, 3, 2); px(0x6a4a2a, 6, 9, 2, 2); px(0x6a4a2a, 8, 7, 2, 2);
      px(0x6a4a2a, 10, 5, 2, 2); px(0x7a5a3a, 12, 3, 2, 2); px(0xb0a070, 14, 3, 1, 6); px(0x8a8a60, 14, 9, 1, 1);
    },
    fishing_line: function (px) {
      px(0xe8e0c8, 4, 4, 8, 1); px(0xe8e0c8, 4, 11, 8, 1); px(0xe8e0c8, 3, 5, 1, 6); px(0xe8e0c8, 12, 5, 1, 6);
      px(0xc8c0a8, 5, 6, 6, 1); px(0xc8c0a8, 5, 9, 6, 1); px(0xe8e0c8, 6, 7, 4, 2);
    },
    fishing_hook: function (px) {
      px(0xb0b0bc, 7, 2, 1, 8); px(0xb0b0bc, 5, 10, 3, 1); px(0xb0b0bc, 4, 8, 1, 2); px(0xd8d8e0, 8, 2, 1, 2);
    },
    fishing_bait: function (px) {
      px(0xd8808a, 4, 6, 6, 2); px(0xd8808a, 8, 8, 4, 2); px(0xb86070, 5, 10, 5, 2); px(0x6a4a2a, 2, 12, 12, 2);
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