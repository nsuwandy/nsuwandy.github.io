// Best way to cut an astrogem: cut, reroll the four options, or stop.
//
// Odds: https://lostark.game.onstove.com/Probability (astrogem processing).
// Four different options are offered, and a cut applies one of them at random.
export const RARITIES = { uncommon: [5, 0], rare: [7, 1], epic: [9, 2] }; // [cuts, rerolls]
export const CUT_GOLD = 900;
export const MAX_REROLLS = 5; // extra rerolls beyond this are not counted

// The outcomes. `stat` 0-3 is willpower efficiency, order/chaos points,
// first effect, second effect.
export const OUTCOMES = [];
for (let stat = 0; stat < 4; stat++) {
  [[1, 11.65], [2, 4.4], [3, 1.75], [4, 0.45], [-1, 3]].forEach(([add, weight]) => {
    OUTCOMES.push({ kind: 'level', stat, add, weight });
  });
}
OUTCOMES.push(
  { kind: 'change', slot: 0, weight: 3.25 },
  { kind: 'change', slot: 1, weight: 3.25 },
  { kind: 'cost', add: 1, weight: 1.75 },
  { kind: 'cost', add: -1, weight: 1.75 },
  { kind: 'keep', weight: 1.75 },
  { kind: 'reroll', add: 1, weight: 2.5 },
  { kind: 'reroll', add: 2, weight: 0.75 },
);

// Can this outcome be offered? cost is -1, 0 or 1 (free, normal, double).
export function canAppear(outcome, levels, cuts, cost) {
  if (outcome.kind === 'level') {
    const level = levels[outcome.stat] + outcome.add;
    return level >= 1 && level <= 5;
  }
  if (outcome.kind === 'cost') return cuts > 1 && cost !== outcome.add;
  if (outcome.kind === 'reroll') return cuts > 1;
  return true;
}

// Every group of four that can be offered, with its chance. Options are drawn
// one by one, by weight, without repeats.
function offers(weights) {
  const n = weights.length;
  const total = weights.reduce((a, b) => a + b, 0);
  const pair = (a, b) => (a * b * (1 / (total - a) + 1 / (total - b))) / total;
  const picks = [];
  const chances = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++)
    for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) {
      const w = [weights[a], weights[b], weights[c], weights[d]];
      let chance = 0;
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
        const [k, l] = [0, 1, 2, 3].filter((x) => x !== i && x !== j);
        const left = total - w[i] - w[j];
        chance += pair(w[i], w[j]) * (w[k] / left) * (w[l] / (left - w[k]));
        chance += pair(w[i], w[j]) * (w[l] / left) * (w[k] / (left - w[l]));
      }
      picks.push(a, b, c, d);
      chances.push(chance);
    }
  return { picks: Uint8Array.from(picks), chances: Float64Array.from(chances) };
}

const LEVELS = Array.from({ length: 625 }, (_, i) =>
  [Math.floor(i / 125), Math.floor(i / 25) % 5, Math.floor(i / 5) % 5, i % 5].map((x) => x + 1));
const levelIndex = (l) => (l[0] - 1) * 125 + (l[1] - 1) * 25 + (l[2] - 1) * 5 + l[3] - 1;

