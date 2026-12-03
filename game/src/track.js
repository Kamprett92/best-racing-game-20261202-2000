// The Sundown Circuit: a closed loop through control points, sampled densely so the game
// can ask "where on the track is this car?" every step. Sampling is every few pixels, and a
// car keeps its last sample index, so the nearest-sample search only scans a small window
// around where it was — cheap, and exact enough for laps, off-track checks and the AI line.
import { BOOST, TRACK_HALF } from './config.js';

/** The circuit's control points, in order, around the loop (clockwise). */
const CONTROL = [
  [640, 96], [900, 100], [1080, 150], [1150, 300], [1100, 470],
  [980, 580], [760, 610], [640, 520], [520, 600], [330, 590],
  [160, 500], [120, 330], [180, 180], [380, 96],
];

/** Catmull-Rom point between p1 and p2, with neighbours p0 and p3, at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = [];
  const n = CONTROL.length;
  const perSegment = 24;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < perSegment; k += 1) {
      points.push(catmullRom(p0, p1, p2, p3, k / perSegment));
    }
  }
  // Cumulative distance along the loop, and the heading of each sample.
  const dist = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = dist[points.length];
  const angle = points.map((_, i) => {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  return { points, dist, length, angle, count: points.length };
}

const SAMPLES = buildSamples();

/** Total lap length in pixels. */
export const TRACK_LENGTH = SAMPLES.length;

/** How many samples the loop holds. */
export const SAMPLE_COUNT = SAMPLES.count;

/** The centreline point at sample `index` (wraps). */
export function sampleAt(index) {
  const i = ((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return SAMPLES.points[i];
}

/** Distance along the lap at sample `index` (wraps). */
export function distAt(index) {
  const i = ((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return SAMPLES.dist[i];
}

/** Heading of the track at sample `index` (wraps). */
export function angleAt(index) {
  const i = ((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return SAMPLES.angle[i];
}

/** The sample index nearest `dist` metres along the lap. */
export function indexAtDist(dist) {
  const d = ((dist % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  // Binary search over the cumulative distances.
  let lo = 0;
  let hi = SAMPLE_COUNT - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (SAMPLES.dist[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Nearest sample to (x, y), searching a window around `hint` (the car's last index).
 * Returns { index, dist, lateral }: dist is the distance to the centreline, lateral is the
 * signed sideways offset (positive = left of the direction of travel).
 */
export function nearest(x, y, hint) {
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = ((hint + k) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
    const p = SAMPLES.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = SAMPLES.points[best];
  const a = SAMPLES.angle[best];
  const dx = x - p[0];
  const dy = y - p[1];
  // Lateral offset: cross product of the track direction and the offset vector.
  const lateral = -Math.sin(a) * dx + Math.cos(a) * dy;
  return { index: best, dist: Math.sqrt(bestD), lateral };
}

/** True when (x, y) is on the asphalt (within the half width, plus a small margin). */
export function onTrack(x, y, hint) {
  return nearest(x, y, hint).dist <= TRACK_HALF + 4;
}

/** Corner tightness ahead of sample `index`: how much the heading turns over the next stretch. */
export function curvatureAhead(index, ahead) {
  const a0 = angleAt(index);
  const a1 = angleAt(index + ahead);
  let turn = a1 - a0;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return Math.abs(turn);
}

/** Boost pad zones, as { start, end } distances along the lap. */
export const BOOST_ZONES = BOOST.at.map((fraction) => {
  const start = fraction * TRACK_LENGTH;
  return { start, end: start + BOOST.length };
});

/** True when lap distance `d` sits on a boost pad. */
export function onBoostPad(d) {
  const wrapped = ((d % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  return BOOST_ZONES.some((zone) => wrapped >= zone.start && wrapped <= zone.end);
}

/** Starting grid: sample 0 is the start/finish line; cars line up just behind it. */
export function gridSlot(slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -20 : 20;
  const index = SAMPLE_COUNT - 6 - row * 4;
  const p = sampleAt(index);
  const a = angleAt(index);
  return {
    x: p[0] - Math.sin(a) * side,
    y: p[1] + Math.cos(a) * side,
    angle: a,
    index,
  };
}

/** The start/finish line segment (for drawing): the centreline point at sample 0, across the road. */
export function startLine() {
  const p = sampleAt(0);
  const a = angleAt(0);
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  return {
    x1: p[0] - nx * TRACK_HALF,
    y1: p[1] - ny * TRACK_HALF,
    x2: p[0] + nx * TRACK_HALF,
    y2: p[1] + ny * TRACK_HALF,
    angle: a,
  };
}
