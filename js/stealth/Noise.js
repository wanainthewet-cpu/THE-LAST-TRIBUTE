window.TLT = window.TLT || {};

// Generic listener: anything that can hear (animals now; human Tributes and NPCs later).
// Subclass it, implement pos(), hearing() and onNoise(), then call bus.listeners.push(listener).
TLT.NoiseListener = class NoiseListener {
  get id() { return 'listener'; }
  pos() { return { x: 0, y: 0 }; }
  hearing() { return 1; }                  // 1 = average hearing
  onNoise(evt, info) {}                    // info = { d, range, strength 0..1 }
};

TLT.Noise = {
  // Does this listener hear the event? Returns { d, range, strength } or null
  perceive: function (l, e) {
    const p = l.pos();
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    const range = e.eff * l.hearing();
    if (d > range || range <= 0) return null;
    return { d: d, range: range, strength: 1 - d / range };
  }
};

// Owns every live noise event of the running simulation. Events are short-lived and never saved.
TLT.NoiseBus = class NoiseBus {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.listeners = [];
    this.now = 0;                // game-speed milliseconds (frozen while paused)
    this.nextId = 1;
    this.last = null;
    this.emitted = 0;
  }

  advance(ms) {
    this.now += ms;
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      if (this.now - L[i].t >= L[i].life) L.splice(i, 1);
    }
  }

  // How far sound carries at a spot (weather, time of day, terrain)
  envMul(x, y) {
    const sim = this.scene.sim;
    if (!sim) return 1;
    const E = TLT.StealthConfig.ENV;
    const env = sim.environment;
    let m = 1 - E.rain * Math.min(1, env.cur.rain);
    if (env.period.weather === 'storm') m *= E.storm;
    m *= 1 - E.wind * Math.min(1, env.cur.wind);
    m *= 1 + E.night * (1 - env.light.daylight);
    m *= E.biome[TLT.Biomes.at(x, y)] || 1;
    return Math.max(E.min, Math.min(E.max, m));
  }

  emit(src, kind, x, y, intensity, opts) {
    opts = opts || {};
    const K = TLT.StealthConfig;
    const i = Math.max(0, Math.min(1, intensity));
    if (i < 0.005) return null;
    const r = i * K.RADIUS_MAX;
    const mod = this.envMul(x, y);
    const e = { id: this.nextId++, src: src, kind: kind, x: x, y: y, i: i, r: r, mod: mod, eff: r * mod,
      t: this.now, life: opts.life || K.LIFE[kind] || K.LIFE.def, threat: !!opts.threat };
    this.list.push(e);
    if (this.list.length > K.MAX_EVENTS) this.list.shift();
    this.last = e;
    this.emitted++;
    this.dispatch(e);
    return e;
  }

  dispatch(e) {
    const wl = this.scene.wildlife;
    if (wl) {
      for (let k = 0; k < wl.list.length; k++) {
        const a = wl.list[k];
        if (a.dying || a.removed) continue;
        const l = a._nl || (a._nl = new TLT.AnimalListener(a));
        this.deliver(l, e);
      }
    }
    for (let k = 0; k < this.listeners.length; k++) this.deliver(this.listeners[k], e);
  }

  deliver(l, e) {
    if (l.id === e.src) return;
    const info = TLT.Noise.perceive(l, e);
    if (info) l.onNoise(e, info);
  }
};

// Wildlife as a noise listener. Reactions extend the existing animal states (no second AI).
TLT.AnimalListener = class AnimalListener extends TLT.NoiseListener {
  constructor(a) {
    super();
    this.a = a;
  }

  get id() { return this.a.id; }
  pos() { return { x: this.a.gx, y: this.a.gy }; }

  hearing() {
    const a = this.a;
    const K = TLT.StealthConfig;
    const S = K.SOUND[a.sp.id] || K.SOUND.def;
    return (a.sp.hear / K.HEAR_REF) * S.hearMul * ((a.state === 'REST' && a.phase === 'act') ? 0.7 : 1);
  }

  onNoise(e, info) {
    const a = this.a;
    if (a.dying || a.removed) return;
    const K = TLT.StealthConfig;
    const S = K.SOUND[a.sp.id] || K.SOUND.def;
    const A = a.sp.ai;
    const T = TLT.WildConfig.TIMING;
    const st = Math.pow(info.strength, 1.5);
    const err = info.d * K.POS_ERR;
    const nx = e.x + (Math.random() - 0.5) * 2 * err;
    const ny = e.y + (Math.random() - 0.5) * 2 * err;

    a.fear = Math.min(100, a.fear + S.gain * a.sp.fearLevel * st * (e.threat ? 1.8 : 1));
    if (e.threat && info.strength > 0.3) a.fear = Math.max(a.fear, A.fleeAt + 5);
    a.threat = { x: nx, y: ny };               // where it THINKS the sound came from
    a.threatAge = 0;
    if (a.state === 'FLEE') return;

    let kind = null;
    if (a.fear >= A.fleeAt) {
      a.startFlee(A.retreat === true);
      kind = 'flee';
    } else if (a.fear >= A.cautionAt) {
      a.faceTo(nx, ny);
      if (!(a.state === 'INVESTIGATE' && a.cautious)) a.enter('INVESTIGATE', { timer: 1800, cautious: true });
      else a.timer = Math.max(a.timer, 900);
      kind = 'alert';
    } else if (a.state !== 'INVESTIGATE' && Math.random() < S.investigate * (0.4 + st)) {
      let ux = a.gx - nx;
      let uy = a.gy - ny;
      const l = Math.hypot(ux, uy) || 1;
      ux /= l;
      uy /= l;
      if (l <= S.approach + 0.5) {
        a.faceTo(nx, ny);
        a.enter('INVESTIGATE', { timer: a.range(T.look) });
        kind = 'investigate';
      } else {
        const pt = a.mgr.nearestFree(nx + ux * S.approach, ny + uy * S.approach);
        if (pt) { a.go('INVESTIGATE', pt, T.look); kind = 'investigate'; }
      }
    }
    if (kind) TLT.Noise.report(a, kind);
  }
};

// Tells the player an animal reacted, without giving away exact positions of unseen animals
TLT.Noise.report = function (a, kind) {
  const sc = a.mgr.scene;
  const p = sc.player;
  const dir = (TLT.Hunt && TLT.Hunt.compass) ? TLT.Hunt.compass(a.gx - p.gx, a.gy - p.gy) : null;
  sc.game.events.emit('tlt-stealth-alert', { kind: kind, name: a.sp.name, known: a.alpha >= 0.3, dir: dir });
};