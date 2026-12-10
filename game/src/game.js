// The rules of the climb: one keypress, one turn. The player walks, bumps creatures to
// fight them, picks gear up by walking over it, and settles the seed's one quest on the
// summit. Settling it changes the pass — an avalanche seals the high trail, a goat track
// opens below, the storm moves down — and the run ends only at the trailhead stairs, or
// in death.
import { generatePass, regionAt, MAP_W, MAP_H, CHASM, ICE, ROCKFALL, WALL, PINE, EXIT } from './pass.js';
import { createRandom, rollInt } from './rng.js';

export const PLAYER_ATK = 4;
export const PLAYER_MAX_HP = 24;
export const START_RATIONS = 2;

function tileAt(pass, x, y) {
  if (x < 0 || x >= MAP_W || y < 0 || y >= MAP_H) return WALL;
  return pass.grid[y][x];
}

/** A step is walkable when the terrain allows it with the gear carried. */
export function terrainOpen(pass, x, y, gear) {
  const t = tileAt(pass, x, y);
  if (t === WALL || t === PINE || t === ROCKFALL) return false;
  if (t === CHASM && !gear.rope) return false;
  if (t === ICE && !gear.crampons) return false;
  return true;
}

/**
 * A step from (x, y) to (nx, ny) is allowed when the destination is open and, for a
 * diagonal step, both orthogonal neighbours are open too — so no one slips diagonally
 * across the chasm band or around a wall corner.
 */
export function canStep(pass, x, y, nx, ny, gear) {
  if (!terrainOpen(pass, nx, ny, gear)) return false;
  if (nx !== x && ny !== y) {
    if (!terrainOpen(pass, nx, y, gear) || !terrainOpen(pass, x, ny, gear)) return false;
  }
  return true;
}

function enemyAt(state, x, y) {
  return state.pass.enemies.find((e) => e.x === x && e.y === y) || null;
}

function itemAt(state, x, y) {
  return state.pass.items.find((i) => i.x === x && i.y === y) || null;
}

function removeItem(state, item) {
  state.pass.items = state.pass.items.filter((i) => i !== item);
}

function removeEnemy(state, enemy) {
  state.pass.enemies = state.pass.enemies.filter((e) => e !== enemy);
}

function log(state, message) {
  state.log.unshift(message);
  if (state.log.length > 3) state.log.length = 3;
}

