// Melody over the chords of the Harmony page, the theory a soloist uses:
//   feelings      what each note of the chord's scale does over the chord: the root rests, the 3rd and 5th are the
//                 chord, the 7th leans on (a guide note), the 9, 11 and 13 colour it, a note a half step above a chord
//                 note clashes (passed through, not held) and the b9 and b13 of a dominant pull into the next chord.
//                 The order of stability is the one listeners give in probe-tone tests (Krumhansl and Kessler, 1982):
//                 the root, then the 5th and the 3rd, then the other notes of the scale, the notes outside it last.
//   modes         the scale of each chord as a mode, with its colour note (the one that makes it that mode).
//   guideLines    the 3rd and the 7th of a chord and the nearest note of the next chord each one moves to: the line
//                 that makes the changes heard without the chords (in a II–V–I the 7th falls a half step onto the 3rd).
//   superArpeggios the arpeggios of other chords that fit over this one, with what each note becomes over it: Em7 over
//                 C7M, Bm7(b5) over G7 (the blues classic), and the ones that step outside on purpose (Gm7 over G7, the
//                 blue note; the diminished; the tritone substitute). arpeggioLine plays one idea over a progression.
//   phrase        a line over a progression, in a rhythm (rhythm.js): a chord note on each chord's beat 1, notes of
//                 the chord on the beats and of its scale between them, and an approach (a half step below or above,
//                 or a scale step) into the next chord's note; in syncopation that note may come half a beat early.
//   fingering     where each note of a line falls on the neck, with the least hand movement.
// Plain functions, no DOM: tests/js/melody.mjs checks them.
import { tensions, note } from './harmony.js?v=1.14.0';
import { TPB, slotsOf, phraseRhythm, secOf } from './rhythm.js?v=1.14.0';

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

