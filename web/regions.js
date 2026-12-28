// The neck in regions, for the Harmony page's Regions tab: the five boxes of a pentatonic (two notes a string), the other
// scales and the arpeggios that fit over the chord inside the same box, and the ways up and down into the next one. Plain
// functions, no page: tests/js/regions.mjs checks them. The scales and their reasons are in improv.js.
import { scalesFor, scaleOver, arpeggiosFor } from './improv.js?v=1.14.0';
import { chordOf } from './harmony.js?v=1.14.0';

const mod = (n, m) => ((n % m) + m) % m;
export const GUITAR = [40, 45, 50, 55, 59, 64], BASS = [28, 33, 38, 43];
const MINOR = [0, 3, 5, 7, 10], PENTS = ['minpent', 'majpent', 'pent4', 'keypent'];   // the pentatonic a chord starts from, the first it has

/** The pentatonic the regions are made of: the chord's own or, with key, the key's (the minor one over a blues), as scalesFor
 *  gives a scale, with major (its kind) and home (the pitch class its minor form starts on). */
export function pentatonic(chord, { key = null, next = null, field = 'major' } = {}) {
  let sc;
  if (key) {
    const tonic = chordOf(key.tonic, key.field, { d: 0 }).root, minor = key.field === 'minor' || key.blues;
    sc = scaleOver(chord, { id: 'key', scale: minor ? 'minPent' : 'majPent', at: [mod(tonic.pc - chord.root.pc, 12), mod(tonic.letter - chord.root.letter, 7)], lv: 1,
      text: 'The same five notes over every chord: the hand does not move, and what changes is the note to land on.' });
  } else { const list = scalesFor(chord, { next, field }); sc = PENTS.map(id => list.find(x => x.id === id && (id !== 'minpent' || x.lv === 1))).find(Boolean); }
  if (!sc) return null;
  const major = sc.name === 'Major pentatonic';
  return { ...sc, major, home: mod(sc.notes[0].pc - (major ? 3 : 0), 12) };
}
/**
 * The regions of that pentatonic from the nut up: on each one, ten or twelve notes of the scale in a row, two on every
 * string, under one hand. [{ shape (1 to 5; 1 starts on the minor root, so a number is always the same drawing), lo, hi
 * (frets), mid, strings: [[fret, fret], …] low string first, notes: [{ string, fret, midi, pc }] in order }].
 */
export function regionsOf(pent, open = GUITAR, frets = 15) {
  const row = [], out = []; for (let m = open[0]; m <= open[open.length - 1] + frets; m++) { const k = MINOR.indexOf(mod(m - pent.home, 12)); if (k >= 0) row.push({ m, k }); }
  for (let i = 0; i + 2 * open.length <= row.length; i++) {
    const notes = row.slice(i, i + 2 * open.length).map(({ m }, j) => ({ string: j >> 1, fret: m - open[j >> 1], midi: m, pc: mod(m, 12) }));
    if (notes.some(n => n.fret < 0 || n.fret > frets)) continue;
    const fs = notes.map(n => n.fret), lo = Math.min(...fs), hi = Math.max(...fs);
    out.push({ shape: row[i].k + 1, lo, hi, mid: (lo + hi) / 2, strings: open.map((_, s) => [fs[2 * s], fs[2 * s + 1]]), notes });
  }
  return out;
}
/** The region nearest to a fret: where the hand is stays when the chord changes. */
export function regionAt(list, fret) { let best = 0; list.forEach((r, i) => { if (Math.abs(r.mid - fret) < Math.abs(list[best].mid - fret)) best = i; }); return best; }

/** Where these pitch classes fall inside a region, one place a pitch: under the hand, else a fret below it or above it. */
export function placed(pcs, region, open = GUITAR, frets = 15) {
  const want = new Set(pcs), box = new Map(region.notes.map(n => [n.midi, n])), out = [], first = region.notes[0].midi, last = region.notes[region.notes.length - 1].midi;
  const from = Math.min(first, open[0] + region.lo), to = Math.max(last, open[open.length - 1] + region.hi);
  for (let m = from; m <= to; m++) {
    if (!want.has(mod(m, 12))) continue;
    if (box.has(m)) { out.push(box.get(m)); continue; }
    const at = [...open.keys()].map(s => ({ string: s, fret: m - open[s], midi: m, pc: mod(m, 12) })).filter(p => p.fret >= 0 && p.fret <= frets);
    const p = at.find(x => x.fret >= region.lo && x.fret <= region.hi) || at.find(x => x.fret === region.lo - 1) || at.find(x => x.fret === region.hi + 1);
    if (p) out.push(p);
  }
  return out;
}

const LAND = { rest: 4, chord: 3, guide: 3, color: 1, pull: 0, avoid: -2 };
/**
 * The ways out of a region into the one above (dir 1) or below (dir -1). The two share a note on every string, so the hand
 * slides along one string: from the last note of this box to the next note of the scale. The best one on the low strings
 * and the best on the high ones: a landing on a note of the chord, and a slide of two frets. kinds: pitch class → kind.
 */
