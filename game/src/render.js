// Sundown Circuit's painter: the whole circuit is on screen at once, so every frame draws
// the grass, the asphalt ribbon with its red-and-white curbs, the start line and boost pads,
// the four cars, and the HUD — lap, position, speed, time and best lap — that the brief asks
// to be readable in a single screenshot.
import { FIELD, PALETTE, RACE_LAPS, SUNSET, TRACK_HALF, FONT } from './config.js';
import { BOOST_ZONES, SAMPLE_COUNT, TRACK_LENGTH, sampleAt, startLine } from './track.js';
import { formatTime, positionOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CENTER_X = FIELD.width / 2;
const CENTER_Y = FIELD.height / 2;

/** The circuit as a canvas path, from the sampled centreline. */
function traceTrack(ctx) {
  ctx.beginPath();
  const first = sampleAt(0);
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i <= SAMPLE_COUNT; i += 1) {
    const p = sampleAt(i);
    ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGrass(ctx, decorations) {
  ctx.fillStyle = PALETTE.grassLight;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Mowing stripes across the field.
  ctx.fillStyle = PALETTE.grassDark;
  for (let y = 0; y < FIELD.height; y += 96) {
    if ((y / 96) % 2 === 0) ctx.fillRect(0, y, FIELD.width, 48);
  }
  // A pond in the infield, clear of the asphalt.
  ctx.fillStyle = PALETTE.sea;
  ctx.beginPath();
  ctx.ellipse(640, 330, 120, 58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.ellipse(612, 314, 48, 16, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Trees and stands, placed once per seed.
  for (const d of decorations) {
    if (d.kind === 'tree') {
      ctx.fillStyle = '#2f6b33';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f8a44';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#e8e0cc';
      ctx.fillRect(d.x - 42, d.y - 12, 84, 24);
      ctx.fillStyle = '#c94f4f';
      ctx.fillRect(d.x - 42, d.y - 12, 84, 7);
      ctx.fillStyle = '#3a3f4a';
      for (let i = 0; i < 5; i += 1) ctx.fillRect(d.x - 36 + i * 16, d.y - 2, 8, 8);
    }
  }
}

function drawTrack(ctx) {
  // Curbs: a wide red-white dashed ribbon under the asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([26, 26]);
  ctx.lineDashOffset = 0;
  ctx.strokeStyle = PALETTE.curbRed;
  ctx.lineWidth = TRACK_HALF * 2 + 12;
  traceTrack(ctx);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.curbWhite;
  ctx.lineDashOffset = 26;
  traceTrack(ctx);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt.
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK_HALF * 2;
  traceTrack(ctx);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = TRACK_HALF * 2 + 2;
  ctx.globalAlpha = 0.35;
  traceTrack(ctx);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Dashed centre line.
  ctx.setLineDash([18, 26]);
  ctx.strokeStyle = PALETTE.centreLine;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.7;
  traceTrack(ctx);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Boost pads: orange chevrons across the road.
  for (const zone of BOOST_ZONES) {
    const mid = (zone.start + zone.end) / 2;
    const p = sampleAt(Math.round((mid / TRACK_LENGTH) * SAMPLE_COUNT));
    const ahead = sampleAt(Math.round((mid / TRACK_LENGTH) * SAMPLE_COUNT) + 4);
    const a = Math.atan2(ahead[1] - p[1], ahead[0] - p[0]);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(a);
    ctx.fillStyle = '#ff8c1a';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-14 + i * 22, -TRACK_HALF + 8);
      ctx.lineTo(2 + i * 22, 0);
      ctx.lineTo(-14 + i * 22, TRACK_HALF - 8);
      ctx.lineTo(-2 + i * 22, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  // Start/finish: a checkered band across the road.
  const line = startLine();
  const rows = 2;
  const cols = 8;
  const dx = (line.x2 - line.x1) / cols;
  const dy = (line.y2 - line.y1) / cols;
  const px = -dy * 0.9;
  const py = dx * 0.9;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      const x = line.x1 + dx * c + px * r;
      const y = line.y1 + dy * c + py * r;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineTo(x + dx + px, y + dy + py);
      ctx.lineTo(x + px, y + py);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -14, -7, 30, 16, 6);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -15, -8, 30, 16, 6);
  ctx.fill();
  // Nose stripe (white for the player, dark for rivals).
  ctx.fillStyle = car.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.35)';
  ctx.fillRect(-2, -8, 5, 16);
  // Windshield and rear window.
  ctx.fillStyle = '#18202e';
  roundRect(ctx, 2, -6, 7, 12, 2);
  ctx.fill();
  roundRect(ctx, -11, -6, 4, 12, 2);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(-17, -9, 3, 18);
  // Wheels.
  ctx.fillStyle = '#14161a';
  ctx.fillRect(-10, -10, 7, 3);
  ctx.fillRect(-10, 7, 7, 3);
  ctx.fillRect(6, -10, 7, 3);
  ctx.fillRect(6, 7, 7, 3);
  ctx.restore();
  // Name tag above the car.
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(car.name, car.x + 1, car.y - 15 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(car.name, car.x, car.y - 15);
  // Boost flame.
  if (car.boost > 0) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = '#ff9d00';
    ctx.beginPath();
    ctx.moveTo(-17, -5);
    ctx.lineTo(-30 - Math.random() * 8, 0);
    ctx.lineTo(-17, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHud(ctx, state) {
  const player = state.cars[0];
  const pos = positionOf(state, player);
  const lapShown = Math.min(player.lap, RACE_LAPS);
  const kmh = Math.max(0, Math.round(Math.abs(player.speed) * 0.55));

  // Top-left: lap and position.
  panel(ctx, 14, 12, 218, 74);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('LAP', 30, 34);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(`${lapShown}/${RACE_LAPS}`, 30, 66);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 30px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'}`, 216, 66);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('PLACE', 168, 34);

  // Top-centre: race time and best lap.
  panel(ctx, CENTER_X - 150, 12, 300, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('TIME', CENTER_X, 34);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(formatTime(state.raceMs), CENTER_X, 66);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText(`BEST LAP  ${formatTime(player.bestLapMs)}`, CENTER_X, 80);

  // Top-right: speed.
  panel(ctx, FIELD.width - 232, 12, 218, 74);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText(String(kmh), FIELD.width - 66, 62);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText('km/h', FIELD.width - 30, 62);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('SPEED', FIELD.width - 216, 34);

  // Boost meter, bottom-left, only while it matters.
  if (player.boost > 0) {
    panel(ctx, 14, FIELD.height - 52, 190, 38);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText('BOOST', 28, FIELD.height - 27);
    ctx.fillStyle = '#ff8c1a';
    roundRect(ctx, 88, FIELD.height - 38, 100 * (player.boost / 1.25), 12, 6);
    ctx.fill();
  }
  // Off-track warning.
  if (player.offTrack && state.running) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb02e';
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('OFF TRACK — SLOW!', CENTER_X, FIELD.height - 24);
  }
  // Controls hint, bottom-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText('↑ accelerate · ↓ brake · ← → steer · P pause · M mute', FIELD.width - 14, FIELD.height - 14);
}

function drawCountdown(ctx, state) {
  if (state.countdownMs <= 0 || state.running) return;
  const n = Math.ceil(state.countdownMs / 1000);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 110px ${FONT}`;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillText(String(n), CENTER_X + 4, CENTER_Y + 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(n), CENTER_X, CENTER_Y);
  ctx.font = `700 22px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('GET READY', CENTER_X, CENTER_Y + 84);
}

function drawTitle(ctx, state, bestMs) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  SUNSET.forEach((color, i) => grad.addColorStop(i / (SUNSET.length - 1), color));
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.globalAlpha = 1;
  // Sun, up in the top-right sky, clear of the title text.
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(1050, 150, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,217,138,0.35)';
  ctx.beginPath();
  ctx.arc(1050, 150, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 84px ${FONT}`;
  ctx.fillText('SUNDOWN', CENTER_X, 170);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('CIRCUIT', CENTER_X, 252);
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText('Three laps. Four cars. One sunset. Beat the pack home.', CENTER_X, 310);
  ctx.font = `600 18px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('↑ / W accelerate   ↓ / S brake   ← → / A D steer   P pause   M mute', CENTER_X, 360);
  ctx.fillText('Orange chevrons are boost pads — grass slows you down.', CENTER_X, 390);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 26px ${FONT}`;
  // The blink is driven by the race clock, so a staged screenshot is deterministic.
  const blink = Math.floor(state.raceMs / 500) % 2 === 0;
  if (blink) ctx.fillText('PRESS SPACE TO RACE', CENTER_X, 450);
  if (bestMs > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(`Your best race: ${formatTime(bestMs)}`, CENTER_X, 500);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `600 14px ${FONT}`;
  ctx.fillText('MIRA · JUNO · KIP — your rivals on the grid', CENTER_X, 560);
}

function drawFinish(ctx, state, bestMs) {
  ctx.fillStyle = 'rgba(10, 12, 24, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const player = state.cars[0];
  const pos = positionOf(state, player);
  const order = [...state.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return (a.finishMs || Infinity) - (b.finishMs || Infinity);
  });
  panel(ctx, CENTER_X - 300, 90, 600, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = pos === 1 ? PALETTE.gold : '#ffffff';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(pos === 1 ? 'YOU WIN!' : 'RACE OVER', CENTER_X, 160);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(`You finished ${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} of 4`, CENTER_X, 200);
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(`Total time  ${formatTime(player.finishMs)}`, CENTER_X, 250);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(`Best lap  ${formatTime(player.bestLapMs)}`, CENTER_X, 284);
  // Results table.
  ctx.textAlign = 'left';
  ctx.font = `700 19px ${FONT}`;
  let y = 340;
  for (const car of order) {
    const place = order.indexOf(car) + 1;
    ctx.fillStyle = car.color;
    ctx.fillText(`${place}.`, CENTER_X - 240, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(car.name, CENTER_X - 200, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = car.finished ? '#ffffff' : PALETTE.muted;
    ctx.fillText(car.finished ? formatTime(car.finishMs) : `LAP ${Math.min(car.lap, RACE_LAPS)}/${RACE_LAPS}`, CENTER_X + 240, y);
    ctx.textAlign = 'left';
    y += 32;
  }
  if (bestMs > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(`All-time best race: ${formatTime(bestMs)}`, CENTER_X, 486);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText('PRESS R TO RACE AGAIN', CENTER_X, 530);
}

export function createRenderer(canvas, decorations) {
  const ctx = canvas.getContext('2d');
  const scaleCanvas = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = FIELD.width * dpr;
    canvas.height = FIELD.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  scaleCanvas();
  window.addEventListener('resize', scaleCanvas);

  // The circuit never changes, so paint it once onto an offscreen canvas and blit it
  // every frame: redrawing the whole track (four thick strokes of a 336-point path,
  // grass stripes, trees, stands) each frame is far too slow under software rendering,
  // and a stalled frame loop is what a player would feel as the game freezing.
  const staticLayer = document.createElement('canvas');
  staticLayer.width = FIELD.width;
  staticLayer.height = FIELD.height;
  const staticCtx = staticLayer.getContext('2d');
  drawGrass(staticCtx, decorations);
  drawTrack(staticCtx);

  return {
    draw(state, screen, bestMs) {
      ctx.clearRect(0, 0, FIELD.width, FIELD.height);
      ctx.drawImage(staticLayer, 0, 0, FIELD.width, FIELD.height);
      if (screen === SCREEN_TITLE) {
        for (const car of state.cars) drawCar(ctx, car);
        drawTitle(ctx, state, bestMs);
        return;
      }
      // Dust kicked up by cars on the grass.
      for (const car of state.cars) {
        if (car.offTrack && Math.abs(car.speed) > 120) {
          ctx.fillStyle = 'rgba(210, 190, 150, 0.5)';
          ctx.beginPath();
          ctx.arc(car.x - Math.cos(car.angle) * 18, car.y - Math.sin(car.angle) * 18, 6 + Math.random() * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const car of state.cars) drawCar(ctx, car);
      drawHud(ctx, state);
      drawCountdown(ctx, state);
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(10, 12, 24, 0.6)';
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 56px ${FONT}`;
        ctx.fillText('PAUSED', CENTER_X, CENTER_Y);
        ctx.font = `600 20px ${FONT}`;
        ctx.fillText('Press P to keep racing', CENTER_X, CENTER_Y + 44);
      }
      if (screen === SCREEN_OVER) drawFinish(ctx, state, bestMs);
    },
  };
}
