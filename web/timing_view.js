// Study page, "Timing": play with a click and see, hit by hit, how early or late you are. The drums come in over MIDI
// (an electronic kit on USB, such as the TDX-18: each pad by its General MIDI note) and the guitar over the GP-5's USB
// audio (each note attack, found by web/onset_worklet.js). The click plays on the beat, on the Looper's audio when it
// is on; "2 on, 2 off" leaves every other pair of bars silent, to train the clock inside you. Each run ends with the
// tendency (rushing or dragging), the spread and a score per drum, kept in this browser as a history. Calibrate once
// per setup: the delay of the computer's sound and of the kit is measured and taken off every hit.
// The track shows every note to play as a mark on a tape that moves past a fixed "now" line, bar by bar, so you see
// how many notes there are and where each one falls; a hit colours its note (on time, early, late), a note let pass
// is marked missed, and at the end the whole run is drawn at once.
import { SUBDIVS, PIECES, pieceOf, nearestGrid, verdict, byPiece, stats, median, clickOn, runNotes, noteStates } from './timing.js?v=1.14.0';

const KEY = 'frost.study.timing', HIST = 'frost.study.timing.history', MAX_HIST = 100;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NOT_DRUMS = /GP-5|Open FW|OpenGP5|Chocolate|M-VAVE|FootCtrl/i, DRUMS = /DDRUM|TDX|drum|Tama|Mapex|Alesis|Roland|Yamaha|EFNOTE/i;
export const PIECE_NAMES = { kick: 'Kick', snare: 'Snare', hihat: 'Hi-hat', tom: 'Toms', cymbal: 'Cymbals', other: 'Other pads', guitar: 'Guitar' };
const PIECE_COLORS = { kick: '#ff5a5f', snare: '#3fc7ff', hihat: '#ffcf3f', tom: '#b18cff', cymbal: '#3fe08a', other: '#8fa5c0', guitar: '#ff9a3c' };
// the guitar's sensitivity, from the least to the most sensitive: the floor and the rise (dB) the note finder asks for
const SENS = [{ floor: 0.02, rise: 14 }, { floor: 0.01, rise: 12 }, { floor: 0.005, rise: 10 }, { floor: 0.0025, rise: 8 }, { floor: 0.0012, rise: 7 }];
const EAR = 2;   // the note finder's version: a calibration made with another one is not used
const VERDICT = { on: 'On time', early: 'Early', late: 'Late' };
const fmt = ms => `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(ms).toFixed(0)} ms`;
const readHist = () => { try { const h = JSON.parse(localStorage.getItem(HIST) || '[]'); return Array.isArray(h) ? h.filter(x => x && Number.isFinite(x.score)) : []; } catch { return []; } };
const loaded = new WeakSet();   // audio contexts that already have the onset worklet
// The black box (?diag=1): the last run in one WAV in Downloads, to see why hits were missed or measured wrong.
const DIAG = new URLSearchParams(globalThis.location?.search || '').has('diag');
/** 16-bit WAV of any number of channels; `note` is kept in a "json" chunk after the audio (players skip it). */
function wav(chs, rate, note = '') {
  const n = chs[0].length, C = chs.length, extra = note ? new TextEncoder().encode(note) : null, pad = extra ? extra.length + (extra.length & 1) : 0;
  const data = new DataView(new ArrayBuffer(44 + n * 2 * C + (extra ? 8 + pad : 0))), w = (o, s) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); data.setUint32(4, 36 + n * 2 * C + (extra ? 8 + pad : 0), true); w(8, 'WAVEfmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, C, true);
  data.setUint32(24, rate, true); data.setUint32(28, rate * 2 * C, true); data.setUint16(32, 2 * C, true); data.setUint16(34, 16, true); w(36, 'data'); data.setUint32(40, n * 2 * C, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < C; c++) data.setInt16(44 + (i * C + c) * 2, Math.max(-1, Math.min(1, chs[c][i])) * 32767, true);
  if (extra) { const o = 44 + n * 2 * C; w(o, 'json'); data.setUint32(o + 4, extra.length, true); new Uint8Array(data.buffer, o + 8, extra.length).set(extra); }
  return new Blob([data.buffer], { type: 'audio/wav' });
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }

