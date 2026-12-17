window.TLT = window.TLT || {};

TLT.EnvMath = (function () {
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  function lerpColor(a, b, t) {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function hourOf(minutes) { return (((minutes % 1440) + 1440) % 1440) / 60; }

  function phaseAt(hour) {
    const P = TLT.EnvConfig.PHASES;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const inside = p.from < p.to ? (hour >= p.from && hour < p.to) : (hour >= p.from || hour < p.to);
      if (inside) return p;
    }
    return P[P.length - 1];
  }

  // Fills out { color, alpha, daylight } for a game time
  function lightAt(minutes, out) {
    const K = TLT.EnvConfig.LIGHT;
    const h = hourOf(minutes);
    let i = 0;
    while (i < K.length - 2 && h >= K[i + 1].h) i++;
    const a = K[i];
    const b = K[i + 1];
    const t = smooth(clamp((h - a.h) / (b.h - a.h), 0, 1));
    out.color = lerpColor(a.color, b.color, t);
    out.alpha = lerp(a.alpha, b.alpha, t);
    out.daylight = lerp(a.daylight, b.daylight, t);
    return out;
  }

  return { clamp: clamp, lerp: lerp, smooth: smooth, lerpColor: lerpColor, mulberry32: mulberry32,
    hashString: hashString, hourOf: hourOf, phaseAt: phaseAt, lightAt: lightAt };
})();

