// Reads a character's gear from lostark.bible.
//
// The API guide (https://lostark.bible/help/oauth-api) doesn't list the exact
// field names, so this looks for the parts it needs anywhere in the reply.
import { callApi } from '../token.js';

const SLOTS = [
  [/weapon/i, 0], [/helm|head/i, 1], [/shoulder|pauldron/i, 2],
  [/chest|torso|upper/i, 3], [/pant|leg|lower/i, 4], [/glove|hand/i, 5],
];
const LEVEL_KEY = /^(hon(e|ing)(_?level)?|enhance(ment)?(_?level)?|refine(_?level)?|upgrade_?level)$/i;

function* objects(value) {
  if (!value || typeof value !== 'object') return;
  if (!Array.isArray(value)) yield value;
  for (const child of Object.values(value)) yield* objects(child);
}

async function read(path) {
  const response = await callApi(path);
  if (response.status === 401) throw new Error('Your login expired. Log in again on the loa page.');
  if (response.status === 403) throw new Error('Log out and in again on the loa page to allow gear access.');
  if (response.status === 404) throw new Error('lostark.bible has no gear saved for this character.');
  if (!response.ok) throw new Error('lostark.bible did not answer. Try again later.');
  return response.json();
}

// Returns [{ name, region }]
export async function listCharacters() {
  const found = new Map();
  const visit = (value, region) => {
    if (!value || typeof value !== 'object') return;
    const here = typeof value.region === 'string' ? value.region : region;
    if (typeof value.name === 'string' && /^(NA|CE)$/i.test(here ?? '') && 'class' in value) {
      found.set(`${here}/${value.name}`, { name: value.name, region: here });
    }
    Object.values(value).forEach((child) => visit(child, here));
  };
  visit(await read('rosters'));
  return [...found.values()];
}

// Returns six levels in slot order (weapon, helmet, shoulders, chest, pants,
// gloves), with null for any piece that couldn't be read.
export async function readGear({ name, region }) {
  const reply = await read(`loadouts/${encodeURIComponent(name)}?region=${encodeURIComponent(region)}`);
  const loadouts = Array.isArray(reply.loadouts) ? reply.loadouts : [reply];
  const raid = loadouts.find((l) => Object.values(l).includes('most_recent_raid')) ?? loadouts[0];
  const levels = Array(6).fill(null);
  const note = (slot, item) => {
    const match = SLOTS.find(([pattern]) => pattern.test(slot));
    const key = Object.keys(item).find((k) => LEVEL_KEY.test(k) && Number.isInteger(item[k]));
    if (match && key && item[key] >= 0 && item[key] <= 25) levels[match[1]] ??= item[key];
  };
  for (const item of objects(raid)) {
    if (typeof (item.slot ?? item.type) === 'string') note(item.slot ?? item.type, item);
    for (const [key, child] of Object.entries(item)) {
      if (child && typeof child === 'object' && !Array.isArray(child)) note(key, child);
    }
  }
  return levels;
}
