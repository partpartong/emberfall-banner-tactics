// render.js — all canvas art for Emberfall Banner, drawn procedurally: dusk
// terrain tiles with hand-placed detail, a distinct vector silhouette per
// class, move/attack overlays that frame tiles instead of burying them, HP
// bars, status pips, floating combat text and ember particles.

import { COLS, ROWS, TILE } from './data.js';
import { key } from './board.js';

export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

// Deterministic per-tile hash so grass tufts and stones never flicker.
function tileHash(c, r, salt = 0) {
  let h = (c * 374761393 + r * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const GROUND = {
  '.': ['#4a5d3a', '#435636'], r: ['#8a6f4d', '#7d6444'], f: ['#33502f', '#2c472a'],
  h: ['#6e5a44', '#63503c'], w: ['#1d3a4a', '#18303e'], F: ['#7a6a52', '#6f6049'],
  b: ['#8d8577', '#7e7668'], s: ['#5d5468', '#534b5e'],
};

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrainTile(ctx, code, c, r, time) {
  const x = c * TILE, y = r * TILE;
  const [a, b] = GROUND[code] ?? GROUND['.'];
  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, a);
  grad.addColorStop(1, b);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, TILE, TILE);

  if (code === '.' || code === 'f') {
    ctx.strokeStyle = 'rgba(190,220,140,0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = x + 8 + tileHash(c, r, i) * (TILE - 16);
      const gy = y + 14 + tileHash(c, r, i + 9) * (TILE - 20);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 8);
      ctx.stroke();
    }
  }
  if (code === 'r') {
    ctx.fillStyle = 'rgba(60,44,26,0.35)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(x + 10 + tileHash(c, r, i + 3) * 52, y + 12 + tileHash(c, r, i + 6) * 48, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (code === 'f') drawPine(ctx, x + TILE / 2, y + TILE - 8, 1);
  if (code === 'h') {
    ctx.fillStyle = '#57452f';
    ctx.beginPath();
    ctx.moveTo(x + 6, y + TILE - 10);
    ctx.lineTo(x + TILE / 2, y + 14);
    ctx.lineTo(x + TILE - 6, y + TILE - 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(x + TILE / 2 - 9, y + 28);
    ctx.lineTo(x + TILE / 2, y + 14);
    ctx.lineTo(x + TILE / 2 + 9, y + 28);
    ctx.lineTo(x + TILE / 2 + 3, y + 33);
    ctx.lineTo(x + TILE / 2 - 4, y + 30);
    ctx.closePath();
    ctx.fill();
  }
  if (code === 'w') {
    ctx.strokeStyle = 'rgba(140,200,230,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = y + 16 + i * 20 + Math.sin(time / 700 + c + i) * 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, wy);
      ctx.quadraticCurveTo(x + TILE / 2, wy - 6, x + TILE - 8, wy);
      ctx.stroke();
    }
  }
  if (code === 'b') {
    ctx.fillStyle = '#6f675a';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 4, y + 6 + i * 17, TILE - 8, 12);
    ctx.fillStyle = '#4c463c';
    ctx.fillRect(x, y, 6, TILE);
    ctx.fillRect(x + TILE - 6, y, 6, TILE);
  }
  if (code === 'F') {
    ctx.fillStyle = '#5d5142';
    ctx.fillRect(x + 8, y + 16, TILE - 16, TILE - 24);
    ctx.fillStyle = '#8a7a5c';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 8 + i * 15, y + 8, 10, 12);
    drawLantern(ctx, x + TILE / 2, y + TILE / 2 + 4, 1.1, time);
  }
  if (code === 's') {
    ctx.fillStyle = '#453d52';
    ctx.fillRect(x + 12, y + TILE - 22, TILE - 24, 10);
    ctx.fillStyle = '#6b5f80';
    ctx.fillRect(x + TILE / 2 - 5, y + 16, 10, TILE - 36);
    ctx.fillStyle = '#c9a7ff';
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + 14, 5 + Math.sin(time / 500 + c) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,16,10,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
}

