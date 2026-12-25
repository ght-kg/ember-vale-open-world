// Ember Vale — world constants, palette, landmarks, roads and quest definitions.
// All coordinates are world units on one continuous 3400 x 2500 map.

export const WORLD = { width: 3400, height: 2500 };

export const PALETTE = {
  meadow:      '#7ab85c',
  meadowLight: '#96cb6a',
  meadowDark:  '#5e9b4b',
  forest:      '#3f7d4b',
  forestLight: '#579457',
  forestDark:  '#2d603e',
  desert:      '#e3b45e',
  desertLight: '#f1cb7c',
  desertDark:  '#c99347',
  snow:        '#dbe9f0',
  snowLight:   '#f3f8fb',
  snowDark:    '#afc9d8',
  beach:       '#edd29b',
  water:       '#3e8fb8',
  waterDeep:   '#2a6f99',
  waterLight:  '#6bb7d2',
  road:        '#c59a62',
  roadEdge:    '#996f43',
  roofRed:     '#b8493c',
  roofBlue:    '#486885',
  roofGold:    '#d08b3e',
  wood:        '#8a5e3b',
  stone:       '#9aa3a8',
  ember:       '#ff8d33',
  emberBright: '#ffd36a',
};

// The river runs out of the northern peaks into Mirrorlake, then down to the sea.
export const RIVER = [
  [1930, 180], [1990, 320], [2070, 470], [2170, 620], [2260, 740],
  [2160, 1060], [2000, 1160], [1840, 1280], [1720, 1400], [1680, 1530],
  [1720, 1660], [1820, 1800], [1940, 1950], [2020, 2100], [2060, 2260],
];
export const RIVER_WIDTH = 86;

export const LAKE = { x: 2350, y: 950, rx: 330, ry: 235 };

// Dirt roads connecting every place in the vale.
export const ROADS = [
  // Hearthwick -> Old Windmill -> Hearthwick Bridge -> Sunscorch Ruins
  [[980, 1380], [1180, 1340], [1370, 1280], [1550, 1340], [1720, 1400], [1960, 1460], [2280, 1550], [2580, 1620], [2880, 1720]],
  // Hearthwick -> Ember Spire ascent
  [[980, 1380], [1080, 1180], [1180, 1000], [1280, 880], [1350, 760]],
  // Ember Spire -> Frost Gate
  [[1350, 760], [1520, 600], [1680, 450], [1750, 320]],
  // Hearthwick -> Harbor Bridge -> Harbor of Cinders
  [[980, 1380], [1120, 1560], [1360, 1720], [1600, 1840], [1820, 1900], [1940, 1950], [2050, 2090], [2050, 2190]],
  // Frost Gate road -> north shore of Mirrorlake -> Sunken Bell causeway
  [[1680, 450], [1980, 540], [2250, 700], [2340, 780], [2380, 960]],
  // Hearthwick -> Pinewood Hollow
  [[980, 1380], [760, 1240], [520, 1050], [360, 800]],
  // Harbor of Cinders -> Sunscorch Ruins coastal road
  [[2050, 2190], [2420, 2060], [2720, 1900], [2880, 1720]],
];

export const BRIDGES = [
  { x: 1720, y: 1400, angle: 0.32, length: 190, width: 76, name: 'Hearthwick Bridge' },
  { x: 1940, y: 1950, angle: 0.40, length: 190, width: 76, name: 'Harbor Bridge' },
  { x: 2360, y: 845, angle: 1.50, length: 235, width: 54, name: 'Bell Causeway', stone: true },
];

