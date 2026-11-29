// Topple Town — the three challenges plus free build. Each level describes
// its goal, its terrain (a gap in the ground for the bridge), its starting
// pieces, and how to tell when the player has won or lost.

import { addBeam, addConstraint, addParticle } from './physics.js';

export const LEVELS = {
  free: {
    id: 'free',
    name: 'Free Build',
    tagline: 'No goal. Just build something tall, then knock it down.',
    goal: 'Build anything. Press QUAKE or swing the wrecking ball when you are proud of it.',
    gap: null,
    star: null,
    cart: null,
    budget: 999,
    build: () => {},
  },
  bridge: {
    id: 'bridge',
    name: 'Bridge the Gap',
    tagline: 'A cart waits on the left cliff. Get it across.',
    goal: 'Build a bridge over the gap strong enough for the cart to roll across to the right cliff.',
    gap: { x0: 560, x1: 760, floorY: 700 },
    star: null,
    cart: { x: 470, y: 560 },
    budget: 26,
    build: (world) => {
      // Cliff edge markers: two pinned stone anchors on each side.
      for (const [x, y] of [[548, 626], [548, 596], [772, 626], [772, 596]]) {
        addParticle(world, x, y, { r: 7, mass: 3, mat: 'stone', pinned: true });
      }
    },
  },
  tower: {
    id: 'tower',
    name: 'Touch the Star',
    tagline: 'Build a tower tall enough to reach the star.',
    goal: 'Stack beams until any piece touches the star. Fewer parts = higher score.',
    gap: null,
    star: { x: 640, y: 130, r: 26 },
    cart: null,
    budget: 40,
    build: (world) => {
      // A flat stone foundation to build on.
      const a = addParticle(world, 590, 630, { r: 6, mass: 3, mat: 'stone', pinned: true });
      const b = addParticle(world, 690, 630, { r: 6, mass: 3, mat: 'stone', pinned: true });
      addConstraint(world, a, b, { stiff: 1, breakStrain: 0.5, kind: 'beam', mat: 'stone' });
    },
  },
  quake: {
    id: 'quake',
    name: 'Quake Test',
    tagline: 'Build a tower, then survive the earthquake.',
    goal: 'Build a tower at least 220 px tall, then press QUAKE. If it is still standing 3 seconds later, you pass.',
    gap: null,
    star: null,
    cart: null,
    budget: 34,
    build: (world) => {
      const a = addParticle(world, 580, 630, { r: 6, mass: 3, mat: 'stone', pinned: true });
      const b = addParticle(world, 700, 630, { r: 6, mass: 3, mat: 'stone', pinned: true });
      addConstraint(world, a, b, { stiff: 1, breakStrain: 0.5, kind: 'beam', mat: 'stone' });
    },
  },
};

// The little cart for the bridge challenge: two wheels, a beam body, a load.
// It drives right on its own once released; it is heavy enough to test a bridge.
export function spawnCart(world, x, y) {
  const w1 = addParticle(world, x - 26, y, { r: 14, mass: 1.4, mat: 'wheel', kind: 'wheel' });
  const w2 = addParticle(world, x + 26, y, { r: 14, mass: 1.4, mat: 'wheel', kind: 'wheel' });
  const b1 = addParticle(world, x - 26, y - 26, { r: 5, mass: 1, mat: 'wood' });
  const b2 = addParticle(world, x + 26, y - 26, { r: 5, mass: 1, mat: 'wood' });
  const load = addParticle(world, x, y - 44, { r: 12, mass: 2.5, mat: 'ball', kind: 'ball' });
  addConstraint(world, w1, b1, { stiff: 1, breakStrain: 0.5, kind: 'beam', mat: 'steel' });
  addConstraint(world, w2, b2, { stiff: 1, breakStrain: 0.5, kind: 'beam', mat: 'steel' });
  addConstraint(world, b1, b2, { stiff: 1, breakStrain: 0.5, kind: 'beam', mat: 'wood' });
  addConstraint(world, b1, load, { stiff: 0.9, breakStrain: 0.5, kind: 'beam', mat: 'wood' });
  addConstraint(world, b2, load, { stiff: 0.9, breakStrain: 0.5, kind: 'beam', mat: 'wood' });
  return { wheels: [w1, w2], body: [b1, b2], load, driving: false };
}

export function driveCart(cart, speed) {
  if (!cart.driving) return;
  // Drive by giving the wheels velocity (verlet-style), not by teleporting
  // them: the body and its joints follow without tearing apart.
  for (const w of cart.wheels) {
    if (!w.pinned && !w.frozen) w.ox = w.x - speed;
  }
}
