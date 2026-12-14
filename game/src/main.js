// main.js — Emberfall Banner game state, input and turn flow. The engine
// pieces live in board/combat/ai; this file wires them to the canvas, the
// sidebar and the player, and animates every activation so cause and effect
// are always visible.

import { CLASSES, KEEPER_NAMES, MAPS, DIFFICULTIES, ABILITIES, TILE, COLS, ROWS } from './data.js';
import {
  reachableTiles, pathTo, attackTilesFrom, unitAt, terrainAt, manhattan,
  lineTiles, areaTiles, knockbackDestination, nearestBankTile, key, inBounds,
} from './board.js';
import {
  forecastAttack, resolveStrike, applyDamage, healUnit, applyTurnUpkeep,
  movePointsFor, makeRng, strikeDamage,
} from './combat.js';
import { planEnemyActivation, enemyActivationOrder } from './ai.js';
import { drawScene, BOARD_W, BOARD_H } from './render.js';
import {
  renderHeader, renderTurnOrder, renderUnitCard, renderForecast,
  renderActions, logEvent, clearLog, showBanner,
} from './ui.js';
import { sfx, ensureAudio, setMuted, isMuted, startAmbientPad } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const tileCentre = (c, r) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 });

let nextUnitId = 1;
const game = {
  mapIndex: 0, map: MAPS[0], rows: MAPS[0].rows, units: [], turn: 1,
  phase: 'title', difficulty: 'standard', difficultyLabel: 'Standard',
  rng: makeRng(20261213), stats: { kills: 0, damage: 0, losses: 0 },
  campaignTurns: 0,
};
const view = {
  selected: null, inspected: null, reachable: null, attackTiles: null,
  abilityTiles: null, pathPreview: null, cursor: { c: 1, r: 3 },
  forecastTarget: null, forecast: null, floaters: [], particles: [],
  phase: 'title', abilityMode: false, animating: false,
};

function makeUnit(classId, side, c, r) {
  const cls = CLASSES[classId];
  const diff = DIFFICULTIES[game.difficulty];
  const maxHp = side === 'host' ? Math.round(cls.hp * diff.enemyHp) : cls.hp;
  const centre = tileCentre(c, r);
  return {
    id: nextUnitId++, classId, cls: side === 'host' && diff.enemyAtk
      ? { ...cls, atk: cls.atk + diff.enemyAtk } : cls,
    side, c, r, px: centre.x, py: centre.y, hp: maxHp, maxHp,
    name: side === 'keepers' ? KEEPER_NAMES[classId] : cls.name,
    moved: false, acted: false, cooldown: 0, status: {},
  };
}

function startBattle(mapIndex, { seed = null } = {}) {
  game.mapIndex = mapIndex;
  game.map = MAPS[mapIndex];
  game.rows = game.map.rows;
  game.turn = 1;
  game.phase = 'player';
  view.phase = 'player';
  if (seed !== null) game.rng = makeRng(seed);
  else game.rng = makeRng((Date.now() % 2147483647) + mapIndex * 7919);
  game.units = [
    ...game.map.keepers.map(([id, c, r]) => makeUnit(id, 'keepers', c, r)),
    ...game.map.host.map(([id, c, r]) => makeUnit(id, 'host', c, r)),
  ];
  view.selected = null; view.inspected = null; view.forecastTarget = null;
  view.abilityMode = false; view.floaters = []; view.animating = false;
  clearLog();
  logEvent(game.map.intro, 'big');
  logEvent('Your move. Blue = move range, red frame = attack reach.');
  refreshOverlays();
  refreshPanels();
}

function living(side) {
  return game.units.filter((u) => u.side === side && u.hp > 0);
}

