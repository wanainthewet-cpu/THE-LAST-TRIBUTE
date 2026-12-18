window.TLT = window.TLT || {};

// Crafting screen drawn inside the UIScene. It only displays the data it is
// given and sends 'craft-do' to the GameScene.
TLT.CraftingView = class CraftingView {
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
    this.sel = null;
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
    const txt = (x, y, str, size, color, bold, ox, oy, wrap) => {
      const style = {
        fontFamily: font, fontSize: size + 'px', fontStyle: bold ? 'bold' : 'normal',
        color: color || '#cfe0ff', lineSpacing: 2
      };
      if (wrap) style.wordWrap = { width: wrap };
      const t = s.add.text(x, y, String(str), style).setOrigin(ox || 0, oy || 0);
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
      s.time.delayedCall(0, () => s.closeCrafting(true));
    });
    g.add(blocker);

    const bw = Math.min(W - 12, 620);
    const bh = Math.min(H - 40, 340);
    const bx = Math.round((W - bw) / 2);
    const by = 4;
    const titleH = 34;

    box(bx, by, bw, bh, 0x2c3550, 0x8fa3cc).setInteractive();
    box(bx, by, bw, titleH, 0x161b2b);
    box(bx, by + titleH - 2, bw, 2, 0x7f93bf);

    fit(txt(bx + 10, by + titleH / 2, data ? data.title : 'CRAFTING', 14, '#ffe9a0', true, 0, 0.5), bw * 0.4);
    btn(bx + bw - 44, by + titleH / 2, 76, 28, 'CLOSE', 12, 0x8f3a3a, () => s.closeCrafting(true));

    if (!data) {
      txt(bx + bw / 2, by + bh / 2, 'Loading...', 14, '#cfe0ff', true, 0.5, 0.5);
      return;
    }
    fit(txt(bx + bw - 92, by + titleH / 2, 'PACK ' + r1(data.weight) + '/' + r1(data.capacity) + ' kg', 11, '#cfe0ff', true, 1, 0.5), bw * 0.3);

    const cy0 = by + titleH + 6;
    const ch = by + bh - 6 - cy0;
    const lx = bx + 8;
    const lw = Math.floor((bw - 24) * 0.46);
    const rx = lx + lw + 8;
    const dw = bx + bw - 8 - rx;

    // ----- recipe list -----
    box(lx, cy0, lw, ch, 0x1d2236, 0x4a5a85);
    const list = data.recipes;
    const rowH = 30;
    const pitch = 32;
    const perPage = Math.max(1, Math.floor((ch - 34) / pitch));
    const pages = Math.max(1, Math.ceil(list.length / perPage));
    if (this.page >= pages) this.page = pages - 1;
    if (this.page < 0) this.page = 0;

    list.slice(this.page * perPage, this.page * perPage + perPage).forEach((e, i) => {
      const ry = cy0 + 4 + i * pitch;
      const selected = e.id === this.sel;
      const row = s.add.rectangle(lx + lw / 2, ry + rowH / 2, lw - 8, rowH, selected ? 0x3a486b : 0x2a3150)
        .setStrokeStyle(2, selected ? 0xffe9a0 : 0x4a5a85).setInteractive();
      let pressed = false;
      row.on('pointerdown', () => { pressed = true; });
      row.on('pointerout', () => { pressed = false; });
      row.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        s.time.delayedCall(0, () => { this.sel = e.id; this.render(); });
      });
      g.add(row);

      const icon = s.add.image(lx + 20, ry + rowH / 2, TLT.ItemIcons.ensure(s, e.resultId)).setScale(1.5);
      if (!e.known) icon.setTint(0x555566);
      g.add(icon);

      fit(txt(lx + 38, ry + 3, e.known ? e.name : e.name + ' (locked)', 12, e.known ? '#ffffff' : '#8a93ad', true), lw - 48);
      let sub = e.known ? (e.canCraft ? 'READY' : e.reason) : 'LOCKED';
      if (e.queued) sub = 'Queued x' + e.queued + '  ' + sub;
      fit(txt(lx + 38, ry + 17, sub, 9, e.known && e.canCraft ? '#9be39b' : (e.known ? '#ff9a8a' : '#8a93ad')), lw - 48);
    });

    if (pages > 1) {
      const py = cy0 + ch - 16;
      btn(lx + 28, py, 44, 24, '<', 14, 0x56688f, () => { this.page -= 1; this.render(); }, this.page > 0);
      txt(lx + lw / 2, py, 'PAGE ' + (this.page + 1) + '/' + pages, 11, '#cfe0ff', true, 0.5, 0.5);
      btn(lx + lw - 28, py, 44, 24, '>', 14, 0x56688f, () => { this.page += 1; this.render(); }, this.page < pages - 1);
    }

    // ----- details -----
    box(rx, cy0, dw, ch, 0x1d2236, 0x8fa3cc);
    const e = this.sel ? list.find((x) => x.id === this.sel) : null;
    if (!e) {
      txt(rx + dw / 2, cy0 + ch / 2, 'Tap a recipe\nto see what it needs.', 12, '#8a93ad', true, 0.5, 0.5);
      return;
    }

    const OK = '#9be39b';
    const BAD = '#ff9a8a';
    g.add(s.add.image(rx + 28, cy0 + 28, TLT.ItemIcons.ensure(s, e.resultId)).setScale(2.5));
    fit(txt(rx + 56, cy0 + 8, e.name + (e.resultQty > 1 ? ' x' + e.resultQty : ''), 14, '#ffe9a0', true), dw - 64);
    fit(txt(rx + 56, cy0 + 28, e.category.toUpperCase(), 10, '#8a93ad', true), dw - 64);

    let ty = cy0 + 52;
    const d = txt(rx + 8, ty, e.desc, 10, '#cfe0ff', false, 0, 0, dw - 16);
    ty += d.height + 4;

    if (e.known) {
      txt(rx + 8, ty, 'MATERIALS (have / need)', 10, '#ffe9a0', true);
      ty += 13;
      e.mats.forEach((m) => {
        const ok = m.have >= m.need;
        fit(txt(rx + 12, ty, m.name, 11, ok ? '#ffffff' : BAD, false), dw - 80);
        txt(rx + dw - 10, ty, m.have + ' / ' + m.need, 11, ok ? OK : BAD, true, 1, 0);
        ty += 13;
      });
      ty += 2;
      txt(rx + 8, ty, 'Time: about ' + e.minutes + ' game min', 10, '#cfe0ff', false);
      ty += 12;
      fit(txt(rx + 8, ty, 'Skill: ' + e.skillLine, 10, e.skillOk ? '#cfe0ff' : BAD, false), dw - 16);
      ty += 12;
      if (e.toolLine) { fit(txt(rx + 8, ty, e.toolLine.text, 10, e.toolLine.ok ? '#cfe0ff' : BAD, false), dw - 16); ty += 12; }
      if (e.stationLine) { fit(txt(rx + 8, ty, e.stationLine.text, 10, e.stationLine.ok ? '#cfe0ff' : BAD, false), dw - 16); ty += 12; }
      if (e.durText) { fit(txt(rx + 8, ty, e.durText, 10, '#9fe0a0', false), dw - 16); ty += 12; }
    }

    if (e.reason) txt(rx + 8, ty + 2, e.reason, 10, BAD, true, 0, 0, dw - 16);

    const label = !e.known ? 'LOCKED' : (e.canCraft ? 'CRAFT' + (e.queued ? ' +1' : '') : 'CANNOT CRAFT');
    btn(rx + dw / 2, cy0 + ch - 22, dw - 16, 34, label, 14, 0x3f8a4a, () => this.cmd('craft-do', e.id), !!e.canCraft);
  }
};
