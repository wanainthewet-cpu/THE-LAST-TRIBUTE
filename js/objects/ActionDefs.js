window.TLT = window.TLT || {};

// Every action the player can perform on a world object.
//   label / queueLabel : text in the menu / in the queue ({o} = object name)
//   verb               : shown above the character while working
//   duration           : seconds spent performing the action
//   repeatable         : may be queued several times on the same object
//   available(obj,ctx) : optional; false hides the action from the menu
//   precheck(obj,ctx)  : optional; returns a message if it cannot be queued
//   stock(obj)         : optional; how many more times it can be done
//   run(obj, ctx)      : applies the effect, returns { message, popup }
TLT.ActionDefs = (function () {
  const pick = function (arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  };

  // Can at least one unit of this item be carried?
  const carryCheck = function (ctx, defId, qty) {
    if (!ctx.inventory) return null;
    return ctx.carryReason ? ctx.carryReason(defId, qty) : null;
  };

  const pickupPrecheck = function (obj, ctx, qty) {
    if (!ctx.inventory) return 'Items can only be carried inside a Tribute simulation.';
    if (obj.removed) return 'That item is already gone.';
    return carryCheck(ctx, obj.defId, qty || obj.qty);
  };

  return {
    inspect: {
      label: 'Inspect',
      queueLabel: 'Inspect {o}',
      verb: 'Inspecting',
      duration: 1.2,
      repeatable: false,
      run: function (obj) {
        return { message: obj.def.inspectText, popup: 'Inspected' };
      }
    },

    search: {
      label: 'Search',
      queueLabel: 'Search {o}',
      verb: 'Searching',
      duration: 2.2,
      repeatable: true,
      run: function (obj) {
        return { message: pick(obj.def.searchTexts), popup: 'Searched' };
      }
    },

    collect_berries: {
      label: 'Collect Berries',
      verb: 'Picking berries',
      duration: 2.4,
      repeatable: true,
      available: function (obj) { return obj.state.berries > 0; },
      stock: function (obj) { return obj.state.berries; },
      precheck: function (obj, ctx) { return carryCheck(ctx, 'wild_berries', 1); },
      run: function (obj, ctx) {
        if (ctx.inventory && ctx.giveItem) {
          const r = ctx.giveItem('wild_berries', 3);
          if (r.added <= 0) return { message: r.reason, popup: 'Too heavy' };
          obj.state.berries -= 1;
          return {
            message: 'You collected ' + r.added + ' Wild Berries.' + (r.added < 3 ? ' ' + r.reason : ''),
            popup: '+' + r.added + ' Berries'
          };
        }
        obj.state.berries -= 1;
        ctx.addResource('berries', 3);
        return { message: 'You collected 3 berries. (test reward)', popup: '+3 Berries' };
      }
    },

    collect_wood: {
      label: 'Collect Wood',
      verb: 'Gathering wood',
      duration: 2.4,
      repeatable: true,
      available: function (obj) { return obj.state.wood > 0; },
      stock: function (obj) { return obj.state.wood; },
      precheck: function (obj, ctx) { return carryCheck(ctx, 'firewood', 1); },
      run: function (obj, ctx) {
        if (ctx.inventory && ctx.giveItem) {
          const r = ctx.giveItem('firewood', 2);
          if (r.added <= 0) return { message: r.reason, popup: 'Too heavy' };
          obj.state.wood -= 1;
          return {
            message: 'You collected ' + r.added + ' Firewood.' + (r.added < 2 ? ' ' + r.reason : ''),
            popup: '+' + r.added + ' Wood'
          };
        }
        obj.state.wood -= 1;
        ctx.addResource('wood', 2);
        return { message: 'You collected 2 wood. (test reward)', popup: '+2 Wood' };
      }
    },

    hide: {
      label: 'Hide',
      queueLabel: 'Hide in {o}',
      verb: 'Hiding',
      duration: 1.0,
      repeatable: false,
      available: function (obj, ctx) {
        return !(ctx.player.hidden && ctx.player.hiddenIn === obj.id);
      },
      run: function (obj, ctx) {
        ctx.player.setHidden(true, obj.id);
        return { message: 'You hide in the ' + obj.name.toLowerCase() + '. Move to come out.', popup: 'Hidden' };
      }
    },

    drink: {
      label: 'Drink',
      queueLabel: 'Drink Water',
      verb: 'Drinking',
      duration: 2.0,
      repeatable: true,
      run: function (obj, ctx) {
        if (ctx && ctx.sim) {
          ctx.sim.relieve('thirst', TLT.SimConfig.ACTIONS.riverThirst);
          return { message: 'You drink cool river water. Thirst eased.', popup: 'Refreshed' };
        }
        return { message: 'You drink cool river water. Refreshing!', popup: 'Refreshed' };
      }
    },

    fish: {
      label: 'Fish',
      queueLabel: 'Fish in River',
      verb: 'Fishing',
      duration: 3.0,
      repeatable: true,
      run: function () {
        return { message: 'You sit by the river and fish for a while. (test)', popup: 'Fished' };
      }
    },

    // ----- items lying in the world (TLT.WorldItem) -----

    pickup: {
      label: 'Pick Up',
      queueLabel: 'Pick Up {o}',
      verb: 'Picking up',
      duration: 0.8,
      repeatable: false,
      available: function (obj) { return !!obj.isItem && !obj.removed; },
      precheck: function (obj, ctx) { return pickupPrecheck(obj, ctx, 0); },
      run: function (obj, ctx) {
        if (!ctx.pickupItem) return { message: 'You cannot carry items here.', popup: 'No pack' };
        return ctx.pickupItem(obj, 0);
      }
    },

    pickup_one: {
      label: 'Pick Up 1',
      queueLabel: 'Pick Up 1 {o}',
      verb: 'Picking up',
      duration: 0.8,
      repeatable: false,
      available: function (obj) { return !!obj.isItem && !obj.removed && obj.qty > 1; },
      precheck: function (obj, ctx) { return pickupPrecheck(obj, ctx, 1); },
      run: function (obj, ctx) {
        if (!ctx.pickupItem) return { message: 'You cannot carry items here.', popup: 'No pack' };
        return ctx.pickupItem(obj, 1);
      }
    }
  };
})();