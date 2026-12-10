// A seeded random number generator (mulberry32): the same seed always deals the same
// mountain, which is what makes every run — and every screenshot — repeatable. All game
// logic draws from this one stream; nothing in the game uses Math.random or the clock.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [0, n). */
export function rollInt(random, n) {
  return Math.floor(random() * n);
}

/** One element of `list`, uniformly. */
export function pick(random, list) {
  return list[rollInt(random, list.length)];
}

/** A shuffled copy of `list` (Fisher-Yates, on the seeded stream). */
export function shuffle(random, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = rollInt(random, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
