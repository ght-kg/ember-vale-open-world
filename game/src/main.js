// Ember Vale — main loop, movement, combat, interactions, progression and boot.

import { WORLD, DAY_LENGTH, SPAWN, QUEST_STEPS, LANDMARKS } from './config.js';
import { clamp, smoothstep } from './random.js';
import { generateWorld } from './worldgen.js';
import { createQuestState, dialogueForNpc, findInteraction, checkDiscoveries, regionNameAt, getQuestTarget } from './quests.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 7;
const shotName = params.get('shot');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

const world = generateWorld(seed);
const renderer = createRenderer(world);
world.mapBase = renderer.mapBase;
world.terrain = renderer.terrain;
const hud = createHud();
const input = createInput(canvas);
const audio = createAudio();
input.onFirstGesture(() => audio.unlock());

const state = {
  world,
  quest: createQuestState(),
  mode: 'title',
  player: {
    x: SPAWN.x, y: SPAWN.y, angle: -0.25, moving: false, speed: 0, walkTime: 0, scale: 1,
    riding: false, cartAlpha: 0, swingTime: 0, swingAngle: 0,
    hp: 5, maxHp: 5, stamina: 100, maxStamina: 100,
    level: 1, xp: 0, xpNext: 100, invuln: 0, flash: 0, hurtCooldown: 0,
  },
  camera: { x: SPAWN.x, y: SPAWN.y, zoom: 0.78, shake: 0, lock: false },
  time: 16,
  timeOfDay: 0.71,
  particles: [],
  ripples: [],
  floatTexts: [],
  toasts: [],
  dialogue: null,
  interaction: null,
  locationName: 'Hearthwick',
  locationTimer: 3.2,
  discoveryName: '',
  discoveryTimer: 0,
  onboardingTimer: 0,
  combo: 0,
  comboTimer: 0,
  rain: 0,
  mouse: { x: 0, y: 0 },
  deathTimer: 0,
};

function toast(text, life = 4.2) {
  state.toasts.push({ text, life, maxLife: life });
  if (state.toasts.length > 4) state.toasts.shift();
}

function floatText(x, y, text, color = '#ffe699') {
  state.floatTexts.push({ x, y, text, color, life: 1.3, maxLife: 1.3 });
}

function burst(x, y, count, colors, speed = 110, size = 3.5) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.35 + Math.random() * 0.85);
    const life = 0.35 + Math.random() * 0.5;
    state.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 25,
      size: size * (0.6 + Math.random() * 0.8),
      color: colors[Math.floor(Math.random() * colors.length)],
      life, maxLife: life,
    });
  }
}

function ripple(x, y, maxR = 90) {
  state.ripples.push({ x, y, maxR, life: 1.4, maxLife: 1.4 });
}

function advanceQuest(nextStep, message) {
  state.quest.step = nextStep;
  state.quest.score += 150;
  audio.quest();
  toast(message, 5.0);
  floatText(state.player.x, state.player.y - 50, 'QUEST UPDATED  +150', '#ffd97d');
}

function addXp(amount) {
  const p = state.player;
  p.xp += amount;
  if (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.level++;
    p.xpNext = Math.floor(p.xpNext * 1.45);
    p.hp = p.maxHp;
    audio.quest();
    floatText(p.x, p.y - 60, `LEVEL ${p.level}!`, '#ffe28a');
    toast(`Level ${p.level}! Your resolve burns brighter.`, 4);
  }
}

// ---- Collision and movement ----------------------------------------------

function blocked(x, y) {
  if (x < 24 || x > WORLD.width - 24 || y < 24 || y > WORLD.height - 24) return true;
  if (world.waterAt(x, y) && !world.bridgeAt(x, y)) return true;
  for (const h of world.houses) {
    if (x > h.x - h.w / 2 - 7 && x < h.x + h.w / 2 + 15 && y > h.y - h.h - 7 && y < h.y + 7) return true;
  }
  for (const p of world.props) {
    if (!p.solid) continue;
    const r = p.r * 0.55;
    if (Math.abs(x - p.x) > r + 6 || Math.abs(y - p.y) > r + 6) continue;
    if (Math.hypot(x - p.x, y - p.y) < r + 5) return true;
  }
  const spireD = Math.hypot(x - 1350, y - 760);
  if (spireD < 42 && y < 748) return true;
  return false;
}

