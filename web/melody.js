// Melody over the chords of the Harmony page, the theory a soloist uses:
//   feelings      what each note of the chord's scale does over the chord: the root rests, the 3rd and 5th are the
//                 chord, the 7th leans on (a guide note), the 9, 11 and 13 colour it, a note a half step above a chord
//                 note clashes (passed through, not held) and the b9 and b13 of a dominant pull into the next chord.
//                 The order of stability is the one listeners give in probe-tone tests (Krumhansl and Kessler, 1982):
//                 the root, then the 5th and the 3rd, then the other notes of the scale, the notes outside it last.
//   modes         the scale of each chord as a mode, with its colour note (the one that makes it that mode).
//   guideLines    the 3rd and the 7th of a chord and the nearest note of the next chord each one moves to: the line
//                 that makes the changes heard without the chords (in a II–V–I the 7th falls a half step onto the 3rd).
//   upperArpeggio the arpeggio from the 3rd (3 5 7 9): Em7 over C7M, F7M over Dm7, Bm7(b5) over G7.
//   phrase        a line over a progression: a chord note on beat 1, notes of the chord's scale on beats 2 and 3, on
//                 beat 4 an approach (a half step below or above, or a scale step) into the next bar's chord note.
//   fingering     where each note of a line falls on the neck, with the least hand movement.
// Plain functions, no DOM: tests/js/harmony.mjs checks them.
import { tensions } from './harmony.js?v=1.14.0';

const mod = (n, m) => ((n % m) + m) % m;
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** A guitar's open strings, low E to high E, as MIDI notes. */
export const GUITAR_OPEN = [40, 45, 50, 55, 59, 64];

/** The colour note of each mode (an interval from the chord's root, as harmony.js names it) and what the mode sounds like. */
export const MODE_INFO = {
  Ionian: { color: '7', text: 'The major scale: bright and settled. Its 4th clashes with the 3rd: pass through it.' },
  Dorian: { color: '13', text: 'Minor with a major 6th: minor without the sadness (funk, Santana, Pink Floyd).' },
  Phrygian: { color: 'b9', text: 'Minor with a flat 2nd: dark, Spanish, metal.' },
  Lydian: { color: '#11', text: 'Major with a sharp 4th: dreamy and floating, as in film music.' },
  Mixolydian: { color: 'b7', text: 'Major with a flat 7th: rock and blues, it pulls without leaving.' },
  Aeolian: { color: 'b13', text: 'The natural minor: sad and epic; its flat 6th gives it the weight.' },
  Locrian: { color: 'b5', text: 'Minor with a flat 5th: it does not rest; over the m7(b5), on the way to the V.' },
  'Phrygian dominant': { color: 'b9', text: 'The V of the harmonic minor: a major 3rd with a flat 2nd, the Spanish pull back to the minor tonic.' },
};
/** "b6" for "b13", "#4" for "#11", "2" for "9": a scale degree, as modes are described. */
export function degreeName(iv) { return String(iv).replace(/13$/, '6').replace(/11$/, '4').replace(/9$/, '2'); }

export const FEEL = {
  rest: 'Rest: where a phrase ends.',
  third: 'Says major or minor: sweet, it ends without closing.',
  fifth: 'Stable and open.',
  tense5: 'Part of the chord, but tense: it wants to fall.',
  seventh: 'Leans on: a guide note that wants to move to the next chord.',
  lead: 'A half step under the root: bright, it leans up to it.',
  color: 'Colour: the phrase floats.',
  lydian: 'Bright colour: the Lydian sound.',
  pull: 'Dark tension: it falls into the next chord.',
  avoid: 'Clashes: a half step above a note of the chord. Pass through it, do not stop on it.',
};
/** Kinds of feeling, from the most at rest to the most unstable, as the page colours them. */
export const FEEL_KINDS = ['rest', 'chord', 'guide', 'color', 'pull', 'avoid'];

const isDominant = chord => chord.scale.notes[2].iv === '3' && chord.scale.notes[6].iv === 'b7';
/**
 * The seven notes of the chord's scale, each with what it feels like over the chord:
 * [{ k (letter from the root), note, iv, deg (as a scale degree), kind (FEEL_KINDS), text (English), colour (the mode's colour note) }].
 */
