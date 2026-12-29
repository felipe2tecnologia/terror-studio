// The first page of the site: five things to do, one at a time (start_view.js draws them). Here, without a page: the
// progressions to improvise over, the two boxes of the pentatonic and the note to land on over each chord, the drum
// grooves part by part, and what the looper's one button does. tests/js/start.mjs checks them.
import { chordOf, fieldChords, scaleOf, keyName } from './harmony.js?v=1.14.0';
import { regionsOf, GUITAR } from './regions.js?v=1.14.0';

/** The five tasks: the name on the card, what is in it, and the page of the full site about the same thing. */
export const TASKS = [
  { id: 'improvise', name: 'Improvise', text: 'Pentatonic and target notes over the progression', full: 'learn/regions',
    icon: '<path d="M14 4l6 6M12 9l3 3M11.5 9.5c-2-1-4-.5-4.6 1C6.4 12 5 12 4 13c-2 2-1 5 1 6s5 1 6-1c1-1 1-2.4 2.5-3 1.5-.6 2-2.6 1-4.5L20 5"/>' },
  { id: 'drums', name: 'Drums', text: 'Grooves: hi-hat, kick and snare', full: 'learn/drums',
    icon: '<ellipse cx="12" cy="10" rx="8" ry="3"/><path d="M4 10v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6M5 3l6 6M19 3l-6 6"/>' },
  { id: 'looper', name: 'Looper', text: 'Base and overdub', full: 'looper', icon: '<path d="M17 3l3 3-3 3M20 6H8a5 5 0 0 0-5 5M7 21l-3-3 3-3M4 18h12a5 5 0 0 0 5-5"/>' },
  { id: 'compose', name: 'Compose', text: 'The chords of the key and the progression', full: 'harmony', icon: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>' },
  { id: 'tones', name: 'Tones', text: 'GP-5 presets', full: 'live', icon: '<path d="M6 4v16M12 4v16M18 4v16"/><circle cx="6" cy="9" r="2.4"/><circle cx="12" cy="15" r="2.4"/><circle cx="18" cy="8" r="2.4"/>' },
];
export const taskOf = id => TASKS.find(t => t.id === id) || null;

// ---- the progressions
const D7 = d => ({ d, q: '7' });
/** bars: the degree of each bar; beat and comp: how the band plays it (looper_view.js BEATS, rhythm.js COMPS). blues: dominant chords
 *  with the minor pentatonic of the key. */
export const PROGS = [
  { id: 'pop', name: 'Pop', tonic: 0, field: 'major', beat: 'Pop', comp: 'quarters', bars: [0, 4, 5, 3].map(d => ({ d })) },
  { id: 'blues', name: 'Blues, 12 bars', tonic: 9, field: 'major', blues: true, tetrad: true, beat: 'Blues shuffle', comp: 'shuffle', bars: [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4].map(D7) },
  { id: 'rock', name: 'Rock', tonic: 4, field: 'minor', beat: 'Rock', comp: 'quarters', bars: [0, 5, 2, 6].map(d => ({ d })) },
  { id: 'iivi', name: 'II–V–I', tonic: 0, field: 'major', tetrad: true, beat: 'Bossa', comp: 'bossa', bars: [1, 4, 0, 0].map(d => ({ d })) },
];
export const MOST = 8;                       // bars in a progression of your own
const mineOf = m => ({ id: 'mine', name: 'My progression', tonic: m.tonic, field: m.field, tetrad: true, beat: 'Pop', comp: 'quarters', bars: m.bars.map(d => ({ d })) });

/** What the page keeps in the browser, from anything that was there. */
export function cleanStart(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}, m = o.mine && typeof o.mine === 'object' ? o.mine : {}, num = (v, a, b, d) => (Number.isFinite(v) && v >= a && v <= b ? Math.round(v) : d);
  const mine = { tonic: num(m.tonic, 0, 11, 0), field: m.field === 'minor' ? 'minor' : 'major', bars: (Array.isArray(m.bars) ? m.bars : []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6).slice(0, MOST) };
  const keys = Object.fromEntries(PROGS.map(p => [p.id, num(o.keys?.[p.id], 0, 11, p.tonic)])), known = PROGS.some(p => p.id === o.prog) || (o.prog === 'mine' && mine.bars.length > 1);
  return { prog: known ? o.prog : 'pop', keys, mine, bpm: num(o.bpm, SLOW, FAST, 80), groove: GROOVES.some(g => g.id === o.groove) ? o.groove : 'Rock' };
}
export const SLOW = 50, FAST = 180;

