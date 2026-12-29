// What can be played over a chord and why, for the Harmony page's improvisation panel:
//   functionOf   what the chord does in the key (home, away, pull) and which of its notes make it do that.
//   scalesFor    the scales that fit over it, from the safest to the most tense: the chord's own mode, the pentatonics
//                from several of its notes, the blues, and the ones that leave the key on purpose (Lydian over a I7M,
//                altered over a V7 about to resolve…). The list looks at the chord that follows: a dominant that
//                resolves takes the altered scale, one that stays takes the Lydian dominant.
//   arpeggiosFor the chord's own arpeggio and the ones of other chords that fit over it (melody.js).
//   inversionsOf the chord with each of its notes in the bass, and where that bass goes in the next chord.
//   scaleLine    one idea over a progression, in eighths, each chord starting on a note of its own.
// Everything says why, in English (lang/ translates). Levels: 1 safe, 2 colour, 3 tension.
// Plain functions, no DOM: tests/js/improv.mjs checks them.
import { note, scaleOf, chordOf, vary } from './harmony.js?v=1.14.0';
import { feelings, superArpeggios } from './melody.js?v=1.14.0';
import { TPB, slotsOf } from './rhythm.js?v=1.14.0';

const mod = (n, m) => ((n % m) + m) % m;
export const LEVEL_NAMES = { 1: 'Safe', 2: 'Colour', 3: 'Tension' };

// ---- the scales: semitones from their root and the letter of each note (so they are spelled right)
const S = (name, steps, letters = [0, 1, 2, 3, 4, 5, 6]) => ({ name, steps, letters });
export const SCALES = {
  Ionian: S('Ionian', [0, 2, 4, 5, 7, 9, 11]), Dorian: S('Dorian', [0, 2, 3, 5, 7, 9, 10]), Phrygian: S('Phrygian', [0, 1, 3, 5, 7, 8, 10]),
  Lydian: S('Lydian', [0, 2, 4, 6, 7, 9, 11]), Mixolydian: S('Mixolydian', [0, 2, 4, 5, 7, 9, 10]), Aeolian: S('Aeolian', [0, 2, 3, 5, 7, 8, 10]),
  Locrian: S('Locrian', [0, 1, 3, 5, 6, 8, 10]), 'Phrygian dominant': S('Phrygian dominant', [0, 1, 4, 5, 7, 8, 10]),
  majPent: S('Major pentatonic', [0, 2, 4, 7, 9], [0, 1, 2, 4, 5]), minPent: S('Minor pentatonic', [0, 3, 5, 7, 10], [0, 2, 3, 4, 6]),
  blues: S('Blues scale', [0, 3, 5, 6, 7, 10], [0, 2, 3, 4, 4, 6]), majBlues: S('Major blues', [0, 2, 3, 4, 7, 9], [0, 1, 2, 2, 4, 5]),
  harmMin: S('Harmonic minor', [0, 2, 3, 5, 7, 8, 11]), melMin: S('Melodic minor', [0, 2, 3, 5, 7, 9, 11]),
  lydDom: S('Lydian dominant', [0, 2, 4, 6, 7, 9, 10]), altered: S('Altered', [0, 1, 3, 4, 6, 8, 10], [0, 1, 2, 2, 4, 5, 6]),
  mixB6: S('Mixolydian b6', [0, 2, 4, 5, 7, 8, 10]), locrian2: S('Locrian natural 2', [0, 2, 3, 5, 6, 8, 10]),
  halfWhole: S('Half-whole diminished', [0, 1, 3, 4, 6, 7, 9, 10], [0, 1, 2, 2, 4, 4, 5, 6]), whole: S('Whole tone', [0, 2, 4, 6, 8, 10], [0, 1, 2, 3, 5, 6]),
};

