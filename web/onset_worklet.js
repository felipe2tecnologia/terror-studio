// AudioWorklet of the Study page's timing practice: the guitar from the GP-5 goes through OnsetDetector (timing.js) on
// the audio clock, and each note attack is posted as its context time in seconds, exact to the sample.
// For the black box (?diag=1) it also records what comes in, both channels as they arrive, from the first block after
// { record: seconds } until { dump: true }, which posts the recording back with the context frame of its first sample.
import { OnsetDetector } from './timing.js?v=1.14.0';

class OnsetProcessor extends AudioWorkletProcessor {
  constructor() {
    super(); this.d = new OnsetDetector(sampleRate); this.rec = null; this.recN = 0; this.recFrom = -1; this.chans = 0;
    this.port.onmessage = ({ data }) => {
      if (data.floor > 0) this.d.floor = data.floor;   // the page's sensitivity
      if (data.rise > 0) this.d.rise = data.rise;
      if (data.holdMs > 0) this.d.holdMs = data.holdMs;   // from the tempo: a ringing note is not read as a new one
      if (data.record > 0) { const n = Math.round(Math.min(400, data.record) * sampleRate); this.rec = [new Float32Array(n), new Float32Array(n)]; this.recN = 0; this.recFrom = -1; }
      if (data.dump) {
        const r = this.rec, n = this.recN; this.rec = null;
        this.port.postMessage({ dump: true, rec: r && n ? r[0].slice(0, n) : null, rec2: r && n ? r[1].slice(0, n) : null, from: this.recFrom, rate: sampleRate, channels: this.chans, floor: this.d.floor, rise: this.d.rise, holdMs: this.d.holdMs });
      }
    };
  }
  process(inputs) {
    const inp = inputs[0], ch = inp?.[0];
    if (this.rec && ch) {
      if (this.recFrom < 0) this.recFrom = currentFrame;
      const k = Math.min(this.rec[0].length - this.recN, ch.length);
      if (k > 0) { this.rec[0].set(ch.subarray(0, k), this.recN); if (inp[1]) this.rec[1].set(inp[1].subarray(0, k), this.recN); this.recN += k; }
      this.chans = inp.length;
    }
    if (ch) for (const f of this.d.process(ch, currentFrame)) this.port.postMessage({ onset: f / sampleRate });
    return true;
  }
}
registerProcessor('terror-onset', OnsetProcessor);
