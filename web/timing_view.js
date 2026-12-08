// Study page, "Timing": play with a click and see, hit by hit, how early or late you are. The drums come in over MIDI
// (an electronic kit on USB, such as the TDX-18: each pad by its General MIDI note) and the guitar over the GP-5's USB
// audio (each note attack, found by web/onset_worklet.js). The click plays on the beat, on the Looper's audio when it
// is on; "2 on, 2 off" leaves every other pair of bars silent, to train the clock inside you. Each run ends with the
// tendency (rushing or dragging), the spread and a score per drum, kept in this browser as a history. Calibrate once
// per setup: the delay of the computer's sound and of the kit is measured and taken off every hit.
import { SUBDIVS, PIECES, pieceOf, nearestGrid, verdict, byPiece, stats, median, clickOn } from './timing.js?v=1.14.0';

const KEY = 'frost.study.timing', HIST = 'frost.study.timing.history', MAX_HIST = 100;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NOT_DRUMS = /GP-5|Open FW|OpenGP5|Chocolate|M-VAVE|FootCtrl/i, DRUMS = /DDRUM|TDX|drum|Tama|Mapex|Alesis|Roland|Yamaha|EFNOTE/i;
export const PIECE_NAMES = { kick: 'Kick', snare: 'Snare', hihat: 'Hi-hat', tom: 'Toms', cymbal: 'Cymbals', other: 'Other pads', guitar: 'Guitar' };
const PIECE_COLORS = { kick: '#ff5a5f', snare: '#3fc7ff', hihat: '#ffcf3f', tom: '#b18cff', cymbal: '#3fe08a', other: '#8fa5c0', guitar: '#ff9a3c' };
const SENS = [0.02, 0.01, 0.005, 0.0025, 0.0012];
const VERDICT = { on: 'On time', early: 'Early', late: 'Late' };
const fmt = ms => `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(ms).toFixed(0)} ms`;
const readHist = () => { try { const h = JSON.parse(localStorage.getItem(HIST) || '[]'); return Array.isArray(h) ? h.filter(x => x && Number.isFinite(x.score)) : []; } catch { return []; } };
const loaded = new WeakSet();   // audio contexts that already have the onset worklet

