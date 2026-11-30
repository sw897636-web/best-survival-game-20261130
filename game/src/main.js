// main.js — Emberfall's loop and input. One job: own the game state, run the
// frame (update, then draw world → structures → wolves → player → darkness →
// HUD), and translate keyboard + mouse into gathering, crafting and fighting.
// Screenshot poses live here too: ?scene=day|night|craft|combat sets the game
// up in a real gameplay state and freezes the clock, so a screenshot is a
// true render of the game's own code.
import { createWorld, updateWeather, drawWorld, drawDarkness, cyclePhase, isNight, nightNumber, CYCLE_LEN, DAY_LEN, DUSK_LEN, NIGHT_LEN, DAWN_LEN, NIGHTS_TO_WIN, WORLD_W, WORLD_H } from './world.js';
import { createPlayer, movePlayer, nearestNode, startSwing, swingProgress, updatePlayer, damagePlayer, eatBerry, drawPlayer, GATHER_RANGE, SWING_RANGE } from './player.js';
import { createWolves, wolvesForNight, spawnWolf, updateWolves, hitWolf, drawWolf } from './enemies.js';
import { createInventory, createStructures, craft, collideWolvesWithWalls, collidePlayerWithWalls, drawStructures, RECIPES } from './craft.js';
import { drawHud, drawTitle, drawGameOver, drawPaused, craftPanelRect, VIEW_W, VIEW_H } from './hud.js';
import { ensureAudio, sfx, toggleMute, startNightMusic, stopNightMusic } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const scene = params.get('scene');
const seed = Number(params.get('seed') || 7);

const state = {
  phase: 'title', // title | playing | paused | won | lost
  t: 0,           // game clock, seconds; only advances while playing
  now: 0,         // wall clock for toasts and flashes
  world: createWorld(seed),
  player: null,
  inv: createInventory(),
  structures: createStructures(),
  wolves: createWolves(),
  toasts: [],
  craftOpen: false,
  wolvesSlain: 0,
  wolvesSpawnedThisNight: 0,
  spawnTimer: 0,
  lastPhase: 'day',
  frozen: false,  // scene poses freeze the clock for a stable screenshot
  mouse: { x: VIEW_W / 2, y: VIEW_H / 2, wx: WORLD_W / 2, wy: WORLD_H / 2 },
  craftRects: [],
  keys: new Set(),
};

function resetGame() {
  state.world = createWorld(seed);
  state.player = createPlayer(state.world.spawn.x, state.world.spawn.y);
  state.inv = createInventory();
  state.structures = createStructures();
  state.wolves = createWolves();
  state.toasts = [];
  state.craftOpen = false;
  state.t = 0;
  state.wolvesSlain = 0;
  state.wolvesSpawnedThisNight = 0;
  state.spawnTimer = 0;
  state.lastPhase = 'day';
  state.phase = 'playing';
  toast('Day 1 — gather wood, stone and berries before dark.');
}

function toast(msg) {
  state.toasts.push({ msg, at: state.now });
  if (state.toasts.length > 4) state.toasts.shift();
}

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW_W * dpr;
  canvas.height = VIEW_H * dpr;
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function camera() {
  const p = state.player;
  const x = Math.min(Math.max(p.x - VIEW_W / 2, 0), WORLD_W - VIEW_W);
  const y = Math.min(Math.max(p.y - VIEW_H / 2, 0), WORLD_H - VIEW_H);
  return { x, y, w: VIEW_W, h: VIEW_H };
}

function screenToWorld(sx, sy) {
  const rect = canvas.getBoundingClientRect();
  const vx = (sx - rect.left) * (VIEW_W / rect.width);
  const vy = (sy - rect.top) * (VIEW_H / rect.height);
  const cam = camera();
  return { x: cam.x + vx, y: cam.y + vy, vx, vy };
}

function tryGather() {
  const p = state.player;
  const node = nearestNode(state.world, p.x, p.y);
  if (!node) {
    p.actionText = 'Nothing to gather here — walk up to a tree, rock or berry bush.';
    p.actionUntil = state.now + 1.6;
    return;
  }
  const angle = Math.atan2(node.node.y - p.y, node.node.x - p.x);
  if (!startSwing(p, angle)) return;
  p.pendingGather = node;
  sfx.swing();
}

