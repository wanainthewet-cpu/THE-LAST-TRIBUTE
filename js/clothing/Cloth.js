window.TLT = window.TLT || {};

TLT.Cloth = (function () {
  const C = function () { return TLT.ClothConfig; };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const SL = function () { return C().SLOTS; };
  const nameOf = function (id) { const d = TLT.Items.get(id); return d ? d.name : id; };

  // ---------- reading the worn clothing ----------

  function condFactor(inst, def) {
    const K = C().DUR;
    const dm = TLT.Dur.max(def);
    if (!dm) return 1;
    const v = TLT.Dur.value(inst, def);
    if (v <= 0) return K.brokenFactor;
    return K.base + K.span * v / dm;
  }

  function wetOf(inst) {
    const w = inst.data && inst.data.wet;
    return (typeof w === 'number' && isFinite(w)) ? clamp(w, 0, 1) : 0;
  }

  function setWet(inst, v) {
    if (!inst.data || typeof inst.data !== 'object') inst.data = {};
    inst.data.wet = Math.round(clamp(v, 0, 1) * 1000) / 1000;
  }

  function worn(scene) {
    const out = [];
    const eq = scene.equipment;
    const inv = scene.inventory;
    if (!eq || !inv) return out;
    SL().forEach(function (s) {
      const iid = eq.slots[s.id];
      const inst = iid ? inv.get(iid) : null;
      if (!inst) return;
      const def = TLT.Items.get(inst.defId);
      if (!def || !def.props.cloth) return;
      out.push({ slot: s, inst: inst, def: def, cl: def.props.cloth, cf: condFactor(inst, def), wet: wetOf(inst) });
    });
    return out;
  }

  // Rain protection of one worn piece: its own, or the best coverage from a raincoat
  function effRain(e, list) {
    const own = e.cl.rain * e.cf;
    let cov = 0;
    list.forEach(function (x) {
      if (x !== e && x.cl.cover && x.cl.cover.slots.indexOf(e.slot.id) > -1) {
        cov = Math.max(cov, x.cl.cover.v * x.cl.rain * x.cf);
      }
    });
    return Math.max(own, cov);
  }

  function summary(scene) {
    const W = C().WET;
    const list = worn(scene);
    let ins = 0, cool = 0, phys = 0, rainProt = 0, wetAvg = 0;
    list.forEach(function (e) {
      const w = e.slot.w;
      ins += w * e.cl.ins * e.cf * (1 - W.insLoss * e.wet);
      cool += w * (e.cl.cool || 0) * e.cf;
      phys += w * e.cl.phys * e.cf;
      rainProt += w * effRain(e, list);
      wetAvg += w * e.wet;
    });
    return { worn: list, ins: ins, cool: cool, phys: phys, rainProt: rainProt, wetAvg: wetAvg };
  }

  // ---------- body update (called by the simulation every few game minutes) ----------

  function tick(scene, dtMin) {
    const sim = scene.sim;
    if (!sim || !scene.inventory || !scene.equipment) return;
    const env = sim.environment;
    const W = C().WET;
    const h = dtMin / 60;
    const rain = env.cur.rain * (1 - (W.canopy[env.biome] || 0));
    const wind = env.cur.wind;

    let sm = summary(scene);
    const dry = (W.dryBase + W.dryTemp * Math.max(0, env.temp) +
      W.drySun * env.light.daylight * (1 - Math.min(1, env.cur.fog * 1.2))) * Math.max(0, 1 - rain * 4);
    sm.worn.forEach(function (e) {
      let w = e.wet;
      if (rain > 0.04) w += W.rainGain * rain * (1 + W.windBoost * wind) * (1 - effRain(e, sm.worn)) * (e.cl.absorb || 1) * h;
      w -= dry * (e.cl.dry || 1) * h;
      setWet(e.inst, w);
    });
    sm = summary(scene);

    const b = sim.body;
    b.step(h, { temp: env.temp, wind: wind, rain: rain, act: sim.activity, ins: sm.ins, cool: sm.cool,
      rainProt: sm.rainProt, wetAvg: sm.wetAvg });
    b.info = { ins: sm.ins, cool: sm.cool, phys: sm.phys, rainProt: sm.rainProt, wetAvg: sm.wetAvg };

    // storms batter clothing a little
    if (env.period.weather === 'storm' && sm.worn.length && Math.random() < C().DUR.stormWear) {
      const e = sm.worn[Math.floor(Math.random() * sm.worn.length)];
      const w = TLT.Dur.wear(scene.inventory, e.inst, 1);
      if (w.broken) scene.toast('Your ' + e.def.name + ' has been torn apart by the storm.');
      scene.afterInvChange();
    }

    // warnings when conditions get worse
    const c = TLT.Body.condition(b.temp);
    const prev = b.lastKind === c.kind ? b.lastLevel : 0;
    if (c.level > prev && c.level >= 2) {
      const msgs = {
        cold: [null, null, 'You are cold. Find warmer or drier clothes.', 'Very cold! Hypothermia is near.', 'HYPOTHERMIA RISK! Warm up now.'],
        heat: [null, null, 'You are hot. Shed layers and drink water.', 'Very hot! Find shade and water.', 'HEAT EXHAUSTION RISK! Cool down now.']
      };
      scene.toast(msgs[c.kind][c.level], 3500);
    }
    b.lastKind = c.kind;
    b.lastLevel = c.level;

    refreshVisual(scene);
  }

  // Work jobs slowly wear the clothes
  function workWear(scene, actionId) {
    if (!scene.inventory || !scene.equipment) return;
    if (!/^(gather_|harvest_|craft_|collect_water|cast_|search_tracks|attack)/.test(actionId)) return;
    if (Math.random() >= C().DUR.workChance) return;
    const r = Math.random();
    const slot = r < 0.4 ? 'hands' : (r < 0.7 ? 'torso' : (r < 0.9 ? 'legs' : 'feet'));
    const e = worn(scene).find(function (x) { return x.slot.id === slot; });
    if (!e) return;
    const w = TLT.Dur.wear(scene.inventory, e.inst, 1);
    if (w.broken) scene.toast('Your ' + e.def.name + ' is worn through!');
    scene.afterInvChange();
  }

  // Extension point for later combat: a blow of `base` damage lands on a random body area
  function takeHit(scene, base, area) {
    const H = C().HIT;
    if (!area) {
      const keys = Object.keys(H.areas);
      let x = Math.random();
      let acc = 0;
      area = keys[keys.length - 1];
      for (let i = 0; i < keys.length; i++) { acc += H.areas[keys[i]]; if (x <= acc) { area = keys[i]; break; } }
    }
    const e = worn(scene).find(function (w) { return w.slot.id === area; });
    const prot = e ? Math.min(H.maxProt, e.cl.phys * e.cf) : 0;
    const dmg = Math.max(1, Math.round(base * (1 - prot)));
    scene.sim.setNeed('health', scene.sim.state.health - dmg);
    const slotName = SL().find(function (s) { return s.id === area; }).name.toLowerCase();
    let note = e ? '' : ' You wear nothing there.';
    if (e) {
      const wear = H.wear[0] + Math.floor(Math.random() * (H.wear[1] - H.wear[0] + 1));
      const w = TLT.Dur.wear(scene.inventory, e.inst, wear);
      note = ' Your ' + e.def.name + ' absorbs ' + Math.round(prot * 100) + '% and is now ' + w.left + '/' + w.max +
        (w.broken ? ' (BROKEN)' : '') + '.';
      scene.afterInvChange();
    }
    return 'A blow hits your ' + slotName + ': ' + dmg + ' damage (from ' + base + ').' + note;
  }

  // ---------- repair ----------

  function needleInst(inv) {
    let best = null;
    inv.items.forEach(function (it) {
      if (it.defId !== 'sewing_needle' || best) return;
      if (!TLT.Dur.broken(it, TLT.Items.get(it.defId))) best = it;
    });
    return best;
  }

  function mendSkill(ctx) {
    if (!ctx.skill) return 0;
    return Math.max(ctx.skill('tailoring'), ctx.skill('repair'));
  }

  function restoreAmount(def, ctx) {
    const R = C().REPAIR;
    return Math.max(1, Math.round(TLT.Dur.max(def) * (R.restoreBase + R.restoreSkill * mendSkill(ctx) / 100)));
  }

  function repairMinutes(ctx) {
    const R = C().REPAIR;
    return Math.max(R.minMinutes, Math.round(R.minutes * Math.max(0.6, 1 - R.skillTime * mendSkill(ctx) / 100)));
  }

  function repairCheck(scene, iid) {
    const inv = scene.inventory;
    if (!inv) return 'Your pack is not ready yet.';
    const it = iid ? inv.get(iid) : null;
    if (!it) return 'That item is no longer in your pack.';
    const def = TLT.Items.get(it.defId);
    if (!def || !def.props.cloth) return 'Only clothing can be mended.';
    if (TLT.Dur.value(it, def) >= TLT.Dur.max(def)) return def.name + ' is in perfect shape.';
    const R = C().REPAIR;
    if (!needleInst(inv)) {
      return inv.findByDef('sewing_needle') ? 'Your Sewing Needle is broken.' : 'You need a Sewing Needle (craft one from a bone and a Stone Knife).';
    }
    const th = inv.count('thread');
    if (th < R.thread) return 'Missing ' + (R.thread - th) + ' Thread (' + th + '/' + R.thread + ').';
    const fb = inv.count('fabric_scraps');
    if (fb < R.fabric) return 'Missing ' + (R.fabric - fb) + ' Fabric Scraps (' + fb + '/' + R.fabric + ').';
    return null;
  }

  function take(inv, defId, qty) {
    let left = qty;
    inv.items.slice().forEach(function (it) {
      if (left <= 0 || it.defId !== defId) return;
      left -= inv.remove(it.iid, Math.min(left, it.qty));
    });
    return qty - left;
  }

  // All-or-nothing: materials out, durability up, or the pack is restored
  function repairRun(ctx, iid) {
    const scene = ctx.scene;
    const why = repairCheck(scene, iid);
    if (why) return { message: why, popup: 'Cannot mend' };

    const inv = ctx.inventory;
    const R = C().REPAIR;
    const it = inv.get(iid);
    const def = TLT.Items.get(it.defId);
    const snap = inv.toJSON();
    const rollback = function () { inv.items = TLT.Inventory.fromJSON(snap).items; };

    if (take(inv, 'thread', R.thread) < R.thread || take(inv, 'fabric_scraps', R.fabric) < R.fabric) {
      rollback();
      return { message: 'Your materials changed. Nothing was used.', popup: 'Cannot mend' };
    }
    const target = inv.get(iid);
    const max = TLT.Dur.max(def);
    const before = TLT.Dur.value(target, def);
    target.durability = Math.min(max, before + restoreAmount(def, ctx));

    let note = '';
    const n = needleInst(inv);
    if (n) {
      const w = TLT.Dur.wear(inv, n, R.needleWear);
      note = ' Needle ' + w.left + '/' + w.max + (w.broken ? ' (BROKEN)' : '') + '.';
    }
    ctx.inventoryChanged();
    return { message: 'You mend the ' + def.name + ': durability ' + before + ' to ' + target.durability + '/' + max + '. Used ' +
      R.thread + ' Thread and ' + R.fabric + ' Fabric Scraps.' + note, popup: 'Mended' };
  }

  TLT.SelfActions.repair_cloth = {
    label: 'Repair Clothing',
    queueLabel: 'Repair clothing',
    verb: 'Mending',
    durationMin: 30,
    durationFor: function (obj, ctx) { return repairMinutes(ctx); },
    activity: 'working',
    repeatable: true,
    unavailableReason: 'You cannot mend that right now.',
    available: function (ctx, data) { return !repairCheck(ctx.scene, data && data.iid); },
    run: function (ctx, data) { return repairRun(ctx, data && data.iid); }
  };

  // ---------- character overlays (each worn piece is a sprite that follows the player) ----------

  function geom(a) {
    const legLen = { short: 5, medium: 8, tall: 11 }[a.height] || 8;
    const tw = { slim: 6, average: 8, broad: 10 }[a.bodyType] || 8;
    const lw = { slim: 2, average: 3, broad: 4 }[a.bodyType] || 3;
    const aw = a.bodyType === 'broad' ? 2 : 1;
    const hy = 30 - (7 + 8 + legLen);
    return { k: (a.height || 'm') + (a.bodyType || 'a'), legLen: legLen, tw: tw, lw: lw, aw: aw,
      hx: 4, hy: hy, ty: hy + 7, tx: 8 - tw / 2, ly: hy + 15 };
  }

  function drawLook(px, cl, g) {
    const c1 = cl.colors[0];
    const c2 = cl.colors[1];
    const a = g;
    switch (cl.look) {
      case 'cap': px(c1, a.hx, a.hy - 1, 8, 3); px(c2, a.hx + 6, a.hy + 2, 4, 1); break;
      case 'hat': px(c1, a.hx - 1, a.hy - 1, 10, 4); px(c2, a.hx - 1, a.hy + 2, 10, 1); px(c2, a.hx + 3, a.hy - 3, 2, 2); break;
      case 'shirt':
        px(c1, a.tx, a.ty, a.tw, 8); px(c1, a.tx - a.aw, a.ty, a.aw, 4); px(c1, a.tx + a.tw, a.ty, a.aw, 4);
        px(c2, a.tx + a.tw / 2 - 1, a.ty, 2, 1); break;
      case 'thick':
        px(c1, a.tx, a.ty, a.tw, 8); px(c1, a.tx - a.aw, a.ty, a.aw, 6); px(c1, a.tx + a.tw, a.ty, a.aw, 6);
        px(c2, a.tx, a.ty + 4, a.tw, 1); break;
      case 'jacket':
        px(c1, a.tx - 1, a.ty, a.tw + 2, 11); px(c1, a.tx - a.aw - 1, a.ty, a.aw, 7); px(c1, a.tx + a.tw + 1, a.ty, a.aw, 7);
        px(c2, 8, a.ty + 1, 1, 10); break;
      case 'raincoat':
        px(c1, a.tx - 1, a.ty, a.tw + 2, 13); px(c1, a.tx - a.aw - 1, a.ty, a.aw, 7); px(c1, a.tx + a.tw + 1, a.ty, a.aw, 7);
        px(c2, a.tx, a.ty - 1, a.tw, 2); px(c2, 8, a.ty + 2, 1, 10); break;
      case 'pants': case 'thick_pants':
        px(c1, 8 - a.lw, a.ly, a.lw, a.legLen - 2); px(c1, 8, a.ly, a.lw, a.legLen - 2);
        if (cl.look === 'thick_pants') { px(c2, 8 - a.lw, a.ly + 2, a.lw, 1); px(c2, 8, a.ly + 2, a.lw, 1); }
        px(c2, 8 - a.lw, a.ly, a.lw * 2, 1); break;
      case 'shoes':
        px(c1, 8 - a.lw, a.ly + a.legLen - 2, a.lw, 2); px(c1, 8, a.ly + a.legLen - 2, a.lw, 2);
        px(c2, 8 + a.lw, a.ly + a.legLen - 1, 1, 1); break;
      case 'boots':
        px(c1, 8 - a.lw, a.ly + a.legLen - 4, a.lw, 4); px(c1, 8, a.ly + a.legLen - 4, a.lw, 4);
        px(c2, 8 - a.lw, a.ly + a.legLen - 4, a.lw * 2, 1); px(c2, 8 + a.lw, a.ly + a.legLen - 1, 1, 1); break;
      case 'gloves':
        px(c1, a.tx - a.aw, a.ty + 4, a.aw, 3); px(c1, a.tx + a.tw, a.ty + 4, a.aw, 3);
        px(c2, a.tx - a.aw, a.ty + 4, a.aw, 1); px(c2, a.tx + a.tw, a.ty + 4, a.aw, 1); break;
    }
  }

  function ensureTex(scene, def, g) {
    const key = 'cl-' + def.id + '-' + g.k;
    if (!scene.textures.exists(key)) {
      const gr = scene.make.graphics({ x: 0, y: 0, add: false });
      const px = function (c, x, y, w, h) { gr.fillStyle(c, 1); gr.fillRect(x, y, w, h); };
      drawLook(px, def.props.cloth, g);
      gr.generateTexture(key, 16, 30);
      gr.destroy();
    }
    return key;
  }

  // Keeps the overlay sprites in step with what is worn (and tints soaked clothes)
  function refreshVisual(scene) {
    const p = scene.player;
    if (!p || !scene.tribute || !p.sprite) return;
    if (!p.clothImgs) p.clothImgs = {};
    const g = geom(scene.tribute.appearance || {});
    const want = {};
    worn(scene).forEach(function (e) { want[e.slot.id] = e; });

    SL().forEach(function (s, idx) {
      const cur = p.clothImgs[s.id];
      const e = want[s.id];
      if (!e) {
        if (cur) { cur.destroy(); delete p.clothImgs[s.id]; }
        return;
      }
      const key = ensureTex(scene, e.def, g);
      let im = cur;
      if (!im || im._tk !== key) {
        if (im) im.destroy();
        im = scene.add.image(0, 0, key).setOrigin(0.5, 1).setScale(p.sprite.scaleX);
        im._tk = key;
        im._ord = idx;
        p.clothImgs[s.id] = im;
      }
      if (e.wet > 0.45) im.setTint(0x8fa6c8); else im.clearTint();
    });
    p.syncPosition();
  }

  // The overlays follow the player sprite
  const osp = TLT.Player.prototype.syncPosition;
  TLT.Player.prototype.syncPosition = function () {
    osp.call(this);
    const m = this.clothImgs;
    if (!m) return;
    const s = this.sprite;
    Object.keys(m).forEach(function (k) {
      const im = m[k];
      im.setPosition(s.x, s.y);
      im.setDepth(s.depth + 0.02 + im._ord * 0.01);
      im.setFlipX(s.flipX);
      im.setAlpha(s.alpha);
    });
  };

  // ---------- data for the clothing screen ----------

  function panelData(scene) {
    const sim = scene.sim;
    const inv = scene.inventory;
    const eq = scene.equipment;
    const ctx = scene.queue.ctx;
    const b = sim.body;
    const sm = summary(scene);
    const W = C().WET;
    const cond = TLT.Body.condition(b.temp);
    const queued = function (iid) {
      return scene.queue.jobs.filter(function (j) { return !j.obj && j.actionId === 'repair_cloth' && j.data && j.data.iid === iid; }).length;
    };

    const slots = SL().map(function (s) {
      const iid = eq.slots[s.id];
      const it = iid ? inv.get(iid) : null;
      const e = it ? sm.worn.find(function (x) { return x.inst === it; }) : null;
      let item = null;
      const options = [];
      if (e) {
        const m = TLT.Dur.max(e.def);
        const dv = TLT.Dur.value(e.inst, e.def);
        item = {
          iid: iid, defId: e.def.id, name: e.def.name, dur: dv, max: m, condPct: Math.round(100 * dv / m), broken: dv <= 0,
          wet: e.wet, insMax: Math.round(e.cl.ins * 100), insNow: Math.round(e.cl.ins * e.cf * (1 - W.insLoss * e.wet) * 100),
          rain: Math.round(effRain(e, sm.worn) * 100), cool: Math.round((e.cl.cool || 0) * e.cf * 100),
          phys: Math.round(e.cl.phys * e.cf * 100),
          repairReason: repairCheck(scene, iid), queued: queued(iid),
          restore: restoreAmount(e.def, ctx), minutes: repairMinutes(ctx)
        };
      } else {
        inv.items.forEach(function (o) {
          const d = TLT.Items.get(o.defId);
          if (!d || !d.props.cloth || d.props.cloth.slot !== s.id || eq.isEquipped(o.iid)) return;
          const m = TLT.Dur.max(d);
          options.push({ iid: o.iid, name: d.name, condPct: Math.round(100 * TLT.Dur.value(o, d) / m), wet: wetOf(o) });
        });
      }
      return { id: s.id, name: s.name, short: s.short, item: item, options: options.slice(0, 3), more: Math.max(0, options.length - 3) };
    });

    let warn = '';
    if (cond.kind === 'cold' && cond.level >= 2) warn = 'Cold! Wear warmer, drier clothes.';
    else if (cond.kind === 'heat' && cond.level >= 2) warn = 'Overheating! Shed layers and drink.';
    else if (sm.wetAvg > 0.35) warn = 'Your clothes are soaked and lose warmth.';

    const r0 = function (v) { return Math.round(v); };
    return {
      title: 'CLOTHING & BODY',
      weight: inv.totalWeight(), capacity: scene.capacity,
      body: {
        temp: b.temp, label: cond.label, kind: cond.kind, level: cond.level, warn: warn,
        line2: 'Air ' + r0(sim.environment.temp) + 'C (feels ' + r0(b.ambient) + 'C)  Warmth ' + r0(sm.ins * 100) +
          '%  Rain-proof ' + r0(sm.rainProt * 100) + '%  Protection ' + r0(sm.phys * 100) + '%'
      },
      slots: slots
    };
  }

  return {
    worn: worn, summary: summary, tick: tick, workWear: workWear, takeHit: takeHit, repairCheck: repairCheck,
    repairRun: repairRun, refreshVisual: refreshVisual, panelData: panelData, wetOf: wetOf, setWet: setWet
  };
})();