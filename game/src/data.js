// data.js — every static definition in Emberfall Banner: terrain, unit classes,
// abilities and the three campaign maps. Pure data, no logic, so balance tweaks
// never touch the engine files.

export const COLS = 11;
export const ROWS = 8;
export const TILE = 72;

// Terrain kinds. `cost` is movement points to enter (Infinity = impassable).
// `evade` subtracts from an attacker's hit chance; `def` subtracts damage taken.
export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, evade: 0, def: 0, blurb: 'Open ground. No cover.' },
  'r': { name: 'Dusk Road', cost: 1, evade: 0, def: 0, blurb: 'The old lantern road.' },
  'f': { name: 'Pinewood', cost: 2, evade: 20, def: 1, blurb: '+20 evade, +1 defence. Slow to cross.' },
  'h': { name: 'Cinder Hill', cost: 2, evade: 10, def: 1, blurb: '+10 evade, +1 defence. Bows shoot +1 range from here.' },
  'w': { name: 'Blackwater', cost: Infinity, evade: 0, def: 0, blurb: 'Impassable. Knocked-in units take 6 damage and wash to the bank.' },
  'F': { name: 'Lantern Fort', cost: 1, evade: 15, def: 2, heal: 4, blurb: '+15 evade, +2 defence, heals 4 at turn start.' },
  'b': { name: 'Stone Bridge', cost: 1, evade: 0, def: 0, blurb: 'A narrow crossing. Hold it.' },
  's': { name: 'Ash Shrine', cost: 1, evade: 10, def: 1, blurb: 'Old wards: +10 evade, +1 defence.' },
};

// Abilities: one per class, on a cooldown, designed to combo across classes.
export const ABILITIES = {
  bulwark: {
    name: 'Bulwark Oath', cooldown: 3, target: 'ally', range: 1,
    blurb: 'Shield an adjacent ally for 8. The Warden takes the next hit meant for them.',
  },
  skewer: {
    name: 'Skewer Line', cooldown: 3, target: 'line', range: 2,
    blurb: 'Strike every enemy in a straight line of 2 tiles for weapon damage.',
  },
  emberrain: {
    name: 'Ember Rain', cooldown: 4, target: 'tile', range: 3, radius: 1,
    blurb: 'Rain fire on a 3×3 area: 5 damage and Burning to every enemy caught.',
  },
  dawnmend: {
    name: 'Dawn Mend', cooldown: 3, target: 'ally', range: 3,
    blurb: 'Restore 12 HP to an ally and cleanse Burning and Slow.',
  },
  runehammer: {
    name: 'Runehammer', cooldown: 2, target: 'enemy', range: 1,
    blurb: 'Blast an adjacent enemy back 2 tiles. Walls and water punish the landing.',
  },
  markshot: {
    name: 'Lantern Mark', cooldown: 2, target: 'enemy', range: 3,
    blurb: 'Mark an enemy: allies deal +4 damage to it until your next turn.',
  },
};

// Unit classes. `range` is [min, max] Manhattan distance for the basic attack.
// `shape` picks the procedural silhouette drawn in render.js.
export const CLASSES = {
  warden: {
    name: 'Warden', shape: 'warden', hp: 34, atk: 10, def: 4, move: 4, range: [1, 1],
    hit: 90, crit: 5, ability: 'bulwark', color: '#e8b34b', accent: '#7a4a1f',
    role: 'Shield wall. Soaks hits, guards allies.',
  },
  lancer: {
    name: 'Lancer', shape: 'lancer', hp: 28, atk: 11, def: 2, move: 5, range: [1, 2],
    hit: 88, crit: 10, ability: 'skewer', color: '#4fc3a1', accent: '#14532d',
    role: 'Reach 2 spear. Strikes over the front line.',
  },
  archer: {
    name: 'Pyre Archer', shape: 'archer', hp: 22, atk: 10, def: 1, move: 4, range: [2, 3],
    hit: 92, crit: 15, ability: 'emberrain', color: '#f0734a', accent: '#7c2d12',
    role: 'Range 2–3 bow. Deadly from hills, fragile up close.',
  },
  mender: {
    name: 'Mender', shape: 'mender', hp: 24, atk: 7, def: 2, move: 4, range: [1, 2],
    hit: 90, crit: 5, ability: 'dawnmend', color: '#f2e6c9', accent: '#92600a',
    role: 'Healer. Keeps lanterns lit, cleanses status.',
  },
  runesmith: {
    name: 'Runesmith', shape: 'runesmith', hp: 30, atk: 12, def: 3, move: 4, range: [1, 1],
    hit: 85, crit: 10, ability: 'runehammer', color: '#9a7bff', accent: '#3b2a6d',
    role: 'Knockback hammer. Terrain is his second weapon.',
  },
  // ---- the shadow host ----
  shade: {
    name: 'Gloam Shade', shape: 'shade', hp: 20, atk: 9, def: 1, move: 5, range: [1, 1],
    hit: 88, crit: 10, ability: null, color: '#5b5f97', accent: '#23233d',
    role: 'Fast skirmisher. Hunts your back line.',
  },
  husk: {
    name: 'Husk Brute', shape: 'husk', hp: 40, atk: 13, def: 3, move: 3, range: [1, 1],
    hit: 82, crit: 5, ability: null, color: '#6d6875', accent: '#2e2a33',
    role: 'Slow wall of meat. Mark it, burn it, shove it.',
  },
  spitter: {
    name: 'Mire Spitter', shape: 'spitter', hp: 18, atk: 9, def: 0, move: 4, range: [2, 3],
    hit: 85, crit: 5, ability: null, color: '#7fb069', accent: '#274018',
    role: 'Ranged poison: its hits leave you Slowed.',
  },
  acolyte: {
    name: 'Dusk Acolyte', shape: 'acolyte', hp: 20, atk: 8, def: 1, move: 4, range: [1, 2],
    hit: 88, crit: 5, ability: 'dawnmend', color: '#b56576', accent: '#4a1f2b',
    role: 'Shadow healer. Kill it first or the host endures.',
  },
  herald: {
    name: 'The Gloam Herald', shape: 'herald', hp: 58, atk: 15, def: 4, move: 4, range: [1, 2],
    hit: 90, crit: 15, ability: null, color: '#c94f6d', accent: '#2b0a14', boss: true,
    role: 'Boss. Reach 2, huge hits, guards the shrine.',
  },
};

