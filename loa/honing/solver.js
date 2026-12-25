// Cheapest way to hone one level.
//
// - Each fail adds 10% of the base rate, up to double the base rate.
// - Each fail adds (attempted rate / 2.15) Artisan's Energy, cut to 0.01%.
// - At 100% energy the next attempt always succeeds.
const FULL = 10000; // Artisan's Energy in units of 0.01%
const energyGain = (rate) => Math.floor((rate * 10000) / 2.15 + 1e-6);

// level: { rate, tapCost, failBonus, supports: [{ rate, cost, ... }] }
//   rate is a fraction, and supports must include the "nothing" option.
// Returns { gold, taps, uses, worst, plan }. `uses` is the average number of
// taps made with each support, and `plan` is the support to use on each tap.
export function solveLevel({ rate, tapCost, failBonus = true, supports }) {
  const bonusFails = failBonus ? 10 : 0;
  const chance = (fails, s) => Math.min(1, rate * (1 + fails / 10) + s.rate);
  // best[fails][energy] is the average cost to finish from there.
  const best = [];
  const pick = [];
  for (let fails = bonusFails; fails >= 0; fails--) {
    const cost = new Float64Array(FULL);
    const choice = new Uint8Array(FULL);
    const next = fails === bonusFails ? cost : best[fails + 1];
    const options = supports.map((s) => {
      const p = chance(fails, s);
      return { p, cost: tapCost + s.cost, gain: energyGain(p) };
    });
    for (let energy = FULL - 1; energy >= 0; energy--) {
      let low = Infinity;
      for (let i = 0; i < options.length; i++) {
        const { p, cost: c, gain } = options[i];
        const after = energy + gain >= FULL ? tapCost : next[energy + gain];
        const value = c + (1 - p) * (p < 1 ? after : 0);
        if (value < low - 1e-9) { low = value; choice[energy] = i; }
      }
      cost[energy] = low;
    }
    best[fails] = cost;
    pick[fails] = choice;
  }

  // Walk the all-fails path to get the plan, average taps and worst case.
  const uses = supports.map(() => 0);
  const plan = [];
  let reach = 1;
  let taps = 0;
  let worst = 0;
  for (let energy = 0, fails = 0; ; ) {
    taps += reach;
    if (energy >= FULL) {
      plan.push(null); // guaranteed
      worst += tapCost;
      break;
    }
    const i = pick[fails][energy];
    const p = chance(fails, supports[i]);
    plan.push(supports[i]);
    uses[i] += reach;
    worst += tapCost + supports[i].cost;
    reach *= 1 - p;
    if (reach < 1e-12) break;
    energy += energyGain(p);
    fails = Math.min(bonusFails, fails + 1);
  }
  return { gold: best[0][0], taps, uses, worst, plan };
}

// Turns a plan into runs: [{ from, to, support }]
export function planRuns(plan) {
  const runs = [];
  plan.forEach((support, i) => {
    const last = runs.at(-1);
    if (last && last.support === support) last.to = i + 1;
    else runs.push({ from: i + 1, to: i + 1, support });
  });
  return runs;
}
