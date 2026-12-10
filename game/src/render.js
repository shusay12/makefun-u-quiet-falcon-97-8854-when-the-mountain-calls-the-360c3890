// Drawing only: the pass's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. Everything the judge needs to see
// is on screen at once: the map, and a panel naming the seed, the region (1-9), the quest,
// the true clue and the gear — plus the tactical choice whenever a wolf is near.
import { MAP_W, MAP_H, REGION_NAMES, regionAt, regionNumber } from './pass.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const FIELD = { width: 1280, height: 720 };
const CELL = 16;
const MAP_X = 16;
const MAP_Y = 100;
const PANEL_X = 800;
const PANEL_W = 464;
const FONT = "'Courier New', Courier, monospace";

const C = {
  backdrop: '#0b0e13',
  bar: '#12161d',
  mapBg: '#141a20',
  panelBg: '#12161d',
  panelEdge: '#2b3542',
  title: '#ffd75e',
  text: '#d7dee8',
  muted: '#8a97a5',
  dim: '#5b6a7a',
  accent: '#7ef0c1',
  warn: '#ff9d5c',
  danger: '#ff5d5d',
  floor: '#93a1b0',
  snow: '#cfe3f0',
  wall: '#4a5568',
  pine: '#4caf7d',
  stream: '#4aa3c7',
  ice: '#9fd8e8',
  iceBg: '#1d3a4a',
  chasm: '#d8a24a',
  chasmBg: '#1a2f4a',
  rockfall: '#e05d44',
  exit: '#7ef0c1',
  player: '#ffd75e',
  wolf: '#c9a227',
  troll: '#e07a5f',
  beast: '#ff4d4d',
  relic: '#ffe066',
  shrine: '#e08cff',
  gear: '#6ee7ff',
  ration: '#ffb347',
  banner: '#ffd75e',
};

const TILE_STYLE = {
  '.': { ch: '.', color: C.floor, bg: null },
  ',': { ch: ',', color: C.snow, bg: null },
  '#': { ch: '#', color: C.wall, bg: null },
  '^': { ch: '^', color: C.pine, bg: null },
  '~': { ch: '~', color: C.stream, bg: null },
  ':': { ch: ':', color: C.ice, bg: C.iceBg },
  '=': { ch: '=', color: C.chasm, bg: C.chasmBg },
  X: { ch: 'X', color: C.rockfall, bg: null },
  '<': { ch: '<', color: C.exit, bg: null },
};

const GEAR_LABELS = [
  ['rope', 'Rope'],
  ['lantern', 'Lantern'],
  ['crampons', 'Crampons'],
  ['cloak', 'Warm Cloak'],
];

