// Spectrum: the guitar as it leaves the GP-5 (after Frost's effects), live, from the pedal's USB audio input. The
// Editor shows it in place of the pedals while the knobs stay in view: turn a knob, play, and watch the curve move.
// Freeze keeps a curve to compare with. The audio is opened only while the spectrum is shown, and closed when it is
// hidden or the page changes. Nothing goes to the speakers: the pedal already plays the guitar.

export const FMIN = 20, FMAX = 20000, DB_MIN = -100, DB_MAX = -10, POINTS = 256;
/** The bands named over the plot (DOM labels, so the interface language translates them). */
export const BANDS = [['Lows', 20, 250], ['Mids', 250, 2000], ['Highs', 2000, 6000], ['Air', 6000, 20000]];
export const GRID = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const GP5 = /GP-5|Open FW|OpenGP5/i;

/** Log frequency axis: x for a frequency on a plot w wide, and back. */
export const xOf = (f, w) => w * Math.log(f / FMIN) / Math.log(FMAX / FMIN);
export const fOf = (x, w) => FMIN * Math.pow(FMAX / FMIN, x / w);
/** dB axis: DB_MAX at the top (0), DB_MIN at the bottom (h). */
export const yOf = (db, h) => h * (DB_MAX - Math.max(DB_MIN, Math.min(DB_MAX, db))) / (DB_MAX - DB_MIN);
/** The nearest note, as a guitarist reads it (A4 = 440 Hz, low E string = E2). */
export function noteOf(f) { const n = Math.round(12 * Math.log2(f / 440)) + 69; return NOTES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1); }
export const hz = f => f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 0 : 1)} kHz` : `${Math.round(f)} Hz`;
/** The centre frequency of point i. */
export const pointHz = i => FMIN * Math.pow(FMAX / FMIN, (i + 0.5) / POINTS);

/** Analyser bins (dB, evenly spaced up to rate/2) onto POINTS log-spaced points: the loudest bin in each point's
 *  range. A point narrower than one bin (the low end) takes the bin under it, so the curve has no holes. */
export function toPoints(bins, rate, out = new Float32Array(POINTS)) {
  const n = bins.length, binHz = rate / 2 / n;
  for (let i = 0; i < POINTS; i++) {
    const f0 = FMIN * Math.pow(FMAX / FMIN, i / POINTS), f1 = FMIN * Math.pow(FMAX / FMIN, (i + 1) / POINTS);
    const a = Math.min(n - 1, Math.round(f0 / binHz)), b = Math.min(n - 1, Math.max(a, Math.round(f1 / binHz) - 1));
    let m = -Infinity; for (let k = a; k <= b; k++) if (bins[k] > m) m = bins[k];
    out[i] = Number.isFinite(m) ? Math.max(DB_MIN, m) : DB_MIN;
  }
  return out;
}
/** The steadier curve that Freeze keeps: it starts at the first measure (avg null) and follows each new one with a
 *  time constant of tau seconds, whatever the frame rate (dt: seconds since the last one). */
export function follow(avg, cur, dt, tau = 0.35) {
  if (!avg) return Float32Array.from(cur);
  const a = 1 - Math.exp(-Math.max(0, dt) / tau); for (let i = 0; i < cur.length; i++) avg[i] += a * (cur[i] - avg[i]); return avg;
}
/** Peak hold: up at once, down by `fall` dB per frame. */
export function hold(prev, cur, fall) { for (let i = 0; i < cur.length; i++) prev[i] = Math.max(cur[i], prev[i] - fall); return prev; }
/** The loudest bin from 60 Hz up (under it is mostly hum and handling), with its frequency refined between the bins
 *  around it; null while everything is under `floor` dB (nothing played). */
export function peakOf(bins, rate, floor = -70) {
  const binHz = rate / 2 / bins.length; let k = -1;
  for (let i = Math.ceil(60 / binHz); i < bins.length - 1; i++) if (bins[i] > floor && (k < 0 || bins[i] > bins[k])) k = i;
  if (k < 1) return null;
  const a = bins[k - 1], b = bins[k], c = bins[k + 1], den = a - 2 * b + c, off = den < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den)) : 0;
  return { f: (k + off) * binHz, db: b };
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class SpectrumView {
  /** root: the element shown in place of the pedals. */
  constructor(root) {
    this.root = root; this.ctx = null; this.an = null; this.stream = null; this.raf = 0; this.error = ''; this.input = '';
    this.pts = new Float32Array(POINTS).fill(DB_MIN); this.held = new Float32Array(POINTS).fill(DB_MIN);
    this.avg = null; this.frameAt = 0; this.frozen = null; this.hover = null; this.infoAt = 0; this.peak = null;
    root.innerHTML = `
      <div class="spbar">
        <span class="spinfo" data-role="info"></span><span class="sppeak" data-role="peak"></span>
        <span class="ctlgap"></span>
        <button class="btn ghost small" type="button" data-role="freeze" title="Keeps this curve to compare: turn a knob and see what changes">Freeze</button>
        <button class="btn ghost small" type="button" data-role="clear" hidden>Clear</button>
        <button class="btn primary small" type="button" data-role="audio">Start audio</button>
      </div>
      <div class="spplot" data-role="plot">
        <canvas data-role="canvas"></canvas>
        <div class="spbands" aria-hidden="true">${BANDS.map(([name, a, b]) => `<span style="left:${(100 * xOf(a, 1)).toFixed(2)}%;width:${(100 * (xOf(b, 1) - xOf(a, 1))).toFixed(2)}%">${name}</span>`).join('')}</div>
        <div class="spgrid" aria-hidden="true">${GRID.map(f => `<span style="left:${(100 * xOf(f, 1)).toFixed(2)}%">${f >= 1000 ? f / 1000 + 'k' : f}</span>`).join('')}</div>
        <span class="sphover" data-role="hover" hidden></span>
        <p class="spmsg" data-role="msg"></p>
      </div>`;
    this.canvas = this.q('canvas'); this.g = this.canvas.getContext('2d');
    this.q('audio').onclick = () => (this.ctx ? this.stop() : this.start());
    this.q('freeze').onclick = () => { if (!this.avg) return; this.frozen = Float32Array.from(this.avg); this.render(); this.draw(); };
    this.q('clear').onclick = () => { this.frozen = null; this.render(); this.draw(); };
    const plot = this.q('plot');
    plot.onpointermove = e => { const r = this.canvas.getBoundingClientRect(); this.hover = (e.clientX - r.left) / r.width; if (!this.ctx) this.draw(); };
    plot.onpointerleave = () => { this.hover = null; this.q('hover').hidden = true; if (!this.ctx) this.draw(); };
    new ResizeObserver(() => this.fit()).observe(plot);
    this.render();
  }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  fit() {
    const r = this.canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(r.width * dpr)); this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.draw();
  }
  /** Opens the GP-5's USB input (or `source(ctx)`, a test signal) and starts drawing. Called from a click (the
   *  browser asks for the microphone once: here the microphone is the GP-5). */
  async start(source = null) {
    if (this.ctx || this.starting) return;
    this.starting = true; this.error = ''; this.render();
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      let node;
      if (source) { node = source(ctx); this.input = 'test signal'; }
      else {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot capture audio. Use Chrome or Edge on a computer.');
        const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 };
        let stream = await navigator.mediaDevices.getUserMedia({ audio: raw });
        const gp5 = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'audioinput' && GP5.test(d.label));
        if (gp5 && stream.getAudioTracks()[0]?.getSettings().deviceId !== gp5.deviceId) {   // the default input was not the GP-5
          stream.getTracks().forEach(t => t.stop());
          stream = await navigator.mediaDevices.getUserMedia({ audio: { ...raw, deviceId: { exact: gp5.deviceId } } });
        }
        this.stream = stream; this.input = stream.getAudioTracks()[0]?.label || '';
        node = ctx.createMediaStreamSource(stream);
      }
      const an = ctx.createAnalyser(), sink = ctx.createGain();
      an.fftSize = 8192; an.smoothingTimeConstant = 0.7; an.minDecibels = -120; an.maxDecibels = 0;
      sink.gain.value = 0; node.connect(an); an.connect(sink); sink.connect(ctx.destination);   // pulled, silent
      if (ctx.state === 'suspended') await ctx.resume();
      this.ctx = ctx; this.an = an; this.node = node; this.bins = new Float32Array(an.frequencyBinCount);
      const tick = () => { this.raf = requestAnimationFrame(tick); if (!document.hidden) this.frame(); };
      this.raf = requestAnimationFrame(tick);
    } catch (e) {
      this.stop();
      this.error = e?.name === 'NotAllowedError' ? 'The audio was not allowed. Allow the microphone for this site: here the microphone is the GP-5.' : e?.message || String(e);
    } finally { this.starting = false; this.render(); }
  }
  stop() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.stream?.getTracks().forEach(t => t.stop()); try { this.ctx?.close(); } catch { /* closed */ }
    this.ctx = this.an = this.stream = this.node = null; this.peak = null; this.held.fill(DB_MIN); this.pts.fill(DB_MIN); this.avg = null;
    this.render(); this.draw();
  }
  frame() {
    this.an.getFloatFrequencyData(this.bins);
    toPoints(this.bins, this.ctx.sampleRate, this.pts);
    hold(this.held, this.pts, 0.25);                                     // about 15 dB a second at 60 frames
    const now = performance.now();
    this.avg = follow(this.avg, this.pts, (now - this.frameAt) / 1000); this.frameAt = now;   // steadier: what Freeze keeps
    if (now - this.infoAt > 250) { this.infoAt = now; this.peak = peakOf(this.bins, this.ctx.sampleRate); this.renderPeak(); }
    this.draw();
  }
  renderPeak() {
    const p = this.q('peak'), text = !this.ctx ? '' : this.peak ? `Peak: ${hz(this.peak.f)} · ${noteOf(this.peak.f)}` : 'Play something: the curve follows the guitar.';
    if (p.dataset.en !== text) { p.dataset.en = text; p.textContent = text; }
  }
  render() {
    const on = !!this.ctx, put = (role, text) => { const e = this.q(role); if (e.dataset.en !== text) { e.dataset.en = text; e.textContent = text; } };
    this.q('audio').textContent = on ? 'Stop audio' : this.starting ? 'Starting…' : 'Start audio';
    this.q('audio').className = 'btn small ' + (on ? 'ghost' : 'primary');
    this.q('freeze').disabled = !on; this.q('clear').hidden = !this.frozen;
    put('info', on && this.input ? `Input: ${this.input}` : '');
    put('msg', on ? '' : this.error || 'Start the GP-5 audio to see the spectrum: the guitar as it leaves the pedal, after the effects.');
    this.q('msg').hidden = on; this.renderPeak();
  }
  /** The plot: dB lines, the frozen curve (dashed), the live curve (filled) and its peak hold. */
  draw() {
    const c = this.canvas, g = this.g, w = c.width, h = c.height, dpr = window.devicePixelRatio || 1;
    if (!w || !h) return;
    const css = getComputedStyle(this.root), accent = css.getPropertyValue('--blue').trim() || '#4ec3ff', ice = css.getPropertyValue('--ice').trim() || '#a3ecff';
    const txt = css.getPropertyValue('--txt').trim() || '#fff', line = css.getPropertyValue('--stroke').trim() || '#333';
    g.clearRect(0, 0, w, h);
    g.lineWidth = dpr; g.strokeStyle = line; g.globalAlpha = 0.6;
    for (const db of [-20, -40, -60, -80]) { const y = Math.round(yOf(db, h)) + 0.5; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (const f of GRID) { const x = Math.round(xOf(f, w)) + 0.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.globalAlpha = 1;
    const path = pts => { g.beginPath(); for (let i = 0; i < POINTS; i++) { const x = xOf(pointHz(i), w), y = yOf(pts[i], h); if (i) g.lineTo(x, y); else g.moveTo(x, y); } };
    if (this.frozen) { g.setLineDash([6 * dpr, 4 * dpr]); g.strokeStyle = txt; g.lineWidth = 1.5 * dpr; g.globalAlpha = 0.8; path(this.frozen); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    if (this.ctx) {
      path(this.pts); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = accent; g.globalAlpha = 0.22; g.fill(); g.globalAlpha = 1;
      path(this.pts); g.strokeStyle = accent; g.lineWidth = 2 * dpr; g.stroke();
      path(this.held); g.strokeStyle = ice; g.lineWidth = dpr; g.globalAlpha = 0.7; g.stroke(); g.globalAlpha = 1;
    }
    const tip = this.q('hover');
    if (this.hover != null && this.hover >= 0 && this.hover <= 1) {
      const x = this.hover * w, f = fOf(x, w), i = Math.max(0, Math.min(POINTS - 1, Math.floor(POINTS * Math.log(f / FMIN) / Math.log(FMAX / FMIN))));
      g.strokeStyle = txt; g.globalAlpha = 0.5; g.lineWidth = dpr; g.beginPath(); g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, h); g.stroke(); g.globalAlpha = 1;
      tip.textContent = `${hz(f)} · ${noteOf(f)}${this.ctx ? ` · ${Math.round(this.pts[i])} dB` : ''}`;
      tip.style.left = `${(100 * this.hover).toFixed(2)}%`; tip.classList.toggle('left', this.hover > 0.75); tip.hidden = false;
    } else tip.hidden = true;
  }
}
