window.TLT = window.TLT || {};

// Harvest screen drawn inside the UIScene. It only displays the data it is given and
// sends 'harvest-do' and 'harvest-all' to the GameScene.
TLT.HarvestView = class HarvestView {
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

  cmd(name, a) {
    this.scene.game.events.emit('tlt-sim-cmd', name, a);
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
    const txt = (x, y, str, size, color, bold, ox, oy) => {
      const t = s.add.text(x, y, String(str), {
        fontFamily: font, fontSize: size + 'px', fontStyle: bold ? 'bold' : 'normal', color: color || '#cfe0ff'
      }).setOrigin(ox || 0, oy || 0);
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
      s.time.delayedCall(0, () => s.closeHarvest(true));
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
    fit(txt(bx + 10, by + titleH / 2, data ? data.title : 'REMAINS', 14, '#ffe9a0', true, 0, 0.5), bw * 0.4);
    btn(bx + bw - 44, by + titleH / 2, 76, 28, 'CLOSE', 12, 0x8f3a3a, () => s.closeHarvest(true));

    if (!data) {
      txt(bx + bw / 2, by + bh / 2, 'Loading...', 14, '#cfe0ff', true, 0.5, 0.5);
      return;
    }

    fit(txt(bx + bw - 92, by + titleH / 2, 'PACK ' + r1(data.weight) + '/' + r1(data.capacity) + ' kg', 11, '#cfe0ff', true, 1, 0.5), bw * 0.28);
    fit(txt(bx + 10, by + titleH + 6, data.line1, 12, '#ffe9a0', true), bw - 20);
    fit(txt(bx + 10, by + titleH + 22, data.line2, 10, '#8a93ad', false), bw - 20);

    const rowH = 46;
    let ry = by + titleH + 42;
    let anyOpen = false;
    data.parts.forEach((p) => {
      box(bx + 8, ry, bw - 16, rowH - 4, p.done ? 0x232a42 : 0x2a3150, p.done ? 0x3a4057 : 0x4a5a85);
      const icon = s.add.image(bx + 30, ry + (rowH - 4) / 2, TLT.ItemIcons.ensure(s, p.itemId)).setScale(2);
      if (p.done) icon.setTint(0x555566);
      g.add(icon);

      const range = p.lo === p.hi ? String(p.lo) : p.lo + '-' + p.hi;
      fit(txt(bx + 52, ry + 5, p.label + ': ' + p.itemName + ' x' + range, 12, p.done ? '#8a93ad' : '#ffffff', true), bw - 52 - 112);
      let sub = p.done ? 'Already harvested.' : p.minutes + ' min | ' + p.toolText;
      let col = p.done ? '#8a93ad' : (p.toolOk ? '#cfe0ff' : '#ff9a8a');
      if (!p.done && p.reason) { sub = p.reason; col = '#ff9a8a'; }
      fit(txt(bx + 52, ry + 24, sub, 10, col, false), bw - 52 - 112);

      const can = !p.done && !p.reason && !p.queued;
      if (can) anyOpen = true;
      btn(bx + bw - 62, ry + (rowH - 4) / 2, 92, 34, p.done ? 'DONE' : (p.queued ? 'QUEUED' : 'HARVEST'), 12, 0x3f8a4a,
        () => this.cmd('harvest-do', p.id), can);
      ry += rowH;
    });

    btn(bx + bw / 2, by + bh - 24, Math.min(240, bw - 40), 34, 'HARVEST ALL', 13, 0x3f8a4a, () => this.cmd('harvest-all'), anyOpen);
  }
};