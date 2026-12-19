window.TLT = window.TLT || {};

// Fishing panel drawn inside the UIScene. It only displays the data it is given and sends
// 'fish-cast' to the GameScene.
TLT.FishView = class FishView {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.isOpen = false;
    this.data = null;
  }

  open(data) {
    this.isOpen = true;
    if (data) this.data = data;
    this.render();
  }

  close() {
    this.isOpen = false;
    if (this.group) { this.group.destroy(true); this.group = null; }
  }

  destroy() { this.close(); }

  update(data) {
    this.data = data;
    if (this.isOpen) this.render();
  }

  cmd(name, a, b) {
    this.scene.game.events.emit('tlt-sim-cmd', name, a, b);
  }

  render() {
    if (this.group) { this.group.destroy(true); this.group = null; }
    if (!this.isOpen) return;

    const s = this.scene;
    const W = s.scale.width;
    const H = s.scale.height;
    const font = '"Courier New", monospace';
    const data = this.data;
    const g = s.add.container(0, 0).setDepth(70);
    this.group = g;
    const r1 = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };

    const box = (x, y, w, h, fill, stroke) => {
      const o = s.add.rectangle(x + w / 2, y + h / 2, w, h, fill);
      if (stroke !== undefined) o.setStrokeStyle(2, stroke);
      g.add(o);
      return o;
    };
    const txt = (x, y, str, size, color, bold, wrap) => {
      const st = { fontFamily: font, fontSize: size + 'px', fontStyle: bold ? 'bold' : 'normal', color: color || '#cfe0ff' };
      if (wrap) st.wordWrap = { width: wrap };
      const t = s.add.text(x, y, String(str), st);
      g.add(t);
      return t;
    };
    const fit = (t, maxW) => { if (t.width > maxW) t.setScale(maxW / t.width); return t; };
    const btn = (cx, cy, w, h, label, size, fill, onTap, enabled) => {
      const on = enabled !== false;
      const base = on ? (fill || 0x56688f) : 0x363c52;
      const bg = s.add.rectangle(cx, cy, w, h, base).setStrokeStyle(2, 0xb7c6e8).setInteractive();
      const t = s.add.text(cx, cy, String(label), {
        fontFamily: font, fontSize: size + 'px', fontStyle: 'bold', color: on ? '#ffffff' : '#7f869c'
      }).setOrigin(0.5);
      fit(t, w - 6);
      let pressed = false;
      bg.on('pointerdown', () => { pressed = true; bg.setFillStyle(0x3a486b); });
      bg.on('pointerout', () => { pressed = false; bg.setFillStyle(base); });
      bg.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        bg.setFillStyle(base);
        if (on) s.time.delayedCall(0, onTap);
      });
      g.add([bg, t]);
    };

    // Full-screen blocker: a tap outside the panel closes it
    let bpressed = false;
    const blocker = s.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65).setInteractive();
    blocker.on('pointerdown', () => { bpressed = true; });
    blocker.on('pointerout', () => { bpressed = false; });
    blocker.on('pointerup', () => {
      if (!bpressed) return;
      bpressed = false;
      s.time.delayedCall(0, () => s.closeFishing(true));
    });
    g.add(blocker);

    const bw = Math.min(W - 12, 560);
    const bh = Math.min(H - 40, 300);
    const bx = Math.round((W - bw) / 2);
    const by = 4;
    const titleH = 34;

    box(bx, by, bw, bh, 0x2c3550, 0x8fa3cc).setInteractive();
    box(bx, by, bw, titleH, 0x161b2b);
    box(bx, by + titleH - 2, bw, 2, 0x7f93bf);
    fit(txt(bx + 10, by + titleH / 2 - 8, data ? data.title : 'FISHING', 14, '#ffe9a0', true), bw * 0.45);
    btn(bx + bw - 44, by + titleH / 2, 76, 28, 'CLOSE', 12, 0x8f3a3a, () => s.closeFishing(true));

    if (!data) {
      txt(bx + bw / 2 - 30, by + bh / 2, 'Loading...', 14, '#cfe0ff', true);
      return;
    }

    const rt = txt(bx + bw - 92, by + titleH / 2 - 6, 'PACK ' + r1(data.weight) + '/' + r1(data.capacity) + ' kg', 11, '#cfe0ff', true);
    rt.setX(bx + bw - 92 - Math.min(rt.width, bw * 0.28));
    fit(rt, bw * 0.28);

    const iw = bw - 20;
    let y = by + titleH + 6;
    fit(txt(bx + 10, y, data.line1, 12, '#ffe9a0', true), iw); y += 17;
    fit(txt(bx + 10, y, data.fishLine, 10, '#cfe0ff'), iw); y += 15;
    fit(txt(bx + 10, y, data.rodText, 11, data.rodOk ? '#9fe0a0' : '#ff9a8a', true), iw); y += 16;
    fit(txt(bx + 10, y, data.baitText, 11, '#cfe0ff'), iw); y += 16;
    fit(txt(bx + 10, y, data.condText, 10, data.condGood ? '#9fe0a0' : '#ffd060'), iw); y += 15;
    fit(txt(bx + 10, y, data.chanceText, 11, '#ffffff', true), iw); y += 18;

    if (data.last) {
      txt(bx + 10, y, 'Last: ' + data.last.slice(0, 160), 10, '#ffe9a0', false, iw);
    }

    // buttons: row 1 with bait, row 2 without
    const rowB = by + bh - 24;
    const rowA = rowB - 40;
    const cw = (bw - 8 * 3) / 2;
    const xl = bx + 8 + cw / 2;
    const xr = bx + 8 + cw + 8 + cw / 2;
    const okB = !data.reasonBait;
    const okP = !data.reasonPlain;
    btn(xl, rowA, cw, 34, 'CAST + BAIT', 13, 0x3f8a4a, () => this.cmd('fish-cast', 'bait', 1), okB);
    btn(xr, rowA, cw, 34, 'CAST x3 + BAIT', 13, 0x3f8a4a, () => this.cmd('fish-cast', 'bait', 3), okB);
    btn(xl, rowB, cw, 34, 'CAST (NO BAIT)', 13, 0x4a6a9a, () => this.cmd('fish-cast', 'plain', 1), okP);
    btn(xr, rowB, cw, 34, 'CAST x3 (NO BAIT)', 13, 0x4a6a9a, () => this.cmd('fish-cast', 'plain', 3), okP);

    // why a cast is unavailable
    const why = (!okB && !okP) ? data.reasonBait : (!okB ? data.reasonBait : (!okP ? data.reasonPlain : null));
    if (why) fit(txt(bx + 10, rowA - 34, why, 10, '#ff9a8a', true), iw);
  }
};