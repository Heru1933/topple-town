// Topple Town — game loop, levels, scoring and UI wiring.
// Build it, break it: a 2D physics sandbox with three challenges and a
// free-build mode, played with mouse and keyboard in a desktop browser.

import { makeWorld, stepWorld, worldHeight, countParts, collideGap, addParticle, addConstraint } from './physics.js';
import { MATERIALS, MATERIAL_ORDER } from './materials.js';
import { LEVELS, spawnCart, driveCart } from './levels.js';
import { TOOLS, ToolController, snap } from './tools.js';
import { drawScene } from './render.js';
import { applyShot } from './shots.js';
import * as audio from './audio.js';

const W = 1280, H = 720;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const game = {
  world: makeWorld(W, H),
  level: LEVELS.free,
  levelId: 'free',
  tool: TOOLS[0],
  tools: new ToolController(null),
  ghost: null,
  debris: [],
  cart: null,
  wreckingBall: null,
  wreckingAnchor: null,
  shake: 0,
  slowmo: 0,
  time: 0,
  paused: false,
  spent: 0,
  score: 0,
  starTouched: false,
  won: false,
  winText: '',
  quakePhase: 'build', // build | shaking | settling
  quakeTimer: 0,
  settleTimer: 0,
  flashText: '',
  flashTimer: 0,
  breaksHeard: 0,
};
game.tools.game = game;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || '1');

// ---- level setup -----------------------------------------------------------

function loadLevel(id) {
  game.world = makeWorld(W, H);
  game.level = LEVELS[id];
  game.levelId = id;
  game.debris = [];
  game.cart = null;
  game.wreckingBall = null;
  game.wreckingAnchor = null;
  game.spent = 0;
  game.score = 0;
  game.starTouched = false;
  game.won = false;
  game.winText = '';
  game.quakePhase = 'build';
  game.shake = 0;
  game.slowmo = 0;
  game.level.build(game.world);
  if (game.level.cart) game.cart = spawnCart(game.world, game.level.cart.x, game.level.cart.y);
  document.getElementById('level-name').textContent = game.level.name;
  document.getElementById('level-goal').textContent = game.level.goal;
  document.querySelectorAll('#levels button').forEach(b =>
    b.classList.toggle('active', b.dataset.level === id));
  flash(game.level.tagline);
  updateHUD();
}

game.spend = function (cost) {
  if (game.spent + cost > game.level.budget) {
    flash(`Over budget — ${game.level.budget - game.spent} parts left`);
    return false;
  }
  game.spent += cost;
  updateHUD();
  return true;
};

game.spendRefund = function () {
  game.spent = Math.max(0, game.spent - 1);
  updateHUD();
};

game.flash = function (text) { flash(text); };

function flash(text) {
  game.flashText = text;
  game.flashTimer = 3;
  const el = document.getElementById('flash');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(flash._t);
  flash._t = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---- toolbar ---------------------------------------------------------------

function buildToolbar() {
  const bar = document.getElementById('toolbar');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = t.id;
    const mat = t.mat ? MATERIALS[t.mat] : null;
    b.innerHTML = `<span class="swatch" style="background:${mat ? mat.fill : '#888'}"></span>${t.label}${mat ? ` <small>${mat.cost}pt</small>` : ''}`;
    b.title = t.hint;
    b.addEventListener('click', () => selectTool(t));
    bar.appendChild(b);
  }
  // Action buttons.
  const actions = [
    { id: 'gravity', label: 'Gravity: ON', fn: toggleGravity },
    { id: 'wind', label: 'Wind gust', fn: gustWind },
    { id: 'quake', label: 'QUAKE', fn: triggerQuake },
    { id: 'cart', label: 'Release cart', fn: releaseCart },
    { id: 'wreckbtn', label: 'Wrecking ball', fn: spawnWreckingBall },
    { id: 'clear', label: 'Clear', fn: () => loadLevel(game.levelId) },
    { id: 'sound', label: 'Sound: ON', fn: toggleSound },
  ];
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = 'tool action';
    b.id = `act-${a.id}`;
    b.textContent = a.label;
    b.addEventListener('click', a.fn);
    bar.appendChild(b);
  }
  // Level picker.
  const lv = document.getElementById('levels');
  for (const id of ['free', 'bridge', 'tower', 'quake']) {
    const b = document.createElement('button');
    b.dataset.level = id;
    b.textContent = LEVELS[id].name;
    b.addEventListener('click', () => loadLevel(id));
    lv.appendChild(b);
  }
  selectTool(TOOLS[0]);
}

function selectTool(t) {
  game.tool = t;
  document.querySelectorAll('#toolbar .tool').forEach(b =>
    b.classList.toggle('active', b.dataset.tool === t.id));
  document.getElementById('hint').textContent = t.hint;
}

