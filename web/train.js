// Training over any progression, in a language: one idea at a time, taken up four rungs, instead of every scale at once.
//   the rungs    1 one chord alone, long; 2 each change of chord, two by two; 3 the whole progression sounding with
//                one chord to play on; 4 the idea over every chord, each one lasting less and less (a form of 8 bars
//                or more, such as the 12-bar blues, keeps its bars and gets faster instead).
//                What is learned is the changes, not the bars: a 12-bar blues has only five of them.
//   the language jazz, blues, rock and pop, modal: which ideas and in what order, the comping, the drums, the swing.
//   an idea      which notes over each chord, which of them to land on (aim) and how a turn is checked: 'land' (one of
//                the aims on beat 1), 'in' (what is played stays in the idea), 'turn' (answer in your bars, listen in
//                the others).
//   round        a rung as music: its chords in time, whose turn each bar is, and the checks.
//   ideaLine     an example of the idea over a round, to be heard (the call, in call and response).
//   record       what a round leaves behind: 4 of 5 right passes, a rung is kept only when it comes out again on a
//                later day, first try, and it comes back to be reviewed at growing distances.
// Where it comes from: building up from one chord to the whole (forward chaining) and spaced recall have studies in
// music and other skills, though not with improvising over a progression; the order of the ideas is teaching tradition;
// 4 of 5, the days and the lengths are this page's own choice.
// Plain functions, no DOM: tests/js/train.mjs checks them.
import { scaleOf } from './harmony.js?v=1.14.0';
import { feelings, superArpeggio, MODE_INFO } from './melody.js?v=1.14.0';
import { scalesFor, scaleOver, resolves } from './improv.js?v=1.14.0';
import { TPB, BAR, slotsOf, wholeBars, totalBeats } from './rhythm.js?v=1.14.0';

const mod = (n, m) => ((n % m) + m) % m;
const same = (a, b) => a.name === b.name && a.label === b.label;

// ---- the notes of an idea over a chord. x: { chord, next (chord), tonic, field, blue (the I is a I7) }
/** Notes of the chord's own scale, by letter from the root (0 root, 2 the 3rd, 4 the 5th, 6 the 7th). */
const own = (chord, ks) => { const f = feelings(chord); return ks.map(k => ({ pc: f[k].note.pc, name: f[k].note.name, iv: f[k].iv, kind: f[k].kind, out: false })); };
const four = chord => own(chord, [0, 2, 4, 6]), three = chord => own(chord, [0, 2, 4]);
const pcs = notes => new Set(notes.map(n => n.pc));
const plus = (a, b) => [...a, ...b.filter(n => !a.some(m => m.pc === n.pc))];
/** A scale from the key's tonic, whatever the chord: the soloist stays, the chords move under it. */
function ofKey(x, scale) {
  const key = scaleOf(x.tonic, x.field)[0], root = x.chord.root;
  return scaleOver(x.chord, { id: 'key', scale, at: [mod(key.pc - root.pc, 12), mod(key.letter - root.letter, 7)], lv: 1, text: '' });
}
/** The key's pentatonic: the minor one in a minor key, in a blues and over a chord borrowed from the minor; else the major. */
const minorSide = x => x.field === 'minor' || x.blue || x.chord.borrowed;
const pent = x => ofKey(x, minorSide(x) ? 'minPent' : 'majPent'), bluesScale = x => ofKey(x, minorSide(x) ? 'blues' : 'majBlues');
const scaleTitle = s => ({ root: s.root, name: s.name });
const mode = chord => ({ root: chord.root.name, name: chord.scale.mode, notes: own(chord, [0, 1, 2, 3, 4, 5, 6]) });
/** The notes a half step below and above the 3rd of the chord that comes, to fall into it. */
function approaches(x) {
  const to = own(x.next || x.chord, [2])[0], have = own(x.chord, [0, 1, 2, 3, 4, 5, 6]);
  return [-1, 1].map(st => {
    const pc = mod(to.pc + st, 12), n = have.find(y => y.pc === pc);
    return { pc, name: n ? n.name : (st < 0 ? SHARP : FLAT)[pc], iv: n ? n.iv : OVER[mod(pc - x.chord.root.pc, 12)], kind: 'pull', out: !n };
  });
}
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const OVER = { 0: '1', 1: 'b9', 2: '9', 3: 'b3', 4: '3', 5: '11', 6: 'b5', 7: '5', 8: 'b13', 9: '13', 10: 'b7', 11: '7' };

