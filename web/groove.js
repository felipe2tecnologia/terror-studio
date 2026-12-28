// Learning the drums on the Study page: what is played, how a round is graded and what comes next. The beats themselves
// are in groove_lessons.js, by tracks.
//   exercises    each beat is practised in several ways: by parts (the hand that keeps the time, with the snare, with
//                the kick, everything, with a band), with variations, with fills, faster and faster, with the click going
//                away, from memory, heard and played back, and with a bar left free for a fill of one's own.
//   a round      8 bars or so (compose), graded on its own (grade): each note is right, early, late, missed or hit on the
//                wrong pad. The delay of the kit and of the device is found from the hits themselves and taken off, so
//                nothing has to be calibrated; what is left is what the player does.
//   what next    4 of 5 right: the next step, or the same faster, up to the lesson's tempo. Twice not: slower, or only the
//                two beats where it trips ("hard spot"), then back a little slower.
//   the days     a lesson learned comes back on later days (train.js: record), further apart each time; today's practice
//                (dailyPlan) puts hands, review, coordination, a new beat, fills and the band in a row.
// Taking a movement apart and joining it, going slow first and coming back on other days are old teaching practice; 4 of 5,
// the tempos and the lengths are this page's own choice.
// Plain functions, no DOM: tests/js/groove.mjs checks them.
import { TRACKS } from './groove_lessons.js?v=1.14.0';
export { TRACKS };

/** Ticks per beat: a sixteenth is 3, an eighth 6, a triplet 4. A bar of 4/4 has 48. */
export const TPB = 12;
export const PASS = 0.8, GREAT = 0.95, SLOWEST = 40, FASTEST = 200, UP = 5;
/** The pieces by their letter in a lesson, from the top lane down. */
export const LETTER = { c: 'crash', r: 'ride', h: 'hihat', o: 'openhat', t: 'tom1', m: 'tom2', f: 'floor', s: 'snare', i: 'rim', k: 'kick', p: 'pedal' };
export const PIECES = Object.values(LETTER);
/** Pieces drawn on another's lane: the open hi-hat is the hi-hat, the rim is the snare. */
export const LANE = { openhat: 'hihat', rim: 'snare' };
export const laneOf = p => LANE[p] || p;
/** How each piece sounds with the Looper's kit (PIECES order there): the ride, the second tom and the pedal are made of a
 *  near one, faster or slower, and `cut` ends a sound early (s). */
export const VOICE = { kick: { p: 0 }, snare: { p: 1 }, rim: { p: 8 }, hihat: { p: 2 }, openhat: { p: 3, cut: 0.35 }, crash: { p: 5 }, ride: { p: 5, rate: 1.5, gain: 0.5, cut: 0.3 }, tom1: { p: 7 }, tom2: { p: 7, rate: 0.8 }, floor: { p: 6 }, pedal: { p: 2, rate: 0.8, gain: 0.6 } };
const TIME = ['hihat', 'openhat', 'ride'], FEET = ['kick', 'pedal'];
/** Pieces near enough to stand for each other when only one of them is asked for: any tom, any cymbal, the hi-hat however open. */
const FAMILY = { hihat: 'hat', openhat: 'hat', crash: 'cym', ride: 'cym', tom1: 'tom', tom2: 'tom', floor: 'tom', snare: 'snare', rim: 'snare', kick: 'kick', pedal: 'pedal' };
export function fold(p, asked) { if (asked.has(p)) return p; for (const a of asked) if (FAMILY[a] === FAMILY[p]) return a; return p; }

// ---- the lessons
const trackById = new Map(TRACKS.flatMap(t => t.lessons.map(l => [l.id, t.id])));
export const LESSONS = TRACKS.flatMap(t => t.lessons);
const byId = new Map(LESSONS.map(l => [l.id, l]));
export const lessonOf = (id, mine = []) => byId.get(id) || mine.find(l => l.id === id) || LESSONS[0];
export const trackOf = id => trackById.get(id) || 'mine';
/** { n (counts in a bar), u (ticks a count), T (ticks a bar), click (ticks between clicks) }. */
export function meterOf(l) { const [n, u] = l.meter || [4, TPB]; return { n, u, T: n * u, click: u === 4 ? TPB : u }; }

/** A bar's strokes: [{ t (tick), p (piece), v ('x', 'X' loud, 'g' soft), hand ('R', 'L') }], in time order. */
export function strokes(bar, T = 48) {
  const out = [], rank = p => PIECES.indexOf(p);
  for (const [k, p] of Object.entries(LETTER)) { const r = bar[k]; if (r) for (let i = 0; i < r.length; i++) if (r[i] !== '.') out.push({ t: i * T / r.length, p, v: r[i] }); }
  out.sort((a, b) => a.t - b.t || rank(a.p) - rank(b.p));
  if (bar.H) { let i = 0; for (const s of out) if (!FEET.includes(s.p)) s.hand = bar.H[i++]; }
  return out;
}
/** A lesson's bars as strokes; a beat made anew each round takes its seed. */
export function barsOf(lesson, seed = 1) {
  const { T } = meterOf(lesson); if (!lesson.gen) return lesson.bars.map(b => strokes(b, T));
  const r = random(seed); return Array.from({ length: 4 }, () => strokes(GENS[lesson.gen](r), T)).flatMap(b => [b, b]);   // four beats, each twice
}
export function piecesIn(bars) { const has = new Set(bars.flat().map(s => s.p)); return PIECES.filter(p => has.has(p)); }