// goal: { willpower, points, effects, total } are the lowest accepted values.
//   `effects` counts the levels of wanted effects only.
// wanted: how many of the gem type's 4 effects are wanted.
export function solveAstrogem({ goal, wanted, maxCuts }) {
  const size = (maxCuts + 1) * (MAX_REROLLS + 1) * 3 * 4 * 625;
  const chance = new Float64Array(size); // chance to reach the goal
  const gold = new Float64Array(size); // average gold still to be spent
  // has: bit 1 = first effect wanted, bit 2 = second effect wanted
  const at = (cuts, rerolls, cost, has, level) =>
    (((cuts * (MAX_REROLLS + 1) + rerolls) * 3 + cost + 1) * 4 + has) * 625 + level;
  const spare = (has) => wanted - (has & 1) - (has >> 1); // wanted among the 2 unused effects
  const met = (l, has) => l[0] >= goal.willpower && l[1] >= goal.points
    && l[0] + l[1] + l[2] + l[3] >= goal.total
    && (has & 1 ? l[2] : 0) + (has & 2 ? l[3] : 0) >= goal.effects;

  // [chance, gold] after one outcome
  function after(outcome, { levels, has, cuts, rerolls, cost }) {
    const read = (h, i, r = rerolls, c = cost) => {
      const index = at(cuts - 1, r, c, h, i);
      return [chance[index], gold[index]];
    };
    const here = levelIndex(levels);
    if (outcome.kind === 'level') {
      const next = [...levels];
      next[outcome.stat] += outcome.add;
      return read(has, levelIndex(next));
    }
    if (outcome.kind === 'change') {
      const bit = outcome.slot + 1;
      const p = spare(has) / 2;
      const good = read(has | bit, here);
      const bad = read(has & ~bit, here);
      return [p * good[0] + (1 - p) * bad[0], p * good[1] + (1 - p) * bad[1]];
    }
    if (outcome.kind === 'cost') return read(has, here, rerolls, cost + outcome.add);
    if (outcome.kind === 'reroll') return read(has, here, Math.min(MAX_REROLLS, rerolls + outcome.add));
    return read(has, here);
  }

  const cache = new Map();
  // Average over all offers, rerolling whenever that gives a better chance.
  function average(state, canReroll) {
    const { levels, has, cuts, rerolls, cost } = state;
    // Offers only depend on the sorted levels, so list the options in that order.
    const order = [0, 1, 2, 3].sort((a, b) => levels[a] - levels[b]);
    const list = [];
    for (const stat of order) for (let i = stat * 5; i < stat * 5 + 5; i++) list.push(OUTCOMES[i]);
    const open = list.concat(OUTCOMES.slice(20)).filter((o) => canAppear(o, levels, cuts, cost));
    const key = `${order.map((i) => levels[i])}/${cuts > 1}/${cost !== 0}`;
    if (!cache.has(key)) cache.set(key, offers(open.map((o) => o.weight)));
    const { picks, chances } = cache.get(key);

    const p = new Float64Array(open.length);
    const g = new Float64Array(open.length);
    open.forEach((o, i) => { [p[i], g[i]] = after(o, state); });
    const again = canReroll && rerolls ? at(cuts, rerolls - 1, cost, has, levelIndex(levels)) : -1;
    // Offers that can no longer reach the goal are not worth a cut either.
    const limit = (again < 0 ? 0 : chance[again] * 4) + 1e-12;
    let sumP = 0;
    let sumG = 0;
    let cutting = 0;
    for (let i = 0, j = 0; i < chances.length; i++, j += 4) {
      const a = picks[j];
      const b = picks[j + 1];
      const c = picks[j + 2];
      const d = picks[j + 3];
      const value = p[a] + p[b] + p[c] + p[d];
      if (value > limit) {
        cutting += chances[i];
        sumP += chances[i] * value;
        sumG += chances[i] * (g[a] + g[b] + g[c] + g[d]);
      }
    }
    const rest = again < 0 ? 0 : 1 - cutting;
    return [
      sumP / 4 + (rest ? rest * chance[again] : 0),
      sumG / 4 + cutting * CUT_GOLD * (1 + cost) + (rest ? rest * gold[again] : 0),
    ];
  }

  for (let cuts = 0; cuts < maxCuts; cuts++) {
    for (let rerolls = 0; rerolls <= MAX_REROLLS; rerolls++) {
      for (let cost = -1; cost <= 1; cost++) {
        for (let has = 0; has < 4; has++) {
          if (spare(has) < 0 || spare(has) > 2) continue;
          for (let level = 0; level < 625; level++) {
            const levels = LEVELS[level];
            const index = at(cuts, rerolls, cost, has, level);
            if (met(levels, has)) { chance[index] = 1; continue; }
            if (!cuts) continue;
            // The two effects are interchangeable, so solve each pair once.
            const swapped = [levels[0], levels[1], levels[3], levels[2]];
            const twin = at(cuts, rerolls, cost, ((has & 1) << 1) | (has >> 1), levelIndex(swapped));
            if (twin < index) {
              chance[index] = chance[twin];
              gold[index] = gold[twin];
              continue;
            }
            const [p, g] = average({ levels, has, cuts, rerolls, cost }, true);
            chance[index] = p;
            gold[index] = p > 0 ? g : 0; // stop once the goal is out of reach
          }
        }
      }
    }
  }

  // A new gem starts with 1 point in everything and two different random effects.
  function fresh(cuts, rerolls) {
    const total = { chance: 0, gold: 0 };
    const odds = [
      ((4 - wanted) * (3 - wanted)) / 12, (wanted * (4 - wanted)) / 12,
      (wanted * (4 - wanted)) / 12, (wanted * (wanted - 1)) / 12,
    ];
    odds.forEach((p, has) => {
      if (p <= 0) return;
      const [c, g] = average({ levels: [1, 1, 1, 1], has, cuts, rerolls, cost: 0 }, false);
      total.chance += p * c;
      total.gold += p * g;
    });
    return total;
  }

  // What to do with four offered outcomes. `first` means nothing was cut yet.
  function advise(state, offered, first) {
    const { levels, has, cuts, rerolls, cost } = state;
    if (met(levels, has)) return { action: 'done' };
    if (!cuts) return { action: 'failed' };
    const results = offered.map((o) => after(o, state));
    const cut = results.reduce((sum, r) => sum + r[0], 0) / 4;
    const cutGold = CUT_GOLD * (1 + cost) + results.reduce((sum, r) => sum + r[1], 0) / 4;
    let reroll = null;
    let rerollGold = 0;
    if (rerolls && !first) {
      const index = at(cuts, rerolls - 1, cost, has, levelIndex(levels));
      reroll = chance[index];
      rerollGold = gold[index];
    }
    const best = Math.max(cut, reroll ?? 0);
    if (!best) return { action: 'failed', cut, reroll };
    return reroll > cut + 1e-12
      ? { action: 'reroll', cut, reroll, chance: reroll, gold: rerollGold }
      : { action: 'cut', cut, reroll, chance: cut, gold: cutGold };
  }
  return { fresh, advise };
}
