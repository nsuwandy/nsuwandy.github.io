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

// Is result a better than b? Reaching the goal comes first. When that's equal
// (or already impossible), ending fewer nodes short of it decides.
const same = (x, y) => Math.abs(x - y) <= 1e-9 * Math.max(x, y);
export const isBetter = (chanceA, shortA, chanceB, shortB) =>
  same(chanceA, chanceB) ? shortA < shortB && !same(shortA, shortB) : chanceA > chanceB;

// goal: { first, second, eitherWay, maxMalice }
// Works through every possible stone, from the last tap back to the first.
// Returns options(lines, chance): for each line, what happens on average if you
// tap it now and play perfectly after (null if the line is full):
//   chance - of reaching the goal
//   short  - nodes missing from the goal at the end, counting extra malice
// `lines` is [{ left, hits }] for engraving 1, engraving 2 and malice.
export function solve({ first, second, eitherWay, maxMalice }) {
  const best = new Float64Array(N * N * N * C);
  const short = new Float64Array(N * N * N * C);
  const shortfall = (a, b, m) => {
    const miss = (x, y) => Math.max(0, first - x) + Math.max(0, second - y);
    return (eitherWay ? Math.min(miss(a, b), miss(b, a)) : miss(a, b)) + Math.max(0, m - maxMalice);
  };

  const after = (a, b, m, line, move) => {
    if (line === 0) return at(move[a], b, m, 0);
    if (line === 1) return at(a, move[b], m, 0);
    return at(a, b, move[m], 0);
  };
  const tap = (table, a, b, m, c, line) =>
    CHANCES[c] * table[after(a, b, m, line, HIT) + nextChance(c, true)]
    + (1 - CHANCES[c]) * table[after(a, b, m, line, MISS) + nextChance(c, false)];

  for (let a = 0; a < N; a++) {
    for (let b = 0; b < N; b++) {
      for (let m = 0; m < N; m++) {
        const left = [LINES[a].left, LINES[b].left, LINES[m].left];
        const done = !left[0] && !left[1] && !left[2];
        const missing = done ? shortfall(LINES[a].hits, LINES[b].hits, LINES[m].hits) : 0;
        for (let c = 0; c < C; c++) {
          // -1 loses to any tap, so an unfinished stone always takes a real one.
          let chance = done ? +(missing === 0) : -1;
          let nodes = missing;
          for (let line = 0; line < 3; line++) {
            if (!left[line]) continue;
            const p = tap(best, a, b, m, c, line);
            const s = tap(short, a, b, m, c, line);
            if (isBetter(p, s, chance, nodes)) { chance = p; nodes = s; }
          }
          best[at(a, b, m, c)] = chance;
          short[at(a, b, m, c)] = nodes;
        }
      }
    }
  }

  return (lines, c) => {
    const [a, b, m] = lines.map(({ left, hits }) => lineIndex[left][hits]);
    return lines.map(({ left }, line) => (left
      ? { chance: tap(best, a, b, m, c, line), short: tap(short, a, b, m, c, line) } : null));
  };
}
