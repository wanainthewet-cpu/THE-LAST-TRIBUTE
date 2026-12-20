window.TLT = window.TLT || {};

// Shared look for the redesigned interface: rounded panels, pills and buttons.
TLT.Theme = (function () {
  const FONT = '"Courier New", monospace';
  const C = { panel: 0x2c3550, edge: 0x8fa3cc, dark: 0x161b2b, field: 0x1d2236, btn: 0x56688f, btnDn: 0x3a486b,
    gold: 0xb8902c, good: 0x3f8a4a, danger: 0x8f3a3a, off: 0x363c52 };

  function panel(g, x, y, w, h, r) {
    g.fillStyle(0x000000, 0.35); g.fillRoundedRect(x + 2, y + 4, w, h, r);
    g.fillStyle(C.panel, 0.98); g.fillRoundedRect(x, y, w, h, r);
    g.fillStyle(0xffffff, 0.08); g.fillRoundedRect(x + 3, y + 3, w - 6, Math.max(6, h * 0.14), Math.max(2, r - 3));
    g.lineStyle(2, C.edge, 1); g.strokeRoundedRect(x, y, w, h, r);
  }

  function pill(g, x, y, w, h) {
    g.fillStyle(0x000000, 0.3); g.fillRoundedRect(x + 1, y + 2, w, h, h / 2);
    g.fillStyle(C.dark, 0.82); g.fillRoundedRect(x, y, w, h, h / 2);
    g.lineStyle(1, C.edge, 0.9); g.strokeRoundedRect(x, y, w, h, h / 2);
  }

  // Rounded touch button. Fires on release, only if the press started on it.
  function button(scene, parent, cx, cy, w, h, label, size, o) {
    o = o || {};
    const pad = o.pad === undefined ? 8 : o.pad;
    const g = scene.add.graphics();
    const txt = scene.add.text(cx, cy, String(label), { fontFamily: FONT, fontSize: size + 'px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
    const hit = scene.add.rectangle(cx, cy, w, h, 0x000000, 0.01).setInteractive();
    const b = { g: g, txt: txt, hit: hit, fill: o.fill === undefined ? C.btn : o.fill, enabled: o.enabled !== false, pressed: false };
    const r = o.r || Math.min(9, h / 2);

    b.fit = function () { txt.setScale(1); if (txt.width > w - pad) txt.setScale((w - pad) / txt.width); };
    b.setLabel = function (s) { txt.setText(String(s)); b.fit(); };
    b.setVisible = function (v) { g.setVisible(v); txt.setVisible(v); hit.setVisible(v); };
    b.draw = function () {
      const f = !b.enabled ? C.off : (b.pressed ? C.btnDn : b.fill);
      g.clear();
      g.fillStyle(0x000000, 0.35); g.fillRoundedRect(cx - w / 2 + 1, cy - h / 2 + 2, w, h, r);
      g.fillStyle(f, 1); g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, r);
      g.fillStyle(0xffffff, 0.13); g.fillRoundedRect(cx - w / 2 + 2, cy - h / 2 + 2, w - 4, Math.max(4, h / 2 - 2), Math.max(2, r - 2));
      g.lineStyle(2, b.enabled ? 0xb7c6e8 : 0x5a6178, 1); g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, r);
      txt.setColor(b.enabled ? '#ffffff' : '#8a93ad');
    };
    hit.on('pointerdown', function () { b.pressed = true; b.draw(); });
    hit.on('pointerout', function () { b.pressed = false; b.draw(); });
    hit.on('pointerup', function () {
      if (!b.pressed) return;
      b.pressed = false;
      b.draw();
      scene.time.delayedCall(0, function () {
        if (b.enabled) { if (o.onTap) o.onTap(); } else if (o.onOff) o.onOff();
      });
    });
    b.fit();
    b.draw();
    parent.add([g, txt, hit]);
    return b;
  }

  return { FONT: FONT, C: C, panel: panel, pill: pill, button: button };
})();