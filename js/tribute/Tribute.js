window.TLT = window.TLT || {};

// ---------- identity generator (reuses the real character model) ----------
TLT.TribGen = (function () {
  const MALE = ['Cato', 'Rowan', 'Silas', 'Thane', 'Gale', 'Jorin', 'Mace', 'Finn', 'Orin', 'Dax', 'Bram', 'Colt'];
  const FEMALE = ['Mara', 'Wren', 'Lyra', 'Tessa', 'Nell', 'Ivy', 'Cora', 'Rue', 'Brea', 'Sable', 'Pia', 'Joss'];
  const LAST = ['Hale', 'Marsh', 'Cross', 'Vale', 'Stone', 'Reed', 'Ash', 'Frost', 'Wells', 'Thorn', 'Lark', 'Voss'];
  const pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };

  function conflict(a, b) { return a.conflicts.indexOf(b.id) > -1 || b.conflicts.indexOf(a.id) > -1; }

  function make(usedNames) {
    const C = TLT.Character;
    const A = TLT.Appearance;
    const S = TLT.Stats;
    const T = TLT.Traits;
    const p = C.blank();
    const id = p.identity;

    id.gender = pick(C.GENDERS).id;
    id.pronouns = id.gender === 'male' ? 'he/him' : (id.gender === 'female' ? 'she/her' : 'they/them');
    const pool = id.gender === 'male' ? MALE : (id.gender === 'female' ? FEMALE : MALE.concat(FEMALE));
    for (let i = 0; i < 8; i++) {
      id.firstName = pick(pool);
      if ((usedNames || []).indexOf(id.firstName) < 0) break;
    }
    id.lastName = pick(LAST);
    id.nickname = '';
    id.age = 12 + Math.floor(Math.random() * 7);

    const ap = p.appearance;
    ap.hairstyle = pick(A.hairstyles).id;
    ap.hairColor = pick(A.hairColors).id;
    ap.skinTone = pick(A.skinTones).id;
    ap.face = pick(A.faces).id;
    ap.bodyType = pick(A.bodyTypes).id;
    ap.height = pick(A.heights).id;
    ap.clothing = pick(A.clothing).id;

    p.district.number = 1 + Math.floor(Math.random() * 12);
    p.occupation.id = pick(TLT.Occupations.list).id;

    p.personality.positive = ['observant', 'patient'];
    p.personality.negative = ['greedy'];
    for (let k = 0; k < 40; k++) {
      const a = pick(T.positive);
      const b = pick(T.positive);
      const n = pick(T.negative);
      if (a.id === b.id || conflict(a, b) || conflict(a, n) || conflict(b, n)) continue;
      p.personality.positive = [a.id, b.id];
      p.personality.negative = [n.id];
      break;
    }

    const al = p.attributes.allocation;
    S.ATTR_IDS.forEach(function (k) { al[k] = 0; });
    let left = S.ATTR_POOL;
    while (left > 0) {
      const k = pick(S.ATTR_IDS);
      if (al[k] < S.ATTR_MAX_POINTS) { al[k]++; left--; }
    }
    const ids = S.SKILL_IDS.slice();
    p.skills.interests = [];
    for (let k = 0; k < S.MAX_INTERESTS; k++) p.skills.interests.push(ids.splice(Math.floor(Math.random() * ids.length), 1)[0]);

    TLT.Backgrounds.categories.forEach(function (cat) { p.background[cat.id] = pick(cat.options).id; });
    C.compute(p);
    p.status = 'npc';
    return p;
  }

  return { make: make };
})();

// ---------- hearing: the generic Phase 15 listener, for humans ----------
TLT.TributeListener = class TributeListener extends TLT.NoiseListener {
  constructor(t) { super(); this.t = t; }
  get id() { return this.t.id; }
  pos() { return { x: this.t.gx, y: this.t.gy }; }
  hearing() {
    const t = this.t;
    return (1 + (t.pm.noticeRange || 0)) * (t.sleeping() ? 0.5 : 1);
  }
  onNoise(e, info) { this.t.hear(e, info); }
};

