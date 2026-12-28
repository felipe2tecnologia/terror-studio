// Website looper engine: what is recorded lands where it was played whatever the USB latency, overdubs line up with the
// loop, layers undo and redo one by one, and the footswitch map acts on the press and takes it back on a double or hold.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root = new URL('../../web/', import.meta.url);
const app = await fs.readFile(new URL('app.js', root), 'utf8');
const version = app.match(/export const VERSION = '([^']+)'/)[1];
const { LoopEngine, LoopController, FootGestures, FOOT_MAP, footMapNow } = await import(new URL(`looper_engine.js?v=${version}`, root));
// These checks compare exact sums of what was played, louder than full scale at times: the output limiter is checked
// on its own at the end, with it switched back on.
const realLimit = LoopEngine.prototype.limit; LoopEngine.prototype.limit = () => {};

const RATE = 1000, IN = 10, OUT = 7, BLOCK = 10;
const sig = p => ((p * 37) % 997) / 1000 + 0.001;          // a different value for every played instant
// Run the engine until frame `to`; the guitarist plays play(p) at played time p, which arrives IN frames later.
function run(e, to, play = () => 0, out = []) {
  while (e.t < to) {
    const t0 = e.t, a = new Float32Array(BLOCK), b = new Float32Array(BLOCK);
    for (let s = 0; s < BLOCK; s++) a[s] = b[s] = play(t0 + s - IN);
    const o = [new Float32Array(BLOCK), new Float32Array(BLOCK)];
    e.process([a, b], o, BLOCK);
    for (let s = 0; s < BLOCK; s++) out[t0 + s] = o[0][s];
  }
  return out;
}
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-5, `${msg}: ${a} vs ${b}`);

// The first loop: pressed at 100 and 600, so it is 500 frames long and starts with what was played at 100.
let e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT);
run(e, 100, sig); e.record(0, 100); assert.equal(e.trackState(0), 'rec');
run(e, 600, sig); e.record(0, 600); e.close(0, 600);        // REC -> DUB, then DUB -> PLAY at once
assert.equal(e.len, 500); assert.equal(e.trackState(0), 'play');
run(e, 700, sig);
const base = e.tracks[0].layers[0][0];
for (const j of [150, 300, 420]) near(base[j], sig(100 + j), `position ${j} holds what was played at ${100 + j}`);
assert.ok(base[0] < sig(100) && base[499] < sig(599), 'the edges fade, so the seam does not click');
// What is heard at frame t + OUT is the loop position of played time t: it lines up with the guitarist.
const heard = run(e, 1700);
for (const t of [900, 1234, 1555]) near(heard[t], base[((t + OUT - 100) % 500 + 500) % 500], `output at ${t}`);

// An overdub lands where it was played: a note played at 1950 belongs to loop position (1950 - 100) mod 500 = 350.
const note = p => (p >= 1950 && p < 1960 ? 0.5 : 0);   // well past the 96-frame fade at this test rate
run(e, 1800); e.record(0, 1800); assert.equal(e.trackState(0), 'dub');
run(e, 2000, note); e.record(0, 2000); run(e, 2100, note);
const dub = e.tracks[0].layers[1][0];
near(dub[350], 0.5, "the overdub note is at position 350"); near(dub[349], 0, "and not before");
assert.equal(e.tracks[0].layers.length, 2);
// Undo and redo, one layer at a time; the playing mix follows.
e.undo(0); assert.equal(e.tracks[0].layers.length, 1); assert.equal(e.tracks[0].redo.length, 1); near(e.tracks[0].mix[0][350], base[350], "undone");
e.redo(0); assert.equal(e.tracks[0].layers.length, 2); near(e.tracks[0].mix[0][350], base[350] + 0.5, "redone");
// Reverse plays the loop backwards; mute silences it.
e.reverse(0); const rev = run(e, 2700); const t = 2611; near(rev[t], e.tracks[0].mix[0][499 - ((t + OUT - e.anchor) % 500 + 500) % 500], 'reversed');
e.reverse(0); e.mute(0); const muted = run(e, 2900); near(muted[2899], 0, 'muted');
// A second track records into the same length, in time with the first.
e.mute(0); e.record(1, 2900); run(e, 3100, sig); e.record(1, 3100); e.stop(1, 3100); run(e, 3200, sig);
assert.equal(e.tracks[1].layers[0][0].length, 500); assert.equal(e.trackState(1), 'stop');
// Clearing every track forgets the length, so the next recording sets a new one.
e.clearAll(); assert.equal(e.len, 0);

// Gestures: the press acts at once; a second press within 0.4 s or a 2 s hold first takes it back.
let now = 0; const log = [];
const g = new FootGestures({ press: sw => { log.push('press' + sw); return () => log.push('undo' + sw); }, double: sw => log.push('double' + sw), hold: sw => log.push('hold' + sw) }, () => now);
g.press(0); g.release(0); now = 300; g.press(0); g.release(0);
assert.deepEqual(log, ['press0', 'undo0', 'double0']);
now = 1000; g.press(1); now = 2999; g.tick(); assert.equal(log.at(-1), 'press1'); now = 3000; g.tick(); assert.deepEqual(log.slice(-2), ['undo1', 'hold1']);
now = 4000; g.release(1); g.press(1); g.release(1); now = 4500; g.press(1); assert.equal(log.at(-1), 'press1', 'too late for a double: a new press');

