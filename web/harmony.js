// Harmony for the Harmony page and the looper's chord guide: the major and natural minor fields in the 12 keys, their
// triads and tetrads in Brazilian chord notation (C7M, Am7, Bm7(b5), B°), the degree labels (I7M, IIm7, bVII7), a
// short library of progressions, the scale that goes with each chord and where its notes fall on a guitar neck.
// Everything is spelled by letter (F# major has E#, Eb minor has Cb), so a note keeps one name in a key.
// Plain functions, no DOM: tests/js/harmony.mjs checks them.

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const mod = (n, m) => ((n % m) + m) % m;

/** The two fields of this first version: the major scale and the natural minor (aeolian). */
export const FIELDS = {
  major: { steps: MAJOR, names: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], func: ['T', 'S', 'T', 'S', 'D', 'T', 'D'] },
  minor: { steps: [0, 2, 3, 5, 7, 8, 10], names: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'], func: ['T', 'S', 'T', 'S', 'D', 'S', 'S'] },
};
/** One fixed colour per degree, the same in every key: the I is always gold, the V always red. */
export const DEGREE_COLORS = ['#ffcf3f', '#3fc7ff', '#b18cff', '#3fe08a', '#ff5a5f', '#ff9a3c', '#ff6fd8'];

// Chord qualities from the stacked intervals (semitones from the root to the 3rd, 5th and 7th).
const TRIAD = { '4,7': '', '3,7': 'm', '3,6': '°', '4,8': '+' };
const TETRAD = { '4,7,11': '7M', '3,7,10': 'm7', '4,7,10': '7', '3,6,10': 'm7(b5)', '3,6,9': '°', '3,7,11': 'm(7M)', '4,8,11': '7M(#5)' };
// A quality a progression asks for, whatever the field gives: the blues' dominants, the V of the harmonic minor.
const ASKED = { '7': [4, 7, 10], m7: [3, 7, 10], '7M': [4, 7, 11], 'm7(b5)': [3, 6, 10] };
// The scale for an asked chord (from its root), except the V7 of a minor key: the 5th mode of the harmonic minor.
const MODES = {
  Ionian: [0, 2, 4, 5, 7, 9, 11], Dorian: [0, 2, 3, 5, 7, 9, 10], Phrygian: [0, 1, 3, 5, 7, 8, 10], Lydian: [0, 2, 4, 6, 7, 9, 11],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10], Aeolian: [0, 2, 3, 5, 7, 8, 10], Locrian: [0, 1, 3, 5, 6, 8, 10], 'Phrygian dominant': [0, 1, 4, 5, 7, 8, 10],
};
const MODE_OF_ASKED = { '7': 'Mixolydian', m7: 'Dorian', '7M': 'Ionian', 'm7(b5)': 'Locrian' };
const MODE_ORDER = ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'];

/** A spelled note: letter index (0 = C), pitch class and its name ("F#", "Bb", "E#", "F##"). */
function note(letter, pc) {
  letter = mod(letter, 7); pc = mod(pc, 12);
  const acc = mod(pc - LETTER_PC[letter] + 6, 12) - 6;   // -2..+2 in a sane key
  return { letter, pc, name: LETTERS[letter] + (acc > 0 ? '#'.repeat(acc) : 'b'.repeat(-acc)) };
}
function parse(name) {
  const letter = LETTERS.indexOf(name[0]), acc = [...name.slice(1)].reduce((a, c) => a + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0);
  return note(letter, LETTER_PC[letter] + acc);
}
/** Seven notes from a root, one per letter, with the given intervals. */
function spell(root, steps) { return steps.map((s, k) => note(root.letter + k, root.pc + s)); }

/** The key's name as written: "F#" major, "G#" minor (the spelling with fewer accidentals). */
export function keyName(tonic, field) { return FIELDS[field].names[mod(tonic, 12)]; }
/** The scale of a field in a key: seven spelled notes from the tonic. */
export function scaleOf(tonic, field) { return spell(parse(keyName(tonic, field)), FIELDS[field].steps); }

// Interval names from the root: chord tones as 3, b3, 5, b5, #5, 7, b7; the others as tensions 9, 11, 13.
const IV_CHORD = ['1', '3', '5', '7'], IV_TENSION = ['9', '11', '13'];
function intervalName(k, semis) {
  const want = MAJOR[k], d = mod(semis - want + 6, 12) - 6;
  const acc = d > 0 ? '#'.repeat(d) : 'b'.repeat(-d);
  return acc + (k % 2 === 0 ? IV_CHORD[k / 2] : IV_TENSION[(k - 1) / 2]);
}

/**
 * One chord of a key. spec: { d: degree 0..6, from?: 'major' | 'minor' (a chord borrowed from the parallel field),
 * q?: a quality the progression asks for ('7', 'm7', '7M', 'm7(b5)') }. tetrad: four notes or three.
 * Returns { d, root, name, quality, label, func, color, tones (the arpeggio shown), scale { mode, notes } }.
 */
