window.TLT = window.TLT || {};

// Tribute Registry: saved characters, new tribute, and the Phase 1/2 test arena.
TLT.MenuScene = class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    this.bucket = [];
    this.chars = null;
    this.loadError = false;
    this.page = 0;
    this.alive = true;

    const back = document.getElementById('backBtn');
    if (back) back.style.display = 'none';

    this.cameras.main.setBackgroundColor('#12101a');
    this.scale.on('resize', this.build, this);
    this.events.once('shutdown', () => {
      this.alive = false;
      this.scale.off('resize', this.build, this);
    });

    this.build();

    TLT.Store.getAll().then((list) => {
      if (!this.alive) return;
      this.chars = list.filter((c) => c.status === 'completed');
      this.build();
    }).catch((err) => {
      console.error(err);
      if (!this.alive) return;
      this.chars = [];
      this.loadError = true;
      this.build();
    });
  }

  build() {
    this.bucket.forEach((o) => { if (o && o.destroy) o.destroy(); });
    this.bucket = [];

    const UI = TLT.UI;
    const Cc = UI.C;
    const k = UI.kit(this, this.bucket);
    const W = this.scale.width;
    const H = this.scale.height;

    k.rect(0, 0, W, H, 0x12101a);
    k.text(W / 2, 20, 'THE LAST TRIBUTE', { size: 26, bold: true, color: Cc.goldTxt, ox: 0.5, oy: 0.5, fit: W - 20 });
    k.text(W / 2, 46, 'TRIBUTE REGISTRY', { size: 12, color: Cc.dim, ox: 0.5, oy: 0.5 });

    // Left column
    const lx = 12;
    const lw = Math.round(Math.min(W * 0.34, 260));
    const top = 74;
    k.button(lx + lw / 2, top + 26, lw, 52, 'NEW TRIBUTE', () => {
      TLT.Session.draft = TLT.Character.blank();
      TLT.Session.step = 0;
      TLT.Session.mode = 'new';
      this.scene.start('CreatorScene');
    }, { size: 16, fill: Cc.good });

    k.button(lx + lw / 2, top + 26 + 64, lw, 44, 'TEST ARENA', () => {
      const back = document.getElementById('backBtn');
      if (back) back.style.display = 'block';
      this.scene.start('GameScene');
    }, { size: 14 });

    k.text(lx + 2, top + 26 + 64 + 30, 'Test Arena: the Phase 1-2 world\n(movement and interaction).', {
      size: 10, color: Cc.dim, wrap: lw
    });
    k.text(lx + 2, H - 18, 'v' + TLT.CONFIG.VERSION, { size: 11, color: Cc.dim });

    // Right panel: saved tributes
    const px = lx + lw + 14;
    const pw = W - px - 12;
    const py = 68;
    const ph = H - py - 12;
    k.panel(px, py, pw, ph);

    const list = this.chars;
    const count = list ? list.length : 0;
    k.text(px + 10, py + 14, 'SAVED TRIBUTES' + (list ? ' (' + count + ')' : ''), {
      size: 13, bold: true, color: Cc.goldTxt, oy: 0.5
    });

    if (!list) {
      k.text(px + pw / 2, py + ph / 2, 'Loading...', { size: 14, ox: 0.5, oy: 0.5 });
      return;
    }
    if (this.loadError || !TLT.Store.persistent()) {
      k.text(px + pw - 10, py + 14, 'STORAGE OFF: not saved', { size: 10, color: '#ff9a9a', ox: 1, oy: 0.5 });
    }
    if (count === 0) {
      k.text(px + pw / 2, py + ph / 2, 'No tributes yet.\nTap NEW TRIBUTE to create one.', {
        size: 13, ox: 0.5, oy: 0.5, align: 'center'
      });
      return;
    }

    const cardH = 64;
    const pitch = 70;
    const perPage = Math.max(1, Math.floor((ph - 34 - 36) / pitch));
    const pages = Math.ceil(count / perPage);
    if (this.page >= pages) this.page = pages - 1;
    if (this.page < 0) this.page = 0;

    const slice = list.slice(this.page * perPage, this.page * perPage + perPage);
    const cx = px + 8;
    const cw = pw - 16;

    slice.forEach((ch, i) => {
      const y = py + 32 + i * pitch;
      const bg = this.add.rectangle(cx + cw / 2, y + cardH / 2, cw, cardH, Cc.field)
        .setStrokeStyle(2, Cc.frame).setInteractive();
      k.keep(bg);

      let pressed = false;
      bg.on('pointerdown', () => { pressed = true; bg.setFillStyle(Cc.btnDown); });
      bg.on('pointerout', () => { pressed = false; bg.setFillStyle(Cc.field); });
      bg.on('pointerup', () => {
        if (!pressed) return;
        pressed = false;
        TLT.Session.draft = TLT.Character.clone(ch);
        TLT.Character.compute(TLT.Session.draft);
        TLT.Session.mode = 'view';
        this.scene.start('SummaryScene');
      });

      const key = TLT.CharacterSprite.ensure(this, ch.appearance);
      k.keep(this.add.image(cx + 34, y + cardH - 2, key).setOrigin(0.5, 1).setScale(2));

      const occ = TLT.Occupations.get(ch.occupation.id);
      const tx = cx + 74;
      const room = cw - 74 - 8;
      k.text(tx, y + 8, TLT.Character.fullName(ch), { size: 14, bold: true, color: Cc.goldTxt, fit: room });
      k.text(tx, y + 28, 'District ' + ch.district.number + '  -  ' + (occ ? occ.name : '?'), { size: 12, fit: room });
      k.text(tx, y + 44, 'Age ' + ch.identity.age + '  -  ' + ch.identity.pronouns + '   (tap to view)', {
        size: 10, color: Cc.dim, fit: room
      });
    });

    if (pages > 1) {
      const by = py + ph - 22;
      k.button(px + pw / 2 - 70, by, 44, 30, '<', () => { this.page = Math.max(0, this.page - 1); this.later(); }, { size: 16, enabled: this.page > 0 });
      k.text(px + pw / 2, by, 'Page ' + (this.page + 1) + '/' + pages, { size: 12, ox: 0.5, oy: 0.5 });
      k.button(px + pw / 2 + 70, by, 44, 30, '>', () => { this.page = Math.min(pages - 1, this.page + 1); this.later(); }, { size: 16, enabled: this.page < pages - 1 });
    }
  }

  later() {
    this.time.delayedCall(0, () => this.build());
  }
};