// The looper's footswitch map on the engine clock (1 frame = 1 ms here).
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT);
const events = [], c = new LoopController(e, ev => events.push(ev));
const step = ms => { const to = e.t + ms; while (e.t < to) { c.tick(); run(e, e.t + BLOCK, sig); } };
c.press(0); c.release(0); step(1000);                       // A: record
c.press(0); c.release(0); step(1000);                       // A: loop closed, and it plays (no overdub by itself)
assert.equal(e.len, 1000); assert.equal(e.trackState(0), 'play'); assert.equal(e.tracks[0].layers.length, 1);
c.press(0); c.release(0); step(1000); assert.equal(e.trackState(0), 'dub');  // A again: overdub
c.press(0); c.release(0); step(100); c.press(0); c.release(0); step(10);   // A, A within 0.4 s: double = stop the track
assert.equal(e.trackState(0), 'stop'); assert.equal(e.tracks[0].layers.length, 2, 'the overdub before the double press is kept');
c.press(2); c.release(2); assert.equal(c.sel, 1); step(500);                 // C: next track
c.press(1); c.release(1); assert.equal(c.sel, 0); step(500);                 // B: previous track
c.press(0); c.release(0); step(500); assert.equal(e.trackState(0), 'play');  // A on a stopped track: play
c.press(0); step(2100); c.release(0);                       // A held while playing: the overdub it started goes, then undo
assert.equal(e.tracks[0].layers.length, 1); assert.equal(e.trackState(0), 'play'); assert.equal(e.tracks[0].redo.length, 1);
c.press(3); step(2100); c.release(3); assert.deepEqual(events, ['drum']); assert.equal(c.drum, true, 'D held: drum mode'); assert.equal(e.tracks[0].muted, false, 'the hold took the mute back');
c.press(3); step(2100); c.release(3); assert.equal(c.drum, false, 'D held again: back to Loop mode');
c.press(1); c.release(1); step(100); c.press(1); c.release(1); step(10);     // B double: stop all
assert.equal(e.trackState(0), 'stop'); assert.equal(c.sel, 0, 'the double press took back the track change');
c.press(1); step(2100); c.release(1); assert.equal(e.tracks[0].layers.length, 2, 'B held: redo');
c.press(0); step(2100); c.release(0);                       // A held on a stopped track: clear it
assert.equal(e.trackState(0), 'empty'); assert.equal(e.len, 0, 'nothing left: the next loop sets a new length');
assert.equal(FOOT_MAP.length, 4);
// The controller drawn on the Looper page: FOOT_MAP's words, with the gestures that depend on the moment said for now.
{
  const empty = footMapNow(null);
  assert.deepEqual(empty.map(r => r.length), [3, 3, 3, 3]);
  assert.deepEqual([empty[0][0], empty[0][2], empty[1][1], empty[3][0], empty[3][1]], ['Record', 'Clear the track', 'Play all', 'Tap tempo', 'Tap tempo']);
  for (const [r, c] of [[0, 1], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2], [3, 2]]) assert.equal(empty[r][c], FOOT_MAP[r][c], `${r},${c} comes from FOOT_MAP`);
  const playing = footMapNow({ sel: 1, len: 88200, tracks: [{ state: 'play' }, { state: 'play', muted: true }] });
  assert.deepEqual([playing[0][0], playing[0][2], playing[1][1], playing[3][0], playing[3][1]], ['Overdub', 'Undo', 'Stop all', 'Unmute the track', 'Next section']);
  assert.notEqual(FOOT_MAP[0][0], 'Overdub', 'FOOT_MAP itself is not changed');
}

// Count-in: at 120 bpm (500 frames a beat here) and one bar of 4/4, a press at 100 clicks at 100, 600, 1100 and 1600
// (heard OUT frames later, on the beat) and the recording starts on the next downbeat: 100 + OUT + 2000.
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4, countBars: 1, quantize: true });
run(e, 100); e.record(0, 100);
assert.equal(e.trackState(0), 'count'); assert.deepEqual(e.snapshot().count, { beat: 1, of: 4, bar: 4 });
const counted = run(e, 2200, sig);
for (const at of [100, 600, 1100, 1600]) assert.ok(Math.abs(counted[at + 3]) > 0.01, `a click at ${at}`);
for (const at of [400, 900, 1400, 1900, 2150]) near(counted[at], 0, `silence at ${at}`);
assert.ok(Math.abs(counted[100 + 3]) > Math.abs(counted[600 + 3]) * 0 && e.trackState(0) === 'rec', 'recording after the count-in');
assert.equal(e.first.start, 100 + OUT + 2000);
// Rounded to whole bars (2000 frames) while the bar is heard (here the metronome): a press 1.85 bars in makes a 2-bar
// loop, recorded to its real end, and it plays (no overdub by itself).
e.setTempo({ metro: true });
const start = e.first.start; run(e, start + 3700, sig); e.record(0, start + 3700);
assert.equal(e.len, 4000); assert.equal(e.trackState(0), 'play'); assert.equal(e.tracks[0].writer, null, 'no overdub after the close');
run(e, start + 4100, sig); near(e.tracks[0].layers[0][0][3900], sig(start + 3900), 'the base loop got its last bars');
// With neither drums nor metronome the bar is not heard: the loop closes on the press, whatever the tempo says.
// 04/12, measured: at 53 bpm (a bar of 4.53 s) 6.46 s played became a 4.53 s loop that played from the middle.
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 53, beats: 4, countBars: 0, quantize: true, qstart: true });
run(e, 100, sig); e.record(0, 100); run(e, 6560, sig); e.record(0, 6560);
assert.equal(e.len, 6460, 'the loop is what was played'); assert.equal(e.trackState(0), 'play'); assert.equal(e.snapshot().grid, false);
const free = run(e, 6700, sig);
near(free[6600], e.tracks[0].mix[0][(6600 + OUT - 100) % 6460], 'right after the press the loop plays from its start');
run(e, 7000, sig); e.record(1, 7000);                       // a new track waits for the loop's start, not for a bar of 53 bpm
assert.equal(e.trackState(1), 'arm'); assert.equal(e.tracks[1].writer.start, 7000 + 6460 - (7000 - 100) % 6460);
// Over drums the bar is heard: the same 6.46 s becomes one bar (4528 frames at 53 bpm here).
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 53, beats: 4, countBars: 0, quantize: true });
e.drumPreset(['x...............']); e.drumStart(0); run(e, 100, sig); assert.equal(e.snapshot().grid, true);
e.record(0, 100); run(e, 6560, sig); e.record(0, 6560); assert.equal(e.len, 4528, 'rounded to the bar the drums play');
// A press during the count-in cancels it.
e = new LoopEngine(RATE, 2); e.setTempo({ bpm: 120, countBars: 1 }); e.record(0, 0); run(e, 300); e.record(0, 300);
assert.equal(e.first, null); assert.equal(e.trackState(0), 'empty');
// Tap tempo on D before the first loop: four taps 500 frames apart are 120 bpm.
e = new LoopEngine(RATE, 2); const tc = new LoopController(e, () => {});
for (let k = 0; k < 4; k++) { tc.press(3); tc.release(3); run(e, e.t + 500); }
assert.equal(e.bpm, 120); assert.equal(e.tracks[0].muted, false, 'no loop yet: D tapped, it did not mute');
e = new LoopEngine(RATE, 2); const fast = new LoopController(e, () => {});
for (let k = 0; k < 6; k++) { fast.press(3); fast.release(3); run(e, e.t + 300); }   // 200 bpm: taps closer than a double press
assert.equal(e.bpm, 200);