/**
 * The ideas. on(x) gives { title: { root, name } or { chord }, notes, aim (the notes to land on) }; check: how a turn is
 * heard; line: the shape of the example; solo: false when it has no rung 3 (its turns already leave bars out);
 * when(bars): only for some progressions.
 */
export const IDEAS = {
  guide: { name: '3rd and 7th', check: 'land', line: 'long', text: 'Only two notes a chord, the ones that say which chord it is. Land on one of them as each chord starts: the harmony is heard without a band.',
    on: x => { const notes = own(x.chord, [2, 6]); return { title: { chord: x.chord.name }, notes, aim: notes }; } },
  arp: { name: "The chord's arpeggio", check: 'land', line: 'walk', text: "The chord's own notes, going up and down. Start from a different one each time (the inversions), always landing on a note of the chord on beat 1.",
    on: x => { const notes = four(x.chord); return { title: { chord: x.chord.name }, notes, aim: notes }; } },
  scale: { name: "The chord's scale", check: 'land', line: 'walk', text: 'Fill in between the notes of the chord with its scale. Beat 1 still belongs to the chord; the other notes pass through.',
    on: x => { const m = mode(x.chord); return { title: scaleTitle(m), notes: m.notes, aim: four(x.chord) }; } },
  approach: { name: 'Approach by half step', check: 'land', line: 'approach', text: 'On the last beat, play the note a half step below or above the 3rd of the chord that comes, and fall into it on beat 1.',
    on: x => ({ title: { chord: x.chord.name }, notes: plus(four(x.chord), approaches(x)), aim: own(x.chord, [2]) }) },
  upper: { name: 'Arpeggio from the 3rd', check: 'land', line: 'walk', text: 'The arpeggio that starts on the 3rd of the chord: the same chord without its root, plus the 9. A shape you know, a richer sound.',
    on: x => { const a = superArpeggio(x.chord, 'third'); return { title: { chord: a.name }, notes: a.notes, aim: a.notes }; } },
  tension: { name: 'Tensions on the dominant', check: 'land', line: 'walk', text: 'On the chord that pulls, the altered notes; on the others, their own scale. The tension only works if the next chord lets it go: land on a note of the chord.',
    on: x => {
      const own7 = x.chord.scale.notes[2].iv === '3' && x.chord.scale.notes[6].iv === 'b7', m = mode(x.chord);
      if (!own7) return { title: scaleTitle(m), notes: m.notes, aim: four(x.chord) };
      const list = scalesFor(x.chord, { next: x.next, field: x.field }), s = list.find(y => y.id === (resolves(x.chord, x.next) ? 'altered' : 'lyddom')) || list.find(y => y.id === 'altered') || list.find(y => y.id === 'mode');
      return { title: scaleTitle(s), notes: s.notes, aim: s.notes.filter(n => n.iv !== '1' && n.kind !== 'avoid') };
    } },
  box: { name: 'The pentatonic of the key', check: 'in', line: 'riff', text: 'Five notes for the whole song: the chords change under you and you stay. Short phrases, with silence between them.',
    on: x => { const s = pent(x); return { title: scaleTitle(s), notes: s.notes, aim: s.notes }; } },
  blue: { name: 'The blue notes', check: 'in', line: 'riff', text: 'The pentatonic plus the note between two of its notes. Slide or bend through it; do not stop on it.',
    on: x => { const s = bluesScale(x); return { title: scaleTitle(s), notes: s.notes, aim: s.notes }; } },
  call: { name: 'Call and response', check: 'turn', line: 'riff', solo: false, text: 'The page plays a phrase of two bars and you answer in the next two. Repeat its rhythm and change the end.',
    on: x => { const s = bluesScale(x); return { title: scaleTitle(s), notes: s.notes, aim: s.notes }; } },
  mix: { name: 'Major and minor mixed', check: 'in', line: 'riff', text: 'The major pentatonic over the I and the V, the minor one over the IV: only the 3rd changes, and it is the sound of the great blues solos.', when: bars => isBlue(bars),
    on: x => { const s = ofKey(x, x.chord.d === 3 ? 'minPent' : 'majPent'); return { title: scaleTitle(s), notes: s.notes, aim: s.notes }; } },
  lead: { name: "The V7's own note", check: 'land', line: 'walk', text: 'In a minor key the V7 has a note the pentatonic has not: its 3rd, the leading note. Stay in the pentatonic and land on that note when the V7 comes.', when: bars => bars.some(b => b.base.scale.mode === 'Phrygian dominant'),
    on: x => {
      if (x.chord.scale.mode !== 'Phrygian dominant') { const s = pent(x); return { title: scaleTitle(s), notes: s.notes, aim: s.notes.filter(n => pcs(four(x.chord)).has(n.pc)) }; }
      const m = mode(x.chord); return { title: scaleTitle(m), notes: m.notes, aim: own(x.chord, [2]) };
    } },
  land: { name: "Rest on the chord's note", check: 'land', line: 'riff', text: 'The same pentatonic, but as each chord starts you are on a note of that chord. This is what makes a solo sound like the song.',
    on: x => { const s = pent(x), t = three(x.chord); return { title: scaleTitle(s), notes: plus(t, s.notes), aim: t }; } },
  triad: { name: 'The triads', check: 'land', line: 'walk', text: 'Only the three notes of each chord, near where your hand already is. Riffs and melodies of rock and pop are made of them.',
    on: x => { const t = three(x.chord); return { title: { chord: `${x.chord.root.name}${triadOf(x.chord)}` }, notes: t, aim: t }; } },
  motif: { name: 'A motif that comes back', check: 'land', line: 'motif', text: 'Three or four notes with a strong rhythm. Repeat them over each chord and change only the note you land on: the ear follows the idea.',
    on: x => { const s = pent(x), t = three(x.chord); return { title: scaleTitle(s), notes: plus(t, s.notes), aim: t }; } },
  add9: { name: 'The 9th for colour', check: 'land', line: 'walk', text: 'The triad plus its 9th, the open sound of modern rock. Where the 9th clashes, the 4th or the 7th takes its place.',
    on: x => {
      const extra = own(x.chord, [1, 3, 6]).find((n, k) => k === 2 || n.kind === 'color'), from = n => mod(n.pc - x.chord.root.pc, 12);
      const notes = plus(three(x.chord), [extra]).sort((a, b) => from(a) - from(b));
      return { title: { chord: `${x.chord.root.name}${triadOf(x.chord)}${extra.iv === 'b7' ? '7' : `(${extra.iv})`}` }, notes, aim: notes };
    } },
  colour: { name: 'The colour note', check: 'land', line: 'long', text: 'Each mode has one note that makes it that mode. Land on it and hear how it changes the chord; then go back to the root.',
    on: x => { const m = mode(x.chord), c = m.notes.find(n => n.iv === MODE_INFO[x.chord.scale.mode]?.color) || m.notes[6]; return { title: scaleTitle(m), notes: plus(four(x.chord), [c]), aim: [c] }; } },
  modeall: { name: 'The whole mode', check: 'in', line: 'walk', text: 'The seven notes, starting from any of them. There is no hurry to resolve: listen to what each one does over the chord.',
    on: x => { const m = mode(x.chord); return { title: scaleTitle(m), notes: m.notes, aim: four(x.chord) }; } },
  space: { name: 'Space', check: 'turn', line: 'space', solo: false, turn: 1, text: 'One bar playing, one bar of silence. Few notes, held: the silence is part of the phrase.',
    on: x => { const m = mode(x.chord); return { title: scaleTitle(m), notes: m.notes, aim: four(x.chord) }; } },
  modmotif: { name: 'A motif that grows', check: 'land', line: 'motif', text: 'A small motif, repeated and moved up or down the mode. Change one thing at a time: a note, the rhythm or the height.',
    on: x => { const m = mode(x.chord), calm = m.notes.filter(n => n.kind !== 'avoid'); return { title: scaleTitle(m), notes: calm, aim: plus(four(x.chord), calm.filter(n => n.iv === MODE_INFO[x.chord.scale.mode]?.color)) }; } },
  pentup: { name: 'A pentatonic from another note', check: 'in', line: 'riff', text: 'A shape your hand already knows, started on another note of the chord: five notes, and every one of them has colour.',
    on: x => { const list = scalesFor(x.chord, { next: x.next, field: x.field }), s = ['pent5', 'pent9', 'pent3', 'pent4', 'keypent', 'minpent'].map(id => list.find(y => y.id === id)).find(Boolean); return { title: scaleTitle(s), notes: s.notes, aim: s.notes }; } },
};
const triadOf = c => { const t = c.scale.notes; return t[2].iv === 'b3' ? (t[4].iv === 'b5' ? '°' : 'm') : ''; };

