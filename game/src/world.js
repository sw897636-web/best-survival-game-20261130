// world.js — the clearing Emberfall is played in: seeded terrain (pines, rocks,
// berry bushes, grass), the day/night clock, and the weather (drifting clouds,
// night fireflies, the odd rain shower). Everything is drawn with canvas shapes
// in one palette: moss green, pine green, bark brown, ember orange.

// One clearing, big enough to explore, small enough to read at a glance.
export const WORLD_W = 2400;
export const WORLD_H = 1600;

// A full day is 75 s of light, dusk 12 s, night 60 s, dawn 12 s. Three nights
// and the sun comes up on a win.
export const DAY_LEN = 75;
export const DUSK_LEN = 12;
export const NIGHT_LEN = 60;
export const DAWN_LEN = 12;
export const CYCLE_LEN = DAY_LEN + DUSK_LEN + NIGHT_LEN + DAWN_LEN;
export const NIGHTS_TO_WIN = 3;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Phase of the cycle: 'day' | 'dusk' | 'night' | 'dawn', plus 0..1 progress
// inside the phase and the overall 0..1 darkness (0 = noon, 1 = midnight).
export function cyclePhase(t) {
  const ct = t % CYCLE_LEN;
  if (ct < DAY_LEN) return { phase: 'day', p: ct / DAY_LEN, dark: 0.08 };
  if (ct < DAY_LEN + DUSK_LEN) {
    const p = (ct - DAY_LEN) / DUSK_LEN;
    return { phase: 'dusk', p, dark: 0.08 + p * 0.47 };
  }
  if (ct < DAY_LEN + DUSK_LEN + NIGHT_LEN) {
    const p = (ct - DAY_LEN - DUSK_LEN) / NIGHT_LEN;
    return { phase: 'night', p, dark: 0.55 + Math.sin(p * Math.PI) * 0.22 };
  }
  const p = (ct - DAY_LEN - DUSK_LEN - NIGHT_LEN) / DAWN_LEN;
  return { phase: 'dawn', p, dark: 0.77 - p * 0.69 };
}

export function nightNumber(t) {
  return Math.floor(t / CYCLE_LEN) + 1;
}

export function isNight(t) {
  return cyclePhase(t).phase === 'night';
}

// Sky tint for the current darkness: warm gold at noon, ember purple at night.
export function skyColors(dark) {
  const day = { top: '#8fc3e8', mid: '#cfe8b0', ground: '#7da65c' };
  const night = { top: '#232c4d', mid: '#463a5e', ground: '#3a5a3e' };
  const mix = (a, b) => Math.round(a + (b - a) * dark);
  const hex = (r, g, b) => `rgb(${r},${g},${b})`;
  const parse = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  const [dr, dg, db] = parse(day.top);
  const [nr, ng, nb] = parse(night.top);
  const [dr2, dg2, db2] = parse(day.mid);
  const [nr2, ng2, nb2] = parse(night.mid);
  const [dr3, dg3, db3] = parse(day.ground);
  const [nr3, ng3, nb3] = parse(night.ground);
  return {
    top: hex(mix(dr, nr), mix(dg, ng), mix(db, nb)),
    mid: hex(mix(dr2, nr2), mix(dg2, ng2), mix(db2, nb2)),
    ground: hex(mix(dr3, nr3), mix(dg3, ng3), mix(db3, nb3)),
  };
}

