window.TLT = window.TLT || {};

// Injury screen drawn inside the UIScene. It only displays the data it is given and sends
// 'med-treat' to the GameScene.
TLT.MedView = class MedView {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.isOpen = false;
    this.data = null;
    this.sel = null;
    this.page = 0;
  }

  open(data) {
    this.isOpen = true;
    if (data) this.data = data;
    this.page = 0;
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
      s.time.delayedCall(0, () => s.closeMed(true));
    });
    g.add(blocker);

    const bw = Math.min(W - 12, 610);
    const bh = Math.min(H - 40, 316);
    const bx = Math.round((W - bw) / 2);
    const by = 4;
    const titleH = 34;

    box(bx, by, bw, bh, 0x2c3550, 0x8fa3cc).setInteractive();
    box(bx, by, bw, titleH, 0x161b2b);
    box(bx, by + titleH - 2, bw, 2, 0x7f93bf);
    txt(bx + 10, by + 9, data ? data.title : 'INJURIES & HEALTH', 14, '#ffe9a0', true);
    btn(bx + bw - 44, by + titleH / 2, 76, 28, 'CLOSE', 12, 0x8f3a3a, () => s.closeMed(true));

    if (!data) {
      txt(bx + bw / 2 - 30, by + bh / 2, 'Loading...', 14, '#cfe0ff', true);
      return;
    }

    // ----- summary -----
    const sy = by + titleH + 4;
    box(bx + 8, sy, bw - 16, 48, 0x1d2236, 0x4a5a85);
    fit(txt(bx + 14, sy + 4, 'HEALTH ' + data.health + '/100   PAIN ' + data.painLabel.toUpperCase() +
      '   BLOOD LOSS ' + data.bloodLoss + '%', 12, data.sumColor, true), bw - 28);
    fit(txt(bx + 14, sy + 20, 'Bleeding: ' + data.bleedLabel + '   Infection: ' + data.infLabel + '   Injuries: ' + data.count,
      10, '#cfe0ff'), bw - 28);
    fit(txt(bx + 14, sy + 34, data.warn || 'Rest, food and water speed recovery.', 10, data.warn ? '#ffd060' : '#8a93ad', !!data.warn), bw - 28);

    // ----- layout -----
    const y0 = sy + 54;
    const ah = by + bh - 6 - y0;
    const lw = Math.floor((bw - 24) * 0.42);
    const dx = bx + 8 + lw + 8;
    const dw = bx + bw - 8 - dx;
    box(bx + 8, y0, lw, ah, 0x1d2236, 0x4a5a85);
    box(dx, y0, dw, ah, 0x1d2236, 0x8fa3cc);

    const list = data.list;
    if (!list.length) {
      txt(bx + 16, y0 + 10, 'No injuries.', 12, '#9fe0a0', true);
      txt(dx + 8, y0 + 10, 'You are in one piece.\nInjuries can come from knives,\nstones, rough ground, storms and\ncornered animals. Keep first aid\nitems in your pack.', 10, '#8a93ad', false, dw - 16);
      return;
    }

    let sel = list.find((x) => x.id === this.sel) || list[0];
    this.sel = sel.id;

    const pitch = 32;
    const rowH = 30;
    const perPage = Math.max(1, Math.floor((ah - (list.length > 5 ? 26 : 4)) / pitch));
    const pages = Math.max(1, Math.ceil(list.length / perPage));
    if (this.page >= pages) this.page = pages - 1;
    list.slice(this.page * perPage, this.page * perPage + perPage).forEach((it, k) => {
      const ry = y0 + 4 + k * pitch;
      const on = it.id === this.sel;
      const row = s.add.rectangle(bx + 8 + lw / 2, ry + rowH / 2, lw - 8, rowH, on ? 0x3a486b : 0x2a3150)
        .setStrokeStyle(2, on ? 0xffe9a0 : 0x4a5a85).setInteractive();
      let pressed = false;
      row.on('pointerdown', () => { pressed = true; });
      row.on('pointerout', () => { pressed = false; });
      row.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        s.time.delayedCall(0, () => { this.sel = it.id; this.render(); });
      });
      g.add(row);
      fit(txt(bx + 14, ry + 3, it.name + ' - ' + it.partShort, 11, '#ffffff', true), lw - 20);
      fit(txt(bx + 14, ry + 17, it.sevName + '   ' + it.tag, 9, it.tagColor, true), lw - 20);
    });
    if (pages > 1) {
      const py = y0 + ah - 14;
      btn(bx + 8 + 26, py, 44, 22, '<', 12, 0x56688f, () => { this.page -= 1; this.render(); }, this.page > 0);
      txt(bx + 8 + lw / 2 - 18, py - 6, 'PAGE ' + (this.page + 1) + '/' + pages, 10, '#cfe0ff', true);
      btn(bx + 8 + lw - 26, py, 44, 22, '>', 12, 0x56688f, () => { this.page += 1; this.render(); }, this.page < pages - 1);
    }

    // ----- details of the selected injury -----
    const OK = '#9fe0a0';
    const BAD = '#ff9a8a';
    let y = y0 + 5;
    fit(txt(dx + 8, y, sel.name + ' (' + sel.sevName + ')  -  ' + sel.partName, 12, '#ffe9a0', true), dw - 16);
    y += 16;
    fit(txt(dx + 8, y, sel.desc, 9, '#8a93ad'), dw - 16);
    y += 13;
    const line = (t, c) => { fit(txt(dx + 8, y, t, 10, c || '#cfe0ff'), dw - 16); y += 12; };
    line('Pain ' + sel.pain + '   Recovery ' + sel.prog + '%', '#cfe0ff');
    line('Bleeding: ' + sel.bleedLabel, sel.bleed > 0.4 ? BAD : OK);
    line('Infection: ' + sel.infLabel + (sel.inf ? ' (' + sel.inf + '%)' : ''), sel.inf >= 1 ? '#ffb27a' : OK);
    line('Care: ' + sel.flags, sel.flags === 'none' ? '#8a93ad' : OK);
    y += 3;

    const n = sel.treat.length;
    const room = by + bh - 20 - y;
    const tp = Math.max(22, Math.min(26, Math.floor(room / n)));
    const bwid = Math.min(132, Math.floor(dw * 0.5));
    sel.treat.forEach((t) => {
      const cy = y + tp / 2;
      btn(dx + 8 + bwid / 2, cy, bwid, tp - 3, t.label.toUpperCase() + ' ' + t.minutes + 'm', 10,
        t.queued ? 0x4a6a9a : 0x3f8a4a, () => this.cmd('med-treat', sel.id, t.tid), t.ok);
      const note = t.ok ? t.need : t.reason;
      fit(txt(dx + 8 + bwid + 6, cy - 6, note || '', 9, t.ok ? '#8a93ad' : (t.queued ? '#8ac4ff' : BAD)), dw - bwid - 22);
      y += tp;
    });
    fit(txt(dx + 8, by + bh - 16, 'Queue treatments, then CLOSE to start. Rest speeds healing.', 9, '#8a93ad'), dw - 16);
  }
};