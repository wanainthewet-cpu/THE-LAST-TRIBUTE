window.TLT = window.TLT || {};

// Character summary. Two modes:
//   'review' : just created or edited, not saved yet -> EDIT / CONFIRM CHARACTER
//   'view'   : a saved Tribute -> BACK / EDIT / SIMULATE / DELETE
TLT.SummaryScene = class SummaryScene extends Phaser.Scene {
  constructor() {
    super('SummaryScene');
  }

  create() {
    const S = TLT.Session;
    if (!S.draft) {
      this.scene.start('MenuScene');
      return;
    }
    this.alive = true;
    this.saving = false;
    this.tab = 0;
    this.bucket = [];
    TLT.Character.compute(S.draft);

    this.cameras.main.setBackgroundColor('#12101a');
    this.scale.on('resize', this.build, this);
    this.events.once('shutdown', () => {
      this.alive = false;
      this.scale.off('resize', this.build, this);
    });
    this.build();
  }

  later() {
    this.time.delayedCall(0, () => this.build());
  }

  build() {
    this.bucket.forEach((o) => { if (o && o.destroy) o.destroy(); });
    this.bucket = [];

    const S = TLT.Session;
    const d = S.draft;
    const UI = TLT.UI;
    const Cc = UI.C;
    const view = S.mode === 'view';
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
    k.text(10, topH / 2, 'TRIBUTE SUMMARY', { size: 13, bold: true, color: Cc.goldTxt, oy: 0.5 });
    k.text(W - 10, topH / 2, view ? 'COMPLETED TRIBUTE PROFILE' : 'REVIEW - NOT SAVED YET', {
      size: 12, bold: true, color: view ? '#9be39b' : '#ffb27a', ox: 1, oy: 0.5, fit: W * 0.55
    });

    // Left: portrait and key facts
    k.panel(pad, py, leftW, ph);
    const fh = ph - 12 - 62;
    k.rect(pad + 6, py + 6, leftW - 12, fh, Cc.field, Cc.frame);
    const key = TLT.CharacterSprite.ensure(this, d.appearance);
    const sc = Math.max(2, Math.min(8, Math.floor((fh - 16) / 30), Math.floor((leftW - 20) / 16)));
    const sx = pad + leftW / 2;
    const sb = py + 6 + fh - 10;
    k.keep(this.add.ellipse(sx, sb, 16 * sc, 4 * sc, 0x000000, 0.35));
    k.keep(this.add.image(sx, sb, key).setOrigin(0.5, 1).setScale(sc));

    const occ = TLT.Occupations.get(d.occupation.id);
    k.text(sx, py + ph - 50, TLT.Character.fullName(d), { size: 12, bold: true, color: Cc.goldTxt, ox: 0.5, oy: 0.5, fit: leftW - 12 });
    k.text(sx, py + ph - 33, 'Age ' + d.identity.age + '  District ' + d.district.number, { size: 11, ox: 0.5, oy: 0.5, fit: leftW - 12 });
    k.text(sx, py + ph - 17, occ ? occ.name : '', { size: 11, ox: 0.5, oy: 0.5, fit: leftW - 12 });

    // Right: tabs + content
    const tabs = ['PROFILE', 'TRAITS', 'ATTRIBUTES', 'SKILLS', 'BACKGROUND'];
    const tw = (rw - 4 * 4) / 5;
    tabs.forEach((name, i) => {
      k.button(rx + i * (tw + 4) + tw / 2, py + 14, tw, 28, name, () => { this.tab = i; this.later(); },
        { size: 10, fill: this.tab === i ? Cc.gold : Cc.btn });
    });
    const cy0 = py + 34;
    const chh = ph - 34;
    k.panel(rx, cy0, rw, chh);
    this.renderTab(k, d, rx + 10, cy0 + 10, rw - 20, chh - 20);

    // Bottom buttons
    k.rect(0, H - botH, W, botH, Cc.dark);
    k.rect(0, H - botH, W, 2, Cc.hi);
    const by = H - botH / 2;
    const bh = botH - 10;

    const edit = () => {
      S.step = 0;
      if (S.mode === 'view') S.mode = 'edit';
      this.scene.start('CreatorScene');
    };

    if (view) {
      k.button(pad + 50, by, 100, bh, '< BACK', () => {
        S.draft = null;
        this.scene.start('MenuScene');
      }, { size: 13 });
      k.button(W / 2 - 62, by, 100, bh, 'EDIT', edit, { size: 13 });
      k.button(W / 2 + 66, by, 120, bh, 'SIMULATE', () => this.onSimulate(), { size: 13, fill: Cc.good });
      k.button(W - pad - 50, by, 100, bh, 'DELETE', () => this.onDelete(), { size: 13, fill: Cc.danger });
    } else {
      k.button(pad + 54, by, 108, bh, '< EDIT', edit, { size: 13 });
      k.button(W - pad - 100, by, 200, bh, 'CONFIRM CHARACTER', () => this.onConfirm(), { size: 13, fill: Cc.good });
    }
  }

  // ---------- tab content ----------

  renderTab(k, d, x, y, w, h) {
    const Cc = TLT.UI.C;
    const St = TLT.Stats;
    const id = d.identity;
    let cy = y;
    const lw = Math.min(96, Math.round(w * 0.28));

    const row = (label, value, color) => {
      k.text(x, cy, label, { size: 11, bold: true, color: Cc.goldTxt });
      const t = k.text(x + lw, cy, value, { size: 12, wrap: w - lw, color: color || '#ffffff' });
      cy += Math.max(14, t.height) + 4;
    };

    if (this.tab === 0) {
      const dist = TLT.Districts.get(d.district.number);
      const occ = TLT.Occupations.get(d.occupation.id);
      const g = TLT.Character.GENDERS.find((o) => o.id === id.gender);
      row('Name', TLT.Character.fullName(d));
      row('Age', String(id.age));
      row('Gender', (g ? g.name : '') + ' (' + id.pronouns + ')');
      row('District', dist ? dist.num + ': ' + dist.name + ' (' + dist.industry + ')' : '?');
      row('Occupation', occ ? occ.name : '?');
      if (occ) row('', occ.desc, Cc.txt);
      row('Tribute ID', d.id, Cc.dim);

    } else if (this.tab === 1) {
      const P = d.personality;
      const show = (label, tid) => {
        const t = TLT.Traits.get(tid);
        if (!t) return;
        row(label, t.name + ' - ' + t.desc, t.type === 'positive' ? '#ffffff' : '#ffb0b0');
        const fx = TLT.Traits.describeEffects(t.effects).join(' | ');
        if (fx) {
          k.text(x + lw, cy - 2, fx, { size: 10, color: '#9fe0a0', wrap: w - lw });
          cy += 14;
        }
      };
      show('Positive', P.positive[0]);
      show('Positive', P.positive[1]);
      show('Negative', P.negative[0]);

    } else if (this.tab === 2) {
      const rh = Math.min(38, Math.floor(h / 5));
      const sg = (n) => (n >= 0 ? '+' : '') + n;
      St.ATTRIBUTES.forEach((a, i) => {
        const ry = y + i * rh;
        const cm = ry + (rh - 2) / 2;
        const v = d.attributes.values[a.id];
        const bd = d.attributes.breakdown[a.id];
        k.text(x + 2, cm, a.name, { size: 12, bold: true, color: Cc.goldTxt, oy: 0.5 });
        k.bar(x + 104, ry + 2, w - 104, rh - 6, v / 100, 0x4a8a5a);
        k.text(x + 112, cm, String(v), { size: 14, bold: true, color: '#ffffff', oy: 0.5 });
        k.text(x + w - 8, cm, bd.base + ' ' + sg(bd.job) + ' ' + sg(bd.traits) + ' ' + sg(bd.background) + ' ' + sg(bd.points), {
          size: 10, color: '#dfe8ff', ox: 1, oy: 0.5
        });
      });

    } else if (this.tab === 3) {
      const gap = 4;
      const cw = (w - gap) / 2;
      const rh = Math.max(22, Math.min(34, Math.floor((h - gap * 5) / 6)));
      St.SKILLS.forEach((s, i) => {
        const col = Math.floor(i / 6);
        const r = i % 6;
        const cx = x + col * (cw + gap);
        const cyy = y + r * (rh + gap);
        const v = d.skills.values[s.id];
        const on = d.skills.interests.indexOf(s.id) > -1;
        k.rect(cx, cyy, cw, rh, Cc.field, on ? 0xffe9a0 : Cc.frame);
        k.rect(cx + 2, cyy + 2, Math.max(1, Math.round((cw - 4) * v / 100)), rh - 4, on ? 0x9a7a22 : 0x3f6f4f);
        k.text(cx + 6, cyy + rh / 2, (on ? '* ' : '') + s.name, { size: 12, bold: true, color: '#ffffff', oy: 0.5, fit: cw - 40 });
        k.text(cx + cw - 6, cyy + rh / 2, String(v), { size: 12, bold: true, color: '#ffffff', ox: 1, oy: 0.5 });
      });

    } else {
      const B = TLT.Backgrounds;
      B.categories.forEach((cat) => {
        const o = B.get(cat.id, d.background[cat.id]);
        row(cat.label.replace('Economic Status', 'Economy').replace('Personal History', 'History'),
          o ? o.name + ' - ' + o.desc : '?');
      });
      if (d.background.note) row('Note', d.background.note, Cc.txt);
      const f = d.background.derived.flags;
      const bits = [];
      if (f.tesserae !== undefined) bits.push('Tesserae ' + f.tesserae);
      if (f.startNutrition !== undefined) bits.push('Start nutrition ' + (f.startNutrition > 0 ? '+' : '') + f.startNutrition);
      if (bits.length) row('Start', bits.join(', '), '#9fe0a0');
    }
  }

  // ---------- actions ----------

  // Enter the controlled test simulation with a read-only copy of the profile
  onSimulate() {
    const S = TLT.Session;
    const tribute = TLT.Character.clone(S.draft);
    TLT.Character.compute(tribute);
    this.scene.start('GameScene', { tribute: tribute });
  }

  onConfirm() {
    if (this.saving) return;
    const S = TLT.Session;
    const d = S.draft;
    const bad = TLT.Character.validateAll(d);
    if (bad) {
      S.step = bad.step;
      TLT.UI.toast(this, bad.msg);
      this.time.delayedCall(900, () => this.scene.start('CreatorScene'));
      return;
    }

    this.saving = true;
    TLT.Character.compute(d);
    d.status = 'completed';
    d.updatedAt = Date.now();
    d.schemaVersion = TLT.Character.SCHEMA_VERSION;

    TLT.Store.save(d).then(() => {
      this.saving = false;
      if (!this.alive) return;
      S.mode = 'view';
      TLT.UI.toast(this, TLT.Store.persistent() ? 'Tribute saved!' : 'Saved for this session only (storage unavailable).');
      this.build();
    }).catch((err) => {
      console.error(err);
      this.saving = false;
      d.status = 'draft';
      if (this.alive) TLT.UI.toast(this, 'Save failed. Please try again.');
    });
  }

  onDelete() {
    TLT.UI.confirm(this, 'Delete this Tribute forever?', () => {
      const S = TLT.Session;
      TLT.Store.remove(S.draft.id).then(() => {
        S.draft = null;
        if (this.alive) this.scene.start('MenuScene');
      }).catch((err) => {
        console.error(err);
        if (this.alive) TLT.UI.toast(this, 'Delete failed. Please try again.');
      });
    }, { yes: 'DELETE', no: 'KEEP' });
  }
};