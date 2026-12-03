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

// Distant mountain ridges on the horizon: two seeded polylines, far ridge
// lighter, near ridge darker, so the skyline never reads as a flat band.
const RIDGES = (() => {
  const mk = (seed, base, amp, points) => {
    const rng = makeRng(seed);
    const pts = [];
    for (let i = 0; i <= points; i++) {
      pts.push({ x: i / points, y: base + (rng.next() - 0.5) * amp });
    }
    return pts;
  };
  return {
    far: mk(4242, 0.46, 0.05, 14),
    near: mk(991, 0.475, 0.07, 10),
  };
})();

function drawRidge(ctx, pts, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H * 0.52);
  for (const p of pts) ctx.lineTo(p.x * VIEW_W, p.y * VIEW_H);
  ctx.lineTo(VIEW_W, VIEW_H * 0.52);
  ctx.closePath();
  ctx.fill();
}

/** Paint the sunset sky, sun, clouds and birds. `curve` bends the sun's glow. */
export function drawSky(ctx, tSec, speedPct, curve) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.52);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.35, PALETTE.skyMid);
  g.addColorStop(0.72, PALETTE.skyLow);
  g.addColorStop(1, PALETTE.skyGold);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H * 0.52);

  // The big low sun, breathing gently, with a wide warm halo.
  const sunX = VIEW_W * 0.72 - curve * VIEW_W * 0.02;
  const sunY = VIEW_H * 0.30 + Math.sin(tSec * 0.4) * 3;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 280);
  halo.addColorStop(0, 'rgba(255, 179, 71, 0.6)');
  halo.addColorStop(0.5, 'rgba(255, 140, 90, 0.22)');
  halo.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 290, sunY - 290, 580, 580);
  ctx.fillStyle = PALETTE.sunCore;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
  ctx.fill();
  // Sun's inner glow ring.
  ctx.strokeStyle = 'rgba(255, 243, 176, 0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 58, 0, Math.PI * 2);
  ctx.stroke();

  // Drifting clouds, tinted by the sunset: pink tops, warm orange undersides.
  for (const c of CLOUDS) {
    const x = (((c.x + tSec * c.speed * 0.05) % 1.2) - 0.1) * VIEW_W;
    const y = c.y * VIEW_H;
    const w = c.w * VIEW_W;
    const h = c.h * VIEW_H;
    const puff = (dx, dy, rx, ry, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    puff(0, 0, w / 2, h / 2, `rgba(255, 214, 186, ${0.55 * c.shade})`);
    puff(w * 0.28, h * 0.18, w / 3, h / 2.4, `rgba(255, 214, 186, ${0.5 * c.shade})`);
    puff(-w * 0.3, h * 0.22, w / 3.2, h / 2.6, `rgba(255, 214, 186, ${0.5 * c.shade})`);
    // Warm under-light along the cloud's belly.
    puff(0, h * 0.34, w / 2.4, h / 3, `rgba(255, 154, 82, ${0.35 * c.shade})`);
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

  // Mountain ridges on the horizon, in front of the sun's glow.
  drawRidge(ctx, RIDGES.far, PALETTE.ridgeFar);
  drawRidge(ctx, RIDGES.near, PALETTE.ridgeNear);

  // Sea shimmer on the horizon strip, with a gold sun-reflection column.
  ctx.fillStyle = PALETTE.sea;
  ctx.fillRect(0, VIEW_H * 0.50, VIEW_W, VIEW_H * 0.02);
  const refl = ctx.createLinearGradient(sunX - 70, 0, sunX + 70, 0);
  refl.addColorStop(0, 'rgba(255, 209, 102, 0)');
  refl.addColorStop(0.5, 'rgba(255, 209, 102, 0.55)');
  refl.addColorStop(1, 'rgba(255, 209, 102, 0)');
  ctx.fillStyle = refl;
  ctx.fillRect(sunX - 70, VIEW_H * 0.50, 140, VIEW_H * 0.02);
  ctx.fillStyle = 'rgba(207, 238, 245, 0.5)';
  for (let i = 0; i < 12; i++) {
    const x = ((i * 173 + tSec * 22) % (VIEW_W + 120)) - 60;
    ctx.fillRect(x, VIEW_H * 0.505 + (i % 3) * 2, 46, 2);
  }
}
