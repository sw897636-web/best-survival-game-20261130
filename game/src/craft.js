// craft.js — the inventory and everything the survivor builds with it.
// Recipes are deliberately few and readable: a campfire (light + safety),
// a log shelter wall (wolves cannot pass it), and a torch (light that walks
// with you). Gathering feeds crafting, crafting answers the night.
export const RECIPES = [
  {
    id: 'campfire',
    key: '1',
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    desc: 'Light + warmth. Wolves keep their distance. Restores health nearby.',
    icon: 'fire',
  },
  {
    id: 'shelter',
    key: '2',
    name: 'Log Wall',
    cost: { wood: 6 },
    desc: 'A stout wall of logs. Wolves cannot pass it. Place it between you and them.',
    icon: 'wall',
  },
  {
    id: 'torch',
    key: '3',
    name: 'Torch',
    cost: { wood: 2 },
    desc: 'A flame in your hand. Lights the dark and makes wolves hesitate.',
    icon: 'torch',
  },
];

export function createInventory() {
  return { wood: 0, stone: 0, berries: 0, gathered: 0, crafted: 0 };
}

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] ?? 0) >= v);
}

export function payCost(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

export function createStructures() {
  return [];
}

// Place a structure just in front of the player, in the direction faced.
export function placeStructure(structures, kind, player) {
  const px = player.x + player.dir * 46;
  const py = player.y + 26;
  if (kind === 'campfire') {
    structures.push({ kind, x: px, y: py, lit: true, lightRadius: 210, flickerSeed: Math.random() * 10, builtAt: 0 });
  } else if (kind === 'shelter') {
    structures.push({ kind, x: px, y: py, hp: 60, lightRadius: 0, flickerSeed: 0, builtAt: 0 });
  }
}

export function craft(structures, inv, player, recipe, now) {
  if (recipe.id === 'torch') {
    if (player.hasTorch) return { ok: false, msg: 'You already carry a torch.' };
    if (!canAfford(inv, recipe.cost)) return { ok: false, msg: 'Need 2 wood for a torch.' };
    payCost(inv, recipe.cost);
    player.hasTorch = true;
    inv.crafted++;
    return { ok: true, msg: 'Torch crafted — the dark just got smaller.' };
  }
  if (!canAfford(inv, recipe.cost)) {
    const missing = Object.entries(recipe.cost)
      .filter(([k, v]) => (inv[k] ?? 0) < v)
      .map(([k, v]) => `${v - (inv[k] ?? 0)} more ${k}`)
      .join(', ');
    return { ok: false, msg: `Not enough: ${missing}.` };
  }
  payCost(inv, recipe.cost);
  placeStructure(structures, recipe.id, player);
  inv.crafted++;
  return { ok: true, msg: recipe.id === 'campfire' ? 'Campfire lit — wolves will think twice.' : 'Log wall raised. Hold the line.' };
}

// Wolves cannot cross a wall: push them back out of its rectangle.
export function collideWolvesWithWalls(wolves, structures) {
  for (const w of wolves) {
    for (const s of structures) {
      if (s.kind !== 'shelter') continue;
      const hw = 46;
      const hh = 14;
      if (Math.abs(w.x - s.x) < hw + w.r && Math.abs(w.y - s.y) < hh + w.r) {
        const pushX = (hw + w.r - Math.abs(w.x - s.x)) * Math.sign(w.x - s.x || 1);
        const pushY = (hh + w.r - Math.abs(w.y - s.y)) * Math.sign(w.y - s.y || 1);
        if (Math.abs(pushX) < Math.abs(pushY)) w.x += pushX;
        else w.y += pushY;
        if (w.state === 'lunge') { w.state = 'circle'; w.stateT = 0; }
      }
    }
  }
}

export function collidePlayerWithWalls(player, structures) {
  for (const s of structures) {
    if (s.kind !== 'shelter') continue;
    const hw = 46;
    const hh = 14;
    if (Math.abs(player.x - s.x) < hw + player.r && Math.abs(player.y - s.y) < hh + player.r) {
      const pushX = (hw + player.r - Math.abs(player.x - s.x)) * Math.sign(player.x - s.x || 1);
      const pushY = (hh + player.r - Math.abs(player.y - s.y)) * Math.sign(player.y - s.y || 1);
      if (Math.abs(pushX) < Math.abs(pushY)) player.x += pushX;
      else player.y += pushY;
    }
  }
}

function drawFlame(ctx, x, y, t, s = 1) {
  const fl = 1 + Math.sin(t * 9 + x) * 0.12 + Math.sin(t * 23 + y) * 0.06;
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 * s * fl);
  ctx.quadraticCurveTo(x + 11 * s, y - 8 * s, x + 5 * s, y);
  ctx.quadraticCurveTo(x - 5 * s, y, x - 11 * s, y - 8 * s);
  ctx.quadraticCurveTo(x - 4 * s, y - 16 * s, x, y - 26 * s * fl);
  ctx.fill();
  ctx.fillStyle = '#ffd23d';
  ctx.beginPath();
  ctx.moveTo(x, y - 16 * s * fl);
  ctx.quadraticCurveTo(x + 6 * s, y - 5 * s, x, y);
  ctx.quadraticCurveTo(x - 6 * s, y - 5 * s, x, y - 16 * s * fl);
  ctx.fill();
}

export function drawStructures(ctx, structures, t) {
  for (const s of structures) {
    if (s.kind === 'campfire') {
      // Stone ring.
      ctx.fillStyle = '#8a8f96';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * 17, s.y + Math.sin(a) * 9, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Log teepee.
      ctx.strokeStyle = '#5a3d24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x - 10, s.y + 6); ctx.lineTo(s.x + 6, s.y - 8);
      ctx.moveTo(s.x + 10, s.y + 6); ctx.lineTo(s.x - 6, s.y - 8);
      ctx.moveTo(s.x, s.y + 8); ctx.lineTo(s.x, s.y - 10);
      ctx.stroke();
      drawFlame(ctx, s.x, s.y - 4, t, 1);
      // Rising embers.
      ctx.fillStyle = 'rgba(255,180,80,0.8)';
      for (let i = 0; i < 4; i++) {
        const p = ((t * 0.5 + i * 0.27) % 1);
        ctx.beginPath();
        ctx.arc(s.x + Math.sin(i * 7 + t) * 6, s.y - 12 - p * 34, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.kind === 'shelter') {
      // A stout wall of stacked logs with rope lashings.
      ctx.fillStyle = '#6b4a2c';
      for (let i = 0; i < 3; i++) {
        const ly = s.y - 16 + i * 11;
        ctx.fillRect(s.x - 46, ly, 92, 9);
        ctx.fillStyle = i % 2 ? '#5a3d24' : '#6b4a2c';
      }
      ctx.fillStyle = '#7d5a38';
      ctx.beginPath();
      ctx.arc(s.x - 46, s.y - 11, 5, 0, Math.PI * 2);
      ctx.arc(s.x + 46, s.y - 11, 5, 0, Math.PI * 2);
      ctx.arc(s.x - 46, s.y + 11, 5, 0, Math.PI * 2);
      ctx.arc(s.x + 46, s.y + 11, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8c08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x - 30, s.y - 17); ctx.lineTo(s.x - 30, s.y + 17);
      ctx.moveTo(s.x + 30, s.y - 17); ctx.lineTo(s.x + 30, s.y + 17);
      ctx.stroke();
    }
  }
}
