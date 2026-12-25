// Readable HUD: quest panel, compass, terrain minimap, vitals, dialogue,
// full-screen world map and title / pause / help / win overlays.

import { WORLD, LANDMARKS } from './config.js';
import { getQuestTarget, questProgress, currentStep } from './quests.js';
import { clamp } from './random.js';
import { drawTitleHero } from './render.js';

const FONT_UI = '"Trebuchet MS", "Segoe UI", sans-serif';
const FONT_TITLE = 'Georgia, "Times New Roman", serif';

export function createHud() {
  return { draw(ctx, w, h, state) { drawHud(ctx, w, h, state); } };
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = '#0e1723', border = 'rgba(235,191,108,0.72)', r = 14) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function shadowText(ctx, text, x, y, color = '#fff', font = `bold 16px ${FONT_UI}`, align = 'left') {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(8,12,18,0.85)';
  ctx.fillText(text, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function wrapText(ctx, text, x, y, maxW, lineH, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineH;
}

function diamond(ctx, x, y, r, fill, stroke = '#4b2f12') {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.78, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.78, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function drawHud(ctx, w, h, state) {
  const mode = state.mode;
  if (mode === 'title') { drawTitle(ctx, w, h, state); return; }
  if (mode === 'map') { drawFullMap(ctx, w, h, state); return; }

  drawQuestPanel(ctx, w, h, state);
  drawCompass(ctx, w, h, state);
  drawMinimap(ctx, w, h, state);
  drawVitals(ctx, w, h, state);
  drawControlsHint(ctx, w, h, state);
  drawBanners(ctx, w, h, state);
  drawInteractionPrompt(ctx, w, h, state);

  if (state.dialogue) drawDialogue(ctx, w, h, state);
  if (mode === 'pause') drawCenteredOverlay(ctx, w, h, 'PAUSED', 'The vale waits for you', 'Press P or Esc to resume', '#ffd27a');
  if (mode === 'help') drawHelp(ctx, w, h);
  if (mode === 'win') drawWin(ctx, w, h, state);
  if (mode === 'dead') drawCenteredOverlay(ctx, w, h, 'THE EMBER FADES', 'You fell to the wandering sprites', 'Respawning in Hearthwick...', '#ff8b6b');
}

// ---- Main HUD widgets -----------------------------------------------------

function drawQuestPanel(ctx, w, h, state) {
  const x = 22, y = 20, pw = 400, ph = 142;
  panel(ctx, x, y, pw, ph, '#0d1622', 'rgba(240,192,104,0.85)', 14);
  ctx.fillStyle = 'rgba(240,192,104,0.14)';
  rr(ctx, x + 2, y + 2, pw - 4, 34, 12);
  ctx.fill();
  diamond(ctx, x + 22, y + 19, 7, '#ffb44d', null);
  const step = currentStep(state.quest);
  shadowText(ctx, `MAIN QUEST  ·  CHAPTER ${Math.min(state.quest.step + 1, 5)} / 5`, x + 38, y + 24, '#ffd88d', `bold 13px ${FONT_UI}`);
  rr(ctx, x + pw - 96, y + 8, 86, 22, 7);
  ctx.fillStyle = 'rgba(255,205,105,0.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,105,0.45)'; ctx.lineWidth = 1; ctx.stroke();
  shadowText(ctx, `★ ${state.quest.score}`, x + pw - 53, y + 23, '#ffe09a', `bold 12px ${FONT_UI}`, 'center');
  shadowText(ctx, step.title, x + 18, y + 56, '#ffffff', `bold 22px ${FONT_TITLE}`);
  shadowText(ctx, step.short, x + 18, y + 82, '#d4e2e8', `15px ${FONT_UI}`);

  const target = getQuestTarget(state.quest, state.world, state.player.x, state.player.y);
  const dist = Math.round(Math.hypot(target.x - state.player.x, target.y - state.player.y) / 10);
  const prog = questProgress(state.quest);
  const line = `→ ${target.name}   ·   ${dist}m${state.quest.step < 5 ? `   ·   ${prog.text}` : ''}`;
  shadowText(ctx, line, x + 18, y + 110, '#ffcb6b', `bold 15px ${FONT_UI}`);

  if (prog.goal > 1 && state.quest.step < 5) {
    const bx = x + 18, by = y + 122, bw = pw - 36;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(ctx, bx, by, bw, 7, 3); ctx.fill();
    ctx.fillStyle = '#ffae4a';
    rr(ctx, bx, by, bw * clamp(prog.current / prog.goal, 0, 1), 7, 3); ctx.fill();
  }
}

function drawCompass(ctx, w, h, state) {
  const cw = 400, x = w / 2 - cw / 2, y = 20, ch = 44;
  panel(ctx, x, y, cw, ch, '#0d1622', 'rgba(235,191,108,0.55)', 12);
  ctx.save();
  rr(ctx, x + 2, y + 2, cw - 4, ch - 4, 10);
  ctx.clip();
  const cx = w / 2;
  const heading = state.player.angle + Math.PI / 2; // 0 = facing north
  for (let deg = -180; deg < 180; deg += 22.5) {
    const a = deg * Math.PI / 180;
    const off = wrapAngle(a - heading);
    if (Math.abs(off) > Math.PI * 0.48) continue;
    const tx = cx + off * 210;
    ctx.strokeStyle = deg % 90 === 0 ? 'rgba(255,220,150,0.85)' : 'rgba(200,220,235,0.35)';
    ctx.lineWidth = deg % 90 === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(tx, y + ch - 10); ctx.lineTo(tx, y + ch - 3); ctx.stroke();
  }
  const cards = [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]];
  for (const [label, a] of cards) {
    const off = wrapAngle(a - heading);
    if (Math.abs(off) > Math.PI * 0.46) continue;
    shadowText(ctx, label, cx + off * 210, y + 28, label === 'N' ? '#ff9d5a' : '#e8eef0', `bold 17px ${FONT_TITLE}`, 'center');
  }
  // Quest bearing marker
  const target = getQuestTarget(state.quest, state.world, state.player.x, state.player.y);
  const qAngle = Math.atan2(target.y - state.player.y, target.x - state.player.x) + Math.PI / 2;
  const qOff = clamp(wrapAngle(qAngle - heading) * 210, -cw / 2 + 16, cw / 2 - 16);
  diamond(ctx, cx + qOff, y + 11, 7, '#ffd25e', '#8a4d17');
  ctx.restore();
  ctx.fillStyle = 'rgba(255,225,160,0.9)';
  ctx.beginPath(); ctx.moveTo(cx, y + ch - 3); ctx.lineTo(cx - 5, y + ch + 4); ctx.lineTo(cx + 5, y + ch + 4); ctx.closePath(); ctx.fill();
}

function drawMinimap(ctx, w, h, state) {
  const mw = 232, mh = 186;
  const x = w - mw - 22, y = 20;
  panel(ctx, x, y, mw, mh, '#0d1622', 'rgba(235,191,108,0.85)', 14);
  const ix = x + 8, iy = y + 28, iw = mw - 16, ih = mh - 36;
  ctx.save();
  rr(ctx, ix, iy, iw, ih, 8);
  ctx.clip();
  ctx.fillStyle = '#4b8e6b';
  ctx.fillRect(ix, iy, iw, ih);

  // Crop the terrain-coloured map around the player (radius ~ 680 world units).
  const viewW = 1360;
  const viewH = viewW * (ih / iw);
  const sx = clamp((state.player.x - viewW / 2) * (state.world.mapBase.width / WORLD.width), 0, state.world.mapBase.width - 1);
  const sy = clamp((state.player.y - viewH / 2) * (state.world.mapBase.height / WORLD.height), 0, state.world.mapBase.height - 1);
  const sw = Math.min(viewW * (state.world.mapBase.width / WORLD.width), state.world.mapBase.width - sx);
  const sh = Math.min(viewH * (state.world.mapBase.height / WORLD.height), state.world.mapBase.height - sy);
  ctx.drawImage(state.world.mapBase, sx, sy, sw, sh, ix, iy, iw, ih);

  const toMap = (wx, wy) => ({
    x: ix + (wx - (state.player.x - viewW / 2)) / viewW * iw,
    y: iy + (wy - (state.player.y - viewH / 2)) / viewH * ih,
  });

  // Dotted route to the quest marker
  const target = getQuestTarget(state.quest, state.world, state.player.x, state.player.y);
  const pp = toMap(state.player.x, state.player.y);
  const tp = toMap(target.x, target.y);
  drawDottedRoute(ctx, pp.x, pp.y, tp.x, tp.y, '#ffd76a', 2.5);

  for (const lm of LANDMARKS) {
    const p = toMap(lm.x, lm.y);
    if (p.x < ix - 6 || p.x > ix + iw + 6 || p.y < iy - 6 || p.y > iy + ih + 6) continue;
    ctx.fillStyle = lm.color;
    ctx.strokeStyle = '#1e2a30';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 6.283); ctx.fill(); ctx.stroke();
  }
  for (const ws of state.world.waystones) {
    if (ws.attuned) continue;
    const p = toMap(ws.x, ws.y);
    if (p.x < ix - 6 || p.x > ix + iw + 6 || p.y < iy - 6 || p.y > iy + ih + 6) continue;
    diamond(ctx, p.x, p.y, 4.5, '#9be8ff', '#1e3a48');
  }
  // Quest diamond
  const qx = clamp(tp.x, ix + 8, ix + iw - 8);
  const qy = clamp(tp.y, iy + 8, iy + ih - 8);
  const pulse = 1 + 0.18 * Math.sin(state.time * 5);
  diamond(ctx, qx, qy, 8 * pulse, '#ffd25e', '#7a4212');

  // Player view cone and arrow
  ctx.save();
  ctx.translate(pp.x, pp.y);
  ctx.rotate(state.player.angle + Math.PI / 2);
  const cone = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
  cone.addColorStop(0, 'rgba(255,240,190,0.32)');
  cone.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = cone;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 30, -Math.PI * 0.72, -Math.PI * 0.28); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1b2b36';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();

  shadowText(ctx, 'N', x + mw / 2, y + 18, '#ffd88d', `bold 12px ${FONT_TITLE}`, 'center');
  shadowText(ctx, state.player.riding ? 'RIDING CART · FAST' : 'ON FOOT', x + 12, y + 18, '#c8dae2', `bold 11px ${FONT_UI}`);
}

