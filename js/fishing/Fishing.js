window.TLT = window.TLT || {};

// Fish availability per water location (saved). Fish are taken by catching and recover with time.
TLT.FishSpots = class FishSpots {
  constructor() {
    this.v = {};
    const S = TLT.FishConfig.SPOTS;
    Object.keys(S).forEach((k) => { this.v[k] = S[k].max; });
  }

  static load(rec) {
    const f = new TLT.FishSpots();
    if (rec && typeof rec === 'object' && rec.pools && typeof rec.pools === 'object') {
      const S = TLT.FishConfig.SPOTS;
      Object.keys(S).forEach((k) => {
        const n = Number(rec.pools[k]);
        if (isFinite(n)) f.v[k] = Math.max(0, Math.min(S[k].max, n));
      });
    }
    return f;
  }

  ratio(id) {
    const S = TLT.FishConfig.SPOTS[id];
    return S ? this.v[id] / S.max : 0;
  }

  take(id) { this.v[id] = Math.max(0, this.v[id] - 1); }

  // dtMin game minutes; rain speeds recovery up
  regen(dtMin, rain) {
    const C = TLT.FishConfig;
    const h = dtMin / 60;
    Object.keys(C.SPOTS).forEach((k) => {
      const S = C.SPOTS[k];
      this.v[k] = Math.min(S.max, this.v[k] + S.regenPerHour * (1 + C.RAIN_REGEN * (rain || 0)) * h);
    });
  }

  fill() { Object.keys(TLT.FishConfig.SPOTS).forEach((k) => { this.v[k] = TLT.FishConfig.SPOTS[k].max; }); }
  empty() { Object.keys(this.v).forEach((k) => { this.v[k] = 0; }); }

  label(id) {
    const A = TLT.FishConfig.AVAIL;
    const r = this.ratio(id);
    return r >= A.plentiful ? 'Plentiful' : (r >= A.fair ? 'Fair' : (r >= A.scarce ? 'Scarce' : 'Depleted'));
  }

  toRecord() {
    const pools = {};
    Object.keys(this.v).forEach((k) => { pools[k] = Math.round(this.v[k] * 100) / 100; });
    return { v: TLT.FishConfig.VERSION, pools: pools };
  }
};

