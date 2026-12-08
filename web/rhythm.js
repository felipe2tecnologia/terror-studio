// Rhythm on the Harmony page, in 4/4: how long each chord lasts, how the chords are played in time (the comping) and
// the rhythm of a phrase over them, from one note a beat to syncopation, swing and rests; and how all of it is cut into
// the figures a score shows (quarters, eighths, dotted notes, ties across the beat or the bar line, triplets).
// Time is counted in ticks, 12 a beat: eighths, sixteenths and triplets all fall on whole ticks.
//   COMPS      ways to play the chords in a bar (beats 1 and 3, quarters, eighths, 3-3-2, the anticipation, Charleston,
//              reggae, bossa nova, shuffle): when each hit falls, how long it is held and how hard it is played.
//   LEVELS     the phrase's rhythm, step by step: quarters, eighths, both, syncopation, swing, rests and long notes.
//   slotsOf    the chords placed in time from how many beats each one lasts.
//   compHits   the comping over a progression: every hit with its chord (a hit just before a change plays the new one).
//   arrange    chords, comping and a melody as notes in time (keys.js events), bar by bar, with swing when asked.
//   notate     notes and rests cut into the figures of a score.
// Plain functions, no DOM: tests/js/rhythm.mjs checks them.
export const TPB = 12, BAR = 48;

const eighths = (lead = 0.9) => Array.from({ length: 8 }, (_, i) => [i * 6, 6, i % 2 ? 0.45 : i % 4 === 0 ? lead : 0.65]);
const BASS_HALVES = [[0, 24, 1], [24, 24, 0.8]];
/** Comping patterns: hits [tick, length, level, push] in a bar (two bars when len is 96); bass hits the same way.
 *  push: the hit plays the next chord half a beat early (an anticipation) and holds it over the bar line. */
export const COMPS = [
  { id: 'halves', name: 'Beats 1 and 3', text: 'The chord on beat 1 and again, softer, on beat 3: the plainest way, it leaves room for the melody.', hits: [[0, 24, 1], [24, 24, 0.55]], bass: BASS_HALVES },
  { id: 'whole', name: 'Whole bar', text: 'One chord a bar, held: a pad under the melody, for ballads and slow intros.', hits: [[0, 48, 1]], bass: [[0, 48, 1]] },
  { id: 'quarters', name: 'Quarters', text: 'A chord on every beat, beats 1 and 3 stronger: straight rock and pop.', hits: [[0, 12, 1], [12, 12, 0.6], [24, 12, 0.85], [36, 12, 0.6]], bass: BASS_HALVES },
  { id: 'eighths', name: 'Eighths', text: 'Two chords a beat, the beats stronger than the "and"s: the driving strum of pop rock.', hits: eighths(), bass: BASS_HALVES },
  { id: 'tresillo', name: '3-3-2', text: 'Eight eighths grouped 3 + 3 + 2: beat 1, the "and" of 2 and beat 4. The pulse of pop, reggaeton and so much rock.', hits: [[0, 18, 1], [18, 18, 0.75], [36, 12, 0.85]], bass: [[0, 18, 1], [18, 18, 0.8], [36, 12, 0.8]] },
  { id: 'push', name: 'Anticipation', text: 'The next chord comes on the "and" of 4, half a beat early, and is held over the bar line: the push of pop and funk.', hits: [[0, 12, 1], [12, 12, 0.6], [24, 12, 0.8], [42, 6, 0.95, 1]], bass: [[0, 24, 1], [24, 18, 0.8], [42, 6, 0.9, 1]] },
  { id: 'charleston', name: 'Charleston', text: 'Beat 1 and the "and" of 2, then silence: the jazz pianist\'s comping, short and light.', hits: [[0, 18, 1], [18, 6, 0.8]], bass: BASS_HALVES },
  { id: 'reggae', name: 'Reggae', text: 'Short chords on beats 2 and 4 only (the skank); the bass holds beat 1.', hits: [[12, 6, 0.9], [36, 6, 0.9]], bass: [[0, 18, 1], [24, 18, 0.8]] },
  { id: 'bossa', name: 'Bossa nova', text: 'A two-bar pattern off the beat (1, "and" of 2, 4 | 2, "and" of 3) over a steady bass on 1 and 3.', len: 96, hits: [[0, 6, 0.9], [18, 6, 0.8], [36, 12, 0.8], [60, 6, 0.8], [78, 6, 0.8]], bass: [[0, 18, 1], [24, 18, 0.8]] },
  { id: 'shuffle', name: 'Shuffle', text: 'Eighths played long-short, as triplets with the middle one left out: blues and boogie.', hits: eighths(0.95), bass: BASS_HALVES, swing: true },
];
export const compOf = id => COMPS.find(c => c.id === id) || COMPS[0];