// Arpeggios of another chord over this one (superimposed): k and st place the arpeggio's root above the chord's (letters
// and semitones), q is its kind and `sound` what the two make together. Most are the chord's own scale in thirds from
// another note; the others step out of the key on purpose (the blue minor, the diminished, the tritone substitute).
const STACK = { '': [4, 7], m: [3, 7], '+': [4, 8], '7M': [4, 7, 11], m7: [3, 7, 10], '7': [4, 7, 10], 'm7(b5)': [3, 6, 10], '°': [3, 6, 9], 'm(7M)': [3, 7, 11] };
const A = (id, k, st, q, sound, text) => ({ id, k, st, q, sound, text });
const MAJ = [
  A('third', 2, 4, 'm7', '7M(9)', 'From the 3rd: the chord without its root, plus the 9. Sweet and open, the first one to learn.'),
  A('sixth', 5, 9, 'm7', '6', 'The relative minor, from the 6th: the sound of a 6th chord, country and soul.'),
  A('fifth3', 4, 7, '', '7M(9)', 'A plain major triad from the 5th: only three notes, and the chord already sounds like a 7M(9).'),
  A('fifth', 4, 7, '7M', '7M(9,#11)', 'From the 5th: it adds the #11, the bright Lydian sound.'),
];
const LYD = [...MAJ, A('second', 1, 2, '', '6(9,#11)', 'A major triad a whole step up: 9, #11 and 13, the whole Lydian colour in three notes.')];
const TRITONE = A('tritone', 4, 6, '7', '7(b9,#11)', 'The dominant three whole steps away (the tritone substitute): tense, it resolves a half step down into the next chord.');
const BLUE = A('blue', 0, 0, 'm7', '7(#9)', 'The minor on the same root: its minor 3rd rubs against the major one, the blue note. Bend it up a little.');
const DOM = [
  A('third', 2, 4, 'm7(b5)', '7(9)', 'The blues classic, from the 3rd: the chord without its root, plus the 9. It is also the m6 from the 5th.'),
  A('sixth', 5, 9, 'm7', '6', 'The relative minor, from the 6th: the sweet side of the blues.'),
  A('fifth', 4, 7, 'm7', '7sus4(9)', 'The minor from the 5th: a suspended sound. Its 11 asks to fall a half step onto the 3rd.'),
  BLUE,
  A('dim', 2, 4, '°', '7(b9)', 'The diminished from the 3rd: it adds the b9 and pulls hard into the next chord.'),
  TRITONE,
];
const DOM_MINOR = [                                      // the V7 of a minor key (Phrygian dominant)
  A('third', 2, 4, '°', '7(b9)', 'The diminished from the 3rd: it adds the b9 and pulls hard into the next chord.'),
  A('aug', 0, 0, '+', '7(b13)', 'The augmented on the same root: its b13 is the minor 3rd of the chord it resolves to.'),
  A('fifth', 4, 7, 'm7(b5)', '7sus4(b9)', 'The m7(b5) from the 5th: the II of the same minor key, b9 and all.'),
  BLUE, TRITONE,
];
const M_THIRD = A('third', 2, 3, '7M', 'm7(9)', 'From the 3rd: the chord without its root, plus the 9. Warm, it works over almost any minor chord.');
const M_FIFTH = A('fifth', 4, 7, 'm7', 'm7(9,11)', 'The minor from the 5th: 9 and 11, open and modern.');
const M_SEVENTH = A('seventh', 6, 10, '', 'm7(9,11)', 'A plain major triad a whole step down: 9 and 11 over the chord, in three notes.');
const M_FLAT6 = A('sixth', 5, 8, '7M', 'm7(b13)', 'The 7M from the b6: sad and dramatic. Its b6 clashes with the 5th: pass through it.');
const M_MAJ7 = A('minmaj', 0, 0, 'm(7M)', 'm(7M)', 'The minor with a major 7th on the same root: mystery, as in spy films.');
const ARPEGGIOS = {
  Ionian: MAJ, Lydian: LYD, Mixolydian: DOM, 'Phrygian dominant': DOM_MINOR,
  Dorian: [M_THIRD, M_FIFTH, M_SEVENTH, A('sixth', 5, 9, 'm7(b5)', 'm6', 'The m7(b5) from the 6th: the sound of a m6 chord, the Dorian colour.'),
    A('fourth', 3, 5, '7', 'm7(11,13)', 'The dominant from the 4th: the Dorian 6th with the 11. On a IIm7 it already announces the V7.'), M_MAJ7],
  Aeolian: [M_THIRD, M_FIFTH, M_SEVENTH, M_FLAT6, M_MAJ7],
  Phrygian: [M_FLAT6, A('fourth', 3, 5, 'm7', 'm7(11,b13)', 'The minor from the 4th: 11 and b6 over the chord, dark.'), M_THIRD, M_MAJ7],
  Locrian: [A('sixth', 5, 8, '7', 'm7(b5)(b13)', 'The dominant from the b6: together they are the 9th chord of that dominant.'),
    A('fifth', 4, 6, '7M', 'm7(b5)(11)', 'The 7M from the b5: it adds the 11. Its b9 clashes with the root: pass through it.'),
    A('minmaj', 2, 3, 'm(7M)', 'm7(b5)(9)', 'The minor with a major 7th from the 3rd: it adds the 9, the jazz sound over this chord.')],
};
// What a note outside the chord's scale is called over it.
const OUTSIDE = { 1: 'b9', 2: '9', 3: '#9', 4: '3', 5: '11', 6: '#11', 7: '5', 8: 'b13', 9: '13', 10: 'b7', 11: '7' };
/**
 * The arpeggios of other chords that can be played over `chord`, the ones in its scale first:
 * [{ id (the same idea has the same id over every chord), name ("Bm7(b5)" over G7), sound ("G7(9)"), text (English),
 *   out (it has notes outside the chord's scale), notes: [{ pc, name, iv (over the chord), kind (FEEL_KINDS), out }] }].
 */