/** The languages: the ideas in the order they are taught, how the band plays, and how long a chord lasts on the last
 *  rung (times its length in the progression) or, for a form, how fast it goes (against the tempo chosen). */
export const LANGS = [
  { id: 'jazz', name: 'Jazz', ideas: ['guide', 'arp', 'scale', 'approach', 'upper', 'tension'], comp: 'charleston', beat: 'Swing', swing: true, bpm: 90, alone: 4, pair: 2, times: [4, 2, 1, 0.5],
    text: 'The chords rule: every change is heard in the solo.' },
  { id: 'blues', name: 'Blues', ideas: ['box', 'blue', 'call', 'guide', 'mix', 'lead', 'upper'], comp: 'shuffle', beat: 'Blues shuffle', swing: true, bpm: 80, alone: 4, pair: 2, times: [4, 2, 1],
    text: 'The phrase rules: few notes, blue notes, question and answer.' },
  { id: 'rock', name: 'Rock and pop', ideas: ['box', 'land', 'lead', 'triad', 'motif', 'add9'], comp: 'halves', beat: 'Rock', swing: false, bpm: 90, alone: 4, pair: 2, times: [4, 2, 1],
    text: 'The melody rules: one scale, and the note of the chord where it counts.' },
  { id: 'modal', name: 'Modal', ideas: ['colour', 'modeall', 'space', 'modmotif', 'pentup'], comp: 'whole', beat: 'Slow swing', swing: true, bpm: 80, alone: 8, pair: 4, times: [8, 4, 2],
    text: 'The colour rules: one chord for a long time, and what each note does over it.' },
];
export const langOf = id => LANGS.find(l => l.id === id) || LANGS[0];
/** Drums only the training uses, in the shape of the Looper's beats (rows in PIECES order; the hi-hat plays the ride). */
export const MORE_BEATS = {
  Swing: { swing: 0.66, rows: ['x.......x.......', '', 'x...x.x.x...x.x.', '', '', '', '', '', '....x.......x...'] },
  'Slow swing': { swing: 0.66, rows: ['x...............', '', 'x...x...x...x.x.', '', '', '', '', '', '............x...'] },
};
const FORM_BARS = 8, FASTER = [0.7, 0.85, 1, 1.15], LONGEST = 32, ROUND = 24;

