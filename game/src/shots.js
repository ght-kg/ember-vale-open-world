// Deterministic screenshot scenes staged through real game state (?shot=...&seed=7).

import { SPAWN, QUEST_STEPS } from './config.js';

export function applyShot(state, shot, seed) {
  const { world, quest, player, camera } = state;
  state.mode = 'play';
  state.dialogue = null;
  state.toasts = [];
  state.floatTexts = [];
  state.ripples = [];
  state.particles = [];
  state.rain = 0;
  state.discoveryTimer = 0;
  state.locationTimer = 0;
  state.time = 42;
  camera.lock = true;
  camera.shake = 0;
  player.riding = false;
  player.hp = 5;
  player.stamina = 100;
  player.swingTime = 0;
  player.invuln = 0;
  player.flash = 0;
  player.walkTime = 1.2;
  player.scale = 1;

  // Fresh world entities for a deterministic baseline
  for (const s of world.shards) s.collected = false;
  for (const b of world.braziers) b.lit = false;
  for (const ws of world.waystones) ws.attuned = false;
  world.spireLit = false;
  world.bellRung = false;
  quest.step = 0;
  quest.shards = 0;
  quest.braziersLit = 0;
  quest.waystones = 0;
  quest.score = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.onboardingTimer = 0;
  quest.oilDelivered = false;
  quest.bellRung = false;
  quest.spireLit = false;
  quest.discoveries = new Set();
  quest.elapsed = 180;
  quest.defeated = 3;
  player.level = 2;
  player.xp = 45;
  player.xpNext = 100;

  if (shot === 'cover') {
    state.timeOfDay = 0.725; // golden hour
    // Hero foreground on the east village road, clear of the market stalls.
    player.x = 1500;
    player.y = 1323;
    player.angle = -0.75;
    player.moving = false;
    player.scale = 1.4;
    camera.x = 1050;
    camera.y = 980;
    camera.zoom = 0.74;
    quest.discoveries = new Set(['hearthwick', 'windmill', 'bridge', 'spire']);
    state.locationName = 'Hearthwick';
    state.locationTimer = 0;
    state.mouse = { x: -100, y: -100 };
    state.mode = 'title';
    // A few drifting golden motes on the village road
    for (let i = 0; i < 14; i++) {
      state.particles.push({ x: 980 + i * 38, y: 1300 + Math.sin(i * 2.1) * 90,
        vx: 6, vy: -4, size: 2.4, color: 'rgba(255,224,145,0.65)', life: 2, maxLife: 2 });
    }
  } else if (shot === 'map') {
    state.timeOfDay = 0.48;
    player.x = 1180;
    player.y = 1320;
    player.angle = -0.4;
    player.moving = false;
    camera.x = 1180;
    camera.y = 1320;
    camera.zoom = 0.8;
    quest.step = 1;
    quest.oilDelivered = true;
    quest.discoveries = new Set(['hearthwick', 'windmill', 'bridge', 'spire', 'harbor', 'lake']);
    state.mode = 'map';
  } else if (shot === 'ride') {
    state.timeOfDay = 0.69;
    player.x = 1710;
    player.y = 1400;
    player.angle = 0.32;
    player.moving = true;
    player.riding = true;
    world.cart.x = player.x;
    world.cart.y = player.y;
    world.cart.angle = 0.32;
    world.cart.occupied = true;
    camera.x = 1830;
    camera.y = 1400;
    camera.zoom = 0.82;
    quest.step = 2;
    quest.oilDelivered = true;
    quest.bellRung = true;
    world.bellRung = true;
    quest.shards = 4;
    quest.waystones = 2;
    quest.score = 680;
    world.waystones[0].attuned = true;
    world.waystones[1].attuned = true;
    for (const i of [0, 1, 2, 4]) world.shards[i].collected = true;
    quest.discoveries = new Set(['hearthwick', 'windmill', 'bridge', 'ruins']);
    state.locationName = 'Hearthwick Bridge';
    state.locationTimer = 2.8;
    // Dust trail behind the cart
    for (let i = 0; i < 36; i++) {
      const t = i / 36;
      state.particles.push({
        x: player.x - Math.cos(0.32) * (30 + t * 210) + Math.sin(i * 3.1) * (8 + t * 28),
        y: player.y - Math.sin(0.32) * (30 + t * 210) + 8 + Math.cos(i * 2.7) * (6 + t * 18),
        vx: -20, vy: -8, size: 4 + t * 8,
        color: i % 2 ? 'rgba(228,198,138,0.72)' : 'rgba(188,156,105,0.62)',
        life: 1, maxLife: 1,
      });
    }
  } else if (shot === 'night') {
    state.timeOfDay = 0.965;
    player.x = 1325;
    player.y = 930;
    player.angle = -1.3;
    player.moving = false;
    camera.x = 1350;
    camera.y = 855;
    camera.zoom = 0.78;
    quest.step = 4;
    quest.oilDelivered = true;
    quest.bellRung = true;
    world.bellRung = true;
    quest.shards = 7;
    quest.waystones = 3;
    quest.score = 1940;
    for (const ws of world.waystones) ws.attuned = true;
    for (const i of [1, 2, 3, 4, 8, 10, 11]) world.shards[i].collected = true;
    quest.braziersLit = 3;
    for (const b of world.braziers) b.lit = true;
    quest.discoveries = new Set(['hearthwick', 'windmill', 'bridge', 'spire', 'lake', 'bell', 'frostgate', 'harbor']);
    state.locationName = 'Ember Spire Hill';
    state.locationTimer = 2.8;
    // Floating embers around the lit braziers
    for (let i = 0; i < 46; i++) {
      const b = world.braziers[i % 3];
      state.particles.push({
        x: b.x + Math.sin(i * 4.3) * 22,
        y: b.y - 26 - (i % 9) * 7,
        vx: Math.cos(i) * 5, vy: -12 - (i % 4) * 3,
        size: 2 + (i % 3), color: i % 2 ? 'rgba(255,206,96,0.85)' : 'rgba(255,130,55,0.8)',
        life: 1.5, maxLife: 1.5,
      });
    }
  }

  // Keep quest definitions referenced so a future step change stays in sync
  void QUEST_STEPS;
  void seed;
  void SPAWN;
}
