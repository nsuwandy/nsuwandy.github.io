import { solve, isBetter, nextChance, NODES, CHANCES, START } from './solver.js';

const NAMES = ['Engraving 1', 'Engraving 2', 'Malice'];
const $ = (id) => document.getElementById(id);
const presets = document.querySelectorAll('.presets button');

// Every tap so far, in order: { line: 0-2, success: boolean }
let taps = [];
let options;

for (const [id, value] of [['first', 9], ['second', 7], ['malice', 4]]) {
  for (let n = 0; n <= NODES; n++) $(id).add(new Option(n, n, n === value, n === value));
}

const rows = NAMES.map((name, line) => {
  const row = document.createElement('section');
  row.className = line === 2 ? 'line malice' : 'line';
  row.innerHTML = `
    <h2>${name} <span class="count"></span></h2>
    <p class="odd"></p>
    <div class="nodes" role="img">${'<i></i>'.repeat(NODES)}</div>
    <div class="taps">
      <button type="button" class="hit primary" aria-label="${name}: success">Success</button>
      <button type="button" class="miss" aria-label="${name}: fail">Fail</button>
    </div>`;
  row.querySelector('.hit').addEventListener('click', () => tap(line, true));
  row.querySelector('.miss').addEventListener('click', () => tap(line, false));
  $('lines').append(row);
  return row;
});

function tap(line, success) {
  taps.push({ line, success });
  render();
}

function percent(p) {
  if (p === 0) return '0%';
  if (p < 0.0001) return '<0.01%';
  if (p > 0.9999 && p < 1 - 1e-9) return '>99.99%';
  return `${+(p * 100).toFixed(2)}%`;
}

function render() {
  const results = NAMES.map((_, line) => taps.filter((t) => t.line === line).map((t) => t.success));
  const lines = results.map((r) => ({ left: NODES - r.length, hits: r.filter(Boolean).length }));
  const chance = taps.reduce((c, t) => nextChance(c, t.success), START);
  const odds = options(lines, chance);
  const finished = odds.every((o) => o === null);
  const total = Math.max(...odds.map((o) => o?.chance ?? 0));
  const isBest = odds.map((o) => o && !odds.some((other) =>
    other && isBetter(other.chance, other.short, o.chance, o.short)));
  const lost = !finished && total === 0;

  const [a, b, m] = lines.map((l) => l.hits);
  $('next').textContent = finished ? '–' : percent(CHANCES[chance]);
  $('total').textContent = finished ? '–' : percent(total);
  if (finished) {
    $('advice').textContent = `Finished: ${a}/${b} with ${m} malice.`;
  } else {
    const best = NAMES.filter((_, i) => isBest[i]).join(' or ');
    $('advice').textContent = lost
      ? `Goal out of reach. To get closest, tap ${best}.` : `Tap ${best}.`;
  }

  rows.forEach((row, line) => {
    row.classList.toggle('best', Boolean(isBest[line]));
    row.querySelector('.count').textContent = lines[line].hits;
    row.querySelector('.odd').textContent =
      !odds[line] ? 'Full'
        : lost ? `${odds[line].short.toFixed(2)} nodes short on average`
          : `${percent(odds[line].chance)} to reach goal`;
    row.querySelectorAll('i').forEach((node, n) => {
      const result = results[line][n];
      node.className = result === undefined ? '' : result ? 'hit' : 'miss';
    });
    row.querySelector('.nodes').setAttribute('aria-label',
      `${lines[line].hits} successes, ${results[line].length - lines[line].hits} fails, ${lines[line].left} left`);
    row.querySelectorAll('button').forEach((button) => { button.disabled = odds[line] === null; });
  });
  $('undo').disabled = $('reset').disabled = taps.length === 0;
}

function changeGoal() {
  options = solve({
    first: +$('first').value,
    second: +$('second').value,
    maxMalice: +$('malice').value,
    eitherWay: $('either').checked,
  });
  presets.forEach((button) => {
    const active = button.dataset.first === $('first').value && button.dataset.second === $('second').value;
    button.setAttribute('aria-pressed', active);
  });
  render();
}

presets.forEach((button) => button.addEventListener('click', () => {
  $('first').value = button.dataset.first;
  $('second').value = button.dataset.second;
  changeGoal();
}));
$('goal').addEventListener('change', changeGoal);
$('undo').addEventListener('click', () => { taps.pop(); render(); });
$('reset').addEventListener('click', () => { taps = []; render(); });
changeGoal();
