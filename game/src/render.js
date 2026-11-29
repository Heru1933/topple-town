// Topple Town — all drawing. One canvas, procedural textures: wood grain,
// steel rivets, stone speckle, all painted with canvas paths so the game
// needs no image files at all.

import { MATERIALS } from './materials.js';

const SKY_TOP = '#7ec8e3';
const SKY_BOTTOM = '#eaf6fb';

export function drawScene(ctx, game, view) {
  const { width, height } = game.world;
  ctx.save();
  if (view.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  }
  drawSky(ctx, width, height, game.time);
  drawHills(ctx, width, height);
  drawGround(ctx, game);
  if (game.level.star) drawStar(ctx, game.level.star, game.time, game.starTouched);
  drawTrails(ctx, game.world);
  drawConstraints(ctx, game.world);
  drawParticles(ctx, game.world);
  drawDebris(ctx, game);
  if (game.cart) drawCart(ctx, game.cart);
  if (game.wreckingBall) drawWreckingBall(ctx, game);
  if (game.ghost) drawGhost(ctx, game.ghost);
  ctx.restore();
}

function drawSky(ctx, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, SKY_TOP);
  g.addColorStop(0.62, '#bfe6f2');
  g.addColorStop(1, SKY_BOTTOM);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Sun with soft halo.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(1080, 92, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,217,77,0.25)';
  ctx.beginPath(); ctx.arc(1080, 92, 66, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + t * 6) % (w + 240)) - 120;
    const cy = 70 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40, cy + 6, 44, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 44, cy + 8, 38, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHills(ctx, w, h) {
  ctx.fillStyle = '#8fc98f';
  ctx.beginPath();
  ctx.moveTo(0, h - 84);
  ctx.quadraticCurveTo(220, h - 210, 470, h - 84);
  ctx.quadraticCurveTo(760, h - 180, 1040, h - 84);
  ctx.quadraticCurveTo(1180, h - 130, 1280, h - 84);
  ctx.lineTo(1280, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7ab87a';
  ctx.beginPath();
  ctx.moveTo(0, h - 84);
  ctx.quadraticCurveTo(340, h - 150, 700, h - 84);
  ctx.quadraticCurveTo(1000, h - 140, 1280, h - 84);
  ctx.lineTo(1280, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
}

function drawGround(ctx, game) {
  const { width, groundY } = game.world;
  const gap = game.level.gap;
  ctx.fillStyle = '#6b4a2b';
  if (!gap) {
    ctx.fillRect(0, groundY, width, 84);
  } else {
    ctx.fillRect(0, groundY, gap.x0, 84);
    ctx.fillRect(gap.x1, groundY, width - gap.x1, 84);
    // Pit walls and floor.
    ctx.fillStyle = '#54371f';
    ctx.fillRect(gap.x0, groundY, 10, gap.floorY - groundY);
    ctx.fillRect(gap.x1 - 10, groundY, 10, gap.floorY - groundY);
    ctx.fillRect(gap.x0, gap.floorY, gap.x1 - gap.x0, 20);
    ctx.fillStyle = '#3f6fb5';
    ctx.fillRect(gap.x0 + 10, gap.floorY - 26, gap.x1 - gap.x0 - 20, 26);
  }
  // Grass strip on top.
  ctx.fillStyle = '#58a34c';
  if (!gap) {
    ctx.fillRect(0, groundY - 6, width, 12);
  } else {
    ctx.fillRect(0, groundY - 6, gap.x0, 12);
    ctx.fillRect(gap.x1, groundY - 6, width - gap.x1, 12);
  }
  // Grass tufts.
  ctx.strokeStyle = '#3f7d36';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 14; x < width; x += 46) {
    if (gap && x > gap.x0 - 10 && x < gap.x1 + 10) continue;
    ctx.moveTo(x, groundY - 6); ctx.lineTo(x - 4, groundY - 16);
    ctx.moveTo(x + 6, groundY - 6); ctx.lineTo(x + 10, groundY - 15);
  }
  ctx.stroke();
}

function drawStar(ctx, star, t, touched) {
  const pulse = 1 + Math.sin(t * 3) * 0.12;
  ctx.save();
  ctx.translate(star.x, star.y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = touched ? '#ffe066' : '#ffd94d';
  ctx.strokeStyle = '#c9962e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? star.r : star.r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  if (!touched) {
    ctx.fillStyle = '#5a4632';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('REACH ME', star.x, star.y + star.r + 18);
  }
}

function drawTrails(ctx, world) {
  ctx.strokeStyle = 'rgba(90,70,50,0.18)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const p of world.particles) {
    if (p.trail.length < 4) continue;
    const speed = Math.hypot(p.x - p.ox, p.y - p.oy);
    if (speed < 4) continue;
    ctx.beginPath();
    ctx.moveTo(p.trail[0], p.trail[1]);
    for (let i = 2; i < p.trail.length; i += 2) ctx.lineTo(p.trail[i], p.trail[i + 1]);
    ctx.stroke();
  }
}

