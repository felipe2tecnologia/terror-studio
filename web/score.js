// A score drawn as SVG by hand, for the Harmony page: a staff in treble clef with the guitar's 8 under it (the guitar
// sounds an octave below what is written), the key signature and 4/4, the chord symbols above, the notes (heads,
// stems, flags or beams, dots, ties, accidentals that last to the bar line) and the rests, and under it the tablature
// (the string and fret of each note). With `slash`, the chords' rhythm alone: slashes on the middle line, as a rhythm
// chart is written. The figures come from rhythm.js (notate). A string of SVG, no DOM: tests/js/rhythm.mjs checks it.
import { BAR, notate } from './rhythm.js?v=1.14.0';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LET = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const SHARP_D = [38, 35, 39, 36, 33, 37, 34], FLAT_D = [34, 37, 33, 36, 32, 35, 31], SHARP_L = 'FCGDAEB', FLAT_L = 'BEADGCF';
const ACC = { '-2': '𝄫', '-1': '♭', 0: '♮', 1: '♯', 2: '𝄪' };
const MID = 34;                                  // the middle line, B4
const S = 8, HALF = S / 2, STEM = 26;             // a space between two lines, a step, a stem's length
/** Where a note is written: { d (diatonic steps from C0: E4, the bottom line, is 30), alter, letter }. The guitar is
 *  written an octave above its sound (octave = 12). */
export function staffPos(midi, name, octave = 12) {
  const letter = String(name)[0].toUpperCase(), alter = [...String(name).slice(1)].reduce((a, c) => a + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0);
  const w = midi + octave, oct = Math.floor((w - alter) / 12) - 1;
  return { d: oct * 7 + (LET[letter] ?? 0), alter, letter };
}
/** The written accidental of each letter in a key: +1 sharp, −1 flat. sig: sharps (+) or flats (−). */
export function keyAlters(sig) {
  const out = {}; if (sig > 0) for (const l of SHARP_L.slice(0, sig)) out[l] = 1; if (sig < 0) for (const l of FLAT_L.slice(0, -sig)) out[l] = -1;
  return out;
}

/**
 * The score of a phrase (or, with slash, of the chords' rhythm), one page of it.
 * opts: { notes: [{ start, dur, midi, name, role, string, fret }] (slash: [{ start, dur }]), chords: [{ start, name,
 * color }], total (ticks), sig (key signature), from (first bar of the page), perLine (bars a line), lines, W (width),
 * sel: { start, end } (ticks lit), slash, tab (draw the tablature) }.
 * Returns { svg (the inside of an <svg>), W, H, cols: [{ bar, x0, x1, top, bottom }] (to place a cursor), bars (all) }.
 */