/** The phrase's rhythm, from the easiest. */
export const LEVELS = [
  { id: 'quarters', name: 'Quarters', text: 'One note a beat: the chord note on beat 1, the approach on beat 4.' },
  { id: 'eighths', name: 'Eighths', text: 'Two notes a beat: notes of the chord on the beats, passing notes on the "and"s.' },
  { id: 'mixed', name: 'Quarters and eighths', text: 'Quarters and eighths mixed, the way a melody moves: beat 1 still on the chord.' },
  { id: 'sync', name: 'Syncopation', text: 'Notes on the "and", held over the beat; the next chord\'s note often comes half a beat early (an anticipation).' },
  { id: 'swing', name: 'Swing', text: 'Eighths played long-short (as triplets), and a triplet now and then: blues and jazz. Written as straight eighths.', swing: true },
  { id: 'space', name: 'Rests and long notes', text: 'Fewer notes: the chord note held, rests to breathe, the approach just before the change.' },
];
export const levelOf = id => LEVELS.find(l => l.id === id) || LEVELS[0];

/** The chords placed in time: beats[i] beats each (2, 4 or 8). Returns [{ i, start (beat), beats }]. */
export function slotsOf(beats) {
  let at = 0; return beats.map((b, i) => { const s = { i, start: at, beats: b }; at += b; return s; });
}
/** The chords' lengths in beats with the last one lasting to the bar line, so the progression is whole bars of 4/4 (a
 *  half-bar chord left alone at the end would otherwise share its bar with the first chord as the progression repeats). */
export function wholeBars(beats) {
  const out = [...beats], rest = out.reduce((a, b) => a + b, 0) % 4;
  if (out.length && rest) out[out.length - 1] += 4 - rest;
  return out;
}
export const totalBeats = slots => (slots.length ? slots[slots.length - 1].start + slots[slots.length - 1].beats : 0);
/** The chord sounding at a tick (the progression repeats). */
export function slotAt(slots, tick) {
  const T = totalBeats(slots) * TPB; if (!T) return -1;
  const t = ((tick % T) + T) % T;
  return slots.findIndex(s => t >= s.start * TPB && t < (s.start + s.beats) * TPB);
}

/**
 * The comping over the chords: [{ start (tick), dur (ticks), gain, i (the chord), push }], in time order. A push hit
 * plays the chord that starts half a beat later and holds it over the beat (the hit on that beat is left out); a chord
 * that starts with no hit in its first beat gets one; each hit lasts until the next at most. bass: the bass hits.
 */
export function compHits(slots, comp, { bass = false } = {}) {
  const T = totalBeats(slots) * TPB; if (!T) return [];
  const len = comp.len || BAR, list = bass ? comp.bass : comp.hits, bars = Math.ceil(T / BAR);
  const pushes = list.some(h => h[3] && h[0] % BAR === BAR - 6);
  let out = [];
  for (let b = 0; b < bars; b++) {
    const part = (b * BAR) % len;
    for (const [t, d, g, push] of list) {
      if (t < part || t >= part + BAR) continue;
      const start = b * BAR + (t - part); if (start >= T) continue;
      if (pushes && b > 0 && t === part) continue;      // held over from the push at the end of the bar before
      // (the first bar's beat 1 is played the first time round; the Looper leaves it out when the progression repeats)
      out.push({ start, dur: push ? d + TPB : d, gain: g, i: slotAt(slots, push ? start + 6 : start), push: !!push, ...(pushes && b === 0 && t === part ? { afterPush: true } : {}) });
    }
  }
  for (const s of slots) {                               // a change of chord is always heard
    const S = s.start * TPB;
    if (!out.some(h => h.i === s.i && h.start >= S - 6 && h.start <= S + TPB)) out.push({ start: S, dur: s.beats * TPB, gain: 0.8, i: s.i, push: false });
  }
  out = out.sort((a, b) => a.start - b.start);
  out.forEach((h, k) => { const nx = out[k + 1]; if (nx && h.start + h.dur > nx.start) h.dur = nx.start - h.start; if (h.start + h.dur > T) h.dur = T - h.start; });
  return out.filter(h => h.dur > 0);
}

/**
 * The rhythm of a phrase over one chord that lasts `beats` beats, by level: [{ at, dur (ticks) }]. The first note is
 * on beat 1 (the chord's note): with `tieIn` it came half a beat early, from the chord before, and is flagged tied (it
 * is held, not played again). The last note is the approach into the next chord; with `ant` (syncopation) the next
 * chord's note itself comes on the "and" of the last beat, flagged ant, and the approach is the note before it.
 */