function updatePlayer(dt) {
  const p = state.player;
  let ix = 0, iy = 0;
  if (input.isDown('left')) ix -= 1;
  if (input.isDown('right')) ix += 1;
  if (input.isDown('up')) iy -= 1;
  if (input.isDown('down')) iy += 1;
  const len = Math.hypot(ix, iy);
  if (len > 0) { ix /= len; iy /= len; }

  const onRoad = world.roadDistance(p.x, p.y) < 30 || !!world.bridgeAt(p.x, p.y);
  if (p.riding) {
    p.speed = 250 * (onRoad ? 1.32 : 1);
    p.stamina = Math.min(p.maxStamina, p.stamina + 20 * dt);
    if (len > 0) {
      const target = Math.atan2(iy, ix);
      p.angle = target;
      world.cart.angle = target;
    }
  } else {
    const sprinting = input.isDown('sprint') && p.stamina > 2 && len > 0;
    p.speed = sprinting ? 265 : 158;
    if (sprinting) p.stamina = Math.max(0, p.stamina - 30 * dt);
    else p.stamina = Math.min(p.maxStamina, p.stamina + 21 * dt);
    // Aim toward the mouse cursor in world space
    const mx = (input.mouse.x - canvas.width / 2) / state.camera.zoom + state.camera.x;
    const my = (input.mouse.y - canvas.height / 2) / state.camera.zoom + state.camera.y;
    p.angle = Math.atan2(my - p.y, mx - p.x);
  }

  const dx = ix * p.speed * dt;
  const dy = iy * p.speed * dt;
  let moved = false;
  if (len > 0) {
    if (!blocked(p.x + dx, p.y)) { p.x += dx; moved = true; }
    if (!blocked(p.x, p.y + dy)) { p.y += dy; moved = true; }
  }
  p.moving = moved;
  if (moved) {
    p.walkTime += dt * (p.speed / 150);
    if (!p.riding && Math.random() < dt * 3) {
      state.particles.push({ x: p.x + (Math.random() - 0.5) * 8, y: p.y + 4,
        vx: (Math.random() - 0.5) * 12, vy: -6, size: 2.2, color: 'rgba(225,205,155,0.6)', life: 0.4, maxLife: 0.4 });
    }
    if (p.riding && Math.random() < dt * 28) {
      const a = p.angle + Math.PI + (Math.random() - 0.5) * 0.7;
      state.particles.push({ x: p.x - Math.cos(p.angle) * 32, y: p.y - Math.sin(p.angle) * 32 + 8,
        vx: Math.cos(a) * (20 + Math.random() * 35), vy: Math.sin(a) * (14 + Math.random() * 20) - 8,
        size: 4 + Math.random() * 5, color: Math.random() < 0.5 ? 'rgba(222,192,132,0.75)' : 'rgba(188,158,108,0.6)',
        life: 0.65, maxLife: 0.65 });
    }
  }

  if (p.riding) {
    world.cart.x = p.x;
    world.cart.y = p.y;
    world.cart.occupied = true;
  } else {
    world.cart.occupied = false;
  }

  p.swingTime = Math.max(0, p.swingTime - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.flash = Math.max(0, p.flash - dt);
  p.hurtCooldown = Math.max(0, p.hurtCooldown - dt);
  p.cartAlpha = Math.max(0, p.cartAlpha - dt * 2);

  // Camera follow
  if (!state.camera.lock) {
    state.camera.x += (p.x - state.camera.x) * Math.min(1, dt * 6.5);
    state.camera.y += (p.y - state.camera.y) * Math.min(1, dt * 6.5);
    const halfW = canvas.width / (2 * state.camera.zoom);
    const halfH = canvas.height / (2 * state.camera.zoom);
    state.camera.x = clamp(state.camera.x, Math.min(halfW, WORLD.width / 2), Math.max(WORLD.width - halfW, WORLD.width / 2));
    state.camera.y = clamp(state.camera.y, Math.min(halfH, WORLD.height / 2), Math.max(WORLD.height - halfH, WORLD.height / 2));
  }
  state.camera.shake = Math.max(0, state.camera.shake - dt * 30);
}

// ---- Sword combat and enemies --------------------------------------------

function swingSword() {
  const p = state.player;
  if (p.swingTime > 0 || state.mode !== 'play' || state.dialogue) return;
  p.swingTime = 0.36;
  p.swingAngle = p.angle;
  audio.sword();
  let hit = false;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 82) continue;
    const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - p.angle), Math.cos(Math.atan2(dy, dx) - p.angle)));
    if (diff > 1.35 && dist > 30) continue;
    e.hp--;
    e.hitFlash = 0.14;
    e.x += Math.cos(p.angle) * 18;
    e.y += Math.sin(p.angle) * 18;
    hit = true;
    burst(e.x, e.y - 10, 10, ['#ffbe5c', '#ff7a33', '#fff0b0'], 120, 3.5);
    if (e.hp <= 0) {
      e.alive = false;
      e.respawn = 28;
      state.quest.defeated++;
      state.combo = state.comboTimer > 0 ? state.combo + 1 : 1;
      state.comboTimer = 5;
      const bonus = state.combo > 1 ? (state.combo - 1) * 15 : 0;
      state.quest.score += 50 + bonus;
      burst(e.x, e.y - 10, 22, ['#ff9b3d', '#ffd66b', '#ff5e2b'], 160, 4.5);
      addXp(26);
      floatText(e.x, e.y - 34, state.combo > 1
        ? `${state.combo}x COMBO  +${50 + bonus}` : '+50', '#ffd97d');
      if (state.combo > 1) floatText(e.x, e.y - 58, '+26 XP', '#ffad66');
      if (Math.random() < 0.22 && p.hp < p.maxHp) {
        p.hp++;
        floatText(e.x, e.y - 54, '+1 HEART', '#ff8f8f');
      }
    }
  }
  if (hit) {
    audio.hit();
    state.camera.shake = 5;
  }
}

