// Ear training for the Study page: questions to answer by ear, in four exercises and three levels each.
//   intervals  two notes (up, down or together): which interval?
//   chords     one chord: which kind (major, minor, diminished, augmented, the tetrads)?
//   degrees    a cadence sets the key (I–IV–V–I), then one chord of the key: which degree?
//   over       a chord, then one note of its scale over it: which one (1, 3, 5, 7, 9, 11, 13)? Each one feels
//              different over the chord (melody.js): the root rests, the 7th leans on, the 9th floats.
//   echo       a cadence, then one to three notes of the key: play them back on the guitar (heard over USB).
// Each question carries the notes to play (keys.js events) and its answer; `alternative` gives the notes of another
// answer, to compare what was heard with what was chosen. Plain functions, no DOM: tests/js/study.mjs checks them.
import { fieldChords, scaleOf } from './harmony.js?v=1.14.0';
import { voicing, voicings, chordEvents } from './keys.js?v=1.14.0';
import { FEEL } from './melody.js?v=1.14.0';

const mod = (n, m) => ((n % m) + m) % m;
export const EXERCISES = ['intervals', 'chords', 'degrees', 'over', 'echo'];
/** The twelve intervals in semitones, with a melody that starts with each one (heard rising), when there is a well-known one. */
export const INTERVALS = [
  { st: 1, name: 'Minor 2nd', song: 'Jaws' }, { st: 2, name: 'Major 2nd', song: 'Happy Birthday ("hap-py BIRTH-")' },
  { st: 3, name: 'Minor 3rd', song: 'Smoke on the Water (the first two notes)' }, { st: 4, name: 'Major 3rd', song: 'When the Saints Go Marching In' },
  { st: 5, name: 'Perfect 4th', song: 'Here Comes the Bride' }, { st: 6, name: 'Tritone', song: 'The Simpsons' },
  { st: 7, name: 'Perfect 5th', song: 'Twinkle, Twinkle, Little Star' }, { st: 8, name: 'Minor 6th', song: '' },
  { st: 9, name: 'Major 6th', song: 'My Bonnie Lies over the Ocean' }, { st: 10, name: 'Minor 7th', song: 'Star Trek (the original theme)' },
  { st: 11, name: 'Major 7th', song: '' }, { st: 12, name: 'Octave', song: 'Somewhere over the Rainbow' },
];
export const CHORD_TYPES = {
  maj: { iv: [0, 4, 7], name: 'Major' }, min: { iv: [0, 3, 7], name: 'Minor' }, dim: { iv: [0, 3, 6], name: 'Diminished' }, aug: { iv: [0, 4, 8], name: 'Augmented' },
  '7M': { iv: [0, 4, 7, 11], name: 'Major 7th (7M)' }, 7: { iv: [0, 4, 7, 10], name: 'Dominant 7th (7)' }, m7: { iv: [0, 3, 7, 10], name: 'Minor 7th (m7)' }, 'm7(b5)': { iv: [0, 3, 6, 10], name: 'Half-diminished (m7(b5))' },
};
export const LEVELS = {
  intervals: [[4, 7, 12], [2, 3, 4, 5, 7, 9, 12], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
  chords: [['maj', 'min'], ['maj', 'min', 'dim', 'aug'], ['maj', 'min', '7M', '7', 'm7', 'm7(b5)']],
  degrees: [[0, 3, 4], [0, 1, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]],
  over: [['1', '3', '5'], ['1', '3', '5', '7', '9'], ['1', '3', '5', '7', '9', '11', '13']],
  echo: [{ n: 1, pool: [0, 2, 4] }, { n: 2, pool: [0, 1, 2, 3, 4, 5, 6] }, { n: 3, pool: [0, 1, 2, 3, 4, 5, 6] }],
};
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
// Note over a chord: the chords of each level and the scale of each (major: Ionian; minor: Dorian; dominant: Mixolydian).
const OVER_CHORDS = [['maj', 'min'], ['7M', 'm7'], ['7M', 'm7', '7']];
const OVER_SCALE = { maj: MAJOR, '7M': MAJOR, min: [0, 2, 3, 5, 7, 9, 10], m7: [0, 2, 3, 5, 7, 9, 10], 7: [0, 2, 4, 5, 7, 9, 10] };
const OVER_K = { 1: 0, 9: 1, 3: 2, 11: 3, 5: 4, 13: 5, 7: 6 };
function overNotes(root, type, deg) {
  const chord = CHORD_TYPES[type].iv.map(i => root + i), top = Math.max(...chord), st = OVER_SCALE[type][OVER_K[deg]];
  const note = root + st + 12 * Math.ceil((top + 1 - (root + st)) / 12);   // above the chord, so it is heard as a melody
  return { notes: [note, ...chord], note, events: [...chordEvents({ notes: chord, bass: root - 12 }, 0, 2.8, 0.7), { at: 0.75, midi: note, dur: 2, kind: 'lead' }] };
}
/** The interval a degree is over a chord type: "b3" over a minor chord, "b7" over a dominant. */
function overName(type, deg) {
  const k = OVER_K[deg], d = OVER_SCALE[type][k] - MAJOR[k];
  return (d < 0 ? 'b' : d > 0 ? '#' : '') + deg;
}
/** What the answer of a note-over-a-chord question feels like over its chord (English). */
export function overFeel(q) {
  const major = q.type === 'maj' || q.type === '7M' || q.type === '7';
  return { 1: FEEL.rest, 3: FEEL.third, 5: FEEL.fifth, 7: q.type === '7M' ? FEEL.lead : FEEL.seventh, 9: FEEL.color, 11: major ? FEEL.avoid : FEEL.color, 13: FEEL.color }[q.answer];
}
const CADENCE = [0, 3, 4, 0], BEAT = 0.75;

/** The cadence that sets the key (I–IV–V–I, piano and bass), from 0 s; returns { events, end (s), last (the I's notes) }. */
function cadence(tonic) {
  const chords = fieldChords(tonic, 'major', false), vo = voicings(CADENCE.map(d => chords[d]));
  return { events: vo.flatMap((v, i) => chordEvents(v, i * BEAT, BEAT - 0.08, 0.8)), end: CADENCE.length * BEAT + 0.45, last: vo[vo.length - 1].notes };
}
function intervalNotes(low, st, dir) {
  const a = dir === 'down' ? low + st : low, b = dir === 'down' ? low : low + st;
  return { notes: [a, b], events: dir === 'together' ? [{ at: 0, midi: a, dur: 1.5, kind: 'keys' }, { at: 0, midi: b, dur: 1.5, kind: 'keys' }] : [{ at: 0, midi: a, dur: 0.75, kind: 'keys' }, { at: 0.85, midi: b, dur: 1.2, kind: 'keys' }] };
}
function chordNotes(root, type) {
  const notes = CHORD_TYPES[type].iv.map(i => root + i);
  return { notes, events: chordEvents({ notes, bass: root - 12 }, 0, 1.6) };
}
function degreeNotes(tonic, d) {
  const c = cadence(tonic), chord = fieldChords(tonic, 'major', false)[d], v = voicing(chord.tones.map(t => t.pc), chord.root.pc, c.last);
  return { notes: v.notes, events: [...c.events, ...chordEvents(v, c.end, 1.6)] };
}

/**
 * A new question: { kind, level, answer, choices, notes (to show on the keyboard), events (to play), ... }.
 * opts: { dir: 'up' | 'down' | 'together' | 'mixed' (intervals), tonic: 0..11 or null for any key (degrees, echo) }.
 */
export function question(kind, level = 1, opts = {}, rnd = Math.random) {
  const pick = a => a[Math.floor(rnd() * a.length)], lv = Math.max(1, Math.min(3, level | 0)) - 1;
  const tonic = Number.isInteger(opts.tonic) ? mod(opts.tonic, 12) : Math.floor(rnd() * 12);
  if (kind === 'chords') {
    const choices = LEVELS.chords[lv], type = pick(choices), root = 48 + Math.floor(rnd() * 12);
    return { kind, level: lv + 1, answer: type, choices, root, ...chordNotes(root, type) };
  }
  if (kind === 'over') {
    const choices = LEVELS.over[lv], deg = pick(choices), type = pick(OVER_CHORDS[lv]), root = 48 + Math.floor(rnd() * 12);
    return { kind, level: lv + 1, answer: deg, choices, root, type, ...overNotes(root, type, deg) };
  }
  if (kind === 'degrees') {
    const choices = LEVELS.degrees[lv], d = pick(choices);
    return { kind, level: lv + 1, answer: d, choices, tonic, labels: fieldChords(tonic, 'major', false).map(c => c.label), ...degreeNotes(tonic, d) };
  }
  if (kind === 'echo') {
    const { n, pool } = LEVELS.echo[lv], degs = [];
    while (degs.length < n) { const d = pick(pool); if (d !== degs[degs.length - 1] || pool.length < 2) degs.push(d); }
    const home = 52 + mod(tonic - 52, 12), notes = degs.map(d => home + MAJOR[d]), c = cadence(tonic), scale = scaleOf(tonic, 'major');
    const events = [...c.events, ...notes.map((m, i) => ({ at: c.end + 0.2 + i * 0.75, midi: m, dur: 0.6, kind: 'keys' }))];
    return { kind, level: lv + 1, answer: notes.map(m => mod(m, 12)), names: degs.map(d => scale[d].name), degrees: degs, tonic, notes, events, choices: [] };
  }
  const choices = LEVELS.intervals[lv], st = pick(choices), dir = opts.dir === 'mixed' || !opts.dir ? (opts.dir === 'mixed' ? pick(['up', 'down', 'together']) : 'up') : opts.dir;
  const low = dir === 'down' ? 52 + Math.floor(rnd() * 8) : 50 + Math.floor(rnd() * 10);
  return { kind: 'intervals', level: lv + 1, answer: st, choices, dir, low, ...intervalNotes(low, st, dir) };
}
/** The notes of another answer to the same question, to compare: { notes, events }. */
export function alternative(q, choice) {
  if (q.kind === 'intervals') return intervalNotes(q.low, choice, q.dir);
  if (q.kind === 'chords') return chordNotes(q.root, choice);
  if (q.kind === 'degrees') return degreeNotes(q.tonic, choice);
  if (q.kind === 'over') return overNotes(q.root, q.type, choice);
  return { notes: q.notes, events: q.events };
}
export const check = (q, a) => a === q.answer;
/** Notes played back (MIDI, in order) against an echo question: { done, ok, wrong (index of the first wrong note or -1) }. */
export function checkEcho(q, heard) {
  for (let i = 0; i < heard.length && i < q.answer.length; i++) if (mod(heard[i], 12) !== q.answer[i]) return { done: true, ok: false, wrong: i };
  return heard.length >= q.answer.length ? { done: true, ok: true, wrong: -1 } : { done: false, ok: false, wrong: -1 };
}
/** The name of an answer, as the page shows it. */
export function answerName(q, a) {
  if (q.kind === 'intervals') return INTERVALS[a - 1].name;
  if (q.kind === 'chords') return CHORD_TYPES[a].name;
  if (q.kind === 'degrees') return q.labels[a];
  if (q.kind === 'over') return overName(q.type, a);
  return '';
}

/**
 * Notes heard one after the other in a stream of pitch readings (MIDI numbers, or null for silence), e.g. every 40 ms:
 * a note counts once it has held for `hold` readings, and the same note again only after a silence or another note.
 */
export class NoteFollower {
  constructor(hold = 3) { this.hold = hold; this.cand = null; this.count = 0; this.last = null; }
  push(midi) {
    if (midi === null) { this.cand = null; this.count = 0; this.last = null; return null; }
    if (midi !== this.cand) { this.cand = midi; this.count = 1; } else this.count++;
    if (this.count === this.hold && midi !== this.last) { this.last = midi; return midi; }
    return null;
  }
}
