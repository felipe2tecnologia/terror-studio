// Drum lessons for the Study page, from the first strokes to a funk beat: what is played, how a round is graded and what
// comes next. A beat is taken apart by limbs and put together again:
//   the steps    the hand that keeps the time alone; that hand with the snare; that hand with the kick; everything; and
//                everything with a band (piano and bass) instead of the click. The page plays the limbs that are not
//                asked for, so the whole beat is always heard. A lesson with a fill starts from the fill alone.
//   a round      8 bars (12 for the blues), graded on its own: each note is right, early, late, missed or hit on the
//                wrong pad. The delay of the kit and of the device is found from the hits themselves and taken off, so
//                nothing has to be calibrated; what is left is what the player does.
//   what next    4 of 5 notes right: the next step, or the same beat faster, up to the lesson's tempo. Twice not: slower,
//                or only the two beats where it trips ("hard spot"), then back a little slower.
//   the days     a lesson learned comes back on later days (train.js: record), further apart each time.
// Taking a movement apart and joining it, going slow first and coming back on other days are old teaching practice; 4 of 5,
// the tempos and the lengths are this page's own choice.
// Plain functions, no DOM: tests/js/groove.mjs checks them.
import { pieceOf } from './timing.js?v=1.14.0';

/** Ticks per beat and per bar (4/4): a sixteenth is 3, an eighth 6, a triplet 4. */
export const TPB = 12, BAR = 48;
/** The lanes, from the top; and the sound of each on the Looper's kit (PIECES order there). */
export const LANES = ['cymbal', 'hihat', 'tom', 'snare', 'kick'];
export const SOUND = { kick: 0, snare: 1, hihat: 2, cymbal: 5, tom: 7 };
export const PASS = 0.8, GREAT = 0.95, SLOWEST = 40, FASTEST = 160, UP = 5;

const EIGHTHS = 'x.x.x.x.x.x.x.x.', BACK = '....x.......x...', ONE3 = 'x.......x.......';
const ROCK = { hihat: EIGHTHS, snare: BACK, kick: ONE3 };
/** After a fill the bar starts on the crash, with the kick. */
const CRASH = { cymbal: 'x...............', hihat: '..x.x.x.x.x.x.x.', snare: BACK, kick: ONE3 };

/**
 * The lessons, in order. bars: the beat, bar by bar, one string a piece: 16 characters are sixteenths, 12 are triplets.
 * bpm: [to start with, to get to]. band: the progression (harmony.js) and the comping (rhythm.js) it is played over.
 * fill: the bar of the beat that is a fill.
 */
