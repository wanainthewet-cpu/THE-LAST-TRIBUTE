window.TLT = window.TLT || {};

// Clothing and body screen drawn inside the UIScene. It only displays the data it is given
// and sends 'cloth-equip', 'cloth-unequip' and 'cloth-repair' to the GameScene.
TLT.ClothView = class ClothView {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.isOpen = false;
    this.data = null;
    this.sel = 'torso';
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
      s.time.delayedCall(0, () => s.closeCloth(true));
    });
    g.add(blocker);

    const bw = Math.min(W - 12, 600);
    const bh = Math.min(H - 40, 310);
    const bx = Math.round((W - bw) / 2);
    const by = 4;
    const titleH = 34;

    box(bx, by, bw, bh, 0x2c3550, 0x8fa3cc).setInteractive();
    box(bx, by, bw, titleH, 0x161b2b);
    box(bx, by + titleH - 2, bw, 2, 0x7f93bf);
    txt(bx + 10, by + 9, data ? data.title : 'CLOTHING & BODY', 14, '#ffe9a0', true);
    btn(bx + bw - 44, by + titleH / 2, 76, 28, 'CLOSE', 12, 0x8f3a3a, () => s.closeCloth(true));

    if (!data) {
      txt(bx + bw / 2 - 30, by + bh / 2, 'Loading...', 14, '#cfe0ff', true);
      return;
    }
    const wt = txt(bx + bw - 92, by + 12, 'PACK ' + r1(data.weight) + '/' + r1(data.capacity) + ' kg', 11, '#cfe0ff', true);
    wt.setX(bx + bw - 92 - Math.min(wt.width, bw * 0.25));
    fit(wt, bw * 0.25);

    // ----- body summary -----
    const b = data.body;
    const col = b.kind === 'cold' ? (b.level >= 3 ? '#7ab0ff' : '#9ac8ff')
      : (b.kind === 'heat' ? (b.level >= 3 ? '#ff7a5a' : '#ffb27a') : '#9fe0a0');
    const sy = by + titleH + 4;
    box(bx + 8, sy, bw - 16, 48, 0x1d2236, 0x4a5a85);
    fit(txt(bx + 14, sy + 4, 'BODY ' + b.temp.toFixed(1) + 'C   ' + b.label.toUpperCase(), 13, col, true), bw - 28);
    fit(txt(bx + 14, sy + 22, b.line2, 10, '#cfe0ff'), bw - 28);
    if (b.warn) fit(txt(bx + 14, sy + 35, b.warn, 10, '#ffd060', true), bw - 28);

    // ----- slot rows (left) -----
    const ry0 = sy + 54;
    const lw = Math.floor((bw - 24) * 0.45);
    const pitch = 32;
    const rowH = 30;
    data.slots.forEach((sl, i) => {
      const ry = ry0 + i * pitch;
      const selected = sl.id === this.sel;
      const row = s.add.rectangle(bx + 8 + lw / 2, ry + rowH / 2, lw, rowH, selected ? 0x3a486b : 0x2a3150)
        .setStrokeStyle(2, selected ? 0xffe9a0 : 0x4a5a85).setInteractive();
      let pressed = false;
      row.on('pointerdown', () => { pressed = true; });
      row.on('pointerout', () => { pressed = false; });
      row.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        s.time.delayedCall(0, () => { this.sel = sl.id; this.render(); });
      });
      g.add(row);

      txt(bx + 14, ry + 8, sl.short, 10, '#ffe9a0', true);
      const it = sl.item;
      if (it) {
        fit(txt(bx + 60, ry + 4, it.name, 11, '#ffffff', true), lw - 60 - 62);
        const side = (it.broken ? 'BROKEN' : 'C' + it.condPct) + (it.wet > 0.05 ? ' W' + Math.round(it.wet * 100) : '');
        const t = txt(bx + 8 + lw - 6, ry + 9, side, 10, it.broken ? '#ff7a70' : (it.wet > 0.45 ? '#8ac4ff' : '#9fe0a0'), true);
        t.setX(bx + 8 + lw - 6 - t.width);
        fit(txt(bx + 60, ry + 17, 'Warmth ' + it.insNow + '%  Prot ' + it.phys + '%', 9, '#8a93ad'), lw - 66);
      } else {
        txt(bx + 60, ry + 8, '(empty)', 11, '#8a93ad', false);
      }
    });

    // ----- details (right) -----
    const dx = bx + 8 + lw + 8;
    const dw = bx + bw - 8 - dx;
    const dh = pitch * data.slots.length - 2;
    box(dx, ry0, dw, dh, 0x1d2236, 0x8fa3cc);
    const sl = data.slots.find((x) => x.id === this.sel) || data.slots[0];
    const OK = '#9fe0a0';
    const BAD = '#ff9a8a';

    if (sl.item) {
      const it = sl.item;
      g.add(s.add.image(dx + 22, ry0 + 22, TLT.ItemIcons.ensure(s, it.defId)).setScale(2));
      fit(txt(dx + 44, ry0 + 6, it.name, 13, '#ffe9a0', true), dw - 52);
      const state = it.broken ? 'BROKEN' : (it.condPct >= 75 ? 'Good' : (it.condPct >= 40 ? 'Worn' : 'Damaged'));
      fit(txt(dx + 44, ry0 + 23, state + '  DUR ' + it.dur + '/' + it.max, 10, it.broken ? '#ff7a70' : '#cfe0ff', true), dw - 52);
      const wetWord = it.wet < 0.1 ? 'dry' : (it.wet < 0.45 ? 'damp' : (it.wet < 0.8 ? 'wet' : 'soaked'));
      let y = ry0 + 40;
      const line = (t, c) => { fit(txt(dx + 8, y, t, 10, c || '#cfe0ff'), dw - 16); y += 12; };
      line('Wetness ' + Math.round(it.wet * 100) + '% (' + wetWord + ')', it.wet > 0.45 ? '#8ac4ff' : '#cfe0ff');
      line('Warmth now ' + it.insNow + '% (max ' + it.insMax + '%)');
      line('Rain proof ' + it.rain + '%   Heat resist ' + it.cool + '%');
      line('Protection ' + it.phys + '%');

      const by2 = ry0 + dh - 18;
      const hw = (dw - 24) / 2;
      let rtxt = 'Needs needle, thread, fabric';
      if (it.queued) rtxt = 'Mending queued';
      else if (it.repairReason) rtxt = it.repairReason;
      else rtxt = 'Mend +' + it.restore + ' dur, ~' + it.minutes + ' min';
      fit(txt(dx + 8, by2 - 34, rtxt, 9, it.repairReason && !it.queued ? BAD : OK, true), dw - 16);
      btn(dx + 8 + hw / 2, by2, hw, 30, 'UNEQUIP', 12, 0x4a6a9a, () => this.cmd('cloth-unequip', sl.id));
      btn(dx + 16 + hw + hw / 2, by2, hw, 30, 'REPAIR', 12, 0x3f8a4a,
        () => this.cmd('cloth-repair', it.iid), !it.repairReason && !it.queued);
    } else {
      fit(txt(dx + 8, ry0 + 6, sl.name.toUpperCase() + ' is empty', 12, '#ffe9a0', true), dw - 16);
      if (!sl.options.length) {
        txt(dx + 8, ry0 + 30, 'You carry nothing to wear here.\nFind or craft clothing.', 10, '#8a93ad', false, dw - 16);
      } else {
        sl.options.forEach((o, i) => {
          const oy = ry0 + 28 + i * 40;
          fit(txt(dx + 8, oy, o.name, 11, '#ffffff', true), dw - 90);
          fit(txt(dx + 8, oy + 14, 'Condition ' + o.condPct + '%' + (o.wet > 0.05 ? '  Wet ' + Math.round(o.wet * 100) + '%' : ''), 9, '#8a93ad'), dw - 90);
          btn(dx + dw - 40, oy + 12, 68, 28, 'EQUIP', 11, 0x3f8a4a, () => this.cmd('cloth-equip', o.iid));
        });
        if (sl.more) txt(dx + 8, ry0 + dh - 14, '+' + sl.more + ' more in PACK', 9, '#8a93ad');
      }
    }
  }
};