export function superArpeggios(chord) {
  const feel = new Map(feelings(chord).map(f => [f.note.pc, f])), dom = isDominant(chord), minor = chord.scale.notes[2].iv === 'b3';
  const list = (ARPEGGIOS[chord.scale.mode] || []).map(a => {
    const root = note(chord.root.letter + a.k, chord.root.pc + a.st);
    const notes = [0, ...STACK[a.q]].map((s, i) => {
      const own = note(root.letter + 2 * i, root.pc + s), f = feel.get(own.pc), over = mod(own.pc - chord.root.pc, 12);
      if (f) return { pc: own.pc, name: f.note.name, iv: f.iv, kind: f.kind, out: false };
      return { pc: own.pc, name: own.name, iv: over === 3 && minor ? 'b3' : OUTSIDE[over], kind: dom ? 'pull' : 'color', out: true };
    });
    return { id: a.id, name: root.name + a.q, sound: chord.root.name + a.sound, text: a.text, out: notes.some(n => n.out), notes };
  });
  return [...list.filter(a => !a.out), ...list.filter(a => a.out)];
}
/** The arpeggio of the idea `id` over the chord, or the first one when that idea has none here. */
export function superArpeggio(chord, id) { const list = superArpeggios(chord); return list.find(a => a.id === id) || list[0] || null; }
/**
 * The same idea over a progression, to be heard: eighths going up the arpeggio to its octave and back down, each chord
 * starting as near as it can to where the one before started: [{ bar, start, dur (ticks), midi, pc, name, iv }]. pick:
 * the arpeggio for a chord, when it is not one of superArpeggios.
 */
