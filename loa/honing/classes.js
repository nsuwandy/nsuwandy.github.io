// Folder name in ../icons/gear/ -> name shown.
export const CLASSES = {
  aeromancer: 'Aeromancer', arcanist: 'Arcanist', artillerist: 'Artillerist', artist: 'Artist',
  bard: 'Bard', berserker: 'Berserker', breaker: 'Breaker', deadeye: 'Deadeye',
  deathblade: 'Deathblade', destroyer: 'Destroyer', dimensionmaster: 'Dimension Master',
  glaivier: 'Glaivier', guardianknight: 'Guardianknight', gunlancer: 'Gunlancer',
  gunslinger: 'Gunslinger', machinist: 'Machinist', paladin: 'Paladin', reaper: 'Reaper',
  scrapper: 'Scrapper', shadowhunter: 'Shadowhunter', sharpshooter: 'Sharpshooter',
  slayer: 'Slayer', sorceress: 'Sorceress', souleater: 'Souleater', soulfist: 'Soulfist',
  striker: 'Striker', summoner: 'Summoner', valkyrie: 'Valkyrie', wardancer: 'Wardancer',
  wildsoul: 'Wildsoul',
};

// The game files use other names, and lostark.bible may pass those on.
const OTHER_NAMES = {
  weatherartist: 'aeromancer', arcana: 'arcanist', blaster: 'artillerist', yinyangshi: 'artist',
  infightermale: 'breaker', devilhunter: 'deadeye', blade: 'deathblade', lancemaster: 'glaivier',
  dragonknight: 'guardianknight', warlord: 'gunlancer', devilhunterfemale: 'gunslinger',
  scouter: 'machinist', holyknight: 'paladin', infighter: 'scrapper', demonic: 'shadowhunter',
  hawkeye: 'sharpshooter', berserkerfemale: 'slayer', elementalmaster: 'sorceress',
  forcemaster: 'soulfist', soulmaster: 'soulfist', battlemastermale: 'striker',
  holyknightfemale: 'valkyrie', battlemaster: 'wardancer', alchemist: 'wildsoul',
};

// Returns a key of CLASSES, or '' for a name it doesn't know.
export function findClass(name) {
  const key = String(name).toLowerCase().replace(/[^a-z]/g, '');
  return key in CLASSES ? key : OTHER_NAMES[key] ?? '';
}