// ---- which ones over which chord. at: the scale's root above the chord's, [semitones, letters]
const R = (id, scale, lv, text, at = [0, 0]) => ({ id, scale, lv, text, at });
const PENT_SAFE = 'The major scale without its 4th and its 7th, the two notes that make half steps: nothing clashes. The safest start.';
const FROM_3RD = R('pent3', 'minPent', 1, 'The minor pentatonic from the 3rd: the shape you already know, and over this chord it becomes 3, 5, 6, 7 and 2.', [4, 2]);
const MIN_PENT = R('minpent', 'minPent', 1, 'The scale without the two notes that can clash: five notes, all safe. Where every solo starts.');
const MIN_PENT5 = R('pent5', 'minPent', 2, 'The minor pentatonic from the 5th: 5, b7, 1, 2 and 4. The same shape seven frets up, more open and modern.', [7, 4]);
const BLUES = R('blues', 'blues', 2, 'The minor pentatonic plus the b5, the other blue note: slide through it into the 5th.');
const MELODIC = R('mel', 'melMin', 3, 'The minor with the major 6th and 7th: elegant, for a minor chord where the song rests.');
const HALF_WHOLE = R('hw', 'halfWhole', 3, 'Half step, whole step, over and over: b2 and #2 (b9 and #9) for the tension, but with the natural 6 (13). Its shapes repeat every three frets.');
const WHOLE = R('whole', 'whole', 3, 'Only whole steps: the chord becomes a 7(#5) and floats, with no home. A few notes are enough.');
const ALTERED = R('altered', 'altered', 3, 'The melodic minor a half step up, started from this root: b2, #2, #4 and b6 (b9, #9, #11 and b13), every tension at once. Use it right before the chord resolves and land on a note of the next one.');
const MODE_WHY = {
  Ionian: 'The scale of the key started on this chord: every note is at home. Its 4th is a half step above the 3rd: pass through it.',
  Lydian: 'The scale of the key started on this chord: its 4th is raised, so no note clashes and you can rest on any of them.',
  Mixolydian: 'Major with a b7, the same as the chord: the scale made for it. Its 4th is a half step above the 3rd: pass through it.',
  'Phrygian dominant': 'The harmonic minor of the key started on the V: it has the major 3rd of the chord together with the b2 and the b6 (b9 and b13).',
  Dorian: 'Minor with a major 6th: no note clashes with the chord, so it is the freest of the minors.',
  Aeolian: 'The natural minor: all the notes of the key. Its b6 is a half step above the 5th: pass through it.',
  Phrygian: 'The scale of the key started on this chord: its b2 and b6 are a half step above notes of the chord. Dark: pass through them.',
  Locrian: 'The scale of the key started on this chord. Its b2 clashes with the root: pass through it.',
};
const LISTS = {
  Ionian: () => [R('majpent', 'majPent', 1, PENT_SAFE), FROM_3RD, 'mode',
    R('majblues', 'majBlues', 2, 'The major pentatonic with the b3 as a passing note into the 3rd: country, soul and gospel.'),
    R('lydian', 'Lydian', 2, 'It raises the 4th, so it stops clashing: brighter, it floats. One note outside the key.')],
  Lydian: () => [R('majpent', 'majPent', 1, PENT_SAFE), FROM_3RD, 'mode',
    R('pent9', 'majPent', 2, 'The major pentatonic a whole step up: 2, 3, #4, 6 and 7, all the Lydian colour in a simple shape.', [2, 1])],
  Mixolydian: c => [R('majpent', 'majPent', 1, 'The sweet side: the chord with the 2 and the 6 (9 and 13) and no clash. In the blues, the major voice.'), 'mode',
    R('minpent', 'minPent', 2, 'The minor over a major chord: its b3 rubs against the 3rd, and that rub is the blues.'), BLUES,
    R('majblues', 'majBlues', 2, 'The major pentatonic with the b3 as a passing note into the 3rd: country, soul and gospel.'),
    R('pent5', 'minPent', 2, 'The minor pentatonic from the 5th: 5, b7, 1, 2 and 4. Suspended, it softens the chord.', [7, 4]),
    ...(c.resolves ? [ALTERED] : [R('lyddom', 'lydDom', 2, 'The Mixolydian with the 4th raised, so nothing clashes: for a dominant that is not going to resolve.')]), HALF_WHOLE, WHOLE],
  'Phrygian dominant': () => ['mode', R('keypent', 'minPent', 2, 'The minor pentatonic of the key itself: it leans over this chord and is right again when the tonic comes.', [5, 3]),
    R('mixb6', 'mixB6', 2, 'The Mixolydian with a b6, the b13 (the melodic minor of the key, from its 5th): a softer pull into the minor.'), ALTERED, HALF_WHOLE, WHOLE],
  Dorian: () => [MIN_PENT, 'mode', MIN_PENT5, R('pent9', 'minPent', 2, 'The minor pentatonic a whole step up: 2, 4, 5, 6 and 1. The Dorian colour without the 3rd.', [2, 1]), BLUES, MELODIC],
  Aeolian: () => [MIN_PENT, 'mode', MIN_PENT5, BLUES, R('dorian', 'Dorian', 2, 'It raises the 6th, so it stops clashing: a brighter minor. One note outside the key.'),
    R('harm', 'harmMin', 3, 'The natural minor with the leading note: it points to home. Strong when the V7 comes before or after.'), MELODIC],
  Phrygian: () => [MIN_PENT, 'mode', BLUES, R('aeolian', 'Aeolian', 2, 'It raises the 2nd: the natural 2 (9) is softer. For when the song stays on this chord.')],
  Locrian: c => [R('pent4', 'minPent', 1, 'The minor pentatonic from the 4th: it leaves out the b2 (b9), the note that clashes here.', [5, 3]), 'mode',
    R('loc2', 'locrian2', 2, 'The Locrian with the 2nd raised: the natural 2 (9) does not clash and sounds like jazz.'),
    ...(c.minorTwo ? [R('harm', 'harmMin', 2, 'The harmonic minor of the key: keep it over this chord and over the V, and only change the note you land on.', [10, 6])] : [])],
};
const MIN_THIRD = { 0: '1', 1: 'b9', 2: '9', 3: 'b3', 4: '3', 5: '11', 6: 'b5', 7: '5', 8: 'b13', 9: '13', 10: 'b7', 11: '7' };
const MAJ_THIRD = { ...MIN_THIRD, 3: '#9', 6: '#11' };

