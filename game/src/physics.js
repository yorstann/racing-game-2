// Teluk Senja Grand Prix — driving: the player's car on the pseudo-3D road.
// Position is (x across the road in road-half-widths, z along the lap).
// Speed, steering, curves, off-road, boost pads, slipstream and bumps.

import { MAX_SPEED, SEG_LEN, TOTAL_LAPS } from './config.js';
import { segmentAt } from './track.js';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** A car on the road: player or rival. x is in road half-widths (-1..1 on road). */
export function makeCar(def, z, x) {
  return {
    name: def.name, shape: def.shape, color: def.color ?? def.body,
    roof: def.roof, trim: def.trim, number: def.number,
    z, x, speed: 0, width: 0.42,
    topMul: def.topSpeed ?? 1, accelMul: def.accel ?? 1, gripMul: def.grip ?? 1,
    skill: def.skill ?? 1,
    lap: 1, finished: false, finishMs: null, lapStartMs: 0,
    lapTimes: [], bestLapMs: null, overtakes: 0,
    boosting: false, boostMs: 0, drafting: false, offRoad: false,
    bumped: 0, wobble: 0, passed: [false, false, false],
  };
}

/**
 * Drive the player car one fixed step. Returns events for sound/effects:
 * 'boost', 'bump', 'offroad', 'draft'.
 */
export function drivePlayer(car, input, dt, track, raceMs, events) {
  const seg = segmentAt(track, car.z + SEG_LEN * 2);
  const speedPct = car.speed / MAX_SPEED;

  // Throttle / brake / coast.
  const accel = MAX_SPEED * 0.55 * car.accelMul;
  if (input.up) car.speed += accel * dt;
  else if (input.down) car.speed -= MAX_SPEED * 0.8 * dt;
  else car.speed -= MAX_SPEED * 0.18 * dt;

  // Curves push the car outward; grip fights it. Steering is sharper slow.
  const steerRate = 2.6 * (0.55 + 0.45 * (1 - speedPct));
  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const dx = dt * steerRate * speedPct;
  car.x += steer * dx * car.gripMul;
  car.x -= dx * speedPct * seg.curve * 0.32 * (2 - car.gripMul);

  // Boost pads: full-throttle launch with flame.
  const onPad = segmentAt(track, car.z).boost;
  if (onPad && car.speed > MAX_SPEED * 0.25) {
    if (!car.boosting) events.push('boost');
    car.boosting = true;
    car.boostMs += dt * 1000;
    car.speed += MAX_SPEED * 0.35 * dt;
  } else {
    car.boosting = false;
  }

  // Off-road: sand and grass cap the speed and shake the car.
  car.offRoad = Math.abs(car.x) > 1;
  const cap = car.boosting
    ? MAX_SPEED * 1.22 * car.topMul
    : MAX_SPEED * car.topMul * (car.offRoad ? 0.42 : 1);
  if (car.offRoad && car.speed > MAX_SPEED * 0.3) events.push('offroad');
  car.speed = clamp(car.speed, 0, cap);

  // Slipstream: tucked right behind a rival, the air pulls you along.
  car.drafting = false;

  car.z += car.speed * dt;
  car.wobble = car.offRoad ? Math.min(1, car.wobble + dt * 6) : Math.max(0, car.wobble - dt * 4);
  car.bumped = Math.max(0, car.bumped - dt);
  return seg;
}

/** Push two cars apart after a rub and scrub a little speed off both. A
 * short cooldown (the bumped timer) keeps one rub from firing every step,
 * so a faster car can still drive past. */
export function bumpCars(a, b, events) {
  if (a.bumped > 0 || b.bumped > 0) return;
  const overlap = (a.width + b.width) - Math.abs(a.x - b.x);
  if (overlap <= 0) return;
  const dir = a.x < b.x ? -1 : 1;
  a.x += dir * (overlap + 0.18);
  b.x -= dir * (overlap + 0.18);
  a.speed *= 0.95;
  b.speed *= 0.95;
  a.bumped = 0.5;
  b.bumped = 0.5;
  events.push('bump');
}

/** The player's distance along the whole race (lap-aware, for positions). */
export function raceDistance(car, track) {
  // A finished car has completed all TOTAL_LAPS laps, so it stays ahead of
  // every car still racing (its z just past the line would otherwise wrap
  // its distance back to the start of the final lap).
  const laps = car.finished ? TOTAL_LAPS : car.lap - 1;
  return laps * track.length + (((car.z % track.length) + track.length) % track.length);
}

export { clamp };
