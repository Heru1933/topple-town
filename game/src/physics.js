// Topple Town — verlet physics engine, written from scratch for this game.
// A particle is a point with mass and a radius; a constraint is a distance
// link between two particles that can stretch, snap, or behave like a spring.
// Nothing here depends on any library: plain numbers, plain loops.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeWorld(width, height) {
  return {
    width, height,
    groundY: height - 84,
    particles: [],
    constraints: [],
    gravity: 0.55,
    gravityOn: true,
    wind: 0,            // -1 .. 1, set by the wind tool
    windGust: 0,        // extra gust added by a gust event
    quakeTime: 0,       // seconds of shaking left
    quakePower: 0,
    time: 0,
    breaksThisStep: 0,
    stats: { breaks: 0, peakStrain: 0 },
  };
}

export function addParticle(world, x, y, opts = {}) {
  const p = {
    id: world.particles.length,
    x, y, ox: x, oy: y,
    r: opts.r ?? 6,
    mass: opts.mass ?? 1,
    pinned: !!opts.pinned,
    frozen: false,
    mat: opts.mat ?? 'wood',
    kind: opts.kind ?? 'node',   // node | ball | wheel
    trail: [],
  };
  world.particles.push(p);
  return p;
}

export function addConstraint(world, a, b, opts = {}) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const c = {
    a, b,
    rest: opts.rest ?? Math.hypot(dx, dy),
    stiff: opts.stiff ?? 1,
    breakStrain: opts.breakStrain ?? 0.35,
    kind: opts.kind ?? 'beam',   // beam | rope | spring
    mat: opts.mat ?? 'wood',
    broken: false,
    strain: 0,
  };
  world.constraints.push(c);
  return c;
}

// A beam is three particles (two ends plus a midpoint) joined by two stiff
// constraints. The midpoint matters: it turns the beam into a surface a
// wheel can roll on instead of a line a wheel slips through.
export function addBeam(world, x1, y1, x2, y2, mat, def) {
  const a = addParticle(world, x1, y1, { r: 5, mass: def.mass, mat });
  const m = addParticle(world, (x1 + x2) / 2, (y1 + y2) / 2, { r: 5, mass: def.mass, mat });
  const b = addParticle(world, x2, y2, { r: 5, mass: def.mass, mat });
  const c1 = addConstraint(world, a, m, {
    stiff: def.stiff, breakStrain: def.breakStrain, kind: 'beam', mat,
  });
  const c2 = addConstraint(world, m, b, {
    stiff: def.stiff, breakStrain: def.breakStrain, kind: 'beam', mat,
  });
  return { a, m, b, c1, c2, c: c1 };
}

// A rope is a chain of small particles with loose constraints.
export function addRope(world, x1, y1, x2, y2, mat, def) {
  const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 18));
  let prev = addParticle(world, x1, y1, { r: 3, mass: def.mass * 0.4, mat, kind: 'node' });
  const parts = [prev];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const p = addParticle(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t,
      { r: 3, mass: def.mass * 0.4, mat, kind: 'node' });
    addConstraint(world, prev, p, {
      stiff: 0.9, breakStrain: def.breakStrain, kind: 'rope', mat,
    });
    parts.push(p);
    prev = p;
  }
  return parts;
}

export function removeParticle(world, p) {
  world.constraints = world.constraints.filter(c => c.a !== p && c.b !== p);
  world.particles = world.particles.filter(q => q !== p);
}

export function removeConstraint(world, c) {
  world.constraints = world.constraints.filter(q => q !== c);
}

