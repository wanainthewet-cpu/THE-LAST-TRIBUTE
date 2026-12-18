window.TLT = window.TLT || {};

(function () {
  const STATES = ['IDLE', 'WANDER', 'FORAGE', 'GRAZE', 'DRINK', 'REST', 'FLEE', 'INVESTIGATE'];
  const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const cl = function (v) { return Math.max(0, Math.min(100, v)); };
  const lvl = function (v) { return v < 30 ? 'low' : (v < 60 ? 'moderate' : 'high'); };
  const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };

  TLT.Animal = class Animal {
    constructor(scene, mgr, rec) {
      const sp = TLT.Animals.get(rec.sp);
      this.scene = scene;
      this.mgr = mgr;
      this.sp = sp;
      this.def = sp;
      this.id = rec.id;
      this.isAnimal = true;
      this.priority = 2;
      this.gx = rec.gx;
      this.gy = rec.gy;
      this.w = 0;                    // takes no tile space (items can still be dropped here)
      this.h = 0;
      this.isFlat = false;
      this.removed = false;
      this.interactDistance = 6;
      this.actions = ['observe', 'track_animal'];

      this.hunger = cl(num(rec.hunger, 15 + Math.random() * 30));
      this.thirst = cl(num(rec.thirst, 10 + Math.random() * 30));
      this.energy = cl(num(rec.energy, 60 + Math.random() * 35));
      this.fear = cl(num(rec.fear, 0));
      this.trackedUntil = num(rec.trackedUntil, 0);

      this.state = STATES.indexOf(rec.state) > -1 ? rec.state : 'IDLE';
      this.phase = rec.phase === 'move' ? 'move' : 'act';
      this.timer = num(rec.timer, 1500);
      this.actMs = num(rec.actMs, 1500);
      this.target = (typeof rec.tx === 'number' && typeof rec.ty === 'number') ? { x: rec.tx, y: rec.ty } : null;
      if (this.phase === 'move' && !this.target) this.phase = 'act';
      this.perch = !!rec.perch;
      this.shelter = !!rec.shelter;
      this.retreat = !!rec.retreat;
      this.cautious = false;
      this.stalk = false;
      this.fly = false;
      this.flyNow = false;

      this.minAcc = 0;
      this.thinkMs = Math.random() * TLT.WildConfig.THINK_MS;
      this.blockedMs = 0;
      this.stalkMs = 0;
      this.stalkCool = 0;
      this.threat = null;
      this.threatAge = 99;
      this.seen = false;
      this.dist = 99;
      this.hx = 0;
      this.hy = 0;
      this.flip = false;
      this.alpha = 1;
      this.lift = 0;
      this.depth = 0;
      this.movedNow = false;
      this._lab = '';
      this._tex = sp.tex;
      this.label = null;

      this.shadow = scene.add.ellipse(0, 0, sp.shadow.w, sp.shadow.h, 0x000000, 0.3);
      this.sprite = scene.add.image(0, 0, sp.tex).setOrigin(0.5, 1).setScale(sp.scale);
      this.render(0, 16, 99, true);
    }

    get name() { return this.sp.name; }
    get menuTitle() { return this.sp.name + (this.isTracked() ? ' (tracked)' : ''); }
    isTracked() { return this.trackedUntil > this.mgr.ctx.minutes; }

    // ---------- small helpers ----------

    rnd(a, b) { return a + Math.random() * (b - a); }
    range(r) { return this.rnd(r[0], r[1]); }

    faceTo(x, y) {
      const sdx = (x - this.gx) - (y - this.gy);
      if (Math.abs(sdx) > 0.01) this.flip = sdx < 0;
    }

    enter(state, o) {
      o = o || {};
      this.state = state;
      this.target = o.target || null;
      this.phase = this.target ? 'move' : 'act';
      this.timer = o.timer || (this.target ? TLT.WildConfig.MOVE_TIMEOUT : 2000);
      this.actMs = o.actMs || 0;
      this.fly = !!o.fly;
      this.retreat = !!o.retreat;
      this.cautious = !!o.cautious;
      this.shelter = !!o.shelter;
      this.perch = !!o.perch;
      this.stalk = !!o.stalk;
      this.blockedMs = 0;
      if (this.target) this.faceTo(this.target.x, this.target.y);
    }

    // Walk (or fly, for birds) to a point, then act for a while
    go(state, target, actRange, o) {
      o = o || {};
      const dist = Math.hypot(target.x - this.gx, target.y - this.gy);
      const fly = this.sp.canFly && (o.fly || dist > 3.2);
      this.enter(state, {
        target: target, actMs: actRange ? this.range(actRange) : 1500, fly: fly,
        timer: fly ? 7000 : TLT.WildConfig.MOVE_TIMEOUT,
        shelter: o.shelter, perch: o.perch, stalk: o.stalk
      });
    }

    // ---------- AI (runs every THINK_MS) ----------

    think(dtMs) {
      const sp = this.sp;
      const N = sp.needs;
      const A = sp.ai;
      const mgr = this.mgr;
      const c = mgr.ctx;
      const T = TLT.WildConfig.TIMING;
      const dtSec = dtMs / 1000;

      // needs change with game time (resting animals use less)
      if (this.minAcc > 0) {
        const h = this.minAcc / 60;
        this.minAcc = 0;
        const asleep = this.state === 'REST' && this.phase === 'act';
        const k = asleep ? 0.6 : 1;
        this.hunger = cl(this.hunger + N.hungerPerH * c.hungerMul * k * h);
        this.thirst = cl(this.thirst + N.thirstPerH * c.thirstMul * k * h);
        if (!asleep) this.energy = cl(this.energy - N.energyPerH * h);
      }

      // perception: sight and hearing, never "instant anywhere"
      const dx = c.px - this.gx;
      const dy = c.py - this.gy;
      const d = Math.hypot(dx, dy);
      this.dist = d;
      const vis = (sp.nightVision + (1 - sp.nightVision) * c.daylight) * c.visEnv;
      const range = Math.max(sp.detect * vis * c.moveMul, sp.hear * c.noise);
      const seen = d <= range;
      this.seen = seen;
      const floor = (c.storm ? A.stormFear : 0);

      if (seen) {
        const closeness = 1 - d / range;
        this.fear = Math.min(100, this.fear + A.fearGain * sp.fearLevel * closeness * dtSec);
        if (d <= A.startle) this.fear = Math.max(this.fear, A.fleeAt + 5);
        this.threat = { x: c.px, y: c.py };
        this.threatAge = 0;
      } else {
        this.fear = Math.max(floor, this.fear - A.fearDecay * dtSec);
        this.threatAge += dtSec;
      }

      // wolves sometimes decide to shadow the player for a while
      if (this.stalkMs > 0) {
        this.stalkMs -= dtMs;
        if (this.stalkMs <= 0) { this.stalkMs = 0; this.stalkCool = 20000; }
      } else if (this.stalkCool > 0) {
        this.stalkCool -= dtMs;
      }
      if (A.curious && seen && this.stalkMs <= 0 && this.stalkCool <= 0) {
        if (Math.random() < A.curious) this.stalkMs = 9000; else this.stalkCool = 15000;
      }

      // ----- interrupts, in priority order -----
      if (this.state === 'FLEE') { this.timer -= dtMs; this.thinkFlee(d); return; }
      if (A.retreat && seen && d < A.keepDist) { this.startFlee(true); return; }
      if (this.fear >= A.fleeAt) { this.startFlee(false); return; }
      if (seen && this.fear >= A.cautionAt) { this.watch(); return; }
      if (A.curious && seen && this.stalkMs > 0 && this.stalkStep(d)) return;

      // ----- carry on with the current activity -----
      this.timer -= dtMs;
      this.applyAct(dtSec);
      if (this.blockedMs > 800) { this.blockedMs = 0; this.timer = 0; }
      if (this.timer > 0) return;
      this.choose();
    }

    // Needs relief while acting
    applyAct(dtSec) {
      if (this.phase !== 'act') return;
      const ACT = TLT.WildConfig.ACT;
      switch (this.state) {
        case 'GRAZE':
          this.hunger = cl(this.hunger - ACT.graze * dtSec);
          if (this.hunger <= 5) this.timer = 0;
          break;
        case 'FORAGE':
          this.hunger = cl(this.hunger - ACT.forage * (this.sp.needs.eats === 'scavenge' ? 0.6 : 1) * dtSec);
          if (this.hunger <= 5) this.timer = 0;
          break;
        case 'DRINK':
          this.thirst = cl(this.thirst - ACT.drink * dtSec);
          if (this.thirst <= 5) this.timer = 0;
          break;
        case 'REST':
          this.energy = cl(this.energy + ACT.rest * dtSec);
          if (!this.shelter && this.energy >= 95) this.timer = 0;
          break;
      }
    }

    // Pick what to do next from needs, weather, time of day and chance
    choose() {
      const sp = this.sp;
      const N = sp.needs;
      const A = sp.ai;
      const mgr = this.mgr;
      const c = mgr.ctx;
      const T = TLT.WildConfig.TIMING;
      const act = TLT.Animals.activity(sp, c.daylight);

      // heavy rain or storm: look for shelter and rest
      if (sp.shelter > 0 && (c.rain * sp.shelter > 0.3 || (c.storm && sp.shelter > 0.2))) {
        const s = mgr.shelterFor(this);
        if (s) {
          if (Math.hypot(s.x - this.gx, s.y - this.gy) < 0.9) {
            this.enter('REST', { timer: this.range(T.rest), shelter: true, perch: s.perch });
          } else {
            this.go('REST', { x: s.x, y: s.y }, T.rest, { shelter: true, perch: s.perch });
          }
          return;
        }
      }

      if (N.drinks && this.thirst >= N.thirstGo) {
        const s = mgr.drinkSpot(this);
        if (s) { this.go('DRINK', s, T.drink); return; }
      }

      if (this.hunger >= N.hungerGo) {
        if (N.eats === 'graze') {
          const t = mgr.grazePoint(this);
          if (t) { this.go('GRAZE', t, T.graze); return; }
        } else {
          const t = mgr.foragePoint(this, N.eats === 'scavenge');
          if (t) { this.go('FORAGE', t, T.forage); return; }
        }
      }

      if (this.energy <= N.restBelow || (act < 0.4 && Math.random() < 0.6)) { this.startRest(); return; }

      const r = Math.random();
      const idleP = A.idleP + (1 - act) * 0.25;
      if (r < idleP) { this.enter('IDLE', { timer: this.range(T.idle) }); return; }
      if (r < idleP + A.investigateP) {
        const t = mgr.interestPoint(this);
        if (t) { this.go('INVESTIGATE', t, T.look); return; }
      }
      const far = sp.canFly && Math.random() < A.flyP;
      const t = mgr.wanderPoint(this, far);
      if (t) this.go('WANDER', t, [300, 900], { fly: far });
      else this.enter('IDLE', { timer: this.range(T.idle) });
    }

    startRest() {
      const T = TLT.WildConfig.TIMING;
      if (this.sp.canFly) {
        const t = this.mgr.perchPoint(this);
        if (t) { this.go('REST', t, T.rest, { perch: true }); return; }
      }
      this.enter('REST', { timer: this.range(T.rest) });
    }

    // Cautious: stop and stare at the threat
    watch() {
      const c = this.mgr.ctx;
      this.faceTo(c.px, c.py);
      if (this.state !== 'INVESTIGATE' || !this.cautious) {
        this.enter('INVESTIGATE', { timer: 1500, cautious: true });
      } else {
        this.timer = Math.max(this.timer, 800);
      }
    }

    // Wolves: follow the player at a distance. Returns true if it handled this tick.
    stalkStep(d) {
      const A = this.sp.ai;
      const c = this.mgr.ctx;
      const T = TLT.WildConfig.TIMING;
      if (d > A.shadowDist + 1.2) {
        const px = c.px + (this.gx - c.px) / d * A.shadowDist;
        const py = c.py + (this.gy - c.py) / d * A.shadowDist;
        const pt = this.mgr.nearestFree(px, py);
        if (!pt) return false;
        if (this.state === 'INVESTIGATE' && this.stalk && this.phase === 'move') {
          this.target = pt;
          this.timer = Math.max(this.timer, 2500);
        } else {
          this.go('INVESTIGATE', pt, T.look, { stalk: true });
        }
      } else {
        this.faceTo(c.px, c.py);
        if (!(this.state === 'INVESTIGATE' && this.stalk && this.phase === 'act')) {
          this.enter('INVESTIGATE', { timer: 2500, stalk: true });
        } else {
          this.timer = Math.max(this.timer, 1200);
        }
      }
      return true;
    }

    startFlee(retreat) {
      const tg = this.fleeTarget(retreat);
      const o = { retreat: retreat, fly: this.sp.canFly, timer: this.sp.canFly ? 6000 : 7000 };
      if (tg) o.target = tg; else o.timer = 1200;       // cornered: freeze
      this.enter('FLEE', o);
    }

    // A free point away from the threat (rabbits zigzag)
    fleeTarget(retreat) {
      const sp = this.sp;
      const A = sp.ai;
      const mgr = this.mgr;
      const th = this.threat || { x: mgr.ctx.px, y: mgr.ctx.py };
      let ux = this.gx - th.x;
      let uy = this.gy - th.y;
      let l = Math.hypot(ux, uy);
      if (l < 0.01) { const a = Math.random() * 6.283; ux = Math.cos(a); uy = Math.sin(a); l = 1; }
      ux /= l;
      uy /= l;
      const want = retreat ? A.keepDist + 3.2 : A.fleeDist * (0.85 + Math.random() * 0.4);
      const angles = [0, 0.6, -0.6, 1.1, -1.1, 1.7, -1.7, Math.PI];
      const ks = [1, 0.7, 0.45];
      for (let i = 0; i < ks.length; i++) {
        for (let j = 0; j < angles.length; j++) {
          const ang = angles[j] + (sp.zigzag ? this.rnd(-0.4, 0.4) : 0);
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const vx = ux * ca - uy * sa;
          const vy = ux * sa + uy * ca;
          const x = this.gx + vx * want * ks[i];
          const y = this.gy + vy * want * ks[i];
          if (mgr.free(x, y)) return { x: x, y: y };
        }
      }
      return null;
    }

    thinkFlee(d) {
      const A = this.sp.ai;
      const arrived = this.phase === 'act' || this.timer <= 0 || this.blockedMs > 600;
      if (!arrived) return;
      const calm = this.retreat ? (d >= A.keepDist + 2)
        : (this.fear <= A.calmAt && d >= A.safeDist * 0.6);
      const quiet = !this.seen && this.threatAge > 2.5 && this.fear <= A.cautionAt;
      if (calm || quiet) {
        this.enter('IDLE', { timer: this.rnd(1500, 2500) });
        return;
      }
      this.startFlee(this.retreat);
    }

    // ---------- movement (every frame, game-speed time) ----------

    speed(flying) {
      const S = this.sp.speed;
      let v;
      if (flying) v = S.fly || S.run;
      else if (this.state === 'FLEE') v = this.retreat ? S.walk * 1.7 : S.run;
      else if (this.state === 'INVESTIGATE') v = S.walk * 0.8;
      else v = S.walk;
      if (this.state !== 'FLEE') v *= 1 + this.fear / 250;     // jumpier when frightened
      if (this.energy < 15) v *= 0.7;
      return v;
    }

    move(ms) {
      this.movedNow = false;
      if (this.phase !== 'move' || !this.target) return;
      const mgr = this.mgr;
      const N = mgr.N;
      const flying = this.sp.canFly && (this.fly || !mgr.free(this.gx, this.gy));
      this.flyNow = flying;

      const step = this.speed(flying) * ms / 1000;
      const dx = this.target.x - this.gx;
      const dy = this.target.y - this.gy;
      const dist = Math.hypot(dx, dy);
      let nx;
      let ny;
      let arrived = false;
      if (dist <= step + 0.02) { nx = this.target.x; ny = this.target.y; arrived = true; }
      else { nx = this.gx + dx / dist * step; ny = this.gy + dy / dist * step; }

      if (dist > 0.001) {
        this.hx = dx / (dist || 1);
        this.hy = dy / (dist || 1);
        this.faceTo(this.target.x, this.target.y);
      }

      if (flying) {
        nx = Math.max(0.3, Math.min(N - 0.3, nx));
        ny = Math.max(0.3, Math.min(N - 0.3, ny));
      } else if (!mgr.free(nx, ny)) {
        // walkers slide along obstacles; fully blocked means "stuck"
        if (mgr.free(nx, this.gy)) { ny = this.gy; arrived = false; }
        else if (mgr.free(this.gx, ny)) { nx = this.gx; arrived = false; }
        else { this.blockedMs += ms; return; }
      }

      this.blockedMs = 0;
      this.gx = nx;
      this.gy = ny;
      this.movedNow = true;
      if (arrived) this.arrive();
    }

    arrive() {
      this.target = null;
      this.phase = 'act';
      this.fly = false;
      this.timer = this.state === 'FLEE' ? 300 : (this.actMs || 1500);
    }

    // ---------- drawing ----------

    render(time, delta, visTiles, reveal) {
      const c = this.mgr.ctx;
      const sp = this.sp;
      const p = TLT.Iso.toScreen(this.gx, this.gy);
      const x = Math.round(p.x);
      const y = Math.round(p.y);

      // fade out beyond what the player can see (tracked animals stay visible)
      const d = Math.hypot(c.px - this.gx, c.py - this.gy);
      let a = 1;
      if (!reveal && !this.isTracked()) a = Math.max(0, Math.min(1, (visTiles - d) / (visTiles * 0.25)));
      this.alpha = a;
      const show = a > 0.02;
      this.sprite.setVisible(show);
      this.shadow.setVisible(show);
      this.depth = y;
      if (!show) { this.updateLabel(0, 0, false, false); return; }

      // flying and perching
      const flying = sp.canFly && (this.fly || this.flyNow);
      const perched = this.perch && this.state === 'REST' && this.phase === 'act';
      const wantLift = flying ? 16 : (perched ? 24 : 0);
      this.lift += (wantLift - this.lift) * Math.min(1, Math.min(delta, 100) / 120);
      if (Math.abs(wantLift - this.lift) < 0.3) this.lift = wantLift;

      // texture frame
      let tex = sp.tex;
      if (sp.id === 'bird' && flying && this.movedNow) tex = (Math.floor(time / 110) % 2) ? 'animal-bird-fly1' : 'animal-bird-fly2';
      if (tex !== this._tex) { this.sprite.setTexture(tex); this._tex = tex; }

      // hop / walk bob
      let bob = 0;
      if (this.movedNow && !flying) {
        if (sp.id === 'rabbit') bob = -Math.abs(Math.sin(time / 70)) * 3;
        else if (sp.id === 'bird') bob = -Math.abs(Math.sin(time / 90)) * 2;
        else bob = -Math.abs(Math.sin(time / 130)) * 1.2;
      }

      this.sprite.setFlipX(this.flip);
      this.sprite.setPosition(x, y - this.lift + bob);
      this.sprite.setDepth(this.lift > 10 ? y + 40 : y);
      this.sprite.setAlpha(a);
      this.shadow.setPosition(x, y + 1);
      this.shadow.setDepth(y - 1);
      this.shadow.setAlpha(a * (1 - Math.min(0.5, this.lift / 40)));

      this.updateLabel(x, y - this.lift - this.sprite.displayHeight - 4, true, reveal && this.mgr.debug);
    }

    updateLabel(x, y, show, debug) {
      let t;
      if (debug) {
        t = this.sp.name + ' ' + this.state + ' f' + Math.round(this.fear);
      } else {
        const sym = this.state === 'FLEE' ? '!'
          : (this.state === 'INVESTIGATE' ? (this.cautious ? '!?' : '?')
          : ((this.state === 'REST' && this.phase === 'act') ? 'z' : ''));
        t = ((this.isTracked() ? this.sp.name.toUpperCase() + ' ' : '') + sym).trim();
      }
      if (!show || !t) { if (this.label) this.label.setVisible(false); return; }
      if (!this.label) {
        this.label = this.scene.add.text(0, 0, '', {
          fontFamily: '"Courier New", monospace', fontSize: '12px', fontStyle: 'bold',
          color: '#ffe9a0', stroke: '#000000', strokeThickness: 3
        }).setOrigin(0.5, 1).setDepth(100000);
      }
      const key = t + (this.state === 'FLEE' ? '|f' : '');
      if (this._lab !== key) {
        this.label.setText(t);
        this.label.setColor(this.state === 'FLEE' ? '#ff8a7a' : '#ffe9a0');
        this._lab = key;
      }
      this.label.setVisible(true);
      this.label.setPosition(x, y);
    }

    destroy() {
      this.removed = true;
      if (this.sprite) { this.sprite.destroy(); this.sprite = null; }
      if (this.shadow) { this.shadow.destroy(); this.shadow = null; }
      if (this.label) { this.label.destroy(); this.label = null; }
    }

    // ---------- the world-object interface (taps, menu, action queue) ----------

    getCenter() { return { x: this.gx, y: this.gy }; }

    getAnchorWorld() {
      if (!this.sprite) return { x: 0, y: 0, hw: 16 };
      return { x: this.sprite.x, y: this.sprite.y - this.sprite.displayHeight / 2, hw: this.sprite.displayWidth / 2 };
    }

    hitTest(wx, wy) {
      if (this.removed || !this.sprite || this.alpha < 0.3) return false;
      const b = this.sprite.getBounds();
      const pad = 16;
      return wx >= b.x - pad && wx <= b.right + pad && wy >= b.y - pad && wy <= b.bottom + pad;
    }

    nearestPoint() { return { x: this.gx, y: this.gy }; }

    distanceTo(px, py) { return Math.hypot(px - this.gx, py - this.gy); }

    inRange(px, py) { return this.distanceTo(px, py) <= this.interactDistance + 0.05; }

    // Observing from a distance: stop at a comfortable stand-off, not on top of it
    getInteractionPoint(px, py) {
      let dx = px - this.gx;
      let dy = py - this.gy;
      let d = Math.hypot(dx, dy);
      if (d < 0.001) { dx = 1; dy = 1; d = Math.SQRT2; }
      const off = this.interactDistance * 0.6;
      const max = TLT.CONFIG.MAP_SIZE - 0.3;
      return {
        x: Math.min(Math.max(this.gx + dx / d * off, 0.3), max),
        y: Math.min(Math.max(this.gy + dy / d * off, 0.3), max)
      };
    }

    isActionAvailable(actionId) {
      if (this.removed || this.actions.indexOf(actionId) < 0) return false;
      return this.alpha >= 0.3 || this.isTracked();
    }

    getAvailableActions() {
      const out = [];
      if (this.isActionAvailable('observe')) out.push({ id: 'observe', label: 'Observe' });
      if (this.isActionAvailable('track_animal')) out.push({ id: 'track_animal', label: 'Track' });
      return out;
    }

    refreshVisual() {}

    // ---------- descriptions ----------

    stateText() { return this.sp.verbs[this.state] || TLT.Animals.VERBS[this.state]; }

    moodWord() {
      const A = this.sp.ai;
      if (this.fear >= A.fleeAt * 0.8) return 'frightened';
      if (this.fear >= A.cautionAt) return 'wary';
      if (this.fear >= A.cautionAt * 0.4) return 'uneasy';
      return 'calm';
    }

    conditionWords() {
      const p = [];
      if (this.hunger > 65) p.push('hungry');
      if (this.thirst > 65) p.push('thirsty');
      if (this.energy < 30) p.push('tired');
      return p.length ? p.join(', ') : 'healthy';
    }

    headingText() {
      if (!this.movedNow && this.phase !== 'move') return null;
      const sdx = this.hx - this.hy;
      const sdy = (this.hx + this.hy) / 2;
      if (Math.abs(sdx) + Math.abs(sdy) < 0.05) return null;
      const ang = Math.atan2(sdx, -sdy);
      const i = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
      return COMPASS[i];
    }

    // Shown as a toast when the animal is tapped
    infoText(ctx) {
      const p = ctx.player;
      const d = Math.hypot(p.gx - this.gx, p.gy - this.gy);
      return this.sp.name.toUpperCase() + ' (' + this.sp.preferred.toLowerCase() + '): it ' + this.stateText() + '.\n' +
        'Distance ' + d.toFixed(1) + ' tiles. Mood: ' + this.moodWord() + '. Condition: ' + this.conditionWords() + '.' +
        (this.isTracked() ? ' (tracked)' : '') + '\n' + this.sp.desc;
    }

    observeText() {
      return 'You watch the ' + this.sp.name.toLowerCase() + ' for a while. It ' + this.stateText() + ', looks ' +
        this.conditionWords() + ' and seems ' + this.moodWord() + '. ' + this.sp.habit;
    }

    trackText() {
      const h = this.headingText();
      return 'You read the signs of the ' + this.sp.name.toLowerCase() + ': it ' + this.stateText() +
        (h ? ', heading ' + h : ', not moving') + '. Hunger ' + lvl(this.hunger) + ', thirst ' + lvl(this.thirst) +
        ', energy ' + lvl(this.energy) + '. You can follow it for a few hours.';
    }

    toRecord() {
      const r = function (v) { return Math.round(v * 100) / 100; };
      return {
        id: this.id, sp: this.sp.id, gx: r(this.gx), gy: r(this.gy),
        state: this.state, phase: this.phase, timer: Math.round(this.timer), actMs: Math.round(this.actMs),
        tx: this.target ? r(this.target.x) : null, ty: this.target ? r(this.target.y) : null,
        hunger: r(this.hunger), thirst: r(this.thirst), energy: r(this.energy), fear: r(this.fear),
        trackedUntil: r(this.trackedUntil), perch: this.perch, shelter: this.shelter, retreat: this.retreat
      };
    }
  };

  // ----- actions (added to the existing action table; run by the existing queue) -----

  TLT.ActionDefs.observe = {
    label: 'Observe',
    queueLabel: 'Observe {o}',
    verb: 'Observing',
    duration: 2,
    durationFor: function () { return TLT.WildConfig.OBSERVE.durationMin; },
    repeatable: false,
    available: function (obj) { return !obj.removed; },
    run: function (obj, ctx) {
      if (obj.removed) return { message: 'It is gone.', popup: 'Gone' };
      if (obj.distanceTo(ctx.player.gx, ctx.player.gy) > obj.interactDistance + 2) {
        return { message: 'It moved out of view before you learned much.', popup: 'Lost sight' };
      }
      return { message: obj.observeText(), popup: 'Observed' };
    }
  };

  TLT.ActionDefs.track_animal = {
    label: 'Track',
    queueLabel: 'Track {o}',
    verb: 'Tracking',
    duration: 2,
    durationFor: function (obj, ctx) {
      const T = TLT.WildConfig.TRACK;
      const s = ctx.skill ? ctx.skill('tracking') : 0;
      return Math.max(10, Math.round(T.durationMin * Math.max(0.6, 1 - T.skillTime * s / 100)));
    },
    repeatable: false,
    available: function (obj) { return !obj.removed; },
    run: function (obj, ctx) {
      if (obj.removed) return { message: 'The trail ends here. It is gone.', popup: 'Gone' };
      const T = TLT.WildConfig.TRACK;
      const s = ctx.skill ? ctx.skill('tracking') : 0;
      if (obj.distanceTo(ctx.player.gx, ctx.player.gy) > obj.interactDistance + 2.5) {
        return { message: 'You lose the trail. It has gone too far.', popup: 'Lost trail' };
      }
      const chance = Math.max(T.min, Math.min(T.max, T.base + T.perSkill * s / 100));
      if (Math.random() < chance) {
        obj.trackedUntil = ctx.sim.clock.minutes + T.followMin;
        return { message: obj.trackText(), popup: 'Tracked' };
      }
      return { message: 'The signs are too faint to follow. Tracking ' + Math.round(s) + ' (more skill helps).', popup: 'No trail' };
    }
  };
})();