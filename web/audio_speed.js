// How fast this device really plays the page's sound. A phone or tablet can hand the sound to a USB device at another rate
// than the one it tells the page (48000 samples made, 44100 played each second): everything then comes out lower and
// slower, and C minor on the screen is heard as something else. The page cannot read that rate, but it can measure it: the
// clock of the sound moves only as samples are played, so it is compared with the device's own clock. The notes the page
// makes (keys.js) are then made as much higher as they come out low.
//   SpeedMeter   the two clocks side by side -> the speed (1 = right), or null while it is not sure.
//   SoundCheck   the button in the header and its dialog, on Android only: what was measured, an A to compare with the
//                guitar's open 5th string, and the correction by ear for whatever the clocks do not show.
import { retune } from './keys.js?v=1.14.0';

const PAIRS = [44100 / 48000, 48000 / 44100], SETTLE_MS = 600, SPAN_MS = 2600, KEEP_MS = 6000, HOLD_MS = 2500, KEY = 'frost.audio.tune', MOST = 12;

export class SpeedMeter {
  constructor() { this.reset(); }
  reset() { this.at = []; this.from = null; this.held = null; this.speed = null; }
  /** Both clocks read together: the device's (ms) and the sound's (s). */
  add(ms, t) {
    const last = this.at[this.at.length - 1]; if (last && (ms - last[0] > 1500 || t < last[1])) this.reset();   // the page slept: the two do not compare
    if (this.from === null) this.from = ms;
    if (ms - this.from < SETTLE_MS) return;                       // a stream that has just opened runs unevenly
    this.at.push([ms, t]); while (ms - this.at[0][0] > KEEP_MS) this.at.shift();
    const v = this.guess(); if (v !== this.held?.v) this.held = { v, ms };
    if (v === 1 || (v !== null && ms - this.held.ms >= HOLD_MS)) this.speed = v;
  }
  /** What the clocks say now, sure or not. */
  get raw() { return this.at.length < 12 ? null : slope(this.at); }
  /** 1, or one of the two pairs of rates sound devices really have; null with too little or anything else. "Right" is told
   *  soon; a pair needs the whole window, steady in its four parts, and then to last (HOLD_MS): a tablet that is only too
   *  busy loses time too, but unevenly and with no change of pitch. */
  guess() {
    const a = this.at, n = a.length; if (n < 12) return null;
    const span = a[n - 1][0] - a[0][0]; if (span < SPAN_MS) return null;
    const all = slope(a), apart = Math.abs(slope(a.slice(0, n >> 1)) - slope(a.slice(n >> 1))); if (!(all > 0.4 && all < 2.5)) return null;
    if (Math.abs(all - 1) < 0.015) return apart < 0.03 ? 1 : null;
    if (span < KEEP_MS * 0.9) return null;
    const four = [0, 1, 2, 3].map(i => slope(a.slice(Math.floor(i * n / 4), Math.floor((i + 1) * n / 4)))); if (Math.max(...four) - Math.min(...four) > 0.045) return null;
    return apart < 0.015 ? PAIRS.find(k => Math.abs(all / k - 1) < 0.008) ?? null : null;
  }
}
/** Seconds of sound a second: the straight line through the points. */
function slope(a) {
  const n = a.length, mx = a.reduce((s, p) => s + p[0], 0) / n, my = a.reduce((s, p) => s + p[1], 0) / n;
  return a.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / a.reduce((s, p) => s + (p[0] - mx) ** 2, 0) * 1000;
}
/** The half steps to add to a note so it is heard in its place at this speed. */
export const shiftFor = speed => (Math.abs(speed - 1) < 0.004 ? 0 : -12 * Math.log2(speed));

const load = () => { try { const x = JSON.parse(localStorage.getItem(KEY) || '{}') || {}, n = v => (Number.isFinite(v) && Math.abs(v) <= MOST ? v : 0); return { hand: x.hand === true, by: n(x.by), auto: n(x.auto) }; } catch { return { hand: false, by: 0, auto: 0 }; } };