/** A beat over `bars` bars: [{ at (s), p (PIECES), gain }]. beat: the Looper's (rows, or { rows, swing }) or one of MORE_BEATS. */
export function drumHits(beat, bars, beatS) {
  if (!beat) return [];
  const rows = Array.isArray(beat) ? beat : beat.rows, sw = Array.isArray(beat) ? 0.5 : beat.swing, out = [];
  for (let b = 0; b < bars; b++) rows.forEach((r, p) => { for (let i = 0; i < r.length; i++) if (r[i] === 'x') out.push({ at: (b * 4 + Math.floor(i / 4) + [0, 0.25, sw, 0.75][i % 4]) * beatS, p, gain: i % 4 ? 0.6 : 1 }); });
  return out.sort((a, b) => a.at - b.at);
}

/** The I of the progression is a I7: a blues, where the minor pentatonic of the key goes over a major chord. */
export const isBlue = bars => bars.some(b => b.base.d === 0 && b.base.scale.notes[2].iv === '3' && b.base.scale.notes[6].iv === 'b7');
/** The ideas of a language for these bars: [{ id, ...IDEAS[id] }]. */
export function ideasFor(lang, bars) { return langOf(lang).ideas.filter(id => !IDEAS[id].when || IDEAS[id].when(bars)).map(id => ({ id, ...IDEAS[id] })); }

