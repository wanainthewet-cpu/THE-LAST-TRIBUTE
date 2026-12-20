window.TLT = window.TLT || {};

// The simulation remembers the movement mode (saved in the existing simulation record).
(function () {
  const Base = TLT.Simulation;

  class StealthSimulation extends Base {
    constructor(profile, record) {
      super(profile, record);
      const m = record && record.stealth && record.stealth.mode;
      this.stealthMode = (m === 'sneak' || m === 'run') ? m : 'walk';
    }

    toRecord() {
      const r = super.toRecord();
      r.stealth = { v: TLT.StealthConfig.VERSION, mode: this.stealthMode };
      return r;
    }
  }

  TLT.PsySimulationBase = Base;
  TLT.Simulation = StealthSimulation;
})();

TLT.Stealth = (function () {
  const K = function () { return TLT.StealthConfig; };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const NAMES = { sneak: 'Sneaking', walk: 'Walking', run: 'Running' };

  // ---------- movement mode ----------

  function applyMode(scene) {
    const st = scene.stealth;
    if (scene.player) scene.player.modeMul = K().MODE[st.mode].speed;
  }

  function setMode(scene, mode, quiet) {
    const st = scene.stealth;
    if (!st || !K().MODE[mode]) return;
    st.mode = mode;
    scene.sim.stealthMode = mode;
    applyMode(scene);
    st.key = '';
    if (!quiet) {
      scene.toast(mode === 'sneak' ? 'Sneaking: slower and much quieter.'
        : (mode === 'run' ? 'Running: faster, louder and tiring.' : 'Walking normally.'), 2200);
    }
    scene.saveSim();
  }

  // pressing SNEAK or RUN again goes back to walking
  function toggle(scene, mode) {
    const st = scene.stealth;
    setMode(scene, st.mode === mode ? 'walk' : mode, false);
  }

  // ---------- making noise ----------

  // The one way the player makes noise (also drives the meter and the ground rings)
  function make(scene, kind, intensity, opts) {
    const st = scene.stealth;
    const bus = scene.noise;
    if (!st || !bus) return null;
    const p = scene.player;
    const e = bus.emit('player', kind, p.gx, p.gy, intensity, opts);
    if (!e) return null;
    st.lvl = Math.max(st.lvl, e.i);
    const R = K().RINGS;
    const t = Date.now();
    if ((st.showRings || e.i >= R.minI) && t - st.ringAt >= R.gapMs) {
      st.ringAt = t;
      st.rings.push({ x: e.x, y: e.y, r: Math.min(R.maxR, e.eff), age: 0 });
    }
    return e;
  }

  function jobEntry(actionId) {
    const J = K().JOBS;
    for (let i = 0; i < J.length; i++) if (J[i].rx.test(actionId)) return J[i];
    return null;
  }

  function workIntensity(scene, entry) {
    const p = scene.player;
    return entry.i * K().MODE[scene.stealth.mode].work * (p.hidden ? K().HIDDEN_NOISE : 1);
  }

  // called every frame while time runs (only the cheap accumulators run each frame)
  function update(scene, ms) {
    const st = scene.stealth;
    const bus = scene.noise;
    const p = scene.player;
    const C = K();
    bus.advance(ms);

    // footsteps
    if (p.moving) {
      st.step += ms;
      if (st.step >= C.STEP_MS) {
        st.step = 0;
        make(scene, 'step', C.MODE[st.mode].step * (p.hidden ? C.HIDDEN_NOISE : 1));
      }
    } else {
      st.step = C.STEP_MS;       // the first step after standing still sounds at once
    }

    // queued work
    const q = scene.queue;
    const job = q.jobs[0];
    if (q.phase === 'act' && job) {
      if (st.job !== job.id) {
        st.job = job.id;
        st.work = 0;
        st.entry = jobEntry(job.actionId);
        if (st.entry) make(scene, st.entry.kind, workIntensity(scene, st.entry));
      } else if (st.entry && st.entry.every > 0) {
        st.work += ms;
        if (st.work >= st.entry.every) {
          st.work = 0;
          make(scene, st.entry.kind, workIntensity(scene, st.entry));
        }
      }
    } else {
      st.job = -1;
      st.entry = null;
    }
  }

  // every frame: meter decay, rings, and the (throttled) UI message
  function uiTick(scene, delta) {
    const st = scene.stealth;
    st.lvl = Math.max(0, st.lvl - delta / 1000 * 0.6);
    drawRings(scene, delta);

    st.uiAcc += delta;
    if (st.uiAcc < 200) return;
    st.uiAcc = 0;
    const alert = Date.now() - st.alertReal < K().ALERT_SHOW_MS;
    const key = st.mode + ':' + Math.round(st.lvl * 20) + ':' + (alert ? 1 : 0);
    if (key === st.key) return;
    st.key = key;
    scene.game.events.emit('tlt-stealth-ui', { mode: st.mode, lvl: st.lvl, alert: alert, txt: st.alertTxt });
  }

  function drawRings(scene, delta) {
    const st = scene.stealth;
    if (!st.g) return;
    if (!st.rings.length) {
      if (st.gDirty) { st.g.clear(); st.gDirty = false; }
      return;
    }
    const life = K().RINGS.lifeMs;
    const g = st.g;
    g.clear();
    st.gDirty = true;
    for (let i = st.rings.length - 1; i >= 0; i--) {
      const r = st.rings[i];
      r.age += delta;
      if (r.age >= life) { st.rings.splice(i, 1); continue; }
      const t = r.age / life;
      const rr = r.r * (0.35 + 0.65 * t);
      const p = TLT.Iso.toScreen(r.x, r.y);
      g.lineStyle(2, 0xffe9a0, 0.4 * (1 - t));
      g.strokeEllipse(p.x, p.y, 2 * 45.25 * rr, 2 * 22.6 * rr);
    }
  }

  // running costs energy, and stops when you are spent (runs on the 5-minute body hook)
  function tick(scene, dtMin) {
    const st = scene.stealth;
    const sim = scene.sim;
    if (!st || st.mode !== 'run' || !scene.player.moving) return;
    const R = K().RUN;
    const h = dtMin / 60;
    const s = sim.state;
    s.fatigue = TLT.Needs.clamp(s.fatigue + R.fatigue * h);
    s.energy = TLT.Needs.clamp(s.energy - R.energy * h);
    s.thirst = TLT.Needs.clamp(s.thirst + R.thirst * h);
    if (s.energy < R.stopEnergy || s.fatigue > R.stopFatigue) {
      setMode(scene, 'walk', true);
      scene.toast('Too tired to keep running.', 2500);
    }
  }

  // ---------- sight: line of sight, proximity and cover ----------

  function buildLos(scene) {
    const set = {};
    scene.objects.forEach(function (o) {
      if (o.def && K().LOS.blockers.indexOf(o.typeKey) > -1) set[o.gx * 100 + o.gy] = true;
    });
    scene.stealth.block = set;
  }

  function losMul(scene, a, dx, dy, d) {
    const L = K().LOS;
    const block = scene.stealth.block;
    if (!block || d < 1.2) return 1;
    const n = Math.max(2, Math.floor(d / L.step));
    const ta = Math.floor(a.gx) * 100 + Math.floor(a.gy);
    const p = scene.player;
    const tp = Math.floor(p.gx) * 100 + Math.floor(p.gy);
    let hits = 0;
    let prev = -1;
    for (let i = 1; i < n; i++) {
      const x = a.gx + dx * i / n;
      const y = a.gy + dy * i / n;
      const key = Math.floor(x) * 100 + Math.floor(y);
      if (key === prev) continue;
      prev = key;
      if (block[key] && key !== ta && key !== tp) hits++;
    }
    return hits ? Math.max(L.min, Math.pow(L.per, hits)) : 1;
  }

  // Extra multiplier on this animal's sight of the player this moment
  function sightMul(scene, a, m0) {
    const p = scene.player;
    const dx = p.gx - a.gx;
    const dy = p.gy - a.gy;
    const d = Math.hypot(dx, dy);
    let m = losMul(scene, a, dx, dy, d);
    if (d <= K().PROX) {
      const c = a.mgr.ctx;
      const vis = (a.sp.nightVision + (1 - a.sp.nightVision) * c.daylight) * c.visEnv;
      const base = a.sp.detect * vis * m0;
      if (base > 0) m = Math.max(m, Math.min(6, (K().PROX) / base));
    }
    return m;
  }

  // An animal newly spotted you (by sight)
  function afterThink(scene, a) {
    if (a.seen && (a.state === 'FLEE' || a.cautious)) {
      if (!a._sn) { a._sn = true; TLT.Noise.report(a, 'spotted'); }
    } else if (!a.seen) {
      a._sn = false;
    }
  }

  // ---------- messages ----------

  function describe(d) {
    const who = d.known ? 'A ' + d.name.toLowerCase() : 'Something nearby' + (d.dir ? ' (to the ' + d.dir + ')' : '');
    if (d.kind === 'flee') return who + ' heard you and bolted.';
    if (d.kind === 'alert') return who + ' heard something and is on alert.';
    if (d.kind === 'investigate') return who + ' heard a noise and is going to look.';
    return who + ' noticed you.';
  }

  return { applyMode: applyMode, setMode: setMode, toggle: toggle, make: make, update: update, uiTick: uiTick, tick: tick,
    buildLos: buildLos, sightMul: sightMul, afterThink: afterThink, describe: describe, jobEntry: jobEntry, NAMES: NAMES };
})();

