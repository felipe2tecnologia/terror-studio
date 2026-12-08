// AudioWorklet of the Study page's timing practice: the guitar from the GP-5 goes through OnsetDetector (timing.js) on
// the audio clock, and each note attack is posted as its context time in seconds, exact to the sample.
import { OnsetDetector } from './timing.js?v=1.14.0';

class OnsetProcessor extends AudioWorkletProcessor {
  constructor() {
    super(); this.d = new OnsetDetector(sampleRate);
    this.port.onmessage = ({ data }) => { if (data.floor > 0) this.d.floor = data.floor; };   // the page's sensitivity
  }
  process(inputs) {
    const ch = inputs[0]?.[0];
    if (ch) for (const f of this.d.process(ch, currentFrame)) this.port.postMessage({ onset: f / sampleRate });
    return true;
  }
}
registerProcessor('terror-onset', OnsetProcessor);
