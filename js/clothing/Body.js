window.TLT = window.TLT || {};

// Body temperature. Pure calculation: it is fed numbers and never touches the UI.
TLT.Body = class Body {
  constructor(rec) {
    const B = TLT.ClothConfig.BODY;
    const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
    const cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    this.temp = cl(num(rec && rec.temp, B.normal), B.min, B.max);
    // same shape the needs system already reads (cold / heat 0-1, coldExp / heatExp 0-100)
    this.exposure = {
      cold: 0, heat: 0,
      coldExp: cl(num(rec && rec.coldExp, 0), 0, 100),
      heatExp: cl(num(rec && rec.heatExp, 0), 0, 100)
    };
    this.target = B.normal;
    this.ambient = B.normal;
    this.comfort = B.tc0;
    this.info = { ins: 0, cool: 0, phys: 0, rainProt: 0, wetAvg: 0 };
    this.lastKind = null;
    this.lastLevel = 0;
    this.derive();
  }

  derive() {
    const B = TLT.ClothConfig.BODY;
    const cl = function (v) { return Math.max(0, Math.min(1, v)); };
    this.exposure.cold = cl((B.coldEdges[0] - this.temp) / (B.coldEdges[0] - B.coldTo));
    this.exposure.heat = cl((this.temp - B.heatEdges[0]) / (B.heatTo - B.heatEdges[0]));
  }

  // h = game hours. inp = { temp, wind, rain, act, ins, cool, rainProt, wetAvg }
  step(h, inp) {
    const B = TLT.ClothConfig.BODY;
    const X = TLT.EnvConfig.EXPOSURE;

    const air = inp.temp - inp.wind * B.windChill * (1 - B.windShield * inp.ins) -
      inp.rain * B.rainChill * (1 - inp.rainProt) - inp.wetAvg * B.wetChill;
    const comfort = B.tc0 - B.tcPerIns * inp.ins - (B.act[inp.act] || 0);
    const d = air - comfort;

    let target = B.normal;
    if (d < -B.dead) target = B.normal + (d + B.dead) * B.coldSlope;
    else if (d > B.dead) target = B.normal + (d - B.dead) * (1 - B.heatCool * inp.cool) * B.heatSlope;
    target = Math.max(B.min, Math.min(B.max, target));

    const away = Math.abs(target - B.normal) > Math.abs(this.temp - B.normal);
    const tau = away ? B.tauAway : B.tauBack;
    this.temp += (target - this.temp) * (1 - Math.exp(-h / tau));
    this.temp = Math.max(B.min, Math.min(B.max, this.temp));

    this.target = target;
    this.ambient = air;
    this.comfort = comfort;
    this.derive();

    const e = this.exposure;
    e.coldExp = Math.max(0, Math.min(100, e.coldExp + (e.cold > 0 ? X.expGain * e.cold : -X.expRecover) * h));
    e.heatExp = Math.max(0, Math.min(100, e.heatExp + (e.heat > 0 ? X.expGain * e.heat : -X.expRecover) * h));
  }

  setTemp(t) {
    const B = TLT.ClothConfig.BODY;
    this.temp = Math.max(B.min, Math.min(B.max, t));
    this.derive();
  }

  snapshot() {
    const c = TLT.Body.condition(this.temp);
    return { temp: this.temp, label: c.label, kind: c.kind, level: c.level, cold: this.exposure.cold, heat: this.exposure.heat };
  }

  toRecord() {
    const r = function (v) { return Math.round(v * 100) / 100; };
    return { v: TLT.ClothConfig.VERSION, temp: r(this.temp), coldExp: r(this.exposure.coldExp), heatExp: r(this.exposure.heatExp) };
  }
};

// { kind: 'cold' | 'heat' | 'ok', level: 0-4, label }
TLT.Body.condition = function (T) {
  const B = TLT.ClothConfig.BODY;
  let lv = 0;
  let i;
  if (T < B.coldEdges[0]) {
    for (i = 0; i < B.coldEdges.length; i++) if (T < B.coldEdges[i]) lv = i + 1;
    return { kind: 'cold', level: lv, label: B.coldNames[lv] };
  }
  if (T > B.heatEdges[0]) {
    for (i = 0; i < B.heatEdges.length; i++) if (T > B.heatEdges[i]) lv = i + 1;
    return { kind: 'heat', level: lv, label: B.heatNames[lv] };
  }
  return { kind: 'ok', level: 0, label: 'Comfortable' };
};

// The simulation with a body. Replaces TLT.Simulation, so GameScene creates this automatically.
(function () {
  const Base = TLT.Simulation;

  class ClothSimulation extends Base {
    constructor(profile, record) {
      super(profile, record);
      this.body = new TLT.Body(record && record.body);
      this.bodyAcc = 0;
      this.bodyHook = null;       // set by the game scene once the pack exists
    }

    // Same steps as before, but needs read the body's exposure and the body updates every few minutes
    advance(realMs) {
      const ms = this.clock.scaledMs(realMs);
      const steps = this.clock.advance(realMs);
      const S = TLT.SimConfig.STEP_MINUTES;
      const h = S / 60;
      const t0 = this.clock.minutes - steps * S;
      const stepMin = TLT.ClothConfig.BODY.stepMin;
      const ex = this.body.exposure;

      for (let i = 0; i < steps; i++) {
        this.environment.step(t0 + (i + 1) * S, h, null);
        TLT.Needs.step(this.state, this.activity, this.mods, h, ex);
        this.extraEffects(h);
        this.bodyAcc += S;
        if (this.bodyAcc >= stepMin) {
          const dt = this.bodyAcc;
          this.bodyAcc = 0;
          if (this.bodyHook) this.bodyHook(dt);
        }
      }
      if (steps > 0) this.checkAlerts();
      return ms;
    }

    // Cold weakens rest, heat drains energy
    extraEffects(h) {
      const E = TLT.ClothConfig.EFFECT;
      const ex = this.body.exposure;
      const A = TLT.SimConfig.ACTIVITY[this.activity] || {};
      const cl = TLT.Needs.clamp;
      if (A.restful && ex.cold > 0) this.state.energy = cl(this.state.energy - E.coldEnergy * ex.cold * h);
      if (ex.heat > 0) this.state.energy = cl(this.state.energy - E.heatEnergy * ex.heat * h);
    }

    efficiency() {
      const E = TLT.ClothConfig.EFFECT;
      let e = super.efficiency();
      const x = this.body.exposure;
      const m = Math.max(x.cold, x.heat);
      if (m > E.effStart) e *= 1 - E.effLoss * (m - E.effStart) / (1 - E.effStart);
      return Math.max(TLT.SimConfig.EFFICIENCY.min, Math.min(1, e));
    }

    // The existing cold / heat warnings now follow the body, not the air
    checkAlerts() {
      const env = this.environment;
      const saved = env.exposure;
      env.exposure = this.body.exposure;
      try { super.checkAlerts(); } finally { env.exposure = saved; }
    }

    resetNeeds() {
      super.resetNeeds();
      this.body.setTemp(TLT.ClothConfig.BODY.normal);
      this.body.exposure.coldExp = 0;
      this.body.exposure.heatExp = 0;
    }

    snapshot() {
      const s = super.snapshot();
      s.body = this.body.snapshot();
      if (s.env) { s.env.cold = this.body.exposure.cold; s.env.heat = this.body.exposure.heat; }
      return s;
    }

    toRecord() {
      const r = super.toRecord();
      r.body = this.body.toRecord();
      return r;
    }
  }

  TLT.BaseSimulation = Base;
  TLT.Simulation = ClothSimulation;
})();