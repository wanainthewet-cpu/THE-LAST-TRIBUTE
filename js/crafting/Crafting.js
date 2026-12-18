window.TLT = window.TLT || {};

// Which recipes this Tribute has learned, and how often each was crafted (saved).
TLT.CraftState = class CraftState {
  constructor() {
    this.unlocked = [];
    this.crafted = {};
  }

  static load(rec) {
    const s = new TLT.CraftState();
    if (rec && typeof rec === 'object') {
      if (Array.isArray(rec.unlocked)) {
        rec.unlocked.forEach(function (id) {
          if (TLT.Recipes.get(id) && s.unlocked.indexOf(id) < 0) s.unlocked.push(id);
        });
      }
      if (rec.crafted && typeof rec.crafted === 'object') {
        Object.keys(rec.crafted).forEach(function (id) {
          const n = Math.floor(Number(rec.crafted[id]));
          if (TLT.Recipes.get(id) && n > 0) s.crafted[id] = n;
        });
      }
    }
    return s;
  }

  known(r) { return !r.unlock || this.unlocked.indexOf(r.id) > -1; }

  // Records a finished craft. Returns the recipes it newly unlocked.
  markCrafted(id) {
    this.crafted[id] = (this.crafted[id] || 0) + 1;
    const fresh = [];
    TLT.Recipes.list.forEach((r) => {
      if (r.unlock && r.unlock.recipe === id && this.unlocked.indexOf(r.id) < 0) {
        this.unlocked.push(r.id);
        fresh.push(r);
      }
    });
    return fresh;
  }

  unlockAll() {
    TLT.Recipes.list.forEach((r) => {
      if (r.unlock && this.unlocked.indexOf(r.id) < 0) this.unlocked.push(r.id);
    });
  }

  reset() { this.unlocked = []; this.crafted = {}; }

  toRecord() {
    return { version: TLT.CraftConfig.VERSION, unlocked: this.unlocked.slice(), crafted: JSON.parse(JSON.stringify(this.crafted)) };
  }
};

