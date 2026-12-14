// board.js — grid geometry, terrain-cost pathfinding and range computation.
// Everything here is a pure function of the map rows and unit list, so the UI,
// the AI and the screenshot staging all agree on what is reachable.

import { COLS, ROWS, TERRAIN } from './data.js';

export const key = (c, r) => c + ',' + r;
export const inBounds = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;
export const manhattan = (a, b) => Math.abs(a.c - b.c) + Math.abs(a.r - b.r);
export const terrainAt = (rows, c, r) => TERRAIN[rows[r][c]] ?? TERRAIN['.'];
export const terrainCodeAt = (rows, c, r) => rows[r][c];

export function unitAt(units, c, r) {
  return units.find((u) => u.hp > 0 && u.c === c && u.r === r) ?? null;
}

// Dijkstra over terrain costs from a unit's tile. Allies may be passed through
// (but not stopped on); enemies block completely — that is what makes a
// shield wall a wall. Returns a Map of "c,r" -> {c, r, cost, prev}.
export function reachableTiles(rows, units, unit, movePoints) {
  const start = key(unit.c, unit.r);
  const best = new Map([[start, { c: unit.c, r: unit.r, cost: 0, prev: null }]]);
  const frontier = [{ c: unit.c, r: unit.r, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.c, cur.r)).cost) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = cur.c + dc, r = cur.r + dr;
      if (!inBounds(c, r)) continue;
      const step = terrainAt(rows, c, r).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(units, c, r);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > movePoints) continue;
      const k = key(c, r);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { c, r, cost, prev: key(cur.c, cur.r) });
        frontier.push({ c, r, cost });
      }
    }
  }
  // Tiles occupied by anyone (except the mover) are pass-through only.
  for (const [k, tile] of [...best]) {
    const occupant = unitAt(units, tile.c, tile.r);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Reconstruct the step list from a reachableTiles result, excluding the start.
export function pathTo(reachable, c, r) {
  const path = [];
  let k = key(c, r);
  while (k && reachable.has(k)) {
    const tile = reachable.get(k);
    path.unshift({ c: tile.c, r: tile.r });
    k = tile.prev;
  }
  return path.slice(1);
}

// Every tile a weapon with [min,max] range could hit from a set of stand tiles.
// Used for the red attack overlay: move range first, then weapon reach.
export function attackTilesFrom(standTiles, range, rows, fromTile) {
  const out = new Map();
  for (const stand of standTiles) {
    const bonus = rows && terrainCodeAt(rows, stand.c, stand.r) === 'h' && range[1] >= 3 ? 1 : 0;
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const d = Math.abs(c - stand.c) + Math.abs(r - stand.r);
        if (d >= range[0] && d <= range[1] + bonus) out.set(key(c, r), { c, r });
      }
    }
  }
  if (fromTile) out.delete(key(fromTile.c, fromTile.r));
  return out;
}

// Effective weapon range for a unit standing where it stands (hill bonus).
export function effectiveRange(rows, unit) {
  const [lo, hi] = unit.cls.range;
  const bonus = terrainCodeAt(rows, unit.c, unit.r) === 'h' && hi >= 3 ? 1 : 0;
  return [lo, hi + bonus];
}

export function canHitFrom(rows, attacker, target) {
  const [lo, hi] = effectiveRange(rows, attacker);
  const d = manhattan(attacker, target);
  return d >= lo && d <= hi;
}

// Tiles in a straight line of `length` from `from` toward `toward` (Skewer Line).
export function lineTiles(from, toward, length) {
  const dc = Math.sign(toward.c - from.c);
  const dr = Math.sign(toward.r - from.r);
  if (dc !== 0 && dr !== 0) return [];
  const tiles = [];
  for (let i = 1; i <= length; i++) {
    const c = from.c + dc * i, r = from.r + dr * i;
    if (!inBounds(c, r)) break;
    tiles.push({ c, r });
  }
  return tiles;
}

// A square area of `radius` around a centre tile (Ember Rain).
export function areaTiles(centre, radius) {
  const tiles = [];
  for (let dc = -radius; dc <= radius; dc++) {
    for (let dr = -radius; dr <= radius; dr++) {
      const c = centre.c + dc, r = centre.r + dr;
      if (inBounds(c, r)) tiles.push({ c, r });
    }
  }
  return tiles;
}

// Where a knocked-back unit ends up: step away from the attacker until the
// distance is spent or something solid intervenes. Reports what it hit so
// combat can price the landing (wall slam, blackwater dunk).
export function knockbackDestination(rows, units, target, awayFrom, distance) {
  const dc = Math.sign(target.c - awayFrom.c);
  const dr = Math.sign(target.r - awayFrom.r);
  let c = target.c, r = target.r, hit = null;
  for (let i = 0; i < distance; i++) {
    const nc = c + dc, nr = r + dr;
    if (!inBounds(nc, nr)) { hit = 'edge'; break; }
    if (terrainCodeAt(rows, nc, nr) === 'w') { hit = 'water'; c = nc; r = nr; break; }
    if (unitAt(units, nc, nr)) { hit = 'unit'; break; }
    c = nc; r = nr;
  }
  return { c, r, hit };
}

// Nearest passable, unoccupied tile to (c, r) — where a dunked unit washes up.
export function nearestBankTile(rows, units, c, r) {
  const seen = new Set([key(c, r)]);
  const queue = [{ c, r }];
  while (queue.length) {
    const cur = queue.shift();
    if (terrainCodeAt(rows, cur.c, cur.r) !== 'w' && !unitAt(units, cur.c, cur.r)) return cur;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = cur.c + dc, nr = cur.r + dr;
      if (inBounds(nc, nr) && !seen.has(key(nc, nr))) {
        seen.add(key(nc, nr));
        queue.push({ c: nc, r: nr });
      }
    }
  }
  return { c, r };
}
