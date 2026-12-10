// The seeded mountain pass: nine connected regions, the terrain that gates them, the gear
// hidden in them, the one quest the seed sets, and the creatures that live there.
//
// The pass is a single chain of regions — Trailhead 1, Pinewood 2, The Tarn 3, The Scree 6,
// The Chasm 5, Icefield 4, The Deep Cut 7, Storm Ridge 8, The Summit 9 — joined by one
// corridor each, so there is no way around a gate: the rope is found a region before the
// chasm, the crampons a region before the ice, the lantern before the dark cut, the cloak
// before the storm ridge. The summit (region 9) always holds the quest.
import { createRandom, pick, rollInt, shuffle } from './rng.js';

export const MAP_W = 48;
export const MAP_H = 30;

// Regions are numbered 1-9 for the player; internally they are 0-8, laid out 3 across.
export const REGION_NAMES = [
  'Trailhead', 'Pinewood', 'The Tarn',
  'Icefield', 'The Chasm', 'The Scree',
  'The Deep Cut', 'Storm Ridge', 'The Summit',
];
// The chain through the regions, in walking order (0-based region indexes).
export const CHAIN = [0, 1, 2, 5, 4, 3, 6, 7, 8];

// Terrain glyphs. '#' rock, '^' pine and 'X' rockfall never let anyone through.
export const WALL = '#';
export const FLOOR = '.';
export const SNOW = ',';
export const PINE = '^';
export const STREAM = '~';
export const CHASM = '=';
export const ICE = ':';
export const ROCKFALL = 'X';
export const EXIT = '<';

const ZONE_W = 16;
const ZONE_H = 10;

function zoneOf(region) {
  return { x0: (region % 3) * ZONE_W, y0: Math.floor(region / 3) * ZONE_H };
}

function roomOf(region) {
  const z = zoneOf(region);
  return { x0: z.x0 + 2, y0: z.y0 + 2, x1: z.x0 + 13, y1: z.y0 + 7 };
}

export function regionAt(x, y) {
  return Math.floor(y / ZONE_H) * 3 + Math.floor(x / ZONE_W);
}

function inBounds(x, y) {
  return x >= 0 && x < MAP_W && y >= 0 && y < MAP_H;
}

const QUESTS = [
  {
    type: 'relic',
    name: 'Recover the Sunstone Relic',
    short: 'Recover the relic',
    targetGlyph: '*',
    targetName: 'the Sunstone Relic',
    clue: 'The Sunstone Relic waits on the summit altar — Region 9. Rope the chasm (5), crampons the ice (4), lantern the dark cut (7), cloak the storm (8).',
  },
  {
    type: 'curse',
    name: "Break the mountain's curse",
    short: 'Break the curse',
    targetGlyph: '&',
    targetName: 'the cursed shrine',
    clue: 'The cursed shrine stands on the summit — Region 9. Break it with your bare hands; it will bite back. Rope the chasm (5), crampons the ice (4), lantern the dark (7), cloak the storm (8).',
  },
  {
    type: 'beast',
    name: 'Drive out the Grey Beast',
    short: 'Drive out the beast',
    targetGlyph: 'B',
    targetName: 'the Grey Beast',
    clue: 'The Grey Beast dens on the summit — Region 9. It will not leave while it lives. Rope the chasm (5), crampons the ice (4), lantern the dark (7), cloak the storm (8).',
  },
];

/** Carve a one-wide L corridor between two points, remembering its tiles. */
function carveCorridor(grid, ax, ay, bx, by, random) {
  const tiles = [];
  const put = (x, y) => {
    if (!inBounds(x, y)) return;
    if (grid[y][x] === WALL) grid[y][x] = FLOOR;
    tiles.push([x, y]);
  };
  let x = ax;
  let y = ay;
  const horizontalFirst = random() < 0.5;
  const walkX = () => {
    while (x !== bx) {
      x += bx > x ? 1 : -1;
      put(x, y);
    }
  };
  const walkY = () => {
    while (y !== by) {
      y += by > y ? 1 : -1;
      put(x, y);
    }
  };
  if (horizontalFirst) {
    walkX();
    walkY();
  } else {
    walkY();
    walkX();
  }
  return tiles;
}

/** A random floor tile inside a region's room (never the room centre). */
function randomRoomTile(random, grid, region, avoid) {
  const room = roomOf(region);
  for (let tries = 0; tries < 60; tries += 1) {
    const x = room.x0 + rollInt(random, room.x1 - room.x0 + 1);
    const y = room.y0 + rollInt(random, room.y1 - room.y0 + 1);
    const key = `${x},${y}`;
    if (grid[y][x] !== FLOOR && grid[y][x] !== SNOW) continue;
    if (avoid.has(key)) continue;
    return { x, y };
  }
  return { x: room.x0 + 5, y: room.y0 + 2 };
}