// ---- New tracks: on the next bar, and 1, 2, 4 or 8 loops long. 120 bpm, 4/4: a bar is 2000 frames; the loop is one bar.
const { MULTS, PIECES, DRUM_PAGES } = await import(new URL(`looper_engine.js?v=${version}`, root));
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4, quantize: true, qstart: true });
run(e, 100, sig); e.record(0, 100); run(e, 2100, sig); e.record(0, 2100); e.close(0, 2100);
assert.equal(e.len, 2000);
run(e, 2600, sig); e.record(1, 2600);                                       // half a bar in: waits for the next bar (4100)
assert.equal(e.trackState(1), 'arm'); assert.equal(e.tracks[1].writer.start, 4100);
run(e, 4150, sig); assert.equal(e.trackState(1), 'rec');
run(e, 8000, sig); e.record(1, 8000);                                       // 1.95 loops: rounded to 2, and it plays
assert.equal(e.tracks[1].mult, 2); assert.equal(e.tracks[1].layers[0][0].length, 4000);
assert.ok(MULTS.includes(e.tracks[1].mult));
run(e, 8200, sig); near(e.tracks[1].layers[0][0][((5000 - 100) % 4000)], sig(5000), 'the 2-loop track holds its second loop');
// Half speed plays the track an octave down: each sample twice.
e.stop(1); const hk = e.tracks[0]; e.half(0); const halfOut = run(e, 9000);
const hp = Math.floor((((8900 - e.anchor + OUT) % 4000) + 4000) % 4000 / 2); near(halfOut[8900], hk.mix[0][hp], 'half speed');
e.half(0);
// Decay: each turn of an overdub makes the older layers quieter.
e.setTempo({ decay: 0.5 }); const before = e.tracks[0].mix[0][500];
e.record(0, 9000); run(e, 11100); e.record(0, 11100);                        // one full turn of overdub (silent input)
assert.ok(Math.abs(e.tracks[0].mix[0][500]) < Math.abs(before) * 0.75, 'the older layer decayed');
e.setTempo({ decay: 1 });

// ---- Sections: B has its own tracks; a change waits for the end of the playing loop.
e.section(1, 11200); assert.equal(e.cur, 0); assert.equal(e.nextSec, 1);
const left = ((e.anchor - e.t - OUT) % e.len + e.len) % e.len;
run(e, e.t + left + 20); assert.equal(e.cur, 1, 'section B after the loop end'); assert.equal(e.len, 0);
e.record(0); run(e, e.t + 1000, sig); e.record(0); e.close(0);
assert.equal(e.len, 1000, 'B has its own loop (closed on the press: no drums, no metronome)'); e.section(0); assert.equal(e.nextSec, 0);
run(e, e.t + 2100); assert.equal(e.cur, 0); assert.equal(e.tracks[1].mult, 2, 'A kept its tracks');

// ---- Drums: a pattern plays on its steps; drum mode writes footswitch hits on the nearest step.
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4 });
e.drumStart(0); assert.equal(e.len, 2000, 'drums without a loop: one bar'); assert.equal(e.drumSteps(), 16);
e.drumToggle(0, 0); e.drumToggle(1, 4);
const drums = run(e, 2100);
const firstBeat = (e.anchor - OUT), snareAt = firstBeat + 4 * 125;
assert.ok(Math.abs(drums[firstBeat + 5]) > 0.01, 'the kick on step 1');
assert.ok(Math.abs(drums[snareAt + 5]) > 0.01, 'the snare on step 5');
const dc = new LoopController(e, () => {});
dc.press(3); run(e, e.t + 2100); dc.release(3); dc.tick();                   // (D press: next set; the hold timing runs on the engine clock)
let ev = []; const dc2 = new LoopController(e, x => ev.push(x));
dc2.press(3); for (let k = 0; k < 22; k++) { dc2.tick(); run(e, e.t + 100); } dc2.release(3);
assert.equal(dc2.drum, true); assert.deepEqual(ev, ['drum']);
const hitAt = e.t + ((e.anchor + 8 * 125 - 20 - e.t) % 2000 + 2000) % 2000;   // just before step 9 of the next pass
run(e, hitAt); dc2.press(1); dc2.release(1);                                // B = snare (first set)
assert.equal(e.drum.pat[1 * 128 + 8], 1, 'the hit landed on step 9'); assert.equal(e.drum.skip.length, 1, 'and will not double');
assert.equal(DRUM_PAGES[0][1], 1); assert.equal(PIECES.length, 9);
dc2.press(3); dc2.release(3); assert.equal(dc2.page, 1, 'D: the next set of drums'); run(e, e.t + 500);
dc2.press(3); dc2.release(3); run(e, e.t + 100); dc2.press(3); dc2.release(3);   // D twice: clear the pattern
assert.equal(e.drum.pat.some(v => v), false);

// ---- Swing (blues shuffle): the "and" of each beat (step 3 of 16) sounds late, and a hit there lands on it.
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4 });
e.drumStart(0); e.drumPreset(['..x.............'], 0.66); assert.equal(e.drum.swing, 0.66);
const sw = run(e, 2100), beat0 = e.anchor - OUT, late = Math.round(0.16 * 4 * 125);   // 80 of the 125 frames of a step
const peak = (a, b) => Math.max(...sw.slice(a, b).map(Math.abs));
assert.ok(peak(beat0 + 250, beat0 + 250 + late - 5) < 1e-6, 'no kick on the straight "and"');
assert.ok(peak(beat0 + 250 + late, beat0 + 250 + late + 20) > 0.01, 'the kick on the swung "and"');
e.drumHit(1, e.anchor + 250 + late + 2000);                                   // B = snare, right on the swung "and"
assert.equal(e.drum.pat[1 * 128 + 2], 1, 'a hit on the swung "and" lands on step 3, not 4');
e.setSwing(2); assert.equal(e.drum.swing, 0.75); e.drumPreset(['x']); assert.equal(e.drum.swing, 0.5, 'a straight beat resets the swing');