TLT.Fish = (function () {
  const F = function () { return TLT.FishConfig; };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const r1 = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };

  function isWater(o) { return !!(o && o.def && o.def.resource === 'water'); }
  function spotOf(o) { return o.typeKey === 'lake' ? 'lake' : 'river'; }
  function env(ctx) { return ctx.env ? ctx.env() : null; }
  function weatherId(ctx) { const e = env(ctx); return e ? e.period.weather : 'clear'; }
  function skill(ctx) { return ctx.skill ? ctx.skill('fishing') : 0; }

  function condInfo(ctx) {
    const C = F();
    const ph = TLT.EnvMath.phaseAt(TLT.EnvMath.hourOf(ctx.sim.clock.minutes));
    const wid = weatherId(ctx);
    const wm = C.WEATHER[wid] === undefined ? 1 : C.WEATHER[wid];
    return { mult: (C.TIME[ph.id] || 1) * wm, phase: ph, wid: wid };
  }

  // The best working rod in the pack
  function rodInst(inv) {
    let best = null;
    let bq = -1;
    inv.items.forEach(function (it) {
      const d = TLT.Items.get(it.defId);
      if (!d || !d.props.rod || TLT.Dur.broken(it, d)) return;
      if (d.props.rod.quality > bq) { bq = d.props.rod.quality; best = it; }
    });
    return best;
  }

  function anyRod(inv) {
    return inv.items.some(function (it) { const d = TLT.Items.get(it.defId); return d && d.props.rod; });
  }

  function minutes(ctx) {
    const C = F().CAST;
    const rod = ctx.inventory ? rodInst(ctx.inventory) : null;
    const imp = rod && TLT.Items.get(rod.defId).props.rod.improvised;
    const f = Math.max(0.7, 1 - C.skillTime * skill(ctx) / 100);
    return Math.max(C.minMinutes, Math.round(C.baseMin * f * (imp ? C.improvisedMult : 1)));
  }

  // Bite chance for one cast
  function chance(spot, ctx, rod, useBait) {
    const B = F().BITE;
    const rdef = TLT.Items.get(rod.defId);
    const rp = rdef.props.rod;
    let c = B.base * rp.quality * (B.skillBase + B.skillSpan * skill(ctx) / 100);
    c *= useBait ? (rp.improvised ? B.baitImprov : B.baitOn) : B.baitOff;
    c *= B.availFloor + (1 - B.availFloor) * ctx.scene.fishing.ratio(spot);
    c *= condInfo(ctx).mult;
    const dm = TLT.Dur.max(rdef);
    const dv = TLT.Dur.value(rod, rdef);
    c *= B.wearFloor + B.wearSpan * (dm ? dv / dm : 1);
    return clamp(c, B.min, B.max);
  }

  function pickSpecies(spot, phaseId) {
    const R = F().RARITY;
    const arr = [];
    let total = 0;
    TLT.FishSpecies.list.forEach(function (sp) {
      const lw = sp.locations[spot] || 0;
      if (lw <= 0) return;
      const w = lw * (R[sp.rarity] || 1) * (sp.bias[phaseId] || 1);
      arr.push([sp, w]);
      total += w;
    });
    if (!arr.length) return null;
    let x = Math.random() * total;
    for (let i = 0; i < arr.length; i++) { x -= arr[i][1]; if (x <= 0) return arr[i][0]; }
    return arr[arr.length - 1][0];
  }

  function landChance(sp, sk) {
    const L = F().LAND;
    return clamp(1 - sp.difficulty * (1 - L.skillHalf * sk / 100), L.min, 0.98);
  }

  function pickGrade(sp) {
    let x = Math.random();
    for (let i = 0; i < sp.grades.length; i++) { x -= sp.grades[i].p; if (x <= 0) return sp.grades[i]; }
    return sp.grades[sp.grades.length - 1];
  }

  // Returns the reason this cast cannot be made, or null
  function check(obj, ctx, mode) {
    const inv = ctx.inventory;
    if (!inv || !ctx.sim) return 'You can only fish inside a Tribute simulation.';
    if (!isWater(obj)) return 'You can only fish at a river or lake.';
    const rod = rodInst(inv);
    if (!rod) {
      return anyRod(inv)
        ? 'Your fishing rod is broken. Craft a new one.'
        : 'You need a fishing rod. Craft an Improvised Fishing Rod (branch + plants) or a Fishing Rod.';
    }
    if (F().BLOCK_WEATHER.indexOf(weatherId(ctx)) > -1) return 'Lightning and gales make fishing too dangerous right now.';
    const rp = TLT.Items.get(rod.defId).props.rod;
    if (mode === 'bait' && inv.count('fishing_bait') < 1) return 'You have no bait. Craft some, or cast without bait.';
    if (mode !== 'bait' && rp.improvised) return 'The improvised rod has no hook: it only works with bait.';
    return null;
  }

  function cast(obj, ctx, mode) {
    const inv = ctx.inventory;
    if (!inv || !ctx.sim) return { message: 'You sit by the water and fish for a while. (test)', popup: 'Fished' };

    const why = check(obj, ctx, mode);
    if (why) return { message: why, popup: 'Cannot fish' };
    if (!obj.inRange(ctx.player.gx, ctx.player.gy)) return { message: 'You are too far from the water to fish.', popup: 'Too far' };

    const sc = ctx.scene;
    const fs = sc.fishing;
    const spot = spotOf(obj);
    const S = F().SPOTS[spot];
    const rod = rodInst(inv);
    const rdef = TLT.Items.get(rod.defId);
    const useBait = mode === 'bait';
    const bait = useBait ? inv.findByDef('fishing_bait') : null;
    const sk = skill(ctx);
    const ph = condInfo(ctx).phase.id;

    // roll the outcome first; nothing is changed until it is known to fit
    let grade = null;
    let lost = null;
    if (Math.random() < chance(spot, ctx, rod, useBait)) {
      const sp = pickSpecies(spot, ph);
      if (sp) {
        if (Math.random() < landChance(sp, sk)) grade = pickGrade(sp); else lost = sp;
      }
    }

    const snap = inv.toJSON();
    const rollback = function () { inv.items = TLT.Inventory.fromJSON(snap).items; };
    if (bait) inv.remove(bait.iid, 1);

    let onGround = false;
    if (grade) {
      const opts = { condition: 100 };
      const add = inv.add(grade.id, 1, ctx.capacity(), opts);
      if (add.added < 1) {
        const dropSpot = sc.world ? sc.world.findDropSpot(grade.id, opts, ctx.player.gx, ctx.player.gy) : null;
        if (!dropSpot) {
          rollback();
          return { message: 'A fish is on the line, but there is no room to carry it or leave it here. Free some pack space and try again. Nothing was used.',
            popup: 'No room' };
        }
        sc.world.commitDrop(dropSpot, grade.id, 1, opts);
        onGround = true;
      }
    }

    const w = TLT.Dur.wear(inv, rod, rdef.props.rod.wear);
    const rodNote = ' ' + rdef.name + ' durability ' + w.left + '/' + w.max + (w.broken ? ' (BROKEN)' : '') + '.';
    const baitNote = bait ? ' Bait left: ' + inv.count('fishing_bait') + '.' : '';
    const packNote = ' Pack ' + r1(inv.totalWeight()) + '/' + r1(ctx.capacity()) + ' kg.';
    let res;

    if (grade) {
      fs.take(spot);
      res = {
        message: 'You land a ' + grade.name + ' (' + grade.w + ' kg)! ' + S.name + ' fish: ' + Math.round(fs.v[spot]) + '/' + S.max + '.' +
          (onGround ? ' Your pack is full: it lies on the ground nearby.' : '') + baitNote + rodNote + packNote,
        popup: '+1 ' + grade.name
      };
    } else if (lost) {
      res = { message: 'Something bites, then a ' + lost.name.toLowerCase() + ' slips off the hook!' + baitNote + rodNote, popup: 'Got away' };
    } else {
      const thin = fs.ratio(spot) < 0.3;
      res = { message: 'Nothing bites.' + (thin ? ' The ' + S.name.toLowerCase() + ' seems fished out for now.' : '') + baitNote + rodNote, popup: 'No bite' };
    }

    sc.fishLast = res.message;
    ctx.inventoryChanged();                // saves the pack, the rod's durability and the fish pool
    return res;
  }

  // ---------- text for the world and the panel ----------

  function speciesHere(spot) {
    return TLT.FishSpecies.list.filter(function (sp) { return (sp.locations[spot] || 0) > 0; });
  }

  function spotLine(obj, ctx) {
    const fs = ctx.scene && ctx.scene.fishing;
    if (!fs) return '';
    const spot = spotOf(obj);
    const S = F().SPOTS[spot];
    return 'Fishing here: ' + fs.label(spot) + ' (' + Math.round(fs.v[spot]) + '/' + S.max + '). Fish: ' +
      speciesHere(spot).map(function (s) { return s.name; }).join(', ') + '. Choose Fish... to prepare.';
  }

  function panelData(obj, ctx) {
    const inv = ctx.inventory;
    const fs = ctx.scene.fishing;
    const spot = spotOf(obj);
    const S = F().SPOTS[spot];
    const rod = rodInst(inv);
    const ci = condInfo(ctx);
    const sk = Math.round(skill(ctx));
    const biome = TLT.Biomes.get(TLT.Biomes.at(obj.gx, obj.gy)).name;
    const wname = TLT.EnvConfig.WEATHER[ci.wid] ? TLT.EnvConfig.WEATHER[ci.wid].name : ci.wid;

    let rodText;
    let rodOk = !!rod;
    let withBait = null;
    let noBait = null;
    if (rod) {
      const d = TLT.Items.get(rod.defId);
      const dv = TLT.Dur.value(rod, d);
      rodText = 'Rod: ' + d.name + '  DUR ' + dv + '/' + TLT.Dur.max(d);
      withBait = Math.round(100 * chance(spot, ctx, rod, true));
      noBait = d.props.rod.improvised ? null : Math.round(100 * chance(spot, ctx, rod, false));
    } else {
      rodText = anyRod(inv) ? 'Rod: BROKEN' : 'Rod: none. Craft one at CRAFT.';
    }

    const good = ci.mult > 1.1 ? 'good' : (ci.mult < 0.85 ? 'poor' : 'average');
    const chanceText = rod
      ? 'Bite chance: bait ~' + withBait + '%, no bait ~' + (noBait === null ? 'n/a' : noBait + '%') + '   Cast ~' + minutes(ctx) + ' min'
      : 'Bite chance: you need a rod first';

    return {
      title: S.name.toUpperCase() + ' FISHING',
      line1: S.name + ' (' + biome + ')   Fish here: ' + fs.label(spot) + ' ' + Math.round(fs.v[spot]) + '/' + S.max,
      fishLine: 'Fish: ' + speciesHere(spot).map(function (s) {
        return s.name + (s.rarity !== 'common' ? ' (' + s.rarity + ')' : '');
      }).join(', '),
      rodText: rodText, rodOk: rodOk,
      baitText: 'Bait: ' + inv.count('fishing_bait') + '   Fishing skill ' + sk,
      condText: ci.phase.name + ', ' + wname + ': ' + good + ' bite conditions',
      condGood: ci.mult >= 0.85,
      chanceText: chanceText,
      reasonBait: check(obj, ctx, 'bait'),
      reasonPlain: check(obj, ctx, 'plain'),
      last: ctx.scene.fishLast || '',
      weight: inv.totalWeight(), capacity: ctx.capacity()
    };
  }

  return { isWater: isWater, spotOf: spotOf, check: check, cast: cast, minutes: minutes, spotLine: spotLine, panelData: panelData };
})();

