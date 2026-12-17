window.TLT = window.TLT || {};

// Shared classic-style UI pieces for the menu, creator and summary scenes.
// kit(scene, bucket) builds widgets and records every object in `bucket`
// so a scene can destroy and rebuild its whole screen cleanly.
TLT.UI = (function () {
  const FONT = '"Courier New", monospace';
  const C = {
    panel: 0x2c3550, hi: 0x7f93bf, mid: 0x4a5a85, dark: 0x161b2b, field: 0x1d2236,
    frame: 0x8fa3cc, btn: 0x56688f, btnDown: 0x3a486b, disabled: 0x363c52,
    gold: 0xb8902c, danger: 0x8f3a3a, good: 0x3f8a4a,
    goldTxt: '#ffe9a0', txt: '#cfe0ff', dim: '#8a93ad'
  };

  function kit(scene, bucket) {
    function keep(o) { bucket.push(o); return o; }

    function text(x, y, str, o) {
      o = o || {};
      const style = {
        fontFamily: FONT,
        fontSize: (o.size || 13) + 'px',
        fontStyle: o.bold ? 'bold' : 'normal',
        color: o.color || C.txt,
        align: o.align || 'left',
        lineSpacing: o.lineSpacing === undefined ? 2 : o.lineSpacing
      };
      if (o.wrap) style.wordWrap = { width: o.wrap };
      const t = scene.add.text(x, y, String(str), style)
        .setOrigin(o.ox === undefined ? 0 : o.ox, o.oy === undefined ? 0 : o.oy);
      if (o.fit && t.width > o.fit) t.setScale(o.fit / t.width);
      if (o.depth !== undefined) t.setDepth(o.depth);
      return keep(t);
    }

    // Rectangle by top-left corner
    function rect(x, y, w, h, fill, stroke) {
      const r = scene.add.rectangle(x + w / 2, y + h / 2, w, h, fill);
      if (stroke !== undefined) r.setStrokeStyle(2, stroke);
      return keep(r);
    }

    // Classic beveled panel
    function panel(x, y, w, h) {
      const g = scene.add.graphics();
      g.fillStyle(C.panel, 1);
      g.fillRect(x, y, w, h);
      g.fillStyle(C.hi, 1);
      g.fillRect(x, y, w, 2);
      g.fillStyle(C.mid, 1);
      g.fillRect(x, y + 2, w, 2);
      g.lineStyle(2, C.frame, 1);
      g.strokeRect(x, y, w, h);
      return keep(g);
    }

    // Touch button: fires on release, only if the press started on it
    function button(cx, cy, w, h, label, onTap, o) {
      o = o || {};
      const fill = o.fill === undefined ? C.btn : o.fill;
      const enabled = o.enabled !== false;
      let pressed = false;

      const bg = scene.add.rectangle(cx, cy, w, h, fill).setStrokeStyle(2, 0xb7c6e8).setInteractive();
      const txt = scene.add.text(cx, cy, String(label), {
        fontFamily: FONT, fontSize: (o.size || 13) + 'px', fontStyle: 'bold', color: '#ffffff'
      }).setOrigin(0.5);
      if (txt.width > w - 8) txt.setScale((w - 8) / txt.width);
      if (o.depth !== undefined) { bg.setDepth(o.depth); txt.setDepth(o.depth + 0.1); }

      const paint = function (down) {
        bg.setFillStyle(!enabled ? C.disabled : (down ? C.btnDown : fill));
        txt.setColor(enabled ? '#ffffff' : '#7f869c');
      };
      paint(false);

      bg.on('pointerdown', function () { pressed = true; paint(true); });
      bg.on('pointerout', function () { pressed = false; paint(false); });
      bg.on('pointerup', function () {
        if (!pressed) return;
        pressed = false;
        paint(false);
        if (enabled) onTap();
        else if (o.onDisabled) o.onDisabled();
      });

      keep(bg);
      keep(txt);
      return { bg: bg, txt: txt };
    }

    // Horizontal bar. frac is 0..1.
    function bar(x, y, w, h, frac, color) {
      rect(x, y, w, h, C.field, C.mid);
      const fw = Math.max(0, Math.round((w - 4) * Math.max(0, Math.min(1, frac))));
      if (fw > 0) rect(x + 2, y + 2, fw, h - 4, color);
    }

    // Row:  Label  [<]  value  [>]
    function arrowRow(x, y, w, h, label, value, onPrev, onNext, o) {
      o = o || {};
      const lw = o.labelW || Math.round(w * 0.3);
      const bw = Math.max(32, h);
      text(x + 4, y + h / 2, label, { size: 12, bold: true, color: C.goldTxt, oy: 0.5, fit: lw - 6 });
      button(x + lw + bw / 2, y + h / 2, bw - 2, h, '<', onPrev, { size: 16 });
      button(x + w - bw / 2, y + h / 2, bw - 2, h, '>', onNext, { size: 16 });
      const fx = x + lw + bw;
      const fw = w - lw - 2 * bw;
      rect(fx + 1, y, fw - 2, h, C.field, C.frame);
      let tx = fx + fw / 2;
      let room = fw - 12;
      if (o.swatch !== undefined) {
        rect(fx + 8, y + h / 2 - 8, 16, 16, o.swatch, 0xffffff);
        tx += 10;
        room -= 28;
      }
      text(tx, y + h / 2, value, { size: 13, color: '#ffffff', ox: 0.5, oy: 0.5, fit: room });
    }

    return { keep: keep, text: text, rect: rect, panel: panel, button: button, bar: bar, arrowRow: arrowRow };
  }

  // Short message above the bottom bar
  function toast(scene, msg, bottom) {
    const W = scene.scale.width;
    const H = scene.scale.height;
    if (scene._tltToast) {
      scene.tweens.killTweensOf(scene._tltToast);
      scene._tltToast.destroy();
      scene._tltToast = null;
    }
    const t = scene.add.text(W / 2, H - (bottom || 56), String(msg), {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', backgroundColor: '#161b2b',
      padding: { x: 10, y: 6 }, align: 'center', wordWrap: { width: Math.round(W * 0.8) }
    }).setOrigin(0.5, 1).setDepth(900);
    scene._tltToast = t;
    scene.tweens.add({
      targets: t, alpha: 0, delay: 2000, duration: 400,
      onComplete: function () {
        if (scene._tltToast === t) scene._tltToast = null;
        t.destroy();
      }
    });
  }

  // Yes/No dialog that blocks everything behind it
  function confirm(scene, msg, onYes, opts) {
    opts = opts || {};
    const W = scene.scale.width;
    const H = scene.scale.height;
    const list = [];
    const kk = kit(scene, list);
    const close = function () {
      list.forEach(function (o) { if (o && o.destroy) o.destroy(); });
    };

    list.push(scene.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65).setDepth(500).setInteractive());

    const bw = Math.min(380, W - 32);
    const bh = 140;
    const bx = (W - bw) / 2;
    const by = (H - bh) / 2;
    list.push(scene.add.rectangle(W / 2, H / 2, bw, bh, C.panel).setStrokeStyle(3, C.frame).setDepth(501));
    kk.text(W / 2, by + 40, msg, {
      size: 14, bold: true, color: '#ffffff', ox: 0.5, oy: 0.5, wrap: bw - 30, align: 'center', depth: 502
    });

    const half = (bw - 36) / 2;
    kk.button(bx + 12 + half / 2, by + bh - 30, half, 40, opts.no || 'NO', close, { depth: 502 });
    kk.button(bx + bw - 12 - half / 2, by + bh - 30, half, 40, opts.yes || 'YES',
      function () { close(); onYes(); },
      { depth: 502, fill: opts.fill === undefined ? C.danger : opts.fill });
  }

  // Text entry through the HTML box in index.html (needed for the iOS keyboard)
  function prompt(title, value, maxLen, onDone) {
    const box = document.getElementById('prompt');
    const input = document.getElementById('promptInput');
    if (!box || !input) {
      const v = window.prompt(title, value || '');
      if (v !== null) onDone(v);
      return;
    }
    document.getElementById('promptTitle').textContent = title;
    input.maxLength = maxLen;
    input.value = value || '';
    box.style.display = 'flex';

    const close = function () {
      box.style.display = 'none';
      input.blur();
    };
    document.getElementById('promptOk').onclick = function () {
      const v = input.value;
      close();
      onDone(v);
    };
    document.getElementById('promptCancel').onclick = close;
    input.onkeydown = function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('promptOk').click();
      }
    };
    try { input.focus(); input.select(); } catch (e) { /* tap the box if the keyboard stays hidden */ }
  }

  return { FONT: FONT, C: C, kit: kit, toast: toast, confirm: confirm, prompt: prompt };
})();