// ---- A loop longer than 8 bars (a 12-bar blues): the drums keep the tempo, repeating a pattern that divides the loop.
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4 });
e.drumStart(0); e.sec.len = 12 * 2000;                                        // twelve bars of 2000 frames
assert.equal(e.drumSteps(), 64, '12 bars: a 4-bar pattern on the grid'); assert.equal(e.drumLoopSteps(), 192, '192 steps a pass');
e.drumToggle(0, 0);                                                           // the kick on the first step of the pattern
const blues = run(e, 12 * 2000 + 100), b0 = e.anchor - OUT;
for (const bar of [0, 4, 8]) assert.ok(Math.abs(blues[b0 + bar * 2000 + 5]) > 0.01, `the kick on bar ${bar + 1}, on time`);
for (const bar of [1, 2, 3, 5, 6, 7, 9, 10, 11]) assert.ok(Math.max(...blues.slice(b0 + bar * 2000, b0 + bar * 2000 + 60).map(Math.abs)) < 1e-6, `no kick on bar ${bar + 1}`);
assert.equal(e.snapshot().drum.steps, 64); assert.equal(e.snapshot().drum.loopSteps, 192); assert.ok(e.snapshot().drum.step < 64);
e.drumHit(1, e.anchor + 12 * 2000 + 9 * 2000 + 4 * 125);                      // B = snare on beat 2 of bar 10
assert.equal(e.drum.pat[1 * 128 + 16 + 4], 1, 'bar 10 is bar 2 of the pattern: the hit lands there');
e.sec.len = 9 * 2000; assert.equal(e.drumSteps(), 16, '9 bars: a 1-bar pattern'); e.sec.len = 16 * 2000; assert.equal(e.drumSteps(), 128, '16 bars: 8 bars twice');
e.sec.len = 6 * 2000; assert.equal(e.drumSteps(), 96); assert.equal(e.drumLoopSteps(), 96, 'up to 8 bars: the whole loop on the grid, as before');

// ---- A fixed length (12 bars): one press, a count-in, and the first loop closes by itself after exactly 12 bars.
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4, countBars: 1, quantize: true, fixedBars: 12 });
e.record(0, 0); assert.equal(e.trackState(0), 'count');
run(e, 2000 + OUT + 5 * 2000); assert.equal(e.trackState(0), 'rec'); assert.equal(e.snapshot().recBar, 5, 'recording bar 5'); assert.equal(e.snapshot().fixedBars, 12);
run(e, 2000 + OUT + 12 * 2000 + IN + 2 * BLOCK);
assert.equal(e.trackState(0), 'play', 'closed by itself'); assert.equal(e.len, 12 * 2000, 'exactly 12 bars'); assert.equal(e.anchor, 2000 + OUT);
assert.equal(e.snapshot().loopBars, 12); assert.ok(e.snapshot().playBar >= 1 && e.snapshot().playBar <= 12);
// Drums first, then the recording: the drums take the 12 bars, and the recording starts their bar 1 (it used to be a
// track over a 1-bar loop, where 12 bars could only round to 8 or 16).
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4, countBars: 1, quantize: true, fixedBars: 12 });
e.drumStart(0); assert.equal(e.len, 12 * 2000, 'drums before the first loop: the fixed length'); e.drumToggle(0, 0);
run(e, 3 * 2000 + 700); assert.equal(e.drumsOnly(), true);
const pressAt = e.t; e.record(0, pressAt); assert.equal(e.trackState(0), 'count', 'over drums alone: a count-in, as the first loop');
assert.equal(e.anchor, pressAt + OUT + 2000, 'the drums\' bar 1 comes with the recording');
run(e, pressAt + OUT + 2000 + 12 * 2000 + IN + 2 * BLOCK);
assert.equal(e.trackState(0), 'play'); assert.equal(e.len, 12 * 2000); assert.equal(e.tracks[0].mult, 1, 'one loop, not a track rounded to 8 or 16 bars');
assert.equal(e.drumsOnly(), false); assert.equal(e.drum.play, true, 'the drums go on');
// Free length (0): as before, the press closes the loop.
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4, countBars: 0, quantize: true, fixedBars: 0 });
e.record(0, 0); run(e, 30 * 2000); assert.equal(e.trackState(0), 'rec', 'free length: still recording'); e.record(0, e.t); assert.equal(e.len, 30 * 2000);

// ---- Export, save and restore.
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT);
run(e, 100, sig); e.record(0, 100); run(e, 600, sig); e.record(0, 600); e.close(0, 600); run(e, 700, sig);
const ex = e.exportTracks(); assert.equal(ex.tracks[0].mix[0].length, 500); assert.equal(ex.tracks[1], null);
const saved = JSON.parse(JSON.stringify(e.serialize(), (k, v) => (v instanceof Float32Array ? Array.from(v) : v)));
const back = new LoopEngine(RATE, 2); assert.equal(back.restore(saved), true);
assert.equal(back.len, 500); near(back.tracks[0].mix[0][300], e.tracks[0].mix[0][300], 'restored');
assert.equal(new LoopEngine(44100, 2).restore(saved), false, 'another sample rate is refused');

