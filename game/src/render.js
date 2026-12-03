// Teluk Senja Grand Prix — the pseudo-3D renderer: perspective projection
// of the road, roadside sprites, rival cars, the player's car, particles,
// speed lines and camera shake. Canvas 2D only, no libraries, no network.

import {
  VIEW_W, VIEW_H, SEG_LEN, ROAD_W, CAM_HEIGHT, CAM_DEPTH, DRAW_DIST,
  FOG_DENSITY, MAX_SPEED, RUMBLE, PALETTE,
} from './config.js';
import { drawSky } from './scenery.js';
import { segmentAt } from './track.js';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function fogAlpha(n) { return 1 / Math.exp((n * n * FOG_DENSITY)); }

/** Project a road point into screen space. */
function project(p, camX, camY, camZ, depth) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = depth / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + p.screen.scale * p.camera.x * (VIEW_W / 2));
  p.screen.y = Math.round(VIEW_H / 2 - p.screen.scale * p.camera.y * (VIEW_H / 2));
  p.screen.w = Math.round(p.screen.scale * ROAD_W * (VIEW_W / 2));
}

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function groundColors(seg) {
  if (seg.name === 'LAGUNA') return { light: PALETTE.sea, dark: PALETTE.seaDeep };
  if (seg.name === 'PANTAI' || seg.name === 'BOOST') return { light: PALETTE.sandLight, dark: PALETTE.sandDark };
  return { light: PALETTE.grassLight, dark: PALETTE.grassDark };
}

/** One road slice: ground, rumble, asphalt, lanes, boost glow, fog. */
function renderSegment(ctx, seg, x1, y1, w1, x2, y2, w2, fog) {
  const ground = groundColors(seg);
  const band = Math.floor(seg.index / RUMBLE) % 2 === 0;
  const grass = band ? ground.light : ground.dark;
  const rumble = band ? PALETTE.rumbleLight : PALETTE.rumbleDark;
  const road = band ? PALETTE.roadLight : PALETTE.roadDark;

  ctx.fillStyle = grass;
  ctx.fillRect(0, y2, VIEW_W, y1 - y2);

  const r1 = w1 / 5;
  const r2 = w2 / 5;
  poly(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, rumble);
  poly(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, rumble);
  poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, road);

  // Lane dashes.
  if (band) {
    const l1 = w1 / 3;
    const l2 = w2 / 3;
    poly(ctx, x1 - l1, y1, x1 - l1 + 2, y1, x2 - l2 + 2, y2, x2 - l2, y2, PALETTE.lane);
    poly(ctx, x1 + l1, y1, x1 + l1 + 2, y1, x2 + l2 + 2, y2, x2 + l2, y2, PALETTE.lane);
  }

  // Boost pad: glowing chevrons across the road, one per few segments so
  // they read as a pad and never merge into a solid block far away.
  if (seg.boost && seg.index % 4 === 0) {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.85)';
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const cw = (w1 + w2) / 2;
    const ch = Math.max(2, (y1 - y2) * 0.7);
    ctx.beginPath();
    ctx.moveTo(cx - cw * 0.7, cy - ch); ctx.lineTo(cx, cy + ch * 0.4); ctx.lineTo(cx + cw * 0.7, cy - ch);
    ctx.lineTo(cx + cw * 0.7, cy + ch * 0.2); ctx.lineTo(cx, cy + ch * 1.4); ctx.lineTo(cx - cw * 0.7, cy + ch * 0.2);
    ctx.closePath();
    ctx.fill();
  }

  // Warm sunset fog: nothing up close, thickening into the horizon.
  if (fog < 0.98) {
    ctx.fillStyle = `rgba(255, 154, 82, ${(1 - fog) * 0.6})`;
    ctx.fillRect(0, y2, VIEW_W, y1 - y2);
  }
}

/** A roadside sprite, drawn scaled by the segment's projection. Sizes are in
 * world units: ux/uy convert one world unit to screen pixels at this depth. */