// ---- beats made of chance: a seed gives the same ones again, so a round can be repeated
export function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, xs) => xs[Math.floor(r() * xs.length)], line = (n, on, c = 'x') => Array.from({ length: n }, (_, i) => (on.includes(i) ? c : '.')).join('');
const E = 'x.x.x.x.x.x.x.x.', Q = 'x...x...x...x...', BB = '....x.......x...', K13 = 'x.......x.......', OFF = '..x...x...x...x.', SH = 'x.xx.xx.xx.x', SW = 'x..x.xx..x.x', B3 = '...x.....x..';
/** Some of `from`, between lo and hi of them, never more than `row` neighbours in a row. */
function some(r, from, lo, hi, row = 2) {
  for (let tries = 0; ; tries++) {
    const want = lo + Math.floor(r() * (hi - lo + 1)), left = [...from], got = []; while (got.length < want && left.length) got.push(left.splice(Math.floor(r() * left.length), 1)[0]);
    got.sort((a, b) => a - b); let run = 1, most = 1; for (let i = 1; i < got.length; i++) { run = from.indexOf(got[i]) - from.indexOf(got[i - 1]) === 1 ? run + 1 : 1; most = Math.max(most, run); }
    if (most <= row || tries > 30) return got;
  }
}
const EVEN = [0, 2, 4, 6, 8, 10, 12, 14], kick8 = r => line(16, [0, ...some(r, EVEN.slice(1), 1, 4)]);
const CELLS = ['x...', 'x.x.', 'xxxx', 'x.xx', 'xxx.', 'x..x', 'xx.x'], THIRDS = ['x..', 'xxx', 'x.x', 'xx.', '.xx'];
const cells = (r, set, n = 4) => { let s = pick(r, set); while (s.length < n * set[0].length) s += pick(r, set); return s; };
/** A line of strokes shared by snare and kick; the first is the kick's, and neither gets more than `row` in a row. */
function shared(r, str, row = 2) {
  let s = '', k = '', was = '', run = 0; for (let i = 0; i < str.length; i++) {
    if (str[i] === '.') { s += '.'; k += '.'; continue; }
    let to = i === 0 ? 'k' : r() < 0.5 ? 'k' : 's'; if (to === was && run >= row) to = to === 'k' ? 's' : 'k'; run = to === was ? run + 1 : 1; was = to; s += to === 's' ? 'x' : '.'; k += to === 'k' ? 'x' : '.';
  }
  return { s, k };
}
export const GENS = {
  kick4: r => ({ h: E, s: BB, k: line(16, [0, ...some(r, [4, 8, 12], 1, 2, 3)]) }),
  kick8: r => ({ h: E, s: BB, k: kick8(r) }), under: r => ({ h: Q, s: BB, k: kick8(r) }), off: r => ({ h: OFF, s: BB, k: kick8(r) }), foot: r => ({ r: E, p: BB, s: BB, k: kick8(r) }),
  kick16: r => ({ h: E, s: BB, k: line(16, [0, ...some(r, [2, 3, 5, 6, 7, 8, 9, 10, 11, 14, 15], 2, 4, 1)]) }),
  snare8: r => ({ h: E, k: K13, s: line(16, some(r, [2, 4, 6, 10, 12, 14], 2, 4)) }),
  linear8: r => ({ h: E, ...shared(r, line(16, [0, ...some(r, EVEN.slice(1), 4, 6, 4)])) }),
  lin16: r => { const out = { h: '', s: '', k: '' }; let was = '', hand = 0; for (let i = 0; i < 16; i++) { let p = i === 0 ? 'k' : i === 4 || i === 12 ? 's' : pick(r, ['h', 'h', 's', 'k', '']); if (p && p === was) p = i === 4 || i === 12 ? p : ''; if (p === 's' && (i === 3 || i === 11)) p = 'h'; if (p === 'h' && was === 'h') p = ''; for (const c of 'hsk') out[c] += c === p ? (c === 's' ? (i === 4 || i === 12 ? 'X' : 'g') : 'x') : '.'; was = p; hand++; } return out; },
  trip: r => ({ h: SH, s: B3, k: line(12, [0, ...some(r, [2, 5, 6, 8, 11], 1, 3)]) }),
  comp: r => ({ r: SW, p: B3, s: line(12, some(r, [2, 3, 5, 6, 8, 9, 11], 1, 3, 1)) }),
  read4: r => ({ s: line(16, some(r, [0, 4, 8, 12], 2, 3, 4)) }), read8: r => ({ s: line(16, some(r, EVEN, 4, 6, 4)) }),
  read8off: r => ({ s: line(16, [...some(r, [2, 6, 10, 14], 2, 4, 4), ...some(r, [0, 4, 8, 12], 1, 2, 4)]) }),
  read16: r => ({ s: cells(r, CELLS) }), read3: r => ({ s: cells(r, THIRDS) }),
  sk8: r => shared(r, line(16, [0, ...some(r, EVEN.slice(1), 4, 6, 4)])), sk16: r => shared(r, cells(r, CELLS)),
  kit: r => ({ h: pick(r, [E, E, Q, OFF]), s: pick(r, [BB, BB, '....x.........x.', '......x.....x...', '....x..x....x...']), k: pick(r, [kick8, kick8, () => line(16, [0, ...some(r, [3, 6, 8, 10, 11, 14], 1, 3, 1)])])(r) }),
};

// ---- the ways of practising a beat
/** need(lesson): what the exercise asks of a beat. */
const fixed = l => !l.gen, beat = l => !l.gen && !l.fill && piecesIn(barsOf(l)).filter(p => !FEET.includes(p)).length > 0 && piecesIn(barsOf(l)).length > 1 && !l.bars[0].H;
export const EXERCISES = [
  { id: 'parts', name: 'By parts', tip: 'One limb, then two, then the whole beat, and at the end with a band.' },
  { id: 'vary', name: 'Variations', need: beat, tip: 'The beat changes every two bars: another hi-hat, another kick. The 2 and 4 stay.' },
  { id: 'fills', name: 'With fills', need: beat, tip: 'Three bars of the beat and a fill, another one each time. Come back on the crash.' },
  { id: 'speed', name: 'Speed', tip: 'Four bars, and each time it comes out the next is faster. How far do you get?' },
  { id: 'dark', name: 'Click goes away', tip: 'Two bars with the click, two in silence. Do you come back together with it?' },
  { id: 'memory', name: 'By heart', need: fixed, tip: 'The strokes show for two bars and then disappear. Go on.' },
  { id: 'echo', name: 'Hear and repeat', tip: 'The page plays a bar and you play it back, with nothing written.' },
  { id: 'solo', name: 'Your own fill', need: l => beat(l) || !!l.fill, tip: 'Three bars of the beat and one that is yours: play what you like, and be back on 1.' },
];
export const exercisesOf = l => EXERCISES.filter(x => !x.need || x.need(l));
export const exerciseOf = (l, id) => exercisesOf(l).find(x => x.id === id) || EXERCISES[0];