export function scoreSvg({ notes = [], chords = [], total = BAR, sig = 0, from = 0, perLine = 4, lines = 1, W = 1000, sel = null, slash = false, tab = true }) {
  const nBars = Math.max(1, Math.ceil(total / BAR)), bars = notate(notes.map(n => ({ ...n })), nBars * BAR);
  const page = [];
  for (let b = from; b < Math.min(nBars, from + perLine * lines); b++) page.push(b);
  const keyAlt = keyAlters(sig), nSig = Math.abs(sig);
  // the height the notes need above and below the staff, on this page
  const pos = new Map();                         // piece → { d, alter }
  let hiD = 38, loD = 30;
  for (const b of page) for (const p of bars[b]) {
    if (p.rest) continue;
    const q = slash ? { d: MID, alter: 0 } : staffPos(p.item.midi, p.item.name);
    pos.set(p, q); hiD = Math.max(hiD, q.d); loD = Math.min(loD, q.d);
  }
  const above = 22 + Math.max(0, hiD - 38) * HALF + (slash ? 0 : 10), below = 10 + Math.max(0, 30 - loD) * HALF + (slash ? 0 : 12);
  const tabH = tab && !slash ? 5 * 9 + 14 : 0, sysH = above + 4 * S + below + tabH + 6;
  const H = Math.round(sysH * Math.ceil(page.length / perLine) + 4);
  const parts = [], cols = [];
  for (let line = 0; line * perLine < page.length; line++) {
    const row = page.slice(line * perLine, line * perLine + perLine), top = line * sysH + 2;
    const y0 = top + above, yB = y0 + 4 * S, y = d => yB - (d - 30) * HALF, tabTop = yB + below + 8, ty = s => tabTop + (5 - s) * 9;
    const firstLine = row[0] === 0;
    const head = 8 + (slash ? 10 : 24) + nSig * 8 + (firstLine ? 18 : 0) + 8, bw = (W - head - 6) / perLine;
    // staff, clef, key, time
    for (let k = 0; k < 5; k++) parts.push(`<line class="scline" x1="4" x2="${W - 4}" y1="${y0 + k * S}" y2="${y0 + k * S}"/>`);
    let x = 8;
    if (slash) x += 10;
    else {
      parts.push(`<text class="scclef" x="${x}" y="${y(30) + 7}">𝄞</text><text class="scclef8" x="${x + 9}" y="${yB + 24}">8</text>`);
      x += 24;
    }
    for (let k = 0; k < nSig; k++) parts.push(`<text class="scacc" x="${x + k * 8}" y="${y((sig > 0 ? SHARP_D : FLAT_D)[k]) + 4}">${sig > 0 ? '♯' : '♭'}</text>`);
    x += nSig * 8;
    if (firstLine) { parts.push(`<text class="sctime" x="${x + 7}" y="${y(36) + 6}">4</text><text class="sctime" x="${x + 7}" y="${y(32) + 6}">4</text>`); x += 18; }
    if (tab && !slash) {
      for (let s = 0; s < 6; s++) parts.push(`<line class="sctabline" x1="4" x2="${W - 4}" y1="${ty(s)}" y2="${ty(s)}"/>`);
      ['T', 'A', 'B'].forEach((c, k) => parts.push(`<text class="sctabt" x="14" y="${tabTop + 11 + k * 14}">${c}</text>`));
    }
    const bottom = tab && !slash ? ty(0) : yB, heads = new Map();
    row.forEach((b, j) => {
      const x0 = head + j * bw, x1 = x0 + bw, X = t => x0 + 12 + (t / BAR) * (bw - 22);
      cols.push({ bar: b, x0, x1, top: y0 - 8, bottom: bottom + 4, X });
      if (sel && sel.end > b * BAR && sel.start < (b + 1) * BAR) {
        const a = Math.max(sel.start, b * BAR) - b * BAR, e = Math.min(sel.end, (b + 1) * BAR) - b * BAR;
        parts.push(`<rect class="scsel" x="${(a ? X(a) - 8 : x0 + 1).toFixed(1)}" y="${top + 2}" width="${((e < BAR ? X(e) - 8 : x1 - 1) - (a ? X(a) - 8 : x0 + 1)).toFixed(1)}" height="${(bottom - top + 4).toFixed(1)}" rx="4"/>`);
      }
      parts.push(`<text class="scbarno" x="${x0 + 3}" y="${y0 - 4 - (hiD > 40 ? 0 : 0)}">${b + 1}</text>`);
      // the bar line (the last bar of the piece: a repeat, the progression goes round)
      const last = b === nBars - 1, lineBottom = bottom;
      if (last) parts.push(`<line class="scbar" x1="${x1 - 6}" x2="${x1 - 6}" y1="${y0}" y2="${lineBottom}"/><line class="scbarthick" x1="${x1 - 2}" x2="${x1 - 2}" y1="${y0}" y2="${lineBottom}"/><circle class="screpeat" cx="${x1 - 11}" cy="${y(35)}" r="1.8"/><circle class="screpeat" cx="${x1 - 11}" cy="${y(33)}" r="1.8"/>`);
      else parts.push(`<line class="scbar" x1="${x1}" x2="${x1}" y1="${y0}" y2="${lineBottom}"/>`);
      if (j === 0) parts.push(`<line class="scbar" x1="${x0}" x2="${x0}" y1="${y0}" y2="${lineBottom}"/>`);
      // chord symbols
      for (const c of chords) if (c.start >= b * BAR && c.start < (b + 1) * BAR) {
        const cx = X(c.start - b * BAR) - 6;
        parts.push(`<text class="scchord" x="${cx.toFixed(1)}" y="${top + 13}">${esc(c.name)}</text><rect class="scchordbar" x="${cx.toFixed(1)}" y="${top + 16}" width="${Math.max(14, c.name.length * 7.2).toFixed(1)}" height="2.5" rx="1" style="fill:${esc(c.color || '#fff')}"/>`);
      }
      drawBar(parts, bars[b], { X, y, pos, keyAlt, slash, tab, ty, heads });
    });
    // ties: to the next piece of the same note, over the bar line too; off the line, to its edge (and in from it)
    for (const b of row) bars[b].forEach(p => {
      if (!p.tieOut) return;
      const h = heads.get(p); if (!h) return;
      const nx = bars[b].find(q => q.item === p.item && q.at > p.at) || (bars[b + 1] || []).find(q => q.item === p.item), h2 = nx && heads.get(nx);
      const ex = h2 ? h2.x - 5 : W - 6, dy = h.up ? 7 : -7, cy = h.hy + dy;
      parts.push(`<path class="sctie" d="M${h.x + 5},${cy} Q${(h.x + ex) / 2},${cy + dy * 1.1} ${ex},${cy}"/>`);
    });
    for (const p of bars[row[0]]) if (p.tieIn && p.at === 0 && row[0] > 0) {
      const h = heads.get(p); if (!h) continue;
      const dy = h.up ? 7 : -7, cy = h.hy + dy;
      parts.push(`<path class="sctie" d="M${head - 4},${cy} Q${(head - 4 + h.x - 5) / 2},${cy + dy * 1.1} ${h.x - 5},${cy}"/>`);
    }
  }
  return { svg: parts.join(''), W, H, cols, bars, nBars };
}