function drawDottedRoute(ctx, x0, y0, x1, y1, color, radius = 3) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const count = Math.max(1, Math.floor(dist / 16));
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    ctx.beginPath();
    ctx.arc(x0 + dx * t, y0 + dy * t, radius, 0, 6.283);
    ctx.fill();
  }
  ctx.restore();
}

function drawHeart(ctx, x, y, r, full) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.85);
  ctx.bezierCurveTo(-r * 1.35, -r * 0.15, -r * 0.75, -r * 1.15, 0, -r * 0.4);
  ctx.bezierCurveTo(r * 0.75, -r * 1.15, r * 1.35, -r * 0.15, 0, r * 0.85);
  ctx.closePath();
  ctx.fillStyle = full ? '#e94b4b' : 'rgba(60,42,45,0.85)';
  ctx.fill();
  ctx.strokeStyle = full ? '#ffd0b0' : '#7e6666';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  if (full) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.2, r * 0.13, -0.5, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}

function drawVitals(ctx, w, h, state) {
  const p = state.player;
  const x = 22, y = h - 146, pw = 302, ph = 124;
  panel(ctx, x, y, pw, ph, '#0d1622', 'rgba(235,191,108,0.7)', 14);

  for (let i = 0; i < p.maxHp; i++) drawHeart(ctx, x + 28 + i * 30, y + 26, 11, i < p.hp);
  // Level badge
  rr(ctx, x + pw - 66, y + 11, 52, 28, 8);
  ctx.fillStyle = 'rgba(255,180,70,0.22)'; ctx.fill();
  ctx.strokeStyle = '#ffbd63'; ctx.lineWidth = 1.5; ctx.stroke();
  shadowText(ctx, `LV ${p.level}`, x + pw - 40, y + 30, '#ffdd92', `bold 14px ${FONT_UI}`, 'center');

  // Stamina
  shadowText(ctx, 'STAMINA', x + 16, y + 56, '#b9d1dc', `bold 11px ${FONT_UI}`);
  drawBar(ctx, x + 82, y + 46, 200, 11, p.stamina / p.maxStamina, '#f5b44a', '#ffda8a');
  // XP
  shadowText(ctx, 'XP', x + 16, y + 82, '#b9d1dc', `bold 11px ${FONT_UI}`);
  drawBar(ctx, x + 82, y + 72, 200, 11, p.xp / p.xpNext, '#a97be0', '#d9bcff');
  // Collectibles
  diamond(ctx, x + 16, y + 96, 5, '#ffd25e', null);
  shadowText(ctx, `${state.quest.shards} / 12 shards`, x + 27, y + 100, '#ffe2a4', `bold 11px ${FONT_UI}`);
  diamond(ctx, x + 162, y + 96, 5, '#9be8ff', null);
  shadowText(ctx, `${state.quest.waystones} / ${state.world.waystones.length} waystones`, x + 173, y + 100, '#beefff', `bold 11px ${FONT_UI}`);
  shadowText(ctx, `SCORE  ${state.quest.score}`, x + 16, y + 116, '#c8dae2', `bold 11px ${FONT_UI}`);
}

