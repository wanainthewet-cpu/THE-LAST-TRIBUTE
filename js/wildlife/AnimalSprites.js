window.TLT = window.TLT || {};

// Original pixel-art animals drawn in code (all face right; flipped when facing left).
TLT.AnimalSprites = (function () {
  const draw = {
    'animal-deer': { w: 22, h: 18, fn: function (px) {
      px(0x6a4426, 6, 12, 1, 6); px(0x6a4426, 8, 12, 1, 6);
      px(0x7a5230, 14, 12, 1, 6); px(0x7a5230, 16, 12, 1, 6);
      px(0x9a6a3a, 5, 7, 13, 6);
      px(0xc89a64, 6, 12, 11, 1);
      px(0x7a5230, 6, 6, 11, 1);
      px(0xf0f0f0, 3, 7, 2, 3);
      px(0x9a6a3a, 16, 3, 3, 6);
      px(0x9a6a3a, 18, 2, 4, 3);
      px(0xc89a64, 20, 4, 2, 1);
      px(0x222222, 20, 3, 1, 1);
      px(0x7a5230, 18, 1, 1, 2);
      px(0xd8c8a0, 17, 0, 1, 3); px(0xd8c8a0, 16, 0, 1, 1); px(0xd8c8a0, 19, 0, 1, 1);
    } },
    'animal-rabbit': { w: 12, h: 10, fn: function (px) {
      px(0xb8a890, 2, 4, 7, 5);
      px(0xd8ccb8, 3, 8, 5, 1);
      px(0xb8a890, 8, 3, 3, 4);
      px(0xb8a890, 9, 0, 1, 4); px(0xb8a890, 10, 1, 1, 3);
      px(0xe8b0b0, 9, 1, 1, 2);
      px(0x222222, 10, 4, 1, 1);
      px(0xffffff, 1, 5, 2, 2);
      px(0x8a7a62, 3, 9, 2, 1); px(0x8a7a62, 7, 9, 3, 1);
    } },
    'animal-wolf': { w: 24, h: 15, fn: function (px) {
      px(0x6a6a74, 6, 10, 1, 5); px(0x6a6a74, 8, 10, 1, 5);
      px(0x5a5a64, 15, 10, 1, 5); px(0x5a5a64, 17, 10, 1, 5);
      px(0x7a7a84, 5, 5, 14, 6);
      px(0x9a9aa6, 7, 10, 10, 1);
      px(0x5a5a64, 6, 4, 12, 1);
      px(0x5a5a64, 1, 5, 5, 3); px(0x44444e, 0, 6, 2, 2);
      px(0x7a7a84, 18, 3, 3, 6);
      px(0x7a7a84, 19, 3, 4, 4);
      px(0x9a9aa6, 22, 5, 2, 2);
      px(0x222222, 23, 5, 1, 1);
      px(0xe8d040, 21, 4, 1, 1);
      px(0x5a5a64, 19, 1, 1, 2); px(0x5a5a64, 21, 1, 1, 2);
    } },
    'animal-bird': { w: 10, h: 9, fn: function (px) {
      px(0x4a78c8, 2, 3, 6, 4);
      px(0x3a5a9a, 3, 4, 3, 2);
      px(0xe8e0d0, 3, 6, 4, 1);
      px(0x4a78c8, 6, 1, 3, 3);
      px(0xf0c030, 9, 2, 1, 1);
      px(0x111111, 8, 2, 1, 1);
      px(0x3a5a9a, 0, 5, 3, 1);
      px(0xc09040, 4, 7, 1, 2); px(0xc09040, 6, 7, 1, 2);
    } },
    'animal-bird-fly1': { w: 14, h: 10, fn: function (px) {
      px(0x4a78c8, 4, 5, 6, 3);
      px(0x4a78c8, 10, 4, 3, 3);
      px(0xf0c030, 13, 5, 1, 1);
      px(0x111111, 12, 4, 1, 1);
      px(0x3a5a9a, 3, 1, 3, 4); px(0x3a5a9a, 6, 0, 3, 5);
      px(0x3a5a9a, 1, 6, 3, 1);
    } },
    'animal-bird-fly2': { w: 14, h: 10, fn: function (px) {
      px(0x4a78c8, 4, 3, 6, 3);
      px(0x4a78c8, 10, 2, 3, 3);
      px(0xf0c030, 13, 3, 1, 1);
      px(0x111111, 12, 2, 1, 1);
      px(0x3a5a9a, 3, 6, 4, 3); px(0x3a5a9a, 7, 6, 3, 3);
      px(0x3a5a9a, 1, 4, 3, 1);
    } }
  };

  return {
    ensure: function (scene) {
      Object.keys(draw).forEach(function (key) {
        if (scene.textures.exists(key)) return;
        const d = draw[key];
        const g = scene.make.graphics({ x: 0, y: 0, add: false });
        const px = function (c, x, y, w, h) { g.fillStyle(c, 1); g.fillRect(x, y, w, h); };
        d.fn(px);
        g.generateTexture(key, d.w, d.h);
        g.destroy();
      });
    }
  };
})();