// ---- A community loop: the page opens it as a session with the audio on track 1 (as LooperView.applyJam builds it),
// it plays from its start, a new take goes on another track at the same length, and the shared mix sums them.
const { LooperView } = await import(new URL(`looper_view.js?v=${version}`, root));
const L = Float32Array.from({ length: 400 }, (_, i) => (i + 1) / 1000), R = L.map(v => -v);
const jam = { rate: RATE, bpm: 92, beats: 4, cur: 0, sections: [{ len: 400, drum: { bars: 1 }, tracks: [{ mix: [L, R], mult: 1 }, null, null, null] }, { len: 0, tracks: [] }, { len: 0, tracks: [] }] };
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); run(e, 50);
assert.equal(e.restore(jam), true); assert.equal(e.len, 400); assert.equal(e.bpm, 92); assert.equal(e.trackState(0), 'stop');
e.play(0); const jamOut = run(e, e.t + 800);   // the second pass is at full volume
assert.ok(jamOut.some(v => Math.abs(v - L[100]) < 1e-6) && jamOut.some(v => Math.abs(v - L[300]) < 1e-6), 'the community loop plays');
e.record(1); run(e, e.t + 400, sig); e.record(1);
assert.equal(e.tracks[1].layers[0][0].length, 400, 'a take over it has its length');
const mix = LooperView.mixOf(e.exportTracks());
assert.equal(mix[0].length, 400); near(mix[1][10], R[10] + e.tracks[1].mix[1][10], 'the shared mix sums the tracks');
e.mute(0); near(LooperView.mixOf(e.exportTracks())[0][10], e.tracks[1].mix[0][10], 'a muted track is left out');

// Recording level (dB): the GP-5 sends the guitar about 20 dB under full scale, so the page records it louder.
// The first loop and an overdub both take it; what was already recorded keeps its level.
const quiet = p => sig(p) * 0.1;
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ recGain: 12 });
run(e, 100, quiet); e.record(0, 100); run(e, 600, quiet); e.record(0, 600); e.close(0, 600);
const g12 = 10 ** (12 / 20);
for (const j of [150, 300, 420]) near(e.tracks[0].layers[0][0][j], quiet(100 + j) * g12, `+12 dB at ${j}`);
e.setTempo({ recGain: 0 }); const kept = e.tracks[0].layers[0][0][300];
run(e, 1800); e.record(0, 1800); run(e, 2300, p => (p >= 1950 && p < 1960 ? 0.05 : 0)); e.record(0, 2300);
near(e.tracks[0].layers[1][0][350], 0.05, 'an overdub at 0 dB is recorded as played');
near(e.tracks[0].layers[0][0][300], kept, 'the first loop keeps its level');
e.setTempo({ recGain: 99 }); near(e.recGain, 10 ** (24 / 20), 'at most +24 dB');

// The black box (off unless asked): the last seconds of the raw input and of the output, in order across the ring's
// wrap, the gestures, and the state changes that happen on their own (a count-in ending).
assert.equal(new LoopEngine(RATE, 2).diagExport(), null);
e = new LoopEngine(RATE, 2); e.setLatency(IN, OUT); e.setTempo({ bpm: 120, beats: 4, countBars: 1, recGain: 12 }); e.diagStart(10);
const boxOut = [], ctlBox = new LoopController(e), go = to => { while (e.t < to) { run(e, e.t + BLOCK, sig, boxOut); e.diagWatch(); } };
go(11000); ctlBox.press(0); go(11200); ctlBox.press(0);    // a second press within 0.4 s: a double (the count-in is taken back)
go(12000); ctlBox.press(0); go(14500);                      // a count-in of 4 beats of 500 frames: recording from 14007
const box = e.diagExport();
assert.equal(box.to, 14500); assert.equal(box.from, 4500); assert.equal(box.in.length, 10000);
for (const s of [0, 5499, 5500, 9999]) { near(box.in[s], sig(box.from + s - IN), `raw input at ${s}`); near(box.out[s], boxOut[box.from + s], `output at ${s}`); }
assert.ok(box.events.some(x => x.gesture === 'double' && x.sw === 0), 'the double press is logged');
const recNow = box.events.find(x => x.auto?.tracks.startsWith('rec'));
assert.ok(recNow && recNow.t >= 14007 && recNow.t <= 14020 && recNow.auto.first === 14007, 'the count-in ending is logged');

// The output limiter: drums and a loop louder than full scale never go past it, a quiet output is not touched, and the
// level comes back after a peak.
LoopEngine.prototype.limit = realLimit;
{
  const R = 44100, N = 128, loud = new LoopEngine(R, 2); loud.setTempo({ bpm: 100, beats: 4, fixedBars: 4 });
  loud.drumStart(); loud.drum.vol = 1; loud.drumPreset(['xxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxxxxx', '', 'xxxxxxxxxxxxxxxx', 'x...............']);
  loud.record(0); let peak = 0;
  while (loud.t < R * 6) {
    const o = [new Float32Array(N), new Float32Array(N)]; loud.process([new Float32Array(N).fill(0.3), new Float32Array(N).fill(0.3)], o, N);
    for (const x of o[0]) peak = Math.max(peak, Math.abs(x));
  }
  assert.ok(peak > 0.9 && peak <= 0.97 + 1e-6, `drums and a loud loop stay under the limit: ${peak}`);
  const q = new LoopEngine(R, 2), o = [new Float32Array(N).fill(0.5), new Float32Array(N).fill(-0.5)];
  q.limit(o, N); assert.equal(o[0][N - 1], 0.5); assert.equal(o[1][0], -0.5);
  const p = [new Float32Array(N), new Float32Array(N)]; p[0][0] = 1.94; q.limit(p, N); near(p[0][0], 0.97, 'a peak twice the limit is halved');
  const after = ms => { let v = 0; for (let k = 0; k < ms * R / 1000 / N; k++) { const z = [new Float32Array(N).fill(0.5), new Float32Array(N).fill(0.5)]; q.limit(z, N); v = z[0][N - 1]; } return v; };
  const soon = after(120), later = after(520);   // release time constant 120 ms
  assert.ok(soon > 0.4 && soon < 0.49, `coming back 120 ms after the peak: ${soon}`);
  assert.ok(later > 0.498, `back to full level 0.6 s after the peak: ${later}`);
}

