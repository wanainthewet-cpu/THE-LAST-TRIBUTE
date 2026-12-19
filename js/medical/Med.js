window.TLT = window.TLT || {};

// All active injuries plus blood loss. Saved inside the simulation record (key "medical").
TLT.MedState = class MedState {
  constructor(rec) {
    const K = TLT.MedConfig;
    const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
    const cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    this.inj = [];
    this.nextId = 1;
    this.bloodLoss = 0;
    this.log = [];
    this.isNew = !(rec && typeof rec === 'object');

    if (!this.isNew) {
      this.nextId = Math.max(1, Math.floor(num(rec.nextId, 1)));
      this.bloodLoss = cl(num(rec.bloodLoss, 0), 0, 100);
      const used = {};
      (Array.isArray(rec.inj) ? rec.inj : []).slice(0, K.MAX_INJ).forEach((r) => {
        if (!r || typeof r !== 'object' || !K.INJ[r.type] || !K.PARTS[r.part]) return;
        const prog = cl(num(r.prog, 0), 0, 1);
        if (prog >= 1) return;
        const id = (typeof r.id === 'string' && r.id && !used[r.id]) ? r.id : 'inj_' + (this.nextId++);
        used[id] = true;
        const mm = /^inj_(\d+)$/.exec(id);
        if (mm) this.nextId = Math.max(this.nextId, parseInt(mm[1], 10) + 1);
        this.inj.push({
          id: id, type: r.type, part: r.part, sev: cl(Math.floor(num(r.sev, 1)), 1, 3), prog: prog,
          b0: Math.max(0, num(r.b0, 0)), bleed: Math.max(0, num(r.bleed, 0)), inf: cl(num(r.inf, 0), 0, 100),
          cleaned: r.cleaned === true, dressed: r.dressed === true, dressH: Math.max(0, num(r.dressH, 0)),
          supported: r.supported === true, pouH: Math.max(0, num(r.pouH, 0)), age: Math.max(0, num(r.age, 0))
        });
      });
      if (Array.isArray(rec.log)) this.log = rec.log.filter(function (s) { return typeof s === 'string'; }).slice(-12);
    }
    this.recompute();
  }

  // Derived values (never saved)
  recompute() {
    const K = TLT.MedConfig;
    let pain = 0, leg = 0, arm = 0, core = 0, hs = 0, he = 0, bleed = 0, inf = 0;
    this.inj.forEach((i) => {
      const d = K.INJ[i.type];
      const P = K.PARTS[i.part];
      const imp = K.SEV.pain[i.sev] * (1 - 0.6 * i.prog) * (i.supported ? K.SUPPORT_MULT : 1);
      pain += d.pain * K.SEV.pain[i.sev] * (1 - 0.7 * i.prog) * (i.dressed ? 0.8 : 1) * (i.supported ? 0.7 : 1) *
        (i.pouH > 0 ? 0.75 : 1) * (1 + 0.25 * i.inf / 100);
      if (P.kind === 'leg') leg += d.move * imp;
      else if (P.kind === 'arm') arm += d.work * imp;
      else if (P.kind === 'torso') core += d.core * imp;
      else if (P.kind === 'head') { hs += P.stress * imp; he += P.energy * imp; core += d.core * imp * 0.5; }
      bleed += i.bleed * P.bleed;
      if (i.inf > inf) inf = i.inf;
    });
    this.pain = Math.min(100, pain);
    this.legFactor = Math.max(K.MIN_LEG, 1 - Math.min(0.65, leg));
    this.armFactor = Math.max(K.MIN_ARM, 1 - Math.min(0.6, arm));
    this.headStress = hs;
    this.headEnergy = he;
    this.bleedTotal = bleed;
    this.infMax = inf;
    const painEff = this.pain > 40 ? 0.35 * (this.pain - 40) / 60 : 0;
    const bloodEff = this.bloodLoss > 50 ? 0.25 * (this.bloodLoss - 50) / 50 : 0;
    this.effFactor = (1 - Math.min(0.35, painEff)) * (1 - Math.min(0.25, core)) * (1 - bloodEff);
  }

  snapshot() {
    return {
      count: this.inj.length, pain: this.pain, painLabel: TLT.Med.painLabel(this.pain),
      bleeding: this.bleedTotal > 0.4, bloodLoss: this.bloodLoss, infection: this.infMax
    };
  }

  toRecord() {
    const r = function (v) { return Math.round(v * 1000) / 1000; };
    return {
      v: TLT.MedConfig.VERSION, nextId: this.nextId, bloodLoss: r(this.bloodLoss), log: this.log.slice(-12),
      inj: this.inj.map(function (i) {
        return { id: i.id, type: i.type, part: i.part, sev: i.sev, prog: r(i.prog), b0: r(i.b0), bleed: r(i.bleed),
          inf: r(i.inf), cleaned: i.cleaned, dressed: i.dressed, dressH: r(i.dressH), supported: i.supported,
          pouH: r(i.pouH), age: Math.round(i.age) };
      })
    };
  }
};

