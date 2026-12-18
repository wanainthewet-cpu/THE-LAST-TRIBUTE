window.TLT = window.TLT || {};

TLT.Gather = (function () {
  const C = function () { return TLT.ResConfig.GATHER; };
  const r1 = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };

  function env(ctx) { return (ctx && ctx.env) ? ctx.env() : null; }
  function skillOf(res, ctx) { return (res.skill && ctx && ctx.skill) ? ctx.skill(res.skill) : 0; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  // Night and bad weather slow gathering
  function timeFactor(ctx) {
    const e = env(ctx);
    if (!e) return 1;
    const g = C();
    const night = 1 + g.nightSlow * (1 - e.light.daylight);
    const wx = 1 + g.rainSlow * e.cur.rain + g.fogSlow * e.cur.fog + g.windSlow * e.cur.wind;
    return night * wx;
  }

  // Game minutes one gather takes
  function minutes(res, ctx) {
    const g = C();
    const f = Math.max(g.minTimeFactor, 1 - g.skillTime * skillOf(res, ctx) / 100);
    return Math.max(g.minMinutes, Math.round(res.durationMin * f * timeFactor(ctx)));
  }

  function failChance(res, ctx) {
    if (!(res.failChance > 0)) return 0;
    const g = C();
    let f = res.failChance * (1 - g.skillFail * skillOf(res, ctx) / 100);
    const e = env(ctx);
    const w = e ? e.period.weather : 'clear';
    if (res.weatherSensitive) {
      if (w === 'rain') f += g.rainFail;
      else if (w === 'storm') f += g.stormFail;
    }
    return Math.max(g.minFail, Math.min(0.8, f));
  }

  function yieldInfo(res, ctx) {
    return { min: res.yield.min, max: res.yield.max, bonus: skillOf(res, ctx) * C().skillYieldBonus };
  }

  function rollYield(res, ctx) {
    const y = yieldInfo(res, ctx);
    let n = y.min + Math.floor(Math.random() * (y.max - y.min + 1));
    if (Math.random() < y.bonus) n += 1;
    return n;
  }

  function blockedMsg(res, ctx) {
    const e = env(ctx);
    if (e && res.blockedWeather.indexOf(e.period.weather) > -1) return res.blockedText;
    return null;
  }

  function toolMsg(res, ctx) {
    if (!res.tool) return null;
    if (ctx.inventory && ctx.inventory.findByDef(res.tool)) return null;
    return 'You need a ' + TLT.Items.get(res.tool).name + ' for this.';
  }

  function isWater(obj) { return !!(obj.def && obj.def.resource === 'water'); }

  // Would swapping one empty container for a full one fit under the weight limit?
  function swapReason(res, ctx) {
    const inv = ctx.inventory;
    const c = res.container;
    const e = TLT.Items.get(c.empty);
    const f = TLT.Items.get(c.filled);
    const cap = ctx.capacity();
    const after = inv.totalWeight() - e.weight;
    if (after + f.weight > cap + 1e-6) return TLT.Inventory.weightReason(f, cap, after);
    return null;
  }

  function precheck(res, obj, ctx) {
    const inv = ctx.inventory;
    if (!inv) return 'You can only gather inside a Tribute simulation.';
    if (res.container) {
      if (inv.count(res.container.empty) < 1) {
        return 'You need an empty bottle to collect water. Drink a water bottle first, or find one.';
      }
      return swapReason(res, ctx);
    }
    return blockedMsg(res, ctx) || toolMsg(res, ctx) || ctx.carryReason(res.itemId, 1);
  }

  function packText(ctx) {
    return 'Pack ' + r1(ctx.inventory.totalWeight()) + '/' + r1(ctx.capacity()) + ' kg.';
  }

  function runGather(res, obj, ctx) {
    const inv = ctx.inventory;
    const node = obj.node;
    const item = TLT.Items.get(res.itemId);

    const blocked = blockedMsg(res, ctx) || toolMsg(res, ctx);
    if (blocked) return { message: blocked, popup: 'Cannot gather' };
    if (node.qty <= 0) return { message: 'Nothing is left here.', popup: 'Empty' };

    if (Math.random() < failChance(res, ctx)) {
      return { message: pick(res.failTexts) + ' (' + obj.name + ': ' + node.qty + ' left)', popup: 'Nothing found' };
    }

    const want = Math.min(rollYield(res, ctx), node.qty);
    const cap = ctx.capacity();
    const fit = inv.maxAddable(res.itemId, want, cap);
    if (fit <= 0) {
      return { message: TLT.Inventory.weightReason(item, cap, inv.totalWeight()), popup: 'Too heavy' };
    }

    const r = inv.add(res.itemId, fit, cap);
    obj.take(r.added);             // node and pack change together, then one save
    ctx.inventoryChanged();

    let msg = 'Gathered ' + item.name + ' x' + r.added + '. ' + obj.name + ': ' + node.qty + '/' + res.maxQty + ' left. ' + packText(ctx);
    if (r.added < want) msg += ' Your pack could not hold more.';
    return { message: msg, popup: '+' + r.added + ' ' + res.popupName };
  }

  function runWater(res, obj, ctx) {
    const inv = ctx.inventory;
    const c = res.container;
    const empty = inv.findByDef(c.empty);
    if (!empty) return { message: 'You need an empty bottle to collect water.', popup: 'No bottle' };

    const why = swapReason(res, ctx);
    if (why) return { message: why, popup: 'Too heavy' };

    // Swap: remove exactly one empty container, add exactly one full one
    inv.remove(empty.iid, 1);
    inv.add(c.filled, 1, ctx.capacity());
    ctx.inventoryChanged();
    return {
      message: 'You fill a bottle at the ' + obj.name.toLowerCase() + '. Empty bottles left: ' + inv.count(c.empty) + '. ' + packText(ctx),
      popup: '+1 Water'
    };
  }

  function makeAction(res) {
    const water = !!res.container;
    return {
      label: res.label,
      queueLabel: res.label,
      verb: res.verb,
      duration: res.durationMin / TLT.SimConfig.MINUTES_PER_SECOND,
      durationFor: function (obj, ctx) { return minutes(res, ctx); },
      repeatable: true,
      available: function (obj) {
        if (water) return isWater(obj);
        return !!obj.node && obj.res === res && obj.node.qty > 0;
      },
      stock: function (obj, ctx) {
        if (water) return (ctx && ctx.inventory) ? ctx.inventory.count(res.container.empty) : 0;
        return obj.node.qty;
      },
      precheck: function (obj, ctx) { return precheck(res, obj, ctx); },
      run: function (obj, ctx) { return water ? runWater(res, obj, ctx) : runGather(res, obj, ctx); }
    };
  }

  // ----- info text shown when a node or water source is tapped -----

  function skillLine(res, ctx) {
    if (!res.skill) return 'No skill needed.';
    const s = TLT.Stats.skill(res.skill);
    return (s ? s.name : res.skill) + ' ' + Math.round(skillOf(res, ctx)) + ' helps.';
  }

  function nodeInfo(obj, ctx) {
    const res = obj.res;
    const n = obj.node;
    const item = TLT.Items.get(res.itemId);
    const y = yieldInfo(res, ctx);
    let s = obj.name + ': ' + obj.def.inspectText + '\n';
    s += n.qty + '/' + res.maxQty + ' left. ';
    if (n.qty > 0) {
      s += item.name + ' ' + y.min + '-' + (y.max + (y.bonus > 0.05 ? 1 : 0)) + ' per try, about ' + minutes(res, ctx) + ' min. ';
    } else {
      s += 'Depleted. ';
    }
    if (res.edibility === 'edible') s += 'Edible. ';
    else if (res.edibility === 'medicinal') s += 'Medicinal, not edible. ';
    else if (res.edibility === 'unknown') s += 'Unknown plant, not edible. ';
    s += skillLine(res, ctx) + ' ';
    if (res.tool) s += 'Needs ' + TLT.Items.get(res.tool).name + '. ';
    s += res.regen ? 'Regrows over time.' : 'Does not regrow.';
    if (timeFactor(ctx) > 1.15) s += ' Weather or darkness slows you.';
    return s;
  }

  function waterInfo(obj, ctx) {
    const res = TLT.Resources.get('water');
    const have = (ctx && ctx.inventory) ? ctx.inventory.count(res.container.empty) : 0;
    return obj.name + ': ' + obj.def.inspectText + '\nUnlimited water. Collect Water fills one empty bottle (you have ' +
      have + '), about ' + minutes(res, ctx) + ' min. Drinking here is free.';
  }

  // Register one gather action per resource
  TLT.Resources.list.forEach(function (res) {
    TLT.ActionDefs[res.actionId] = makeAction(res);
  });

  // Inspect can now describe a node's current state
  TLT.ActionDefs.inspect.run = function (obj) {
    return { message: obj.inspectMessage ? obj.inspectMessage() : obj.def.inspectText, popup: 'Inspected' };
  };

  return {
    minutes: minutes, failChance: failChance, yieldInfo: yieldInfo,
    nodeInfo: nodeInfo, waterInfo: waterInfo, isWater: isWater
  };
})();