export function ways(region, other, kinds, dir = 1) {
  if (!other) return [];
  const all = region.strings.map((fs, string) => {
    const from = dir > 0 ? fs[1] : fs[0], to = dir > 0 ? other.strings[string][1] : other.strings[string][0], midi = other.notes[2 * string + (dir > 0 ? 1 : 0)].midi, kind = kinds.get(mod(midi, 12));
    return { string, from, to, midi, kind, cost: -(LAND[kind] ?? 0) + Math.abs(Math.abs(to - from) - 2) };
  }), half = region.strings.length / 2, best = l => l.reduce((a, b) => (b.cost < a.cost ? b : a));
  return [best(all.filter(w => w.string < half)), best(all.filter(w => w.string >= half))];
}
/** A way played: the box from its far end to the slide, then on through the other box to a note of the chord. */
export function wayLine(region, other, way, kinds, dir = 1) {
  const cut = 2 * way.string + (dir > 0 ? 2 : 0), here = dir > 0 ? region.notes.slice(0, cut) : region.notes.slice(cut).reverse();
  const there = dir > 0 ? other.notes.slice(cut - 1) : other.notes.slice(0, cut + 1).reverse(), line = [...here, ...there];
  const good = n => ['rest', 'chord', 'guide'].includes(kinds.get(n.pc));
  while (line.length > here.length + 1 && !good(line[line.length - 1])) line.pop();
  return { notes: line, slide: here.length };
}

/** What is shown in a region over the chord: each pitch class with its name, what it is over the chord and in which
 *  layers it is: pent (the pentatonic), add (only in the scale chosen), arp (the arpeggio chosen), gone (a note of the
 *  pentatonic the scale chosen leaves out). scale and arp: from scalesFor and arpeggiosFor, or null. */
export function layers(pent, scale = null, arp = null) {
  const out = new Map(), put = (n, as) => out.set(n.pc, { ...n, ...(out.get(n.pc) || {}), ...as });
  for (const n of pent.notes) put(n, { pent: true });
  for (const n of scale?.notes || []) put(n, out.has(n.pc) ? {} : { add: true });
  if (scale) for (const n of pent.notes) if (!scale.notes.some(x => x.pc === n.pc)) put(n, { gone: true });
  for (const n of arp?.notes || []) put(n, { arp: true, gone: false, ...(out.has(n.pc) ? {} : { add: true }) });
  return out;
}
/** The scale and the arpeggio chosen, over this chord: the same idea has the same id everywhere; a scale this chord does
 *  not take gives way to the chord's own mode, an arpeggio to the chord's own. */
export function chosen(chord, { sc = '', arp = '' }, { next = null, field = 'major' } = {}) {
  const scales = scalesFor(chord, { next, field }), arps = arpeggiosFor(chord);
  return { scales, arps, scale: sc ? scales.find(x => x.id === sc) || scales.find(x => x.id === 'mode') || null : null, arp: arp ? arps.find(x => x.id === arp) || arps[0] : null };
}

/** The study of a region, one thing more at each step. two: the next region is part of it; bars: judged chord by chord. */
export const STEPS = [
  { name: 'Only the pentatonic', sc: '', arp: '', text: 'Up and down, slowly, two notes a string, until the hand knows the region.' },
  { name: 'The chord inside it', sc: '', arp: 'own', text: 'The ringed notes are the chord. Start and end your phrases on them.' },
  { name: 'The whole scale', sc: 'mode', arp: 'own', text: 'The new notes fill the gaps. Pass through them and land on a ringed one.' },
  { name: 'Two regions', sc: '', arp: 'own', two: true, text: 'Slide along the arrow into the other region, and come back by the same way.' },
  { name: 'The progression', sc: '', arp: 'own', bars: true, text: 'With the Looper: the hand stays and the chord changes. Play a ringed note in every bar.' },
];
/** The pitches to be heard for a step to be done (MIDI numbers): the box, the arpeggio, everything shown, or both boxes. */
export function goal(step, region, other, shown, open = GUITAR) {
  const s = STEPS[step]; if (!s || s.bars) return new Set();
  if (s.two && other) return new Set([...region.notes, ...other.notes].map(n => n.midi));
  if (s.sc) return new Set(placed([...shown].filter(([, n]) => !n.gone).map(([pc]) => pc), region, open).map(n => n.midi));
  if (s.arp && !s.two) return new Set(placed([...shown].filter(([, n]) => n.arp).map(([pc]) => pc), region, open).map(n => n.midi));
  return new Set(region.notes.map(n => n.midi));
}
/** The steps done on each drawing: { 'm1.2': day }; anything broken is left out. */
export const doneKey = (pent, region, step) => `${pent.major ? 'M' : 'm'}${region.shape}.${step + 1}`;
export function cleanDone(raw) { return Object.fromEntries(Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}).filter(([k, v]) => /^[mM][1-5]\.[1-5]$/.test(k) && Number.isFinite(v))); }