export const LESSONS = [
  { id: 'first', name: 'First strokes', bpm: [60, 80], band: ['pop', 'whole'], bars: [{ snare: BACK, kick: ONE3 }],
    tip: 'Kick on 1 and 3, snare on 2 and 4. Count out loud: nearly every rock and pop song has this inside.' },
  { id: 'quarters', name: 'First beat', bpm: [60, 85], band: ['pop', 'whole'], bars: [{ hihat: 'x...x...x...x...', snare: BACK, kick: ONE3 }],
    tip: 'The hand on the hi-hat is the clock: one stroke a beat, all the same. The other limbs lean on it.' },
  { id: 'rock', name: 'Basic rock', bpm: [60, 95], band: ['pop', 'halves'], bars: [ROCK],
    tip: 'The same beat with two hi-hat strokes a beat. Between two beats only the hi-hat plays: let it run on its own.' },
  { id: 'push', name: 'Kick between the beats', bpm: [60, 95], band: ['classic', 'halves'], bars: [{ ...ROCK, kick: 'x.......x.x.....' }],
    tip: 'One more kick, between 3 and 4. It falls together with a hi-hat stroke: foot and hand go down at the same time.' },
  { id: 'pop', name: 'Pop', bpm: [60, 100], band: ['pop', 'halves'], bars: [{ ...ROCK, kick: 'x.....x.x.......' }],
    tip: 'The kick comes just before the 3 and again on it. Say it first: boom, clap, boom boom, clap.' },
  { id: 'four', name: 'Kick on every beat', bpm: [70, 115], band: ['pop', 'halves'], bars: [{ ...ROCK, kick: 'x...x...x...x...' }],
    tip: 'The foot does not stop: 1, 2, 3, 4. On 2 and 4 kick, snare and hi-hat go down together, as one stroke.' },
  { id: 'fill', name: 'First fill', bpm: [60, 90], band: ['classic', 'halves'], fill: 3, bars: [CRASH, ROCK, ROCK, { hihat: 'x.x.x.x.........', snare: '....x...x.x.x.x.', kick: 'x...............' }],
    tip: 'Three bars of rock and, on the fourth, the hand leaves the hi-hat for four strokes on the snare. Come back on the crash, on 1.' },
  { id: 'toms', name: 'Fill on the toms', bpm: [50, 80], band: ['classic', 'halves'], fill: 3, bars: [CRASH, ROCK, ROCK, { hihat: 'x.x.x.x.........', snare: '....x...xxxx....', tom: '............xxxx', kick: 'x...............' }],
    tip: 'Four quick strokes on the snare and four on the toms, right and left in turn. Any tom counts. Keep the speed: a fill wants to run.' },
  { id: 'shuffle', name: 'Blues shuffle', bpm: [60, 100], band: ['blues', 'shuffle'], bars: [{ hihat: 'x.xx.xx.xx.x', snare: '...x.....x..', kick: 'x.....x.....' }],
    tip: 'Each beat has three parts and the hi-hat plays the first and the last: long, short, long, short. It limps, on purpose.' },
  { id: 'slow', name: 'Slow blues', bpm: [45, 65], band: ['blues', 'whole'], bars: [{ hihat: 'xxxxxxxxxxxx', snare: '...x.....x..', kick: 'x....xx.....' }],
    tip: 'Three even strokes a beat on the hi-hat. The kick comes just before the 3 and on it. Slow is harder: do not run to the next beat.' },
  { id: 'funk', name: 'Easy funk', bpm: [50, 85], band: ['classic', 'halves'], bars: [{ ...ROCK, kick: 'x..x......x.....' }],
    tip: 'The second kick falls between two hi-hat strokes, right before the snare. Play it slowly until foot and hand stop following each other.' },
  { id: 'sixteen', name: 'Two hands on the hi-hat', bpm: [50, 75], band: ['pop', 'whole'], bars: [{ hihat: 'xxxx.xxxxxxx.xxx', snare: BACK, kick: ONE3 }],
    tip: 'Right and left in turn on the hi-hat, four a beat. On 2 and 4 the right hand goes to the snare and comes back.' },
];
export const lessonOf = id => LESSONS.find(l => l.id === id) || LESSONS[0];

/** A bar's strokes: [{ t (tick), p (piece) }], in time order. */
export function strokes(bar) {
  const out = [];
  for (const p of LANES) { const r = bar[p]; if (r) for (let i = 0; i < r.length; i++) if (r[i] === 'x') out.push({ t: i * BAR / r.length, p }); }
  return out.sort((a, b) => a.t - b.t || LANES.indexOf(a.p) - LANES.indexOf(b.p));
}
const only = (bars, pieces) => bars.map(b => b.filter(s => pieces.includes(s.p)));
export const piecesIn = lesson => LANES.filter(p => lesson.bars.some(b => b[p]));

/** The steps of a lesson: [{ id, name, pieces (asked of the player), bars (all the strokes), band }]. */
export function stepsOf(lesson) {
  const bars = lesson.bars.map(strokes), all = piecesIn(lesson), end = [{ id: 'all', name: 'All together', pieces: all, bars }, { id: 'band', name: 'With the band', pieces: all, bars, band: true }];
  if (lesson.fill !== undefined) return [{ id: 'fill', name: 'The fill alone', pieces: all, bars: [bars[lesson.fill]] }, ...end];
  if (!all.includes('hihat')) return [...['kick', 'snare'].map(p => ({ id: p, name: NAMES[p], pieces: [p], bars })), ...end];
  return [{ id: 'hihat', name: NAMES.hihat, pieces: ['hihat'], bars }, { id: 'hs', name: 'Hi-hat + snare', pieces: ['hihat', 'snare'], bars }, { id: 'hk', name: 'Hi-hat + kick', pieces: ['hihat', 'kick'], bars }, ...end];
}
const NAMES = { kick: 'Kick', snare: 'Snare', hihat: 'Hi-hat', tom: 'Toms', cymbal: 'Cymbals' };
/** Only the two beats around a stroke (`tick` from the start of the beat's bars), going round. */
export function spotStep(lesson, tick) {
  const bar = Math.floor(tick / BAR) % lesson.bars.length, t = tick % BAR, beat = Math.floor(t / TPB), from = Math.min(2, Math.max(0, t % TPB ? beat : beat - 1)) * TPB;
  const part = strokes(lesson.bars[bar]).filter(s => s.t >= from && s.t < from + 2 * TPB).map(s => ({ ...s, t: s.t - from }));
  return { id: 'spot', name: 'Hard spot', pieces: LANES.filter(p => part.some(s => s.p === p)), bars: [[...part, ...part.map(s => ({ ...s, t: s.t + 2 * TPB }))]], from: from / TPB, tick };
}
/** The step called `id`; the hard spot needs its tick. */
export function stepOf(lesson, id, spot = null) { return id === 'spot' && spot !== null ? spotStep(lesson, spot) : stepsOf(lesson).find(s => s.id === id) || stepsOf(lesson)[0]; }
/** The bars of a round: whole times the beat, as long as the band's progression. */
export const roundBars = (lesson, step) => (step.band && lesson.band[0] === 'blues' ? 12 : 8);

