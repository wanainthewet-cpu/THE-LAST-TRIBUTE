window.TLT = window.TLT || {};

// A gatherable world object with limited, regenerating quantity.
// It is a WorldObject, so taps, menus and the action queue work unchanged.
TLT.ResourceNode = class ResourceNode extends TLT.WorldObject {
  constructor(scene, spec) {
    super(scene, spec.type, spec.tx, spec.ty);
    this.nodeId = spec.id;
    this.id = 'node_' + spec.id;
    this.res = TLT.Resources.get(this.def.resource);
    this.node = { qty: this.res.maxQty, cd: 0, prog: 0 };   // qty, delay left, regrowth progress
    this.refreshVisual();
  }

  get menuTitle() { return this.name + ' ' + this.node.qty + '/' + this.res.maxQty; }

  infoText(ctx) { return TLT.Gather.nodeInfo(this, ctx); }

  inspectMessage() {
    const n = this.node;
    const base = this.def.inspectText;
    if (n.qty > 0) return base + ' ' + n.qty + '/' + this.res.maxQty + ' left.';
    return this.name + ' is depleted. ' + (this.res.regen ? 'It may grow back in time.' : 'It will not grow back.');
  }

  // Gatherer removed n units
  take(n) {
    this.node.qty = Math.max(0, this.node.qty - n);
    if (this.res.regen) this.node.cd = this.res.regen.delayMin;
  }

  // Advance regrowth by dt game minutes. Returns true if the quantity changed.
  tick(dt, rain) {
    const r = this.res.regen;
    const n = this.node;
    const max = this.res.maxQty;
    if (!r || n.qty >= max) return false;

    let t = dt;
    if (n.cd > 0) {
      const u = Math.min(n.cd, t);
      n.cd -= u;
      t -= u;
    }
    if (t <= 0) return false;
    if (r.rainBoost) t *= 1 + TLT.ResConfig.REGEN_RAIN_BOOST * (rain || 0);

    n.prog += t;
    let changed = false;
    while (n.prog >= r.everyMin && n.qty < max) {
      n.prog -= r.everyMin;
      n.qty = Math.min(max, n.qty + r.amount);
      changed = true;
    }
    if (n.qty >= max) { n.prog = 0; n.cd = 0; }
    return changed;
  }

  // Safe load of a saved record (missing or damaged data means full)
  applySaved(rec) {
    const max = this.res.maxQty;
    const num = function (v) { return (typeof v === 'number' && isFinite(v) && v >= 0) ? v : 0; };
    if (!rec) {
      this.node = { qty: max, cd: 0, prog: 0 };
    } else {
      let q = Math.floor(Number(rec.qty));
      if (!(q >= 0)) q = max;
      q = Math.min(max, q);
      this.node = { qty: q, cd: num(rec.cd), prog: num(rec.prog) };
      if (q >= max) { this.node.cd = 0; this.node.prog = 0; }
    }
    this.refreshVisual();
  }
};

// Owns every resource node of the running simulation.
TLT.NodeManager = class NodeManager {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
  }

  // Creates the nodes from the fixed layout (only on suitable biomes)
  spawnAll() {
    const seen = {};
    TLT.ResConfig.NODES.forEach((spec) => {
      const def = TLT.ObjectTypes[spec.type];
      if (!def || !def.resource || seen[spec.id]) {
        console.warn('Skipped node:', spec.id);
        return;
      }
      const res = TLT.Resources.get(def.resource);
      const biome = TLT.Biomes.at(spec.tx, spec.ty);
      if (res.biomes.length && res.biomes.indexOf(biome) < 0) {
        console.warn('Node ' + spec.id + ' is not on a suitable biome (' + biome + ')');
        return;
      }
      seen[spec.id] = true;
      const n = new TLT.ResourceNode(this.scene, spec);
      this.list.push(n);
      this.scene.objects.push(n);
    });
  }

  // records: saved array, or null for all-full
  load(records) {
    const by = {};
    (Array.isArray(records) ? records : []).forEach(function (r) {
      if (r && typeof r.id === 'string') by[r.id] = r;
    });
    this.list.forEach(function (n) { n.applySaved(by[n.nodeId]); });
  }

  toRecords() {
    const r2 = function (v) { return Math.round(v * 100) / 100; };
    return this.list.map(function (n) {
      return { id: n.nodeId, qty: n.node.qty, cd: r2(n.node.cd), prog: r2(n.node.prog) };
    });
  }

  tick(dt, rain) {
    this.list.forEach(function (n) {
      if (n.tick(dt, rain)) n.refreshVisual();
    });
  }

  depleteAll() {
    this.list.forEach(function (n) {
      n.node.qty = 0;
      n.node.cd = n.res.regen ? n.res.regen.delayMin : 0;
      n.node.prog = 0;
      n.refreshVisual();
    });
  }

  refillAll() {
    this.list.forEach(function (n) { n.applySaved(null); });
  }
};