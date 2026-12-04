// app.js quick save / Compare / Discard / poll / exclusive() against the simulated pedal with injected
// failures (footswitch change, presetStatus timeout, refused restore steps, a recall that throws).
// app.js is loaded for real on a stub DOM (?demo): the tests press its buttons and read its widgets.
// Host evidence only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// ---------- minimal DOM ----------
const any = (() => {
  const f = function () { return any; };
  const p = new Proxy(f, {
    get(_, k) { if (k === Symbol.toPrimitive) return () => ''; if (k === Symbol.iterator) return function* () {}; if (k === 'then') return undefined; if (k === 'length') return 0; return any; },
    set() { return true; }, apply() { return any; }, construct() { return any; },
  });
  return p;
})();
const reg = new Map();
const mk = id => {
  const o = { id, hidden: false, disabled: false, textContent: '', className: '', value: '', dataset: {}, style: any, inert: false, open: false, onclick: null,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, attrs: {},
    setAttribute(k, v) { o.attrs[k] = v; }, removeAttribute(k) { delete o.attrs[k]; }, getAttribute: k => o.attrs[k] ?? null };
  return new Proxy(o, { get: (t, k) => (k in t ? t[k] : any), set: (t, k, v) => (t[k] = v, true) });
};
let confirmAnswer = true;
const byId = id => {
  if (!reg.has(id)) {
    const e = mk(id);
    if (id === 'partial-banner') e.hidden = true;
    if (id === 'confirm') e.close = () => { e.open = false; };
    if (id === 'confirm') e.showModal = () => { e.open = true; queueMicrotask(() => reg.get('confirm-' + (confirmAnswer ? 'ok' : 'cancel')).onclick({ preventDefault() {} })); };
    reg.set(id, e);
  }
  return reg.get(id);
};
const store = new Map();
Object.assign(globalThis, {
  document: { getElementById: byId, createElement: () => mk(''), querySelector: () => any, querySelectorAll: () => [], addEventListener() {}, body: any, documentElement: any, activeElement: null },
  location: { search: '?demo', hash: '' }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, scrollTo() {}, matchMedia: () => any, Option: function () { return any; },
  localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
  fetch: async () => ({ json: async () => JSON.parse(readFileSync(new URL('../../web/effects.json', import.meta.url))) }),
});
Object.assign(globalThis, { HTMLInputElement: function () {}, MutationObserver: class { observe() {} } });
globalThis.Audio = class { pause() {} load() {} play() { return Promise.resolve(); } addEventListener() {} removeAttribute() {} setAttribute() {} };   // Terror: the community player
HTMLInputElement.prototype.setCustomValidity = function () {};
for (const k of ['sessionStorage']) globalThis[k] = globalThis.localStorage;

// ---------- hook the pedal: wrap whatever app.js attaches ----------
const { LiveView } = await import('../../web/live.js?v=1.14.0');
LiveView.prototype.poll = function () {};   // no timer: pollOnce() is driven by hand
let V = null, realAsk = null, fault = null; const sent = [];
const origAttach = LiveView.prototype.attach;
LiveView.prototype.attach = function (ask) {
  V = this; realAsk = ask;
  return origAttach.call(this, async q => {
    sent.push([...q]);
    const f = fault ? await fault(q) : undefined;
    return f !== undefined ? f : ask(q);
  });
};
const raw = q => realAsk(q);
await import('../../web/app.js?v=1.14.0');
setTimeout(() => { console.log('WATCHDOG', sent.length, JSON.stringify(sent.slice(-8)), byId('status').dataset.kind, byId('status-text').textContent); process.exit(2); }, 100000).unref();