TLT.Craft = (function () {
  const r1 = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };
  const r2 = function (n) { return Math.round(n * 100) / 100; };
  const nameOf = function (id) { const d = TLT.Items.get(id); return d ? d.name : id; };
  const skillName = function (id) { const s = TLT.Stats.skill(id); return s ? s.name : id; };
  const stationName = function (id) { return id === 'workbench' ? 'Workbench' : id; };

  function skillOf(r, ctx) { return (r.skill && ctx.skill) ? ctx.skill(r.skill) : 0; }

  // Game minutes a craft takes
  function minutes(r, ctx) {
    const S = TLT.CraftConfig.SKILL;
    const f = Math.max(S.minFactor, 1 - S.time * skillOf(r, ctx) / 100);
    return Math.max(S.minMinutes, Math.round(r.durationMin * f));
  }

  // Units owned, not counting equipped stacks
  function owned(inv, defId, eq) {
    let n = 0;
    inv.items.forEach(function (i) {
      if (i.defId === defId && !(eq && eq.isEquipped(i.iid))) n += i.qty;
    });
    return n;
  }

  // The working tool instance to use (the most worn one first)
  function toolInst(inv, defId) {
    const d = TLT.Items.get(defId);
    let best = null;
    let bv = Infinity;
    inv.items.forEach(function (it) {
      if (it.defId !== defId || TLT.Dur.broken(it, d)) return;
      const v = TLT.Dur.value(it, d);
      const vv = v === null ? Infinity : v;
      if (vv < bv) { bv = vv; best = it; }
    });
    return best;
  }

  function take(inv, defId, qty, eq) {
    let left = qty;
    inv.items.slice().forEach(function (it) {
      if (left <= 0 || it.defId !== defId) return;
      if (eq && eq.isEquipped(it.iid)) return;
      left -= inv.remove(it.iid, Math.min(left, it.qty));
    });
    return qty - left;
  }

  // Returns the reason a recipe cannot be crafted `times` times now, or null.
  function check(r, ctx, times) {
    times = Math.max(1, times || 1);
    const inv = ctx.inventory;
    if (!inv || !ctx.crafting) return 'You can only craft inside a Tribute simulation.';
    if (!ctx.crafting.known(r)) return 'Recipe not learned yet. Craft the ' + TLT.Recipes.get(r.unlock.recipe).name + ' first.';
    if (r.station && !(ctx.stationNear && ctx.stationNear(r.station))) {
      return 'Stand next to a ' + stationName(r.station) + ' to craft this.';
    }
    if (r.skill && r.minSkill) {
      const s = skillOf(r, ctx);
      if (s < r.minSkill) return 'Needs ' + skillName(r.skill) + ' ' + r.minSkill + ' (you have ' + Math.round(s) + ').';
    }
    if (r.tool && !toolInst(inv, r.tool.defId)) {
      return inv.findByDef(r.tool.defId)
        ? 'Your ' + nameOf(r.tool.defId) + ' is broken.'
        : 'You need a ' + nameOf(r.tool.defId) + ' (it is not used up).';
    }
    for (let i = 0; i < r.mats.length; i++) {
      const m = r.mats[i];
      const have = owned(inv, m.defId, ctx.equipment);
      const need = m.qty * times;
      if (have < need) return 'Missing ' + (need - have) + ' ' + nameOf(m.defId) + ' (' + have + '/' + need + ').';
    }

    let matW = 0;
    r.mats.forEach(function (m) { matW += TLT.Items.get(m.defId).weight * m.qty; });
    const resW = TLT.Items.get(r.result.defId).weight * r.result.qty;
    const cap = ctx.capacity();
    const total = inv.totalWeight();
    if (resW > matW && total + (resW - matW) * times > cap + 1e-6) {
      const free = Math.max(0, cap - (total - matW * times));
      return 'Too heavy! ' + r.name + ' makes ' + r2(resW * times) + ' kg but only ' + r2(free) +
        ' kg of your ' + r2(cap) + ' kg limit would be free.';
    }
    return null;
  }

  // All-or-nothing craft: materials out, result in, or the pack is restored.
  function perform(r, ctx) {
    const inv = ctx.inventory;
    const why = check(r, ctx, 1);
    if (why) return { ok: false, reason: why };

    const snap = inv.toJSON();
    const rollback = function () { inv.items = TLT.Inventory.fromJSON(snap).items; };

    for (let i = 0; i < r.mats.length; i++) {
      const m = r.mats[i];
      if (take(inv, m.defId, m.qty, ctx.equipment) < m.qty) {
        rollback();
        return { ok: false, reason: 'Your materials changed. Nothing was used.' };
      }
    }

    const rd = TLT.Items.get(r.result.defId);
    const opts = TLT.Dur.has(rd) ? { durability: TLT.Dur.quality(rd, skillOf(r, ctx)) } : {};
    const res = inv.add(r.result.defId, r.result.qty, ctx.capacity(), opts);
    if (res.added < r.result.qty) {
      rollback();
      return { ok: false, reason: (res.reason || 'There is no room for the result.') + ' Nothing was used.' };
    }

    let toolNote = '';
    if (r.tool) {
      const t = toolInst(inv, r.tool.defId);
      if (t) {
        const w = TLT.Dur.wear(inv, t, r.tool.wear);
        toolNote = ' ' + nameOf(r.tool.defId) + ' durability ' + w.left + '/' + w.max + (w.broken ? ' (BROKEN)' : '') + '.';
      }
    }
    return { ok: true, toolNote: toolNote };
  }

  // Everything the crafting screen shows (plain data)
  function viewData(ctx, queuedOf) {
    const inv = ctx.inventory;
    const known = [];
    const locked = [];

    TLT.Recipes.list.forEach(function (r) {
      const isKnown = ctx.crafting.known(r);
      const e = {
        id: r.id, name: r.name, category: r.category,
        resultId: r.result.defId, resultQty: r.result.qty,
        known: isKnown, queued: queuedOf ? queuedOf(r.id) : 0, mats: []
      };

      if (!isKnown) {
        e.desc = 'You have not learned this recipe yet.';
        e.reason = 'Locked. Craft the ' + TLT.Recipes.get(r.unlock.recipe).name + ' first to learn it.';
        e.canCraft = false;
        locked.push(e);
        return;
      }

      e.desc = r.desc;
      e.mats = r.mats.map(function (m) {
        return { defId: m.defId, name: nameOf(m.defId), need: m.qty, have: owned(inv, m.defId, ctx.equipment) };
      });
      e.minutes = minutes(r, ctx);
      e.skillLine = r.skill
        ? skillName(r.skill) + ' ' + Math.round(skillOf(r, ctx)) + (r.minSkill ? ' (needs ' + r.minSkill + ')' : '') + ' speeds this up'
        : 'No skill needed';
      e.skillOk = !(r.skill && r.minSkill && skillOf(r, ctx) < r.minSkill);
      if (r.tool) {
        const hasAny = !!inv.findByDef(r.tool.defId);
        const ok = !!toolInst(inv, r.tool.defId);
        e.toolLine = { text: 'Tool: ' + nameOf(r.tool.defId) + ' (wears ' + r.tool.wear + ')' + (ok ? '' : (hasAny ? ' BROKEN' : ' MISSING')), ok: ok };
      }
      if (r.station) {
        const near = !!(ctx.stationNear && ctx.stationNear(r.station));
        e.stationLine = { text: 'Station: ' + stationName(r.station) + (near ? '' : ' (not nearby)'), ok: near };
      }
      const rd = TLT.Items.get(r.result.defId);
      if (TLT.Dur.has(rd)) {
        e.durText = 'Starts at about ' + TLT.Dur.quality(rd, skillOf(r, ctx)) + '/' + TLT.Dur.max(rd) + ' durability';
      }
      e.reason = check(r, ctx, 1 + e.queued);
      e.canCraft = !e.reason;
      known.push(e);
    });

    return known.concat(locked);
  }

  return { minutes: minutes, check: check, perform: perform, viewData: viewData, owned: owned };
})();

