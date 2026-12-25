// Finds the best line to tap on a Lost Ark ability stone.
//
// Every tap shares one success chance: it starts at 75%, drops 10% after a
// success, rises 10% after a fail, and stays between 25% and 75%.
export const NODES = 10;
export const CHANCES = [0.25, 0.35, 0.45, 0.55, 0.65, 0.75];
export const START = CHANCES.length - 1;

export const nextChance = (chance, success) =>
  success ? Math.max(0, chance - 1) : Math.min(START, chance + 1);

// A line's state is (nodes left, successes so far). States are numbered with
// fewer nodes left first, so each state only depends on earlier ones.
const LINES = [];
const lineIndex = [];
for (let left = 0; left <= NODES; left++) {
  lineIndex.push([]);
  for (let hits = 0; hits <= NODES - left; hits++) {
    lineIndex[left].push(LINES.length);
    LINES.push({ left, hits });
  }
}
const N = LINES.length;
const C = CHANCES.length;
const HIT = LINES.map(({ left, hits }) => (left ? lineIndex[left - 1][hits + 1] : -1));
const MISS = LINES.map(({ left, hits }) => (left ? lineIndex[left - 1][hits] : -1));

const at = (a, b, m, c) => ((a * N + b) * N + m) * C + c;

// goal: { first, second, eitherWay, maxMalice }
// Returns options(lines, chance): for each line, the chance of reaching the
// goal if you tap it now and play perfectly after (null if the line is full).
// `lines` is [{ left, hits }] for engraving 1, engraving 2 and malice.
export function solve({ first, second, eitherWay, maxMalice }) {
  const best = new Float64Array(N * N * N * C);
  const reached = (a, b, m) =>
    m <= maxMalice && ((a >= first && b >= second) || (eitherWay && a >= second && b >= first));

  const tap = (a, b, m, c, line) => {
    const p = CHANCES[c];
    const up = nextChance(c, true);
    const down = nextChance(c, false);
    if (line === 0) return p * best[at(HIT[a], b, m, up)] + (1 - p) * best[at(MISS[a], b, m, down)];
    if (line === 1) return p * best[at(a, HIT[b], m, up)] + (1 - p) * best[at(a, MISS[b], m, down)];
    return p * best[at(a, b, HIT[m], up)] + (1 - p) * best[at(a, b, MISS[m], down)];
  };

  for (let a = 0; a < N; a++) {
    for (let b = 0; b < N; b++) {
      for (let m = 0; m < N; m++) {
        const done = !LINES[a].left && !LINES[b].left && !LINES[m].left;
        for (let c = 0; c < C; c++) {
          let value = 0;
          if (done) {
            value = reached(LINES[a].hits, LINES[b].hits, LINES[m].hits) ? 1 : 0;
          } else {
            if (LINES[a].left) value = tap(a, b, m, c, 0);
            if (LINES[b].left) value = Math.max(value, tap(a, b, m, c, 1));
            if (LINES[m].left) value = Math.max(value, tap(a, b, m, c, 2));
          }
          best[at(a, b, m, c)] = value;
        }
      }
    }
  }

  return (lines, chance) => {
    const [a, b, m] = lines.map(({ left, hits }) => lineIndex[left][hits]);
    return lines.map(({ left }, line) => (left ? tap(a, b, m, chance, line) : null));
  };
}
