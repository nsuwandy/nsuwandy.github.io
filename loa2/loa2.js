import { INFUSION_TYPES, INFUSION_GRADES, PHASES, REFINE_EFFECTS } from './odds.js';
import { solveInfusion, solvePhases, solveRefine, refineWithin } from './solver.js';
import { solveLevel, planRuns } from '../loa/honing/solver.js';

const $ = (id) => document.getElementById(id);
const number = (n, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits });
const percent = (p) => `${+(p * 100).toFixed(2)}%`;
// Reads a number field, keeping it inside its own min and max.
function read(id) {
  const { valueAsNumber, min, max } = $(id);
  const value = Number.isFinite(valueAsNumber) ? valueAsNumber : 0;
  return Math.min(max === '' ? Infinity : +max, Math.max(min === '' ? -Infinity : +min, value));
}
const checks = (options, picked) => options.map(([name, p], i) => {
  const label = document.createElement('label');
  label.className = 'check';
  label.innerHTML = '<input type="checkbox"> ';
  label.append(`${name} (${percent(p)})`);
  label.firstChild.value = p;
  label.firstChild.checked = picked.includes(i);
  return label;
});
const picked = (id) => [...$(id).querySelectorAll('input:checked')].reduce((sum, box) => sum + +box.value, 0);

// --- Magick Infusion effects ---
$('inf-types').append(...checks(INFUSION_TYPES, [0, 1]));
let chance = 0;
INFUSION_GRADES.forEach(([name, p]) => {
  chance += p;
  $('inf-grade').add(new Option(`${name} (${percent(chance)})`, chance));
});
$('inf-grade').selectedIndex = 1;
for (let i = 1; i <= 3; i++) {
  const line = document.createElement('div');
  line.innerHTML = `<span>Line ${i}</span>
    <label class="check"><input type="checkbox" value="1"> Wanted effect</label>
    <label class="check"><input type="checkbox" value="2"> Good enough grade</label>`;
  $('inf-lines').append(line);
}
function infusion() {
  const result = solveInfusion({
    pEffect: Math.min(1, picked('inf-types')),
    pGrade: Math.min(1, +$('inf-grade').value),
    need: +$('inf-need').value,
    infusionCost: read('inf-cost'),
    transmuteCost: read('inf-tcost'),
  });
  $('inf-total').textContent = result ? number(result.cost) : '–';
  $('inf-count').textContent = result ? number(result.infusions, 1) : '–';
  $('inf-tcount').textContent = result ? number(result.transmutes, 1) : '–';
  if (!result) {
    $('inf-advice').textContent = 'Tick at least one effect.';
    return;
  }
  const lines = [...$('inf-lines').children].map((line) =>
    [...line.querySelectorAll('input:checked')].reduce((sum, box) => sum + +box.value, 0));
  const advice = result.advise(lines, +$('inf-left').value);
  if (advice.done) $('inf-advice').textContent = 'Goal reached. Save these lines.';
  else if (advice.restart) $('inf-advice').textContent = 'Infuse again.';
  else $('inf-advice').textContent = `Transmute the ${advice.effect ? 'effect' : 'grade'} on line ${advice.line + 1}.`;
}

// --- Infusion phases ---
for (let phase = 1; phase <= PHASES.length; phase++) {
  $('ph-from').add(new Option(phase, phase));
  $('ph-to').add(new Option(phase + 1, phase + 1));
}
$('ph-to').value = 5;
function phases() {
  const from = +$('ph-from').value;
  [...$('ph-to').options].forEach((option) => { option.disabled = +option.value <= from; });
  if (+$('ph-to').value <= from) $('ph-to').value = from + 1;
  $('ph-xp').max = PHASES[from - 1][0] - 1;
  $('ph-rows').replaceChildren();
  for (let transmutes = 0; transmutes <= 3; transmutes++) {
    const r = solvePhases(from, +$('ph-to').value, read('ph-xp'), transmutes);
    const gold = r.average * read('inf-cost') + r.averageTransmutes * read('inf-tcost');
    const row = $('ph-rows').insertRow();
    [transmutes, number(r.average, 1), number(r.worst), number(gold)]
      .forEach((value, i) => {
        const cell = row.insertCell();
        cell.textContent = value;
        if (i) cell.className = 'num';
      });
  }
}

// --- Refinement effects ---
function refineTypes() {
  $('ref-types').replaceChildren(...checks(REFINE_EFFECTS[$('ref-line').value], [0, 1]));
}
$('ref-line').addEventListener('change', refineTypes);
refineTypes();
function refine() {
  const p = Math.min(1, picked('ref-types'));
  $('ref-has').disabled = !$('ref-need').checked;
  const flash = [$('ref-need').checked, $('ref-has').checked];
  const average = solveRefine(p, ...flash);
  $('ref-average').textContent = average ? number(average, 1) : '–';
  $('ref-chance').textContent = average ? percent(refineWithin(p, ...flash, Math.floor(read('ref-rolls')))) : '–';
}

// --- Slot honing ---
function honing() {
  const most = Math.floor(read('hon-max'));
  const step = Math.max(1, Math.ceil(most / 10));
  const counts = [];
  for (let n = 0; n < most; n += step) counts.push(n);
  counts.push(most);
  const result = solveLevel({
    rate: read('hon-rate') / 100,
    tapCost: read('hon-cost'),
    failBonus: false,
    supports: counts.map((n) => ({ n, rate: (n * read('hon-bonus')) / 100, cost: n * read('hon-item') })),
  });
  $('hon-total').textContent = number(result.gold);
  $('hon-taps').textContent = number(result.taps, 1);
  $('hon-worst').textContent = number(result.worst);
  $('hon-plan').textContent = planRuns(result.plan).map(({ from, to, support }) => {
    const when = from === to ? `Tap ${from}` : `Taps ${from}–${to}`;
    if (!support) return `${when}: guaranteed`;
    return `${when}: ${support.n ? `${support.n} support items` : 'no support items'}`;
  }).join('\n');
}

function update() {
  infusion();
  phases();
  refine();
  honing();
}
document.querySelector('main').addEventListener('input', update);
update();

// --- Tabs ---
const tabs = [...document.querySelectorAll('.tabs a')];
const bar = document.querySelector('.tabs');
function showTab() {
  const open = tabs.find((tab) => tab.hash === location.hash) ?? tabs[0];
  tabs.forEach((tab) => {
    if (tab === open) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
    $(`tab-${tab.hash.slice(1)}`).hidden = tab !== open;
  });
  // Keep the open tab in view when the tabs scroll sideways.
  bar.scrollLeft = open.offsetLeft - bar.offsetLeft - 16;
}
tabs.forEach((tab) => tab.addEventListener('click', (event) => {
  // Change tabs without jumping down the page.
  event.preventDefault();
  history.pushState(null, '', tab.hash);
  showTab();
}));
addEventListener('popstate', showTab);
addEventListener('hashchange', showTab);
showTab();
