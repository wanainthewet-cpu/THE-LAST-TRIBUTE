window.TLT = window.TLT || {};

// Psychological state: Fear, Anxiety, Loneliness, Sadness, Panic, Mental Fatigue.
// Mood and Stress are NOT stored here: they stay in sim.state.
TLT.PsyState = class PsyState {
  constructor(rec) {
    const K = TLT.PsyConfig;
    const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
    const cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    this.isNew = !(rec && typeof rec === 'object');
    const r = this.isNew ? {} : rec;
    const S = K.START;
    this.fear = cl(num(r.fear, S.fear), 0, 100);
    this.anxiety = cl(num(r.anxiety, S.anxiety), 0, 100);
    this.loneliness = cl(num(r.loneliness, S.loneliness), 0, 100);
    this.sadness = cl(num(r.sadness, S.sadness), 0, 100);
    this.panic = cl(num(r.panic, S.panic), 0, 100);
    this.mf = cl(num(r.mf, S.mf), 0, 100);
    this.awakeH = cl(num(r.awakeH, S.awakeH), 0, 80);
    this.notifyAt = num(r.notifyAt, -999);
    this.safeAt = num(r.safeAt, -999);
    this.log = Array.isArray(r.log) ? r.log.filter(function (s) { return typeof s === 'string'; }).slice(-8) : [];

    // transient (never saved)
    this.primed = false;
    this.seenInj = {};
    this.lastHealth = 100;
    this.lastWeather = null;
    this.aware = {};
    this.effLoss = 0;
    this.safety = 0.6;
    this.predDist = 99;
    this.lv = TLT.Psy.levels(this);
  }

  reset() {
    const S = TLT.PsyConfig.START;
    this.fear = S.fear; this.anxiety = S.anxiety; this.loneliness = S.loneliness;
    this.sadness = S.sadness; this.panic = S.panic; this.mf = S.mf; this.awakeH = S.awakeH;
    this.effLoss = 0;
    this.lv = TLT.Psy.levels(this);
  }

  snapshot() {
    const L = TLT.PsyConfig.LEVELS;
    const lv = TLT.Psy.levels(this);
    let head = 'Calm';
    let hl = 0;
    if (lv.panic >= 1) { head = L.panic.names[lv.panic]; hl = lv.panic + 1; }
    else if (lv.fear >= 1) { head = L.fear.names[lv.fear]; hl = lv.fear; }
    else if (lv.anx >= 1) { head = L.anxiety.names[lv.anx]; hl = lv.anx; }
    else if (lv.mf >= 2) { head = 'Weary'; hl = 1; }
    return { head: head, hl: hl, fear: this.fear, anxiety: this.anxiety, panic: this.panic,
      loneliness: this.loneliness, mf: this.mf };
  }

  toRecord() {
    const r = function (v) { return Math.round(v * 100) / 100; };
    return { v: TLT.PsyConfig.VERSION, fear: r(this.fear), anxiety: r(this.anxiety), loneliness: r(this.loneliness),
      sadness: r(this.sadness), panic: r(this.panic), mf: r(this.mf), awakeH: r(this.awakeH),
      notifyAt: r(this.notifyAt), safeAt: r(this.safeAt), log: this.log.slice(-8) };
  }
};

// The simulation with a mind. Replaces TLT.Simulation, so GameScene creates it automatically.
(function () {
  const Base = TLT.Simulation;

  class PsySimulation extends Base {
    constructor(profile, record) {
      super(profile, record);
      this.psy = new TLT.PsyState(record && record.psych);
    }

    // one combined psychological loss (the strongest of panic, fear, mental fatigue), never a sum
    efficiency() {
      const e = super.efficiency();
      const L = this.psy ? this.psy.effLoss : 0;
      return Math.max(0.25, Math.min(1, e * (1 - L)));
    }

    resetNeeds() {
      super.resetNeeds();
      if (this.psy) this.psy.reset();
    }

    snapshot() {
      const s = super.snapshot();
      s.psy = this.psy.snapshot();
      return s;
    }

    toRecord() {
      const r = super.toRecord();
      r.psych = this.psy.toRecord();
      return r;
    }
  }

  TLT.MedSimulationBase = Base;
  TLT.Simulation = PsySimulation;
})();

