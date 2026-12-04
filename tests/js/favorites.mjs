import assert from 'node:assert/strict';
import { FAVORITES_KEY, parseFavorites, toggleFavorite, sortFavoritesFirst, loadFavorites, saveFavorites } from '../../web/favorites.js';

assert.equal(FAVORITES_KEY, 'frost.favorites');
assert.deepEqual(parseFavorites('[3,5,9]'), [3, 5, 9]);
for (const bad of [null, undefined, '', 'nope', '{"a":1}', '5', 7, {}, '[1,'])
  assert.deepEqual(parseFavorites(bad), [], String(bad));
assert.deepEqual(parseFavorites('[3,"4",3,-1,2.5,null,7]'), [3, 7]);
assert.deepEqual(parseFavorites('[3,4,99]', t => t < 50), [3, 4]);

assert.deepEqual(toggleFavorite([1, 2], 3), [1, 2, 3]);
assert.deepEqual(toggleFavorite([1, 2, 3], 2), [1, 3]);
assert.deepEqual(toggleFavorite([1], 'x'), [1]);
const base = [1]; toggleFavorite(base, 2); assert.deepEqual(base, [1]);

assert.deepEqual(sortFavoritesFirst([5, 1, 4, 2, 3], [2, 5]), [5, 2, 1, 4, 3]);
assert.deepEqual(sortFavoritesFirst([5, 1, 4], []), [5, 1, 4]);
assert.deepEqual(sortFavoritesFirst([], [1]), []);

const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };
const s = store();
assert.deepEqual(loadFavorites(s), []);
assert.equal(saveFavorites(s, [4, 8]), true);
assert.deepEqual(loadFavorites(s), [4, 8]);
const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
assert.deepEqual(loadFavorites(broken), []);
assert.equal(saveFavorites(broken, [1]), false);
assert.deepEqual(loadFavorites(undefined), []);
assert.equal(saveFavorites(undefined, [1]), false);
console.log('favorites ok');
