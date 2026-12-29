// The five places of the site and the lessons of Learn (web/places.js), and the cards drawn from them (web/learn_view.js).
import assert from 'node:assert/strict';
import { PLACES, LESSONS, CARDS, INSTRUMENTS, placeOf, hasLesson, cardGrid } from '../../web/places.js';
import { LearnView } from '../../web/learn_view.js';

// Every address there was before still opens its page, in the place it belongs to now.
for (const [route, view, place] of [['looper', 'looper', 'play'], ['harmony', 'harmony', 'compose'], ['live', 'live', 'tones'], ['models', 'models', 'tones'], ['presets', 'presets', 'tones'],
  ['setlists', 'setlists', 'tones'], ['community', 'community', 'tones'], ['controller', 'controller', 'devices'], ['firmware', 'firmware', 'devices'], ['about', 'about', 'devices'], ['devices', 'devices', 'devices'], ['learn', 'learn', 'learn']]) {
  const at = placeOf(route); assert.deepEqual([at.view, at.place, at.lesson], [view, place, null], route);
}
assert.deepEqual(placeOf('study'), { view: 'learn', place: 'learn', lesson: null, kind: null });          // the old Study page: its lessons are the cards
assert.deepEqual([placeOf('models/amps').view, placeOf('models/amps').kind], ['models', 'amps']);        // the library keeps its sides
for (const r of ['', undefined, 'start']) assert.deepEqual([placeOf(r).view, placeOf(r).place, placeOf(r).task], ['start', 'start', null]);
assert.equal(placeOf('nothing').view, 'live');
assert.deepEqual([placeOf('learn/nothing').view, placeOf('learn/nothing').lesson], ['learn', null]);

// Every lesson opens in a page that exists, and is on the cards of an instrument; every card opens a lesson or says it is not there yet.
for (const [id, l] of Object.entries(LESSONS)) {
  assert.deepEqual([placeOf('learn/' + id).view, placeOf('learn/' + id).place, placeOf('learn/' + id).lesson], [l.view, 'learn', id]);
  assert.ok(['harmony', 'study'].includes(l.view)); assert.equal(!!l.tab, l.view === 'study', id);
  assert.ok(INSTRUMENTS.some(([inst]) => hasLesson(inst, id)), `${id} is on no card`);
}
for (const [inst] of INSTRUMENTS) for (const [id, text, name] of CARDS[inst]) { assert.ok(text); assert.ok(id ? LESSONS[id] : name, inst); }
assert.equal(hasLesson('drums', 'regions'), false); assert.equal(hasLesson('guitar', ''), false);
assert.equal(new Set(PLACES.flatMap(p => p.views)).size, PLACES.flatMap(p => p.views).length);           // a page belongs to one place

// The cards fill their rows: no empty cell for any number of them.
for (let n = 2; n <= 8; n++) { const { cols, wide } = cardGrid(n); assert.equal((n + (wide ? 1 : 0)) % cols, n === 3 ? 1 : 0, `${n} cards`); }

// Drawn: a link for each lesson, a plain card for what is not there.
const classes = new Set(), root = { innerHTML: '', className: '', classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
const learn = new LearnView(root);
for (const [inst] of INSTRUMENTS) {
  learn.render(inst); const links = [...root.innerHTML.matchAll(/href="#learn\/([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(links, CARDS[inst].map(c => c[0]).filter(Boolean)); assert.equal((root.innerHTML.match(/<svg/g) || []).length, CARDS[inst].length);
}
console.log('places ok');