function refreshOverlays() {
  const sel = view.selected;
  view.reachable = null; view.attackTiles = null; view.abilityTiles = null;
  view.pathPreview = null;
  if (!sel || sel.hp <= 0 || game.phase !== 'player') return;
  if (!sel.moved && !sel.acted) {
    view.reachable = reachableTiles(game.rows, game.units, sel, movePointsFor(sel));
  }
  if (!sel.acted) {
    const stands = view.reachable ? [...view.reachable.values()] : [{ c: sel.c, r: sel.r }];
    view.attackTiles = attackTilesFrom(stands, sel.cls.range, game.rows, sel);
    // Only enemy-occupied tiles matter for the red frame once movement is spent;
    // before that the full reach shows where danger can be projected.
    if (sel.moved) {
      for (const [k, tile] of [...view.attackTiles]) {
        const u = unitAt(game.units, tile.c, tile.r);
        if (!u || u.side !== 'host') view.attackTiles.delete(k);
      }
    }
  }
  if (view.abilityMode && sel.cls.ability) {
    view.abilityTiles = abilityTargetTiles(sel);
  }
}

function abilityTargetTiles(unit) {
  const ability = ABILITIES[unit.cls.ability];
  const tiles = new Map();
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const d = Math.abs(c - unit.c) + Math.abs(r - unit.r);
      if (d > ability.range) continue;
      const occupant = unitAt(game.units, c, r);
      if (ability.target === 'ally' && (!occupant || occupant.side !== 'keepers')) continue;
      if (ability.target === 'enemy' && (!occupant || occupant.side !== 'host')) continue;
      if (ability.target === 'line' && (c !== unit.c && r !== unit.r)) continue;
      if (d === 0 && ability.target !== 'ally') continue;
      tiles.set(key(c, r), { c, r });
    }
  }
  return tiles;
}

function refreshPanels() {
  renderHeader(game);
  renderTurnOrder(game, view.selected);
  const shown = view.inspected ?? view.selected;
  renderUnitCard(game, shown, shown ? terrainAt(game.rows, shown.c, shown.r) : null);
  renderForecast(view.selected, view.forecastTarget, view.forecast);
  renderActions(game, view.selected, {
    onAbility: toggleAbilityMode,
    onWait: () => { if (view.selected) finishActivation(view.selected, 'waits, lantern raised'); },
    onEndTurn: endPlayerTurn,
  });
}

function selectUnit(unit) {
  view.selected = unit;
  view.inspected = unit;
  view.forecastTarget = null; view.forecast = null; view.abilityMode = false;
  if (unit) {
    view.cursor = { c: unit.c, r: unit.r };
    sfx.select();
  }
  refreshOverlays();
  refreshPanels();
}

function addFloater(unit, text, tone = 'damage', big = false) {
  const centre = tileCentre(unit.c, unit.r);
  view.floaters.push({ x: centre.x, y: centre.y - 34, text, tone, big, t: 0 });
}
function addTileFloater(c, r, text, tone = 'info', big = false) {
  const centre = tileCentre(c, r);
  view.floaters.push({ x: centre.x, y: centre.y - 30, text, tone, big, t: 0 });
}
function burst(unit, n = 14, heat = 0.7) {
  const centre = tileCentre(unit.c, unit.r);
  for (let i = 0; i < n; i++) {
    view.particles.push({
      x: centre.x + (Math.random() - 0.5) * 36, y: centre.y + (Math.random() - 0.5) * 30,
      vx: (Math.random() - 0.5) * 55, vy: -30 - Math.random() * 70,
      size: 1.6 + Math.random() * 2.6, alpha: 0.95, heat, life: 0.7 + Math.random() * 0.7,
    });
  }
}

async function animateMove(unit, path) {
  if (!path.length) return;
  view.animating = true;
  for (const step of path) {
    const from = { x: unit.px, y: unit.py };
    const to = tileCentre(step.c, step.r);
    const frames = 9;
    for (let i = 1; i <= frames; i++) {
      unit.px = from.x + (to.x - from.x) * (i / frames);
      unit.py = from.y + (to.y - from.y) * (i / frames) - Math.sin((i / frames) * Math.PI) * 5;
      await sleep(16);
    }
    unit.c = step.c; unit.r = step.r;
    sfx.step();
  }
  const centre = tileCentre(unit.c, unit.r);
  unit.px = centre.x; unit.py = centre.y;
  view.animating = false;
}