/** The progression chosen, in its key: { prog, tonic, field, key ("C", "Em", "A": as it is said), chords (harmony.js) }. */
export function progression(s, id = s.prog) {
  const p = id === 'mine' ? mineOf(s.mine) : PROGS.find(x => x.id === id) || PROGS[0], tonic = id === 'mine' ? s.mine.tonic : s.keys[p.id];
  return { prog: p, tonic, field: p.field, key: keyName(tonic, p.field) + (p.field === 'minor' ? 'm' : ''), chords: p.bars.map(b => chordOf(tonic, p.field, b, !!p.tetrad)) };
}
/** Its degrees, "I – V – VIm – IV"; a long form says each chord once. */
export function degrees(chords) { const l = chords.map(c => c.label); return (l.length > 8 ? [...new Set(l)] : l).join(' – '); }
/** The seven chords of the key of your own progression. */
export const palette = m => fieldChords(m.tonic, m.field, true);

/** The minor pentatonic that goes over the whole progression: { name ("Am"), home, notes [{ pc, name }] }. Over a major key it is
 *  the one of its relative minor (the same five notes as the major pentatonic); over a blues, the one of the key itself. */
export function pentaOf({ prog, tonic, field }) {
  const minor = field === 'minor' || prog.blues, sc = scaleOf(tonic, minor ? 'minor' : 'major'), notes = (minor ? [0, 2, 3, 4, 6] : [5, 0, 1, 2, 4]).map(k => ({ pc: sc[k].pc, name: sc[k].name }));
  return { name: `${notes[0].name}m`, home: notes[0].pc, notes };
}
/** Its first two boxes going up the neck: [{ lo, hi, notes: [{ string (0 = low E), fret, pc }] }]. The first starts on the
 *  tonic, on the 6th string; an open string is left for the octave, so that the drawing is always the same. */
export function boxes(penta) {
  const all = regionsOf(penta, GUITAR, 19), first = all.find(r => r.shape === 1 && r.lo > 0);
  return [first, all.find(r => r.shape === 2 && r.lo > first.lo)];
}
/** The note to land on when the chord comes: its 3rd, which says if it is major or minor; when the pentatonic does not have
 *  it, its root (and, for a chord whose root is not there either, the first of its notes that is). */
export function target(chord, penta) {
  const inside = new Set(penta.notes.map(n => n.pc)), [root, third] = chord.tones, t = [third, root, ...chord.tones].find(n => inside.has(n.pc)) || root;
  return { pc: t.pc, name: t.name, as: t === third ? (third.iv === 'b3' ? 'minor 3rd' : 'major 3rd') : t === root ? 'chord root' : 'chord note' };
}
/** The order the bars are played in: `laps` times round, from bar `from`. */
export const order = (n, from, laps) => Array.from({ length: n * laps }, (_, k) => (from + k) % n);
/** How many times round fill about ten minutes, so nothing stops while someone is practising. */
export const lapsFor = (n, bpm) => Math.max(2, Math.ceil(600 / (n * 240 / bpm)));

// ---- the drums: a groove one part at a time
/** The parts are the first three rows of the Looper's beat with that name (kick, snare, hi-hat). kick: what the kick step says;
 *  snare, back: the same for the snare. */
