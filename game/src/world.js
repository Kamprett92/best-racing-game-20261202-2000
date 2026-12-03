// Sundown Circuit's rules: arcade car physics, lap counting, boost pads, rival AI and
// the little bumps when cars touch. A car is a point with a heading and a speed; its
// velocity always follows its nose, so the driving feels like a top-down arcade racer
// rather than a drift simulator.
import { BOOST, CAR, GRASS, PLAYER, RACE_LAPS, RIVALS, STEP, TRACK_HALF } from './config.js';
import { createRandom } from './random.js';
import {
  TRACK_LENGTH, SAMPLE_COUNT, angleAt, curvatureAhead, distAt, gridSlot,
  indexAtDist, nearest, onBoostPad, sampleAt,
} from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BOOST = 4;
export const EVENT_BUMP = 8;

/** A fresh car on the grid. `isPlayer` picks the controls; rivals drive themselves. */
function makeCar(slot, def, isPlayer) {
  const grid = gridSlot(slot);
  return {
    name: def.name,
    color: def.color,
    isPlayer,
    skill: def.skill ?? 1,
    offset: def.offset ?? 0,
    x: grid.x,
    y: grid.y,
    angle: grid.angle,
    speed: 0,
    index: grid.index,
    /** Unwrapped distance along the lap; negative while still behind the start line. */
    lapDist: distAt(grid.index) - TRACK_LENGTH,
    lap: 1,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    finished: false,
    finishMs: 0,
    boost: 0,
    offTrack: false,
    bumped: 0,
    /** Autopilot steering, for the screenshot scenes. */
    auto: false,
    dust: 0,
  };
}

export function createWorld(random) {
  const cars = [makeCar(0, PLAYER, true)];
  RIVALS.forEach((def, i) => cars.push(makeCar(i + 1, def, false)));
  // Each rival runs a slightly different line and top speed, so the pack spreads out.
  cars.forEach((car, i) => {
    if (!car.isPlayer) {
      car.offset = car.offset + (random() - 0.5) * 14;
      car.skill = car.skill + (random() - 0.5) * 0.03;
    }
  });
  return {
    state: {
      cars,
      raceMs: 0,
      running: false,
      countdownMs: 0,
      over: false,
      winner: null,
      events: 0,
      seed: 0,
    },
    random,
  };
}

/** Put every car back on the grid and clear the clock. */
export function resetWorld(world) {
  const fresh = createWorld(world.random);
  world.state.cars = fresh.state.cars;
  world.state.raceMs = 0;
  world.state.running = false;
  world.state.countdownMs = 3000;
  world.state.over = false;
  world.state.winner = null;
  world.state.events = 0;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= 2 * Math.PI;
  while (angle < -Math.PI) angle += 2 * Math.PI;
  return angle;
}

/** Where the autopilot (and the rivals) aim: a point ahead on the racing line. */
function aimPoint(car, lookAhead) {
  const ahead = indexAtDist(car.lapDist + lookAhead);
  const p = sampleAt(ahead);
  const a = angleAt(ahead);
  const lateral = car.offset;
  return { x: p[0] - Math.sin(a) * lateral, y: p[1] + Math.cos(a) * lateral };
}

/** Steer toward a point: -1 left, 1 right, scaled by how far off the nose it is. */
function steerToward(car, target) {
  const wanted = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = wrapAngle(wanted - car.angle);
  return clamp(diff * 2.2, -1, 1);
}

/** How fast this car wants to go right now: slower into tight corners, flat out on straights. */
function targetSpeed(car) {
  const corner = curvatureAhead(car.index, 26);
  const base = CAR.maxSpeed * car.skill;
  const cornerSpeed = 380 - corner * 300;
  return clamp(Math.min(base, cornerSpeed), 175, base);
}