function applySwingHit() {
  const p = state.player;
  const g = p.pendingGather;
  if (g) {
    p.pendingGather = null;
    const node = g.node;
    if (g.kind === 'bush') {
      const got = node.berries;
      node.berries = 0;
      node.regrowAt = state.t + 60;
      state.inv.berries += got;
      state.inv.gathered += got;
      p.actionText = `+${got} berries — press F to eat when hungry.`;
      p.actionUntil = state.now + 1.6;
      sfx.pickup();
      return;
    }
    node.hp -= 1;
    if (node.hp <= 0) {
      if (g.kind === 'tree') {
        state.inv.wood += 3;
        state.inv.gathered += 3;
        p.actionText = '+3 wood — the pine comes down.';
        state.world.trees.splice(state.world.trees.indexOf(node), 1);
        sfx.chop();
      } else {
        state.inv.stone += 3;
        state.inv.gathered += 3;
        p.actionText = '+3 stone — good, solid rock.';
        state.world.rocks.splice(state.world.rocks.indexOf(node), 1);
        sfx.rock();
      }
      p.actionUntil = state.now + 1.6;
    } else {
      p.actionText = g.kind === 'tree' ? 'Chop… chop… one more hit.' : 'Chip… chip… one more hit.';
      p.actionUntil = state.now + 1.2;
      if (g.kind === 'tree') sfx.chop();
      else sfx.rock();
    }
    return;
  }
  // No node: the swing is for a wolf.
  let best = null;
  let bestD = SWING_RANGE + 34;
  for (const w of state.wolves) {
    if (w.state === 'dead') continue;
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < bestD) { best = w; bestD = d; }
  }
  if (best) {
    const res = hitWolf(best, state.now);
    sfx.hitWolf();
    if (res === 'slain') {
      state.wolvesSlain++;
      p.actionText = 'Wolf slain! The night feels a little safer.';
    } else {
      p.actionText = 'The wolf yelps and flees into the dark!';
    }
    p.actionUntil = state.now + 1.6;
  }
}

function tryCraft(recipe) {
  const res = craft(state.structures, state.inv, state.player, recipe, state.now);
  toast(res.msg);
  if (res.ok) sfx.craft();
  else sfx.denied();
}

