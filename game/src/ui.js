// ui.js — the DOM sidebar: battle header, turn order, selected-unit card,
// combat forecast panel, action buttons and the battle log. Rendering only;
// every decision lives in main.js, which passes handlers in.

import { ABILITIES, STATUSES } from './data.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function showBanner(text, tone = 'player') {
  const banner = $('banner');
  banner.textContent = text;
  banner.className = 'banner show ' + tone;
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => { banner.className = 'banner ' + tone; }, 1500);
}

export function renderHeader(state) {
  $('battle-title').textContent = state.map.title;
  $('battle-sub').textContent =
    `Turn ${state.turn} · ${state.phase === 'player' ? 'Keeper phase' : state.phase === 'enemy' ? 'Shadow phase' : ''} · ${state.difficultyLabel}`;
  const keepers = state.units.filter((u) => u.side === 'keepers' && u.hp > 0).length;
  const host = state.units.filter((u) => u.side === 'host' && u.hp > 0).length;
  $('army-counts').innerHTML =
    `<span class="count-keepers">🏮 ${keepers} keepers</span><span class="count-host">🌑 ${host} shadow host</span>`;
}

// Turn order: ready keepers first (in Tab order), then spent keepers, then
// the host in its activation order — the whole round at a glance.
export function renderTurnOrder(state, selected) {
  const keepers = state.units.filter((u) => u.side === 'keepers' && u.hp > 0);
  const ready = keepers.filter((u) => !u.acted);
  const spent = keepers.filter((u) => u.acted);
  const host = state.units.filter((u) => u.side === 'host' && u.hp > 0);
  const chip = (u, cls) => `
    <div class="order-chip ${cls} ${selected === u ? 'selected' : ''}" title="${esc(u.name)} the ${esc(u.cls.name)}">
      <span class="chip-dot" style="background:${u.cls.color}"></span>
      <span class="chip-name">${esc(u.name)}</span>
      <span class="chip-hp">${u.hp}/${u.maxHp}</span>
    </div>`;
  $('turn-order').innerHTML =
    `<div class="order-label">Turn order</div>` +
    ready.map((u) => chip(u, 'ready')).join('') +
    spent.map((u) => chip(u, 'spent')).join('') +
    `<div class="order-divider">— shadow host acts —</div>` +
    host.map((u) => chip(u, 'host')).join('');
}

function statusLine(unit) {
  const parts = [];
  if (unit.status.burn) parts.push(`${STATUSES.burn.icon} Burning (${unit.status.burn})`);
  if (unit.status.slow) parts.push(`${STATUSES.slow.icon} Slowed`);
  if (unit.status.shield) parts.push(`${STATUSES.shield.icon} Shield ${unit.status.shield}`);
  if (unit.status.mark) parts.push(`${STATUSES.mark.icon} Marked`);
  return parts.length ? `<div class="status-line">${parts.join(' · ')}</div>` : '';
}

export function renderUnitCard(state, unit, terrain) {
  const card = $('unit-card');
  if (!unit) {
    card.innerHTML = `<div class="card-empty">Select a keeper to see their card.<br>
      <span>Blue tiles: move · Red frame: attack reach · Hover an enemy for the forecast.</span></div>`;
    return;
  }
  const ability = unit.cls.ability ? ABILITIES[unit.cls.ability] : null;
  const hpFrac = Math.max(0, unit.hp / unit.maxHp);
  card.innerHTML = `
    <div class="card-head">
      <span class="card-swatch" style="background:${unit.cls.color}"></span>
      <div>
        <div class="card-name">${esc(unit.name)} <span class="card-class">${esc(unit.cls.name)}</span></div>
        <div class="card-role">${esc(unit.cls.role)}</div>
      </div>
      <div class="card-hp">${unit.hp}<span>/${unit.maxHp} HP</span></div>
    </div>
    <div class="hp-bar"><div class="hp-fill ${hpFrac > 0.5 ? 'good' : hpFrac > 0.25 ? 'hurt' : 'critical'}" style="width:${hpFrac * 100}%"></div></div>
    <div class="stat-grid">
      <span>⚔ Atk <b>${unit.cls.atk}</b></span><span>🛡 Def <b>${unit.cls.def}</b></span>
      <span>👣 Move <b>${unit.cls.move}</b></span><span>🎯 Range <b>${unit.cls.range[0]}–${unit.cls.range[1]}</b></span>
      <span>💥 Crit <b>${unit.cls.crit}%</b></span><span>🌲 ${esc(terrain.name)}</span>
    </div>
    <div class="terrain-blurb">${esc(terrain.blurb)}</div>
    ${statusLine(unit)}
    ${ability ? `<div class="ability-box">
      <b>✦ ${esc(ability.name)}</b> ${unit.cooldown > 0 ? `<span class="cd">cooldown ${unit.cooldown}</span>` : '<span class="cd ready">ready</span>'}
      <div>${esc(ability.blurb)}</div></div>` : ''}`;
}

