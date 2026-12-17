window.TLT = window.TLT || {};

// Actions the character performs on itself (no world object).
// They run through the same TLT.ActionQueue as object actions.
//   durationMin : game minutes the action takes
//   activity    : which activity rate set the needs use while it runs
//   still       : true = no working bob animation
//   available(ctx) / stock(ctx) / conflicts / run(ctx) as in ActionDefs
TLT.SelfActions = {
  eat: {
    label: 'Eat',
    queueLabel: 'Eat',
    verb: 'Eating',
    durationMin: 15,
    activity: 'idle',
    repeatable: true,
    unavailableReason: 'No food left. Open MENU and tap +SUPPLIES.',
    available: function (ctx) { return !!ctx.sim && ctx.sim.supplies.food > 0; },
    stock: function (ctx) { return ctx.sim ? ctx.sim.supplies.food : 0; },
    run: function (ctx) {
      if (!ctx.sim || !ctx.sim.eat()) return { message: 'No food left.', popup: 'No food' };
      return { message: 'You eat a ration. Hunger eased.', popup: 'Fed' };
    }
  },

  drink_water: {
    label: 'Drink',
    queueLabel: 'Drink Water',
    verb: 'Drinking',
    durationMin: 5,
    activity: 'idle',
    repeatable: true,
    unavailableReason: 'No water left. Open MENU and tap +SUPPLIES.',
    available: function (ctx) { return !!ctx.sim && ctx.sim.supplies.water > 0; },
    stock: function (ctx) { return ctx.sim ? ctx.sim.supplies.water : 0; },
    run: function (ctx) {
      if (!ctx.sim || !ctx.sim.drink()) return { message: 'No water left.', popup: 'No water' };
      return { message: 'You drink a flask of water. Thirst eased.', popup: 'Hydrated' };
    }
  },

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