// Five-step main quest chain, NPC dialogue and nearby interaction lookup.

import { QUEST_STEPS, LANDMARKS } from './config.js';

export function createQuestState() {
  return {
    step: 0,
    shards: 0,
    braziersLit: 0,
    oilDelivered: false,
    bellRung: false,
    spireLit: false,
    discoveries: new Set(),
    elapsed: 0,
    defeated: 0,
  };
}

export function currentStep(quest) {
  return QUEST_STEPS[Math.min(quest.step, QUEST_STEPS.length - 1)];
}

export function questProgress(quest) {
  const step = currentStep(quest);
  if (quest.step >= QUEST_STEPS.length) return { current: 5, goal: 5, text: 'Complete' };
  let current = 0;
  if (quest.step === 0) current = quest.oilDelivered ? 1 : 0;
  else if (quest.step === 1) current = quest.bellRung ? 1 : 0;
  else if (quest.step === 2) current = quest.shards;
  else if (quest.step === 3) current = quest.braziersLit;
  else if (quest.step === 4) current = quest.spireLit ? 1 : 0;
  return { current, goal: step.goal, text: `${current} / ${step.goal}` };
}

// Dynamic quest marker: nearest uncollected shard or unlit brazier, otherwise the step target.
export function getQuestTarget(quest, world, px, py) {
  if (quest.step >= QUEST_STEPS.length) return { x: 1350, y: 760, name: 'Ember Spire', done: true };
  if (quest.step === 2) {
    let best = null;
    let bestD = Infinity;
    for (const s of world.shards) {
      if (s.collected) continue;
      const d = Math.hypot(s.x - px, s.y - py);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (best) return { x: best.x, y: best.y, name: 'Ember Shard', done: false };
  }
  if (quest.step === 3) {
    let best = null;
    let bestD = Infinity;
    for (const b of world.braziers) {
      if (b.lit) continue;
      const d = Math.hypot(b.x - px, b.y - py);
      if (d < bestD) { bestD = d; best = b; }
    }
    if (best) return { x: best.x, y: best.y, name: best.name, done: false };
  }
  const s = currentStep(quest);
  return { x: s.target.x, y: s.target.y, name: s.targetName, done: false };
}

export function dialogueForNpc(npc, quest) {
  const lines = [];
  let action = null;
  if (npc.id === 'maren') {
    lines.push('The Ember Spire has slept since the long winter, traveler. Only an ember-kindled flame will wake it.');
    if (quest.step === 0) lines.push('Take this flask of lantern oil south to Keeper Bram at the Harbor of Cinders. The road follows the river.');
    else if (quest.step === 1) lines.push('Bram knows the old water-road. Seek the sunken bell in Mirrorlake, beyond the north causeway.');
    else if (quest.step === 2) lines.push('Five ember shards will steady your hand. They glitter in the woods, the dunes and the white peaks.');
    else if (quest.step === 3) lines.push('Three braziers stand upon the Spire hill. Kindle each one with the fire you carry.');
    else if (quest.step === 4) lines.push('Climb to the Spire at last. The whole vale is watching you.');
    else lines.push('You have brought the fire back to Ember Vale. Wander freely, hero — the roads are yours.');
  } else if (npc.id === 'bram') {
    lines.push('Ah, the oil from Hearthwick! Our harbor lamps have been dark for a week.');
    if (quest.step === 0) {
      lines.push('[E] Deliver the lantern oil to Keeper Bram');
      action = 'deliverOil';
    } else if (quest.step === 1) {
      lines.push('To open the old road, ring the Sunken Bell on its island in Mirrorlake. Follow the stone causeway north-east of the Spire.');
    } else {
      lines.push('The tide is kind and the lamps are bright. Safe travels across the vale.');
    }
  } else if (npc.id === 'tova') {
    lines.push('Wind turns my mill day and night. Hear that creak? That is the sound of a living valley.');
    lines.push('Careful on the roads after dark — ember sprites drift out of the ruins when the sun dips.');
  } else if (npc.id === 'sera') {
    lines.push('From the Frost Gate you can see the whole vale: green fields, golden sand, and the blue heart of Mirrorlake.');
    lines.push('I have counted twelve ember shards hidden out there. You only need five to wake the Spire.');
  } else if (npc.id === 'rashid') {
    lines.push('These ruins belonged to the Sand Kings. They say the bell beneath the lake was forged in the same fire as the Spire.');
    lines.push('Watch for ember sprites among the columns; they guard the old embers jealously.');
  }
  return { name: npc.name, color: npc.color, lines, action };
}

export function findInteraction(world, quest, x, y, riding) {
  let best = null;
  let bestD = Infinity;
  function consider(kind, ref, ox, oy, maxDist, label) {
    const d = Math.hypot(x - ox, y - oy);
    if (d <= maxDist && d < bestD) {
      bestD = d;
      best = { kind, ref, x: ox, y: oy, label };
    }
  }
  for (const npc of world.npcs) consider('npc', npc, npc.x, npc.y, 82, `Talk to ${npc.name}`);
  if (quest.step === 1) consider('bell', null, 2380, 960, 105, 'Ring the Sunken Bell');
  for (const b of world.braziers) if (!b.lit) consider('brazier', b, b.x, b.y, 78, `Light ${b.name}`);
  if (quest.step === 4) consider('spire', null, 1350, 760, 118, 'Light the Ember Spire');
  if (!riding) consider('cart', world.cart, world.cart.x, world.cart.y, 90, 'Ride the horse cart');
  else consider('dismount', world.cart, x, y, 10, 'Dismount the cart');
  for (const s of world.signs) consider('sign', s, s.x, s.y, 72, 'Read sign');
  return best;
}

export function checkDiscoveries(world, quest, x, y, onDiscover) {
  for (const lm of LANDMARKS) {
    if (quest.discoveries.has(lm.id)) continue;
    if (Math.hypot(x - lm.x, y - lm.y) <= lm.radius) {
      quest.discoveries.add(lm.id);
      if (onDiscover) onDiscover(lm);
    }
  }
}

export function regionNameAt(x, y) {
  if (Math.hypot(x - 980, y - 1380) < 270) return 'Hearthwick';
  if (Math.hypot(x - 2050, y - 2160) < 220) return 'Harbor of Cinders';
  if (Math.hypot(x - 1350, y - 760) < 240) return 'Ember Spire Hill';
  if (Math.hypot(x - 2880, y - 1720) < 210) return 'Sunscorch Ruins';
  if (Math.hypot(x - 2380, y - 960) < 300) return 'Mirrorlake';
  if (y < 540) return 'The White Peaks';
  if (x > 2260 && y > 950 && y < 2200) return 'Sunscorch Dunes';
  if (x < 1050 && y < 1650) return 'Pinewood Forest';
  return 'Emerald Meadow';
}
