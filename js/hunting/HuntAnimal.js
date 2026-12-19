window.TLT = window.TLT || {};

// Wildlife with health, wounds and bleeding. Replaces TLT.Animal, so the existing
// TLT.Wildlife creates these automatically.
(function () {
  const Base = TLT.Animal;
  const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
  const H = function () { return TLT.HuntConfig; };

  class HuntAnimal extends Base {
    constructor(scene, mgr, rec) {
      super(scene, mgr, rec);          // note: super() draws once through render()
      const S = H().SPECIES[this.sp.id] || { hp: 20 };
      this.maxHp = S.hp;
      this.hp = Math.max(1, Math.min(S.hp, num(rec.hp, S.hp)));
      this.bleedMin = Math.max(0, num(rec.bleedMin, 0));
      this.bleedRate = Math.max(0, num(rec.bleedRate, 0));
      this.actions = ['observe', 'track_animal', 'attack'];
      this.dying = false;
      this.flash = 0;
      this._t = 0xffffff;
      this.cx = this.gx;
      this.cy = this.gy;
    }

    wounded() { return this.hp < this.maxHp * H().WOUND.wounded; }

    // ---------- injuries ----------

    // Returns 'killed' or 'wounded'
    hurt(dmg, sx, sy) {
      const B = H().BLEED;
      this.hp -= dmg;
      this.flash = 350;
      this.threat = { x: sx, y: sy };
      this.threatAge = 0;
      this.fear = 100;
      if (this.hp <= 0) { this.deathNote = 'hit'; this.die(); return 'killed'; }
      const frac = dmg / this.maxHp;
      if (frac >= B.minFrac) {
        this.bleedRate = B.rate;
        this.bleedMin = Math.max(this.bleedMin, B.baseMin + B.perFrac * frac);
      }
      this.startFlee(this.sp.ai.retreat === true);
      return 'wounded';
    }

    // A miss or a noise: it knows you are there and runs
    alert(x, y) {
      if (this.dying) return;
      this.threat = { x: x, y: y };
      this.threatAge = 0;
      this.fear = Math.max(this.fear, this.sp.ai.fleeAt + 10);
      this.startFlee(this.sp.ai.retreat === true);
    }

    // Flags the animal; TLT.Hunting turns it into remains outside the AI loop
    die() {
      if (this.dying) return;
      this.dying = true;
      this.hp = 0;
      const h = this.mgr.scene.hunting;
      if (h) h.pending.push(this);
    }

    tickHealth(dm) {
      const W = H().WOUND;
      if (this.bleedMin > 0) {
        const m = Math.min(dm, this.bleedMin);
        this.hp -= this.maxHp * this.bleedRate * m;
        this.bleedMin -= m;
        if (this.hp <= 0) { this.deathNote = 'bleed'; this.die(); }
      } else if (this.hp < this.maxHp) {
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * W.healPerHour * dm / 60);
      }
    }

    // ---------- AI hooks ----------

    think(dtMs) {
      if (this.dying) return;
      const dm = this.minAcc;                 // game minutes since the last think
      if (dm > 0) this.tickHealth(dm);
      if (this.dying) return;

      if (this.wounded()) {
        const A = this.sp.ai;
        if (this.state !== 'FLEE') {
          const hpFrac = this.hp / this.maxHp;
          const floor = A.cautionAt + 5 + (1 - hpFrac) * 0.5 * Math.max(0, A.fleeAt - A.cautionAt - 8);
          if (this.fear < floor) this.fear = floor;
        }
        if (A.curious) { this.stalkMs = 0; this.stalkCool = 60000; }   // hurt wolves stop shadowing you
      }
      super.think(dtMs);
    }

    speed(flying) {
      let v = super.speed(flying);
      if (this.wounded()) v *= Math.max(H().WOUND.speedMin, 0.5 + 0.5 * this.hp / this.maxHp);
      return v;
    }

    move(ms) {
      if (this.dying) return;
      super.move(ms);
      if (!this.wounded()) { this.cx = this.gx; this.cy = this.gy; return; }
      if (this.movedNow && !this.flyNow) {
        if (Math.hypot(this.gx - this.cx, this.gy - this.cy) >= H().CLUES.stepTiles) {
          this.cx = this.gx;
          this.cy = this.gy;
          const h = this.mgr.scene.hunting;
          if (h) h.addClue(this);
        }
      }
    }

    // ---------- drawing ----------

    render(time, delta, visTiles, reveal) {
      super.render(time, delta, visTiles, reveal);
      if (this.maxHp === undefined || !this.sprite) return;     // still inside super()
      if (this.flash > 0) this.flash -= Math.min(delta || 16, 100);
      const t = this.flash > 0 ? 0xff5050 : (this.wounded() ? 0xffc0c0 : 0xffffff);
      if (t !== this._t) {
        this._t = t;
        if (t === 0xffffff) this.sprite.clearTint(); else this.sprite.setTint(t);
      }
    }

    // ---------- descriptions ----------

    stateText() {
      if (this.sp.id === 'wolf' && this.wounded() && this.state !== 'FLEE') return 'bares its teeth, hurt and wary';
      return super.stateText();
    }

    conditionWords() {
      if (!this.wounded()) return super.conditionWords();
      const pct = Math.round(100 * this.hp / this.maxHp);
      return 'wounded (' + pct + '% health' + (this.bleedMin > 0 ? ', bleeding' : '') + ')';
    }

    toRecord() {
      const r = super.toRecord();
      const q = function (v) { return Math.round(v * 100) / 100; };
      r.hp = q(this.hp);
      r.bleedMin = q(this.bleedMin);
      r.bleedRate = q(this.bleedRate * 10000) / 10000;
      return r;
    }

    getAvailableActions() {
      const out = super.getAvailableActions();
      if (this.isActionAvailable('attack')) out.push({ id: 'attack', label: 'Attack' });
      return out;
    }
  }

  TLT.BaseAnimal = Base;
  TLT.Animal = HuntAnimal;
})();