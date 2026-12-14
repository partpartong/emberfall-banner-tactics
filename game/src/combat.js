// combat.js — forecasts and resolution. The forecast is the contract: the
// numbers shown before you commit are computed by the same function that
// resolves the blow, so a miss always has a visible reason (forest evade,
// hill cover, a shield eating the hit).

import { terrainAt, canHitFrom } from './board.js';

// A small seeded RNG so screenshot staging and replays are deterministic.
// Live play reseeds from the clock at battle start.
export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Damage one strike would deal if it lands, before crit.
export function strikeDamage(rows, attacker, defender) {
  const ground = terrainAt(rows, defender.c, defender.r);
  let dmg = attacker.cls.atk - defender.cls.def - ground.def;
  if (defender.status.mark && attacker.side === 'keepers') dmg += 4;
  return Math.max(1, dmg);
}

export function hitChance(rows, attacker, defender) {
  const ground = terrainAt(rows, defender.c, defender.r);
  let hit = attacker.cls.hit - ground.evade;
  if (defender.status.mark && attacker.side === 'keepers') hit += 10;
  return Math.max(30, Math.min(100, hit));
}

// The full pre-commit forecast for attacker -> defender, including whether
// the defender can counter and what that counter would look like.
export function forecastAttack(rows, attacker, defender) {
  const dmg = strikeDamage(rows, attacker, defender);
  const hit = hitChance(rows, attacker, defender);
  const crit = attacker.cls.crit;
  const kills = dmg >= defender.hp + (defender.status.shield || 0);
  let counter = null;
  if (!kills && defender.hp > 0 && canHitFrom(rows, defender, attacker)) {
    counter = {
      dmg: strikeDamage(rows, defender, attacker),
      hit: hitChance(rows, defender, attacker),
      crit: defender.cls.crit,
    };
  }
  const ground = terrainAt(rows, defender.c, defender.r);
  const notes = [];
  if (ground.evade) notes.push(`${ground.name}: −${ground.evade} hit`);
  if (ground.def) notes.push(`${ground.name}: −${ground.def} damage`);
  if (defender.status.shield) notes.push(`Shield absorbs ${defender.status.shield}`);
  if (defender.status.mark) notes.push('Marked: +4 damage, +10 hit');
  if (!counter && !kills) notes.push('No counterattack — out of their reach');
  if (kills) notes.push('Lethal if it lands');
  return { dmg, hit, crit, kills, counter, notes };
}

// Apply damage through shield first. Returns {dealt, absorbed, died}.
export function applyDamage(unit, amount) {
  let left = amount;
  let absorbed = 0;
  if (unit.status.shield) {
    absorbed = Math.min(unit.status.shield, left);
    unit.status.shield -= absorbed;
    left -= absorbed;
    if (unit.status.shield <= 0) delete unit.status.shield;
  }
  unit.hp = Math.max(0, unit.hp - left);
  return { dealt: left, absorbed, died: unit.hp <= 0 };
}

// Resolve one strike. Returns an event describing exactly what happened so
// the UI can float the right text ("MISS — pinewood cover", "CRIT 18!").
export function resolveStrike(rows, attacker, defender, rng) {
  const fc = forecastAttack(rows, attacker, defender);
  const roll = Math.floor(rng() * 100);
  if (roll >= fc.hit) {
    const ground = terrainAt(rows, defender.c, defender.r);
    return {
      kind: 'miss', attacker, defender, roll, needed: fc.hit,
      reason: ground.evade ? `${ground.name} cover` : 'a clean dodge',
    };
  }
  const crit = Math.floor(rng() * 100) < fc.crit;
  const raw = crit ? Math.round(fc.dmg * 1.6) : fc.dmg;
  const result = applyDamage(defender, raw);
  // Mire spitters leave their venom behind.
  if (attacker.classId === 'spitter' && !result.died) defender.status.slow = 1;
  return { kind: crit ? 'crit' : 'hit', attacker, defender, raw, ...result };
}

export function healUnit(unit, amount) {
  const before = unit.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
  return unit.hp - before;
}

// Start-of-turn upkeep for one side: fort healing, burn ticks, cooldowns,
// slow expiry. Returns log lines + floating-text events for the UI.
export function applyTurnUpkeep(rows, units, side) {
  const events = [];
  for (const unit of units) {
    if (unit.side !== side || unit.hp <= 0) continue;
    const ground = terrainAt(rows, unit.c, unit.r);
    if (ground.heal && unit.hp < unit.maxHp) {
      const healed = healUnit(unit, ground.heal);
      if (healed > 0) events.push({ unit, text: `+${healed} fort`, tone: 'heal' });
    }
    if (unit.status.burn) {
      const result = applyDamage(unit, 3);
      events.push({ unit, text: `🔥 −${result.dealt}`, tone: 'burn' });
      unit.status.burn -= 1;
      if (unit.status.burn <= 0) delete unit.status.burn;
    }
    if (unit.cooldown > 0) unit.cooldown -= 1;
  }
  return events;
}

// Movement points for this turn, after Slow.
export function movePointsFor(unit) {
  return Math.max(1, unit.cls.move - (unit.status.slow ? 2 : 0));
}
