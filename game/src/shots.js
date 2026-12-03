// The screenshot scenes behind ?shot=start|play|late|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, with the player driven by the
// same autopilot the rivals use, so the frame is what a real race looks like and the same
// seed always gives the same frame.
import { STEP } from './config.js';
import { resetWorld, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 16;
const LATE_SECONDS = 30;
const END_LIMIT_SECONDS = 300;

/** No player input: the autopilot drives, so the input is always neutral. */
const NO_INPUT = { steer: 0, throttle: 0, brake: false };

/**
 * Set `world` to the named scene (start, play, late or end; any other name is start) and
 * return the screen to draw over it and the best race time to show. Play is mid-race on
 * lap 2, late is the final lap, end is the finish screen.
 */
export function stageShot(name, world) {
  resetWorld(world);
  const player = world.state.cars[0];
  player.auto = true;
  if (name !== 'play' && name !== 'late' && name !== 'end') {
    // Title screen: the cars sit on the grid under the countdown-free title.
    world.state.countdownMs = 0;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  // Skip the countdown and drive.
  world.state.countdownMs = 0;
  world.state.running = true;
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'late' ? LATE_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    stepWorld(world, NO_INPUT, STEP);
    if (world.state.over) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: over ? world.state.cars[0].finishMs : 0 };
}
