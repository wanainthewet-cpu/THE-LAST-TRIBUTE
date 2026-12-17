window.TLT = window.TLT || {};

// Runs a list of jobs one at a time: walk to the object, perform the
// action, show feedback, then continue with the next job.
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

    // Context passed to action definitions
    this.ctx = {
      scene: scene,
      player: player,
      addResource: function (key, amount) {
        scene.registry.set(key, (scene.registry.get(key) || 0) + amount);
      }
    };
  }

  // ---------- helpers ----------

  toast(msg) {
    this.scene.game.events.emit('tlt-toast', msg);
  }

  queueText(job) {
    const def = TLT.ActionDefs[job.actionId];
    return (def.queueLabel || def.label).replace('{o}', job.obj.name);
  }

  // Rows shown in the UI queue panel
  getRows() {
    const rows = [];
    for (let i = 0; i < this.jobs.length; i++) {
      const job = this.jobs[i];
      let needsWalk;

      if (i === 0) {
        needsWalk = (this.phase === null)
          ? !job.obj.inRange(this.player.gx, this.player.gy)
          : this.phase === 'walk';
      } else {
        needsWalk = this.jobs[i - 1].obj !== job.obj;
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
    }
    return rows;
  }

  emitChange() {
    this.scene.game.events.emit('tlt-queue-changed', this.getRows());
  }

  // ---------- public API ----------

  enqueue(obj, actionId) {
    const def = TLT.ActionDefs[actionId];
    if (!def || obj.actions.indexOf(actionId) === -1) {
      return { ok: false, reason: 'That is not possible here.' };
    }
    if (this.jobs.length >= this.maxJobs) {
      return { ok: false, reason: 'Queue is full (max ' + this.maxJobs + ').' };
    }
    if (!obj.isActionAvailable(actionId, this.ctx)) {
      return { ok: false, reason: def.label + ' is not available right now.' };
    }

    const same = this.jobs.filter(function (j) {
      return j.obj === obj && j.actionId === actionId;
    }).length;

    if (same > 0 && !def.repeatable) {
      return { ok: false, reason: def.label + ' is already queued.' };
    }
    if (def.stock && same >= def.stock(obj)) {
      return { ok: false, reason: 'Not enough left for another ' + def.label + '.' };
    }

    const wasBusy = this.jobs.length > 0;
    const job = { id: this.nextJobId++, obj: obj, actionId: actionId };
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
    this.phase = null;
    this.timer = 0;
    this.jobs = [];
    this.emitChange();
    return n;
  }

  // ---------- per-frame update ----------

  update(delta) {
    if (this.jobs.length === 0) return;
    const job = this.jobs[0];

    if (this.phase === null) {
      this.beginJob(job);
    } else if (this.phase === 'walk') {
      if (!this.player.moving) this.beginAct(job);
    } else if (this.phase === 'act') {
      this.timer += delta / 1000;
      this.updateFx(Math.min(1, this.timer / this.duration));
      if (this.timer >= this.duration) this.finishJob(job);
    }
  }

  beginJob(job) {
    const obj = job.obj;

    if (!obj.isActionAvailable(job.actionId, this.ctx)) {
      this.toast('Skipped: ' + this.queueText(job) + ' (not available anymore)');
      this.jobs.shift();
      this.phase = null;
      this.emitChange();
      return;
    }

    if (obj.inRange(this.player.gx, this.player.gy)) {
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
    const def = TLT.ActionDefs[job.actionId];

    if (!obj.isActionAvailable(job.actionId, this.ctx)) {
      this.toast('Skipped: ' + this.queueText(job) + ' (not available anymore)');
      this.jobs.shift();
      this.phase = null;
      this.emitChange();
      return;
    }

    const n = obj.nearestPoint(this.player.gx, this.player.gy);
    this.player.faceTowards(n.x, n.y);
    this.player.setWorking(true);

    this.phase = 'act';
    this.timer = 0;
    this.duration = def.duration;
    this.createFx(def.verb + '...');
    this.updateFx(0);
    this.emitChange();
  }

  finishJob(job) {
    const def = TLT.ActionDefs[job.actionId];
    let result;

    try {
      result = def.run(job.obj, this.ctx) || {};
    } catch (e) {
      console.error(e);
      result = { message: 'Something went wrong.' };
    }

    job.obj.refreshVisual();
    this.endCurrent();

    this.popup(result.popup || 'Done');
    this.toast(result.message || (def.label + ' complete.'));
    this.emitChange();
  }

  // Removes the current (first) job and resets the work state
  endCurrent() {
    this.destroyFx();
    this.player.setWorking(false);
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
    const by = Math.round(p.y) - 56;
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
    const t = this.scene.add.text(Math.round(p.x), Math.round(p.y) - 50, text, {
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