// Study page, "Drums": learning to play, one beat after another (web/groove.js has the lessons, the grading and what comes
// next). The strokes come along a tape to a line, one lane a piece, and each one is answered as it is played: right, out
// of time, on another pad or missed. Made to be used with the sticks in the hands: the rounds follow one another by
// themselves, four strokes on the snare start one, and the screen stays on. Without a kit, the lanes' names are pads to
// tap (or keys: F, J, space, K, D).
import { LESSONS, LANES, SOUND, TPB, PASS, SLOWEST, FASTEST, UP, lessonOf, stepsOf, stepOf, piecesIn, roundOf, padOf, findLag, grade, advice, placeOf, fresh, advance, nextLesson, cleanSaved, streak } from './groove.js?v=1.14.0';
import { KitInput, NOT_DRUMS } from './kit_input.js?v=1.14.0';
import { PROGRESSIONS, progressionChords } from './harmony.js?v=1.14.0';
import { voicings } from './keys.js?v=1.14.0';
import { arrange, slotsOf, compOf } from './rhythm.js?v=1.14.0';
import { record, stateOf, dayOf } from './train.js?v=1.14.0';

const KEY = 'frost.study.drums', PAUSE_MS = 5000, HEAD = 26, DEMO_BARS = 4;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NAME = { kick: 'Kick', snare: 'Snare', hihat: 'Hi-hat', tom: 'Toms', cymbal: 'Cymbals' };
const THE = { kick: 'the kick', snare: 'the snare', hihat: 'the hi-hat', tom: 'the tom', cymbal: 'the cymbal' };
const LIMB = { kick: 'right foot', snare: 'left hand', hihat: 'right hand', tom: 'both hands', cymbal: 'right hand' };
const COLOR = { kick: '#ff5a5f', snare: '#3fc7ff', hihat: '#ffcf3f', tom: '#b18cff', cymbal: '#ff9ad5' };
const KEYS = { f: 'hihat', j: 'snare', ' ': 'kick', k: 'tom', d: 'cymbal' }, KEYNAME = { hihat: 'F', snare: 'J', kick: 'Space', tom: 'K', cymbal: 'D' };
const TEACH = [['kick', 'the kick'], ['snare', 'the snare'], ['hihat', 'the closed hi-hat'], ['hihat', 'the open hi-hat'], ['tom', 'the first tom'], ['tom', 'the second tom'], ['tom', 'the floor tom'], ['cymbal', 'the crash'], ['cymbal', 'the ride']];
const place = t => { const w = placeOf(t); return w.on ? `on beat ${w.on}` : w.between ? `between ${w.between[0]} and ${w.between[1]}` : w.after ? `just after beat ${w.after}` : `just before beat ${w.before}`; };
const read = key => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; } };

