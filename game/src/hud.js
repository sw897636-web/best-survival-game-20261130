// hud.js — everything drawn over the world, in the world's own art: bark-brown
// panels with cream text, ember-orange accents. Health and hunger bars, the
// day/night clock, the inventory, the crafting panel, toasts, and the title,
// pause, win and game-over screens.
import { RECIPES, canAfford } from './craft.js';
import { CYCLE_LEN, DAY_LEN, DUSK_LEN, NIGHT_LEN, DAWN_LEN } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function panel(ctx, x, y, w, h, alpha = 0.88) {
  ctx.save();
  ctx.fillStyle = `rgba(32,26,18,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,192,138,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) {
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * frac), h - 4, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#fff8e8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 8, y + h / 2 + 0.5);
  ctx.textAlign = 'left';
  ctx.restore();
}

// The clock: a small sun/moon dial that fills as the phase passes.
export function drawClock(ctx, t, x, y) {
  const ct = t % CYCLE_LEN;
  let label = 'DAY';
  let frac = ct / DAY_LEN;
  let icon = 'sun';
  if (ct < DAY_LEN) { label = 'DAY'; }
  else if (ct < DAY_LEN + DUSK_LEN) { label = 'DUSK'; frac = (ct - DAY_LEN) / DUSK_LEN; icon = 'sunset'; }
  else if (ct < DAY_LEN + DUSK_LEN + NIGHT_LEN) { label = 'NIGHT'; frac = (ct - DAY_LEN - DUSK_LEN) / NIGHT_LEN; icon = 'moon'; }
  else { label = 'DAWN'; frac = (ct - DAY_LEN - DUSK_LEN - NIGHT_LEN) / DAWN_LEN; icon = 'sun'; }
  panel(ctx, x, y, 132, 46);
  ctx.save();
  ctx.fillStyle = icon === 'moon' ? '#f2e6b8' : '#ffcf4d';
  ctx.beginPath();
  if (icon === 'moon') {
    ctx.arc(x + 22, y + 23, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(32,26,18,0.9)';
    ctx.beginPath();
    ctx.arc(x + 26, y + 20, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'sunset') {
    ctx.arc(x + 22, y + 23, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x + 9, y + 24, 26, 2);
  } else {
    ctx.arc(x + 22, y + 23, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffcf4d';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + 22 + Math.cos(a) * 14, y + 23 + Math.sin(a) * 14);
      ctx.lineTo(x + 22 + Math.cos(a) * 18, y + 23 + Math.sin(a) * 18);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.save();
  ctx.fillStyle = '#fff8e8';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 42, y + 17);
  ctx.fillStyle = 'rgba(255,248,232,0.6)';
  ctx.fillRect(x + 42, y + 30, 76, 4);
  ctx.fillStyle = '#ffb347';
  ctx.fillRect(x + 42, y + 30, 76 * frac, 4);
  ctx.restore();
}

export function drawHud(ctx, s) {
  const { player, inv, t } = s;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Top-left: vitals.
  panel(ctx, 14, 14, 262, 96);
  bar(ctx, 26, 26, 238, 20, player.hp / player.maxHp, player.hp < 30 ? '#d64545' : '#e05a4e', '♥ HEALTH', `${Math.ceil(player.hp)}`);
  bar(ctx, 26, 52, 238, 20, player.hunger / player.maxHunger, player.hunger < 30 ? '#e0a53c' : '#e8b64c', '🍖 HUNGER', `${Math.ceil(player.hunger)}`);
  ctx.fillStyle = 'rgba(255,248,232,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('F — eat berries    M — mute', 26, 100);

  // Top-center: day/night counter.
  panel(ctx, VIEW_W / 2 - 120, 14, 240, 46);
  const night = Math.floor(t / CYCLE_LEN) + 1;
  const ct = t % CYCLE_LEN;
  const isDay = ct < DAY_LEN + DUSK_LEN || ct >= DAY_LEN + DUSK_LEN + NIGHT_LEN;
  ctx.fillStyle = '#fff8e8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isDay ? `DAY ${night} OF 3` : `NIGHT ${night} OF 3`, VIEW_W / 2, 44);
  ctx.textAlign = 'left';
  drawClock(ctx, t, VIEW_W - 146, 14);

  // Bottom-left: inventory. Numbers sit right after their label, measured so
  // nothing ever clips off the panel's edge.
  panel(ctx, 14, VIEW_H - 64, 348, 50);
  const items = [
    ['🪵', 'Wood', inv.wood],
    ['🪨', 'Stone', inv.stone],
    ['🫐', 'Berries', inv.berries],
  ];
  ctx.font = 'bold 15px system-ui, sans-serif';
  let ix = 30;
  for (const [icon, name, n] of items) {
    const label = `${icon} ${name}`;
    ctx.fillStyle = '#fff8e8';
    ctx.fillText(label, ix, VIEW_H - 34);
    const lw = ctx.measureText(label).width;
    ctx.fillStyle = '#ffcf4d';
    ctx.fillText(String(n), ix + lw + 8, VIEW_H - 34);
    ix += 116;
  }

  // Bottom-right: craft buttons (also keys 1-3). Returns their rects for clicks.
  const rects = [];
  let bx = VIEW_W - 14 - RECIPES.length * 108;
  for (const r of RECIPES) {
    const afford = canAfford(inv, r.cost) && !(r.id === 'torch' && player.hasTorch);
    const rect = { x: bx, y: VIEW_H - 64, w: 100, h: 50, id: r.id };
    rects.push(rect);
    ctx.save();
    ctx.fillStyle = afford ? 'rgba(214,120,40,0.92)' : 'rgba(32,26,18,0.88)';
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.strokeStyle = afford ? '#ffd23d' : 'rgba(216,192,138,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`[${r.key}] ${r.name}`, rect.x + 50, rect.y + 20);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,248,232,0.8)';
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.fillText(cost, rect.x + 50, rect.y + 38);
    ctx.restore();
    bx += 108;
  }

  // Crafting panel (Tab / C): the full recipe list with descriptions.
  if (s.craftOpen) drawCraftPanel(ctx, s);

  // Toasts: newest on top, fading.
  let ty = 122;
  for (const toast of s.toasts) {
    const age = s.now - toast.at;
    const alpha = age > 3.2 ? Math.max(0, 1 - (age - 3.2) / 0.8) : 1;
    if (alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 14px system-ui, sans-serif';
    const w = ctx.measureText(toast.msg).width + 28;
    panel(ctx, VIEW_W / 2 - w / 2, ty, w, 32, 0.85);
    ctx.fillStyle = '#fff8e8';
    ctx.textAlign = 'center';
    ctx.fillText(toast.msg, VIEW_W / 2, ty + 21);
    ctx.restore();
    ty += 40;
  }

  // Action hint line above the inventory.
  if (player.actionText && s.now < player.actionUntil) {
    ctx.save();
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,248,232,0.95)';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    ctx.fillText(player.actionText, VIEW_W / 2, VIEW_H - 78);
    ctx.restore();
  }

  // Low-health heartbeat vignette.
  if (player.hp < 30 && player.hp > 0) {
    const pulse = 0.16 + Math.sin(s.now * 5) * 0.07;
    const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
    grad.addColorStop(0, 'rgba(180,20,20,0)');
    grad.addColorStop(1, `rgba(180,20,20,${pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  ctx.restore();
  return rects;
}

// The crafting panel docks to the right edge so it never covers the player
// standing at the centre of the screen. main.js uses the same rect for clicks.
export function craftPanelRect() {
  const w = 460;
  const h = 96 + RECIPES.length * 64;
  return { x: VIEW_W - w - 24, y: VIEW_H / 2 - h / 2, w, h };
}

function drawCraftPanel(ctx, s) {
  const { inv, player } = s;
  const { x, y, w, h } = craftPanelRect();
  const cx = x + w / 2;
  panel(ctx, x, y, w, h, 0.94);
  ctx.fillStyle = '#ffcf4d';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🔨 CRAFTING', cx, y + 32);
  ctx.fillStyle = 'rgba(255,248,232,0.7)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Click a recipe or press its number key — Tab closes', cx, y + 52);
  let ry = y + 66;
  for (const r of RECIPES) {
    const afford = canAfford(inv, r.cost) && !(r.id === 'torch' && player.hasTorch);
    ctx.fillStyle = afford ? 'rgba(214,120,40,0.35)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(x + 14, ry, w - 28, 54, 8);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`[${r.key}] ${r.name}`, x + 28, ry + 22);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,248,232,0.75)';
    ctx.fillText(r.desc, x + 28, ry + 41);
    ctx.textAlign = 'right';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = afford ? '#ffcf4d' : '#e05a4e';
    ctx.fillText(Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + '), x + w - 28, ry + 22);
    ctx.textAlign = 'left';
    ry += 64;
  }
}

function bigTitle(ctx, title, sub, accent) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,8,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 60);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff8e8';
  ctx.font = '20px Georgia, serif';
  const lines = sub.split('\n');
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, VIEW_H / 2 - 12 + i * 30));
  ctx.restore();
}

