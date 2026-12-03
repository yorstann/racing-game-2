// Teluk Senja Grand Prix — the race itself: laps, checkpoints, live
// positions, timing, countdown and the results table with the race story.

import { TOTAL_LAPS } from './config.js';
import { raceDistance } from './physics.js';

const CHECKPOINTS = [0.25, 0.5, 0.75];

/** Advance one car across a checkpoint or the start/finish line. */
export function lapCheck(car, state, events) {
  const frac = (((car.z % state.track.length) + state.track.length) % state.track.length) / state.track.length;
  for (let i = 0; i < 3; i++) {
    if (!car.passed[i] && frac >= CHECKPOINTS[i] && frac < CHECKPOINTS[i] + 0.3) car.passed[i] = true;
  }
  // Wrapped from near the end of the lap back to the start = crossed the line.
  if (car.prevFrac > 0.85 && frac < 0.15) {
    if (car.passed.every(Boolean)) {
      const lapMs = state.raceMs - car.lapStartMs;
      car.lapTimes.push(lapMs);
      if (car.bestLapMs == null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lapStartMs = state.raceMs;
      car.passed = [false, false, false];
      if (car.lap >= TOTAL_LAPS) {
        car.finished = true;
        car.finishMs = state.raceMs;
        events.push(car === state.player ? 'playerFinish' : 'rivalFinish');
      } else {
        car.lap += 1;
        if (car === state.player) events.push('lap');
      }
    }
  }
  car.prevFrac = frac;
}

/** Live position of a car (1 = leading) by race distance. */
export function positionOf(state, car) {
  const mine = raceDistance(car, state.track);
  let place = 1;
  for (const other of state.cars) {
    if (other === car) continue;
    if (raceDistance(other, state.track) > mine) place += 1;
  }
  return place;
}

/** Build the results table once every car has finished (or the player has). */
export function buildResults(state) {
  const rows = state.cars.map((car) => ({
    name: car.name,
    number: car.number,
    color: car.color,
    shape: car.shape,
    total: car.finished ? car.finishMs : null,
    bestLap: car.bestLapMs,
    topSpeed: car.topSpeedKmh ?? 0,
    overtakes: car.overtakes,
    finished: car.finished,
    distance: raceDistance(car, state.track),
  }));
  rows.sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.total - b.total;
    return b.distance - a.distance;
  });
  const playerRow = rows.findIndex((r) => r.name === state.player.name);
  return {
    rows,
    playerPlace: playerRow + 1,
    playerWon: playerRow === 0,
    story: storyLine(state, rows),
  };
}

/** One line that tells the race story for the results screen. */
function storyLine(state, rows) {
  const me = state.player;
  const best = rows[0];
  if (rows[0].name === me.name) {
    return `You led from the front and took the bay — best lap ${fmtLap(me.bestLapMs)}.`;
  }
  const gap = Math.round((rows[0].total - me.finishMs) / 100) / 10;
  return `${best.name} beat you by ${gap}s — your ${me.overtakes} overtakes kept it close.`;
}

function fmtLap(ms) {
  if (ms == null) return '--:--.---';
  const total = Math.round(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(total % 1000).padStart(3, '0')}`;
}

/** Countdown: 3 lights, then GO. Returns 'count' | 'go' | null each step. */
export function stepCountdown(state, dt) {
  if (state.countdownMs <= 0) return null;
  const before = Math.ceil(state.countdownMs / 1000);
  state.countdownMs -= dt * 1000;
  if (state.countdownMs <= 0) {
    state.running = true;
    return 'go';
  }
  const after = Math.ceil(state.countdownMs / 1000);
  return after < before ? 'count' : null;
}