export class TimingView {
  /** hooks: sound (web/sound.js), toast(text, kind). */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.run = null; this.access = null; this.port = null; this.last = null; this.result = null; this.lastPad = '';
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* private mode */ }
    this.o = { source: 'drums', input: '', bpm: 80, sub: '1/8', bars: 8, click: 'all', sens: 2, offset: { drums: 0, guitar: 0 }, ...saved };
    this.o.offset = { drums: 0, guitar: 0, ...(this.o.offset || {}) };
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
        <button type="button" class="btn ghost small" data-role="calib" title="8 bars of quarters at 90 bpm: play exactly with the click and the page measures the delay of the computer and of the kit">Calibrate</button>
        <button type="button" class="btn primary small tmgo" data-role="go">Start</button>
      </div>
      <div class="tmmain">
        <div class="tmleft">
          <div class="tmread">
            <div class="tmbig" data-role="big"><b data-i18n-skip>—</b><span>Play with the click</span></div>
            <div class="tmbeat"><div class="tmlights" data-role="lights">${'<i></i>'.repeat(4)}</div><span data-role="where"></span></div>
          </div>
          <div class="tmlanes" data-role="lanes"></div>
          <p class="tmhint" data-role="hint"></p>
        </div>
        <div class="tmright">
          <table class="tmstats" data-role="stats"></table>
          <div class="tmhist" data-role="hist"></div>
          <p class="tmtips"><span>Tendency: minus is early (rushing), plus is late (dragging). Spread: how steady you are; under 10 ms is very good. Practise slow and clean first, then go up 5 bpm.</span></p>
        </div>
      </div>`;
    const seg = (role, key) => this.q(role).querySelectorAll('button').forEach(b => { b.onclick = () => { if (this.run) return; this.o[key] = b.dataset.v; this.save(); this.render(); if (key === 'source') this.attach(); }; });
    seg('source', 'source'); seg('click', 'click');
    const field = (role, read) => { const f = this.q(role); f.onchange = () => { this.o[role] = read(f.value); this.save(); this.render(); }; };
    field('bpm', v => Math.max(40, Math.min(220, Math.round(Number(v) || 80)))); field('sub', v => (SUBDIVS[v] ? v : '1/8')); field('bars', v => Number(v) || 8);
    field('sens', v => Math.max(0, Math.min(4, Number(v) | 0)));
    this.q('input').onchange = () => { this.o.input = this.q('input').value; this.save(); this.attach(); };
    this.q('connect').onclick = () => this.connect();
    this.q('go').onclick = () => (this.run ? this.finish(true) : this.start(false));
    this.q('calib').onclick = () => (this.run ? null : this.start(true));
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
      this.hit(at, piece);
    } else this.renderIdle();
  }
  // ---- a run: count-in bar, then the bars chosen; the clicks are scheduled ahead on the audio clock
  async start(calib) {
    const sound = this.hooks.sound; if (!sound || this.run) return;
    const source = this.o.source;
    if (source === 'drums' && !(await this.connect(true))) return;
    let ctx, input = null, node = null;
    try {
      ctx = await sound.ctx();
      if (source === 'guitar') {
        input = await sound.input(); ctx = input.ctx;
        if (!loaded.has(ctx)) { await ctx.audioWorklet.addModule(new URL('./onset_worklet.js?v=1.14.0', import.meta.url)); loaded.add(ctx); }
        node = new AudioWorkletNode(ctx, 'terror-onset', { numberOfInputs: 1, numberOfOutputs: 1 });
        const sink = ctx.createGain(); sink.gain.value = 0; input.source.connect(node); node.connect(sink); sink.connect(ctx.destination);
        node.port.postMessage({ floor: SENS[this.o.sens] ?? SENS[2] });
        const lag = input.inLatency + (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
        node.port.onmessage = ({ data }) => { if (this.run?.node === node) this.hit(data.onset - lag, 'guitar'); };
        node.sink = sink;
      }
    } catch (e) { input?.close(); this.hooks.toast?.(e.message || String(e), 'bad'); return; }
    const bpm = calib ? 90 : this.o.bpm, sub = calib ? 1 : SUBDIVS[this.o.sub], beats = 4, beatS = 60 / bpm, bars = calib ? 8 : this.o.bars;
    const t0 = ctx.currentTime + 0.3 + beats * beatS;   // after a bar of count-in
    const run = this.run = { ctx, t0, beatS, period: beatS / sub, sub, beats, bars, bpm, calib, source, click: calib ? 'all' : this.o.click, hits: [], next: -beats, input, node, release: sound.hold(), end: t0 + bars * beats * beatS };
    this.result = null; this.last = null;
    const tick = () => {
      if (this.run !== run) return;
      while (run.t0 + run.next * beatS < ctx.currentTime + 0.15 && run.next < bars * beats) {
        const at = run.t0 + run.next * beatS, bar = Math.floor(run.next / beats);
        if (at > ctx.currentTime && clickOn(bar, run.click)) sound.click(ctx, at, run.next % beats === 0, 0.55);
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
    const h = { piece, raw, err, bar: Math.floor(g.idx / (run.sub * run.beats)) };
    run.hits.push(h); this.last = h;
    this.renderLive();
  }
  finish(stopped = false) {
    const run = this.run; if (!run) return;
    this.run = null; clearTimeout(run.timer); cancelAnimationFrame(run.raf);
    if (run.node) { try { run.input.source.disconnect(); run.node.disconnect(); run.node.sink.disconnect(); } catch { /* gone */ } }
    run.input?.close(); run.release();
    if (run.calib) {
      if (run.hits.length >= 8 && !stopped) {
        this.o.offset = { ...this.o.offset, [run.source]: Math.round(median(run.hits.map(h => h.raw))) }; this.save();
        this.hooks.toast?.(`Calibrated: ${fmt(this.o.offset[run.source])} taken off every hit.`, 'ok');
      } else this.hooks.toast?.('Not enough hits to calibrate: play every beat of the 8 bars.', 'bad');
      this.render(); return;
    }
    this.result = { hits: run.hits, by: byPiece(run.hits), bpm: run.bpm, sub: this.o.sub, bars: run.bars, source: run.source, click: run.click };
    if (run.hits.length >= 4 && !stopped) {
      const all = this.result.by.all, list = readHist();
      list.unshift({ at: Date.now(), source: run.source, bpm: run.bpm, sub: this.o.sub, bars: run.bars, click: run.click, n: all.n, mean: Math.round(all.mean * 10) / 10, sd: Math.round(all.sd * 10) / 10, score: all.score });
      try { localStorage.setItem(HIST, JSON.stringify(list.slice(0, MAX_HIST))); } catch { /* private mode */ }
    }
    this.render();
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
    const off = o.offset[o.source] || 0;
    this.q('calib').textContent = off ? `Calibrated ${fmt(off)}` : 'Calibrate';
    const hint = running && this.run.calib ? 'Calibrating: play every beat, exactly with the click.'
      : drums ? (this.access ? (this.lastPad ? '' : 'Hit a pad: its name shows here, so you know the kit is heard.') : 'Plug the kit in by USB and choose Connect the drums.')
      : 'Use a clean or palm-muted sound: distortion hides the attack. Raise the sensitivity if notes are missed.';
    if (hint) this.q('hint').textContent = hint; else this.renderIdle();
    this.renderLive(); this.renderStats(); this.renderHist();
  }
  renderIdle() {
    const h = this.q('hint'), p = this.lastPad; if (!h || !p || this.o.source !== 'drums' || !this.access || this.run?.calib) return;
    h.innerHTML = `<span>Last pad:</span> <b>${esc(PIECE_NAMES[p.piece])}</b> <span data-i18n-skip>(${p.note})</span>`;
  }
  renderBeat() {
    const run = this.run; if (!run) return;
    const t = run.ctx.currentTime - run.t0, beat = Math.floor(t / run.beatS), lights = this.q('lights').children;
    for (let i = 0; i < lights.length; i++) lights[i].className = beat >= -run.beats && ((beat % run.beats) + run.beats) % run.beats === i && t - beat * run.beatS < 0.12 ? (i === 0 ? 'on one' : 'on') : '';
    const bar = Math.floor(beat / run.beats), text = bar < 0 ? 'Count-in' : bar >= run.bars ? '' : `Bar ${bar + 1} of ${run.bars}`;
    const where = this.q('where'), silent = bar >= 0 && !clickOn(bar, run.click), full = text + (silent ? ' · no click' : '');
    if (where.dataset.en !== full) { where.dataset.en = full; where.innerHTML = text ? `<span>${esc(text)}</span>${silent ? ' · <span>no click</span>' : ''}` : ''; }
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
    const W = 640, L = 96, RW = W - L - 16, RH = 30, H = rows.length * RH + 26, x = e => L + RW / 2 + Math.max(-60, Math.min(60, e)) / 60 * (RW / 2);
    const parts = [`<rect class="tmband" x="${x(-10)}" y="4" width="${x(10) - x(-10)}" height="${rows.length * RH}"/>`, `<line class="tmzero" x1="${x(0)}" x2="${x(0)}" y1="2" y2="${rows.length * RH + 6}"/>`];
    for (const ms of [-60, -40, -20, 0, 20, 40, 60]) parts.push(`<text class="tmtick" x="${x(ms)}" y="${H - 6}">${ms > 0 ? '+' : ''}${ms}</text>`);
    rows.forEach((p, r) => {
      const y = 4 + r * RH + RH / 2, mine = hits.filter(h => h.piece === p);
      parts.push(`<text class="tmrow" x="${L - 10}" y="${y}">${esc(PIECE_NAMES[p])}</text>`);
      mine.slice(-64).forEach((h, i, a) => parts.push(`<circle cx="${x(h.err).toFixed(1)}" cy="${y}" r="${h === this.last ? 7 : 4.5}" fill="${PIECE_COLORS[p]}" opacity="${(0.35 + 0.65 * (i + 1) / a.length).toFixed(2)}"${h === this.last ? ' class="tmlast"' : ''}/>`));
      if (mine.length > 1) { const m = stats(mine.map(h => h.err)).mean; parts.push(`<rect class="tmmean" x="${(x(m) - 1.5).toFixed(1)}" y="${y - 12}" width="3" height="24" fill="${PIECE_COLORS[p]}"/>`); }
    });
    this.q('lanes').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet"><text class="tmside" x="${L}" y="${H - 6}" text-anchor="start">early</text><text class="tmside" x="${W - 16}" y="${H - 6}" text-anchor="end">late</text>${parts.join('')}</svg>`;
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