export function arpeggioLine(chords, beats, id, pick = c => superArpeggio(c, id)) {
  let near = 60; const out = [];
  for (const { i, start, beats: n } of slotsOf(beats)) {
    const a = pick(chords[i]); if (!a) continue;
    let root = near + mod(a.notes[0].pc - near + 6, 12) - 6; if (root < 52) root += 12; if (root > 67) root -= 12;
    near = root;
    const up = a.notes.map(x => ({ ...x, midi: root + mod(x.pc - a.notes[0].pc, 12) })), top = { ...up[0], midi: root + 12 };
    const round = up.length === 4 ? [...up, top, up[3], up[2], up[1]] : [up[0], up[1], up[2], top, up[2], up[1], up[0], up[1]];
    for (let j = 0; j < n * 2; j++) { const x = round[j % 8]; out.push({ bar: i, start: start * TPB + j * TPB / 2, dur: TPB / 2, midi: x.midi, pc: x.pc, name: x.name, iv: x.iv }); }
  }
  return out;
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
 * A phrase over `chords`, which comes back to its start when the progression loops. Each chord lasts beats[i] beats
 * (4 when not given) and the rhythm comes from rhythm.js (level: quarters, eighths, mixed, sync, swing, space).
 * The chord's first note, on its beat 1: its target, its 3rd or 7th nearest to where the line is (the line moves as
 * little as it can). The last note: an approach into the next chord's target (a half step below or above it, or the
 * scale step next to it). In syncopation the next target may come half a beat early, on the "and" of the last beat,
 * and be held over (an anticipation). The notes between: on the beats, notes of the chord; between the beats, notes
 * of its scale too (never one that clashes), by small steps; the next chord's target is kept for its own beat.
 * opts: { rnd (for another phrase), lo, hi (MIDI, a guitar's G3 to G5 by default), start (where the line begins),
 * level, beats }. Returns, in time order, [{ bar (the chord), at, dur (ticks from the chord's start, 12 a beat),
 * beat, start (ticks from the phrase's start), midi, pc, name, iv (from the chord's root; '' outside its scale),
 * role: 'target' | 'chord' | 'scale' | 'approach', ant (the next chord's target, come early) }].
 */
export function phrase(chords, { rnd = Math.random, lo = 55, hi = 79, start = 67, level = 'quarters', beats = null } = {}) {
  const n = chords.length; if (!n) return [];
  const len = chords.map((_, i) => (beats && beats[i] > 0 ? beats[i] : 4)), slots = slotsOf(len);
  const targets = []; let at = start;
  for (const c of chords) {
    const guide = c.tones.filter(t => /^[b#]?[37]$/.test(t.iv)), pool = guide.length ? guide : c.tones;
    let best = null;
    for (const t of pool) { const m = nearest(t.pc, at, lo + 2, hi - 2), cost = Math.abs(m - at) + rnd() * 2.5; if (!best || cost < best.cost) best = { m, cost }; }
    targets.push(best.m); at = best.m;
  }
  const ants = chords.map((_, i) => level === 'sync' && i < n - 1 && rnd() < 0.6);
  const rhythms = chords.map((_, i) => phraseRhythm(level, len[i], rnd, { ant: ants[i], tieIn: i > 0 && ants[i - 1] }));
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = chords[i], t = targets[i], nt = targets[(i + 1) % n], next = chords[(i + 1) % n], tieIn = i > 0 && ants[i - 1];
    const scalePcs = new Set(c.scale.notes.map(x => x.pc)), chordPcs = new Set(c.tones.map(x => x.pc));
    const avoid = new Set(feelings(c).filter(f => f.kind === 'avoid').map(f => f.note.pc));
    const below = inRange(scalePcs, nt - 2, nt - 1).pop(), above = inRange(scalePcs, nt + 1, nt + 2)[0];
    const ways = [...new Set([nt - 1, nt + 1, below, above])].filter(m => m !== undefined && m >= lo && m <= hi);
    const inner = inRange(scalePcs, t - 9, t + 9).filter(m => m >= lo && m <= hi && !avoid.has(mod(m, 12)) && m !== nt);
    const seq = rhythms[i].filter(x => !x.tied);
    const antK = seq.findIndex(x => x.ant), end = antK >= 0 ? antK : seq.length;
    const appr = end - 1 >= (tieIn ? 0 : 1) ? end - 1 : -1;
    // the cheapest line, note by note: state = (pitch, the way it last moved)
    const cands = seq.map((x, k) => (k === 0 && !tieIn ? [t] : x.ant ? [nt] : k === appr ? ways : inner));
    let layer = new Map([[`${t}|0`, { m: t, dir: 0, cost: 0, path: [] }]]);
    seq.forEach((x, k) => {
      const nextLayer = new Map();
      for (const st of layer.values()) for (const m of cands[k]) {
        const d = m - st.m, dir = Math.sign(d), fixed = cands[k].length === 1 && (k === 0 || x.ant);
        let cost = st.cost;
        if (!(k === 0 && !tieIn)) {
          cost += Math.abs(d) * (st.path.length ? 1 : 0.6) + (d === 0 && !fixed ? 6 : 0) + Math.max(0, Math.abs(d) - 5) * 1.5 + (st.dir && dir && dir !== st.dir ? 1.2 : 0);
          if (!fixed && x.at % TPB === 0 && !chordPcs.has(mod(m, 12))) cost += 2.5;      // on the beat: a note of the chord
          if (k === appr) cost += Math.abs(d) * 0.2 + (m === t ? 2.5 : 0);
          cost += rnd() * 2;
        }
        const key = `${m}|${dir}`, was = nextLayer.get(key);
        if (!was || cost < was.cost) nextLayer.set(key, { m, dir, cost, path: [...st.path, m] });
      }
      if (nextLayer.size) layer = nextLayer;
    });
    let best = null; for (const st of layer.values()) if (!best || st.cost < best.cost) best = st;
    const path = best?.path.length === seq.length ? best.path : seq.map((x, k) => (k === 0 && !tieIn ? t : x.ant ? nt : k === appr ? ways[0] ?? nt - 1 : t));
    let prev = tieIn ? t : null;
    seq.forEach((x, k) => {
      const m = path[k], s = slots[i].start * TPB + x.at;
      const role = x.ant || (k === 0 && !tieIn) ? 'target' : k === appr ? 'approach' : chordPcs.has(mod(m, 12)) ? 'chord' : 'scale';
      const note = x.ant ? named(next, m, 'target', true) : named(c, m, role, k === appr ? m < nt : prev === null || m > prev);
      out.push({ bar: i, at: x.at, dur: x.dur, beat: Math.floor(x.at / TPB), start: s, ...note, ...(x.ant ? { ant: true } : {}) });
      prev = m;
    });
    if (tieIn) { const held = out.filter(x => x.bar === i - 1 && x.ant).pop(); if (held) held.dur += rhythms[i][0].dur; }
  }
  return out.sort((a, b) => a.start - b.start);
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

/** keys.js events for a phrase: `beatS` seconds a beat (the "and"s later with swing), the melody voice. */
export function phraseEvents(notes, beatS, swing = false) {
  return notes.map(x => ({ at: secOf(x.start, beatS, swing), midi: x.midi, dur: Math.max(0.05, (secOf(x.start + x.dur, beatS, swing) - secOf(x.start, beatS, swing)) * 0.92), kind: 'lead', gain: 1 }));
}