function drawPine(ctx, cx, baseY, scale) {
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(cx - 3 * scale, baseY - 12 * scale, 6 * scale, 12 * scale);
  const layers = [[26, 30], [20, 24], [13, 18]];
  let y = baseY - 8 * scale;
  for (const [w, h] of layers) {
    ctx.fillStyle = '#1f3d26';
    ctx.beginPath();
    ctx.moveTo(cx - w * scale, y);
    ctx.lineTo(cx, y - h * scale);
    ctx.lineTo(cx + w * scale, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(120,190,110,0.35)';
    ctx.beginPath();
    ctx.moveTo(cx, y - h * scale);
    ctx.lineTo(cx + w * scale, y);
    ctx.lineTo(cx, y);
    ctx.closePath();
    ctx.fill();
    y -= h * 0.55 * scale;
  }
}

function drawLantern(ctx, cx, cy, scale, time) {
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26 * scale);
  glow.addColorStop(0, 'rgba(255,190,90,0.75)');
  glow.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 26 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a18';
  ctx.fillRect(cx - 6 * scale, cy - 9 * scale, 12 * scale, 18 * scale);
  ctx.fillStyle = `rgba(255,${200 + Math.floor(Math.sin(time / 180) * 30)},110,1)`;
  ctx.fillRect(cx - 4 * scale, cy - 6 * scale, 8 * scale, 12 * scale);
}