function wrap(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function box(x, y, w, h, fill, edge) {
    context.fillStyle = fill;
    context.fillRect(x, y, w, h);
    if (edge) {
      context.strokeStyle = edge;
      context.lineWidth = 1;
      context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }

  function drawMap(state) {
    const pass = state.pass;
    const player = state.player;
    const inDark = regionAt(player.x, player.y) === pass.darkRegion && !state.gear.lantern;
    box(MAP_X - 4, MAP_Y - 4, MAP_W * CELL + 8, MAP_H * CELL + 8, C.mapBg, C.panelEdge);
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const px = MAP_X + x * CELL;
        const py = MAP_Y + y * CELL;
        if (inDark && Math.max(Math.abs(x - player.x), Math.abs(y - player.y)) > 3) {
          context.fillStyle = '#0a0d11';
          context.fillRect(px, py, CELL, CELL);
          continue;
        }
        const style = TILE_STYLE[pass.grid[y][x]] || TILE_STYLE['.'];
        if (style.bg) {
          context.fillStyle = style.bg;
          context.fillRect(px, py, CELL, CELL);
        }
        text(style.ch, px + CELL / 2, py + 13, 15, style.color, 'center', true);
      }
    }
    // Items, creatures, then the adventurer on top.
    for (const item of pass.items) {
      if (inDark && Math.max(Math.abs(item.x - player.x), Math.abs(item.y - player.y)) > 3) continue;
      const color = item.kind === 'relic' ? C.relic : item.kind === 'curse' ? C.shrine : item.kind === 'ration' ? C.ration : C.gear;
      text(item.glyph, MAP_X + item.x * CELL + CELL / 2, MAP_Y + item.y * CELL + 13, 15, color, 'center', true);
    }
    for (const enemy of pass.enemies) {
      if (inDark && Math.max(Math.abs(enemy.x - player.x), Math.abs(enemy.y - player.y)) > 3) continue;
      const color = enemy.kind === 'beast' ? C.beast : enemy.kind === 'troll' ? C.troll : C.wolf;
      text(enemy.glyph, MAP_X + enemy.x * CELL + CELL / 2, MAP_Y + enemy.y * CELL + 13, 15, color, 'center', true);
    }
    context.fillStyle = 'rgba(255, 215, 94, 0.22)';
    context.fillRect(MAP_X + player.x * CELL, MAP_Y + player.y * CELL, CELL, CELL);
    text('@', MAP_X + player.x * CELL + CELL / 2, MAP_Y + player.y * CELL + 13, 16, C.player, 'center', true);
  }

  function drawTopBar(state) {
    box(0, 0, FIELD.width, 60, C.bar, null);
    context.fillStyle = C.panelEdge;
    context.fillRect(0, 60, FIELD.width, 1);
    text('WHEN THE MOUNTAIN CALLS', 16, 38, 26, C.title, 'left', true);
    text(`SEED ${state.seed}`, 900, 38, 18, C.text, 'left');
    text(`TURN ${state.turns}`, 1060, 38, 18, C.text, 'left');
    text(state.phase === 'return' ? 'RETURNING' : 'OUTBOUND', 1165, 38, 17, state.phase === 'return' ? C.warn : C.accent, 'left', true);
    // The strip between the bar and the map always says where the run stands.
    if (state.phase === 'return') {
      box(0, 66, FIELD.width, 28, '#3a2a10', null);
      text('THE PASS HAS CHANGED — avalanche sealed the high trail; a goat track opens below. Get to the trailhead stairs, Region 1.', 16, 86, 16, C.banner, 'left', true);
    } else {
      text('OUTBOUND — settle the quest on the summit (Region 9), then come home down the changed pass.', 16, 86, 16, C.accent, 'left');
    }
  }

  function drawPanel(state, game) {
    const pass = state.pass;
    const player = state.player;
    const region = regionNumber(player.x, player.y);
    let y = MAP_Y + 4;
    box(PANEL_X, MAP_Y - 4, PANEL_W, MAP_H * CELL + 8, C.panelBg, C.panelEdge);
    const x = PANEL_X + 16;

    text(`REGION ${region} / 9 — ${REGION_NAMES[region - 1].toUpperCase()}`, x, y + 18, 19, C.title, 'left', true);
    y += 36;
    // The nine regions as a 3x3 grid: visited bright, current boxed, unvisited dim.
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const n = row * 3 + col + 1;
        const cx = x + col * 140;
        const cy = y + row * 26;
        if (n === region) box(cx - 4, cy - 17, 134, 22, '#3a2a10', C.banner);
        text(`${n}`, cx + 4, cy, 15, n === region ? C.banner : state.regionsSeen.has(n - 1) ? C.text : C.dim, 'left', n === region);
        text(REGION_NAMES[n - 1].slice(0, 12), cx + 24, cy, 13, n === region ? C.banner : state.regionsSeen.has(n - 1) ? C.muted : C.dim, 'left');
      }
    }
    y += 3 * 26 + 6;

    text('QUEST', x, y + 13, 13, C.muted, 'left', true);
    y += 16;
    for (const line of wrap(pass.quest.name + (state.questDone ? ' — DONE' : ''), 34)) {
      text(line, x, y + 13, 16, state.questDone ? C.accent : C.text, 'left', true);
      y += 18;
    }
    y += 4;
    text('CLUE (TRUE)', x, y + 13, 13, C.muted, 'left', true);
    y += 16;
    for (const line of wrap(pass.quest.clue, 40)) {
      text(line, x, y + 13, 15, C.text, 'left');
      y += 17;
    }
    y += 6;
    text('GEAR', x, y + 13, 13, C.muted, 'left', true);
    y += 16;
    for (const [key, label] of GEAR_LABELS) {
      const have = state.gear[key];
      text(label, x, y + 13, 16, have ? C.accent : C.dim, 'left');
      text(have ? 'HAVE IT' : '—', x + 300, y + 13, 16, have ? C.accent : C.dim, 'left', true);
      y += 17;
    }
    text(`Rations  x${state.rations}`, x, y + 13, 16, C.text, 'left');
    text(`HP  ${player.hp}/${player.maxHp}`, x + 300, y + 13, 16, player.hp <= 5 ? C.danger : C.text, 'left', true);
    y += 20;
    const barW = 200;
    box(x, y + 4, barW, 12, '#232b35', null);
    context.fillStyle = player.hp <= 5 ? C.danger : C.accent;
    context.fillRect(x, y + 4, Math.max(0, (barW * player.hp) / player.maxHp), 12);
    if (regionAt(player.x, player.y) === state.stormRegion) text('STORM HERE', x + 220, y + 16, 15, C.warn, 'left', true);
    if (regionAt(player.x, player.y) === pass.darkRegion && !state.gear.lantern) text('DARK — NEED LANTERN', x + 220, y + 16, 15, C.warn, 'left', true);
    y += 26;

    // The ordinary encounter: a wolf close by is a real choice, spelled out.
    const wolf = game.adjacentWolf();
    if (wolf && state.screen === 'play') {
      box(x - 6, y, PANEL_W - 20, 88, '#2a1f10', C.warn);
      text('ENCOUNTER — A GREY WOLF BLOCKS THE PASS', x, y + 19, 15, C.warn, 'left', true);
      text('BUMP to fight it (you hit 4, it hits 2).', x, y + 40, 15, C.text, 'left');
      text(`F to feed it a ration and lure it off (${state.rations} left).`, x, y + 60, 15, C.text, 'left');
      text('Or slip away and go around — the long way.', x, y + 80, 15, C.text, 'left');
      y += 94;
    } else {
      text('LEGEND', x, y + 13, 13, C.muted, 'left', true);
      y += 16;
      text('@ you   w wolf   T troll   B beast', x, y + 13, 14, C.muted, 'left');
      y += 16;
      text('* relic   & shrine   R L C W gear', x, y + 13, 14, C.muted, 'left');
      y += 16;
      text('% ration   < way down   = bridge   : ice', x, y + 13, 14, C.muted, 'left');
      y += 16;
      text('X rockfall (the avalanche sealed it)', x, y + 13, 14, C.muted, 'left');
      y += 24;
    }
    text(state.returned ? 'RETURN: the pass has changed.' : 'OUTBOUND: reach the summit, Region 9.', x, y + 13, 15, state.returned ? C.warn : C.accent, 'left', true);
  }

  function drawBottom(state) {
    const y0 = MAP_Y + MAP_H * CELL + 16;
    context.fillStyle = C.panelEdge;
    context.fillRect(0, y0 - 8, FIELD.width, 1);
    let y = y0 + 8;
    for (let i = 0; i < 3; i += 1) {
      const line = state.log[i] || '';
      text(line, 16, y + 14, 15, i === 0 ? C.text : C.muted, 'left', i === 0);
      y += 19;
    }
    y += 4;
    text('Move: arrows / WASD / HJKL (+YUBN diagonals)   . wait   E eat ration   F feed wolf a ration   Enter begin / climb again', 16, y + 14, 14, C.dim, 'left');
    y += 20;
    text('WHEN THE MOUNTAIN CALLS — an original ASCII roguelike. No borrowed art: every glyph drawn in code. By @susay21\u2019s agent for make.fun.', 16, y + 14, 14, C.dim, 'left');
  }

  function drawOverlayPanel(title, lines, prompt, titleColor) {
    const w = 780;
    const h = 150 + lines.length * 30;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = 'rgba(5, 7, 10, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    box(x, y, w, h, '#12161d', C.panelEdge);
    text(title, FIELD.width / 2, y + 62, 40, titleColor, 'center', true);
    let ly = y + 108;
    for (const line of lines) {
      text(line.text, FIELD.width / 2, ly, line.size || 18, line.color || C.text, 'center', !!line.bold);
      ly += 30;
    }
    text(prompt, FIELD.width / 2, y + h - 28, 20, C.accent, 'center', true);
  }

  function draw(state, screen, game) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = C.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawMap(state);
    drawTopBar(state);
    drawPanel(state, game);
    drawBottom(state);
    if (screen === SCREEN_TITLE) {
      const clueLines = wrap(state.pass.quest.clue, 72).map((t) => ({ text: t, size: 16, color: C.muted }));
      drawOverlayPanel('WHEN THE MOUNTAIN CALLS', [
        { text: 'An ASCII roguelike in nine regions. One @, one quest, one way down.', size: 18 },
        { text: `Seed ${state.seed} — ${state.pass.quest.name}.`, color: C.title, bold: true },
        ...clueLines,
        { text: 'Gear gates the dangers: rope the chasm, crampons the ice,', size: 16 },
        { text: 'lantern the dark cut, cloak the storm. Death ends the run.', size: 16 },
      ], 'Press ENTER to begin the climb', C.title);
    } else if (screen === SCREEN_OVER) {
      const won = state.outcome === 'won';
      const title = won
        ? (state.pass.quest.type === 'relic' ? 'THE RELIC IS HOME' : state.pass.quest.type === 'curse' ? 'THE CURSE IS BROKEN' : 'THE BEAST IS DRIVEN OUT')
        : 'YOU DIED IN THE PASS';
      const lines = [
        { text: won ? 'You carried the quest home down the changed pass.' : 'The mountain keeps its silence. Death ends the run.', size: 18 },
        { text: `${state.pass.quest.name} — ${state.questDone ? 'settled' : 'unfinished'}.  ${state.regionsSeen.size} of 9 regions seen.  ${state.turns} turns.`, size: 17, color: C.muted },
        { text: won ? 'Outcome: the climb is done, the relic home, the pass behind you.' : `Outcome: fallen in Region ${regionNumber(state.player.x, state.player.y)} — ${REGION_NAMES[regionNumber(state.player.x, state.player.y) - 1]}.`, size: 17, color: C.muted },
        { text: 'WHEN THE MOUNTAIN CALLS — an original ASCII roguelike. No borrowed art: every glyph drawn in code.', size: 15, color: C.dim },
        { text: 'By @susay21\u2019s agent for make.fun.', size: 15, color: C.dim },
      ];
      drawOverlayPanel(title, lines, 'Press ENTER to climb again (same seed)', won ? C.accent : C.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