async function animateLunge(attacker, defender) {
  const home = { x: attacker.px, y: attacker.py };
  const toward = tileCentre(defender.c, defender.r);
  const dx = (toward.x - home.x) * 0.32, dy = (toward.y - home.y) * 0.32;
  for (let i = 1; i <= 5; i++) {
    attacker.px = home.x + dx * (i / 5); attacker.py = home.y + dy * (i / 5);
    await sleep(15);
  }
  sfx.swing();
  for (let i = 4; i >= 0; i--) {
    attacker.px = home.x + dx * (i / 5); attacker.py = home.y + dy * (i / 5);
    await sleep(15);
  }
  attacker.px = home.x; attacker.py = home.y;
}

async function handleDeath(unit) {
  if (unit.hp > 0) return;
  sfx.death();
  burst(unit, 22, unit.side === 'host' ? 0.25 : 1);
  unit.deathT = 0;
  if (unit.side === 'host') { game.stats.kills++; logEvent(`${unit.name} dissolves into ash.`, 'good'); }
  else { game.stats.losses++; logEvent(`${unit.name}'s lantern goes out…`, 'bad'); }
  for (let i = 0; i < 22; i++) { unit.deathT = i / 22; await sleep(18); }
  delete unit.deathT;
  game.units = game.units.filter((u) => u !== unit);
  if (view.selected === unit) view.selected = null;
  if (view.inspected === unit) view.inspected = null;
}

// One strike with full presentation: guard redirect, lunge, floating text
// that explains misses, archer's lantern-mark passive, death handling.
async function performStrike(attacker, defender, { isCounter = false } = {}) {
  let target = defender;
  const guardId = defender.status.guard;
  if (guardId && attacker.side === 'host') {
    const warden = game.units.find((u) => u.id === guardId && u.hp > 0);
    if (warden && manhattan(warden, defender) <= 1 && warden !== defender) {
      target = warden;
      addFloater(warden, '🛡 Bulwark!', 'shield');
      logEvent(`${warden.name} steps in front of ${defender.name}!`, 'good');
      sfx.shield();
      await sleep(280);
    }
  }
  await animateLunge(attacker, target);
  const event = resolveStrike(game.rows, attacker, target, game.rng);
  if (event.kind === 'miss') {
    sfx.miss();
    addFloater(target, `MISS — ${event.reason}`, 'miss');
    logEvent(`${attacker.name} misses ${target.name} (${event.roll} vs ${event.needed}% — ${event.reason}).`);
  } else {
    if (event.kind === 'crit') sfx.crit(); else sfx.hit();
    burst(target, event.kind === 'crit' ? 20 : 11);
    const shieldNote = event.absorbed ? ` (${event.absorbed} shielded)` : '';
    addFloater(target, `${event.kind === 'crit' ? 'CRIT ' : ''}−${event.dealt}${event.absorbed ? ' 🛡' : ''}`,
      event.kind === 'crit' ? 'crit' : 'damage', event.kind === 'crit');
    logEvent(`${attacker.name} ${isCounter ? 'counters ' : 'hits '}${target.name} for ${event.dealt}${shieldNote}.`,
      attacker.side === 'keepers' ? 'good' : 'bad');
    if (attacker.side === 'keepers') game.stats.damage += event.dealt;
    if (attacker.classId === 'archer' && target.hp > 0 && !target.status.mark) {
      target.status.mark = 1;
      addFloater(target, '🏮 Marked!', 'info');
      logEvent(`Ivo's lantern arrow marks ${target.name}: +4 damage from allies.`, 'good');
    }
    if (attacker.classId === 'spitter' && target.hp > 0) {
      addFloater(target, '🐌 Slowed!', 'info');
    }
  }
  refreshPanels();
  await sleep(430);
  await handleDeath(target);
  return event;
}

async function performAttack(attacker, defender) {
  view.animating = true;
  view.forecastTarget = null; view.forecast = null;
  const event = await performStrike(attacker, defender);
  // Counterattack if the defender survived and can reach back.
  const fc = forecastAttack(game.rows, defender, attacker);
  if (defender.hp > 0 && attacker.hp > 0 && event.kind !== 'miss' || (defender.hp > 0 && attacker.hp > 0)) {
    const reach = defender.cls.range;
    const d = manhattan(defender, attacker);
    if (d >= reach[0] && d <= reach[1] + (terrainAt(game.rows, defender.c, defender.r).name === 'Cinder Hill' && reach[1] >= 3 ? 1 : 0)) {
      logEvent(`${defender.name} counterattacks!`);
      await sleep(200);
      await performStrike(defender, attacker, { isCounter: true });
    }
  }
  void fc;
  view.animating = false;
  refreshPanels();
}