// One self-action per recipe, run by the existing action queue
TLT.Recipes.list.forEach(function (r) {
  TLT.SelfActions['craft_' + r.id] = {
    label: 'Craft ' + r.name,
    queueLabel: 'Craft ' + r.name,
    verb: 'Crafting ' + r.name,
    durationMin: r.durationMin,
    durationFor: function (obj, ctx) { return TLT.Craft.minutes(r, ctx); },
    activity: 'working',
    repeatable: true,
    unavailableReason: 'You cannot craft ' + r.name + ' right now.',
    available: function (ctx) { return !TLT.Craft.check(r, ctx, 1); },
    run: function (ctx) {
      const out = TLT.Craft.perform(r, ctx);
      if (!out.ok) return { message: out.reason, popup: 'Crafting failed' };

      const fresh = ctx.crafting.markCrafted(r.id);
      ctx.inventoryChanged();

      const f1 = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };
      const name = TLT.Items.get(r.result.defId).name;
      let msg = 'Crafted ' + name + ' x' + r.result.qty + '.' + out.toolNote +
        ' Pack ' + f1(ctx.inventory.totalWeight()) + '/' + f1(ctx.capacity()) + ' kg.';
      if (fresh.length) msg += ' New recipe: ' + fresh.map(function (x) { return x.name; }).join(', ') + '.';
      return { message: msg, popup: '+' + r.result.qty + ' ' + name };
    }
  };
});

// Workbench action: walk there, then open the crafting screen
TLT.ActionDefs.use_workbench = {
  label: 'Craft Here',
  queueLabel: 'Use {o}',
  verb: 'Using workbench',
  duration: 0.6,
  repeatable: false,
  run: function (obj, ctx) {
    if (ctx.openCrafting) ctx.openCrafting(obj.def.station);
    return { message: 'You step up to the workbench.', popup: 'Workbench' };
  }
};