// ---------- the Tribute ----------
(function () {
  const cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const cl100 = function (v) { return cl(v, 0, 100); };
  const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
  const T = function () { return TLT.TribConfig; };
  const COLORS = [0xff7a5a, 0x5ad0ff, 0xffd05a, 0xb07aff, 0x7aff9a, 0xff7ac8];
  const DX = [1, -1, 0, 0, 1, 1, -1, -1];
  const DY = [0, 0, 1, -1, 1, -1, 1, -1];

  const STATE_OF = { flee: 'FLEE', avoid: 'AVOID', hide: 'HIDE', alert: 'ALERT', shelter: 'SHELTER', drinkWater: 'DRINK',
    drinkPack: 'DRINK', eat: 'EAT', treat: 'TREAT', rest: 'REST', sleep: 'SLEEP', gather: 'GATHER', pickup: 'PICKUP',
    investigate: 'INVESTIGATE', explore: 'EXPLORE', idle: 'IDLE' };
  const STATE_TEXT = { IDLE: 'stands about', FLEE: 'is running away', AVOID: 'keeps well clear of you', HIDE: 'is hiding',
    ALERT: 'stands tense, listening', SHELTER: 'waits out the weather', DRINK: 'drinks', EAT: 'eats', TREAT: 'tends to their wounds',
    REST: 'rests', SLEEP: 'sleeps', GATHER: 'gathers materials', FORAGE: 'forages for food', PICKUP: 'picks something up',
    INVESTIGATE: 'creeps toward a sound', EXPLORE: 'explores the area', MOVE: 'walks' };

  // Breadth-first path on the wildlife blocked grid (tile centres, 8 directions, no corner cutting)
  function findPath(wl, sx, sy, gx, gy) {
    const N = wl.N;
    if (sx === gx && sy === gy) return [];
    const prev = new Array(N * N);
    for (let i = 0; i < N * N; i++) prev[i] = -2;
    const start = sy * N + sx;
    const q = [start];
    prev[start] = -1;
    let found = false;
    for (let h = 0; h < q.length; h++) {
      const cur = q[h];
      const cx = cur % N;
      const cy = (cur - cx) / N;
      if (cx === gx && cy === gy) { found = true; break; }
      for (let d = 0; d < 8; d++) {
        const nx = cx + DX[d];
        const ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        if (!wl.freeTile(nx, ny)) continue;
        if (d >= 4 && (!wl.freeTile(cx + DX[d], cy) || !wl.freeTile(cx, cy + DY[d]))) continue;
        const ni = ny * N + nx;
        if (prev[ni] !== -2) continue;
        prev[ni] = cur;
        q.push(ni);
      }
    }
    if (!found) return null;
    const out = [];
    let c = gy * N + gx;
    while (c !== -1 && c !== start) {
      const x = c % N;
      out.push({ x: x + 0.5, y: (c - x) / N + 0.5 });
      c = prev[c];
    }
    out.reverse();
    return out;
  }

  class Tribute {
    constructor(scene, mgr, rec, idx) {
      const K = T();
      const PK = TLT.PsyConfig.START;
      this.scene = scene;
      this.mgr = mgr;
      this.id = rec.id;
      this.profile = rec.profile;
      this.isTribute = true;
      this.priority = 2;
      this.isFlat = false;
      this.removed = false;
      this.w = 0;
      this.h = 0;
      this.interactDistance = 4;
      this.actions = ['observe_tribute'];

      this.mods = TLT.Needs.derive(this.profile);
      const init = TLT.Needs.initialState(this.mods);
      const s = rec.st || {};
      this.st = {};
      TLT.Needs.KEYS.forEach((k) => { this.st[k] = cl100(num(s[k], init[k])); });
      const ps = rec.psy || {};
      this.psy = { fear: cl100(num(ps.fear, 0)), anxiety: cl100(num(ps.anxiety, PK.anxiety)),
        loneliness: cl100(num(ps.loneliness, PK.loneliness)), sadness: cl100(num(ps.sadness, 0)),
        mf: cl100(num(ps.mf, PK.mf)), awakeH: cl(num(ps.awakeH, PK.awakeH), 0, 80) };
      this.body = new TLT.Body(rec.body);
      this.inv = TLT.Inventory.fromJSON(rec.inv);
      this.equipment = new TLT.Equipment(this.inv);
      this.equipment.load(rec.eq);
      this.wet = cl(num(rec.wet, 0), 0, 1);
      this.cap = TLT.Carry.capacity(this.profile);
      this.mem = Tribute.cleanMem(rec.mem);
      this.gx = rec.gx;
      this.gy = rec.gy;

      this.tr = {};
      (this.profile.personality.positive || []).concat(this.profile.personality.negative || []).forEach((id) => { this.tr[id] = true; });
      this.pm = this.profile.personality.modifiers || {};
      this.skillv = (this.profile.skills && this.profile.skills.values) || {};
      this.sneak = (this.skillv.stealth || 0) >= 30 && !!(this.tr.patient || this.tr.observant || this.tr.anxious || this.tr.cowardly);
      this.spd = 0.9 + Math.random() * 0.2;

      this.goal = null;
      this.failed = {};
      this.hidden = false;
      this.thinkMs = Math.random() * K.THINK_MS;
      this.jit = Math.random() * K.THINK_JIT;
      this.minAcc = Math.random() * K.NEEDS_MIN;
      this.threat = 0;
      this.threatPos = null;
      this.threatWhy = '';
      this.sawPerson = false;
      this.personD = 99;
      this.personPos = null;
      this.seenHuman = -999;
      this.alertEnd = -999;
      this.alertTh = 0;
      this.stepAcc = 0;
      this.workAcc = 0;
      this.color = COLORS[idx % COLORS.length];
      this.flip = false;
      this.moved = false;
      this.sightR = 6;
      this.sheltered = false;
      this.state = 'IDLE';
      this.alpha = 1;
      this.depth = 0;
      this.camps = scene.objects.filter(function (o) { return o.def && o.def.station === 'workbench'; });

      const key = TLT.CharacterSprite.ensure(scene, this.profile.appearance);
      this.shadow = scene.add.ellipse(0, 0, 24, 9, 0x000000, 0.35);
      this.ring = scene.add.ellipse(0, 0, 34, 13);
      this.ring.setStrokeStyle(2, this.color, 0.9);
      this.sprite = scene.add.image(0, 0, key).setOrigin(0.5, 1).setScale(2);
      this.tag = scene.add.text(0, 0, 'D' + this.profile.district.number, {
        fontFamily: '"Courier New", monospace', fontSize: '11px', fontStyle: 'bold',
        color: '#' + ('000000' + this.color.toString(16)).slice(-6), stroke: '#000000', strokeThickness: 3
      }).setOrigin(0.5, 1).setDepth(100000);
      this.nameLab = null;
      this.listener = new TLT.TributeListener(this);
      this.render(0);
    }

    static cleanMem(m) {
      m = (m && typeof m === 'object') ? m : {};
      const M = T().MEM;
      const pt = function (e) { return e && isFinite(e.x) && isFinite(e.y); };
      const arr = function (a, cap, ok) { return Array.isArray(a) ? a.filter(ok).slice(-cap) : []; };
      return {
        res: arr(m.res, M.res, function (e) { return pt(e) && typeof e.id === 'string'; }),
        water: arr(m.water, M.water, pt), rest: arr(m.rest, M.rest, pt), danger: arr(m.danger, M.danger, pt), sounds: []
      };
    }

    // ---------- small helpers ----------

    get name() { return this.profile.identity.firstName; }
    get menuTitle() { return this.profile.identity.firstName; }
    get fullName() { return TLT.Character.fullName(this.profile); }
    now() { return this.scene.sim.clock.minutes; }
    sleeping() { return !!(this.goal && this.goal.type === 'sleep' && this.goal.phase === 'act'); }
    dist(x, y) { return Math.hypot(x - this.gx, y - this.gy); }
    faceTo(x, y) { const d = (x - this.gx) - (y - this.gy); if (Math.abs(d) > 0.01) this.flip = d < 0; }
    gctx() {
      const t = this;
      return { skill: function (id) { return t.skillv[id] || 0; }, env: function () { return t.scene.sim.environment; } };
    }
    tile(x, y) { return TLT.Biomes.at(Math.floor(x), Math.floor(y)); }
    nearCamp() { return this.camps.some((o) => Math.hypot(o.gx + 0.5 - this.gx, o.gy + 0.5 - this.gy) <= 3); }

    eff() {
      let e = TLT.Needs.efficiency(this.st);
      e *= 1 - 0.25 * Math.max(0, (this.psy.mf - 60) / 40);
      const x = this.body.exposure;
      const m = Math.max(x.cold, x.heat);
      if (m > 0.5) e *= 1 - 0.3 * (m - 0.5) / 0.5;
      return cl(e, 0.4, 1);
    }

    actName() {
      const g = this.goal;
      if (!g) return 'idle';
      if (g.phase === 'move') return 'walking';
      switch (g.type) {
        case 'gather': return 'working';
        case 'rest': case 'shelter': case 'hide': return 'resting';
        case 'sleep': return 'sleeping';
        default: return 'idle';
      }
    }

    makeNoise(kind, i) {
      const bus = this.scene.noise;
      if (!bus) return;
      const N = T().NOISE;
      let m = 1 - N.skillCut * (this.skillv.stealth || 0) / 100;
      if (this.sneak) m *= N.sneakMul;
      bus.emit(this.id, kind, this.gx, this.gy, Math.min(1, i * m));
    }

    // ---------- memory ----------

    trim(list, cap) {
      while (list.length > cap) {
        let k = 0;
        for (let i = 1; i < list.length; i++) if ((list[i].t || 0) < (list[k].t || 0)) k = i;
        list.splice(k, 1);
      }
    }

    learnRes(n, min) {
      let e = this.mem.res.find(function (r) { return r.id === n.id; });
      if (!e) {
        e = { id: n.id, x: n.gx + 0.5, y: n.gy + 0.5, rid: n.res.id, t: min, d: 0 };
        this.mem.res.push(e);
        this.trim(this.mem.res, T().MEM.res);
      }
      e.t = min;
      e.d = n.node.qty <= 0 ? min : 0;
    }

    learnWater(s, min) {
      if (this.mem.water.some(function (w) { return Math.abs(w.x - s.x) < 0.1 && Math.abs(w.y - s.y) < 0.1; })) return;
      this.mem.water.push({ x: s.x, y: s.y, t: min });
      this.trim(this.mem.water, T().MEM.water);
    }

    remember(list, x, y, extra, cap) {
      const min = this.now();
      const e = list.find(function (r) { return Math.hypot(r.x - x, r.y - y) < 1.5; });
      if (e) { e.t = min; return; }
      list.push(Object.assign({ x: x, y: y, t: min }, extra || {}));
      this.trim(list, cap);
    }

    dangerAt(x, y) {
      const M = T().MEM;
      const min = this.now();
      let v = 0;
      this.mem.danger.forEach((e) => {
        const age = min - e.t;
        if (age >= M.dangerLife) return;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < 3.5) v = Math.max(v, (1 - age / M.dangerLife) * (1 - d / 3.5));
      });
      return v;
    }

    initKnowledge() {
      const sc = this.scene;
      const min = this.now();
      const K = T().START;
      const spots = sc.wildlife.drinkSpots;
      for (let i = 0; i < K.water && spots.length; i++) this.learnWater(spots[Math.floor(Math.random() * spots.length)], min);
      if (sc.nodes) {
        const food = sc.nodes.list.filter(function (n) { return n.res.id === 'berries' || n.res.id === 'fruit'; });
        const all = sc.nodes.list.slice();
        for (let i = 0; i < K.res; i++) {
          const src = (i === 0 && food.length) ? food : all;
          if (src.length) this.learnRes(src[Math.floor(Math.random() * src.length)], min);
        }
      }
    }

    // ---------- perception (no omniscience) ----------

    sight() {
      const c = this.mgr.ctx;
      const S = T().SIGHT;
      const tk = this.skillv.tracking || 0;
      return S.base * (S.minDay + (1 - S.minDay) * c.day) * c.vis * (1 + (this.pm.noticeRange || 0)) *
        (1 + S.tracking * tk / 100) * (this.sleeping() ? 0.3 : 1);
    }

    perceive() {
      const sc = this.scene;
      const c = this.mgr.ctx;
      const min = c.minutes;
      const R = this.sightR = this.sight();
      this.sheltered = this.tile(this.gx, this.gy) === 'forest';

      // predators seen
      let th = 0;
      let tp = null;
      let why = '';
      sc.wildlife.list.forEach((a) => {
        if (TLT.PsyConfig.PREDATORS.indexOf(a.sp.id) < 0 || a.dying) return;
        const d = Math.hypot(a.gx - this.gx, a.gy - this.gy);
        if (d > R) return;
        const lv = cl(1.25 * (1 - d / R), 0, 1);
        if (lv > th) { th = lv; tp = { x: a.gx, y: a.gy }; why = 'A ' + a.sp.name.toLowerCase() + ' is close'; }
        if (lv >= 0.25) this.remember(this.mem.danger, a.gx, a.gy, { why: a.sp.id }, T().MEM.danger);
      });

      // sounds heard
      const M = T().MEM;
      this.mem.sounds = this.mem.sounds.filter(function (s) { return min - s.t < M.soundLife; });
      this.mem.sounds.forEach((s) => {
        const age = min - s.t;
        if (age >= 4) return;
        const v = s.th * (1 - age / 4);
        if (v > th) { th = v; tp = { x: s.x, y: s.y }; why = 'A sudden noise nearby'; }
      });
      this.threat = th;
      this.threatPos = tp;
      this.threatWhy = why;
      if (th > 0.1) this.psy.fear = cl100(this.psy.fear + th * 10 * cl(1 - (this.pm.fearResistance || 0), 0.4, 1.6));

      // the player: seen only if bright, close and not well hidden
      const pl = sc.player;
      const d = Math.hypot(pl.gx - this.gx, pl.gy - this.gy);
      let pm = 1;
      if (pl.hidden) pm *= T().SIGHT.hidden;
      if (sc.stealth) {
        const Mo = TLT.StealthConfig.MODE[sc.stealth.mode];
        pm *= pl.moving ? Mo.sight : 1 - (1 - Mo.sight) * 0.5;
      }
      this.sawPerson = d <= R * pm || d <= 2;
      this.personD = d;
      this.personPos = this.sawPerson ? { x: pl.gx, y: pl.gy } : null;
      let sees = this.sawPerson;
      this.mgr.list.forEach((o) => { if (o !== this && Math.hypot(o.gx - this.gx, o.gy - this.gy) <= R * 0.8) sees = true; });
      if (sees) this.seenHuman = min;

      this.observe(R, min);
    }

    observe(R, min) {
      const sc = this.scene;
      if (sc.nodes) {
        sc.nodes.list.forEach((n) => {
          if (Math.hypot(n.gx + 0.5 - this.gx, n.gy + 0.5 - this.gy) <= R) this.learnRes(n, min);
        });
      }
      sc.wildlife.drinkSpots.forEach((s) => {
        if (Math.hypot(s.x - this.gx, s.y - this.gy) <= R * 0.8) this.learnWater(s, min);
      });
    }

    // a noise reached us (Phase 15 interface)
    hear(e, info) {
      const K = T().NOISE;
      const min = this.now();
      const err = info.d * 0.18 * K.posErr;
      const th = e.threat ? Math.min(1, 0.25 + 0.75 * info.strength) : e.i * info.strength * 0.9;
      this.mem.sounds.push({ x: e.x + (Math.random() - 0.5) * 2 * err, y: e.y + (Math.random() - 0.5) * 2 * err, t: min, i: e.i, th: th });
      while (this.mem.sounds.length > T().MEM.sounds) this.mem.sounds.shift();
      this.psy.fear = cl100(this.psy.fear + 14 * th * cl(1 - (this.pm.fearResistance || 0), 0.4, 1.6) * (this.tr.anxious ? 1.3 : 1));
      this.thinkMs = T().THINK_MS + 1;     // react at the next frame
    }

    fleeThr() {
      const t = 0.28 + 0.5 * (this.pm.fearResistance || 0) - (this.tr.anxious ? 0.06 : 0) -
        this.psy.fear / 100 * 0.1 - (this.psy.anxiety > 60 ? 0.04 : 0);
      return cl(t, 0.1, 0.6);
    }

    // ---------- choices of food, water and healing ----------

    foodChoice(desp) {
      let best = null;
      let bv = 0;
      this.inv.items.forEach((it) => {
        const d = TLT.Items.get(it.defId);
        if (!d || !(d.props.hunger > 0) || d.use !== 'eat') return;
        if (d.props.raw && !desp) return;
        if (d.props.perish && TLT.Fresh.value(it.condition) < 25) return;
        if (d.props.hunger > bv) { bv = d.props.hunger; best = it; }
      });
      return best;
    }

    drinkChoice() {
      let best = null;
      let bv = 0;
      this.inv.items.forEach((it) => {
        const d = TLT.Items.get(it.defId);
        if (d && d.props.thirst > bv && d.use === 'drink_water') { bv = d.props.thirst; best = it; }
      });
      return best;
    }

    healItem() {
      return this.inv.findByDef('bandage') || this.inv.findByDef('medicinal_herb');
    }

    hasWeapon() {
      return this.inv.items.some(function (it) { const d = TLT.Items.get(it.defId); return d && d.props.weapon; });
    }

    // ---------- places ----------

    standTile(gx, gy, w, h) {
      const wl = this.scene.wildlife;
      let best = null;
      let bd = 1e9;
      for (let ty = gy - 1; ty <= gy + h; ty++) {
        for (let tx = gx - 1; tx <= gx + w; tx++) {
          if (tx >= gx && tx < gx + w && ty >= gy && ty < gy + h) continue;
          if (!wl.freeTile(tx, ty)) continue;
          const d = Math.hypot(tx + 0.5 - this.gx, ty + 0.5 - this.gy);
          if (d < bd) { bd = d; best = { x: tx + 0.5, y: ty + 0.5 }; }
        }
      }
      return best;
    }

    pathTo(x, y) {
      const wl = this.scene.wildlife;
      const tx = Math.floor(x);
      const ty = Math.floor(y);
      if (!wl.freeTile(tx, ty)) return null;
      return findPath(wl, Math.floor(this.gx), Math.floor(this.gy), tx, ty);
    }

    restSpot(shel) {
      const c = this.mgr.ctx;
      const PL = TLT.PsyConfig.PLACE;
      const dark = 1 - c.day;
      const tiles = this.scene.wildlife.tilesIn(null);
      let best = null;
      let bs = -9;
      for (let i = 0; i < tiles.length; i++) {
        const tx = tiles[i].tx;
        const ty = tiles[i].ty;
        const x = tx + 0.5;
        const y = ty + 0.5;
        const b = TLT.Biomes.at(tx, ty);
        let v = 0.6 - (PL[b] || 0) * (0.4 + 0.6 * dark);
        if (this.camps.some(function (o) { return Math.hypot(o.gx + 0.5 - x, o.gy + 0.5 - y) <= 3; })) v += 0.35;
        v -= this.dangerAt(x, y) * 0.6;
        if (this.mem.rest.some(function (r) { return Math.hypot(r.x - x, r.y - y) < 1.5; })) v += 0.12;
        if (shel && b === 'forest') v += 0.35; else if (c.temp < 6 && b === 'forest') v += 0.1;
        v -= 0.03 * Math.hypot(x - this.gx, y - this.gy);
        v += Math.random() * 0.02;
        if (v > bs) { bs = v; best = { x: x, y: y }; }
      }
      return best;
    }

    waterSpot() {
      let best = null;
      let bd = 1e9;
      this.mem.water.forEach((w) => {
        if (this.dangerAt(w.x, w.y) > 0.35) return;
        const d = this.dist(w.x, w.y);
        if (d < bd) { bd = d; best = { x: w.x, y: w.y, d: d }; }
      });
      return best;
    }

    hideSpot() {
      if (!this.scene.nodes) return null;
      let best = null;
      let bd = 5;
      this.scene.nodes.list.forEach((n) => {
        if (n.actions.indexOf('hide') < 0) return;
        const d = this.dist(n.gx + 0.5, n.gy + 0.5);
        if (d >= bd) return;
        const s = this.standTile(n.gx, n.gy, 1, 1);
        if (s) { bd = d; best = { x: s.x, y: s.y, id: n.id }; }
      });
      return best;
    }

    fleeTile(from) {
      const tiles = this.scene.wildlife.tilesIn(null);
      const d0 = Math.hypot(this.gx - from.x, this.gy - from.y);
      const list = [];
      tiles.forEach((t) => {
        const x = t.tx + 0.5;
        const y = t.ty + 0.5;
        const dS = Math.hypot(x - this.gx, y - this.gy);
        if (dS > 10 || dS < 2) return;
        const dT = Math.hypot(x - from.x, y - from.y);
        if (dT <= d0) return;
        list.push({ x: x, y: y, s: dT - dS * 0.3 - this.dangerAt(x, y) * 4 });
      });
      list.sort(function (a, b) { return b.s - a.s; });
      for (let i = 0; i < Math.min(5, list.length); i++) if (this.pathTo(list[i].x, list[i].y)) return list[i];
      return null;
    }

    exploreTile() {
      const tiles = this.scene.wildlife.tilesIn(null);
      let best = null;
      let bs = -1e9;
      for (let k = 0; k < 8; k++) {
        const t = tiles[Math.floor(Math.random() * tiles.length)];
        const x = t.tx + 0.5;
        const y = t.ty + 0.5;
        const d = this.dist(x, y);
        if (d < 3 || d > 9) continue;
        const s = Math.random() * 3 - this.dangerAt(x, y) * 6 - (this.mem.rest.length ? 0 : 0);
        if (s > bs && this.pathTo(x, y)) { bs = s; best = { x: x, y: y }; }
      }
      return best;
    }

    // known resource nodes that are still worth visiting
    resNodes(fn) {
      const out = [];
      const nodes = this.scene.nodes;
      if (!nodes) return out;
      const min = this.now();
      const M = T().MEM;
      const wid = this.mgr.ctx.weather;
      this.mem.res.forEach((e) => {
        if (e.d && min - e.d < M.depletedLife) return;
        const n = nodes.list.find(function (x) { return x.id === e.id; });
        if (!n) return;
        if (n.node.qty <= 0) { e.d = min; return; }
        if (n.res.blockedWeather.indexOf(wid) > -1) return;
        if (fn && !fn(n)) return;
        if (this.dangerAt(e.x, e.y) > 0.35) return;
        out.push({ n: n, e: e, d: this.dist(e.x, e.y) });
      });
      return out.sort(function (a, b) { return a.d - b.d; });
    }

    // ---------- deciding ----------

    cands() {
      const out = [];
      const sc = this.scene;
      const c = this.mgr.ctx;
      const S = this.st;
      const P = this.psy;
      const R = T().REST;
      const D = T().DUR;
      const tr = this.tr;
      const min = c.minutes;
      const th = this.threat;
      const thr = this.fleeThr();
      const add = (o) => { if (this.failed[o.key] && min - this.failed[o.key] < 10) return; out.push(o); };
      const resting = !!(this.goal && (this.goal.type === 'rest' || this.goal.type === 'sleep'));
      const r0 = function (v) { return Math.round(v); };

      // danger first
      if (th >= thr) {
        const hide = ((tr.patient || tr.observant || (this.skillv.stealth || 0) >= 35) && th < 0.7) ? this.hideSpot() : null;
        if (hide) add({ key: 'hide', type: 'hide', score: 99, reason: this.threatWhy + ': hiding in cover', tx: hide.x, ty: hide.y, dur: D.hide, ref: hide.id });
        add({ key: 'flee', type: 'flee', score: 100, reason: (this.threatWhy || 'Danger') + ': getting away', fleeFrom: this.threatPos, dur: 0.5, fast: true });
      } else if (th > 0.08 && (min - this.alertEnd > T().ALERT.cool || th > this.alertTh + T().ALERT.bump)) {
        add({ key: 'alert', type: 'alert', score: 60, reason: (this.threatWhy || 'Something') + ': freezing to listen', noMove: true,
          dur: T().ALERT.min * (tr.patient ? 1.6 : 1), faceFrom: this.threatPos });
      }

      if (this.sawPerson && this.personD < T().SIGHT.avoidDist && !tr.brave && th < thr) {
        add({ key: 'avoid', type: 'avoid', score: 52, reason: 'An unknown person is close: keeping clear', fleeFrom: this.personPos, dur: 0.5 });
      }

      // weather
      if (c.storm || c.rain > 0.55) {
        const sp = this.restSpot(true);
        if (sp) add({ key: 'shelter', type: 'shelter', score: c.storm ? 46 : 33, reason: (c.storm ? 'Storm' : 'Heavy rain') + ': seeking cover',
          tx: sp.x, ty: sp.y, dur: D.shelter });
      }

      // thirst
      const di = this.drinkChoice();
      if (di && S.thirst >= 48) {
        add({ key: 'drinkPack', type: 'drinkPack', score: 30 + (S.thirst - 48) * 1.5 + (S.thirst > 85 ? 25 : 0),
          reason: 'Thirsty (' + r0(S.thirst) + '): drinking from the pack', noMove: true, dur: D.drinkPack });
      }
      if (S.thirst >= 38) {
        const w = this.waterSpot();
        if (w) {
          add({ key: 'drinkWater', type: 'drinkWater', score: (S.thirst - 34) * 1.5 + (S.thirst > 85 ? 30 : 0) - w.d,
            reason: 'Thirsty (' + r0(S.thirst) + '): heading to the water', tx: w.x, ty: w.y, dur: D.drinkWater });
        } else {
          add({ key: 'search:water', type: 'explore', score: (S.thirst - 45) * 1.2, reason: 'Thirsty and knows no water: searching', lazy: 'explore', dur: D.explore });
        }
      }

      // hunger
      const desp = S.hunger >= 82 || (tr.resourceful && S.hunger >= 68);
      const food = this.foodChoice(desp);
      if (food && S.hunger >= 52) {
        add({ key: 'eat', type: 'eat', score: 28 + (S.hunger - 52) * 1.5 + (S.hunger > 88 ? 25 : 0),
          reason: 'Hungry (' + r0(S.hunger) + '): eating from the pack', noMove: true, dur: D.eat });
      }

      // healing
      if (S.health < 55 && this.healItem()) {
        add({ key: 'treat', type: 'treat', score: 30 + (55 - S.health) * 1.5, reason: 'Hurt (health ' + r0(S.health) + '): dressing wounds', noMove: true, dur: D.treat });
      }

      // rest and sleep
      const needF = S.fatigue >= (resting ? R.keepFatigue : R.fatigue);
      const needE = S.energy <= (resting ? R.keepEnergy : R.energy);
      const needM = P.mf >= (resting ? R.keepMf : R.mf);
      const needH = S.health <= (resting ? R.keepHealth : R.health);
      if (needF || needE || needM || needH) {
        const sc2 = Math.max((S.fatigue - 45) * 1.4, (45 - S.energy) * 1.6, (P.mf - 55) * 1.2, (55 - S.health) * 1.6, 20);
        const night = c.day < 0.35;
        const sleepy = night && (S.fatigue >= 50 || S.energy <= 50 || P.awakeH > 14);
        const sp = this.restSpot(false);
        if (sp) {
          add({ key: 'rest:' + (sleepy ? 'sleep' : 'rest'), type: sleepy ? 'sleep' : 'rest', score: sc2,
            reason: (needH && S.health < 45 ? 'Weak (health ' + r0(S.health) + ')' : 'Tired (fatigue ' + r0(S.fatigue) + ', energy ' + r0(S.energy) + ')') +
              ': ' + (sleepy ? 'sleeping' : 'resting') + ' somewhere safe',
            tx: sp.x, ty: sp.y, dur: sleepy ? R.maxSleep : R.maxRest });
        }
      }

      // gathering (shared nodes)
      const wf = this.inv.totalWeight() / this.cap;
      const have = (id) => this.inv.count(id);
      const foodCnt = this.inv.sumProp('hunger');
      const want = function (rid) {
        switch (rid) {
          case 'herbs': return have('medicinal_herb') < 3 ? 0.5 : 0;
          case 'plants': return have('wild_plant') < 4 ? 0.35 : 0;
          case 'stones': return have('stone') < 4 ? 0.55 : 0;
          case 'sticks': return have('stick') < 6 ? 0.5 : 0;
          case 'branches': return have('branch') < 3 ? 0.45 : 0;
        }
        return 0;
      };
      const taken = {};
      this.resNodes().forEach((o) => {
        const rid = o.n.res.id;
        const isFood = rid === 'berries' || rid === 'fruit';
        let s2;
        let why;
        if (isFood) {
          if (S.hunger >= 38) { s2 = (S.hunger - 30) * 1.3 + 10; why = 'Hungry (' + r0(S.hunger) + '): foraging for ' + o.n.res.name.toLowerCase(); }
          else if (foodCnt < 3 && wf < T().WEIGHT_FULL) { s2 = 18; why = 'Stocking up on food'; }
        } else if (wf < T().WEIGHT_FULL) {
          const w = want(rid);
          if (w > 0) { s2 = 12 + w * 18; why = 'Gathering ' + o.n.res.name.toLowerCase() + ' for later'; }
        }
        if (s2 === undefined) return;
        taken[rid] = (taken[rid] || 0) + 1;
        if (taken[rid] > 2) return;
        s2 += (tr.resourceful ? 3 : 0) - o.d * 1.1;
        add({ key: 'node:' + o.n.id, type: 'gather', state: isFood ? 'FORAGE' : 'GATHER', score: s2, reason: why, node: o.n,
          dur: Math.max(5, TLT.Gather.minutes(o.n.res, this.gctx())), ref: o.n.id });
      });

      // things lying on the ground (shared with the player)
      if (sc.world) {
        const R2 = this.sightR;
        sc.world.list.forEach((w) => {
          if (w.removed || !w.itemDef) return;
          const x = w.tx + 0.5;
          const y = w.ty + 0.5;
          const d = this.dist(x, y);
          if (d > R2 || this.dangerAt(x, y) > 0.35) return;
          const def = w.itemDef;
          const p = def.props;
          let v = 0;
          let why = '';
          if (p.hunger > 0 && def.use === 'eat' && !(p.raw && !desp) && !(p.perish && TLT.Fresh.value(w.condition) < 25)) {
            if (S.hunger >= 35 || foodCnt < 2) { v = 20 + Math.max(0, S.hunger - 30) * 0.9; why = 'Food on the ground'; }
          } else if (p.thirst > 0) {
            if (S.thirst >= 35 || this.inv.sumProp('thirst') < 2) { v = 20 + Math.max(0, S.thirst - 30) * 0.9; why = 'Water on the ground'; }
          } else if (w.defId === 'empty_bottle' && have('empty_bottle') < 2) { v = 15; why = 'An empty bottle'; }
          else if (w.defId === 'bandage' && have('bandage') < 3) { v = 16 + (S.health < 60 ? 8 : 0); why = 'Bandages'; }
          else if (p.cloth && !this.equipment.slots[p.cloth.slot]) { v = 19; why = 'Clothing to wear'; }
          else if (p.weapon && !this.hasWeapon()) { v = 17; why = 'A tool or weapon'; }
          if (v <= 0 || this.inv.maxAddable(w.defId, 1, this.cap) < 1) return;
          let tp = sc.wildlife.freeTile(w.tx, w.ty) ? { x: x, y: y } : this.standTile(w.tx, w.ty, 1, 1);
          if (!tp) return;
          add({ key: 'item:' + w.id, type: 'pickup', score: v - d * 1.2, reason: why + ': picking it up', tx: tp.x, ty: tp.y, itemRef: w, dur: D.pick });
        });
      }

      // curiosity about a sound
      const snd = this.mem.sounds.filter(function (s) { return min - s.t < 8; }).pop();
      if (snd && th < thr && !tr.anxious && !tr.cowardly && (tr.brave || tr.observant || tr.impulsive || (this.pm.noticeRange || 0) > 0) &&
          S.hunger < 85 && S.thirst < 85) {
        const d = Math.hypot(this.gx - snd.x, this.gy - snd.y);
        const f = Math.min(1, 3.5 / Math.max(0.1, d));
        const pt = sc.wildlife.nearestFree(snd.x + (this.gx - snd.x) * f, snd.y + (this.gy - snd.y) * f);
        if (pt) add({ key: 'investigate', type: 'investigate', score: 32, reason: 'Heard something: going to look, carefully', tx: pt.x, ty: pt.y, dur: D.investigate });
      }

      add({ key: 'explore', type: 'explore', score: 14, reason: 'Nothing pressing: exploring', lazy: 'explore', dur: D.explore });
      add({ key: 'idle', type: 'idle', score: 6, reason: 'Nothing to do: waiting', noMove: true, dur: D.idleMin + Math.random() * (D.idleMax - D.idleMin) });
      return out;
    }

    think() {
      this.perceive();
      const c = this.cands();
      const g = this.goal;
      let cur = null;
      if (g) {
        cur = c.find(function (x) { return x.key === g.key; }) || null;
        if (!cur) {
          if (g.type === 'flee' && g.phase === 'move') return;      // finish the run
          this.endGoal();
        }
      }
      const margin = this.tr.impulsive ? 5 : (this.tr.patient ? 22 : 14);
      const nz = (Math.random() - 0.5) * 2 * (3 + this.st.stress * 0.08 + (this.tr.impulsive ? 7 : 0));
      let best = null;
      c.forEach(function (x) {
        x.eff = x.score + (x === cur ? 0 : nz);
        if (!best || x.eff > best.eff) best = x;
      });
      if (!best) return;
      if (cur) {
        if (best === cur || best.eff <= cur.score + margin) { this.goal.reason = cur.reason; return; }
        this.endGoal();
      }
      this.begin(best);
    }

    begin(c) {
      const g = { key: c.key, type: c.type, state: c.state || STATE_OF[c.type], reason: c.reason, phase: 'act', timer: c.dur || 1,
        dur: c.dur || 1, path: [], ref: c.ref, fast: !!c.fast, itemRef: c.itemRef };
      this.goal = g;
      let ok = true;
      if (c.fleeFrom) {
        const f = this.fleeTile(c.fleeFrom);
        if (f) { c.tx = f.x; c.ty = f.y; }
        else {
          g.type = 'alert'; g.state = 'ALERT'; g.timer = 2; g.reason = 'Cornered: frozen with fear';
          this.faceTo(c.fleeFrom.x, c.fleeFrom.y);
          return;
        }
      } else if (c.lazy === 'explore') {
        const e = this.exploreTile();
        if (e) { c.tx = e.x; c.ty = e.y; } else ok = false;
      } else if (c.node) {
        const s = this.standTile(c.node.gx, c.node.gy, 1, 1);
        if (s) { c.tx = s.x; c.ty = s.y; } else ok = false;
      }
      if (c.faceFrom) this.faceTo(c.faceFrom.x, c.faceFrom.y);
      if (ok) ok = this.plan(c);
      if (!ok) { this.failed[c.key] = this.now(); this.goal = null; }
    }

    plan(c) {
      const g = this.goal;
      if (c.noMove || c.tx === undefined || Math.hypot(c.tx - this.gx, c.ty - this.gy) < 0.8) { this.arrive(); return true; }
      const path = this.pathTo(c.tx, c.ty);
      if (!path) return false;
      g.path = path;
      g.phase = 'move';
      return true;
    }

    arrive() {
      const g = this.goal;
      g.phase = 'act';
      g.timer = g.dur;
      g.path = [];
      if (g.type === 'hide') this.hidden = true;
      if (g.type === 'gather') this.makeNoise('gather', this.workLoud(g));
    }

    workLoud(g) {
      const n = this.scene.nodes && this.scene.nodes.list.find(function (x) { return x.id === g.ref; });
      const id = n ? n.res.id : '';
      return id === 'stones' ? 0.32 : ((id === 'sticks' || id === 'branches') ? 0.3 : 0.2);
    }

    endGoal() {
      const g = this.goal;
      if (!g) return;
      const min = this.now();
      if ((g.type === 'rest' || g.type === 'sleep') && g.phase === 'act') this.remember(this.mem.rest, this.gx, this.gy, null, T().MEM.rest);
      if (g.type === 'alert') { this.alertEnd = min; this.alertTh = this.threat; }
      this.hidden = false;
      this.goal = null;
    }

    // ---------- running the goal ----------

    update(ms, dtMin, time, delta) {
      const K = T();
      if (ms > 0) {
        this.moved = false;
        this.thinkMs += ms;
        if (this.thinkMs >= K.THINK_MS + this.jit) {
          this.thinkMs = 0;
          this.jit = Math.random() * K.THINK_JIT;
          this.think();
        }
        this.minAcc += dtMin;
        if (this.minAcc >= K.NEEDS_MIN) {
          const a = this.minAcc;
          this.minAcc = 0;
          this.tickNeeds(a);
        }
        const g = this.goal;
        if (g) {
          const e = this.eff();
          if (g.phase === 'move') this.move(ms, e); else this.act(dtMin, e);
        }
        this.state = this.goal ? (this.goal.phase === 'move' && ['gather', 'pickup', 'explore', 'drinkWater'].indexOf(this.goal.type) > -1 ? 'MOVE' : this.goal.state) : 'IDLE';
      }
      this.render(time, delta);
    }

    move(ms, eff) {
      const g = this.goal;
      const p = g.path;
      if (!p.length) { this.arrive(); return; }
      let step = T().SPEED * this.spd * eff * (g.fast ? T().FLEE_MULT : 1) * (this.sneak && !g.fast ? 0.8 : 1) * ms / 1000;
      while (step > 0 && p.length) {
        const w = p[0];
        const dx = w.x - this.gx;
        const dy = w.y - this.gy;
        const d = Math.hypot(dx, dy);
        this.faceTo(w.x, w.y);
        if (d <= step) { this.gx = w.x; this.gy = w.y; step -= d; p.shift(); }
        else { this.gx += dx / d * step; this.gy += dy / d * step; step = 0; }
      }
      this.moved = true;
      this.stepAcc += ms;
      if (this.stepAcc >= T().NOISE.stepMs) {
        this.stepAcc = 0;
        this.makeNoise('step', T().NOISE.step * (g.fast ? T().NOISE.fastMul : 1));
      }
      if (!p.length) this.arrive();
    }

    act(dtMin, eff) {
      const g = this.goal;
      g.timer -= dtMin * eff;
      if (g.type === 'gather') {
        this.workAcc += dtMin;
        if (this.workAcc >= T().NOISE.work) { this.workAcc = 0; this.makeNoise('gather', this.workLoud(g)); }
      }
      if (g.timer <= 0) this.finish();
    }

    finish() {
      const g = this.goal;
      const S = this.st;
      const min = this.now();
      switch (g.type) {
        case 'drinkWater': {
          S.thirst = cl100(S.thirst - 55);
          const eb = this.inv.findByDef('empty_bottle');
          if (eb && this.inv.sumProp('thirst') < 2) {
            this.inv.remove(eb.iid, 1);
            this.inv.add('water_bottle', 1, this.cap);
          }
          this.remember(this.mem.water, this.gx, this.gy, null, T().MEM.water);
          this.makeNoise('misc', 0.07);
          break;
        }
        case 'drinkPack': {
          const it = this.drinkChoice();
          if (it) {
            const d = TLT.Items.get(it.defId);
            this.inv.remove(it.iid, 1);
            S.thirst = cl100(S.thirst - d.props.thirst);
            if (d.props.leaves && TLT.Items.has(d.props.leaves)) this.inv.add(d.props.leaves, 1, Infinity);
          }
          break;
        }
        case 'eat': {
          const it = this.foodChoice(S.hunger >= 82 || (this.tr.resourceful && S.hunger >= 68));
          if (it) {
            const d = TLT.Items.get(it.defId);
            this.inv.remove(it.iid, 1);
            S.hunger = cl100(S.hunger - d.props.hunger);
            S.mood = cl100(S.mood + 2);
          }
          break;
        }
        case 'treat': {
          const it = this.healItem();
          if (it) {
            const d = TLT.Items.get(it.defId);
            this.inv.remove(it.iid, 1);
            S.health = cl100(S.health + (d.props.heal || 6) * (0.7 + 0.6 * (this.skillv.firstaid || 0) / 100));
          }
          break;
        }
        case 'gather': this.finishGather(g); break;
        case 'pickup': this.finishPickup(g); break;
        case 'rest': case 'sleep': case 'shelter': break;
      }
      this.endGoal();
    }

    finishGather(g) {
      const sc = this.scene;
      const n = sc.nodes && sc.nodes.list.find(function (x) { return x.id === g.ref; });
      const min = this.now();
      if (!n || n.node.qty <= 0) {
        const e = this.mem.res.find(function (r) { return r.id === g.ref; });
        if (e) e.d = min;
        return;
      }
      const res = n.res;
      const ctx = this.gctx();
      if (res.blockedWeather.indexOf(this.mgr.ctx.weather) > -1) return;
      const fail = Math.min(0.85, TLT.Gather.failChance(res, ctx) + Math.max(0, this.st.stress - 60) / 200);
      if (Math.random() < fail) return;
      const yi = TLT.Gather.yieldInfo(res, ctx);
      let q = yi.min + Math.floor(Math.random() * (yi.max - yi.min + 1));
      if (Math.random() < yi.bonus) q++;
      q = Math.min(q, n.node.qty);
      const fit = this.inv.maxAddable(res.itemId, q, this.cap);
      if (fit <= 0) return;
      const r = this.inv.add(res.itemId, fit, this.cap);
      n.take(r.added);                 // the shared node loses it for everyone
      n.refreshVisual();
      this.learnRes(n, min);
    }

    finishPickup(g) {
      const sc = this.scene;
      const w = g.itemRef;
      if (!w || w.removed || sc.world.list.indexOf(w) < 0) return;
      const r = this.inv.add(w.defId, w.qty, this.cap, { durability: w.durability, condition: w.condition, data: w.data });
      if (r.added <= 0) return;
      w.qty -= r.added;
      if (w.qty <= 0) sc.world.remove(w); else w.refreshVisual();
      this.autoEquip();
    }

    autoEquip() {
      this.inv.items.slice().forEach((it) => {
        const d = TLT.Items.get(it.defId);
        if (!d || !d.props.equip || this.equipment.isEquipped(it.iid) || it.qty !== 1) return;
        if (d.props.cloth) {
          if (!this.equipment.slots[d.props.cloth.slot]) this.equipment.equip(it.iid);
        } else if (d.props.weapon && !this.equipment.slots.main_hand) {
          this.equipment.equip(it.iid);
        }
      });
    }

    // ---------- needs, body and mind (every few game minutes) ----------

    tickNeeds(dtMin) {
      const sc = this.scene;
      const env = sc.sim.environment;
      const c = this.mgr.ctx;
      const h = dtMin / 60;
      const act = this.actName();
      const sm = TLT.Cloth.summary({ equipment: this.equipment, inventory: this.inv });
      const rain = c.rain * (this.sheltered ? 0.25 : 1);
      const W = TLT.ClothConfig.WET;
      this.wet = cl(this.wet + (rain > 0.05 ? W.rainGain * rain * (1 - sm.rainProt) * h : -(W.dryBase + W.dryTemp * Math.max(0, env.temp)) * h * 0.8), 0, 1);
      this.body.step(h, { temp: env.temp, wind: c.wind, rain: rain, act: act, ins: sm.ins, cool: sm.cool, rainProt: sm.rainProt, wetAvg: this.wet });
      TLT.Needs.step(this.st, act, this.mods, h, this.body.exposure);
      this.psyTick(h, act);

      // their pack spoils like the player's
      const mult = sc.hunting ? sc.hunting.tempMult() : 1;
      let changed = false;
      this.inv.items.forEach((it) => {
        const d = TLT.Items.get(it.defId);
        if (!d || !d.props.perish) return;
        const next = Math.max(0, Math.round((TLT.Fresh.value(it.condition) - d.props.perish.perHour * mult * dtMin / 60) * 10) / 10);
        if (next <= 0) { it.defId = d.props.spoilsInto; it.condition = null; it.durability = null; changed = true; }
        else it.condition = next;
      });
      if (changed) TLT.Hunt.mergeStacks(this.inv);
    }

    psyTick(h, act) {
      const K = TLT.PsyConfig;
      const P = this.psy;
      const S = this.st;
      const c = this.mgr.ctx;
      const A = TLT.SimConfig.ACTIVITY[act] || {};
      const restful = !!A.restful;
      const asleep = !!A.asleep;
      const dark = 1 - c.day;
      const camp = this.nearCamp();
      const fm = cl(1 - (this.pm.fearResistance || 0), 0.4, 1.6);
      const am = cl(1 + 1.6 * (this.pm.stressGain || 0), 0.6, 1.6);
      const pos = function (v) { return v > 0 ? v : 0; };

      const g = (K.FEAR.dark * dark * (camp ? 0.3 : 1) * (this.sheltered ? 0.6 : 1) + (c.storm ? K.FEAR.storm : 0) + K.FEAR.predator * this.threat) * fm;
      P.fear = cl100(P.fear + (g - K.FEAR.decay * (restful ? 1.4 : 1) * (camp ? 1.3 : 1)) * h);

      const X = K.ANX;
      const ag = (X.stress * pos((S.stress - 45) / 55) + X.fear * pos((P.fear - 40) / 60) + (S.hunger > 70 ? X.hunger * (S.hunger - 70) / 30 : 0) +
        (S.thirst > 70 ? X.thirst * (S.thirst - 70) / 30 : 0) + (P.awakeH > 20 ? X.awake * Math.min(1, (P.awakeH - 20) / 10) : 0)) * am;
      P.anxiety = cl100(P.anxiety + (ag - X.decay * (restful ? 1.6 : 1) * (camp ? 1.3 : 0.8)) * h);

      const seen = c.minutes - this.seenHuman < 10;
      P.loneliness = cl100(P.loneliness + (seen ? -8 : K.LONELY.rate * (1 - P.loneliness / K.LONELY.cap)) * h);

      const Sd = K.SAD;
      P.sadness = cl100(P.sadness + (Sd.lonely * pos((P.loneliness - 50) / 50) + Sd.mood * pos((35 - S.mood) / 35) +
        (S.health < 30 ? Sd.hurt : 0) - Sd.decay * (S.mood > 55 ? 1 : 0.4) * (restful ? 1.5 : 1)) * h);

      const M = K.MENTAL;
      if (asleep) P.mf = cl100(P.mf - M.sleep * h);
      else if (restful) P.mf = cl100(P.mf - M.rest * h);
      else P.mf = cl100(P.mf + (M.awake * (act === 'working' ? M.work : 1) + M.stress * pos((S.stress - 40) / 60) + M.fear * pos((P.fear - 40) / 60) +
        (P.awakeH > 18 ? M.deprive : 0)) * h);
      P.awakeH = asleep ? Math.max(0, P.awakeH - 2 * h) : P.awakeH + h;

      const E = K.EFFECT;
      S.mood = cl100(S.mood - (E.moodSad * P.sadness + E.moodLonely * pos(P.loneliness - 25) + E.moodAnx * pos(P.anxiety - 30)) * h);
      S.stress = cl100(S.stress + (E.stressFear * pos(P.fear - 20) + E.stressAnx * pos(P.anxiety - 20)) * (this.mods.stressGain || 1) * h);
    }

    // ---------- drawing ----------

    render(time) {
      const c = this.mgr.ctx;
      const p = TLT.Iso.toScreen(this.gx, this.gy);
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const d = Math.hypot((c.px || 0) - this.gx, (c.py || 0) - this.gy);
      const vt = c.visTiles || 14;
      let a = cl((vt - d) / (vt * 0.25), 0, 1);
      if (this.hidden) a = Math.min(a, 0.55);
      this.alpha = a;
      const show = a > 0.02;
      this.depth = y;
      this.sprite.setVisible(show);
      this.shadow.setVisible(show);
      this.ring.setVisible(show);
      this.tag.setVisible(show);
      if (!show) { if (this.nameLab) this.nameLab.setVisible(false); return; }
      const bob = this.moved ? -Math.abs(Math.sin((time || 0) / 130)) * 2 : 0;
      this.sprite.setFlipX(this.flip);
      this.sprite.setPosition(x, y + Math.round(bob));
      this.sprite.setDepth(y);
      this.sprite.setAlpha(a);
      this.shadow.setPosition(x, y + 1).setDepth(y - 1).setAlpha(a);
      this.ring.setPosition(x, y + 2).setDepth(y - 1.2).setAlpha(a * 0.9);
      this.tag.setPosition(x, y - 64).setAlpha(a);

      const showName = this.scene.menuObject === this;
      if (showName) {
        if (!this.nameLab) {
          this.nameLab = this.scene.add.text(0, 0, this.name, {
            fontFamily: '"Courier New", monospace', fontSize: '12px', fontStyle: 'bold', color: '#ffe9a0', stroke: '#000000', strokeThickness: 3
          }).setOrigin(0.5, 1).setDepth(100000);
        }
        this.nameLab.setVisible(true).setPosition(x, y - 76);
      } else if (this.nameLab) {
        this.nameLab.setVisible(false);
      }
    }

    destroy() {
      this.removed = true;
      ['sprite', 'shadow', 'ring', 'tag', 'nameLab'].forEach((k) => { if (this[k]) { this[k].destroy(); this[k] = null; } });
    }

    // ---------- world-object interface (tap, menu, action queue) ----------

    getCenter() { return { x: this.gx, y: this.gy }; }
    getAnchorWorld() {
      if (!this.sprite) return { x: 0, y: 0, hw: 16 };
      return { x: this.sprite.x, y: this.sprite.y - this.sprite.displayHeight / 2, hw: this.sprite.displayWidth / 2 };
    }
    hitTest(wx, wy) {
      if (this.removed || !this.sprite || this.alpha < 0.3) return false;
      const b = this.sprite.getBounds();
      const pad = 12;
      return wx >= b.x - pad && wx <= b.right + pad && wy >= b.y - pad && wy <= b.bottom + pad;
    }
    nearestPoint() { return { x: this.gx, y: this.gy }; }
    distanceTo(px, py) { return Math.hypot(px - this.gx, py - this.gy); }
    inRange(px, py) { return this.distanceTo(px, py) <= this.interactDistance + 0.05; }
    getInteractionPoint(px, py) {
      let dx = px - this.gx;
      let dy = py - this.gy;
      let d = Math.hypot(dx, dy);
      if (d < 0.001) { dx = 1; dy = 1; d = Math.SQRT2; }
      const off = this.interactDistance * 0.6;
      const max = TLT.CONFIG.MAP_SIZE - 0.3;
      return { x: Math.min(Math.max(this.gx + dx / d * off, 0.3), max), y: Math.min(Math.max(this.gy + dy / d * off, 0.3), max) };
    }
    isActionAvailable(id) { return !this.removed && this.actions.indexOf(id) > -1 && this.alpha >= 0.3; }
    getAvailableActions() { return this.isActionAvailable('observe_tribute') ? [{ id: 'observe_tribute', label: 'Observe' }] : []; }
    refreshVisual() {}

    // ---------- what the player can learn by looking (no internals) ----------

    stateText() { return STATE_TEXT[this.state] || 'stands about'; }

    condWords() {
      const S = this.st;
      const p = [];
      if (S.hunger > 65) p.push('hungry');
      if (S.thirst > 65) p.push('thirsty');
      if (S.fatigue > 70 || S.energy < 30) p.push('tired');
      if (S.health < 50) p.push('hurt');
      if (this.psy.fear > 55) p.push('frightened');
      return p.length ? p.join(', ') : 'in decent shape';
    }

    gearWords() {
      const g = [];
      if (this.hasWeapon()) g.push('a blade or spear');
      if (this.equipment.slots.head) g.push('a hat');
      if (this.equipment.slots.torso) g.push('a ' + TLT.Items.get(this.inv.get(this.equipment.slots.torso).defId).name.toLowerCase());
      return g.length ? g.join(', ') : 'plain clothes';
    }

    infoText() {
      const id = this.profile.identity;
      const occ = TLT.Occupations.get(this.profile.occupation.id);
      return this.fullName.toUpperCase() + ' (age ' + id.age + ', District ' + this.profile.district.number + (occ ? ', ' + occ.name : '') + '): ' +
        this.name + ' ' + this.stateText() + '. Looks ' + this.condWords() + '.';
    }

    observeText() {
      return 'You watch ' + this.name + ' for a while. They ' + this.stateText() + ' and look ' + this.condWords() + '. They wear ' + this.gearWords() +
        ' and seem ' + (this.psy.fear > 40 ? 'on edge' : 'composed') + '.';
    }

    // ---------- debugging ----------

    debugText() {
      const S = this.st;
      const P = this.psy;
      const g = this.goal;
      const r = function (v) { return Math.round(v); };
      const id = this.profile.identity;
      const occ = TLT.Occupations.get(this.profile.occupation.id);
      const tn = (this.profile.personality.positive || []).concat(this.profile.personality.negative || []).map(function (t) { const d = TLT.Traits.get(t); return d ? d.name : t; });
      const sk = ['foraging', 'herbalism', 'tracking', 'stealth', 'hunting', 'firstaid'].map((k) => k.slice(0, 5) + ' ' + r(this.skillv[k] || 0)).join(' ');
      const inv = this.inv.items.map(function (i) { const d = TLT.Items.get(i.defId); return (d ? d.name : i.defId) + ' x' + i.qty; }).join(', ') || '(empty)';
      const m = this.mem;
      return [
        this.fullName + '  age ' + id.age + '  D' + this.profile.district.number + '  ' + (occ ? occ.name : ''),
        'Traits: ' + tn.join(', '),
        'State: ' + this.state + '   Goal: ' + (g ? g.type + ' (' + g.phase + ')' : 'none'),
        'Why: ' + (g ? g.reason : '-'),
        'Pos ' + this.gx.toFixed(1) + ',' + this.gy.toFixed(1) + '  sight ' + this.sightR.toFixed(1) + ' tiles  threat ' + this.threat.toFixed(2),
        'HUN ' + r(S.hunger) + ' THI ' + r(S.thirst) + ' ENE ' + r(S.energy) + ' FAT ' + r(S.fatigue) + ' HP ' + r(S.health),
        'MOOD ' + r(S.mood) + ' STR ' + r(S.stress) + ' FEAR ' + r(P.fear) + ' ANX ' + r(P.anxiety),
        'LONELY ' + r(P.loneliness) + ' SAD ' + r(P.sadness) + ' MENTAL ' + r(P.mf) + ' awake ' + r(P.awakeH) + 'h',
        'Body ' + this.body.temp.toFixed(1) + 'C  wet ' + r(this.wet * 100) + '%  weight ' + this.inv.totalWeight().toFixed(1) + '/' + this.cap,
        'Skills: ' + sk,
        'Pack: ' + inv,
        'Memory: ' + m.res.length + ' resources, ' + m.water.length + ' water, ' + m.rest.length + ' rest, ' + m.danger.length + ' danger, ' + m.sounds.length + ' sounds'
      ].join('\n');
    }

    toRecord() {
      const q = function (v) { return Math.round(v * 100) / 100; };
      const st = {};
      Object.keys(this.st).forEach((k) => { st[k] = q(this.st[k]); });
      const ps = {};
      Object.keys(this.psy).forEach((k) => { ps[k] = q(this.psy[k]); });
      const m = this.mem;
      return {
        v: T().VERSION, id: this.id, profile: this.profile, gx: q(this.gx), gy: q(this.gy), st: st, psy: ps,
        body: this.body.toRecord(), inv: this.inv.toJSON(), eq: this.equipment.toRecord(), wet: q(this.wet),
        mem: { res: m.res, water: m.water, rest: m.rest, danger: m.danger }
      };
    }
  }

  TLT.Tribute = Tribute;
})();

