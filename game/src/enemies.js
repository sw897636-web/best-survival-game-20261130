// enemies.js — the grey wolves of Emberfall. They only hunt at night: they
// slip in from the treeline, circle the firelight, and lunge at the survivor
// (or the campfire) when they get close. A lit campfire keeps them at bay, a
// torch makes them hesitate, and one good axe hit sends a wolf yelping back
// into the dark. Each night brings one more wolf than the last.
import { WORLD_W, WORLD_H } from './world.js';
import { mulberry32 } from './world.js';

export const WOLF_SPEED = 118;
export const WOLF_LUNGE_SPEED = 235;
export const WOLF_ATTACK_RANGE = 34;
export const WOLF_BITE = 12;

export function createWolves() {
  return [];
}

// How many wolves the night should hold: night 1 brings one, then one more.
export function wolvesForNight(night) {
  return Math.min(1 + (night - 1), 4);
}

// Spawn just outside the camera's view, at the world's edge side nearest the
// player, so the camera shows the danger before it arrives.
export function spawnWolf(wolves, player, night, t) {
  const rnd = mulberry32((Math.floor(t * 1000) ^ (night * 7919) ^ wolves.length * 104729) >>> 0);
  const side = Math.floor(rnd() * 4);
  const m = 60;
  let x = 0;
  let y = 0;
  if (side === 0) { x = rnd() * WORLD_W; y = m; }
  if (side === 1) { x = rnd() * WORLD_W; y = WORLD_H - m; }
  if (side === 2) { x = m; y = rnd() * WORLD_H; }
  if (side === 3) { x = WORLD_W - m; y = rnd() * WORLD_H; }
  wolves.push({
    x, y,
    r: 15,
    state: 'stalk',      // stalk | circle | lunge | flee | dead
    stateT: 0,
    dir: x < player.x ? 1 : -1,
    hp: 2,
    runPhase: rnd() * Math.PI * 2,
    growled: false,
    biteCd: 0,
    target: 'player',    // or 'fire'
    fleeUntil: 0,
  });
}

function fireLightAt(structures, x, y) {
  // Inside a campfire's glow the wolves will not step.
  for (const s of structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    if (Math.hypot(s.x - x, s.y - y) < s.lightRadius * 0.82) return true;
  }
  return false;
}

export function updateWolves(wolves, dt, now, player, structures, onBite, onGrowl) {
  for (const w of wolves) {
    if (w.state === 'dead') continue;
    w.stateT += dt;
    if (w.biteCd > 0) w.biteCd -= dt;
    const dx = player.x - w.x;
    const dy = player.y - w.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    w.dir = dx >= 0 ? 1 : -1;
    w.runPhase += dt * 10;

    if (w.state === 'flee') {
      w.x -= nx * WOLF_LUNGE_SPEED * dt;
      w.y -= ny * WOLF_LUNGE_SPEED * dt;
      if (now > w.fleeUntil || dist > 620) w.state = 'stalk';
      continue;
    }

    const inFire = fireLightAt(structures, w.x, w.y);
    const nearTorch = player.hasTorch && dist < 150;

    if (w.state === 'stalk') {
      if (!w.growled && dist < 420) {
        w.growled = true;
        onGrowl();
      }
      // Stalk in, but stop at the firelight's edge and circle instead.
      if (inFire || (nearTorch && dist < 150)) {
        w.state = 'circle';
        w.stateT = 0;
      } else {
        w.x += nx * WOLF_SPEED * dt;
        w.y += ny * WOLF_SPEED * dt;
      }
      if (dist < 120 && !inFire && !nearTorch) {
        w.state = 'lunge';
        w.stateT = 0;
      }
    } else if (w.state === 'circle') {
      // Pace around the light, looking for an opening; the longer the night,
      // the bolder they get.
      const ang = Math.atan2(dy, dx) + Math.PI / 2;
      const cx = player.x + Math.cos(ang) * 190;
      const cy = player.y + Math.sin(ang) * 190;
      const cdx = cx - w.x;
      const cdy = cy - w.y;
      const cd = Math.hypot(cdx, cdy) || 1;
      w.x += (cdx / cd) * WOLF_SPEED * 0.7 * dt;
      w.y += (cdy / cd) * WOLF_SPEED * 0.7 * dt;
      if (w.stateT > 3.5 + Math.random() * 2) {
        w.state = 'stalk';
        w.stateT = 0;
      }
    } else if (w.state === 'lunge') {
      w.x += nx * WOLF_LUNGE_SPEED * dt;
      w.y += ny * WOLF_LUNGE_SPEED * dt;
      if (dist < WOLF_ATTACK_RANGE && w.biteCd <= 0) {
        w.biteCd = 1.4;
        onBite(WOLF_BITE);
        w.state = 'stalk';
        w.stateT = 0;
      } else if (w.stateT > 0.9) {
        w.state = 'stalk';
        w.stateT = 0;
      }
    }

    w.x = Math.min(Math.max(w.x, 24), WORLD_W - 24);
    w.y = Math.min(Math.max(w.y, 24), WORLD_H - 24);
  }
  // Drop the dead; the night is done with them.
  for (let i = wolves.length - 1; i >= 0; i--) {
    if (wolves[i].state === 'dead') wolves.splice(i, 1);
  }
}