/** A round's strokes in time: { mine: [{ i, at (s), t (tick in the beat), bar, p }], rest (what the page plays) }. */
export function roundOf(lesson, step, bpm) {
  const tickS = 60 / bpm / TPB, bars = roundBars(lesson, step), mine = [], rest = [];
  for (let b = 0; b < bars; b++) {
    const k = b % step.bars.length;
    for (const s of step.bars[k]) (step.pieces.includes(s.p) ? mine : rest).push({ at: (b * BAR + s.t) * tickS, t: k * BAR + s.t, bar: b, p: s.p });
  }
  mine.forEach((n, i) => { n.i = i; });
  return { bars, bpm, beatS: tickS * TPB, length: bars * BAR * tickS, mine, rest };
}

// ---- the kit
/** What a pad is: as the player taught it (map: note -> piece), else by its General MIDI note. The hi-hat's pedal
 *  (44) is the other foot keeping time: it is nobody's stroke. */
export const padOf = (note, map = {}) => map[note] || (note === 44 ? 'pedal' : pieceOf(note));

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
    if (best >= 0 && got[best] === null) got[best] = at - notes[best].at;
    else left.push({ ...h, at });
  }
  return { got, left };
}
/**
 * The delay (s) that explains the hits best, near `guess` (wide: nothing is known yet). It is looked for less than half
 * the time between two strokes away, so a whole round played one stroke late is not taken for a delay.
 */
export function findLag(notes, hits, guess = 0, wide = false) {
  if (hits.length < 4 || !notes.length) return guess;
  const { reach, tol } = limits(notes), span = Math.min(wide ? 0.25 : 0.08, 0.45 * gaps(notes).any);
  let best = guess, top = -1;
  for (let k = 0; k <= Math.round(span / 0.005); k++) for (const s of k ? [-1, 1] : [1]) {
    const lag = guess + s * k * 0.005; if (lag < -0.1) continue;
    const v = pair(notes, hits, lag, reach).got.reduce((a, e) => a + (e === null ? 0 : Math.max(0, 1 - Math.abs(e) / (2 * tol))), 0);
    if (v > top + 1e-9) { top = v; best = lag; }
  }
  const errs = pair(notes, hits, best, reach).got.filter(e => e !== null);
  return errs.length >= 4 ? best + mid(errs) : best;
}

/** One stroke for each touch: a pad that fires twice within 45 ms counts once. */
export function clean(hits) {
  const last = {}, out = [];
  for (const h of [...hits].sort((a, b) => a.at - b.at)) { if (last[h.p] !== undefined && h.at - last[h.p] < 0.045) continue; last[h.p] = h.at; out.push(h); }
  return out;
}
/**
 * A round graded. hits: [{ at (s, on the round's clock), p }]; upTo: only the notes before that time (a round under way).
 * -> { n, ok, pct, extra, notes: [{ state: 'on' | 'early' | 'late' | 'far' | 'wrong' | 'miss' | null, err (s), by }],
 *      wrong: [{ want, got, times }], pieces: { piece: { n, ok, lean (s, against all) } }, spots, drift (s) }.
 * early and late are right (within tol); far is too early or too late to be. pct: the round's grade, 0 to 1.
 */