function toggleGravity() {
  game.world.gravityOn = !game.world.gravityOn;
  document.getElementById('act-gravity').textContent =
    `Gravity: ${game.world.gravityOn ? 'ON' : 'OFF'}`;
  flash(game.world.gravityOn ? 'Gravity back on — everything drops' : 'Zero gravity — pieces float where you leave them');
}

function gustWind() {
  game.world.windGust = (Math.random() - 0.5) * 1.6;
  flash(game.world.windGust > 0 ? 'Wind gust from the west!' : 'Wind gust from the east!');
}

function triggerQuake() {
  if (game.levelId === 'quake' && game.quakePhase === 'build') {
    const h = worldHeight(game.world);
    if (h < 220) {
      flash(`Too short for the test — build at least 220 px tall (now ${Math.round(h)})`);
      return;
    }
    game.quakePhase = 'shaking';
    game.quakeTimer = 2.5;
  }
  game.world.quakeTime = 2.5;
  game.world.quakePower = 3.2;
  game.shake = 10;
  audio.quakeRumble();
  flash('EARTHQUAKE!');
}

function releaseCart() {
  if (!game.cart) { flash('No cart on this level — try Bridge the Gap'); return; }
  game.cart.driving = true;
  audio.pluck();
  flash('Cart released — hold your breath');
}

function spawnWreckingBall() {
  if (game.wreckingBall) { flash('The ball is already hanging — grab it with the Wrecking ball tool'); return; }
  const anchor = addParticle(game.world, 980, 46, { r: 4, mass: 1, mat: 'steel', pinned: true });
  const ball = addParticle(game.world, 980, 260, { r: 26, mass: 6, mat: 'ball', kind: 'ball' });
  addConstraint(game.world, anchor, ball, { stiff: 1, breakStrain: 2, kind: 'rope', mat: 'steel' });
  game.wreckingBall = ball;
  game.wreckingAnchor = anchor;
  selectTool(TOOLS.find(t => t.id === 'wreck'));
  flash('Grab the ball, pull it back, let go!');
}

function toggleSound() {
  audio.setMuted(!audio.isMuted());
  document.getElementById('act-sound').textContent = `Sound: ${audio.isMuted() ? 'OFF' : 'ON'}`;
}

// ---- HUD -------------------------------------------------------------------

function updateHUD() {
  const h = worldHeight(game.world);
  document.getElementById('hud-height').textContent = `${Math.round(h)} px`;
  document.getElementById('hud-parts').textContent =
    `${game.spent} / ${game.level.budget === 999 ? '∞' : game.level.budget} pts`;
  document.getElementById('hud-score').textContent = `${game.score}`;
}

// ---- input -----------------------------------------------------------------

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

canvas.addEventListener('pointerdown', (e) => {
  audio.ensureAudio();
  hideTitle();
  const p = canvasPos(e);
  game.tools.pointerDown(p.x, p.y);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPos(e);
  game.tools.pointerMove(p.x, p.y);
});
canvas.addEventListener('pointerup', (e) => {
  const p = canvasPos(e);
  game.tools.pointerUp(p.x, p.y);
});

window.addEventListener('keydown', (e) => {
  if (e.key >= '1' && e.key <= '7') selectTool(TOOLS[Number(e.key) - 1]);
  else if (e.key === 'r' || e.key === 'R') game.tools.rotateStep();
  else if (e.key === '0') game.tools.resetAngle();
  else if (e.key === 'g' || e.key === 'G') toggleGravity();
  else if (e.key === 'q' || e.key === 'Q') triggerQuake();
  else if (e.key === ' ') { e.preventDefault(); game.paused = !game.paused; }
  else if (e.key === 'Escape') showTitle();
});

document.getElementById('start-btn').addEventListener('click', () => {
  audio.ensureAudio();
  hideTitle();
});
document.getElementById('title').addEventListener('click', hideTitle);

function showTitle() { document.getElementById('title').classList.remove('hidden'); }
function hideTitle() { document.getElementById('title').classList.add('hidden'); }

// ---- win / lose checks ------------------------------------------------------

