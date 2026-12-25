import { OUTCOMES, RARITIES, MAX_REROLLS, canAppear } from './astrogem.js';
import { readScreenshot } from './screenshot.js';

const $ = (id) => document.getElementById(id);
const number = (n) => Math.round(n).toLocaleString('en-US');
const percent = (p) => `${(p * 100).toFixed(2)}%`;

// The effects a gem can have depend on its base willpower cost.
const POOLS = {
  8: ['Attack Power', 'Additional Damage', 'Ally Damage Enhancement', 'Brand Power'],
  9: ['Attack Power', 'Boss Damage', 'Ally Damage Enhancement', 'Ally Attack Enhancement'],
  10: ['Additional Damage', 'Boss Damage', 'Brand Power', 'Ally Attack Enhancement'],
};
const STATS = ['gem-willpower', 'gem-points', 'gem-level1', 'gem-level2'];
const fill = (id, options, value) => {
  $(id).replaceChildren(...options.map(([name, v]) => new Option(name, v)));
  if (value !== undefined) $(id).value = value;
};
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, from + i]);

fill('goal-willpower', range(1, 5), 4);
fill('goal-points', range(1, 5), 4);
fill('goal-effects', range(0, 10), 0);
STATS.forEach((id) => fill(id, range(1, 5), 1));
fill('gem-rerolls', range(0, MAX_REROLLS));

const levels = () => STATS.map((id) => +$(id).value);
const pool = () => POOLS[$('gem-type').value];
const wanted = () => [...$('goal-types').querySelectorAll('input:checked')].map((box) => box.value);

const rows = Array.from({ length: 4 }, (_, i) => {
  const row = document.createElement('div');
  row.innerHTML = `<img class="icon" alt="" width="64" height="64">
    <select aria-label="Option ${i + 1}"></select>
    <button type="button" disabled>Got this</button>`;
  const select = row.querySelector('select');
  const button = row.querySelector('button');
  select.addEventListener('change', () => { refreshOffers(); update(); });
  button.addEventListener('click', () => apply(OUTCOMES[select.value]));
  $('gem-offers').append(row);
  return { select, button, image: row.querySelector('img') };
});

function describe(outcome) {
  const effects = [$('gem-effect1').value, $('gem-effect2').value];
  const names = ['Willpower efficiency', 'Order/Chaos points', ...effects];
  const sign = outcome.add > 0 ? '+' : '−';
  if (outcome.kind === 'level') return `${names[outcome.stat]} ${sign}${Math.abs(outcome.add)}`;
  if (outcome.kind === 'change') return `Change ${effects[outcome.slot]}`;
  if (outcome.kind === 'cost') return `Cutting cost ${sign}100%`;
  if (outcome.kind === 'reroll') return `Rerolls +${outcome.add}`;
  return 'Nothing changes';
}

// Lists only what the game can offer right now, without repeats.
function refreshOffers() {
  const picked = rows.map(({ select }) => select.value);
  const gem = `astrogem-${$('gem-type').value}-${$('gem-rarity').value}`;
  $('gem-icon').src = `../loa/icons/${gem}.png`;
  rows.forEach(({ select, button, image }, i) => {
    const options = OUTCOMES.map((o, id) => [describe(o), id]).filter(([, id]) =>
      canAppear(OUTCOMES[id], levels(), +$('gem-cuts').value, +$('gem-cost').value)
      && !picked.some((value, j) => j !== i && value !== '' && +value === id));
    select.replaceChildren(new Option(`Choose option ${i + 1}`, ''), ...options.map(([name, id]) => new Option(name, id)));
    select.value = picked[i] ?? '';
    if (select.selectedIndex < 0) select.value = '';
    button.disabled = select.value === '';
    const special = { cost: 'gold', reroll: 'reroll' }[OUTCOMES[select.value]?.kind];
    image.src = `../loa/icons/${special ?? gem}.png`;
  });
}
function clearOffers() {
  rows.forEach(({ select }) => { select.value = ''; });
  refreshOffers();
}