const NAMES = { kick: 'Kick', snare: 'Snare', rim: 'Rim', hihat: 'Hi-hat', openhat: 'Hi-hat', ride: 'Ride', crash: 'Crash', tom1: 'Toms', tom2: 'Toms', floor: 'Floor tom', pedal: 'Left foot' };
/** The steps of "by parts": [{ id, name, pieces (asked of the player), bars (all the strokes), band }]. */
export function stepsOf(lesson, seed = 1) {
  const bars = barsOf(lesson, seed), all = piecesIn(bars), end = [{ id: 'all', name: 'All together', pieces: all, bars }]; if (lesson.band) end.push({ id: 'band', name: 'With the band', pieces: all, bars, band: true });
  if (lesson.gen || all.length < 2) return end;
  if (lesson.fill !== undefined) return [{ id: 'fill', name: 'The fill alone', pieces: piecesIn([bars[lesson.fill]]), bars: [bars[lesson.fill]] }, ...end];
  const time = all.filter(p => TIME.includes(p)), lead = time.length ? time : all.filter(p => p === 'floor' || p === 'crash').slice(0, 1), rest = all.filter(p => !lead.includes(p));
  if (!lead.length) return [...['kick', 'snare', 'pedal', 'rim'].filter(p => all.includes(p)).map(p => ({ id: p, name: NAMES[p], pieces: [p], bars })), ...end];
  const first = NAMES[lead[0]], ids = { snare: 'hs', rim: 'hs', kick: 'hk', pedal: 'hp' };
  return [{ id: 'hihat', name: first, pieces: lead, bars }, ...(rest.length > 1 ? rest.filter(p => ids[p]).map(p => ({ id: ids[p], name: `${first} + ${NAMES[p].toLowerCase()}`, pieces: [...lead, p], bars })) : []), ...end];
}
/** Only the two beats around a stroke (`tick` from the start of the beat's bars), going round; null in the odd meters. */
export function spotStep(lesson, tick) {
  const { n, u, T } = meterOf(lesson); if (u !== TPB || n < 2 || lesson.gen || !Number.isFinite(tick)) return null;
  const bars = barsOf(lesson), k = Math.floor(tick / T) % bars.length, t = tick % T, beat = Math.floor(t / TPB), from = Math.min(n - 2, Math.max(0, t % TPB ? beat : beat - 1)) * TPB;
  const part = bars[k].filter(s => s.t >= from && s.t < from + 2 * TPB).map(s => ({ ...s, t: s.t - from }));
  return { id: 'spot', name: 'Hard spot', pieces: piecesIn([part]), bars: [[...part, ...part.map(s => ({ ...s, t: s.t + 2 * TPB }))]], from: from / TPB, tick, meter: { n: 4, u: TPB, T: 48, click: TPB } };
}
/** The step called `id`; the hard spot needs its tick. */
export function stepOf(lesson, id, spot = null, seed = 1) { const steps = stepsOf(lesson, seed); return (id === 'spot' && spot !== null && spotStep(lesson, spot)) || steps.find(s => s.id === id) || steps[0]; }

// ---- fills, to be put after any beat: the ones of the "Fills" track and some short ones in triplets
const FILLS = [...LESSONS.filter(l => l.fill !== undefined && l.from !== undefined).map(l => ({ id: l.id, level: l.level, from: l.from, bar: l.bars[l.fill] })),
  { id: 't1', level: 1, from: 36, bar: { s: '.........xxx' } }, { id: 't2', level: 2, from: 24, bar: { s: '......xxx...', t: '.........xxx' } }, { id: 't3', level: 3, from: 24, bar: { s: '......x..x..', t: '.......x..x.', f: '........x..x' } }]
  .map(f => ({ ...f, three: Object.values(f.bar).some(r => r.length === 12) && !Object.values(f.bar).some(r => r.length === 16) }));
/** The fills that go with a beat: in its division (two or three), a little above its level at most. */
export function fillsFor(lesson) { const three = isThree(lesson), max = Math.max(2, lesson.level || 2) + 1; return FILLS.filter(f => f.three === three && f.level <= max); }
export const isThree = l => (l.gen ? ['trip', 'comp', 'read3'].includes(l.gen) : l.bars.some((b, i) => i !== l.fill && Object.values(b).some(r => (r.length * TPB / meterOf(l).T) % 3 === 0)));
function withFill(lesson, bar, r) {
  const { T } = meterOf(lesson);
  if (T !== 48) { const step = isThree(lesson) ? 4 : 3, from = T - TPB; return [...bar.filter(s => s.t < from), ...Array.from({ length: TPB / step }, (_, i) => ({ t: from + i * step, p: 'snare', v: 'x' }))]; }
  const f = pick(r, fillsFor(lesson)); return [...bar.filter(s => s.t < f.from), ...strokes(f.bar).filter(s => s.t >= f.from).map(({ hand, ...s }) => s)];
}
/** The bar after a fill starts on the crash, with the kick. */
const crashed = bar => [{ t: 0, p: 'crash', v: 'x' }, ...(bar.some(s => !s.t && s.p === 'kick') ? [] : [{ t: 0, p: 'kick', v: 'x' }]), ...bar.filter(s => s.t || !(TIME.includes(s.p) || s.p === 'crash'))];
/** The beat with one thing changed: the hand that keeps the time, or the kick. */
export function varied(lesson, bar, r) {
  const { T } = meterOf(lesson), three = isThree(lesson), hand = bar.filter(s => TIME.includes(s.p)), other = bar.filter(s => !TIME.includes(s.p));
  const put = (p, ts) => ts.filter(t => t < T).map(t => ({ t, p, v: 'x' })), every = (n, off = 0) => Array.from({ length: Math.ceil(T / n) }, (_, i) => i * n + off).filter(t => t < T), sort = b => b.sort((a, c) => a.t - c.t || PIECES.indexOf(a.p) - PIECES.indexOf(c.p));
  if (hand.length && r() < 0.5) {
    const now = hand.map(s => s.t).join(), ways = (three ? [every(12), every(4), every(12).flatMap(t => [t, t + 8])] : [every(12), every(6), every(12, 6), every(12).flatMap(t => [t, t + 6, t + 9])]).filter(w => w.join() !== now);
    const on = hand.some(s => s.p === 'ride') ? 'ride' : 'hihat', swap = !bar.some(s => s.p === 'pedal') && r() < 0.3;   // with the left foot on the hi-hat the hand stays on the ride
    return sort([...put(swap ? (on === 'ride' ? 'hihat' : 'ride') : on, pick(r, ways)), ...other]);
  }
  const spots = every(three ? 4 : 6).filter(t => t && (!three || t % 12 !== 4)); return sort([...hand, ...other.filter(s => s.p !== 'kick'), ...put('kick', [0, ...some(r, spots, 1, 3)])]);
}