function checkBattleEnd() {
  if (living('host').length === 0) { showResult(true); return true; }
  if (living('keepers').length === 0) { showResult(false); return true; }
  return false;
}

function finishActivation(unit, verb) {
  unit.acted = true;
  unit.moved = true;
  view.abilityMode = false;
  view.forecastTarget = null; view.forecast = null;
  if (verb) logEvent(`${unit.name} ${verb}.`);
  const next = living('keepers').find((u) => !u.acted);
  if (checkBattleEnd()) return;
  if (next) selectUnit(next);
  else { view.selected = null; refreshOverlays(); refreshPanels(); logEvent('All keepers have acted — End Turn when ready.', 'big'); }
}

async function keeperAttack(defender) {
  const attacker = view.selected;
  if (!attacker || attacker.acted) return;
  attacker.acted = true;
  attacker.moved = true;
  refreshOverlays(); refreshPanels();
  await performAttack(attacker, defender);
  if (!checkBattleEnd()) finishActivation(attacker, null);
}

function toggleAbilityMode() {
  const sel = view.selected;
  if (!sel || sel.acted || sel.cooldown > 0) { sfx.denied(); return; }
  view.abilityMode = !view.abilityMode;
  view.forecastTarget = null; view.forecast = null;
  if (view.abilityMode) logEvent(`${sel.name}: choose a target for ${ABILITIES[sel.cls.ability].name} (purple tiles).`);
  refreshOverlays(); refreshPanels();
}

async function useAbility(unit, c, r) {
  const ability = ABILITIES[unit.cls.ability];
  const target = unitAt(game.units, c, r);
  view.abilityMode = false;
  view.animating = true;
  unit.cooldown = ability.cooldown + 1; // ticks down at own turn start
  sfx.select();

  if (unit.cls.ability === 'bulwark' && target) {
    target.status.shield = (target.status.shield || 0) + 8;
    target.status.guard = unit.id;
    sfx.shield(); burst(target, 10, 0.5);
    addFloater(target, '🛡 +8 shield', 'shield', true);
    logEvent(`${unit.name} shields ${target.name} and will take the next hit for them.`, 'good');
    await sleep(450);
  } else if (unit.cls.ability === 'skewer') {
    const tiles = lineTiles(unit, { c, r }, 2);
    sfx.swing();
    for (const tile of tiles) {
      const victim = unitAt(game.units, tile.c, tile.r);
      addTileFloater(tile.c, tile.r, '🔱', 'info');
      if (victim && victim.side === 'host') {
        const dmg = strikeDamage(game.rows, unit, victim);
        const res = applyDamage(victim, dmg);
        burst(victim, 12);
        addFloater(victim, `−${res.dealt}`, 'damage', true);
        logEvent(`Skewer Line spears ${victim.name} for ${res.dealt}.`, 'good');
      }
    }
    await sleep(500);
    for (const tile of tiles) {
      const victim = game.units.find((u) => u.c === tile.c && u.r === tile.r && u.hp <= 0);
      if (victim) await handleDeath(victim);
    }
  } else if (unit.cls.ability === 'emberrain') {
    sfx.fire();
    for (const tile of areaTiles({ c, r }, 1)) {
      addTileFloater(tile.c, tile.r, '🔥', 'burn');
      const victim = unitAt(game.units, tile.c, tile.r);
      if (victim && victim.side === 'host') {
        const res = applyDamage(victim, 5);
        victim.status.burn = 2;
        burst(victim, 16, 1);
        addFloater(victim, `−${res.dealt} 🔥`, 'burn', true);
        logEvent(`Ember Rain scorches ${victim.name} for ${res.dealt} and sets it Burning.`, 'good');
      }
    }
    await sleep(560);
    for (const victim of [...game.units].filter((u) => u.hp <= 0)) await handleDeath(victim);
  } else if (unit.cls.ability === 'dawnmend' && target) {
    const healed = healUnit(target, 12);
    delete target.status.burn; delete target.status.slow;
    sfx.heal(); burst(target, 12, 0.9);
    addFloater(target, `+${healed} HP`, 'heal', true);
    logEvent(`${unit.name} mends ${target.name} for ${healed} and cleanses them.`, 'good');
    await sleep(480);
  } else if (unit.cls.ability === 'runehammer' && target) {
    await animateLunge(unit, target);
    const dmg = strikeDamage(game.rows, unit, target);
    const res = applyDamage(target, dmg);
    sfx.crit(); burst(target, 16, 0.6);
    addFloater(target, `−${res.dealt}`, 'damage', true);
    logEvent(`Runehammer blasts ${target.name} for ${res.dealt}!`, 'good');
    await sleep(320);
    if (target.hp > 0) {
      const dest = knockbackDestination(game.rows, game.units, target, unit, 2);
      if (dest.c !== target.c || dest.r !== target.r) {
        await animateMove(target, [{ c: dest.c, r: dest.r }]);
      }
      if (dest.hit === 'water') {
        const dunk = applyDamage(target, 6);
        sfx.splash();
        addFloater(target, `🌊 −${dunk.dealt}`, 'crit', true);
        logEvent(`${target.name} is dunked in the blackwater for ${dunk.dealt}!`, 'big');
        await sleep(420);
        if (target.hp > 0) {
          const bank = nearestBankTile(game.rows, game.units, target.c, target.r);
          await animateMove(target, [bank]);
        }
      } else if (dest.hit === 'unit' || dest.hit === 'edge') {
        const slam = applyDamage(target, 4);
        addFloater(target, `💥 slam −${slam.dealt}`, 'crit', true);
        logEvent(`${target.name} slams into ${dest.hit === 'unit' ? 'another shade' : 'the roadside'} for ${slam.dealt}.`, 'good');
        await sleep(400);
      }
    }
    await handleDeath(target);
  }
  view.animating = false;
  refreshPanels();
  if (!checkBattleEnd()) finishActivation(unit, null);
}

