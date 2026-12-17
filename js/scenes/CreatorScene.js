window.TLT = window.TLT || {};

// The eight-step character creator. All choices live in TLT.Session.draft,
// so moving between steps never loses a selection.
TLT.CreatorScene = class CreatorScene extends Phaser.Scene {
  constructor() {
    super('CreatorScene');
  }

  create() {
    const S = TLT.Session;
    if (!S.draft) {
      S.draft = TLT.Character.blank();
      S.step = 0;
      S.mode = 'new';
    }
    this.bucket = [];
    this.focusTrait = null;
    this.bgFocus = 'family';

    this.cameras.main.setBackgroundColor('#12101a');
    this.scale.on('resize', this.build, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.build, this);
    });

    this.build();
  }

  // Rebuild after the current tap has finished
  refresh() {
    this.time.delayedCall(0, () => this.build());
  }

  // ---------- layout ----------

  build() {
    this.bucket.forEach((o) => { if (o && o.destroy) o.destroy(); });
    this.bucket = [];

    const S = TLT.Session;
    const d = S.draft;
    const Ch = TLT.Character;
    const UI = TLT.UI;
    const Cc = UI.C;
    Ch.compute(d);

    const W = this.scale.width;
    const H = this.scale.height;
    const k = UI.kit(this, this.bucket);
    const topH = 30;
    const botH = 46;
    const pad = 8;
    const leftW = Math.round(Math.min(W * 0.27, 190));
    const py = topH + pad;
    const ph = H - topH - botH - pad * 2;
    const rx = pad * 2 + leftW;
    const rw = W - rx - pad;

    k.rect(0, 0, W, H, 0x12101a);

    // Top bar
    k.rect(0, 0, W, topH, Cc.dark);
    k.rect(0, topH - 2, W, 2, Cc.hi);
    k.text(10, topH / 2, 'CREATE TRIBUTE', { size: 13, bold: true, color: Cc.goldTxt, oy: 0.5 });
    k.text(W / 2, topH / 2, 'STEP ' + (S.step + 1) + '/8: ' + Ch.STEP_NAMES[S.step].toUpperCase(), {
      size: 13, bold: true, color: '#ffffff', ox: 0.5, oy: 0.5
    });
    for (let i = 0; i < 8; i++) {
      k.rect(W - 10 - (8 - i) * 12, topH / 2 - 4, 8, 8, i <= S.step ? Cc.gold : 0x3a4057);
    }

    // Left: character preview
    k.panel(pad, py, leftW, ph);
    const fh = ph - 12 - 46;
    k.rect(pad + 6, py + 6, leftW - 12, fh, Cc.field, Cc.frame);
    const key = TLT.CharacterSprite.ensure(this, d.appearance);
    const sc = Math.max(2, Math.min(8, Math.floor((fh - 16) / 30), Math.floor((leftW - 20) / 16)));
    const sx = pad + leftW / 2;
    const sBottom = py + 6 + fh - 10;
    k.keep(this.add.ellipse(sx, sBottom, 16 * sc, 4 * sc, 0x000000, 0.35));
    k.keep(this.add.image(sx, sBottom, key).setOrigin(0.5, 1).setScale(sc));

    const id = d.identity;
    const nm = (id.firstName + ' ' + id.lastName).trim() || 'Unnamed';
    const occ = TLT.Occupations.get(d.occupation.id);
    k.text(sx, py + ph - 36, nm, { size: 12, bold: true, color: Cc.goldTxt, ox: 0.5, oy: 0.5, fit: leftW - 14 });
    k.text(sx, py + ph - 18, 'Age ' + id.age + (occ ? '  ' + occ.name : ''), {
      size: 11, ox: 0.5, oy: 0.5, fit: leftW - 14
    });

    // Right: step content
    k.panel(rx, py, rw, ph);
    this['s' + S.step](k, d, rx + 10, py + 10, rw - 20, ph - 20);

    // Bottom navigation
    k.rect(0, H - botH, W, botH, Cc.dark);
    k.rect(0, H - botH, W, 2, Cc.hi);
    const by = H - botH / 2;
    const bh = botH - 10;
    const last = S.step === 7;
    k.button(pad + 54, by, 108, bh, 'CANCEL', () => this.onCancel(), { fill: Cc.danger, size: 13 });
    k.button(W - pad - 204, by, 112, bh, '< PREV', () => this.onPrev(), { enabled: S.step > 0, size: 13 });
    k.button(W - pad - 70, by, 140, bh, last ? 'REVIEW' : 'NEXT >', () => this.onNext(), { fill: Cc.good, size: 14 });
  }

  // ---------- navigation ----------

  onPrev() {
    const S = TLT.Session;
    if (S.step > 0) {
      S.step -= 1;
      this.refresh();
    }
  }

  onNext() {
    const S = TLT.Session;
    const d = S.draft;
    const Ch = TLT.Character;

    const err = Ch.validateStep(d, S.step);
    if (err) {
      TLT.UI.toast(this, err);
      return;
    }
    if (S.step < 7) {
      S.step += 1;
      this.refresh();
      return;
    }

    const bad = Ch.validateAll(d);
    if (bad) {
      S.step = bad.step;
      TLT.UI.toast(this, bad.msg);
      this.refresh();
      return;
    }
    Ch.compute(d);
    this.scene.start('SummaryScene');
  }

  onCancel() {
    const editing = TLT.Session.mode === 'edit' || TLT.Session.mode === 'view';
    TLT.UI.confirm(this, editing ? 'Discard your changes?' : 'Discard this Tribute?', () => {
      TLT.Session.draft = null;
      TLT.Session.step = 0;
      this.scene.start('MenuScene');
    }, { yes: 'DISCARD', no: 'KEEP' });
  }

  // ---------- shared row helpers ----------

  // Arrow row that cycles through a list of {id, name}
  cycleRow(k, x, y, w, h, label, list, obj, field, lw, swatchKey) {
    let cur = list[0];
    for (let i = 0; i < list.length; i++) if (list[i].id === obj[field]) cur = list[i];
    const step = (dir) => {
      let i = list.findIndex((o) => o.id === obj[field]);
      if (i < 0) i = 0;
      i = (i + dir + list.length) % list.length;
      obj[field] = list[i].id;
      this.refresh();
    };
    k.arrowRow(x, y, w, h, label, cur.name, () => step(-1), () => step(1),
      { labelW: lw, swatch: swatchKey ? cur[swatchKey] : undefined });
  }

  editText(label, current, maxLen, apply) {
    TLT.UI.prompt(label, current, maxLen, (v) => {
      v = TLT.Character.cleanName(v, maxLen);
      apply(v);
      this.build();
    });
  }

  editName(key, label, maxLen) {
    const d = TLT.Session.draft;
    TLT.UI.prompt(label, d.identity[key], maxLen, (v) => {
      v = TLT.Character.cleanName(v, maxLen);
      if (v && !TLT.Character.validName(v, maxLen)) {
        TLT.UI.toast(this, "Use letters, spaces, - or ' only (max " + maxLen + ').');
        return;
      }
      d.identity[key] = v;
      this.build();
    });
  }

  // ---------- step 1: identity ----------

  s0(k, d, x, y, w, h) {
    const Cc = TLT.UI.C;
    const id = d.identity;
    const rh = Math.min(40, Math.floor(h / 6));
    const lw = 100;

    const field = (i, label, key, maxLen, hint) => {
      const ry = y + i * rh;
      const val = id[key];
      k.text(x + 4, ry + rh / 2, label, { size: 12, bold: true, color: Cc.goldTxt, oy: 0.5 });
      k.button(x + lw + (w - lw) / 2, ry + (rh - 2) / 2, w - lw, rh - 4, val || hint,
        () => this.editName(key, label, maxLen),
        { size: 13, fill: val ? Cc.btn : 0x3d4a6b });
    };
    field(0, 'First Name', 'firstName', 16, '(tap to type)');
    field(1, 'Last Name', 'lastName', 16, '(tap to type)');
    field(2, 'Nickname', 'nickname', 12, '(optional)');

    k.arrowRow(x, y + 3 * rh, w, rh - 4, 'Age', String(id.age),
      () => { id.age = Math.max(12, id.age - 1); this.refresh(); },
      () => { id.age = Math.min(18, id.age + 1); this.refresh(); }, { labelW: lw });
    this.cycleRow(k, x, y + 4 * rh, w, rh - 4, 'Gender', TLT.Character.GENDERS, id, 'gender', lw);
    this.cycleRow(k, x, y + 5 * rh, w, rh - 4, 'Pronouns', TLT.Character.PRONOUNS, id, 'pronouns', lw);
  }

  // ---------- step 2: appearance ----------

  s1(k, d, x, y, w, h) {
    const A = TLT.Appearance;
    const a = d.appearance;
    const rows = [
      ['Hairstyle', A.hairstyles, 'hairstyle'],
      ['Hair Color', A.hairColors, 'hairColor', 'color'],
      ['Skin Tone', A.skinTones, 'skinTone', 'color'],
      ['Face', A.faces, 'face'],
      ['Body Type', A.bodyTypes, 'bodyType'],
      ['Height', A.heights, 'height'],
      ['Clothing', A.clothing, 'clothing']
    ];
    const rh = Math.min(38, Math.floor(h / rows.length));
    rows.forEach((r, i) => {
      this.cycleRow(k, x, y + i * rh, w, rh - 4, r[0], r[1], a, r[2], 100, r[3]);
    });
  }

  // ---------- step 3: district ----------

  s2(k, d, x, y, w, h) {
    const Cc = TLT.UI.C;
    const cols = 6;
    const gap = 6;
    const bh = 34;
    const bw = (w - gap * (cols - 1)) / cols;

    for (let i = 0; i < 12; i++) {
      const num = i + 1;
      const r = Math.floor(i / cols);
      const c = i % cols;
      k.button(x + c * (bw + gap) + bw / 2, y + r * (bh + gap) + bh / 2, bw, bh, String(num),
        () => { d.district.number = num; this.refresh(); },
        { size: 16, fill: d.district.number === num ? Cc.gold : Cc.btn });
    }

    const iy = y + 2 * (bh + gap);
    const ih = y + h - iy;
    k.rect(x, iy, w, ih, Cc.field, Cc.frame);

    const dist = TLT.Districts.get(d.district.number);
    let cy = iy + 6;
    const add = (s, o) => {
      const t = k.text(x + 8, cy, s, Object.assign({ wrap: w - 16 }, o));
      cy += t.height + 3;
    };

    if (!dist) {
      add('Tap a district number (1-12).', { size: 12 });
      add('Your district gives small skill bonuses. You may choose ANY occupation.', { size: 11, color: Cc.dim });
      return;
    }
    const sug = dist.suggested.map((id) => TLT.Occupations.get(id).name).join(', ');
    add('DISTRICT ' + dist.num + ': ' + dist.name.toUpperCase(), { size: 13, bold: true, color: Cc.goldTxt });
    add('Industry: ' + dist.industry, { size: 12, bold: true });
    add(dist.desc, { size: 11 });
    add('Suggested: ' + sug, { size: 11, color: '#9fe0a0' });
    add('Training: ' + TLT.Stats.fmtSkills(dist.skills), { size: 10, color: Cc.dim });
  }

  // ---------- step 4: occupation ----------

  s3(k, d, x, y, w, h) {
    const Cc = TLT.UI.C;
    const O = TLT.Occupations;
    const dist = TLT.Districts.get(d.district.number);
    const cols = 4;
    const gap = 6;
    const bh = 32;
    const bw = (w - gap * (cols - 1)) / cols;

    O.list.forEach((o, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const star = dist && dist.suggested.indexOf(o.id) > -1;
      k.button(x + c * (bw + gap) + bw / 2, y + r * (bh + gap) + bh / 2, bw, bh,
        (star ? '*' : '') + o.name,
        () => { d.occupation.id = o.id; this.refresh(); },
        { size: 12, fill: d.occupation.id === o.id ? Cc.gold : Cc.btn });
    });

    const iy = y + 3 * (bh + gap);
    const ih = y + h - iy;
    k.rect(x, iy, w, ih, Cc.field, Cc.frame);

    let cy = iy + 6;
    const add = (s, o) => {
      const t = k.text(x + 8, cy, s, Object.assign({ wrap: w - 16 }, o));
      cy += t.height + 3;
    };
    const occ = O.get(d.occupation.id);
    if (!occ) {
      add('Tap an occupation to see its bonuses.', { size: 12 });
    } else {
      add(occ.name.toUpperCase(), { size: 13, bold: true, color: Cc.goldTxt });
      add(occ.desc, { size: 11 });
      add('Attributes: ' + TLT.Stats.fmtAttrs(occ.attributes), { size: 11, color: '#9fe0a0' });
      add('Skills: ' + TLT.Stats.fmtSkills(occ.skills), { size: 10, color: '#9fe0a0' });
    }
    if (dist) add('* = suggested for District ' + dist.num + ' (any choice is allowed)', { size: 10, color: Cc.dim });
  }

  // ---------- step 5: personality ----------

  s4(k, d, x, y, w, h) {
    const Cc = TLT.UI.C;
    const T = TLT.Traits;
    const P = d.personality;
    const cols = 4;
    const gap = 5;
    const bh = Math.max(24, Math.min(32, Math.floor((h - 32 - 56 - 4 * gap) / 4)));
    const bw = (w - gap * (cols - 1)) / cols;
    let cy = y;

    const group = (title, list, type) => {
      k.text(x + 2, cy, title, { size: 11, bold: true, color: Cc.goldTxt });
      cy += 16;
      list.forEach((t, i) => {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const chosen = (type === 'positive' ? P.positive : P.negative).indexOf(t.id) > -1;
        const conflict = chosen ? null : TLT.Character.traitConflict(d, t.id);
        k.button(x + c * (bw + gap) + bw / 2, cy + r * (bh + gap) + bh / 2, bw, bh, t.name,
          () => this.pickTrait(t, type),
          {
            size: 12,
            fill: chosen ? (type === 'positive' ? Cc.gold : 0xa14a4a) : Cc.btn,
            enabled: !conflict,
            onDisabled: () => {
              this.focusTrait = t.id;
              TLT.UI.toast(this, t.name + ' conflicts with ' + conflict + '.');
              this.refresh();
            }
          });
      });
      cy += 2 * (bh + gap);
    };

    group('POSITIVE TRAITS (pick 2)', T.positive, 'positive');
    group('NEGATIVE TRAIT (pick 1)', T.negative, 'negative');

    // Details box
    const ih = y + h - cy;
    k.rect(x, cy, w, ih, Cc.field, Cc.frame);
    let ty = cy + 5;
    const add = (s, o) => {
      const t = k.text(x + 8, ty, s, Object.assign({ wrap: w - 16 }, o));
      ty += t.height + 2;
    };
    const t = this.focusTrait ? T.get(this.focusTrait) : null;
    if (!t) {
      add('Tap a trait for details.', { size: 11 });
      add('Positive ' + P.positive.length + '/2    Negative ' + P.negative.length + '/1', { size: 11, bold: true, color: Cc.goldTxt });
      return;
    }
    add(t.name.toUpperCase() + ' (' + t.type + ')', { size: 12, bold: true, color: t.type === 'positive' ? Cc.goldTxt : '#ff9a9a' });
    add(t.desc, { size: 11 });
    T.describeEffects(t.effects).forEach((l) => add(l, { size: 10, color: '#9fe0a0' }));
  }

  pickTrait(t, type) {
    const d = TLT.Session.draft;
    const list = type === 'positive' ? d.personality.positive : d.personality.negative;
    const max = type === 'positive' ? 2 : 1;
    this.focusTrait = t.id;

    const i = list.indexOf(t.id);
    if (i > -1) {
      list.splice(i, 1);
    } else {
      if (list.length >= max) {
        if (max === 1) {
          list.length = 0;
        } else {
          TLT.UI.toast(this, 'Only 2 positive traits. Tap one to remove it first.');
          this.refresh();
          return;
        }
      }
      list.push(t.id);
    }
    this.refresh();
  }

  // ---------- step 6: attributes ----------

  s5(k, d, x, y, w, h) {
    const Cc = TLT.UI.C;
    const S = TLT.Stats;
    const left = S.ATTR_POOL - TLT.Character.pointsSpent(d);
    const hh = 30;

    k.text(x + 4, y + hh / 2, 'POINTS LEFT: ' + left + ' / ' + S.ATTR_POOL, {
      size: 13, bold: true, color: left === 0 ? '#9be39b' : Cc.goldTxt, oy: 0.5
    });
    k.button(x + w - 36, y + hh / 2, 70, hh - 4, 'RESET', () => {
      d.attributes.allocation = {};
      S.ATTR_IDS.forEach((id) => { d.attributes.allocation[id] = 0; });
      this.refresh();
    }, { size: 11 });
    k.button(x + w - 36 - 76, y + hh / 2, 70, hh - 4, 'AUTO', () => {
      TLT.Character.autoAllocate(d);
      this.refresh();
    }, { size: 11, fill: Cc.good });

    const rh = Math.min(38, Math.floor((h - hh - 18) / 5));
    const lw = Math.min(104, Math.round(w * 0.26));
    const bt = 32;
    const sg = (n) => (n >= 0 ? '+' : '') + n;

    S.ATTRIBUTES.forEach((a, i) => {
      const ry = y + hh + 4 + i * rh;
      const cy = ry + (rh - 2) / 2;
      const alloc = d.attributes.allocation[a.id];
      const v = d.attributes.values[a.id];
      const bd = d.attributes.breakdown[a.id];

      k.text(x + 4, cy, a.name, { size: 12, bold: true, color: Cc.goldTxt, oy: 0.5, fit: lw - 6 });
      k.button(x + lw + bt / 2, cy, bt - 2, rh - 4, '-', () => {
        d.attributes.allocation[a.id] -= 1;
        this.refresh();
      }, { size: 18, enabled: alloc > 0 });
      k.button(x + w - bt / 2, cy, bt - 2, rh - 4, '+', () => {
        d.attributes.allocation[a.id] += 1;
        this.refresh();
      }, {
        size: 18,
        enabled: alloc < S.ATTR_MAX_POINTS && left > 0,
        onDisabled: () => TLT.UI.toast(this, left > 0 ? 'Max ' + S.ATTR_MAX_POINTS + ' points per attribute.' : 'No points left. Remove one first.')
      });

      const bx = x + lw + bt;
      const bw = w - lw - 2 * bt;
      k.bar(bx + 2, ry + 2, bw - 4, rh - 6, v / 100, 0x4a8a5a);
      k.text(bx + 8, cy, String(v), { size: 14, bold: true, color: '#ffffff', oy: 0.5 });
      k.text(bx + bw - 8, cy, bd.base + ' ' + sg(bd.job) + ' ' + sg(bd.traits) + ' ' + sg(bd.background) + ' ' + sg(bd.points), {
        size: 10, color: '#dfe8ff', ox: 1, oy: 0.5
      });
    });

    k.text(x + 2, y + h - 2, 'Shown: base  job  traits  background  points(x' + S.ATTR_POINT_VALUE + ')', {
      size: 10, color: Cc.dim, oy: 1
    });
  }

  // ---------- step 7: skills ----------

  s6(k, d, x, y, w, h) {
    const Cc = TLT.UI.C;
    const S = TLT.Stats;
    const I = d.skills.interests;

    k.text(x + 4, y + 9, 'INTERESTS ' + I.length + '/' + S.MAX_INTERESTS + '  (tap a skill: +' + S.INTEREST_BONUS + ')', {
      size: 12, bold: true, color: Cc.goldTxt, oy: 0.5, fit: w - 8
    });

    const top = y + 24;
    const gap = 4;
    const cw = (w - gap) / 2;
    const rh = Math.max(22, Math.min(34, Math.floor((h - 24 - gap * 5) / 6)));

    S.SKILLS.forEach((s, i) => {
      const col = Math.floor(i / 6);
      const r = i % 6;
      const cx = x + col * (cw + gap);
      const cy = top + r * (rh + gap);
      const v = d.skills.values[s.id];
      const on = I.indexOf(s.id) > -1;

      const bg = this.add.rectangle(cx + cw / 2, cy + rh / 2, cw, rh, Cc.field)
        .setStrokeStyle(2, on ? 0xffe9a0 : Cc.frame).setInteractive();
      k.keep(bg);
      let pressed = false;
      bg.on('pointerdown', () => { pressed = true; });
      bg.on('pointerout', () => { pressed = false; });
      bg.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        this.toggleInterest(s.id);
      });

      const fw = Math.max(1, Math.round((cw - 4) * v / 100));
      k.rect(cx + 2, cy + 2, fw, rh - 4, on ? 0x9a7a22 : 0x3f6f4f);
      k.text(cx + 6, cy + rh / 2, (on ? '* ' : '') + s.name, { size: 12, bold: true, color: '#ffffff', oy: 0.5, fit: cw - 40 });
      k.text(cx + cw - 6, cy + rh / 2, String(v), { size: 12, bold: true, color: '#ffffff', ox: 1, oy: 0.5 });
    });
  }

  toggleInterest(id) {
    const I = TLT.Session.draft.skills.interests;
    const i = I.indexOf(id);
    if (i > -1) {
      I.splice(i, 1);
    } else if (I.length >= TLT.Stats.MAX_INTERESTS) {
      TLT.UI.toast(this, 'Only ' + TLT.Stats.MAX_INTERESTS + ' interests. Tap one to remove it.');
      return;
    } else {
      I.push(id);
    }
    this.refresh();
  }

  // ---------- step 8: background ----------

  s7(k, d, x, y, w, h) {
    const Cc = TLT.UI.C;
    const B = TLT.Backgrounds;
    const rh = Math.min(36, Math.floor(h / 7));
    const lw = 100;

    B.categories.forEach((cat, i) => {
      const opt = B.get(cat.id, d.background[cat.id]);
      const step = (dir) => {
        const n = cat.options.length;
        let idx = cat.options.findIndex((o) => o.id === d.background[cat.id]);
        if (idx < 0) idx = dir > 0 ? -1 : 0;
        idx = (idx + dir + n) % n;
        d.background[cat.id] = cat.options[idx].id;
        this.bgFocus = cat.id;
        this.refresh();
      };
      k.arrowRow(x, y + i * rh, w, rh - 4, cat.label.replace('Economic Status', 'Economy').replace('Personal History', 'History'),
        opt ? opt.name : '(choose)', () => step(-1), () => step(1), { labelW: lw });
    });

    // Optional narrative note
    const ny = y + 4 * rh;
    const note = d.background.note;
    k.text(x + 4, ny + (rh - 4) / 2, 'Note', { size: 12, bold: true, color: Cc.goldTxt, oy: 0.5 });
    k.button(x + lw + (w - lw) / 2, ny + (rh - 4) / 2, w - lw, rh - 4,
      note ? (note.length > 26 ? note.slice(0, 26) + '...' : note) : '(optional: tap to write)',
      () => this.editText('Personal note (optional)', d.background.note, 120, (v) => { d.background.note = v; }),
      { size: 12, fill: note ? Cc.btn : 0x3d4a6b });

    // Details box
    const iy = y + 5 * rh;
    const ih = y + h - iy;
    k.rect(x, iy, w, ih, Cc.field, Cc.frame);
    let cy = iy + 5;
    const add = (s, o) => {
      const t = k.text(x + 8, cy, s, Object.assign({ wrap: w - 16 }, o));
      cy += t.height + 2;
    };
    const cat = B.getCategory(this.bgFocus);
    const opt = cat ? B.get(cat.id, d.background[cat.id]) : null;
    if (!opt) {
      add('Use < > to choose. Each choice adds a story and small bonuses.', { size: 11 });
    } else {
      add(cat.label.toUpperCase() + ': ' + opt.name, { size: 12, bold: true, color: Cc.goldTxt });
      add(opt.desc, { size: 11 });
      B.describe(opt).forEach((l) => add(l, { size: 10, color: '#9fe0a0' }));
    }
  }
};