// ---- a round
/**
 * An exercise laid out bar by bar: { bars: [{ s (strokes), mine (pieces asked of the player), show (the strokes are drawn
 * before they are played), click, who ('page': only to be heard; 'free': the player's own) }], meter, name, band, step }.
 */
export function compose(lesson, { ex = 'parts', step = null, spot = null, seed = 1, band = null } = {}) {
  const meter = meterOf(lesson), r = random(seed * 7919 + 13), base = barsOf(lesson, seed), all = piecesIn(base), B = (s, more = {}) => ({ s, mine: null, show: true, click: true, who: 'you', ...more }), k = b => base[b % base.length];
  const main = lesson.fill !== undefined ? base.filter((_, i) => i !== lesson.fill) : base, m = b => main[b % main.length], out = (bars, more) => ({ bars, meter, ex, ...more });
  if (ex === 'vary') { const set = [base[0], ...Array.from({ length: 3 }, (_, i) => varied(lesson, k(i), r))]; return out(set.flatMap(b => [B(b), B(b)])); }
  if (ex === 'fills') { const a = withFill(lesson, m(3), r), b = withFill(lesson, m(3), r); return out([m(0), m(1), m(2), a, crashed(m(0)), m(1), m(2), b].map(x => B(x))); }
  if (ex === 'speed') { const n = Math.max(4, base.length > 4 ? 4 : base.length); return out(Array.from({ length: n }, (_, b) => B(k(b)))); }
  if (ex === 'dark') return out(Array.from({ length: 8 }, (_, b) => B(k(b), { click: b % 4 < 2 })));
  if (ex === 'memory') { const seen = Math.max(2, base.length); return out(Array.from({ length: Math.max(8, 2 * seen) }, (_, b) => B(k(b), { show: b < seen }))); }
  if (ex === 'echo') return out(Array.from({ length: 4 }, (_, i) => { const b = lesson.gen ? base[2 * i] : i % 2 && beat(lesson) ? varied(lesson, k(i), r) : k(i); return [B(b, { who: 'page', show: false }), B(b, { show: false })]; }).flat());
  if (ex === 'solo') return out([m(0), m(1), m(2), [], crashed(m(0)), m(1), m(2), []].map(x => B(x, x.length ? {} : { who: 'free' })));
  const st = stepOf(lesson, step, spot, seed), n = st.band ? band || 8 : 8, len = st.bars.length;
  return { bars: Array.from({ length: Math.ceil(n / len) * len }, (_, b) => B(st.bars[b % len], { mine: st.pieces.length === all.length ? null : st.pieces, click: !st.band })), meter: st.meter || meter, ex, step: st, band: !!st.band, period: len };
}
/** An exercise's strokes in time: { mine: [{ i, at (s), t (tick in the beat), bar, p, v, hand, show }], rest (what the page
 *  plays), clicks: [{ at, accent }], bars, beatS, barS, lead (s of count before it), length }. */
export function roundOf(score, bpm) {
  const { n, u, T, click } = score.meter, tickS = 60 / bpm / TPB, barS = T * tickS, mine = [], rest = [], clicks = [], count = T < 30 ? 2 : 1;
  score.bars.forEach((bar, b) => {
    for (const s of bar.s) (bar.who === 'you' && (!bar.mine || bar.mine.includes(s.p)) ? mine : rest).push({ ...s, at: b * barS + s.t * tickS, t: (score.period ? b % score.period : 0) * T + s.t, bar: b, show: bar.show });
    if (bar.click) for (let t = 0; t < T; t += click) clicks.push({ at: b * barS + t * tickS, accent: !t });
  });
  for (let b = -count; b < 0; b++) for (let t = 0; t < T; t += click) clicks.push({ at: b * barS + t * tickS, accent: !t, count: true });
  mine.forEach((x, i) => { x.i = i; });
  return { bpm, meter: score.meter, score, bars: score.bars.length, beatS: tickS * TPB, tickS, barS, lead: count * barS, length: score.bars.length * barS, mine, rest, clicks: clicks.sort((a, b) => a.at - b.at), n, u };
}

// ---- the kit
const GM = { 35: 'kick', 36: 'kick', 37: 'rim', 38: 'snare', 39: 'snare', 40: 'snare', 41: 'floor', 42: 'hihat', 22: 'hihat', 43: 'floor', 44: 'pedal', 45: 'tom2', 46: 'openhat', 26: 'openhat', 47: 'tom2', 48: 'tom1', 49: 'crash', 50: 'tom1', 51: 'ride', 52: 'crash', 53: 'ride', 55: 'crash', 57: 'crash', 59: 'ride' };
/** What a pad is: as the player taught it (map: note -> piece), else by its General MIDI note; 'other' when unknown. */
export const padOf = (note, map = {}) => map[note] || GM[note] || 'other';