// ---- the rungs
/** The progression's chords with their length in beats, a chord repeated bar after bar as one: [{ i (its bar), beats }]. */
function joined(bars) {
  const out = [];
  bars.forEach((b, i) => { const was = out[out.length - 1]; if (was && same(bars[was.i].base, b.base)) was.beats += b.beats; else out.push({ i, beats: b.beats }); });
  return out;
}
/** The different chords, in order of appearance: [bar index]. */
export function chordsIn(bars) { return bars.map((_, i) => i).filter(i => bars.findIndex(b => same(b.base, bars[i].base)) === i); }
/** The different changes of chord, going round: [{ a, b (bar indexes), times }]. */
export function changesIn(bars) {
  const list = joined(bars), out = []; if (list.length < 2) return out;
  list.forEach((x, k) => {
    const a = bars[x.i].base, y = list[(k + 1) % list.length], b = bars[y.i].base; if (same(a, b)) return;
    const was = out.find(c => same(bars[c.a].base, a) && same(bars[c.b].base, b));
    if (was) was.times++; else out.push({ a: x.i, b: y.i, times: 1 });
  });
  return out;
}
export const isForm = bars => bars.reduce((a, b) => a + b.beats, 0) >= FORM_BARS * 4;
/**
 * The rungs of a language over the bars, for an idea: [{ id (the same in every key), rung (1..4), chords (names to show),
 * plan: [{ i (bar), beats }], ask (bar index of the only chord to play on, or null), tempo (times the one chosen), times
 * (how much longer each chord lasts), plain (every chord of the progression lasts one bar) }].
 */
export function stepsOf(bars, lang, idea = null) {
  if (!bars.length) return [];
  const L = langOf(lang), only = chordsIn(bars), total = bars.reduce((a, b) => a + b.beats, 0), form = isForm(bars), out = [];
  const nm = i => bars[i].base.name, lb = i => bars[i].base.label;
  for (const i of only) out.push({ id: `c:${lb(i)}`, rung: 1, chords: [nm(i)], plan: [{ i, beats: L.alone * 4 }], ask: null, tempo: 1 });
  if (only.length < 2) return out;
  for (const c of changesIn(bars)) out.push({ id: `p:${lb(c.a)}>${lb(c.b)}`, rung: 2, chords: [nm(c.a), nm(c.b)], plan: [{ i: c.a, beats: L.pair * 4 }, { i: c.b, beats: L.pair * 4 }], ask: null, tempo: 1, times: c.times });
  const stretch = t => { const list = joined(bars).map(x => ({ i: x.i, beats: x.beats * t })), len = wholeBars(list.map(x => x.beats)); return list.map((x, k) => ({ ...x, beats: len[k] })); };
  const asIs = () => { const len = wholeBars(bars.map(b => b.beats)); return bars.map((_, i) => ({ i, beats: len[i] })); };
  if (!idea || IDEAS[idea].solo !== false) {
    const t = form ? 1 : [L.pair, 2, 1].find(k => k * total <= LONGEST * 2) || 1;
    for (const i of only) out.push({ id: `f:${lb(i)}`, rung: 3, chords: [nm(i)], plan: form ? asIs() : stretch(t), ask: i, tempo: 1 });
  }
  if (form) for (const k of FASTER) out.push({ id: `t:${Math.round(k * 100)}`, rung: 4, chords: [], plan: asIs(), ask: null, tempo: k });
  else {
    const plain = bars.every(b => b.beats === 4), short = Math.min(...joined(bars).map(x => x.beats));
    for (const t of L.times) if (t * total <= LONGEST * 4 && t * short >= 2) out.push({ id: `w:${t}`, rung: 4, chords: [], plan: stretch(t), ask: null, tempo: 1, times: t, plain });
  }
  return out;
}