export const KEEPER_NAMES = {
  warden: 'Bram', lancer: 'Sella', archer: 'Ivo', mender: 'Mira', runesmith: 'Tobin',
};

// The three campaign maps. Rows are terrain strings, 11 wide × 8 tall.
// `keepers` / `host` list [classId, col, row] starting placements.
export const MAPS = [
  {
    id: 'ford',
    title: 'Battle I — The Lantern Ford',
    intro: 'Shades are crossing the blackwater. Hold the bridge, keep the lanterns lit.',
    rows: [
      '..f....f...',
      '.f...w...f.',
      '....ww..h..',
      'rr..wb.....',
      '..F.ww...f.',
      '....w....h.',
      '.f..w..f...',
      '....w......',
    ],
    keepers: [['warden', 1, 3], ['lancer', 1, 4], ['archer', 0, 2], ['mender', 0, 5], ['runesmith', 2, 4]],
    host: [['shade', 8, 2], ['shade', 9, 4], ['husk', 8, 5], ['spitter', 10, 3], ['shade', 7, 6]],
  },
  {
    id: 'pinewood',
    title: 'Battle II — Pinewood Ambush',
    intro: 'The pines hide teeth. Use the forest cover — and watch for the acolyte mending them.',
    rows: [
      'f.f..h..f.f',
      '.ff.....ff.',
      'f...FF...f.',
      '..f....f...',
      '.h..rr...h.',
      '...frr.f...',
      '.ff....ff..',
      'f..f..f..f.',
    ],
    keepers: [['warden', 4, 6], ['lancer', 6, 6], ['archer', 5, 7], ['mender', 4, 7], ['runesmith', 6, 7]],
    host: [['shade', 1, 1], ['shade', 9, 1], ['husk', 5, 1], ['acolyte', 5, 0], ['spitter', 2, 3], ['spitter', 8, 3], ['shade', 5, 3]],
  },
  {
    id: 'shrine',
    title: 'Battle III — The Ash Shrine',
    intro: 'The Gloam Herald waits at the shrine. Mark it, burn it, and do not let it reach Mira.',
    rows: [
      '..f..s..f..',
      '.h...s...h.',
      '....sss....',
      '.f..w.w..f.',
      '....wbw....',
      '..F.....F..',
      '.f...r...f.',
      '....rrr....',
    ],
    keepers: [['warden', 4, 7], ['lancer', 6, 7], ['archer', 3, 6], ['mender', 5, 7], ['runesmith', 7, 6]],
    host: [['herald', 5, 1], ['acolyte', 3, 1], ['acolyte', 7, 1], ['husk', 4, 3], ['husk', 6, 3], ['shade', 2, 4], ['shade', 8, 4], ['spitter', 5, 0]],
  },
];

export const DIFFICULTIES = {
  gentle: { label: 'Gentle', enemyHp: 0.85, enemyAtk: -1, blurb: 'A kinder dusk. Learn the roads.' },
  standard: { label: 'Standard', enemyHp: 1, enemyAtk: 0, blurb: 'The intended watch.' },
  grim: { label: 'Grim', enemyHp: 1.2, enemyAtk: 2, blurb: 'The host comes hungry.' },
};

// Status effect definitions, shown in the unit card and as floating icons.
export const STATUSES = {
  burn: { label: 'Burning', icon: '🔥', blurb: 'Takes 3 damage at the start of its side’s turn.' },
  slow: { label: 'Slowed', icon: '🐌', blurb: '−2 movement this turn.' },
  shield: { label: 'Shielded', icon: '🛡', blurb: 'Absorbs damage before HP.' },
  mark: { label: 'Marked', icon: '🏮', blurb: 'Takes +4 damage from keeper attacks.' },
};