// ---- grading
const mid = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return !s.length ? 0 : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** The shortest time between two strokes of one piece, and between any two moments with a stroke. */
function gaps(notes) {
  const last = {}; let same = Infinity, any = Infinity, was = null;
  for (const n of notes) { if (last[n.p] !== undefined) same = Math.min(same, n.at - last[n.p]); last[n.p] = n.at; if (was !== null && n.at - was > 1e-6) any = Math.min(any, n.at - was); was = n.at; }
  return { same, any };
}
/** How far from its place a stroke still belongs to a note, and is still right (s). */
export function limits(notes) { const g = gaps(notes), reach = Math.min(0.16, 0.45 * g.same); return { reach, tol: Math.min(0.065, 0.8 * reach), on: 0.025 }; }

/** Pairs hits with notes: each hit, in order, takes the nearest free note of its piece within reach. */
function pair(notes, hits, lag, reach) {
  const got = new Array(notes.length).fill(null), left = [];
  for (const h of hits) {
    const at = h.at - lag; let best = -1;
    for (let i = 0; i < notes.length; i++) {
      const d = notes[i].at - at; if (d > reach) break;
      if (d < -reach || notes[i].p !== h.p) continue;
      if (best < 0 || Math.abs(d) < Math.abs(notes[best].at - at)) best = i;
    }
    if (best >= 0 && got[best] === null) got[best] = { e: at - notes[best].at, vel: h.vel, open: h.open };
    else left.push({ ...h, at });
  }
  return { got, left };
}
/** In the grading the hi-hat is one piece, open or closed: kits differ in what they send for it, and the foot is learned
 *  last. grade().open tells how often it stayed closed. */
const keyed = notes => notes.map(n => (n.p === 'openhat' ? { ...n, p: 'hihat', open: true } : n));
/** The hits as this round reads them: any tom is the tom asked for, and so on. */
const folded = (notes, hits) => { const asked = new Set(notes.map(n => n.p)); return hits.map(h => { const open = h.p === 'openhat'; return { ...h, open, p: fold(open ? 'hihat' : h.p, asked) }; }); };
/**
 * The delay (s) that explains the hits best, near `guess` (wide: nothing is known yet). It is looked for less than half
 * the time between two strokes away, so a whole round played one stroke late is not taken for a delay.
 */
export function findLag(asked, raw, guess = 0, wide = false) {
  if (raw.length < 4 || !asked.length) return guess;
  const notes = keyed(asked), hits = folded(notes, raw), { reach, tol } = limits(notes), span = Math.min(wide ? 0.25 : 0.08, 0.45 * gaps(notes).any);
  let best = guess, top = -1;
  for (let k = 0; k <= Math.round(span / 0.005); k++) for (const s of k ? [-1, 1] : [1]) {
    const lag = guess + s * k * 0.005; if (lag < -0.1) continue;
    const v = pair(notes, hits, lag, reach).got.reduce((a, x) => a + (x === null ? 0 : Math.max(0, 1 - Math.abs(x.e) / (2 * tol))), 0);
    if (v > top + 1e-9) { top = v; best = lag; }
  }
  const errs = pair(notes, hits, best, reach).got.filter(x => x !== null).map(x => x.e);
  return errs.length >= 4 ? best + mid(errs) : best;
}

/** One stroke for each touch: a pad that fires twice within 45 ms counts once. */
export function clean(hits) {
  const last = {}, out = [];
  for (const h of [...hits].sort((a, b) => a.at - b.at)) { if (last[h.p] !== undefined && h.at - last[h.p] < 0.045) continue; last[h.p] = h.at; out.push(h); }
  return out;
}
/**
 * A round graded. hits: [{ at (s, on the round's clock), p, vel }]; upTo: only the notes before that time (a round under way).
 * -> { n, ok, pct, extra, notes: [{ state: 'on' | 'early' | 'late' | 'far' | 'wrong' | 'miss' | null, err (s), by }],
 *      wrong: [{ want, got, times }], pieces: { piece: { n, ok, lean (s, against all) } }, spots, drift (s),
 *      free (hits in the player's own bars), loud (the loud strokes against the others, or null), open: { n, closed } }.
 * early and late are right (within tol); far is too early or too late to be. pct: the round's grade, 0 to 1. What is hit
 * in a bar that is not the player's (heard, or free) is not graded.
 */