function updateEnemies(dt) {
  const p = state.player;
  for (const e of world.enemies) {
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (!e.alive) {
      e.respawn -= dt;
      if (e.respawn <= 0 && Math.hypot(p.x - e.hx, p.y - e.hy) > 340) {
        e.alive = true;
        e.hp = e.maxHp;
        e.x = e.hx;
        e.y = e.hy;
      }
      continue;
    }
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    let vx, vy;
    if (d < 330 && d > 2) {
      vx = (p.x - e.x) / d * 48;
      vy = (p.y - e.y) / d * 48;
    } else {
      const wander = Math.sin(state.time * 0.45 + e.phase) * 2.2;
      const tx = e.hx + Math.cos(wander) * 65;
      const ty = e.hy + Math.sin(wander * 1.3) * 65;
      const td = Math.hypot(tx - e.x, ty - e.y) || 1;
      vx = (tx - e.x) / td * 20;
      vy = (ty - e.y) / td * 20;
    }
    const nx = e.x + vx * dt;
    const ny = e.y + vy * dt;
    if (!blocked(nx, e.y)) e.x = nx;
    if (!blocked(e.x, ny)) e.y = ny;
    e.angle = Math.atan2(vy, vx);

    if (d < 28 && p.hurtCooldown <= 0 && state.mode === 'play') {
      p.hp = Math.max(0, p.hp - 1);
      p.hurtCooldown = 1.3;
      p.invuln = 1.2;
      p.flash = 0.2;
      state.camera.shake = 11;
      audio.hurt();
      burst(p.x, p.y - 14, 12, ['#ff7b5c', '#ffd0a0'], 90, 3);
      if (p.hp <= 0) {
        state.mode = 'dead';
        state.deathTimer = 2.4;
        p.riding = false;
      }
    }
  }
}

function updateAmbient(dt) {
  for (const c of world.clouds) {
    c.x += c.speed * dt;
    if (c.x > WORLD.width + 400) c.x = -400;
  }
  for (const d of world.deer) {
    d.t -= dt;
    if (d.t <= 0) {
      d.t = 2 + Math.random() * 4;
      d.angle += (Math.random() - 0.5) * 2.2;
    }
    const nx = d.x + Math.cos(d.angle) * d.speed * dt;
    const ny = d.y + Math.sin(d.angle) * d.speed * dt;
    if (Math.hypot(nx - d.hx, ny - d.hy) > 180) d.angle += Math.PI * 0.7;
    if (world.waterAt(nx, ny) || blocked(nx, ny)) d.angle += 1.4;
    else { d.x = nx; d.y = ny; }
  }
}

function updateEffects(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 90 * dt;
    p.vx *= 0.97;
  }
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    state.ripples[i].life -= dt;
    if (state.ripples[i].life <= 0) state.ripples.splice(i, 1);
  }
  for (let i = state.floatTexts.length - 1; i >= 0; i--) {
    const f = state.floatTexts[i];
    f.life -= dt;
    f.y -= 28 * dt;
    if (f.life <= 0) state.floatTexts.splice(i, 1);
  }
  for (let i = state.toasts.length - 1; i >= 0; i--) {
    state.toasts[i].life -= dt;
    if (state.toasts[i].life <= 0) state.toasts.splice(i, 1);
  }
  state.locationTimer = Math.max(0, state.locationTimer - dt);
  state.discoveryTimer = Math.max(0, state.discoveryTimer - dt);
  state.onboardingTimer = Math.max(0, state.onboardingTimer - dt);
  state.comboTimer = Math.max(0, state.comboTimer - dt);
  if (state.comboTimer <= 0) state.combo = 0;
}