// ----- actions (added to the existing tables; run by the existing queue) -----

// "Fish..." opens the fishing panel. In the plain test arena it keeps its old placeholder message.
TLT.ActionDefs.fish = {
  label: 'Fish...',
  queueLabel: 'Fish at {o}',
  verb: 'Settling at the water',
  duration: 0.6,
  repeatable: false,
  run: function (obj, ctx) {
    if (ctx.openFishing) {
      ctx.openFishing(obj);
      return { message: 'You settle at the water\'s edge.', popup: 'Fishing' };
    }
    return { message: 'You sit by the river and fish for a while. (test)', popup: 'Fished' };
  }
};

// The casts themselves. They are queued from the panel, so they are hidden from the tap menu.
['bait', 'plain'].forEach(function (mode) {
  TLT.ActionDefs[mode === 'bait' ? 'cast_bait' : 'cast_plain'] = {
    label: mode === 'bait' ? 'Cast (bait)' : 'Cast (no bait)',
    queueLabel: 'Fish at {o}',
    verb: 'Fishing',
    hidden: true,
    duration: 3,
    durationFor: function (obj, ctx) { return TLT.Fish.minutes(ctx); },
    repeatable: true,
    available: function (obj) { return TLT.Fish.isWater(obj) && !obj.removed; },
    stock: function (obj, ctx) {
      return mode === 'bait' ? ((ctx && ctx.inventory) ? ctx.inventory.count('fishing_bait') : 0) : 99;
    },
    precheck: function (obj, ctx) { return TLT.Fish.check(obj, ctx, mode); },
    run: function (obj, ctx) { return TLT.Fish.cast(obj, ctx, mode); }
  };
});

// Hidden actions never appear in the tap menu
(function () {
  const og = TLT.WorldObject.prototype.getAvailableActions;
  TLT.WorldObject.prototype.getAvailableActions = function (ctx) {
    return og.call(this, ctx).filter(function (a) {
      const d = TLT.ActionDefs[a.id];
      return !(d && d.hidden);
    });
  };
})();