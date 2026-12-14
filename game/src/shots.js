// shots.js — deterministic screenshot staging via ?shot=1..4. Each scene is
// the real game arranged into a readable moment: cover with move/attack
// overlays, an armed combat forecast, mid-battle status chaos, and the boss
// map with Ember Rain targeting. No pixels are faked; the headless browser
// renders exactly what a player would see.

import { areaTiles, key } from './board.js';
import { forecastAttack } from './combat.js';

function place(unit, c, r) {
  if (!unit) return;
  unit.c = c; unit.r = r;
  unit.px = c * 72 + 36; unit.py = r * 72 + 36;
}
const byClass = (game, side, classId) =>
  game.units.find((u) => u.side === side && u.classId === classId);
const allByClass = (game, side, classId) =>
  game.units.filter((u) => u.side === side && u.classId === classId);

export function stageShot(n, api) {
  const { game, view } = api;
  game.difficulty = 'standard';
  game.difficultyLabel = 'Standard';

  if (n === 1) {
    // Cover: Battle I, Sella selected at the ford — blue move range, red
    // attack reach, turn order and unit card all visible.
    api.startBattle(0, { seed: 1101 });
    const lancer = byClass(game, 'keepers', 'lancer');
    place(lancer, 3, 3);
    place(byClass(game, 'keepers', 'warden'), 4, 3);
    place(byClass(game, 'keepers', 'archer'), 2, 2);
    place(byClass(game, 'host', 'husk'), 6, 3);
    api.selectUnit(lancer);
    view.cursor = { c: 5, r: 3 };
    api.logEvent('Sella eyes the bridge: blue to move, red to strike.', 'big');
  } else if (n === 2) {
    // Forecast: Ivo on the hill aiming at the brute — damage, hit, crit,
    // counterattack and terrain notes in the panel.
    api.startBattle(0, { seed: 2202 });
    const archer = byClass(game, 'keepers', 'archer');
    const husk = byClass(game, 'host', 'husk');
    place(archer, 8, 5); // cinder hill: +1 bow range
    place(husk, 8, 3);
    husk.status.mark = 1;
    husk.hp = 31;
    place(byClass(game, 'keepers', 'warden'), 7, 4);
    place(byClass(game, 'keepers', 'mender'), 7, 6);
    api.selectUnit(archer);
    view.forecastTarget = husk;
    view.inspected = husk;
    view.forecast = forecastAttack(game.rows, archer, husk);
    view.cursor = { c: husk.c, r: husk.r };
    api.refreshPanels();
    api.logEvent('Forecast: marked brute, hill bonus, no counter at this range.', 'big');
  } else if (n === 3) {
    // Mid-battle: Battle II, burning/slowed/shielded units, floating damage,
    // shadow phase banner.
    api.startBattle(1, { seed: 3303 });
    game.turn = 3;
    const warden = byClass(game, 'keepers', 'warden');
    const archer = byClass(game, 'keepers', 'archer');
    const mender = byClass(game, 'keepers', 'mender');
    const husk = byClass(game, 'host', 'husk');
    const shades = allByClass(game, 'host', 'shade');
    place(warden, 5, 3); warden.hp = 24; warden.status.shield = 8;
    place(archer, 4, 4); archer.hp = 15; archer.status.slow = 1;
    place(mender, 5, 5);
    place(husk, 5, 2); husk.hp = 22; husk.status.burn = 2; husk.status.mark = 1;
    if (shades[0]) { place(shades[0], 6, 3); shades[0].hp = 11; }
    if (shades[1]) { place(shades[1], 4, 2); shades[1].status.burn = 1; }
    game.phase = 'enemy'; view.phase = 'enemy';
    api.selectUnit(null);
    view.inspected = husk;
    api.addFloater(husk, 'CRIT −16', 'crit', true);
    api.addFloater(warden, '🛡 absorbed 8', 'shield');
    api.addFloater(archer, '🐌 Slowed!', 'info');
    if (shades[0]) api.addFloater(shades[0], 'MISS — pinewood cover', 'miss');
    for (const f of view.floaters) f.t = 0.18;
    api.burst(husk, 18, 1);
    api.showBanner('Shadow Phase', 'enemy');
    api.logEvent('The brute burns, marked and shield-checked. The host answers.', 'big');
    api.refreshOverlays();
    api.refreshPanels();
  } else {
    // Boss map: Battle III, Ember Rain targeting over the shrine guard.
    api.startBattle(2, { seed: 4404 });
    game.turn = 2;
    const archer = byClass(game, 'keepers', 'archer');
    const herald = byClass(game, 'host', 'herald');
    place(archer, 5, 5);
    place(byClass(game, 'keepers', 'warden'), 4, 5);
    place(byClass(game, 'keepers', 'runesmith'), 6, 5);
    place(byClass(game, 'keepers', 'mender'), 5, 6);
    place(byClass(game, 'keepers', 'lancer'), 6, 6);
    herald.hp = 47; herald.status.mark = 1;
    api.selectUnit(archer);
    view.abilityMode = true;
    view.abilityTiles = new Map(areaTiles({ c: 5, r: 1 }, 1).map((t) => [key(t.c, t.r), t]));
    view.inspected = herald;
    view.cursor = { c: 5, r: 1 };
    api.addFloater(herald, '🏮 Marked!', 'info', true);
    for (const f of view.floaters) f.t = 0.15;
    api.logEvent('Ember Rain over the shrine: the Herald is marked and burning next.', 'big');
    api.refreshPanels();
  }
}