export function phraseRhythm(level, beats, rnd = Math.random, { ant = false, tieIn = false } = {}) {
  const T = beats * TPB, cells = [], pick = list => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
  const add = (off, cell) => cell.forEach(([a, d]) => cells.push({ at: off + a, dur: d }));
  if (level === 'space') {
    for (let off = 0; off < T; off += BAR) {
      const room = Math.min(BAR, T - off), last = off + room >= T;
      if (room === BAR) add(off, pick(last ? [[[0, 24], [36, 12]], [[0, 36], [36, 12]], [[0, 12], [24, 12], [36, 12]], [[0, 18], [18, 6], [36, 12]], [[0, 48]]] : [[[0, 36]], [[0, 24], [24, 12]], [[0, 12], [24, 24]]]));
      else add(off, pick(last ? [[[0, 12], [12, 12]], [[0, 24]], [[0, 18], [18, 6]]] : [[[0, 24]]]));
    }
  } else if (level === 'sync') {
    for (let off = 0; off < T; off += 24) {
      if (off + 24 >= T && ant) add(off, pick([[[0, 12], [12, 6], [18, 6]], [[0, 6], [6, 6], [12, 6], [18, 6]]]));
      else add(off, pick([[[0, 12], [12, 12]], [[0, 6], [6, 12], [18, 6]], [[0, 18], [18, 6]], [[0, 6], [6, 6], [12, 12]]]));
    }
    if (ant) cells[cells.length - 1].ant = true;
  } else {
    for (let off = 0; off < T; off += TPB) {
      const r = rnd();
      add(off, level === 'eighths' ? [[0, 6], [6, 6]]
        : level === 'mixed' ? (r < 0.45 ? [[0, 12]] : [[0, 6], [6, 6]])
        : level === 'swing' ? (r < 0.25 ? [[0, 12]] : r < 0.45 && off > 0 ? [[0, 4], [4, 4], [8, 4]] : [[0, 6], [6, 6]])
        : [[0, 12]]);
    }
  }
  if (tieIn) cells[0].tied = true;
  return cells;
}

/**
 * The chords as the Looper takes them, bar by bar: [{ i (the chord on beat 1), mid (the chord from beat 3, when it
 * changes there), hits, bassHits: [tick, length, level, which (0 the bar's chord, 1 the one from beat 3, 2 the next
 * bar's), afterPush (1: left out when the progression repeats, the bar before pushed into it)] }].
 */
export function looperBars(slots, comp) {
  const T = totalBeats(slots) * TPB, n = Math.ceil(T / BAR), keys = compHits(slots, comp), bass = compHits(slots, comp, { bass: true });
  return Array.from({ length: n }, (_, b) => {
    const i = slotAt(slots, b * BAR), j = slotAt(slots, b * BAR + 24), in_ = h => h.start >= b * BAR && h.start < (b + 1) * BAR;
    const conv = h => { const t = h.start - b * BAR; return [t, h.dur, h.gain, h.push ? (t < 24 && j !== i ? 1 : 2) : t >= 24 && j !== i ? 1 : 0, h.afterPush ? 1 : 0]; };
    return { i, ...(j !== i ? { mid: j } : {}), hits: keys.filter(in_).map(conv), bassHits: bass.filter(in_).map(conv) };
  });
}

/** Seconds from the start of a tick, at `beatS` seconds a beat; with swing the "and" of each beat falls two thirds in. */
export function secOf(tick, beatS, swing = false) {
  const beat = Math.floor(tick / TPB), o = tick - beat * TPB;
  return (beat + (swing && o === 6 ? 2 / 3 : o / TPB)) * beatS;
}

/**
 * Everything to hear, bar by bar: { chunks: [{ at (s), events (keys.js events from `at`) }], marks: [{ at (s), i }]
 * (each chord's start), length (s), beatS }. slots: slotsOf(...); voicings[i] for slot i (keys.js: { notes, bass });
 * melody: [{ start, dur (ticks), midi }]; the piano strums upwards (15 ms a string), as keys.js chordEvents does.
 */
export function arrange({ slots, voicings, comp, melody = [], bpm = 100, swing = false }) {
  const beatS = 60 / bpm, T = totalBeats(slots) * TPB, bars = Math.ceil(T / BAR), sw = swing || !!comp.swing;
  const sec = t => secOf(t, beatS, sw), len = (t, d, k = 0.92) => Math.max(0.05, (sec(t + d) - sec(t)) * k);
  const chunks = Array.from({ length: bars }, (_, b) => ({ at: sec(b * BAR), events: [] }));
  const put = (tick, ev) => { const b = Math.min(bars - 1, Math.floor(tick / BAR)); chunks[b].events.push({ ...ev, at: Math.max(0, sec(tick) - chunks[b].at) + (ev.at || 0) }); };
  for (const h of compHits(slots, comp)) {
    const v = voicings[h.i]; if (!v) continue;
    v.notes.forEach((m, k) => put(h.start, { at: 0.015 * k, midi: m, dur: len(h.start, h.dur, 0.9), kind: 'keys', gain: h.gain }));
  }
  for (const h of compHits(slots, comp, { bass: true })) {
    const v = voicings[h.i]; if (!v) continue;
    put(h.start, { midi: v.bass, dur: len(h.start, h.dur, 0.9), kind: 'bass', gain: 0.8 * h.gain });
  }
  for (const n of melody) put(n.start, { midi: n.midi, dur: len(n.start, n.dur), kind: 'lead', gain: 1 });
  return { chunks, marks: slots.map(s => ({ at: sec(s.start * TPB), i: s.i })), length: sec(T), beatS, swing: sw };
}