function update(dt) {
  const s = state;
  if (s.phase !== 'playing') return;
  s.t += dt;
  s.now += dt;
  const p = s.player;

  // Hunger drains; an empty belly eats health.
  p.hunger = Math.max(0, p.hunger - 0.55 * dt);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - 2.2 * dt);
  }
  // Warmth heals: a lit campfire nearby, or a full belly, slowly mends you.
  const nearFire = s.structures.some((st) => st.kind === 'campfire' && st.lit && Math.hypot(st.x - p.x, st.y - p.y) < 190);
  if (nearFire && p.hunger > 30) p.hp = Math.min(p.maxHp, p.hp + 1.6 * dt);
  else if (p.hunger > 70) p.hp = Math.min(p.maxHp, p.hp + 0.5 * dt);

  movePlayer(p, s.keys, dt);
  collidePlayerWithWalls(p, s.structures);
  updatePlayer(p, dt);

  // The axe lands mid-swing.
  if (p.swing > 0 && !p.swingHitDone && swingProgress(p) >= 0.5) {
    p.swingHitDone = true;
    applySwingHit();
  }

  // Berry bushes regrow.
  for (const b of s.world.bushes) {
    if (b.berries === 0 && b.regrowAt !== undefined && s.t > b.regrowAt) {
      b.berries = 3;
      b.regrowAt = undefined;
    }
  }

  updateWeather(s.world, dt, s.t);

  // Day/night transitions: toasts, sounds, and the wolves' cue.
  const ph = cyclePhase(s.t);
  if (ph.phase !== s.lastPhase) {
    if (ph.phase === 'dusk') {
      toast('Dusk — finish building. Night is coming.');
      sfx.dusk();
    } else if (ph.phase === 'night') {
      const n = nightNumber(s.t);
      toast(`Night ${n} — the wolves are out. Stay in the light!`);
      sfx.growl();
      startNightMusic();
      s.wolvesSpawnedThisNight = 0;
      s.spawnTimer = 1;
    } else if (ph.phase === 'dawn') {
      const n = nightNumber(s.t) - 1;
      toast(`Dawn — you survived night ${n}!`);
      sfx.dawn();
      stopNightMusic();
    }
    s.lastPhase = ph.phase;
  }

  // Wolves arrive through the night, one at a time.
  if (ph.phase === 'night') {
    const want = wolvesForNight(nightNumber(s.t));
    if (s.wolvesSpawnedThisNight < want) {
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        spawnWolf(s.wolves, p, nightNumber(s.t), s.t);
        s.wolvesSpawnedThisNight++;
        s.spawnTimer = 7;
      }
    }
  }

  updateWolves(s.wolves, dt, s.now, p, s.structures, (dmg) => {
    damagePlayer(p, dmg, s.now);
    sfx.hurt();
  }, () => sfx.growl());
  collideWolvesWithWalls(s.wolves, s.structures);

  // Prune old toasts.
  s.toasts = s.toasts.filter((to) => s.now - to.at < 4);

  // Win: dawn after the third night. Lose: no health left.
  if (s.t >= NIGHTS_TO_WIN * CYCLE_LEN) {
    s.phase = 'won';
    sfx.win();
    stopNightMusic();
  } else if (p.hp <= 0) {
    s.phase = 'lost';
    sfx.lose();
    stopNightMusic();
  }
}

function draw() {
  const s = state;
  const ph = cyclePhase(s.t);
  const cam = camera();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawWorld(ctx, s.world, cam, s.t, ph.dark);
  drawStructures(ctx, s.structures, s.t);
  // Wolves under the player, so the survivor always reads on top.
  for (const w of s.wolves) drawWolf(ctx, w, s.t);
  drawPlayer(ctx, s.player, s.t);
  ctx.restore();

  // Darkness in screen space, over the world but under the HUD.
  const lights = [{ x: s.player.x, y: s.player.y - 8, radius: 90, warm: false, flickerSeed: 1 }];
  for (const st of s.structures) {
    if (st.kind === 'campfire' && st.lit) {
      lights.push({ x: st.x, y: st.y - 6, radius: st.lightRadius, warm: true, flickerSeed: st.flickerSeed });
    }
  }
  if (s.player.hasTorch) {
    lights.push({ x: s.player.x, y: s.player.y - 8, radius: 190, warm: true, flickerSeed: 3 });
  }
  drawDarkness(ctx, cam, ph.dark, lights);

  // HUD and screens draw in screen space.
  if (s.phase === 'title') {
    drawTitle(ctx, s);
  } else {
    s.craftRects = drawHud(ctx, s);
    if (s.phase === 'paused') drawPaused(ctx);
    if (s.phase === 'won' || s.phase === 'lost') drawGameOver(ctx, s);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!state.frozen) update(dt);
  draw();
  requestAnimationFrame(frame);
}

// --- Input ---------------------------------------------------------------

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  ensureAudio();
  if (k === 'm') {
    const m = toggleMute();
    toast(m ? 'Sound muted.' : 'Sound on.');
    return;
  }
  if (state.phase === 'title') {
    if (k === 'enter' || k === ' ') resetGame();
    return;
  }
  if (k === 'r' && (state.phase === 'won' || state.phase === 'lost')) {
    resetGame();
    return;
  }
  if (k === 'p' || k === 'escape') {
    if (state.phase === 'playing') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'playing';
    return;
  }
  if (state.phase !== 'playing') return;
  if (k === 'tab' || k === 'c') {
    e.preventDefault();
    state.craftOpen = !state.craftOpen;
    return;
  }
  if (k === 'f') {
    if (eatBerry(state.player, state.inv, state.now)) sfx.eat();
    else sfx.denied();
    return;
  }
  if (k === ' ') {
    const angle = Math.atan2(state.mouse.wy - state.player.y, state.mouse.wx - state.player.x);
    if (startSwing(state.player, angle)) sfx.swing();
    return;
  }
  if (k === 'e') {
    tryGather();
    return;
  }
  const recipe = RECIPES.find((r) => r.key === k);
  if (recipe) {
    tryCraft(recipe);
    return;
  }
  state.keys.add(k);
});

