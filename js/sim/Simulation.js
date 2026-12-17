window.TLT = window.TLT || {};

// Simulation state for one Tribute. The profile is held read-only;
// only this object's own state is ever saved.
TLT.Simulation = class Simulation {
  constructor(profile, record) {
    this.profile = profile;
    this.mods = TLT.Needs.derive(profile);
    this.activity = 'idle';
    this.alerted = {};
    this.pending = [];

    const clean = TLT.Simulation.sanitize(record, this.mods);
    this.fromSave = clean.fromSave;
    this.state = clean.needs;
    this.supplies = clean.supplies;
    this.clock = new TLT.GameClock(clean.minutes, 0);   // always starts paused
  }

  // Turns a saved record (maybe old, partial or damaged) into safe values.
  // Records without simulationVersion are treated as version 1.
  static sanitize(rec, mods) {
    const C = TLT.SimConfig;
    const base = TLT.Needs.initialState(mods);
    const ok = !!rec && typeof rec === 'object';
    const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };

    const needs = {};
    TLT.Needs.KEYS.forEach(function (k) {
      needs[k] = ok ? TLT.Needs.clamp(num(rec[k], base[k])) : base[k];
    });

    const sup = (ok && rec.supplies && typeof rec.supplies === 'object') ? rec.supplies : {};
    const cnt = function (v, d) { return Math.max(0, Math.min(C.SUPPLIES.max, Math.floor(num(v, d)))); };

    let minutes = ok ? num(rec.gameTime, C.START_MINUTES) : C.START_MINUTES;
    if (minutes < 0) minutes = C.START_MINUTES;

    return {
      fromSave: ok,
      needs: needs,
      supplies: { food: cnt(sup.food, C.SUPPLIES.food), water: cnt(sup.water, C.SUPPLIES.water) },
      minutes: minutes
    };
  }

  setActivity(name) {
    this.activity = TLT.SimConfig.ACTIVITY[name] ? name : 'idle';
  }

  // Run the needs for this frame. Returns the speed-scaled milliseconds
  // (0 while paused) for the world to use.
  advance(realMs) {
    const ms = this.clock.scaledMs(realMs);
    const steps = this.clock.advance(realMs);
    const h = TLT.SimConfig.STEP_MINUTES / 60;
    for (let i = 0; i < steps; i++) {
      TLT.Needs.step(this.state, this.activity, this.mods, h);
    }
    if (steps > 0) this.checkAlerts();
    return ms;
  }

  efficiency() {
    return TLT.Needs.efficiency(this.state);
  }

  // ----- effects used by actions -----

  relieve(key, amount) {
    this.state[key] = TLT.Needs.clamp(this.state[key] - amount);
  }

  eat() {
    if (this.supplies.food <= 0) return false;
    this.supplies.food -= 1;
    this.relieve('hunger', TLT.SimConfig.ACTIONS.foodHunger);
    return true;
  }

  drink() {
    if (this.supplies.water <= 0) return false;
    this.supplies.water -= 1;
    this.relieve('thirst', TLT.SimConfig.ACTIONS.waterThirst);
    return true;
  }

  addSupplies(n) {
    const S = TLT.SimConfig.SUPPLIES;
    this.supplies.food = Math.min(S.max, this.supplies.food + n);
    this.supplies.water = Math.min(S.max, this.supplies.water + n);
  }

  setNeed(key, v) {
    if (this.state[key] !== undefined) this.state[key] = TLT.Needs.clamp(v);
  }

  resetNeeds() {
    this.state = TLT.Needs.initialState(this.mods);
    this.alerted = {};
  }

  // ----- warnings -----

  checkAlerts() {
    const s = this.state;
    const defs = [
      { id: 'hunger', on: s.hunger >= 80, off: s.hunger < 65, msg: 'You are starving! Eat something.' },
      { id: 'thirst', on: s.thirst >= 80, off: s.thirst < 65, msg: 'Severe thirst! Drink water.' },
      { id: 'fatigue', on: s.fatigue >= 85, off: s.fatigue < 70, msg: 'Exhausted! Rest or sleep.' },
      { id: 'health', on: s.health <= 25, off: s.health > 40, msg: 'Health is critical!' }
    ];
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      if (d.on && !this.alerted[d.id]) {
        this.alerted[d.id] = true;
        this.pending.push(d.msg);
      } else if (d.off) {
        this.alerted[d.id] = false;
      }
    }
  }

  // One warning at a time; extras are dropped
  takeAlert() {
    if (this.pending.length === 0) return null;
    const m = this.pending[0];
    this.pending = [];
    return m;
  }

  // ----- output -----

  snapshot() {
    const s = this.state;
    return {
      hunger: s.hunger, thirst: s.thirst, energy: s.energy, fatigue: s.fatigue,
      health: s.health, mood: s.mood, stress: s.stress,
      clockText: this.clock.label(),
      speed: this.clock.speed,
      activity: this.activity,
      efficiency: this.efficiency(),
      supplies: { food: this.supplies.food, water: this.supplies.water },
      activeAction: null
    };
  }

  // The saved record (separate from the character profile)
  toRecord() {
    const s = this.state;
    const r = function (v) { return Math.round(v * 100) / 100; };
    return {
      characterId: this.profile.id,
      simulationVersion: TLT.SimConfig.VERSION,
      hunger: r(s.hunger), thirst: r(s.thirst), energy: r(s.energy), fatigue: r(s.fatigue),
      health: r(s.health), mood: r(s.mood), stress: r(s.stress),
      gameTime: r(this.clock.minutes),
      supplies: { food: this.supplies.food, water: this.supplies.water },
      savedAt: Date.now()
    };
  }
};