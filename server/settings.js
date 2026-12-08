/**
 * Player options ("tweaks"). Stored on the player record so they follow the
 * account across devices, and validated so unknown keys never reach the store.
 */

export const THEMES = ['neon', 'midnight', 'sunset', 'forest'];

export const DEFAULT_SETTINGS = {
  theme: 'neon',
  hideSeen: false,
  activityFilter: false,
  similarOnly: false,
  minChance: 0,
  motion: true,
};

export function ensureSettings(player) {
  if (!player.settings || typeof player.settings !== 'object') player.settings = { ...DEFAULT_SETTINGS };
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (player.settings[key] === undefined) player.settings[key] = value;
  }
  return player.settings;
}

export function settingsState(player) {
  return { ...ensureSettings(player) };
}

/** Returns { value } with only known keys, or { error } for invalid input. */
export function validateSettingsPatch(patch = {}) {
  const value = {};
  if (patch.theme !== undefined) {
    if (!THEMES.includes(patch.theme)) return { error: 'Unknown theme.' };
    value.theme = patch.theme;
  }
  for (const key of ['hideSeen', 'activityFilter', 'similarOnly', 'motion']) {
    if (patch[key] !== undefined) {
      if (typeof patch[key] !== 'boolean') return { error: `${key} must be true or false.` };
      value[key] = patch[key];
    }
  }
  if (patch.minChance !== undefined) {
    const n = Number(patch.minChance);
    if (!Number.isFinite(n) || n < 0 || n > 80) return { error: 'Minimum chemistry must be 0–80%.' };
    value.minChance = Math.round(n);
  }
  if (!Object.keys(value).length) return { error: 'Nothing to update.' };
  return { value };
}