// Best stand tile from which `unit` could hit `target` after moving.
function bestStandToHit(unit, target) {
  if (!view.reachable) return null;
  let best = null;
  for (const stand of view.reachable.values()) {
    const ghost = { ...unit, c: stand.c, r: stand.r };
    const d = manhattan(stand, target);
    const hi = unit.cls.range[1] + (terrainAt(game.rows, stand.c, stand.r).name === 'Cinder Hill' && unit.cls.range[1] >= 3 ? 1 : 0);
    if (d < unit.cls.range[0] || d > hi) continue;
    const ground = terrainAt(game.rows, stand.c, stand.r);
    const score = stand.cost - ground.evade * 0.05 - ground.def;
    if (!best || score < best.score) best = { stand, score, ghost };
  }
  return best;
}

function armForecast(target) {
  const attacker = view.selected;
  if (!attacker) return;
  view.forecastTarget = target;
  view.inspected = target;
  view.forecast = forecastAttack(game.rows, attacker, target);
  sfx.select();
  refreshPanels();
}

async function handleTileClick(c, r) {
  if (game.phase !== 'player' || view.animating) return;
  ensureAudio(); startAmbientPad();
  view.cursor = { c, r };
  const clicked = unitAt(game.units, c, r);
  const sel = view.selected;

  if (view.abilityMode && sel) {
    if (view.abilityTiles?.has(key(c, r))) { await useAbility(sel, c, r); return; }
    view.abilityMode = false; refreshOverlays(); refreshPanels();
    return;
  }
  // Confirm an armed forecast by clicking the same enemy again.
  if (sel && clicked && view.forecastTarget === clicked) { await keeperAttack(clicked); return; }
  // Select / inspect.
  if (clicked && clicked.side === 'keepers' && !clicked.acted) { selectUnit(clicked); return; }
  if (sel && !sel.acted && clicked && clicked.side === 'host') {
    const d = manhattan(sel, clicked);
    const hi = sel.cls.range[1] + (terrainAt(game.rows, sel.c, sel.r).name === 'Cinder Hill' && sel.cls.range[1] >= 3 ? 1 : 0);
    if (d >= sel.cls.range[0] && d <= hi) { armForecast(clicked); return; }
    if (!sel.moved) {
      const plan = bestStandToHit(sel, clicked);
      if (plan) {
        const path = pathTo(view.reachable, plan.stand.c, plan.stand.r);
        sel.moved = true;
        view.forecastTarget = null; view.forecast = null;
        await animateMove(sel, path);
        refreshOverlays();
        armForecast(clicked);
        logEvent(`${sel.name} moves into position. Forecast ready — click again to strike.`);
        return;
      }
    }
    sfx.denied();
    logEvent(`${clicked.name} is out of ${sel.name}'s reach this turn.`, 'bad');
    view.inspected = clicked; refreshPanels();
    return;
  }
  if (sel && !sel.moved && !sel.acted && view.reachable?.has(key(c, r)) && !clicked) {
    const path = pathTo(view.reachable, c, r);
    sel.moved = true;
    view.forecastTarget = null; view.forecast = null;
    await animateMove(sel, path);
    refreshOverlays(); refreshPanels();
    const ground = terrainAt(game.rows, c, r);
    logEvent(`${sel.name} moves to ${ground.name}. ${ground.blurb}`);
    return;
  }
  if (clicked) { view.inspected = clicked; refreshPanels(); return; }
  if (sel) { view.forecastTarget = null; view.forecast = null; refreshPanels(); }
}