// The forecast panel: both sides of the exchange, before anyone commits.
export function renderForecast(attacker, defender, fc) {
  const panel = $('forecast');
  if (!attacker || !defender || !fc) {
    panel.innerHTML = `<div class="forecast-empty">Combat forecast appears here when you aim at an enemy.</div>`;
    panel.classList.remove('armed');
    return;
  }
  panel.classList.add('armed');
  const counter = fc.counter
    ? `<div class="fc-counter">Counter: <b>${fc.counter.dmg}</b> dmg · ${fc.counter.hit}% hit · ${fc.counter.crit}% crit</div>`
    : `<div class="fc-counter safe">No counterattack</div>`;
  panel.innerHTML = `
    <div class="fc-title">⚔ ${esc(attacker.name)} → ${esc(defender.name)} ${fc.kills ? '<span class="fc-lethal">LETHAL</span>' : ''}</div>
    <div class="fc-main"><span class="fc-dmg">${fc.dmg}</span><span class="fc-label">damage</span>
      <span class="fc-hit">${fc.hit}% hit</span><span class="fc-crit">${fc.crit}% crit</span></div>
    <div class="fc-hp">${esc(defender.name)}: ${defender.hp} HP → <b>${Math.max(0, defender.hp - Math.max(0, fc.dmg - (defender.status.shield || 0)))}</b> if it lands</div>
    ${counter}
    ${fc.notes.length ? `<div class="fc-notes">${fc.notes.map(esc).join(' · ')}</div>` : ''}
    <div class="fc-confirm">Click the enemy again or press Enter to strike · Esc to cancel</div>`;
}

export function renderActions(state, selected, handlers) {
  const bar = $('actions');
  bar.innerHTML = '';
  const mk = (label, fn, { disabled = false, primary = false, title = '' } = {}) => {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.disabled = disabled;
    btn.title = title;
    if (primary) btn.className = 'primary';
    btn.addEventListener('click', fn);
    bar.appendChild(btn);
    return btn;
  };
  if (state.phase !== 'player') {
    mk('Shadow host is moving…', () => {}, { disabled: true });
    return;
  }
  if (selected && !selected.acted) {
    const ability = selected.cls.ability ? ABILITIES[selected.cls.ability] : null;
    if (ability) {
      mk(`✦ ${ability.name}${selected.cooldown > 0 ? ` (${selected.cooldown})` : ''}`,
        handlers.onAbility,
        { disabled: selected.cooldown > 0, title: ability.blurb });
    }
    mk('Wait', handlers.onWait, { title: 'End this keeper’s activation' });
  }
  mk('End Turn (E)', handlers.onEndTurn, { primary: true, title: 'Hand the dusk to the shadow host' });
}

const logLines = [];
export function logEvent(text, tone = '') {
  logLines.unshift({ text, tone });
  if (logLines.length > 7) logLines.pop();
  $('battle-log').innerHTML = logLines
    .map((l) => `<div class="log-line ${l.tone}">${esc(l.text)}</div>`)
    .join('');
}
export function clearLog() {
  logLines.length = 0;
  $('battle-log').innerHTML = '';
}