function dist(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/** The avalanche: seal the Deep Cut–Storm Ridge corridor, open a goat track below it. */
function changeThePass(state) {
  const pass = state.pass;
  const sealed = pass.corridors.find((c) => (c.a === 6 && c.b === 7) || (c.a === 7 && c.b === 6));
  const rockfall = [];
  if (sealed) {
    const mid = sealed.tiles.slice(1, -1);
    for (let i = 0; i < 3 && i < mid.length; i += 1) {
      const [x, y] = mid[Math.floor(mid.length / 2) + i - 1];
      if (pass.grid[y][x] !== EXIT) {
        pass.grid[y][x] = ROCKFALL;
        rockfall.push([x, y]);
      }
    }
  }
  // A goat track from Storm Ridge down to The Chasm, carved fresh through the rock.
  const from = pass.centres[7];
  const to = pass.centres[4];
  let x = from.x;
  let y = from.y;
  const carve = (cx, cy) => {
    if (pass.grid[cy][cx] === WALL || pass.grid[cy][cx] === ROCKFALL) pass.grid[cy][cx] = '.';
  };
  while (x !== to.x) {
    x += to.x > x ? 1 : -1;
    carve(x, y);
  }
  while (y !== to.y) {
    y += to.y > y ? 1 : -1;
    carve(x, y);
  }
  // The chasm band still spans its region: the track crosses it on rope, as before.
  const z0 = (4 % 3) * 16;
  const z1 = Math.floor(4 / 3) * 10;
  for (let yy = z1 + 4; yy <= z1 + 5; yy += 1) {
    for (let xx = z0; xx < z0 + 16; xx += 1) {
      if (pass.grid[yy][xx] !== WALL) pass.grid[yy][xx] = CHASM;
    }
  }
  // The storm drops down to the Icefield, and fresh wolves den in the lower pass.
  state.stormRegion = 3;
  const den = (region) => {
    const room = { x0: (region % 3) * 16 + 2, y0: Math.floor(region / 3) * 10 + 2 };
    for (let tries = 0; tries < 40; tries += 1) {
      const wx = room.x0 + rollInt(state.random, 12);
      const wy = room.y0 + rollInt(state.random, 6);
      if (!terrainOpen(pass, wx, wy, state.gear) || enemyAt(state, wx, wy) || (wx === state.player.x && wy === state.player.y)) continue;
      pass.enemies.push({ x: wx, y: wy, glyph: 'w', name: 'Grey Wolf', hp: 5, maxHp: 5, atk: 2, speed: 1, kind: 'wolf', lured: 0, slow: false });
      return;
    }
  };
  den(2);
  den(5);
  state.rockfall = rockfall;
  state.returned = true;
}

/** Settle the quest: the relic taken, the curse broken, or the beast driven out. */
function settleQuest(state) {
  state.questDone = true;
  state.phase = 'return';
  changeThePass(state);
  const outcome = state.pass.quest.type === 'relic'
    ? 'The Sunstone Relic is yours. The mountain groans — get down, fast.'
    : state.pass.quest.type === 'curse'
      ? 'The curse breaks with a sound like splitting ice. The mountain groans — get down, fast.'
      : 'The Grey Beast is driven out. The mountain groans — get down, fast.';
  log(state, outcome);
  log(state, 'THE PASS HAS CHANGED — avalanche seals the high trail; a goat track opens below.');
}

function die(state) {
  state.screen = 'over';
  state.outcome = 'died';
  log(state, 'You die in the pass. The mountain keeps its silence.');
}

function win(state) {
  state.screen = 'over';
  state.outcome = 'won';
  log(state, 'You reach the trailhead stairs. The climb is done.');
}

/** After the player's action: creatures move, the storm bites, and death is checked. */
function enemiesTurn(state) {
  const player = state.player;
  for (const enemy of [...state.pass.enemies]) {
    if (state.screen !== 'play') break;
    if (enemy.lured > 0) {
      enemy.lured -= 1;
      // A lured wolf pads away from the player instead of hunting.
      const dx = enemy.x === player.x ? (state.random() < 0.5 ? 1 : -1) : enemy.x > player.x ? 1 : -1;
      const dy = enemy.y === player.y ? (state.random() < 0.5 ? 1 : -1) : enemy.y > player.y ? 1 : -1;
      if (canStep(state.pass, enemy.x, enemy.y, enemy.x + dx, enemy.y + dy, state.gear) && !enemyAt(state, enemy.x + dx, enemy.y + dy)) {
        enemy.x += dx;
        enemy.y += dy;
      }
      continue;
    }
    if (enemy.kind === 'troll') {
      if (enemy.slow) {
        enemy.slow = false;
        continue; // Trolls move every other turn.
      }
      enemy.slow = true;
    }
    const d = dist(enemy.x, enemy.y, player.x, player.y);
    if (d === 1) {
      player.hp -= enemy.atk;
      log(state, `${enemy.name} hits you for ${enemy.atk}.`);
    } else if (d <= (enemy.kind === 'wolf' ? 4 : 7)) {
      const dx = player.x > enemy.x ? 1 : player.x < enemy.x ? -1 : 0;
      const dy = player.y > enemy.y ? 1 : player.y < enemy.y ? -1 : 0;
      const stepFirst = Math.abs(player.x - enemy.x) >= Math.abs(player.y - enemy.y);
      const tries = stepFirst ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
      for (const [sx, sy] of tries) {
        if (sx === 0 && sy === 0) continue;
        const nx = enemy.x + sx;
        const ny = enemy.y + sy;
        if (!canStep(state.pass, enemy.x, enemy.y, nx, ny, state.gear)) continue;
        if (enemyAt(state, nx, ny) || (nx === player.x && ny === player.y)) continue;
        enemy.x = nx;
        enemy.y = ny;
        break;
      }
    } else if (state.random() < 0.3) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const [sx, sy] = dirs[rollInt(state.random, dirs.length)];
      const nx = enemy.x + sx;
      const ny = enemy.y + sy;
      if (canStep(state.pass, enemy.x, enemy.y, nx, ny, state.gear) && !enemyAt(state, nx, ny) && !(nx === player.x && ny === player.y)) {
        enemy.x = nx;
        enemy.y = ny;
      }
    }
    if (player.hp <= 0) die(state);
  }
  if (state.screen !== 'play') return;
  // The storm bites anyone caught in it without a cloak.
  if (regionAt(player.x, player.y) === state.stormRegion && !state.gear.cloak) {
    player.hp -= 1;
    log(state, 'The storm bites! (-1 HP — a Warm Cloak would stop it.)');
    if (player.hp <= 0) die(state);
  }
}

/** Pick up whatever lies on the tile the player just entered. */
function stepOn(state, x, y) {
  const item = itemAt(state, x, y);
  if (!item) return;
  if (item.kind === 'relic') {
    removeItem(state, item);
    log(state, 'You lift the Sunstone Relic from the altar. It is warm as a coal.');
    settleQuest(state);
  } else if (item.kind === 'ration') {
    removeItem(state, item);
    state.rations += 1;
    log(state, 'You pocket a ration. (E eats one, L lures a wolf with one.)');
  } else {
    state.gear[item.kind] = true;
    removeItem(state, item);
    const names = { rope: 'Rope', lantern: 'Lantern', crampons: 'Crampons', cloak: 'Warm Cloak' };
    log(state, `You take the ${names[item.kind]}.`);
  }
}

