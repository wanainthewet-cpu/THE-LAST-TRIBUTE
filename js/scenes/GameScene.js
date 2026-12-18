window.TLT = window.TLT || {};

TLT.GameScene = class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  // data.tribute (optional): a read-only profile clone -> simulation mode
  init(data) {
    this.tribute = (data && data.tribute) || null;
  }

  create() {
    const N = TLT.CONFIG.MAP_SIZE;
    const ev = this.game.events;

    this.alive = true;
    this.marker = null;
    this.selection = null;
    this.selectionFollow = null;
    this.menuObject = null;
    this.objects = [];
    this.sim = null;
    this.inventory = null;
    this.equipment = null;
    this.crafting = null;
    this.world = null;
    this.nodes = null;
    this.wildlife = null;
    this.ground = null;
    this.baseCapacity = 0;
    this.capacity = 0;
    this.invReadOnly = false;
    this.invWarned = false;
    this.snapTimer = 0;
    this.saveTimer = 0;
    this.menuResume = null;
    this.lastMin = null;
    this.skillBonus = 0;       // development only, never saved

    TLT.Layout.simMode = !!this.tribute;
    TLT.Session.simTribute = this.tribute;

    const back = document.getElementById('backBtn');
    if (back && this.tribute) back.style.display = 'none';

    this.cameras.main.setBackgroundColor('#12101a');

    // Temporary test resources (plain test arena only)
    this.registry.set('berries', 0);
    this.registry.set('wood', 0);

    this.drawMap();
    this.spawnObjects();

    const tex = this.tribute ? TLT.CharacterSprite.ensure(this, this.tribute.appearance) : undefined;
    this.player = new TLT.Player(this, N / 2, N / 2, tex);
    this.queue = new TLT.ActionQueue(this, this.player);
    if (this.tribute) this.setupInventoryHooks();

    this.registry.set('playerStatus', 'Idle');

    this.input.on('pointerdown', this.onTap, this);
    ev.on('tlt-choose-action', this.onChooseAction, this);
    ev.on('tlt-cancel-job', this.onCancelJob, this);
    ev.on('tlt-cancel-all', this.onCancelAll, this);
    ev.on('tlt-sim-cmd', this.onSimCmd, this);
    ev.on('tlt-job-done', this.onJobDone, this);

    // Save when Safari goes to the background or the page closes
    this.onHide = () => { if (document.hidden) { this.saveSim(); this.saveInv(); } };
    this.onPageHide = () => { this.saveSim(); this.saveInv(); };
    if (this.tribute) {
      document.addEventListener('visibilitychange', this.onHide);
      window.addEventListener('pagehide', this.onPageHide);
    }

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => {
      this.saveSim();
      this.saveInv();
      this.alive = false;
      this.scale.off('resize', this.layout, this);
      ev.off('tlt-choose-action', this.onChooseAction, this);
      ev.off('tlt-cancel-job', this.onCancelJob, this);
      ev.off('tlt-cancel-all', this.onCancelAll, this);
      ev.off('tlt-sim-cmd', this.onSimCmd, this);
      ev.off('tlt-job-done', this.onJobDone, this);
      document.removeEventListener('visibilitychange', this.onHide);
      window.removeEventListener('pagehide', this.onPageHide);
      TLT.Layout.simMode = false;
      TLT.Session.simTribute = null;
    });

    this.layout();
    // Order matters: the effects layer goes between the world and the HUD
    if (this.tribute) this.scene.launch('EnvFxScene');
    this.scene.launch('UIScene');

    if (this.tribute) this.loadSim();
  }

  // ---------- inventory wiring ----------

  setupInventoryHooks() {
    this.world = new TLT.WorldItems(this);
    const ctx = this.queue.ctx;
    ctx.carryReason = (defId, qty) => this.carryReason(defId, qty);
    ctx.giveItem = (defId, qty, opts) => this.giveItem(defId, qty, opts);
    ctx.pickupItem = (w, qty) => this.pickupItem(w, qty);
    ctx.inventoryChanged = () => this.afterInvChange();
    ctx.capacity = () => this.capacity;
    ctx.skill = (id) => this.skillValue(id);
    ctx.env = () => (this.sim ? this.sim.environment : null);
    ctx.stationNear = (id) => this.stationNear(id);
    ctx.openCrafting = (id) => this.game.events.emit('tlt-craft-open', id);
  }

  // Skill level (0-100) read from the permanent profile. The temporary dev
  // bonus is added on top and is never written anywhere.
  skillValue(id) {
    if (!id) return 0;
    const sk = this.tribute && this.tribute.skills && this.tribute.skills.values;
    const v = (sk && typeof sk[id] === 'number') ? sk[id] : 0;
    return Math.max(0, Math.min(100, v + this.skillBonus));
  }

  // Message explaining why not even one unit fits, or null if it fits
  carryReason(defId, qty) {
    const def = TLT.Items.get(defId);
    if (!def) return 'Unknown item.';
    if (!this.inventory) return 'Your pack is not ready yet.';
    if (this.inventory.maxAddable(defId, qty, this.capacity) >= 1) return null;
    return TLT.Inventory.weightReason(def, this.capacity, this.inventory.totalWeight());
  }

  giveItem(defId, qty, opts) {
    if (!this.inventory) return { added: 0, reason: 'Your pack is not ready yet.' };
    const r = this.inventory.add(defId, qty, this.capacity, opts);
    if (r.added > 0) this.afterInvChange();
    return r;
  }

  // qty 0 = take everything. Updates inventory and world in one step, then saves once.
  pickupItem(w, qty) {
    if (!this.inventory) return { message: 'Your pack is not ready yet.', popup: 'Error' };
    if (w.removed) return { message: 'That item is already gone.', popup: 'Gone' };

    const want = qty > 0 ? Math.min(qty, w.qty) : w.qty;
    const r = this.inventory.add(w.defId, want, this.capacity,
      { durability: w.durability, condition: w.condition, data: w.data });
    if (r.added <= 0) return { message: r.reason, popup: 'Too heavy' };

    w.qty -= r.added;
    if (w.qty <= 0) this.world.remove(w);
    else w.refreshVisual();

    this.afterInvChange();
    const name = TLT.Items.get(w.defId).name;
    let msg = 'Picked up ' + name + ' x' + r.added + '.';
    if (r.added < want && r.reason) msg += ' ' + r.reason;
    return { message: msg, popup: '+' + r.added + ' ' + name };
  }

  dropItem(iid, qty) {
    if (!this.inventory) return;
    const it = this.inventory.get(iid);
    if (!it) {
      this.toast('That item is no longer in your pack.');
      this.emitInv();
      return;
    }
    const def = TLT.Items.get(it.defId);
    if (!def.droppable) {
      this.toast(def.name + ' cannot be dropped.');
      return;
    }
    if (this.equipment && this.equipment.isEquipped(iid)) {
      this.toast('Unequip the ' + def.name + ' before dropping it.');
      return;
    }

    qty = Math.max(1, Math.min(Math.floor(Number(qty)) || 1, it.qty));
    const opts = TLT.Inventory.cleanOpts(it);
    const spot = this.world.findDropSpot(it.defId, opts, this.player.gx, this.player.gy);
    if (!spot) {
      this.toast('There is no room to drop that here.');
      return;
    }

    const removed = this.inventory.remove(iid, qty);
    if (removed <= 0) return;
    this.world.commitDrop(spot, it.defId, removed, opts);
    this.afterInvChange();
    this.toast('Dropped ' + def.name + ' x' + removed + '.');
  }

  useItem(iid) {
    if (!this.inventory) return;
    const it = this.inventory.get(iid);
    if (!it) {
      this.toast('That item is no longer in your pack.');
      this.emitInv();
      return;
    }
    const def = TLT.Items.get(it.defId);
    if (!def.usable) {
      this.toast(def.name + ' cannot be used.');
      return;
    }
    if (!def.use) {
      this.toast(def.useNote || (def.name + ' has no use yet.'));
      return;
    }

    const r = this.queue.enqueue(null, def.use, { defId: def.id });
    if (!r.ok) {
      this.toast(r.reason);
      return;
    }
    this.game.events.emit('tlt-inv-close');
    const speed = this.menuResume !== null ? this.menuResume : this.sim.clock.speed;
    this.toast(speed === 0 ? 'Queued ' + def.name + '. Time is paused: tap 1x to start.' : 'Using ' + def.name + '...');
  }

  // ---------- equipment ----------

  slotName(id) {
    const sl = TLT.CraftConfig.SLOTS.find((x) => x.id === id);
    return sl ? sl.name : id;
  }

  // Carrying capacity = Strength-based base + equipped bonuses
  refreshCapacity() {
    const bonus = this.equipment ? this.equipment.bonus() : 0;
    this.capacity = Math.round((this.baseCapacity + bonus) * 10) / 10;
  }

  equipItem(iid) {
    if (!this.inventory || !this.equipment) return;
    const eq = this.equipment;
    const before = eq.bonus();
    const r = eq.equip(iid);
    if (!r.ok) {
      this.toast(r.reason);
      this.emitInv();
      return;
    }
    const after = eq.bonus();
    if (after < before && this.inventory.totalWeight() > this.baseCapacity + after + 1e-6) {
      eq.slots[r.slot] = r.replaced;      // undo: it would leave you overloaded
      this.toast('You carry too much to swap that backpack.');
      return;
    }
    const def = TLT.Items.get(this.inventory.get(iid).defId);
    this.afterInvChange();
    let msg = 'Equipped ' + def.name + ' (' + this.slotName(r.slot) + ').';
    if (after > before) msg += ' Capacity +' + (Math.round((after - before) * 10) / 10) + ' kg.';
    this.toast(msg);
  }

  unequipItem(slot) {
    if (!this.inventory || !this.equipment) return;
    const eq = this.equipment;
    const iid = eq.slots[slot];
    const it = iid ? this.inventory.get(iid) : null;
    if (!it) { this.afterInvChange(); return; }

    const def = TLT.Items.get(it.defId);
    const before = eq.bonus();
    eq.slots[slot] = null;
    const after = eq.bonus();
    const limit = this.baseCapacity + after;
    if (after < before && this.inventory.totalWeight() > limit + 1e-6) {
      eq.slots[slot] = iid;
      const over = Math.round((this.inventory.totalWeight() - limit) * 10) / 10;
      this.toast('You carry too much to take off the ' + def.name + '. Drop at least ' + over + ' kg first.');
      return;
    }
    this.afterInvChange();
    this.toast('Unequipped ' + def.name + '. It is back in your pack.');
  }

  stationNear(id) {
    const p = this.player;
    return this.objects.some((o) => o.def && o.def.station === id && o.inRange(p.gx, p.gy));
  }

  // ---------- crafting ----------

  queuedCrafts(id) {
    const a = 'craft_' + id;
    return this.queue.jobs.filter((j) => !j.obj && j.actionId === a).length;
  }

  emitCraft() {
    if (!this.inventory || !this.crafting) return;
    this.game.events.emit('tlt-craft-data', {
      title: this.stationNear('workbench') ? 'CRAFTING - WORKBENCH' : 'CRAFTING',
      weight: this.inventory.totalWeight(),
      capacity: this.capacity,
      recipes: TLT.Craft.viewData(this.queue.ctx, (id) => this.queuedCrafts(id))
    });
  }

  // Validates, then queues the craft in the existing action queue
  craftRecipe(id) {
    const r = TLT.Recipes.get(id);
    if (!r || !this.inventory) return;

    const why = TLT.Craft.check(r, this.queue.ctx, this.queuedCrafts(id) + 1);
    if (why) {
      this.toast(why);
      this.emitCraft();
      return;
    }
    const res = this.queue.enqueue(null, 'craft_' + id);
    if (!res.ok) {
      this.toast(res.reason);
      this.emitCraft();
      return;
    }
    this.game.events.emit('tlt-craft-close');
    const speed = this.menuResume !== null ? this.menuResume : this.sim.clock.speed;
    this.toast(speed === 0 ? 'Queued ' + r.name + '. Time is paused: tap 1x to start.' : 'Crafting ' + r.name + '...');
  }

  // ---------- saving the pack ----------

  afterInvChange() {
    if (this.equipment) {
      this.equipment.validate();
      this.refreshCapacity();
    }
    this.saveInv();
    this.emitInv();
    this.emitSnapshot();
  }

  emitInv() {
    if (!this.inventory) return;
    this.game.events.emit('tlt-inv-data', {
      name: this.tribute.identity.firstName,
      capacity: this.capacity,
      weight: this.inventory.totalWeight(),
      equipment: this.equipment ? this.equipment.toRecord() : {},
      bonus: this.equipment ? this.equipment.bonus() : 0,
      items: this.inventory.items.map((i) => ({
        iid: i.iid, defId: i.defId, qty: i.qty, durability: i.durability, condition: i.condition
      }))
    });
  }

  // One record holds the pack, equipment, recipes, the items on the ground, the
  // resource nodes and the wildlife, so related changes are saved together.
  invRecord() {
    return {
      characterId: this.tribute.id,
      inventoryVersion: TLT.InvConfig.VERSION,
      starterGiven: true,
      items: this.inventory.toJSON(),
      equipment: this.equipment ? this.equipment.toRecord() : {},
      crafting: this.crafting ? this.crafting.toRecord() : null,
      world: {
        items: this.world.toRecords(),
        nodes: this.nodes ? this.nodes.toRecords() : [],
        wildlife: this.wildlife ? this.wildlife.toRecord() : null
      },
      savedAt: Date.now()
    };
  }

  saveInv() {
    if (!this.inventory || !this.world || this.invReadOnly) return Promise.resolve(false);
    return TLT.Store.saveInv(this.invRecord()).then(
      () => true,
      (e) => {
        console.error(e);
        if (!this.invWarned) {
          this.invWarned = true;
          this.toast('Warning: inventory could not be saved.');
        }
        return false;
      }
    );
  }

  // First visit: starter items + world items + full nodes. Later visits: load the saved record.
  initInventory(rec) {
    const cfg = TLT.InvConfig;
    const failed = !!(rec && rec.__error);

    this.baseCapacity = TLT.Carry.capacity(this.tribute);
    this.inventory = TLT.Inventory.fromJSON(rec && rec.items);
    this.equipment = new TLT.Equipment(this.inventory);
    this.equipment.load(rec && !failed ? rec.equipment : null);
    this.crafting = TLT.CraftState.load(rec && !failed ? rec.crafting : null);
    this.refreshCapacity();

    // Wildlife: restore the saved animals, or create the first population
    const wrec = (rec && !failed && rec.world) ? rec.world.wildlife : null;
    this.wildlife = new TLT.Wildlife(this);
    this.wildlife.start(wrec);

    if (!rec || failed) {
      if (failed) {
        this.invReadOnly = true;     // never overwrite data we could not read
        this.time.delayedCall(1500, () => this.toast('Could not read your saved pack. Changes will not be saved.'));
      }
      cfg.STARTER.concat(TLT.ResConfig.STARTER_EXTRA).forEach((s) => this.inventory.add(s.defId, s.qty, Infinity));
      this.world.seed(cfg.WORLD_SPAWNS);
      if (this.nodes) this.nodes.load(null);
      this.saveInv();
    } else {
      this.world.load(rec.world && rec.world.items);
      const nrec = rec.world && rec.world.nodes;
      if (this.nodes) {
        if (Array.isArray(nrec)) {
          this.nodes.load(nrec);
        } else {
          // Saved before Phase 7: add full nodes and a couple of empty bottles, once
          this.nodes.load(null);
          this.migratePhase7();
          this.saveInv();
        }
      }
      if (!rec.crafting) {
        // Saved before Phase 8: crafting starts with safe defaults
        this.saveInv();
        this.time.delayedCall(2600, () =>
          this.toast('New: crafting and equipment! Tap CRAFT. A workbench stands near the center.', 5000));
      }
      if (!wrec) {
        // Saved before Phase 9: the first animals appear now, once
        this.saveInv();
        this.time.delayedCall(3200, () =>
          this.toast('New: wildlife! Tap an animal to observe or track it.', 5000));
      }
    }
    this.queue.ctx.inventory = this.inventory;
    this.queue.ctx.equipment = this.equipment;
    this.queue.ctx.crafting = this.crafting;
  }

  migratePhase7() {
    TLT.ResConfig.MIGRATION_ITEMS.forEach((m) => {
      const spot = this.world.findDropSpot(m.defId, {}, m.tx + 0.5, m.ty + 0.5);
      if (spot) this.world.commitDrop(spot, m.defId, m.qty, {});
    });
    this.time.delayedCall(2200, () =>
      this.toast('New: gatherable plants, stones and water. Empty bottles lie near the center.', 5000));
  }

  // ---------- simulation ----------

  loadSim() {
    const id = this.tribute.id;
    Promise.all([
      TLT.Store.getSim(id).catch((e) => { console.error(e); return null; }),
      TLT.Store.getInv(id).catch((e) => { console.error(e); return { __error: true }; })
    ]).then((res) => {
      if (!this.alive) return;
      const rec = res[0];
      const invRec = res[1];

      try {
        this.sim = new TLT.Simulation(this.tribute, rec);
      } catch (e) {
        console.error(e);
        this.sim = new TLT.Simulation(this.tribute, null);
      }
      this.queue.ctx.sim = this.sim;
      this.sim.environment.biome = this.biomeAtPlayer();
      this.ground.update(this.sim.environment.wet);
      this.initInventory(invRec);
      this.lastMin = this.sim.clock.minutes;
      this.emitSnapshot();
      this.emitInv();

      const msg = this.sim.fromSave
        ? 'Saved simulation loaded. Time is paused. Tap 1x to start.'
        : 'New simulation. Time is paused. Tap 1x to start.';
      this.time.delayedCall(400, () => this.toast(msg));
    });
  }

  saveSim() {
    if (!this.sim) return Promise.resolve(false);
    return TLT.Store.saveSim(this.sim.toRecord()).then(
      () => true,
      (e) => { console.error(e); return false; }
    );
  }

  biomeAtPlayer() {
    return TLT.Biomes.at(Math.floor(this.player.gx), Math.floor(this.player.gy));
  }

  emitSnapshot() {
    if (!this.sim) return;
    const snap = this.sim.snapshot();
    const j = this.queue.jobs[0];
    snap.activeAction = (j && !j.obj && this.queue.phase === 'act') ? j.actionId : null;
    const inv = this.inventory;
    snap.food = inv ? inv.sumProp('hunger') : 0;
    snap.water = inv ? inv.sumProp('thirst') : 0;
    snap.weight = inv ? inv.totalWeight() : 0;
    snap.capacity = this.capacity;
    this.game.events.emit('tlt-sim-snapshot', snap);
  }

  // What the character is doing right now (drives need rates)
  currentActivity() {
    if (this.queue.selfActivity) return this.queue.selfActivity;
    if (this.player.working) return 'working';
    if (this.player.moving) return 'walking';
    return 'idle';
  }

  onJobDone() {
    if (this.sim) this.saveSim();
  }

  onSimCmd(cmd, arg, arg2) {
    const sim = this.sim;
    if (!sim) return;

    switch (cmd) {
      case 'speed':
        sim.clock.setSpeed(arg);
        if (arg === 0) { this.saveSim(); this.saveInv(); }
        break;

      case 'action': {
        const r = this.queue.enqueue(null, arg);
        if (!r.ok) this.toast(r.reason);
        else if (sim.clock.speed === 0) this.toast('Time is paused. Tap 1x to start.');
        break;
      }

      case 'menu-open':
        if (this.menuResume === null) {
          this.menuResume = sim.clock.speed;
          sim.clock.setSpeed(0);
        }
        break;

      case 'menu-close':
        if (this.menuResume !== null) {
          sim.clock.setSpeed(this.menuResume);
          this.menuResume = null;
        }
        break;

      case 'save':
        Promise.all([this.saveSim(), this.saveInv()]).then((r) =>
          this.toast(r[0] ? 'Simulation saved.' : 'Save failed. Try again.'));
        break;

      case 'starve':
        sim.setNeed('hunger', 92);
        this.toast('Test: hunger set to 92');
        break;

      case 'parch':
        sim.setNeed('thirst', 92);
        this.toast('Test: thirst set to 92');
        break;

      case 'exhaust':
        sim.setNeed('fatigue', 92);
        sim.setNeed('energy', 12);
        this.toast('Test: fatigue 92, energy 12');
        break;

      case 'reset':
        sim.resetNeeds();
        this.toast('Needs reset to starting values');
        break;

      // ----- inventory and equipment -----
      case 'inv-refresh':
        this.emitInv();
        break;

      case 'inv-use':
        this.useItem(arg);
        break;

      case 'inv-drop':
        this.dropItem(arg, arg2);
        break;

      case 'inv-equip':
        this.equipItem(arg);
        break;

      case 'inv-unequip':
        this.unequipItem(arg);
        break;

      // ----- crafting -----
      case 'craft-refresh':
        this.emitCraft();
        break;

      case 'craft-do':
        this.craftRecipe(arg);
        break;

      // ----- environment -----
      case 'env-info':
        this.showEnvInfo();
        break;

      // ----- development tools (menu tabs marked "dev") -----
      case 'dev-add': {
        if (!this.inventory) break;
        const r = this.giveItem(arg, arg2);
        const name = TLT.Items.get(arg).name;
        if (r.added <= 0) this.toast('Dev: nothing added. ' + r.reason);
        else this.toast('Dev: added ' + name + ' x' + r.added + (r.added < arg2 ? '. ' + r.reason : ''));
        break;
      }

      case 'dev-all': {
        if (!this.inventory) break;
        let n = 0;
        TLT.Items.ids.forEach((id) => { n += this.giveItem(id, 1).added; });
        this.toast('Dev: added ' + n + ' items (limited by weight)');
        break;
      }

      case 'dev-clear':
        if (!this.inventory) break;
        this.inventory.items.length = 0;
        this.afterInvChange();
        this.toast('Dev: pack emptied');
        break;

      case 'dev-world':
        if (!this.world) break;
        this.world.seed(TLT.InvConfig.WORLD_SPAWNS);
        this.afterInvChange();
        this.toast('Dev: world items reset');
        break;

      case 'dev-craftkit': {
        if (!this.inventory) break;
        let n = 0;
        [['stone', 4], ['stick', 4], ['branch', 3], ['wild_plant', 12], ['medicinal_herb', 2]].forEach((k) => {
          n += this.giveItem(k[0], k[1]).added;
        });
        this.toast('Dev: added ' + n + ' crafting materials (limited by weight)');
        break;
      }

      case 'dev-wear': {
        if (!this.inventory) break;
        let n = 0;
        this.inventory.items.forEach((it) => {
          const d = TLT.Items.get(it.defId);
          if (!TLT.Dur.has(d)) return;
          if (arg === 'damage') it.durability = Math.min(TLT.Dur.value(it, d), 5);
          else if (arg === 'break') it.durability = 0;
          else it.durability = null;
          n++;
        });
        this.afterInvChange();
        this.toast('Dev: ' + arg + ' applied to ' + n + ' durable item(s)');
        break;
      }

      case 'dev-recipes':
        if (!this.crafting) break;
        if (arg === 'unlock') this.crafting.unlockAll(); else this.crafting.reset();
        this.afterInvChange();
        this.toast(arg === 'unlock' ? 'Dev: all recipes unlocked' : 'Dev: recipes reset to the starting set');
        break;

      case 'dev-nodes':
        if (!this.nodes) break;
        if (arg === 'deplete') {
          this.nodes.depleteAll();
          this.toast('Dev: all resource nodes depleted');
        } else if (arg === 'refill') {
          this.nodes.refillAll();
          this.toast('Dev: all resource nodes refilled');
        } else if (arg === 'regen') {
          this.nodes.tick(arg2, 0);
          this.toast('Dev: regrowth advanced by ' + (arg2 / 60) + ' game hours (regrowing nodes only)');
        }
        this.afterInvChange();
        break;

      case 'dev-skill':
        this.skillBonus = arg;
        this.toast(arg === 0 ? 'Dev: skills back to normal' : 'Dev: all skills +' + arg + ' (temporary, not saved)');
        break;

      // ----- wildlife dev tools -----
      case 'wild-spawn': {
        if (!this.wildlife) break;
        const a = this.wildlife.spawnNear(arg);
        if (a) this.toast('Dev: a ' + a.sp.name.toLowerCase() + ' appeared nearby');
        else this.toast('Dev: no room or population limit reached');
        this.saveInv();
        break;
      }

      case 'wild-clear':
        if (!this.wildlife) break;
        this.closeMenu();
        this.wildlife.clear();
        this.saveInv();
        this.toast('Dev: all animals removed');
        break;

      case 'wild-reset':
        if (!this.wildlife) break;
        this.closeMenu();
        this.wildlife.clear();
        this.wildlife.refresh();
        this.wildlife.initialPopulation();
        this.saveInv();
        this.toast('Dev: wildlife reset. ' + this.wildlife.summary(), 4500);
        break;

      case 'wild-calm':
        if (!this.wildlife) break;
        this.wildlife.list.forEach((a) => { a.fear = 0; a.threat = null; });
        this.toast('Dev: all animals calmed');
        break;

      case 'wild-needs':
        if (!this.wildlife) break;
        this.wildlife.list.forEach((a) => {
          if (arg === 'hunger') a.hunger = 90;
          else if (arg === 'thirst') a.thirst = 90;
          else a.energy = 10;
          a.timer = 0;
        });
        this.toast('Dev: all animals made ' + (arg === 'tired' ? 'tired' : arg === 'hunger' ? 'hungry' : 'thirsty'));
        break;

      case 'wild-noise':
        if (!this.wildlife) break;
        this.wildlife.makeNoise(this.player.gx, this.player.gy, 2.5);
        this.toast('Dev: a loud noise! Animals nearby are startled.');
        break;

      case 'wild-debug':
        if (!this.wildlife) break;
        this.wildlife.debug = !this.wildlife.debug;
        this.toast('Dev: state labels ' + (this.wildlife.debug ? 'ON (all animals revealed)' : 'OFF'));
        break;

      case 'wild-info':
        if (this.wildlife) this.toast(this.wildlife.summary(), 5000);
        break;

      case 'env-weather':
        if (sim.environment.setWeather(arg, sim.clock.minutes)) {
          this.toast('Dev: weather set to ' + TLT.EnvConfig.WEATHER[arg].name + ' (blends in over ~45 game min)');
        }
        break;

      case 'env-skip': {
        sim.jumpToHour(arg);
        this.toast('Dev: time skipped to ' + sim.clock.label() + ' (needs not advanced, plants regrow)');
        this.saveSim();
        break;
      }

      case 'env-temp':
        sim.environment.devTemp = arg;
        sim.environment.snapTemp(sim.clock.minutes);
        this.toast(arg === 0 ? 'Dev: temperature back to normal' : 'Dev: temperature offset ' + (arg > 0 ? '+' : '') + arg + 'C');
        break;

      case 'env-ground':
        if (arg === 'soak') sim.environment.soak(); else sim.environment.dry();
        this.ground.update(sim.environment.wet);
        this.toast(arg === 'soak' ? 'Dev: ground soaked' : 'Dev: ground dried');
        break;

      case 'env-fx': {
        const q = TLT.EnvConfig.FX.quality === 'full' ? 'reduced' : 'full';
        TLT.EnvConfig.setQuality(q);
        this.toast('Weather effects: ' + q.toUpperCase());
        break;
      }

      case 'exit':
        this.menuResume = null;
        this.exitSim();
        return;
    }
    this.emitSnapshot();
  }

  showEnvInfo() {
    const e = this.sim.environment.snapshot(this.sim.clock.minutes);
    const b = TLT.Biomes.get(e.biomeId);
    let s = b.name + ': ' + b.desc + ' ' + e.weatherName + ', ' + Math.round(e.temp) + 'C (' + e.tempLabel +
      '). Visibility ' + e.visLabel + ' (about ' + Math.round(e.visibleTiles) + ' tiles). Ground: ' + e.groundLabel + '.';
    if (e.cold > 0.05) s += ' The cold wears you down.';
    if (e.heat > 0.05) s += ' The heat makes you thirsty.';
    this.toast(s, 5500);
  }

  // Save, then return to the Tribute summary
  exitSim() {
    this.queue.clear();
    this.scene.stop('UIScene');
    this.scene.stop('EnvFxScene');
    this.scene.start('SummaryScene');    // shutdown handler saves everything
  }

  // ---------- frame update ----------

  update(time, delta) {
    const sim = this.sim;
    if (this.tribute && !sim) return;      // simulation still loading

    let ms = delta;
    let eff = 1;

    if (sim) {
      sim.environment.biome = this.biomeAtPlayer();
      sim.setActivity(this.currentActivity());
      ms = sim.advance(delta);             // 0 while paused
      eff = sim.efficiency();
      this.afterSimStep(delta);
      this.applyWind(time);
      this.tickWorld(ms, time, delta);
    }

    // Without a simulation this is exactly the Phase 2 behavior
    if (!sim || ms > 0) {
      this.player.update(ms * eff);
      this.queue.update(ms, eff);
    }

    this.followSelection();

    const p = this.player;
    const status = p.working ? 'Working'
      : p.moving ? 'Walking'
      : p.hidden ? 'Hiding'
      : 'Idle';
    if (status !== this.registry.get('playerStatus')) {
      this.registry.set('playerStatus', status);
    }
  }

  // Regrowth and wildlife follow the simulation clock: nothing happens while paused
  tickWorld(ms, time, delta) {
    const m = this.sim.clock.minutes;
    let dt = 0;
    if (this.lastMin === null) this.lastMin = m;
    else { dt = m - this.lastMin; this.lastMin = m; }

    if (this.nodes && dt > 0) this.nodes.tick(dt, this.sim.environment.cur.rain);
    if (this.wildlife) this.wildlife.update(ms, Math.max(0, dt), time, delta);
  }

  // Trees and bushes sway with the wind
  applyWind(time) {
    const wind = this.sim.environment.cur.wind;
    const amp = TLT.EnvConfig.FX.swayDeg * wind;
    const speed = 700 - wind * 300;
    for (let i = 0; i < this.objects.length; i++) {
      const o = this.objects[i];
      if (!o.sprite) continue;
      const k = o.typeKey;
      if (k !== 'tree' && k !== 'bush' && k !== 'berry_bush' && k !== 'fruit_plant') continue;
      o.sprite.setAngle(amp > 0.05 ? Math.sin(time / speed + o.gx * 1.7) * amp : 0);
    }
  }

  afterSimStep(delta) {
    const sim = this.sim;
    const C = TLT.SimConfig;

    const alert = sim.takeAlert();
    if (alert) this.toast(alert);

    this.snapTimer += delta;
    if (this.snapTimer >= C.SNAPSHOT_MS) {
      this.snapTimer = 0;
      this.ground.update(sim.environment.wet);
      this.emitSnapshot();
    }

    if (sim.clock.speed > 0) {
      this.saveTimer += Math.min(delta, C.MAX_FRAME_MS);
      if (this.saveTimer >= C.AUTOSAVE_SECONDS * 1000) {
        this.saveTimer = 0;
        this.saveSim();
        this.saveInv();      // also stores regrowth progress and wildlife
      }
    }
  }

  toast(msg, hold) {
    this.game.events.emit('tlt-toast', msg, hold);
  }

  // Fits the whole arena into the area above the bottom panel
  layout() {
    const c = TLT.CONFIG;
    const w = this.scale.width;
    const h = this.scale.height;
    const viewH = h - TLT.Layout.panelHeight(h);

    const mapW = c.MAP_SIZE * c.TILE_W;
    const mapH = c.MAP_SIZE * c.TILE_H + c.EDGE_DEPTH;
    const margin = 24;

    const zoom = Math.min((w - margin) / mapW, (viewH - margin) / mapH);

    const cam = this.cameras.main;
    cam.setViewport(0, 0, w, viewH);
    cam.setZoom(Math.max(0.2, zoom));
    cam.centerOn(0, mapH / 2);

    // Menu position would be stale after a resize
    if (this.menuObject) this.closeMenu();
  }

  drawMap() {
    const c = TLT.CONFIG;
    const N = c.MAP_SIZE;
    const D = c.EDGE_DEPTH;
    const iso = (x, y) => TLT.Iso.toScreen(x, y);

    // Ground slab edges (front-left and front-right faces)
    const g = this.add.graphics().setDepth(-1001);
    const left = iso(0, N);
    const bottom = iso(N, N);
    const right = iso(N, 0);

    g.fillStyle(0x5a3b22, 1);
    g.fillPoints([
      { x: left.x, y: left.y },
      { x: bottom.x, y: bottom.y },
      { x: bottom.x, y: bottom.y + D },
      { x: left.x, y: left.y + D }
    ], true);

    g.fillStyle(0x432a17, 1);
    g.fillPoints([
      { x: bottom.x, y: bottom.y },
      { x: right.x, y: right.y },
      { x: right.x, y: right.y + D },
      { x: bottom.x, y: bottom.y + D }
    ], true);

    // Ground tiles: biome colours + wetness in simulation mode, original greens otherwise
    this.ground = new TLT.GroundLayer(this, !!this.tribute);
  }

  // Fixed test layout (random generation comes in a later phase).
  // In a simulation the two bushes are replaced by persistent berry-bush nodes,
  // and a lake, the resource nodes and a workbench are added.
  spawnObjects() {
    const sim = !!this.tribute;
    const layout = [
      ['river', 0, 2, { w: 1, h: 8 }],
      ['tree', 3, 3],
      ['tree', 9, 2],
      ['tree', 8, 9]
    ];
    if (!sim) layout.push(['bush', 3, 6], ['bush', 7, 4]);
    layout.push(['rock', 6, 9], ['rock', 10, 5], ['woodpile', 5, 2]);

    this.objects = layout.map((e) => new TLT.WorldObject(this, e[0], e[1], e[2], e[3]));
    if (!sim) return;

    TLT.ResConfig.WATER.forEach((w) => {
      this.objects.push(new TLT.WorldObject(this, w.type, w.tx, w.ty, { w: w.w, h: w.h }));
    });

    // Every water source can fill an empty bottle
    this.objects.forEach((o) => {
      if (o.def.resource === 'water' && o.actions.indexOf('collect_water') < 0) {
        o.actions.push('collect_water');
        o.infoText = (ctx) => TLT.Gather.waterInfo(o, ctx);
      }
    });

    this.nodes = new TLT.NodeManager(this);
    this.nodes.spawnAll();

    const wb = TLT.CraftConfig.WORKBENCH;
    this.objects.push(new TLT.WorldObject(this, 'workbench', wb.tx, wb.ty));
  }

  // ---------- tap handling ----------

  onTap(pointer) {
    const cam = this.cameras.main;
    const ui = this.scene.get('UIScene');
    const hit = (ui && ui.ready) ? ui.hitTest(pointer.x, pointer.y) : null;

    // Tap on the open menu, inventory, crafting screen or overlay: their own buttons handle it
    if (hit === 'menu') return;

    // Tap on the bottom panel or other UI: close the menu, do nothing else
    if (hit === 'ui' || pointer.y >= cam.height) {
      if (this.menuObject) this.closeMenu();
      return;
    }

    const wp = cam.getWorldPoint(pointer.x, pointer.y);
    const grid = TLT.Iso.toGrid(wp.x, wp.y);

    const previous = this.menuObject;
    if (previous) this.closeMenu();

    // Tapped an animal, an object, a resource node or an item?
    const obj = this.pickObject(wp.x, wp.y, grid.x, grid.y);
    if (obj) {
      if (obj !== previous) this.openMenu(obj, pointer);
      return;
    }

    // A tap outside the menu only closes it
    if (previous) return;

    const N = TLT.CONFIG.MAP_SIZE;
    if (grid.x < 0 || grid.y < 0 || grid.x >= N || grid.y >= N) return;

    // Walking by hand cancels any queued actions
    if (this.queue.clear() > 0) this.toast('Queue cleared');

    const tx = Math.floor(grid.x) + 0.5;
    const ty = Math.floor(grid.y) + 0.5;
    this.player.setTarget(tx, ty);
    this.showMarker(tx, ty);
  }

  // Frontmost object under the tap (animals win over items, items over objects)
  pickObject(wx, wy, gx, gy) {
    let best = null;
    for (let i = 0; i < this.objects.length; i++) {
      const o = this.objects[i];
      if (!o.hitTest(wx, wy, gx, gy)) continue;
      if (!best) { best = o; continue; }
      const po = o.priority || 0;
      const pb = best.priority || 0;
      if (po > pb || (po === pb && o.depth > best.depth)) best = o;
    }
    return best;
  }

  // ---------- contextual menu ----------

  openMenu(obj, pointer) {
    const actions = obj.getAvailableActions(this.queue.ctx);
    if (actions.length === 0) {
      this.toast('Nothing to do with the ' + obj.name.toLowerCase() + ' right now.');
      return;
    }

    const cam = this.cameras.main;
    const view = cam.worldView;
    const sx = cam.width / view.width;
    const sy = cam.height / view.height;

    let anchor;
    if (obj.isFlat) {
      // Long objects (river): put the menu next to the finger
      anchor = { x: pointer.x, y: pointer.y, hw: 22 };
    } else {
      const a = obj.getAnchorWorld();
      anchor = {
        x: (a.x - view.x) * sx,
        y: (a.y - view.y) * sy,
        hw: a.hw * sx + 4
      };
    }

    this.menuObject = obj;
    this.showSelection(obj);
    // Items, resource nodes, water sources and animals describe themselves when tapped
    if (obj.infoText) this.toast(obj.infoText(this.queue.ctx), obj.isAnimal ? 5500 : 4500);
    this.game.events.emit('tlt-open-menu', {
      objectId: obj.id,
      name: obj.menuTitle || obj.name,
      actions: actions,
      anchor: anchor
    });
  }

  closeMenu() {
    this.menuObject = null;
    this.clearSelection();
    this.game.events.emit('tlt-close-menu');
  }

  onChooseAction(objectId, actionId) {
    const obj = this.objects.find((o) => o.id === objectId);
    this.closeMenu();
    if (!obj) return;

    const result = this.queue.enqueue(obj, actionId);
    if (!result.ok) this.toast(result.reason);
  }

  onCancelJob(jobId) {
    this.queue.cancelJob(jobId);
  }

  onCancelAll() {
    if (this.queue.clear() > 0) this.toast('Queue cleared');
  }

  // ---------- visual feedback ----------

  // Pulsing outline around the selected object's tiles (a ring that follows an animal)
  showSelection(obj) {
    this.clearSelection();

    if (obj.isAnimal) {
      const ring = this.add.graphics().setDepth(-998);
      ring.lineStyle(3, 0xffe9a0, 1);
      ring.strokeEllipse(0, 0, 46, 22);
      this.selection = ring;
      this.selectionFollow = obj;
      this.followSelection();
      this.tweens.add({ targets: ring, alpha: { from: 1, to: 0.35 }, duration: 450, yoyo: true, repeat: -1 });
      return;
    }

    const iso = (x, y) => TLT.Iso.toScreen(x, y);
    const pts = [
      iso(obj.gx, obj.gy),
      iso(obj.gx + obj.w, obj.gy),
      iso(obj.gx + obj.w, obj.gy + obj.h),
      iso(obj.gx, obj.gy + obj.h)
    ];

    const g = this.add.graphics().setDepth(-998);
    g.lineStyle(3, 0xffe9a0, 1);
    g.strokePoints(pts, true);
    this.selection = g;

    this.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0.35 },
      duration: 450,
      yoyo: true,
      repeat: -1
    });
  }

  followSelection() {
    const o = this.selectionFollow;
    if (!o || !this.selection) return;
    if (o.removed) { this.closeMenu(); return; }
    const p = TLT.Iso.toScreen(o.gx, o.gy);
    this.selection.setPosition(Math.round(p.x), Math.round(p.y) + 2);
  }

  clearSelection() {
    this.selectionFollow = null;
    if (!this.selection) return;
    this.tweens.killTweensOf(this.selection);
    this.selection.destroy();
    this.selection = null;
  }

  // Tile outline that fades out where the player tapped
  showMarker(gx, gy) {
    const c = TLT.CONFIG;
    const p = TLT.Iso.toScreen(gx, gy);
    const hw = c.TILE_W / 2;
    const hh = c.TILE_H / 2;

    if (this.marker) {
      this.tweens.killTweensOf(this.marker);
      this.marker.destroy();
      this.marker = null;
    }

    const m = this.add.graphics({ x: p.x, y: p.y }).setDepth(-999);
    m.lineStyle(2, 0xffe9a0, 1);
    m.strokePoints([
      { x: 0, y: -hh },
      { x: hw, y: 0 },
      { x: 0, y: hh },
      { x: -hw, y: 0 }
    ], true);
    this.marker = m;

    this.tweens.add({
      targets: m,
      alpha: { from: 1, to: 0 },
      duration: 700,
      onComplete: () => {
        if (this.marker === m) this.marker = null;
        m.destroy();
      }
    });
  }
};