TLT.Psy = (function () {
  const C = function () { return TLT.PsyConfig; };
  const cl = function (v) { return Math.max(0, Math.min(100, v)); };
  const pos = function (v) { return v > 0 ? v : 0; };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  function level(kind, v) {
    const L = C().LEVELS[kind];
    let i = 0;
    while (i < L.edges.length && v >= L.edges[i]) i++;
    return i;
  }
  function levels(P) {
    return { fear: level('fear', P.fear), anx: level('anxiety', P.anxiety), panic: level('panic', P.panic), mf: level('mf', P.mf) };
  }

  // Trait effects, read from the existing personality modifiers (no new traits)
  function mults(sim) {
    const pm = (sim.profile && sim.profile.personality && sim.profile.personality.modifiers) || {};
    return {
      fear: clamp(1 - (pm.fearResistance || 0), 0.4, 1.6),
      panic: clamp(1 + (pm.panicChance || 0) + 0.5 * (pm.fleeChance || 0), 0.4, 1.6),
      anx: clamp(1 + 1.6 * (pm.stressGain || 0), 0.6, 1.6),
      stress: sim.mods ? sim.mods.stressGain : 1,
      lonely: clamp(1 + (pm.allianceChance || 0), 0.6, 1.4),
      mental: clamp(1 - (pm.willpower || 0), 0.7, 1.3),
      notice: pm.noticeRange || 0
    };
  }

  function visiblePredators(scene) {
    const out = [];
    const wl = scene.wildlife;
    if (!wl) return out;
    const p = scene.player;
    const N = C().NOTICE;
    wl.list.forEach(function (a) {
      if (C().PREDATORS.indexOf(a.sp.id) < 0 || a.dying) return;
      if (a.alpha !== undefined && a.alpha < N.minAlpha) return;
      out.push({ a: a, d: Math.hypot(a.gx - p.gx, a.gy - p.gy) });
    });
    return out;
  }

  // ---------- safety ----------

  function safety(scene) {
    const K = C().SAFE;
    const sim = scene.sim;
    const env = sim.environment;
    const p = scene.player;
    const dark = 1 - env.light.daylight;
    const camp = scene.objects.some(function (o) {
      return o.def && o.def.station === 'workbench' && o.distanceTo(p.gx, p.gy) <= C().CAMP_R;
    }) ? 1 : 0;
    const place = C().PLACE[env.biome] || 0;
    let predDist = 99;
    visiblePredators(scene).forEach(function (x) { if (x.d < predDist) predDist = x.d; });
    const pred = predDist < K.predRange ? 1 - predDist / K.predRange : 0;
    const storm = env.period.weather === 'storm';
    let v = K.base + K.camp * camp - place * (K.placeMin + K.placeDark * dark) - K.pred * pred -
      (storm ? K.storm : 0) - K.dark * dark * (1 - camp) + (p.hidden ? K.hidden : 0);
    v = clamp(v, 0, 1);
    return { v: v, camp: camp, pred: pred, predDist: predDist, dark: dark, storm: storm,
      label: v >= 0.75 ? 'Safe' : (v >= 0.5 ? 'Quiet' : (v >= 0.3 ? 'Uneasy' : 'Dangerous')) };
  }

  // one multiplier on the existing rest / sleep recovery (1 = unchanged)
  function restQuality(P, s, sf, asleep) {
    const R = C().REST;
    let q = R.base + R.span * sf.v;
    q *= 1 - R.mfCut * pos((P.mf - 40) / 60);
    if (asleep) q *= 1 - R.stressCut * pos((s.stress - 50) / 50);
    q *= 1 - R.fearCut * pos((P.fear - 25) / 75) * (1 - sf.v);
    return clamp(q, R.min, R.max);
  }

  function refreshEff(scene, sf) {
    const sim = scene.sim;
    const P = sim.psy;
    const E = C().EFFECT;
    sf = sf || safety(scene);
    const threat = sf.pred > 0.15 || sf.v < 0.45;
    const pl = E.panicLoss * pos((P.panic - 20) / 80);
    const fl = threat ? E.fearLoss * pos((P.fear - 50) / 50) : 0;
    const ml = E.mfLoss * pos((P.mf - 50) / 50);
    P.effLoss = Math.min(E.lossCap, Math.max(pl, fl, ml));
  }

  function logLine(scene, text) {
    const P = scene.sim.psy;
    P.log.push(scene.sim.clock.label() + ' ' + text);
    if (P.log.length > 8) P.log.shift();
  }

  // ---------- level-change notices (throttled) ----------

  function notifyLevels(scene, quiet) {
    const sim = scene.sim;
    const P = sim.psy;
    const K = C();
    const lv = levels(P);
    const prev = P.lv;
    let msg = null;
    let pri = 0;
    if (lv.panic > prev.panic && lv.panic >= 1) { msg = K.MSG.panic[lv.panic]; pri = 3 + lv.panic; }
    if (lv.fear > prev.fear && lv.fear >= 2 && pri < 2 + lv.fear) { msg = K.MSG.fear[lv.fear]; pri = 2 + lv.fear; }
    if (lv.anx > prev.anx && lv.anx >= 2 && pri < 1 + lv.anx) { msg = K.MSG.anx[lv.anx]; pri = 1 + lv.anx; }
    if (lv.mf > prev.mf && lv.mf >= 2 && pri < lv.mf) { msg = K.MSG.mf[lv.mf]; pri = lv.mf; }
    if (!msg && prev.fear >= 2 && lv.fear === 0 && lv.panic === 0) { msg = K.MSG.calm; pri = 1; }

    const min = sim.clock.minutes;
    if (msg && !quiet && (min - P.notifyAt >= K.NOTIFY_GAP || pri >= 6)) {
      scene.toast(msg, 3800);
      P.notifyAt = min;
      if (pri >= 2) logLine(scene, msg);
    }
    P.lv = lv;
  }

  // ---------- events (one central entry point) ----------

  function event(scene, name, scale, text, quiet) {
    const sim = scene.sim;
    if (!sim || !sim.psy) return;
    const E = C().EVENTS[name];
    if (!E) return;
    const P = sim.psy;
    const s = sim.state;
    const M = mults(sim);
    const sc = scale === undefined ? 1 : scale;
    const up = function (v, m) { return v > 0 ? v * m : v; };

    P.fear = cl(P.fear + up((E.fear || 0) * sc, M.fear));
    P.anxiety = cl(P.anxiety + up((E.anx || 0) * sc, M.anx));
    P.panic = cl(P.panic + up((E.panic || 0) * sc, M.panic));
    P.sadness = cl(P.sadness + (E.sad || 0) * sc);
    P.loneliness = cl(P.loneliness + (E.lonely || 0) * sc);
    P.mf = cl(P.mf + (E.mf || 0) * sc);
    s.stress = cl(s.stress + up((E.stress || 0) * sc, M.stress));
    s.mood = cl(s.mood + (E.mood || 0) * sc);

    const t = text || E.msg;
    if (t && !quiet) {
      scene.toast(t, 3800);
      P.notifyAt = sim.clock.minutes;
      logLine(scene, t);
    }
    refreshEff(scene);
    notifyLevels(scene, quiet);
    scene.emitPsy();
  }

  // Extension point for a later social system (allies, companions)
  function social(scene, kind) { event(scene, 'social_contact', 1); }

  // ---------- sudden threats (light scan, every 0.5 s of game time) ----------

  function scan(scene) {
    const sim = scene.sim;
    if (!sim || !sim.psy || !scene.wildlife) return;
    const P = sim.psy;
    const N = C().NOTICE;
    const M = mults(sim);
    const env = sim.environment;
    const min = sim.clock.minutes;
    const vf = clamp(env.visibleTiles() / 14, 0.4, 1);
    const nr = N.radius * (1 + M.notice) * vf;
    const list = visiblePredators(scene);
    const live = {};

    list.forEach(function (x) { live[x.a.id] = 1; });
    Object.keys(P.aware).forEach(function (k) {
      if (!scene.wildlife.list.some(function (a) { return a.id === k; })) delete P.aware[k];
    });

    scene.wildlife.list.forEach(function (a) {
      if (C().PREDATORS.indexOf(a.sp.id) < 0) return;
      const x = list.find(function (y) { return y.a === a; });
      let rec = P.aware[a.id];
      if (x && x.d <= nr) {
        if (!rec) rec = P.aware[a.id] = { in: false, close: false, t: -9999 };
        if (!rec.in) {
          rec.in = true;
          if (min - rec.t >= N.cooldown) {
            rec.t = min;
            event(scene, 'predator_sight', 1, 'You notice a ' + a.sp.name.toLowerCase() + ' nearby. Stay calm and keep your distance.');
          }
        }
        if (x.d <= N.closeRadius && !rec.close) {
          rec.close = true;
          event(scene, 'predator_close', 1, 'The ' + a.sp.name.toLowerCase() + ' is very close!');
        } else if (x.d > N.closeRadius + 1.5) {
          rec.close = false;
        }
      } else if (rec && rec.in && (!x || x.d > nr + 3)) {
        rec.in = false;
        rec.close = false;
      }
    });
  }

  // New injuries and big health drops
  function scanInjuries(scene) {
    const sim = scene.sim;
    if (!sim || !sim.psy || !sim.med) return;
    const P = sim.psy;
    const m = sim.med;
    const s = sim.state;
    const K = C();
    if (!P.primed) {
      P.seenInj = {};
      m.inj.forEach(function (i) { P.seenInj[i.id] = 1; });
      P.lastHealth = s.health;
      P.lastWeather = sim.environment.period.weather;
      P.primed = true;
      return;
    }
    let fresh = null;
    const cur = {};
    m.inj.forEach(function (i) {
      cur[i.id] = 1;
      if (!P.seenInj[i.id] && (!fresh || i.sev > fresh.sev)) fresh = i;
    });
    P.seenInj = cur;

    if (fresh) {
      const name = (fresh.sev >= 3) ? 'injury_severe'
        : ((fresh.sev >= 2 || fresh.type === 'fracture' || fresh.type === 'deep_cut') ? 'injury_serious' : 'injury_minor');
      event(scene, name, 1);
    } else if (P.lastHealth - s.health >= K.BIG_HIT) {
      event(scene, 'big_hit', 1);
    }
    if (s.health <= K.NEAR_DEATH && P.lastHealth > K.NEAR_DEATH) event(scene, 'near_death', 1);
    P.lastHealth = s.health;
  }

  // ---------- the controlled update (every 5 game minutes) ----------

  function tick(scene, dtMin, quiet) {
    const sim = scene.sim;
    if (!sim || !sim.psy) return;
    const K = C();
    const P = sim.psy;
    const s = sim.state;
    const env = sim.environment;
    const h = dtMin / 60;
    const act = sim.activity;
    const A = TLT.SimConfig.ACTIVITY[act] || {};
    const restful = !!A.restful;
    const asleep = !!A.asleep;
    const M = mults(sim);
    const m = sim.med;
    const pain = m ? m.pain : 0;
    const sf = safety(scene);
    P.safety = sf.v;
    P.predDist = sf.predDist;
    const dark = sf.dark;
    const was = P.awakeH;

    if (asleep) P.awakeH = Math.max(0, P.awakeH - 2 * h); else P.awakeH += h;

    // fear
    const F = K.FEAR;
    let g = F.dark * dark * (1 - 0.8 * sf.camp) + (sf.storm ? F.storm : 0) +
      F.place * (K.PLACE[env.biome] || 0) * dark * (1 - sf.camp) + F.predator * sf.pred +
      (pain > 40 ? F.pain * (pain - 40) / 60 : 0);
    g *= M.fear;
    P.fear = cl(P.fear + (g - F.decay * (0.4 + sf.v) * (restful ? 1.4 : 1)) * h);

    // anxiety
    const X = K.ANX;
    let ag = X.stress * pos((s.stress - 45) / 55) + X.fear * pos((P.fear - 40) / 60) +
      (s.hunger > 70 ? X.hunger * (s.hunger - 70) / 30 : 0) + (s.thirst > 70 ? X.thirst * (s.thirst - 70) / 30 : 0) +
      (pain > 30 ? X.pain * (pain - 30) / 70 : 0) + ((m && (m.bleedTotal > 0.4 || m.infMax >= 20)) ? X.wound : 0) +
      (P.awakeH > 20 ? X.awake * Math.min(1, (P.awakeH - 20) / 10) : 0) + X.lonely * pos((P.loneliness - 60) / 40);
    ag *= M.anx;
    const fed = (s.hunger < 50 && s.thirst < 50) ? 1.2 : 0.8;
    P.anxiety = cl(P.anxiety + (ag - X.decay * (0.5 + sf.v) * (restful ? 1.6 : 1) * fed) * h);

    // loneliness: no social system yet, so isolation slowly builds and levels off
    const L = K.LONELY;
    P.loneliness = cl(P.loneliness + Math.max(0, L.rate * (asleep ? 0.3 : 1) * M.lonely * (1 - P.loneliness / L.cap)) * h);

    // sadness
    const S = K.SAD;
    const sg = S.lonely * pos((P.loneliness - 50) / 50) + S.mood * pos((35 - s.mood) / 35) +
      (s.health < 30 ? S.hurt : 0) + (s.hunger > 85 ? S.starve : 0);
    P.sadness = cl(P.sadness + (sg - S.decay * (s.mood > 55 ? 1 : 0.4) * (restful ? 1.5 : 1) * (0.5 + sf.v)) * h);

    // panic
    const Pn = K.PANIC;
    const pg = (Pn.fear * pos((P.fear - 70) / 30) * (P.anxiety > 45 ? 1 : 0.4) + Pn.stress * pos((s.stress - 85) / 15) +
      ((m && m.bleedTotal > 3) ? Pn.wound : 0)) * M.panic;
    P.panic = cl(P.panic + (pg - Pn.decay * (0.5 + sf.v) * (restful ? 1.5 : 1)) * h);

    // rest quality, applied to the existing recovery (Energy, Fatigue, Stress stay authoritative)
    const q = restQuality(P, s, sf, asleep);
    if (restful) {
      const k = q - 1;
      s.energy = cl(s.energy + k * (A.energy || 0) * h);
      s.fatigue = cl(s.fatigue + k * (A.fatigue || 0) * h);
      s.stress = cl(s.stress + k * (A.stress || 0) * h);
    }

    // mental fatigue
    const T = K.MENTAL;
    let mg = 0;
    let mr = 0;
    if (asleep) mr = T.sleep;
    else if (restful) mr = T.rest;
    else {
      mg = (T.awake * (act === 'working' ? T.work : 1) + T.stress * pos((s.stress - 40) / 60) +
        T.fear * pos((P.fear - 40) / 60) + (P.awakeH > 18 ? T.deprive * Math.min(1, (P.awakeH - 18) / 6) : 0)) * M.mental;
    }
    P.mf = cl(P.mf + (mg - mr * q) * h);

    // feedback into the existing Mood and Stress
    const E = K.EFFECT;
    s.mood = cl(s.mood - (E.moodSad * P.sadness + E.moodLonely * pos(P.loneliness - 25) + E.moodAnx * pos(P.anxiety - 30)) * h);
    s.stress = cl(s.stress + (E.stressFear * pos(P.fear - 20) + E.stressAnx * pos(P.anxiety - 20) + E.stressPanic * P.panic) * M.stress * h);

    refreshEff(scene, sf);

    if (!quiet) {
      const w = env.period.weather;
      if (P.lastWeather && w === 'storm' && P.lastWeather !== 'storm') event(scene, 'storm_start', 1);
      if (was < K.DEPRIVED_H && P.awakeH >= K.DEPRIVED_H) event(scene, 'sleep_deprived', 1);
      P.lastWeather = w;
    }
    notifyLevels(scene, quiet);
    scene.emitPsy();
  }

  // Safe, calm work eases the mind a little
  function onJob(scene, actionId) {
    const sim = scene.sim;
    if (!sim || !sim.psy || !C().SAFE_ACT_RX.test(actionId)) return;
    const P = sim.psy;
    const min = sim.clock.minutes;
    if (min - P.safeAt < C().SAFE_ACT_GAP) return;
    if (safety(scene).v < 0.55) return;
    P.safeAt = min;
    event(scene, 'safe_activity', 1);
  }

  // Development: run recovery for a number of game minutes under an activity, without events
  function devRecover(scene, minutes, activity) {
    const sim = scene.sim;
    const saved = sim.activity;
    sim.activity = activity || 'resting';
    const n = Math.max(1, Math.ceil(minutes / 30));
    for (let k = 0; k < n; k++) tick(scene, minutes / n, true);
    sim.activity = saved;
  }

  // ---------- data for the mind screen ----------

  function word(v, list) {
    for (let i = 0; i < list.length; i++) if (v < list[i][0]) return list[i][1];
    return list[list.length - 1][1];
  }

  function panelData(scene) {
    const sim = scene.sim;
    const P = sim.psy;
    const s = sim.state;
    const K = C();
    const L = K.LEVELS;
    const sf = safety(scene);
    const lv = levels(P);
    const m = sim.med;
    const act = sim.activity;
    const col = function (v, good) {
      if (good) return v >= 60 ? '#9fe0a0' : (v >= 35 ? '#ffd060' : '#ff7a70');
      return v < 25 ? '#9fe0a0' : (v < 50 ? '#ffd060' : (v < 75 ? '#ffb27a' : '#ff7a70'));
    };
    const row = function (name, v, label, good) { return { name: name, v: v, label: label, color: col(v, good), good: !!good }; };

    const rows = [
      row('MOOD', s.mood, word(s.mood, [[20, 'Miserable'], [40, 'Unhappy'], [60, 'Okay'], [80, 'Content'], [101, 'Happy']]), true),
      row('STRESS', s.stress, word(s.stress, [[25, 'Relaxed'], [50, 'Tense'], [75, 'Stressed'], [101, 'Overwhelmed']])),
      row('FEAR', P.fear, L.fear.names[lv.fear]),
      row('ANXIETY', P.anxiety, L.anxiety.names[lv.anx]),
      row('LONELY', P.loneliness, word(P.loneliness, [[25, 'Fine'], [50, 'Lonely'], [75, 'Isolated'], [101, 'Desolate']])),
      row('PANIC', P.panic, L.panic.names[lv.panic]),
      row('MENTAL FAT', P.mf, L.mf.names[lv.mf]),
      row('SADNESS', P.sadness, word(P.sadness, [[25, 'None'], [50, 'Low'], [75, 'Sad'], [101, 'Deeply sad']]))
    ];

    const env = sim.environment;
    const why = [];
    if (sf.dark > 0.5 && !sf.camp) why.push('Darkness unsettles you.');
    if (sf.storm) why.push('The storm rattles you.');
    if (sf.pred > 0.05) why.push('A wolf is nearby (' + sf.predDist.toFixed(1) + ' tiles).');
    if (m && m.pain > 40) why.push('Pain gnaws at you.');
    if (s.hunger > 70) why.push('Hunger weighs on you.');
    if (s.thirst > 70) why.push('Thirst weighs on you.');
    if (P.awakeH > 18) why.push('You have been awake ' + Math.round(P.awakeH) + ' h.');
    if (P.loneliness > 40) why.push('You are alone out here.');
    if (s.stress > 60) why.push('Stress is high.');
    if (!why.length) why.push('Nothing troubles you right now.');

    const lines = [];
    lines.push({ t: 'Place: ' + sf.label.toUpperCase() + (sf.camp ? ' (camp)' : '') + '   ' + (TLT.Biomes.get(env.biome).name), c: sf.v >= 0.5 ? '#9fe0a0' : (sf.v >= 0.3 ? '#ffd060' : '#ff7a70'), b: true });
    why.slice(0, 4).forEach(function (t) { lines.push({ t: '- ' + t, c: '#cfe0ff' }); });
    const qa = restQuality(P, s, sf, false);
    const qs = restQuality(P, s, sf, true);
    lines.push({ t: 'Rest ' + Math.round(qa * 100) + '%  Sleep ' + Math.round(qs * 100) + '% recovery here', c: qa >= 1 ? '#9fe0a0' : '#ffd060' });
    lines.push({ t: P.effLoss > 0.02 ? 'Actions and walking ' + Math.round(P.effLoss * 100) + '% slower (strongest of panic, fear, mental fatigue).' : 'Your mind is not slowing you down.',
      c: P.effLoss > 0.02 ? '#ffb27a' : '#8a93ad' });
    lines.push({ t: 'Calm places, rest, sleep, food and water help. Camp is near the workbench.', c: '#8a93ad' });

    return { title: 'MIND & MORALE', rows: rows, lines: lines, log: P.log.slice(-3), act: act };
  }

  return {
    level: level, levels: levels, safety: safety, restQuality: restQuality, refreshEff: refreshEff, event: event,
    social: social, scan: scan, scanInjuries: scanInjuries, tick: tick, onJob: onJob, devRecover: devRecover,
    panelData: panelData, mults: mults
  };
})();