/** One bar's notes and rests, its beams, ties and tablature. */
function drawBar(parts, list, { X, y, pos, keyAlt, slash, tab, ty, heads }) {
  const seen = {};                                  // accidentals already written in this bar, by line or space
  // beam groups: notes shorter than a quarter inside one beat
  const groups = []; let g = null;
  for (const p of list) {
    if (!p.rest && p.base <= 6 && g && g.beat === p.beat) g.list.push(p);
    else { g = !p.rest && p.base <= 6 ? { beat: p.beat, list: [p] } : null; if (g) groups.push(g); }
  }
  const inGroup = new Map(); for (const gr of groups) if (gr.list.length > 1) for (const p of gr.list) inGroup.set(p, gr);
  for (const gr of groups) {
    const ds = gr.list.map(p => pos.get(p).d), avg = ds.reduce((a, b) => a + b, 0) / ds.length;
    gr.up = slash || avg < MID;
  }
  for (const p of list) {
    const x = X(p.at);
    if (p.rest) { drawRest(parts, p, x, y, X); continue; }
    const { d, alter } = pos.get(p), hy = y(d), gr = inGroup.get(p), up = gr ? gr.up : slash || d < MID;
    // ledger lines
    if (!slash) { for (let L = 40; L <= d; L += 2) parts.push(`<line class="scledger" x1="${x - 7}" x2="${x + 7}" y1="${y(L)}" y2="${y(L)}"/>`); for (let L = 28; L >= d; L -= 2) parts.push(`<line class="scledger" x1="${x - 7}" x2="${x + 7}" y1="${y(L)}" y2="${y(L)}"/>`); }
    // accidental: the key's, or the last one written on this line in the bar
    if (!slash && !p.tieIn) {
      const want = seen[d] ?? keyAlt[pos.get(p).letter] ?? 0;
      if (alter !== want) parts.push(`<text class="scacc" x="${x - 13}" y="${hy + 4}">${ACC[alter] ?? ''}</text>`);
      seen[d] = alter;
    }
    const filled = p.base <= 12, role = slash ? 'slash' : p.item.role || '';
    if (slash) parts.push(`<path class="schead slash${filled ? '' : ' open'}" d="M${x - 5},${hy + 4} L${x - 1},${hy + 4} L${x + 5},${hy - 4} L${x + 1},${hy - 4} Z"/>`);
    else parts.push(`<ellipse class="schead ${role}${filled ? '' : ' open'}" cx="${x}" cy="${hy}" rx="5" ry="3.8" transform="rotate(-20 ${x} ${hy})"/>`);
    if (p.dots) parts.push(`<circle class="scdot" cx="${x + 9}" cy="${hy - ((d % 2 === 0) ? HALF : 0)}" r="1.6"/>`);
    let stemEnd = null;
    if (p.base < 48) {
      const sx = up ? x + 4.4 : x - 4.4; stemEnd = up ? hy - STEM : hy + STEM;
      heads.set(p, { x, sx, hy, up, stemEnd });
      if (!gr) {
        parts.push(`<line class="scstem" x1="${sx}" x2="${sx}" y1="${hy}" y2="${stemEnd}"/>`);
        const flags = p.base === 6 ? 1 : p.base === 3 ? 2 : 0;
        for (let f = 0; f < flags; f++) { const fy = stemEnd + (up ? f * 6 : -f * 6); parts.push(`<path class="scflag" d="M${sx},${fy} c1,${up ? 6 : -6} 9,${up ? 8 : -8} 7,${up ? 17 : -17}"/>`); }
      }
    } else heads.set(p, { x, sx: x, hy, up, stemEnd: hy });
    if (tab && !slash && !p.tieIn && p.item.string !== undefined) {
      const t = String(p.item.fret), w = t.length * 6 + 4;
      parts.push(`<rect class="sctabbg" x="${x - w / 2}" y="${ty(p.item.string) - 6}" width="${w}" height="12"/><text class="sctabno ${role}" x="${x}" y="${ty(p.item.string) + 4}">${t}</text>`);
    }
  }
  // beams
  for (const gr of groups) {
    if (gr.list.length < 2) continue;
    const hs = gr.list.map(p => heads.get(p)), by = gr.up ? Math.min(...hs.map(h => h.hy)) - STEM : Math.max(...hs.map(h => h.hy)) + STEM;
    for (const h of hs) parts.push(`<line class="scstem" x1="${h.sx}" x2="${h.sx}" y1="${h.hy}" y2="${by}"/>`);
    const a = hs[0].sx, e = hs[hs.length - 1].sx, t = gr.up ? 0 : -3.5;
    parts.push(`<rect class="scbeam" x="${a}" y="${by + t}" width="${e - a}" height="3.5"/>`);
    gr.list.forEach((p, k) => {                     // a second beam for sixteenths
      if (p.base !== 3) return;
      const h = hs[k], nx = gr.list[k + 1]?.base === 3 ? hs[k + 1].sx : null, off = gr.up ? 6 : -6;
      if (nx !== null) parts.push(`<rect class="scbeam" x="${h.sx}" y="${by + t + off}" width="${nx - h.sx}" height="3.5"/>`);
      else if (!(k > 0 && gr.list[k - 1].base === 3)) parts.push(`<rect class="scbeam" x="${k ? h.sx - 7 : h.sx}" y="${by + t + off}" width="7" height="3.5"/>`);
    });
    if (gr.list.some(p => p.triplet)) parts.push(`<text class="sctuplet" x="${(a + e) / 2}" y="${gr.up ? by - 4 : by + 12}">3</text>`);
  }
  // a triplet without a beam (quarters in a triplet, or rests in it): the 3 over the beat
  const tripBeats = new Set(list.filter(p => p.triplet).map(p => p.beat));
  for (const beat of tripBeats) {
    if (groups.some(gr => gr.list.length > 1 && gr.beat === beat && gr.list.some(p => p.triplet))) continue;
    parts.push(`<text class="sctuplet" x="${X(beat * 12 + 6)}" y="${y(40) - 2}">3</text>`);
  }
}

function drawRest(parts, p, x, y, X) {
  if (p.base === 48) { const cx = X(24); parts.push(`<rect class="screst" x="${cx - 6}" y="${y(36)}" width="12" height="4.5"/>`); }
  else if (p.base === 24) parts.push(`<rect class="screst" x="${x - 6}" y="${y(34) - 4.5}" width="12" height="4.5"/>`);
  else if (p.base === 12) { const yy = y(34); parts.push(`<path class="screst q" d="M${x - 2},${yy - 11} l5,6 l-5,5 l5,6 c-6,-3 -7,3 -2,6"/>`); }
  else { const yy = y(35); parts.push(`<circle class="screst" cx="${x - 2}" cy="${yy}" r="2.3"/><path class="screst q" d="M${x + 3},${yy - 1} L${x - 1},${yy + 10}"/>`); if (p.base === 3) parts.push(`<circle class="screst" cx="${x - 3.5}" cy="${yy + 5}" r="2.3"/>`); }
  if (p.dots) parts.push(`<circle class="scdot" cx="${x + 9}" cy="${y(35)}" r="1.6"/>`);
}
