// Topple Town — tools and input. The toolbar picks a tool; the mouse does
// the rest: drag to draw a beam, click to drop a ball, click a joint to
// freeze it, grab the wrecking ball and let go. Grid snapping and rotation
// (R rotates the preview by 15 degrees) keep placement precise.

import { addBeam, addConstraint, addParticle, addRope, removeParticle } from './physics.js';
import { MATERIALS, materialCost } from './materials.js';
import { creak, pluck, thud } from './audio.js';

export const GRID = 20;

export const TOOLS = [
  { id: 'wood', label: 'Wood', kind: 'material', mat: 'wood', hint: 'Drag to draw a wood beam (1)' },
  { id: 'steel', label: 'Steel', kind: 'material', mat: 'steel', hint: 'Drag to draw a steel beam (2)' },
  { id: 'stone', label: 'Stone', kind: 'material', mat: 'stone', hint: 'Drag to draw a stone beam (3)' },
  { id: 'ball', label: 'Iron ball', kind: 'material', mat: 'ball', hint: 'Click to drop an iron ball (4)' },
  { id: 'wheel', label: 'Wheel', kind: 'material', mat: 'wheel', hint: 'Click to drop a wheel (5)' },
  { id: 'rope', label: 'Rope', kind: 'material', mat: 'rope', hint: 'Drag to string a rope (6)' },
  { id: 'spring', label: 'Spring', kind: 'material', mat: 'spring', hint: 'Drag to place a spring (7)' },
  { id: 'erase', label: 'Erase', kind: 'erase', hint: 'Click a piece to remove it' },
  { id: 'freeze', label: 'Freeze', kind: 'freeze', hint: 'Click a joint to pin or unpin it' },
  { id: 'wreck', label: 'Wrecking ball', kind: 'wreck', hint: 'Drag the hanging ball, release to swing it' },
];

export function snap(v) {
  return Math.round(v / GRID) * GRID;
}

export function nearestParticle(world, x, y, maxDist = 26) {
  let best = null, bestD = maxDist;
  for (const p of world.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

export class ToolController {
  constructor(game) {
    this.game = game;
    this.dragStart = null;
    this.draggingBall = false;
    this.angle = 0; // preview rotation in degrees, R steps it by 15
  }

  pointerDown(x, y) {
    const game = this.game;
    const tool = game.tool;
    ensureAudioFor(game);
    if (tool.kind === 'material' && (tool.mat === 'ball' || tool.mat === 'wheel')) {
      this.spawnPiece(tool.mat, snap(x), snap(y));
      return;
    }
    if (tool.kind === 'erase') {
      const p = nearestParticle(game.world, x, y, 30);
      if (p && !p.pinned) {
        removeParticle(game.world, p);
        game.spendRefund(p.mat);
        pluck();
      }
      return;
    }
    if (tool.kind === 'freeze') {
      const p = nearestParticle(game.world, x, y, 30);
      if (p) {
        p.pinned = !p.pinned;
        p.ox = p.x; p.oy = p.y;
        pluck();
        game.flash(p.pinned ? 'Pinned joint — it will not move' : 'Joint released');
      }
      return;
    }
    if (tool.kind === 'wreck') {
      if (game.wreckingBall && Math.hypot(game.wreckingBall.x - x, game.wreckingBall.y - y) < 60) {
        this.draggingBall = true;
      }
      return;
    }
    // Beam / rope / spring tools: start a drag.
    this.dragStart = { x: snap(x), y: snap(y) };
  }

  pointerMove(x, y) {
    const game = this.game;
    if (this.draggingBall && game.wreckingBall) {
      const b = game.wreckingBall;
      b.x = x; b.y = y; b.ox = x; b.oy = y;
      return;
    }
    if (!this.dragStart) { game.ghost = null; return; }
    const tool = game.tool;
    if (tool.kind !== 'material') return;
    if (tool.mat === 'ball' || tool.mat === 'wheel') return;
    let x2 = snap(x), y2 = snap(y);
    if (this.angle !== 0) {
      // Rotate the drag end around the start point for angled beams.
      const dx = x2 - this.dragStart.x, dy = y2 - this.dragStart.y;
      const len = Math.hypot(dx, dy);
      const a = (this.angle * Math.PI) / 180;
      x2 = this.dragStart.x + Math.cos(a) * len;
      y2 = this.dragStart.y + Math.sin(a) * len;
    }
    game.ghost = { x1: this.dragStart.x, y1: this.dragStart.y, x2, y2 };
  }

  pointerUp(x, y) {
    const game = this.game;
    if (this.draggingBall) { this.draggingBall = false; return; }
    if (!this.dragStart) return;
    const tool = game.tool;
    const s = this.dragStart;
    this.dragStart = null;
    game.ghost = null;
    if (tool.kind !== 'material') return;
    if (tool.mat === 'ball' || tool.mat === 'wheel') return;
    let x2 = snap(x), y2 = snap(y);
    if (this.angle !== 0) {
      const dx = x2 - s.x, dy = y2 - s.y;
      const len = Math.hypot(dx, dy);
      const a = (this.angle * Math.PI) / 180;
      x2 = s.x + Math.cos(a) * len;
      y2 = s.y + Math.sin(a) * len;
    }
    const len = Math.hypot(x2 - s.x, y2 - s.y);
    if (len < GRID) return;
    if (len > 260) {
      game.flash('Too long — one beam spans at most 260 px');
      return;
    }
    const def = MATERIALS[tool.mat];
    if (!game.spend(def.cost)) return;
    if (tool.mat === 'rope') {
      addRope(game.world, s.x, s.y, x2, y2, 'rope', def);
    } else if (tool.mat === 'spring') {
      const a = addParticle(game.world, s.x, s.y, { r: 5, mass: def.mass, mat: 'spring' });
      const b = addParticle(game.world, x2, y2, { r: 5, mass: def.mass, mat: 'spring' });
      addConstraint(game.world, a, b, { stiff: def.stiff, breakStrain: def.breakStrain, kind: 'spring', mat: 'spring' });
    } else {
      addBeam(game.world, s.x, s.y, x2, y2, tool.mat, def);
    }
    thud(0.25);
  }

  spawnPiece(mat, x, y) {
    const game = this.game;
    const def = MATERIALS[mat];
    if (!game.spend(def.cost)) return;
    const r = def.radius ?? 14;
    addParticle(game.world, x, y, { r, mass: def.mass, mat, kind: mat });
    thud(0.4);
  }

  rotateStep() {
    this.angle = (this.angle + 15) % 180;
    this.game.flash(`Beam angle locked to ${this.angle}° — R to change, 0 to reset`);
  }

  resetAngle() { this.angle = 0; }
}

import { ensureAudio } from './audio.js';
function ensureAudioFor() { ensureAudio(); }