// ---- Interactions --------------------------------------------------------

function handleInteract() {
  const p = state.player;
  const inter = state.interaction;
  if (!inter) return;
  switch (inter.kind) {
    case 'npc': {
      const npc = inter.ref;
      state.dialogue = { ...dialogueForNpc(npc, state.quest, Math.floor(state.time / 22)), index: 0, npc };
      break;
    }
    case 'sign': {
      state.dialogue = { name: 'TRAIL SIGN', color: '#9b7244', lines: [inter.ref.text], index: 0, action: null };
      break;
    }
    case 'cart': {
      p.riding = true;
      p.cartAlpha = 1;
      world.cart.x = p.x;
      world.cart.y = p.y;
      toast('Riding the horse cart — roads grant a speed bonus!', 3.5);
      break;
    }
    case 'dismount': {
      p.riding = false;
      world.cart.x = p.x - Math.cos(p.angle) * 18;
      world.cart.y = p.y - Math.sin(p.angle) * 18;
      p.cartAlpha = 0;
      break;
    }
    case 'bell': {
      state.quest.score += 75;
      world.bellRung = true;
      audio.bell();
      ripple(2380, 960, 220);
      ripple(2380, 960, 140);
      burst(2380, 925, 28, ['#ffd97d', '#fff1b8'], 100, 3.5);
      if (state.quest.step === 1) {
        advanceQuest(2, 'The Sunken Bell tolls! Gather 5 ember shards across the vale.');
      } else toast('The old bell rings softly beneath the water.', 3);
      break;
    }
    case 'brazier': {
      const b = inter.ref;
      if (b.lit) return;
      b.lit = true;
      state.quest.braziersLit++;
      audio.fire();
      burst(b.x, b.y - 28, 26, ['#ffb547', '#ff6c2b', '#ffe999'], 120, 4);
      addXp(35);
      state.quest.score += 75;
      floatText(b.x, b.y - 52, 'BRAZIER LIT  +75', '#ffd97d');
      if (state.quest.step === 3 && state.quest.braziersLit >= 3) {
        advanceQuest(4, 'All three braziers burn! Climb and light the Ember Spire.');
      } else toast(`${b.name} kindled (${state.quest.braziersLit} / 3)`, 3);
      break;
    }
    case 'spire': {
      if (state.quest.step !== 4) {
        toast('The Ember Spire waits for the three braziers to be lit.', 3.5);
        return;
      }
      world.spireLit = true;
      state.quest.spireLit = true;
      audio.quest();
      audio.bell();
      burst(1350, 600, 70, ['#ffd766', '#ff893a', '#fff4c0'], 220, 5);
      ripple(1350, 760, 280);
      advanceQuest(5, 'THE EMBER SPIRE IS LIT! The vale wakes in fire.');
      state.mode = 'win';
      break;
    }
  }
}

function advanceDialogue() {
  const d = state.dialogue;
  if (!d) return;
  const line = d.lines[Math.min(d.index, d.lines.length - 1)] || '';
  if (line.startsWith('[E]') && d.action === 'deliverOil' && state.quest.step === 0) {
    state.quest.oilDelivered = true;
    state.dialogue = null;
    audio.quest();
    addXp(40);
    advanceQuest(1, 'Lantern oil delivered! Ring the Sunken Bell in Mirrorlake.');
    return;
  }
  if (d.index < d.lines.length - 1) d.index++;
  else state.dialogue = null;
}

function updatePickups() {
  const p = state.player;
  for (const s of world.shards) {
    if (s.collected) continue;
    if (Math.hypot(p.x - s.x, p.y - s.y) < 36) {
      s.collected = true;
      state.quest.shards++;
      state.quest.score += 60;
      audio.pickup();
      burst(s.x, s.y - 20, 20, ['#ffe58a', '#ff9c3d', '#ffffff'], 110, 3.5);
      floatText(s.x, s.y - 42, 'EMBER SHARD  +60', '#ffe28a');
      addXp(30);
      if (state.quest.step === 2 && state.quest.shards >= 5) {
        advanceQuest(3, 'Five shards gathered! Kindle the three Spire braziers.');
      }
    }
  }
  for (const ws of world.waystones) {
    if (ws.attuned) continue;
    if (Math.hypot(p.x - ws.x, p.y - ws.y) < 46) {
      ws.attuned = true;
      state.quest.waystones++;
      state.quest.score += 100;
      audio.pickup();
      burst(ws.x, ws.y - 30, 24, ['#9be8ff', '#ffe08a', '#ffffff'], 120, 3.5);
      ripple(ws.x, ws.y, 95);
      floatText(ws.x, ws.y - 62, 'WAYSTONE ATTUNED  +100', '#9be8ff');
      addXp(35);
      toast(`Waystone ${state.quest.waystones} / ${world.waystones.length} attuned — ${ws.name}`, 4);
    }
  }
}