// Weather, temperature, visibility, ground wetness and exposure.
// Stepped by the simulation, one fixed step at a time.
TLT.Environment = class Environment {
  constructor(rec, minutes, charId) {
    const C = TLT.EnvConfig;
    const M = TLT.EnvMath;
    const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
    const ok = !!rec && typeof rec === 'object' && rec.envVersion >= 1;

    this.PROPS = ['rain', 'wind', 'fog', 'dim', 'vis', 'temp'];
    this.biome = 'grassland';
    this.devTemp = 0;                       // development offset, never saved
    this.light = { color: 0xffffff, alpha: 0, daylight: 1 };
    this._view = {};

    this.seed = (ok && isFinite(rec.seed)) ? (rec.seed >>> 0) : M.hashString(String(charId || 'tribute'));

    // Weather period (what is happening now and what comes next)
    const p = ok ? rec.period : null;
    if (p && C.WEATHER[p.weather] && C.WEATHER[p.next] && isFinite(p.start) && isFinite(p.end) &&
        p.end > p.start && isFinite(p.index)) {
      this.period = { index: Math.floor(p.index), weather: p.weather, next: p.next, start: p.start, end: p.end };
    } else {
      this.period = this.makePeriod(0, C.START_WEATHER, minutes);
    }

    // Current blended weather values
    const w = C.WEATHER[this.period.weather];
    this.cur = {};
    this.PROPS.forEach((k) => {
      this.cur[k] = (ok && rec.cur) ? num(rec.cur[k], w[k]) : w[k];
    });

    // Ground wetness: one number per biome
    this.wet = {};
    TLT.Biomes.ids.forEach((id) => {
      this.wet[id] = (ok && rec.wet) ? M.clamp(num(rec.wet[id], 0), 0, 1) : 0;
    });

    this.exposure = {
      cold: 0, heat: 0,
      coldExp: ok ? M.clamp(num(rec.coldExp, 0), 0, 100) : 0,
      heatExp: ok ? M.clamp(num(rec.heatExp, 0), 0, 100) : 0
    };

    this.advancePeriods(minutes);
    M.lightAt(minutes, this.light);
    this.temp = (ok && isFinite(rec.temp)) ? rec.temp : this.targetTemp(minutes);
    this.updateExposure(0);
  }

  // ----- weather schedule (deterministic from the seed) -----

  makePeriod(index, weatherId, start, durationOverride) {
    const C = TLT.EnvConfig;
    if (C.FORCE_WEATHER && C.WEATHER[C.FORCE_WEATHER]) weatherId = C.FORCE_WEATHER;
    const w = C.WEATHER[weatherId];
    const r = TLT.EnvMath.mulberry32(this.seed ^ Math.imul(index + 1, 0x9E3779B1));
    const dur = durationOverride || Math.round(w.minMin + (w.maxMin - w.minMin) * r());
    return { index: index, weather: weatherId, next: this.pickNext(weatherId, r()), start: start, end: start + dur };
  }

  pickNext(weatherId, x) {
    const table = TLT.EnvConfig.NEXT[weatherId] || { clear: 1 };
    const keys = Object.keys(table);
    let sum = 0;
    keys.forEach(function (k) { sum += table[k]; });
    let acc = 0;
    for (let i = 0; i < keys.length; i++) {
      acc += table[keys[i]] / sum;
      if (x <= acc) return keys[i];
    }
    return keys[keys.length - 1];
  }

  advancePeriods(minutes) {
    const C = TLT.EnvConfig;
    let guard = 0;
    while (minutes >= this.period.end && guard < 60) {
      const p = this.period;
      this.period = this.makePeriod(p.index + 1, p.next, p.end);
      guard++;
    }
    if (guard >= 60) {
      const p = this.period;
      this.period = this.makePeriod(p.index + 1, p.next, minutes);
    }
    if (C.FORCE_WEATHER && C.WEATHER[C.FORCE_WEATHER] && this.period.weather !== C.FORCE_WEATHER) {
      this.period = this.makePeriod(this.period.index + 1, C.FORCE_WEATHER, minutes);
    }
  }

  // ----- temperature -----

  dailyTemp(minutes) {
    const T = TLT.EnvConfig.TEMP;
    const h = TLT.EnvMath.hourOf(minutes);
    return T.mean + T.amplitude * Math.cos(2 * Math.PI * (h - T.peakHour) / 24);
  }

  targetTemp(minutes) {
    const T = TLT.EnvConfig.TEMP;
    return this.dailyTemp(minutes) + T.seasonOffset + this.cur.temp + TLT.Biomes.get(this.biome).temp + this.devTemp;
  }

  // ----- one fixed simulation step -----

  step(minutes, h, biomeId) {
    const C = TLT.EnvConfig;
    const M = TLT.EnvMath;
    if (biomeId) this.biome = biomeId;

    this.advancePeriods(minutes);

    // Weather values glide toward the current weather
    const target = C.WEATHER[this.period.weather];
    const k = 1 - Math.exp(-(h * 60) / C.WEATHER_BLEND_MIN);
    for (let i = 0; i < this.PROPS.length; i++) {
      const key = this.PROPS[i];
      this.cur[key] += (target[key] - this.cur[key]) * k;
    }

    M.lightAt(minutes, this.light);
    this.temp += (this.targetTemp(minutes) - this.temp) * (1 - Math.exp(-h / C.TEMP.tauHours));
    this.updateGround(h);
    this.updateExposure(h);
  }

  updateGround(h) {
    const G = TLT.EnvConfig.GROUND;
    const raining = this.cur.rain > 0.05;
    const sun = G.sunDryBonus * this.light.daylight * Math.max(0, 1 - this.cur.fog - this.cur.dim * 3);
    const warm = Math.max(0, this.temp - 15) * G.warmDryPerDegree;

    TLT.Biomes.ids.forEach((id) => {
      const b = TLT.Biomes.get(id);
      let w = this.wet[id];
      if (raining) w += G.wetPerHour * this.cur.rain * b.wetRate * h;
      else w -= (G.dryPerHour + sun + warm) * b.dryRate * h;
      this.wet[id] = TLT.EnvMath.clamp(w, 0, 1);
    });
  }

  updateExposure(h) {
    const X = TLT.EnvConfig.EXPOSURE;
    const M = TLT.EnvMath;
    const e = this.exposure;
    e.cold = M.clamp((X.coldStart - this.temp) / (X.coldStart - X.coldExtreme), 0, 1);
    e.heat = M.clamp((this.temp - X.heatStart) / (X.heatExtreme - X.heatStart), 0, 1);
    e.coldExp = M.clamp(e.coldExp + (e.cold > 0 ? X.expGain * e.cold : -X.expRecover) * h, 0, 100);
    e.heatExp = M.clamp(e.heatExp + (e.heat > 0 ? X.expGain * e.heat : -X.expRecover) * h, 0, 100);
  }

  // ----- development / time-jump helpers -----

  setWeather(id, minutes) {
    const C = TLT.EnvConfig;
    if (!C.WEATHER[id]) return false;
    this.period = this.makePeriod(this.period.index + 1, id, minutes, C.DEV_HOLD_MIN);
    return true;
  }

  // After the clock was moved forward: fast-forward weather and snap values
  catchUp(minutes) {
    const C = TLT.EnvConfig;
    this.advancePeriods(minutes);
    const w = C.WEATHER[this.period.weather];
    for (let i = 0; i < this.PROPS.length; i++) this.cur[this.PROPS[i]] = w[this.PROPS[i]];
    TLT.EnvMath.lightAt(minutes, this.light);
    this.temp = this.targetTemp(minutes);
    this.updateExposure(0);
  }

  snapTemp(minutes) {
    this.temp = this.targetTemp(minutes);
    this.updateExposure(0);
  }

  soak() { TLT.Biomes.ids.forEach((id) => { this.wet[id] = 1; }); }
  dry() { TLT.Biomes.ids.forEach((id) => { this.wet[id] = 0; }); }

  // ----- derived values (also used by future systems) -----

  visibility() {
    const C = TLT.EnvConfig;
    const b = TLT.Biomes.get(this.biome);
    const night = TLT.EnvMath.lerp(C.NIGHT_VISIBILITY, 1, this.light.daylight);
    return TLT.EnvMath.clamp(night * this.cur.vis * (1 + b.visMod), C.VISIBILITY.floor, 1);
  }

  visibleTiles() {
    const V = TLT.EnvConfig.VISIBILITY;
    return TLT.EnvMath.lerp(V.minTiles, V.maxTiles, this.visibility());
  }

  // Used by the effects scene every frame (no allocation)
  view(minutes) {
    TLT.EnvMath.lightAt(minutes, this.light);
    const v = this._view;
    v.light = this.light;
    v.cur = this.cur;
    v.vis = this.visibility();
    v.biome = TLT.Biomes.get(this.biome);
    return v;
  }

  groundLabel() {
    const G = TLT.EnvConfig.GROUND;
    const w = this.wet[this.biome] || 0;
    return w >= G.wetAt ? 'Wet' : (w >= G.dampAt ? 'Damp' : 'Dry');
  }

  // Plain data for the HUD
  snapshot(minutes) {
    const C = TLT.EnvConfig;
    TLT.EnvMath.lightAt(minutes, this.light);
    const ph = TLT.EnvMath.phaseAt(TLT.EnvMath.hourOf(minutes));
    const vis = this.visibility();
    let visLabel = 'Very poor';
    const L = C.VISIBILITY.labels;
    for (let i = 0; i < L.length; i++) { if (vis >= L[i][0]) { visLabel = L[i][1]; break; } }
    let feel = 'Hot';
    const F = C.TEMP.feel;
    for (let i = 0; i < F.length; i++) { if (this.temp < F[i][0]) { feel = F[i][1]; break; } }
    const b = TLT.Biomes.get(this.biome);

    return {
      phaseId: ph.id, phaseName: ph.name,
      weatherId: this.period.weather, weatherName: C.WEATHER[this.period.weather].name,
      temp: this.temp, tempLabel: feel,
      biomeId: b.id, biomeName: b.name,
      visibility: vis, visLabel: visLabel, visibleTiles: this.visibleTiles(),
      groundLabel: this.groundLabel(), wetness: this.wet[this.biome] || 0,
      cold: this.exposure.cold, heat: this.exposure.heat
    };
  }

  toRecord() {
    const r = function (v) { return Math.round(v * 1000) / 1000; };
    const cur = {};
    this.PROPS.forEach((k) => { cur[k] = r(this.cur[k]); });
    const wet = {};
    TLT.Biomes.ids.forEach((id) => { wet[id] = r(this.wet[id]); });
    return {
      envVersion: TLT.EnvConfig.VERSION,
      seed: this.seed,
      period: { index: this.period.index, weather: this.period.weather, next: this.period.next,
        start: this.period.start, end: this.period.end },
      cur: cur,
      temp: r(this.temp),
      wet: wet,
      coldExp: r(this.exposure.coldExp),
      heatExp: r(this.exposure.heatExp)
    };
  }
};