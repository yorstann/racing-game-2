// Teluk Senja Grand Prix — boot and the one loop: read input, advance the
// world in fixed 1/60 s steps, paint. Screens: title, countdown, race,
// pause, results. ?shot=cover|hairpin|boost|finish (with &seed=N) stages a
// scene for a screenshot and sets window.__shotReady. ?auto=1 lets the
// autopilot drive the player.

import { VIEW_W, VIEW_H, PLAYER_CARS, MAX_SPEED } from './config.js';
import { buildTrack } from './track.js';
import { createWorld, stepWorld, autopilotInput, STEP } from './world.js';
import { renderRace } from './render.js';
import {
  SCREEN_TITLE, SCREEN_COUNT, SCREEN_RACE, SCREEN_PAUSE, SCREEN_RESULTS,
  drawHud, drawCountdown, drawTitle, drawPause, drawResults, buildMinimap,
} from './hud.js';
import { positionOf } from './race.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const auto = params.get('auto') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (Math.floor(Math.random() * 4294967296) || 7);
const carParam = Number.parseInt(params.get('car') ?? '', 10);
let carIndex = Number.isInteger(carParam) && carParam >= 0 && carParam < PLAYER_CARS.length ? carParam : 0;
let cockpit = params.get('cockpit') === '1'; // ?cockpit=1 starts in the in-car view

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const track = buildTrack(seed);
const input = createInput(canvas);
const audio = createAudio();
const minimap = buildMinimap(track);

let screen = SCREEN_TITLE;
let world = createWorld(track, seed, PLAYER_CARS[carIndex]);
let bestMs = readBest();
let last = performance.now();
let accumulator = 0;
let soundOn = true;
let currentButtons = [];
let fov = 1.0;

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem('teluk-best-lap') ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem('teluk-best-lap', String(value)); }
  catch { /* storage off: best lap lasts this visit only */ }
}

function setStatus(text) { statusEl.textContent = text; }

function newRace() {
  world = createWorld(track, seed, PLAYER_CARS[carIndex]);
  world.playerDef = PLAYER_CARS[carIndex];
  screen = SCREEN_COUNT;
  setStatus('Race starting. Three laps of the Teluk Senja bay circuit.');
}

function showResults() {
  screen = SCREEN_RESULTS;
  const r = world.results;
  if (r && r.playerWon) audio.fanfare();
  if (world.player.bestLapMs && (bestMs === 0 || world.player.bestLapMs < bestMs)) {
    bestMs = world.player.bestLapMs;
    saveBest(bestMs);
  }
  setStatus(`Race complete. You finished ${r ? r.playerPlace : '?'} of ${world.cars.length}.`);
}

/** React to world events (lap, finish, bumps, boosts). */
function handleEvents(events) {
  for (const ev of events) {
    if (ev === 'count') audio.countBeep(false);
    if (ev === 'go') { audio.countBeep(true); setStatus('Go!'); }
    if (ev === 'lap') {
      audio.lapBeep();
      const p = world.player;
      world.flash = p.lap >= 3 ? 'FINAL LAP' : `LAP ${p.lap}`;
      world.flashUntil = performance.now() / 1000 + 2;
      setStatus(`Lap ${p.lap} of 3.`);
    }
    if (ev === 'playerFinish') {
      world.flash = 'FINISH!';
      world.flashUntil = performance.now() / 1000 + 2.5;
      setStatus('You crossed the finish line.');
    }
    if (ev === 'bump') audio.bump();
    if (ev === 'boost') audio.boost();
    if (ev === 'overtake') audio.overtake();
  }
}

function update(dt, tSec) {
  // Global keys.
  if (input.consume('KeyM')) {
    soundOn = audio.toggleMute();
  }
  if (input.consume('KeyC')) {
    cockpit = !cockpit;
    setStatus(cockpit ? 'Cockpit view. Press C for the chase camera.' : 'Chase view. Press C for the cockpit.');
  }
  if (screen === SCREEN_TITLE) {
    if (input.consume('Digit1')) carIndex = 0;
    if (input.consume('Digit2')) carIndex = 1;
    if (input.consume('Digit3')) carIndex = 2;
    if (input.consume('Enter')) {
      audio.unlock();
      newRace();
    }
    // Attract mode: the demo race keeps driving behind the menu.
    const events = [];
    stepWorld(world, autopilotInput(world), dt, events);
    if (world.raceOver) {
      world = createWorld(track, seed, PLAYER_CARS[carIndex]);
      world.running = true;
      world.countdownMs = 0;
    }
  } else if (screen === SCREEN_COUNT || screen === SCREEN_RACE) {
    if (input.consume('KeyP')) {
      screen = SCREEN_PAUSE;
      audio.engineOff();
      setStatus('Paused.');
    }
    if (input.consume('KeyR')) newRace();
  } else if (screen === SCREEN_PAUSE) {
    if (input.consume('KeyP') || input.consume('Enter')) {
      screen = world.running ? SCREEN_RACE : SCREEN_COUNT;
    }
    if (input.consume('KeyR')) newRace();
  } else if (screen === SCREEN_RESULTS) {
    if (input.consume('KeyR') || input.consume('Enter')) newRace();
  }

  // Mouse clicks on this frame's buttons are handled after paint registers them.
  const click = input.consumeClick();
  if (click) handleClick(click);

  // Advance the world.
  if (screen === SCREEN_COUNT || screen === SCREEN_RACE) {
    const events = [];
    const controls = auto ? autopilotInput(world) : input.action();
    stepWorld(world, controls, dt, events);
    handleEvents(events);
    if (screen === SCREEN_COUNT && world.running) screen = SCREEN_RACE;
    if (world.raceOver && screen !== SCREEN_RESULTS) showResults();
    const p = world.player;
    audio.engine(Math.min(1, Math.abs(p.speed) / MAX_SPEED), p.boosting, p.offRoad);
  } else {
    audio.engineOff();
  }
}