export function createGame(seed) {
  const pass = generatePass(seed);
  const state = {
    seed,
    pass,
    random: createRandom(seed * 7919 + 13),
    screen: 'title',
    outcome: null,
    player: { x: pass.spawn.x, y: pass.spawn.y, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP },
    gear: { rope: false, lantern: false, crampons: false, cloak: false },
    rations: START_RATIONS,
    turns: 0,
    questDone: false,
    phase: 'out',
    returned: false,
    stormRegion: pass.stormRegion,
    rockfall: [],
    log: [`Seed ${seed}. ${pass.quest.name}. The pass waits.`],
    regionsSeen: new Set([0]),
  };

  /** One turn: move, bump-fight, or wait. Returns true when a turn was spent. */
  function step(dx, dy) {
    if (state.screen !== 'play') return false;
    const player = state.player;
    const nx = player.x + dx;
    const ny = player.y + dy;
    const foe = enemyAt(state, nx, ny);
    if (foe) {
      foe.hp -= PLAYER_ATK;
      state.turns += 1;
      if (foe.hp <= 0) {
        removeEnemy(state, foe);
        log(state, `You strike ${foe.name} down.`);
        if (foe.kind === 'beast') settleQuest(state);
      } else {
        log(state, `You hit ${foe.name} (${foe.hp}/${foe.maxHp} HP left).`);
      }
      if (state.screen === 'play') enemiesTurn(state);
      return true;
    }
    const shrine = itemAt(state, nx, ny);
    if (shrine && shrine.kind === 'curse') {
      removeItem(state, shrine);
      player.hp -= 2;
      state.turns += 1;
      log(state, 'You smash the cursed shrine. It bites back (-2 HP) — and the curse lifts.');
      settleQuest(state);
      if (player.hp <= 0) die(state);
      else if (state.screen === 'play') enemiesTurn(state);
      return true;
    }
    if (!canStep(state.pass, player.x, player.y, nx, ny, state.gear)) {
      const t = tileAt(state.pass, nx, ny);
      if (t === CHASM) log(state, 'A sheer chasm. You need a Rope to cross.');
      else if (t === ICE) log(state, 'Slick ice. You need Crampons to cross.');
      else if (t === ROCKFALL) log(state, 'Rockfall from the avalanche. No way through here.');
      else if (t === PINE) log(state, 'A pine blocks the way.');
      else log(state, 'Solid rock. No way through.');
      return false;
    }
    player.x = nx;
    player.y = ny;
    state.turns += 1;
    state.regionsSeen.add(regionAt(nx, ny));
    stepOn(state, nx, ny);
    if (state.screen === 'play' && state.phase === 'return' && tileAt(state.pass, nx, ny) === EXIT) {
      win(state);
      return true;
    }
    if (state.screen === 'play') enemiesTurn(state);
    return true;
  }

  /** Stand still for one turn. */
  function wait() {
    if (state.screen !== 'play') return false;
    state.turns += 1;
    enemiesTurn(state);
    return true;
  }

  /** Eat a ration: +5 HP, one turn. */
  function eat() {
    if (state.screen !== 'play') return false;
    if (state.rations <= 0) {
      log(state, 'No rations left.');
      return false;
    }
    if (state.player.hp >= state.player.maxHp) {
      log(state, 'You are already hale. Save the ration.');
      return false;
    }
    state.rations -= 1;
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 6);
    state.turns += 1;
    log(state, `You eat a ration. (+6 HP, now ${state.player.hp}/${state.player.maxHp}.)`);
    enemiesTurn(state);
    return true;
  }

  /** Lure an adjacent wolf away with a ration: it pads off for five turns. */
  function lure() {
    if (state.screen !== 'play') return false;
    const player = state.player;
    const wolf = state.pass.enemies.find((e) => e.kind === 'wolf' && dist(e.x, e.y, player.x, player.y) === 1);
    if (!wolf) {
      log(state, 'No wolf close enough to lure.');
      return false;
    }
    if (state.rations <= 0) {
      log(state, 'No rations left to lure with.');
      return false;
    }
    state.rations -= 1;
    wolf.lured = 5;
    state.turns += 1;
    log(state, 'You toss a ration aside. The wolf pads off after it.');
    enemiesTurn(state);
    return true;
  }

  return {
    state,
    /** Begin the climb from the trailhead. */
    start() {
      state.screen = 'play';
      log(state, 'You shoulder your pack and step onto the pass.');
    },
    /** Start the same seed over. */
    restart() {
      const fresh = createGame(seed);
      Object.keys(state).forEach((k) => delete state[k]);
      Object.assign(state, fresh.state);
      state.screen = 'play';
    },
    step,
    wait,
    eat,
    lure,
    /** The wolf nearest the player, when one is adjacent — the encounter the panel shows. */
    adjacentWolf() {
      const player = state.player;
      return state.pass.enemies.find((e) => e.kind === 'wolf' && dist(e.x, e.y, player.x, player.y) === 1) || null;
    },
    region() {
      return regionAt(state.player.x, state.player.y);
    },
  };
}