// The recorded kit: a piece with a sound plays it, sample by sample at its level, and ends with it; without a kit (or a
// piece left out) the synthesized voice plays. The nine files are in web/drums, FLAC, under 1 MB in all.
{
  const e = new LoopEngine(48000, 2), hit = Float32Array.from({ length: 100 }, (_, i) => 1 - i / 100);
  const synth = new LoopEngine(48000, 2), sv = { p: 0, n: 0, ph: 0, hp: 0, at: 0 }, first = Array.from({ length: 50 }, () => synth.voice(sv));
  e.setKit([hit, null, null, null, null, null, null, null, null]);
  const v = { p: 0, n: 0, ph: 0, hp: 0, at: 0 }, out = []; let x; while ((x = e.voice(v)) !== null) out.push(x);
  assert.equal(out.length, 100); assert.ok(Math.abs(out[0] - 1) < 1e-6 && Math.abs(out[50] - 0.5) < 1e-6, 'the kick plays its sound at full level');
  const sn = { p: 1, n: 0, ph: 0, hp: 0, at: 0 }; assert.notEqual(e.voice(sn), null, 'a piece left out plays synthesized');
  e.setKit(null); const back = { p: 0, n: 0, ph: 0, hp: 0, at: 0 };
  assert.deepEqual(Array.from({ length: 50 }, () => e.voice(back)), first, 'no kit: the synthesized kick again');
  e.setKit([hit]); assert.equal(e.kit, null, 'a kit must have every piece');
  // Through the drum machine: a kick on step 1 sounds the recorded hit at the drum level.
  const d = new LoopEngine(48000, 2); d.setKit(PIECES.map((_, p) => (p === 0 ? hit : null))); d.setTempo({ bpm: 120, beats: 4 });
  d.drumStart(); d.drumPreset(['x...............']); d.drum.vol = 1;
  const o = [new Float32Array(256), new Float32Array(256)]; d.process([new Float32Array(256), new Float32Array(256)], o, 256);
  const peak = Math.max(...o[0].map(Math.abs)); assert.ok(peak > 0.29 && peak < 0.31, `kick at the drum level: ${peak}`);
  const names = ['kick', 'snare', 'hihat', 'openhat', 'clap', 'crash', 'lowtom', 'hightom', 'rim'];
  const view = await fs.readFile(new URL('../../web/looper_view.js', import.meta.url), 'utf8');
  assert.ok(view.includes(`const KIT = ${JSON.stringify(names).replaceAll('","', "', '").replace('["', "['").replace('"]', "']")}`), 'the page loads the nine pieces in PIECES order');
  let total = 0;
  for (const n of names) { const b = await fs.readFile(new URL(`../../web/drums/${n}.flac`, import.meta.url)); assert.equal(b.subarray(0, 4).toString('latin1'), 'fLaC', n); total += b.length; }
  assert.ok(total < 1 << 20, `the kit is ${total} bytes`);
  assert.ok((await fs.readFile(new URL('../../web/drums/CREDITS.md', import.meta.url), 'utf8')).includes('CC0'));
}

