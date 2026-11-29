// Topple Town — deterministic screenshot scenes. Each shot builds one exact
// scene from a fixed seed and steps the physics forward a fixed number of
// steps, so the screenshot shows the same moment every time it is taken.

import { addBeam, addConstraint, addParticle, addRope, makeWorld, stepWorld } from './physics.js';
import { MATERIALS } from './materials.js';
import { LEVELS, spawnCart } from './levels.js';

function rngScene(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function house(world, x, baseY, w, h, mat) {
  const def = MATERIALS[mat];
  const a = addParticle(world, x, baseY, { r: 5, mass: def.mass, mat });
  const b = addParticle(world, x + w, baseY, { r: 5, mass: def.mass, mat });
  const c = addParticle(world, x, baseY - h, { r: 5, mass: def.mass, mat });
  const d = addParticle(world, x + w, baseY - h, { r: 5, mass: def.mass, mat });
  const top = addParticle(world, x + w / 2, baseY - h - 34, { r: 5, mass: def.mass, mat });
  for (const [p, q] of [[a, b], [a, c], [b, d], [c, d], [c, top], [d, top], [a, d], [b, c]]) {
    addConstraint(world, p, q, { stiff: def.stiff, breakStrain: def.breakStrain, kind: 'beam', mat });
  }
}

function towerStack(world, x, baseY, floors, mat) {
  const def = MATERIALS[mat];
  const w = 110;
  let prevL = addParticle(world, x, baseY, { r: 5, mass: def.mass, mat });
  let prevR = addParticle(world, x + w, baseY, { r: 5, mass: def.mass, mat });
  addConstraint(world, prevL, prevR, { stiff: 1, breakStrain: 0.5, kind: 'beam', mat: 'stone' });
  for (let f = 0; f < floors; f++) {
    const y = baseY - (f + 1) * 64;
    const l = addParticle(world, x, y, { r: 5, mass: def.mass, mat });
    const r = addParticle(world, x + w, y, { r: 5, mass: def.mass, mat });
    addConstraint(world, prevL, l, { stiff: def.stiff, breakStrain: def.breakStrain, kind: 'beam', mat });
    addConstraint(world, prevR, r, { stiff: def.stiff, breakStrain: def.breakStrain, kind: 'beam', mat });
    addConstraint(world, prevL, r, { stiff: def.stiff, breakStrain: def.breakStrain, kind: 'beam', mat });
    addConstraint(world, prevR, l, { stiff: def.stiff, breakStrain: def.breakStrain, kind: 'beam', mat });
    addConstraint(world, l, r, { stiff: def.stiff, breakStrain: def.breakStrain, kind: 'beam', mat });
    prevL = l; prevR = r;
  }
  return { topL: prevL, topR: prevR };
}

function preStep(game, steps) {
  for (let i = 0; i < steps; i++) stepWorld(game.world, 1 / 60);
}

function scatterDebris(game, count, cx, cy, seed) {
  const rnd = rngScene(seed);
  const colors = ['#b07a3e', '#8d99a8', '#9a938a', '#c96f4a'];
  for (let i = 0; i < count; i++) {
    game.debris.push({
      x: cx + (rnd() - 0.5) * 320, y: cy + (rnd() - 0.5) * 160,
      vx: (rnd() - 0.5) * 4, vy: -rnd() * 3,
      life: 0.6 + rnd() * 0.4, color: colors[i % colors.length],
    });
  }
}

// Build one named scene into the game object. Returns a short caption.
export function applyShot(game, name) {
  const W = game.world;
  if (name === 'title') {
    game.level = LEVELS.free;
    house(W, 180, W.groundY, 130, 110, 'wood');
    house(W, 380, W.groundY, 150, 150, 'steel');
    towerStack(W, 700, W.groundY, 3, 'wood');
    addParticle(W, 1020, W.groundY - 16, { r: 16, mass: 2.5, mat: 'ball', kind: 'ball' });
    addParticle(W, 1080, W.groundY - 18, { r: 18, mass: 1.4, mat: 'wheel', kind: 'wheel' });
    preStep(game, 30);
    return 'Title — a little town, built and standing';
  }

  if (name === 'build') {
    game.level = LEVELS.bridge;
    LEVELS.bridge.build(W);
    // A half-finished bridge, scaffolded: the mid joints are pinned while
    // the player works, with a diagonal brace from the left cliff.
    const wood = MATERIALS.wood;
    const a = addParticle(W, 548, 596, { r: 5, mass: wood.mass, mat: 'wood', pinned: true });
    const b = addParticle(W, 640, 600, { r: 5, mass: wood.mass, mat: 'wood', pinned: true });
    const c = addParticle(W, 730, 600, { r: 5, mass: wood.mass, mat: 'wood', pinned: true });
    const brace = addParticle(W, 600, 640, { r: 5, mass: wood.mass, mat: 'wood' });
    for (const [p, q] of [[a, b], [b, c], [a, brace], [brace, b]]) {
      addConstraint(W, p, q, { stiff: wood.stiff, breakStrain: wood.breakStrain, kind: 'beam', mat: 'wood' });
    }
    addRope(W, 640, 600, 640, 660, 'rope', MATERIALS.rope);
    game.cart = spawnCart(W, 470, W.groundY - 14);
    game.ghost = { x1: 640, y1: 600, x2: 730, y2: 560 };
    game.tool = { id: 'steel', label: 'Steel', kind: 'material', mat: 'steel' };
    game.spent = 8;
    preStep(game, 45);
    return 'Mid-build — bridge half done, cart waiting';
  }

  if (name === 'collapse') {
    game.level = LEVELS.free;
    towerStack(W, 560, W.groundY, 6, 'wood');
    // The tower is already giving way: snap the lower joints and shove the
    // top sideways, then step forward so pieces are visibly falling.
    for (const c of W.constraints) {
      const low = c.a.y > W.groundY - 260 && c.b.y > W.groundY - 260;
      const rightSide = Math.max(c.a.x, c.b.x) > 615;
      const lowBrace = c.a.y > W.groundY - 130 && Math.abs(c.a.x - c.b.x) > 60;
      if ((low && rightSide) || lowBrace) c.broken = true;
    }
    for (const p of W.particles) {
      if (p.y < W.groundY - 260) { p.x -= 40; p.ox = p.x + 5; } // toppling left
    }
    const anchor = addParticle(W, 980, 60, { r: 4, mass: 1, mat: 'steel', pinned: true });
    const ball = addParticle(W, 840, 300, { r: 26, mass: 6, mat: 'ball', kind: 'ball' });
    ball.ox = ball.x + 3; // swinging in toward the tower
    addConstraint(W, anchor, ball, { stiff: 1, breakStrain: 2, kind: 'rope', mat: 'steel' });
    game.wreckingBall = ball;
    game.wreckingAnchor = anchor;
    game.shake = 14;
    preStep(game, 45);
    scatterDebris(game, 30, 620, 420, 7);
    return 'Collapse — tower coming down, ball swinging in';
  }

  if (name === 'bridge') {
    game.level = LEVELS.bridge;
    LEVELS.bridge.build(W);
    // A finished bridge: wood deck on a stone pier in the river, steel
    // truss above, cart rolling across the middle of the gap.
    const wood = MATERIALS.wood;
    const steel = MATERIALS.steel;
    const pts = [];
    for (let i = 0; i <= 4; i++) {
      const x = 548 + i * 56;
      pts.push(addParticle(W, x, 600, { r: 5, mass: wood.mass, mat: 'wood', pinned: i === 0 || i === 4 }));
    }
    // Deck: five main points plus a midpoint particle in every span, so the
    // cart's wheels roll on the deck instead of slipping between its joints.
    const deckSeg = (p, q) => {
      const mid = addParticle(W, (p.x + q.x) / 2, (p.y + q.y) / 2, { r: 5, mass: wood.mass, mat: 'wood' });
      addConstraint(W, p, mid, { stiff: wood.stiff, breakStrain: wood.breakStrain, kind: 'beam', mat: 'wood' });
      addConstraint(W, mid, q, { stiff: wood.stiff, breakStrain: wood.breakStrain, kind: 'beam', mat: 'wood' });
    };
    for (let i = 0; i < 4; i++) deckSeg(pts[i], pts[i + 1]);
    // Stone pier from the riverbed to the middle of the deck.
    const pierBase = addParticle(W, 660, 694, { r: 6, mass: 3, mat: 'stone', pinned: true });
    const pierMid = addParticle(W, 660, 650, { r: 5, mass: 3, mat: 'stone' });
    addConstraint(W, pierBase, pierMid, { stiff: 1, breakStrain: 0.5, kind: 'beam', mat: 'stone' });
    addConstraint(W, pierMid, pts[2], { stiff: 1, breakStrain: 0.5, kind: 'beam', mat: 'stone' });
    addConstraint(W, pierBase, pts[1], { stiff: 1, breakStrain: 0.4, kind: 'beam', mat: 'stone' });
    addConstraint(W, pierBase, pts[3], { stiff: 1, breakStrain: 0.4, kind: 'beam', mat: 'stone' });
    const trussL = addParticle(W, 590, 510, { r: 5, mass: steel.mass, mat: 'steel' });
    const trussR = addParticle(W, 730, 510, { r: 5, mass: steel.mass, mat: 'steel' });
    addConstraint(W, pts[1], trussL, { stiff: steel.stiff, breakStrain: steel.breakStrain, kind: 'beam', mat: 'steel' });
    addConstraint(W, pts[3], trussR, { stiff: steel.stiff, breakStrain: steel.breakStrain, kind: 'beam', mat: 'steel' });
    addConstraint(W, trussL, trussR, { stiff: steel.stiff, breakStrain: steel.breakStrain, kind: 'beam', mat: 'steel' });
    addConstraint(W, trussL, pts[2], { stiff: steel.stiff, breakStrain: steel.breakStrain, kind: 'beam', mat: 'steel' });
    addConstraint(W, trussR, pts[2], { stiff: steel.stiff, breakStrain: steel.breakStrain, kind: 'beam', mat: 'steel' });
    game.cart = spawnCart(W, 600, 600 - 14);
    game.cart.driving = true;
    game.spent = 16;
    preStep(game, 45);
    return 'Bridge crossed — cart rolling over the finished span';
  }

  // Freeze the scene right at the pre-stepped moment: the screenshot then
  // shows exactly this instant instead of whatever the live loop settles to.
  game.paused = true;
  return 'Free build';
}

export const SHOT_NAMES = ['title', 'build', 'collapse', 'bridge'];
