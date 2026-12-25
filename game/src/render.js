// Painterly terrain pre-render, 2.5D world drawing, day/night light and weather.

import { WORLD, PALETTE, ROADS, RIVER, RIVER_WIDTH, LAKE, BRIDGES } from './config.js';
import { mulberry32, clamp, smoothstep, mixHex } from './random.js';
import { getQuestTarget } from './quests.js';

const TERRAIN_SCALE = 0.5;
const MAP_SCALE = 0.25;

export function nightFactor(t) {
  // t in [0,1): 0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk
  return clamp(1 - smoothstep(0.16, 0.30, t) + smoothstep(0.70, 0.84, t), 0, 1);
}

export function goldenFactor(t) {
  return clamp(smoothstep(0.62, 0.73, t) * (1 - smoothstep(0.78, 0.88, t))
    + smoothstep(0.20, 0.27, t) * (1 - smoothstep(0.31, 0.40, t)), 0, 1);
}

export function createRenderer(world) {
  const terrain = buildTerrain(world);
  const mapBase = buildMapBase(world);

  function render(ctx, canvas, state) {
    const w = canvas.width;
    const h = canvas.height;
    const zoom = state.camera.zoom;
    const shakeX = state.camera.shake ? (Math.random() - 0.5) * state.camera.shake : 0;
    const shakeY = state.camera.shake ? (Math.random() - 0.5) * state.camera.shake : 0;
    const camX = state.camera.x + shakeX;
    const camY = state.camera.y + shakeY;
    const halfW = w / (2 * zoom) + 120;
    const halfH = h / (2 * zoom) + 120;
    const bounds = { x0: camX - halfW, x1: camX + halfW, y0: camY - halfH, y1: camY + halfH };
    const night = nightFactor(state.timeOfDay);
    const golden = goldenFactor(state.timeOfDay);
    const tod = state.timeOfDay;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#2b4a5e';
    ctx.fillRect(0, 0, w, h);

    // World transform
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // Static painterly terrain
    ctx.drawImage(terrain, 0, 0, WORLD.width, WORLD.height);

    drawWaterShimmer(ctx, world, bounds, state.time, night);
    drawCloudShadows(ctx, world, bounds);
    drawWorldClouds(ctx, world, bounds, state.time, night);
    drawFlatStructures(ctx, world, bounds, state);

    // Depth-sorted everything tall
    const items = [];
    const push = (y, fn) => items.push({ y, fn });

    for (const p of world.props) {
      if (p.x < bounds.x0 || p.x > bounds.x1 || p.y < bounds.y0 || p.y > bounds.y1) continue;
      push(p.y, () => drawProp(ctx, p, night, golden, state.time));
    }
    for (const p of world.details) {
      if (p.x < bounds.x0 || p.x > bounds.x1 || p.y < bounds.y0 || p.y > bounds.y1) continue;
      push(p.y, () => drawProp(ctx, p, night, golden, state.time));
    }
    for (const house of world.houses) {
      if (house.x < bounds.x0 - 90 || house.x > bounds.x1 + 90 || house.y < bounds.y0 - 90 || house.y > bounds.y1 + 90) continue;
      push(house.y, () => drawHouse(ctx, house, night, golden, state.time));
    }
    for (const st of world.structures) {
      if (st.x < bounds.x0 - 220 || st.x > bounds.x1 + 220 || st.y < bounds.y0 - 220 || st.y > bounds.y1 + 220) continue;
      if (st.type === 'bridge' || st.type === 'dock') continue;
      push(st.y, () => drawStructure(ctx, st, state, night, golden));
    }
    for (const lamp of world.lamps) {
      if (lamp.x < bounds.x0 || lamp.x > bounds.x1 || lamp.y < bounds.y0 || lamp.y > bounds.y1) continue;
      push(lamp.y, () => drawLamp(ctx, lamp, night));
    }
    for (const stall of world.stalls) {
      if (stall.x < bounds.x0 - 60 || stall.x > bounds.x1 + 60 || stall.y < bounds.y0 - 60 || stall.y > bounds.y1 + 60) continue;
      push(stall.y, () => drawStall(ctx, stall, night));
    }
    for (const sign of world.signs) {
      if (sign.x < bounds.x0 || sign.x > bounds.x1 || sign.y < bounds.y0 || sign.y > bounds.y1) continue;
      push(sign.y, () => drawSign(ctx, sign, zoom));
    }
    for (const boat of world.boats) {
      if (boat.x < bounds.x0 || boat.x > bounds.x1 || boat.y < bounds.y0 || boat.y > bounds.y1) continue;
      push(boat.y + 8, () => drawBoat(ctx, boat, state.time, night));
    }
    for (const b of world.braziers) {
      if (b.x < bounds.x0 || b.x > bounds.x1 || b.y < bounds.y0 || b.y > bounds.y1) continue;
      push(b.y, () => drawBrazier(ctx, b, state.time, night));
    }
    for (const s of world.shards) {
      if (s.collected) continue;
      if (s.x < bounds.x0 || s.x > bounds.x1 || s.y < bounds.y0 || s.y > bounds.y1) continue;
      push(s.y, () => drawShard(ctx, s, state.time));
    }
    for (const ws of world.waystones) {
      if (ws.attuned) continue;
      if (ws.x < bounds.x0 || ws.x > bounds.x1 || ws.y < bounds.y0 || ws.y > bounds.y1) continue;
      push(ws.y, () => drawWaystone(ctx, ws, state.time));
    }
    for (const d of world.deer) {
      if (d.x < bounds.x0 || d.x > bounds.x1 || d.y < bounds.y0 || d.y > bounds.y1) continue;
      push(d.y, () => drawDeer(ctx, d, state.time));
    }
    for (const e of world.enemies) {
      if (!e.alive) continue;
      if (e.x < bounds.x0 || e.x > bounds.x1 || e.y < bounds.y0 || e.y > bounds.y1) continue;
      push(e.y, () => drawEnemy(ctx, e, state.time));
    }
    for (const npc of world.npcs) {
      if (npc.x < bounds.x0 || npc.x > bounds.x1 || npc.y < bounds.y0 || npc.y > bounds.y1) continue;
      push(npc.y, () => drawNpc(ctx, npc, state.time, night));
    }
    if (!state.player.riding || state.player.cartAlpha > 0.02) {
      const c = world.cart;
      push(c.y + 2, () => drawCart(ctx, c, state, night));
    }
    push(state.player.y + 1, () => drawPlayer(ctx, state.player, state.time, zoom));

    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.fn();

    drawBirds(ctx, world, bounds, state.time, night);
    drawSwordArc(ctx, state.player, state.time);
    drawParticles(ctx, state.particles);

    // Day-cycle tint and atmospheric sky light
    ctx.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawSkyLight(ctx, w, h, tod, golden, night);
    let tint = null;
    if (night > 0.02) tint = `rgba(16,26,66,${(night * 0.56).toFixed(3)})`;
    else if (golden > 0.02) tint = `rgba(255,168,80,${(golden * 0.16).toFixed(3)})`;
    if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h); }

    // Warm light halos drawn after the tint so lamps and embers glow at night
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    if (night > 0.05) drawNightGlows(ctx, world, bounds, state, night);
    drawRipples(ctx, state.ripples);
    drawFloatTexts(ctx, state.floatTexts);
    if (state.mode === 'play' && state.quest.step < 5) drawQuestArrow(ctx, state, zoom);

    ctx.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (state.rain > 0.01) drawRain(ctx, w, h, state.time, state.rain);
    drawVignette(ctx, w, h, night);
    ctx.restore();
  }

  return { terrain, mapBase, render };
}

// ---- Static terrain canvas ------------------------------------------------

