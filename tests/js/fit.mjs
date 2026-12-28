// The neck and the keyboard drawn for their box (web/fit.js), and the menu's button on tablets (web/menu.js).
import assert from 'node:assert/strict';

let fit = '1'; const frames = [];
globalThis.getComputedStyle = () => ({ getPropertyValue: k => (k === '--fit' ? ` ${fit}` : ''), paddingLeft: '10px', paddingRight: '10px', paddingTop: '8px', paddingBottom: '8px' });
globalThis.requestAnimationFrame = f => { frames.push(f); };
let observed = null; globalThis.ResizeObserver = class { constructor(f) { observed = f; } observe() { } };
const { room, neckWidth, keysHeight, stale, settle, onResize } = await import('../../web/fit.js');
const box = (w, h) => ({ clientWidth: w, clientHeight: h, isConnected: true });
const seen = (b, H) => { const W = neckWidth(b, H), [w, h] = room(b), k = Math.min(w / W, h / H); return { W, wide: W * k / w, tall: H * k / h, k }; };

assert.deepEqual(room(box(1020, 216)), [1000, 200]);
// A tablet's low box: the neck takes the whole width and the whole height, where the fixed 1000 took 66% of the width.
{ const s = seen(box(1258, 218), 244); assert.ok(s.wide > .99 && s.tall > .99, JSON.stringify(s)); }
// In no box is anything drawn smaller than with the fixed 1000.
for (let w = 300; w <= 2400; w += 70) for (let h = 60; h <= 900; h += 35) { const s = seen(box(w, h), 244), [rw, rh] = room(box(w, h)); assert.ok(s.k >= Math.min(rw / 1000, rh / 244) * .999 || s.W === 1700, `${w}x${h}`); assert.ok(s.W >= 660 && s.W <= 1700); }
// A tall box stops at one and a half times.
assert.ok(seen(box(1258, 700), 244).k <= 1.51);
assert.equal(keysHeight(box(1020, 216)), 200); assert.equal(keysHeight(box(1020, 900)), 280);
// Hidden, on a phone (no --fit) or without a browser: the fixed drawing.
assert.equal(neckWidth(box(0, 0), 244), 1000); assert.equal(neckWidth(null, 244), 1000); fit = ''; assert.equal(neckWidth(box(400, 200), 244), 1000); assert.equal(keysHeight(box(400, 200)), 190); fit = '1';

// The box changed after the drawing (the line under it wrapped): drawn again once, and not again when it holds.
{ const b = box(768, 80); let n = 0; const draw = () => { n++; neckWidth(b, 244); }; draw(); settle(b, draw); b.clientHeight = 153; frames.shift()(); assert.equal(n, 2); assert.equal(stale(b), false); settle(b, draw); frames.shift()(); assert.equal(n, 2);
  onResize(b, draw); observed(); assert.equal(n, 2); b.clientWidth = 1240; observed(); assert.equal(n, 3); b.clientWidth = 0; observed(); assert.equal(n, 3); }

// The menu: the button opens it, a page, the space beside it and Esc close it, and the button says the page.
{ const el = (o = {}) => ({ handlers: {}, addEventListener(t, f) { this.handlers[t] = f; }, setAttribute(k, v) { this[k] = v; }, focus() { this.focused = true; }, ...o });
  const classes = new Set(), link = el(), els = { menu: el(), 'menu-back': el(), 'menu-name': el() }, side = el({ querySelector: () => link });
  const doc = el({ getElementById: id => els[id] || null, querySelector: () => side, body: { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) } } });
  const { menuDrawer } = await import('../../web/menu.js'), m = menuDrawer(doc), open = () => classes.has('menuopen');
  m.page('harmony'); assert.equal(els['menu-name'].textContent, 'Harmony'); assert.equal(open(), false);
  els.menu.onclick(); assert.ok(open()); assert.equal(els.menu['aria-expanded'], 'true'); assert.ok(link.focused);
  side.handlers.click({ target: { closest: () => link } }); assert.equal(open(), false);
  els.menu.onclick(); els['menu-back'].onclick(); assert.equal(open(), false); assert.equal(els.menu['aria-expanded'], 'false');
  els.menu.onclick(); doc.handlers.keydown({ key: 'Escape' }); assert.equal(open(), false); assert.ok(els.menu.focused);
  els.menu.onclick(); m.page('looper'); assert.equal(open(), false);
  menuDrawer(el({ getElementById: () => null, querySelector: () => null })).page('live'); }
console.log('fit and menu ok');