export function grade(round, hits, { lag = 0, upTo = Infinity } = {}) {
  const all = round.mine, asked = new Set(all.map(n => n.p)), { reach, tol, on } = limits(all);
  const mineHits = clean(hits).filter(h => asked.has(h.p)), { got, left } = pair(all, mineHits, lag, reach);
  const due = all.map(n => got[n.i] !== null || n.at + reach < upTo), notes = all.map((n, i) => {
    const e = got[i]; if (e === null) return { state: due[i] ? 'miss' : null, err: null };
    return { state: Math.abs(e) <= on ? 'on' : Math.abs(e) > tol ? 'far' : e < 0 ? 'early' : 'late', err: e };
  });
  // what is left over: on the wrong pad, where a note of another piece was let pass; else one stroke too many
  let extra = 0; const wrong = new Map();
  for (const h of left) {
    let k = -1; for (const n of all) if (notes[n.i].state === 'miss' && n.p !== h.p && Math.abs(n.at - h.at) <= reach && (k < 0 || Math.abs(n.at - h.at) < Math.abs(all[k].at - h.at))) k = n.i;
    if (k < 0) { if (h.at > -0.2 && h.at < round.length) extra++; continue; }
    notes[k] = { state: 'wrong', err: null, by: h.p }; const key = `${all[k].p}|${h.p}`; wrong.set(key, (wrong.get(key) || 0) + 1);
  }
  const right = s => s === 'on' || s === 'early' || s === 'late', n = due.filter(Boolean).length, ok = notes.filter(x => right(x.state)).length;
  const errs = notes.map((x, i) => ({ at: all[i].at, p: all[i].p, e: x.err })).filter(x => x.e !== null), centre = mid(errs.map(x => x.e)), pieces = {}, spots = new Map();
  for (const p of asked) { const mine = all.filter(x => x.p === p && due[x.i]), es = errs.filter(x => x.p === p).map(x => x.e); pieces[p] = { n: mine.length, ok: mine.filter(x => right(notes[x.i].state)).length, lean: es.length >= 4 ? mid(es) - centre : 0 }; }
  for (const x of all) if (due[x.i]) { const key = `${x.t}|${x.p}`, s = spots.get(key) || { t: x.t, p: x.p, n: 0, bad: 0 }; s.n++; if (!right(notes[x.i].state)) s.bad++; spots.set(key, s); }
  // The hi-hat has most of the notes, so counting notes would let a kick that never came pass. Each piece is worth the
  // same, and the weakest one half of the whole.
  const parts = Object.values(pieces).filter(x => x.n).map(x => x.ok / x.n), fair = parts.length ? (parts.reduce((a, b) => a + b, 0) / parts.length + Math.min(...parts)) / 2 : 0;
  return { n, ok, pct: n ? fair * n / (n + extra / 2) : 0, extra, notes, pieces, drift: driftOf(errs), hits: mineHits.length,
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
/** Where a stroke is in the bar, in words: { on: beat } or { after: beat } (just after it), { between: [a, b] }, { before: beat }. */
export function placeOf(tick) {
  const t = tick % BAR, beat = Math.floor(t / TPB) + 1, r = t % TPB, next = beat % 4 + 1;
  return !r ? { on: beat } : r === 6 ? { between: [beat, next] } : r < 6 ? { after: beat } : { before: next };
}
/**
 * The one thing to say about a round, the most useful first: { id, ... } or null.
 *   silent; wrong { want, got, times }; spot { p, t, bad, n }; extra { times }; rush | drag { ms }; limb { p, ms }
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
  const far = Object.entries(g.pieces).filter(([p]) => p !== 'hihat').sort((a, b) => Math.abs(b[1].lean) - Math.abs(a[1].lean))[0];
  if (far && Math.abs(far[1].lean) >= 0.03) return { id: 'limb', p: far[0], ms: Math.round(far[1].lean * 1000) };
  return s && !pass ? { id: 'spot', p: s.p, t: s.t, bad: s.bad, n: s.n } : null;
}

// ---- what comes next
/** A lesson not begun: { step, bpm, fails, passed: [step ids], done, spot (tick), back (bpm to return to) }. */
export const fresh = lesson => ({ step: stepsOf(lesson)[0].id, bpm: lesson.bpm[0], fails: 0, passed: [], done: false, spot: null, back: 0 });
/**
 * The lesson after a round graded `g` -> { state, say }: 'step' (the next step), 'faster', 'back' (from the hard spot),
 * 'done' (the lesson came out), 'again', 'slower', 'spot' (only the two beats where it trips), 'silent' (nothing played).
 */
export function advance(lesson, was, g) {
  const s = { ...was, passed: [...was.passed] }, steps = stepsOf(lesson), goal = lesson.bpm[1], say = id => ({ state: s, say: id });
  if (!g.hits) return say('silent');
  const slower = () => { s.fails = 0; const b = Math.max(SLOWEST, s.bpm - UP); if (b === s.bpm) return say('again'); s.bpm = b; return say('slower'); };
  if (g.pct < PASS) {
    s.fails++;
    if (s.fails < 2 && g.pct >= 0.5) return say('again');
    const tip = g.spots[0];
    if (s.step === 'all' && s.fails >= 2 && tip && tip.bad / tip.n >= 0.4) { s.fails = 0; s.back = s.bpm; s.spot = tip.t; s.step = 'spot'; s.bpm = Math.max(SLOWEST, s.bpm - 2 * UP); return say('spot'); }
    return slower();
  }
  s.fails = 0;
  if (s.step === 'spot') { s.step = 'all'; s.bpm = Math.max(s.bpm, (s.back || s.bpm) - UP); s.spot = null; s.back = 0; return say('back'); }
  if ((s.step === 'all' || s.step === 'band') && s.bpm < goal) { s.bpm = Math.min(goal, s.bpm + (g.pct >= GREAT ? 2 * UP : UP)); return say('faster'); }
  if (!s.passed.includes(s.step)) s.passed.push(s.step);
  if (s.step === 'band') { s.done = true; return say('done'); }
  s.step = steps[steps.findIndex(x => x.id === s.step) + 1].id;
  return say('step');
}
/** The lesson after this one, or null at the end. */
export const nextLesson = id => LESSONS[LESSONS.findIndex(l => l.id === id) + 1] || null;

/** What the browser kept, with anything broken left out: { lesson, lessons: { id: state }, log, map, days, lag (s or null) }. */
export function cleanSaved(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), num = Number.isFinite;
  const lessons = {}, log = {}, map = {}, days = {};
  for (const l of LESSONS) {
    const s = obj(o.lessons)[l.id], e = obj(o.log)[l.id], ids = stepsOf(l).map(x => x.id);
    if (s && typeof s === 'object') {
      const spot = s.step === 'spot' && num(s.spot) && s.spot >= 0 && s.spot < l.bars.length * BAR;
      lessons[l.id] = { step: spot ? 'spot' : ids.includes(s.step) ? s.step : ids[0], bpm: num(s.bpm) ? Math.max(SLOWEST, Math.min(FASTEST, Math.round(s.bpm))) : l.bpm[0], fails: num(s.fails) ? s.fails : 0,
        passed: Array.isArray(s.passed) ? ids.filter(x => s.passed.includes(x)) : [], done: !!s.done, spot: spot ? s.spot : null, back: num(s.back) ? s.back : 0 };
    }
    if (e && num(e.box) && num(e.due) && num(e.day)) log[l.id] = { box: Math.max(0, Math.floor(e.box)), due: e.due, day: e.day, best: num(e.best) ? e.best : 0, tries: num(e.tries) ? e.tries : 0 };
  }
  for (const [k, p] of Object.entries(obj(o.map))) if (Number(k) >= 0 && Number(k) < 128 && LANES.includes(p)) map[k] = p;
  for (const [d, s] of Object.entries(obj(o.days)).sort((a, b) => b[0] - a[0]).slice(0, 400)) if (num(Number(d)) && num(s) && s > 0) days[d] = s;
  return { lesson: LESSONS.some(l => l.id === o.lesson) ? o.lesson : LESSONS[0].id, lessons, log, map, days, lag: num(o.lag) && o.lag > -0.1 && o.lag < 0.6 ? o.lag : null };
}
/** Days in a row with practice, up to today (or yesterday, while today has none yet). */
export function streak(days, today) { let d = days[today] ? today : today - 1, n = 0; while (days[d]) { n++; d--; } return n; }
