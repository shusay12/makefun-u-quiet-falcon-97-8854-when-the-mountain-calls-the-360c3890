// The screenshot scenes behind ?shot=start|play|return|end, and the ?probe= checks behind
// the play-tests. Every scene is the real rules played forward from a fresh world by a
// simple autopilot — breadth-first search toward the next goal, fighting whatever blocks
// the only way through, eating a ration when hurt — so the frame is what a real climb
// looks like, and the same seed always gives the same frame.
import { canStep } from './game.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function key(x, y) {
  return `${x},${y}`;
}

/**
 * The shortest walk from the player to a tile where `isGoal` holds, through tiles the
 * player can step on with the gear carried. Creatures block the way (they are fought,
 * not walked through). With `avoidItems`, item tiles are blocked too, so the walk picks
 * nothing up. Returns the steps as [dx, dy] pairs, or null when there is none.
 */
export function findPath(game, isGoal, opts = {}) {
  const avoidItems = opts.avoidItems || false;
  const blockEnemies = opts.blockEnemies !== false;
  const avoidKinds = opts.avoidKinds || null;
  const state = game.state;
  const start = { x: state.player.x, y: state.player.y };
  if (isGoal(start.x, start.y)) return [];
  const seen = new Set([key(start.x, start.y)]);
  const queue = [{ x: start.x, y: start.y, path: [] }];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      if (!canStep(state.pass, cur.x, cur.y, nx, ny, state.gear)) continue;
      const path = [...cur.path, [dx, dy]];
      // The goal first: a goal tile may hold the very item the walk is after.
      if (isGoal(nx, ny)) return path;
      if (blockEnemies && state.pass.enemies.some((e) => e.x === nx && e.y === ny)) continue;
      const here = state.pass.items.find((i) => i.x === nx && i.y === ny);
      if (avoidItems && here) continue;
      if (avoidKinds && here && avoidKinds.includes(here.kind)) continue;
      seen.add(k);
      queue.push({ x: nx, y: ny, path });
    }
  }
  return null;
}

/**
 * One autopilot turn toward a goal: eat when hurt, walk the path, or fight the creature
 * standing in the only way through. Returns false when there is no way forward at all.
 */
function autoStep(game, isGoal, opts = {}) {
  const state = game.state;
  if (state.screen !== 'play') return false;
  if (state.player.hp <= 12 && state.rations > 0) {
    game.eat();
    return true;
  }
  // A wolf at the player's side keeps biting while the player walks away: killing it
  // (two bumps, one bite back) is cheaper than letting it follow. Trolls are slow, so
  // the player simply outruns those.
  const adjWolf = state.pass.enemies.find(
    (e) => e.kind === 'wolf' && Math.max(Math.abs(e.x - state.player.x), Math.abs(e.y - state.player.y)) === 1,
  );
  if (adjWolf) {
    if (state.rations > 0 && state.player.hp <= 8) {
      game.lure();
      return true;
    }
    game.step(Math.sign(adjWolf.x - state.player.x), Math.sign(adjWolf.y - state.player.y));
    return true;
  }
  const path = findPath(game, isGoal, opts);
  if (path && path.length > 0) {
    const [dx, dy] = path[0];
    game.step(dx, dy);
    return true;
  }
  if (path && path.length === 0) return true; // Already there.
  // No clear path: something stands in the only way through. Walk at it through the
  // route that ignores creatures, bumping whatever is in the way, until the way opens.
  // A wolf in the way is fed a ration instead of fought, while the player is hurt.
  const through = findPath(game, isGoal, { ...opts, blockEnemies: false });
  if (through && through.length > 0) {
    const [dx, dy] = through[0];
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    const foe = state.pass.enemies.find((e) => e.x === nx && e.y === ny);
    if (foe && foe.kind === 'wolf' && state.rations > 0 && state.player.hp <= 18) {
      game.lure();
      return true;
    }
    game.step(dx, dy);
    return true;
  }
  return false;
}

/** Walk until `isGoal` holds (or the run ends), at most `limit` turns. */
function walkUntil(game, isGoal, limit = 3000, opts = {}) {
  let turns = 0;
  while (game.state.screen === 'play' && !isGoal(game.state.player.x, game.state.player.y) && turns < limit) {
    if (!autoStep(game, isGoal, opts)) break;
    turns += 1;
  }
  return isGoal(game.state.player.x, game.state.player.y);
}

function itemGone(game, kind) {
  return !game.state.pass.items.some((i) => i.kind === kind);
}