function drawBar(ctx, x, y, w, h, frac, color, hi) {
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  rr(ctx, x, y, w, h, h / 2); ctx.fill();
  const fw = Math.max(2, w * clamp(frac, 0, 1));
  ctx.fillStyle = color;
  rr(ctx, x, y, fw, h, h / 2); ctx.fill();
  ctx.fillStyle = hi;
  rr(ctx, x + 2, y + 1, Math.max(1, fw - 4), Math.max(2, h * 0.35), h / 4); ctx.fill();
}

function drawControlsHint(ctx, w, h, state) {
  const txt = 'WASD Move   ·   Shift Sprint   ·   Space / Click Sword   ·   E Interact   ·   M Map   ·   H Help   ·   N Sound';
  ctx.save();
  ctx.globalAlpha = state.onboardingTimer > 0 ? 1 : 0.72;
  ctx.font = `bold 13px ${FONT_UI}`;
  const bw = Math.min(w - 40, ctx.measureText(txt).width + 36);
  const x = w / 2 - bw / 2, y = h - 38;
  panel(ctx, x, y, bw, 28, '#0d1622', 'rgba(210,190,140,0.4)', 14);
  shadowText(ctx, txt, w / 2, y + 19, '#e5edf0', `bold 13px ${FONT_UI}`, 'center');
  ctx.restore();
}

