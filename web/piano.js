// A piano keyboard drawn as SVG markup (a string), for the Harmony page (the chord as a pianist plays it, or its
// scale) and the ear training of the Study page (the notes just heard). Each key carries data-midi, so a click can play
// it. Marks reuse the neck's dots (.hmdot root / chord / tension / scale) and the colour in --c.
// Plain functions, no DOM: tests/js/study.mjs checks them.

const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
const mod = (n, m) => ((n % m) + m) % m;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const isWhite = m => WHITE.has(mod(m, 12));

/**
 * The keys from `from` to `to` (MIDI; whole octaves read best: C to B), W wide and H tall, with marks: a Map of MIDI
 * note -> { role: 'root' | 'chord' | 'tension' | 'scale' | 'hit' | 'miss', label }. Returns { svg (inner markup), W, H }.
 */
export function pianoSvg({ from = 36, to = 83, marks = new Map(), W = 1000, H = 170, names = true } = {}) {
  const whites = []; for (let m = from; m <= to; m++) if (isWhite(m)) whites.push(m);
  const ww = W / whites.length, bw = ww * 0.6, bh = H * 0.6, at = new Map(whites.map((m, i) => [m, i * ww]));
  const parts = [], dots = [];
  const r = Math.min(ww * 0.4, 17);
  for (const m of whites) {
    const x = at.get(m), mk = marks.get(m);
    parts.push(`<rect class="pkw${mk ? ` on ${mk.role}` : ''}" data-midi="${m}" x="${x.toFixed(1)}" y="0" width="${ww.toFixed(1)}" height="${H}" rx="4"/>`);
    if (names && mod(m, 12) === 0) parts.push(`<text class="pkname" x="${(x + ww / 2).toFixed(1)}" y="${H - 7}">C${Math.floor(m / 12) - 1}</text>`);
    if (mk) dots.push(dot(x + ww / 2, H - (names ? 22 : 8) - r, r, mk));
  }
  for (let m = from; m <= to; m++) {
    if (isWhite(m) || !at.has(m - 1)) continue;
    const x = at.get(m - 1) + ww - bw / 2, mk = marks.get(m);
    parts.push(`<rect class="pkb${mk ? ` on ${mk.role}` : ''}" data-midi="${m}" x="${x.toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="3"/>`);
    if (mk) dots.push(dot(x + bw / 2, bh - Math.min(bw * 0.5, r) - 6, Math.min(bw * 0.46, r), mk));
  }
  return { svg: parts.join('') + dots.join(''), W, H };
}
function dot(x, y, r, mk) {
  return `<g class="hmdot ${mk.role}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>${mk.label ? `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${esc(mk.label)}</text>` : ''}</g>`;
}