export function drawTitle(ctx, s) {
  bigTitle(ctx, 'EMBERFALL', 'Gather by day. Craft by dusk.\nSurvive three nights among the wolves.', '#ffb347');
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf4d';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('▶  CLICK TO BEGIN', VIEW_W / 2, VIEW_H / 2 + 92);
  ctx.fillStyle = 'rgba(255,248,232,0.85)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move      Click a tree, rock or bush — gather      Space — swing axe', VIEW_W / 2, VIEW_H / 2 + 126);
  ctx.fillText('1 campfire · 2 log wall · 3 torch      F eat berries      Tab crafting      M mute', VIEW_W / 2, VIEW_H / 2 + 150);
  ctx.restore();
}

export function drawGameOver(ctx, s) {
  const won = s.phase === 'won';
  bigTitle(
    ctx,
    won ? 'DAWN BREAKS' : 'THE NIGHT TOOK YOU',
    won
      ? `You survived all three nights.\n${s.inv.gathered} things gathered · ${s.inv.crafted} things built · ${s.wolvesSlain} wolves driven off\nPress R to play again`
      : `Night ${Math.floor(s.t / CYCLE_LEN) + 1} was one too many.\n${s.inv.gathered} things gathered · ${s.inv.crafted} things built\nPress R to try again`,
    won ? '#ffd23d' : '#c0392b',
  );
}

export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,8,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff8e8';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('P or Esc to resume', VIEW_W / 2, VIEW_H / 2 + 36);
  ctx.restore();
}
