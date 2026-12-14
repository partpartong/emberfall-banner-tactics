// ai.js — shadow-host decision-making. Each enemy scores every (stand tile,
// target) pair it can reach: expected damage, kill bonuses, focus on wounded
// and fragile keepers, a taste for cover, and a distaste for standing where
// the whole keeper line can hit back. Acolytes mend instead of biting.

import { reachableTiles, manhattan, terrainAt, effectiveRange, key } from './board.js';
import { forecastAttack, movePointsFor } from './combat.js';

function expectedDamage(rows, attacker, defender) {
  const fc = forecastAttack(rows, attacker, defender);
  return (fc.dmg * fc.hit) / 100 + (fc.dmg * 0.6 * fc.crit) / 100;
}

// How exposed a tile is: keeper attacks that could reach it next turn.
function exposureAt(state, tile, self) {
  let danger = 0;
  for (const keeper of state.units) {
    if (keeper.side !== 'keepers' || keeper.hp <= 0) continue;
    const reach = keeper.cls.move + effectiveRange(state.rows, keeper)[1];
    if (manhattan(keeper, tile) <= reach) danger += keeper.cls.atk * 0.35;
  }
  if (self.hp <= self.maxHp * 0.35) danger *= 1.6; // wounded shades get careful
  return danger;
}

function scoreAttack(state, enemy, stand, target) {
  const ghost = { ...enemy, c: stand.c, r: stand.r };
  const fc = forecastAttack(state.rows, ghost, target);
  let score = expectedDamage(state.rows, ghost, target) * 2.2;
  if (fc.kills) score += 26;                                  // finish them
  if (target.hp <= target.maxHp * 0.4) score += 7;           // focus the wounded
  if (target.classId === 'mender') score += 6;                // kill the healer
  if (target.classId === 'archer') score += 3;                // fragile back line
  if (fc.counter) score -= (fc.counter.dmg * fc.counter.hit) / 100 * 1.1;
  const ground = terrainAt(state.rows, stand.c, stand.r);
  score += ground.evade * 0.12 + ground.def * 1.4;            // prefer cover
  score -= exposureAt(state, stand, enemy) * 0.55;
  score -= stand.cost * 0.15;                                 // don't wander
  return score;
}

// Plan one enemy's whole activation: {path, target|null, healTarget|null}.
// The caller animates the path, then resolves the attack or heal.
export function planEnemyActivation(state, enemy) {
  const rows = state.rows;
  const reachable = reachableTiles(rows, state.units, enemy, movePointsFor(enemy));
  const stands = [...reachable.values()];

  // Acolytes: mend the most wounded ally in reach if anyone is hurt badly.
  if (enemy.classId === 'acolyte') {
    const wounded = state.units
      .filter((u) => u.side === 'host' && u.hp > 0 && u.hp <= u.maxHp * 0.65)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded && enemy.cooldown <= 0) {
      let best = null;
      for (const stand of stands) {
        const d = manhattan(stand, wounded);
        if (d <= 3 && (!best || stand.cost < best.cost)) best = stand;
      }
      if (best) return { stand: best, reachable, healTarget: wounded, target: null };
    }
  }

  const keepers = state.units.filter((u) => u.side === 'keepers' && u.hp > 0);
  let best = null;
  for (const stand of stands) {
    const [lo, hi] = effectiveRange(rows, { ...enemy, c: stand.c, r: stand.r });
    for (const target of keepers) {
      const d = manhattan(stand, target);
      if (d < lo || d > hi) continue;
      const score = scoreAttack(state, enemy, stand, target);
      if (!best || score > best.score) best = { stand, target, score };
    }
  }
  if (best) return { stand: best.stand, reachable, target: best.target, healTarget: null };

  // No attack in reach: advance toward the nearest keeper, preferring cover
  // and stopping at the edge of their threat range rather than inside it.
  const nearest = keepers.sort((a, b) => manhattan(enemy, a) - manhattan(enemy, b))[0];
  if (!nearest) return { stand: { c: enemy.c, r: enemy.r, cost: 0 }, reachable, target: null, healTarget: null };
  let bestStand = null;
  for (const stand of stands) {
    const ground = terrainAt(rows, stand.c, stand.r);
    const score = -manhattan(stand, nearest) * 3 + ground.evade * 0.1 + ground.def
      - exposureAt(state, stand, enemy) * 0.4 - stand.cost * 0.1;
    if (!bestStand || score > bestStand.score) bestStand = { ...stand, score };
  }
  return { stand: bestStand, reachable, target: null, healTarget: null };
}

// Order the host phase: brutes and the boss first (they open lanes), shades
// next, ranged and healers last so they react to the new board.
export function enemyActivationOrder(units) {
  const rank = { herald: 0, husk: 1, shade: 2, spitter: 3, acolyte: 4 };
  return units
    .filter((u) => u.side === 'host' && u.hp > 0)
    .sort((a, b) => (rank[a.classId] ?? 2) - (rank[b.classId] ?? 2));
}

export { key };