// ---------- the manager ----------
TLT.Tributes = class Tributes {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.ctx = { minutes: 0, day: 1, rain: 0, wind: 0, vis: 1, storm: false, weather: 'clear', temp: 15, px: 0, py: 0, visTiles: 14 };
  }

  refresh() {
    const sc = this.scene;
    const sim = sc.sim;
    const env = sim.environment;
    const c = this.ctx;
    c.minutes = sim.clock.minutes;
    c.day = env.light.daylight;
    c.rain = env.cur.rain;
    c.wind = env.cur.wind;
    c.vis = env.cur.vis;
    c.storm = env.period.weather === 'storm';
    c.weather = env.period.weather;
    c.temp = env.temp;
    c.px = sc.player.gx;
    c.py = sc.player.gy;
    c.visTiles = env.visibleTiles();
  }

  attach(t) {
    this.list.push(t);
    this.scene.objects.push(t);
    if (this.scene.noise) this.scene.noise.listeners.push(t.listener);
  }

  create(rec) {
    try {
      const p = rec.profile;
      if (!p || !p.identity || !p.appearance || !p.skills || !p.skills.values || !p.attributes || !p.personality || !p.occupation) return null;
      TLT.Character.compute(p);
      const wl = this.scene.wildlife;
      let x = Math.max(0.3, Math.min(TLT.CONFIG.MAP_SIZE - 0.3, num(rec.gx, 6)));
      let y = Math.max(0.3, Math.min(TLT.CONFIG.MAP_SIZE - 0.3, num(rec.gy, 6)));
      if (!wl.free(x, y)) {
        const f = wl.nearestFree(x, y);
        if (!f) return null;
        x = f.x;
        y = f.y;
      }
      rec.gx = x;
      rec.gy = y;
      const t = new TLT.Tribute(this.scene, this, rec, this.list.length);
      this.attach(t);
      return t;
    } catch (e) {
      console.error('Tribute skipped:', e);
      return null;
    }

    function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  }

  spawn(o) {
    o = o || {};
    const K = TLT.TribConfig;
    if (this.list.length >= K.MAX) return null;
    const sc = this.scene;
    const wl = sc.wildlife;
    const pl = sc.player;
    const tiles = wl.tilesIn(null);
    let pt = null;
    for (let i = 0; i < 30 && !pt; i++) {
      const t = tiles[Math.floor(Math.random() * tiles.length)];
      const x = t.tx + 0.5;
      const y = t.ty + 0.5;
      const dp = Math.hypot(x - pl.gx, y - pl.gy);
      if (o.near ? (dp < 3 || dp > 7) : dp < K.MIN_SPAWN_DIST) continue;
      if (this.list.some(function (q) { return Math.hypot(q.gx - x, q.gy - y) < K.SPAWN_SEP; })) continue;
      pt = { x: x, y: y };
    }
    if (!pt) return null;

    const profile = TLT.TribGen.make(this.list.map(function (t) { return t.name; }));
    const inv = new TLT.Inventory();
    K.WARM.forEach(function (w) { inv.add(w[0], w[1], Infinity); });
    const X = K.EXTRA;
    const roll = function (p) { return Math.random() < p; };
    if (roll(X.cap)) inv.add('basic_cap', 1, Infinity);
    if (roll(X.jacket)) inv.add('jacket', 1, Infinity);
    if (roll(X.knife)) inv.add('kitchen_knife', 1, Infinity);
    if (roll(X.bottle)) inv.add('empty_bottle', 1, Infinity);
    if (roll(X.bandage)) inv.add('bandage', 1, Infinity);
    inv.add('water_bottle', 1, Infinity);
    if (roll(X.food)) inv.add('canned_food', 1, Infinity);
    const eq = new TLT.Equipment(inv);
    inv.items.slice().forEach(function (it) {
      const d = TLT.Items.get(it.defId);
      if (d && d.props.equip && it.qty === 1) eq.equip(it.iid);
    });

    const t = this.create({ id: profile.id, profile: profile, gx: pt.x, gy: pt.y, inv: inv.toJSON(), eq: eq.toRecord() });
    if (t) t.initKnowledge();
    return t;
  }

  remove(t) {
    const sc = this.scene;
    if (sc.menuObject === t) sc.closeMenu();
    let i = this.list.indexOf(t);
    if (i > -1) this.list.splice(i, 1);
    i = sc.objects.indexOf(t);
    if (i > -1) sc.objects.splice(i, 1);
    if (sc.noise) {
      i = sc.noise.listeners.indexOf(t.listener);
      if (i > -1) sc.noise.listeners.splice(i, 1);
    }
    t.destroy();
  }

  start(rec) {
    this.refresh();
    if (rec && Array.isArray(rec.list)) {
      rec.list.slice(0, TLT.TribConfig.MAX).forEach((r) => { if (r && typeof r === 'object') this.create(r); });
    } else {
      for (let i = 0; i < TLT.TribConfig.COUNT; i++) this.spawn({});
    }
  }

  update(ms, dtMin, time, delta) {
    if (!this.scene.sim) return;
    this.refresh();
    const dt = Math.min(dtMin, TLT.TribConfig.MAX_DT);
    for (let i = 0; i < this.list.length; i++) this.list[i].update(ms, dt, time, delta);
  }

  toRecord() {
    return { v: TLT.TribConfig.VERSION, list: this.list.map(function (t) { return t.toRecord(); }) };
  }
};

// ---------- actions ----------
TLT.ActionDefs.observe_tribute = {
  label: 'Observe',
  queueLabel: 'Observe {o}',
  verb: 'Observing',
  duration: 2,
  durationFor: function () { return 12; },
  repeatable: false,
  available: function (obj) { return !obj.removed; },
  run: function (obj) {
    if (obj.removed) return { message: 'They are gone.', popup: 'Gone' };
    return { message: obj.observeText(), popup: 'Observed' };
  }
};

// Tribute noise must not read as "an animal heard YOU"
(function () {
  TLT.Noise._fromPlayer = true;
  const AL = TLT.AnimalListener.prototype;
  const oOn = AL.onNoise;
  AL.onNoise = function (e, info) {
    TLT.Noise._fromPlayer = (e.src === 'player' || e.src === 'world');
    try { oOn.call(this, e, info); } finally { TLT.Noise._fromPlayer = true; }
  };
  const oRep = TLT.Noise.report;
  TLT.Noise.report = function (a, kind) {
    if (TLT.Noise._fromPlayer === false) return;
    return oRep.call(this, a, kind);
  };
})();