export class SoundCheck {
  /** hooks: ctx() the audio context in use or null; tune(half steps) for the Looper's own instrument; play(events); toast. */
  constructor(button, dialog, hooks) {
    this.button = button; this.dialog = dialog; this.hooks = hooks; this.s = load(); this.meter = new SpeedMeter(); this.ctx = null; this.speed = null; this.build = '';
    button.hidden = false; button.onclick = () => { this.render(); dialog.showModal(); };
    dialog.onclick = e => this.click(e); this.apply();
    globalThis.caches?.keys().then(ks => { this.build = (ks.find(k => k.startsWith('terror-site-')) || '').slice(12, 19); }).catch(() => {});
    this.timer = setInterval(() => this.tick(), 100);
  }
  get shift() { return this.s.hand ? this.s.by : this.s.auto; }
  apply() { retune(this.shift); this.hooks.tune(this.shift); }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private */ } }
  tick() {
    const ctx = this.hooks.ctx();
    if (ctx !== this.ctx) { this.ctx = ctx; this.meter.reset(); }
    if (!ctx || ctx.state !== 'running' || document.hidden) { this.meter.reset(); return; }
    this.meter.add(performance.now(), ctx.currentTime); if (this.dialog.open) this.tech();
    const speed = this.meter.speed; if (speed === null || (this.speed !== null && Math.abs(speed - this.speed) < 0.004)) return;
    this.speed = speed; const by = shiftFor(speed);
    if (Math.abs(by - this.s.auto) > 0.03) {
      this.s.auto = by; this.save();
      if (!this.s.hand) { this.apply(); this.hooks.toast(by ? `This device plays the sound at ${num(speed * 100)}% of its speed. The notes were corrected: they are now heard in the key on the screen.` : 'This device now plays the sound at the right speed: no correction.', 'ok'); }
    }
    this.render();
  }
  click(e) {
    const b = e.target.closest('button'); if (!b) { if (e.target === this.dialog) this.dialog.close(); return; }
    if (b.dataset.by) { this.s.by = Math.round(Math.max(-MOST, Math.min(MOST, this.shift + Number(b.dataset.by))) * 10) / 10; this.s.hand = true; this.save(); this.apply(); this.listen(); }
    else if (b.dataset.act === 'auto') { this.s.hand = false; this.save(); this.apply(); this.listen(); }
    else if (b.dataset.act === 'listen') this.listen();
    else if (b.dataset.act === 'close') this.dialog.close();
    this.render();
  }
  /** The open 5th string, long enough for the clocks to be compared meanwhile. */
  listen() { this.hooks.play([{ at: 0, midi: 45, dur: 11, kind: 'lead', gain: 1.2 }, { at: 0, midi: 57, dur: 11, kind: 'lead', gain: 0.5 }]); }
  render() {
    const q = r => this.dialog.querySelector(`[data-role="${r}"]`), v = this.speed, by = shiftFor(v ?? 1);
    q('say').textContent = v === null ? 'Not measured yet. Press Listen to A and wait for the note to end.' : !by ? 'Measured: this device plays the sound at the right speed.'
      : by > 0 ? `Measured: this device plays the sound at ${num(v * 100)}% of its speed, ${num(by)} half steps low.` : `Measured: this device plays the sound at ${num(v * 100)}% of its speed, ${num(-by)} half steps high.`;
    q('by').textContent = `${this.shift > 0 ? '+' : ''}${num(this.shift)}`;
    q('auto').setAttribute('aria-pressed', String(!this.s.hand));
    this.tech();
  }
  /** For a photo of the screen: rate, speed as the clocks say now, delays, the site's build. */
  tech() {
    const c = this.ctx, v = this.meter.raw, text = [c ? `${c.sampleRate} Hz` : '–', v === null ? '–' : `${num(v * 100)}%`, c ? `${Math.round((c.baseLatency || 0) * 1000)}/${Math.round((c.outputLatency || 0) * 1000)} ms` : '–', this.build || 'local'].join(' · ');
    const e = this.dialog.querySelector('[data-role="tech"]'); if (e.textContent !== text) e.textContent = text;
  }
}
const num = x => (Math.round(x * 10) / 10).toLocaleString(globalThis.document?.documentElement.lang || 'en', { maximumFractionDigits: 1 });