export class TimingView {
  /** hooks: sound (web/sound.js), toast(text, kind). */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.run = null; this.access = null; this.port = null; this.last = null; this.result = null; this.lastPad = '';
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* private mode */ }
    this.o = { source: 'drums', input: '', bpm: 80, sub: '1/8', bars: 8, click: 'all', sens: 2, offset: { drums: 0, guitar: 0 }, ...saved };
    this.o.offset = { drums: 0, guitar: 0, ...(this.o.offset || {}) };
    if ((this.o.ear || 1) !== EAR) { this.o.offset.guitar = 0; this.o.ear = EAR; this.recal = true; this.save(); }   // measured with the old note finder
    this.onMidi = e => this.midi(e);
    this.build(); this.render();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.o)); } catch { /* private mode */ } }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  build() {
    this.root.innerHTML = `
      <div class="tmbar">
        <div class="hmseg" role="group" aria-label="What you play" data-role="source"><button type="button" data-v="drums">Drums (MIDI)</button><button type="button" data-v="guitar">Guitar (GP-5)</button></div>
        <label class="hmkey tmin" data-role="inwrap"><span class="ctllabel">Drum kit</span><select data-role="input"></select></label>
        <button type="button" class="btn ghost small" data-role="connect">Connect the drums</button>
        <label class="hmkey tmsens" data-role="senswrap"><span class="ctllabel">Sensitivity</span><input type="range" min="0" max="4" step="1" data-role="sens"></label>
        <label class="hmkey"><span class="ctllabel">BPM</span><input type="number" min="40" max="220" step="1" data-role="bpm"></label>
        <label class="hmkey"><span class="ctllabel">Subdivision</span><select data-role="sub"><option value="1/4">Quarters</option><option value="1/8">Eighths</option><option value="1/8T">Triplets</option><option value="1/16">Sixteenths</option></select></label>
        <label class="hmkey"><span class="ctllabel">Bars</span><select data-role="bars"><option value="4">4</option><option value="8">8</option><option value="16">16</option><option value="32">32</option></select></label>
        <div class="hmseg" role="group" aria-label="Click" data-role="click"><button type="button" data-v="all" title="The click on every beat">Always</button><button type="button" data-v="gap" title="Two bars with the click, two without: keep the time yourself">2 on, 2 off</button></div>
        <span class="ctlgap"></span>
        <button type="button" class="btn ghost small" data-role="diag" hidden title="Saves the last run in Downloads: what came in from the GP-5, the clicks and every hit as the page measured it, to see what went wrong">Black box</button>
        <button type="button" class="btn ghost small" data-role="calib" title="8 bars of quarters at 90 bpm: play exactly with the click and the page measures the delay of the computer and of the kit">Calibrate</button>
        <button type="button" class="btn primary small tmgo" data-role="go">Start</button>
      </div>
      <div class="tmmain">
        <div class="tmleft">
          <div class="tmread">
            <div class="tmbig" data-role="big"><b data-i18n-skip>—</b><span>Play with the click</span></div>
            <div class="tmbeat"><div class="tmlights" data-role="lights">${'<i></i>'.repeat(4)}</div><span data-role="where"></span></div>
          </div>
          <div class="tmtrack" data-role="track"></div>
          <div class="tmlegend"><i class="on"></i><span>On time</span><i class="early"></i><span>Early</span><i class="late"></i><span>Late</span><i class="miss"></i><span>Missed</span></div>
          <div class="tmlanes" data-role="lanes"></div>
          <p class="tmhint" data-role="hint"></p>
        </div>
        <div class="tmright">
          <table class="tmstats" data-role="stats"></table>
          <div class="tmhist" data-role="hist"></div>
          <p class="tmtips"><span>Tendency: minus is early (rushing), plus is late (dragging). Spread: how steady you are; under 10 ms is very good. Practise slow and clean first, then go up 5 bpm.</span></p>
        </div>
      </div>`;
    const seg = (role, key) => this.q(role).querySelectorAll('button').forEach(b => { b.onclick = () => { if (this.run) return; this.o[key] = b.dataset.v; this.review = false; this.save(); this.render(); if (key === 'source') this.attach(); }; });
    seg('source', 'source'); seg('click', 'click');
    const field = (role, read) => { const f = this.q(role); f.onchange = () => { this.o[role] = read(f.value); this.review = false; this.save(); this.render(); }; };
    field('bpm', v => Math.max(40, Math.min(220, Math.round(Number(v) || 80)))); field('sub', v => (SUBDIVS[v] ? v : '1/8')); field('bars', v => Number(v) || 8);
    field('sens', v => Math.max(0, Math.min(4, Number(v) | 0)));
    this.q('input').onchange = () => { this.o.input = this.q('input').value; this.save(); this.attach(); };
    this.q('connect').onclick = () => this.connect();
    this.q('go').onclick = () => (this.run ? this.finish(true) : this.start(false));
    this.q('calib').onclick = () => (this.run ? null : this.start(true));
    this.q('diag').onclick = () => this.saveDiag();
    // the track and the lanes are drawn at the size they have (1 unit = 1 pixel), again when that changes
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => {
      if (Math.round(this.q('track').clientWidth) !== this.trackW) this.renderTrack();
      if (Math.min(760, Math.round(this.q('lanes').clientWidth)) !== this.lanesW) this.renderLanes();
    }).observe(this.q('lanes').parentElement);
  }
  // ---- MIDI: the kit is listened to while this tab is shown, so a hit says at once that it is connected
  async connect(ask = true) {
    if (this.access) { this.attach(); return true; }
    if (!navigator.requestMIDIAccess) { if (ask) this.hooks.toast?.('This browser has no MIDI. Use Chrome or Edge on a computer.', 'bad'); return false; }
    if (!ask) { try { const p = await navigator.permissions?.query({ name: 'midi' }); if (p?.state !== 'granted') return false; } catch { return false; } }
    try { this.access = await navigator.requestMIDIAccess(); } catch { if (ask) this.hooks.toast?.('The browser did not allow MIDI. Allow it in the address bar and try again.', 'bad'); return false; }
    this.access.addEventListener('statechange', () => { this.fillInputs(); this.attach(); });
    this.fillInputs(); this.attach(); this.render();
    return true;
  }
  inputs() { return this.access ? [...this.access.inputs.values()].filter(i => i.state !== 'disconnected') : []; }
  fillInputs() {
    const sel = this.q('input'), list = this.inputs();
    const pick = list.find(i => i.id === this.o.input) || list.find(i => DRUMS.test(i.name) && !NOT_DRUMS.test(i.name)) || list.find(i => !NOT_DRUMS.test(i.name)) || list[0];
    sel.replaceChildren(...list.map(i => new Option(i.name || i.id, i.id)));
    if (!list.length) sel.add(new Option('No MIDI input found', ''));
    sel.value = pick?.id || '';
  }
  attach() {
    if (this.port) { this.port.removeEventListener('midimessage', this.onMidi); this.port = null; }
    if (!this.shown || this.o.source !== 'drums' || !this.access) return;
    const id = this.q('input').value, port = this.inputs().find(i => i.id === id);
    if (port) { port.addEventListener('midimessage', this.onMidi); this.port = port; }
  }
  midi(e) {
    const [st, note, vel] = e.data || [];
    if ((st & 0xf0) !== 0x90 || !vel) return;
    const piece = pieceOf(note);
    this.lastPad = { piece, note };
    if (this.run && this.o.source === 'drums') {
      const ctx = this.run.ctx, ts = ctx.getOutputTimestamp?.();
      const at = ts?.performanceTime ? ts.contextTime + (e.timeStamp - ts.performanceTime) / 1000 : ctx.currentTime - (performance.now() - e.timeStamp) / 1000 - (ctx.outputLatency || 0);
      this.run.log?.midi.push({ note, vel, stamp: e.timeStamp, now: performance.now(), ct: ctx.currentTime, ts: ts && { contextTime: ts.contextTime, performanceTime: ts.performanceTime }, at });
      this.hit(at, piece);
    } else this.renderIdle();
  }
  // ---- a run: count-in bar, then the bars chosen; the clicks are scheduled ahead on the audio clock
  async start(calib) {
    const sound = this.hooks.sound; if (!sound || this.run) return;
    const source = this.o.source;
    if (source === 'drums' && !(await this.connect(true))) return;
    let ctx, input = null, node = null, lag = 0;
    const bpm = calib ? 90 : this.o.bpm, sub = calib ? 1 : SUBDIVS[this.o.sub], beats = 4, beatS = 60 / bpm, bars = calib ? 8 : this.o.bars;
    const holdMs = Math.max(50, Math.min(200, 0.45 * beatS / sub * 1000));   // a ringing note swells again 60-190 ms after its attack
    try {
      ctx = await sound.ctx();
      if (source === 'guitar') {
        input = await sound.input(); ctx = input.ctx;
        if (!loaded.has(ctx)) { await ctx.audioWorklet.addModule(new URL('./onset_worklet.js?v=1.14.0', import.meta.url)); loaded.add(ctx); }
        node = new AudioWorkletNode(ctx, 'terror-onset', { numberOfInputs: 1, numberOfOutputs: 1 });
        const sink = ctx.createGain(); sink.gain.value = 0; input.source.connect(node); node.connect(sink); sink.connect(ctx.destination);
        node.port.postMessage({ ...(SENS[this.o.sens] ?? SENS[2]), holdMs });
        lag = input.inLatency + (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
        node.port.onmessage = ({ data }) => { if (data.onset !== undefined && this.run?.node === node) { this.run.log?.onsets.push(data.onset); this.hit(data.onset - lag, 'guitar'); } };
        node.sink = sink;
      }
    } catch (e) { input?.close(); this.hooks.toast?.(e.message || String(e), 'bad'); return; }
    const t0 = ctx.currentTime + 0.3 + beats * beatS;   // after a bar of count-in
    const run = this.run = { ctx, t0, beatS, period: beatS / sub, sub, beats, bars, bpm, calib, source, click: calib ? 'all' : this.o.click, hits: [], next: -beats, input, node, release: sound.hold(), end: t0 + bars * beats * beatS,
      n: bars * beats * sub, best: new Map(), seen: new Set(), missUpTo: 0, lag, holdMs };
    this.result = null; this.last = null; this.review = false;
    if (DIAG) {   // the black box: everything the page knows about this run, and (guitar) the sound that came in
      const track = input?.source?.mediaStream?.getAudioTracks?.()[0];
      run.log = { clicks: [], onsets: [], midi: [], started: { ct: ctx.currentTime, now: performance.now(), stamp: ctx.getOutputTimestamp?.() },
        audio: { rate: ctx.sampleRate, baseLatency: ctx.baseLatency, outputLatency: ctx.outputLatency, sinkId: ctx.sinkId ?? null, looper: ctx === this.hooks.sound?.hooks?.looper?.()?.ctx,
          inLatency: input?.inLatency ?? null, lag, inputLabel: track?.label ?? null, inputSettings: track?.getSettings?.() ?? null },
        repeats: [], midiPort: source === 'drums' ? (this.port && { name: this.port.name, manufacturer: this.port.manufacturer, id: this.port.id }) : null };
      node?.port.postMessage({ record: run.end - ctx.currentTime + 2 });
    }
    const tick = () => {
      if (this.run !== run) return;
      while (run.t0 + run.next * beatS < ctx.currentTime + 0.15 && run.next < bars * beats) {
        const at = run.t0 + run.next * beatS, bar = Math.floor(run.next / beats), played = at > ctx.currentTime && clickOn(bar, run.click);
        if (played) sound.click(ctx, at, run.next % beats === 0, 0.55);
        run.log?.clicks.push({ at, bar, beat: ((run.next % beats) + beats) % beats, played, late: at <= ctx.currentTime });
        run.next++;
      }
      if (ctx.currentTime > run.end + run.period / 2) { this.finish(); return; }
      run.timer = setTimeout(tick, 25);
    };
    tick();
    const frame = () => { if (this.run === run) { this.renderBeat(); run.raf = requestAnimationFrame(frame); } };
    frame();
    this.render();
  }
  hit(at, piece) {
    const run = this.run; if (!run) return;
    if (at < run.t0 - run.period / 2 || at > run.end + run.period / 2) return;   // the count-in, or after the end
    const g = nearestGrid(at * 1000, run.t0 * 1000, run.period * 1000), raw = g.err, err = raw - (run.calib ? 0 : this.o.offset[run.source] || 0);
    const h = { piece, at, raw, err, idx: g.idx, bar: Math.floor(g.idx / (run.sub * run.beats)) };
    // one hit per note and piece: a second attack on the same note (a note ringing, a double trigger) is not counted;
    // on the drums the kick and the hi-hat on the same beat are two pieces, both count
    const key = `${h.idx}|${piece}`;
    if (run.seen.has(key)) { run.log?.repeats.push({ piece, at, idx: h.idx, err: Math.round(err * 10) / 10 }); return; }
    run.seen.add(key);
    run.hits.push(h); this.last = h;
    if (h.idx >= 0 && h.idx < run.n && (!run.best.has(h.idx) || Math.abs(err) < Math.abs(run.best.get(h.idx)))) { run.best.set(h.idx, err); this.markNote(h.idx, verdict(err)); }
    this.dot(h);
    this.renderLive();
  }
  finish(stopped = false) {
    const run = this.run; if (!run) return;
    this.run = null; clearTimeout(run.timer); cancelAnimationFrame(run.raf);
    const letGo = () => { if (run.node) { try { run.input.source.disconnect(); run.node.disconnect(); run.node.sink.disconnect(); } catch { /* gone */ } } run.input?.close(); run.release(); };
    if (run.log) {   // the black box keeps this run; the worklet hands back its recording first, then it is let go
      const node = run.node;
      const rec = node ? new Promise(ok => { const t = setTimeout(() => ok(null), 2000); node.port.onmessage = ({ data }) => { if (data.dump) { clearTimeout(t); ok(data); } }; node.port.postMessage({ dump: true }); }) : Promise.resolve(null);
      run.log.ended = { ct: run.ctx.currentTime, now: performance.now(), stopped };
      this.lastDiag = { run, rec, calib: run.calib, offset: { ...this.o.offset }, settings: { ...this.o } };
      rec.then(letGo);
    } else letGo();
    if (run.calib) {
      if (run.hits.length >= 8 && !stopped) {
        this.o.offset = { ...this.o.offset, [run.source]: Math.round(median(run.hits.map(h => h.raw))) }; this.save();
        this.hooks.toast?.(`Calibrated: ${fmt(this.o.offset[run.source])} taken off every hit.`, 'ok');
      } else this.hooks.toast?.('Not enough hits to calibrate: play every beat of the 8 bars.', 'bad');
      this.render(); return;
    }
    const states = noteStates(run.hits, run.n);
    this.result = { hits: run.hits, by: byPiece(run.hits), bpm: run.bpm, sub: this.o.sub, bars: run.bars, source: run.source, click: run.click,
      n: run.n, perBeat: run.sub, beats: run.beats, states, played: states.filter(s => s !== 'miss').length };
    this.review = true;
    if (run.hits.length >= 4 && !stopped) {
      const all = this.result.by.all, list = readHist();
      list.unshift({ at: Date.now(), source: run.source, bpm: run.bpm, sub: this.o.sub, bars: run.bars, click: run.click, n: all.n, mean: Math.round(all.mean * 10) / 10, sd: Math.round(all.sd * 10) / 10, score: all.score });
      try { localStorage.setItem(HIST, JSON.stringify(list.slice(0, MAX_HIST))); } catch { /* private mode */ }
    }
    this.render();
  }
  /** The black box of the last run, as one WAV in Downloads. Channels: 1 and 2 what came in from the GP-5 (left, which
   *  the note finder reads, and right), on the clock it arrived on; 3 the clicks and 4 a tick per hit, on the clock the
   *  clicks were played on (the hit after the delays taken off). The JSON chunk has the settings, the delays, every
   *  click, attack, MIDI note and hit, and the result. */
  async saveDiag() {
    const d = this.lastDiag; if (!d) { this.hooks.toast?.('Play a run first: the black box keeps the last one.', 'bad'); return; }
    const run = d.run, rec = await d.rec, rate = rec?.rate || run.ctx.sampleRate;
    const from = rec?.rec ? rec.from : Math.round((run.t0 - run.beats * run.beatS - 0.3) * rate);
    const len = rec?.rec ? rec.rec.length : Math.max(1, Math.round((run.end + 1) * rate) - from);
    const left = rec?.rec || new Float32Array(len), right = rec?.rec2 || new Float32Array(len), clicks = new Float32Array(len), ticks = new Float32Array(len);
    for (const c of run.log.clicks) {
      if (!c.played) continue;
      const i0 = Math.round(c.at * rate) - from, hz = c.beat === 0 ? 1760 : 1175;
      for (let i = 0; i < 0.035 * rate; i++) if (i0 + i >= 0 && i0 + i < len) clicks[i0 + i] = 0.55 * Math.exp(-i / (0.008 * rate)) * Math.sin(2 * Math.PI * hz * i / rate);
    }
    for (const h of run.hits) { const i0 = Math.round(h.at * rate) - from; for (let i = 0; i < 0.002 * rate; i++) if (i0 + i >= 0 && i0 + i < len) ticks[i0 + i] = 0.9; }
    const r = this.result && !d.calib ? this.result : null;
    const info = {
      page: 'Study · Timing', version: '1.14.0', saved: new Date().toISOString(), ua: navigator.userAgent,
      channels: ['1: GP-5 input, left (the note finder reads this one), on the input clock', '2: GP-5 input, right', '3: the clicks as scheduled', '4: a tick per hit, where the page placed it (after the delays and before the calibration)'],
      sample0: { frame: from, seconds: from / rate, note: 'context frame of the first sample; a time t (s) in the JSON is sample t*rate - frame' },
      run: { calib: d.calib, source: run.source, bpm: run.bpm, sub: run.sub, beats: run.beats, bars: run.bars, click: run.click, t0: run.t0, beatS: run.beatS, period: run.period, end: run.end, notes: run.n },
      settings: d.settings, offset: d.offset, audio: run.log.audio, midiPort: run.log.midiPort, started: run.log.started, ended: run.log.ended,
      detector: rec ? { version: EAR, floor: rec.floor, rise: rec.rise, holdMs: rec.holdMs, channels: rec.channels } : null,
      repeats: run.log.repeats,
      clicks: run.log.clicks, onsets: run.log.onsets, midi: run.log.midi,
      hits: run.hits.map(h => ({ piece: h.piece, at: h.at, idx: h.idx, raw: Math.round(h.raw * 10) / 10, err: Math.round(h.err * 10) / 10 })),
      result: r && { played: r.played, notes: r.n, states: r.states.map(x => ({ on: 'o', early: 'e', late: 'l', miss: '-' })[x]).join(''), statesKey: 'one letter per note: o on time, e early, l late, - missed', all: r.by.all },
    };
    const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-');
    download(wav([left, right, clicks, ticks], rate, JSON.stringify(info)), `terror-precisao-caixa-preta-${stamp}.wav`);
    this.hooks.toast?.('Black box saved in Downloads.', 'ok');
  }
  /** The tab is shown or hidden: the kit is listened to only while it is shown; a run stops when it is hidden. */
  setShown(on) {
    this.shown = on;
    if (on) { if (!this.access) this.connect(false); else this.attach(); }
    else { if (this.run) this.finish(true); this.attach(); }
  }

  render() {
    const o = this.o, running = !!this.run, drums = o.source === 'drums';
    const press = (role, v) => this.q(role).querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.v === v)); b.disabled = running; });
    press('source', o.source); press('click', o.click);
    this.q('inwrap').hidden = !drums || !this.access; this.q('connect').hidden = !drums || !!this.access; this.q('senswrap').hidden = drums;
    this.q('bpm').value = o.bpm; this.q('sub').value = o.sub; this.q('bars').value = String(o.bars); this.q('sens').value = String(o.sens);
    for (const r of ['bpm', 'sub', 'bars', 'input', 'sens']) this.q(r).disabled = running;
    this.q('go').textContent = running ? 'Stop' : 'Start'; this.q('calib').disabled = running;
    this.q('diag').hidden = !DIAG; this.q('diag').disabled = running || !this.lastDiag;
    const off = o.offset[o.source] || 0;
    this.q('calib').textContent = off ? `Calibrated ${fmt(off)}` : 'Calibrate';
    const hint = running && this.run.calib ? 'Calibrating: play every beat, exactly with the click.'
      : drums ? (this.access ? (this.lastPad ? '' : 'Hit a pad: its name shows here, so you know the kit is heard.') : 'Plug the kit in by USB and choose Connect the drums.')
      : this.recal && !off ? 'The guitar note finder is new: calibrate once more before measuring.'
      : 'Use a clean or palm-muted sound: distortion hides the attack. Raise the sensitivity if notes are missed.';
    if (hint) this.q('hint').textContent = hint; else this.renderIdle();
    this.renderTrack(); this.renderWhere(); this.renderLive(); this.renderStats(); this.renderHist();
  }
  /** The line beside the beat lights: before a run how many notes it has, during it where you are, after it how many you played. */
  renderWhere() {
    const run = this.run, r = this.review ? this.result : null, where = this.q('where');
    let parts;
    if (run) {
      const t = run.ctx.currentTime - run.t0, beat = Math.floor(t / run.beatS), bar = Math.floor(beat / run.beats);
      const note = Math.max(1, Math.min(run.n, Math.round(t / run.period) + 1)), silent = bar >= 0 && bar < run.bars && !clickOn(bar, run.click);
      parts = bar < 0 ? ['Count-in'] : bar >= run.bars ? [] : [`Bar ${bar + 1} of ${run.bars}`, `Note ${note} of ${run.n}`, ...(silent ? ['no click'] : [])];
    } else if (r) parts = [`Played ${r.played} of ${r.n} notes`];
    else { const per = 4 * SUBDIVS[this.o.sub]; parts = [`${this.o.bars * per} notes to play`, `${per} per bar`]; }
    const full = parts.join(' · ');
    if (where.dataset.en !== full) { where.dataset.en = full; where.innerHTML = parts.map(p => `<span>${esc(p)}</span>`).join(' · '); }
  }
  // ---- the track: the notes of the run on a tape that moves under the "now" line
  renderTrack() {
    const box = this.q('track'), run = this.run, W = Math.max(320, Math.round(box.clientWidth || 0) || 800), H = 104, cy = 46;
    this.trackW = Math.round(box.clientWidth || 0);
    if (!run && this.review && this.result) { this.track = null; box.innerHTML = this.overviewSvg(W, H, cy); return; }
    const m = run || { bars: this.o.bars, beats: 4, sub: SUBDIVS[this.o.sub], click: this.o.click };
    const NOW = Math.round(Math.min(120, W * 0.14)), px = (W - NOW) / (m.beats * 2 + 0.6), parts = [];
    parts.push(`<rect class="tmcountin" x="${(-m.beats * px).toFixed(1)}" y="20" width="${(m.beats * px - 4).toFixed(1)}" height="56" rx="6"/><text class="tmbarnum" x="${(-m.beats * px + 6).toFixed(1)}" y="12">Count-in</text>`);
    for (let b = -m.beats; b < 0; b++) parts.push(`<circle class="tmci" cx="${(b * px).toFixed(1)}" cy="${cy}" r="5"/>`);
    for (let bar = 0; bar < m.bars; bar++) {
      const x0 = bar * m.beats * px, w = m.beats * px;
      if (!clickOn(bar, m.click)) parts.push(`<rect class="tmsilent" x="${(x0 + 3).toFixed(1)}" y="20" width="${(w - 6).toFixed(1)}" height="56" rx="6"/><text class="tmbarnum tmsil" x="${(x0 + w - 6).toFixed(1)}" y="12" text-anchor="end">no click</text>`);
      parts.push(`<line class="tmbarline" x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="2" y2="80"/><text class="tmbarnum" x="${(x0 + 6).toFixed(1)}" y="12">Bar ${bar + 1}</text>`);
    }
    const end = m.bars * m.beats * px;
    parts.push(`<line class="tmbarline end" x1="${end.toFixed(1)}" x2="${end.toFixed(1)}" y1="2" y2="80"/>`);
    for (const n of runNotes(m.bars, m.sub, m.beats)) parts.push(this.noteMark(n, n.at * px, cy, n.k === 0 ? 6 : 4));
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><g data-role="tape">${parts.join('')}</g>`
      + `<g class="tmnow"><line x1="${NOW}" x2="${NOW}" y1="16" y2="84"/><path d="M${NOW - 6} 14h12l-6 8z"/></g></svg>`;
    const tape = box.querySelector('[data-role="tape"]'), marks = [];
    box.querySelectorAll('[data-n]').forEach(e => { marks[Number(e.dataset.n)] = e; });
    this.track = { tape, marks, NOW, px, cy };
    if (run) {   // drawn again during a run (the window was resized): the notes keep what happened to them
      for (const [i, err] of run.best) this.markNote(i, verdict(err));
      for (let i = 0; i < run.missUpTo; i++) if (!run.best.has(i)) this.markNote(i, 'miss');
      for (const h of run.hits) this.dot(h);
    }
    this.placeTape();
  }
  /** One note: a bar mark, taller on the beat and tallest on beat 1, with the beat's number under it. */
  noteMark(n, x, cy, w, cls = '') {
    const one = n.k === 0 && n.beat === 0, h = one ? 44 : n.k === 0 ? 34 : 20;
    return `<rect class="tmn${n.k === 0 ? ' b' : ''}${one ? ' one' : ''}${cls}" data-n="${n.i}" x="${(x - w / 2).toFixed(1)}" y="${cy - h / 2}" width="${w.toFixed(1)}" height="${h}" rx="${Math.min(2, w / 2).toFixed(1)}"/>`
      + (n.k === 0 && w >= 3 ? `<text class="tmcnt" x="${x.toFixed(1)}" y="${cy + 46}">${n.beat + 1}</text>` : '');
  }
  placeTape() {
    const tr = this.track, run = this.run; if (!tr?.tape) return;
    const t = run ? (run.ctx.currentTime - run.t0) / run.beatS : -0.6;   // in beats; before a run, just before bar 1
    tr.tape.setAttribute('transform', `translate(${(tr.NOW - t * tr.px).toFixed(1)} 0)`);
  }
  markNote(i, state) {
    const e = this.track?.marks[i]; if (!e) return;
    e.classList.remove('hit', 'on', 'early', 'late', 'miss');
    if (state === 'miss') e.classList.add('miss'); else e.classList.add('hit', state);
  }
  /** A hit as a dot on the tape, where it fell (after the calibration), coloured by its verdict. */
  dot(h) {
    const tr = this.track, run = this.run; if (!tr?.tape || !run || typeof document.createElementNS !== 'function') return;
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'), x = (h.idx * run.period + h.err / 1000) / run.beatS * tr.px;
    c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', String(tr.cy)); c.setAttribute('r', '4.5'); c.setAttribute('class', `tmdot ${verdict(h.err)}`);
    tr.tape.appendChild(c);
  }
  /** After a run: all of it at once, each note coloured by what happened to it. */
  overviewSvg(W, H, cy) {
    const r = this.result, M = 14, span = W - 2 * M, step = span / r.n, barW = span / r.bars, parts = [];
    const every = [1, 2, 4, 8, 16].find(k => barW * k >= 70) || 32, w = Math.max(1.5, Math.min(8, step * 0.55));
    for (let bar = 0; bar < r.bars; bar++) {
      const x0 = M + bar * barW;
      if (!clickOn(bar, r.click)) parts.push(`<rect class="tmsilent" x="${(x0 + 1).toFixed(1)}" y="20" width="${(barW - 2).toFixed(1)}" height="56" rx="4"/>`);
      parts.push(`<line class="tmbarline" x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="${bar % every ? 18 : 2}" y2="80"/>`);
      if (bar % every === 0) parts.push(`<text class="tmbarnum" x="${(x0 + 5).toFixed(1)}" y="12">Bar ${bar + 1}</text>`);
    }
    parts.push(`<line class="tmbarline end" x1="${(M + span).toFixed(1)}" x2="${(M + span).toFixed(1)}" y1="2" y2="80"/>`);
    for (const n of runNotes(r.bars, r.perBeat, r.beats)) { const s = r.states[n.i]; parts.push(this.noteMark(n, M + (n.i + 0.5) * step, cy, w, s === 'miss' ? ' miss' : ` hit ${s}`)); }
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${parts.join('')}</svg>`;
  }
  renderIdle() {
    const h = this.q('hint'), p = this.lastPad; if (!h || !p || this.o.source !== 'drums' || !this.access || this.run?.calib) return;
    h.innerHTML = `<span>Last pad:</span> <b>${esc(PIECE_NAMES[p.piece])}</b> <span data-i18n-skip>(${p.note})</span>`;
  }
  renderBeat() {
    const run = this.run; if (!run) return;
    const t = run.ctx.currentTime - run.t0, beat = Math.floor(t / run.beatS), lights = this.q('lights').children;
    for (let i = 0; i < lights.length; i++) lights[i].className = beat >= -run.beats && ((beat % run.beats) + run.beats) % run.beats === i && t - beat * run.beatS < 0.12 ? (i === 0 ? 'on one' : 'on') : '';
    // a note whose window has passed without a hit is missed
    const passed = Math.min(run.n, Math.floor((t - run.period / 2) / run.period) + 1);
    for (; run.missUpTo < passed; run.missUpTo++) if (!run.best.has(run.missUpTo)) this.markNote(run.missUpTo, 'miss');
    this.placeTape(); this.renderWhere();
  }
  renderLive() {
    const h = this.last, big = this.q('big');
    const v = h ? verdict(h.err) : '';
    big.className = `tmbig ${v}`;
    big.innerHTML = h ? `<b data-i18n-skip>${fmt(h.err)}</b><span>${VERDICT[v]}</span><small>${esc(PIECE_NAMES[h.piece])}</small>` : `<b data-i18n-skip>—</b><span>${this.run ? 'Play with the click' : 'Press Start and play with the click'}</span>`;
    this.renderLanes();
  }
  /** One row per piece played: every hit of the run as a dot, from 60 ms early to 60 ms late, the mean as a bar. */
  renderLanes() {
    const hits = this.run ? this.run.hits : this.result?.hits || [], rows = PIECES.filter(p => hits.some(h => h.piece === p));
    if (!rows.length) rows.push(this.o.source === 'guitar' ? 'guitar' : 'snare');
    const box = this.q('lanes'); this.lanesW = Math.min(760, Math.round(box.clientWidth || 0));
    const W = Math.max(420, this.lanesW || 640), L = 96, RW = W - L - 24, RH = 30, H = rows.length * RH + 44, x = e => L + RW / 2 + Math.max(-60, Math.min(60, e)) / 60 * (RW / 2);
    const parts = [`<rect class="tmband" x="${x(-10)}" y="4" width="${x(10) - x(-10)}" height="${rows.length * RH}"/>`, `<line class="tmzero" x1="${x(0)}" x2="${x(0)}" y1="2" y2="${rows.length * RH + 6}"/>`];
    for (const ms of [-60, -40, -20, 0, 20, 40, 60]) parts.push(`<text class="tmtick" x="${x(ms)}" y="${rows.length * RH + 20}">${ms > 0 ? '+' : ''}${ms}</text>`);
    rows.forEach((p, r) => {
      const y = 4 + r * RH + RH / 2, mine = hits.filter(h => h.piece === p);
      parts.push(`<text class="tmrow" x="${L - 10}" y="${y}">${esc(PIECE_NAMES[p])}</text>`);
      mine.slice(-64).forEach((h, i, a) => parts.push(`<circle cx="${x(h.err).toFixed(1)}" cy="${y}" r="${h === this.last ? 7 : 4.5}" fill="${PIECE_COLORS[p]}" opacity="${(0.35 + 0.65 * (i + 1) / a.length).toFixed(2)}"${h === this.last ? ' class="tmlast"' : ''}/>`));
      if (mine.length > 1) { const m = stats(mine.map(h => h.err)).mean; parts.push(`<rect class="tmmean" x="${(x(m) - 1.5).toFixed(1)}" y="${y - 12}" width="3" height="24" fill="${PIECE_COLORS[p]}"/>`); }
    });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><text class="tmside" x="${x(-60)}" y="${H - 4}" text-anchor="start">← <tspan>early</tspan> <tspan data-i18n-skip>(ms)</tspan></text><text class="tmside" x="${x(60)}" y="${H - 4}" text-anchor="end"><tspan>late</tspan> →</text>${parts.join('')}</svg>`;
  }
  renderStats() {
    const r = this.result, by = r?.by;
    const row = (name, s, strong) => `<tr${strong ? ' class="all"' : ''}><th>${esc(name)}</th><td data-i18n-skip>${s.n}</td><td data-i18n-skip>${fmt(s.mean)}</td><td data-i18n-skip>${s.sd.toFixed(0)} ms</td><td data-i18n-skip>${Math.round(s.in10 * 100)}%</td><td data-i18n-skip><b>${s.score}</b></td></tr>`;
    this.q('stats').innerHTML = `<thead><tr><th>${r ? 'Last run' : 'Results'}</th><th>Hits</th><th>Tendency</th><th>Spread</th><th>±10 ms</th><th>Score</th></tr></thead><tbody>`
      + (by ? PIECES.filter(p => by[p]).map(p => row(PIECE_NAMES[p], by[p])).join('') + row('Total', by.all, true) : '<tr><td colspan="6" class="tmnone">Play a run to see your numbers here.</td></tr>') + '</tbody>';
  }
  renderHist() {
    const list = readHist().filter(x => (x.source || 'drums') === this.o.source).slice(0, 14).reverse();
    const best = list.reduce((a, x) => Math.max(a, x.score), 0);
    this.q('hist').innerHTML = `<div class="tmhisthead"><span>History</span>${list.length ? ` <small><span>best</span> <b data-i18n-skip>${best}</b></small>` : ''}</div>`
      + (list.length ? `<div class="tmhistbars">${list.map(x => `<i style="--h:${Math.max(4, x.score)}%" title="${esc(`${new Date(x.at).toLocaleDateString()} · ${x.bpm} bpm · ${x.sub} · ${x.score}`)}"><b data-i18n-skip>${x.score}</b><small data-i18n-skip>${x.bpm}</small></i>`).join('')}</div>`
        : '<p class="tmnone">Each run you finish is kept here.</p>');
  }
}
