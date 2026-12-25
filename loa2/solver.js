import { PHASES, FLASH } from './odds.js';

// --- Magick Infusion effects ---
// Each of the 3 lines is one of 4 states: bit 1 = wanted effect, bit 2 = good
// enough grade. An infusion rolls all 3 lines, then up to 3 transmutes each
// reroll one line's effect or grade.
export const TRANSMUTES = 3;
const EFFECT = 1;
const GRADE = 2;
const index = (lines) => lines[0] * 16 + lines[1] * 4 + lines[2];
const STATES = Array.from({ length: 64 }, (_, i) => [i >> 4, (i >> 2) & 3, i & 3]);

// Returns { cost, infusions, transmutes, advise(lines, left) }
export function solveInfusion({ pEffect, pGrade, need, infusionCost, transmuteCost }) {
  if (!pEffect || !pGrade) return null;
  const pLine = [
    (1 - pEffect) * (1 - pGrade), pEffect * (1 - pGrade), (1 - pEffect) * pGrade, pEffect * pGrade,
  ];
  const start = STATES.map((lines) => lines.reduce((p, s) => p * pLine[s], 1));
  const done = STATES.map((lines) => lines.filter((s) => s === 3).length >= need);

  const reroll = (table, lines, line, bit) => {
    const p = bit === EFFECT ? pEffect : pGrade;
    const good = [...lines];
    const bad = [...lines];
    good[line] |= bit;
    bad[line] &= ~bit;
    return p * table[index(good)] + (1 - p) * table[index(bad)];
  };

  // values[left][state]: cost still to pay if a fresh start costs `restart`.
  function values(restart) {
    const tables = [STATES.map((_, i) => (done[i] ? 0 : restart))];
    const moves = [STATES.map(() => null)];
    for (let left = 1; left <= TRANSMUTES; left++) {
      const row = [];
      const move = [];
      STATES.forEach((lines, i) => {
        row[i] = done[i] ? 0 : restart;
        move[i] = null;
        if (done[i]) return;
        for (let line = 0; line < 3; line++) {
          for (const bit of [EFFECT, GRADE]) {
            if (lines[line] & bit) continue;
            const value = transmuteCost + reroll(tables[left - 1], lines, line, bit);
            if (value < row[i] - 1e-9) { row[i] = value; move[i] = { line, bit }; }
          }
        }
      });
      tables.push(row);
      moves.push(move);
    }
    return { tables, moves };
  }
  const total = (restart) => {
    const { tables } = values(restart);
    return infusionCost + start.reduce((sum, p, i) => sum + p * tables[TRANSMUTES][i], 0);
  };

  // The true cost is where starting over costs exactly what we assumed.
  let low = 0;
  let high = infusionCost / start.reduce((sum, p, i) => sum + (done[i] ? p : 0), 0) + 1;
  for (let i = 0; i < 100; i++) {
    const middle = (low + high) / 2;
    if (total(middle) > middle) low = middle;
    else high = middle;
  }
  const { moves } = values(high);

  // Follow the best moves once to count transmutes and the success chance.
  let level = [...start];
  let used = 0;
  let success = 0;
  for (let left = TRANSMUTES; left >= 0; left--) {
    const next = STATES.map(() => 0);
    level.forEach((p, i) => {
      if (!p) return;
      if (done[i]) { success += p; return; }
      const move = moves[left][i];
      if (!move) return;
      used += p;
      const chance = move.bit === EFFECT ? pEffect : pGrade;
      const good = [...STATES[i]];
      const bad = [...STATES[i]];
      good[move.line] |= move.bit;
      bad[move.line] &= ~move.bit;
      next[index(good)] += p * chance;
      next[index(bad)] += p * (1 - chance);
    });
    level = next;
  }
  return {
    cost: high,
    infusions: 1 / success,
    transmutes: used / success,
    advise: (lines, left) => {
      const i = index(lines);
      if (done[i]) return { done: true };
      const move = moves[left][i];
      return move ? { line: move.line, effect: move.bit === EFFECT } : { restart: true };
    },
  };
}

// --- Magick Infusion phases ---
// Average and worst-case infusions from one phase to another when every
// infusion is followed by `transmutes` transmutes.
export function solvePhases(from, to, xp, transmutes) {
  let average = 0;
  let averageTransmutes = 0;
  let worst = 0;
  for (let phase = from; phase < to; phase++) {
    const [needed, pInfuse, xpInfuse, pTransmute, xpTransmute] = PHASES[phase - 1];
    let points = phase === from ? xp : 0;
    let reach = 1;
    while (points < needed && reach > 0) {
      average += reach;
      worst++;
      points += xpInfuse;
      reach *= points >= needed ? 0 : 1 - pInfuse;
      for (let i = 0; i < transmutes && reach > 0; i++) {
        averageTransmutes += reach;
        points += xpTransmute;
        reach *= points >= needed ? 0 : 1 - pTransmute;
      }
    }
  }
  return { average, averageTransmutes, worst };
}

// --- Gear refinement effects ---
// Average rerolls until one line shows a wanted effect. A flash (maximum
// value) stays on the line once it appears.
export function solveRefine(pEffect, needFlash, hasFlash) {
  if (!pEffect) return null;
  if (!needFlash || hasFlash) return 1 / pEffect;
  return (1 + (FLASH * (1 - pEffect)) / pEffect) / FLASH;
}
// Chance of being done within `rolls` rerolls.
export function refineWithin(pEffect, needFlash, hasFlash, rolls) {
  let plain = needFlash && !hasFlash ? 1 : 0;
  let ready = 1 - plain;
  let done = 0;
  for (let i = 0; i < rolls; i++) {
    const flashed = plain * FLASH;
    done += (ready + flashed) * pEffect;
    ready = (ready + flashed) * (1 - pEffect);
    plain -= flashed;
  }
  return done;
}
