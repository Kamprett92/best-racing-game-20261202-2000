// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and race over.
// Decorations (trees, grandstands) are placed once from the seed, so every visit to the
// same seed shows the same circuit furniture.
//
// ?seed=N fixes the race. ?shot=start|play|late|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, CAR, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, formatTime, resetWorld, stepWorld, EVENT_BOOST, EVENT_BUMP, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
// A handle for headless play-tests (and curious players): the live world state.
window.__sundown = world;

/** Trees and grandstands, placed away from the asphalt by sampling the seed. */
function makeDecorations() {
  const decorations = [];
  const place = createRandom(seed ^ 0x9e3779b9);
  const tries = 90;
  for (let i = 0; i < tries && decorations.length < 26; i += 1) {
    const x = 60 + place() * 1160;
    const y = 60 + place() * 600;
    // Keep the infield pond and the track corridor clear: only the outer grass.
    const dx = (x - 640) / 520;
    const dy = (y - 360) / 300;
    if (dx * dx + dy * dy < 1.05) continue;
    if (place() < 0.72) decorations.push({ kind: 'tree', x, y, r: 12 + place() * 12 });
    else decorations.push({ kind: 'stand', x, y });
  }
  return decorations;
}

const renderer = createRenderer(canvas, makeDecorations());
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and the laps.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    resetWorld(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Racing. Three laps. Beat Mira, Juno and Kip home.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = world.state.cars[0];
    if (player.finishMs > 0 && (best === 0 || player.finishMs < best)) {
      best = player.finishMs;
      saveBest(best);
    }
    audio.finish();
    announce(`Race over. You finished in ${formatTime(player.finishMs)}. Best lap ${formatTime(player.bestLapMs)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY)) startRace();
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    if (screen !== SCREEN_PLAY) return;
    const events = stepWorld(world, {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    });
    const player = world.state.cars[0];
    audio.engine(Math.min(Math.abs(player.speed) / CAR.maxSpeed, 1));
    if (events & EVENT_LAP) {
      audio.lap();
      announce(`Lap ${Math.min(player.lap, 3)} of 3. Last lap ${formatTime(player.lastLapMs)}.`);
    }
    if (events & EVENT_BOOST) audio.boost();
    if (events & EVENT_BUMP) audio.bump();
    if (events & EVENT_FINISH || world.state.over) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sundown Circuit. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
