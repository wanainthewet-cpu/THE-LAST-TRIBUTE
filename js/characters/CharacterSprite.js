window.TLT = window.TLT || {};

// Draws a modular pixel-art character (16x30) in code from appearance data.
// Textures are cached by appearance, so each look is built only once.
TLT.CharacterSprite = (function () {
  const W = 16;
  const H = 30;

  function shade(c, f) {
    const r = Math.min(255, Math.floor(((c >> 16) & 255) * f));
    const g = Math.min(255, Math.floor(((c >> 8) & 255) * f));
    const b = Math.min(255, Math.floor((c & 255) * f));
    return (r << 16) | (g << 8) | b;
  }

  function pick(list, id) {
    for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }

  function key(a) {
    return 'chr-' + [a.hairstyle, a.hairColor, a.skinTone, a.face, a.bodyType, a.height, a.clothing].join('-');
  }

  function draw(g, a) {
    const A = TLT.Appearance;
    const skin = pick(A.skinTones, a.skinTone).color;
    const hair = pick(A.hairColors, a.hairColor).color;
    const cl = pick(A.clothing, a.clothing);
    const px = function (c, x, y, w, h) { g.fillStyle(c, 1); g.fillRect(x, y, w, h); };

    const legLen = { short: 5, medium: 8, tall: 11 }[a.height] || 8;
    const tw = { slim: 6, average: 8, broad: 10 }[a.bodyType] || 8;
    const lw = { slim: 2, average: 3, broad: 4 }[a.bodyType] || 3;
    const aw = a.bodyType === 'broad' ? 2 : 1;

    const total = 7 + 8 + legLen;   // head + torso + legs
    const hy = H - total;           // head top
    const hx = 4;
    const ty = hy + 7;              // torso top
    const tx = 8 - tw / 2;
    const ly = ty + 8;              // legs top
    const style = cl.style;

    // Legs and shoes
    const legColor = style === 'skirt' ? skin : cl.bottom;
    px(legColor, 8 - lw, ly, lw, legLen - 2);
    px(shade(legColor, 0.85), 8, ly, lw, legLen - 2);
    px(0x1b1b1b, 8 - lw, ly + legLen - 2, lw, 2);
    px(0x1b1b1b, 8, ly + legLen - 2, lw, 2);

    // Torso and clothing details
    px(cl.top, tx, ty, tw, 8);
    if (style === 'skirt') {
      px(cl.bottom, tx - 1, ly, tw + 2, 4);
    } else if (style === 'long') {
      px(cl.top, tx - 1, ly, tw + 2, 4);
      px(shade(cl.top, 0.7), 8, ty + 1, 1, 11);
    } else if (style === 'overalls') {
      px(cl.bottom, 6, ty + 3, 4, 5);
      px(cl.bottom, 6, ty, 1, 3);
      px(cl.bottom, 9, ty, 1, 3);
    } else if (style === 'patched') {
      px(0x6b7a5a, tx + 1, ty + 2, 2, 2);
      px(0x7a4a4a, tx + tw - 3, ty + 5, 2, 2);
    }
    if (style === 'basic') px(0x3a2a1a, tx, ty + 7, tw, 1);

    // Arms
    const sleeve = style === 'long' ? 7 : 4;
    px(cl.top, tx - aw, ty, aw, sleeve);
    px(skin, tx - aw, ty + sleeve, aw, 7 - sleeve);
    px(cl.top, tx + tw, ty, aw, sleeve);
    px(skin, tx + tw, ty + sleeve, aw, 7 - sleeve);

    // Head and face
    px(skin, hx, hy, 8, 7);
    px(0x222222, hx + 2, hy + 3, 1, 1);
    px(0x222222, hx + 5, hy + 3, 1, 1);
    px(shade(skin, 0.65), hx + 3, hy + 5, 2, 1);
    if (a.face === 'brows') {
      px(shade(hair, 0.8), hx + 1, hy + 2, 3, 1);
      px(shade(hair, 0.8), hx + 4, hy + 2, 3, 1);
    } else if (a.face === 'freckled') {
      [[1, 4], [2, 5], [5, 4], [6, 5]].forEach(function (p) {
        px(shade(skin, 0.75), hx + p[0], hy + p[1], 1, 1);
      });
    } else if (a.face === 'scarred') {
      px(0xb85a5a, hx + 6, hy + 2, 1, 3);
    }

    // Hair
    const hd = shade(hair, 0.78);
    const hs = a.hairstyle;
    if (hs === 'short' || hs === 'long' || hs === 'ponytail' || hs === 'braid') {
      px(hair, hx, hy, 8, 2);
      px(hair, hx, hy + 2, 1, 2);
      px(hair, hx + 7, hy + 2, 1, 2);
      px(hd, hx + 2, hy + 1, 2, 1);
    }
    if (hs === 'long') {
      px(hair, hx - 1, hy + 1, 1, 9);
      px(hair, hx + 8, hy + 1, 1, 9);
    } else if (hs === 'ponytail') {
      px(hair, hx + 8, hy + 2, 1, 2);
      px(hair, hx + 9, hy + 3, 1, 5);
    } else if (hs === 'braid') {
      px(hair, hx - 1, hy + 2, 1, 10);
      for (let i = 0; i < 5; i++) px(hd, hx - 1, hy + 3 + i * 2, 1, 1);
    } else if (hs === 'buzz') {
      const b = shade(hair, 0.9);
      px(b, hx, hy, 8, 1);
      px(b, hx, hy + 1, 1, 1);
      px(b, hx + 7, hy + 1, 1, 1);
    } else if (hs === 'mohawk') {
      px(hair, hx + 3, hy - 2, 2, 4);
      px(hd, hx + 3, hy + 1, 2, 1);
    }
  }

  return {
    W: W,
    H: H,
    key: key,
    // Returns the texture key, building the texture if needed
    ensure: function (scene, a) {
      const k = key(a);
      if (!scene.textures.exists(k)) {
        const g = scene.make.graphics({ x: 0, y: 0, add: false });
        draw(g, a);
        g.generateTexture(k, W, H);
        g.destroy();
      }
      return k;
    }
  };
})();