export function feelings(chord) {
  const notes = chord.scale.notes, avoid = new Map(tensions(chord).map(t => [t.k, t.avoid])), dom = isDominant(chord);
  const modeColor = MODE_INFO[chord.scale.mode]?.color;
  return notes.map((n, k) => {
    let kind, text;
    if (k === 0) [kind, text] = ['rest', FEEL.rest];
    else if (k === 2) [kind, text] = ['chord', FEEL.third];
    else if (k === 4) [kind, text] = n.iv === '5' ? ['chord', FEEL.fifth] : ['chord', FEEL.tense5];
    else if (k === 6) [kind, text] = n.iv === '7' && notes[2].iv === '3' ? ['guide', FEEL.lead] : ['guide', FEEL.seventh];
    else if (avoid.get(k)) [kind, text] = ['avoid', FEEL.avoid];
    else if (dom && (n.iv === 'b9' || n.iv === 'b13' || n.iv === '#9')) [kind, text] = ['pull', FEEL.pull];
    else if (n.iv === '#11') [kind, text] = ['color', FEEL.lydian];
    else [kind, text] = ['color', FEEL.color];
    return { k, note: n, iv: n.iv, deg: degreeName(n.iv), kind, text, colour: n.iv === modeColor };
  });
}

/** The 3rd and the 7th of `chord` and the note of `next` each one moves to (the nearest; the same note if `next` has it;
 *  between a half step up and a half step down, down): [{ from, to, st (semitones, signed) }]. */
export function guideLines(chord, next) {
  if (!next) return [];
  return [chord.scale.notes[2], chord.scale.notes[6]].map(from => {
    let best = null;
    for (const to of next.tones) {
      const st = mod(to.pc - from.pc + 6, 12) - 6, cost = Math.abs(st) + (st > 0 ? 0.1 : 0);
      if (!best || cost < best.cost) best = { from, to, st, cost };
    }
    return { from: best.from, to: best.to, st: best.st };
  });
}

const QUALITY = { '4,7,11': '7M', '3,7,10': 'm7', '4,7,10': '7', '3,6,10': 'm7(b5)', '3,6,9': '°', '3,7,11': 'm(7M)', '4,8,11': '7M(#5)' };
/** The arpeggio from the chord's 3rd, on its scale (3 5 7 9): { name ("Em7" over C7M), notes (named from the chord's root) }. */
export function upperArpeggio(chord) {
  const n = chord.scale.notes, four = [2, 4, 6, 1].map(k => n[k]);
  const semis = four.slice(1).map(x => mod(x.pc - four[0].pc, 12)).join(',');
  return { name: four[0].name + (QUALITY[semis] ?? ''), notes: four };
}

/** The MIDI note of pitch class `pc` nearest to `around`, inside lo..hi. */
function nearest(pc, around, lo, hi) {
  let m = around + mod(pc - around, 12); if (m - around > 6) m -= 12;
  while (m < lo) m += 12; while (m > hi) m -= 12;
  return m;
}
const inRange = (pcs, lo, hi) => { const out = []; for (let m = lo; m <= hi; m++) if (pcs.has(mod(m, 12))) out.push(m); return out; };
/** A note of the phrase, named in the bar's chord (its scale) or, outside it, by the way it moves (# rising, b falling). */
function named(chord, midi, role, rising) {
  const pc = mod(midi, 12), n = chord.scale.notes.find(x => x.pc === pc) || chord.tones.find(x => x.pc === pc);
  return { midi, pc, name: n ? n.name : (rising ? SHARP : FLAT)[pc], iv: n ? n.iv : '', role };
}

/**
 * A phrase over `chords` (one a bar), four quarter notes a bar, which comes back to its start when the progression
 * loops. Beat 1: the bar's target, its 3rd or 7th nearest to where the line is (the line moves as little as it can);
 * beat 4: an approach into the next bar's target (a half step below or above it, or the scale step next to it);
 * beats 2 and 3: a note of the chord and a note of its scale (never one that clashes) on the way, by small steps.
 * opts: { rnd (for another phrase), lo, hi (MIDI, a guitar's G3 to G5 by default), start (where the line begins) }.
 * Returns [{ bar, beat (0..3), midi, pc, name, iv (from the bar's root; '' outside its scale), role: 'target' |
 * 'chord' | 'scale' | 'approach' }].
 */
