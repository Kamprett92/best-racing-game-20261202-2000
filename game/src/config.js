// Sundown Circuit — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area that shows the whole circuit at once,
// so the track, the cars and the HUD are all readable in a single screenshot.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps that make a race. */
export const RACE_LAPS = 3;

/** Half the asphalt width, in pixels. */
export const TRACK_HALF = 46;

/** Player car: acceleration, braking and top speed, in px/s units. */
export const CAR = {
  length: 30,
  width: 16,
  accel: 480,
  brake: 980,
  reverseMax: 150,
  maxSpeed: 380,
  boostSpeed: 520,
  /** How quickly speed bleeds off with no input. */
  drag: 0.55,
  /** Steering rate at full lock, radians per second. */
  steerRate: 3.1,
  /** Speed below which the car barely turns. */
  steerMinSpeed: 60,
};

/** Off the asphalt the car is slower and grips less. */
export const GRASS = { maxSpeed: 170, drag: 1.6, steerScale: 0.6 };

/** Boost pads: where they sit on the lap (fraction of lap length) and how long the push lasts. */
export const BOOST = { at: [0.2, 0.52, 0.83], length: 110, seconds: 1.25 };

/** The three rivals: name, colour, skill (top speed) and how wide they run. */
export const RIVALS = [
  { name: 'MIRA', color: '#ff5a5a', skill: 0.97, offset: -16 },
  { name: 'JUNO', color: '#ffd23e', skill: 0.93, offset: 14 },
  { name: 'KIP', color: '#7ee081', skill: 0.89, offset: 4 },
];

export const PLAYER = { name: 'YOU', color: '#38b6ff' };

export const PALETTE = {
  grassLight: '#7fae56',
  grassDark: '#74a24e',
  sand: '#e8c98a',
  sea: '#2f7fa8',
  asphalt: '#3c3f46',
  asphaltEdge: '#2b2e34',
  curbRed: '#d84a4a',
  curbWhite: '#f2ede2',
  centreLine: '#e8e4d2',
  startLine: '#ffffff',
  panel: 'rgba(12, 16, 28, 0.78)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f4f1e6',
  muted: '#b9c0c9',
  gold: '#ffd23e',
  skyTop: '#2b1d4e',
  skyBottom: '#ff7e47',
};

/** Sunset gradient stops for the title and finish screens. */
export const SUNSET = ['#2b1d4e', '#7a2d63', '#e14e54', '#ff7e47', '#ffc46b'];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'sundown-circuit.best-ms';