function stepCar(world, car, input, dt) {
  const state = world.state;
  let steer = 0;
  let throttle = 0;
  let brake = false;

  if (car.auto || !car.isPlayer) {
    const speed = Math.abs(car.speed);
    const look = 46 + speed * 0.42;
    const target = aimPoint(car, look);
    steer = steerToward(car, target);
    const want = targetSpeed(car);
    throttle = car.speed < want ? 1 : 0;
    brake = car.speed > want + 60;
  } else {
    steer = input.steer;
    throttle = input.throttle;
    brake = input.brake;
  }

  const onTrack = nearest(car.x, car.y, car.index).dist <= TRACK_HALF + 4;
  car.offTrack = !onTrack;

  // Steering bites harder the faster the car goes, then eases off near top speed.
  const grip = onTrack ? 1 : GRASS.steerScale;
  const steerAuthority = clamp(Math.abs(car.speed) / CAR.steerMinSpeed, 0, 1);
  const topEase = 1 - 0.32 * clamp(Math.abs(car.speed) / CAR.maxSpeed, 0, 1);
  car.angle += steer * CAR.steerRate * steerAuthority * topEase * grip * dt * (car.speed >= 0 ? 1 : -1);

  // Boost pads on the asphalt give a short push past the normal top speed.
  if (onTrack && onBoostPad(car.lapDist) && car.boost <= 0) {
    car.boost = BOOST.seconds;
    state.events |= EVENT_BOOST;
  }
  if (car.boost > 0) car.boost -= dt;

  const top = car.boost > 0
    ? CAR.boostSpeed
    : onTrack ? CAR.maxSpeed : GRASS.maxSpeed;
  if (throttle > 0) car.speed += CAR.accel * (car.boost > 0 ? 1.5 : 1) * dt;
  if (brake) car.speed -= CAR.brake * dt;
  if (!throttle && !brake) car.speed -= Math.sign(car.speed) * CAR.drag * 120 * dt;
  if (car.speed < 0) car.speed = Math.max(car.speed, -CAR.reverseMax);
  // Drag and the grass both bleed speed; the grass much more.
  const drag = onTrack ? CAR.drag : GRASS.drag;
  car.speed -= car.speed * drag * dt * 0.35;
  car.speed = clamp(car.speed, -CAR.reverseMax, top + 40);

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  car.dust = car.offTrack && Math.abs(car.speed) > 120 ? car.dust + dt : 0;

  // Where on the track the car is now, and how far along the lap it has travelled.
  const near = nearest(car.x, car.y, car.index);
  let deltaIndex = near.index - car.index;
  if (deltaIndex > SAMPLE_COUNT / 2) deltaIndex -= SAMPLE_COUNT;
  if (deltaIndex < -SAMPLE_COUNT / 2) deltaIndex += SAMPLE_COUNT;
  car.index = near.index;
  car.lapDist += deltaIndex * (TRACK_LENGTH / SAMPLE_COUNT);

  // Crossing the start line forward completes a lap.
  const lapLine = car.lap * TRACK_LENGTH;
  if (!car.finished && car.lapDist >= lapLine) {
    const lapMs = state.raceMs - car.lapStart;
    car.lastLapMs = lapMs;
    if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    car.lap += 1;
    car.lapStart = state.raceMs;
    state.events |= EVENT_LAP;
    if (car.lap > RACE_LAPS) {
      car.finished = true;
      car.finishMs = state.raceMs;
      state.events |= EVENT_FINISH;
    }
  }
}

/** Nudge two touching cars apart and trade a little speed. */
function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 30;
  if (d === 0 || d >= min) return false;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const avg = (a.speed + b.speed) / 2;
  a.speed = avg * 0.96;
  b.speed = avg * 0.96;
  return true;
}

/**
 * Advance the world one fixed step. `input` is the player's { steer, throttle, brake }.
 * Returns the event flags raised this step (EVENT_LAP, EVENT_FINISH, ...).
 */
export function stepWorld(world, input, dt = STEP) {
  const state = world.state;
  state.events = 0;
  if (state.over) return 0;
  if (state.countdownMs > 0) {
    state.countdownMs -= dt * 1000;
    if (state.countdownMs <= 0) {
      state.countdownMs = 0;
      state.running = true;
    }
    return 0;
  }
  if (!state.running) return 0;
  state.raceMs += dt * 1000;
  for (const car of state.cars) stepCar(world, car, input, dt);
  for (let i = 0; i < state.cars.length; i += 1) {
    for (let j = i + 1; j < state.cars.length; j += 1) {
      if (collide(state.cars[i], state.cars[j])) state.events |= EVENT_BUMP;
    }
  }
  // Keep the cars inside the world; the circuit has no walls beyond the grass.
  for (const car of state.cars) {
    car.x = clamp(car.x, 8, 1272);
    car.y = clamp(car.y, 8, 712);
  }
  const player = state.cars[0];
  if (player.finished) {
    state.over = true;
    state.winner = state.cars.filter((c) => c.finished).sort((a, b) => a.finishMs - b.finishMs)[0] ?? player;
    // The race is over: every car rolls to a stop so the finish screen shows 0 km/h.
    for (const car of state.cars) car.speed = 0;
  }
  return state.events;
}

/** The player's place in the race, 1st to 4th, by distance travelled. */
export function positionOf(state, car) {
  const order = [...state.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishMs - b.finishMs;
    return b.lapDist - a.lapDist;
  });
  return order.indexOf(car) + 1;
}

/** Format milliseconds as M:SS.t for the HUD and the finish screen. */
export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.-';
  const total = Math.floor(ms / 100);
  const minutes = Math.floor(total / 600);
  const seconds = Math.floor(total / 10) % 60;
  const tenths = total % 10;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}
