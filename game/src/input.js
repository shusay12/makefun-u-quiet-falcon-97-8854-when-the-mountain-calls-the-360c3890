// Keyboard input: one keypress, one turn. Arrows, WASD and vi keys move (including the
// four diagonals); '.' waits; E eats a ration; F feeds a ration to a nearby wolf to lure
// it away; Enter or Space begins the climb and climbs again after the run ends.
const MOVES = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyK: [0, -1],
  KeyJ: [0, 1],
  KeyH: [-1, 0],
  KeyL: [1, 0],
  KeyY: [-1, -1],
  KeyU: [1, -1],
  KeyB: [-1, 1],
  KeyN: [1, 1],
};
const CONFIRM = new Set(['Enter', 'Space']);

export function createInput(game) {
  /** Carry out one key press against the game. Returns true when the key did something. */
  function handle(code) {
    const state = game.state;
    if (CONFIRM.has(code)) {
      if (state.screen === 'title') game.start();
      else if (state.screen === 'over') game.restart();
      return true;
    }
    if (state.screen !== 'play') return false;
    if (MOVES[code]) {
      const [dx, dy] = MOVES[code];
      game.step(dx, dy);
      return true;
    }
    if (code === 'Period') {
      game.wait();
      return true;
    }
    if (code === 'KeyE') {
      game.eat();
      return true;
    }
    if (code === 'KeyF') {
      game.lure();
      return true;
    }
    return false;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat && CONFIRM.has(event.code)) return;
    if (handle(event.code)) event.preventDefault();
  });
  // A click or tap also begins the climb, for mouse players.
  window.addEventListener('pointerdown', () => {
    const state = game.state;
    if (state.screen === 'title') game.start();
    else if (state.screen === 'over') game.restart();
  });

  return { handle };
}