export function chordOf(tonic, field, spec, tetrad = true) {
  const from = spec.from || field, parent = scaleOf(tonic, from), root = parent[spec.d];
  const stacked = [0, 2, 4, 6].map(k => parent[(spec.d + k) % 7]);
  const semis = stacked.map(n => mod(n.pc - root.pc, 12));
  let four = stacked, quality4 = TETRAD[semis.slice(1).join(',')], quality3 = TRIAD[semis.slice(1, 3).join(',')];
  let mode = MODE_ORDER[mod(MODE_ORDER.indexOf(from === 'major' ? 'Ionian' : 'Aeolian') + spec.d, 7)], scale = spell(root, MODES[mode]);
  if (spec.q) {
    const iv = ASKED[spec.q];
    four = [root, ...iv.map((s, k) => note(root.letter + 2 * (k + 1), root.pc + s))];
    quality4 = spec.q; quality3 = TRIAD[iv.slice(0, 2).join(',')];
    // The V7 of a minor key: its scale is the harmonic minor from the V (E F G# A B C D in A minor).
    mode = spec.q === '7' && spec.d === 4 && from === 'minor' ? 'Phrygian dominant' : MODE_OF_ASKED[spec.q];
    scale = spell(root, MODES[mode]);
  }
  const quality = tetrad ? quality4 : quality3, tones = tetrad ? four : four.slice(0, 3);
  // The degree label counts from the tonic's major scale: a lowered degree carries a b (bIII, bVI, bVII).
  const shift = mod(mod(root.pc - tonic, 12) - MAJOR[spec.d] + 6, 12) - 6;
  const label = (shift < 0 ? 'b'.repeat(-shift) : '#'.repeat(shift)) + ROMAN[spec.d] + quality;
  const named = n => ({ ...n, iv: intervalName(mod(n.letter - root.letter, 7), mod(n.pc - root.pc, 12)) });
  return {
    d: spec.d, root, name: root.name + quality, quality, label, func: FIELDS[from].func[spec.d] + (from !== field ? '*' : ''),
    color: DEGREE_COLORS[spec.d], borrowed: from !== field, asked: !!spec.q,
    tones: tones.map(named), scale: { mode, notes: scale.map(named) },
  };
}
/** The seven chords of the field. */
export function fieldChords(tonic, field, tetrad = true) { return [0, 1, 2, 3, 4, 5, 6].map(d => chordOf(tonic, field, { d }, tetrad)); }

// Progressions, one chord a bar. `beat` names a ready beat of the looper's drum machine.
const B = (d, extra) => ({ d, ...extra });
const dom = d => B(d, { q: '7' }), fromMinor = d => B(d, { from: 'minor' });
export const PROGRESSIONS = {
  major: [
    { id: 'pop', name: 'Pop', beat: 'Pop', bars: [B(0), B(4), B(5), B(3)] },
    { id: 'pop6', name: 'Pop from the VIm', beat: 'Pop', bars: [B(5), B(3), B(0), B(4)] },
    { id: 'classic', name: 'Rock classic', beat: 'Rock', bars: [B(0), B(3), B(4), B(0)] },
    { id: 'iivi', name: 'II–V–I', beat: 'Bossa', bars: [B(1), B(4), B(0), B(0)] },
    { id: 'modal', name: 'Rock with borrowed chords', beat: 'Rock', bars: [B(0), fromMinor(6), fromMinor(5), fromMinor(6)] },
    { id: 'blues', name: '12-bar blues', beat: 'Blues shuffle', bars: [dom(0), dom(3), dom(0), dom(0), dom(3), dom(3), dom(0), dom(0), dom(4), dom(3), dom(0), dom(4)] },
  ],
  minor: [
    { id: 'andalusian', name: 'Andalusian cadence', beat: 'Rock', bars: [B(0), B(6), B(5), dom(4)] },
    { id: 'epic', name: 'Epic', beat: 'Rock', bars: [B(0), B(5), B(6), B(0)] },
    { id: 'aeolian', name: 'Aeolian vamp', beat: 'Rock', bars: [B(0), B(6), B(5), B(6)] },
    { id: 'cadence', name: 'Minor cadence', beat: 'Pop', bars: [B(0), B(3), dom(4), B(0)] },
    { id: 'iivim', name: 'Minor II–V–I', beat: 'Bossa', bars: [B(1), dom(4), B(0), B(0)] },
    { id: 'blues', name: 'Minor blues', beat: 'Slow blues', bars: [B(0), B(0), B(0), B(0), B(3), B(3), B(0), B(0), dom(5), dom(4), B(0), dom(4)] },
  ],
};
/** The chords of a progression in a key, one per bar. */
export function progressionChords(tonic, field, prog, tetrad = true) { return prog.bars.map(spec => chordOf(tonic, field, spec, tetrad)); }
/** "I–V–VIm–IV": the progression's degrees with no repeats in a row (a 12-bar blues reads I7–IV7–I7–…). */
export function progressionLabel(chords) { return chords.filter((c, i) => i === 0 || c.label !== chords[i - 1].label).map(c => c.label).join('–'); }

/** Standard tuning, low E to high E, as pitch classes. */
export const TUNING = [4, 9, 2, 7, 11, 4];
/**
 * Where the chord falls on the neck, frets 0..frets on six strings: every note of its scale, with role 'root',
 * 'chord' (the arpeggio) or 'scale', its name in the key and its interval from the chord's root.
 */
export function neck(chord, frets = 15) {
  const out = [], arp = new Set(chord.tones.map(n => n.pc));
  for (let s = 0; s < 6; s++) for (let f = 0; f <= frets; f++) {
    const pc = mod(TUNING[s] + f, 12), n = chord.scale.notes.find(x => x.pc === pc) || chord.tones.find(x => x.pc === pc);
    if (!n) continue;
    out.push({ string: s, fret: f, pc, name: n.name, iv: n.iv, role: pc === chord.root.pc ? 'root' : arp.has(pc) ? 'chord' : 'scale' });
  }
  return out;
}