function buildTerrain(world) {
  const c = document.createElement('canvas');
  c.width = Math.round(WORLD.width * TERRAIN_SCALE);
  c.height = Math.round(WORLD.height * TERRAIN_SCALE);
  const ctx = c.getContext('2d');
  ctx.scale(TERRAIN_SCALE, TERRAIN_SCALE);

  // Base painterly patches: coloured 24x24 world blocks blended by biome weights.
  const step = 24;
  for (let y = 0; y < WORLD.height; y += step) {
    for (let x = 0; x < WORLD.width; x += step) {
      ctx.fillStyle = world.groundColor(x + step * 0.5, y + step * 0.5, false, false);
      ctx.fillRect(x, y, step + 2, step + 2);
    }
  }

  // Soft layered colour washes for a hand-painted look.
  const rng = mulberry32(world.seed + 101);
  for (let i = 0; i < 950; i++) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    const water = world.waterAt(x, y);
    if (water) continue;
    const b = world.biomeAt(x, y);
    const light = rng() > 0.5;
    const col = light ? '#fff5d0' : '#203b28';
    const r = 45 + rng() * 115;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    const alpha = (b.name === 'desert' ? 0.09 : 0.075) * (0.6 + rng() * 0.8);
    g.addColorStop(0, hexA(col, alpha));
    g.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rng() * 0.5), rng() * 3.14, 0, 6.283);
    ctx.fill();
  }

  // Fine ground texture: leaf litter, pebbles and grass mottling (baked once).
  for (let i = 0; i < 2400; i++) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    if (world.waterAt(x, y)) continue;
    const b = world.biomeAt(x, y);
    const col = b.name === 'desert' ? 'rgba(160,112,58,0.20)'
      : b.name === 'snow' ? 'rgba(140,175,196,0.22)'
      : b.name === 'forest' ? 'rgba(30,70,42,0.18)'
      : 'rgba(58,112,52,0.16)';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + rng() * 4.5, 1 + rng() * 2.2, rng() * 3.14, 0, 6.283);
    ctx.fill();
    if (rng() < 0.16 && b.name === 'meadow') {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(255,232,148,0.55)' : 'rgba(255,170,190,0.45)';
      ctx.beginPath(); ctx.arc(x + 4, y - 2, 1.4, 0, 6.283); ctx.fill();
    }
  }

  // Roads painted before water so bridges alone cross the rivers.
  for (const road of ROADS) {
    strokePolyline(ctx, road, 54, 'rgba(103,72,42,0.42)');
    strokePolyline(ctx, road, 42, PALETTE.roadEdge);
    strokePolyline(ctx, road, 34, PALETTE.road);
    strokePolyline(ctx, road, 16, 'rgba(233,205,150,0.35)');
    ctx.save();
    ctx.setLineDash([18, 26]);
    strokePolyline(ctx, road, 3, 'rgba(120,82,48,0.22)');
    ctx.restore();
  }

  // Shore bands
  ctx.save();
  ctx.strokeStyle = 'rgba(226,205,152,0.85)';
  ctx.lineWidth = RIVER_WIDTH + 34;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  strokePolyline(ctx, RIVER, RIVER_WIDTH + 34, 'rgba(226,205,152,0.85)');
  ctx.beginPath();
  lakePath(ctx, 1.13);
  ctx.strokeStyle = 'rgba(233,213,160,0.85)';
  ctx.lineWidth = 26;
  ctx.stroke();
  ctx.restore();

  // Water bodies
  ctx.beginPath();
  lakePath(ctx, 1);
  ctx.fillStyle = PALETTE.water;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const lg = ctx.createRadialGradient(LAKE.x - 60, LAKE.y - 50, 30, LAKE.x, LAKE.y, LAKE.rx * 1.15);
  lg.addColorStop(0, '#62bed8');
  lg.addColorStop(0.65, '#3d92bb');
  lg.addColorStop(1, '#2b6f99');
  ctx.fillStyle = lg;
  ctx.fillRect(LAKE.x - LAKE.rx - 40, LAKE.y - LAKE.ry - 40, LAKE.rx * 2 + 80, LAKE.ry * 2 + 80);
  ctx.restore();

  strokePolyline(ctx, RIVER, RIVER_WIDTH, PALETTE.water);
  strokePolyline(ctx, RIVER, RIVER_WIDTH * 0.55, 'rgba(108,190,216,0.32)');

  // Southern sea
  ctx.beginPath();
  ctx.moveTo(0, WORLD.height);
  for (let x = 0; x <= WORLD.width; x += 14) ctx.lineTo(x, world.coastY(x));
  ctx.lineTo(WORLD.width, WORLD.height);
  ctx.closePath();
  const sg = ctx.createLinearGradient(0, 2140, 0, WORLD.height);
  sg.addColorStop(0, '#4fa6c9');
  sg.addColorStop(0.45, '#2f7ea9');
  sg.addColorStop(1, '#1f5b86');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,222,175,0.9)';
  ctx.lineWidth = 12;
  ctx.stroke();

  // Bell island
  ctx.beginPath();
  ctx.ellipse(2380, 960, 86, 66, 0.08, 0, 6.283);
  ctx.fillStyle = '#d9c99c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,245,210,0.6)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Ember Spire hill contours
  for (let i = 5; i >= 1; i--) {
    const r = i * 44;
    ctx.beginPath();
    ctx.ellipse(1350, 760, r * 1.18, r * 0.88, 0.12, 0, 6.283);
    ctx.fillStyle = i % 2 ? 'rgba(65,104,62,0.12)' : 'rgba(167,148,104,0.14)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(1350, 760, 132, 98, 0.12, 0, 6.283);
  ctx.fillStyle = '#b8ab84';
  ctx.fill();

  // Snow ridge highlights in the north
  for (let i = 0; i < 42; i++) {
    const x = rng() * WORLD.width;
    const y = rng() * 480;
    if (world.waterAt(x, y)) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, 26 + rng() * 50, 10 + rng() * 18, (rng() - 0.5) * 0.6, 0, 6.283);
    ctx.fill();
  }

  return c;
}

function lakePath(ctx, scale) {
  const N = 72;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const wobble = 1 + 0.075 * Math.sin(a * 3 + 0.4) + 0.045 * Math.sin(a * 5 - 1.1);
    const x = LAKE.x + Math.cos(a) * LAKE.rx * wobble * scale;
    const y = LAKE.y + Math.sin(a) * LAKE.ry * wobble * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function strokePolyline(ctx, pts, width, color) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();
}

function buildMapBase(world) {
  const c = document.createElement('canvas');
  c.width = Math.round(WORLD.width * MAP_SCALE);
  c.height = Math.round(WORLD.height * MAP_SCALE);
  const ctx = c.getContext('2d');
  ctx.scale(MAP_SCALE, MAP_SCALE);
  const step = 10;
  for (let y = 0; y < WORLD.height; y += step) {
    for (let x = 0; x < WORLD.width; x += step) {
      ctx.fillStyle = world.groundColor(x + step / 2, y + step / 2, true, false);
      ctx.fillRect(x, y, step + 2, step + 2);
    }
  }
  for (const road of ROADS) strokePolyline(ctx, road, 20, '#d7ae72');
  strokePolyline(ctx, RIVER, RIVER_WIDTH + 4, '#4f9fc4');
  ctx.beginPath();
  lakePath(ctx, 1);
  ctx.fillStyle = '#4f9fc4';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, WORLD.height);
  for (let x = 0; x <= WORLD.width; x += 20) ctx.lineTo(x, world.coastY(x));
  ctx.lineTo(WORLD.width, WORLD.height);
  ctx.closePath();
  ctx.fillStyle = '#317ba5';
  ctx.fill();
  return c;
}

// ---- Water, clouds, flat ground structures --------------------------------

function drawWaterShimmer(ctx, world, b, time, night) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let y = Math.floor(b.y0 / 60) * 60; y <= b.y1; y += 60) {
    for (let x = Math.floor(b.x0 / 75) * 75; x <= b.x1; x += 75) {
      const wx = x + ((y / 60) % 2) * 32 + Math.sin(time * 0.8 + x * 0.01) * 8;
      const wy = y + Math.cos(time * 0.6 + y * 0.01) * 4;
      if (!world.waterAt(wx, wy)) continue;
      const a = 0.16 + 0.10 * Math.sin(time * 2 + wx * 0.03 + wy * 0.02);
      ctx.strokeStyle = night > 0.5 ? `rgba(180,220,255,${a * 0.55})` : `rgba(225,250,255,${a})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx - 14, wy);
      ctx.quadraticCurveTo(wx, wy - 4, wx + 14, wy);
      ctx.stroke();
      // Occasional sun glints on the ripples
      const sparkle = Math.sin(time * 3.6 + wx * 0.07 + wy * 0.05);
      if (sparkle > 0.93) {
        const sa = (sparkle - 0.93) / 0.07 * (night > 0.5 ? 0.45 : 0.9);
        ctx.strokeStyle = `rgba(255,255,240,${sa.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(wx, wy - 6); ctx.lineTo(wx, wy + 6);
        ctx.moveTo(wx - 5, wy); ctx.lineTo(wx + 5, wy);
        ctx.stroke();
        ctx.strokeStyle = night > 0.5 ? `rgba(180,220,255,${a * 0.55})` : `rgba(225,250,255,${a})`;
        ctx.lineWidth = 3;
      }
    }
  }
  ctx.restore();
}