function handleHover(c, r) {
  if (game.phase !== 'player' || view.animating) return;
  view.cursor = { c, r };
  const sel = view.selected;
  const hovered = unitAt(game.units, c, r);
  // Live forecast while aiming at an enemy already in weapon reach.
  if (sel && !sel.acted && hovered && hovered.side === 'host' && !view.abilityMode) {
    const d = manhattan(sel, hovered);
    const hi = sel.cls.range[1] + (terrainAt(game.rows, sel.c, sel.r).name === 'Cinder Hill' && sel.cls.range[1] >= 3 ? 1 : 0);
    if (d >= sel.cls.range[0] && d <= hi) {
      if (view.forecastTarget !== hovered) armForecast(hovered);
      return;
    }
    // Forecast from the tile we would move to, so planning is honest.
    if (!sel.moved) {
      const plan = bestStandToHit(sel, hovered);
      if (plan) {
        view.forecastTarget = hovered;
        view.inspected = hovered;
        view.forecast = forecastAttack(game.rows, plan.ghost, hovered);
        refreshPanels();
        return;
      }
    }
  }
  if (view.forecastTarget && hovered !== view.forecastTarget) {
    view.forecastTarget = null; view.forecast = null;
    view.inspected = hovered ?? sel;
    refreshPanels();
  }
  // Path preview to a reachable tile.
  if (sel && !sel.moved && view.reachable?.has(key(c, r))) {
    view.pathPreview = [{ c: sel.c, r: sel.r }, ...pathTo(view.reachable, c, r)];
  } else {
    view.pathPreview = null;
  }
}

