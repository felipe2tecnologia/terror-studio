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
export function note(letter, pc) {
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

// ---- Embellishments and inversions
// The tensions of a chord are the notes of its scale on the 2nd, 4th and 6th letters from the root (9, 11, 13). One a
// half step above a chord tone clashes with it and is avoided (the 11 of a major chord, the b9 and b13 of a Phrygian
// minor); a dominant keeps the b9 and b13 (they lead to the chord that follows) and only avoids the 11 over its 3rd.
const TENSION_IV = new Set(['9', 'b9', '#9', '11', '#11', '13', 'b13', '2', '4', '6']);
const ORDINAL = { '1': 'root', '3': '3rd', b3: '3rd', '5': '5th', b5: '5th', '7': '7th', b7: '7th' };
function kind(chord) {
  const iv = k => chord.scale.notes[k].iv, third = iv(2), fifth = iv(4), seventh = iv(6);
  if (third === '3') return seventh === '7' ? 'maj' : 'dom';
  return fifth === 'b5' ? 'hdim' : 'min';
}
const TETRAD_NAME = { maj: '7M', dom: '7', min: 'm7', hdim: 'm7(b5)' };
/** The 9, 11 and 13 of the chord's scale: [{ k (letter from the root), note, avoid: null or why (English) }]. */
export function tensions(chord) {
  const notes = chord.scale.notes, chordTones = [0, 2, 4, 6].map(k => notes[k]), dom = kind(chord) === 'dom';
  return [1, 3, 5].map(k => {
    const n = notes[k], below = chordTones.find(t => mod(n.pc - t.pc, 12) === 1);
    const avoid = below && !(dom && (below.iv === '1' || below.iv === '5')) ? `a half step above the ${ORDINAL[below.iv]}` : null;
    return { k, note: n, avoid };
  });
}
// The embellished chords, as letters of the chord's scale (0 root, 2 3rd, 4 5th, 6 7th, 1 9th, 3 11th, 5 13th; 9: the
// blue #9 of a blues dominant). sus: the 2nd or 4th takes the 3rd's place, so it may be an avoided tension. when: the
// interval the chord needs (C6 needs a natural 13).
const VARIANTS = [
  { ks: [0, 2, 4, 6], kinds: 'maj dom min hdim', name: q => q.tetrad },
  { ks: [0, 2, 4, 1], kinds: 'maj min', when: t => t[1] === '9', name: q => `${q.m}(add9)` },
  { ks: [0, 2, 4, 5], kinds: 'maj min', when: t => t[5] === '13', name: q => `${q.m}6`, six: true },
  { ks: [0, 2, 4, 5, 1], kinds: 'maj min', when: t => t[5] === '13' && t[1] === '9', name: q => `${q.m}6(9)`, six: true },
  { ks: [0, 1, 4], kinds: 'maj min', sus: true, when: t => t[1] === '9', name: () => 'sus2' },
  { ks: [0, 3, 4], kinds: 'maj min dom', sus: true, when: t => t[3] === '11', name: () => 'sus4' },
  { ks: [0, 2, 4, 6, 1], kinds: 'maj dom min', name: (q, t) => q.with(t[1]) },
  { ks: [0, 2, 4, 6, 3], kinds: 'maj min hdim', name: (q, t) => q.with(t[3]) },
  { ks: [0, 2, 4, 6, 5], kinds: 'dom hdim', name: (q, t) => q.with(t[5]) },
  { ks: [0, 2, 4, 6, 1, 5], kinds: 'dom', name: (q, t) => q.with(`${t[1]},${t[5]}`) },
  { ks: [0, 2, 4, 6, 1, 3], kinds: 'min', name: (q, t) => q.with(`${t[1]},${t[3]}`) },
  { ks: [0, 3, 4, 6], kinds: 'dom', sus: true, when: t => t[3] === '11', name: () => '7sus4' },
  { ks: [0, 2, 4, 6, 9], kinds: 'dom', blues: true, name: q => q.with('#9') },
];
const INVERSIONS = [1, 2, 3];
/** The roman part of the chord's label ("bVII" of "bVII7"). */
const roman = chord => chord.label.slice(0, chord.label.length - chord.quality.length);
/**
 * The chord changed by a variation id: an embellishment ("0.2.4.6.1", its letters) or an inversion ("/1" 3rd in the
 * bass, "/2" 5th, "/3" 7th). '' or an id that does not fit the chord gives the chord itself. The result is a chord like
 * chordOf's, with its own name, label, tones (the added notes as 9, 11, 13; a 6th chord's 13 as 6; a sus 2 or 4),
 * v (the id) and, for an inversion, bass (the note in the bass).
 */
export function vary(chord, v) {
  if (!v) return chord;
  if (v[0] === '/') {
    const n = Number(v.slice(1)), bass = chord.tones[n];
    if (!INVERSIONS.includes(n) || !bass) return chord;
    return { ...chord, v, bass, name: `${chord.name}/${bass.name}`, label: `${chord.label}/${bass.iv.replace(/^b/, '')}` };
  }
  return variations(chord).find(x => x.v === v)?.chord || chord;
}
/**
 * Every embellishment the chord's scale allows (with the notes it adds) and its inversions:
 * [{ v, kind: 'color' | 'inversion', chord, adds: [notes added], bass?: the note in the bass }].
 */
export function variations(chord) {
  const k0 = kind(chord), t = {}, free = new Set();
  for (const x of tensions(chord)) { t[x.k] = x.note.iv; if (!x.avoid) free.add(x.k); }
  const blues = k0 === 'dom' && chord.asked && !chord.borrowed && chord.scale.mode === 'Mixolydian' && (chord.d === 0 || chord.d === 3);
  const m = k0 === 'min' || k0 === 'hdim' ? 'm' : '', q = { m, tetrad: TETRAD_NAME[k0], with: x => `${TETRAD_NAME[k0]}(${x})` };
  const base = chord.tones.map(n => n.pc).join(), out = [];
  for (const x of VARIANTS) {
    if (!x.kinds.split(' ').includes(k0) || (x.blues && !blues) || (x.when && !x.when(t))) continue;
    if (x.ks.some(k => (k === 1 || k === 3 || k === 5) && !free.has(k) && !(x.sus && k !== 5))) continue;
    const named = n => (x.six && n.iv === '13' ? { ...n, iv: '6' } : x.sus && n.iv === '9' ? { ...n, iv: '2' } : x.sus && n.iv === '11' ? { ...n, iv: '4' } : n);
    // The blue #9, written as the minor 3rd (G in E7(#9)), as a guitarist reads it.
    const at = k => (k === 9 ? { ...note(chord.root.letter + 2, chord.root.pc + 3), iv: '#9' } : chord.scale.notes[k]);
    const tones = x.ks.map(k => named(at(k)));
    if (tones.map(n => n.pc).join() === base) continue;   // the chord itself (the tetrad in tetrad mode)
    const suffix = x.name(q, t), quality = x.sus ? suffix : suffix;
    const v = x.ks.join('.');
    out.push({ v, kind: 'color', adds: tones.filter(n => !chord.tones.some(c => c.pc === n.pc)),
      chord: { ...chord, v, name: chord.root.name + suffix, quality, label: roman(chord) + suffix, tones } });
  }
  for (const n of INVERSIONS) { const c = vary(chord, `/${n}`); if (c !== chord) out.push({ v: c.v, kind: 'inversion', chord: c, adds: [], bass: c.bass }); }
  return out;
}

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

/** Standard tuning, low E to high E, as pitch classes; the bass's four strings, E A D G. */
export const TUNING = [4, 9, 2, 7, 11, 4];
export const BASS_TUNING = [4, 9, 2, 7];
/**
 * Where the chord falls on the neck, frets 0..frets on the strings of `tuning` (a guitar's six by default): every
 * note of its scale, with role 'root', 'chord' (the arpeggio) or 'scale', its name in the key and its interval from
 * the chord's root.
 */
export function neck(chord, frets = 15, tuning = TUNING) {
  const out = [], arp = new Set(chord.tones.map(n => n.pc));
  for (let s = 0; s < tuning.length; s++) for (let f = 0; f <= frets; f++) {
    const pc = mod(tuning[s] + f, 12), n = chord.scale.notes.find(x => x.pc === pc) || chord.tones.find(x => x.pc === pc);
    if (!n) continue;
    const t = chord.tones.find(x => x.pc === pc), m = t || n;   // a 6th chord's 13 is its 6
    out.push({ string: s, fret: f, pc, name: m.name, iv: m.iv, role: pc === chord.root.pc ? 'root' : arp.has(pc) ? (TENSION_IV.has(m.iv) ? 'tension' : 'chord') : 'scale' });
  }
  return out;
}

/** "x32010", or "8-10-10-9-8-8" when a fret has two digits: the frets from the low E to the high E, x = muted. */
export function shapeName(frets) {
  const s = frets.map(f => (f < 0 ? 'x' : String(f)));
  return frets.some(f => f >= 10) ? s.join('-') : s.join('');
}
/**
 * Ways to play the chord (standard tuning, frets 0..frets). Each one has the root (an inversion: its bass) in the bass
 * on the 6th, 5th or 4th string, every note of the chord (one of four notes or more may leave out a perfect 5th), at least four strings, at most one muted
 * string between the sounding ones, a hand span of four frets and at most four fingers (a barre is one). The best one of
 * each region of the neck, from low to high: for C major the open C and the A, G, E and D shapes.
 * Each: { frets: low E..high E (-1 muted), pos (lowest fret pressed; 0 with open strings), name ("x32010"),
 * notes: [{ string, fret, pc, name, iv, role: 'root' | 'chord' | 'tension' }] }.
 */
export function shapes(chord, frets = 15, max = 6) {
  const tones = chord.tones, root = chord.root.pc, pcs = new Set(tones.map(n => n.pc)), low = (chord.bass || chord.root).pc;
  const fifth = tones.find(n => n.iv === '5'), five = tones.length >= 4 && fifth && fifth.pc !== low ? fifth.pc : -1;
  const found = [];
  const check = (f, bass) => {
    let top = -1, sounding = 0, inner = 0;
    for (let s = 0; s < 6; s++) if (f[s] >= 0) { top = s; sounding++; }
    if (sounding < 4) return;
    for (let s = bass; s < top; s++) if (f[s] < 0) inner++;
    if (inner > 1) return;
    const have = new Set(); for (let s = 0; s < 6; s++) if (f[s] >= 0) have.add(mod(TUNING[s] + f[s], 12));
    for (const pc of pcs) if (!have.has(pc) && pc !== five) return;
    const pressed = []; for (let s = 0; s < 6; s++) if (f[s] > 0) pressed.push(s);
    let lo = 0, hi = 0, fingers = 0;
    if (pressed.length) {
      lo = Math.min(...pressed.map(s => f[s])); hi = Math.max(...pressed.map(s => f[s]));
      if (hi - lo > 3) return;
      const atLo = pressed.filter(s => f[s] === lo);
      // A barre: one finger across the lowest fret, from its lowest string to its highest, nothing open or muted under it.
      let barre = atLo.length >= 2;
      if (barre) for (let s = atLo[0]; s <= atLo[atLo.length - 1]; s++) if (f[s] < lo) { barre = false; break; }
      fingers = barre ? 1 + pressed.length - atLo.length : pressed.length;
      if (fingers > 4) return;
    }
    const opens = f.filter(x => x === 0).length;
    if (opens && hi > 4) return;                    // open strings with a hand past the 4th fret: not a usual way to play it
    const score = sounding * 10 - inner * 6 - Math.max(0, fingers - 3) * 2 + (hi <= 4 ? opens * 2 : 0) + (have.has(five) ? 1 : 0);
    found.push({ frets: f.slice(), pos: opens ? 0 : lo, score });
  };
  for (let bass = 0; bass <= 2; bass++) for (let fb = 0; fb <= frets; fb++) {
    if (mod(TUNING[bass] + fb, 12) !== low) continue;
    const f = [-1, -1, -1, -1, -1, -1]; f[bass] = fb;
    const options = s => {
      const o = [-1];
      for (let x = fb <= 5 ? 0 : Math.max(1, fb - 3); x <= Math.min(frets, fb + 3); x++) if ((x === 0 || x >= fb - 3) && pcs.has(mod(TUNING[s] + x, 12))) o.push(x);
      return o;
    };
    const walk = s => { if (s === 6) { check(f, bass); return; } for (const x of options(s)) { f[s] = x; walk(s + 1); } f[s] = -1; };
    walk(bass + 1);
  }
  found.sort((a, b) => b.score - a.score || a.pos - b.pos);
  const pick = [];
  for (const v of found) { if (pick.length >= max) break; if (!pick.some(p => Math.abs(p.pos - v.pos) < 2)) pick.push(v); }
  pick.sort((a, b) => a.pos - b.pos);
  return pick.map(v => ({
    frets: v.frets, pos: v.pos, name: shapeName(v.frets),
    notes: v.frets.flatMap((fr, s) => {
      if (fr < 0) return [];
      const pc = mod(TUNING[s] + fr, 12), n = tones.find(x => x.pc === pc);
      return [{ string: s, fret: fr, pc, name: n.name, iv: n.iv, role: pc === root ? 'root' : TENSION_IV.has(n.iv) ? 'tension' : 'chord' }];
    }),
  }));
}
/** The shape of `list` the hand reaches with least movement from the frets `from` (another chord's shape). */
export function nearestShape(list, from) {
  if (!from || !list.length) return 0;
  const centre = f => { const p = f.filter(x => x > 0); return p.length ? p.reduce((a, b) => a + b, 0) / p.length : 0; };
  const cost = f => Math.abs(centre(f) - centre(from)) + 0.25 * f.filter((x, s) => (x < 0) !== (from[s] < 0)).length;
  let best = 0; list.forEach((v, i) => { if (cost(v.frets) < cost(list[best].frets)) best = i; });
  return best;
}

// What usually comes next, by the degree of the chord now (functional harmony: tonic, subdominant, dominant), with the
// reason shown to the player. Strong: the classic move.
export const REASONS = {
  home: 'Resolves home', back: 'Back to the tonic', deceptive: 'Deceptive cadence', prep: 'Prepares the V', plagal: 'Plagal: back home',
  fifth: 'Down a fifth', away: 'Moves away from home', tension: 'Builds tension', relative: 'Relative minor', step: 'One step up',
  borrowed: 'Borrowed from the minor', rock: 'Rock turnaround',
};
const N = (d, why, strong = false, extra = {}) => ({ spec: { d, ...extra }, why, strong });
const V7 = { q: '7' }, MINOR = { from: 'minor' };
const NEXT = {
  major: [
    [N(3, 'away', true), N(4, 'tension', true), N(5, 'relative'), N(1, 'prep'), N(6, 'borrowed', false, MINOR)],
    [N(4, 'prep', true), N(2, 'step'), N(6, 'tension')],
    [N(5, 'fifth', true), N(3, 'step'), N(1, 'prep')],
    [N(4, 'tension', true), N(0, 'plagal', true), N(1, 'prep'), N(6, 'borrowed', false, MINOR)],
    [N(0, 'home', true), N(5, 'deceptive'), N(3, 'rock')],
    [N(1, 'fifth', true), N(3, 'away'), N(4, 'tension')],
    [N(0, 'home', true), N(2, 'fifth')],
  ],
  minor: [
    [N(3, 'away', true), N(4, 'tension', true, V7), N(5, 'away'), N(6, 'step'), N(1, 'prep')],
    [N(4, 'prep', true, V7), N(2, 'step')],
    [N(5, 'fifth', true), N(3, 'step'), N(6, 'away')],
    [N(4, 'tension', true, V7), N(0, 'plagal'), N(6, 'fifth')],
    [N(0, 'home', true), N(5, 'deceptive')],
    [N(6, 'step', true), N(4, 'tension', false, V7), N(0, 'back')],
    [N(0, 'home', true), N(2, 'fifth'), N(5, 'away')],
  ],
};
// In a major key, the chords borrowed from the minor: bVI climbs to bVII, bVII comes home to the I.
const BORROWED = { 5: [N(6, 'step', true, MINOR), N(4, 'tension')], 6: [N(0, 'home', true), N(3, 'away')] };
/** The chords that usually follow `spec` in the key: [{ spec, chord, why (English), strong }]. */
export function nextChords(tonic, field, spec, tetrad = true) {
  const list = spec.from && spec.from !== field ? BORROWED[spec.d] || [N(0, 'home', true)] : NEXT[field][spec.d];
  return list.map(x => ({ spec: x.spec, chord: chordOf(tonic, field, x.spec, tetrad), why: REASONS[x.why], strong: x.strong }));
}