function drawConstraints(ctx, world) {
  for (const c of world.constraints) {
    if (c.broken) continue;
    const { a, b } = c;
    if (c.kind === 'rope') {
      ctx.strokeStyle = '#a8874c';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      continue;
    }
    if (c.kind === 'spring') {
      drawSpring(ctx, a, b, '#c96f4a');
      continue;
    }
    drawBeam(ctx, a, b, c);
  }
}

function drawBeam(ctx, a, b, c) {
  const mat = MATERIALS[c.mat] || MATERIALS.wood;
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const w = c.mat === 'stone' ? 15 : 11;
  const hx = nx * w, hy = ny * w;
  // Strained joints glow red: the player can see what is about to snap.
  const strainGlow = Math.min(1, c.strain / (c.breakStrain * 0.7));
  ctx.beginPath();
  ctx.moveTo(a.x + hx, a.y + hy);
  ctx.lineTo(b.x + hx, b.y + hy);
  ctx.lineTo(b.x - hx, b.y - hy);
  ctx.lineTo(a.x - hx, a.y - hy);
  ctx.closePath();
  ctx.fillStyle = mat.fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = strainGlow > 0.4 ? '#d33' : mat.edge;
  ctx.stroke();
  // Procedural texture along the beam.
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = mat.grain;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const ux = dx / len, uy = dy / len;
  for (let s = 0.25; s < 1; s += 0.25) {
    const px = a.x + dx * s, py = a.y + dy * s;
    ctx.moveTo(px - ux * 6 + nx * (w - 3), py - uy * 6 + ny * (w - 3));
    ctx.lineTo(px + ux * 6 + nx * (w - 3), py + uy * 6 + ny * (w - 3));
  }
  ctx.stroke();
  if (c.mat === 'steel') {
    ctx.fillStyle = '#3c4652';
    for (const t of [0.12, 0.5, 0.88]) {
      ctx.beginPath();
      ctx.arc(a.x + dx * t, a.y + dy * t, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (c.mat === 'stone') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (const t of [0.2, 0.45, 0.7, 0.9]) {
      ctx.beginPath();
      ctx.arc(a.x + dx * t + nx * 4, a.y + dy * t + ny * 4, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  // Joint bolts.
  ctx.fillStyle = mat.edge;
  for (const p of [a, b]) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  if (strainGlow > 0.55) {
    ctx.fillStyle = `rgba(220,40,40,${(strainGlow - 0.55) * 1.4})`;
    ctx.beginPath(); ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSpring(ctx, a, b, color) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  const coils = 6;
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const side = i % 2 === 0 ? 1 : -1;
    ctx.lineTo(a.x + dx * t + nx * 8 * side, a.y + dy * t + ny * 8 * side);
  }
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    if (p.kind === 'ball') drawBall(ctx, p);
    else if (p.kind === 'wheel') drawWheel(ctx, p);
    else if (p.pinned) {
      ctx.fillStyle = '#5f5950';
      ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2e2a24'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
}

function drawBall(ctx, p) {
  const mat = MATERIALS[p.mat] || MATERIALS.ball;
  const g = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, p.r + 2);
  g.addColorStop(0, mat.grain);
  g.addColorStop(1, mat.edge);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = mat.edge; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(p.x - 5, p.y - 6, 4, 0, Math.PI * 2); ctx.fill();
}

function drawWheel(ctx, p) {
  ctx.fillStyle = '#2c332a';
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9a227';
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + p.x * 0.01;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * p.r * 0.45, p.y + Math.sin(a) * p.r * 0.45);
    ctx.lineTo(p.x + Math.cos(a) * (p.r - 2), p.y + Math.sin(a) * (p.r - 2));
    ctx.stroke();
  }
}

function drawDebris(ctx, game) {
  for (const d of game.debris) {
    ctx.globalAlpha = Math.max(0, d.life);
    ctx.fillStyle = d.color;
    ctx.fillRect(d.x - 2, d.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

function drawCart(ctx, cart) {
  // The cart body is drawn by its constraints; add a little flag so the
  // player can spot it.
  const top = cart.load;
  ctx.strokeStyle = '#7a4d1f';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(top.x, top.y - top.r); ctx.lineTo(top.x, top.y - top.r - 22); ctx.stroke();
  ctx.fillStyle = '#d33';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - top.r - 22);
  ctx.lineTo(top.x + 16, top.y - top.r - 16);
  ctx.lineTo(top.x, top.y - top.r - 10);
  ctx.closePath(); ctx.fill();
}

function drawWreckingBall(ctx, game) {
  const ball = game.wreckingBall;
  const anchor = game.wreckingAnchor;
  ctx.strokeStyle = '#3c4652';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y); ctx.lineTo(ball.x, ball.y); ctx.stroke();
  const g = ctx.createRadialGradient(ball.x - 8, ball.y - 10, 4, ball.x, ball.y, ball.r + 3);
  g.addColorStop(0, '#8d99a8');
  g.addColorStop(1, '#2e3440');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e3440'; ctx.lineWidth = 2; ctx.stroke();
}

function drawGhost(ctx, ghost) {
  // Placement preview: where the beam will land, snapped to the grid.
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(ghost.x1, ghost.y1);
  ctx.lineTo(ghost.x2, ghost.y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fff';
  for (const [x, y] of [[ghost.x1, ghost.y1], [ghost.x2, ghost.y2]]) {
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