// One silhouette per class: cloak/body shape, headgear and weapon all differ
// so a player can read the board at a glance.
function drawUnitBody(ctx, unit, cx, cy, time) {
  const cls = unit.cls;
  const bob = Math.sin(time / 420 + unit.id * 1.7) * 1.6;
  const s = cls.boss ? 1.35 : unit.classId === 'husk' ? 1.2 : 1;
  const y = cy + bob;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(s, s);
  if (unit.side === 'host') ctx.scale(-1, 1);

  // cloak / body
  ctx.fillStyle = cls.color;
  ctx.beginPath();
  if (unit.classId === 'husk' || unit.classId === 'herald') {
    ctx.moveTo(-17, 20); ctx.lineTo(-14, -8); ctx.lineTo(0, -16); ctx.lineTo(14, -8); ctx.lineTo(17, 20);
  } else if (unit.classId === 'mender' || unit.classId === 'acolyte') {
    ctx.moveTo(-13, 21); ctx.lineTo(-6, -12); ctx.lineTo(6, -12); ctx.lineTo(13, 21);
  } else if (unit.classId === 'shade') {
    ctx.moveTo(-12, 21); ctx.quadraticCurveTo(-14, -6, 0, -15); ctx.quadraticCurveTo(14, -6, 12, 21);
    ctx.lineTo(6, 16); ctx.lineTo(0, 21); ctx.lineTo(-6, 16);
  } else {
    ctx.moveTo(-12, 20); ctx.lineTo(-9, -10); ctx.lineTo(9, -10); ctx.lineTo(12, 20);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = cls.accent;
  ctx.fillRect(-11, 8, 22, 5); // belt / sash

  // head
  ctx.fillStyle = unit.side === 'host' ? '#cfd2e8' : '#f0c8a0';
  ctx.beginPath();
  ctx.arc(0, -17, 8, 0, Math.PI * 2);
  ctx.fill();
  // eyes: keepers warm dots, host glowing slits
  ctx.fillStyle = unit.side === 'host' ? '#ff5d73' : '#33241a';
  ctx.fillRect(-4.5, -18, 3, 2.4);
  ctx.fillRect(1.5, -18, 3, 2.4);

  // headgear + weapon per class
  ctx.strokeStyle = '#e9e2d0';
  ctx.fillStyle = cls.accent;
  ctx.lineWidth = 3;
  switch (unit.classId) {
    case 'warden':
      ctx.fillRect(-9, -27, 18, 7); // helm band
      ctx.fillStyle = '#c8ccd4'; roundedRect(ctx, 8, -12, 15, 26, 5); ctx.fill(); // shield
      ctx.fillStyle = '#e8b34b'; ctx.beginPath(); ctx.arc(15.5, 1, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dfe3ea'; ctx.beginPath(); ctx.moveTo(-11, 6); ctx.lineTo(-19, -12); ctx.stroke();
      break;
    case 'lancer':
      ctx.beginPath(); ctx.moveTo(-8, -24); ctx.lineTo(0, -34); ctx.lineTo(8, -24); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(10, 18); ctx.lineTo(20, -30); ctx.stroke();
      ctx.fillStyle = '#e8ecf2'; ctx.beginPath(); ctx.moveTo(20, -38); ctx.lineTo(15, -27); ctx.lineTo(25, -27); ctx.closePath(); ctx.fill();
      break;
    case 'archer':
      ctx.beginPath(); ctx.moveTo(-9, -20); ctx.quadraticCurveTo(0, -34, 9, -20); ctx.lineTo(5, -18); ctx.lineTo(-5, -18); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(13, -4, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,200,0.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(18.4, -20); ctx.lineTo(18.4, 12); ctx.stroke();
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(18, -4, 3.4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'mender':
      ctx.strokeStyle = '#92600a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(12, 18); ctx.lineTo(12, -22); ctx.stroke();
      drawLantern(ctx, 12, -28, 0.8, time);
      ctx.fillStyle = '#fff7e0'; ctx.fillRect(-9, -26, 18, 5);
      break;
    case 'runesmith':
      ctx.fillRect(-10, -28, 20, 8);
      ctx.fillStyle = '#c9a7ff'; ctx.fillRect(-2, -26, 4, 4);
      ctx.strokeStyle = '#5b4632'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(10, 14); ctx.lineTo(18, -12); ctx.stroke();
      ctx.fillStyle = '#8d93a5'; roundedRect(ctx, 9, -24, 19, 13, 3); ctx.fill();
      ctx.fillStyle = '#c9a7ff'; ctx.font = 'bold 10px Georgia'; ctx.fillText('ᚱ', 14, -14);
      break;
    case 'shade':
      ctx.fillStyle = cls.accent;
      ctx.beginPath(); ctx.moveTo(-9, -20); ctx.quadraticCurveTo(0, -36, 10, -20); ctx.lineTo(4, -16); ctx.lineTo(-5, -16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#b8c4e8'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(20, -8); ctx.stroke();
      break;
    case 'husk':
      ctx.fillStyle = cls.accent;
      ctx.beginPath(); ctx.moveTo(-12, -22); ctx.lineTo(-20, -32); ctx.lineTo(-6, -28); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(12, -22); ctx.lineTo(20, -32); ctx.lineTo(6, -28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#4c4238'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(13, 8); ctx.lineTo(22, 18); ctx.stroke();
      break;
    case 'spitter':
      ctx.fillStyle = '#a7c957';
      ctx.beginPath(); ctx.arc(0, -6, 9, 0, Math.PI * 2); ctx.fill(); // throat sac
      ctx.strokeStyle = cls.accent; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-8, -24); ctx.lineTo(-14, -34); ctx.moveTo(8, -24); ctx.lineTo(14, -34); ctx.stroke();
      break;
    case 'acolyte':
      ctx.beginPath(); ctx.moveTo(-9, -20); ctx.quadraticCurveTo(0, -36, 9, -20); ctx.lineTo(4, -15); ctx.lineTo(-4, -15); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6d6875'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(12, 18); ctx.lineTo(12, -20); ctx.stroke();
      ctx.fillStyle = '#e5989b'; ctx.beginPath(); ctx.arc(12, -25, 5, 0, Math.PI * 2); ctx.fill();
      break;
    case 'herald':
      ctx.fillStyle = '#2b0a14';
      ctx.beginPath(); ctx.moveTo(-13, -24); ctx.lineTo(-24, -40); ctx.lineTo(-5, -30); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(13, -24); ctx.lineTo(24, -40); ctx.lineTo(5, -30); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(12, 10); ctx.lineTo(26, -22); ctx.stroke();
      ctx.fillStyle = '#ff5d73'; ctx.beginPath(); ctx.arc(0, -2, 4.5, 0, Math.PI * 2); ctx.fill();
      break;
    default: break;
  }
  ctx.restore();
}

function drawUnit(ctx, unit, view, time) {
  const cx = unit.px ?? unit.c * TILE + TILE / 2;
  const cy = unit.py ?? unit.r * TILE + TILE / 2;
  const spent = unit.side === 'keepers' && unit.acted && view.phase === 'player';
  ctx.save();
  if (spent) ctx.globalAlpha = 0.55;
  if (unit.deathT !== undefined) ctx.globalAlpha = Math.max(0, 1 - unit.deathT);

  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'keepers' ? '#ffc65c' : '#ff5d73';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 21, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (view.selected === unit) {
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 3;
    const pulse = 24 + Math.sin(time / 200) * 2.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, pulse, pulse * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (view.forecastTarget === unit) {
    ctx.strokeStyle = '#ffdf6b';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(cx, cy - 4, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  drawUnitBody(ctx, unit, cx, cy, time);

  // HP bar
  const w = unit.cls.boss ? 52 : 42;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,8,6,0.75)';
  roundedRect(ctx, cx - w / 2 - 1, cy + 29, w + 2, 8, 3); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#7fc96b' : frac > 0.25 ? '#e8b34b' : '#e05252';
  if (frac > 0) { roundedRect(ctx, cx - w / 2, cy + 30, w * frac, 6, 3); ctx.fill(); }
  if (unit.status.shield) {
    ctx.fillStyle = '#8ecae6';
    const sw = Math.min(w, (unit.status.shield / unit.maxHp) * w);
    ctx.fillRect(cx - w / 2, cy + 27.5, sw, 2.4);
  }
  ctx.fillStyle = '#fff8e7';
  ctx.font = 'bold 10px Georgia';
  ctx.textAlign = 'center';
  ctx.fillText(String(unit.hp), cx, cy + 44);

  // status pips
  const pips = [];
  if (unit.status.burn) pips.push('🔥');
  if (unit.status.slow) pips.push('🐌');
  if (unit.status.mark) pips.push('🏮');
  if (unit.status.shield) pips.push('🛡');
  ctx.font = '13px sans-serif';
  pips.forEach((pip, i) => ctx.fillText(pip, cx - 22 + i * 15, cy - 34));
  ctx.restore();
}

function drawOverlays(ctx, view, time) {
  if (view.reachable) {
    for (const tile of view.reachable.values()) {
      ctx.fillStyle = 'rgba(74,144,255,0.20)';
      ctx.fillRect(tile.c * TILE + 2, tile.r * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(190,220,255,0.9)';
      ctx.beginPath(); ctx.arc(tile.c * TILE + TILE / 2, tile.r * TILE + TILE / 2, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (view.attackTiles) {
    for (const tile of view.attackTiles.values()) {
      if (view.reachable?.has(key(tile.c, tile.r))) continue;
      ctx.fillStyle = 'rgba(255,70,70,0.16)';
      ctx.fillRect(tile.c * TILE + 2, tile.r * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,90,90,0.55)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(tile.c * TILE + 3, tile.r * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (view.abilityTiles) {
    for (const tile of view.abilityTiles.values()) {
      ctx.fillStyle = 'rgba(190,120,255,0.30)';
      ctx.fillRect(tile.c * TILE + 2, tile.r * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(220,170,255,0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(tile.c * TILE + 3, tile.r * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (view.pathPreview?.length) {
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -time / 40;
    ctx.beginPath();
    view.pathPreview.forEach((p, i) => {
      const x = p.c * TILE + TILE / 2, y = p.r * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (view.cursor) {
    const { c, r } = view.cursor;
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 3;
    const x = c * TILE + 3, y = r * TILE + 3, s = TILE - 6, arm = 14;
    for (const [sx, sy, dx, dy] of [[x, y, 1, 1], [x + s, y, -1, 1], [x, y + s, 1, -1], [x + s, y + s, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(sx + dx * arm, sy);
      ctx.lineTo(sx, sy);
      ctx.lineTo(sx, sy + dy * arm);
      ctx.stroke();
    }
  }
}

const FLOATER_COLORS = {
  damage: '#ffd166', crit: '#ff8fa3', miss: '#cfd8dc', heal: '#95d5b2',
  burn: '#ff9e5e', info: '#fff3c4', shield: '#8ecae6',
};

export function drawScene(ctx, state, view, time) {
  // dusk backdrop beyond the board edges
  const sky = ctx.createLinearGradient(0, 0, 0, BOARD_H);
  sky.addColorStop(0, '#2b2135');
  sky.addColorStop(1, '#17121f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) drawTerrainTile(ctx, state.rows[r][c], c, r, time);
  }
  drawOverlays(ctx, view, time);

  const sorted = [...state.units].filter((u) => u.hp > 0 || u.deathT !== undefined)
    .sort((a, b) => (a.py ?? a.r) - (b.py ?? b.r));
  for (const unit of sorted) drawUnit(ctx, unit, view, time);

  // ember particles drifting up
  for (const p of view.particles ?? []) {
    ctx.fillStyle = `rgba(255,${150 + Math.floor(p.heat * 80)},60,${p.alpha})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // floating combat text
  ctx.textAlign = 'center';
  for (const f of view.floaters ?? []) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.t);
    ctx.font = `bold ${f.big ? 26 : 19}px Georgia`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,10,5,0.85)';
    const y = f.y - f.t * 46;
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = FLOATER_COLORS[f.tone] ?? '#ffffff';
    ctx.fillText(f.text, f.x, y);
    ctx.restore();
  }

  // soft vignette to seat the board in the dusk
  const vig = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.45, BOARD_W / 2, BOARD_H / 2, BOARD_W * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(10,6,14,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
}
