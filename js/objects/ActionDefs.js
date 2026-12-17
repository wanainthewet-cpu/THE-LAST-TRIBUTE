window.TLT = window.TLT || {};

// Every action the player can perform on a world object.
//   label / queueLabel : text in the menu / in the queue ({o} = object name)
//   verb               : shown above the character while working
//   duration           : seconds spent performing the action
//   repeatable         : may be queued several times on the same object
//   available(obj,ctx) : optional; false hides the action from the menu
//   stock(obj)         : optional; how many more times it can be done
//   run(obj, ctx)      : applies the effect, returns { message, popup }
TLT.ActionDefs = (function () {
  const pick = function (arr) {
    return arr[Math.floor(Math.random() * arr.length)];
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
      run: function (obj, ctx) {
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
      run: function (obj, ctx) {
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
    }
  };
})();