function adjacentTo(x, y) {
  return (px, py) => Math.max(Math.abs(px - x), Math.abs(py - y)) === 1;
}

/** Adjacent to a creature that may move while the player walks toward it. */
function adjacentToEnemy(enemy) {
  return (px, py) => Math.max(Math.abs(px - enemy.x), Math.abs(py - enemy.y)) === 1;
}

/** The nearest ration on the ground, if any. */
function nearestRation(game) {
  const s = game.state;
  let best = null;
  let bestD = Infinity;
  for (const item of s.pass.items) {
    if (item.kind !== 'ration') continue;
    const d = Math.max(Math.abs(item.x - s.player.x), Math.abs(item.y - s.player.y));
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

/** When hurt and short of rations, detour to the nearest ones before pushing on. */
function topUp(game) {
  const s = game.state;
  for (let fetch = 0; fetch < 3 && s.player.hp <= 16 && s.rations < 2; fetch += 1) {
    const ration = nearestRation(game);
    if (!ration) return;
    const before = s.rations;
    walkUntil(game, (px, py) => px === ration.x && py === ration.y, 200);
    if (s.rations === before) return; // Could not reach it; do not chase another.
  }
}

/** Play the whole outbound climb: gear in chain order, then the quest on the summit. */
function climbOut(game) {
  const quest = game.state.pass.quest;
  const gearOrder = ['lantern', 'cloak', 'rope', 'crampons'];
  for (const kind of gearOrder) {
    topUp(game);
    const item = game.state.pass.items.find((i) => i.kind === kind);
    if (!item) continue;
    walkUntil(game, (px, py) => px === item.x && py === item.y);
    if (!itemGone(game, kind)) return false;
  }
  topUp(game);
  if (quest.type === 'relic') {
    const relic = game.state.pass.items.find((i) => i.kind === 'relic');
    if (!relic) return false;
    walkUntil(game, (px, py) => px === relic.x && py === relic.y);
    return game.state.questDone;
  }
  if (quest.type === 'curse') {
    const shrine = game.state.pass.items.find((i) => i.kind === 'curse');
    if (!shrine) return false;
    walkUntil(game, adjacentTo(shrine.x, shrine.y));
    if (game.state.screen !== 'play') return false;
    game.step(Math.sign(shrine.x - game.state.player.x), Math.sign(shrine.y - game.state.player.y));
    return game.state.questDone;
  }
  // Beast: walk up to it and bump-fight until it falls.
  const beast = game.state.pass.enemies.find((e) => e.kind === 'beast');
  if (!beast) return false;
  walkUntil(game, adjacentToEnemy(beast));
  let guard = 0;
  while (game.state.screen === 'play' && !game.state.questDone && guard < 40) {
    guard += 1;
    if (game.state.player.hp <= 16 && game.state.rations > 0) game.eat();
    const b = game.state.pass.enemies.find((e) => e.kind === 'beast');
    if (!b) break;
    game.step(Math.sign(b.x - game.state.player.x), Math.sign(b.y - game.state.player.y));
  }
  return game.state.questDone;
}

/** Walk `steps` turns back toward the trailhead stairs, fighting or luring through. */
function walkBack(game, steps) {
  const exit = game.state.pass.spawn;
  const isGoal = (px, py) => px === exit.x && py === exit.y;
  let taken = 0;
  let guard = 0;
  while (game.state.screen === 'play' && !isGoal(game.state.player.x, game.state.player.y) && taken < steps && guard < 400) {
    guard += 1;
    if (!autoStep(game, isGoal)) break;
    taken += 1;
  }
  return taken;
}

/**
 * Set the game to the named scene (start, play, return or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, game) {
  const state = game.state;
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return SCREEN_TITLE;
  }
  game.start();
  if (name === 'play') {
    const wolf = state.pass.enemies.find((e) => e.passWolf);
    if (wolf) {
      walkUntil(game, adjacentToEnemy(wolf), 400);
      state.log.unshift('A grey wolf blocks the narrow pass! Fight it, lure it, or go around.');
      state.log.length = Math.min(state.log.length, 3);
    }
    return SCREEN_PLAY;
  }
  climbOut(game);
  if (name === 'return') {
    walkBack(game, 8);
    return SCREEN_PLAY;
  }
  // end: all the way home to the trailhead stairs.
  topUp(game);
  const exit = state.pass.spawn;
  walkUntil(game, (px, py) => px === exit.x && py === exit.y);
  return state.screen === 'over' ? SCREEN_OVER : SCREEN_PLAY;
}

/** A scripted check of one piece of the real game, for ?probe=. Returns plain facts. */
export function runProbe(name, game) {
  const state = game.state;
  const facts = { probe: name, seed: state.seed, quest: state.pass.quest.type };
  game.start();
  if (name === 'move') {
    const x0 = state.player.x;
    const y0 = state.player.y;
    game.step(1, 0);
    game.step(1, 0);
    game.step(0, 1);
    facts.moved = state.player.x === x0 + 2 && state.player.y === y0 + 1;
    facts.pos = [state.player.x, state.player.y];
    facts.turns = state.turns;
  } else if (name === 'pickup') {
    const rope = state.pass.items.find((i) => i.kind === 'rope');
    walkUntil(game, (px, py) => px === rope.x && py === rope.y);
    facts.ropeTaken = state.gear.rope === true;
    facts.turns = state.turns;
  } else if (name === 'combat') {
    const wolf = state.pass.enemies.find((e) => e.passWolf);
    walkUntil(game, adjacentToEnemy(wolf), 400);
    const hpBefore = state.player.hp;
    game.step(Math.sign(wolf.x - state.player.x), Math.sign(wolf.y - state.player.y));
    game.step(Math.sign(wolf.x - state.player.x), Math.sign(wolf.y - state.player.y));
    facts.wolfGone = !state.pass.enemies.includes(wolf);
    facts.playerHp = state.player.hp;
    facts.hpLost = hpBefore - state.player.hp;
    facts.turns = state.turns;
  } else if (name === 'gates') {
    // Walk to the chasm's corridor mouth without a rope and try to cross it: the pass
    // must refuse. The mouth is the scree-side tile (32,14); west of it is the '=' band.
    const edge = { x: 32, y: 14 };
    walkUntil(game, (px, py) => px === edge.x && py === edge.y, 800, { avoidItems: true }); // No picking up the rope on the way.
    const before = [state.player.x, state.player.y];
    const ok = game.step(-1, 0); // West, onto the '=' band.
    facts.atEdge = before[0] === edge.x && before[1] === edge.y;
    facts.crossRefused = ok === false && state.player.x === before[0];
    facts.message = state.log[0] || '';
    facts.turns = state.turns;
  } else if (name === 'quest') {
    facts.climbed = climbOut(game);
    facts.questDone = state.questDone;
    facts.phase = state.phase;
    facts.hp = state.player.hp;
    facts.turns = state.turns;
    facts.gear = { ...state.gear };
  } else if (name === 'return') {
    facts.climbed = climbOut(game);
    facts.stepsBack = walkBack(game, 8);
    facts.rockfall = state.rockfall.length;
    facts.stormRegion = state.stormRegion + 1;
    facts.phase = state.phase;
    facts.region = state.pass ? game.region() + 1 : null;
    facts.turns = state.turns;
  } else if (name === 'win') {
    facts.climbed = climbOut(game);
    topUp(game);
    const exit = state.pass.spawn;
    walkUntil(game, (px, py) => px === exit.x && py === exit.y);
    facts.screen = state.screen;
    facts.outcome = state.outcome;
    facts.turns = state.turns;
    facts.hp = state.player.hp;
  } else if (name === 'death') {
    // The storm kills: climb to Storm Ridge with rope and crampons but no cloak, then
    // stand in it. Each turn there costs 1 HP without a Warm Cloak — a real death.
    const rope = state.pass.items.find((i) => i.kind === 'rope');
    const crampons = state.pass.items.find((i) => i.kind === 'crampons');
    walkUntil(game, (px, py) => px === rope.x && py === rope.y, 600, { avoidKinds: ["cloak"] }); // No cloak on the way.
    walkUntil(game, (px, py) => px === crampons.x && py === crampons.y, 600, { avoidKinds: ["cloak"] });
    const storm = state.pass.centres[state.stormRegion];
    walkUntil(game, (px, py) => px === storm.x && py === storm.y, 600, { avoidKinds: ["cloak"] });
    let waits = 0;
    while (state.screen === 'play' && waits < 60) {
      waits += 1;
      game.wait();
    }
    facts.screen = state.screen;
    facts.outcome = state.outcome;
    facts.hp = state.player.hp;
    facts.turns = state.turns;
    facts.waits = waits;
    facts.noCloak = state.gear.cloak === false;
  }
  facts.screen = facts.screen || state.screen;
  return facts;
}