// The simulation with injuries. Replaces TLT.Simulation, so GameScene creates this automatically.
(function () {
  const Base = TLT.Simulation;

  class MedSimulation extends Base {
    constructor(profile, record) {
      super(profile, record);
      this.med = new TLT.MedState(record && record.medical);
    }

    efficiency() {
      const e = super.efficiency();
      const f = this.med ? this.med.effFactor : 1;
      return Math.max(0.3, Math.min(1, e * f));
    }

    snapshot() {
      const s = super.snapshot();
      s.med = this.med.snapshot();
      return s;
    }

    toRecord() {
      const r = super.toRecord();
      r.medical = this.med.toRecord();
      return r;
    }
  }

  TLT.ClothSimulationBase = Base;
  TLT.Simulation = MedSimulation;
})();

TLT.Med = (function () {
  const C = function () { return TLT.MedConfig; };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  const itemName = function (id) { const d = TLT.Items.get(id); return d ? d.name : id; };
  const sevName = function (n) { return C().SEV.names[n] || ''; };
  const partName = function (p) { return C().PARTS[p].name; };

  function painLabel(p) {
    const L = C().PAIN;
    let i = 0;
    while (i < L.labels.length && p >= L.labels[i]) i++;
    return L.names[i];
  }
  function infLabel(v) { return v < 1 ? 'none' : (v < 20 ? 'early' : (v < 60 ? 'infected' : 'severe')); }
  function bleedLabel(v) { return v < 0.4 ? 'none' : (v < 3 ? 'light' : (v < 8 ? 'moderate' : 'heavy')); }

  function wornProt(scene, slot) {
    const e = TLT.Cloth.worn(scene).find(function (x) { return x.slot.id === slot; });
    return e ? Math.min(0.85, e.cl.phys * e.cf) : 0;
  }

  // ---------- creating injuries ----------

  function add(scene, type, part, sev) {
    const sim = scene.sim;
    if (!sim || !sim.med) return null;
    const K = C();
    const m = sim.med;
    sev = clamp(Math.floor(sev) || 1, 1, 3);
    let d = K.INJ[type];
    if (!d || !K.PARTS[part]) return null;
    if (d.parts.indexOf(part) < 0) { type = 'bruise'; d = K.INJ.bruise; }

    const ex = m.inj.find(function (i) { return i.type === type && i.part === part; });
    if (ex) {
      if (sev > ex.sev) ex.sev = sev;
      ex.prog = Math.max(0, ex.prog - 0.25);
      if (d.bleed > 0) {
        ex.b0 = d.bleed * K.SEV.bleed[ex.sev];
        ex.bleed = Math.max(ex.bleed, ex.b0 * 0.8);
        ex.dressed = false;
        ex.dressH = 0;
      }
      m.recompute();
      return ex;
    }
    if (m.inj.length >= K.MAX_INJ) return null;

    const b0 = d.bleed * K.SEV.bleed[sev];
    const inj = { id: 'inj_' + (m.nextId++), type: type, part: part, sev: sev, prog: 0, b0: b0, bleed: b0, inf: 0,
      cleaned: false, dressed: false, dressH: 0, supported: false, pouH: 0, age: 0 };
    m.inj.push(inj);
    m.recompute();
    return inj;
  }

  function newText(inj, dev) {
    const d = C().INJ[inj.type];
    return 'You have a ' + sevName(inj.sev).toLowerCase() + ' ' + d.name.toLowerCase() + ' on your ' +
      partName(inj.part).toLowerCase() + '.' + (inj.bleed > 0.4 ? ' It is bleeding.' : '') +
      (dev ? '' : ' Tap the HEALTH box to treat it.');
  }

  // A blow that reached the body (used by the clothing hit hook)
  function fromHit(scene, dmg, slotArea) {
    if (dmg < C().HIT.minDmg) return null;
    const sev = dmg < 7 ? 1 : (dmg < 12 ? 2 : 3);
    const map = { head: ['head'], torso: ['torso'], legs: ['l_leg', 'r_leg'], feet: ['l_leg', 'r_leg'], hands: ['l_arm', 'r_arm'] };
    const part = pick(map[slotArea] || ['torso']);
    const kind = C().PARTS[part].kind;
    const r = Math.random();
    let type;
    if (kind === 'head' || kind === 'torso') type = r < 0.55 ? 'bruise' : ((sev >= 2 && r < 0.8) ? 'deep_cut' : 'cut');
    else type = r < 0.35 ? 'cut' : (r < 0.6 ? 'bruise' : (r < 0.8 ? 'sprain' : (sev >= 3 ? 'fracture' : (sev >= 2 ? 'deep_cut' : 'cut'))));
    const inj = add(scene, type, part, sev);
    return inj ? newText(inj) : null;
  }

  // A wounded animal lashes out when hit at close range
  function lash(scene, obj, L) {
    const part = pick(['l_arm', 'r_arm', 'l_leg', 'r_leg']);
    const slot = C().PARTS[part].kind === 'arm' ? 'hands' : 'legs';
    if (Math.random() < wornProt(scene, slot) * 0.8) return L.text + ' Your clothing takes the blow.';
    const r = Math.random();
    const sev = L.type === 'bite' ? (r < 0.6 ? 1 : (r < 0.95 ? 2 : 3)) : (r < 0.8 ? 1 : 2);
    const inj = add(scene, L.type, part, sev);
    return inj ? L.text + ' ' + newText(inj) : null;
  }

  // Work can hurt: a slip of the knife, a dropped stone
  function onJob(scene, actionId) {
    const sim = scene.sim;
    if (!sim || !sim.med || !scene.inventory) return;
    const evs = C().EVENTS;
    for (let k = 0; k < evs.length; k++) {
      const ev = evs[k];
      if (!ev.rx.test(actionId)) continue;
      let p = ev.p;
      if (ev.skill && scene.queue.ctx.skill) p *= 1 - 0.5 * scene.queue.ctx.skill(ev.skill) / 100;
      if (ev.gloves) p *= 1 - 0.7 * wornProt(scene, 'hands');
      if (Math.random() < p) {
        const inj = add(scene, ev.type, pick(['l_arm', 'r_arm']), Math.random() < 0.2 ? 2 : 1);
        if (inj) {
          scene.toast(newText(inj), 4500);
          scene.emitMed();
        }
      }
      return;
    }
  }

  // ---------- treatments ----------

  function kitInst(inv) {
    let best = null;
    inv.items.forEach(function (it) {
      if (it.defId !== 'first_aid_kit' || best) return;
      if (!TLT.Dur.broken(it, TLT.Items.get('first_aid_kit'))) best = it;
    });
    return best;
  }

  function treatMinutes(tid, ctx) {
    const t = C().TREAT[tid];
    const s = ctx.skill ? ctx.skill(t.skill) : 0;
    return Math.max(5, Math.round(t.minutes * Math.max(0.7, 1 - 0.3 * s / 100)));
  }

  // Why this treatment cannot be done now (null = it can)
  function treatCheck(scene, id, tid) {
    const sim = scene.sim;
    if (!sim || !sim.med) return 'Not ready yet.';
    const K = C();
    const i = sim.med.inj.find(function (x) { return x.id === id; });
    if (!i) return 'That injury has healed.';
    const d = K.INJ[i.type];
    const t = K.TREAT[tid];
    if (!t) return 'Unknown treatment.';
    if (d.treat.indexOf(tid) < 0) return t.name + ' cannot help a ' + d.name.toLowerCase() + '.';
    const inv = scene.inventory;
    if (!inv) return 'Your pack is not ready yet.';

    if (tid === 'clean' && i.cleaned && i.inf < 1) return 'The wound is already clean.';
    if (tid === 'bandage') {
      if (d.open && i.dressed) return 'Already dressed (' + Math.ceil(i.dressH) + ' h left).';
      if (!d.open && i.supported) return 'Already supported.';
    }
    if (tid === 'kit') {
      if (d.open && i.dressed && i.cleaned) return 'Already cleaned and dressed.';
      if (!d.open && i.supported) return 'Already supported.';
    }
    if (tid === 'splint' && i.supported) return 'Already splinted.';
    if (tid === 'poultice' && i.pouH > 0) return 'A poultice is still working (' + Math.ceil(i.pouH) + ' h).';

    if (tid === 'kit') {
      if (!kitInst(inv)) return inv.findByDef('first_aid_kit') ? 'Your First Aid Kit is used up.' : 'You need a Basic First Aid Kit.';
    } else if (inv.count(t.item) < 1) {
      return 'You have no ' + itemName(t.item) + '.';
    }
    return null;
  }

  function logLine(scene, text) {
    const m = scene.sim.med;
    m.log.push(scene.sim.clock.label() + ' ' + text);
    if (m.log.length > 12) m.log.shift();
  }

  // Materials are used only here, when the job finishes
  function treatRun(ctx, data, tid) {
    const scene = ctx.scene;
    const id = data && data.id;
    const why = treatCheck(scene, id, tid);
    if (why) return { message: why, popup: 'Cannot treat' };

    const K = C();
    const m = scene.sim.med;
    const inv = ctx.inventory;
    const i = m.inj.find(function (x) { return x.id === id; });
    const d = K.INJ[i.type];
    const t = K.TREAT[tid];
    const sk = ctx.skill ? ctx.skill(t.skill) : 0;
    const pot = 0.8 + 0.5 * sk / 100;
    const notes = [];

    const doClean = function () {
      i.cleaned = true;
      const r = Math.min(i.inf, 30 * pot);
      i.inf -= r;
      notes.push(r > 0.5 ? 'cleaned, infection down ' + Math.round(r) : 'cleaned');
    };
    const doDress = function () {
      if (d.open) {
        i.dressed = true;
        i.dressH = d.dressH * (0.8 + 0.4 * sk / 100);
        if (i.bleed > 0) {
          let f = 0.4;
          if (i.type === 'cut') f = 0;
          else if (i.type === 'deep_cut') f = Math.max(0.1, 0.35 - 0.2 * sk / 100) * (i.cleaned ? 0.7 : 1);
          i.bleed *= f;
          notes.push(i.bleed < 0.4 ? 'bleeding stopped' : 'bleeding slowed');
        } else {
          notes.push('dressed');
        }
      } else {
        i.supported = true;
        notes.push('supported');
      }
    };

    if (tid === 'clean') doClean();
    else if (tid === 'bandage') doDress();
    else if (tid === 'splint') { i.supported = true; notes.push('limb held still'); }
    else if (tid === 'poultice') {
      i.pouH = 8 + 6 * sk / 100;
      const r = Math.min(i.inf, 12 * pot);
      i.inf -= r;
      if (i.bleed > 0) i.bleed *= 0.6;
      notes.push('pain eased and healing boosted' + (r > 0.5 ? ', infection down ' + Math.round(r) : ''));
    } else if (tid === 'kit') {
      if (d.open) { if (!i.cleaned || i.inf > 0) doClean(); if (!i.dressed) doDress(); } else doDress();
    }
    if (i.inf < 1) i.inf = 0;

    let used;
    if (tid === 'kit') {
      const k = kitInst(inv);
      const w = TLT.Dur.wear(inv, k, 1);
      used = 'First Aid Kit charges ' + w.left + '/' + w.max + (w.broken ? ' (used up)' : '');
    } else {
      const it = inv.findByDef(t.item);
      inv.remove(it.iid, 1);
      used = 'Used 1 ' + itemName(t.item);
    }
    m.recompute();
    logLine(scene, t.name + ' on ' + partName(i.part).toLowerCase() + ' ' + d.name.toLowerCase());
    ctx.inventoryChanged();
    return { message: d.name + ' (' + partName(i.part) + '): ' + notes.join(', ') + '. ' + used + '.', popup: 'Treated' };
  }

  // ---------- the controlled medical update (every few game minutes) ----------

  function rollEvents(scene, msgs, dtMin) {
    const sim = scene.sim;
    const env = sim.environment;
    const K = C();

    if (sim.activity === 'walking') {
      const W = K.WALK;
      let p = W.p * dtMin / 5;
      p *= 1 + (1 - env.light.daylight) * W.dark;
      if ((env.wet[env.biome] || 0) > 0.5) p *= W.wet;
      if (env.biome === 'rocky') p *= W.rocky;
      if (sim.state.fatigue > 80) p *= W.tired;
      p *= 1 - W.feet * wornProt(scene, 'feet');
      if (Math.random() < p) {
        const part = pick(['l_leg', 'r_leg']);
        const inj = add(scene, 'sprain', part, Math.random() < 0.15 ? 2 : 1);
        if (inj) msgs.push('You twist your ' + partName(part).toLowerCase() + ' on the rough ground. ' + newText(inj));
      }
    }
    if (env.period.weather === 'storm' && env.biome !== 'forest' && Math.random() < K.STORM.p * dtMin / 5) {
      const part = pick(['head', 'torso', 'l_arm', 'r_arm']);
      const inj = add(scene, 'bruise', part, 1);
      if (inj) msgs.push('Wind-blown debris strikes you. ' + newText(inj));
    }
  }

  function tick(scene, dtMin, quiet) {
    const sim = scene.sim;
    if (!sim || !sim.med) return;
    const K = C();
    const m = sim.med;
    const s = sim.state;
    const env = sim.environment;
    const h = dtMin / 60;
    const act = sim.activity;
    const A = TLT.SimConfig.ACTIVITY[act] || {};
    const msgs = [];
    const R = K.REC;

    if (!quiet) rollEvents(scene, msgs, dtMin);

    const nutr = (s.hunger >= 75 || s.thirst >= 75) ? R.starved : ((s.hunger < 45 && s.thirst < 45) ? R.fed : 1);
    const hp = s.health < 30 ? R.weak : (s.health > 70 ? R.strong : 1);
    const cold = (sim.body && sim.body.exposure.cold > 0.3) ? R.cold : 1;
    const restM = act === 'sleeping' ? R.sleep : (act === 'resting' ? R.rest : 1);
    const dirty = (env.wet[env.biome] || 0) > 0.5 || env.cur.rain > 0.3;

    let bleedLoss = 0;
    m.inj.forEach(function (i) {
      const d = K.INJ[i.type];
      const P = K.PARTS[i.part];
      i.age += dtMin;

      // dressing and poultice run out
      if (i.dressH > 0) {
        i.dressH -= h;
        if (i.dressH <= 0) {
          i.dressH = 0;
          i.dressed = false;
          if (d.open && i.sev >= 2 && i.prog < 0.5 && i.b0 > 0) i.bleed = Math.max(i.bleed, i.b0 * 0.4 * (1 - i.prog));
          msgs.push('The dressing on your ' + partName(i.part).toLowerCase() + ' is worn out. Check the wound.');
        }
      }
      if (i.pouH > 0) i.pouH = Math.max(0, i.pouH - h);

      // clotting and blood loss
      if (i.bleed > 0) {
        i.bleed *= Math.pow(1 - d.clot, h);
        if (i.dressed) i.bleed *= Math.pow(0.5, h);
        if (i.bleed < 0.4) i.bleed = 0;
        bleedLoss += i.bleed * P.bleed * h;
      }

      // infection
      const openWound = d.open && i.prog < K.INF.openUntil;
      if (i.inf <= 0 && d.infect > 0) {
        let risk = d.infect * K.SEV.inf[i.sev] * P.infect * (openWound ? 1 : K.INF.closeRisk);
        if (i.cleaned) risk *= 0.2;
        if (i.dressed) risk *= 0.5;
        if (i.pouH > 0) risk *= 0.7;
        if (dirty) risk *= 1.3;
        if (s.health < 40) risk *= 1.3;
        if (Math.random() < 1 - Math.exp(-risk * h)) i.inf = K.INF.start;
      }
      if (i.inf > 0) {
        let grow = K.INF.grow;
        if (i.cleaned) grow *= K.INF.cleanGrow;
        if (i.dressed) grow *= K.INF.dressGrow;
        if (i.pouH > 0) grow *= K.INF.pouGrow;
        const cure = K.INF.cure + (i.cleaned && i.dressed ? 3 : 0) + (i.pouH > 0 ? 2.5 : 0) + (A.restful ? 1.5 : 0) +
          (s.health > 70 ? 1.5 : 0) - ((s.hunger > 75 || s.thirst > 75) ? 2 : 0);
        i.inf = clamp(i.inf + (grow - cure) * h, 0, 100);
        if (i.inf < 1) i.inf = 0;
      }

      // recovery
      let tm = 1;
      if (i.type === 'fracture') tm = i.supported ? 1 : R.fractureBare;
      else if (i.type === 'sprain') tm = i.supported ? R.sprainSup : R.sprainBare;
      else if (d.open) tm = i.dressed ? R.dressed : (i.cleaned ? 1 : R.openBare);
      let mult = tm * (i.pouH > 0 ? R.poultice : 1) * restM * nutr * hp * cold;
      if (P.kind === 'leg' && act === 'walking') mult *= R.walkStrain;
      if (P.kind === 'arm' && act === 'working') mult *= R.walkStrain;
      if (i.bleed > 0) mult *= R.bleeding;
      if (i.inf > 10) mult *= R.infected;
      i.prog = Math.min(1, i.prog + mult * h / (d.recoverH * K.SEV.time[i.sev]));
      if (i.prog >= 1) {
        if (i.inf > 5) i.prog = 0.98;
        else i.healed = true;
      }
    });

    m.inj = m.inj.filter(function (i) {
      if (!i.healed) return true;
      const t = 'Your ' + K.INJ[i.type].name.toLowerCase() + ' on the ' + partName(i.part).toLowerCase() + ' has healed.';
      msgs.unshift(t);
      logLine(scene, 'Healed: ' + K.INJ[i.type].name + ' (' + partName(i.part) + ')');
      return false;
    });

    const B = K.BLOOD;
    if (bleedLoss > 0) m.bloodLoss = Math.min(100, m.bloodLoss + bleedLoss);
    else if (m.bloodLoss > 0) m.bloodLoss = Math.max(0, m.bloodLoss - B.recover * nutr * (restM > 1 ? 1.4 : 1) * h);
    m.recompute();

    // effects on the existing needs (health stays the one health value)
    let dmg = 0;
    if (m.bloodLoss > B.hurtAt) dmg += B.hurtBase + (m.bloodLoss - B.hurtAt) / (100 - B.hurtAt) * B.hurtSpan;
    if (m.infMax > K.INF.hurtAt) dmg += (m.infMax - K.INF.hurtAt) / (100 - K.INF.hurtAt) * K.INF.hurt;
    if (m.infMax >= 90) dmg += K.INF.crit;
    const weak = m.bloodLoss > B.weakAt ? (m.bloodLoss - B.weakAt) / (100 - B.weakAt) : 0;
    const cl = TLT.Needs.clamp;
    s.health = cl(s.health - dmg * h);
    s.stress = cl(s.stress + ((m.pain > 20 ? (m.pain - 20) / 80 * K.PAIN.stress : 0) + m.headStress) * h);
    s.fatigue = cl(s.fatigue + (m.infMax / 100 * K.INF.fatigue + weak * B.fatigue) * h);
    s.energy = cl(s.energy - (m.headEnergy + weak * B.energy) * h);

    if (scene.player) scene.player.moveMul = m.legFactor;

    // warnings, one at a time
    const F = scene._medFlags || (scene._medFlags = {});
    const warn = [];
    if (m.bleedTotal > 0.4) { if (!F.bleed) { F.bleed = true; warn.push('You are bleeding! Dress the wound (tap HEALTH).'); } } else F.bleed = false;
    if (m.bloodLoss >= 40) { if (!F.blood) { F.blood = true; warn.push('Heavy blood loss. You feel weak.'); } } else if (m.bloodLoss < 30) F.blood = false;
    if (m.infMax >= 15) { if (!F.inf) { F.inf = true; warn.push('A wound looks infected. Clean and dress it.'); } } else if (m.infMax < 5) F.inf = false;
    if (m.infMax >= 60) { if (!F.sev) { F.sev = true; warn.push('Severe infection! Treat it now.'); } } else if (m.infMax < 45) F.sev = false;
    if (m.pain >= 55) { if (!F.pain) { F.pain = true; warn.push('Severe pain slows you down.'); } } else if (m.pain < 40) F.pain = false;
    const all = msgs.concat(warn);
    if (all.length && !quiet) scene.toast(all[0], 4500);

    scene.emitMed();
  }

  // Development: run recovery for a number of game minutes without random events
  function devRecover(scene, minutes) {
    const n = Math.max(1, Math.ceil(minutes / 30));
    for (let k = 0; k < n; k++) tick(scene, minutes / n, true);
  }

  // ---------- data for the injury screen ----------

  function panelData(scene) {
    const sim = scene.sim;
    const m = sim.med;
    const K = C();
    const ctx = scene.queue.ctx;
    const queued = function (id, tid) {
      return scene.queue.jobs.some(function (j) { return !j.obj && j.actionId === 'treat_' + tid && j.data && j.data.id === id; });
    };

    const list = m.inj.map(function (i) {
      const d = K.INJ[i.type];
      const pain = d.pain * K.SEV.pain[i.sev] * (1 - 0.7 * i.prog) * (i.dressed ? 0.8 : 1) * (i.supported ? 0.7 : 1) *
        (i.pouH > 0 ? 0.75 : 1) * (1 + 0.25 * i.inf / 100);
      let tag = 'untreated';
      let tagColor = '#8a93ad';
      if (i.bleed > 0.4) { tag = 'BLEEDING'; tagColor = '#ff7a70'; }
      else if (i.inf >= 1) { tag = 'INFECTED'; tagColor = '#ffb27a'; }
      else if (i.dressed || i.supported) { tag = i.supported ? 'SUPPORTED' : 'DRESSED'; tagColor = '#9fe0a0'; }
      else if (i.cleaned) { tag = 'CLEANED'; tagColor = '#9fe0a0'; }
      const flags = [];
      if (i.cleaned) flags.push('cleaned');
      if (i.dressed) flags.push('dressed ' + Math.ceil(i.dressH) + ' h');
      if (i.supported) flags.push(i.type === 'fracture' ? 'splinted' : 'supported');
      if (i.pouH > 0) flags.push('poultice ' + Math.ceil(i.pouH) + ' h');

      const treat = d.treat.map(function (tid) {
        const t = K.TREAT[tid];
        const why = treatCheck(scene, i.id, tid);
        const q = queued(i.id, tid);
        return { tid: tid, label: t.name, minutes: treatMinutes(tid, ctx), ok: !why && !q, queued: q,
          reason: q ? 'Queued' : why,
          need: tid === 'kit' ? 'Uses 1 kit charge' : 'Uses 1 ' + itemName(t.item) };
      });
      return {
        id: i.id, name: d.name, desc: d.desc, partName: partName(i.part), partShort: K.PARTS[i.part].short,
        sev: i.sev, sevName: sevName(i.sev), pain: Math.round(pain), bleedLabel: bleedLabel(i.bleed), bleed: i.bleed,
        infLabel: infLabel(i.inf), inf: Math.round(i.inf), prog: Math.round(i.prog * 100), tag: tag, tagColor: tagColor,
        flags: flags.length ? flags.join(', ') : 'none', treat: treat
      };
    }).sort(function (a, b) {
      return (b.bleed > 0.4 ? 1 : 0) - (a.bleed > 0.4 ? 1 : 0) || b.sev - a.sev;
    });

    let warn = '';
    if (m.bleedTotal > 0.4) warn = 'You are bleeding! Dress the wound.';
    else if (m.bloodLoss >= 40) warn = 'Heavy blood loss. Rest, eat and drink.';
    else if (m.infMax >= 20) warn = 'Infection spreading: clean and dress the wound.';
    else if (m.pain >= 55) warn = 'Severe pain slows you down.';
    const sumColor = m.bleedTotal > 0.4 || m.bloodLoss >= 40 ? '#ff7a70' : (m.infMax >= 20 || m.pain >= 30 ? '#ffd060' : '#9fe0a0');

    return {
      title: 'INJURIES & HEALTH', health: Math.round(sim.state.health), pain: m.pain, painLabel: painLabel(m.pain),
      bloodLoss: Math.round(m.bloodLoss), bleedLabel: bleedLabel(m.bleedTotal), infLabel: infLabel(m.infMax),
      count: m.inj.length, warn: warn, sumColor: sumColor, list: list
    };
  }

  // ---------- actions and wrappers ----------

  Object.keys(C().TREAT).forEach(function (tid) {
    const t = C().TREAT[tid];
    TLT.SelfActions['treat_' + tid] = {
      label: t.name, queueLabel: t.name, verb: 'Treating', durationMin: t.minutes,
      durationFor: function (obj, ctx) { return treatMinutes(tid, ctx); },
      activity: 'idle', still: true, repeatable: true,
      unavailableReason: 'You cannot treat that right now.',
      available: function (ctx, data) { return !treatCheck(ctx.scene, data && data.id, tid); },
      run: function (ctx, data) { return treatRun(ctx, data, tid); }
    };
  });

  // leg injuries slow walking only
  const ou = TLT.Player.prototype.update;
  TLT.Player.prototype.update = function (delta) {
    const f = (this.moveMul === undefined) ? 1 : this.moveMul;
    return ou.call(this, delta * f);
  };

  // arm injuries slow work done on objects and crafting-type jobs, not rest or treatment
  const oq = TLT.ActionQueue.prototype.update;
  TLT.ActionQueue.prototype.update = function (delta, eff) {
    const sim = this.scene.sim;
    const f = sim && sim.med ? sim.med.armFactor : 1;
    let d = delta;
    if (f < 1 && this.phase === 'act') {
      const job = this.jobs[0];
      if (job && (job.obj || /^(craft_|repair_cloth|search_tracks)/.test(job.actionId))) d = delta * f;
    }
    return oq.call(this, d, eff);
  };

  // a wounded wolf or deer may lash out when you hit it
  const oha = TLT.Hunt.attack;
  TLT.Hunt.attack = function (obj, ctx) {
    const hp0 = obj.hp;
    const alive0 = !obj.dying;
    const res = oha.call(this, obj, ctx);
    try {
      const L = C().LASH[obj.sp && obj.sp.id];
      if (L && alive0 && !obj.dying && !obj.removed && typeof hp0 === 'number' && obj.hp < hp0 &&
          obj.distanceTo(ctx.player.gx, ctx.player.gy) <= 1.6 && Math.random() < L.p) {
        const t = lash(ctx.scene, obj, L);
        if (t) res.message += ' ' + t;
      }
    } catch (e) { console.error(e); }
    return res;
  };

  // the clothing hit hook now also injures
  const oth = TLT.Cloth.takeHit;
  TLT.Cloth.takeHit = function (scene, base, area) {
    const H = TLT.ClothConfig.HIT;
    if (!area) {
      const keys = Object.keys(H.areas);
      let x = Math.random();
      let acc = 0;
      area = keys[keys.length - 1];
      for (let i = 0; i < keys.length; i++) { acc += H.areas[keys[i]]; if (x <= acc) { area = keys[i]; break; } }
    }
    const prot = wornProt(scene, area);
    const text = oth.call(this, scene, base, area);
    const extra = fromHit(scene, base * (1 - prot), area);
    return text + (extra ? ' ' + extra : '');
  };

  return {
    add: add, newText: newText, tick: tick, onJob: onJob, treatCheck: treatCheck, panelData: panelData,
    devRecover: devRecover, painLabel: painLabel, infLabel: infLabel, bleedLabel: bleedLabel, fromHit: fromHit
  };
})();