export function grade(round, raw, { lag = 0, upTo = Infinity } = {}) {
  const all = keyed(round.mine), asked = new Set(all.map(n => n.p)), others = new Set(keyed(round.rest || []).map(n => n.p)), { reach, tol, on } = limits(all), who = at => round.score?.bars[Math.floor((at + 0.06) / round.barS)]?.who || 'you';
  const heard = clean(folded(all, raw)), mineHits = heard.filter(h => asked.has(h.p)), { got, left } = pair(all, mineHits, lag, reach);
  const stray = heard.filter(h => !asked.has(h.p) && !others.has(h.p) && h.p !== 'pedal').map(h => ({ ...h, at: h.at - lag, stray: true }));   // a pad this beat does not have: only looked at where a note was let pass
  const due = all.map(n => got[n.i] !== null || n.at + reach < upTo), notes = all.map((n, i) => {
    const e = got[i]?.e ?? null; if (e === null) return { state: due[i] ? 'miss' : null, err: null };
    return { state: Math.abs(e) <= on ? 'on' : Math.abs(e) > tol ? 'far' : e < 0 ? 'early' : 'late', err: e };
  });
  // what is left over: on the wrong pad, where a note of another piece was let pass; else one stroke too many
  let extra = 0; const wrong = new Map();
  for (const h of [...left, ...stray]) {
    let k = -1; for (const n of all) if (notes[n.i].state === 'miss' && n.p !== h.p && Math.abs(n.at - h.at) <= reach && (k < 0 || Math.abs(n.at - h.at) < Math.abs(all[k].at - h.at))) k = n.i;
    if (k < 0) { if (!h.stray && h.at > -0.2 && h.at < round.length && who(h.at) === 'you') extra++; continue; }
    notes[k] = { state: 'wrong', err: null, by: h.p }; const key = `${all[k].p}|${h.p}`; wrong.set(key, (wrong.get(key) || 0) + 1);
  }
  const right = s => s === 'on' || s === 'early' || s === 'late', n = due.filter(Boolean).length, ok = notes.filter(x => right(x.state)).length;
  const errs = notes.map((x, i) => ({ at: all[i].at, p: all[i].p, e: x.err })).filter(x => x.e !== null), centre = mid(errs.map(x => x.e)), pieces = {}, spots = new Map();
  for (const p of asked) { const mine = all.filter(x => x.p === p && due[x.i]), es = errs.filter(x => x.p === p).map(x => x.e); pieces[p] = { n: mine.length, ok: mine.filter(x => right(notes[x.i].state)).length, lean: es.length >= 4 ? mid(es) - centre : 0 }; }
  for (const x of all) if (due[x.i]) { const key = `${x.t}|${x.p}`, s = spots.get(key) || { t: x.t, p: x.p, n: 0, bad: 0 }; s.n++; if (!right(notes[x.i].state)) s.bad++; spots.set(key, s); }
  // The hi-hat has most of the notes, so counting notes would let a kick that never came pass. Each piece is worth the
  // same, and the weakest one half of the whole. A piece with only one or two notes (the crash after a fill) joins the others.
  const parts = Object.values(pieces).filter(x => x.n > 2 || (x.n && Object.values(pieces).every(y => y.n <= 2))).map(x => x.ok / x.n), fair = parts.length ? (parts.reduce((a, b) => a + b, 0) / parts.length + Math.min(...parts)) / 2 : 0;
  const vel = v => mid(all.filter(x => got[x.i]?.vel && (v ? x.v === 'X' : x.v !== 'X') && all.some(y => y.p === x.p && y.v === 'X')).map(x => got[x.i].vel)), hi = vel(true), lo = vel(false);
  const freeHits = clean(raw.map(h => ({ ...h, at: h.at - lag }))).filter(h => who(h.at) === 'free' && h.at < upTo);
  return { n, ok, pct: n ? fair * n / (n + extra / 2) : 0, extra, notes, pieces, drift: driftOf(errs), hits: mineHits.length + stray.length, free: freeHits, loud: hi && lo ? hi / lo : null,
    open: { n: all.filter(x => x.open && got[x.i]).length, closed: all.filter(x => x.open && got[x.i] && !got[x.i].open).length },
    wrong: [...wrong].map(([k, times]) => ({ want: k.split('|')[0], got: k.split('|')[1], times })).sort((a, b) => b.times - a.times),
    spots: [...spots.values()].filter(s => s.bad).sort((a, b) => b.bad / b.n - a.bad / a.n || b.bad - a.bad || a.t - b.t) };
}
/** How far the player ran (minus) or fell behind (plus) from the start of the round to its end (s). */
function driftOf(errs) {
  if (errs.length < 12) return 0;
  const n = errs.length, mx = errs.reduce((a, x) => a + x.at, 0) / n, my = errs.reduce((a, x) => a + x.e, 0) / n;
  const sxx = errs.reduce((a, x) => a + (x.at - mx) ** 2, 0), sxy = errs.reduce((a, x) => a + (x.at - mx) * (x.e - my), 0);
  return sxx ? sxy / sxx * (errs[n - 1].at - errs[0].at) : 0;
}
/** Where a stroke is in the bar, in words: { on: count }, { between: [a, b] }, { after: count } (just after it), { before: count }. */
export function placeOf(tick, { n = 4, u = TPB, T = n * u } = {}) {
  const t = tick % T, c = Math.floor(t / u) + 1, r = t % u, next = c % n + 1;
  return !r ? { on: c } : r === u / 2 ? { between: [c, next] } : r < u / 2 ? { after: c } : { before: next };
}
/**
 * The one thing to say about a round, the most useful first: { id, ... } or null.
 *   silent; wrong { want, got, times }; spot { p, t, bad, n }; extra { times }; rush | drag { ms }; open { times, n }; limb { p, ms }; flat
 */
export function advice(g) {
  if (!g.hits) return { id: 'silent' };
  const pass = g.pct >= PASS, w = g.wrong[0], s = g.spots[0];
  if (!pass) {
    if (w && w.times >= Math.max(3, 0.12 * g.n)) return { id: 'wrong', ...w };
    if (s && s.n >= 2 && s.bad / s.n >= 0.5) return { id: 'spot', p: s.p, t: s.t, bad: s.bad, n: s.n };
    if (g.extra >= Math.max(4, 0.2 * g.n)) return { id: 'extra', times: g.extra };
  }
  if (Math.abs(g.drift) >= 0.045) return { id: g.drift < 0 ? 'rush' : 'drag', ms: Math.round(Math.abs(g.drift) * 1000) };
  if (g.open?.n >= 3 && g.open.closed > g.open.n / 2) return { id: 'open', times: g.open.closed, n: g.open.n };
  const far = Object.entries(g.pieces).filter(([p]) => !TIME.includes(p)).sort((a, b) => Math.abs(b[1].lean) - Math.abs(a[1].lean))[0];
  if (far && Object.keys(g.pieces).length > 1 && Math.abs(far[1].lean) >= 0.03) return { id: 'limb', p: far[0], ms: Math.round(far[1].lean * 1000) };
  if (g.loud && g.loud < 1.15) return { id: 'flat' };
  return s && !pass ? { id: 'spot', p: s.p, t: s.t, bad: s.bad, n: s.n } : null;
}

// ---- what comes next
/** A lesson not begun: { step, bpm, fails, passed: [step ids], done, spot (tick), back (bpm to return to), seed }. */
export const fresh = lesson => ({ step: stepsOf(lesson)[0].id, bpm: lesson.bpm[0], fails: 0, passed: [], done: false, spot: null, back: 0, seed: 1 });
/** An exercise not begun, on a lesson: { bpm, ok (rounds that came out), fails, seed, best (bpm) }. */
export const freshEx = lesson => ({ bpm: lesson.bpm[0], ok: 0, fails: 0, seed: 1, best: 0 });
const slowerBy = (s, d = UP) => { s.fails = 0; const b = Math.max(SLOWEST, s.bpm - d); if (b === s.bpm) return 'again'; s.bpm = b; return 'slower'; };
/**
 * The lesson after a round "by parts" graded `g` -> { state, say }: 'step' (the next step), 'faster', 'back' (from the hard
 * spot), 'done' (the lesson came out), 'again', 'slower', 'spot' (only the two beats where it trips), 'silent' (nothing played).
 */
