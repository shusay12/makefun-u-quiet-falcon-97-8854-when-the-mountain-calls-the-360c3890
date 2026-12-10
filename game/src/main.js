// Boot: read the seed and the mode from the URL, build the pass, and paint it.
//
//   ?seed=N                 the seeded mountain (a random seed when none is given)
//   ?shot=start|play|return|end&seed=N   stage one screenshot scene, then set
//                           window.__shotReady once it has been painted twice
//   ?probe=name&seed=N     run one scripted check of the real game and write its
//                           facts as JSON into #probe (and document.title)
//   ?auto=KeyD,KeyD,...&seed=N  replay key presses through the real input path,
//                           one per frame, then write the result into #probe
import { createGame } from './game.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_PLAY } from './render.js';
import { runProbe, stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const shot = params.get('shot');
const probe = params.get('probe');
const auto = params.get('auto');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const probeBox = document.getElementById('probe');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const input = createInput(game);

/** Paint the current frame, twice for a staged shot, then say the shot is ready. */
function paintShot(screen) {
  let painted = 0;
  function paint() {
    renderer.draw(game.state, screen, game);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Write probe facts where a headless check can read them. */
function reportFacts(facts) {
  const json = JSON.stringify(facts);
  if (probeBox) probeBox.textContent = json;
  document.title = json;
  window.__shotReady = true;
}

if (shot) {
  const screen = stageShot(shot, game);
  status.textContent = `When the Mountain Calls, seed ${seed}, ${shot} scene.`;
  paintShot(screen);
} else if (probe) {
  const facts = runProbe(probe, game);
  renderer.draw(game.state, game.state.screen, game);
  status.textContent = `Probe ${probe}: ${JSON.stringify(facts)}`;
  reportFacts(facts);
} else if (auto) {
  // One key press per frame, through the same handler a player uses.
  const keys = auto.split(',').map((s) => s.trim()).filter(Boolean);
  game.start();
  let index = 0;
  function tick() {
    if (index < keys.length && game.state.screen === 'play') {
      input.handle(keys[index]);
      index += 1;
      renderer.draw(game.state, SCREEN_PLAY, game);
      requestAnimationFrame(tick);
    } else {
      renderer.draw(game.state, game.state.screen, game);
      reportFacts({
        auto: keys.length,
        played: index,
        pos: [game.state.player.x, game.state.player.y],
        hp: game.state.player.hp,
        turns: game.state.turns,
        screen: game.state.screen,
        outcome: game.state.outcome,
        gear: game.state.gear,
        log: game.state.log,
      });
    }
  }
  requestAnimationFrame(tick);
} else {
  // The real game: input acts on keydown, the loop only paints.
  let lastScreen = game.state.screen;
  function frame() {
    requestAnimationFrame(frame);
    renderer.draw(game.state, game.state.screen, game);
    if (game.state.screen !== lastScreen) {
      lastScreen = game.state.screen;
      status.textContent = game.state.screen === 'play'
        ? `Playing. Seed ${seed}. ${game.state.pass.quest.name}.`
        : game.state.screen === 'over'
          ? `Run over: ${game.state.outcome}.`
          : 'When the Mountain Calls. Press Enter to begin.';
    }
  }
  status.textContent = 'When the Mountain Calls. Press Enter to begin.';
  requestAnimationFrame(frame);
}