function handleClick(click) {
  for (const b of currentButtons) {
    if (click === b.id) {
      audio.unlock();
      if (b.id === 'start' || b.id === 'again') newRace();
      else if (b.id === 'sound') soundOn = audio.toggleMute();
      else if (b.id === 'cockpit') cockpit = !cockpit;
      else if (b.id.startsWith('car-')) carIndex = Number(b.id.slice(4));
      return;
    }
  }
}

function frame(now) {
  const tSec = now / 1000;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > MAX_FRAME) dt = MAX_FRAME;
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    update(STEP, tSec);
    accumulator -= STEP;
    steps++;
  }
  if (steps === 5) accumulator = 0;

  // View state for the renderer and HUD.
  const steer = (input.action().right ? 1 : 0) - (input.action().left ? 1 : 0);
  const view = {
    shake: world.shake ?? 0,
    steerVis: steer * 0.6,
    braking: input.action().down,
    place: world.player ? positionOf(world, world.player) : 1,
    boostFill: world.player.boosting ? 1 : world.player.drafting ? 0.9 : 0.45,
    minimap,
    carIndex,
    soundOn,
    fov: 1.0,
    cockpit,
    particles: world.particles ?? [],
  };

  if (screen === SCREEN_TITLE) {
    renderRace(ctx, world, view, tSec);
    currentButtons = drawTitle(ctx, view, tSec);
  } else if (screen === SCREEN_COUNT || screen === SCREEN_RACE) {
    renderRace(ctx, world, view, tSec);
    currentButtons = drawHud(ctx, world, view, tSec);
    if (screen === SCREEN_COUNT) drawCountdown(ctx, world);
  } else if (screen === SCREEN_PAUSE) {
    renderRace(ctx, world, view, tSec);
    drawHud(ctx, world, view, tSec);
    drawPause(ctx);
    currentButtons = [];
  } else if (screen === SCREEN_RESULTS) {
    renderRace(ctx, world, view, tSec);
    currentButtons = drawResults(ctx, world.results, tSec);
  }
  input.setButtons(currentButtons);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Debug handle for playtesting: state, not cheats for the player.
window.__teluk = {
  screen: () => screen,
  state: () => {
    const w = world;
    const p = w.player;
    return {
      screen, lap: p.lap, speedKmh: Math.round((p.speed / MAX_SPEED) * 312),
      position: +p.z.toFixed(1), place: positionOf(w, p),
      raceMs: Math.round(w.raceMs), countdownMs: Math.round(w.countdownMs),
      raceOver: w.raceOver, finished: p.finished, cockpit,
      player: { x: +p.x.toFixed(2), speed: Math.round(p.speed) },
      ai: w.cars.slice(1).map((c) => ({ name: c.name, lap: c.lap, z: Math.round(c.z), finished: c.finished })),
      results: w.results ? { playerPlace: w.results.playerPlace, rows: w.results.rows.map((r) => r.name) } : null,
    };
  },
  start: () => newRace(),
  bestLapMs: () => bestMs,
};

if (shot) {
  // Staged screenshot mode: paint the scene twice, then signal readiness.
  const staged = stageShot(shot, seed, carIndex);
  world = staged.world;
  screen = staged.screen;
  fov = staged.view.fov ?? 1.0;
  cockpit = staged.view.cockpit ?? cockpit;
  if (screen === SCREEN_TITLE) {
    world.running = true;
    world.countdownMs = 0;
  }
  let painted = 0;
  function paint() {
    const tSec = performance.now() / 1000;
    const view = {
      shake: 0,
      steerVis: 0,
      braking: false,
      place: world.player ? positionOf(world, world.player) : 1,
      boostFill: world.player.boosting ? 1 : 0.6,
      minimap,
      carIndex,
      soundOn: true,
      fov,
      cockpit,
      particles: world.particles ?? [],
    };
    if (screen === SCREEN_TITLE) {
      renderRace(ctx, world, view, tSec);
      currentButtons = drawTitle(ctx, view, tSec);
    } else if (screen === SCREEN_RACE) {
      renderRace(ctx, world, view, tSec);
      drawHud(ctx, world, view, tSec);
    } else if (screen === SCREEN_RESULTS) {
      renderRace(ctx, world, view, tSec);
      currentButtons = drawResults(ctx, world.results, tSec);
    }
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  // Title attract mode: the demo race runs behind the menu.
  world.running = true;
  world.countdownMs = 0;
  setStatus('Teluk Senja Grand Prix. Pick a car, then press Enter or click START RACE.');
  requestAnimationFrame(frame);
}
