// The neck and the keyboard drawn to fill their box. A drawing with a fixed shape shrinks whole when the box is short:
// on a tablet the neck became a stamp in the middle of an empty strip. Here the neck gets wider frets in a short box and
// narrower ones in a tall box, so it always takes the whole width and its dots the whole height.
// Only boxes whose size comes from the page's layout say so, with --fit: 1 in the CSS (a phone's neck gives its own
// height to its box, and fitting it to that would go round in circles).

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** The room inside a fitted box, [width, height] in px, or null (not fitted, not on screen, no browser). */
export function room(box) {
  if (!box?.clientWidth || typeof getComputedStyle !== 'function') return null;
  const s = getComputedStyle(box); if (s.getPropertyValue('--fit').trim() !== '1') return null;
  const px = k => parseFloat(s[k]) || 0, w = box.clientWidth - px('paddingLeft') - px('paddingRight'), h = box.clientHeight - px('paddingTop') - px('paddingBottom');
  return w > 60 && h > 30 ? [w, h] : null;
}
// The size each box had when its drawing was made: the lines around it can still change afterwards in the same drawing
// (the text under the neck, the Portuguese words, which wrap elsewhere), so the drawing is checked once they settle.
const drawn = new WeakMap();
export const mark = box => { drawn.set(box, [box.clientWidth, box.clientHeight]); };
/** Is the drawing made for another size than the box has now? (never for a box that is not fitted, or not on screen) */
export const stale = box => { const was = drawn.get(box); return !!was && !!box.clientWidth && (Math.abs(box.clientWidth - was[0]) > 2 || Math.abs(box.clientHeight - was[1]) > 2); };
const measured = box => { const r = room(box); if (r) mark(box); else if (box) drawn.delete(box); return r; };
/** How wide to draw a neck H tall. Never drawn smaller than the fixed 1000 was; past 1.5 times it stops growing. */
export function neckWidth(box, H) {
  const r = measured(box); if (!r) return 1000;
  return Math.round(clamp(H * r[0] / r[1], clamp(r[0] / 1.5, 660, 1000), 1700));
}
/** How tall to draw a keyboard 1000 wide. */
export function keysHeight(box, H = 190) {
  const r = measured(box); return r ? Math.round(clamp(1000 * r[1] / r[0], 130, 280)) : H;
}
/** Draw again, on the next frame, if the box ended with another size. draw() must change nothing but the box. */
export function settle(box, draw) {
  globalThis.requestAnimationFrame?.(() => { if (box.isConnected && stale(box)) draw(); });
}
/** Draw again when the box changes size (the tablet turned, the window resized). */
export function onResize(box, draw) {
  if (globalThis.ResizeObserver && box) new ResizeObserver(() => { if (stale(box)) draw(); }).observe(box);
}