// An axe hit: the wolf takes the blow, yelps, and runs. Two hits kill it.
export function hitWolf(w, now) {
  w.hp -= 1;
  if (w.hp <= 0) {
    w.state = 'dead';
    return 'slain';
  }
  w.state = 'flee';
  w.fleeUntil = now + 2.5;
  w.stateT = 0;
  return 'fled';
}

// A grey wolf, low and lean, tail down, eyes catching the dark.
export function drawWolf(ctx, w, t) {
  const run = Math.sin(w.runPhase) * 3;
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.scale(w.dir, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 17, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail, low.
  ctx.strokeStyle = '#7a7d86';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-14, -2);
  ctx.quadraticCurveTo(-26, 2 + run * 0.4, -24, 8);
  ctx.stroke();
  // Legs.
  ctx.strokeStyle = '#62656e';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-8, 2); ctx.lineTo(-8 + run * 0.5, 12);
  ctx.moveTo(8, 2); ctx.lineTo(8 - run * 0.5, 12);
  ctx.moveTo(-3, 4); ctx.lineTo(-3 - run * 0.5, 12);
  ctx.moveTo(4, 4); ctx.lineTo(4 + run * 0.5, 12);
  ctx.stroke();
  // Body: pale enough to read against the night grass.
  ctx.fillStyle = '#878b95';
  ctx.beginPath();
  ctx.ellipse(0, -2, 17, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9a9da8';
  ctx.beginPath();
  ctx.ellipse(-2, -6, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head, ears, snout.
  ctx.fillStyle = '#878b95';
  ctx.beginPath();
  ctx.arc(15, -8, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10, -14); ctx.lineTo(13, -21); ctx.lineTo(17, -14); ctx.closePath();
  ctx.moveTo(17, -14); ctx.lineTo(20, -21); ctx.lineTo(23, -13); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#767a84';
  ctx.beginPath();
  ctx.ellipse(22, -6, 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rim light: the campfire catches the top edge of the fur, so the wolf
  // reads against the night grass even at thumbnail size.
  ctx.strokeStyle = 'rgba(255, 176, 92, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, -2, 17, 9, 0, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(15, -8, 8, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  // Eyes: pale yellow, the only bright thing on it at night — a soft glow
  // behind each eye so they catch the dark before the body does.
  ctx.fillStyle = 'rgba(255, 226, 122, 0.30)';
  ctx.beginPath();
  ctx.arc(16, -10, 6, 0, Math.PI * 2);
  ctx.arc(20, -10, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath();
  ctx.arc(16, -10, 3, 0, Math.PI * 2);
  ctx.arc(20, -10, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
