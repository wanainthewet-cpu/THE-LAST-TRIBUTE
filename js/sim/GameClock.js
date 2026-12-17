window.TLT = window.TLT || {};

// In-game clock. Converts real frame time into whole fixed simulation steps.
// Paused (speed 0) means nothing advances.
TLT.GameClock = class GameClock {
  constructor(minutes, speed) {
    this.minutes = minutes;
    this.speed = 0;
    this.acc = 0;
    this.setSpeed(speed || 0);
  }

  setSpeed(s) {
    if (TLT.SimConfig.SPEEDS.indexOf(s) > -1) this.speed = s;
  }

  // Caps one frame so a locked phone or background tab cannot cause a time jump
  static clampMs(ms) {
    return Math.max(0, Math.min(ms, TLT.SimConfig.MAX_FRAME_MS));
  }

  // Real milliseconds scaled by speed (0 while paused)
  scaledMs(realMs) {
    return TLT.GameClock.clampMs(realMs) * this.speed;
  }

  // Returns how many fixed steps to simulate this frame
  advance(realMs) {
    if (this.speed <= 0) return 0;
    const C = TLT.SimConfig;
    this.acc += TLT.GameClock.clampMs(realMs) / 1000 * C.MINUTES_PER_SECOND * this.speed;

    let n = Math.floor(this.acc / C.STEP_MINUTES);
    if (n > C.MAX_STEPS_PER_FRAME) {
      n = C.MAX_STEPS_PER_FRAME;
      this.acc = this.acc % C.STEP_MINUTES;
    } else {
      this.acc -= n * C.STEP_MINUTES;
    }
    this.minutes += n * C.STEP_MINUTES;
    return n;
  }

  // "D1 08:00"
  label() {
    const m = Math.floor(this.minutes);
    const day = Math.floor(m / 1440) + 1;
    const hh = Math.floor((m % 1440) / 60);
    const mm = m % 60;
    const p = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'D' + day + ' ' + p(hh) + ':' + p(mm);
  }
};