function drawSprite(ctx, sprite, seg, tSec, scale, destX, destY, clipY) {
  const ux = scale * (VIEW_W / 2);
  const uy = scale * (VIEW_H / 2);
  if (ux < 0.03) return; // too far away to see
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, clipY);
  ctx.clip();
  const sway = Math.sin(tSec * 1.6 + sprite.variant * 2.1) * 0.06;
  if (sprite.kind === 'palm') {
    const h = 1500 * uy * (1 + sprite.variant * 0.12);
    const topX = destX + sway * h;
    const topY = destY - h;
    ctx.strokeStyle = PALETTE.palmTrunk;
    ctx.lineWidth = Math.max(1.5, 60 * ux);
    ctx.beginPath();
    ctx.moveTo(destX, destY);
    ctx.quadraticCurveTo(destX + sway * h * 0.5, destY - h * 0.55, topX, topY);
    ctx.stroke();
    ctx.strokeStyle = sprite.variant % 2 ? PALETTE.palmLeaf : PALETTE.palmLeaf2;
    ctx.lineWidth = Math.max(1.5, 42 * ux);
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.15 - (i * Math.PI) / 5.2 + sway;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(
        topX + Math.cos(a) * 380 * ux, topY + Math.sin(a) * 240 * uy - 70 * uy,
        topX + Math.cos(a) * 700 * ux, topY + Math.sin(a) * 470 * uy + 130 * uy,
      );
      ctx.stroke();
    }
    // Coconuts.
    ctx.fillStyle = '#6b4a2b';
    ctx.beginPath();
    ctx.arc(topX - 36 * ux, topY + 36 * uy, 30 * ux, 0, Math.PI * 2);
    ctx.arc(topX + 36 * ux, topY + 44 * uy, 30 * ux, 0, Math.PI * 2);
    ctx.fill();
  } else if (sprite.kind === 'billboard') {
    const bw = 1300 * ux;
    const bh = 480 * uy;
    ctx.fillStyle = '#2b2e35';
    ctx.fillRect(destX - 26 * ux, destY - bh - 240 * uy, 52 * ux, 240 * uy);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(destX - bw / 2, destY - bh - 240 * uy, bw, bh);
    ctx.strokeStyle = PALETTE.grandstandRoof;
    ctx.lineWidth = Math.max(1, 16 * ux);
    ctx.strokeRect(destX - bw / 2, destY - bh - 240 * uy, bw, bh);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold ${Math.max(8, 190 * uy)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sprite.variant, destX, destY - bh / 2 - 240 * uy);
  } else if (sprite.kind === 'grandstand') {
    const gw = 3200 * ux;
    const gh = 900 * uy;
    ctx.fillStyle = PALETTE.grandstand;
    ctx.fillRect(destX - gw / 2, destY - gh, gw, gh);
    ctx.fillStyle = PALETTE.grandstandRoof;
    ctx.fillRect(destX - gw / 2 - 50 * ux, destY - gh - 110 * uy, gw + 100 * ux, 110 * uy);
    const dots = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 9; c++) {
        const bob = Math.sin(tSec * 5 + r * 1.7 + c * 0.9 + sprite.variant) * 22 * uy;
        ctx.fillStyle = dots[(r + c + sprite.variant) % 4];
        ctx.beginPath();
        ctx.arc(destX - gw / 2 + 130 * ux + c * (gw - 260 * ux) / 8, destY - gh + 190 * uy + r * 230 * uy + bob, 55 * ux, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (sprite.kind === 'flag') {
    const fh = 800 * uy;
    ctx.strokeStyle = '#e8e4d2';
    ctx.lineWidth = Math.max(1, 18 * ux);
    ctx.beginPath();
    ctx.moveTo(destX, destY);
    ctx.lineTo(destX, destY - fh);
    ctx.stroke();
    const wave = Math.sin(tSec * 6 + sprite.variant * 2) * 55 * ux;
    ctx.fillStyle = ['#ff5a2a', '#22d3ee', '#f5c518'][sprite.variant % 3];
    ctx.beginPath();
    ctx.moveTo(destX, destY - fh);
    ctx.quadraticCurveTo(destX + 170 * ux, destY - fh + wave, destX + 320 * ux, destY - fh + 75 * uy + wave);
    ctx.lineTo(destX, destY - fh + 150 * uy);
    ctx.closePath();
    ctx.fill();
  } else if (sprite.kind === 'crowd') {
    for (let i = 0; i < 7; i++) {
      const bob = Math.sin(tSec * 6 + i * 1.3 + sprite.variant) * 28 * uy;
      const x = destX - 380 * ux + i * 130 * ux;
      ctx.fillStyle = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD][(i + sprite.variant) % 4];
      ctx.beginPath();
      ctx.arc(x, destY - 72 * uy + bob, 46 * ux, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - 46 * ux, destY - 36 * uy + bob, 92 * ux, 110 * uy);
    }
  }
  ctx.restore();
}