// The mixer (volume, pan, solo) and the section editor (cut, move, undo, waveforms).
{
  LoopEngine.prototype.limit = () => {};
  const PIECES_N = 9;
  // A section restored with tracks of known samples; bpm 240 at 1000 frames a second: a beat of 250, a bar of 1000.
  const mk = (len, tracks, { bpm = 240 } = {}) => {
    const e = new LoopEngine(RATE, 2); e.setLatency(0, 0);
    assert.ok(e.restore({ rate: RATE, bpm, beats: 4, cur: 0, sections: [{ len, drum: { bars: 1 }, tracks: tracks.map(t => t && { mix: [Float32Array.from(t.d), Float32Array.from(t.d)], mult: t.mult || 1 }) }, { len: 0, tracks: [] }, { len: 0, tracks: [] }] }));
    return e;
  };
  const run2 = (e, n) => { const L = [], R = []; for (let k = 0; k < n; k += BLOCK) { const o = [new Float32Array(BLOCK), new Float32Array(BLOCK)]; e.process([new Float32Array(BLOCK), new Float32Array(BLOCK)], o, BLOCK); L.push(...o[0]); R.push(...o[1]); } return [L, R]; };
  const flat = (len, v) => ({ d: new Float32Array(len).fill(v) });
  // Volume and pan: the level changes, the balance takes one side down.
  let e = mk(1000, [flat(1000, 0.5)]); e.playAll(0);
  let [L, R] = run2(e, 100); near(L[50], 0.5, 'full volume'); near(R[50], 0.5, 'centred');
  e.setVol(0, 0.5); [L, R] = run2(e, 100); near(L[50], 0.25, 'half volume');
  e.setPan(0, 1); [L, R] = run2(e, 100); near(L[50], 0, 'panned right: nothing on the left'); near(R[50], 0.25, 'panned right: the right keeps the level');
  e.setPan(0, -0.5); [L, R] = run2(e, 100); near(L[50], 0.25, 'half left: the left keeps the level'); near(R[50], 0.125, 'half left: the right at half');
  e.setVol(0, 9); assert.equal(e.tracks[0].vol, 2, 'the volume stops at +6 dB'); e.setPan(0, -3); assert.equal(e.tracks[0].pan, -1);
  // Solo: only the soloed track is heard; the drums and chords go quiet with the others.
  e = mk(1000, [flat(1000, 0.3), flat(1000, 0.2)]); e.playAll(0);
  [L] = run2(e, 100); near(L[50], 0.5, 'both tracks');
  e.solo(1); [L] = run2(e, 100); near(L[50], 0.2, 'track 2 soloed'); assert.equal(e.snapshot().solo, true);
  e.solo(1); [L] = run2(e, 100); near(L[50], 0.5, 'solo off');
  const dr = new LoopEngine(RATE, 2); dr.setTempo({ bpm: 240, beats: 4 }); dr.drumStart(); dr.drumPreset(['x...x...x...x...']); dr.drum.vol = 1;
  const loud = run2(dr, 400)[0].some(v => Math.abs(v) > 0.01); assert.ok(loud, 'the drums play');
  dr.drumMute(); run2(dr, 20); assert.ok(run2(dr, 1000)[0].every(v => Math.abs(v) < 1e-9), 'muted drums are silent'); dr.drumMute();
  dr.drumSolo(); assert.ok(run2(dr, 400)[0].some(v => Math.abs(v) > 0.01), 'soloed drums play');
  // The mixer is saved with the session.
  e = mk(1000, [flat(1000, 0.3)]); e.setVol(0, 0.7); e.setPan(0, 0.4); e.solo(0); e.drumMute();
  const back = new LoopEngine(RATE, 2); assert.ok(back.restore(e.serialize()));
  assert.deepEqual([back.tracks[0].vol, back.tracks[0].pan, back.tracks[0].solo, back.drum.muted], [0.7, 0.4, true, true], 'volume, pan, solo and the drums\' mute come back');
  const old = new LoopEngine(RATE, 2); old.restore({ rate: RATE, sections: [{ len: 1000, tracks: [{ mix: [new Float32Array(1000), new Float32Array(1000)] }] }] });
  assert.deepEqual([old.tracks[0].vol, old.tracks[0].pan, old.tracks[0].solo], [1, 0, false], 'a session saved before the mixer opens at unity');

  // Cutting the last bar of a 5-bar loop: 4 bars, the same samples, a 2 ms fade at the seam, the start where it was.
  const ramp = n => ({ d: Float32Array.from({ length: n }, (_, j) => (j + 1) / 10000) });
  e = mk(5000, [ramp(5000)]); const anchor0 = e.anchor;
  e.drumToggle(0, 16); e.drumToggle(1, 64);              // a kick on bar 2 beat 1, a snare on bar 5 beat 1
  e.setChords([40, 41, 42, 43, 44].map(b => ({ notes: [b + 24], bass: b })));
  assert.equal(e.editSection({ from: 0, to: 4000 }), true);
  assert.equal(e.len, 4000); assert.equal(e.anchor, anchor0, 'cut at the end: the loop still starts where it did');
  let m = e.tracks[0].mix[0]; assert.equal(m.length, 4000);
  near(m[2000], 2001 / 10000, 'the middle is the same'); near(m[3999], 0, 'faded out at the seam'); near(m[0], 0, 'faded in at the seam');
  assert.equal(e.snapshot().drum.steps, 64, '4 bars of drums'); assert.equal(e.snapshot().drum.pat.split('|')[0][16], '1', 'the kick stays on bar 2');
  assert.deepEqual(e.sec.chords.map(c => c.bass), [40, 41, 42, 43], 'the chords of the 4 bars left');
  assert.equal(e.snapshot().canUndoEdit, true);
  // Undo: the 5 bars come back as they were.
  assert.equal(e.undoEdit(), true); assert.equal(e.len, 5000); near(e.tracks[0].mix[0][4999], 5000 / 10000, 'the last bar is back');
  assert.deepEqual(e.sec.chords.map(c => c.bass), [40, 41, 42, 43, 44]); assert.equal(e.snapshot().drum.pat.split('|')[1][64], '1', 'the snare of bar 5 is back');
  assert.equal(e.undoEdit(), false, 'one step back only');
  // Cutting the first bar: what played as bar 2 is now bar 1, and the drums and chords move with it.
  assert.equal(e.editSection({ from: 1000, to: 5000 }), true);
  assert.equal(e.anchor, anchor0 + 1000, 'the start moves with the cut, so what is heard goes on without a jump');
  m = e.tracks[0].mix[0]; near(m[500], 1501 / 10000, 'bar 1 is the old bar 2');
  const pat = e.snapshot().drum.pat.split('|'); assert.equal(pat[0][0], '1', 'the kick of old bar 2 is on step 1'); assert.equal(pat[1][48], '1', 'the snare of old bar 5 is on bar 4');
  assert.deepEqual(e.sec.chords.map(c => c.bass), [41, 42, 43, 44], 'the chords from old bar 2');
  // Moving the start a beat later: the same loop, started one beat into it; nothing is faded (no cut).
  e = mk(1000, [ramp(1000)]); const a1 = e.anchor;
  assert.equal(e.editSection({ shift: 250 }), true); m = e.tracks[0].mix[0];
  near(m[0], 251 / 10000, 'the new start is the old beat 2'); near(m[749], 1000 / 10000, 'then the old end'); near(m[750], 1 / 10000, 'then the old start');
  assert.equal(e.anchor, a1 + 250, 'heard without a jump: the drums are what moves against it');
  // A track of two loops loses the same part of each loop.
  e = mk(1000, [{ ...ramp(2000), mult: 2 }]);
  assert.equal(e.editSection({ from: 0, to: 750 }), true); m = e.tracks[0].mix[0];
  assert.equal(m.length, 1500); near(m[300], 301 / 10000, 'first loop'); near(m[750 + 300], 1301 / 10000, 'second loop, from its own start');
  // Nothing to cut, a cut too short, or a recording running: refused.
  assert.equal(new LoopEngine(RATE, 2).editSection({ from: 0, to: 100 }), false, 'no loop');
  e = mk(1000, [ramp(1000)]);
  assert.equal(e.editSection({ from: 0, to: 1000 }), false, 'the whole loop is no edit');
  assert.equal(e.editSection({ from: 0, to: 100 }), false, 'under a quarter of a second');
  e.editSection({ from: 0, to: 750 }); e.playAll(e.t); e.record(1, e.t);
  assert.equal(e.snapshot().canUndoEdit, false, 'recording over it: the cut can no longer be undone');
  assert.equal(e.editSection({ from: 0, to: 500 }), false, 'not while a track records');
  // The editor's waveforms: n parts of the loop, the lowest and highest sample of each.
  e = mk(1000, [ramp(1000), null]); const p = e.peaks(100);
  assert.equal(p.n, 100); assert.equal(p.tracks[1], null); assert.equal(p.tracks[0].hi.length, 100);
  assert.ok(p.tracks[0].hi[99] > 0.098 && p.tracks[0].hi[0] < 0.002, 'the ramp rises across the parts');
  assert.equal(p.bar, 1000); assert.equal(p.loopBars, 1);
  LoopEngine.prototype.limit = realLimit;
}