export function phrase(chords, { rnd = Math.random, lo = 55, hi = 79, start = 67 } = {}) {
  const n = chords.length; if (!n) return [];
  const targets = []; let at = start;
  for (const c of chords) {
    const guide = c.tones.filter(t => /^[b#]?[37]$/.test(t.iv)), pool = guide.length ? guide : c.tones;
    let best = null;
    for (const t of pool) { const m = nearest(t.pc, at, lo + 2, hi - 2), cost = Math.abs(m - at) + rnd() * 2.5; if (!best || cost < best.cost) best = { m, cost }; }
    targets.push(best.m); at = best.m;
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = chords[i], t = targets[i], nt = targets[(i + 1) % n];
    const scalePcs = new Set(c.scale.notes.map(x => x.pc)), avoid = new Set(feelings(c).filter(f => f.kind === 'avoid').map(f => f.note.pc));
    // Beat 4: into the next target, from a half step or from the scale step next to it, never the note just played.
    const below = inRange(scalePcs, nt - 2, nt - 1).pop(), above = inRange(scalePcs, nt + 1, nt + 2)[0];
    const ways = [nt - 1, nt + 1, below, above].filter(m => m !== undefined && m >= lo && m <= hi);
    // Beats 2 and 3: a chord note then a scale note, by the shortest path from the target to the approach; the next
    // bar's note is kept for its beat 1 (played before, it would arrive already heard).
    const chordNotes = inRange(new Set(c.tones.map(x => x.pc)), t - 9, t + 9).filter(m => m >= lo && m <= hi && m !== t);
    const scaleNotes = inRange(scalePcs, t - 9, t + 9).filter(m => m >= lo && m <= hi && !avoid.has(mod(m, 12)));
    let best = null;
    for (const a4 of ways) for (const b2 of chordNotes) for (const b3 of scaleNotes) {
      if (b3 === b2 || b3 === a4 || b2 === a4) continue;
      const turns = Math.sign(b2 - t) !== Math.sign(b3 - b2) ? 1 : 0, turns2 = Math.sign(b3 - b2) !== Math.sign(a4 - b3) ? 1 : 0;
      const cost = Math.abs(b2 - t) * 0.6 + Math.abs(b3 - b2) + Math.abs(a4 - b3) * 1.2 + (turns + turns2) * 1.5 + (a4 === t ? 2.5 : 0) + (b2 === nt || b3 === nt ? 8 : 0) + rnd() * 3;
      if (!best || cost < best.cost) best = { b2, b3, a4, cost };
    }
    if (!best) best = { b2: t, b3: t, a4: nt - 1 };
    out.push({ bar: i, beat: 0, ...named(c, t, 'target', true) },
      { bar: i, beat: 1, ...named(c, best.b2, 'chord', best.b2 > t) },
      { bar: i, beat: 2, ...named(c, best.b3, 'scale', best.b3 > best.b2) },
      { bar: i, beat: 3, ...named(c, best.a4, 'approach', best.a4 < nt) });
  }
  return out;
}

/**
 * Where to play each note of a line on the neck: the string and fret of each one, with the least movement of the hand
 * (a fret's move costs most, a string's less; open strings are fine). near: the fret the hand starts around.
 * Returns the notes with { string (0 = low E), fret }; a note out of reach is left without them.
 */
export function fingering(notes, { open = GUITAR_OPEN, frets = 15, near = 5 } = {}) {
  const cands = notes.map(x => { const c = []; open.forEach((o, s) => { const f = x.midi - o; if (f >= 0 && f <= frets) c.push({ s, f }); }); return c; });
  const hand = f => (f === 0 ? null : f);
  const step = (a, b) => { const fa = hand(a.f), fb = hand(b.f); return (fa === null || fb === null ? 0.5 : Math.abs(fa - fb)) + Math.abs(a.s - b.s) * 0.35; };
  let prev = null;
  const cost = [], from = [];
  cands.forEach((list, i) => {
    cost[i] = []; from[i] = [];
    list.forEach((c, j) => {
      if (!prev) { cost[i][j] = Math.abs((c.f || near) - near) * 0.5; from[i][j] = -1; return; }
      let b = Infinity, bj = -1; prev.list.forEach((p, k) => { const v = cost[prev.i][k] + step(p, c); if (v < b) { b = v; bj = k; } });
      cost[i][j] = b; from[i][j] = bj;
    });
    if (list.length) prev = { i, list };
  });
  const pick = new Array(notes.length).fill(-1);
  let last = -1; for (let i = cands.length - 1; i >= 0; i--) if (cands[i].length) { last = i; break; }
  if (last >= 0) {
    let j = cost[last].indexOf(Math.min(...cost[last])), i = last;
    while (i >= 0 && j >= 0) { pick[i] = j; const pj = from[i][j]; i--; while (i >= 0 && !cands[i].length) i--; j = pj; }
  }
  return notes.map((x, i) => (pick[i] >= 0 ? { ...x, string: cands[i][pick[i]].s, fret: cands[i][pick[i]].f } : { ...x }));
}

/** keys.js events for a phrase: `beatS` seconds a beat, from bar `bar0` (0) on, the melody voice. */
export function phraseEvents(notes, beatS, beats = 4) {
  return notes.map(x => ({ at: (x.bar * beats + x.beat) * beatS, midi: x.midi, dur: beatS * 0.92, kind: 'lead', gain: 1 }));
}
