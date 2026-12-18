window.TLT = window.TLT || {};

// Pixel-art item icons (16x16) drawn in code, so no image files are needed.
// Used for inventory rows and for items lying in the world.
TLT.ItemIcons = (function () {
  const draw = {
    canned_food: function (px) {
      px(0x8a8a94, 4, 3, 8, 1);
      px(0xb8b8c0, 4, 4, 8, 9);
      px(0xc0392b, 4, 6, 8, 4);
      px(0xf1c27d, 5, 7, 6, 1);
      px(0xe8e8f0, 5, 4, 1, 8);
      px(0x8a8a94, 4, 13, 8, 1);
    },
    water_bottle: function (px) {
      px(0x2f6fb5, 6, 1, 4, 2);
      px(0xcfe8ff, 6, 3, 4, 2);
      px(0x8cc4ee, 4, 5, 8, 9);
      px(0x3b78c4, 4, 8, 8, 6);
      px(0xffffff, 5, 6, 1, 6);
      px(0x2a5a96, 4, 14, 8, 1);
    },
    bandage: function (px) {
      px(0xf0ead8, 2, 6, 12, 5);
      px(0xd8d0b8, 2, 10, 12, 1);
      px(0xc0392b, 7, 6, 2, 5);
      px(0xffffff, 3, 7, 3, 1);
    },
    kitchen_knife: function (px) {
      px(0x5a3b22, 2, 10, 5, 3);
      px(0x3a2412, 2, 12, 5, 1);
      px(0xd0d4dc, 7, 8, 3, 3);
      px(0xd0d4dc, 9, 6, 3, 3);
      px(0xd0d4dc, 11, 4, 3, 3);
      px(0xffffff, 10, 5, 1, 2);
    },
    rope: function (px) {
      px(0xc9a35a, 3, 5, 10, 6);
      px(0x7a5a2a, 6, 7, 4, 2);
      px(0x9a7a3a, 4, 6, 1, 1);
      px(0x9a7a3a, 11, 9, 1, 1);
      px(0x9a7a3a, 8, 5, 1, 1);
      px(0xc9a35a, 11, 11, 3, 2);
    },
    small_backpack: function (px) {
      px(0x3a3f2a, 6, 2, 4, 2);
      px(0x6b7a3a, 3, 4, 10, 10);
      px(0x55632c, 3, 4, 10, 4);
      px(0x55632c, 5, 10, 6, 3);
      px(0xd8b84a, 7, 7, 2, 2);
    },
    wild_berries: function (px) {
      px(0x3f8a36, 6, 2, 4, 3);
      px(0xc0283a, 4, 6, 4, 4);
      px(0xc0283a, 8, 7, 4, 4);
      px(0xa01c2e, 6, 10, 4, 4);
      px(0xff8a96, 5, 7, 1, 1);
      px(0xff8a96, 9, 8, 1, 1);
    },
    firewood: function (px) {
      px(0x7a5230, 2, 9, 12, 4);
      px(0x8a5e38, 3, 5, 10, 4);
      px(0xc9955a, 2, 9, 2, 4);
      px(0xc9955a, 3, 5, 2, 4);
      px(0x5a3b22, 2, 12, 12, 1);
    },
    empty_bottle: function (px) {
      px(0x2f6fb5, 6, 1, 4, 2);
      px(0xdfeffa, 6, 3, 4, 2);
      px(0xc8dce8, 4, 5, 8, 9);
      px(0xeef6fc, 5, 6, 1, 6);
      px(0x8aa0b0, 4, 14, 8, 1);
    },
    wild_fruit: function (px) {
      px(0x3f8a36, 7, 1, 3, 3);
      px(0x8a5e38, 8, 3, 1, 2);
      px(0xf0a030, 4, 5, 8, 8);
      px(0xf8c860, 5, 6, 2, 2);
      px(0xd08020, 4, 11, 8, 2);
    },
    medicinal_herb: function (px) {
      px(0x3f8a36, 7, 6, 2, 8);
      px(0x5fae48, 4, 4, 4, 3);
      px(0x5fae48, 9, 3, 4, 3);
      px(0x5fae48, 5, 8, 3, 3);
      px(0x5fae48, 9, 8, 3, 3);
      px(0xa070d0, 7, 2, 2, 2);
    },
    wild_plant: function (px) {
      px(0x6a8a3a, 7, 5, 2, 9);
      px(0x8aaa4a, 4, 6, 3, 3);
      px(0x8aaa4a, 9, 4, 3, 3);
      px(0x8aaa4a, 5, 10, 3, 2);
      px(0x8aaa4a, 9, 9, 3, 2);
    },
    branch: function (px) {
      px(0x7a5230, 2, 10, 12, 3);
      px(0x5a3b22, 2, 12, 12, 1);
      px(0x8a5e38, 4, 6, 9, 3);
      px(0xc9955a, 2, 10, 2, 3);
      px(0xc9955a, 4, 6, 2, 3);
      px(0x7a5230, 10, 3, 2, 3);
    },
    stick: function (px) {
      px(0x8a6a3a, 2, 11, 12, 1);
      px(0x7a5230, 3, 8, 11, 1);
      px(0x9a7a4a, 4, 5, 9, 1);
      px(0x7a5230, 6, 2, 7, 1);
    },
    stone: function (px) {
      px(0x4e4e58, 3, 10, 10, 3);
      px(0x6e6e78, 4, 5, 8, 6);
      px(0x8f8f9a, 5, 6, 3, 2);
      px(0x4e4e58, 10, 8, 3, 4);
    },
    unknown: function (px) {
      px(0x888899, 4, 4, 8, 8);
      px(0xffffff, 7, 6, 2, 4);
    }
  };

  return {
    // Returns the texture key, building the texture on first use
    ensure: function (scene, defId) {
      const d = TLT.Items.get(defId);
      const icon = d && draw[d.icon] ? d.icon : 'unknown';
      const key = 'icon-' + icon;
      if (scene.textures.exists(key)) return key;

      const g = scene.make.graphics({ x: 0, y: 0, add: false });
      const px = function (color, x, y, w, h) {
        g.fillStyle(color, 1);
        g.fillRect(x, y, w, h);
      };
      draw[icon](px);
      g.generateTexture(key, 16, 16);
      g.destroy();
      return key;
    }
  };
})();