// Saved sessions: a list in the browser (the one saved before the list kept as it was) and a session as a file.
{
  const S = await import(new URL(`looper_sessions.js?v=${version}`, root));
  const e = new LoopEngine(44100, 2); e.setTempo({ bpm: 120, beats: 4 });
  const len = 88200, d = Float32Array.from({ length: len }, (_, j) => Math.sin(j / 7) * 1.5);   // over full scale: kept as it is
  assert.ok(e.restore({ rate: 44100, bpm: 120, beats: 4, cur: 0, sections: [{ len, drum: { bars: 1 }, tracks: [{ mix: [d, d] }, null, null, null] }, { len: 0, tracks: [] }, { len: 0, tracks: [] }] }));
  e.setVol(0, 0.6);
  const session = e.serialize(), file = S.encodeSession(session, { name: 'Ensaio', at: 5 });
  const back = S.decodeSession(file);
  assert.deepEqual(back.meta, { name: 'Ensaio', at: 5 });
  assert.equal(back.session.sections[0].tracks[0].mix[0].length, len);
  assert.ok(back.session.sections[0].tracks[0].mix[1].every((v, j) => v === Math.fround(d[j])), 'the audio comes back sample for sample');
  assert.equal(back.session.sections[0].tracks[0].vol, 0.6);
  const e2 = new LoopEngine(44100, 2); assert.ok(e2.restore(back.session), 'a session from a file opens');
  assert.throws(() => S.decodeSession(new TextEncoder().encode('RIFF....').buffer), /not a looper session/);
  const cut = file.slice(0, file.byteLength - 400); assert.throws(() => S.decodeSession(cut), /incomplete|not a looper/);
  const sum = S.summarize(session);
  assert.deepEqual(sum.sections, [{ name: 'A', bars: 1, seconds: 2, tracks: 1 }]); assert.equal(sum.tracks, 1); assert.equal(sum.bytes, len * 8);
  // The browser's store: the session saved before the list shows in it, untouched.
  const db = new Map(), kv = { get: async k => db.get(k), put: async (k, v) => { db.set(k, v); }, del: async k => { db.delete(k); } };
  db.set('ultima', session);
  let list = await S.listSessions(kv);
  assert.equal(list.length, 1); assert.equal(list[0].id, 'ultima'); assert.equal(list[0].name, ''); assert.equal(db.get('ultima'), session, 'the old session is not rewritten');
  const a = await S.saveSession(kv, { name: '  Ensaio de terça ', session, now: 1000 });
  const b = await S.saveSession(kv, { name: 'Verso', session, now: 2000 });
  list = await S.listSessions(kv);
  assert.deepEqual(list.map(x => x.name), ['Verso', 'Ensaio de terça', ''], 'newest first, the old one last');
  assert.equal(S.named(list, 'ensaio DE terça').id, a.id); assert.equal(S.named(list, 'outro'), undefined);
  await S.saveSession(kv, { name: 'Verso', session: { ...session, bpm: 90 }, id: b.id, now: 3000 });
  list = await S.listSessions(kv); assert.equal(list.length, 3, 'saving over one keeps the count'); assert.equal((await S.loadSession(kv, b.id)).bpm, 90);
  await S.deleteSession(kv, a.id); list = await S.listSessions(kv);
  assert.deepEqual(list.map(x => x.id).sort(), [b.id, 'ultima'].sort()); assert.equal(db.has(`sess:${a.id}`), false);
  assert.equal(await S.loadSession(kv, 'ultima'), session, 'the old session opens from where it always was');
  await S.deleteSession(kv, 'ultima'); assert.equal(db.has('ultima'), false); assert.equal((await S.listSessions(kv)).length, 1, 'deleted, it does not come back');
}

// ---- The Harmony page changes key while its progression plays: the sound follows (it stayed in the old key, a half step
// away after Bm -> Cm), except under a recording.
{
  const bars = root => [0, 1].map(i => ({ name: 'x', notes: [root + 24 + i], bass: root + i })), chart = (id, root, beat = 'Pop', b = bars(root)) => ({ id, beat, bars: b });
  const make = (tracks, extra = {}) => { const sent = [], said = [], v = Object.create(LooperView.prototype); Object.assign(v, { ctx: {}, node: {}, tempo: {}, hooks: { toast: t => said.push(t) }, send: m => sent.push(m), saveTempo() {}, render() {},
    chart: { ...chart('bm', 35), section: 0 }, chartWanted: null, state: { section: 0, next: -1, count: 0, drum: { play: true }, tracks, sections: [{}, {}, {}] }, ...extra }); return { v, sent, said }; };
  const none = { layers: 0, state: 'empty' };
  let t = make([none, none]); t.v.chartChanged('bm', chart('cm', 36));
  assert.deepEqual(t.sent.map(m => m.cmd), ['chords'], 'another key: only the chords change, the drums go on'); assert.deepEqual(t.sent[0].bars.map(b => b.bass), [36, 37]); assert.equal(t.v.chart.id, 'cm'); assert.equal(t.v.chart.section, 0);
  t = make([none, none]); t.v.chartChanged('bm', chart('blues', 36, 'Shuffle', [...bars(36), ...bars(40)]));
  assert.deepEqual(t.sent.map(m => m.cmd), ['clearAll', 'drumStart', 'drumPreset', 'chords'], 'another length or beat: from bar 1'); assert.equal(t.v.chart.id, 'blues');
  t = make([{ layers: 1, state: 'play' }, none]); t.v.chartChanged('bm', chart('cm', 36));
  assert.deepEqual([t.sent.length, t.said.length, t.v.chart.id], [0, 1, 'bm'], 'under a recording the chords stay, and it says so');
  t = make([none, none]); t.v.chartChanged('other', chart('cm', 36)); assert.equal(t.sent.length, 0, 'a progression that is not the one shown is left alone');
  t = make([none, none], { state: { section: 0, next: -1, count: 0, drum: { play: false }, tracks: [none], sections: [{}] } }); t.v.chartChanged('bm', chart('cm', 36)); assert.ok(t.sent.length > 0, 'stopped: the chords change too, so the Looper page starts them in the new key');
  t = make([none, none], { chart: null, chartWanted: { ...chart('bm', 35), section: -1 } }); t.v.chartChanged('bm', chart('cm', 36)); assert.equal(t.v.chartWanted.id, 'cm', 'changed while the audio was starting'); assert.equal(t.v.chartWanted.section, -1);
}

console.log('Looper engine: latency, overdub alignment, layers, reverse, tracks, count-in, bars, tap tempo, gestures, bar starts, 2x tracks, half speed, decay, sections, drums, swing, drum mode, export, sessions, community loops, the output limiter, the recorded kit, the mixer, the section editor and saved sessions checked');
