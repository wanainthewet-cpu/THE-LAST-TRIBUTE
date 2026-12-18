window.TLT = window.TLT || {};

// Runs a list of jobs one at a time: walk to the object (if any), perform the
// action, show feedback, then continue with the next job.
// A job with obj === null is a self-action from TLT.SelfActions.
TLT.ActionQueue = class ActionQueue {
  constructor(scene, player) {
    this.scene = scene;
    this.player = player;
    this.jobs = [];
    this.maxJobs = 4;
    this.nextJobId = 1;
    this.phase = null;        // null (not started) | 'walk' | 'act'
    this.timer = 0;
    this.duration = 0;
    this.fxBar = null;
    this.fxLabel = null;
    this.selfActivity = null; // activity name while a self-action runs

    // Context passed to action definitions. GameScene fills in the rest
    // (sim, inventory, capacity, skill, env, carryReason, giveItem,
    //  pickupItem, inventoryChanged).
    this.ctx = {
      scene: scene,
      player: player,
      sim: null,
      inventory: null,
      addResource: function (key, amount) {
        scene.registry.set(key, (scene.registry.get(key) || 0) + amount);
      }
    };
  }

  // ---------- helpers ----------

  defOf(actionId) {
    return TLT.ActionDefs[actionId] || TLT.SelfActions[actionId] || null;
  }

  toast(msg) {
    this.scene.game.events.emit('tlt-toast', msg);
  }

  queueText(job) {
    const def = this.defOf(job.actionId);
    return (def.queueLabel || def.label).replace('{o}', job.obj ? job.obj.name : '');
  }

  isJobAvailable(job) {
    const def = this.defOf(job.actionId);
    if (!job.obj) return !def.available || def.available(this.ctx, job.data);
    return job.obj.isActionAvailable(job.actionId, this.ctx);
  }

  // Rows shown in the UI queue panel
  getRows() {
    const rows = [];
    let lastObj = null;

    for (let i = 0; i < this.jobs.length; i++) {
      const job = this.jobs[i];
      let needsWalk = false;

      if (job.obj) {
        if (i === 0) {
          needsWalk = (this.phase === null)
            ? !job.obj.inRange(this.player.gx, this.player.gy)
            : this.phase === 'walk';
        } else {
          needsWalk = lastObj !== job.obj;
        }
      }

      let first = true;
      if (needsWalk) {
        rows.push({
          jobId: job.id,
          text: 'Walk to ' + job.obj.name,
          state: i === 0 ? 'current' : 'queued',
          cancel: true
        });
        first = false;
      }
      rows.push({
        jobId: job.id,
        text: this.queueText(job),
        state: (i === 0 && !needsWalk) ? 'current' : 'queued',
        cancel: first
      });

      if (job.obj) lastObj = job.obj;
    }
    return rows;
  }

  emitChange() {
    this.scene.game.events.emit('tlt-queue-changed', this.getRows());
  }

  // ---------- public API ----------

  // obj = null queues a self-action (Eat, Drink, Rest, Sleep)
  // data = optional extra info, e.g. { defId } for Eat/Drink of one item
  enqueue(obj, actionId, data) {
    data = data || null;
    const def = this.defOf(actionId);
    const self = !obj;

    if (!def) return { ok: false, reason: 'That is not possible here.' };
    if (self) {
      if (!TLT.SelfActions[actionId]) return { ok: false, reason: 'That is not possible here.' };
      if (!this.ctx.sim) return { ok: false, reason: 'The simulation is not ready yet.' };
    } else if (obj.actions.indexOf(actionId) === -1) {
      return { ok: false, reason: 'That is not possible here.' };
    }

    if (this.jobs.length >= this.maxJobs) {
      return { ok: false, reason: 'Queue is full (max ' + this.maxJobs + ').' };
    }

    if (self) {
      if (def.available && !def.available(this.ctx, data)) {
        return { ok: false, reason: def.unavailableReason || (def.label + ' is not available right now.') };
      }
    } else {
      if (!obj.isActionAvailable(actionId, this.ctx)) {
        return { ok: false, reason: def.label + ' is not available right now.' };
      }
      if (def.precheck) {
        const why = def.precheck(obj, this.ctx);
        if (why) return { ok: false, reason: why };
      }
    }

    const wanted = (data && data.defId) || null;
    const same = this.jobs.filter(function (j) {
      return j.obj === obj && j.actionId === actionId && ((j.data && j.data.defId) || null) === wanted;
    }).length;

    if (same > 0 && !def.repeatable) {
      return { ok: false, reason: def.label + ' is already queued.' };
    }
    if (def.stock && same >= (self ? def.stock(this.ctx, data) : def.stock(obj, this.ctx))) {
      return { ok: false, reason: 'Not enough left for another ' + def.label + '.' };
    }
    if (def.conflicts) {
      const clash = this.jobs.find(function (j) {
        return !j.obj && def.conflicts.indexOf(j.actionId) > -1;
      });
      if (clash) {
        return { ok: false, reason: def.label + ' conflicts with the queued ' + this.defOf(clash.actionId).label + '.' };
      }
    }

    const wasBusy = this.jobs.length > 0;
    const job = { id: this.nextJobId++, obj: obj, actionId: actionId, data: data };
    this.jobs.push(job);

    if (wasBusy) this.toast('Queued: ' + this.queueText(job));
    this.emitChange();
    return { ok: true };
  }

  cancelJob(jobId) {
    const idx = this.jobs.findIndex(function (j) { return j.id === jobId; });
    if (idx === -1) return;

    const job = this.jobs[idx];
    if (idx === 0) {
      if (this.phase === 'walk') this.player.stop();
      this.endCurrent();
    } else {
      this.jobs.splice(idx, 1);
    }

    this.toast('Cancelled: ' + this.queueText(job));
    this.emitChange();
  }

  // Cancels everything. Returns how many jobs were removed.
  clear() {
    const n = this.jobs.length;
    if (n === 0) return 0;

    if (this.phase === 'walk') this.player.stop();
    this.destroyFx();
    this.player.setWorking(false);
    this.selfActivity = null;
    this.phase = null;
    this.timer = 0;
    this.jobs = [];
    this.emitChange();
    return n;
  }

  // ---------- per-frame update ----------
  // delta: speed-scaled milliseconds. eff: efficiency (object actions only).

  update(delta, eff) {
    if (this.jobs.length === 0) return;
    const job = this.jobs[0];

    if (this.phase === null) {
      this.beginJob(job);
    } else if (this.phase === 'walk') {
      if (!this.player.moving) this.beginAct(job);
    } else if (this.phase === 'act') {
      const rate = (job.obj && eff !== undefined) ? eff : 1;
      this.timer += delta / 1000 * rate;
      this.updateFx(Math.min(1, this.timer / this.duration));
      if (this.timer >= this.duration) this.finishJob(job);
    }
  }

  skipCurrent(job) {
    this.toast('Skipped: ' + this.queueText(job) + ' (not available anymore)');
    this.jobs.shift();
    this.phase = null;
    this.emitChange();
  }

  beginJob(job) {
    const obj = job.obj;

    if (!this.isJobAvailable(job)) {
      this.skipCurrent(job);
      return;
    }

    if (!obj || obj.inRange(this.player.gx, this.player.gy)) {
      this.beginAct(job);
      return;
    }

    const stand = obj.getInteractionPoint(this.player.gx, this.player.gy);
    this.player.setTarget(stand.x, stand.y);
    this.phase = 'walk';
    this.emitChange();
  }

  beginAct(job) {
    const obj = job.obj;
    const def = this.defOf(job.actionId);

    if (!this.isJobAvailable(job)) {
      this.skipCurrent(job);
      return;
    }

    if (obj) {
      const n = obj.nearestPoint(this.player.gx, this.player.gy);
      this.player.faceTowards(n.x, n.y);
      this.selfActivity = null;
    } else {
      this.selfActivity = def.activity || 'idle';
    }
    this.player.setWorking(!def.still);

    // Game minutes the action takes. durationFor lets an action depend on
    // skill, weather and time of day (used by gathering).
    let mins = def.durationMin || 0;
    if (def.durationFor) mins = def.durationFor(obj, this.ctx) || mins;

    this.phase = 'act';
    this.timer = 0;
    this.duration = mins ? mins / TLT.SimConfig.MINUTES_PER_SECOND : def.duration;
    this.createFx(def.verb + '...');
    this.updateFx(0);
    this.emitChange();
  }

  finishJob(job) {
    const def = this.defOf(job.actionId);
    let result;

    try {
      result = (job.obj ? def.run(job.obj, this.ctx) : def.run(this.ctx, job.data)) || {};
    } catch (e) {
      console.error(e);
      result = { message: 'Something went wrong.' };
    }

    if (job.obj) job.obj.refreshVisual();
    this.endCurrent();

    this.popup(result.popup || 'Done');
    this.toast(result.message || (def.label + ' complete.'));
    this.emitChange();
    this.scene.game.events.emit('tlt-job-done', job.actionId);
  }

  // Removes the current (first) job and resets the work state
  endCurrent() {
    this.destroyFx();
    this.player.setWorking(false);
    this.selfActivity = null;
    this.phase = null;
    this.timer = 0;
    this.jobs.shift();
  }

  // ---------- world-space feedback ----------

  createFx(label) {
    this.destroyFx();
    this.fxBar = this.scene.add.graphics().setDepth(100000);
    this.fxLabel = this.scene.add.text(0, 0, label, {
      fontFamily: '"Courier New", monospace',
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 4
    }).setOrigin(0.5, 1).setDepth(100000);
  }

  updateFx(progress) {
    if (!this.fxBar) return;
    const p = TLT.Iso.toScreen(this.player.gx, this.player.gy);
    const x = Math.round(p.x);
    const by = Math.round(p.y) - this.player.headY;
    const w = 40;
    const h = 6;

    this.fxBar.clear();
    this.fxBar.fillStyle(0x000000, 0.75);
    this.fxBar.fillRect(x - w / 2 - 2, by - 2, w + 4, h + 4);
    this.fxBar.fillStyle(0x6ec96a, 1);
    this.fxBar.fillRect(x - w / 2, by, Math.round(w * progress), h);
    this.fxLabel.setPosition(x, by - 4);
  }

  destroyFx() {
    if (this.fxBar) { this.fxBar.destroy(); this.fxBar = null; }
    if (this.fxLabel) { this.fxLabel.destroy(); this.fxLabel = null; }
  }

  // Floating text above the character when an action completes
  popup(text) {
    const p = TLT.Iso.toScreen(this.player.gx, this.player.gy);
    const t = this.scene.add.text(Math.round(p.x), Math.round(p.y) - this.player.headY + 6, text, {
      fontFamily: '"Courier New", monospace',
      fontSize: '22px',
      fontStyle: 'bold',
      color: '#ffe9a0',
      stroke: '#000000',
      strokeThickness: 4
    }).setOrigin(0.5, 1).setDepth(100001);

    this.scene.tweens.add({
      targets: t,
      y: t.y - 36,
      alpha: 0,
      delay: 250,
      duration: 1200,
      onComplete: function () { t.destroy(); }
    });
  }
};