export function createWorld(seed) {
  const rnd = mulberry32(seed);
  const trees = [];
  const rocks = [];
  const bushes = [];
  const tufts = [];
  const flowers = [];
  const cx = WORLD_W / 2;
  const cy = WORLD_H / 2;

  // Keep the spawn clearing open so the first campfire has somewhere to go.
  const farFromSpawn = (x, y) => Math.hypot(x - cx, y - cy) > 170;

  for (let i = 0; i < 64; i++) {
    const x = 70 + rnd() * (WORLD_W - 140);
    const y = 70 + rnd() * (WORLD_H - 140);
    if (!farFromSpawn(x, y)) continue;
    trees.push({ x, y, s: 0.85 + rnd() * 0.5, hp: 3, sway: rnd() * Math.PI * 2, kind: rnd() < 0.75 ? 'pine' : 'oak' });
  }
  for (let i = 0; i < 26; i++) {
    const x = 70 + rnd() * (WORLD_W - 140);
    const y = 70 + rnd() * (WORLD_H - 140);
    if (!farFromSpawn(x, y)) continue;
    rocks.push({ x, y, s: 0.8 + rnd() * 0.6, hp: 3 });
  }
  for (let i = 0; i < 18; i++) {
    const x = 90 + rnd() * (WORLD_W - 180);
    const y = 90 + rnd() * (WORLD_H - 180);
    if (!farFromSpawn(x, y)) continue;
    bushes.push({ x, y, s: 0.9 + rnd() * 0.4, berries: 3 });
  }
  for (let i = 0; i < 260; i++) {
    tufts.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, s: 0.6 + rnd() * 0.9, a: rnd() * Math.PI });
  }
  for (let i = 0; i < 42; i++) {
    flowers.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, c: ['#e8a2b8', '#f2d06b', '#ffffff'][i % 3] });
  }

  return {
    seed,
    trees,
    rocks,
    bushes,
    tufts,
    flowers,
    spawn: { x: cx, y: cy },
    // Weather: a slow rain shower rolls in sometimes; clouds always drift.
    clouds: Array.from({ length: 7 }, (_, i) => ({
      x: rnd() * WORLD_W,
      y: 40 + rnd() * 300,
      s: 1.4 + rnd() * 1.8,
      v: 6 + rnd() * 9,
      a: 0.5 + rnd() * 0.4,
    })),
    rain: { active: false, until: 0, drops: [] },
    fireflies: Array.from({ length: 40 }, () => ({
      x: rnd() * WORLD_W,
      y: rnd() * WORLD_H,
      p: rnd() * Math.PI * 2,
      v: 0.4 + rnd() * 0.8,
    })),
    time: 0,
  };
}

// Roll the weather forward: a shower every couple of minutes, lasting ~20 s.
export function updateWeather(world, dt, now) {
  const r = world.rain;
  if (!r.active && now > 100 && Math.random() < dt * 0.008) {
    r.active = true;
    r.until = now + 18 + Math.random() * 10;
    r.drops = Array.from({ length: 90 }, () => ({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      v: 420 + Math.random() * 180,
    }));
  }
  if (r.active && now > r.until) r.active = false;
  if (r.active) {
    for (const d of r.drops) {
      d.y += d.v * dt;
      d.x += 30 * dt;
      if (d.y > WORLD_H) { d.y = -10; d.x = Math.random() * WORLD_W; }
    }
  }
  for (const c of world.clouds) {
    c.x += c.v * dt;
    if (c.x - 260 * c.s > WORLD_W) c.x = -260 * c.s;
  }
  for (const f of world.fireflies) {
    f.p += dt * f.v;
    f.x += Math.cos(f.p) * 14 * dt;
    f.y += Math.sin(f.p * 1.3) * 10 * dt;
  }
}

