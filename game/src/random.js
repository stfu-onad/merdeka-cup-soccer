// A small seeded random number generator (mulberry32): the same seed gives
// the same game, which is what makes the screenshot scenes and the local
// AI-vs-AI simulations repeatable. Nothing in the match reads Math.random.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [min, max) from the seeded generator. */
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of `items` with the seeded generator. */
export function randPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** Clamp `v` into [min, max]. */
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Length of a 2D vector. */
export function len(x, y) {
  return Math.sqrt(x * x + y * y);
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return len(ax - bx, ay - by);
}