/** A dominant that goes up a 4th (or the V of the key when nothing follows it) resolves. */
export function resolves(chord, next) { return next && next.root.pc !== chord.root.pc ? mod(next.root.pc - chord.root.pc, 12) === 5 : chord.d === 4 && !next; }
/**
 * The scales over `chord`, the safest first: [{ id (the same idea has the same id over every chord), root (name), name
 * (English), text (why), lv (LEVEL_NAMES), out (it leaves the chord's own scale), own (its formula from its own root),
 * notes: [{ pc, name, iv (over the chord), kind (melody.js FEEL_KINDS), out }] }].
 */
export function scalesFor(chord, { next = null, field = 'major' } = {}) {
  const mode = chord.scale.mode, make = LISTS[mode]; if (!make) return [];
  const list = make({ resolves: resolves(chord, next), minorTwo: field === 'minor' && chord.d === 1 && !chord.borrowed });
  return list.map(r => scaleOver(chord, r === 'mode' ? R('mode', mode, 2, MODE_WHY[mode]) : r)).sort((a, b) => a.lv - b.lv);
}
/** One scale over the chord, as scalesFor gives it. r: { id, scale (a key of SCALES), at ([semitones, letters] from the
 *  chord's root to the scale's), lv, text }. */
export function scaleOver(chord, r) {
  const feel = new Map(feelings(chord).map(f => [f.note.pc, f])), minor = chord.scale.notes[2].iv === 'b3', dom = !minor && chord.scale.notes[6].iv === 'b7';
  const sc = SCALES[r.scale], root = note(chord.root.letter + r.at[1], chord.root.pc + r.at[0]);
  const notes = sc.steps.map((st, i) => {
    const own = note(root.letter + sc.letters[i], root.pc + st), f = feel.get(own.pc), over = mod(own.pc - chord.root.pc, 12);
    if (f) return { pc: own.pc, name: f.note.name, iv: f.iv, kind: f.kind, out: false };
    const iv = r.scale === 'blues' && over === 6 ? 'b5' : (minor ? MIN_THIRD : MAJ_THIRD)[over];
    const kind = iv === '7' ? 'guide' : ['#9', 'b5', 'b9', 'b13'].includes(iv) || (dom && r.lv === 3) ? 'pull' : 'color';
    return { pc: own.pc, name: plain(own), iv, kind, out: true };
  });
  return { id: r.id, root: root.name, name: sc.name, text: r.text, lv: r.lv, out: notes.some(n => n.out), own: formula(sc), notes };
}
/** A note outside the key as it is read on the neck: B for Cb, F for E#, G for F##. */
const PLAIN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const plain = n => (/^(Cb|Fb|E#|B#)$|##|bb/.test(n.name) ? PLAIN[n.pc] : n.name);
/** "1 b3 4 5 b7": a scale from its own root. */
export function formula(sc) {
  const major = [0, 2, 4, 5, 7, 9, 11];
  return sc.steps.map((st, i) => { const l = sc.letters[i], d = st - major[l]; return (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d)) + (l + 1); }).join(' ');
}
/** The arpeggios over the chord: its own first, then the ones of other chords; the same shape as scalesFor's. */
export function arpeggiosFor(chord) {
  const kinds = new Map(feelings(chord).map(f => [f.note.pc, f])), four = [0, 2, 4, 6].map(k => chord.scale.notes[k]);
  const own = { id: 'own', name: chord.name, sound: chord.name, lv: 1, out: false, text: "The chord's own notes: all of them safe. Land on them on the strong beats and the harmony is heard without a band.",
    notes: (chord.tones.length > 3 ? four : four.slice(0, 3)).map(n => ({ pc: n.pc, name: n.name, iv: n.iv, kind: kinds.get(n.pc).kind, out: false })) };
  return [own, ...superArpeggios(chord).map(a => ({ ...a, lv: a.out ? 3 : 2 }))];
}

// ---- inversions
const INV_WHY = [
  'The root in the bass: the most stable, it says which chord it is. In a solo, the arpeggio from here sounds settled.',
  'The 3rd in the bass: lighter, it asks to walk on. In a solo, start the arpeggio here: the 3rd already says major or minor.',
  'The 5th in the bass: it floats, good for passing between two chords. In a solo, the arpeggio from the 5th gives an open start.',
  'The 7th in the bass: the most restless, it usually falls a step into the next chord. In a solo, starting on the 7th makes the change heard.',
];
const near = (from, to) => mod(to - from + 6, 12) - 6;
/** The chord with each of its notes in the bass: [{ id ('/0'…'/3'), chord, bass, text, lv, move (to the next chord's bass:
 *  { to, st (semitones, signed) }, null without one), smooth (that bass moves by a step) }]. */
export function inversionsOf(chord, next = null) {
  return chord.tones.slice(0, 4).map((t, n) => {
    const c = n ? vary(chord, `/${n}`) : chord, to = next ? next.bass || next.root : null, st = to ? near(t.pc, to.pc) : 0;
    return { id: `/${n}`, chord: c, bass: t, text: INV_WHY[n], lv: n === 0 ? 1 : n === 3 ? 3 : 2, move: to ? { to, st } : null, smooth: !!to && Math.abs(st) > 0 && Math.abs(st) <= 2 };
  });
}

// ---- what the chord does in the key
const names = l => l.join(', ');
/** { func ('T' | 'S' | 'D'), title, text }: its function and why, with the notes that make it so. */
export function functionOf(chord, tonic, field) {
  const key = scaleOf(tonic, field), home = chordOf(tonic, field, { d: 0 }), n = k => chord.scale.notes[k].name, pcs = new Set([0, 2, 4, 6].map(k => chord.scale.notes[k].pc));
  const lead = field === 'major' ? key[6] : note(key[6].letter, key[6].pc + 1), func = chord.func[0], title = { T: 'Tonic', S: 'Subdominant', D: 'Dominant' }[func];
  const dom = chord.scale.notes[2].iv === '3' && chord.scale.notes[6].iv === 'b7', say = (text, t = title, f = func) => ({ func: f, title: t, text });
  if (dom && chord.asked && !chord.borrowed && chord.d === 0) return say('In the blues the I already has the b7: here it is colour, not tension. The chord rests and does not ask to go anywhere.');
  if (dom && chord.asked && !chord.borrowed && chord.d === 3) return say('The IV of the blues, with its own b7: it leaves home. Its 3rd and its 7th are a half step from the ones of the I7: move them and the change is heard.');
  if (chord.borrowed) {
    const out = [0, 2, 4, 6].map(k => chord.scale.notes[k]).filter(x => !key.some(y => y.pc === x.pc)).map(x => x.name);
    return say(field === 'major' ? `Borrowed from the minor key of the same name. What is outside the key, ${names(out)}, gives the darker colour rock likes.` : `Borrowed from the major key of the same name. What is outside the key, ${names(out)}, brings the light.`);
  }
  if (dom && chord.d === 4) return say(`It pulls home. ${n(2)} and ${n(6)} are three whole steps apart, the tritone: ${n(2)} goes up to ${key[0].name} and ${n(6)} goes down to ${key[2].name}.`);
  if (dom && chord.asked) {
    if (mod(chord.root.pc - key[4].pc, 12) === 1) return say(`A dominant a half step above the V: it slides down onto ${key[4].name}7.`, 'Dominant', 'D');
    return say(`The dominant of another chord: it pulls to ${note(chord.root.letter + 3, chord.root.pc + 5).name}, a 4th up.`, 'Secondary dominant', 'D');
  }
  if (func === 'D' && pcs.has(lead.pc)) return say(`A dominant without its root: it has the same tritone as ${key[4].name}7 (${n(0)} and ${n(4)}), so it pulls home too.`);
  if (func === 'D') return say(`The V without the leading note (${lead.name}): it barely pulls. Make its 3rd major and it becomes the real dominant.`);
  if (func === 'T' && chord.d === 0) return say('Home: the phrase starts and rests here. Every other chord is felt by how far it is from this one.');
  if (func === 'T') return say(`Home with another colour: it shares ${names(home.tones.filter(t => pcs.has(t.pc)).map(t => t.name))} with ${home.name}, so it can take its place.`);
  if (field === 'minor' && chord.d === 5) return say(`It leaves home by ${key[5].name}, the b6 of the key, a half step above the 5th: it likes to fall onto the V.`);
  if (field === 'minor' && chord.d === 6) return say(`A whole step under home: it walks up to ${key[0].name} without the leading note, the rock cadence.`);
  return say(`It leaves home without pulling back: it has ${key[3].name}, the 4th of the key, but not ${lead.name}, the leading note.`);
}

// ---- hearing an idea over a progression
/** One scale idea (`id`, else the chord's own mode) over the chords, in eighths: each chord starts on a note of its own near
 *  the last one played, and the line walks up and down the scale: [{ bar, start, dur (ticks), midi }]. */
export function scaleLine(chords, beats, id, field = 'major') {
  const lo = 55, hi = 79, out = []; let last = 62, dir = 1;
  for (const { i, start, beats: n } of slotsOf(beats)) {
    const chord = chords[i], list = scalesFor(chord, { next: chords[(i + 1) % chords.length], field }), sc = list.find(x => x.id === id) || list.find(x => x.id === 'mode');
    if (!sc) continue;
    const pcs = new Set(sc.notes.map(x => x.pc)), own = new Set([0, 2, 4, 6].map(k => chord.scale.notes[k].pc)), pool = [];
    for (let m = lo; m <= hi; m++) if (pcs.has(m % 12)) pool.push(m);
    let at = 0, best = Infinity; pool.forEach((m, k) => { const cost = Math.abs(m - last) + (m === last ? 1.5 : 0); if (own.has(m % 12) && cost < best) { best = cost; at = k; } });
    for (let j = 0; j < n * 2; j++) {
      out.push({ bar: i, start: start * TPB + j * TPB / 2, dur: TPB / 2, midi: pool[at] }); last = pool[at];
      if (at + dir < 0 || at + dir >= pool.length) dir = -dir;
      at += dir;
    }
  }
  return out;
}