export function advance(lesson, was, g) {
  const s = { ...was, passed: [...was.passed] }, steps = stepsOf(lesson), goal = lesson.bpm[1], last = steps[steps.length - 1].id, say = id => ({ state: s, say: id });
  if (!g.hits) return say('silent');
  if (g.pct < PASS) {
    s.fails++;
    if (s.fails < 2 && g.pct >= 0.5) return say('again');
    const tip = g.spots[0];
    if (s.step === 'all' && s.fails >= 2 && tip && tip.bad / tip.n >= 0.4 && tip.n > 1 && spotStep(lesson, tip.t)) { s.fails = 0; s.back = s.bpm; s.spot = tip.t; s.step = 'spot'; s.bpm = Math.max(SLOWEST, s.bpm - 2 * UP); return say('spot'); }
    return say(slowerBy(s));
  }
  s.fails = 0; s.seed = (s.seed || 1) + 1;
  if (s.step === 'spot') { s.step = 'all'; s.bpm = Math.max(s.bpm, (s.back || s.bpm) - UP); s.spot = null; s.back = 0; return say('back'); }
  if ((s.step === 'all' || s.step === 'band') && s.bpm < goal) { s.bpm = Math.min(goal, s.bpm + (g.pct >= GREAT ? 2 * UP : UP)); return say('faster'); }
  if (!s.passed.includes(s.step)) s.passed.push(s.step);
  if (s.step === last) { s.done = true; return say('done'); }
  s.step = steps[steps.findIndex(x => x.id === s.step) + 1].id;
  return say('step');
}
/** An exercise after a round -> { state, say }: 'faster', 'new' (at its tempo: another one), 'again', 'slower', 'top' (Speed: as
 *  far as it went, `state.best`), 'silent'. */
export function advanceEx(lesson, ex, was, g) {
  const s = { ...was }, say = id => ({ state: s, say: id }); if (!g.hits) return say('silent');
  if (g.pct < PASS) { s.fails++; if (s.fails < 2 && g.pct >= 0.5) return say('again'); if (ex === 'speed' && s.best) { s.fails = 0; s.bpm = Math.max(SLOWEST, s.best - 2 * UP); return say('top'); } return say(slowerBy(s)); }
  s.fails = 0; s.ok++; s.seed++; s.best = Math.max(s.best, s.bpm);
  const top = ex === 'speed' ? FASTEST : lesson.bpm[1], b = Math.min(top, s.bpm + (g.pct >= GREAT ? 2 * UP : UP)); if (b <= s.bpm) return say('new'); s.bpm = b; return say('faster');
}
/** The lesson after this one in its track, or the first of the next track; null at the very end. */
export const nextLesson = id => (byId.has(id) ? LESSONS[LESSONS.findIndex(l => l.id === id) + 1] || null : null);

// ---- today's practice
/** How far the player is: the hardest level learned, plus one. */
export const reachOf = s => 1 + Math.max(0, ...Object.entries(s.lessons).filter(([, x]) => x.done).map(([id]) => byId.get(id)?.level || 0));
/** The next lesson of a track for this player: the first one not learned within reach; all learned, one a day in turn. */
export function nextIn(trackId, s, day = 0) {
  const ls = TRACKS.find(t => t.id === trackId).lessons, max = reachOf(s), open = ls.filter(l => l.level <= max);
  return open.find(l => !s.lessons[l.id]?.done) || (open.length ? open : ls)[day % (open.length || ls.length)];
}
/** Today's practice, about a quarter of an hour: [{ lesson (id), ex, step, why }]. due: the lessons to be played again. */
export function dailyPlan(s, day, due = []) {
  const styles = ['rock', 'pop', 'blues', 'funk', 'brazil', 'dance', 'jazz', 'odd'], start = nextIn('start', s, day), known = TRACKS[0].lessons.every(l => s.lessons[l.id]?.done);
  const learned = LESSONS.filter(l => s.lessons[l.id]?.done && beat(l)), old = learned.length ? learned[day % learned.length] : lessonOf('first'), now = known ? nextIn(styles[day % styles.length], s, day) : start;
  if (learned.length < 3) return [['hands', 'Warm-up'], ['feet', 'Warm-up'], ['start', 'New beat'], ['read', 'Reading']].map(([t, why]) => ({ lesson: nextIn(t, s, day).id, ex: 'parts', why })).concat({ lesson: old.id, ex: day % 2 ? 'dark' : 'echo', why: 'Challenge' });   // the first days: no coordination, no fills yet
  const plan = [{ lesson: nextIn(day % 3 === 2 ? 'feet' : 'hands', s, day).id, ex: 'parts', why: 'Warm-up' }];
  for (const id of due.slice(0, 2)) if (byId.has(id)) plan.push({ lesson: id, ex: 'parts', step: 'all', why: 'Review' });
  plan.push({ lesson: nextIn(day % 4 === 3 ? 'read' : 'indep', s, day).id, ex: 'parts', why: day % 4 === 3 ? 'Reading' : 'Coordination' }, { lesson: now.id, ex: 'parts', why: 'New beat' });
  plan.push(day % 2 ? { lesson: nextIn('fills', s, day).id, ex: 'parts', why: 'Fill' } : { lesson: old.id, ex: 'fills', why: 'Fill' });
  plan.push({ lesson: old.id, ex: ['vary', 'dark', 'echo', 'solo', 'memory', 'speed'][day % 6], why: 'Challenge' });
  if (learned.length) plan.push({ lesson: old.id, ex: 'parts', step: 'band', why: 'With the band' });
  return plan;
}
/** How long each kind of block lasts: [rounds that come out, rounds at most]. */
export const BLOCK = { 'Warm-up': [2, 4], Review: [1, 3], Reading: [2, 4], Coordination: [3, 5], 'New beat': [4, 8], Fill: [3, 5], Challenge: [2, 4], 'With the band': [1, 3] };
/** Is the block { why } over after { good, rounds } rounds? */
export const blockOver = (why, { good, rounds }) => good >= BLOCK[why][0] || rounds >= BLOCK[why][1];
/** A lesson and an exercise at random, within the player's reach. */
export function surprise(s, r) { const max = reachOf(s), l = pick(r, LESSONS.filter(x => x.level <= max)); return { lesson: l.id, ex: pick(r, exercisesOf(l)).id }; }

