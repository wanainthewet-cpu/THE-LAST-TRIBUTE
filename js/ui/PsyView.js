window.TLT = window.TLT || {};

// Mind screen drawn inside the UIScene. It only displays the data it is given and sends
// 'action' (rest / sleep) to the GameScene.
TLT.PsyView = class PsyView {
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
    const btn = (cx, cy, w, h, label, size, fill, onTap) => {
      const bg = s.add.rectangle(cx, cy, w, h, fill).setStrokeStyle(2, 0xb7c6e8).setInteractive();
      const t = s.add.text(cx, cy, String(label), { fontFamily: font, fontSize: size + 'px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
      fit(t, w - 6);
      let pressed = false;
      bg.on('pointerdown', () => { pressed = true; bg.setFillStyle(0x3a486b); });
      bg.on('pointerout', () => { pressed = false; bg.setFillStyle(fill); });
      bg.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        bg.setFillStyle(fill);
        s.time.delayedCall(0, onTap);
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
      s.time.delayedCall(0, () => s.closePsy(true));
    });
    g.add(blocker);

    const bw = Math.min(W - 12, 600);
    const bh = Math.min(H - 40, 316);
    const bx = Math.round((W - bw) / 2);
    const by = 4;
    const titleH = 34;

    box(bx, by, bw, bh, 0x2c3550, 0x8fa3cc).setInteractive();
    box(bx, by, bw, titleH, 0x161b2b);
    box(bx, by + titleH - 2, bw, 2, 0x7f93bf);
    txt(bx + 10, by + 9, data ? data.title : 'MIND & MORALE', 14, '#ffe9a0', true);
    btn(bx + bw - 44, by + titleH / 2, 76, 28, 'CLOSE', 12, 0x8f3a3a, () => s.closePsy(true));

    if (!data) {
      txt(bx + bw / 2 - 30, by + bh / 2, 'Loading...', 14, '#cfe0ff', true);
      return;
    }

    const y0 = by + titleH + 6;
    const ah = by + bh - 6 - y0;
    const lw = Math.floor((bw - 24) * 0.55);
    const dx = bx + 8 + lw + 8;
    const dw = bx + bw - 8 - dx;
    box(bx + 8, y0, lw, ah, 0x1d2236, 0x4a5a85);
    box(dx, y0, dw, ah, 0x1d2236, 0x8fa3cc);

    // ----- bars -----
    const pitch = Math.min(31, Math.floor((ah - 8) / data.rows.length));
    const nameW = 78;
    const labW = 88;
    const barX = bx + 14 + nameW;
    const barW = lw - 12 - nameW - labW - 4;
    data.rows.forEach((r, i) => {
      const ry = y0 + 6 + i * pitch;
      const t = txt(bx + 14, ry + 4, r.name, 10, '#ffe9a0', true);
      fit(t, nameW - 4);
      box(barX, ry + 2, barW, pitch - 8, 0x14182a, 0x4a5a85);
      const fw = Math.round((barW - 4) * Math.max(0, Math.min(1, r.v / 100)));
      if (fw > 0) box(barX + 2, ry + 4, fw, pitch - 12, Number('0x' + r.color.slice(1)));
      const lt = txt(bx + 8 + lw - 6, ry + 4, r.label, 10, r.color, true);
      lt.setX(bx + 8 + lw - 6 - Math.min(lt.width, labW));
      fit(lt, labW);
    });

    // ----- explanation -----
    let y = y0 + 6;
    data.lines.forEach((l) => {
      const t = txt(dx + 8, y, l.t, 10, l.c, !!l.b, dw - 16);
      y += t.height + 3;
    });
    if (data.log && data.log.length) {
      y += 2;
      txt(dx + 8, y, 'RECENT', 9, '#ffe9a0', true);
      y += 11;
      data.log.forEach((l) => {
        const t = txt(dx + 8, y, l, 9, '#8a93ad', false, dw - 16);
        y += t.height + 1;
      });
    }

    const ay = y0 + ah - 20;
    const hw = (dw - 24) / 2;
    btn(dx + 8 + hw / 2, ay, hw, 28, 'REST 1H', 11, 0x3f8a4a, () => { s.closePsy(true); s.game.events.emit('tlt-sim-cmd', 'action', 'rest'); });
    btn(dx + 16 + hw + hw / 2, ay, hw, 28, 'SLEEP', 11, 0x4a6a9a, () => { s.closePsy(true); s.game.events.emit('tlt-sim-cmd', 'action', 'sleep'); });
  }
};
