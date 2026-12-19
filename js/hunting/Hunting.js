window.TLT = window.TLT || {};

// Cooking hook: raw meats carry props.cook = { result, hunger } for a later phase.
// Nothing cooks yet; this is only the integration point.
TLT.Cooking = {
  ready: false,
  forItem: function (defId) {
    const d = TLT.Items.get(defId);
    return (d && d.props && d.props.cook) || null;
  },
  canCook: function () { return false; }
};

TLT.Hunt = (function () {
  const C = function () { return TLT.HuntConfig; };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const nameOf = function (id) { const d = TLT.Items.get(id); return d ? d.name : id; };
  const NAMES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

  function compass(hx, hy) {
    const sdx = hx - hy;
    const sdy = (hx + hy) / 2;
    if (Math.abs(sdx) + Math.abs(sdy) < 0.05) return null;
    const ang = Math.atan2(sdx, -sdy);
    return NAMES[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
  }

  // ---------- weapons ----------

  function weaponState(ctx) {
    const eq = ctx.equipment;
    const inv = ctx.inventory;
    if (!eq || !inv) return { ok: false, reason: 'You have no weapon equipped.' };
    let broken = null;
    const slots = ['main_hand', 'off_hand'];
    for (let i = 0; i < slots.length; i++) {
      const iid = eq.slots[slots[i]];
      const it = iid ? inv.get(iid) : null;
      if (!it) continue;
      const def = TLT.Items.get(it.defId);
      if (!def || !def.props.weapon) continue;
      if (TLT.Dur.broken(it, def)) { broken = def; continue; }
      return { ok: true, inst: it, def: def };
    }
    if (broken) return { ok: false, reason: 'Your ' + broken.name + ' is broken. Equip another weapon.' };
    return { ok: false, reason: 'Equip a weapon first: a Wooden Spear, knife or axe. Open PACK and tap EQUIP.' };
  }

  function cutterInst(inv) {
    let best = null;
    let bv = Infinity;
    inv.items.forEach(function (it) {
      const d = TLT.Items.get(it.defId);
      if (!d || !d.props.cutter || TLT.Dur.broken(it, d)) return;
      const v = TLT.Dur.value(it, d);
      const vv = v === null ? Infinity : v;
      if (vv < bv) { bv = vv; best = it; }
    });
    return best;
  }

  function hitChance(obj, ctx, ws) {
    const H = C().HIT;
    const S = C().SNEAK;
    const w = ws.def.props.weapon;
    const p = ctx.player;
    const skill = ctx.skill ? ctx.skill('hunting') : 0;
    const A = obj.sp.ai;
    const d = obj.distanceTo(p.gx, p.gy);
    const unaware = obj.state !== 'FLEE' && !obj.cautious && obj.fear < A.cautionAt * S.unaware;

    let c = w.acc * (H.skillBase + H.skillSpan * skill / 100);
    if (unaware) c *= S.acc;
    else if (obj.state === 'FLEE') c *= H.fleeing;
    else if (obj.cautious || obj.fear >= A.cautionAt) c *= H.wary;
    if (obj.movedNow) c *= H.moving;
    c *= 1 - H.reachLoss * Math.min(1, d / w.range);

    const dm = TLT.Dur.max(ws.def);
    const dv = TLT.Dur.value(ws.inst, ws.def);
    c *= 0.7 + 0.3 * (dm ? dv / dm : 1);
    const sp = C().SPECIES[obj.sp.id];
    c *= sp ? sp.hit : 1;
    const eff = ctx.sim ? ctx.sim.efficiency() : 1;
    c *= H.effBase + H.effSpan * eff;

    let flank = false;
    if (obj.movedNow) {
      const dx = p.gx - obj.gx;
      const dy = p.gy - obj.gy;
      const l = Math.hypot(dx, dy) || 1;
      if ((obj.hx * dx + obj.hy * dy) / l < -0.3) { c += H.flank; flank = true; }
    }
    return { chance: clamp(c, H.minChance, H.maxChance), unaware: unaware, flank: flank, dist: d };
  }

  function attack(obj, ctx) {
    const ws = weaponState(ctx);
    if (!ws.ok) return { message: ws.reason, popup: 'No weapon' };
    if (obj.removed || obj.dying) return { message: 'It is already gone.', popup: 'Gone' };

    const p = ctx.player;
    const w = ws.def.props.weapon;
    const sp = obj.sp.name.toLowerCase();
    const d = obj.distanceTo(p.gx, p.gy);
    if (d > w.range * C().HIT.outOfReach) {
      return { message: 'The ' + sp + ' slipped out of reach. Your swing finds only air.', popup: 'Out of reach' };
    }

    const skill = ctx.skill ? ctx.skill('hunting') : 0;
    const hc = hitChance(obj, ctx, ws);
    const wear = TLT.Dur.wear(ctx.inventory, ws.inst, w.wear);     // every swing wears the weapon
    let note = ' ' + ws.def.name + ' durability ' + wear.left + '/' + wear.max + '.';
    if (wear.broken) note = ' Your ' + ws.def.name + ' breaks!';

    let res;
    if (Math.random() > hc.chance) {
      obj.alert(p.gx, p.gy);
      res = { message: 'You strike at the ' + sp + ' with the ' + ws.def.name + ' and miss. It bolts.' + note, popup: 'Miss' };
    } else {
      const D = C().DAMAGE;
      let dmg = ws.def.props.damage * C().DMG_MULT * (D.varMin + Math.random() * (D.varMax - D.varMin)) *
        (D.skillBase + D.skillSpan * skill / 100);
      if (hc.unaware) dmg *= C().SNEAK.dmg;
      dmg = Math.max(1, Math.round(dmg));
      const out = obj.hurt(dmg, p.gx, p.gy);
      const how = (hc.unaware ? ' Sneak attack!' : '') + (hc.flank ? ' From behind.' : '');
      if (out === 'killed') {
        res = { message: 'You hit the ' + sp + ' for ' + dmg + '.' + how + ' It collapses. Tap the remains to harvest.' + note,
          popup: 'Killed' };
      } else {
        const left = Math.round(100 * Math.max(0, obj.hp) / obj.maxHp);
        res = { message: 'You hit the ' + sp + ' for ' + dmg + '.' + how + ' It is wounded (about ' + left +
          '% health) and ' + (obj.sp.id === 'wolf' ? 'backs away, snarling.' : 'flees.') +
          (obj.bleedMin > 0 ? ' It is bleeding: look for tracks.' : '') + note, popup: 'Hit ' + dmg };
      }
    }
    if (ctx.scene.hunting) ctx.scene.hunting.processDeaths();
    if (ctx.inventoryChanged) ctx.inventoryChanged();          // saves the new durability
    return res;
  }

  function attackCheck(obj, ctx) {
    const ws = weaponState(ctx);
    if (!ws.ok) return ws.reason;
    const w = ws.def.props.weapon;
    const d = obj.distanceTo(ctx.player.gx, ctx.player.gy);
    if (d > w.range + 0.15) {
      return 'Too far! The ' + ws.def.name + ' reaches ' + w.range + ' tiles but the ' + obj.sp.name.toLowerCase() +
        ' is ' + d.toFixed(1) + ' tiles away. Sneak closer first.';
    }
    return null;
  }

  // ---------- harvesting ----------

  function minutesFor(p, ctx) {
    const R = C().RULES;
    const s = ctx.skill ? ctx.skill('hunting') : 0;
    return Math.max(R.minMinutes, Math.round(p.minutes * Math.max(0.6, 1 - R.skillTime * s / 100)));
  }

  function yieldRange(p, ctx) {
    const R = C().RULES;
    const s = ctx.skill ? ctx.skill('hunting') : 0;
    const ym = R.yieldBase + R.yieldSpan * s / 100;
    const lo = Math.max(1, Math.round(p.min * ym));
    return { lo: lo, hi: Math.max(lo, Math.round(p.max * ym)), ym: ym };
  }

  function rollYield(p, ctx) {
    const y = yieldRange(p, ctx);
    const base = p.min + Math.floor(Math.random() * (p.max - p.min + 1));
    return clamp(Math.round(base * y.ym), 1, p.max + 1);
  }

  function toolText(p, ctx) {
    if (!p.tool) return { text: 'Bare hands', ok: true };
    const t = cutterInst(ctx.inventory);
    if (t) return { text: nameOf(t.defId), ok: true };
    const any = ctx.inventory.items.some(function (it) { const d = TLT.Items.get(it.defId); return d && d.props.cutter; });
    return { text: any ? 'Knife is BROKEN' : 'Needs a knife or axe', ok: false };
  }

  function harvestCheck(c, p, ctx) {
    if (!ctx.inventory) return 'You can only harvest inside a Tribute simulation.';
    if (c.done[p.id]) return 'Already harvested.';
    const t = toolText(p, ctx);
    if (!t.ok) return t.text === 'Knife is BROKEN'
      ? 'Your knife or axe is broken. You need a working one.'
      : 'You need a knife or axe (Kitchen Knife, Stone Knife or Stone Axe).';
    return null;
  }

  // All-or-nothing: the pack, the ground and the carcass change together
  function harvest(c, pid, ctx) {
    const p = c.part(pid);
    if (!p || c.done[pid]) return { message: 'Nothing left to take there.', popup: 'Done' };
    const why = harvestCheck(c, p, ctx);
    if (why) return { message: why, popup: 'Cannot harvest' };

    const inv = ctx.inventory;
    const world = ctx.scene.world;
    const skill = ctx.skill ? ctx.skill('hunting') : 0;
    const spoiled = pid === 'meat' && c.fresh <= 0;
    const itemId = spoiled ? 'spoiled_meat' : p.item;
    const def = TLT.Items.get(itemId);
    const opts = (!spoiled && def.props.perish) ? { condition: Math.round(c.fresh * 10) / 10 } : {};
    const qty = rollYield(p, ctx);
    const cap = ctx.capacity();

    const snap = inv.toJSON();
    const rollback = function () { inv.items = TLT.Inventory.fromJSON(snap).items; };

    const add = inv.add(itemId, qty, cap, opts);
    const left = qty - add.added;
    let dropped = 0;
    if (left > 0) {
      const spot = world ? world.findDropSpot(itemId, opts, ctx.player.gx, ctx.player.gy) : null;
      if (!spot) {
        rollback();
        return { message: 'No room to carry or leave the ' + def.name + ' here. Free some pack space and try again. Nothing was used.',
          popup: 'No room' };
      }
      world.commitDrop(spot, itemId, left, opts);
      dropped = left;
    }

    let toolNote = '';
    if (p.tool && p.wear > 0) {
      const t = cutterInst(inv);
      if (t) {
        const w = TLT.Dur.wear(inv, t, p.wear);
        toolNote = ' ' + nameOf(t.defId) + ' durability ' + w.left + '/' + w.max + (w.broken ? ' (BROKEN)' : '') + '.';
      }
    }
    c.done[pid] = true;
    ctx.inventoryChanged();

    let msg = TLT.HuntConfig.PARTS[pid].label.split(' ')[0] === 'Butcher' ? 'Butchered' : 'Took';
    msg = 'Harvested ' + def.name + ' x' + qty + (spoiled ? ' (the meat had spoiled)' : '') + '.';
    if (dropped) msg += ' Your pack is full: ' + dropped + ' left on the ground nearby.';
    msg += toolNote;
    const rest = c.leftCount();
    msg += rest ? ' ' + rest + ' part' + (rest > 1 ? 's' : '') + ' left.' : ' The remains are picked clean.';
    return { message: msg, popup: '+' + qty + ' ' + def.name };
  }

  function harvestData(c, ctx, queuedOf) {
    const inv = ctx.inventory;
    const meatFresh = TLT.Fresh.label(c.fresh) + ' ' + Math.round(c.fresh) + '%';
    const parts = c.parts.map(function (p) {
      const y = yieldRange(p, ctx);
      const t = toolText(p, ctx);
      const spoiled = p.id === 'meat' && c.fresh <= 0;
      const done = !!c.done[p.id];
      return {
        id: p.id, label: TLT.HuntConfig.PARTS[p.id].label, itemId: spoiled ? 'spoiled_meat' : p.item,
        itemName: nameOf(spoiled ? 'spoiled_meat' : p.item), lo: y.lo, hi: y.hi,
        minutes: minutesFor(p, ctx), toolText: t.text, toolOk: t.ok, done: done,
        reason: done ? null : harvestCheck(c, p, ctx), queued: queuedOf ? queuedOf(p.id) : 0
      };
    });
    const skill = Math.round(ctx.skill ? ctx.skill('hunting') : 0);
    return {
      title: c.sp.name.toUpperCase() + ' REMAINS',
      line1: 'Died about ' + TLT.Carcass.ageText(c.age) + ' ago. Meat: ' + meatFresh,
      line2: 'Hunting skill ' + skill + ' speeds this up and improves yield.',
      weight: inv.totalWeight(), capacity: ctx.capacity(), parts: parts
    };
  }

  // ---------- spoilage helpers ----------

  function mergeStacks(inv) {
    const K = TLT.Inventory.stackKey;
    for (let i = 0; i < inv.items.length; i++) {
      const a = inv.items[i];
      const d = TLT.Items.get(a.defId);
      if (!d) continue;
      for (let j = i + 1; j < inv.items.length; j++) {
        const b = inv.items[j];
        if (a.qty >= d.maxStack) break;
        if (b.defId !== a.defId || K(a) !== K(b)) continue;
        const mv = Math.min(b.qty, d.maxStack - a.qty);
        a.qty += mv;
        b.qty -= mv;
        if (b.qty <= 0) { inv.items.splice(j, 1); j--; }
      }
    }
  }

  return {
    compass: compass, weaponState: weaponState, cutterInst: cutterInst, hitChance: hitChance,
    attack: attack, attackCheck: attackCheck, harvest: harvest, harvestCheck: harvestCheck,
    harvestData: harvestData, minutesFor: minutesFor, mergeStacks: mergeStacks, nameOf: nameOf
  };
})();

// ----- actions (added to the existing tables; run by the existing queue) -----

TLT.ActionDefs.attack = {
  label: 'Attack',
  queueLabel: 'Attack {o}',
  verb: 'Attacking',
  duration: 1.5,
  durationFor: function (obj, ctx) {
    const ws = TLT.Hunt.weaponState(ctx);
    return ws.ok ? ws.def.props.weapon.time : 2;
  },
  repeatable: true,
  available: function (obj) { return !obj.removed && !obj.dying; },
  precheck: function (obj, ctx) { return TLT.Hunt.attackCheck(obj, ctx); },
  run: function (obj, ctx) { return TLT.Hunt.attack(obj, ctx); }
};

TLT.ActionDefs.harvest_menu = {
  label: 'Harvest...',
  queueLabel: 'Harvest {o}',
  verb: 'Kneeling by the remains',
  duration: 0.6,
  repeatable: false,
  available: function (obj) { return obj.leftCount() > 0; },
  run: function (obj, ctx) {
    if (ctx.openHarvest) ctx.openHarvest(obj);
    return { message: 'You kneel beside the ' + obj.sp.name.toLowerCase() + '.', popup: 'Remains' };
  }
};

TLT.ActionDefs.examine_remains = {
  label: 'Examine',
  queueLabel: 'Examine {o}',
  verb: 'Examining',
  duration: 1.0,
  repeatable: false,
  run: function (obj, ctx) {
    const parts = obj.parts.map(function (p) {
      if (obj.done[p.id]) return null;
      const spoiled = p.id === 'meat' && obj.fresh <= 0;
      const y = (function () {
        const R = TLT.HuntConfig.RULES;
        const s = ctx.skill ? ctx.skill('hunting') : 0;
        const ym = R.yieldBase + R.yieldSpan * s / 100;
        const lo = Math.max(1, Math.round(p.min * ym));
        return lo + '-' + Math.max(lo, Math.round(p.max * ym));
      })();
      return TLT.Hunt.nameOf(spoiled ? 'spoiled_meat' : p.item) + ' ' + y;
    }).filter(Boolean);
    return {
      message: obj.infoText() + (parts.length ? ' You could get about: ' + parts.join(', ') + '. Most parts need a knife.' : ''),
      popup: 'Examined'
    };
  }
};

Object.keys(TLT.HuntConfig.PARTS).forEach(function (pid) {
  const meta = TLT.HuntConfig.PARTS[pid];
  TLT.ActionDefs['harvest_' + pid] = {
    label: meta.label,
    queueLabel: meta.label,
    verb: meta.verb,
    duration: 3,
    durationFor: function (obj, ctx) {
      const p = obj.part(pid);
      return p ? TLT.Hunt.minutesFor(p, ctx) : 10;
    },
    repeatable: false,
    available: function (obj) { return !obj.removed && !!obj.part(pid) && !obj.done[pid]; },
    precheck: function (obj, ctx) {
      const p = obj.part(pid);
      return p ? TLT.Hunt.harvestCheck(obj, p, ctx) : 'There is nothing like that here.';
    },
    run: function (obj, ctx) { return TLT.Hunt.harvest(obj, pid, ctx); }
  };
});

// Search the ground for signs of wounded animals (the TRACK button)
TLT.SelfActions.search_tracks = {
  label: 'Search Tracks',
  queueLabel: 'Search Tracks',
  verb: 'Reading the ground',
  durationMin: 25,
  durationFor: function (obj, ctx) {
    const K = TLT.HuntConfig.CLUES;
    const s = ctx.skill ? ctx.skill('tracking') : 0;
    return Math.max(10, Math.round(K.searchMin * Math.max(0.6, 1 - K.skillTime * s / 100)));
  },
  activity: 'working',
  repeatable: true,
  run: function (ctx) {
    const h = ctx.scene.hunting;
    return h ? h.search(ctx) : { message: 'There is nothing to track here.', popup: 'No signs' };
  }
};

// World items that rot show "Freshness" instead of "Condition"
(function () {
  if (!TLT.WorldItem) return;
  const base = TLT.WorldItem.prototype.infoText;
  TLT.WorldItem.prototype.infoText = function () {
    let s = base.call(this);
    if (this.itemDef && this.itemDef.props.perish) {
      s = s.replace(/ Condition [^.]*\./, ' ' + TLT.Fresh.label(this.condition) + ' (' + Math.round(TLT.Fresh.value(this.condition)) + '% fresh).');
    }
    return s;
  };
})();

// Owns clues (tracks), carcasses and spoilage for the running simulation.
TLT.Hunting = class Hunting {
  constructor(scene) {
    this.scene = scene;
    this.clues = [];
    this.carcasses = [];
    this.pending = [];
    this.nextC = 1;
    this.nextK = 1;
    this.freshAcc = 0;
    this.visT = 0;
    this.drawT = 0;
    this.dirty = true;
    this.g = scene.add.graphics().setDepth(-997);
  }

  // ---------- clues ----------

  addClue(a) {
    const K = TLT.HuntConfig.CLUES;
    const sc = this.scene;
    const biome = TLT.Biomes.at(a.gx, a.gy);
    let ty = 'prints';
    if (a.bleedMin > 0) ty = 'blood';
    else if (biome !== 'rocky' && Math.random() < 0.35) ty = 'brush';

    this.clues.push({ id: 'clue_' + (this.nextK++), x: a.gx, y: a.gy, t: sc.sim.clock.minutes, w: 0,
      ty: ty, hx: a.hx, hy: a.hy, aid: a.id, sp: a.sp.id, rev: false });

    let n = 0;
    for (let i = 0; i < this.clues.length; i++) if (this.clues[i].aid === a.id) n++;
    if (n > K.perAnimal) {
      for (let i = 0; i < this.clues.length; i++) if (this.clues[i].aid === a.id) { this.clues.splice(i, 1); break; }
    }
    if (this.clues.length > K.total) this.clues.shift();
  }

  clueChance(cl, d, R, ctx) {
    const K = TLT.HuntConfig.CLUES;
    const env = this.scene.sim.environment;
    const skill = ctx.skill ? ctx.skill('tracking') : 0;
    const ageH = (this.scene.sim.clock.minutes - cl.t) / 60;
    let c = K.base + K.skill * skill / 100 - K.agePerHour * ageH;
    if (cl.ty === 'blood') c += K.bloodBonus;
    else c += K.terrain[TLT.Biomes.at(cl.x, cl.y)] || 0;
    c -= K.rain * env.cur.rain * (cl.ty === 'blood' ? K.bloodRain : 1);
    c -= K.night * (1 - env.light.daylight);
    c *= 1 - 0.5 * (d / R);
    return Math.max(0.05, Math.min(0.95, c));
  }

  search(ctx) {
    const sc = this.scene;
    const p = sc.player;
    const K = TLT.HuntConfig.CLUES;
    const skill = ctx.skill ? ctx.skill('tracking') : 0;
    const R = K.searchRadius + skill * K.radiusPerSkill;
    const now = sc.sim.clock.minutes;
    let near = 0;
    let fresh = 0;
    const kinds = {};
    let newest = null;

    this.clues.forEach((cl) => {
      const d = Math.hypot(cl.x - p.gx, cl.y - p.gy);
      if (d > R) return;
      near++;
      if (!cl.rev && Math.random() < this.clueChance(cl, d, R, ctx)) { cl.rev = true; fresh++; this.dirty = true; }
      if (cl.rev) {
        kinds[cl.ty] = true;
        if (!newest || cl.t > newest.t) newest = cl;
      }
    });

    const rain = sc.sim.environment.cur.rain;
    if (!near) {
      return { message: 'You find no tracks nearby. A wounded animal leaves signs as it flees.', popup: 'No signs' };
    }
    if (!newest) {
      return { message: 'You study the ground but cannot make anything out.' +
        (rain > 0.2 ? ' The rain has washed the signs away.' : ' Darkness, rock and low Tracking make signs hard to read.'),
        popup: 'No signs' };
    }
    const names = { blood: 'blood drops', prints: 'prints', brush: 'broken brush' };
    const list = Object.keys(kinds).map(function (k) { return names[k]; }).join(', ');
    const dir = TLT.Hunt.compass(newest.hx, newest.hy);
    const mins = Math.max(1, Math.round(now - newest.t));
    return {
      message: (fresh ? 'You find ' + fresh + ' new sign' + (fresh > 1 ? 's' : '') + ': ' : 'You pick out signs: ') + list + '. The latest, from a ' +
        TLT.Animals.get(newest.sp).name.toLowerCase() + ', is about ' + mins + ' min old' + (dir ? ', heading ' + dir : '') +
        '. Tap a mark to read it.',
      popup: fresh ? 'Signs found' : 'Signs'
    };
  }

  // Tap near a revealed sign: returns its description, or null
  inspectClueAt(gx, gy) {
    let best = null;
    let bd = 0.8;
    this.clues.forEach((cl) => {
      if (!cl.rev) return;
      const d = Math.hypot(cl.x - gx, cl.y - gy);
      if (d < bd) { bd = d; best = cl; }
    });
    if (!best) return null;
    const names = { blood: 'Blood drops', prints: 'Footprints', brush: 'Disturbed vegetation' };
    const dir = TLT.Hunt.compass(best.hx, best.hy);
    const mins = Math.max(1, Math.round(this.scene.sim.clock.minutes - best.t));
    return names[best.ty] + ' of a ' + TLT.Animals.get(best.sp).name.toLowerCase() + ', about ' + mins + ' min old' +
      (dir ? '. It was heading ' + dir + '.' : '.') + (best.ty === 'blood' ? ' The animal was bleeding.' : '');
  }

  drawClues() {
    const g = this.g;
    const K = TLT.HuntConfig.CLUES;
    g.clear();
    this.clues.forEach((cl) => {
      if (!cl.rev) return;
      const p = TLT.Iso.toScreen(cl.x, cl.y);
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const a = Math.max(0.25, 1 - cl.w / K.lifeMin);
      if (cl.ty === 'blood') {
        g.fillStyle(0x8a1414, a); g.fillRect(x - 2, y - 1, 3, 2); g.fillRect(x + 3, y + 1, 2, 2);
        g.fillStyle(0xb02020, a); g.fillRect(x, y, 2, 2);
      } else if (cl.ty === 'brush') {
        g.fillStyle(0x3a5a1e, a); g.fillRect(x - 4, y - 1, 5, 1); g.fillRect(x - 1, y + 1, 5, 1);
        g.fillStyle(0x8a9a3a, a); g.fillRect(x + 1, y - 2, 2, 1);
      } else {
        g.fillStyle(0x4a3418, a); g.fillRect(x - 3, y - 1, 2, 2); g.fillRect(x + 2, y + 1, 2, 2); g.fillRect(x - 2, y + 3, 1, 1);
      }
    });
    this.dirty = false;
  }

  // ---------- carcasses ----------

  spawnCarcass(spId, x, y, fresh) {
    const c = new TLT.Carcass(this.scene, { id: 'carcass_' + (this.nextC++), sp: spId, x: x, y: y,
      fresh: fresh === undefined ? 100 : fresh, age: 0, done: {} });
    this.carcasses.push(c);
    this.scene.objects.push(c);
    return c;
  }

  removeCarcass(c) {
    const sc = this.scene;
    if (sc.menuObject === c) sc.closeMenu();
    c.destroy();
    let i = this.carcasses.indexOf(c);
    if (i > -1) this.carcasses.splice(i, 1);
    i = sc.objects.indexOf(c);
    if (i > -1) sc.objects.splice(i, 1);
  }

  // Animals that died (from a hit or from bleeding) become remains here, outside the AI loop
  processDeaths() {
    if (!this.pending.length) return;
    const list = this.pending;
    this.pending = [];
    const sc = this.scene;
    list.forEach((a) => {
      if (a.removed) return;
      let x = a.gx;
      let y = a.gy;
      if (!sc.wildlife.free(x, y)) {
        const f = sc.wildlife.nearestFree(x, y);
        if (f) { x = f.x; y = f.y; }
      }
      const id = a.sp.id;
      const name = a.sp.name.toLowerCase();
      const note = a.deathNote;
      if (sc.menuObject === a) sc.closeMenu();
      sc.wildlife.remove(a);
      this.spawnCarcass(id, x, y, 100);
      const d = Math.hypot(sc.player.gx - x, sc.player.gy - y);
      if (note === 'bleed' && d < 9) sc.toast('A ' + name + ' collapses nearby, dead from its wounds.', 3500);
    });
  }

  // ---------- spoilage and aging ----------

  tempMult() {
    const F = TLT.HuntConfig.FRESH;
    const env = this.scene.sim.environment;
    let m = 1;
    if (env.temp > F.tempRef) m += (env.temp - F.tempRef) * F.hotPerDeg;
    else if (env.temp < F.coldBelow) m = Math.max(F.coldMin, 1 - (F.coldBelow - env.temp) * F.coldPerDeg);
    return m * (1 + F.rain * env.cur.rain);
  }

  // Ages everything by dtMin game minutes
  step(dtMin) {
    const sc = this.scene;
    const mult = this.tempMult();
    let changed = false;

    // the pack
    const inv = sc.inventory;
    if (inv) {
      inv.items.forEach((it) => {
        const d = TLT.Items.get(it.defId);
        if (!d || !d.props.perish) return;
        const cur = TLT.Fresh.value(it.condition);
        const next = Math.max(0, Math.round((cur - d.props.perish.perHour * mult * dtMin / 60) * 10) / 10);
        if (next <= 0) {
          it.defId = d.props.spoilsInto;
          it.condition = null;
          it.durability = null;
          changed = true;
        } else {
          it.condition = next;
        }
      });
      if (changed) { TLT.Hunt.mergeStacks(inv); }
    }

    // meat lying on the ground
    if (sc.world) {
      sc.world.list.forEach((w) => {
        const d = w.itemDef;
        if (!d || !d.props.perish) return;
        const cur = TLT.Fresh.value(w.condition);
        const next = Math.max(0, Math.round((cur - d.props.perish.perHour * mult * dtMin / 60) * 10) / 10);
        if (next <= 0) {
          w.defId = d.props.spoilsInto;
          w.itemDef = TLT.Items.get(w.defId);
          w.condition = null;
          w.durability = null;
          if (w.sprite) w.sprite.setTexture(TLT.ItemIcons.ensure(sc, w.defId));
        } else {
          w.condition = next;
        }
      });
    }

    // remains
    const K = TLT.HuntConfig.CARCASS;
    this.carcasses.slice().forEach((c) => {
      c.tick(dtMin, mult);
      if (c.age >= K.goneMin || (c.leftCount() === 0 && c.age >= K.emptyGoneMin)) this.removeCarcass(c);
    });

    // tracks fade, and rain washes them away faster
    const rain = sc.sim.environment.cur.rain;
    const C = TLT.HuntConfig.CLUES;
    const before = this.clues.length;
    this.clues.forEach((cl) => { cl.w += dtMin * (1 + C.washRain * rain); });
    this.clues = this.clues.filter((cl) => cl.w < C.lifeMin);
    if (this.clues.length !== before || this.clues.some((cl) => cl.rev)) this.dirty = true;

    if (changed) sc.afterInvChange();
  }

  // Remains fade out of sight like animals do (fog, night)
  updateVisibility() {
    const sc = this.scene;
    const vis = sc.sim.environment.visibleTiles();
    const p = sc.player;
    this.carcasses.forEach((c) => {
      const d = Math.hypot(p.gx - c.px, p.gy - c.py);
      c.setAlpha(Math.max(0, Math.min(1, (vis - d) / (vis * 0.25))));
    });
  }

  update(ms, dtMin, delta) {
    if (this.pending.length) this.processDeaths();
    if (dtMin > 0) {
      this.freshAcc += dtMin;
      if (this.freshAcc >= TLT.HuntConfig.FRESH.checkMin) {
        const a = this.freshAcc;
        this.freshAcc = 0;
        this.step(a);
      }
    }
    this.visT += delta;
    if (this.visT >= 250) { this.visT = 0; this.updateVisibility(); }
    this.drawT += delta;
    if (this.dirty && this.drawT >= 500) { this.drawT = 0; this.drawClues(); }
  }

  // ---------- saving ----------

  toRecord() {
    const q = function (v) { return Math.round(v * 100) / 100; };
    return {
      v: TLT.HuntConfig.VERSION, nextC: this.nextC, nextK: this.nextK, freshAcc: q(this.freshAcc),
      clues: this.clues.map(function (c) {
        return { id: c.id, x: q(c.x), y: q(c.y), t: q(c.t), w: q(c.w), ty: c.ty, hx: q(c.hx), hy: q(c.hy),
          aid: c.aid, sp: c.sp, rev: !!c.rev };
      }),
      carcasses: this.carcasses.map(function (c) { return c.toRecord(); })
    };
  }

  clear() {
    this.carcasses.slice().forEach((c) => this.removeCarcass(c));
    this.clues = [];
    this.pending = [];
  }

  load(rec) {
    this.clear();
    if (!rec || typeof rec !== 'object') { this.dirty = true; return; }
    const N = TLT.CONFIG.MAP_SIZE;
    const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
    const K = TLT.HuntConfig;
    this.nextC = Math.max(1, Math.floor(num(rec.nextC, 1)));
    this.nextK = Math.max(1, Math.floor(num(rec.nextK, 1)));
    this.freshAcc = Math.max(0, num(rec.freshAcc, 0));

    (Array.isArray(rec.clues) ? rec.clues : []).slice(0, K.CLUES.total).forEach((r) => {
      if (!r || typeof r !== 'object' || !TLT.Animals.get(r.sp)) return;
      if (['blood', 'prints', 'brush'].indexOf(r.ty) < 0) return;
      if (!isFinite(r.x) || !isFinite(r.y) || r.x < 0 || r.y < 0 || r.x > N || r.y > N) return;
      this.clues.push({ id: String(r.id || 'clue_' + (this.nextK++)), x: r.x, y: r.y, t: num(r.t, 0), w: Math.max(0, num(r.w, 0)),
        ty: r.ty, hx: num(r.hx, 0), hy: num(r.hy, 0), aid: String(r.aid || ''), sp: r.sp, rev: r.rev === true });
    });

    const used = {};
    (Array.isArray(rec.carcasses) ? rec.carcasses : []).slice(0, 30).forEach((r) => {
      if (!r || typeof r !== 'object' || !TLT.Animals.get(r.sp) || !K.HARVEST[r.sp]) return;
      if (!isFinite(r.x) || !isFinite(r.y) || r.x < 0 || r.y < 0 || r.x >= N || r.y >= N) return;
      let id = (typeof r.id === 'string' && r.id && !used[r.id]) ? r.id : 'carcass_' + (this.nextC++);
      used[id] = true;
      const m = /^carcass_(\d+)$/.exec(id);
      if (m) this.nextC = Math.max(this.nextC, parseInt(m[1], 10) + 1);
      const c = new TLT.Carcass(this.scene, { id: id, sp: r.sp, x: r.x, y: r.y,
        fresh: Math.max(0, Math.min(100, num(r.fresh, 100))), age: Math.max(0, num(r.age, 0)), done: r.done || {} });
      this.carcasses.push(c);
      this.scene.objects.push(c);
    });
    this.dirty = true;
  }
};