// One fixed physics step (dt in seconds, world runs at 60 steps/sec).
export function stepWorld(world, dt) {
  const g = world.gravityOn ? world.gravity : 0;
  const shake = world.quakeTime > 0
    ? Math.sin(world.time * 34) * world.quakePower : 0;
  world.breaksThisStep = 0;

  for (const p of world.particles) {
    if (p.pinned || p.frozen) { p.ox = p.x; p.oy = p.y; continue; }
    const vx = (p.x - p.ox) * 0.998;
    const vy = (p.y - p.oy) * 0.998;
    p.ox = p.x; p.oy = p.y;
    p.x += vx + (world.wind + world.windGust) * 0.12 * dt * 60;
    p.y += vy + g * dt * 60 * 0.55;
    p.x += shake * dt * 60 * 0.9;
    // keep a short motion trail for fast pieces
    p.trail.push(p.x, p.y);
    if (p.trail.length > 10) p.trail.splice(0, 2);
  }

  // Solve constraints several times for a stiff, stable structure.
  for (let iter = 0; iter < 8; iter++) {
    for (const c of world.constraints) {
      if (c.broken) continue;
      const { a, b } = c;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const strain = Math.abs(dist - c.rest) / c.rest;
      c.strain = strain;
      if (strain > world.stats.peakStrain) world.stats.peakStrain = strain;
      // A spring pulls gently toward its rest length instead of holding rigid.
      const target = c.kind === 'spring' ? c.rest * (1 + Math.sin(world.time * 5 + a.id) * 0.04) : c.rest;
      const diff = (dist - target) / dist;
      const wa = a.pinned || a.frozen ? 0 : 1 / a.mass;
      const wb = b.pinned || b.frozen ? 0 : 1 / b.mass;
      const wsum = wa + wb;
      if (wsum === 0) continue;
      const k = c.stiff * (c.kind === 'spring' ? 0.25 : 1);
      const offx = dx * diff * k, offy = dy * diff * k;
      a.x += offx * (wa / wsum); a.y += offy * (wa / wsum);
      b.x -= offx * (wb / wsum); b.y -= offy * (wb / wsum);
    }
  }

  // Snap constraints that were stretched past their breaking point.
  for (const c of world.constraints) {
    if (c.broken) continue;
    const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const strain = Math.abs(dist - c.rest) / c.rest;
    // Heavy ends pull harder: strain is weighted by the heavier endpoint.
    const load = strain * (0.6 + 0.4 * Math.max(c.a.mass, c.b.mass) / 3);
    if (load > c.breakStrain) {
      c.broken = true;
      world.breaksThisStep++;
      world.stats.breaks++;
    }
  }

  collideWorld(world);
  world.time += dt;
  if (world.quakeTime > 0) world.quakeTime -= dt;
  if (world.windGust !== 0) world.windGust *= 0.96;
}

function collideWorld(world) {
  const ps = world.particles;
  // Ground and walls.
  for (const p of ps) {
    if (p.y + p.r > world.groundY) {
      p.y = world.groundY - p.r;
      p.ox = p.x - (p.x - p.ox) * 0.4; // ground friction
    }
    if (p.y - p.r < 0) { p.y = p.r; }
    if (p.x - p.r < 0) { p.x = p.r; }
    if (p.x + p.r > world.width) { p.x = world.width - p.r; }
  }
  // Particle against particle (balls and beam ends push each other apart).
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / d * 0.5;
      const wa = a.pinned || a.frozen ? 0 : 1 / a.mass;
      const wb = b.pinned || b.frozen ? 0 : 1 / b.mass;
      const wsum = wa + wb;
      if (wsum === 0) continue;
      a.x -= dx * push * (wa / wsum) * 2;
      a.y -= dy * push * (wa / wsum) * 2;
      b.x += dx * push * (wb / wsum) * 2;
      b.y += dy * push * (wb / wsum) * 2;
    }
  }
}

// A gap in the ground (for the bridge challenge): particles over the gap fall
// until they hit the gap floor, and the two cliff edges are solid.
export function collideGap(world, gap) {
  if (!gap) return;
  for (const p of world.particles) {
    if (p.x > gap.x0 && p.x < gap.x1 && p.y + p.r > world.groundY) {
      // inside the gap: fall to the pit floor instead of the ground line
      if (p.y + p.r > gap.floorY) p.y = gap.floorY - p.r;
    }
  }
}

export function worldHeight(world) {
  // Height of the highest live particle above the ground, in pixels.
  // Pinned anchors (crane mounts, foundations) do not count.
  let top = world.groundY;
  for (const p of world.particles) {
    if (p.pinned) continue;
    if (p.y < top) top = p.y;
  }
  return world.groundY - top;
}

export function countParts(world) {
  return world.constraints.filter(c => !c.broken).length
    + world.particles.filter(p => p.kind === 'ball' || p.kind === 'wheel').length;
}