export class DrumsView {
  /** hooks: sound (web/sound.js), toast(text, kind). */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.run = null; this.wait = null; this.teach = null; this.flash = {}; this.result = null; this.taps = []; this.shown = false;
    const raw = read(KEY); this.s = cleanSaved(raw);
    this.o = { view: 'tape', click: true, rest: true, auto: true, input: '', ...(raw.opts && typeof raw.opts === 'object' ? raw.opts : {}) };
    if (this.s.lag === null) { const ms = read('frost.study.timing').offset?.drums; if (Number.isFinite(ms) && ms) this.s.lag = ms / 1000; }   // measured on the Timing tab
    this.kit = new KitInput({ onHit: (note, vel, stamp) => this.pad(note, stamp), onChange: () => this.renderKit() }); this.kit.chosen = this.o.input;
    this.onKey = e => this.key(e);
    this.build(); this.render();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ ...this.s, opts: this.o })); } catch { /* private mode */ } }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  get lesson() { return lessonOf(this.s.lesson); }
  get st() { return (this.s.lessons[this.s.lesson] ||= fresh(this.lesson)); }
  get step() { return stepOf(this.lesson, this.st.step, this.st.spot); }

  build() {
    const check = (role, text, title) => `<label class="lpcheck" title="${title}"><input type="checkbox" data-role="${role}"> ${text}</label>`;
    this.root.innerHTML = `
      <div class="tmbar drbar">
        <label class="hmkey tmin" data-role="inwrap"><select data-role="input" aria-label="Drum kit"></select></label>
        <button type="button" class="btn ghost small" data-role="connect">Connect the drums</button>
        <button type="button" class="btn ghost small" data-role="teachgo" title="Hit each pad when asked, and the page learns which is which">My pads</button>
        <span class="drheard" data-role="heard"></span>
        <span class="ctlgap"></span>
        ${check('click', 'Click', 'The metronome during the round; the count before it always plays')}
        ${check('rest', 'Play the rest for me', 'The page plays the pieces that are not asked of you, so you hear the whole beat')}
        ${check('auto', 'Rounds in a row', 'The next round starts by itself, so you never put the sticks down')}
      </div>
      <div class="drmain">
        <div class="drleft">
          <div class="drhead"><div><h3 data-role="name"></h3><p data-role="tip"></p></div><div class="hmseg" role="group" aria-label="How the beat is shown" data-role="view"><button type="button" data-v="tape" title="The strokes come to the line">Tape</button><button type="button" data-v="bar" title="The bar stands still and the line goes through it">Bar</button></div></div>
          <div class="drsteps" data-role="steps"></div>
          <div class="drstage" data-role="stage"><div class="drpads" data-role="pads"></div><canvas data-role="tape"></canvas></div>
          <div class="drfoot">
            <div class="drsay" data-role="say" aria-live="polite"></div>
            <div class="drgo">
              <div class="drbpm"><button type="button" class="btn ghost" data-role="slower" aria-label="Slower">−</button><span><b data-role="bpm"></b><small>BPM</small></span><button type="button" class="btn ghost" data-role="faster" aria-label="Faster">+</button></div>
              <button type="button" class="btn ghost" data-role="hear" title="The page plays the beat for you to listen">Listen</button>
              <button type="button" class="btn primary" data-role="go">Start</button>
            </div>
          </div>
        </div>
        <aside class="drright"><div class="drtoday" data-role="today"></div><div class="drlist" data-role="list"></div></aside>
      </div>`;
    this.q('input').onchange = () => { this.o.input = this.q('input').value; this.kit.use(this.o.input); this.save(); };
    this.q('connect').onclick = () => this.connect(true);
    this.q('teachgo').onclick = () => (this.teach ? this.endTeach() : this.startTeach());
    for (const role of ['click', 'rest', 'auto']) this.q(role).onchange = e => { this.o[role] = e.target.checked; this.save(); if (role === 'auto' && !e.target.checked) this.dropWait(); };
    this.q('view').querySelectorAll('button').forEach(b => { b.onclick = () => { this.o.view = b.dataset.v; this.save(); this.render(); }; });
    const tempo = d => { const s = this.st, again = this.run?.kind === 'round'; s.bpm = Math.max(SLOWEST, Math.min(FASTEST, s.bpm + d)); s.fails = 0; this.save(); this.result = null; if (again) this.play(); else { this.stop(); this.render(); } };
    this.q('slower').onclick = () => tempo(-UP); this.q('faster').onclick = () => tempo(UP);
    this.q('hear').onclick = () => (this.run?.kind === 'demo' ? this.stop() : this.play(true));
    this.q('go').onclick = () => (this.run?.kind === 'round' || this.wait ? this.stop() : this.play());
    this.q('steps').onclick = e => { const b = e.target.closest('[data-step]'); if (b) this.choose(() => { Object.assign(this.st, { step: b.dataset.step, fails: 0, ...(b.dataset.step === 'spot' ? {} : { spot: null }) }); }); };
    this.q('list').onclick = e => { const b = e.target.closest('[data-lesson]'); if (b) this.choose(() => { this.s.lesson = b.dataset.lesson; }); };
    this.q('say').onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; ({ skip: () => this.teachNext(), end: () => this.endTeach(), forget: () => { this.s.map = {}; this.save(); this.endTeach(); }, next: () => this.choose(() => { this.s.lesson = b.dataset.lesson; }) })[b.dataset.act]?.(); };
    this.q('pads').addEventListener('pointerdown', e => { const b = e.target.closest('[data-piece]'); if (!b) return; e.preventDefault(); this.touch(b.dataset.piece, e.timeStamp); });
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.draw()).observe(this.q('stage'));
  }
  choose(fn) { this.stop(); fn(); this.result = null; this.save(); this.render(); }
  /** The tab is shown or left. */
  setShown(on) {
    this.shown = on; this.kit.listen(on);
    if (on) { document.addEventListener('keydown', this.onKey); this.connect(false); this.render(); } else { document.removeEventListener('keydown', this.onKey); this.stop(); this.teach = null; }
  }

  // ---- what is played: the kit over MIDI, the pads on the screen or the keys
  async connect(ask) {
    const got = await this.kit.connect(ask);
    if (ask && got === 'none') this.hooks.toast?.('This browser has no MIDI. Use Chrome or Edge.', 'bad');
    if (ask && got === 'denied') this.hooks.toast?.('The browser did not allow MIDI. Allow it in the address bar and try again.', 'bad');
    if (ask && got === 'ok' && !this.kit.port) this.hooks.toast?.('No drum kit found. Plug its USB cable in and turn it on.', 'bad');
    this.renderKit();
  }
  pad(note, stamp) {
    if (this.teach) { this.teachPad(note, stamp); return; }
    const p = padOf(note, this.s.map); if (p === 'pedal') return;
    this.last = { p, note }; this.renderHeard();
    if (LANES.includes(p)) this.hit(p, stamp, 'kit');
  }
  touch(p, stamp) { this.hooks.sound?.strike?.(SOUND[p]).catch(() => {}); this.last = { p }; this.renderHeard(); this.hit(p, stamp, 'touch'); }
  key(e) {
    if (!this.shown || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, select, textarea, dialog')) return;
    const p = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!p) return;
    e.preventDefault(); document.activeElement?.blur?.(); this.touch(p, e.timeStamp);   // the space bar is the kick, not the button last pressed
  }
  hit(p, stamp, src) {
    this.light(p); const run = this.run;
    if (run?.kind === 'round') {
      const at = this.clock(stamp); if (at === null || at < -0.3) return;
      run.hits.push({ at, p }); run.src = src;
      // on a device not measured yet the delay is looked for while playing, so the answers on the tape are right early
      if (run.wide && [4, 8, 12, 16, 24, 32, 48].includes(run.hits.length)) run.lag = findLag(run.R.mine.filter(n => n.at < at + 0.3), run.hits, 0, true);
      run.live = null; return;
    }
    if (run || !this.shown) return;
    // four strokes on the snare, as a drummer counts in: start
    this.taps = p === 'snare' ? [...this.taps.filter(t => stamp - t < 6000), stamp].slice(-4) : [];
    if (this.taps.length === 4 && this.taps.every((t, i) => !i || (t - this.taps[i - 1] > 180 && t - this.taps[i - 1] < 1600))) { this.taps = []; this.play(); }
  }
  light(p) {
    this.flash[p] = performance.now(); const b = this.q('pads').querySelector(`[data-piece="${p}"]`); if (!b) return;
    b.classList.add('hit'); clearTimeout(b.t); b.t = setTimeout(() => b.classList.remove('hit'), 110);
  }
  /** The round's time (s) being heard at a moment of the page's clock; null before the sound starts. */
  clock(stamp = performance.now()) {
    const run = this.run, ctx = run?.seq?.ctx; if (!ctx) return null;
    const ts = ctx.getOutputTimestamp?.(), at = ts?.performanceTime ? ts.contextTime + (stamp - ts.performanceTime) / 1000 : ctx.currentTime + (stamp - performance.now()) / 1000 - (ctx.outputLatency || 0);
    return at - run.seq.t0 - run.lead;
  }

  // ---- teaching the page which pad is which
  startTeach() { this.stop(); if (!this.kit.port) { this.connect(true); if (!this.kit.access) return; } this.teach = { i: 0, seen: new Set(), at: 0 }; this.render(); }
  teachPad(note, stamp) {
    const t = this.teach; if (note === 44 || t.seen.has(note) || stamp - t.at < 350) return;
    t.seen.add(note); t.at = stamp; const p = TEACH[t.i][0];
    if (padOf(note) === p) delete this.s.map[note]; else this.s.map[note] = p;
    this.light(p); this.save(); this.teachNext();
  }
  teachNext() { this.teach.i++; if (this.teach.i >= TEACH.length) { this.endTeach(); this.hooks.toast?.('Pads learned.', 'ok'); } else this.renderSay(); }
  endTeach() { this.teach = null; this.render(); }

  // ---- a round: one bar of count, then the bars; or the beat played by the page to be heard
  async play(demo = false) {
    const sound = this.hooks.sound; if (!sound) return;
    this.stop(false); this.teach = null;
    const lesson = this.lesson, step = this.step, bpm = this.st.bpm; let R = roundOf(lesson, step, bpm);
    if (demo) { const cut = xs => xs.filter(n => n.bar < DEMO_BARS); R = { ...R, bars: DEMO_BARS, length: DEMO_BARS * 4 * R.beatS, mine: cut(R.mine), rest: cut(R.rest) }; }
    const lead = demo ? 0 : 4 * R.beatS, wide = this.s.lag === null;
    const heard = demo ? [...R.mine, ...R.rest].sort((a, b) => a.at - b.at) : this.o.rest ? R.rest : [];
    const hits = heard.map(n => ({ at: n.at + lead, p: n.p === 'tom' && n.t % TPB >= TPB / 2 ? 6 : SOUND[n.p], gain: demo ? 1 : 0.8 }));   // the second half of a run goes to the low tom
    const clicks = []; for (let b = demo ? 0 : -4; b < R.bars * 4; b++) if (b < 0 || (this.o.click && !step.band && !demo)) clicks.push({ at: lead + b * R.beatS, accent: b % 4 === 0 });
    const run = this.run = { kind: demo ? 'demo' : 'round', R, step, lead, hits: [], lag: this.s.lag || 0, wide, live: null, release: sound.hold(), seq: null };
    run.seq = sound.sequence({ chunks: step.band ? this.band(lesson, R, lead) : [], hits, clicks, length: lead + R.length }, { onEnd: () => { if (this.run === run) this.finish(); } });
    this.awake(true); this.result = null; this.render();
    const frame = () => { if (this.run === run) { this.draw(); run.raf = requestAnimationFrame(frame); } }; frame();
  }
  /** The band: the lesson's progression on piano and bass, going round for the whole round. */
  band(lesson, R, lead) {
    const [id, comp] = lesson.band, prog = PROGRESSIONS.major.find(p => p.id === id), chords = progressionChords(id === 'blues' ? 9 : 0, 'major', prog, id === 'blues');
    const list = Array.from({ length: R.bars }, (_, b) => chords[b % chords.length]);
    return arrange({ slots: slotsOf(list.map(() => 4)), voicings: voicings(list), comp: compOf(comp), bpm: R.bpm }).chunks.map(c => ({ ...c, at: c.at + lead }));
  }
  dropWait() { if (this.wait) { clearTimeout(this.wait.t); this.wait = null; this.awake(false); this.render(); } }
  stop(render = true) {
    const run = this.run; this.run = null; if (this.wait) { clearTimeout(this.wait.t); this.wait = null; }
    if (run) { run.seq?.stop(); run.release(); cancelAnimationFrame(run.raf); }
    if (render) { this.awake(false); this.render(); }
  }
  /** The screen stays on while playing: nobody touches it with the sticks in the hands. */
  async awake(on) {
    this.lit = on;
    try { if (on && !this.lock) { const l = await navigator.wakeLock?.request('screen'); if (!l) return; if (this.lit && !this.lock) { this.lock = l; l.addEventListener?.('release', () => { if (this.lock === l) this.lock = null; }); } else l.release(); } else if (!on && this.lock) { const l = this.lock; this.lock = null; await l.release(); } } catch { /* the browser decides */ }
  }
  finish() {
    const run = this.run; this.run = null; run.release(); cancelAnimationFrame(run.raf);
    if (run.kind === 'demo') { this.awake(false); this.render(); return; }
    const { R } = run, look = (guess, wide) => { const lag = findLag(R.mine, run.hits, guess, wide); return { lag, g: grade(R, run.hits, { lag }) }; };
    let best = look(run.wide ? 0 : run.lag, run.wide);
    // other headphones or another way out of the sound: the delay kept no longer explains what is played
    if (!run.wide && best.g.pct < 0.5 && run.hits.length > R.mine.length / 2) { const again = look(0, true); if (again.g.pct > best.g.pct + 0.2) best = again; }
    const g = best.g, was = this.st, today = dayOf();
    if (run.src === 'kit' && g.ok >= 8 && g.pct >= 0.5) this.s.lag = Math.round(best.lag * 1000) / 1000;
    const { state, say } = advance(this.lesson, was, g);
    if (g.hits) this.s.days[today] = Math.round((this.s.days[today] || 0) + R.length + run.lead);
    if (g.hits && (say === 'done' || (was.done && (was.step === 'band' || was.step === 'all')))) this.s.log[this.lesson.id] = record(this.s.log[this.lesson.id], g.pct, today);
    this.s.lessons[this.lesson.id] = state; this.result = { g, say, tip: advice(g), R, step: run.step, lag: best.lag }; this.save();
    if (this.o.auto && say !== 'silent' && say !== 'done') { this.wait = { t: setTimeout(() => { this.wait = null; if (this.shown) this.play(); }, PAUSE_MS) }; } else this.awake(false);
    this.render();
  }

  // ---- drawing
  render() {
    const l = this.lesson, s = this.st, step = this.step, run = this.run, o = this.o;
    this.q('name').textContent = l.name; this.q('tip').textContent = l.tip; this.q('bpm').textContent = s.bpm;
    for (const role of ['click', 'rest', 'auto']) this.q(role).checked = !!o[role];
    this.q('view').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === o.view)));
    const steps = [...stepsOf(l)]; if (s.step === 'spot') steps.splice(-1, 0, step);
    this.q('steps').innerHTML = steps.map((x, i) => `<button type="button" data-step="${x.id}" class="${s.passed.includes(x.id) ? 'ok' : ''}" aria-pressed="${x.id === s.step}"><i data-i18n-skip>${s.passed.includes(x.id) ? '✓' : i + 1}</i><span>${x.name}</span></button>`).join('');
    this.q('pads').innerHTML = piecesIn(l).map(p => { const mine = step.pieces.includes(p); return `<button type="button" data-piece="${p}" class="${mine ? '' : 'off'}" style="--c:${COLOR[p]}" title="Key: ${KEYNAME[p]}"><b>${NAME[p]}</b><small>${mine ? (l.id === 'sixteen' && p === 'hihat' ? 'both hands' : LIMB[p]) : 'not yet'}</small></button>`; }).join('');
    const go = this.q('go'), on = run?.kind === 'round' || !!this.wait; go.textContent = on ? 'Stop' : 'Start'; go.classList.toggle('stop', on);
    this.q('hear').textContent = run?.kind === 'demo' ? 'Stop' : 'Listen'; this.q('teachgo').setAttribute('aria-pressed', String(!!this.teach));
    this.root.classList.toggle('playing', !!run || !!this.wait);   // while playing the tape takes the room of what is not used (rig.css)
    this.renderKit(); this.renderSay(); this.renderList(); this.draw();
  }
  renderKit() {
    const list = this.kit.list().filter(i => !NOT_DRUMS.test(i.name)), port = this.kit.port, sel = this.q('input');
    sel.replaceChildren(...list.map(i => new Option(i.name || i.id, i.id))); if (port) sel.value = port.id;
    this.q('inwrap').hidden = !port; this.q('connect').hidden = !!port; this.q('teachgo').hidden = !port; this.renderHeard();
    if (!this.run && !this.wait && !this.result) this.renderSay();
  }
  renderHeard() {
    const x = this.last, h = this.q('heard');
    h.innerHTML = !x ? '' : LANES.includes(x.p) ? `<i style="background:${COLOR[x.p]}"></i><span>${NAME[x.p]}</span>` : `<span>Unknown pad (${x.note}): teach it in My pads</span>`;
  }
  renderSay() {
    const box = this.q('say'), r = this.result; box.classList.toggle('waiting', !!this.wait); box.style.setProperty('--pause', `${PAUSE_MS}ms`);
    if (this.teach) {
      box.innerHTML = `<div><strong>Hit ${TEACH[this.teach.i][1]}</strong><p>One stroke. If your kit does not have it, skip it.</p></div><span class="dracts"><button type="button" class="btn ghost small" data-act="skip">Skip</button><button type="button" class="btn ghost small" data-act="end">Close</button>${Object.keys(this.s.map).length ? '<button type="button" class="btn ghost small" data-act="forget">Forget my pads</button>' : ''}</span>`;
      return;
    }
    if (this.run?.kind === 'demo') { box.innerHTML = '<div><strong>Listen and count</strong><p>Follow the strokes on the tape and count along: 1, 2, 3, 4.</p></div>'; return; }
    if (this.run) { box.innerHTML = `<div><strong>Four clicks and in you go</strong><p>${this.step.band ? 'No click now: you keep the time for the band.' : 'Hit each stroke when it reaches the line.'}</p></div>`; return; }
    if (!r) {
      box.innerHTML = `<div><strong>${this.step.band ? 'With the band' : 'Listen first, then play'}</strong><p>${this.kit.port ? 'Four strokes on the snare start the round.' : 'Plug the kit into the USB and connect it; without a kit, tap the pads beside the tape.'}</p></div>`;
      return;
    }
    const { g, say, tip } = r, s = this.st, next = nextLesson(this.lesson.id), name = this.step.name;
    const head = { silent: 'I heard nothing', done: 'Lesson learned!', again: 'Almost', slower: 'A little slower', spot: 'Only the hard spot', step: 'It came out!', faster: 'It came out!', back: 'It came out!' }[say];
    const then = { silent: 'Hit a pad and see its name light up beside the tape.', done: 'It comes back tomorrow, so it stays with you.', again: 'Once more, at the same tempo.', slower: `Now at ${s.bpm} bpm. Slow and right first.`, spot: `Just these two beats, at ${s.bpm} bpm.`,
      faster: `Now at ${s.bpm} bpm.`, back: `The whole beat again, at ${s.bpm} bpm.` }[say];
    const goes = say === 'step' ? `<p><span>Next:</span> <b>${name}</b></p>` : `<p>${then}</p>`;
    box.innerHTML = `${g.hits ? `<b class="drpct ${g.pct >= PASS ? 'ok' : ''}" data-i18n-skip>${Math.round(g.pct * 100)}<small>%</small></b>` : ''}<div><strong>${head}</strong>${goes}${this.tipHtml(tip)}</div>${say === 'done' && next ? `<span class="dracts"><button type="button" class="btn primary small" data-act="next" data-lesson="${next.id}">Next lesson</button></span>` : ''}`;
  }
  tipHtml(t) {
    if (!t || t.id === 'silent') return '';
    const text = { wrong: () => `It was ${THE[t.want]} and you hit ${THE[t.got]}: ${t.times} times.`, spot: () => `Where it trips: ${THE[t.p]} (${LIMB[t.p]}), ${place(t.t)}. ${t.bad} of ${t.n} got away.`, extra: () => `${t.times} strokes too many: play only what comes to the line.`,
      rush: () => `You sped up: ${t.ms} ms ahead by the end. Lean on the click.`, drag: () => `You slowed down: ${t.ms} ms behind by the end. Lean on the click.`,
      limb: () => (t.ms > 0 ? `Notice: ${THE[t.p]} comes ${t.ms} ms after the rest.` : `Notice: ${THE[t.p]} comes ${-t.ms} ms before the rest.`) }[t.id]();
    return `<p class="drtip">${esc(text)}</p>`;
  }
  renderList() {
    const today = dayOf(), min = Math.round((this.s.days[today] || 0) / 60), row = streak(this.s.days, today);
    this.q('today').innerHTML = `<b>Lessons</b><span>${min ? `${min} min today` : ''}</span><span>${row > 1 ? `${row} days in a row` : ''}</span>`;
    this.q('list').innerHTML = LESSONS.map((l, i) => {
      const s = this.s.lessons[l.id], due = this.s.log[l.id] && stateOf(this.s.log[l.id], today) === 'due', steps = stepsOf(l), far = !s ? 0 : s.done ? 1 : (s.passed.length + (s.step === 'all' || s.step === 'spot' ? Math.max(0, (Math.max(s.bpm, s.back || 0) - l.bpm[0]) / (l.bpm[1] - l.bpm[0])) : 0)) / steps.length;
      return `<button type="button" data-lesson="${l.id}" class="${s?.done ? 'ok' : ''}${due ? ' due' : ''}" aria-pressed="${l.id === this.s.lesson}" style="--far:${Math.round(Math.min(1, far) * 100)}%"><i data-i18n-skip>${s?.done ? '✓' : i + 1}</i><span>${l.name}</span>${due ? '<small>today</small>' : ''}</button>`;
    }).join('');
  }

  /** The strokes: on the tape they come to the line; on the bar the line goes through them. Drawn at the size it has. */
  draw() {
    const cv = this.q('tape'), stage = this.q('stage'), w = cv.clientWidth, h = stage.clientHeight; if (!w || !h || !cv.getContext) return;
    const k = Math.min(2, globalThis.devicePixelRatio || 1); if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
    const c = cv.getContext('2d'), run = this.run, l = this.lesson, lanes = piecesIn(l), lh = (h - HEAD) / lanes.length; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h);
    const R = run?.R || roundOf(l, this.step, this.st.bpm), barS = 4 * R.beatS, tick = this.clock(), now = run ? (tick ?? -run.lead) : 0;
    const bar = this.o.view === 'bar', page = Math.max(0, Math.min(R.bars - 1, Math.floor(now / barS))), left = 26, beatW = bar ? (w - left - 14) / 4 : Math.max(64, Math.min(170, w / 6.5)), nowX = Math.max(44, w * 0.16);
    const X = bar ? t => left + (t - page * barS) / R.beatS * beatW : t => nowX + (t - now) / R.beatS * beatW, y = p => HEAD + lh * (lanes.indexOf(p) + 0.5);
    const seen = t => { const x = X(t); return x > -30 && x < w + 30; };
    // lanes, bars and beats, with the count above
    const nowMs = performance.now(); lanes.forEach((p, i) => { c.fillStyle = i % 2 ? '#ffffff05' : '#ffffff0b'; c.fillRect(0, HEAD + i * lh, w, lh); const age = nowMs - (this.flash[p] || -1e9); if (age < 160) { c.globalAlpha = 0.28 * (1 - age / 160); c.fillStyle = COLOR[p]; c.fillRect(0, HEAD + i * lh, w, lh); c.globalAlpha = 1; } });
    if (!R.tight) {
      const every = [...R.mine, ...R.rest]; R.third = every.some(n => n.t % 3); R.half = every.some(n => n.t % TPB); R.tight = 1;   // the closest two strokes of one lane, in beats
      for (const p of LANES) { const xs = every.filter(n => n.p === p).map(n => n.at / R.beatS).sort((a, b) => a - b); for (let i = 1; i < xs.length; i++) R.tight = Math.min(R.tight, xs[i] - xs[i - 1]); }
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const from = bar ? page * 4 : Math.max(run && run.lead ? -4 : 0, Math.floor((now / R.beatS) - nowX / beatW) - 1), to = bar ? page * 4 + 4 : Math.min(R.bars * 4, Math.ceil(now / R.beatS + (w - nowX) / beatW) + 1);
    const part = (run?.step || this.step).from;   // the hard spot keeps the numbers its two beats have in the bar
    for (let b = from; b <= to; b++) {
      const x = X(b * R.beatS), n = part === undefined || b < 0 ? ((b % 4) + 4) % 4 + 1 : part + b % 2 + 1, one = part === undefined ? n === 1 : b % 2 === 0; c.fillStyle = one ? '#ffffff55' : '#ffffff1c'; c.fillRect(x - (one ? 1 : 0.5), HEAD - 4, one ? 2 : 1, h); if (b === to) break;
      c.font = `800 ${one ? 17 : 15}px ${this.font()}`; c.fillStyle = b < 0 ? '#ffffff80' : one ? '#ffcf3f' : '#ffffffd0'; c.fillText(String(n), x, HEAD / 2 - 1);
      if (R.half) { c.fillStyle = '#ffffff55'; for (const f of R.third ? [1 / 3, 2 / 3] : [0.5]) { c.beginPath(); c.arc(x + f * beatW, HEAD / 2, 2, 0, 7); c.fill(); } }
    }
    // the strokes, answered as they are played
    if (run?.kind === 'round' && now > 0 && (!run.live || nowMs - run.liveAt > 90)) { run.live = grade(R, run.hits, { lag: run.lag, upTo: now - run.lag }); run.liveAt = nowMs; }
    const live = run?.live?.notes, rad = Math.max(6, Math.min(lh * 0.36, 21, R.tight * beatW * 0.44));
    for (const n of R.rest) if (seen(n.at)) this.stroke(c, X(n.at), y(n.p), rad * 0.62, n.p, 'rest', this.o.rest || run?.kind === 'demo' ? (run?.kind === 'demo' && Math.abs(n.at - now) < 0.07 ? 1 : 0.42) : 0.16);
    for (const n of R.mine) if (seen(n.at)) {
      const a = live?.[n.i], x = X(n.at), hot = run?.kind === 'demo' && now >= n.at - 0.02 && now < n.at + 0.12; this.stroke(c, x, y(n.p), hot ? rad * 1.25 : rad, n.p, a?.state || 'next', 1);
      if (a?.err !== null && a?.err !== undefined) { c.fillStyle = '#fff'; c.fillRect(x + a.err / R.beatS * beatW - 1.5, y(n.p) - rad - 5, 3, rad * 2 + 10); }   // where it was hit
    }
    if (run) { const x = bar ? X(now) : nowX; if (!bar || now >= 0) { c.fillStyle = '#fff'; c.fillRect(x - 1.5, HEAD - 6, 3, h); c.beginPath(); c.moveTo(x - 7, HEAD - 12); c.lineTo(x + 7, HEAD - 12); c.lineTo(x, HEAD - 2); c.fill(); } } else if (!bar) { c.fillStyle = '#ffffff66'; c.fillRect(nowX - 1.5, HEAD - 6, 3, h); }
    if (run?.kind === 'round' && now < 0) { const beat = Math.floor(now / R.beatS + 4) + 1; if (beat >= 1 && beat <= 4) { c.font = `900 ${Math.min(150, h * 0.62)}px ${this.font()}`; c.fillStyle = '#ffffffd8'; c.fillText(String(beat), w * 0.55, HEAD + (h - HEAD) / 2); } }
  }
  font() { return (this.face ||= getComputedStyle(this.root).getPropertyValue('--head').trim() || 'sans-serif'); }
  /** One stroke: a cross for the cymbals and the hi-hat, as on a drum score, and a disc for the drums. */
  stroke(c, x, y, r, p, state, alpha) {
    const cross = p === 'hihat' || p === 'cymbal', ok = state === 'on' || state === 'early' || state === 'late', col = ok ? '#3cf0b4' : state === 'far' ? '#ff9a3c' : state === 'wrong' || state === 'miss' ? '#ff4d57' : COLOR[p];
    c.globalAlpha = alpha; c.lineWidth = Math.max(3, r * 0.3); c.lineCap = 'round'; c.strokeStyle = col; c.fillStyle = col;
    if (cross) { const d = r * 0.68; c.beginPath(); c.moveTo(x - d, y - d); c.lineTo(x + d, y + d); c.moveTo(x + d, y - d); c.lineTo(x - d, y + d); if (state === 'miss' || state === 'wrong') { c.globalAlpha = alpha * 0.75; c.lineWidth = Math.max(2, r * 0.16); } c.stroke(); } else {
      c.beginPath(); c.arc(x, y, r * 0.88, 0, 7);
      if (state === 'miss' || state === 'wrong') { c.lineWidth = Math.max(2, r * 0.16); c.setLineDash([4, 3]); c.stroke(); c.setLineDash([]); } else c.fill();
    }
    c.globalAlpha = 1;
  }
}
