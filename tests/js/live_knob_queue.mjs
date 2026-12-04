// Host regressions for continuous knob edits, transient controller backpressure and polling races.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LiveView, loadCatalog } from '../../web/live.js';
const catalog = JSON.parse(readFileSync(new URL('../../web/effects.json', import.meta.url)));
globalThis.fetch = async () => ({ json: async () => catalog });
await loadCatalog();
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const chain = (revision = 1, editable = true) => ({ ready: true, editable, revision, types: [0], order: [0], enabled: [1], refusals: 0 });
function view() {
  const v = Object.create(LiveView.prototype), errors = [], renders = [], refreshed = [], writes = [];
  Object.assign(v, {
    paused: false, busy: false, edits: 0, misses: 0, pending: new Map(), vals: { 0: { type: 0, enabled: true, values: [10, 10] } },
    hist: { undo: [], redo: [] }, chainState: chain(), selected: 0,
    ui: { edited() {}, refused: t => errors.push(t), changed() {} },
    emitHistory() {}, mirror() {},
    strip: { children: [], textContent: '' }, inspector: { textContent: '' },
    render: async c => { renders.push(c); v.chainState = c; },
    refresh: async c => { refreshed.push(c); v.chainState = c; },
    live: {
      chain: async () => chain(2), slot: async () => ({ type: 0, enabled: true, values: [10] }),
      setParam: async (...a) => { writes.push(a); return true; },
    },
  });
  return { v, errors, renders, refreshed, writes };
}

// Parameter revisions update existing controls; real busy states still disable editing.
{
  const { v, renders, refreshed } = view();
  await v.pollOnce(); assert.equal(renders.length, 0); assert.equal(refreshed.length, 1);
  v.live.chain = async () => chain(3, false);
  v.lastParamAt = Date.now(); await v.pollOnce(); assert.equal(renders.length, 0);
  v.lastParamAt = Date.now() - 1000; await v.pollOnce(); assert.equal(renders.length, 1);
}
// A poll that started before a drag cannot remove/disable the control when its reply arrives.
{
  const { v, renders, refreshed } = view(), reply = deferred();
  v.live.chain = () => reply.promise;
  const poll = v.pollOnce(); v.queue(0, 0, 60);
  reply.resolve(chain(2, false)); await poll; await v.paramWork;
  assert.equal(renders.length, 0); assert.equal(refreshed.length, 0);
  v.controlDrag = {}; await v.pollOnce(); assert.equal(renders.length, 0);
}
// Coalesce pending turns and serialize different controls, including updates during a slow acknowledgement.
{
  const { v, writes, errors, renders } = view(), first = deferred(), started = deferred();
  let active = 0, peak = 0;
  v.live.setParam = async (...a) => {
    peak = Math.max(peak, ++active); writes.push(a);
    if (writes.length === 1) { started.resolve(); await first.promise; }
    active--; return true;
  };
  v.queue(0, 0, 20); v.queue(0, 0, 30);
  await started.promise;
  v.queue(0, 0, 90); v.queue(0, 1, 50); first.resolve(); await v.paramWork;
  assert.deepEqual(writes, [[0, 0, 30], [0, 0, 90], [0, 1, 50]]);
  assert.equal(peak, 1); assert.equal(v.pending.size, 0); assert.equal(errors.length, 0); assert.equal(renders.length, 0);
}
// A gesture begun during the poll's slot reads also cancels the eventual DOM replacement.
{
  const { v } = view(), read = deferred();
  v.strip.textContent = 'original controls'; v.loadValues = () => read.promise;
  v.ui.state = () => assert.fail('stale busy state reached the UI');
  const render = LiveView.prototype.render.call(v, chain(2, false), true);
  v.controlDrag = {}; read.resolve(); await render;
  assert.equal(v.strip.textContent, 'original controls'); assert.equal(v.chainState.editable, true);
}
// A temporary refusal retries the newest value without a busy popup or DOM rebuild.
{
  const { v, writes, errors, renders } = view();
  v.live.setParam = async (...a) => { writes.push(a); if (writes.length === 1) { v.queue(0, 0, 80); return false; } return true; };
  v.queue(0, 0, 20); await v.paramWork;
  assert.deepEqual(writes, [[0, 0, 20], [0, 0, 80]]); assert.equal(errors.length, 0); assert.equal(renders.length, 0);
}
// Persistent refusal stays bounded and visible, and an external effect replacement cancels the retry.
for (const replaced of [false, true]) {
  const { v, writes, errors, renders } = view();
  v.live.setParam = async (...a) => { writes.push(a); return false; };
  if (replaced) v.live.slot = async () => ({ type: 5 });
  v.queue(0, 0, 20); await v.paramWork;
  assert.equal(writes.length, replaced ? 1 : 4); assert.equal(errors.length, 1);
  assert.equal(v.pending.size, 0); assert.equal(renders.length, 0);
}
// Save/recall waits for the last queued value; a dead poll cannot prevent the drain.
{
  const { v, writes } = view();
  v.inflight = Promise.reject(new Error('poll failed')); v.inflight.catch(() => {});
  v.queue(0, 0, 70); await v.pause(true);
  assert.deepEqual(writes, [[0, 0, 70]]); assert.equal(v.pending.size, 0);
}
{
  const { v, writes } = view(); v.queue(0, 0, 75);
  await v.pause(true); assert.deepEqual(writes, [[0, 0, 75]]); assert.equal(v.pending.size, 0);
}
// Unplugging cancels a delayed knob send and cannot leak it into a new connection.
{
  const { v, writes } = view(); v.queue(0, 0, 90); const oldWork = v.paramWork;
  v.detach(); v.live = { setParam: async () => assert.fail('old edit leaked to new connection') };
  await oldWork; assert.equal(writes.length, 0); assert.equal(v.pending.size, 0);
}
// A slow readback begun before the gesture must not overwrite its optimistic value/history.
{
  const { v } = view(), reply = deferred(); v.live.slot = () => reply.promise;
  const read = v.loadValues(chain(), true); v.queue(0, 0, 95);
  reply.resolve({ type: 0, values: [10] }); await read;
  assert.equal(v.vals[0].values[0], 95); assert.equal(v.hist.undo.length, 1);
  await v.paramWork;
}
console.log('Continuous knob queue and polling checks passed (host only).');