// ---- a round: the rung going round for a minute or so
/**
 * { slots: [{ i (bar of the progression), start, beats, chord, next (the chord it changes to, null when it is alone), ask, title,
 *   notes, aim }],
 *   checks: [{ at, len (ticks), slot, kind: 'land' | 'in' | 'rest', bar }], bars, lap (bars of one time round), laps, call }.
 * A check of kind 'rest' is a bar to be left silent. key: { tonic, field }; opts: { laps }.
 */
export function round(step, bars, key, idea, { laps = 0 } = {}) {
  const I = IDEAS[idea], blue = isBlue(bars), lapBeats = step.plan.reduce((a, p) => a + p.beats, 0), lap = lapBeats / 4;
  const n = laps || Math.max(1, Math.round(ROUND / lap)), plan = Array.from({ length: n }, () => step.plan).flat();
  const chordAt = k => bars[plan[mod(k, plan.length)].i].base;
  // the chord it changes to, not the same chord held one more bar
  const after = k => { for (let j = 1; j < step.plan.length; j++) if (!same(chordAt(k + j), chordAt(k))) return chordAt(k + j); return null; };
  const slots = slotsOf(plan.map(p => p.beats)).map((s, k) => {
    const chord = chordAt(k), next = after(k), on = I.on({ ...key, blue, chord, next });
    return { ...s, i: plan[k].i, chord, next, ask: step.ask === null || same(chord, bars[step.ask].base), ...on };
  });
  const turn = I.check === 'turn' ? I.turn || 2 : 0, mine = b => (turn ? (I.line === 'space' ? Math.floor(b / turn) % 2 === 0 : Math.floor(b / turn) % 2 === 1) : true);
  const checks = spansOf({ slots }).filter(x => slots[x.k].ask).map(x => ({ at: x.at, len: x.len, slot: x.k, bar: x.bar, kind: turn ? (mine(x.bar) ? 'in' : 'rest') : I.check }));
  return { slots, checks, bars: totalBeats(slots) / 4, lap, laps: n, turn, mine };
}
/** The round bar by bar, and chord by chord inside a bar: [{ k (slot), at, len (ticks), bar }]. */
export function spansOf(R) {
  const out = [];
  R.slots.forEach((s, k) => { for (let t = 0; t < s.beats * TPB;) { const at = s.start * TPB + t, len = Math.min(BAR - (at % BAR), s.beats * TPB - t); out.push({ k, at, len, bar: Math.floor(at / BAR) }); t += len; } });
  return out;
}
/** The check a moment (in ticks) belongs to, or -1: for a landing, from half a beat before its beat 1. */
export function checkAt(R, tick) {
  let k = -1;
  R.checks.forEach((c, i) => { const from = c.at - (c.kind === 'land' ? TPB / 2 : 0); if (tick >= from && tick < c.at + c.len) k = i; });
  return k;
}
/**
 * A note heard, against the round. was: the results so far, by check: { r ('ok' | 'early' | 'late' | 'wrong'), err (ms),
 * hit, all }. Returns the check it changed, or -1. A landing is right within half a beat of its beat 1, and on time within
 * onTime ms; a right note there takes the place of a wrong one (a slide into it). in/out counts every note of the turn.
 */