// ---------- helpers ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const writes = () => sent.filter(q => q[1] === 0x20 && q.length > 2).length;
const recalls = () => sent.filter(q => q[1] === 0x1d).length;
async function settle() {   // the page is idle (status back to demo) and the pedal has been quiet for a moment
  for (let n = 0, last = -1; n < 800; n++) {
    await sleep(20);
    if (byId('status').dataset.kind === 'demo' && sent.length === last) { await sleep(25); if (sent.length === last) return; }
    last = sent.length;
  }
  throw new Error('page never settled');
}
const chainKey = async () => {
  const c = await raw([0x7e, 0x18]), n = (c.length - 10) / 3, out = [[...c.slice(3, 3 + 2 * n)].join()];
  for (let s = 0; s < n; s++) out.push([...await raw([0x7e, 0x14, s])].join());
  return out.join('|');
};
const dirty = () => byId('edit-state').textContent === 'Unsaved changes';
const comparing = () => byId('compare-banner').hidden === false;
const partial = () => byId('partial-banner').hidden === false;
const saveBlockedWhy = () => /Quick save is off/.test(byId('save-why').textContent);
const status = q => Uint8Array.from([0x7e, 0x1c, 1, q, 255, 0, 0, 0, 100, 1]);
async function edit(s, p, delta) {   // a real website edit: sends the value, marks the page dirty, records history
  const d = await V.live.slot(s), to = d.values[p] + delta;
  await V.act(() => V.live.setParam(s, p, to), 'value');
  V.record({ kind: 'param', s, p, from: d.values[p], to });
}
async function editedChain() {   // several kinds of edit; returns the chain key the pedal then holds
  await edit(2, 0, 7); await edit(0, 0, 3);
  assert.equal(await V.live.setEnabled(1, !(await V.live.slot(1)).enabled), true); V.ui.edited();
  assert.equal(await V.live.setOrder([1, 0, 2, 3, 4, 5, 6, 7, 8]), true);   // the demo pedal has nine slots
  return chainKey();
}
async function reset(i = 0) {   // back to a clean, saved preset i with nothing pending
  fault = null; confirmAnswer = true;
  await raw([0x7e, 0x1d, i]); V.ui.changed?.(); await settle();
  await V.pollOnce(); await settle();
  if (dirty()) { await byId('discard-edits').onclick(); await settle(); }   // leftover edits: Discard
  V.clearHistory();
}
async function dirtyUp() { await reset(); assert.equal(dirty(), false); const key = await editedChain(); assert.equal(dirty(), true); await settle(); return key; }

// ---------- boot ----------
for (let n = 0; n < 200 && !(V && byId('status').dataset.kind === 'demo'); n++) await sleep(25);
assert.ok(V && V.attached, 'demo attached');
await settle();
assert.equal(dirty(), false); assert.equal(byId('save-preset').textContent, 'Save to slot 01');

// positive control: a quick save with the pedal on the right preset writes once and clears dirty
let before = await dirtyUp();
assert.equal(byId('save-preset').disabled, false);
byId('save-preset').onclick(); await settle();
assert.equal(writes(), 1); assert.equal(dirty(), false);

console.log('### 1. quick save aborts when presetStatus disagrees / fails');
for (const [what, reply] of [['another preset', () => status(3)], ['null reply', () => null], ['throws', () => { throw new Error('timeout'); }]]) {
  await dirtyUp(); const w = writes(); fault = q => (q[1] === 0x1c ? reply() : undefined);
  assert.equal(byId('save-preset').disabled, false);
  byId('save-preset').onclick(); await settle(); fault = null;
  assert.equal(writes(), w, `quick save wrote nothing (${what})`);
  if (what === 'another preset') assert.equal(dirty(), false, 'footswitch change: edits no longer shown');
  else { assert.equal(dirty(), true, `still dirty (${what})`); V.ui.changed(); await settle(); }
}
// null / throwing status: Discard refuses too and loads nothing
await dirtyUp(); { const r = recalls(); fault = q => (q[1] === 0x1c ? null : undefined); await byId('discard-edits').onclick(); await settle(); fault = null; assert.equal(recalls(), r); assert.equal(dirty(), true); V.ui.changed(); await settle(); }

console.log('### 2. Compare: refused restore steps');
{   // refused once each: the retry puts the edits back exactly
  const edited = await dirtyUp(), hist = V.hist; assert.ok(hist.undo.length > 0);
  byId('compare-saved').onclick(); await settle();
  assert.equal(comparing(), true); assert.equal(V.locked, true); assert.notEqual(await chainKey(), edited);
  const refused = new Set(); fault = q => { if (q[1] === 0x15 || q[1] === 0x16 || q[1] === 0x1f || q[1] === 0x17) { const k = q.slice(1, 4).join(); if (!refused.has(k)) { refused.add(k); return Uint8Array.from([0x7e, q[1], 0]); } } };
  byId('compare-saved').onclick(); await settle(); fault = null;
  assert.ok(refused.size > 0, 'some steps were refused once');
  assert.equal(await chainKey(), edited, 'edits restored exactly after the retry');
  assert.equal(comparing(), false); assert.equal(V.locked, false); assert.equal(partial(), false); assert.equal(dirty(), true);
  assert.equal(V.hist, hist, 'undo history comes back'); assert.equal(byId('save-preset').disabled, false);
}
async function makePartial() {   // persistent refusal of one parameter
  const edited = await dirtyUp();
  byId('compare-saved').onclick(); await settle(); assert.equal(comparing(), true);
  fault = q => (q[1] === 0x15 && q[2] === 2 ? Uint8Array.from([0x7e, 0x15, 0]) : undefined);
  byId('compare-saved').onclick(); await settle(); fault = null;
  assert.notEqual(await chainKey(), edited, 'the pedal really is not back to the edits');
  assert.equal(partial(), true); assert.equal(comparing(), false); assert.equal(dirty(), true);
  assert.equal(byId('save-preset').disabled, true); assert.equal(saveBlockedWhy(), true);
  const w = writes(); byId('save-preset').onclick(); await settle(); assert.equal(writes(), w, 'quick save blocked while partial');
  const ctrlS = byId('save-preset'); assert.equal(ctrlS.disabled, true);
  return edited;
}
await makePartial();
// cleared by a new edit
await edit(3, 0, 0).catch(() => {}); await V.act(() => V.live.setParam(0, 0, 11), 'value'); await settle();
assert.equal(partial(), false); assert.equal(byId('save-preset').disabled, false); assert.equal(saveBlockedWhy(), false);
// cleared by Discard (reloads the saved preset)
await makePartial(); byId('discard-edits').onclick(); await settle();
assert.equal(partial(), false); assert.equal(dirty(), false); assert.equal(saveBlockedWhy(), false);
assert.equal(await chainKey(), await (async () => { await raw([0x7e, 0x1d, 0]); return chainKey(); })());
// cleared by a successful save (Save as to the same slot, since quick save is blocked)
await makePartial(); byId('save-slot').value = '0'; byId('save-name').value = 'CLEAN SPARKLE';
{ const w = writes(); await byId('save-as-go').onclick(); await settle(); assert.equal(writes(), w + 1); }
assert.equal(partial(), false); assert.equal(dirty(), false);