function checkGoals() {
  if (game.won) return;
  const h = worldHeight(game.world);
  // Tower: touch the star.
  if (game.level.star) {
    for (const p of game.world.particles) {
      if (Math.hypot(p.x - game.level.star.x, p.y - game.level.star.y) < game.level.star.r + 8) {
        game.starTouched = true;
        game.won = true;
        game.score = Math.max(100, 1200 - game.spent * 12 + Math.round(h));
        game.winText = `STAR TOUCHED! Score ${game.score} — ${game.spent} parts used.`;
        audio.winChime();
        showBanner(game.winText, true);
        return;
      }
    }
  }
  // Bridge: the cart's load crosses the far cliff.
  if (game.levelId === 'bridge' && game.cart && game.cart.driving) {
    const gap = game.level.gap;
    if (game.cart.load.x > gap.x1 + 30 && game.cart.load.y < game.world.groundY - 10) {
      game.won = true;
      game.score = Math.max(100, 1000 - game.spent * 10);
      game.winText = `CART ACROSS! Score ${game.score} — bridge held with ${game.spent} parts.`;
      audio.winChime();
      showBanner(game.winText, true);
      return;
    }
    if (game.cart.load.y > gap.floorY - 30 && game.cart.load.x > gap.x0 && game.cart.load.x < gap.x1) {
      game.cart.driving = false;
      game.winText = 'The cart fell in the river. Rebuild and try again!';
      audio.loseThud();
      showBanner(game.winText, false);
    }
  }
  // Quake: survive the shaking.
  if (game.levelId === 'quake') {
    if (game.quakePhase === 'shaking') {
      game.quakeTimer -= 1 / 60;
      if (game.quakeTimer <= 0) { game.quakePhase = 'settling'; game.settleTimer = 3; }
    } else if (game.quakePhase === 'settling') {
      game.settleTimer -= 1 / 60;
      if (game.settleTimer <= 0) {
        game.quakePhase = 'done';
        if (h >= 180) {
          game.won = true;
          game.score = Math.max(100, 900 - game.spent * 8 + Math.round(h));
          game.winText = `STILL STANDING at ${Math.round(h)} px! Score ${game.score}.`;
          audio.winChime();
          showBanner(game.winText, true);
        } else {
          game.winText = `It fell to ${Math.round(h)} px. Build stiffer — triangles, not squares.`;
          audio.loseThud();
          showBanner(game.winText, false);
        }
      }
    }
  }
  // Free build score is just height.
  if (game.levelId === 'free') game.score = Math.round(h);
}

function showBanner(text, good) {
  const el = document.getElementById('banner');
  el.textContent = text;
  el.className = good ? 'show good' : 'show bad';
  statusEl.textContent = text;
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => { el.className = ''; }, 6000);
}

// ---- debris from snapping joints --------------------------------------------

function spawnDebrisFromBreaks() {
  const n = game.world.breaksThisStep;
  if (n === 0) return;
  audio.crack();
  if (n >= 3 && game.slowmo <= 0) {
    game.slowmo = 1.1; // brief slow motion on a big collapse
    game.shake = Math.max(game.shake, 8);
  }
  for (const c of game.world.constraints) {
    if (!c.broken || c._debrisDone) continue;
    c._debrisDone = true;
    const mat = MATERIALS[c.mat] || MATERIALS.wood;
    for (let i = 0; i < 3; i++) {
      game.debris.push({
        x: (c.a.x + c.b.x) / 2 + (Math.random() - 0.5) * 20,
        y: (c.a.y + c.b.y) / 2 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2,
        life: 1, color: mat.fill,
      });
    }
  }
}

function updateDebris(dt) {
  for (const d of game.debris) {
    d.x += d.vx; d.y += d.vy; d.vy += 0.25; d.life -= dt * 0.9;
  }
  game.debris = game.debris.filter(d => d.life > 0 && d.y < H);
}

// ---- main loop ---------------------------------------------------------------

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game.paused) { drawScene(ctx, game, { shake: 0 }); return; }
  if (game.slowmo > 0) { game.slowmo -= dt; dt *= 0.35; }
  acc += dt;
  const step = 1 / 60;
  let guard = 0;
  while (acc >= step && guard++ < 5) {
    acc -= step;
    game.time += step;
    if (game.cart) driveCart(game.cart, 1.1);
    stepWorld(game.world, step);
    collideGap(game.world, game.level.gap);
    spawnDebrisFromBreaks();
    checkGoals();
  }
  updateDebris(dt);
  if (game.shake > 0) game.shake *= 0.88;
  if (game.flashTimer > 0) game.flashTimer -= dt;
  game.world.time = game.time;
  drawScene(ctx, game, { shake: game.shake });
  updateHUD();
}

// ---- boot --------------------------------------------------------------------

buildToolbar();
loadLevel('free');
if (shotName) {
  void seedParam;
  const caption = applyShot(game, shotName);
  document.getElementById('level-name').textContent = `${game.level.name} — ${caption}`;
  document.getElementById('level-goal').textContent = game.level.goal;
  document.getElementById('flash').classList.remove('show');
  if (shotName === 'title') showTitle();
  else hideTitle();
  updateHUD();
}
requestAnimationFrame(frame);