export function hearNote(R, was, midi, tick, tickMs, onTime = 70) {
  const k = checkAt(R, tick); if (k < 0) return -1;
  const c = R.checks[k], s = R.slots[c.slot], pc = mod(midi, 12), w = was[k] || (was[k] = { r: null, hit: 0, all: 0 });
  const inside = s.notes.some(n => n.pc === pc);
  if (c.kind === 'rest') {
    if (tick < c.at + TPB && R.checks[k - 1]?.kind === 'in') { if (!w.all) was[k] = undefined; return -1; }     // a phrase may end on the next beat 1
    const to = R.checks[k + 1];
    if (to?.kind === 'in' && to.at === c.at + c.len && tick >= to.at - TPB) { if (!w.all) was[k] = undefined; return hearNote(R, was, midi, to.at, tickMs, onTime); }     // nor is it wrong to start one on the beat before
    w.all++; w.r = 'wrong'; return k;
  }
  if (c.kind === 'in') { w.all++; if (inside) w.hit++; w.r = w.hit / w.all >= 0.8 ? 'ok' : 'wrong'; return k; }
  const off = tick - c.at, err = off * tickMs, on = err >= -onTime;         // before that, another note is the way into the landing
  if (on || inside) { w.all++; if (inside) w.hit++; }
  if (Math.abs(off) > TPB / 2) return k;                        // after the landing: it only counts as in or out
  if (s.aim.some(n => n.pc === pc)) {
    if (w.r && w.r !== 'wrong' && Math.abs(w.err) <= Math.abs(err)) return k;
    w.err = err; w.r = Math.abs(err) <= onTime ? 'ok' : err < 0 ? 'early' : 'late';
  } else if (!w.r && on) w.r = 'wrong';
  return k;
}
/**
 * What the round was worth: { right, onTime, of, pct (0..1), hit, all (notes in the idea, notes heard), heard, few, mean (ms) }.
 * A bar to rest in counts when it was silent. In the free bars ('in') silence is part of the phrase and is left out of the
 * count, but with something played in fewer than two of every five of them there is nothing to judge (few: worth 0).
 */
export function score(R, was) {
  let right = 0, onTime = 0, hit = 0, all = 0, of = 0, free = 0, played = 0, heard = false; const errs = [];
  R.checks.forEach((c, k) => {
    const w = was[k], some = !!w && (w.all > 0 || !!w.r);
    if (c.kind !== 'rest' && some) { heard = true; hit += w.hit; all += w.all; }
    if (c.kind === 'in') { free++; if (!some) return; played++; }
    const r = c.kind === 'rest' ? (some ? 'wrong' : 'ok') : w?.r;
    of++; if (r && r !== 'wrong') right++; if (r === 'ok') onTime++;
    if (Number.isFinite(w?.err)) errs.push(w.err);
  });
  const few = !heard || (free > 0 && played < free * 0.4);
  return { right, onTime, of, pct: of && !few ? right / of : 0, hit, all, heard, few, mean: errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : 0 };
}

// ---- an example of the idea
const CELLS = {
  long: [[[0, 24], [24, 24]]],
  walk: [[[0, 6], [6, 6], [12, 6], [18, 6], [24, 6], [30, 6], [36, 12]]],
  riff: [[[0, 12], [12, 6], [18, 6], [24, 18]], [[0, 6], [6, 6], [12, 12], [30, 6], [36, 12]]],
  motif: [[[0, 12], [12, 6], [18, 12]]],
  space: [[[0, 24], [30, 18]]],
  approach: [[[0, 12], [12, 12], [24, 12], [36, 12]]],
};
const MOTIF = [0, 1, 2, -1];
/** An example over a round: [{ bar (slot), start, dur (ticks), midi }], on the bars asked for (call and response: the
 *  call, on the page's bars). Beat 1 of each bar is one of the notes to land on, near the one before. */