function newGem() {
  const [cuts, rerolls] = RARITIES[$('gem-rarity').value];
  STATS.forEach((id) => { $(id).value = 1; });
  fill('gem-cuts', range(0, cuts), cuts);
  $('gem-rerolls').value = rerolls;
  $('gem-cost').value = 0;
  $('gem-note').textContent = '';
  clearOffers();
}
function newType() {
  const names = pool().map((name) => [name, name]);
  fill('gem-effect1', names, pool()[0]);
  fill('gem-effect2', names, pool()[1]);
  $('goal-types').replaceChildren(...pool().map((name, i) => {
    const label = document.createElement('label');
    label.className = 'check';
    label.innerHTML = '<input type="checkbox"> ';
    label.append(name);
    label.firstChild.value = name;
    label.firstChild.checked = i < 2;
    return label;
  }));
  newGem();
}
// A gem never has the same effect twice.
function keepDifferent(changed, other) {
  if ($(changed).value === $(other).value) {
    $(other).value = pool().find((name) => name !== $(changed).value);
  }
}

// Updates the gem after a cut.
function apply(outcome) {
  $('gem-note').textContent = '';
  if (outcome.kind === 'level') $(STATS[outcome.stat]).value = levels()[outcome.stat] + outcome.add;
  if (outcome.kind === 'cost') $('gem-cost').value = +$('gem-cost').value + outcome.add;
  if (outcome.kind === 'reroll') {
    $('gem-rerolls').value = Math.min(MAX_REROLLS, +$('gem-rerolls').value + outcome.add);
  }
  if (outcome.kind === 'change') {
    $('gem-note').textContent = `Set the new effect ${outcome.slot + 1} above before you continue.`;
    $(`gem-effect${outcome.slot + 1}`).focus();
  }
  $('gem-cuts').value = +$('gem-cuts').value - 1;
  clearOffers();
  update();
}

