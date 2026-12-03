// Favorite effects: a per-browser list of effect type numbers, kept in localStorage.
// Pure helpers (no DOM) so they can be tested; every storage access tolerates failure (private mode).
export const FAVORITES_KEY = 'frost.favorites';

/** JSON text (or anything) -> a de-duplicated array of valid effect ids. `isValid(id)` may drop unknown ids. */
export function parseFavorites(raw, isValid = () => true) {
  let v = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch { return []; } }
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) if (Number.isInteger(x) && x >= 0 && !out.includes(x) && isValid(x)) out.push(x);
  return out;
}

/** The list with `id` added (at the end) or removed. Never mutates; ignores a bad id. */
export function toggleFavorite(list, id) {
  if (!Number.isInteger(id) || id < 0) return [...list];
  return list.includes(id) ? list.filter(x => x !== id) : [...list, id];
}

/** Favorites first, everything else after, each group in its original order. */
export function sortFavoritesFirst(ids, list) {
  const fav = new Set(list);
  return [...ids.filter(t => fav.has(t)), ...ids.filter(t => !fav.has(t))];
}

export function loadFavorites(storage, isValid) {
  try { return parseFavorites(storage?.getItem(FAVORITES_KEY), isValid); } catch { return []; }
}

/** True when the list was stored. */
export function saveFavorites(storage, list) {
  try { storage.setItem(FAVORITES_KEY, JSON.stringify(list)); return true; } catch { return false; }
}