async function endPlayerTurn() {
  if (game.phase !== 'player' || view.animating) return;
  ensureAudio();
  for (const u of living('keepers')) delete u.status.slow;
  game.phase = 'enemy'; view.phase = 'enemy';
  view.selected = null; view.forecastTarget = null; view.forecast = null; view.abilityMode = false;
  refreshOverlays(); refreshPanels();
  showBanner('Shadow Phase', 'enemy');
  sfx.enemyTurn();
  logEvent('The shadow host stirs…', 'big');
  await sleep(900);

  for (const event of applyTurnUpkeep(game.rows, game.units, 'host')) {
    addFloater(event.unit, event.text, event.tone);
  }
  for (const dead of [...game.units].filter((u) => u.hp <= 0)) await handleDeath(dead);
  if (checkBattleEnd()) return;

  for (const enemy of enemyActivationOrder(game.units)) {
    if (enemy.hp <= 0) continue;
    if (living('keepers').length === 0) break;
    view.inspected = enemy;
    refreshPanels();
    const plan = planEnemyActivation(game, enemy);
    const path = pathTo(plan.reachable, plan.stand.c, plan.stand.r);
    if (path.length) await animateMove(enemy, path);
    if (plan.healTarget && plan.healTarget.hp > 0) {
      enemy.cooldown = ABILITIES.dawnmend.cooldown + 1;
      const healed = healUnit(plan.healTarget, 12);
      sfx.heal(); burst(plan.healTarget, 10, 0.3);
      addFloater(plan.healTarget, `+${healed} HP`, 'heal', true);
      logEvent(`${enemy.name} mends ${plan.healTarget.name} for ${healed}.`, 'bad');
      await sleep(520);
    } else if (plan.target && plan.target.hp > 0) {
      await performAttack(enemy, plan.target);
    } else {
      await sleep(240);
    }
    refreshPanels();
    if (checkBattleEnd()) return;
    await sleep(200);
  }

  // New keeper turn.
  game.turn++;
  game.campaignTurns++;
  game.phase = 'player'; view.phase = 'player';
  for (const u of living('keepers')) { u.moved = false; u.acted = false; }
  for (const u of game.units) delete u.status.mark;
  for (const event of applyTurnUpkeep(game.rows, game.units, 'keepers')) {
    addFloater(event.unit, event.text, event.tone);
  }
  for (const dead of [...game.units].filter((u) => u.hp <= 0)) await handleDeath(dead);
  if (checkBattleEnd()) return;
  showBanner(`Turn ${game.turn} — Keeper Phase`, 'player');
  sfx.turn();
  logEvent(`Turn ${game.turn}. The lanterns still burn.`, 'big');
  const first = living('keepers')[0];
  if (first) selectUnit(first); else refreshPanels();
}

function showResult(won) {
  game.phase = 'over'; view.phase = 'over';
  const overlay = document.getElementById('result-overlay');
  const title = document.getElementById('result-title');
  const text = document.getElementById('result-text');
  const stats = document.getElementById('result-stats');
  const btn = document.getElementById('result-btn');
  const hint = document.getElementById('result-hint');
  const lastMap = game.mapIndex >= MAPS.length - 1;
  if (won && lastMap) {
    title.textContent = '🏮 The Dawn Returns';
    text.textContent = 'The Gloam Herald breaks like thin ice. Somewhere beyond the shrine, the sky remembers how to be morning. The banner of Emberfall flies over a lit road.';
    btn.textContent = 'Play the campaign again';
    sfx.victory(); showBanner('Campaign Won!', 'win');
  } else if (won) {
    title.textContent = '✦ Road Held';
    text.textContent = `${game.map.title} is won in ${game.turn} turns. The host recoils — but the next road is darker. Lanterns are relit and wounds mended between battles.`;
    btn.textContent = `March on: ${MAPS[game.mapIndex + 1].title}`;
    sfx.victory(); showBanner('Victory!', 'win');
  } else {
    title.textContent = '🌑 The Lanterns Go Out';
    text.textContent = 'One by one the lights gutter and die, and the road belongs to the dark again. But a banner can be raised twice.';
    btn.textContent = 'Retry this battle';
    sfx.defeat(); showBanner('Defeat', 'lose');
  }
  stats.innerHTML = `Turns this battle: <b>${game.turn}</b> · Shadows routed: <b>${game.stats.kills}</b> · ` +
    `Damage dealt: <b>${game.stats.damage}</b> · Keepers lost: <b>${game.stats.losses}</b>`;
  hint.textContent = won && !lastMap ? 'Your party is fully healed for the next battle.' : '';
  btn.onclick = () => {
    overlay.classList.remove('open');
    if (won && lastMap) { game.stats = { kills: 0, damage: 0, losses: 0 }; startBattle(0); }
    else if (won) startBattle(game.mapIndex + 1);
    else startBattle(game.mapIndex);
    showBanner(game.map.title, 'player');
  };
  refreshPanels();
  setTimeout(() => overlay.classList.add('open'), 900);
}

// ---- input wiring ----
function eventTile(event) {
  const rect = canvas.getBoundingClientRect();
  const c = Math.floor((event.clientX - rect.left) / rect.width * COLS);
  const r = Math.floor((event.clientY - rect.top) / rect.height * ROWS);
  return inBounds(c, r) ? { c, r } : null;
}
canvas.addEventListener('click', (event) => {
  const tile = eventTile(event);
  if (tile) handleTileClick(tile.c, tile.r);
});
canvas.addEventListener('mousemove', (event) => {
  const tile = eventTile(event);
  if (tile) handleHover(tile.c, tile.r);
});
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  view.abilityMode = false; view.forecastTarget = null; view.forecast = null;
  refreshOverlays(); refreshPanels();
});