function drawPine(ctx, x, y, s, sway, dark) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(sway) * 0.02);
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(-4 * s, -8 * s, 8 * s, 16 * s);
  const greens = ['#2e5d33', '#356b39', '#2a5230'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    const w = (44 - i * 11) * s;
    const h = 34 * s;
    const ty = -14 * s - i * 22 * s;
    ctx.beginPath();
    ctx.moveTo(-w / 2, ty + h / 2);
    ctx.lineTo(0, ty - h / 2);
    ctx.lineTo(w / 2, ty + h / 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawOak(ctx, x, y, s, sway) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(sway) * 0.015);
  ctx.fillStyle = '#6b4a2c';
  ctx.fillRect(-5 * s, -10 * s, 10 * s, 22 * s);
  ctx.fillStyle = '#4d7a35';
  ctx.beginPath();
  ctx.arc(0, -34 * s, 30 * s, 0, Math.PI * 2);
  ctx.arc(-20 * s, -18 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(20 * s, -18 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d8f40';
  ctx.beginPath();
  ctx.arc(-8 * s, -40 * s, 16 * s, 0, Math.PI * 2);
  ctx.arc(10 * s, -30 * s, 12 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRock(ctx, x, y, s) {
  ctx.fillStyle = '#8a8f96';
  ctx.beginPath();
  ctx.moveTo(x - 22 * s, y + 8 * s);
  ctx.lineTo(x - 14 * s, y - 14 * s);
  ctx.lineTo(x + 8 * s, y - 18 * s);
  ctx.lineTo(x + 22 * s, y - 2 * s);
  ctx.lineTo(x + 16 * s, y + 10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a8adb5';
  ctx.beginPath();
  ctx.moveTo(x - 14 * s, y - 14 * s);
  ctx.lineTo(x + 8 * s, y - 18 * s);
  ctx.lineTo(x + 4 * s, y - 4 * s);
  ctx.lineTo(x - 8 * s, y - 2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6f747c';
  ctx.beginPath();
  ctx.arc(x + 2 * s, y + 2 * s, 4 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawBush(ctx, x, y, s, berries, t) {
  ctx.fillStyle = '#3f7a37';
  ctx.beginPath();
  ctx.arc(x, y - 8 * s, 20 * s, 0, Math.PI * 2);
  ctx.arc(x - 14 * s, y - 2 * s, 13 * s, 0, Math.PI * 2);
  ctx.arc(x + 14 * s, y - 2 * s, 13 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4d8f42';
  ctx.beginPath();
  ctx.arc(x - 6 * s, y - 14 * s, 10 * s, 0, Math.PI * 2);
  ctx.arc(x + 8 * s, y - 10 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < berries; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const bx = x + Math.cos(a) * 13 * s;
    const by = y - 8 * s + Math.sin(a) * 8 * s;
    ctx.fillStyle = '#d6455a';
    ctx.beginPath();
    ctx.arc(bx, by, 3.4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(bx - 1, by - 1, 1.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Ground, plants and weather — everything that is not a structure, a creature
// or the player. `view` is the camera rectangle in world coordinates.
export function drawWorld(ctx, world, view, t, dark) {
  const sky = skyColors(dark);
  const g = ctx.createLinearGradient(0, view.y, 0, view.y + view.h);
  g.addColorStop(0, sky.mid);
  g.addColorStop(1, sky.ground);
  ctx.fillStyle = g;
  ctx.fillRect(view.x, view.y, view.w, view.h);

  // Soft mottled patches so the grass is not one flat colour.
  ctx.save();
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 26; i++) {
    const px = ((i * 733) % WORLD_W);
    const py = ((i * 389) % WORLD_H);
    if (px < view.x - 200 || px > view.x + view.w + 200 || py < view.y - 200 || py > view.y + view.h + 200) continue;
    ctx.fillStyle = i % 2 ? '#5d8a45' : '#8aa864';
    ctx.beginPath();
    ctx.ellipse(px, py, 180, 110, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // World edge: a ring of dark pines hems the clearing in.
  ctx.strokeStyle = 'rgba(28,52,30,0.85)';
  ctx.lineWidth = 26;
  ctx.strokeRect(13, 13, WORLD_W - 26, WORLD_H - 26);

  for (const f of world.flowers) {
    if (f.x < view.x - 20 || f.x > view.x + view.w + 20 || f.y < view.y - 20 || f.y > view.y + view.h + 20) continue;
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(46,93,51,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const tf of world.tufts) {
    if (tf.x < view.x - 20 || tf.x > view.x + view.w + 20 || tf.y < view.y - 20 || tf.y > view.y + view.h + 20) continue;
    const c = Math.cos(tf.a);
    const s = Math.sin(tf.a);
    ctx.moveTo(tf.x, tf.y);
    ctx.lineTo(tf.x + c * 7 * tf.s, tf.y - 9 * tf.s);
    ctx.moveTo(tf.x + 4, tf.y);
    ctx.lineTo(tf.x + 4 + s * 6 * tf.s, tf.y - 8 * tf.s);
  }
  ctx.stroke();

  const inView = (o) => o.x > view.x - 90 && o.x < view.x + view.w + 90 && o.y > view.y - 110 && o.y < view.y + view.h + 90;
  for (const r of world.rocks) if (inView(r)) drawRock(ctx, r.x, r.y, r.s);
  for (const b of world.bushes) if (inView(b)) drawBush(ctx, b.x, b.y, b.s, b.berries, t);
  for (const tr of world.trees) {
    if (!inView(tr)) continue;
    if (tr.kind === 'pine') drawPine(ctx, tr.x, tr.y, tr.s, tr.sway + t * 0.4, dark);
    else drawOak(ctx, tr.x, tr.y, tr.s, tr.sway + t * 0.4);
  }

  // Clouds drift above everything; rain streaks when a shower is on.
  ctx.save();
  ctx.globalAlpha = dark > 0.5 ? 0.25 : 0.55;
  ctx.fillStyle = '#ffffff';
  for (const c of world.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 120 * c.s, 26 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 70 * c.s, c.y + 8, 70 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 70 * c.s, c.y + 8, 70 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (world.rain.active) {
    ctx.strokeStyle = 'rgba(180,200,230,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const d of world.rain.drops) {
      if (d.x < view.x - 20 || d.x > view.x + view.w + 20 || d.y < view.y - 20 || d.y > view.y + view.h + 20) continue;
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 4, d.y + 14);
    }
    ctx.stroke();
  }

  // Fireflies only show after dark, drifting over the grass.
  if (dark > 0.45) {
    ctx.save();
    for (const f of world.fireflies) {
      if (f.x < view.x - 20 || f.x > view.x + view.w + 20 || f.y < view.y - 20 || f.y > view.y + view.h + 20) continue;
      const glow = (Math.sin(f.p * 2.4) + 1) / 2;
      ctx.globalAlpha = glow * 0.85;
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Darkness overlay with holes cut for every light source: campfires, torches,
// the player at night (a small ring of sight) and the moon.
//
// The dark is painted on a reusable offscreen canvas and the holes are punched
// in THAT canvas (destination-out there only erases the dark, never the world
// beneath it), then the sheet is drawn over the scene. Lights arrive in world
// coordinates; `view` is the camera rectangle, so the sheet is screen-sized.
// Call this after restoring the world transform, in screen space.
const darkSheet = document.createElement('canvas');
const darkCtx = darkSheet.getContext('2d');

export function drawDarkness(ctx, view, dark, lights) {
  if (dark <= 0.02) return;
  if (darkSheet.width !== view.w || darkSheet.height !== view.h) {
    darkSheet.width = view.w;
    darkSheet.height = view.h;
  }
  const o = darkCtx;
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = 'source-over';
  o.clearRect(0, 0, view.w, view.h);
  o.fillStyle = `rgba(8,10,28,${clamp(dark, 0, 0.72)})`;
  o.fillRect(0, 0, view.w, view.h);
  o.globalCompositeOperation = 'destination-out';
  for (const l of lights) {
    const sx = l.x - view.x;
    const sy = l.y - view.y;
    const flick = 1 + Math.sin(l.flickerSeed + performance.now() / 130) * 0.07;
    const r = l.radius * flick;
    const grad = o.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.85)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    o.fillStyle = grad;
    o.beginPath();
    o.arc(sx, sy, r, 0, Math.PI * 2);
    o.fill();
  }
  ctx.save();
  ctx.drawImage(darkSheet, 0, 0, view.w, view.h);

  // Warm halo drawn back over the dark, so firelight reads as light, not a hole.
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    if (!l.warm) continue;
    const sx = l.x - view.x;
    const sy = l.y - view.y;
    const flick = 1 + Math.sin(l.flickerSeed + performance.now() / 130) * 0.07;
    const r = l.radius * flick;
    const grad = ctx.createRadialGradient(sx, sy, r * 0.1, sx, sy, r);
    grad.addColorStop(0, 'rgba(255,166,66,0.20)');
    grad.addColorStop(0.6, 'rgba(255,140,50,0.07)');
    grad.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
