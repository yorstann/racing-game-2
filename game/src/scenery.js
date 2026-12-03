// Teluk Senja Grand Prix — the living sky and roadside: drifting clouds,
// birds crossing the sun, palms whipping past, flags, crowds and billboards.
// The sky is a sunset gradient with a big low sun; clouds and birds move
// with time, so the world never sits still.

import { PALETTE, VIEW_W, VIEW_H } from './config.js';
import { makeRng } from './random.js';

// Clouds: fixed seeds, drift slowly across the sky, parallax with the road.
const CLOUDS = (() => {
  const rng = makeRng(20261203);
  const list = [];
  for (let i = 0; i < 9; i++) {
    list.push({
      x: rng.next(), y: 0.04 + rng.next() * 0.22,
      w: 0.10 + rng.next() * 0.16, h: 0.03 + rng.next() * 0.04,
      speed: 0.004 + rng.next() * 0.008, shade: 0.85 + rng.next() * 0.15,
    });
  }
  return list;
})();

// Birds: small flocks crossing the sky on their own slow clocks.
const BIRDS = (() => {
  const rng = makeRng(77);
  const list = [];
  for (let i = 0; i < 7; i++) {
    list.push({
      offset: rng.next(), y: 0.08 + rng.next() * 0.16,
      speed: 0.02 + rng.next() * 0.03, size: 5 + rng.next() * 5, flap: rng.next() * 6,
    });
  }
  return list;
})();

/** Paint the sunset sky, sun, clouds and birds. `curve` bends the sun's glow. */
export function drawSky(ctx, tSec, speedPct, curve) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.52);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H * 0.52);

  // The big low sun, breathing gently, with a halo.
  const sunX = VIEW_W * 0.72 - curve * VIEW_W * 0.02;
  const sunY = VIEW_H * 0.30 + Math.sin(tSec * 0.4) * 3;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
  halo.addColorStop(0, 'rgba(255, 179, 71, 0.55)');
  halo.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = PALETTE.sunCore;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds, tinted by the sunset.
  for (const c of CLOUDS) {
    const x = (((c.x + tSec * c.speed * 0.05) % 1.2) - 0.1) * VIEW_W;
    const y = c.y * VIEW_H;
    const w = c.w * VIEW_W;
    const h = c.h * VIEW_H;
    ctx.fillStyle = `rgba(255, 214, 186, ${0.55 * c.shade})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.28, y + h * 0.18, w / 3, h / 2.4, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w * 0.3, y + h * 0.22, w / 3.2, h / 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Birds crossing the sun's sky, wings flapping.
  ctx.strokeStyle = 'rgba(40, 20, 40, 0.85)';
  ctx.lineWidth = 2;
  for (const b of BIRDS) {
    const x = (((b.offset + tSec * b.speed) % 1.2) - 0.1) * VIEW_W;
    const y = b.y * VIEW_H + Math.sin(tSec * 1.3 + b.flap) * 6;
    const flap = Math.sin(tSec * 6 + b.flap) * b.size * 0.45;
    ctx.beginPath();
    ctx.moveTo(x - b.size, y - flap);
    ctx.quadraticCurveTo(x, y + b.size * 0.3, x + b.size, y - flap);
    ctx.stroke();
  }

  // Sea shimmer on the horizon strip.
  ctx.fillStyle = PALETTE.sea;
  ctx.fillRect(0, VIEW_H * 0.50, VIEW_W, VIEW_H * 0.02);
  ctx.fillStyle = 'rgba(207, 238, 245, 0.5)';
  for (let i = 0; i < 12; i++) {
    const x = ((i * 173 + tSec * 22) % (VIEW_W + 120)) - 60;
    ctx.fillRect(x, VIEW_H * 0.505 + (i % 3) * 2, 46, 2);
  }
}
