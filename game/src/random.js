// Teluk Senja Grand Prix — a tiny seeded RNG so a race with the same seed
// always plays out the same way (deterministic replays and screenshots).

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + next() * (hi - lo),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
  };
}
