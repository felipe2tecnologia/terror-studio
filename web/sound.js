// What the Harmony and Study pages play and hear. Out: the site's instrument (web/keys.js) and a metronome click, on
// the Looper's audio when it is on (the GP-5's outputs), else on an audio context of our own on the output chosen on
// the Looper page; that one closes itself after two minutes unused. In: the guitar from the GP-5 by USB (the Looper's
// input when its audio is on, else the input chosen on the Looper page), for the tuner-like checks of the Study page.
import { render, chordEvents, tunedBy } from './keys.js?v=1.14.0';
import { KIT } from './looper_view.js?v=1.14.0';
import { KIT_GAIN } from './looper_engine.js?v=1.14.0';
import { openGuitar } from './guitar_input.js?v=1.14.0';

const DEVICE_KEY = 'frost.looper.devices', IDLE_MS = 120000;
const saved = () => { try { return JSON.parse(localStorage.getItem(DEVICE_KEY) || '{}') || {}; } catch { return {}; } };

export class Sound {
  /** hooks: looper() -> { ctx, stream } of the Looper while its audio is on, or null. */
  constructor(hooks = {}) { this.hooks = hooks; this.own = null; this.timer = null; this.playing = new Set(); this.cache = new Map(); this.holds = 0; this.volume = 0.9; }
  /** The audio context to play on (resumed). */
  async ctx() {
    const lp = this.hooks.looper?.();
    if (lp?.ctx && lp.ctx.state !== 'closed') { if (lp.ctx.state === 'suspended') await lp.ctx.resume().catch(() => {}); return lp.ctx; }
    if (!this.own || this.own.state === 'closed') {
      const out = saved().out || '';
      try { this.own = new AudioContext({ latencyHint: 'interactive', ...(out ? { sinkId: out } : {}) }); } catch { this.own = new AudioContext({ latencyHint: 'interactive' }); }
      this.cache.clear();
    }
    if (this.own.state === 'suspended') await this.own.resume().catch(() => {});
    this.touch();
    return this.own;
  }
  touch() { clearTimeout(this.timer); this.timer = setTimeout(() => this.idle(), IDLE_MS); }
  idle() { if (this.holds || this.playing.size) { this.touch(); return; } const c = this.own; this.own = null; this.cache.clear(); c?.close().catch(() => {}); }
  /** While held (a running exercise), our context is not closed for being idle. Returns the release function. */
  hold() { this.holds++; let done = false; return () => { if (!done) { done = true; this.holds--; this.touch(); } }; }
  buffer(ctx, events, seconds) {
    const key = `${ctx.sampleRate}|${tunedBy()}|${seconds}|${JSON.stringify(events)}`;
    let buf = this.cache.get(key);
    if (!buf) {
      const data = render(events, ctx.sampleRate, seconds);
      buf = ctx.createBuffer(1, data.length, ctx.sampleRate); buf.copyToChannel(data, 0);
      if (this.cache.size > 64) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(key, buf);
    }
    return buf;
  }
  /** Plays notes (keys.js events, from 0 s) at context time `when` (default: at once). Returns { start, end, stop() }. */
  async play(events, { when, seconds } = {}) {
    if (!events.length) return null;
    const ctx = await this.ctx();
    const len = seconds ?? Math.max(...events.map(e => e.at + (e.dur ?? 1.5) + 1));
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = this.buffer(ctx, events, Math.min(12, len)); g.gain.value = this.volume; src.connect(g); g.connect(ctx.destination);
    const start = Math.max(ctx.currentTime + 0.02, when ?? 0); src.start(start);
    const item = { start, end: start + src.buffer.duration, stop: () => { try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.015); src.stop(ctx.currentTime + 0.08); } catch { /* ended */ } this.playing.delete(item); } };
    this.playing.add(item); src.onended = () => this.playing.delete(item);
    return item;
  }
  stopAll() { for (const p of [...this.playing]) p.stop(); }
  /** A progression heard once: each bar's chord (keys.js voicing) on beats 1 and 3, piano and bass, and melody[i] (keys.js
   *  events from the bar's start) over bar i. onBar(i) as each bar starts, onEnd() after the last. Returns { stop() }. */
  progression(vo, { bpm = 100, onBar, onEnd, beats = 4, melody = null } = {}) {
    const run = { items: [], timers: [], stopped: false };
    run.stop = () => { if (run.stopped) return; run.stopped = true; run.timers.forEach(clearTimeout); run.items.forEach(p => p.then(x => x?.stop()).catch(() => {})); };
    const barS = 60 / bpm * beats;
    this.ctx().then(ctx => {
      if (run.stopped) return;
      const t0 = ctx.currentTime + 0.12, ms = t => Math.max(0, (t - ctx.currentTime) * 1000), half = barS / 2;
      vo.forEach((v, i) => {
        const at = t0 + i * barS;
        run.items.push(this.play(chordEvents(v, 0, half - 0.1), { when: at }), this.play(chordEvents(v, 0, half - 0.1, 0.55), { when: at + half }));
        if (melody?.[i]?.length) run.items.push(this.play(melody[i], { when: at }));
        if (onBar) run.timers.push(setTimeout(() => { if (!run.stopped) onBar(i); }, ms(at)));
      });
      run.timers.push(setTimeout(() => { if (!run.stopped) { run.stopped = true; onEnd?.(); } }, ms(t0 + vo.length * barS) + 400));
    }).catch(() => { run.stopped = true; onEnd?.(); });
    return run;
  }
  /** The Looper's acoustic kit (web/drums), one buffer a piece, read once; null when it cannot be read. */
  kit(ctx) {
    this.drums ||= Promise.all(KIT.map(async name => {
      const r = await fetch(new URL(`./drums/${name}.flac`, import.meta.url)); if (!r.ok) throw new Error(`${name}: ${r.status}`);
      return ctx.decodeAudioData(await r.arrayBuffer());
    })).catch(() => { this.drums = null; return null; });
    return this.drums;
  }
  /** One stroke on the kit, now, for a pad tapped on the screen: { p (PIECES order), gain, rate, cut }, as in sequence(). */
  async strike(h) {
    const ctx = await this.ctx(), kit = await this.kit(ctx); if (kit) drum(ctx, kit, h, ctx.destination, ctx.currentTime, 0.5 * this.volume);
  }
  /** Music laid out in time (rhythm.js arrange): chunks [{ at (s), events }] played at their time, onMark(i) as each
   *  mark [{ at, i }] passes, onEnd() after `length` s. hits: drums [{ at (s), p (PIECES), gain, rate (faster and
   *  higher), cut (s: it dies out by then) }], in time order;
   *  clicks: a metronome [{ at (s), accent }]. Returns { stop(), ctx, t0 } (ctx and t0 once it has started: the audio
   *  time of its start, for a cursor). */
  sequence({ chunks, marks = [], length, hits = [], clicks = [] }, { onMark, onEnd } = {}) {
    const run = { items: [], timers: [], stopped: false, ctx: null, t0: 0 };
    run.stop = () => { if (run.stopped) return; run.stopped = true; run.timers.forEach(clearTimeout); run.items.forEach(p => p.then(x => x?.stop()).catch(() => {})); };
    this.ctx().then(async ctx => {
      const kit = hits.length ? await this.kit(ctx) : null;
      if (run.stopped) return;
      const t0 = ctx.currentTime + 0.15, ms = t => Math.max(0, (t - ctx.currentTime) * 1000);
      run.ctx = ctx; run.t0 = t0;
      if (kit) {                                     // a couple of seconds at a time, through one gain that stop() closes
        const bus = ctx.createGain(); bus.gain.value = 0.5 * this.volume; bus.connect(ctx.destination);
        run.items.push(Promise.resolve({ stop: () => { bus.gain.setTargetAtTime(0, ctx.currentTime, 0.015); setTimeout(() => bus.disconnect(), 200); } }));
        for (let i = 0; i < hits.length;) {
          const from = hits[i].at, part = []; while (i < hits.length && hits[i].at < from + 2) part.push(hits[i++]);
          run.timers.push(setTimeout(() => { if (!run.stopped) for (const h of part) drum(ctx, kit, h, bus, t0 + h.at); }, ms(t0 + from - 1)));
        }
        run.timers.push(setTimeout(() => bus.disconnect(), ms(t0 + length) + 3000));
      }
      for (const c of clicks) { const o = this.click(ctx, t0 + c.at, c.accent); run.items.push(Promise.resolve({ stop: () => { try { o.stop(); } catch { /* ended */ } } })); }
      // played a little ahead of time (each chunk its own buffer), so a long progression is not one huge buffer
      chunks.forEach(c => { if (c.events.length) run.timers.push(setTimeout(() => { if (!run.stopped) run.items.push(this.play(c.events, { when: t0 + c.at })); }, ms(t0 + c.at - 1.5))); });
      for (const m of marks) if (onMark) run.timers.push(setTimeout(() => { if (!run.stopped) onMark(m.i); }, ms(t0 + m.at)));
      run.timers.push(setTimeout(() => { if (!run.stopped) { run.stopped = true; onEnd?.(); } }, ms(t0 + length) + 400));
    }).catch(() => { run.stopped = true; onEnd?.(); });
    return run;
  }
  /** A metronome click at context time `at` (beat 1 higher), on ctx. Returns the oscillator. */
  click(ctx, at, accent = false, gain = 0.5) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1760 : 1175; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.035);
    o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + 0.05);
    return o;
  }
  /** The guitar coming in from the GP-5: { ctx, source (a MediaStreamAudioSourceNode), inLatency (s), close() }. */
  async input() {
    const lp = this.hooks.looper?.();
    if (lp?.ctx && lp.stream && lp.ctx.state !== 'closed') {
      const ctx = lp.ctx, source = ctx.createMediaStreamSource(lp.stream);
      return { ctx, source, inLatency: inLatency(lp.stream, ctx), close: () => { try { source.disconnect(); } catch { /* gone */ } } };
    }
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot hear the guitar. Use Chrome or Edge on a computer.');
    const id = saved().in, raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    const stream = await openGuitar(id, raw);
    const ctx = await this.ctx(), source = ctx.createMediaStreamSource(stream), release = this.hold();
    return { ctx, source, inLatency: inLatency(stream, ctx), close: () => { try { source.disconnect(); } catch { /* gone */ } stream.getTracks().forEach(t => t.stop()); release(); } };
  }
}
/** One stroke of the kit at context time `at`, into `to`. */
function drum(ctx, kit, { p, gain = 1, rate = 1, cut = 0 }, to, at, level = 1) {
  const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = kit[p]; src.playbackRate.value = rate; g.gain.value = level * KIT_GAIN[p] * gain;
  src.connect(g); g.connect(to); src.start(at); if (cut) { g.gain.setTargetAtTime(0, at + cut * 0.6, cut * 0.2); src.stop(at + cut * 2); }
}
function inLatency(stream, ctx) {
  const l = stream.getAudioTracks()[0]?.getSettings?.().latency;
  return (typeof l === 'number' ? l : 0.01) + (ctx.baseLatency || 0);
}