export const GROOVES = [
  { id: 'Rock', hat: 'eighths', kick: 'Kick on 1 and 3', snare: 'Snare on 2 and 4', back: 'This is the backbeat: with it the groove is complete.' },
  { id: 'Pop', hat: 'eighths', kick: 'Kick on 1, on the "and" of 2 and on 3', snare: 'Snare on 2 and 4', back: 'This is the backbeat: with it the groove is complete.' },
  { id: 'Funk', hat: 'sixteenths', kick: 'Syncopated kick in sixteenths', snare: 'Snare on 2 and 4 with ghost notes', back: 'The backbeat is loud; the ghost notes between are barely heard.' },
  { id: 'Blues shuffle', hat: 'shuffle', kick: 'Kick on 1 and 3', snare: 'Snare on 2 and 4', back: 'This is the backbeat: with it the groove is complete.' },
  { id: 'Disco', hat: 'eighths', kick: 'Four on the floor: kick on every beat', snare: 'Snare on 2 and 4', back: 'This is the backbeat: with it the groove is complete.' },
];
const HAT = {
  eighths: ['Hi-hat in eighths', '4/4 time. Count 1 and 2 and 3 and 4 and.'], sixteenths: ['Hi-hat in sixteenths', '4/4 time. Four even strokes on each beat.'],
  shuffle: ['Hi-hat in shuffle', 'Swung eighths: the second one of each beat comes late, as in triplets.'],
};
export const PARTS = [[2], [2, 0], [2, 0, 1]];     // the rows that play on each step: hi-hat, then the kick, then the snare
export const grooveSteps = g => [HAT[g.hat], [g.kick, 'The hi-hat goes on as it was.'], [g.snare, g.back]];
/** A beat on the page: { cells: how many in a bar (8, or 16 when something falls between), rows: [[true, …] for the kick, the snare, the hi-hat] }. */
export function gridOf(beat) {
  const rows = (Array.isArray(beat) ? beat : beat.rows).slice(0, 3).map(r => [...r].map(c => c === 'x')), fine = rows.some(r => r.some((on, i) => on && i % 2)), cells = fine ? 16 : 8;
  return { cells, rows: rows.map(r => r.filter((_, i) => fine || i % 2 === 0)) };
}
/** The beat with only these rows, to be heard. */
export function partOf(beat, rows) { const all = (Array.isArray(beat) ? beat : beat.rows).slice(0, 3).map((r, p) => (rows.includes(p) ? r : '')); return Array.isArray(beat) ? all : { ...beat, rows: all }; }
/** Which of `cells` is sounding `pos` beats into the bar (a swung one starts late). */
export function cellAt(pos, cells, swing = 0.5) { const beat = Math.floor(pos), f = pos - beat, per = cells / 4, at = per === 2 ? [0, swing] : [0, 0.25, swing, 0.75]; let k = 0; at.forEach((x, i) => { if (f >= x) k = i; }); return Math.min(cells - 1, beat * per + k); }

// ---- the looper: one button
/**
 * What the button does now, from the engine's state (null with the audio off): { at, cmd (sent to the engine, or 'audio'), undo,
 * clear, runs (something plays, the drums included), n (count-in, clicks or bars, for the texts) }.
 */
export function ball(s, { on = true, asleep = false, tempo = {} } = {}) {
  if (!on) return { at: 'off', cmd: 'audio', undo: false, clear: false, runs: false };
  if (asleep || !s) return { at: 'asleep', cmd: 'audio', undo: false, clear: false, runs: false };
  const k = s.tracks[s.sel ?? 0], st = k.state, taken = s.tracks.some(t => t.layers), busy = ['count', 'arm', 'rec', 'dub'].includes(st), goes = s.tracks.some(t => ['play', 'dub', 'arm'].includes(t.state)), runs = goes || !!s.drum?.play;
  const base = { undo: !busy && k.layers > 1, clear: !busy && k.layers > 0, runs, cmd: 'record' }, bars = s.fixedBars || 0;
  if (s.count) return { ...base, at: 'count', n: s.count.of - s.count.beat + 1 };
  if (st === 'rec' && !taken) return { ...base, at: 'base', n: bars };
  if (st === 'arm') return { ...base, at: 'arm' };
  if (st === 'rec' || st === 'dub') return { ...base, at: 'layer' };
  if (!taken) return { ...base, at: 'empty', n: (tempo.countBars || 0) * (tempo.beats || 4), bars };
  return goes ? { ...base, at: 'play' } : { ...base, at: 'stop', cmd: 'playAll' };
}
// ---- the presets, a page at a time
export const PER = 12;
export function pageOf(list, page) { const pages = Math.max(1, Math.ceil(list.length / PER)), at = Math.max(0, Math.min(pages - 1, page)); return { pages, at, items: list.slice(at * PER, (at + 1) * PER) }; }