// ---------- wrappers around existing code (no replacement) ----------

// movement speed by mode (on top of the leg slowdown)
(function () {
  const ou = TLT.Player.prototype.update;
  TLT.Player.prototype.update = function (delta) {
    const f = (this.modeMul === undefined) ? 1 : this.modeMul;
    return ou.call(this, delta * f);
  };
})();

// sight: movement mode and bush cover; hearing is now event based, so continuous hearing is off
(function () {
  const or = TLT.Wildlife.prototype.refresh;
  TLT.Wildlife.prototype.refresh = function () {
    or.call(this);
    const c = this.ctx;
    c.noise = 0;
    const sc = this.scene;
    const st = sc.stealth;
    if (!st) return;
    const M = TLT.StealthConfig.MODE[st.mode];
    let m = sc.player.moving ? M.sight : 1 - (1 - M.sight) * 0.5;
    if (sc.player.hidden) {
      const o = sc.objects.find(function (x) { return x.id === sc.player.hiddenIn; });
      const cv = o ? TLT.StealthConfig.COVER[o.typeKey] : undefined;
      if (cv !== undefined) m *= cv;
    }
    c.moveMul *= m;
  };

  // the Phase 9 noise hook now goes through the noise bus
  TLT.Wildlife.prototype.makeNoise = function (x, y, loud) {
    const sc = this.scene;
    if (sc.noise) sc.noise.emit('world', 'dev', x, y, Math.min(1, loud / 2.5), { threat: loud >= 2 });
  };
})();