function drawBanners(ctx, w, h, state) {
  if (state.onboardingTimer > 0) {
    const a = clamp(Math.min(state.onboardingTimer / 1.2, 1), 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    const bw = Math.min(w - 60, 540), x = w / 2 - bw / 2, y = 74;
    panel(ctx, x, y, bw, 66, 'rgba(16,24,36,0.92)', 'rgba(255,205,105,0.9)', 12);
    diamond(ctx, x + 24, y + 22, 7, '#ffd25e', null);
    shadowText(ctx, 'FIRST OBJECTIVE', x + 40, y + 27, '#ffd88d', `bold 13px ${FONT_UI}`);
    shadowText(ctx, 'Talk to Elder Maren, then follow the golden arrow to the Harbor.',
      x + 22, y + 51, '#eef4f4', `bold 14px ${FONT_UI}`);
    ctx.restore();
  }
  if (state.combo > 1 && state.comboTimer > 0) {
    const a = clamp(state.comboTimer / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    const bx = w - 254, by = 218;
    panel(ctx, bx, by, 232, 42, '#2a1a10', 'rgba(255,175,75,0.9)', 10);
    shadowText(ctx, `${state.combo}x COMBO`, bx + 116, by + 28, '#ffd47a', `bold 20px ${FONT_TITLE}`, 'center');
    ctx.restore();
  }
  if (state.locationTimer > 0 && state.onboardingTimer <= 0) {
    const a = clamp(state.locationTimer / 0.8, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    const bw = 420, x = w / 2 - bw / 2, y = 86;
    panel(ctx, x, y, bw, 58, '#0e1622', 'rgba(240,195,105,0.7)', 12);
    shadowText(ctx, state.locationName, w / 2, y + 39, '#fff0cc', `bold 30px ${FONT_TITLE}`, 'center');
    ctx.restore();
  }
  if (state.discoveryTimer > 0) {
    const a = clamp(state.discoveryTimer / 0.8, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    const bw = 400, x = w / 2 - bw / 2, y = 156;
    panel(ctx, x, y, bw, 44, '#261c12', 'rgba(255,205,105,0.9)', 12);
    diamond(ctx, x + 26, y + 22, 8, '#ffd25e', null);
    shadowText(ctx, `DISCOVERED  ·  ${state.discoveryName}`, w / 2 + 8, y + 29, '#ffe5a6', `bold 17px ${FONT_UI}`, 'center');
    ctx.restore();
  }
  // Toasts
  let ty = h - 164;
  for (const t of state.toasts) {
    ctx.save();
    ctx.globalAlpha = clamp(t.life / 0.5, 0, 1);
    ctx.font = `bold 16px ${FONT_UI}`;
    const bw = Math.min(w - 80, ctx.measureText(t.text).width + 40);
    const x = w / 2 - bw / 2;
    panel(ctx, x, ty - 26, bw, 34, '#121c28', 'rgba(255,200,100,0.8)', 10);
    shadowText(ctx, t.text, w / 2, ty - 3, '#ffe7b0', `bold 16px ${FONT_UI}`, 'center');
    ctx.restore();
    ty -= 42;
  }
}

function drawInteractionPrompt(ctx, w, h, state) {
  if (!state.interaction || state.dialogue) return;
  const text = `[E]  ${state.interaction.label}`;
  ctx.font = `bold 16px ${FONT_UI}`;
  const bw = ctx.measureText(text).width + 34;
  const x = w / 2 - bw / 2, y = h - 88;
  panel(ctx, x, y, bw, 34, '#1c1610', 'rgba(255,205,110,0.9)', 10);
  shadowText(ctx, text, w / 2, y + 23, '#ffe4a0', `bold 16px ${FONT_UI}`, 'center');
}

function drawDialogue(ctx, w, h, state) {
  const d = state.dialogue;
  const dw = Math.min(w - 80, 760), dh = 162;
  const x = w / 2 - dw / 2, y = h - dh - 56;
  panel(ctx, x, y, dw, dh, '#101824', 'rgba(245,196,105,0.9)', 14);
  // Portrait badge
  ctx.save();
  ctx.beginPath(); ctx.arc(x + 48, y + 48, 26, 0, 6.283);
  ctx.fillStyle = d.color || '#c88b5a'; ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#f4d6ae';
  ctx.beginPath(); ctx.arc(x + 48, y + 42, 12, 0, 6.283); ctx.fill();
  ctx.restore();
  shadowText(ctx, d.name, x + 88, y + 34, '#ffd98a', `bold 20px ${FONT_TITLE}`);
  const line = d.lines[Math.min(d.index, d.lines.length - 1)] || '';
  const isAction = line.startsWith('[E]');
  wrapText(ctx, line.replace('[E] ', ''), x + 88, y + 66, dw - 120, 26, `${isAction ? 'bold ' : ''}17px ${FONT_UI}`,
    isAction ? '#ffe08a' : '#eef2f0');
  shadowText(ctx, `E / Space  ${d.index < d.lines.length - 1 ? '·  Continue' : '·  Close'}`,
    x + dw - 20, y + dh - 16, '#b8c9d4', `bold 13px ${FONT_UI}`, 'right');
}

// ---- Full-screen map ------------------------------------------------------

function drawFullMap(ctx, w, h, state) {
  ctx.fillStyle = 'rgba(7,13,22,0.82)';
  ctx.fillRect(0, 0, w, h);
  shadowText(ctx, 'EMBER VALE', w / 2, 58, '#ffe2a0', `bold 42px ${FONT_TITLE}`, 'center');
  shadowText(ctx, 'WORLD MAP  ·  FIRE AND FROST', w / 2, 82, '#b9cdd8', `bold 13px ${FONT_UI}`, 'center');

  const maxW = Math.min(w - 120, 1020);
  const maxH = Math.min(h - 190, 590);
  const aspect = WORLD.width / WORLD.height;
  const mw = Math.min(maxW, maxH * aspect);
  const mh = mw / aspect;
  const mx = w / 2 - mw / 2 - 60;
  const my = 100 + (maxH - mh) / 2;
  const sx = mw / WORLD.width;
  const sy = mh / WORLD.height;
  const toMap = (wx, wy) => ({ x: mx + wx * sx, y: my + wy * sy });

  panel(ctx, mx - 8, my - 8, mw + 16, mh + 16, '#101c28', 'rgba(245,196,105,0.9)', 12);
  ctx.save();
  rr(ctx, mx, my, mw, mh, 6);
  ctx.clip();
  ctx.drawImage(state.world.mapBase, mx, my, mw, mh);

  const target = getQuestTarget(state.quest, state.world, state.player.x, state.player.y);
  const pp = toMap(state.player.x, state.player.y);
  const tp = toMap(target.x, target.y);

  // Landmark labels
  for (const lm of LANDMARKS) {
    const p = toMap(lm.x, lm.y);
    const discovered = state.quest.discoveries.has(lm.id);
    ctx.fillStyle = discovered ? lm.color : 'rgba(240,235,215,0.75)';
    ctx.strokeStyle = 'rgba(16,22,28,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 6.283); ctx.fill(); ctx.stroke();
    const lx = lm.id === 'lake' ? p.x - 68 : p.x;
    const ly = lm.id === 'lake' ? p.y - 46 : p.y - 11;
    if (Math.hypot(lx - tp.x, ly - tp.y) < 48) continue;
    ctx.font = `bold 13px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(14,22,30,0.92)';
    ctx.strokeText(lm.name, lx, ly);
    ctx.fillStyle = discovered ? '#fff4d8' : '#d8e2e6';
    ctx.fillText(lm.name, lx, ly);
  }

  for (const ws of state.world.waystones) {
    if (ws.attuned) continue;
    const p = toMap(ws.x, ws.y);
    diamond(ctx, p.x, p.y, 5, '#9be8ff', '#1d3d4d');
  }

  // Dotted route to the quest marker
  drawDottedRoute(ctx, pp.x, pp.y, tp.x, tp.y, '#ffdc74', 3.5);

  // Quest marker
  const pulse = 1 + 0.16 * Math.sin(state.time * 5);
  diamond(ctx, tp.x, tp.y, 12 * pulse, '#ffd25e', '#7a4212');
  ctx.font = `bold 13px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(14,22,30,0.95)';
  ctx.strokeText(target.name, tp.x, tp.y + 26);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(target.name, tp.x, tp.y + 26);

  // Player arrow
  ctx.save();
  ctx.translate(pp.x, pp.y);
  ctx.rotate(state.player.angle + Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1b2b36';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(9, 10); ctx.lineTo(0, 4); ctx.lineTo(-9, 10); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();

  // Legend
  const lx = mx + mw + 26, ly = my + 8, lw = Math.min(230, w - lx - 20);
  if (lw > 140) {
    panel(ctx, lx, ly, lw, 280, '#0d1622', 'rgba(235,191,108,0.7)', 12);
    shadowText(ctx, 'LEGEND', lx + 16, ly + 30, '#ffd88d', `bold 17px ${FONT_TITLE}`);
    const entries = [
      ['#7ab85c', 'Emerald Meadow'], ['#3f7d4b', 'Pine Forest'], ['#e3b45e', 'Sunscorch Dunes'],
      ['#dbe9f0', 'Snowy Peaks'], ['#3e8fb8', 'Lake & River'], ['#c59a62', 'Dirt Roads'],
    ];
    entries.forEach(([col, label], i) => {
      const yy = ly + 56 + i * 26;
      ctx.fillStyle = col;
      rr(ctx, lx + 16, yy - 11, 18, 14, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1; ctx.stroke();
      shadowText(ctx, label, lx + 44, yy, '#e4eef2', `13px ${FONT_UI}`);
    });
    diamond(ctx, lx + 25, ly + 224, 7, '#ffd25e', '#7a4212');
    shadowText(ctx, 'Quest Objective', lx + 44, ly + 229, '#ffe4a0', `bold 13px ${FONT_UI}`);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(lx + 25, ly + 244); ctx.lineTo(lx + 31, ly + 258); ctx.lineTo(lx + 25, ly + 254); ctx.lineTo(lx + 19, ly + 258); ctx.closePath(); ctx.fill();
    shadowText(ctx, 'You are here', lx + 44, ly + 258, '#e4eef2', `13px ${FONT_UI}`);
  }
  shadowText(ctx, 'Press M or Esc to close   ·   Scroll wheel to zoom the world', w / 2, h - 26, '#c7d6de', `bold 14px ${FONT_UI}`, 'center');
}

// ---- Screens --------------------------------------------------------------

function drawTitle(ctx, w, h, state) {
  drawTitleHero(ctx, w, h, state);

  // Glowing hero title
  const titleY = h * 0.30;
  const titleSize = Math.min(96, w * 0.09);
  const g = ctx.createLinearGradient(0, titleY - titleSize, 0, titleY + 14);
  g.addColorStop(0, '#fff8df');
  g.addColorStop(0.5, '#ffd07a');
  g.addColorStop(1, '#e87b3c');
  ctx.save();
  ctx.font = `bold ${titleSize}px ${FONT_TITLE}`;
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(255,158,64,0.85)';
  ctx.shadowBlur = 32;
  ctx.fillStyle = 'rgba(20,12,18,0.55)';
  ctx.fillText('EMBER VALE', w / 2 + 2, titleY + 3);
  ctx.shadowBlur = 24;
  ctx.fillStyle = g;
  ctx.fillText('EMBER VALE', w / 2, titleY);
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,242,205,0.75)';
  ctx.strokeText('EMBER VALE', w / 2, titleY);
  ctx.restore();
  shadowText(ctx, '✦  AN OPEN WORLD OF FIRE AND FROST  ✦', w / 2, titleY + 38, '#ffe3ad', `bold 16px ${FONT_UI}`, 'center');

  // Play button with pulsing ember glow
  const bw = 270, bh = 62, bx = w / 2 - bw / 2, by = h * 0.53;
  const mouse = state.mouse;
  const hover = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + bh;
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.5);
  ctx.save();
  ctx.shadowColor = 'rgba(255,150,55,0.9)';
  ctx.shadowBlur = 18 + pulse * 16;
  const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
  bg.addColorStop(0, hover ? '#ffb35c' : '#f09442');
  bg.addColorStop(1, hover ? '#df6b2b' : '#c85b27');
  panel(ctx, bx, by, bw, bh, bg, '#ffe0a0', 16);
  ctx.restore();
  shadowText(ctx, '▶  PLAY', w / 2, by + 41, '#fff8e2', `bold 30px ${FONT_TITLE}`, 'center');

  // Controls panel
  const cx = w / 2 - 250, cy = by + 86;
  panel(ctx, cx, cy, 500, 118, 'rgba(12,20,32,0.88)', 'rgba(235,191,108,0.65)', 12);
  shadowText(ctx, 'WASD / Arrows  Move      Shift  Sprint      Mouse  Aim', cx + 24, cy + 30, '#e0ecef', `14px ${FONT_UI}`);
  shadowText(ctx, 'Space / Click  Sword      E  Interact, Talk, Ride', cx + 24, cy + 56, '#e0ecef', `14px ${FONT_UI}`);
  shadowText(ctx, 'M  World Map      H  Help      P / Esc  Pause      N  Sound', cx + 24, cy + 82, '#e0ecef', `14px ${FONT_UI}`);
  shadowText(ctx, 'Follow the golden diamond to your first quest  ·  Press Enter or click Play',
    w / 2, cy + 146, '#ffd88d', `bold 15px ${FONT_UI}`, 'center');
}

function drawCenteredOverlay(ctx, w, h, title, sub, hint, color) {
  ctx.fillStyle = 'rgba(8,14,24,0.72)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 280, h / 2 - 100, 560, 200, '#0f1824', 'rgba(240,192,104,0.8)', 16);
  shadowText(ctx, title, w / 2, h / 2 - 36, color, `bold 42px ${FONT_TITLE}`, 'center');
  shadowText(ctx, sub, w / 2, h / 2 + 6, '#e2ecef', `18px ${FONT_UI}`, 'center');
  shadowText(ctx, hint, w / 2, h / 2 + 62, '#ffd88d', `bold 15px ${FONT_UI}`, 'center');
}

function drawHelp(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,14,24,0.76)';
  ctx.fillRect(0, 0, w, h);
  const pw = 620, ph = 390, x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, '#0f1824', 'rgba(240,192,104,0.85)', 16);
  shadowText(ctx, 'HOW TO PLAY', w / 2, y + 46, '#ffe2a0', `bold 34px ${FONT_TITLE}`, 'center');
  const rows = [
    ['WASD / Arrows', 'Walk across the vale'],
    ['Shift', 'Sprint (uses stamina)'],
    ['Mouse', 'Aim your sword'],
    ['Space / Left Click', 'Swing sword at ember sprites'],
    ['E', 'Talk, read signs, ring bell, light braziers, ride cart'],
    ['M', 'Open the full world map'],
    ['H or ?', 'Toggle this help'],
    ['P or Esc', 'Pause'],
    ['N', 'Toggle ambient sound'],
    ['Mouse Wheel', 'Zoom in / out'],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 92 + i * 26;
    shadowText(ctx, k, x + 34, ry, '#ffd88d', `bold 14px ${FONT_UI}`);
    shadowText(ctx, v, x + 218, ry, '#e2ecef', `14px ${FONT_UI}`);
  });
  shadowText(ctx, 'Press H or Esc to close', w / 2, y + ph - 18, '#b8c9d4', `bold 13px ${FONT_UI}`, 'center');
}

function drawWin(ctx, w, h, state) {
  ctx.fillStyle = 'rgba(12,16,24,0.66)';
  ctx.fillRect(0, 0, w, h);
  const pw = 600, ph = 380, x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, '#121a26', 'rgba(255,203,105,0.95)', 18);
  diamond(ctx, w / 2, y + 50, 16, '#ffc65e', '#8a4d17');
  shadowText(ctx, 'THE SPIRE IS LIT', w / 2, y + 104, '#ffe6a8', `bold 44px ${FONT_TITLE}`, 'center');
  shadowText(ctx, 'Fire returns to Ember Vale. The roads are yours to roam.', w / 2, y + 138, '#e4edf0', `16px ${FONT_UI}`, 'center');
  const mins = Math.floor(state.quest.elapsed / 60);
  const secs = Math.floor(state.quest.elapsed % 60);
  const stats = [
    ['TIME', `${mins}:${String(secs).padStart(2, '0')}`],
    ['SHARDS', `${state.quest.shards} / 12`],
    ['WAYSTONES', `${state.quest.waystones} / ${state.world.waystones.length}`],
    ['DISCOVERIES', `${state.quest.discoveries.size} / ${LANDMARKS.length}`],
    ['LEVEL', `${state.player.level}`],
    ['SCORE', `${state.quest.score}`],
  ];
  stats.forEach(([label, val], i) => {
    const sx = x + 29 + i * 92;
    rr(ctx, sx, y + 170, 82, 88, 10);
    ctx.fillStyle = 'rgba(255,205,110,0.10)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,110,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    shadowText(ctx, val, sx + 41, y + 215, '#ffdc8d', `bold 21px ${FONT_TITLE}`, 'center');
    shadowText(ctx, label, sx + 41, y + 240, '#b9cdd8', `bold 9px ${FONT_UI}`, 'center');
  });
  panel(ctx, w / 2 - 140, y + 288, 280, 52, '#e47c34', '#ffd88d', 12);
  shadowText(ctx, 'CONTINUE FREE ROAM', w / 2, y + 321, '#fff6db', `bold 18px ${FONT_UI}`, 'center');
}