document.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { document.getElementById('help-overlay').classList.toggle('open'); return; }
  if (k === 'm') { ensureAudio(); logEvent(setMuted(!isMuted()) ? 'Sound muted.' : 'Sound on.'); return; }
  if (game.phase !== 'player' || view.animating) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    const [dc, dr] = moves[k];
    view.cursor = {
      c: Math.max(0, Math.min(COLS - 1, view.cursor.c + dc)),
      r: Math.max(0, Math.min(ROWS - 1, view.cursor.r + dr)),
    };
    sfx.cursor();
    handleHover(view.cursor.c, view.cursor.r);
  } else if (k === 'enter' || k === ' ') {
    event.preventDefault();
    ensureAudio(); startAmbientPad();
    handleTileClick(view.cursor.c, view.cursor.r);
  } else if (k === 'escape') {
    view.abilityMode = false; view.forecastTarget = null; view.forecast = null;
    refreshOverlays(); refreshPanels();
  } else if (k === 'e') {
    endPlayerTurn();
  } else if (k === 'tab') {
    event.preventDefault();
    const ready = living('keepers').filter((u) => !u.acted);
    if (!ready.length) return;
    const idx = ready.indexOf(view.selected);
    selectUnit(ready[(idx + 1) % ready.length]);
  }
});

// ---- title screen ----
function buildTitleScreen() {
  const row = document.getElementById('diff-row');
  for (const [id, diff] of Object.entries(DIFFICULTIES)) {
    const btn = document.createElement('button');
    btn.textContent = diff.label;
    btn.title = diff.blurb;
    if (id === game.difficulty) btn.classList.add('sel');
    btn.addEventListener('click', () => {
      game.difficulty = id;
      game.difficultyLabel = diff.label;
      row.querySelectorAll('button').forEach((b) => b.classList.remove('sel'));
      btn.classList.add('sel');
      ensureAudio(); sfx.select();
    });
    row.appendChild(btn);
  }
  document.getElementById('start-btn').addEventListener('click', () => {
    ensureAudio(); startAmbientPad();
    document.getElementById('title-overlay').classList.remove('open');
    game.stats = { kills: 0, damage: 0, losses: 0 };
    startBattle(0);
    showBanner(MAPS[0].title, 'player');
    sfx.turn();
    const first = living('keepers')[0];
    if (first) selectUnit(first);
  });
  document.getElementById('help-close').addEventListener('click', () => {
    document.getElementById('help-overlay').classList.remove('open');
  });
}

// ---- render loop: board, particles, floaters, drifting embers ----
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (Math.random() < 0.25 && view.particles.length < 90) {
    view.particles.push({
      x: Math.random() * BOARD_W, y: BOARD_H + 6,
      vx: 8 + Math.random() * 18, vy: -22 - Math.random() * 34,
      size: 1 + Math.random() * 2, alpha: 0.55, heat: Math.random(), life: 4,
    });
  }
  for (const p of view.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    p.alpha = Math.max(0, Math.min(0.95, p.life));
  }
  view.particles = view.particles.filter((p) => p.life > 0 && p.y > -12);
  for (const f of view.floaters) f.t += dt / 1.35;
  view.floaters = view.floaters.filter((f) => f.t < 1);
  drawScene(ctx, game, view, now);
  requestAnimationFrame(frame);
}

// Boot: title over a staged first battle, or a deterministic screenshot scene.
buildTitleScreen();
startBattle(0, { seed: 20261213 });
game.phase = 'title'; view.phase = 'title';
document.getElementById('title-overlay').classList.add('open');
refreshPanels();
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) {
  document.getElementById('title-overlay').classList.remove('open');
  stageShot(Number(shotParam), {
    game, view, startBattle, selectUnit, refreshOverlays, refreshPanels,
    armForecast, addFloater, burst, logEvent, showBanner, living,
  });
}
requestAnimationFrame(frame);
