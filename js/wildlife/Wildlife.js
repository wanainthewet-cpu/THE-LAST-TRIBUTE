window.TLT = window.TLT || {};

// Owns every animal: the blocked-tile grid, spawning, perception, saving.
// Extension point for future sound systems: makeNoise(x, y, loudness).
TLT.Wildlife = class Wildlife {
  constructor(scene) {
    this.scene = scene;
    this.N = TLT.CONFIG.MAP_SIZE;
    this.list = [];
    this.nextId = 1;
    this.lastCheck = 0;
    this.debug = false;
    this.tileCache = {};
    this.ctx = {
      px: 0, py: 0, act: 'idle', moveMul: 0.5, noise: 0.2, daylight: 1, rain: 0, storm: false,
      visEnv: 1, visTiles: 14, temp: 15, thirstMul: 1, hungerMul: 1, minutes: 0
    };
    TLT.AnimalSprites.ensure(scene);
    this.buildGrid();
  }

  // ---------- map knowledge (built from the real objects) ----------

  buildGrid() {
    const N = this.N;
    this.blocked = [];
    for (let y = 0; y < N; y++) {
      const row = [];
      for (let x = 0; x < N; x++) row.push(false);
      this.blocked.push(row);
    }
    this.waterTiles = [];
    this.trees = [];

    this.scene.objects.forEach((o) => {
      if (o.isItem || o.isAnimal || !(o.w > 0) || !(o.h > 0)) return;
      const water = !!(o.def && o.def.resource === 'water');
      for (let tx = o.gx; tx < o.gx + o.w; tx++) {
        for (let ty = o.gy; ty < o.gy + o.h; ty++) {
          if (tx < 0 || ty < 0 || tx >= N || ty >= N) continue;
          this.blocked[ty][tx] = true;
          if (water) this.waterTiles.push({ tx: tx, ty: ty });
        }
      }
      if (o.typeKey === 'tree') this.trees.push({ x: o.gx + 0.5, y: o.gy + 0.5 });
    });

    // free tiles next to water are where animals drink
    const seen = {};
    this.drinkSpots = [];
    this.waterTiles.forEach((w) => {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const tx = w.tx + dx;
          const ty = w.ty + dy;
          const k = tx + ',' + ty;
          if (seen[k] || !this.freeTile(tx, ty)) continue;
          seen[k] = true;
          this.drinkSpots.push({ x: tx + 0.5, y: ty + 0.5 });
        }
      }
    });
  }

  freeTile(tx, ty) {
    return tx >= 0 && ty >= 0 && tx < this.N && ty < this.N && !this.blocked[ty][tx];
  }

  free(x, y) {
    const N = this.N;
    if (x < 0.15 || y < 0.15 || x > N - 0.15 || y > N - 0.15) return false;
    return !this.blocked[Math.floor(y)][Math.floor(x)];
  }

  // Free tiles whose biome is in `biomes` (null = every free tile)
  tilesIn(biomes) {
    const key = biomes ? biomes.join('|') : '*';
    if (this.tileCache[key]) return this.tileCache[key];
    const out = [];
    for (let ty = 0; ty < this.N; ty++) {
      for (let tx = 0; tx < this.N; tx++) {
        if (!this.freeTile(tx, ty)) continue;
        if (biomes && biomes.indexOf(TLT.Biomes.at(tx, ty)) < 0) continue;
        out.push({ tx: tx, ty: ty });
      }
    }
    this.tileCache[key] = out;
    return out;
  }

  jitter(tx, ty) {
    return { x: tx + 0.5 + (Math.random() - 0.5) * 0.5, y: ty + 0.5 + (Math.random() - 0.5) * 0.5 };
  }

  nearestFree(x, y) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let best = null;
    let bd = Infinity;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (!this.freeTile(tx, ty)) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        if (d < bd) { bd = d; best = { x: tx + 0.5, y: ty + 0.5 }; }
      }
    }
    return best;
  }

  // ---------- targets used by the animal AI ----------

  wanderPoint(a, far) {
    const A = a.sp.ai;
    const lo = far ? 4 : A.wanderMin;
    const hi = far ? 8 : A.wanderMax;
    for (let i = 0; i < 10; i++) {
      const ang = Math.random() * 6.283;
      const r = lo + Math.random() * (hi - lo);
      const x = a.gx + Math.cos(ang) * r;
      const y = a.gy + Math.sin(ang) * r;
      if (!this.free(x, y)) continue;
      if (i < 6 && a.sp.biomes.indexOf(TLT.Biomes.at(x, y)) < 0) continue;
      return { x: x, y: y };
    }
    return null;
  }

  grazePoint(a) {
    for (let i = 0; i < 8; i++) {
      const ang = Math.random() * 6.283;
      const r = 0.8 + Math.random() * 2.2;
      const x = a.gx + Math.cos(ang) * r;
      const y = a.gy + Math.sin(ang) * r;
      if (!this.free(x, y)) continue;
      if (i < 5 && a.sp.foodBiomes.indexOf(TLT.Biomes.at(x, y)) < 0) continue;
      return { x: x, y: y };
    }
    return this.nearestFree(a.gx, a.gy);
  }

  // Next to plants (or scraps, for scavengers), else somewhere to graze
  foragePoint(a, scav) {
    const s = this.scene;
    const foci = [];
    if (s.nodes) {
      s.nodes.list.forEach((n) => {
        if (n.res && (n.res.category === 'food' || n.res.category === 'plant')) foci.push({ x: n.gx + 0.5, y: n.gy + 0.5 });
      });
    }
    if (scav && s.world) s.world.list.forEach((w) => foci.push({ x: w.tx + 0.5, y: w.ty + 0.5 }));
    foci.forEach((f) => { f.d = Math.hypot(f.x - a.gx, f.y - a.gy); });
    const near = foci.filter((f) => f.d <= 6).sort((p, q) => p.d - q.d).slice(0, 3);
    if (near.length) {
      const f = near[Math.floor(Math.random() * near.length)];
      const pt = this.nearestFree(f.x + (Math.random() - 0.5) * 2, f.y + (Math.random() - 0.5) * 2);
      if (pt) return pt;
    }
    return this.grazePoint(a);
  }

  // Something to look at: an object or an item within 5 tiles
  interestPoint(a) {
    const cand = [];
    this.scene.objects.forEach((o) => {
      if (o.isAnimal || o.removed) return;
      const x = o.isItem ? o.tx + 0.5 : o.gx + (o.w || 1) / 2;
      const y = o.isItem ? o.ty + 0.5 : o.gy + (o.h || 1) / 2;
      if (Math.hypot(x - a.gx, y - a.gy) <= 5) cand.push({ x: x, y: y });
    });
    if (!cand.length) return null;
    const f = cand[Math.floor(Math.random() * cand.length)];
    return this.nearestFree(f.x, f.y);
  }

  drinkSpot(a) {
    if (!this.drinkSpots.length) return null;
    const sorted = this.drinkSpots.slice().sort((p, q) =>
      Math.hypot(p.x - a.gx, p.y - a.gy) - Math.hypot(q.x - a.gx, q.y - a.gy));
    const pick = sorted[Math.floor(Math.random() * Math.min(2, sorted.length))];
    return { x: pick.x + (Math.random() - 0.5) * 0.4, y: pick.y + (Math.random() - 0.5) * 0.4 };
  }

  perchPoint(a) {
    if (!this.trees.length) return null;
    const sorted = this.trees.slice().sort((p, q) =>
      Math.hypot(p.x - a.gx, p.y - a.gy) - Math.hypot(q.x - a.gx, q.y - a.gy));
    const t = sorted[Math.floor(Math.random() * Math.min(2, sorted.length))];
    return { x: t.x, y: t.y };
  }

  // Where to hide from weather: trees for birds, forest for the rest
  shelterFor(a) {
    if (a.sp.canFly) {
      const p = this.perchPoint(a);
      return p ? { x: p.x, y: p.y, perch: true } : null;
    }
    const tiles = this.tilesIn(a.sp.shelterBiomes);
    if (!tiles.length) return null;
    let best = null;
    let bd = Infinity;
    tiles.forEach((t) => {
      const d = Math.hypot(t.tx + 0.5 - a.gx, t.ty + 0.5 - a.gy);
      if (d < bd) { bd = d; best = t; }
    });
    const j = bd < 0.7 ? { x: a.gx, y: a.gy } : this.jitter(best.tx, best.ty);
    return { x: j.x, y: j.y, perch: false };
  }

  // ---------- per-frame context shared by all animals ----------

  refresh() {
    const s = this.scene;
    const c = this.ctx;
    const W = TLT.WildConfig;
    const p = s.player;
    const env = s.sim.environment;
    const act = s.currentActivity();

    c.act = act;
    c.px = p.gx;
    c.py = p.gy;
    let sm = W.SIGHT[act];
    if (sm === undefined) sm = 0.5;
    let nm = W.NOISE[act];
    if (nm === undefined) nm = 0.2;
    if (p.hidden) { sm *= W.SIGHT.hidden; nm *= W.NOISE.hidden; }
    c.moveMul = sm;
    c.noise = nm * (1 - W.NOISE.rainMask * Math.min(1, env.cur.rain));

    c.daylight = env.light.daylight;
    c.rain = env.cur.rain;
    c.storm = env.period.weather === 'storm';
    c.visEnv = env.cur.vis;
    c.visTiles = env.visibleTiles();
    c.temp = env.temp;
    c.thirstMul = 1 + Math.max(0, c.temp - 22) * 0.04;
    c.hungerMul = 1 + Math.max(0, 8 - c.temp) * 0.04;
    c.minutes = s.sim.clock.minutes;
  }

  // ---------- spawning ----------

  countOf(id) {
    let n = 0;
    this.list.forEach((a) => { if (a.sp.id === id) n++; });
    return n;
  }

  spawnOk(sp) {
    const c = this.ctx;
    if (TLT.Animals.activity(sp, c.daylight) < sp.spawnMinActivity) return false;
    if (c.storm && sp.leaveStorm) return false;
    return true;
  }

  crowded(x, y) {
    const sep = TLT.WildConfig.SEPARATION;
    return this.list.some((a) => Math.hypot(a.gx - x, a.gy - y) < sep);
  }

  add(spId, x, y, extra) {
    const rec = Object.assign({ id: 'animal_' + (this.nextId++), sp: spId, gx: x, gy: y }, extra || {});
    const a = new TLT.Animal(this.scene, this, rec);
    this.list.push(a);
    this.scene.objects.push(a);
    return a;
  }

  trySpawn(sp, o) {
    o = o || {};
    const W = TLT.WildConfig;
    if (this.list.length >= W.MAX_TOTAL + (o.dev ? W.DEV_EXTRA : 0)) return null;
    const tiles = this.tilesIn(o.anyTile ? null : sp.biomes);
    if (!tiles.length) return null;
    const c = this.ctx;
    const minD = o.near ? 3 : (sp.minSpawnDist || W.MIN_SPAWN_DIST);
    for (let i = 0; i < W.SPAWN_TRIES; i++) {
      const t = tiles[Math.floor(Math.random() * tiles.length)];
      const pt = this.jitter(t.tx, t.ty);
      const d = Math.hypot(pt.x - c.px, pt.y - c.py);
      if (d < minD) continue;
      if (o.near && d > 7) continue;
      if (this.crowded(pt.x, pt.y)) continue;
      return this.add(sp.id, pt.x, pt.y);
    }
    return null;
  }

  initialPopulation() {
    TLT.Animals.ids.forEach((id) => {
      const sp = TLT.Animals.get(id);
      if (!this.spawnOk(sp)) return;
      for (let i = 0; i < sp.cap; i++) this.trySpawn(sp, {});
    });
  }

  // Periodic: animals may leave (out of sight) and new ones may arrive
  spawnLeave() {
    const W = TLT.WildConfig;
    const c = this.ctx;

    this.list.slice().forEach((a) => {
      const sp = a.sp;
      if (a.isTracked()) return;
      const act = TLT.Animals.activity(sp, c.daylight);
      const wants = (sp.leaveBelow > 0 && act < sp.leaveBelow) || (sp.leaveStorm && c.storm);
      if (!wants) return;
      if (a.alpha > 0.3 && a.dist < W.UNSEEN_DIST) return;      // never vanish in plain view
      if (Math.random() < W.LEAVE_CHANCE) this.remove(a);
    });

    TLT.Animals.ids.forEach((id) => {
      const sp = TLT.Animals.get(id);
      if (this.list.length >= W.MAX_TOTAL) return;
      if (this.countOf(id) >= sp.cap || !this.spawnOk(sp)) return;
      if (Math.random() < W.SPAWN_CHANCE) this.trySpawn(sp, {});
    });
  }

  // Development: put an animal 3-7 tiles from the player, ignoring time and weather
  spawnNear(spId) {
    const sp = TLT.Animals.get(spId);
    if (!sp) return null;
    return this.trySpawn(sp, { dev: true, near: true, anyTile: true });
  }

  remove(a) {
    a.destroy();
    let i = this.list.indexOf(a);
    if (i > -1) this.list.splice(i, 1);
    i = this.scene.objects.indexOf(a);
    if (i > -1) this.scene.objects.splice(i, 1);
  }

  clear() {
    this.list.slice().forEach((a) => this.remove(a));
  }

  // ---------- noise (extension point for later sound systems) ----------

  makeNoise(x, y, loud) {
    this.list.forEach((a) => {
      const r = a.sp.hear * loud;
      const d = Math.hypot(a.gx - x, a.gy - y);
      if (d > r) return;
      a.fear = Math.min(100, a.fear + (30 + 60 * (1 - d / r)) * a.sp.fearLevel * 1.5);
      a.threat = { x: x, y: y };
      a.threatAge = 0;
    });
  }

  // ---------- frame update ----------

  // ms = game-speed milliseconds (0 while paused), dtMin = game minutes since last frame
  update(ms, dtMin, time, delta) {
    if (!this.scene.sim) return;
    const W = TLT.WildConfig;
    const c = this.ctx;
    this.refresh();
    const arr = this.list;

    if (ms > 0) {
      const dm = Math.min(dtMin, W.MAX_DT_MIN);
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        a.minAcc += dm;
        a.thinkMs += ms;
        if (a.thinkMs >= W.THINK_MS) {
          const t = a.thinkMs;
          a.thinkMs = 0;
          a.think(Math.min(t, 1500));
        }
        a.move(ms);
      }
      if (c.minutes < this.lastCheck) this.lastCheck = c.minutes;
      if (c.minutes - this.lastCheck >= W.CHECK_MIN) {
        this.lastCheck = c.minutes;
        this.spawnLeave();
      }
    }

    for (let i = 0; i < this.list.length; i++) {
      this.list[i].render(time, delta, c.visTiles, this.debug);
    }
  }

  // ---------- saving and loading ----------

  toRecord() {
    return {
      v: TLT.WildConfig.VERSION,
      nextId: this.nextId,
      lastCheck: Math.round(this.lastCheck),
      animals: this.list.map((a) => a.toRecord())
    };
  }

  load(rec) {
    const W = TLT.WildConfig;
    const N = this.N;
    this.clear();
    this.nextId = Math.max(1, Math.floor(Number(rec.nextId)) || 1);
    const used = {};

    rec.animals.slice(0, W.MAX_TOTAL + W.DEV_EXTRA).forEach((r) => {
      if (!r || typeof r !== 'object') return;
      const sp = TLT.Animals.get(r.sp);
      if (!sp || !isFinite(r.gx) || !isFinite(r.gy)) return;
      let x = Math.max(0.3, Math.min(N - 0.3, r.gx));
      let y = Math.max(0.3, Math.min(N - 0.3, r.gy));
      const rr = Object.assign({}, r);
      if (!sp.canFly && !this.free(x, y)) {
        const f = this.nearestFree(x, y);
        if (!f) return;
        x = f.x;
        y = f.y;
        rr.state = 'IDLE';
        rr.phase = 'act';
        rr.tx = null;
        rr.ty = null;
      }
      let id = (typeof r.id === 'string' && r.id && !used[r.id]) ? r.id : 'animal_' + (this.nextId++);
      used[id] = true;
      const m = /^animal_(\d+)$/.exec(id);
      if (m) this.nextId = Math.max(this.nextId, parseInt(m[1], 10) + 1);
      rr.id = id;
      rr.gx = x;
      rr.gy = y;
      const a = new TLT.Animal(this.scene, this, rr);
      this.list.push(a);
      this.scene.objects.push(a);
    });
  }

  // Restore the saved wildlife, or create the first population
  start(rec) {
    this.refresh();
    const m = this.ctx.minutes;
    if (rec && Array.isArray(rec.animals)) {
      this.load(rec);
      this.lastCheck = (isFinite(rec.lastCheck) && rec.lastCheck <= m) ? rec.lastCheck : m;
    } else {
      this.initialPopulation();
      this.lastCheck = m;
    }
  }

  summary() {
    const counts = {};
    const states = {};
    this.list.forEach((a) => {
      counts[a.sp.name] = (counts[a.sp.name] || 0) + 1;
      states[a.state] = (states[a.state] || 0) + 1;
    });
    const f = (o) => Object.keys(o).map((k) => o[k] + ' ' + k).join(', ') || 'none';
    return 'Wildlife ' + this.list.length + '/' + TLT.WildConfig.MAX_TOTAL + ': ' + f(counts) + '. States: ' + f(states) + '.';
  }
};