function respawnPlayer() {
  const p = state.player;
  p.x = SPAWN.x;
  p.y = SPAWN.y;
  p.hp = p.maxHp;
  p.stamina = p.maxStamina;
  p.invuln = 2;
  p.riding = false;
  state.camera.x = SPAWN.x;
  state.camera.y = SPAWN.y;
  state.mode = 'play';
  toast('You awaken safely in Hearthwick. The ember still calls.', 4.5);
}

// ---- Input handling and frame ---------------------------------------------

function handleUiInput() {
  const wheel = input.consumeWheel();
  if (wheel !== 0) state.camera.zoom = clamp(state.camera.zoom * (wheel > 0 ? 0.9 : 1.1), 0.55, 1.5);

  if (state.mode === 'title') {
    if (input.wasPressed('confirm') || input.consumeClick()) {
      state.mode = 'play';
      state.onboardingTimer = 15;
      state.locationTimer = 0;
      audio.pickup();
      toast('Quest: Deliver lantern oil to Keeper Bram at the Harbor.', 5);
    }
    return;
  }
  if (state.mode === 'dead') {
    state.deathTimer -= 1 / 60;
    if (state.deathTimer <= 0 || input.wasPressed('confirm')) respawnPlayer();
    return;
  }
  if (state.mode === 'win') {
    if (input.consumeClick() || input.wasPressed('confirm')) state.mode = 'play';
    return;
  }
  if (input.wasPressed('map')) {
    state.mode = state.mode === 'map' ? 'play' : 'map';
    return;
  }
  if (input.isHelpPressed()) {
    state.mode = state.mode === 'help' ? 'play' : 'help';
    return;
  }
  if (input.wasPressed('pause')) {
    if (state.mode === 'play' || state.mode === 'help') state.mode = 'pause';
    else if (state.mode === 'pause' || state.mode === 'map') state.mode = 'play';
    return;
  }
  if (input.wasPressed('sound')) {
    const on = audio.toggleAmbient();
    toast(on ? 'Ambient sound on' : 'Ambient sound off', 2.2);
    return;
  }
  if (state.mode !== 'play') return;

  if (state.dialogue) {
    if (input.wasPressed('interact') || input.wasPressed('sword')) advanceDialogue();
    return;
  }
  if (input.wasPressed('interact')) handleInteract();
  if (input.wasPressed('sword') || input.consumeClick()) swingSword();
}

function paint() {
  state.mouse = input.mouse;
  renderer.render(ctx, canvas, state);
  hud.draw(ctx, canvas.width, canvas.height, state);
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  state.timeOfDay = (0.71 + state.time / DAY_LENGTH) % 1;
  handleUiInput();
  if (state.mode === 'play') {
    updatePlayer(dt);
    updateEnemies(dt);
    updatePickups();
    updateAmbient(dt);
    state.quest.elapsed += dt;
    state.interaction = findInteraction(world, state.quest, state.player.x, state.player.y, state.player.riding);
    checkDiscoveries(world, state.quest, state.player.x, state.player.y, (lm) => {
      state.discoveryName = lm.name;
      state.discoveryTimer = 3.4;
      state.quest.score += 80;
      audio.pickup();
      floatText(state.player.x, state.player.y - 66, 'NEW LANDMARK  +80', '#b9e9ff');
    });
    const region = regionNameAt(state.player.x, state.player.y);
    if (region !== state.locationName) {
      state.locationName = region;
      state.locationTimer = 3.0;
    }
    // Occasional rain
    const phase = state.time % 110;
    state.rain = phase > 88 ? smoothstep(88, 93, phase) * (1 - smoothstep(104, 110, phase)) : 0;
  } else {
    updateAmbient(dt);
  }
  updateEffects(dt);
  paint();
  input.endFrame();
  requestAnimationFrame(loop);
}

// Deterministic screenshot scenes bypass the live loop and paint immediately.
if (shotName) {
  applyShot(state, shotName, seed);
  paint();
  window.__shotReady = true;
} else {
  state.locationTimer = 0;
  requestAnimationFrame(loop);
}

// Small debug handle for automated inspection
window.__emberVale = { state, world, paint };
