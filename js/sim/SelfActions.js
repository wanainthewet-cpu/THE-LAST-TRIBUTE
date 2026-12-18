window.TLT = window.TLT || {};

// Actions the character performs on itself (no world object).
// They run through the same TLT.ActionQueue as object actions.
//   durationMin : game minutes the action takes
//   activity    : which activity rate set the needs use while it runs
//   still       : true = no working bob animation
//   available(ctx, data) / stock(ctx, data) / run(ctx, data)
//   data        : optional { defId } to use one specific item
TLT.SelfActions = (function () {
  // The inventory stack to consume: a specific item, or the strongest one
  function pickItem(ctx, data, prop) {
    const inv = ctx.inventory;
    if (!inv) return null;
    if (data && data.defId) {
      const d = TLT.Items.get(data.defId);
      if (!d || !(d.props[prop] > 0)) return null;
      return inv.findByDef(data.defId);
    }
    return inv.bestForProp(prop);
  }

  function countFor(ctx, data, prop) {
    const inv = ctx.inventory;
    if (!inv) return 0;
    if (data && data.defId) return inv.count(data.defId);
    return inv.sumProp(prop);
  }

  // Builds Eat / Drink: consumes one real item, then relieves a need
  function consumable(o) {
    return {
      label: o.label,
      queueLabel: o.label === 'Drink' ? 'Drink Water' : o.label,
      verb: o.verb,
      durationMin: o.minutes,
      activity: 'idle',
      repeatable: true,
      unavailableReason: o.none,
      available: function (ctx, data) { return !!pickItem(ctx, data, o.prop); },
      stock: function (ctx, data) { return countFor(ctx, data, o.prop); },
      run: function (ctx, data) {
        const it = pickItem(ctx, data, o.prop);
        if (!it || !ctx.sim) return { message: o.none, popup: o.nonePopup };
        const def = TLT.Items.get(it.defId);
        if (ctx.inventory.remove(it.iid, 1) < 1) return { message: o.none, popup: o.nonePopup };
        ctx.sim.relieve(o.need, def.props[o.prop]);

        // A used container leaves its empty version behind (one in, one out)
        let extra = '';
        if (def.props.leaves && TLT.Items.has(def.props.leaves)) {
          ctx.inventory.add(def.props.leaves, 1, Infinity);
          extra = ' You keep the empty ' + TLT.Items.get(def.props.leaves).name.toLowerCase() + '.';
        }
        if (ctx.inventoryChanged) ctx.inventoryChanged();
        return { message: o.done.replace('{i}', def.name) + extra, popup: o.popup };
      }
    };
  }

  return {
    eat: consumable({
      label: 'Eat', verb: 'Eating', minutes: 15, prop: 'hunger', need: 'hunger',
      none: 'No food in your pack.', nonePopup: 'No food',
      done: 'You eat {i}. Hunger eased.', popup: 'Fed'
    }),

    drink_water: consumable({
      label: 'Drink', verb: 'Drinking', minutes: 5, prop: 'thirst', need: 'thirst',
      none: 'No drink in your pack.', nonePopup: 'No water',
      done: 'You drink {i}. Thirst eased.', popup: 'Hydrated'
    }),

    rest: {
      label: 'Rest',
      queueLabel: 'Rest',
      verb: 'Resting',
      durationMin: 60,
      activity: 'resting',
      still: true,
      repeatable: true,
      conflicts: ['sleep'],
      run: function () {
        return { message: 'You feel a little more rested.', popup: 'Rested' };
      }
    },

    sleep: {
      label: 'Sleep',
      queueLabel: 'Sleep',
      verb: 'Sleeping',
      durationMin: 360,
      activity: 'sleeping',
      still: true,
      repeatable: false,
      conflicts: ['rest'],
      run: function () {
        return { message: 'You wake up. Energy restored.', popup: 'Awake' };
      }
    }
  };
})();