import { GEAR, BOOKS } from './data.js';
import { PRICES, PRICE_DATE } from './prices.js';
import { solveLevel, planRuns } from './solver.js';
import { listCharacters, readGear } from './character.js';
import { CLASSES, findClass } from './classes.js';
import { readToken } from '../token.js';

const $ = (id) => document.getElementById(id);
const MAX = 25;
const PIECES = ['Weapon', 'Helmet', 'Shoulders', 'Chest', 'Pants', 'Gloves'];
const TIERS = { aegir: 'Aegir (T4)', serca: 'Serca (T4.5)' };
const SAVE_KEY = 'loa.honing';
const number = (n, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits });

let saved = {};
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {}; } catch {}
const gear = PIECES.map((_, i) => ({ tier: 'serca', level: 11, target: 11, ...saved.gear?.[i] }));
let className = saved.className ?? 'striker';
let prices = { ...saved.prices };
const priceOf = (key) => prices[key] ?? PRICES[key][2];
const unitPrice = (key) => priceOf(key) / PRICES[key][1];
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify({ gear, className, prices }));

// --- Cost of one level ---
let cache = new Map();
function levelCost(tier, kind, to) {
  const id = `${tier}/${kind}/${to}`;
  if (cache.has(id)) return cache.get(id);
  const [rate, stones, shards, leapstones, fusion, gold, breaths, oneTimeShards] = GEAR[tier][kind][to - 1];
  const perTap = {
    [`${tier}-${kind}-stone`]: stones,
    shard: shards,
    [`${tier}-leapstone`]: leapstones,
    [`${tier}-fusion`]: fusion,
  };
  const tapCost = Object.entries(perTap).reduce((sum, [key, n]) => sum + n * unitPrice(key), gold);

  const base = rate / 100;
  const books = BOOKS[tier].filter(([from, last]) => to >= from && to <= last);
  const step = breaths % 5 ? 4 : 5;
  const supports = [];
  for (const book of [null, ...books]) {
    for (let n = 0; n <= breaths; n += step) {
      const bookKey = book && `${kind}-${book[3]}`;
      supports.push({
        breaths: n,
        book: bookKey,
        rate: base * ((breaths ? n / breaths : 0) + (book ? book[2] : 0)),
        cost: n * unitPrice(`${kind}-breath`) + (book ? unitPrice(bookKey) : 0),
      });
    }
  }
  const best = solveLevel({ rate: base, tapCost, supports });
  const plain = solveLevel({ rate: base, tapCost, supports: supports.slice(0, 1) });
  const fill = oneTimeShards * unitPrice('shard');

  const materials = { gold: gold * best.taps, shard: oneTimeShards };
  const add = (key, n) => { if (n) materials[key] = (materials[key] ?? 0) + n; };
  Object.entries(perTap).forEach(([key, n]) => add(key, n * best.taps));
  supports.forEach((s, i) => {
    add(`${kind}-breath`, s.breaths * best.uses[i]);
    if (s.book) add(s.book, best.uses[i]);
  });
  const result = {
    gold: best.gold + fill, plain: plain.gold + fill, worst: best.worst + fill,
    taps: best.taps, plan: best.plan, materials,
  };
  cache.set(id, result);
  return result;
}

function describe(plan, kind) {
  if (plan.length === 1) return 'Tap with nothing extra';
  return planRuns(plan).map(({ from, to, support }) => {
    if (!support) return `Tap ${from}: guaranteed`;
    const parts = [];
    if (support.breaths) parts.push(`${support.breaths} ${PRICES[`${kind}-breath`][0]}`);
    if (support.book) parts.push(PRICES[support.book][0]);
    return `${from === to ? `Tap ${from}` : `Taps ${from}–${to}`}: ${parts.join(' + ') || 'nothing extra'}`;
  }).join('\n');
}

// --- Gear rows ---
const icon = (name, look = '') => {
  const image = new Image(64, 64);
  image.src = `../icons/${name}.png`;
  image.alt = '';
  image.className = `icon ${look}`;
  return image;
};
// Aegir and Serca gear share their pictures. Serca's have a blue frame.
function gearIcon(i, size = '') {
  const look = `${size} ${gear[i].tier}`;
  if (className) return icon(`gear/${className}/${PIECES[i].toLowerCase()}`, look);
  const blank = document.createElement('span');
  blank.className = `icon ${look}`;
  return blank;
}
const rows = gear.map((piece, i) => {
  const row = document.createElement('section');
  row.className = 'piece';
  row.innerHTML = `
    <h3>${PIECES[i]}</h3>
    <select class="tier" aria-label="${PIECES[i]} type"></select>
    <select class="level" aria-label="${PIECES[i]} current level"></select>
    <p class="goal"></p>
    <div class="levels" role="group" aria-label="${PIECES[i]} target level"></div>`;
  row.prepend(gearIcon(i));
  const tier = row.querySelector('.tier');
  const level = row.querySelector('.level');
  Object.entries(TIERS).forEach(([value, name]) => tier.add(new Option(name, value)));
  for (let n = 0; n <= MAX; n++) level.add(new Option(`Now +${n}`, n));
  tier.addEventListener('change', () => { piece.tier = tier.value; update(); });
  level.addEventListener('change', () => {
    piece.level = +level.value;
    piece.target = Math.max(piece.target, piece.level);
    update();
  });
  const boxes = row.querySelector('.levels');
  for (let n = 1; n <= MAX; n++) {
    const label = document.createElement('label');
    label.innerHTML = `<input type="checkbox"><span>${n}</span>`;
    const box = label.firstChild;
    box.setAttribute('aria-label', `${PIECES[i]} to +${n}`);
    // Ticking a level fills in every level before it.
    box.addEventListener('change', () => { piece.target = box.checked ? n : n - 1; update(); });
    boxes.append(label);
  }
  $('gear').append(row);
  return row;
});

