window.TLT = window.TLT || {};

// Needs math. Works on a plain state object and never touches the UI,
// the clock or the character profile.
TLT.Needs = (function () {
  const C = TLT.SimConfig;
  const KEYS = ['hunger', 'thirst', 'energy', 'fatigue', 'health', 'mood', 'stress'];
  const BAD = { hunger: true, thirst: true, fatigue: true, stress: true };

  function clamp(v) { return Math.max(0, Math.min(100, v)); }
  function clampR(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pos(v) { return v > 0 ? v : 0; }
  // 0..1 progress between `start` and 100
  function over(v, start) { return v > start ? (v - start) / (100 - start) : 0; }

  // Reads the permanent profile (read-only) and returns simulation modifiers
  function derive(profile) {
    const attrs = (profile.attributes && profile.attributes.values) || {};
    const pm = (profile.personality && profile.personality.modifiers) || {};
    const flags = (profile.background && profile.background.derived && profile.background.derived.flags) || {};
    const E = C.ENDURANCE;
    const endurance = typeof attrs.endurance === 'number' ? attrs.endurance : E.ref;
    const sg = pm.stressGain || 0;
    return {
      endurance: endurance,
      enduranceFactor: clampR(1 - (endurance - E.ref) / E.scale, E.min, E.max),
      stressGain: Math.max(0.3, 1 + sg),
      stressRecovery: clampR(1 - sg, 0.6, 1.4),
      sleepQuality: clampR(1 + (pm.sleepQuality || 0), 0.5, 1.5),
      waitFactor: clampR(1 - (pm.waitTolerance || 0), 0.5, 1),
      startNutrition: flags.startNutrition || 0,
      moodBaseline: flags.emotionalBaseline || 0
    };
  }

  function initialState(m) {
    const S = C.START;
    return {
      hunger: clamp(S.hunger - m.startNutrition),
      thirst: clamp(S.thirst),
      energy: clamp(S.energy),
      fatigue: clamp(S.fatigue),
      health: clamp(S.health),
      mood: clamp(C.MOOD.base + m.moodBaseline * C.MOOD.baselineScale),
      stress: clamp(S.stress)
    };
  }

  function moodTarget(s, A, m) {
    const M = C.MOOD;
    let t = M.base + m.moodBaseline * M.baselineScale;
    t -= pos(s.hunger - M.hungerStart) * M.hungerW;
    t -= pos(s.thirst - M.thirstStart) * M.thirstW;
    t -= pos(s.fatigue - M.fatigueStart) * M.fatigueW;
    t -= pos(M.energyBelow - s.energy) * M.energyW;
    t -= pos(s.stress - M.stressStart) * M.stressW;
    t -= pos(M.healthBelow - s.health) * M.healthW;
    if (A.restful) t += M.restBonus;
    return clamp(t);
  }

  // Advance the state by `h` game hours while doing `actName`.
  // env (optional): { cold, heat, coldExp, heatExp } from TLT.Environment.
  function step(s, actName, m, h, env) {
    const A = C.ACTIVITY[actName] || C.ACTIVITY.idle;
    const R = C.RATES;
    const X = TLT.EnvConfig ? TLT.EnvConfig.EXPOSURE : null;
    const cold = (env && X) ? env.cold : 0;
    const heat = (env && X) ? env.heat : 0;

    s.hunger = clamp(s.hunger + R.hunger * A.hunger * h);

    // Heat makes you thirstier
    const thirstMul = 1 + (heat > 0 ? X.heatThirst * heat : 0);
    s.thirst = clamp(s.thirst + R.thirst * A.thirst * thirstMul * h);

    // Fatigue
    let fd = A.fatigue;
    if (fd > 0) {
      if (A.physical) fd *= m.enduranceFactor;
    } else if (A.asleep) {
      fd *= m.sleepQuality;
    }
    if (cold > 0) fd += X.coldFatigue * cold;     // cold tires you and weakens rest
    s.fatigue = clamp(s.fatigue + fd * h);

    // Energy
    let ed = A.energy;
    if (ed < 0) {
      if (A.physical) ed *= m.enduranceFactor;
      if (s.hunger >= 70) ed *= 1.25;
    } else if (A.asleep) {
      ed *= m.sleepQuality;
    }
    s.energy = clamp(s.energy + ed * h);

    // Stress
    const T = C.STRESS;
    let gain = A.stress > 0 ? A.stress : 0;
    gain += T.hungerGain * over(s.hunger, T.hungerStart);
    gain += T.thirstGain * over(s.thirst, T.thirstStart);
    gain += T.fatigueGain * over(s.fatigue, T.fatigueStart);
    if (s.health < T.healthBelow) gain += T.healthGain * (T.healthBelow - s.health) / T.healthBelow;
    if (cold > 0) gain += X.coldStress * cold;
    if (heat > 0) gain += X.heatStress * heat;

    let sd = 0;
    if (gain > 0) {
      let g = gain * m.stressGain;
      if (A.waiting) g *= m.waitFactor;
      sd += g;
    }
    if (A.stress < 0) {
      sd += A.stress * m.stressRecovery;
    } else if (gain === 0 && A.stress === 0 && A.waiting) {
      sd -= T.idleRelax * m.stressRecovery;
    }
    s.stress = clamp(s.stress + sd * h);

    // Health
    const H = C.HEALTH;
    let dmg = H.hungerDamage * over(s.hunger, H.hungerStart) +
              H.thirstDamage * over(s.thirst, H.thirstStart) +
              H.fatigueDamage * over(s.fatigue, H.fatigueStart);
    if (env && X) {
      dmg += X.coldHealth * over(env.coldExp, X.expStart) + X.heatHealth * over(env.heatExp, X.expStart);
    }
    let hd = -dmg;
    if (dmg === 0 && s.hunger <= H.regenMaxHunger && s.thirst <= H.regenMaxThirst && s.fatigue <= H.regenMaxFatigue) {
      hd = A.asleep ? H.regenSleeping : (A.restful ? H.regenResting : H.regen);
    }
    s.health = clamp(s.health + hd * h);

    // Mood drifts gradually toward its target
    const k = 1 - Math.exp(-C.MOOD.approach * h);
    s.mood = clamp(s.mood + (moodTarget(s, A, m) - s.mood) * k);
  }

  // 1 = full speed. Tired or drained characters work more slowly.
  function efficiency(s) {
    const E = C.EFFICIENCY;
    let e = 1;
    if (s.fatigue > E.fatigueStart) e -= (s.fatigue - E.fatigueStart) / 100;
    if (s.energy < E.energyBelow) e -= (E.energyBelow - s.energy) / 100;
    return Math.max(E.min, Math.min(1, e));
  }

  // 'ok' | 'warn' | 'critical'
  function level(key, v) {
    const L = C.LEVELS;
    if (BAD[key]) return v >= L.badCritical ? 'critical' : (v >= L.badWarn ? 'warn' : 'ok');
    return v <= L.goodCritical ? 'critical' : (v <= L.goodWarn ? 'warn' : 'ok');
  }

  return {
    KEYS: KEYS,
    clamp: clamp,
    derive: derive,
    initialState: initialState,
    step: step,
    efficiency: efficiency,
    level: level
  };
})();