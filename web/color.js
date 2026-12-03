// "Skin · Color" and "Skin · Color Dark" (<html data-skin="color" data-gear="color">, data-palette="dark" for the dark
// one): painted pedals made from the user's renders (web/gear/color, made by the kit's tools/make_color_pedals.py): the
// enclosure in the category's colour, always the same knob, white labels, a small LED, a pictogram in the middle
// (color_icons.js) and the name at the bottom left. live.js lays the working controls over them (colorKit, cabKit).
// Units are millimetres: an enclosure is 48, 66 or 99 mm wide and 117.5 mm tall.
import { ICONS } from './color_icons.js?v=1.14.0';

const V = '1.14.0', dark = () => typeof document !== 'undefined' && document.documentElement?.dataset?.palette === 'dark';   // Skin · Color Dark
const pic = n => `gear/color/${n}.webp?v=${V}`, boxPic = n => `gear/color/${dark() ? 'dark/' : ''}${n}.webp?v=${V}`;
/** The pedals of the Color skins (data-gear="color"). */
export const isColor = () => typeof document !== 'undefined' && document.documentElement?.dataset?.gear === 'color';
// widths: S one knob, N most effects, W many controls, XS a free place
export const CSIZES = { S: 48, N: 66, W: 99, XS: 34 }, CTOP = 0.6, CBODY = 117.5, CTALL = CTOP + CBODY + 1.2;
export const colorShape = size => [(CSIZES[size] || CSIZES.N) / CTALL, 1];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const img = (src, x, y, w, h, more = '') => `<image href="${src}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}"${more}/>`;
const KEEP = new Set(['BBD', 'NAM', 'IR', 'EQ', 'OD', 'US', 'FCM', 'DB', 'MS', 'HZ']);
/** A knob's name as printed: "E.Level", "Low Cut", "Treble". */
export const knobLabel = p => String(p.name).toLowerCase().replace(/(^|[\s.-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(\w+)\b/g, w => (KEEP.has(w.toUpperCase()) ? w.toUpperCase() : w)).slice(0, 10);

// ---- what goes where ----------------------------------------------------------------------------------------------
const displayParam = eff => (eff?.category === 2 ? (eff.params || []).findIndex(p => p.name === 'TIME' && /MS/i.test(p.unit || '')) : -1);
export function colorLayout(eff, graphicEq) {
  const params = eff?.params || [];
  if (graphicEq) return { knobs: [], toggles: [], rest: [], sliders: params.map((p, i) => i), size: 'W', display: -1 };
  if (eff?.short === 'IR') return { knobs: [0, 1, 2], toggles: [], rest: [], sliders: [], size: 'N', display: -1 };
  const knobs = [], toggles = [], rest = [], display = displayParam(eff);
  params.forEach((p, i) => {
    if (eff.short === 'NAM' && i === 0) return;   // the model: live.js modelField, in the "more" popover
    (!p.labels ? (knobs.length < 8 ? knobs : rest) : p.labels.length === 2 && toggles.length < 2 ? toggles : rest).push(i);
  });
  return { knobs, toggles, rest, sliders: [], size: display >= 0 ? 'N' : knobs.length > 4 ? 'W' : knobs.length === 1 && toggles.length <= 1 ? 'S' : 'N', display };
}
/** Knob boxes are 1.044 times the skirt (the picture's margin). `up`: the label above the knob, else below it. */
const KB = 1.044, RING = 0.72;
/** The wide pedals (99 mm) have no LED between the rows: two rows of knobs over the whole upper area (names 5.5 to 55.5 mm), as big
 * as the width of the row and the height allow (the ring of dots, radius 0.72 of the skirt, of one knob never reaches the next). */
export function wideKnobs(n, W) {
  // the rows are a whole ring of dots plus `vgap` apart, so the dots of one row never touch the other's
  const per = Math.ceil(n / 2), top = 5.5, area = 52.5, name = 3.9, gap = 1.8, vgap = 3.5;
  const R = Math.min((area - vgap - 2 * name) / 4, (W - 9 - 1.8 * (per - 1)) / (1.976 * (per - 1) + 2));   // the ring's radius
  const pr = (W - 9 - 2 * R) / (per - 1), p = Math.min(pr, 36), dy = 2 * R + vgap;
  const y1 = top + (area - (dy + 2 * R + 2 * name)) / 2 + name + R, d = R / RING;
  return Array.from({ length: n }, (_, i) => {
    const r = i < per ? 0 : 1, c = r ? i - per : i, m = r ? n - per : per;
    return { x: W / 2 + (c - (m - 1) / 2) * p, y: y1 + r * dy, k: d * KB, up: !r };
  });
}
export function colorFace(lay) {
  // the controls start 4 mm lower than the edge allows, so the names above the top knobs keep a margin
  const W = CSIZES[lay.size], n = lay.knobs.length, d = lay.display >= 0, T = CTOP + 4, at = (x, y, k, up) => ({ x, y: T + y, k: k * KB, up });
  let knobs;
  const xs = m => (m === 1 ? [.5] : m === 2 ? [.3, .7] : m === 3 ? [.2, .5, .8] : [.14, .38, .62, .86]).map(f => f * W);
  const low = d && n > 3;   // a display and two rows of knobs: the LED and the switches go lower
  if (d && n <= 3) knobs = xs(n).map(x => at(x, 31, 13, true));
  else if (d) { const a = Math.ceil(n / 2); knobs = [...xs(a).map(x => at(x, 26.5, 12, true)), ...xs(n - a).map(x => at(x, 43.5, 12, false))]; }
  else if (n === 1) knobs = [at(W / 2, 22, 18, true)];
  else if (n === 2) knobs = [at(W * .28, 22, 16, true), at(W * .72, 22, 16, true)];
  else if (n === 3) knobs = [at(W * .25, 35, 15, false), at(W / 2, 16, 15, true), at(W * .75, 35, 15, false)];
  else if (n === 4) knobs = [at(W * .28, 15, 14, true), at(W * .72, 15, 14, true), at(W * .28, 37.5, 14, false), at(W * .72, 37.5, 14, false)];
  else if (lay.size === 'W') knobs = wideKnobs(n, W);
  else { const per = Math.ceil(n / 2), k = per > 3 ? 12.5 : 14; knobs = Array.from({ length: n }, (_, i) => { const r = i < per ? 0 : 1, c = r ? i - per : i, m = r ? n - per : per; return at(W * (r ? .14 + .72 * (c + .5) / m : .14 + .72 * (c + .5) / m), r ? 37.5 : 15, k, !r); }); }
  // switches: between the lower knobs (three knobs, one switch), under the left knob (four knobs, one switch: the Blend
  // Comp's pickup selector belongs with Blend), else beside the LED or under it, clear of the knob names
  const t = lay.toggles.length, row = (xs, y) => xs.slice(0, t).map(x => ({ x, y: T + y }));
  const sw = d ? row([W * .2, W * .8], low ? 67 : 51.5) : n === 3 && t === 1 ? row([W / 2], 36) : n === 4 && t === 1 ? row([W * .28], 62) : n >= 3 ? row(t === 1 ? [W * .8] : [W * .2, W * .8], lay.size === 'W' ? 64 : 62) : row(t === 1 ? [lay.size === 'S' ? W * .25 : W * .8] : [W * .2, W * .8], 51.5);
  // a knob in the middle of the lower row takes the LED's place: the LED goes lower; every pictogram sits on one line (71 mm), over the footswitch
  const wideOn = lay.size === 'W' && !d, mid = !wideOn && !low && knobs.some(k => Math.abs(k.x - W / 2) < 8 && !k.up);
  return { W, swH: 10, knobs, switches: sw, slider: lay.sliders.length ? (wideOn ? { top: 9, h: 42, w: 8 } : { top: T + 9, h: 34, w: 6.4 }) : null, display: d ? { x: W / 2 - 13, y: T + (low ? 3.4 : 5), w: 26, h: 9.4 } : null,
    // the LED: between the knobs when there is room, else beside the footswitch (wide pedals, and pedals full of knobs)
    led: wideOn || low || mid ? { x: W / 2 + 14, y: CTOP + 90.6 } : { x: W / 2 + 0.2, y: T + 51.5 }, icon: { x: W / 2, y: CTOP + 71, k: 15 }, feet: [{ x: wideOn ? W / 2 : W / 2 + 0.2, y: CTOP + 90.6, k: 17 }], title: { x: 4.6, y: CTOP + 109.2, w: lay.size === 'S' ? W - 12 : W / 2 - 13, full: W - 12 } };
}
/** The cabinet's controls (live.js cabKit), in 1/100 of its width: three knobs and the IR selector. */
export const COLOR_CAB = [{ x: 20, y: 24, k: 14 * KB / 66 * 100 }, { x: 50, y: 24, k: 14 * KB / 66 * 100 }, { x: 80, y: 24, k: 14 * KB / 66 * 100 }], COLOR_PICK = { x: 50, y: 58 };
// The light of the cap: it turns about the middle of its round part, which sits above the knob's centre (the picture's
// perspective): in the knob box at (48.65 %, 33.65 %), and its picture is a knob box centred there.
const CAP = { x: .4865, y: .3365 };
/** The working knob: its shadow, the still skirt and the turning cap (.knob-sprite, turned by css). */
export const colorKnobHtml = () => `<img class="knob-cast" src="${pic('knob-shadow')}" alt="" draggable="false"><img class="knob-still" src="${pic('knob-base')}" alt="" draggable="false"><img class="knob-sprite" src="${pic('knob-turn')}" alt="" draggable="false">`;

// ---- the pedal ----------------------------------------------------------------------------------------------------
// The paint of each category ("Nordic Studio": OVERDRIVE ochre, DISTORTION oxide, DELAY eucalyptus, REVERB slate violet,
// MODULATION terracotta, DYNAMICS steel blue, UTILITY titanium, AMP obsidian, PITCH moss; tools/make_color_pedals.py PAINT)
// and the ink printed on it: dark charcoal on the light ochre, white on the others.
export const PAINT_LIGHT = ['#D9A74A', '#9C4F4A', '#4E8076', '#6B6E9C', '#D47A6A', '#4A6B82', '#8C969E', '#2C3034', '#8A9A5B'];
// "Dark Mode Pedalboard" (Skin · Color Dark, tools/make_color_pedals.py PAINT_DARK): OVERDRIVE amber gold, DISTORTION burnt orange-red,
// DELAY deep seafoam, REVERB deep violet, MODULATION orchid, DYNAMICS cobalt, UTILITY gunmetal slate, AMP deep oxblood, PITCH olive; white ink on all.
export const PAINT_DARK = ['#C88A2E', '#B8512A', '#2A7B76', '#5B4A9A', '#8E4472', '#3B6998', '#464C59', '#9E3333', '#7E8C2F'];
export const paint = () => (dark() ? PAINT_DARK : PAINT_LIGHT);
export const PAINT = PAINT_LIGHT;
export const inkOf = cat => (cat === 0 && !dark() ? '#1E2224' : '#fff');
let INK = '#fff';   // the ink of the pedal being drawn (colorPedal sets it)
const text = (x, y, size, s, anchor = 'middle', weight = 700) => `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="${anchor}" class="gear-font" font-size="${size}" font-weight="${weight}" fill="${INK}">${esc(s)}</text>`;
function title(name, T) {
  const words = String(name).toLowerCase().split(/\s+/), lines = []; let line = '';
  for (const w of words) { if (line && (line + ' ' + w).length > 10) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w; }
  if (line) lines.push(line);
  // one size for every pedal: the last two lines sit under the footswitch and may use the whole width (T.full), a line
  // above them sits beside the footswitch (T.w); the size only shrinks for a word that does not fit
  let L = lines.slice(-3);
  const size = ls => Math.min(5.2, ...ls.map((l, i) => (i < ls.length - 2 ? T.w : T.full) / (l.length * 0.58)));
  if (size(L) < 5.2) {   // a top line too long to sit beside the footswitch: two longer lines under it instead
    const two = []; let cur = '';
    for (const w of words) { if (cur && (cur + ' ' + w).length * 0.58 * 5.2 > T.full) { two.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
    if (cur) two.push(cur);
    if (two.length <= 2 && size(two) >= size(L)) L = two;
  }
  const fs = size(L);
  const lh = fs * 1.02;
  return L.map((l, i, a) => text(T.x, T.y - (a.length - 1 - i) * lh, fs.toFixed(2), l, 'start', 800)).join('');
}
/** The ring of 11 dots around a knob: [x, y] points. */
export const ringDots = c => Array.from({ length: 11 }, (_, i) => { const a = (-135 + 27 * i) * Math.PI / 180, r = c.k / KB * RING; return [c.x + r * Math.sin(a), c.y - r * Math.cos(a)]; });
const dots = c => ringDots(c).map(([x, y]) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r=".36" fill="${INK}" fill-opacity=".92"/>`).join('');
/** The cabinet's screen: black glass in a dark bezel; the IR selector of live.js cabKit (white letters) sits on its
 *  middle line, centred at `cy`. */
let lcdId = 0;   // each screen's gradients get their own ids: two cabinets on one page must not share them
function lcd(W, cy) {
  const x = 6, w = W - 12, h = 13.6, y = cy - h / 2, g = 1.3, u = ++lcdId;
  return `<defs><linearGradient id="lcdb${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2e31"/><stop offset="1" stop-color="#0e1011"/></linearGradient>
      <linearGradient id="lcdg${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16191b"/><stop offset="1" stop-color="#050607"/></linearGradient>
      <linearGradient id="lcds${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".09"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <rect x="${x}" y="${y + .5}" width="${w}" height="${h}" rx="2" fill="#000" opacity=".35"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="url(#lcdb${u})" stroke="#000" stroke-opacity=".6" stroke-width=".3"/>
    <rect x="${x + g}" y="${y + g}" width="${w - 2 * g}" height="${h - 2 * g}" rx="1.1" fill="url(#lcdg${u})"/>
    <rect x="${x + g}" y="${y + g}" width="${w - 2 * g}" height="${(h - 2 * g) / 2}" rx="1.1" fill="url(#lcds${u})"/>
    <rect x="${x + g}" y="${y + g}" width="${w - 2 * g}" height="${h - 2 * g}" rx="1.1" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width=".3"/>`;
}
export function colorPedal(eff, color, on, bare, lay) {
  const F = colorFace(lay), W = F.W, cat = Math.max(0, Math.min(8, eff.category | 0)); INK = inkOf(cat); const wide = lay.size === 'W', T = CTOP;
  const S = lay.size === 'S', box = wide ? ['boxw', 115.22] : S ? ['boxs', 64.22] : ['box', 82.27];   // the pictures: 9.53 px per mm, the body 8.08 mm in
  let art = img(boxPic(`${box[0]}-${cat}`), -8.08, T - 0.94, box[1], 119.2);
  const K = eff.short === 'IR' ? COLOR_CAB.map(c => ({ x: c.x * W / 100, y: c.y * W / 100 + c.k * W / 200, k: c.k * W / 100, up: true })) : F.knobs;
  art += K.map(c => dots(c)).join('');
  // the cabinet: its IR selector (live.js cabKit, COLOR_PICK: the top at 52 % of the width, 13 % tall) sits on the black screen
  if (eff.short === 'IR') art += lcd(W, COLOR_PICK.y * W / 100 + 0.065 * W);
  if (F.display) art += img(pic('display'), F.display.x, F.display.y, F.display.w, F.display.h);
  if (!bare) {
    art += K.map((c, j) => {
      const p = eff.params[lay.knobs[j]], a = -135 + 270 * ((p.initial - p.min) / ((p.max - p.min) || 1)), x = c.x - c.k / 2, y = c.y - c.k / 2, px = x + CAP.x * c.k, py = y + CAP.y * c.k;
      return img(pic('knob-shadow'), c.x - c.k, c.y - c.k, 2 * c.k, 2 * c.k) + img(pic('knob-base'), x, y, c.k, c.k) + img(pic('knob-turn'), px - c.k / 2, py - c.k / 2, c.k, c.k, ` transform="rotate(${a.toFixed(1)} ${px.toFixed(2)} ${py.toFixed(2)})"`) +
        text(c.x, c.up ? c.y - c.k / KB * RING - 1.5 : c.y + c.k / KB * RING + 3.9, 3.3, knobLabel(p));
    }).join('');
    art += F.switches.map((c, j) => { const [a, b] = switchText(eff.params[lay.toggles[j]]); return img(pic('toggle'), c.x - 4.5, c.y - 5, 9, 10) + text(c.x, c.y - 6.2, 2.9, a) + text(c.x, c.y + 8.8, 2.9, b); }).join('');
    if (F.slider) art += lay.sliders.map((pi, j) => {
      const p = eff.params[pi], x = 6 + (W - 12) * (j + .5) / lay.sliders.length, y = F.slider.top + F.slider.h * (1 - (p.initial - p.min) / ((p.max - p.min) || 1));
      return `<rect x="${x - .8}" y="${F.slider.top}" width="1.6" height="${F.slider.h}" rx=".8" fill="#0007"/><rect x="${x - F.slider.w / 2}" y="${y - 2.2}" width="${F.slider.w}" height="4.4" rx=".8" fill="#e9eaec"/>` + text(x, F.slider.top + F.slider.h + 5, 2.9, knobLabel(p));
    }).join('');
    if (F.display) art += `<svg x="${F.display.x}" y="${F.display.y}" width="${F.display.w}" height="${F.display.h}" viewBox="0 0 44 15.8">${displaySvg(eff.params[lay.display].initial)}</svg>`;
  }
  const ic = ICONS[eff.short], I = F.icon;
  if (ic) art += `<svg x="${(I.x - I.k / 2).toFixed(2)}" y="${(I.y - I.k / 2).toFixed(2)}" width="${I.k}" height="${I.k}" viewBox="0 0 48 48" fill="none" stroke="${INK}" color="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ic}</svg>`;
  const L = F.led, led = lit => `<g class="led-${lit ? 'lit' : 'dark'}">${lit ? `<circle cx="${L.x}" cy="${L.y}" r="3.4" fill="#fff" opacity=".18"/><circle cx="${L.x}" cy="${L.y}" r="1.9" fill="#fff" opacity=".45"/><circle cx="${L.x}" cy="${L.y}" r="1.05" fill="#fff"/>` : `<circle cx="${L.x}" cy="${L.y}" r="1.1" fill="#0b0b0d"/><circle cx="${L.x}" cy="${L.y + .25}" r="1.1" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width=".25"/>`}</g>`;
  art += bare ? led(true) + led(false) : led(on);
  return `<svg viewBox="0 0 ${W} ${CTALL.toFixed(2)}" class="colorpedal" aria-hidden="true" focusable="false">${art}${title(eff.name, F.title)}</svg>`;
}
export const colorEmpty = () => `<svg viewBox="0 0 ${CSIZES.XS} ${CTALL}" aria-hidden="true" focusable="false"><rect x="1.5" y="${CTOP + 1}" width="${CSIZES.XS - 3}" height="${CBODY - 2}" rx="5" fill="${dark() ? '#22252C' : '#DCE0DE'}" stroke="${dark() ? '#3E4452' : '#9EA6A2'}" stroke-width=".7" stroke-dasharray="3 2.4"/><text x="${CSIZES.XS / 2}" y="${CTOP + 64}" text-anchor="middle" class="gear-font" font-size="15" fill="${dark() ? '#3E4452' : '#9EA6A2'}">+</text></svg>`;

// ---- what the board (live.js) uses besides the drawings ---------------------------------------------------------------
/** The working toggle switch (css turns it over for "down"). */
export const toggleHtml = () => `<img class="bat" src="${pic('toggle')}" alt="" draggable="false">`;
/** What is written beside a switch: its two positions, or only its name for OFF / ON. */
export const switchText = p => (/^off$/i.test(p.labels[0]) && /^on$/i.test(p.labels[1]) ? [p.name.slice(0, 8), ''] : [p.labels[1].slice(0, 8), p.labels[0].slice(0, 8)]);
/** The EQ sliders' centres (mm) across a pedal W mm wide. */
export const sliderXs = (n, W) => Array.from({ length: n }, (_, j) => 8 + (W - 16) * (j + 0.5) / n);
// Seven-segment digits for the delay display (a b c d e f g), in a 6 x 10 cell.
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };
const SEGPATH = { a: 'M1 .6H5', b: 'M5.4 1V4.6', c: 'M5.4 5.4V9', d: 'M1 9.4H5', e: 'M.6 5.4V9', f: 'M.6 1V4.6', g: 'M1 5H5' };
/** The text of the display ("650 ms"): lit segments over dim ones. */
export function displaySvg(text) {
  const s = String(text).replace(/[^0-9-]/g, '').slice(-4).padStart(4, ' ');
  return '<svg viewBox="0 0 44 15.8" aria-hidden="true" focusable="false">' +
    [...s].map((ch, i) => `<g transform="translate(${5 + i * 7.1} 3) skewX(-5)" fill="none" stroke-width="1.05" stroke-linecap="round">${Object.entries(SEGPATH).map(([k, d]) => `<path d="${d}" stroke="${(SEG[ch] || '').includes(k) ? '#eaf6ff' : '#ffffff0d'}"/>`).join('')}</g>`).join('') +
    '<text x="33.8" y="12.6" font-size="5" font-weight="700" fill="#eaf6ff" font-family="ui-monospace,Consolas,monospace">ms</text></svg>';
}
/** The cabinet's controls for live.js cabKit: knob boxes and the IR selector in 1/100 of the width, and that width (mm). */
export const cabSpots = () => ({ knobs: COLOR_CAB, pick: COLOR_PICK, w: CSIZES.N });
/** An effect category's colour on the page (chain squares, dots, accents): the paint of the Color skins, else the catalog's. */
export const effectColor = (catalog, cat) => (isColor() && paint()[cat] ? paint()[cat] : catalog.colors[cat]);
