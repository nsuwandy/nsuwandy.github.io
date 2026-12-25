// Odds published by Smilegate for Korea on December 23, 2026:
// https://lostark.game.onstove.com/Probability (Magick Infusion, gear refinement)

export const INFUSION_TYPES = [
  ['Skill Power', 0.045],
  ['Skill Damage', 0.07],
  ['Basic Attack Power', 0.105],
  ['Strength / Dexterity / Intelligence', 0.18],
  ['Max Mana', 0.2],
  ['Physical Defense', 0.2],
  ['Magic Defense', 0.2],
];
export const INFUSION_GRADES = [
  ['Highest', 0.055],
  ['High', 0.105],
  ['Middle', 0.24],
  ['Low', 0.28],
  ['Lowest', 0.32],
];
// Phase N to N+1: [XP needed, infusion instant chance, infusion XP, transmute instant chance, transmute XP]
export const PHASES = [
  [10000, 0.027, 180, 0.0065, 45],
  [11000, 0.027, 180, 0.0065, 45],
  [12000, 0.027, 180, 0.0065, 45],
  [13000, 0.027, 180, 0.0065, 45],
  [14000, 0.018, 140, 0.0045, 35],
  [15000, 0.018, 140, 0.0045, 35],
  [16000, 0.018, 140, 0.0045, 35],
  [17000, 0.01, 100, 0.0025, 25],
  [18000, 0.01, 100, 0.0025, 25],
  [19000, 0.01, 100, 0.0025, 25],
];
// The first effect depends on the slot. Lines 1, 2 and 4 / lines 3 and 5.
export const REFINE_EFFECTS = {
  124: [
    ['Weapon Power', 0.05],
    ['Basic Attack Power', 0.08],
    ['Strength / Dexterity / Intelligence', 0.12],
    ['Max Mana', 0.25],
    ['Max HP', 0.25],
    ['Stagger Damage', 0.25],
  ],
  35: [
    ['Special stat (slot specific)', 0.05],
    ['Weapon Power', 0.08],
    ['Basic Attack Power', 0.12],
    ['Max Mana', 0.25],
    ['Max HP', 0.25],
    ['Stagger Damage', 0.25],
  ],
};
export const FLASH = 0.05;