export function ideaLine(R, idea) {
  const I = IDEAS[idea], cells = CELLS[I.line], lo = 55, hi = 79, out = []; let last = 65, dir = 1;
  const near = (list, to) => { let best = null; for (let m = lo; m <= hi; m++) if (list.has(m % 12) && (best === null || Math.abs(m - to) < Math.abs(best - to))) best = m; return best; };
  const spans = spansOf(R).map(x => ({ ...x, s: R.slots[x.k] }));
  const plays = x => x.s.ask && (R.turn ? (I.line === 'space' ? R.mine(x.bar) : !R.mine(x.bar)) : true);
  spans.forEach((x, n) => {
    if (!plays(x)) return;
    const pool = []; for (let m = lo; m <= hi; m++) if (x.s.notes.some(y => y.pc === m % 12)) pool.push(m);
    const target = near(pcs(x.s.aim), last), cell = cells[n % cells.length].filter(([a]) => a < x.len).map(([a, d]) => [a, Math.min(d, x.len - a)]);
    let at = pool.indexOf(target); const home = at;
    cell.forEach(([a, d], j) => {
      let m = target;
      if (j) {
        if (I.line === 'motif') m = pool[Math.max(0, Math.min(pool.length - 1, home + MOTIF[j % MOTIF.length]))];
        else if (I.line === 'approach') {
          const y = spans[(n + 1) % spans.length], calm = pool.filter(p => four(x.s.chord).some(t => t.pc === p % 12));
          if (j === cell.length - 1 && (!x.s.next || !same(y.s.chord, x.s.chord))) m = near(pcs(y.s.aim), last) - 1; else { const h = calm.indexOf(near(new Set(calm.map(p => p % 12)), target)); m = calm[Math.max(0, Math.min(calm.length - 1, h + j))]; }
        } else {
          if (at + dir < 0 || at + dir >= pool.length || (I.line !== 'walk' && Math.abs(pool[at + dir] - target) > 9)) dir = -dir;
          at = Math.max(0, Math.min(pool.length - 1, at + dir)); m = pool[at];
        }
      }
      out.push({ bar: x.k, start: x.at + a, dur: d, midi: m }); last = m;
    });
    if (I.line === 'motif' || I.line === 'long') last = target;
    if (I.line === 'riff') dir = -dir;
  });
  return out;
}

// ---- what stays
export const PASS = 0.8, REVIEW = [1, 3, 7, 21, 60];
/** Today as a number of days, in this computer's time. */
export const dayOf = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5);
/**
 * The memory of a rung after a round worth `pct` on `day`: { box, due (day), day, best, tries }. Passing the first time
 * puts it in box 1, to be played again the next day; when it is due, only the first round of the day counts: right, it is
 * kept and comes back later each time (REVIEW, days); wrong, it goes back to be learned.
 */
export function record(was, pct, day) {
  const e = was ? { ...was } : { box: 0, due: 0, day: 0, best: 0, tries: 0 }, ok = pct >= PASS - 1e-9;
  e.tries++; e.best = Math.max(e.best, Math.round(pct * 100) / 100);
  if (e.box === 0) { if (ok) { e.box = 1; e.due = day + REVIEW[0]; } }
  else if (day >= e.due) { if (ok) { e.box = Math.min(REVIEW.length, e.box + 1); e.due = day + REVIEW[e.box - 1]; } else { e.box = 0; e.due = 0; } }
  e.day = day;
  return e;
}
/** 'new', 'tried', 'today' (it came out; to be confirmed on another day), 'due' (to be played today) or 'kept'. */
export function stateOf(e, day) { return !e ? 'new' : e.box === 0 ? 'tried' : day >= e.due ? 'due' : e.box === 1 ? 'today' : 'kept'; }
/** The keys of a log to be played again today, the longest overdue first. */
export function dueIn(log, day) { return Object.entries(log).filter(([, e]) => stateOf(e, day) === 'due').sort((a, b) => a[1].due - b[1].due).map(([k]) => k); }
/** A log read back from the browser: anything broken is left out, and the oldest go when there are too many. */
export function cleanLog(raw, max = 2000) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const num = v => Number.isFinite(v) && v >= 0;
  return Object.fromEntries(Object.entries(raw).filter(([k, e]) => k.split('|').length === 5 && e && num(e.box) && num(e.due) && num(e.day))
    .map(([k, e]) => [k, { box: Math.min(REVIEW.length, Math.floor(e.box)), due: e.due, day: e.day, best: num(e.best) ? Math.min(1, e.best) : 0, tries: num(e.tries) ? e.tries : 0 }])
    .sort((a, b) => b[1].day - a[1].day).slice(0, max));
}