// ---- the player's own beats
/** A beat made on the page, checked: { id, name, level, bpm, band, bars: [{ letter: string }], own: true } or null. */
export function ownBeat(x) {
  if (!x || typeof x !== 'object' || !/^my\d+$/.test(x.id) || !Array.isArray(x.bars) || !x.bars.length || x.bars.length > 4) return null;
  const bars = x.bars.map(b => Object.fromEntries(Object.entries(b || {}).filter(([k, v]) => LETTER[k] && typeof v === 'string' && [12, 16].includes(v.length) && /^[xXg.]+$/.test(v) && /[xXg]/.test(v))));
  if (!bars.some(b => Object.keys(b).length)) return null;
  const lo = Number.isFinite(x.bpm?.[0]) ? Math.max(SLOWEST, Math.min(FASTEST - 20, Math.round(x.bpm[0]))) : 70, name = String(x.name || '').trim().slice(0, 40) || 'My beat';
  return { id: x.id, name, own: true, level: 2, bpm: [lo, Math.max(lo + 10, Math.min(FASTEST, Math.round(x.bpm?.[1] || lo + 30)))], band: ['pop', 'halves'], bars, tip: '' };
}
/** What the browser kept, with anything broken left out: { lesson, ex, lessons: { id: state }, exs: { id: { exercise: state } },
 *  log, map, days, lag (s or null), mine: [own beats], daily (the last day today's practice was finished), day (today's
 *  practice under way: { d, plan, i, good, rounds, res }) }. */
export function cleanSaved(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), num = Number.isFinite;
  const mine = (Array.isArray(o.mine) ? o.mine : []).map(ownBeat).filter(Boolean).slice(0, 60), lessons = {}, exs = {}, log = {}, map = {}, days = {}, bpm = (x, l) => (num(x) ? Math.max(SLOWEST, Math.min(FASTEST, Math.round(x))) : l.bpm[0]), int = (x, d = 0) => (num(x) && x >= 0 ? Math.floor(x) : d);
  for (const l of [...LESSONS, ...mine]) {
    const s = obj(o.lessons)[l.id], e = obj(o.log)[l.id], x = obj(o.exs)[l.id], ids = s && typeof s === 'object' ? stepsOf(l).map(y => y.id) : [];
    if (ids.length) {
      const spot = s.step === 'spot' && num(s.spot) && s.spot >= 0 && !!l.bars && s.spot < l.bars.length * meterOf(l).T && !!spotStep(l, s.spot);
      lessons[l.id] = { step: spot ? 'spot' : ids.includes(s.step) ? s.step : ids[0], bpm: bpm(s.bpm, l), fails: int(s.fails), passed: Array.isArray(s.passed) ? ids.filter(y => s.passed.includes(y)) : [], done: !!s.done, spot: spot ? s.spot : null, back: num(s.back) ? s.back : 0, seed: int(s.seed, 1) };
    }
    if (x && typeof x === 'object') for (const { id } of exercisesOf(l)) if (x[id] && typeof x[id] === 'object') (exs[l.id] ||= {})[id] = { bpm: bpm(x[id].bpm, l), ok: int(x[id].ok), fails: int(x[id].fails), seed: int(x[id].seed, 1), best: int(x[id].best) };
    if (e && num(e.box) && num(e.due) && num(e.day)) log[l.id] = { box: Math.max(0, Math.floor(e.box)), due: e.due, day: e.day, best: num(e.best) ? e.best : 0, tries: num(e.tries) ? e.tries : 0 };
  }
  // the first version of this page knew one tom and one cymbal
  for (const [k, was] of Object.entries(obj(o.map))) { const p = was === 'tom' ? 'tom1' : was === 'cymbal' ? 'crash' : was; if (Number(k) >= 0 && Number(k) < 128 && PIECES.includes(p) && !(p !== was && FAMILY[GM[k]] === FAMILY[p])) map[k] = p; }
  for (const [d, s] of Object.entries(obj(o.days)).sort((a, b) => b[0] - a[0]).slice(0, 400)) if (num(Number(d)) && num(s) && s > 0) days[d] = s;
  const dy = obj(o.day), plan = (Array.isArray(dy.plan) ? dy.plan : []).filter(b => b && byId.has(b.lesson) && BLOCK[b.why] && exercisesOf(byId.get(b.lesson)).some(x => x.id === b.ex));
  const day = num(dy.d) && plan.length && plan.length === dy.plan.length && int(dy.i) < plan.length ? { d: dy.d, plan, i: int(dy.i), good: int(dy.good), rounds: int(dy.rounds), res: Array.isArray(dy.res) ? dy.res.slice(0, plan.length).map(x => (x === null ? null : !!x)) : [] } : null;
  const lesson = byId.has(o.lesson) || mine.some(l => l.id === o.lesson) ? o.lesson : LESSONS[0].id;
  return { lesson, ex: exerciseOf(lessonOf(lesson, mine), o.ex).id, lessons, exs, log, map, days, mine, day, daily: num(o.daily) ? o.daily : 0, lag: num(o.lag) && o.lag > -0.1 && o.lag < 0.6 ? o.lag : null };
}
/** Days in a row with practice, up to today (or yesterday, while today has none yet). */
export function streak(days, today) { let d = days[today] ? today : today - 1, n = 0; while (days[d]) { n++; d--; } return n; }