// ---- a score: notes and rests cut into figures
const BIN = [48, 36, 24, 18, 12, 9, 6, 3];
/** Can a note (rest: a rest) of `len` ticks be written as one figure at tick `s` of the bar? */
function fits(s, len, rest) {
  const within = (span) => Math.floor(s / span) === Math.floor((s + len - 1) / span);
  switch (len) {
    case 48: return s === 0;
    case 36: return s === 0 && !rest;
    case 24: return s % 24 === 0;
    case 18: return !rest && s % 24 === 0;
    case 12: return s % 12 === 0 || (!rest && s % 12 === 6 && within(24));   // a quarter on the "and", inside half a bar
    case 9: return !rest && s % 12 === 0;
    case 6: return s % 6 === 0;
    case 3: return s % 3 === 0;
    default: return false;
  }
}
/** What a figure of `len` ticks is: { base (48 whole, 24 half, 12 quarter, 6 eighth, 3 sixteenth), dots }. */
export function figureOf(len, triplet = false) {
  if (triplet) return { base: len >= 8 ? 12 : 6, dots: 0, triplet: true };
  if (len === 36 || len === 18 || len === 9) return { base: len / 1.5, dots: 1 };
  return { base: len, dots: 0 };
}

/**
 * Notes cut into what a score shows. items: [{ start, dur (ticks), ... }] in time order, not overlapping; total: ticks.
 * Returns bars: [[{ at (tick in the bar), len, rest, item, tieOut, tieIn, base, dots, triplet, beat }]], the gaps filled
 * with rests. A note crossing a beat, the middle of the bar or the bar line is cut into tied figures, the way a score is
 * read (a quarter on the "and" may stay whole inside half a bar); a beat holding a third of a beat is a triplet.
 */
export function notate(items, total) {
  const bars = Math.max(1, Math.ceil(total / BAR)), segs = [];
  let at = 0;
  for (const it of items) {
    const s = Math.max(at, it.start), e = Math.min(total, it.start + it.dur);
    if (s > at) segs.push({ s: at, e: s, item: null });
    if (e > s) { segs.push({ s, e, item: it }); at = e; }
  }
  if (at < bars * BAR) segs.push({ s: at, e: bars * BAR, item: null });
  const out = Array.from({ length: bars }, () => []);
  // the beats that hold triplets: a note starting or ending a third of the way in
  const trip = new Set();
  for (const g of segs) for (const x of [g.s, g.e]) if (x % 12 === 4 || x % 12 === 8) trip.add(Math.floor(x / 12));
  for (const g of segs) {
    let s = g.s; const pieces = [];
    while (s < g.e) {
      const b = Math.floor(s / BAR), bs = s - b * BAR, barEnd = (b + 1) * BAR, beat = Math.floor(s / 12), beatEnd = (beat + 1) * 12;
      let len;
      if (trip.has(beat)) { const room = Math.min(g.e, beatEnd) - s; len = room >= 8 && (bs % 12 === 0 || bs % 12 === 4) ? 8 : Math.min(4, room); }
      else {
        let stop = Math.min(g.e, barEnd);
        for (let k = beat + 1; k * 12 < stop; k++) if (trip.has(k)) { stop = k * 12; break; }   // stop at a triplet
        const room = stop - s;
        len = BIN.find(L => L <= room && fits(bs, L, !g.item)) || Math.min(room, 3);
      }
      pieces.push({ bar: b, at: bs, len, rest: !g.item, item: g.item, beat: Math.floor(bs / 12), ...figureOf(len, trip.has(beat)) });
      s += len;
    }
    pieces.forEach((p, k) => { p.tieIn = !!g.item && k > 0; p.tieOut = !!g.item && k < pieces.length - 1; out[p.bar].push(p); });
  }
  return out;
}

/** The key signature of a key: sharps (+) or flats (−), as the Harmony page spells the key. */
const MAJOR_SIG = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 5: -1, 10: -2, 3: -3, 8: -4, 1: -5 };
export function keySignature(tonic, field) {
  if (field !== 'minor') return MAJOR_SIG[((tonic % 12) + 12) % 12];
  const rel = (tonic + 3) % 12;
  return rel === 6 ? -6 : MAJOR_SIG[rel];
}