export const LANDMARKS = [
  { id: 'hearthwick', name: 'Hearthwick', sub: 'Starting Village', x: 980, y: 1380, radius: 260, kind: 'village', color: '#e36d54' },
  { id: 'windmill', name: 'Old Windmill', sub: 'Turning since the First Ember', x: 1370, y: 1220, radius: 130, kind: 'windmill', color: '#e8be6a' },
  { id: 'bridge', name: 'Hearthwick Bridge', sub: 'Span of the Ember River', x: 1720, y: 1400, radius: 120, kind: 'bridge', color: '#b98a5a' },
  { id: 'spire', name: 'Ember Spire', sub: 'Beacon of the Vale', x: 1350, y: 760, radius: 230, kind: 'spire', color: '#ff9b43' },
  { id: 'lake', name: 'Mirrorlake', sub: 'Still Water of the North', x: 2350, y: 950, radius: 340, kind: 'lake', color: '#66bdd9' },
  { id: 'bell', name: 'The Sunken Bell', sub: 'Resting in the Lake', x: 2380, y: 960, radius: 105, kind: 'bell', color: '#f0c968' },
  { id: 'frostgate', name: 'Frost Gate', sub: 'Pass into the White Peaks', x: 1750, y: 320, radius: 160, kind: 'gate', color: '#a8e0f0' },
  { id: 'ruins', name: 'Sunscorch Ruins', sub: 'Remnants of the Sand Kings', x: 2880, y: 1720, radius: 210, kind: 'ruins', color: '#e9b362' },
  { id: 'harbor', name: 'Harbor of Cinders', sub: 'Dock & Fishermen', x: 2050, y: 2190, radius: 200, kind: 'harbor', color: '#5fc0d6' },
  { id: 'pinewood', name: 'Pinewood Hollow', sub: 'Deep Green Shade', x: 520, y: 1050, radius: 220, kind: 'forest', color: '#4f9c5e' },
  { id: 'dunes', name: 'Whispering Dunes', sub: 'Golden Sands', x: 2960, y: 1150, radius: 240, kind: 'desert', color: '#f0c978' },
];

// Twelve ember shards hidden across the biomes. Step 3 only needs five.
export const SHARD_SPOTS = [
  [1180, 1040], [600, 1320], [420, 620], [920, 520],
  [1560, 520], [1960, 380], [2780, 620], [3170, 960],
  [2320, 1460], [3080, 1880], [1420, 1960], [2650, 2000],
];

// Three braziers along the ascent of the Ember Spire.
export const BRAZIER_SPOTS = [
  { x: 1230, y: 875, name: 'West Brazier' },
  { x: 1470, y: 875, name: 'East Brazier' },
  { x: 1350, y: 630, name: 'Summit Brazier' },
];

// Three waystone beacons along the opening roads — quick, visible early rewards.
export const WAYSTONE_SPOTS = [
  { x: 1160, y: 1320, name: 'Hearthwick Waystone' },
  { x: 1240, y: 1010, name: 'Spire Road Waystone' },
  { x: 1520, y: 1470, name: 'River Road Waystone' },
];

export const NPCS = [
  { id: 'maren', name: 'Elder Maren', x: 1010, y: 1310, color: '#b45a72', role: 'elder' },
  { id: 'bram', name: 'Keeper Bram', x: 2065, y: 2145, color: '#3f7d9b', role: 'harbor' },
  { id: 'tova', name: 'Tova the Miller', x: 1410, y: 1270, color: '#d49143', role: 'miller' },
  { id: 'sera', name: 'Sera the Scout', x: 1680, y: 470, color: '#6a8bbd', role: 'scout' },
  { id: 'rashid', name: 'Rashid the Relic Hunter', x: 2820, y: 1690, color: '#a46b9b', role: 'relic' },
];

export const QUEST_STEPS = [
  {
    title: 'Lantern Oil for the Harbor',
    short: 'Deliver the oil to Keeper Bram',
    desc: 'Elder Maren sent you south with a flask of lantern oil. Find Keeper Bram at the harbor dock.',
    target: { x: 2065, y: 2145 },
    targetName: 'Harbor of Cinders',
    goal: 1,
  },
  {
    title: 'The Sunken Bell',
    short: 'Ring the sunken bell in Mirrorlake',
    desc: 'Bram says the bell beneath the lake wakes the old road. Follow the stone causeway to the island.',
    target: { x: 2380, y: 960 },
    targetName: 'The Sunken Bell',
    goal: 1,
  },
  {
    title: 'Gather the Ember Shards',
    short: 'Collect 5 ember shards',
    desc: 'Golden shards lie scattered across the vale, from the pine woods to the dunes. Approach and collect them.',
    target: { x: 1180, y: 1040 },
    targetName: 'Ember Shards',
    goal: 5,
  },
  {
    title: 'Kindle the Three Braziers',
    short: 'Light 3 braziers on the Spire hill',
    desc: 'With ember fire in hand, climb to the Ember Spire and kindle the three braziers along its ascent.',
    target: { x: 1230, y: 875 },
    targetName: 'Spire Braziers',
    goal: 3,
  },
  {
    title: 'Awaken the Ember Spire',
    short: 'Climb and light the Ember Spire',
    desc: 'The vale is waiting. Stand before the Spire and pass the ember into its ancient flame.',
    target: { x: 1350, y: 760 },
    targetName: 'Ember Spire',
    goal: 1,
  },
];

export const CART_START = { x: 1135, y: 1410 };
export const SPAWN = { x: 1030, y: 1370 };

export const DAY_LENGTH = 260; // seconds for a full day-night cycle