/** A car seen from behind, drawn at screen position with width w. */
export function drawCarRear(ctx, car, x, y, w, tSec, opts = {}) {
  const h = w * 0.62;
  const bounce = opts.bounce ?? 0;
  const yy = y + bounce;
  ctx.save();
  ctx.translate(x, yy);
  if (opts.tilt) ctx.rotate(opts.tilt);
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.42, w * 0.52, h * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#15181d';
  const ww = w * 0.14;
  const wh = h * 0.34;
  ctx.fillRect(-w * 0.5, -h * 0.1, ww, wh);
  ctx.fillRect(w * 0.5 - ww, -h * 0.1, ww, wh);
  // Body by silhouette.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = Math.max(1, w * 0.02);
  ctx.beginPath();
  if (car.shape === 'dart') {
    ctx.moveTo(-w * 0.42, h * 0.3);
    ctx.lineTo(-w * 0.3, -h * 0.28);
    ctx.lineTo(-w * 0.12, -h * 0.42);
    ctx.lineTo(w * 0.12, -h * 0.42);
    ctx.lineTo(w * 0.3, -h * 0.28);
    ctx.lineTo(w * 0.42, h * 0.3);
    ctx.closePath();
  } else if (car.shape === 'pickup') {
    ctx.rect(-w * 0.48, -h * 0.34, w * 0.96, h * 0.64);
  } else {
    ctx.moveTo(-w * 0.48, h * 0.3);
    ctx.quadraticCurveTo(-w * 0.5, -h * 0.2, -w * 0.34, -h * 0.36);
    ctx.lineTo(w * 0.34, -h * 0.36);
    ctx.quadraticCurveTo(w * 0.5, -h * 0.2, w * 0.48, h * 0.3);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  // Roof / cabin.
  ctx.fillStyle = car.roof;
  ctx.beginPath();
  if (car.shape === 'pickup') ctx.rect(-w * 0.3, -h * 0.52, w * 0.6, h * 0.26);
  else {
    ctx.moveTo(-w * 0.3, -h * 0.3);
    ctx.lineTo(-w * 0.2, -h * 0.5);
    ctx.lineTo(w * 0.2, -h * 0.5);
    ctx.lineTo(w * 0.3, -h * 0.3);
    ctx.closePath();
  }
  ctx.fill();
  // Rear wing / spoiler.
  ctx.fillStyle = car.trim;
  const wingY = -h * (car.shape === 'dart' ? 0.52 : 0.44);
  ctx.fillRect(-w * 0.52, wingY, w * 1.04, h * 0.07);
  ctx.fillRect(-w * 0.44, wingY + h * 0.06, w * 0.05, h * 0.12);
  ctx.fillRect(w * 0.39, wingY + h * 0.06, w * 0.05, h * 0.12);
  // Taillights (bright when braking).
  ctx.fillStyle = opts.braking ? '#ff2d2d' : '#c22';
  ctx.shadowColor = '#ff2d2d';
  ctx.shadowBlur = opts.braking ? 14 : 4;
  ctx.fillRect(-w * 0.4, h * 0.08, w * 0.26, h * 0.09);
  ctx.fillRect(w * 0.14, h * 0.08, w * 0.26, h * 0.09);
  ctx.shadowBlur = 0;
  // Number plate.
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(-w * 0.14, h * 0.1, w * 0.28, h * 0.2);
  ctx.fillStyle = '#111';
  ctx.font = `bold ${Math.max(8, w * 0.16)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.number, 0, h * 0.2);
  // Boost flame.
  if (opts.boosting) {
    const fl = (0.6 + Math.sin(tSec * 30) * 0.25) * h * 0.9;
    ctx.fillStyle = 'rgba(34, 211, 238, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.12, h * 0.32);
    ctx.lineTo(0, h * 0.32 + fl);
    ctx.lineTo(w * 0.12, h * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 120, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.06, h * 0.32);
    ctx.lineTo(0, h * 0.32 + fl * 0.55);
    ctx.lineTo(w * 0.06, h * 0.32);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Dust / spray particles drifting behind the player car (screen space). */
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + p.age * 1.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Speed lines streaking in from the frame edges at high speed. */
export function drawSpeedLines(ctx, speedPct, tSec) {
  if (speedPct < 0.72) return;
  const a = clamp((speedPct - 0.72) / 0.28, 0, 1) * 0.5;
  ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? 0 : 1;
    const y = ((i * 97 + tSec * 900) % (VIEW_H * 0.9)) + VIEW_H * 0.05;
    const len = 40 + speedPct * 90;
    const x0 = side === 0 ? 6 : VIEW_W - 6 - len;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + (side === 0 ? len : -len), y + (side === 0 ? 6 : -6));
    ctx.stroke();
  }
}

/** Render the whole race view. `view` carries camera, shake and particles. */
export function renderRace(ctx, world, view, tSec) {
  const { track, cars, player } = world;
  const speedPct = player.speed / MAX_SPEED;
  const depth = CAM_DEPTH * (view.fov ?? 1) * (player.boosting ? 1.1 : 1);
  const shake = view.shake * 7;
  const shX = shake ? (Math.sin(tSec * 61) + Math.sin(tSec * 47)) * shake * 0.5 : 0;
  const shY = shake ? (Math.cos(tSec * 53) + Math.sin(tSec * 59)) * shake * 0.5 : 0;

  ctx.save();
  ctx.translate(shX, shY);

  // Sky, sun, clouds, birds.
  // The camera position wraps at the lap length; the cars' z keeps growing
  // for lap counting, so the render always uses the wrapped position.
  const camPos = ((world.position % track.length) + track.length) % track.length;
  const baseSeg = segmentAt(track, camPos);
  drawSky(ctx, tSec, speedPct, baseSeg.curve);

  // --- Road projection ---
  const basePercent = (camPos % SEG_LEN) / SEG_LEN;
  const playerSeg = segmentAt(track, camPos + (CAM_HEIGHT * CAM_DEPTH));
  const playerPercent = ((camPos + CAM_HEIGHT * CAM_DEPTH) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPercent);
  let maxY = VIEW_H;
  let x = 0;
  let dx = -(baseSeg.curve * basePercent);

  // Clear per-frame car buckets.
  for (const s of track.segments) s.cars.length = 0;
  for (const car of cars) {
    if (car === player) continue;
    const seg = segmentAt(track, car.z);
    seg.cars.push(car);
  }

  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSeg.index + n) % track.count];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = fogAlpha(n / DRAW_DIST);
    seg.clip = maxY;
    const camZ = camPos - (seg.looped ? track.length : 0);
    project(seg.p1, player.x * ROAD_W - x, playerY + CAM_HEIGHT, camZ, depth);
    project(seg.p2, player.x * ROAD_W - x - dx, playerY + CAM_HEIGHT, camZ, depth);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= depth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    renderSegment(ctx, seg, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w, seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg.fog);
    maxY = seg.p1.screen.y;
  }

  // --- Sprites and rival cars, back to front ---
  for (let n = DRAW_DIST - 1; n > 0; n--) {
    const seg = track.segments[(baseSeg.index + n) % track.count];
    for (const sprite of seg.sprites) {
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + scale * sprite.offset * ROAD_W * (VIEW_W / 2);
      const destY = seg.p1.screen.y;
      drawSprite(ctx, sprite, seg, tSec, scale, destX, destY, seg.clip);
    }
    for (const car of seg.cars) {
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + scale * car.x * ROAD_W * (VIEW_W / 2);
      const destY = seg.p1.screen.y;
      const w = scale * 700 * (VIEW_W / 2);
      if (w < 3 || destY > seg.clip + 4) continue;
      drawCarRear(ctx, car, destX, destY, w, tSec, { braking: car.speed < 100 });
    }
  }

  // --- The player's car ---
  const steer = view.steerVis;
  const bounce = player.offRoad ? Math.sin(tSec * 34) * 2.2 : Math.sin(tSec * 8) * 0.8;
  const carW = 300;
  const carX = VIEW_W / 2 + steer * 26;
  const carY = VIEW_H - 92;
  drawCarRear(ctx, player, carX, carY, carW, tSec, {
    tilt: steer * 0.05,
    bounce,
    braking: view.braking,
    boosting: player.boosting,
  });

  drawParticles(ctx, view.particles);
  drawSpeedLines(ctx, speedPct, tSec);

  ctx.restore();
  return { speedPct };
}
