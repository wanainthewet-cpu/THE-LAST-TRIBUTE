window.TLT = window.TLT || {};

// Every tunable environment number lives here.
TLT.EnvConfig = {
  VERSION: 1,
  FORCE_WEATHER: null,        // e.g. 'rain' = always that weather (testing)
  START_WEATHER: 'clear',
  DEV_HOLD_MIN: 360,          // game minutes a dev-set weather lasts

  // Phase names by hour of day (night wraps past midnight)
  PHASES: [
    { id: 'dawn', name: 'Dawn', from: 5, to: 8 },
    { id: 'morning', name: 'Morning', from: 8, to: 12 },
    { id: 'afternoon', name: 'Afternoon', from: 12, to: 17 },
    { id: 'evening', name: 'Evening', from: 17, to: 21 },
    { id: 'night', name: 'Night', from: 21, to: 5 }
  ],

  // Lighting keyframes by hour (0 to 24). The overlay colour and strength
  // are interpolated between them, so changes are always gradual.
  LIGHT: [
    { h: 0,    color: 0x0b1030, alpha: 0.46, daylight: 0.0 },
    { h: 4.5,  color: 0x0f1638, alpha: 0.44, daylight: 0.0 },
    { h: 5.5,  color: 0x6a4a86, alpha: 0.30, daylight: 0.2 },   // pre-dawn purple
    { h: 6.5,  color: 0xff9a5a, alpha: 0.18, daylight: 0.5 },   // dawn orange
    { h: 8,    color: 0xffe2b0, alpha: 0.06, daylight: 0.9 },   // warm morning
    { h: 10,   color: 0xffffff, alpha: 0.0,  daylight: 1.0 },
    { h: 15,   color: 0xffffff, alpha: 0.0,  daylight: 1.0 },
    { h: 17,   color: 0xffe0a0, alpha: 0.08, daylight: 0.9 },   // golden afternoon
    { h: 18.5, color: 0xff8a4a, alpha: 0.20, daylight: 0.6 },   // dusk orange
    { h: 19.5, color: 0x7a3a6a, alpha: 0.34, daylight: 0.3 },   // evening purple
    { h: 21,   color: 0x141a44, alpha: 0.44, daylight: 0.05 },
    { h: 24,   color: 0x0b1030, alpha: 0.46, daylight: 0.0 }
  ],
  NIGHT_VISIBILITY: 0.55,     // visibility multiplier at full darkness

  WEATHER_BLEND_MIN: 45,      // game minutes to blend between weather states

  // rain/wind/fog 0..1, dim = extra darkness, vis = visibility multiplier,
  // temp = degrees C, minMin/maxMin = how long it lasts (game minutes)
  WEATHER: {
    clear:  { name: 'Clear',  rain: 0,   wind: 0.1,  fog: 0,    dim: 0,    vis: 1.0,  temp: 0,  minMin: 240, maxMin: 540, lightning: false, sound: 'wind_light' },
    cloudy: { name: 'Cloudy', rain: 0,   wind: 0.3,  fog: 0.05, dim: 0.10, vis: 0.95, temp: -2, minMin: 120, maxMin: 300, lightning: false, sound: 'wind_medium' },
    rain:   { name: 'Rain',   rain: 0.6, wind: 0.35, fog: 0.1,  dim: 0.18, vis: 0.70, temp: -4, minMin: 120, maxMin: 300, lightning: false, sound: 'rain_loop' },
    fog:    { name: 'Fog',    rain: 0,   wind: 0.05, fog: 0.8,  dim: 0.08, vis: 0.40, temp: -2, minMin: 90,  maxMin: 240, lightning: false, sound: 'wind_light' },
    storm:  { name: 'Storm',  rain: 1.0, wind: 0.9,  fog: 0.1,  dim: 0.32, vis: 0.50, temp: -6, minMin: 60,  maxMin: 150, lightning: true,  sound: 'storm_loop' }
  },

  // Chance of each weather following another (never the same state twice)
  NEXT: {
    clear:  { cloudy: 0.75, fog: 0.25 },
    cloudy: { clear: 0.4, rain: 0.4, fog: 0.1, storm: 0.1 },
    rain:   { cloudy: 0.55, storm: 0.25, fog: 0.2 },
    fog:    { clear: 0.5, cloudy: 0.5 },
    storm:  { rain: 0.7, cloudy: 0.3 }
  },

  TEMP: {
    mean: 17, amplitude: 9, peakHour: 15,   // about 8C at 03:00, 26C at 15:00
    seasonOffset: 0,                        // raise for a hot season, lower for a cold one
    tauHours: 1.5,                          // smoothing (game hours)
    feel: [[0, 'Freezing'], [8, 'Cold'], [14, 'Cool'], [24, 'Mild'], [30, 'Warm'], [999, 'Hot']]
  },

  // Conservative exposure rates (per game hour)
  EXPOSURE: {
    coldStart: 8, coldExtreme: -5,
    heatStart: 25, heatExtreme: 40,
    expGain: 30, expRecover: 15, expStart: 50,
    coldFatigue: 3, coldStress: 2.5, coldHealth: 2.5,
    heatThirst: 0.8, heatStress: 1.5, heatHealth: 2.5
  },

  VISIBILITY: {
    floor: 0.12, minTiles: 3, maxTiles: 14,
    labels: [[0.85, 'Excellent'], [0.65, 'Good'], [0.45, 'Reduced'], [0.28, 'Poor'], [0, 'Very poor']]
  },

  GROUND: {
    wetPerHour: 1.5, dryPerHour: 0.15, sunDryBonus: 0.25, warmDryPerDegree: 0.01,
    dampAt: 0.2, wetAt: 0.55, steps: 10
  },

  FX: {
    quality: 'full',          // 'full' | 'reduced'
    smooth: 3,                // real-time easing speed of the overlays
    ambientMax: 0.55, fogAlphaMax: 0.5, rainAlpha: 0.55,
    vigScale: 0.85, vigMax: 0.8, glowMax: 0.45,
    swayDeg: 2.5,
    autoReduceFps: 24,
    flashMinMs: 6000, flashMaxMs: 16000
  },

  setQuality: function (q) {
    TLT.EnvConfig.FX.quality = q === 'reduced' ? 'reduced' : 'full';
    try { localStorage.setItem('tlt-fx', TLT.EnvConfig.FX.quality); } catch (e) { /* ignore */ }
  }
};

try {
  if (localStorage.getItem('tlt-fx') === 'reduced') TLT.EnvConfig.FX.quality = 'reduced';
} catch (e) { /* ignore */ }