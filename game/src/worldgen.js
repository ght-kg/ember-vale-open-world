// Deterministic world generation: biomes, water, roads, villages, landmarks,
// props, ambient life and gameplay pickups for one continuous 3400 x 2500 world.

import {
  WORLD, PALETTE, ROADS, RIVER, RIVER_WIDTH, LAKE, BRIDGES,
  LANDMARKS, SHARD_SPOTS, BRAZIER_SPOTS, WAYSTONE_SPOTS, NPCS, CART_START,
} from './config.js';
import { mulberry32, fbm, noise2, smoothstep, clamp, distToPolyline, mixHex } from './random.js';

export function generateWorld(seed = 7) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    landmarks: LANDMARKS,
    roads: ROADS,
    river: RIVER,
    bridges: BRIDGES,
    npcs: NPCS.map((n) => ({ ...n, dialogIndex: 0 })),
    houses: [],
    structures: [],
    props: [],
    details: [],
    fences: [],
    lamps: [],
    stalls: [],
    signs: [],
    boats: [],
    shards: SHARD_SPOTS.map(([x, y], i) => ({ id: i, x, y, collected: false, phase: i * 0.9 })),
    braziers: BRAZIER_SPOTS.map((b, i) => ({ ...b, id: i, lit: false })),
    waystones: WAYSTONE_SPOTS.map((w, i) => ({ ...w, id: i, attuned: false, phase: i * 1.7 })),
    enemies: [],
    deer: [],
    birds: [],
    clouds: [],
    spireLit: false,
    bellRung: false,
    cart: { x: CART_START.x, y: CART_START.y, angle: 0.15, occupied: false },
  };

  // ---- Coast, water and biome sampling ------------------------------------

  function coastY(x) {
    return 2220 + 42 * Math.sin(x * 0.0042) + 24 * Math.sin(x * 0.011 + 1.3)
      + (fbm(x * 0.0018, 9.1, seed, 2) - 0.5) * 70;
  }

  function lakeShape(x, y) {
    const dx = (x - LAKE.x) / LAKE.rx;
    const dy = (y - LAKE.y) / LAKE.ry;
    const a = Math.atan2(dy, dx);
    const wobble = 1 + 0.075 * Math.sin(a * 3 + 0.4) + 0.045 * Math.sin(a * 5 - 1.1);
    return Math.hypot(dx, dy) / wobble;
  }

  function isBellIsland(x, y) {
    return Math.hypot((x - 2380) / 86, (y - 960) / 66) < 1;
  }

  function riverDistance(x, y) {
    let best = Infinity;
    for (let i = 0; i < RIVER.length - 1; i++) {
      const [ax, ay] = RIVER[i];
      const [bx, by] = RIVER[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1);
      const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
      const width = RIVER_WIDTH * (0.86 + 0.22 * Math.sin((i + t) * 1.3));
      if (d - width < best) best = d - width;
    }
    return best;
  }

  function bridgeAt(x, y) {
    for (const b of BRIDGES) {
      const c = Math.cos(-b.angle);
      const s = Math.sin(-b.angle);
      const dx = x - b.x;
      const dy = y - b.y;
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.length * 0.5 && Math.abs(ly) <= b.width * 0.5) return b;
    }
    return null;
  }

  function waterAt(x, y) {
    if (y > coastY(x)) return 'sea';
    if (!isBellIsland(x, y) && lakeShape(x, y) < 1) return 'lake';
    if (riverDistance(x, y) < 0) return 'river';
    return null;
  }

  function roadDistance(x, y) {
    let best = Infinity;
    for (const road of ROADS) {
      const d = distToPolyline(x, y, road);
      if (d < best) best = d;
    }
    return best;
  }

  function biomeAt(x, y) {
    const n1 = fbm(x * 0.0021, y * 0.0021, seed, 3);
    const n2 = fbm(x * 0.0009 + 17, y * 0.0009 - 6, seed + 11, 2);
    const coast = coastY(x);

    const snow = smoothstep(650, 410, y + (n1 - 0.5) * 210) * (1 - smoothstep(780, 980, y));
    const desertEast = smoothstep(2120, 2480, x + (n2 - 0.5) * 260);
    const desertSouth = smoothstep(820, 1120, y + (n1 - 0.5) * 180);
    const desert = desertEast * desertSouth * (1 - smoothstep(coast - 130, coast - 30, y));
    const westForest = smoothstep(1180, 700, x + (n2 - 0.5) * 360) * (1 - snow * 0.85);
    const northEastForest = smoothstep(2450, 2820, x) * (1 - smoothstep(520, 850, y)) * (1 - snow);
    const forest = clamp(Math.max(westForest, northEastForest), 0, 1);
    const beach = smoothstep(coast - 155, coast - 30, y) * (1 - snow);
    const meadow = clamp(1 - Math.max(snow, desert, forest, beach), 0, 1);

    const weights = { meadow, forest, desert, snow, beach };
    let name = 'meadow';
    let best = -1;
    for (const k of Object.keys(weights)) {
      if (weights[k] > best) { best = weights[k]; name = k; }
    }
    return { name, weights, coast, n1, n2 };
  }

  function groundColor(x, y, forMap = false, includeWater = true) {
    const b = biomeAt(x, y);
    const w = b.weights;
    const sum = w.meadow + w.forest + w.desert + w.snow + w.beach || 1;
    let col = mixHex(PALETTE.meadow, PALETTE.forest, w.forest / sum);
    col = mixHex(col, PALETTE.desert, w.desert / sum);
    col = mixHex(col, PALETTE.snow, w.snow / sum);
    col = mixHex(col, PALETTE.beach, w.beach / sum);
    const water = includeWater ? waterAt(x, y) : null;
    if (water) col = water === 'sea' ? PALETTE.waterDeep : PALETTE.water;
    else if (roadDistance(x, y) < 19 && !forMap) col = mixHex(col, PALETTE.road, 0.85);
    if (!forMap) {
      const v = (b.n1 - 0.5) * 0.22;
      col = v >= 0 ? mixHex(col, '#ffffff', v) : mixHex(col, '#1c2b1c', -v);
    }
    return col;
  }

  Object.assign(world, {
    coastY, lakeShape, isBellIsland, riverDistance, bridgeAt, waterAt, roadDistance, biomeAt, groundColor,
  });

  // ---- Helper placement ---------------------------------------------------

  function clearZone(x, y, r) {
    const nearVillage = Math.hypot(x - 980, y - 1380) < 270;
    const nearHarbor = Math.hypot(x - 2050, y - 2160) < 240;
    const nearSpire = Math.hypot(x - 1350, y - 760) < 235;
    const nearRuins = Math.hypot(x - 2880, y - 1720) < 200;
    const nearGate = Math.hypot(x - 1750, y - 320) < 140;
    const nearWindmill = Math.hypot(x - 1370, y - 1220) < 110;
    const nearBell = Math.hypot(x - 2380, y - 960) < 110;
    const nearWaystone = WAYSTONE_SPOTS.some((w) => Math.hypot(x - w.x, y - w.y) < 68);
    return nearVillage || nearHarbor || nearSpire || nearRuins || nearGate || nearWindmill || nearBell || nearWaystone
      || roadDistance(x, y) < 44 + r || waterAt(x, y) !== null || coastY(x) - y < 45;
  }

  function addProp(type, x, y, r, solid = true, extra = {}) {
    world.props.push({ type, x, y, r, solid, ...extra });
  }

  function addHouse(x, y, w, h, roof, name = '') {
    world.houses.push({ x, y, w, h, roof, name, lit: false });
  }

  function addLamp(x, y) {
    world.lamps.push({ x, y });
  }

  function addFence(x1, y1, x2, y2) {
    world.fences.push({ x1, y1, x2, y2 });
  }

  function addStall(x, y, awning) {
    world.stalls.push({ x, y, awning });
  }

  // ---- Village of Hearthwick ----------------------------------------------

  addHouse(850, 1275, 96, 72, PALETTE.roofRed, 'Bakery');
  addHouse(975, 1245, 108, 76, PALETTE.roofBlue, 'Elder House');
  addHouse(1115, 1285, 94, 70, PALETTE.roofGold, 'Smithy');
  addHouse(825, 1435, 102, 74, PALETTE.roofBlue, 'Cottage');
  addHouse(955, 1475, 112, 82, PALETTE.roofRed, 'Tavern');
  addHouse(1100, 1455, 96, 72, PALETTE.roofGold, 'Storehouse');
  addHouse(735, 1360, 86, 64, PALETTE.roofGold, 'Cottage');

  world.structures.push({ type: 'well', x: 990, y: 1365 });
  addStall(885, 1375, '#d35c4a');
  addStall(1085, 1365, '#4b8fb0');
  addLamp(895, 1320); addLamp(1090, 1315); addLamp(890, 1430); addLamp(1120, 1430);
  addLamp(1010, 1385);
  addFence(770, 1230, 830, 1230); addFence(1190, 1240, 1240, 1240);
  addFence(760, 1510, 830, 1510); addFence(1140, 1515, 1210, 1515);
  addFence(720, 1300, 720, 1400); addFence(1230, 1300, 1230, 1400);
  world.signs.push({ x: 925, y: 1330, text: 'HEARTHWICK  —  Spire ▲   Harbor ▼   Ruins →' });
  world.signs.push({ x: 1280, y: 1310, text: 'OLD WINDMILL →   Ember Spire ▲' });

  // ---- Harbor of Cinders ---------------------------------------------------

  addHouse(1915, 2100, 92, 68, PALETTE.roofBlue, 'Net House');
  addHouse(2170, 2105, 98, 70, PALETTE.roofRed, 'Harbor Hall');
  addHouse(1885, 2175, 84, 62, PALETTE.roofGold, 'Chandlery');
  addStall(2115, 2155, '#e0a748');
  addLamp(1995, 2140); addLamp(2115, 2185); addLamp(1900, 2130); addLamp(2185, 2140);
  addFence(1850, 2065, 1940, 2065); addFence(2150, 2065, 2240, 2065);
  world.structures.push({ type: 'dock', x: 2050, y: 2190 });
  world.boats.push({ x: 1975, y: 2305, phase: 0.3, color: '#a65c3e' });
  world.boats.push({ x: 2145, y: 2290, phase: 2.1, color: '#4d7fa0' });
  world.boats.push({ x: 2250, y: 2330, phase: 4.2, color: '#c58b4a' });
  world.signs.push({ x: 1985, y: 2120, text: 'HARBOR OF CINDERS  —  Keeper Bram' });

  // ---- Landmarks and structures -------------------------------------------

  world.structures.push({ type: 'windmill', x: 1370, y: 1220, angle: 0 });
  world.structures.push({ type: 'spire', x: 1350, y: 760 });
  world.structures.push({ type: 'bell', x: 2380, y: 960 });
  world.structures.push({ type: 'frostgate', x: 1750, y: 320 });
  world.structures.push({ type: 'ruins', x: 2880, y: 1720 });
  for (const b of BRIDGES) world.structures.push({ type: 'bridge', ...b });
  world.signs.push({ x: 1670, y: 1350, text: 'EMBER BRIDGE  —  Sunscorch Ruins →' });
  world.signs.push({ x: 1280, y: 900, text: 'EMBER SPIRE  —  Kindle the braziers ▲' });
  world.signs.push({ x: 1700, y: 470, text: 'FROST GATE  —  White Peaks ▲' });

  // ---- Scattered natural props --------------------------------------------

  const cell = 62;
  for (let gy = 90; gy < WORLD.height - 60; gy += cell) {
    for (let gx = 60; gx < WORLD.width - 60; gx += cell) {
      const x = gx + (rng() - 0.5) * cell * 0.85;
      const y = gy + (rng() - 0.5) * cell * 0.85;
      if (clearZone(x, y, 18)) continue;
      const b = biomeAt(x, y);
      const n = noise2(x * 0.006, y * 0.006, seed + 5);
      const roll = rng();

      if (b.weights.snow > 0.45) {
        if (roll < 0.42) addProp('pine', x, y, 22, true, { snowy: true, scale: 0.85 + rng() * 0.45, tint: rng() });
        else if (roll < 0.55) addProp('rock', x, y, 17, true, { snowy: true, scale: 0.7 + rng() * 0.7 });
        else if (roll < 0.72) addProp('tuft', x, y, 6, false, { snowy: true, scale: 0.8 + rng() * 0.5 });
      } else if (b.weights.desert > 0.48) {
        if (roll < 0.18) addProp('cactus', x, y, 16, true, { scale: 0.8 + rng() * 0.6 });
        else if (roll < 0.32) addProp('rock', x, y, 19, true, { desert: true, scale: 0.8 + rng() * 0.8 });
        else if (roll < 0.50) addProp('shrub', x, y, 8, false, { desert: true, scale: 0.8 + rng() * 0.5 });
        else if (roll < 0.62) addProp('dune', x, y, 28, false, { scale: 0.7 + rng() * 0.9 });
      } else if (b.weights.forest > 0.45) {
        if (roll < 0.54) addProp('pine', x, y, 24, true, { scale: 0.9 + rng() * 0.55, tint: rng() });
        else if (roll < 0.64) addProp('oak', x, y, 24, true, { scale: 0.85 + rng() * 0.4, tint: rng() });
        else if (roll < 0.70) addProp('birch', x, y, 21, true, { scale: 0.85 + rng() * 0.4, tint: rng() });
        else if (roll < 0.78) addProp('rock', x, y, 17, true, { scale: 0.7 + rng() * 0.6 });
        else if (roll < 0.84) addProp('mushroom', x, y, 6, false, { color: rng(), scale: 0.7 + rng() * 0.6 });
        else if (roll < 0.90) addProp('bush', x, y, 9, false, { scale: 0.75 + rng() * 0.5 });
        else if (roll < 0.96) addProp('tuft', x, y, 7, false, { scale: 0.8 + rng() * 0.5 });
      } else if (b.weights.beach > 0.5) {
        if (roll < 0.14) addProp('rock', x, y, 14, true, { scale: 0.6 + rng() * 0.5 });
        else if (roll < 0.30) addProp('driftwood', x, y, 14, false, { scale: 0.8 + rng() * 0.5 });
      } else {
        if (roll < 0.14 + n * 0.08) addProp('oak', x, y, 25, true, { scale: 0.85 + rng() * 0.45, tint: rng() });
        else if (roll < 0.21) addProp('pine', x, y, 22, true, { scale: 0.85 + rng() * 0.4, tint: rng() });
        else if (roll < 0.25) addProp('birch', x, y, 20, true, { scale: 0.85 + rng() * 0.35, tint: rng() });
        else if (roll < 0.32) addProp('rock', x, y, 17, true, { scale: 0.7 + rng() * 0.6 });
        else if (roll < 0.40) addProp('bush', x, y, 9, false, { scale: 0.75 + rng() * 0.5 });
        else if (roll < 0.55) addProp('flower', x, y, 7, false, { color: rng(), scale: 0.8 + rng() * 0.6 });
        else if (roll < 0.80) addProp('tuft', x, y, 7, false, { scale: 0.8 + rng() * 0.6 });
      }
    }
  }

  // Extra flowers, grass tufts and shrubs near the starting village road for colour.
  for (let i = 0; i < 240; i++) {
    const x = 700 + rng() * 1100;
    const y = 1050 + rng() * 750;
    if (clearZone(x, y, 6)) continue;
    const r = rng();
    const type = r < 0.42 ? 'flower' : r < 0.86 ? 'tuft' : 'bush';
    world.details.push({ type, x, y, color: rng(), scale: 0.7 + rng() * 0.5 });
  }

  // ---- Ambient life --------------------------------------------------------

  for (let i = 0; i < 26; i++) {
    let x, y, tries = 0;
    do {
      x = 180 + rng() * (WORLD.width - 360);
      y = 180 + rng() * (WORLD.height - 520);
      tries++;
    } while (tries < 30 && (waterAt(x, y) || roadDistance(x, y) < 60
      || Math.hypot(x - 1030, y - 1370) < 320 || clearZone(x, y, 12)));
    world.enemies.push({ id: i, x, y, hx: x, hy: y, hp: 2, maxHp: 2, alive: true,
      respawn: 0, phase: rng() * 6.28, hitFlash: 0, angle: 0 });
  }

  for (let i = 0; i < 12; i++) {
    let x, y, tries = 0;
    do {
      x = 240 + rng() * (WORLD.width - 480);
      y = 300 + rng() * (WORLD.height - 800);
      tries++;
    } while (tries < 30 && (waterAt(x, y) || roadDistance(x, y) < 55 || clearZone(x, y, 12)));
    world.deer.push({ x, y, hx: x, hy: y, angle: rng() * 6.28, t: rng() * 5, speed: 20 + rng() * 16, phase: rng() * 6.28 });
  }

  for (let i = 0; i < 16; i++) {
    world.birds.push({
      cx: rng() * WORLD.width, cy: 200 + rng() * 1900,
      rx: 90 + rng() * 160, ry: 60 + rng() * 110,
      t: rng() * 6.28, speed: 0.25 + rng() * 0.25, height: 55 + rng() * 45,
    });
  }

  for (let i = 0; i < 14; i++) {
    world.clouds.push({
      x: rng() * (WORLD.width + 800) - 400, y: rng() * (WORLD.height + 400) - 200,
      rx: 110 + rng() * 140, ry: 48 + rng() * 55,
      speed: 6 + rng() * 10, alpha: 0.22 + rng() * 0.18,
    });
  }

  return world;
}
