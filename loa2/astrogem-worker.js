// Solves in the background so the page stays responsive.
import { solveAstrogem, RARITIES } from './astrogem.js';

let solver;
let solvedFor;
onmessage = ({ data: { rarity, goal, wanted, state, offered } }) => {
  const key = JSON.stringify([goal, wanted]);
  if (key !== solvedFor) {
    solver = solveAstrogem({ goal, wanted, maxCuts: RARITIES.epic[0] });
    solvedFor = key;
  }
  const [cuts, rerolls] = RARITIES[rarity];
  postMessage({
    fresh: solver.fresh(cuts, rerolls),
    advice: offered && solver.advise(state, offered, state.cuts === cuts),
  });
};