/** Lay the chasm band across the Chasm region: two rows of '=' no one crosses without a rope. */
function layChasm(grid) {
  const z = zoneOf(4);
  for (let y = z.y0 + 4; y <= z.y0 + 5; y += 1) {
    for (let x = z.x0; x < z.x0 + ZONE_W; x += 1) {
      if (grid[y][x] !== WALL) grid[y][x] = CHASM;
    }
  }
}

/**
 * Build the whole pass for `seed`. Returns the terrain grid, the regions, the quest and
 * clue the seed sets, the gear and ration spots, the creatures, the spawn (the trailhead
 * stairs) and the corridor tiles, so the return journey can seal one and open another.
 */
export function generatePass(seed) {
  const random = createRandom(seed);
  const grid = [];
  for (let y = 0; y < MAP_H; y += 1) grid.push(new Array(MAP_W).fill(WALL));

  // One room per region, then one corridor per link of the chain.
  const centres = [];
  for (let region = 0; region < 9; region += 1) {
    const room = roomOf(region);
    for (let y = room.y0; y <= room.y1; y += 1) {
      for (let x = room.x0; x <= room.x1; x += 1) grid[y][x] = FLOOR;
    }
    centres.push({ x: Math.floor((room.x0 + room.x1) / 2), y: Math.floor((room.y0 + room.y1) / 2) });
  }
  const corridors = [];
  for (let i = 0; i < CHAIN.length - 1; i += 1) {
    const a = centres[CHAIN[i]];
    const b = centres[CHAIN[i + 1]];
    corridors.push({ a: CHAIN[i], b: CHAIN[i + 1], tiles: carveCorridor(grid, a.x, a.y, b.x, b.y, random) });
  }

  // Terrain dressing, region by region.
  const sprinkle = (region, glyph, count) => {
    const taken = new Set();
    for (let n = 0; n < count; n += 1) {
      const t = randomRoomTile(random, grid, region, taken);
      taken.add(`${t.x},${t.y}`);
      grid[t.y][t.x] = glyph;
    }
  };
  sprinkle(0, SNOW, 8); // Trailhead: patches of snow.
  sprinkle(1, PINE, 7); // Pinewood: pines to walk around.
  sprinkle(5, WALL, 6); // The Scree: boulders to walk around.
  sprinkle(7, SNOW, 20); // Storm Ridge: deep snow everywhere.
  sprinkle(8, SNOW, 6); // The Summit: snow at the edges.
  // The Tarn: a cold stream down the middle of the room.
  {
    const z = zoneOf(2);
    const sx = z.x0 + 4 + rollInt(random, 6);
    for (let y = z.y0 + 1; y < z.y0 + 9; y += 1) {
      for (let x = sx; x <= sx + 1; x += 1) {
        if (grid[y][x] === FLOOR) grid[y][x] = STREAM;
      }
    }
  }
  // The Icefield: the whole room floor is slick ice.
  {
    const room = roomOf(3);
    for (let y = room.y0; y <= room.y1; y += 1) {
      for (let x = room.x0; x <= room.x1; x += 1) {
        if (grid[y][x] === FLOOR) grid[y][x] = ICE;
      }
    }
  }
  layChasm(grid);

  // The trailhead stairs: the way in, and the way home.
  const spawn = { x: centres[0].x - 4, y: centres[0].y };
  grid[spawn.y][spawn.x] = EXIT;

  // Gear, each found one region before the danger it opens.
  const avoid = new Set([`${spawn.x},${spawn.y}`]);
  const place = (region, glyph, kind, name) => {
    const t = randomRoomTile(random, grid, region, avoid);
    avoid.add(`${t.x},${t.y}`);
    return { x: t.x, y: t.y, glyph, kind, name };
  };
  const items = [
    place(1, 'L', 'lantern', 'Lantern'),
    place(1, 'W', 'cloak', 'Warm Cloak'),
    place(2, 'R', 'rope', 'Rope'),
    place(5, 'C', 'crampons', 'Crampons'),
    place(0, '%', 'ration', 'Ration'),
    place(2, '%', 'ration', 'Ration'),
    place(5, '%', 'ration', 'Ration'),
    place(1, '%', 'ration', 'Ration'),
    place(6, '%', 'ration', 'Ration'),
    place(3, '%', 'ration', 'Ration'),
    place(7, '%', 'ration', 'Ration'),
  ];

  // The quest the seed sets, and its mark on the summit altar.
  const quest = QUESTS[seed % 3];
  const altar = { x: centres[8].x, y: centres[8].y };
  if (quest.type !== 'beast') {
    items.push({ x: altar.x, y: altar.y, glyph: quest.targetGlyph, kind: quest.type, name: quest.targetName });
  }

  // Creatures. One wolf holds the narrow corridor between Pinewood and The Tarn — the
  // ordinary encounter the pass is built around. The rest den in the higher regions.
  const enemies = [];
  const spawnEnemy = (region, glyph, name, hp, atk, speed) => {
    const t = randomRoomTile(random, grid, region, avoid);
    avoid.add(`${t.x},${t.y}`);
    enemies.push({ x: t.x, y: t.y, glyph, name, hp, maxHp: hp, atk, speed, kind: glyph === 'B' ? 'beast' : glyph === 'T' ? 'troll' : 'wolf', lured: 0, slow: false });
  };
  const passCorridor = corridors.find((c) => (c.a === 1 && c.b === 2) || (c.a === 2 && c.b === 1));
  const passWolfTile = passCorridor.tiles[Math.floor(passCorridor.tiles.length / 2)];
  enemies.push({ x: passWolfTile[0], y: passWolfTile[1], glyph: 'w', name: 'Grey Wolf', hp: 5, maxHp: 5, atk: 2, speed: 1, kind: 'wolf', lured: 0, slow: false, passWolf: true });
  spawnEnemy(5, 'w', 'Grey Wolf', 5, 2, 1);
  spawnEnemy(6, 'w', 'Grey Wolf', 5, 2, 1);
  spawnEnemy(7, 'w', 'Grey Wolf', 5, 2, 1);
  spawnEnemy(4, 'w', 'Grey Wolf', 5, 2, 1);
  spawnEnemy(3, 'T', 'Rock Troll', 9, 2, 0.5);
  spawnEnemy(7, 'T', 'Rock Troll', 9, 2, 0.5);
  if (quest.type === 'beast') {
    enemies.push({ x: altar.x, y: altar.y, glyph: 'B', name: 'the Grey Beast', hp: 12, maxHp: 12, atk: 2, speed: 1, kind: 'beast', lured: 0, slow: false });
  }

  // No decoration may wall a key point off: strip blocking tiles until the spawn reaches
  // every region centre, every item and every creature with all the gear in hand.
  const keyPoints = [...centres, ...items.map((i) => ({ x: i.x, y: i.y })), ...enemies.map((e) => ({ x: e.x, y: e.y })), spawn];
  const open = (x, y, gear) => {
    if (!inBounds(x, y)) return false;
    const t = grid[y][x];
    if (t === WALL || t === PINE || t === ROCKFALL) return false;
    if (t === CHASM && !gear.rope) return false;
    if (t === ICE && !gear.crampons) return false;
    return true;
  };
  const reachable = (gear) => {
    const seen = new Set([`${spawn.x},${spawn.y}`]);
    const queue = [spawn];
    while (queue.length > 0) {
      const cur = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const key = `${nx},${ny}`;
        if (seen.has(key) || !open(nx, ny, gear)) continue;
        seen.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
    return seen;
  };
  const fullGear = { rope: true, crampons: true };
  let seen = reachable(fullGear);
  let guard = 0;
  while (keyPoints.some((p) => !seen.has(`${p.x},${p.y}`)) && guard < 200) {
    guard += 1;
    // Strip one blocking decoration at random and try again.
    const blockers = [];
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        if ((grid[y][x] === PINE || grid[y][x] === WALL) && !(x === spawn.x && y === spawn.y)) blockers.push([x, y]);
      }
    }
    if (blockers.length === 0) break;
    const [bx, by] = pick(random, blockers);
    grid[by][bx] = FLOOR;
    seen = reachable(fullGear);
  }

  return {
    seed,
    grid,
    centres,
    corridors,
    items,
    enemies,
    spawn,
    altar,
    quest,
    regions: REGION_NAMES,
    // The storm starts on Storm Ridge (region 8); the return journey moves it.
    stormRegion: 7,
    // The Deep Cut (region 7) is dark without a lantern.
    darkRegion: 6,
  };
}

/** The region a tile belongs to, as the player sees it (1-9). */
export function regionNumber(x, y) {
  return regionAt(x, y) + 1;
}