console.log('### 3. Compare: loadPreset fails after the snapshot');
{   // (a) the recall is refused outright
  const edited = await dirtyUp(), hist = V.hist;
  fault = q => { if (q[1] === 0x1d) throw new Error('usb'); };
  byId('compare-saved').onclick(); await settle(); fault = null;
  assert.equal(await chainKey(), edited); assert.equal(comparing(), false); assert.equal(V.locked, false);
  assert.equal(dirty(), true); assert.equal(partial(), false); assert.equal(V.hist, hist);
}
{   // (b) the recall happened, then the status poll fails: the saved sound is on the pedal, the edits must come back
  const edited = await dirtyUp(), hist = V.hist; let sentLoad = false;
  fault = q => { if (q[1] === 0x1d) sentLoad = true; else if (q[1] === 0x1c && sentLoad) { sentLoad = false; throw new Error('usb'); } };
  byId('compare-saved').onclick(); await settle(); fault = null;
  assert.equal(await chainKey(), edited, 'edits restored after a half-done recall');
  assert.equal(comparing(), false); assert.equal(V.locked, false); assert.equal(dirty(), true); assert.equal(partial(), false); assert.equal(V.hist, hist);
}
{   // (c) the recall fails and so do the restore steps: partial warning, quick save blocked
  await dirtyUp(); let sentLoad = false;
  fault = q => { if (q[1] === 0x1d) { sentLoad = true; return undefined; } if (q[1] === 0x1c && sentLoad) throw new Error('usb'); if (sentLoad && q[1] === 0x15 && q[2] === 2) return Uint8Array.from([0x7e, 0x15, 0]); };
  byId('compare-saved').onclick(); await settle(); fault = null;
  assert.equal(comparing(), false); assert.equal(partial(), true); assert.equal(byId('save-preset').disabled, true); assert.equal(dirty(), true);
}

console.log('### 4. footswitch change seen by the poll');
{   // while dirty
  await dirtyUp(); assert.equal(V.canUndo, true);
  await raw([0x7e, 0x1d, 3]);   // the player steps on the footswitch
  await V.pollOnce(); await settle();
  assert.equal(dirty(), false); assert.equal(V.canUndo, false); assert.equal(V.canRedo, false); assert.equal(partial(), false);
}
{   // while comparing
  await dirtyUp(); byId('compare-saved').onclick(); await settle(); assert.equal(comparing(), true); assert.equal(V.locked, true);
  await raw([0x7e, 0x1d, 3]);
  await V.pollOnce(); await settle();
  assert.equal(comparing(), false); assert.equal(V.locked, false); assert.equal(byId('chain-strip').inert, false);
  assert.equal(dirty(), false); assert.equal(V.canUndo, false);
}
{   // while partial
  await makePartial(); await raw([0x7e, 0x1d, 3]); await V.pollOnce(); await settle();
  assert.equal(partial(), false); assert.equal(dirty(), false);
}

console.log('### 5. a rejected in-flight poll must not wedge exclusive()');
{
  await dirtyUp(); const w = writes();
  const p = Promise.reject(new Error('poll died')); p.catch(() => {}); V.inflight = p;
  byId('save-preset').onclick(); await settle(); V.inflight = null;
  assert.equal(writes(), w + 1, 'the save ran despite the dead poll'); assert.equal(V.paused, false); assert.equal(dirty(), false);
  await dirtyUp(); const w2 = writes(); byId('save-preset').onclick(); await settle();
  assert.equal(writes(), w2 + 1, 'state.op was released: a second operation runs');
}
console.log('app pedal fault checks passed');
process.exit(0);
