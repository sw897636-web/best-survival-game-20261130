// player.js — the survivor: a small hooded figure with a red scarf, an axe on
// the back, and a torch in hand once one is crafted. Movement is WASD/arrows,
// gathering is a click (or E) on a nearby node, the axe swing is Space or a
// click on a wolf. Hunger and health live here too.
import { WORLD_W, WORLD_H } from './world.js';

export const PLAYER_SPEED = 215;
export const GATHER_RANGE = 96;
export const SWING_RANGE = 78;
export const SWING_TIME = 0.34;

export function createPlayer(x, y) {
  return {
    x, y,
    r: 16,
    dir: 1,           // -1 facing left, 1 facing right
    moving: false,
    walkPhase: 0,
    hp: 100,
    maxHp: 100,
    hunger: 100,
    maxHunger: 100,
    swing: 0,         // seconds left of the axe swing
    swingAngle: 0,
    swingHitDone: false,
    hurtFlash: 0,
    hasTorch: false,
    // What the player is doing, for the HUD hint line.
    actionText: '',
    actionUntil: 0,
  };
}

export function movePlayer(p, keys, dt) {
  let dx = 0;
  let dy = 0;
  if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
  if (keys.has('arrowright') || keys.has('d')) dx += 1;
  if (keys.has('arrowup') || keys.has('w')) dy -= 1;
  if (keys.has('arrowdown') || keys.has('s')) dy += 1;
  if (dx === 0 && dy === 0) {
    p.moving = false;
    return;
  }
  const len = Math.hypot(dx, dy);
  dx /= len;
  dy /= len;
  p.x = Math.min(Math.max(p.x + dx * PLAYER_SPEED * dt, 34), WORLD_W - 34);
  p.y = Math.min(Math.max(p.y + dy * PLAYER_SPEED * dt, 34), WORLD_H - 34);
  if (dx !== 0) p.dir = dx > 0 ? 1 : -1;
  p.moving = true;
  p.walkPhase += dt * 11;
}

// Nearest gatherable node inside range of a world point, or null.
export function nearestNode(world, wx, wy, maxDist = GATHER_RANGE) {
  let best = null;
  let bestD = maxDist;
  for (const t of world.trees) {
    const d = Math.hypot(t.x - wx, t.y - wy);
    if (d < bestD) { best = { kind: 'tree', node: t }; bestD = d; }
  }
  for (const r of world.rocks) {
    const d = Math.hypot(r.x - wx, r.y - wy);
    if (d < bestD) { best = { kind: 'rock', node: r }; bestD = d; }
  }
  for (const b of world.bushes) {
    if (b.berries <= 0) continue;
    const d = Math.hypot(b.x - wx, b.y - wy);
    if (d < bestD) { best = { kind: 'bush', node: b }; bestD = d; }
  }
  return best;
}

export function startSwing(p, angle) {
  if (p.swing > 0) return false;
  p.swing = SWING_TIME;
  p.swingAngle = angle;
  p.swingHitDone = false;
  return true;
}

// The axe is at its fullest reach mid-swing; that is when a hit lands.
export function swingProgress(p) {
  if (p.swing <= 0) return 0;
  return 1 - p.swing / SWING_TIME;
}

export function updatePlayer(p, dt) {
  if (p.swing > 0) p.swing -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
}

export function damagePlayer(p, amount, now) {
  p.hp = Math.max(0, p.hp - amount);
  p.hurtFlash = 0.35;
  p.actionText = `-${amount} HP — a wolf bit you!`;
  p.actionUntil = now + 1.6;
}

export function eatBerry(p, inv, now) {
  if (inv.berries <= 0) return false;
  if (p.hunger >= p.maxHunger) return false;
  inv.berries -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 26);
  p.actionText = 'Ate berries (+26 food)';
  p.actionUntil = now + 1.4;
  return true;
}

// The survivor: hooded cloak, red scarf, little boots, axe over the shoulder
// while swinging. Drawn facing `dir`, bobbing with the walk cycle.
export function drawPlayer(ctx, p, t) {
  const bob = p.moving ? Math.sin(p.walkPhase) * 2.2 : Math.sin(t * 2) * 0.8;
  const swing = p.swing > 0 ? swingProgress(p) : 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.3);
  if (p.hurtFlash > 0) {
    ctx.globalAlpha = 0.55 + Math.sin(t * 40) * 0.3;
  }

  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const legSwing = p.moving ? Math.sin(p.walkPhase) * 5 : 0;
  // Boots.
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(-8 + legSwing * 0.4, 6, 7, 8);
  ctx.fillRect(1 - legSwing * 0.4, 6, 7, 8);
  // Cloak body.
  ctx.fillStyle = '#3d6b4f';
  ctx.beginPath();
  ctx.moveTo(-11, -12);
  ctx.quadraticCurveTo(-14, 8, -9, 9);
  ctx.lineTo(9, 9);
  ctx.quadraticCurveTo(14, 8, 11, -12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2c4f39';
  ctx.fillRect(-11, -2, 22, 3);
  // Hood + face.
  ctx.fillStyle = '#3d6b4f';
  ctx.beginPath();
  ctx.arc(0, -16, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(p.dir * 2.5, -15, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22201c';
  ctx.beginPath();
  ctx.arc(p.dir * 4.5, -16, 1.4, 0, Math.PI * 2);
  ctx.arc(p.dir * 1.5, -16, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Red scarf, fluttering.
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.quadraticCurveTo(-14 - p.dir * 4, -4 + Math.sin(t * 5) * 2, -18 - p.dir * 5, -8 + Math.sin(t * 5 + 1) * 3);
  ctx.stroke();

  // Torch in hand once crafted: a warm flame that bobs with the walk.
  if (p.hasTorch) {
    const tx = p.dir * 14;
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.dir * 8, -2);
    ctx.lineTo(tx, -12);
    ctx.stroke();
    const fl = 5 + Math.sin(t * 9) * 1.6;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(tx, -16, fl, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7b2f';
    ctx.beginPath();
    ctx.arc(tx, -15, fl * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Axe swing arc.
  if (swing > 0) {
    const a0 = p.swingAngle - 1.5 + swing * 2.6;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -6, 34, a0 - 0.5, a0 + 0.5);
    ctx.stroke();
    const hx = Math.cos(a0) * 34;
    const hy = -6 + Math.sin(a0) * 34;
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.dir * 6, -4);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(hx, hy, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