window.addEventListener('keyup', (e) => {
  state.keys.delete(e.key.toLowerCase());
});

canvas.addEventListener('mousemove', (e) => {
  const w = screenToWorld(e.clientX, e.clientY);
  state.mouse = { x: w.vx, y: w.vy, wx: w.x, wy: w.y };
});

canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  if (state.phase === 'title') {
    resetGame();
    return;
  }
  if (state.phase !== 'playing') return;
  const w = screenToWorld(e.clientX, e.clientY);
  state.mouse = { x: w.vx, y: w.vy, wx: w.x, wy: w.y };

  // Craft buttons first (screen space).
  for (const r of state.craftRects) {
    if (w.vx >= r.x && w.vx <= r.x + r.w && w.vy >= r.y && w.vy <= r.y + r.h) {
      tryCraft(RECIPES.find((rc) => rc.id === r.id));
      return;
    }
  }
  // Crafting panel rows.
  if (state.craftOpen) {
    const pr = craftPanelRect();
    let ry = pr.y + 66;
    for (const r of RECIPES) {
      if (w.vx >= pr.x + 14 && w.vx <= pr.x + pr.w - 14 && w.vy >= ry && w.vy <= ry + 54) {
        tryCraft(r);
        return;
      }
      ry += 64;
    }
  }
  // A wolf in axe range takes the swing; otherwise gather what's near.
  let wolfNear = null;
  let wolfD = SWING_RANGE + 34;
  for (const wolf of state.wolves) {
    if (wolf.state === 'dead') continue;
    const d = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
    if (d < wolfD) { wolfNear = wolf; wolfD = d; }
  }
  const angle = Math.atan2(w.y - state.player.y, w.x - state.player.x);
  if (wolfNear && startSwing(state.player, angle)) {
    sfx.swing();
    return;
  }
  tryGather();
});

window.addEventListener('resize', fitCanvas);