// --- Solving ---
let worker;
let busyWith = null;
let current = '';
let waiting = null;
function update() {
  const goal = {
    willpower: +$('goal-willpower').value,
    points: +$('goal-points').value,
    effects: +$('goal-effects').value,
    total: +$('goal-total').value,
  };
  const key = JSON.stringify([goal, wanted().length]);
  if (key !== current) {
    // The old goal's answer is no longer needed.
    worker?.terminate();
    worker = new Worker(new URL('./astrogem-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      busyWith = null;
      if (waiting) { send(waiting); return; }
      show(data);
    };
    worker.onerror = () => { $('gem-advice').textContent = "This browser couldn't run the calculator."; };
    current = key;
    busyWith = null;
  }
  const has = (wanted().includes($('gem-effect1').value) ? 1 : 0) | (wanted().includes($('gem-effect2').value) ? 2 : 0);
  const cuts = +$('gem-cuts').value;
  const ready = rows.every(({ select }) => select.value !== '');
  $('gem-rerolled').disabled = !+$('gem-rerolls').value || cuts === RARITIES[$('gem-rarity').value][0];
  const message = {
    rarity: $('gem-rarity').value, goal, wanted: wanted().length,
    state: { levels: levels(), has, cuts, rerolls: +$('gem-rerolls').value, cost: +$('gem-cost').value },
    offered: ready || !cuts ? rows.map(({ select }) => OUTCOMES[select.value]) : null,
  };
  if (busyWith) waiting = message;
  else send(message);
}
function send(message) {
  waiting = null;
  busyWith = message;
  $('gem-advice').textContent = 'Working it out…';
  $('gem-detail').textContent = '';
  worker.postMessage(message);
}

function show({ fresh, advice }) {
  const possible = fresh.chance > 0;
  const perGem = (fresh.gold + Math.max(0, $('gem-price').valueAsNumber || 0)) / fresh.chance;
  $('gem-chance').textContent = percent(fresh.chance);
  $('gem-gold').textContent = possible ? number(perGem) : '–';
  const detail = $('gem-detail');
  detail.textContent = '';
  if (!possible) $('gem-advice').textContent = "This goal can't be reached. Lower it or tick more effects.";
  else if (!advice) $('gem-advice').textContent = 'Fill in the four options to see what to do.';
  else if (advice.action === 'done') $('gem-advice').textContent = 'Goal reached. Finish this gem.';
  else if (advice.action === 'failed') $('gem-advice').textContent = 'This gem can no longer reach your goal. Stop here.';
  else {
    $('gem-advice').textContent = advice.action === 'cut' ? 'Cut.' : 'Reroll the options.';
    detail.textContent = `Chance to reach your goal: ${percent(advice.cut)} if you cut`
      + (advice.reroll === null ? '.' : `, ${percent(advice.reroll)} if you reroll.`);
    if (advice.gold / advice.chance > perGem) {
      detail.textContent += '\nStarting a new gem is cheaper on average than finishing this one.';
    }
  }
}

// --- Screenshots ---
async function useScreenshot(file) {
  if (!file) return;
  const note = $('gem-note');
  note.textContent = 'Reading the screenshot…';
  let found;
  try {
    found = await readScreenshot(file);
  } catch (error) {
    console.error(error);
    note.textContent = "Couldn't read that image. Choose the options by hand.";
    return;
  }
  const effects = [$('gem-effect1').value, $('gem-effect2').value];
  const ids = [];
  const unknown = new Set();
  for (const option of found) {
    const slot = effects.indexOf(option.name);
    const stat = { willpower: 0, points: 1 }[option.name] ?? (slot < 0 ? -1 : slot + 2);
    if (option.name && stat < 0) { unknown.add(option.name); continue; }
    const id = OUTCOMES.findIndex((o) => o.kind === option.kind && o.add === option.add
      && (o.kind !== 'level' || o.stat === stat) && (o.kind !== 'change' || o.slot === slot));
    const allowed = id >= 0
      && canAppear(OUTCOMES[id], levels(), +$('gem-cuts').value, +$('gem-cost').value);
    if (allowed && !ids.includes(id)) ids.push(id);
  }
  clearOffers();
  if (ids.length > 4) {
    note.textContent = 'Found more than four options. Crop the screenshot to just the four options.';
  } else {
    ids.forEach((id, i) => { rows[i].select.value = id; });
    refreshOffers();
    note.textContent = ids.length === 4
      ? 'Found all four options. Check that they match your screen.'
      : `Found ${ids.length} of 4 options. Choose the rest by hand, or crop the screenshot to just the four options.`;
  }
  if (unknown.size) note.textContent += ` Also saw ${[...unknown].join(', ')}: check the gem's two effects above.`;
  update();
}
$('gem-shot').addEventListener('change', () => {
  useScreenshot($('gem-shot').files[0]);
  $('gem-shot').value = '';
});
const drop = document.querySelector('.drop');
['dragenter', 'dragover', 'dragleave', 'drop'].forEach((type) => drop.addEventListener(type, (event) => {
  event.preventDefault();
  drop.classList.toggle('over', type === 'dragenter' || type === 'dragover');
  if (type === 'drop') useScreenshot(event.dataTransfer.files[0]);
}));
document.addEventListener('paste', (event) => {
  const image = [...event.clipboardData.files].find((file) => file.type.startsWith('image/'));
  if (image) { event.preventDefault(); useScreenshot(image); }
});

// --- Fields ---
$('gem-type').addEventListener('change', newType);
$('gem-rarity').addEventListener('change', newGem);
$('gem-new').addEventListener('click', () => { newGem(); update(); });
$('gem-rerolled').addEventListener('click', () => {
  $('gem-rerolls').value -= 1;
  $('gem-note').textContent = '';
  clearOffers();
  update();
});
$('gem-effect1').addEventListener('change', () => keepDifferent('gem-effect1', 'gem-effect2'));
$('gem-effect2').addEventListener('change', () => keepDifferent('gem-effect2', 'gem-effect1'));
$('tab-astrogem').addEventListener('change', ({ target }) => {
  if (target.id === 'gem-shot') return;
  refreshOffers();
  update();
});
newType();
update();