function drawCloudShadows(ctx, world, b) {
  ctx.save();
  ctx.fillStyle = 'rgba(24,40,50,0.10)';
  for (const cl of world.clouds) {
    if (cl.x + cl.rx < b.x0 || cl.x - cl.rx > b.x1 || cl.y + cl.ry < b.y0 || cl.y - cl.ry > b.y1) continue;
    ctx.beginPath();
    ctx.ellipse(cl.x + 34, cl.y + 52, cl.rx * 0.85, cl.ry * 0.72, 0, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

function drawWorldClouds(ctx, world, b, time, night) {
  ctx.save();
  const alpha = (0.24 - night * 0.15) * (0.85 + 0.15 * Math.sin(time * 0.4));
  for (const cl of world.clouds) {
    if (cl.x + cl.rx < b.x0 || cl.x - cl.rx > b.x1 || cl.y + cl.ry < b.y0 || cl.y - cl.ry > b.y1) continue;
    ctx.fillStyle = night > 0.5 ? `rgba(185,205,235,${alpha * 0.55})` : `rgba(255,252,240,${alpha})`;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(cl.x + i * cl.rx * 0.42, cl.y + Math.abs(i) * 8, cl.rx * 0.55, cl.ry * 0.65, 0, 0, 6.283);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFlatStructures(ctx, world, b, state) {
  for (const st of world.structures) {
    if (st.type === 'bridge') {
      if (st.x + st.length < b.x0 || st.x - st.length > b.x1 || st.y + st.length < b.y0 || st.y - st.length > b.y1) continue;
      drawBridge(ctx, st, state.time);
    } else if (st.type === 'dock') {
      drawDock(ctx, st, state.time);
    }
  }
  for (const f of world.fences) {
    if (f.x1 < b.x0 || f.x1 > b.x1 || f.y1 < b.y0 || f.y1 > b.y1) continue;
    drawFence(ctx, f);
  }
}

function drawBridge(ctx, b, time) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  const L = b.length;
  const W = b.width;
  ctx.fillStyle = 'rgba(12,32,44,0.28)';
  ctx.fillRect(-L / 2 + 6, -W / 2 + 12, L, W);
  if (b.stone) {
    ctx.fillStyle = '#9fa8a4';
    ctx.fillRect(-L / 2, -W / 2, L, W);
    ctx.fillStyle = '#c2c7bd';
    for (let x = -L / 2 + 6; x < L / 2 - 6; x += 22) {
      ctx.fillRect(x, -W / 2 + 3, 19, W - 6);
    }
    ctx.strokeStyle = '#7e8886';
    ctx.lineWidth = 3;
    ctx.strokeRect(-L / 2, -W / 2, L, W);
    ctx.fillStyle = '#d7dcd2';
    ctx.fillRect(-L / 2, -W / 2, L, 7);
    ctx.fillRect(-L / 2, W / 2 - 7, L, 7);
  } else {
    ctx.fillStyle = '#6d482b';
    ctx.fillRect(-L / 2, -W / 2, L, W);
    ctx.fillStyle = '#a9794c';
    for (let x = -L / 2 + 3; x < L / 2 - 3; x += 14) {
      ctx.fillRect(x, -W / 2 + 3, 12, W - 6);
    }
    ctx.strokeStyle = 'rgba(75,45,24,0.45)';
    ctx.lineWidth = 1.5;
    for (let x = -L / 2 + 3; x < L / 2 - 3; x += 14) {
      ctx.beginPath(); ctx.moveTo(x, -W / 2); ctx.lineTo(x, W / 2); ctx.stroke();
    }
    ctx.fillStyle = '#5e3c24';
    ctx.fillRect(-L / 2, -W / 2 - 6, L, 9);
    ctx.fillRect(-L / 2, W / 2 - 3, L, 9);
    for (const side of [-1, 1]) {
      for (let x = -L / 2 + 14; x < L / 2; x += 42) {
        ctx.fillStyle = '#7a502f';
        ctx.fillRect(x - 4, side * (W / 2) - 12, 8, 22);
        ctx.fillStyle = '#b18355';
        ctx.fillRect(x - 5, side * (W / 2) - 14, 10, 4);
      }
    }
  }
  ctx.restore();
}

function drawDock(ctx, d, time) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.fillStyle = 'rgba(10,35,50,0.30)';
  ctx.fillRect(-62 + 10, 12, 126, 148);
  for (let y = 0; y < 146; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? '#a37549' : '#946840';
    ctx.fillRect(-62, y, 124, 14);
    ctx.fillStyle = 'rgba(60,36,18,0.24)';
    ctx.fillRect(-62, y + 13, 124, 2);
  }
  ctx.fillStyle = '#5f3f26';
  for (const x of [-58, 52]) {
    for (const y of [10, 60, 110, 140]) ctx.fillRect(x - 5, y, 11, 26);
  }
  // Crates and coils at the dock head
  ctx.fillStyle = '#c1945c';
  ctx.fillRect(-50, 20, 24, 22);
  ctx.strokeStyle = '#805633'; ctx.lineWidth = 2; ctx.strokeRect(-50, 20, 24, 22);
  ctx.fillStyle = '#b48752';
  ctx.fillRect(26, 30, 22, 22);
  ctx.strokeRect(26, 30, 22, 22);
  ctx.restore();
}

function drawFence(ctx, f) {
  const dx = f.x2 - f.x1;
  const dy = f.y2 - f.y1;
  const len = Math.hypot(dx, dy);
  const count = Math.max(2, Math.round(len / 24));
  ctx.save();
  ctx.translate(0, 5);
  ctx.strokeStyle = 'rgba(30,40,30,0.18)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(f.x1 + 4, f.y1 + 5); ctx.lineTo(f.x2 + 4, f.y2 + 5); ctx.stroke();
  ctx.strokeStyle = '#9a6e46';
  ctx.lineWidth = 4;
  for (const off of [-6, -14]) {
    ctx.beginPath(); ctx.moveTo(f.x1, f.y1 + off); ctx.lineTo(f.x2, f.y2 + off); ctx.stroke();
  }
  ctx.fillStyle = '#7b5333';
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    ctx.fillRect(f.x1 + dx * t - 3, f.y1 + dy * t - 19, 6, 24);
  }
  ctx.restore();
}

// ---- Buildings and props --------------------------------------------------

function shadow(ctx, x, y, rx, ry, alpha = 0.22) {
  ctx.fillStyle = `rgba(22,32,26,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 7, rx, ry, 0, 0, 6.283);
  ctx.fill();
}

function drawHouse(ctx, h, night, golden, time) {
  const { x, y, w, h: ht, roof } = h;
  const left = x - w / 2;
  const top = y - ht;
  shadow(ctx, x, y + 4, w * 0.66, 18, 0.26);

  // Side wall (2.5D depth)
  ctx.fillStyle = '#c2a67f';
  ctx.beginPath();
  ctx.moveTo(left + w, top + 14);
  ctx.lineTo(left + w + 18, top + 2);
  ctx.lineTo(left + w + 18, y - 6);
  ctx.lineTo(left + w, y);
  ctx.closePath();
  ctx.fill();

  // Front wall
  ctx.fillStyle = '#f0dfb8';
  ctx.fillRect(left, top + 14, w, ht - 14);
  ctx.fillStyle = 'rgba(120,82,48,0.20)';
  ctx.fillRect(left, y - 9, w, 9);
  // Timber beams
  ctx.fillStyle = '#8c5e3c';
  ctx.fillRect(left, top + 14, 6, ht - 14);
  ctx.fillRect(left + w - 6, top + 14, 6, ht - 14);
  ctx.fillRect(left, top + 14, w, 5);

  // Door
  ctx.fillStyle = '#6c442a';
  ctx.fillRect(x - 11, y - 36, 22, 36);
  ctx.fillStyle = '#e7c27a';
  ctx.beginPath(); ctx.arc(x + 6, y - 18, 2, 0, 6.283); ctx.fill();

  // Windows (lit at night)
  const winLit = night > 0.28 || (golden > 0.4 && h.name === 'Tavern');
  for (const wx of [left + 18, left + w - 38]) {
    ctx.fillStyle = winLit ? '#ffd978' : '#6f9bb2';
    ctx.fillRect(wx, top + 28, 20, 20);
    ctx.strokeStyle = '#7c5233'; ctx.lineWidth = 3;
    ctx.strokeRect(wx, top + 28, 20, 20);
    ctx.beginPath();
    ctx.moveTo(wx + 10, top + 28); ctx.lineTo(wx + 10, top + 48);
    ctx.moveTo(wx, top + 38); ctx.lineTo(wx + 20, top + 38);
    ctx.stroke();
  }

  // Roof with eaves and ridge
  const roofDark = mixHex(roof, '#3a1d16', 0.35);
  ctx.fillStyle = roofDark;
  ctx.beginPath();
  ctx.moveTo(left - 10, top + 18);
  ctx.lineTo(x + 8, top - 24);
  ctx.lineTo(left + w + 26, top + 6);
  ctx.lineTo(left + w + 10, top + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(left - 10, top + 18);
  ctx.lineTo(x + 8, top - 24);
  ctx.lineTo(left + w + 10, top + 18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(left - 6, top + 15); ctx.lineTo(x + 8, top - 20); ctx.stroke();

  // Chimney + smoke
  ctx.fillStyle = '#9a8a7c';
  ctx.fillRect(left + w * 0.72, top - 22, 12, 26);
  if (winLit) {
    ctx.fillStyle = `rgba(235,235,235,${0.16 + 0.06 * Math.sin(time * 2 + x)})`;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(left + w * 0.72 + 6 + Math.sin(time + i) * 5, top - 30 - i * 13 - (time * 9 % 13), 6 + i * 2, 0, 6.283);
      ctx.fill();
    }
  }
}

function drawProp(ctx, p, night, golden, time) {
  const s = p.scale || 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  switch (p.type) {
    case 'pine': {
      shadow(ctx, 0, 4, 22 * s, 10 * s, 0.24);
      ctx.fillStyle = '#6d4a30';
      ctx.fillRect(-4 * s, -16 * s, 8 * s, 20 * s);
      const c1 = p.snowy ? '#2f5c53' : p.tint > 0.5 ? '#2c6b42' : '#245c3a';
      const c2 = p.snowy ? '#4a8271' : p.tint > 0.5 ? '#3d8850' : '#337347';
      for (let i = 0; i < 3; i++) {
        const w = (30 - i * 7) * s;
        const topY = (-22 - i * 20) * s;
        const botY = (-6 - i * 16) * s;
        ctx.fillStyle = i % 2 ? c2 : c1;
        ctx.beginPath();
        ctx.moveTo(0, topY); ctx.lineTo(-w, botY); ctx.lineTo(w, botY); ctx.closePath();
        ctx.fill();
        if (p.snowy) {
          ctx.fillStyle = 'rgba(240,250,255,0.75)';
          ctx.beginPath();
          ctx.moveTo(0, topY); ctx.lineTo(-w * 0.52, topY + (botY - topY) * 0.55);
          ctx.lineTo(w * 0.52, topY + (botY - topY) * 0.55); ctx.closePath(); ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(180,225,140,0.22)';
          ctx.beginPath();
          ctx.moveTo(0, topY); ctx.lineTo(-w * 0.4, topY + (botY - topY) * 0.5);
          ctx.lineTo(0, topY + (botY - topY) * 0.55); ctx.closePath(); ctx.fill();
        }
      }
      break;
    }
    case 'oak': {
      shadow(ctx, 0, 4, 28 * s, 12 * s, 0.24);
      ctx.fillStyle = '#715032';
      ctx.fillRect(-5 * s, -24 * s, 10 * s, 28 * s);
      const base = p.tint > 0.55 ? '#4e924d' : '#3f8147';
      const hi = p.tint > 0.55 ? '#72b35e' : '#5ea45a';
      const blobs = [[-15, -32, 17], [14, -30, 16], [0, -46, 20], [-4, -28, 18]];
      for (const [bx, by, br] of blobs) {
        ctx.fillStyle = base;
        ctx.beginPath(); ctx.arc(bx * s, by * s, br * s, 0, 6.283); ctx.fill();
      }
      for (const [bx, by, br] of blobs) {
        ctx.fillStyle = hi;
        ctx.beginPath(); ctx.arc((bx - 4) * s, (by - 5) * s, br * 0.58 * s, 0, 6.283); ctx.fill();
      }
      break;
    }
    case 'birch': {
      shadow(ctx, 0, 4, 20 * s, 9 * s, 0.22);
      ctx.fillStyle = '#e8e3d4';
      ctx.fillRect(-4 * s, -34 * s, 8 * s, 38 * s);
      ctx.fillStyle = '#6e665a';
      for (let i = 0; i < 3; i++) ctx.fillRect(-4 * s, (-26 + i * 11) * s, 8 * s, 2 * s);
      const gold = p.tint > 0.45;
      ctx.fillStyle = gold ? '#d8a844' : '#68a75c';
      for (const [bx, by, br] of [[-12, -36, 12], [12, -34, 11], [0, -48, 14]]) {
        ctx.beginPath(); ctx.arc(bx * s, by * s, br * s, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = gold ? '#f0cd6c' : '#8ec977';
      ctx.beginPath(); ctx.arc(-4 * s, -50 * s, 8 * s, 0, 6.283); ctx.fill();
      break;
    }
    case 'bush': {
      shadow(ctx, 0, 2, 12 * s, 5 * s, 0.18);
      ctx.fillStyle = '#376f41';
      for (const [bx, by, br] of [[-7, -5, 8], [7, -5, 8], [0, -11, 10]]) {
        ctx.beginPath(); ctx.arc(bx * s, by * s, br * s, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = '#5ba056';
      ctx.beginPath(); ctx.arc(-3 * s, -12 * s, 5 * s, 0, 6.283); ctx.fill();
      if ((p.color || 0) > 0.55) {
        ctx.fillStyle = '#f5d25e';
        ctx.beginPath(); ctx.arc(5 * s, -9 * s, 2 * s, 0, 6.283); ctx.fill();
      }
      break;
    }
    case 'mushroom': {
      shadow(ctx, 0, 2, 7 * s, 3 * s, 0.16);
      for (const [mx, my, ms] of [[-4, 0, 1], [5, -2, 0.75]]) {
        ctx.fillStyle = '#f2e7cf';
        ctx.fillRect((mx - 1.5 * ms) * s, (my - 7 * ms) * s, 3 * ms * s, 8 * ms * s);
        ctx.fillStyle = (p.color || 0) > 0.5 ? '#d95b52' : '#e28a48';
        ctx.beginPath();
        ctx.arc(mx * s, (my - 7 * ms) * s, 6 * ms * s, Math.PI, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,245,220,0.7)';
        ctx.beginPath(); ctx.arc((mx - 2 * ms) * s, (my - 9 * ms) * s, 1.2 * ms * s, 0, 6.283); ctx.fill();
      }
      break;
    }
    case 'cactus': {
      shadow(ctx, 0, 3, 14 * s, 7 * s, 0.2);
      ctx.fillStyle = '#4b8b58';
      ctx.beginPath(); ctx.roundRect(-6 * s, -42 * s, 12 * s, 46 * s, 6 * s); ctx.fill();
      ctx.beginPath(); ctx.roundRect(-18 * s, -30 * s, 12 * s, 8 * s, 4 * s); ctx.fill();
      ctx.fillRect(-18 * s, -36 * s, 7 * s, 12 * s);
      ctx.beginPath(); ctx.roundRect(6 * s, -24 * s, 12 * s, 8 * s, 4 * s); ctx.fill();
      ctx.fillRect(11 * s, -31 * s, 7 * s, 12 * s);
      ctx.fillStyle = 'rgba(210,240,190,0.35)';
      ctx.fillRect(-3 * s, -40 * s, 3 * s, 40 * s);
      break;
    }
    case 'rock': {
      shadow(ctx, 0, 3, 18 * s, 9 * s, 0.25);
      ctx.fillStyle = p.snowy ? '#a7bdc8' : p.desert ? '#bd925c' : '#8b9696';
      ctx.beginPath();
      ctx.moveTo(-17 * s, 2 * s); ctx.lineTo(-12 * s, -12 * s); ctx.lineTo(3 * s, -17 * s);
      ctx.lineTo(16 * s, -8 * s); ctx.lineTo(17 * s, 2 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = p.snowy ? 'rgba(245,252,255,0.85)' : 'rgba(230,235,225,0.35)';
      ctx.beginPath();
      ctx.moveTo(-12 * s, -12 * s); ctx.lineTo(3 * s, -17 * s); ctx.lineTo(6 * s, -9 * s); ctx.lineTo(-8 * s, -5 * s);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'tuft': {
      ctx.strokeStyle = p.snowy ? '#c3d5dc' : p.desert ? '#b08a4e' : '#4d9446';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 3 * s, 0);
        ctx.quadraticCurveTo(i * 5 * s, -7 * s, i * 7 * s + Math.sin(time + p.x) * 1.5, -11 * s);
        ctx.stroke();
      }
      break;
    }
    case 'flower': {
      ctx.strokeStyle = '#4f9648'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -8 * s); ctx.stroke();
      const cols = ['#ffd25a', '#f47a7a', '#f3f0dc', '#b99af2', '#ff9f5a'];
      ctx.fillStyle = cols[Math.floor((p.color || 0) * cols.length) % cols.length];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * 6.283;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 3 * s, -9 * s + Math.sin(a) * 3 * s, 2.4 * s, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = '#fff1a8';
      ctx.beginPath(); ctx.arc(0, -9 * s, 1.6 * s, 0, 6.283); ctx.fill();
      break;
    }
    case 'shrub': {
      shadow(ctx, 0, 2, 10 * s, 4 * s, 0.16);
      ctx.fillStyle = '#a6874d';
      ctx.beginPath(); ctx.arc(0, -6 * s, 9 * s, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#c1a265';
      ctx.beginPath(); ctx.arc(-3 * s, -9 * s, 5 * s, 0, 6.283); ctx.fill();
      break;
    }
    case 'dune': {
      ctx.fillStyle = 'rgba(255,230,168,0.30)';
      ctx.beginPath(); ctx.ellipse(0, 0, 34 * s, 11 * s, 0.1, 0, 6.283); ctx.fill();
      break;
    }
    case 'driftwood': {
      ctx.fillStyle = '#9c8160';
      ctx.beginPath(); ctx.roundRect(-16 * s, -3 * s, 32 * s, 6 * s, 3 * s); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawLamp(ctx, lamp, night) {
  ctx.save();
  ctx.translate(lamp.x, lamp.y);
  shadow(ctx, 0, 2, 9, 4, 0.22);
  ctx.fillStyle = '#4b3b2f';
  ctx.fillRect(-2.5, -44, 5, 46);
  ctx.fillStyle = '#3c3027';
  ctx.fillRect(-9, -48, 18, 5);
  ctx.fillStyle = night > 0.25 ? '#ffd86e' : '#d6d2b8';
  ctx.fillRect(-5, -43, 10, 12);
  ctx.strokeStyle = '#3c3027'; ctx.lineWidth = 2;
  ctx.strokeRect(-5, -43, 10, 12);
  ctx.restore();
}

function drawStall(ctx, st, night) {
  ctx.save();
  ctx.translate(st.x, st.y);
  shadow(ctx, 0, 4, 38, 12, 0.22);
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(-32, -16, 64, 18);
  ctx.fillStyle = '#a5774d';
  ctx.fillRect(-32, -16, 64, 5);
  ctx.fillStyle = '#6d472c';
  ctx.fillRect(-30, -46, 5, 32);
  ctx.fillRect(25, -46, 5, 32);
  // Striped awning
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#f5ead1' : st.awning;
    ctx.beginPath();
    ctx.moveTo(-36 + i * 12, -46);
    ctx.lineTo(-36 + (i + 1) * 12, -46);
    ctx.lineTo(-36 + (i + 1) * 12, -32);
    ctx.lineTo(-36 + i * 12, -32);
    ctx.closePath(); ctx.fill();
  }
  // Wares
  ctx.fillStyle = '#d94f45'; ctx.beginPath(); ctx.arc(-16, -20, 5, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#f2c353'; ctx.beginPath(); ctx.arc(-2, -20, 5, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#78b86a'; ctx.beginPath(); ctx.arc(12, -20, 5, 0, 6.283); ctx.fill();
  ctx.restore();
}

function drawSign(ctx, sign, zoom) {
  ctx.save();
  ctx.translate(sign.x, sign.y);
  shadow(ctx, 0, 2, 10, 4, 0.2);
  ctx.fillStyle = '#754f31';
  ctx.fillRect(-3, -36, 6, 38);
  ctx.fillStyle = '#b38552';
  ctx.fillRect(-24, -44, 48, 16);
  ctx.strokeStyle = '#6d482a'; ctx.lineWidth = 2;
  ctx.strokeRect(-24, -44, 48, 16);
  if (zoom > 0.78) {
    ctx.font = 'bold 7px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#4a2e19';
    ctx.textAlign = 'center';
    ctx.fillText('TRAIL', 0, -33);
  }
  ctx.restore();
}

function drawBoat(ctx, boat, time, night) {
  const bob = Math.sin(time * 1.7 + boat.phase) * 3;
  ctx.save();
  ctx.translate(boat.x, boat.y + bob);
  ctx.fillStyle = 'rgba(12,35,50,0.25)';
  ctx.beginPath(); ctx.ellipse(5, 12, 34, 10, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = boat.color;
  ctx.beginPath();
  ctx.moveTo(-32, 0); ctx.quadraticCurveTo(-22, 12, 0, 12);
  ctx.quadraticCurveTo(22, 12, 34, 0); ctx.lineTo(26, -6); ctx.lineTo(-26, -6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d5b283';
  ctx.fillRect(-24, -6, 48, 4);
  ctx.fillStyle = '#6d472c';
  ctx.fillRect(-1, -52, 4, 48);
  ctx.fillStyle = night > 0.3 ? '#e8dfc8' : '#f7f1df';
  ctx.beginPath();
  ctx.moveTo(2, -48); ctx.lineTo(26, -8); ctx.lineTo(2, -8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---- Landmark structures --------------------------------------------------

function drawStructure(ctx, st, state, night, golden) {
  const time = state.time;
  switch (st.type) {
    case 'windmill': {
      const x = st.x, y = st.y;
      shadow(ctx, x, y + 8, 44, 17, 0.28);
      ctx.fillStyle = '#e6d3ad';
      ctx.beginPath();
      ctx.moveTo(x - 30, y); ctx.lineTo(x - 20, y - 96);
      ctx.lineTo(x + 20, y - 96); ctx.lineTo(x + 30, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(120,90,60,0.16)';
      ctx.beginPath(); ctx.moveTo(x + 6, y); ctx.lineTo(x + 4, y - 96);
      ctx.lineTo(x + 20, y - 96); ctx.lineTo(x + 30, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8e5c3b';
      ctx.fillRect(x - 10, y - 28, 20, 28);
      ctx.fillStyle = night > 0.25 ? '#ffd978' : '#7aa3b8';
      ctx.fillRect(x - 8, y - 68, 16, 16);
      ctx.strokeStyle = '#7c5233'; ctx.lineWidth = 2; ctx.strokeRect(x - 8, y - 68, 16, 16);
      // Conical cap
      ctx.fillStyle = '#a9513c';
      ctx.beginPath(); ctx.moveTo(x - 27, y - 94); ctx.lineTo(x, y - 122); ctx.lineTo(x + 27, y - 94); ctx.closePath(); ctx.fill();
      // Rotating sails
      ctx.save();
      ctx.translate(x, y - 88);
      ctx.rotate(time * 0.55);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#6d472c';
        ctx.fillRect(-2, -70, 4, 70);
        ctx.fillStyle = '#f2e7cb';
        ctx.fillRect(2, -66, 15, 52);
        ctx.strokeStyle = '#9b7752'; ctx.lineWidth = 1.5;
        for (let r = -58; r < -16; r += 12) {
          ctx.beginPath(); ctx.moveTo(2, r); ctx.lineTo(17, r); ctx.stroke();
        }
      }
      ctx.fillStyle = '#5d3c24';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, 6.283); ctx.fill();
      ctx.restore();
      break;
    }
    case 'spire': {
      const x = st.x, y = st.y;
      const lit = state.world.spireLit;
      shadow(ctx, x, y + 8, 78, 28, 0.32);
      // Stone plinth
      ctx.fillStyle = '#8c9290';
      ctx.beginPath(); ctx.ellipse(x, y + 2, 72, 28, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#b9b9ad';
      ctx.beginPath(); ctx.ellipse(x, y - 4, 62, 22, 0, 0, 6.283); ctx.fill();
      // Tiered tower
      ctx.fillStyle = '#c7bfae';
      ctx.beginPath();
      ctx.moveTo(x - 40, y - 6); ctx.lineTo(x - 28, y - 138);
      ctx.lineTo(x + 28, y - 138); ctx.lineTo(x + 40, y - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(80,74,64,0.20)';
      ctx.beginPath(); ctx.moveTo(x + 6, y - 6); ctx.lineTo(x + 4, y - 138);
      ctx.lineTo(x + 28, y - 138); ctx.lineTo(x + 40, y - 6); ctx.closePath(); ctx.fill();
      // Gold spiral band
      ctx.strokeStyle = lit ? '#ffcf66' : '#c99b4e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x - 36, y - 24); ctx.quadraticCurveTo(x + 20, y - 48, x - 28, y - 76);
      ctx.quadraticCurveTo(x + 18, y - 104, x - 22, y - 128); ctx.stroke();
      // Arched windows
      for (const wy of [y - 42, y - 82]) {
        ctx.fillStyle = lit || night > 0.25 ? '#ffc65a' : '#4a5b66';
        ctx.beginPath(); ctx.arc(x, wy, 9, Math.PI, 0); ctx.lineTo(x + 9, wy + 14); ctx.lineTo(x - 9, wy + 14); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#857c6c'; ctx.lineWidth = 2; ctx.stroke();
      }
      // Crown and flame bowl
      ctx.fillStyle = '#9a9383';
      ctx.beginPath(); ctx.ellipse(x, y - 138, 36, 12, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#6f6a5d';
      ctx.beginPath(); ctx.ellipse(x, y - 148, 26, 9, 0, 0, 6.283); ctx.fill();
      drawFlame(ctx, x, y - 158, lit ? 1.5 : 0.55, time, lit);
      // Banner flags
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#6c4a2e'; ctx.fillRect(x + side * 48 - 2, y - 84, 4, 84);
        ctx.fillStyle = lit ? '#ff8f3a' : '#a9523f';
        ctx.beginPath();
        ctx.moveTo(x + side * 48, y - 82);
        ctx.lineTo(x + side * (48 + 24), y - 74 + Math.sin(time * 3 + side) * 3);
        ctx.lineTo(x + side * 48, y - 62); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'bell': {
      const x = st.x, y = st.y;
      shadow(ctx, x, y + 4, 40, 16, 0.25);
      // Stone frame
      ctx.fillStyle = '#8e9b99';
      ctx.fillRect(x - 34, y - 58, 10, 62);
      ctx.fillRect(x + 24, y - 58, 10, 62);
      ctx.fillRect(x - 38, y - 64, 76, 12);
      ctx.fillStyle = '#c2c9bb';
      ctx.fillRect(x - 38, y - 64, 76, 4);
      // Bronze bell
      const swing = state.world.bellRung ? Math.sin(time * 6) * 0.14 * Math.exp(-((time * 0.35) % 6)) : 0;
      ctx.save();
      ctx.translate(x, y - 52);
      ctx.rotate(swing);
      ctx.fillStyle = '#d5a24c';
      ctx.beginPath();
      ctx.moveTo(-9, 2); ctx.quadraticCurveTo(-13, 22, -22, 34);
      ctx.lineTo(22, 34); ctx.quadraticCurveTo(13, 22, 9, 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4d07a';
      ctx.fillRect(-22, 30, 44, 5);
      ctx.fillStyle = '#8c632a';
      ctx.beginPath(); ctx.arc(0, 38, 5, 0, 6.283); ctx.fill();
      ctx.restore();
      break;
    }
    case 'frostgate': {
      const x = st.x, y = st.y;
      shadow(ctx, x, y + 6, 66, 20, 0.22);
      ctx.fillStyle = '#9fb4c0';
      ctx.fillRect(x - 58, y - 96, 22, 100);
      ctx.fillRect(x + 36, y - 96, 22, 100);
      ctx.fillStyle = '#d2e3ec';
      ctx.beginPath();
      ctx.moveTo(x - 66, y - 96); ctx.lineTo(x, y - 132); ctx.lineTo(x + 66, y - 96);
      ctx.lineTo(x + 54, y - 80); ctx.lineTo(x, y - 108); ctx.lineTo(x - 54, y - 80);
      ctx.closePath(); ctx.fill();
      // Ice crystals
      ctx.fillStyle = 'rgba(150,225,250,0.85)';
      for (const [ix, iy, s] of [[-46, -70, 1], [46, -70, 0.85], [-38, -32, 0.7], [38, -28, 0.75]]) {
        ctx.beginPath();
        ctx.moveTo(x + ix, y + iy - 18 * s);
        ctx.lineTo(x + ix - 7 * s, y + iy);
        ctx.lineTo(x + ix, y + iy + 12 * s);
        ctx.lineTo(x + ix + 7 * s, y + iy);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(230,248,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(x - 42, y); ctx.lineTo(x + 42, y); ctx.lineTo(x + 26, y + 14); ctx.lineTo(x - 26, y + 14); ctx.closePath(); ctx.fill();
      break;
    }
    case 'ruins': {
      const x = st.x, y = st.y;
      // Sand platform
      ctx.fillStyle = 'rgba(200,155,86,0.7)';
      ctx.beginPath(); ctx.ellipse(x, y + 4, 128, 44, 0, 0, 6.283); ctx.fill();
      const cols = [[-80, 10, 64], [-42, -18, 96], [32, -22, 88], [78, 12, 52]];
      for (const [dx, dy, h] of cols) {
        ctx.fillStyle = 'rgba(90,65,35,0.20)';
        ctx.fillRect(x + dx + 8, y + dy + 5, 18, 6);
        ctx.fillStyle = '#d8bd8d';
        ctx.fillRect(x + dx - 9, y + dy - h, 18, h);
        ctx.fillStyle = '#f0dbb0';
        ctx.fillRect(x + dx - 9, y + dy - h, 6, h);
        ctx.fillStyle = '#b89b6c';
        ctx.fillRect(x + dx - 12, y + dy - h - 6, 24, 8);
      }
      // Broken arch lintel
      ctx.fillStyle = '#d8bd8d';
      ctx.fillRect(x - 48, y - 114, 86, 14);
      // Obelisk
      ctx.fillStyle = '#c7a675';
      ctx.beginPath();
      ctx.moveTo(x - 12, y + 22); ctx.lineTo(x - 8, y - 72);
      ctx.lineTo(x, y - 92); ctx.lineTo(x + 8, y - 72); ctx.lineTo(x + 12, y + 22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8b6c42';
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 4, y - 58 + i * 18, 8, 3);
      break;
    }
  }
}

function drawFlame(ctx, x, y, scale, time, bright) {
  const flick = Math.sin(time * 11 + x) * 3;
  ctx.save();
  ctx.translate(x, y);
  const grad = ctx.createRadialGradient(0, -10 * scale, 2, 0, -10 * scale, 32 * scale);
  grad.addColorStop(0, bright ? 'rgba(255,220,120,0.7)' : 'rgba(255,180,90,0.35)');
  grad.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, -10 * scale, 32 * scale, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#ff6b28';
  ctx.beginPath();
  ctx.moveTo(-11 * scale, 0);
  ctx.quadraticCurveTo(-14 * scale, -16 * scale, flick, -34 * scale);
  ctx.quadraticCurveTo(14 * scale, -16 * scale, 11 * scale, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd668';
  ctx.beginPath();
  ctx.moveTo(-6 * scale, 0);
  ctx.quadraticCurveTo(-7 * scale, -10 * scale, flick * 0.5, -22 * scale);
  ctx.quadraticCurveTo(7 * scale, -10 * scale, 6 * scale, 0);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---- Gameplay objects and characters --------------------------------------

function drawBrazier(ctx, b, time, night) {
  ctx.save();
  ctx.translate(b.x, b.y);
  shadow(ctx, 0, 4, 18, 8, 0.26);
  ctx.fillStyle = '#828a88';
  ctx.beginPath();
  ctx.moveTo(-12, 0); ctx.lineTo(-9, -22); ctx.lineTo(9, -22); ctx.lineTo(12, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5e6666';
  ctx.beginPath(); ctx.ellipse(0, -24, 17, 7, 0, 0, 6.283); ctx.fill();
  if (b.lit) drawFlame(ctx, 0, -26, 0.85, time + b.id, true);
  else {
    ctx.fillStyle = '#3f3c36';
    ctx.beginPath(); ctx.ellipse(0, -26, 12, 4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = `rgba(255,140,60,${0.25 + 0.1 * Math.sin(time * 3 + b.id)})`;
    ctx.beginPath(); ctx.arc(0, -27, 4, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}

function drawShard(ctx, s, time) {
  const bob = Math.sin(time * 2.4 + s.phase) * 6;
  const x = s.x;
  const y = s.y - 22 + bob;
  ctx.save();
  ctx.translate(x, y);
  const pulse = 0.7 + 0.3 * Math.sin(time * 3 + s.phase);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
  g.addColorStop(0, `rgba(255,225,130,${0.55 * pulse})`);
  g.addColorStop(1, 'rgba(255,150,40,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 28, 0, 6.283); ctx.fill();
  ctx.rotate(Math.sin(time * 1.5 + s.phase) * 0.2);
  ctx.fillStyle = '#ff9c33';
  ctx.beginPath();
  ctx.moveTo(0, -15); ctx.lineTo(9, 0); ctx.lineTo(0, 15); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe58a';
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(5, 0); ctx.lineTo(0, 13); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-1, -4, 2.2, 0, 6.283); ctx.fill();
  ctx.restore();
  shadow(ctx, s.x, s.y + 4, 9, 4, 0.18);
}

function drawEnemy(ctx, e, time) {
  const bob = Math.sin(time * 4 + e.phase) * 4;
  const x = e.x;
  const y = e.y + bob;
  ctx.save();
  shadow(ctx, e.x, e.y + 8, 14, 6, 0.22);
  const g = ctx.createRadialGradient(x, y - 10, 2, x, y - 10, 26);
  g.addColorStop(0, 'rgba(255,130,48,0.55)');
  g.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y - 10, 26, 0, 6.283); ctx.fill();
  ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#f0642a';
  ctx.beginPath();
  ctx.moveTo(x, y - 30);
  ctx.quadraticCurveTo(x + 16, y - 14, x + 12, y + 2);
  ctx.quadraticCurveTo(x + 6, y + 10, x, y + 2);
  ctx.quadraticCurveTo(x - 6, y + 10, x - 12, y + 2);
  ctx.quadraticCurveTo(x - 16, y - 14, x, y - 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = e.hitFlash > 0 ? '#fff6d0' : '#ffd065';
  ctx.beginPath(); ctx.arc(x - 4, y - 13, 3.2, 0, 6.283); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 4, y - 13, 3.2, 0, 6.283); ctx.fill();
  if (e.hp < e.maxHp) {
    ctx.fillStyle = 'rgba(30,20,15,0.7)';
    ctx.fillRect(x - 13, y - 38, 26, 4);
    ctx.fillStyle = '#ff8d3a';
    ctx.fillRect(x - 13, y - 38, 26 * (e.hp / e.maxHp), 4);
  }
  ctx.restore();
}

function drawDeer(ctx, d, time) {
  const bob = Math.sin(time * 6 + d.phase) * 1.5;
  ctx.save();
  shadow(ctx, d.x, d.y + 4, 16, 6, 0.19);
  ctx.translate(d.x, d.y + bob);
  ctx.rotate(d.angle + Math.PI / 2);
  ctx.fillStyle = '#b17b4d';
  ctx.beginPath(); ctx.ellipse(0, -12, 9, 15, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#d5a775';
  ctx.beginPath(); ctx.arc(0, -27, 7, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#8b5c39';
  ctx.fillRect(-5, -2, 3, 10); ctx.fillRect(2, -2, 3, 10);
  ctx.strokeStyle = '#e7d4b4'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, -31); ctx.lineTo(-9, -40); ctx.moveTo(4, -31); ctx.lineTo(9, -40);
  ctx.stroke();
  ctx.restore();
}

function drawNpc(ctx, npc, time, night) {
  const bob = Math.sin(time * 1.5 + npc.x) * 1.2;
  ctx.save();
  shadow(ctx, npc.x, npc.y + 6, 13, 6, 0.24);
  ctx.translate(npc.x, npc.y + bob);
  ctx.fillStyle = '#5c4633';
  ctx.fillRect(-5, -8, 4, 11); ctx.fillRect(1, -8, 4, 11);
  ctx.fillStyle = npc.color;
  ctx.beginPath();
  ctx.moveTo(-11, -8); ctx.lineTo(-8, -28); ctx.lineTo(8, -28); ctx.lineTo(11, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f0d2aa';
  ctx.beginPath(); ctx.arc(0, -34, 8, 0, 6.283); ctx.fill();
  ctx.fillStyle = npc.color;
  ctx.beginPath(); ctx.arc(0, -37, 9, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath(); ctx.arc(0, -52, 3.5, 0, 6.283); ctx.fill();
  ctx.restore();
}

function drawCart(ctx, cart, state, night) {
  const p = state.player;
  const visible = !p.riding;
  if (!visible && p.cartAlpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = visible ? 1 : 1 - p.cartAlpha;
  ctx.translate(cart.x, cart.y);
  ctx.rotate(cart.angle);
  shadow(ctx, 0, 6, 56, 18, 0.28);
  // Horse ahead (+x direction)
  const gait = Math.sin(state.time * 12) * 3;
  ctx.fillStyle = '#7a4f32';
  ctx.beginPath(); ctx.ellipse(44, -18, 25, 13, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#8e5c3a';
  ctx.beginPath(); ctx.ellipse(66, -29, 11, 9, -0.3, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#4f3220';
  ctx.beginPath(); ctx.moveTo(58, -35); ctx.lineTo(54, -45); ctx.lineTo(64, -36); ctx.closePath(); ctx.fill();
  ctx.fillRect(30 + gait, -9, 5, 13); ctx.fillRect(52 - gait, -9, 5, 13);
  ctx.fillStyle = '#3b2619';
  ctx.fillRect(24, -28, 5, 20);
  // Shafts
  ctx.strokeStyle = '#6c462b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(8, -10); ctx.lineTo(42, -16); ctx.moveTo(8, 2); ctx.lineTo(42, -10); ctx.stroke();
  // Cart bed
  ctx.fillStyle = '#7a4f2e';
  ctx.fillRect(-40, -22, 54, 30);
  ctx.fillStyle = '#a67445';
  ctx.fillRect(-40, -25, 54, 8);
  ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = 2;
  for (const lx of [-30, -16, -2, 10]) {
    ctx.beginPath(); ctx.moveTo(lx, -22); ctx.lineTo(lx, 8); ctx.stroke();
  }
  // Wheels
  for (const wx of [-28, 2]) {
    ctx.fillStyle = '#5d3a22';
    ctx.beginPath(); ctx.arc(wx, 10, 13, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#c2925a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(wx, 10, 10, 0, 6.283); ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = state.time * (p.riding ? 6 : 0) + i * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(wx - Math.cos(a) * 9, 10 - Math.sin(a) * 9);
      ctx.lineTo(wx + Math.cos(a) * 9, 10 + Math.sin(a) * 9);
      ctx.stroke();
    }
  }
  // Lantern on cart
  ctx.fillStyle = night > 0.2 ? '#ffd86e' : '#d6c9a8';
  ctx.beginPath(); ctx.arc(-34, -30, 5, 0, 6.283); ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, p, time, zoom) {
  const scale = p.scale ?? 1;
  if (scale !== 1) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);
    ctx.translate(-p.x, -p.y);
  }
  if (p.invuln > 0 && Math.floor(time * 16) % 2 === 0 && !p.riding) ctx.globalAlpha = 0.55;

  if (p.riding) {
    // Draw horse + cart under the rider at the player's position.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    shadow(ctx, 0, 6, 56, 18, 0.28);
    const gait = Math.sin(time * 13) * 3;
    ctx.fillStyle = '#7a4f32';
    ctx.beginPath(); ctx.ellipse(44, -18, 25, 13, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#8e5c3a';
    ctx.beginPath(); ctx.ellipse(66, -29, 11, 9, -0.3, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#4f3220';
    ctx.beginPath(); ctx.moveTo(58, -35); ctx.lineTo(54, -45); ctx.lineTo(64, -36); ctx.closePath(); ctx.fill();
    ctx.fillRect(30 + gait, -9, 5, 13); ctx.fillRect(52 - gait, -9, 5, 13);
    ctx.fillStyle = '#3b2619';
    ctx.beginPath(); ctx.moveTo(24, -28); ctx.lineTo(18, -48); ctx.lineTo(30, -28); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6c462b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(8, -10); ctx.lineTo(42, -16); ctx.moveTo(8, 2); ctx.lineTo(42, -10); ctx.stroke();
    ctx.fillStyle = '#7a4f2e'; ctx.fillRect(-40, -22, 54, 30);
    ctx.fillStyle = '#a67445'; ctx.fillRect(-40, -25, 54, 8);
    for (const wx of [-28, 2]) {
      ctx.fillStyle = '#5d3a22';
      ctx.beginPath(); ctx.arc(wx, 10, 13, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#c2925a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(wx, 10, 10, 0, 6.283); ctx.stroke();
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = time * 6 + i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(wx - Math.cos(a) * 9, 10 - Math.sin(a) * 9);
        ctx.lineTo(wx + Math.cos(a) * 9, 10 + Math.sin(a) * 9);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else {
    shadow(ctx, p.x, p.y + 7, 14, 7, 0.28);
  }

  const walk = p.moving ? Math.sin(p.walkTime * 11) : 0;
  const bob = p.moving ? Math.abs(Math.sin(p.walkTime * 11)) * 3 : Math.sin(time * 2) * 1;
  const px = p.riding ? p.x - 10 : p.x;
  const py = (p.riding ? p.y - 28 : p.y) - bob;
  const swing = p.moving ? walk * 7 : 0;
  const aim = p.angle;

  ctx.save();
  ctx.translate(px, py);
  // Boots / legs
  if (p.riding) {
    ctx.fillStyle = '#4c3626';
    ctx.fillRect(-4, 6, 7, 14);
    ctx.fillRect(5, 6, 7, 14);
  } else {
    ctx.fillStyle = '#4c3626';
    ctx.fillRect(-7 + swing * 0.5, -3, 5, 11);
    ctx.fillRect(2 - swing * 0.5, -3, 5, 11);
  }
  // Cloak body with swaying hem
  ctx.fillStyle = p.flash > 0 ? '#ffffff' : '#2e7591';
  ctx.beginPath();
  ctx.moveTo(-10, -24); ctx.lineTo(10, -24);
  ctx.quadraticCurveTo(14 + swing * 0.4, -6, 12 + swing, 2);
  ctx.lineTo(-12 + swing, 2);
  ctx.quadraticCurveTo(-14 + swing * 0.4, -6, -10, -24);
  ctx.closePath(); ctx.fill();
  // Gold trim and orange scarf
  ctx.strokeStyle = '#f0c46a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-10, -23); ctx.quadraticCurveTo(-13, -10, -12 + swing, 1); ctx.stroke();
  ctx.fillStyle = '#ef8443';
  ctx.fillRect(-9, -25, 18, 5);
  // Hood & face
  ctx.fillStyle = '#25607a';
  ctx.beginPath(); ctx.arc(0, -31, 11, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#f4d6ae';
  ctx.beginPath(); ctx.ellipse(Math.cos(aim) * 2.5, -30 + Math.sin(aim) * 1.5, 6, 5.5, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#2b211b';
  ctx.beginPath(); ctx.arc(Math.cos(aim) * 3 - 2, -30, 1.2, 0, 6.283); ctx.fill();
  ctx.beginPath(); ctx.arc(Math.cos(aim) * 3 + 2, -30, 1.2, 0, 6.283); ctx.fill();
  // Sword arm pointing toward aim
  const handX = Math.cos(aim) * 13;
  const handY = Math.sin(aim) * 11 - 15;
  ctx.fillStyle = '#2e7591';
  ctx.beginPath(); ctx.moveTo(6, -22); ctx.lineTo(handX, handY); ctx.lineWidth = 6; ctx.strokeStyle = '#2e7591'; ctx.stroke();
  ctx.fillStyle = '#f4d6ae';
  ctx.beginPath(); ctx.arc(handX, handY, 3.5, 0, 6.283); ctx.fill();
  const bladeAngle = aim + (p.swingTime > 0 ? (1 - p.swingTime / 0.36) * 2.0 - 1.0 : -0.4);
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(bladeAngle);
  ctx.fillStyle = '#7c5233'; ctx.fillRect(0, -2, 8, 4);
  ctx.fillStyle = '#dfe7ea';
  ctx.beginPath(); ctx.moveTo(7, -3); ctx.lineTo(29, -1.5); ctx.lineTo(33, 0); ctx.lineTo(29, 1.5); ctx.lineTo(7, 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6c76c'; ctx.fillRect(7, -5, 3, 10);
  ctx.restore();
  ctx.restore();

  // Small gold locator chevron when zoomed out
  if (zoom < 0.95) {
    ctx.save();
    ctx.translate(px, py - 52);
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(-6, -2); ctx.lineTo(6, -2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (scale !== 1) ctx.restore();
}

function drawSwordArc(ctx, p, time) {
  if (p.swingTime <= 0) return;
  const t = 1 - p.swingTime / 0.36;
  const alpha = Math.sin(t * Math.PI);
  const a0 = p.swingAngle - 1.25 + t * 0.5;
  const a1 = a0 + 1.9;
  const px = p.riding ? p.x - 10 : p.x;
  const py = (p.riding ? p.y - 28 : p.y) - 14;
  ctx.save();
  ctx.translate(px, py);
  ctx.strokeStyle = `rgba(255,238,180,${(alpha * 0.92).toFixed(3)})`;
  ctx.lineWidth = 9 * alpha + 2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 46, a0, a1); ctx.stroke();
  ctx.strokeStyle = `rgba(255,160,60,${(alpha * 0.6).toFixed(3)})`;
  ctx.lineWidth = 16 * alpha + 2;
  ctx.beginPath(); ctx.arc(0, 0, 44, a0 + 0.1, a1 - 0.1); ctx.stroke();
  ctx.restore();
}

function drawBirds(ctx, world, b, time, night) {
  ctx.save();
  ctx.strokeStyle = night > 0.6 ? 'rgba(220,230,255,0.65)' : 'rgba(45,55,60,0.72)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const bird of world.birds) {
    const a = time * bird.speed + bird.t;
    const x = bird.cx + Math.cos(a) * bird.rx;
    const y = bird.cy + Math.sin(a) * bird.ry;
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
    const flap = Math.sin(time * 9 + bird.t) * 4;
    ctx.beginPath();
    ctx.moveTo(x - 8, y + flap); ctx.quadraticCurveTo(x - 3, y - 3, x, y);
    ctx.quadraticCurveTo(x + 3, y - 3, x + 8, y + flap);
    ctx.stroke();
    ctx.fillStyle = 'rgba(24,40,50,0.10)';
    ctx.beginPath(); ctx.ellipse(x + 12, y + bird.height, 7, 3, 0, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}

function drawNightGlows(ctx, world, b, state, night) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, col) => {
    if (x < b.x0 - r || x > b.x1 + r || y < b.y0 - r || y > b.y1 + r) return;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(255,180,70,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  };
  const a = 0.28 * night;
  for (const l of world.lamps) glow(l.x, l.y - 38, 78, `rgba(255,205,100,${a})`);
  for (const h of world.houses) {
    glow(h.x - 22, h.y - h.h + 38, 55, `rgba(255,196,95,${a * 0.8})`);
    glow(h.x + 22, h.y - h.h + 38, 55, `rgba(255,196,95,${a * 0.8})`);
  }
  for (const st of world.stalls) glow(st.x, st.y - 40, 55, `rgba(255,200,110,${a * 0.6})`);
  for (const br of world.braziers) if (br.lit) glow(br.x, br.y - 32, 135, `rgba(255,145,55,${a * 1.5})`);
  for (const s of world.shards) if (!s.collected) glow(s.x, s.y - 20, 60, `rgba(255,190,70,${a * 0.75})`);
  if (world.spireLit) glow(1350, 595, 260, `rgba(255,155,55,${a * 2.0})`);
  else glow(1350, 595, 90, `rgba(255,140,60,${a * 0.5})`);
  glow(state.player.x, state.player.y - 20, 62, `rgba(255,205,120,${a * 0.5})`);
  ctx.restore();
}

function drawParticles(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

function drawRipples(ctx, ripples) {
  ctx.save();
  for (const r of ripples) {
    const t = 1 - r.life / r.maxLife;
    ctx.strokeStyle = `rgba(230,250,255,${(0.7 * (1 - t)).toFixed(3)})`;
    ctx.lineWidth = 3 * (1 - t) + 1;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 18 + t * r.maxR, (18 + t * r.maxR) * 0.65, 0, 0, 6.283);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFloatTexts(ctx, texts) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px "Trebuchet MS", sans-serif';
  for (const f of texts) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.fillStyle = 'rgba(28,20,12,0.75)';
    ctx.fillText(f.text, f.x + 1, f.y + 2);
    ctx.fillStyle = f.color || '#ffe699';
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

function drawRain(ctx, w, h, time, amount) {
  ctx.save();
  ctx.strokeStyle = `rgba(190,225,255,${(0.35 * amount).toFixed(3)})`;
  ctx.lineWidth = 1.4;
  const n = Math.floor(160 * amount);
  for (let i = 0; i < n; i++) {
    const x = ((i * 137.5 + time * 170) % (w + 80)) - 40;
    const y = ((i * 91.3 + time * 620) % (h + 80)) - 40;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 19);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVignette(ctx, w, h, night) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(10,14,24,${(0.22 + night * 0.22).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---- Waystones, sky light, objective arrow and title vista ----------------

function drawWaystone(ctx, ws, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + ws.phase);
  ctx.save();
  ctx.translate(ws.x, ws.y);
  // Light column visible from across the meadow
  const beam = ctx.createLinearGradient(0, -190, 0, 10);
  beam.addColorStop(0, 'rgba(140,225,255,0)');
  beam.addColorStop(0.55, `rgba(140,225,255,${(0.12 + pulse * 0.10).toFixed(3)})`);
  beam.addColorStop(1, `rgba(255,232,160,${(0.30 + pulse * 0.16).toFixed(3)})`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-6, 6); ctx.lineTo(-16, -190); ctx.lineTo(16, -190); ctx.lineTo(6, 6);
  ctx.closePath(); ctx.fill();

  shadow(ctx, 0, 4, 22, 10, 0.26);
  ctx.strokeStyle = `rgba(255,220,130,${(0.55 + pulse * 0.35).toFixed(3)})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 2, 22 + pulse * 3, 10 + pulse * 1.5, 0, 0, 6.283); ctx.stroke();

  ctx.fillStyle = '#87969b';
  ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(-9, -46); ctx.lineTo(9, -46); ctx.lineTo(12, 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b6c3c6';
  ctx.beginPath(); ctx.moveTo(-9, -46); ctx.lineTo(0, -58); ctx.lineTo(9, -46); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5f7378';
  ctx.fillRect(-12, 2, 24, 6);

  // Glowing rune
  ctx.save();
  ctx.shadowColor = '#7be4ff';
  ctx.shadowBlur = 12 + pulse * 8;
  ctx.fillStyle = `rgba(155,238,255,${(0.75 + pulse * 0.25).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(0, -39); ctx.lineTo(5, -30); ctx.lineTo(0, -21); ctx.lineTo(-5, -30); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawSkyLight(ctx, w, h, tod, golden, night) {
  // Directional sunlight wash: warm at golden hour, cool at dawn, blue at night.
  const dawn = clamp(smoothstep(0.18, 0.26, tod) * (1 - smoothstep(0.35, 0.45, tod)), 0, 1);
  const g = ctx.createLinearGradient(w * 0.85, 0, w * 0.1, h);
  if (night > 0.35) {
    g.addColorStop(0, `rgba(110,150,235,${(0.10 * night).toFixed(3)})`);
    g.addColorStop(1, 'rgba(10,20,55,0)');
  } else if (golden > 0.05) {
    g.addColorStop(0, `rgba(255,206,124,${(0.16 * golden).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(255,170,90,${(0.06 * golden).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,170,90,0)');
  } else if (dawn > 0.05) {
    g.addColorStop(0, `rgba(255,188,178,${(0.11 * dawn).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,188,178,0)');
  } else {
    g.addColorStop(0, 'rgba(255,248,215,0.08)');
    g.addColorStop(1, 'rgba(255,248,215,0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawQuestArrow(ctx, state, zoom) {
  const p = state.player;
  const target = getQuestTarget(state.quest, state.world, p.x, p.y);
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 170) return;
  const a = Math.atan2(dy, dx);
  const r = 52 / zoom;
  const pulse = 1 + 0.1 * Math.sin(state.time * 4);
  ctx.save();
  ctx.translate(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r - 12 / zoom);
  ctx.rotate(a);
  ctx.scale(pulse / zoom, pulse / zoom);
  ctx.shadowColor = 'rgba(255,196,80,0.9)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffd55e';
  ctx.strokeStyle = '#5b3412';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(13, 0); ctx.lineTo(-7, -9); ctx.lineTo(-3, 0); ctx.lineTo(-7, 9); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function drawTitleHero(ctx, w, h, state) {
  const t = state.time;
  const horizon = h * 0.56;
  ctx.save();

  // Sky gradient, feathering into the live golden-hour world below the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.9);
  sky.addColorStop(0, 'rgba(16,24,54,0.96)');
  sky.addColorStop(0.26, 'rgba(52,49,96,0.94)');
  sky.addColorStop(0.48, 'rgba(158,86,92,0.90)');
  sky.addColorStop(0.66, 'rgba(244,158,86,0.76)');
  sky.addColorStop(0.82, 'rgba(255,210,130,0.28)');
  sky.addColorStop(1, 'rgba(255,210,130,0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.9);

  // Low sun and warm halo
  const sx = w * 0.74, sy = horizon * 0.74;
  const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, Math.min(w, h) * 0.34);
  halo.addColorStop(0, 'rgba(255,246,205,0.92)');
  halo.addColorStop(0.14, 'rgba(255,212,130,0.55)');
  halo.addColorStop(0.45, 'rgba(255,145,75,0.20)');
  halo.addColorStop(1, 'rgba(255,145,75,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(sx, sy, Math.min(w, h) * 0.34, 0, 6.283); ctx.fill();
  ctx.fillStyle = 'rgba(255,244,205,0.9)';
  ctx.beginPath(); ctx.arc(sx, sy, Math.min(w, h) * 0.052, 0, 6.283); ctx.fill();

  // Layered mountain ridges with snowy highlights
  const ridge = (baseY, amp, color, seed, snow) => {
    ctx.beginPath();
    ctx.moveTo(0, horizon + 90);
    for (let x = 0; x <= w; x += 14) {
      const u = x / w;
      const y = baseY
        - Math.sin(u * Math.PI * (2.3 + seed) + seed) * amp
        - Math.sin(u * Math.PI * (5.5 + seed * 2) + seed * 3) * amp * 0.36
        - Math.cos(u * Math.PI * 9 + seed) * amp * 0.12;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, horizon + 90);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (snow) {
      ctx.save(); ctx.clip();
      const sg = ctx.createLinearGradient(0, baseY - amp * 1.3, 0, baseY + 8);
      sg.addColorStop(0, 'rgba(240,248,255,0.55)');
      sg.addColorStop(0.55, 'rgba(210,232,245,0.12)');
      sg.addColorStop(1, 'rgba(210,232,245,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, baseY - amp * 1.5, w, amp * 1.6);
      ctx.restore();
    }
  };
  ridge(horizon * 0.80, h * 0.11, 'rgba(92,84,132,0.72)', 1.2, true);
  ridge(horizon * 0.96, h * 0.10, 'rgba(49,58,94,0.82)', 2.6, true);
  ridge(horizon * 1.12, h * 0.075, 'rgba(28,43,62,0.80)', 4.1, false);

  // Silhouetted pine forests framing the left and right edges
  const pine = (x, y, s, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(x - 2 * s, y - 8 * s, 4 * s, 10 * s);
    for (let i = 0; i < 3; i++) {
      const ww = (17 - i * 4) * s;
      const top = y - (20 + i * 14) * s;
      const bot = y - (6 + i * 10) * s;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - ww, bot); ctx.lineTo(x + ww, bot); ctx.closePath(); ctx.fill();
    }
  };
  for (let i = 0; i < 16; i++) {
    const u = i / 15;
    const edge = i < 8 ? u * w * 0.24 : w - (1 - u) * w * 0.24;
    const s = 0.85 + (i % 4) * 0.28;
    pine(edge, horizon * (1.05 + (i % 3) * 0.045), s, 'rgba(18,32,42,0.82)');
  }

  // Warm mist band along the horizon
  const mist = ctx.createLinearGradient(0, horizon * 0.92, 0, horizon * 1.45);
  mist.addColorStop(0, 'rgba(255,198,132,0)');
  mist.addColorStop(0.45, 'rgba(255,197,128,0.22)');
  mist.addColorStop(1, 'rgba(255,197,128,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, horizon * 0.92, w, horizon * 0.55);

  // Drifting ember motes
  for (let i = 0; i < 24; i++) {
    const mx = ((i * 137.3 + t * (8 + (i % 5) * 3)) % (w + 60)) - 30;
    const my = ((i * 79.7 - t * (10 + (i % 4) * 4)) % (h * 0.85) + h * 0.85) % (h * 0.85);
    const r = 1.2 + (i % 3) * 0.7;
    ctx.fillStyle = `rgba(255,${200 + (i % 3) * 15},120,${(0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + i))).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(mx, my, r, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}
