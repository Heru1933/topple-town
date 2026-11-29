// Topple Town — material definitions. Every build piece is one of these.
// mass: heavier pieces fall harder and strain their joints more.
// stiff: how rigidly a beam holds its length. breakStrain: how far a joint
// can stretch before it snaps. cost: parts budget in the challenges.

export const MATERIALS = {
  wood: {
    name: 'Wood beam', key: '1',
    mass: 1.0, stiff: 0.9, breakStrain: 0.22, cost: 1,
    fill: '#b07a3e', edge: '#7a4d1f', grain: '#8a5a26',
    blurb: 'Light and cheap. Bends a little, snaps under heavy loads.',
  },
  steel: {
    name: 'Steel beam', key: '2',
    mass: 2.2, stiff: 1.0, breakStrain: 0.12, cost: 3,
    fill: '#8d99a8', edge: '#4c5866', grain: '#6e7b8a',
    blurb: 'Rigid and strong, but heavy — it pulls its own joints apart.',
  },
  stone: {
    name: 'Stone block', key: '3',
    mass: 3.0, stiff: 1.0, breakStrain: 0.08, cost: 2,
    fill: '#9a938a', edge: '#5f5950', grain: '#7d766c',
    blurb: 'Very heavy anchor. Great as a base, terrible as a span.',
  },
  ball: {
    name: 'Iron ball', key: '4',
    mass: 2.5, stiff: 1.0, breakStrain: 0.3, cost: 2, radius: 16,
    fill: '#5b6470', edge: '#2e3440', grain: '#7c8794',
    blurb: 'Drop it on things. Roll it through things.',
  },
  wheel: {
    name: 'Wheel', key: '5',
    mass: 1.4, stiff: 1.0, breakStrain: 0.3, cost: 2, radius: 18,
    fill: '#3f4a3a', edge: '#22291f', grain: '#c9a227',
    blurb: 'Rolls. Bolt two under a beam and you have a cart.',
  },
  rope: {
    name: 'Rope', key: '6',
    mass: 0.5, stiff: 0.85, breakStrain: 0.45, cost: 1,
    fill: '#c8a86a', edge: '#8a6f3a', grain: '#a8874c',
    blurb: 'Holds only when pulled, never when pushed. Great for hanging.',
  },
  spring: {
    name: 'Spring', key: '7',
    mass: 0.8, stiff: 0.6, breakStrain: 0.5, cost: 2,
    fill: '#c96f4a', edge: '#8a3f22', grain: '#e8a87c',
    blurb: 'Bounces and gives. Softens a landing, or launches one.',
  },
};

export const MATERIAL_ORDER = ['wood', 'steel', 'stone', 'ball', 'wheel', 'rope', 'spring'];

export function materialCost(mat) {
  return MATERIALS[mat]?.cost ?? 1;
}
