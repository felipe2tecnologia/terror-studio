// The guitar heard note by note, for the practices of the Harmony page: its pitch as the tuner hears it and its attacks as
// the Study page's Timing hears them, with that page's calibration and sensitivity. One note at a time, from the GP-5 by USB.
import { NoteFollower } from './ear.js?v=1.14.0';
import { detectPitch, noteOf } from './tuner.js?v=1.14.0';

const SENS = [{ floor: 0.02, rise: 14 }, { floor: 0.01, rise: 12 }, { floor: 0.005, rise: 10 }, { floor: 0.0025, rise: 8 }, { floor: 0.0012, rise: 7 }];
const onsetLoaded = new WeakSet();
/** The Study page's guitar calibration (ms) and sensitivity, when made with the current note finder. */
function studyTiming() {
  try { const t = JSON.parse(localStorage.getItem('frost.study.timing') || '{}') || {}; return { offset: t.ear === 2 ? Number(t.offset?.guitar) || 0 : 0, sens: SENS[t.sens] ?? SENS[2] }; } catch { return { offset: 0, sens: SENS[2] }; }
}
/**
 * Listens until close(): onNote(midi, at) for each note played, `at` its attack in the context's time (without the delay
 * of the input and the output). sound: web/sound.js; holdMs: the shortest time between two attacks.
 * Returns { ctx, close() }; it throws when the guitar cannot be heard.
 */
export async function hearGuitar(sound, onNote, { holdMs = 150 } = {}) {
  const inp = await sound.input(), ctx = inp.ctx, an = ctx.createAnalyser(), sink = ctx.createGain(), onsets = [];
  an.fftSize = 2048; sink.gain.value = 0; inp.source.connect(an); an.connect(sink); sink.connect(ctx.destination);
  const timing = studyTiming(), lag = inp.inLatency + (ctx.outputLatency || 0) + (ctx.baseLatency || 0), buf = new Float32Array(an.fftSize), follow = new NoteFollower(3);
  let node = null, closed = false;
  try {
    if (!onsetLoaded.has(ctx)) { await ctx.audioWorklet.addModule(new URL('./onset_worklet.js?v=1.14.0', import.meta.url)); onsetLoaded.add(ctx); }
    node = new AudioWorkletNode(ctx, 'terror-onset', { numberOfInputs: 1, numberOfOutputs: 1 });
    inp.source.connect(node); node.connect(sink);
    node.port.postMessage({ ...timing.sens, holdMs: Math.max(50, Math.min(200, holdMs)) });
    node.port.onmessage = ({ data }) => {
      if (data.onset === undefined || closed) return;
      onsets.push(data.onset - lag - timing.offset / 1000); if (onsets.length > 32) onsets.shift();
      follow.last = null;                            // the same note played again counts again
    };
  } catch { node = null; }                           // without the attacks, the time is read from the pitch (later)
  const timer = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    const hz = detectPitch(buf, ctx.sampleRate), x = hz ? noteOf(hz) : null, m = follow.push(x && x.midi >= 38 && x.midi <= 90 ? x.midi : null);
    if (m === null) return;
    const now = ctx.currentTime, attack = [...onsets].reverse().find(t => t <= now && t >= now - 0.5);
    onNote(m, attack ?? now - lag - timing.offset / 1000 - 0.1);
  }, 40);
  return { ctx, close() {
    if (closed) return; closed = true; clearInterval(timer);
    try { inp.source.disconnect(an); an.disconnect(); sink.disconnect(); } catch { /* gone */ }
    if (node) { try { node.port.onmessage = null; inp.source.disconnect(node); node.disconnect(); } catch { /* gone */ } }
    inp.close();
  } };
}
