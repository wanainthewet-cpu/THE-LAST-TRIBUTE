window.TLT = window.TLT || {};

// Inventory screen drawn inside the UIScene. It only displays the data it is
// given and sends commands ('inv-use', 'inv-drop', 'inv-equip', 'inv-unequip') to the GameScene.
TLT.InventoryView = class InventoryView {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.isOpen = false;
    this.data = null;
    this.sel = null;
    this.page = 0;
    this.perPage = 5;
    this.dropMode = false;
    this.dropQty = 1;
    this.inspecting = false;
  }

  open(data) {
    this.isOpen = true;
    if (data) this.data = data;
    this.sel = null;
    this.page = 0;
    this.dropMode = false;
    this.dropQty = 1;
    this.inspecting = false;
    this.render();
  }

  close() {
    this.isOpen = false;
    if (this.group) { this.group.destroy(true); this.group = null; }
  }

  destroy() { this.close(); }

  // New data from the GameScene
  update(data) {
    this.data = data;
    if (this.sel) {
      const it = data.items.find((i) => i.iid === this.sel);
      if (!it) {
        this.sel = null;
        this.dropMode = false;
        this.inspecting = false;
      } else if (this.dropMode) {
        this.dropQty = Math.max(1, Math.min(this.dropQty, it.qty));
      }
    }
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
    const r2 = function (n) { return String(Math.round(n * 100) / 100); };
    const slotName = function (id) {
      const sl = TLT.CraftConfig.SLOTS.find(function (x) { return x.id === id; });
      return sl ? sl.name : id;
    };
    const slotOf = function (iid) {
      const e = (data && data.equipment) || {};
      const keys = Object.keys(e);
      for (let i = 0; i < keys.length; i++) if (e[keys[i]] === iid) return keys[i];
      return null;
    };

    // ----- small helpers -----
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

    // ----- full-screen blocker (tap outside the panel closes) -----
    let bpressed = false;
    const blocker = s.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65).setInteractive();
    blocker.on('pointerdown', () => { bpressed = true; });
    blocker.on('pointerout', () => { bpressed = false; });
    blocker.on('pointerup', () => {
      if (!bpressed) return;
      bpressed = false;
      s.time.delayedCall(0, () => s.closeInventory(true));
    });
    g.add(blocker);

    // ----- panel -----
    const bw = Math.min(W - 12, 620);
    const bh = Math.min(H - 40, 340);
    const bx = Math.round((W - bw) / 2);
    const by = 4;
    const titleH = 34;

    const panelBg = box(bx, by, bw, bh, 0x2c3550, 0x8fa3cc);
    panelBg.setInteractive();
    box(bx, by, bw, titleH, 0x161b2b);
    box(bx, by + titleH - 2, bw, 2, 0x7f93bf);

    const title = (data ? String(data.name).toUpperCase() : 'TRIBUTE') + "'S PACK";
    fit(txt(bx + 10, by + titleH / 2, title, 14, '#ffe9a0', true, 0, 0.5), bw - 110);
    btn(bx + bw - 44, by + titleH / 2, 76, 28, 'CLOSE', 12, 0x8f3a3a, () => s.closeInventory(true));

    if (!data) {
      txt(bx + bw / 2, by + bh / 2, 'Loading...', 14, '#cfe0ff', true, 0.5, 0.5);
      return;
    }

    // ----- weight bar -----
    const wy = by + titleH + 6;
    const frac = data.capacity > 0 ? data.weight / data.capacity : 1;
    const wcol = frac >= 0.9 ? 0xd8504a : (frac >= 0.7 ? 0xe0b040 : 0x4a8a5a);
    box(bx + 8, wy, bw - 16, 20, 0x1d2236, 0x4a5a85);
    const fw = Math.round((bw - 20) * Math.max(0, Math.min(1, frac)));
    if (fw > 0) box(bx + 10, wy + 2, fw, 16, wcol);
    const free = Math.max(0, Math.round((data.capacity - data.weight) * 100) / 100);
    const wt = 'WEIGHT ' + r2(data.weight) + ' / ' + r2(data.capacity) + ' kg   ' +
      (free <= 0.001 ? 'FULL' : 'FREE ' + r2(free) + ' kg') +
      (data.bonus > 0 ? '  (+' + r2(data.bonus) + ' pack)' : '');
    fit(txt(bx + bw / 2, wy + 10, wt, 12, '#ffffff', true, 0.5, 0.5), bw - 24);

    // ----- layout -----
    const ey = wy + 24;
    const eh = 20;
    const cy0 = ey + eh + 6;
    const ch = by + bh - 6 - cy0;
    const lx = bx + 8;
    const lw = Math.floor((bw - 24) * 0.52);
    const rx = lx + lw + 8;
    const dw = bx + bw - 8 - rx;

    const items = data.items;
    const rowH = 38;
    const pitch = 40;
    const perPage = Math.max(1, Math.floor((ch - 34) / pitch));
    this.perPage = perPage;
    const pages = Math.max(1, Math.ceil(items.length / perPage));
    if (this.page >= pages) this.page = pages - 1;
    if (this.page < 0) this.page = 0;

    // ----- equipment row -----
    const slots = TLT.CraftConfig.SLOTS;
    const egap = 4;
    const ecw = (bw - 16 - egap * (slots.length - 1)) / slots.length;
    slots.forEach((sl, i) => {
      const iid = (data.equipment || {})[sl.id];
      const eit = iid ? items.find((x) => x.iid === iid) : null;
      const edef = eit ? TLT.Items.get(eit.defId) : null;
      const ex = bx + 8 + i * (ecw + egap);
      const cell = s.add.rectangle(ex + ecw / 2, ey + eh / 2, ecw, eh, eit ? 0x3a486b : 0x232a42)
        .setStrokeStyle(2, eit ? 0xffe9a0 : 0x4a5a85).setInteractive();
      let pr = false;
      cell.on('pointerdown', () => { pr = true; });
      cell.on('pointerout', () => { pr = false; });
      cell.on('pointerup', () => {
        if (!pr || !eit) return;
        pr = false;
        s.time.delayedCall(0, () => {
          this.sel = eit.iid;
          this.dropMode = false;
          this.inspecting = false;
          const idx = items.findIndex((x) => x.iid === eit.iid);
          if (idx > -1) this.page = Math.floor(idx / this.perPage);
          this.render();
        });
      });
      g.add(cell);
      fit(txt(ex + 6, ey + eh / 2, sl.short + ': ' + (edef ? edef.name : '-'), 10, eit ? '#ffffff' : '#8a93ad', true, 0, 0.5), ecw - 10);
    });

    // ----- item list -----
    box(lx, cy0, lw, ch, 0x1d2236, 0x4a5a85);

    if (items.length === 0) {
      txt(lx + lw / 2, cy0 + ch / 2 - 10, 'Your pack is empty.', 13, '#8a93ad', true, 0.5, 0.5);
    }

    items.slice(this.page * perPage, this.page * perPage + perPage).forEach((it, i) => {
      const def = TLT.Items.get(it.defId);
      if (!def) return;
      const ry = cy0 + 4 + i * pitch;
      const selected = it.iid === this.sel;
      const eq = slotOf(it.iid);

      const row = s.add.rectangle(lx + lw / 2, ry + rowH / 2, lw - 8, rowH, selected ? 0x3a486b : 0x2a3150)
        .setStrokeStyle(2, selected ? 0xffe9a0 : 0x4a5a85)
        .setInteractive();
      let pressed = false;
      row.on('pointerdown', () => { pressed = true; });
      row.on('pointerout', () => { pressed = false; });
      row.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        s.time.delayedCall(0, () => {
          this.sel = it.iid;
          this.dropMode = false;
          this.dropQty = 1;
          this.inspecting = false;
          this.render();
        });
      });
      g.add(row);

      g.add(s.add.image(lx + 26, ry + rowH / 2, TLT.ItemIcons.ensure(s, it.defId)).setScale(2));
      fit(txt(lx + 48, ry + 6, (eq ? '[E] ' : '') + def.name, 12, eq ? '#ffe9a0' : '#ffffff', true), lw - 48 - 46);

      const dv = def.props.maxDurability ? TLT.Dur.value(it, def) : null;
      const per = def.props.perish;
      let sub;
      let subColor = '#8a93ad';
      if (dv !== null) {
        sub = r2(def.weight) + ' kg  ' + (dv <= 0 ? 'BROKEN' : 'DUR ' + dv + '/' + def.props.maxDurability);
        if (dv <= 0) subColor = '#ff7a70';
      } else if (per) {
        const fv = TLT.Fresh.value(it.condition);
        sub = r2(def.weight) + ' kg ea  ' + TLT.Fresh.label(fv).toUpperCase() + ' ' + Math.round(fv) + '%';
        subColor = TLT.Fresh.color(fv);
      } else {
        sub = r2(def.weight) + ' kg ea = ' + r2(def.weight * it.qty) + ' kg';
        if (it.condition !== null && it.condition !== undefined) sub += '  C' + it.condition + '%';
      }
      fit(txt(lx + 48, ry + 22, sub, 10, subColor), lw - 48 - 46);
      txt(lx + lw - 12, ry + rowH / 2, 'x' + it.qty, 14, '#ffe9a0', true, 1, 0.5);
    });

    if (pages > 1) {
      const py = cy0 + ch - 16;
      btn(lx + 28, py, 44, 24, '<', 14, 0x56688f, () => { this.page -= 1; this.render(); }, this.page > 0);
      txt(lx + lw / 2, py, 'PAGE ' + (this.page + 1) + '/' + pages, 11, '#cfe0ff', true, 0.5, 0.5);
      btn(lx + lw - 28, py, 44, 24, '>', 14, 0x56688f, () => { this.page += 1; this.render(); }, this.page < pages - 1);
    }

    // ----- detail panel -----
    box(rx, cy0, dw, ch, 0x1d2236, 0x8fa3cc);
    const it = this.sel ? items.find((i) => i.iid === this.sel) : null;
    const def = it ? TLT.Items.get(it.defId) : null;

    if (!it || !def) {
      txt(rx + dw / 2, cy0 + ch / 2, 'Tap an item\nto see its details.', 12, '#8a93ad', true, 0.5, 0.5);
      return;
    }

    const eqSlot = slotOf(it.iid);
    const perish = !!def.props.perish;
    const fresh = TLT.Fresh.value(it.condition);
    g.add(s.add.image(rx + 34, cy0 + 36, TLT.ItemIcons.ensure(s, it.defId)).setScale(3));
    fit(txt(rx + 66, cy0 + 12, def.name, 14, '#ffe9a0', true), dw - 74);
    fit(txt(rx + 66, cy0 + 32, TLT.Items.categoryName(def.category).toUpperCase(), 10, '#8a93ad', true), dw - 74);

    let ty = cy0 + 64;
    if (this.inspecting) {
      const lines = TLT.Items.describe(def);
      if (!perish && it.condition !== null && it.condition !== undefined) lines.unshift('Condition: ' + it.condition + '%');
      if (perish) lines.unshift('Freshness: ' + TLT.Fresh.label(fresh) + ' ' + Math.round(fresh) + '%');
      const t = txt(rx + 8, ty, lines.join('\n'), 10, '#9fe0a0', false, 0, 0, dw - 16);
      ty += t.height + 6;
    } else {
      const d = txt(rx + 8, ty, def.desc, 10, '#cfe0ff', false, 0, 0, dw - 16);
      ty += d.height + 6;
    }
    txt(rx + 8, ty, 'Quantity: ' + it.qty, 11, '#ffffff', true);
    ty += 15;
    fit(txt(rx + 8, ty, 'Weight: ' + r2(def.weight) + ' kg ea, ' + r2(def.weight * it.qty) + ' kg total', 11, '#ffffff', true), dw - 16);
    ty += 15;

    if (perish) {
      txt(rx + 8, ty, 'Freshness: ' + TLT.Fresh.label(fresh) + ' ' + Math.round(fresh) + '%', 11, TLT.Fresh.color(fresh), true);
      ty += 15;
    }

    const dv = def.props.maxDurability ? TLT.Dur.value(it, def) : null;
    if (dv !== null) {
      const m = def.props.maxDurability;
      txt(rx + 8, ty, dv <= 0 ? 'Durability: BROKEN (0/' + m + ')' : 'Durability: ' + dv + '/' + m, 11,
        dv <= 0 ? '#ff7a70' : (dv <= m * 0.25 ? '#ffd060' : '#9fe0a0'), true);
      ty += 15;
    }
    if (eqSlot) txt(rx + 8, ty, 'Equipped: ' + slotName(eqSlot), 11, '#ffe9a0', true);

    // ----- action buttons (only valid ones) -----
    const brY = cy0 + ch - 8 - 18;

    if (this.dropMode) {
      const q1 = brY - 42;
      btn(rx + 8 + 22, q1, 44, 34, '-', 18, 0x56688f, () => {
        this.dropQty = Math.max(1, this.dropQty - 1);
        this.render();
      }, this.dropQty > 1);
      txt(rx + dw / 2, q1, 'DROP ' + this.dropQty + ' / ' + it.qty, 13, '#ffe9a0', true, 0.5, 0.5);
      btn(rx + dw - 8 - 22, q1, 44, 34, '+', 18, 0x56688f, () => {
        this.dropQty = Math.min(it.qty, this.dropQty + 1);
        this.render();
      }, this.dropQty < it.qty);

      const bw3 = (dw - 16 - 8) / 3;
      btn(rx + 8 + bw3 / 2, brY, bw3, 36, 'ALL', 12, 0x56688f, () => {
        this.dropQty = it.qty;
        this.render();
      });
      btn(rx + 8 + bw3 * 1.5 + 4, brY, bw3, 36, 'CANCEL', 12, 0x56688f, () => {
        this.dropMode = false;
        this.render();
      });
      btn(rx + 8 + bw3 * 2.5 + 8, brY, bw3, 36, 'DROP', 12, 0x8f3a3a, () => {
        this.dropMode = false;
        this.cmd('inv-drop', it.iid, this.dropQty);
      });
      return;
    }

    const acts = [];
    if (def.usable) acts.push(['USE', 0x3f8a4a, () => this.cmd('inv-use', it.iid)]);
    if (def.props.equip && def.props.equip.length) {
      if (eqSlot) acts.push(['UNEQUIP', 0x4a6a9a, () => this.cmd('inv-unequip', eqSlot)]);
      else acts.push(['EQUIP', 0x4a6a9a, () => this.cmd('inv-equip', it.iid)]);
    }
    acts.push(['INSPECT', 0x56688f, () => { this.inspecting = !this.inspecting; this.render(); }]);
    if (def.droppable && !eqSlot) {
      acts.push(['DROP', 0x8f3a3a, () => {
        if (it.qty <= 1) {
          this.cmd('inv-drop', it.iid, 1);
        } else {
          this.dropMode = true;
          this.dropQty = 1;
          this.render();
        }
      }]);
    }
    const gap = 4;
    const aw = (dw - 16 - gap * (acts.length - 1)) / acts.length;
    acts.forEach((a, i) => {
      btn(rx + 8 + i * (aw + gap) + aw / 2, brY, aw, 36, a[0], 12, a[1], a[2]);
    });
  }
};