// --- Screenshot poses ----------------------------------------------------
// Each pose is a real gameplay state, set up deterministically from the seed:
// the same code path the player uses, just pre-played. The clock freezes so
// the frame a screenshot takes is stable.
function applyScene(name) {
  resetGame();
  const s = state;
  const p = s.player;
  const cx = s.world.spawn.x;
  const cy = s.world.spawn.y;
  s.frozen = true;

  const addFire = (dx, dy) => {
    s.structures.push({ kind: 'campfire', x: cx + dx, y: cy + dy, lit: true, lightRadius: 210, flickerSeed: 2, builtAt: 0 });
  };
  const addWall = (dx, dy) => {
    s.structures.push({ kind: 'shelter', x: cx + dx, y: cy + dy, hp: 60, lightRadius: 0, flickerSeed: 0, builtAt: 0 });
  };
  const nearTree = () => {
    let best = null;
    let bestD = 1e9;
    for (const tr of s.world.trees) {
      const d = Math.hypot(tr.x - (cx + 70), tr.y - (cy + 30));
      if (d < bestD) { best = tr; bestD = d; }
    }
    return best;
  };

  if (name === 'day') {
    s.t = 22;
    s.inv = { wood: 8, stone: 5, berries: 4, gathered: 17, crafted: 1 };
    addFire(120, 60);
    const tr = nearTree();
    if (tr) { tr.x = cx + 70; tr.y = cy + 30; tr.hp = 1; }
    p.x = cx; p.y = cy; p.dir = 1;
    p.swing = 0.17;
    p.swingAngle = 0.4;
    p.pendingGather = null;
    s.toasts = [{ msg: 'Day 1 — gather wood, stone and berries before dark.', at: s.now }];
    p.actionText = 'Chop… chop… one more hit.';
    p.actionUntil = s.now + 60;
  } else if (name === 'night') {
    s.t = DAY_LEN + DUSK_LEN + 26;
    s.inv = { wood: 6, stone: 4, berries: 5, gathered: 24, crafted: 2 };
    p.hasTorch = true;
    addFire(-110, 50);
    p.x = cx; p.y = cy; p.dir = -1;
    p.hp = 78; p.hunger = 64;
    spawnWolf(s.wolves, p, 1, s.t);
    spawnWolf(s.wolves, p, 1, s.t);
    s.wolves[0].x = cx - 260; s.wolves[0].y = cy - 60; s.wolves[0].state = 'stalk';
    s.wolves[1].x = cx + 300; s.wolves[1].y = cy + 120; s.wolves[1].state = 'stalk';
    s.toasts = [{ msg: 'Night 1 — the wolves are out. Stay in the light!', at: s.now }];
  } else if (name === 'craft') {
    s.t = 58;
    s.inv = { wood: 12, stone: 8, berries: 6, gathered: 31, crafted: 2 };
    p.hasTorch = true;
    addFire(-120, 60);
    addWall(60, -40);
    p.x = cx; p.y = cy; p.dir = 1;
    s.craftOpen = true;
    s.toasts = [{ msg: 'Log wall raised. Hold the line.', at: s.now }];
  } else if (name === 'combat') {
    s.t = DAY_LEN + DUSK_LEN + 34;
    s.inv = { wood: 4, stone: 2, berries: 2, gathered: 28, crafted: 2 };
    p.hasTorch = true;
    addFire(-140, 70);
    addWall(170, -80);
    p.x = cx; p.y = cy; p.dir = 1;
    p.hp = 42; p.hunger = 38;
    spawnWolf(s.wolves, p, 1, s.t);
    s.wolves[0].x = cx + 64; s.wolves[0].y = cy + 8; s.wolves[0].state = 'lunge'; s.wolves[0].stateT = 0.2;
    // A second wolf paces the firelight's edge, so the pack reads at a glance.
    spawnWolf(s.wolves, p, 1, s.t);
    s.wolves[1].x = cx - 300; s.wolves[1].y = cy - 130; s.wolves[1].state = 'circle'; s.wolves[1].stateT = 1.0;
    p.swing = 0.17;
    p.swingAngle = 0.1;
    p.hurtFlash = 0.2;
    p.actionText = 'The wolf lunges — swing!';
    p.actionUntil = s.now + 60;
    s.toasts = [{ msg: '-12 HP — a wolf bit you!', at: s.now }];
  }
  s.lastPhase = cyclePhase(s.t).phase;
  if (isNight(s.t)) startNightMusic();
}

// --- Boot ----------------------------------------------------------------

state.player = createPlayer(state.world.spawn.x, state.world.spawn.y);
fitCanvas();
if (scene) {
  applyScene(scene);
  state.phase = 'playing';
} else {
  state.phase = 'title';
}

// Debug handle for the local play-test driver: read-only state, plus two test
// hooks (nearest gatherable node, jump the clock) that the shipped game never
// calls. Lets a test move, gather, craft and check the rules end to end.
window.__emberfall = {
  getState() {
    return {
      phase: state.phase,
      t: state.t,
      player: { x: state.player.x, y: state.player.y, hp: state.player.hp, hunger: state.player.hunger, hasTorch: state.player.hasTorch },
      inv: { ...state.inv },
      wolves: state.wolves.map((w) => ({ x: w.x, y: w.y, state: w.state, hp: w.hp })),
      structures: state.structures.map((st) => ({ kind: st.kind, x: st.x, y: st.y })),
      craftOpen: state.craftOpen,
      toasts: state.toasts.map((to) => to.msg),
    };
  },
  nearestNode() {
    const n = nearestNode(state.world, state.player.x, state.player.y, 4000);
    return n ? { kind: n.kind, x: n.node.x, y: n.node.y } : null;
  },
  setTime(t) {
    state.t = t;
    state.lastPhase = cyclePhase(t).phase;
  },
};

requestAnimationFrame(frame);
