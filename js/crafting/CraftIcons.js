window.TLT = window.TLT || {};

(function () {
  const extra = {
    stone_knife: function (px) {
      px(0x5a3b22, 2, 10, 5, 3);
      px(0x3a2412, 2, 12, 5, 1);
      px(0x8f8f9a, 7, 7, 3, 4);
      px(0x6e6e78, 9, 5, 3, 4);
      px(0xb0b0bc, 11, 4, 2, 3);
      px(0xc9a35a, 6, 10, 2, 1);
    },
    stone_axe: function (px) {
      px(0x7a5230, 7, 2, 2, 12);
      px(0x5a3b22, 7, 12, 2, 2);
      px(0x6e6e78, 3, 2, 6, 5);
      px(0x8f8f9a, 4, 3, 3, 2);
      px(0x4e4e58, 3, 6, 6, 1);
      px(0xc9a35a, 7, 7, 2, 1);
    },
    wooden_spear: function (px) {
      px(0x7a5230, 7, 4, 2, 11);
      px(0x5a3b22, 7, 12, 2, 3);
      px(0xb0b0bc, 7, 1, 2, 4);
      px(0xe0e0ea, 7, 1, 1, 2);
      px(0xc9a35a, 6, 5, 4, 1);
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