// line of sight and proximity are applied inside the existing animal think
(function () {
  const base = TLT.BaseAnimal.prototype.think;
  TLT.BaseAnimal.prototype.think = function (dt) {
    const sc = this.mgr.scene;
    if (!sc.stealth) return base.call(this, dt);
    const c = this.mgr.ctx;
    const m0 = c.moveMul;
    c.moveMul = m0 * TLT.Stealth.sightMul(sc, this, m0);
    c.noise = 0;
    try { base.call(this, dt); } finally { c.moveMul = m0; }
    TLT.Stealth.afterThink(sc, this);
  };
})();

// combat is loud
(function () {
  const oa = TLT.Hunt.attack;
  TLT.Hunt.attack = function (obj, ctx) {
    const ws = TLT.Hunt.weaponState(ctx);
    const wid = ws.ok ? ws.def.id : null;
    const res = oa.call(this, obj, ctx);
    try {
      if (wid && res.popup !== 'Gone' && ctx.scene.stealth) {
        const C = TLT.StealthConfig.COMBAT;
        const w = C.weapon[wid] === undefined ? C.def : C.weapon[wid];
        TLT.Stealth.make(ctx.scene, 'combat', C.base * w, { threat: true });
      }
    } catch (e) { console.error(e); }
    return res;
  };
})();

// vegetation extension: fruit shrubs can also be hidden in (new object types just add 'hide')
(function () {
  const t = TLT.ObjectTypes.fruit_plant;
  if (t && t.actions.indexOf('hide') < 0) t.actions.push('hide');
})();