// Adds a table row. A cell is text, or [picture, name, small text].
function addRow(table, values, numbersFrom) {
  const row = table.insertRow();
  values.forEach((value, i) => {
    const cell = row.insertCell();
    if (i >= numbersFrom) cell.className = 'num';
    if (!Array.isArray(value)) { cell.textContent = value; return; }
    const [image, name, detail] = value;
    const box = document.createElement('div');
    const text = document.createElement('div');
    box.className = 'named';
    text.textContent = name;
    if (detail) {
      const small = document.createElement('div');
      small.className = 'hint';
      small.textContent = detail;
      text.append(small);
    }
    box.append(image, text);
    cell.append(box);
  });
}

function update() {
  save();
  $('class').value = className;
  const total = { gold: 0, plain: 0, worst: 0 };
  const materials = {};
  const plan = $('plan').tBodies[0];
  plan.replaceChildren();
  gear.forEach(({ tier, level, target }, i) => {
    const row = rows[i];
    row.querySelector('.icon').replaceWith(gearIcon(i));
    row.querySelector('.tier').value = tier;
    row.querySelector('.level').value = level;
    row.querySelectorAll('.levels input').forEach((box, n) => {
      box.checked = n < target;
      box.disabled = n < level;
    });
    const kind = i ? 'armor' : 'weapon';
    let pieceGold = 0;
    for (let to = level + 1; to <= target; to++) {
      const cost = levelCost(tier, kind, to);
      pieceGold += cost.gold;
      for (const key in total) total[key] += cost[key];
      for (const key in cost.materials) materials[key] = (materials[key] ?? 0) + cost.materials[key];
      addRow(plan, [
        [gearIcon(i, 'small'), `${PIECES[i]} +${to}`], describe(cost.plan, kind), number(cost.taps, 1), number(cost.gold),
      ], 2);
    }
    row.querySelector('.goal').textContent = target > level ? `+${target} for ${number(pieceGold)} gold` : '';
  });
  if (!plan.rows.length) {
    const cell = plan.insertRow().insertCell();
    cell.colSpan = 4;
    cell.className = 'hint';
    cell.textContent = 'Tick a level above to see its cost.';
  }
  $('total').textContent = number(total.gold);
  $('saved').textContent = number(total.plain - total.gold);
  $('worst').textContent = number(total.worst);

  const list = $('materials').tBodies[0];
  list.replaceChildren();
  if (materials.gold) addRow(list, [[icon('gold', 'small'), 'Honing fee'], number(materials.gold)], 1);
  Object.keys(PRICES).filter((key) => materials[key]).forEach((key) => {
    const [name, , , image] = PRICES[key];
    addRow(list, [[icon(image, 'small'), name, number(materials[key], 1)], number(materials[key] * unitPrice(key))], 1);
  });
  $('materials').hidden = !list.rows.length;
}

// --- Prices ---
function showPrices() {
  $('price-note').textContent = `North America East on ${PRICE_DATE}. These don't update on their own. `
    + 'Change them to match your market, or enter 0 for materials you already have.';
  $('prices').replaceChildren(...Object.entries(PRICES).map(([key, [name, size, , image]]) => {
    const label = document.createElement('label');
    const text = document.createElement('span');
    const input = document.createElement('input');
    text.textContent = size > 1 ? `${name}, per ${number(size)}` : name;
    label.append(icon(image, 'small'), text, input);
    Object.assign(input, { type: 'number', min: 0, step: 'any', value: priceOf(key) });
    input.addEventListener('change', () => {
      if (input.value === '' || !(input.valueAsNumber >= 0)) input.value = PRICES[key][2];
      prices[key] = input.valueAsNumber;
      cache = new Map();
      update();
    });
    return label;
  }));
}
$('reset-prices').addEventListener('click', () => {
  prices = {};
  cache = new Map();
  showPrices();
  update();
});

// --- Character gear ---
let characters = [];
async function attempt(task) {
  $('status').textContent = 'Loading…';
  try {
    $('status').textContent = await task();
  } catch (error) {
    console.error(error);
    $('status').textContent = error instanceof TypeError
      ? 'Could not reach lostark.bible. Try again later.' : error.message;
  }
}
async function loadGear() {
  const character = characters[$('character').value];
  className = findClass(character.class);
  update();
  const levels = await readGear(character);
  levels.forEach((level, i) => {
    if (level === null) return;
    gear[i].level = level;
    gear[i].target = level;
  });
  update();
  const missing = PIECES.filter((_, i) => levels[i] === null);
  if (missing.length === PIECES.length) return "Couldn't read this character's honing levels. Set them below.";
  if (missing.length) return `Loaded ${character.name}. Set these by hand: ${missing.join(', ')}.`;
  if (!className) return `Loaded ${character.name}. Pick its class to see the right gear.`;
  return `Loaded ${character.name}. Check that each gear type is right.`;
}
$('load').addEventListener('click', () => attempt(async () => {
  if (!readToken()) return 'Log in first, or set your gear below.';
  characters = await listCharacters();
  if (!characters.length) return "Couldn't find any characters on your roster. Set your gear below.";
  $('character').replaceChildren(...characters.map((c, i) => new Option(`${c.name} (${c.region})`, i)));
  $('character').hidden = false;
  return loadGear();
}));
$('character').addEventListener('change', () => attempt(loadGear));

$('class').add(new Option('Class', ''));
Object.entries(CLASSES).forEach(([key, name]) => $('class').add(new Option(name, key)));
$('class').addEventListener('change', () => { className = $('class').value; update(); });

showPrices();
update();
