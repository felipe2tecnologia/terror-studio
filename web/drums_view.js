// Study page, "Drums": learning to play, one beat after another (web/groove_lessons.js has the beats, web/groove.js the
// exercises, the grading and what comes next). The strokes come along a tape to a line, one lane a piece, and each one is
// answered as it is played: right, out of time, on another pad or missed. On the right are the tracks and their lessons,
// today's practice (blocks that follow one another) and the player's own beats (web/beat_editor.js). Made to be used with
// the sticks in the hands: the rounds follow one another by themselves, four strokes on the snare start one, and the
// screen stays on. Without a kit, the lanes' names are pads to tap (or keys: see KEYS).
import { TRACKS, LESSONS, PIECES, VOICE, TPB, PASS, SLOWEST, FASTEST, UP, laneOf, meterOf, isThree, lessonOf, trackOf, exercisesOf, exerciseOf, stepsOf, stepOf, compose, roundOf, padOf, findLag, grade, advice, placeOf, fresh, freshEx, advance, advanceEx,
  nextLesson, dailyPlan, blockOver, surprise, ownBeat, cleanSaved, streak } from './groove.js?v=1.14.0';
import { BeatEditor, gridOf } from './beat_editor.js?v=1.14.0';
import { KitInput, NOT_DRUMS } from './kit_input.js?v=1.14.0';
import { PROGRESSIONS, progressionChords } from './harmony.js?v=1.14.0';
import { voicings, chordEvents } from './keys.js?v=1.14.0';
import { arrange, slotsOf, compOf } from './rhythm.js?v=1.14.0';
import { record, stateOf, dayOf } from './train.js?v=1.14.0';
import { NOTE_NAMES } from './tuner.js?v=1.14.0';
import { translate } from './i18n.js?v=1.14.0';

const KEY = 'frost.study.drums', PAUSE_MS = 5000, INTRO_MS = 6500, HEAD = 26, DEMO_BARS = 4, PAGE = 10;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), tr = t => translate(t) ?? t;
const NAME = { crash: 'Crash', ride: 'Ride', hihat: 'Hi-hat', openhat: 'Open hat', tom1: 'First tom', tom2: 'Second tom', floor: 'Floor tom', snare: 'Snare', rim: 'Rim', kick: 'Kick', pedal: 'Left foot' };
const THE = { crash: 'the crash', ride: 'the ride', hihat: 'the hi-hat', openhat: 'the open hi-hat', tom1: 'the first tom', tom2: 'the second tom', floor: 'the floor tom', snare: 'the snare', rim: 'the rim of the snare', kick: 'the kick', pedal: 'the pedal of the hi-hat' };
const COLOR = { crash: '#ff9ad5', ride: '#ffd9b0', hihat: '#ffcf3f', openhat: '#ffcf3f', tom1: '#c9adff', tom2: '#a17dff', floor: '#8291ff', snare: '#3fc7ff', rim: '#3fc7ff', kick: '#ff5a5f', pedal: '#d9a441' };
const KEYS = { d: 'crash', s: 'ride', f: 'hihat', g: 'openhat', j: 'snare', h: 'rim', k: 'tom1', l: 'tom2', m: 'floor', a: 'pedal', ' ': 'kick' }, KEYNAME = Object.fromEntries(Object.entries(KEYS).map(([k, p]) => [p, k === ' ' ? 'Space' : k.toUpperCase()]));
const TEACH = [['kick', 'the kick'], ['snare', 'the snare'], ['rim', 'the rim of the snare'], ['hihat', 'the closed hi-hat'], ['openhat', 'the open hi-hat'], ['pedal', 'the pedal of the hi-hat'], ['tom1', 'the first tom'], ['tom2', 'the second tom'], ['floor', 'the floor tom'], ['crash', 'the crash'], ['ride', 'the ride']];
const CROSS = ['hihat', 'openhat', 'crash', 'ride', 'pedal'], BOTH = new Set(['sixteen', 'd3', 'z10', 'z11']), LOUD = { X: 1.15, x: 0.85, g: 0.3 };
const DOING = { parts: 'Hit each stroke when it reaches the line.', vary: 'Look ahead: the beat changes every two bars.', fills: 'Look ahead: a fill comes on the fourth bar.', speed: 'Four bars, as steady as you can.', dark: 'The click stops for two bars: keep going.', memory: 'The strokes disappear on the way: keep going.', echo: 'Listen to a bar, then play it back.', solo: 'In the empty bar play what you like, and be back on 1.' };
const read = key => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; } };

export class DrumsView {
  /** hooks: sound (web/sound.js), toast(text, kind), chart() (the Harmony page's progression, or null). */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.run = null; this.wait = null; this.teach = null; this.flash = {}; this.result = null; this.taps = []; this.shown = false; this.page = 0; this.daily = false; this.queued = null;
    const raw = read(KEY); this.s = cleanSaved(raw); this.track = null;
    this.o = { view: 'tape', click: true, rest: true, auto: true, lefty: false, band: '', key: '', input: '', ...(raw.opts && typeof raw.opts === 'object' ? raw.opts : {}) };
    if (this.s.lag === null) { const ms = read('frost.study.timing').offset?.drums; if (Number.isFinite(ms) && ms) this.s.lag = ms / 1000; }   // measured on the Timing tab
    this.kit = new KitInput({ onHit: (note, vel, stamp) => this.pad(note, vel, stamp), onChange: () => this.renderKit() }); this.kit.chosen = this.o.input;
    this.onKey = e => this.key(e);
    this.build(); this.render();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ ...this.s, opts: this.o })); } catch { /* private mode */ } }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  get lesson() { return lessonOf(this.s.lesson, this.s.mine); }
  get ex() { return exerciseOf(this.lesson, this.s.ex).id; }
  /** The lesson's own state (its steps), and the state of the exercise shown, which has a tempo of its own. */
  get st() { return (this.s.lessons[this.lesson.id] ||= fresh(this.lesson)); }
  get now() { const l = this.lesson, x = this.ex; return x === 'parts' ? this.st : ((this.s.exs[l.id] ||= {})[x] ||= freshEx(l)); }
  get step() { return stepOf(this.lesson, this.st.step, this.st.spot, this.st.seed); }
  /** What is shown and played: the exercise laid out bar by bar. */
  get score() {
    const ex = this.ex, n = this.now, band = ex === 'parts' && this.st.step === 'band' ? this.bandOf().length : 0;
    return compose(this.lesson, { ex, step: this.st.step, spot: this.st.spot, seed: n.seed, band: band && Math.min(16, Math.ceil(8 / band) * band) });
  }

  build() {
    const check = (role, text, title) => `<label class="lpcheck" title="${title}"><input type="checkbox" data-role="${role}"> ${text}</label>`;
    this.root.innerHTML = `
      <div class="tmbar drbar">
        <span class="stback" data-role="back"></span>
        <h3 class="drwhere"><span data-role="name"></span><small data-role="where"></small></h3>
        <button type="button" class="btn hmpick" data-role="exgo" aria-haspopup="true" aria-expanded="false" title="Ways of practising"><b data-role="what"></b> <i aria-hidden="true">▾</i></button>
        <button type="button" class="btn" data-role="sidego" aria-haspopup="true" aria-expanded="false"></button>
        <span class="ctlgap"></span>
        <span class="drheard" data-role="heard"></span>
        <button type="button" class="btn" data-role="connect">Connect the drums</button>
        <button type="button" class="btn" data-role="optgo" aria-haspopup="true" aria-expanded="false">Options</button>
      </div>
      <div class="drmain">
        <div class="drleft" data-role="left">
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
        <div class="drleft beedit" data-role="edit" hidden></div>
      </div>
      <div class="drpop drexpop" data-role="ex" role="dialog" aria-label="Ways of practising" hidden>
        <div class="drexs" role="group" aria-label="Ways of practising" data-role="exs"></div>
        <div class="drexmore"><b data-role="exname"></b><p data-role="tip"></p><div class="drsteps" data-role="steps"></div></div>
      </div>
      <aside class="drpop drright" data-role="side" aria-label="Lessons" hidden></aside>
      <div class="drpop dropts" data-role="opts" role="dialog" aria-label="Options" hidden>
        <div class="droptrow"><label class="hmkey tmin" data-role="inwrap"><span class="ctllabel">Drum kit</span><select data-role="input" aria-label="Drum kit"></select></label>
          <button type="button" class="btn" data-role="teachgo" title="Hit each pad when asked, and the page learns which is which">My pads</button>
          <button type="button" class="btn" data-role="copy" title="Opens this beat on the grid, to change it and keep it as yours"></button>
          <div class="hmseg" role="group" aria-label="How the beat is shown" data-role="view"><button type="button" data-v="tape" title="The strokes come to the line">Tape</button><button type="button" data-v="bar" title="The bar stands still and the line goes through it">Bar</button></div></div>
        ${check('click', 'Click', 'The metronome during the round; the count before it always plays')}
        ${check('rest', 'Play the rest for me', 'The page plays the pieces that are not asked of you, so you hear the whole beat')}
        ${check('auto', 'Rounds in a row', 'The next round starts by itself, so you never put the sticks down')}
        ${check('lefty', 'Left-handed', 'Right and left change places in what the page says and writes')}
        <label class="hmkey"><span class="ctllabel">Band</span><select data-role="band"><option value="">The lesson's own</option><option value="harmony">The progression of Compose</option>${PROGRESSIONS.major.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}</select></label>
        <label class="hmkey"><span class="ctllabel">Key</span><select data-role="key"><option value="">The lesson's own</option>${NOTE_NAMES.map((n, i) => `<option value="${i}" data-i18n-skip>${n}</option>`).join('')}</select></label>
      </div>`;
    this.editor = new BeatEditor(this.q('edit'), { listen: b => (this.run ? this.stop() : this.play(true, b)), save: b => this.keepBeat(b), remove: id => this.dropBeat(id), close: () => this.closeEditor() });
    this.q('input').onchange = () => { this.o.input = this.q('input').value; this.kit.use(this.o.input); this.save(); };
    this.q('connect').onclick = () => this.connect(true);
    this.q('teachgo').onclick = () => { this.openPop(null); if (this.teach) this.endTeach(); else this.startTeach(); };
    for (const [role, go] of Object.entries(POPS)) this.q(go).onclick = () => this.openPop(this.pop === role ? null : role);
    document.addEventListener('pointerdown', e => { if (this.pop && !e.target.closest?.('.drpop') && !this.q(POPS[this.pop]).contains(e.target)) this.openPop(null); });
    document.addEventListener('keydown', e => { if (this.pop && e.key === 'Escape') { const go = this.q(POPS[this.pop]); this.openPop(null); go.focus(); } });
    for (const role of ['click', 'rest', 'auto', 'lefty']) this.q(role).onchange = e => { this.o[role] = e.target.checked; this.save(); if (role === 'auto' && !e.target.checked) this.dropWait(); if (role === 'lefty') this.render(); };
    for (const role of ['band', 'key']) this.q(role).onchange = e => { this.o[role] = e.target.value; this.choose(() => {}, true); };
    this.q('copy').onclick = () => { this.openPop(null); this.openEditor(this.lesson); };
    this.q('view').querySelectorAll('button').forEach(b => { b.onclick = () => { this.o.view = b.dataset.v; this.save(); this.render(); }; });
    const tempo = d => { const s = this.now, again = this.run?.kind === 'round'; s.bpm = Math.max(SLOWEST, Math.min(FASTEST, s.bpm + d)); s.fails = 0; this.save(); this.result = null; if (again) this.play(); else { this.stop(); this.render(); } };
    this.q('slower').onclick = () => tempo(-UP); this.q('faster').onclick = () => tempo(UP);
    this.q('hear').onclick = () => (this.run?.kind === 'demo' ? this.stop() : this.play(true));
    this.q('go').onclick = () => (this.run?.kind === 'round' || this.wait ? this.stop() : this.play());
    this.q('exs').onclick = e => { const b = e.target.closest('[data-ex]'); if (!b) return; const steps = b.dataset.ex === 'parts'; this.choose(() => { this.s.ex = b.dataset.ex; }); if (!steps) this.openPop(null); };
    this.q('steps').onclick = e => { const b = e.target.closest('[data-step]'); if (b) this.choose(() => { Object.assign(this.st, { step: b.dataset.step, fails: 0, ...(b.dataset.step === 'spot' ? {} : { spot: null }) }); }); if (b) this.openPop(null); };
    this.q('side').onclick = e => this.side(e);
    this.q('say').onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; ({ skip: () => this.teachNext(), end: () => this.endTeach(), forget: () => { this.s.map = {}; this.save(); this.endTeach(); }, next: () => this.choose(() => this.goTo(b.dataset.lesson)) })[b.dataset.act]?.(); };
    this.q('pads').addEventListener('pointerdown', e => { const b = e.target.closest('[data-piece]'); if (!b) return; e.preventDefault(); this.touch(b.dataset.piece, e.timeStamp); });
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.draw()).observe(this.q('stage'));
  }
  /** One small window at a time: the exercises ('ex'), the lessons ('side') or the options ('opts'); null closes it. */
  openPop(role) {
    this.pop = role; for (const [r, go] of Object.entries(POPS)) { this.q(r).hidden = r !== role; this.q(go).setAttribute('aria-expanded', String(r === role)); }
    if (role === 'ex') { const box = this.q('ex'), at = this.q('exgo').offsetLeft; box.style.left = `${Math.max(0, Math.min(at, this.root.clientWidth - box.offsetWidth))}px`; }
  }
  /** Opened as today's practice, the lessons or the player's own beats (places.js). */
  enter(lesson, inst, fresh) {
    if (!fresh) return; this.mode = lesson; this.openPop(null);
    if (lesson === 'today') { this.startDay(); return; }
    const own = !!this.lesson.own, mine = this.s.mine;
    this.choose(() => {
      if (lesson === 'drums' && own) this.goTo((LESSONS.find(l => !this.s.lessons[l.id]?.done) || LESSONS[0]).id);
      if (lesson === 'beats' && !own && mine.length) this.goTo(mine[0].id);
      this.track = lesson === 'beats' ? 'mine' : trackOf(this.s.lesson); this.page = 0;
    });
    if (lesson === 'beats' && !mine.length) this.openPop('side');
  }
  goTo(id, ex = 'parts') { this.s.lesson = id; this.s.ex = ex; this.track = trackOf(id); }
  /** Another lesson, step or exercise by hand: today's practice is left where it was. */
  choose(fn, same = false) { this.stop(false); if (!same) { this.daily = false; this.queued = null; } fn(); this.result = null; this.closeEditor(false); this.save(); this.render(); }
  /** The tab is shown or left. */
  setShown(on) {
    this.shown = on; this.kit.listen(on);
    if (on) { document.addEventListener('keydown', this.onKey); this.connect(false); this.render(); } else { document.removeEventListener('keydown', this.onKey); this.stop(); this.teach = null; this.openPop(null); }
  }

  // ---- what is played: the kit over MIDI, the pads on the screen or the keys
  async connect(ask) {
    const got = await this.kit.connect(ask);
    if (ask && got === 'none') this.hooks.toast?.('This browser has no MIDI. Use Chrome or Edge.', 'bad');
    if (ask && got === 'denied') this.hooks.toast?.('The browser did not allow MIDI. Allow it in the address bar and try again.', 'bad');
    if (ask && got === 'ok' && !this.kit.port) this.hooks.toast?.('No drum kit found. Plug its USB cable in and turn it on.', 'bad');
    this.renderKit();
  }
  pad(note, vel, stamp) {
    if (this.teach) { this.teachPad(note, stamp); return; }
    const p = padOf(note, this.s.map); this.last = { p, note }; this.renderHeard();
    if (PIECES.includes(p)) this.hit(p, stamp, 'kit', vel);
    else if (!this.told?.has(note)) { (this.told ||= new Set()).add(note); this.hooks.toast?.(`Unknown pad (${note}): teach it in My pads`, 'bad'); }
  }
  touch(p, stamp) { this.hooks.sound?.strike?.(VOICE[p]).catch(() => {}); this.last = { p }; this.renderHeard(); this.hit(p, stamp, 'touch'); }
  key(e) {
    if (!this.shown || e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.editor.open || e.target.closest?.('input, select, textarea, dialog')) return;
    const p = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!p) return;
    e.preventDefault(); document.activeElement?.blur?.(); this.touch(p, e.timeStamp);   // the space bar is the kick, not the button last pressed
  }
  hit(p, stamp, src, vel) {
    this.light(p); const run = this.run;
    if (run?.kind === 'round') {
      const at = this.clock(stamp); if (at === null || at < -0.3) return;
      run.hits.push({ at, p, vel }); run.src = src;
      // on a device not measured yet the delay is looked for while playing, so the answers on the tape are right early
      if (run.wide && [4, 8, 12, 16, 24, 32, 48].includes(run.hits.length)) run.lag = findLag(run.R.mine.filter(n => n.at < at + 0.3), run.hits, 0, true);
      run.live = null; return;
    }
    if (run || !this.shown || this.editor.open) return;
    // four strokes on the snare, as a drummer counts in: start
    this.taps = p === 'snare' ? [...this.taps.filter(t => stamp - t < 6000), stamp].slice(-4) : [];
    if (this.taps.length === 4 && this.taps.every((t, i) => !i || (t - this.taps[i - 1] > 180 && t - this.taps[i - 1] < 1600))) { this.taps = []; this.play(); }
  }
  light(p) {
    this.flash[laneOf(p)] = performance.now(); const b = this.q('pads').querySelector(`[data-piece="${p}"]`) || this.q('pads').querySelector(`[data-piece="${laneOf(p)}"]`); if (!b) return;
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
    const t = this.teach, p = TEACH[t.i][0]; if ((note === 44 && p !== 'pedal') || t.seen.has(note) || stamp - t.at < 350) return;   // the foot closing the hi-hat is not the stroke
    t.seen.add(note); t.at = stamp;
    if (padOf(note) === p) delete this.s.map[note]; else this.s.map[note] = p;
    this.light(p); this.save(); this.teachNext();
  }
  teachNext() { this.teach.i++; if (this.teach.i >= TEACH.length) { this.endTeach(); this.hooks.toast?.('Pads learned.', 'ok'); } else this.renderSay(); }
  endTeach() { this.teach = null; this.render(); }

  // ---- the player's own beats
  openEditor(lesson = null) { this.stop(false); this.awake(false); this.daily = false; this.queued = null; this.result = null; this.editor.start(lesson); this.track = 'mine'; this.render(); }
  closeEditor(render = true) { if (!this.editor.open) return; this.editor.close(); if (render) { this.stop(false); this.render(); } }
  keepBeat(b) {
    const own = ownBeat(b); if (!own) { this.hooks.toast?.('Put at least one stroke on the grid.', 'bad'); return; }
    const mine = this.s.mine, i = mine.findIndex(x => x.id === own.id); if (i < 0) mine.push(own); else mine[i] = own;
    delete this.s.lessons[own.id]; delete this.s.exs[own.id]; this.page = Math.floor((i < 0 ? mine.length - 1 : i) / PAGE); this.choose(() => this.goTo(own.id)); this.hooks.toast?.('Beat saved.', 'ok');
  }
  dropBeat(id) {
    this.s.mine = this.s.mine.filter(x => x.id !== id); for (const k of ['lessons', 'exs', 'log']) delete this.s[k][id]; this.page = 0;
    this.choose(() => { if (this.s.lesson === id) this.goTo(this.s.mine[0]?.id || LESSONS[0].id); this.track = 'mine'; });
  }

  // ---- today's practice: blocks that follow one another
  startDay() {
    const today = dayOf(), d = this.s.day; if (!d || d.d !== today) { const due = Object.keys(this.s.log).filter(id => stateOf(this.s.log[id], today) === 'due'); this.s.day = { d: today, i: 0, good: 0, rounds: 0, res: [], plan: dailyPlan(this.s, today, due) }; }
    this.stop(false); this.closeEditor(false); this.result = null; this.daily = true; this.track = 'day'; this.block(this.s.day.i);
  }
  block(i) {
    const d = this.s.day, b = d.plan[i]; if (i !== d.i) Object.assign(d, { i, good: 0, rounds: 0 }); this.queued = null; this.s.lesson = b.lesson; this.s.ex = b.ex;
    if (b.step && stepsOf(this.lesson).some(x => x.id === b.step)) Object.assign(this.st, { step: b.step, spot: null, fails: 0 }); this.save(); this.render();
  }
  /** After a round of today's practice: true when its block is over. */
  blockDone(pass) {
    const d = this.s.day; d.rounds++; if (pass) d.good++; if (!blockOver(d.plan[d.i].why, d)) return false;
    d.res[d.i] = d.good > 0; const next = d.plan.findIndex((_, i) => i > d.i && d.res[i] === undefined);
    if (next < 0) { this.s.daily = d.d; this.daily = false; } else this.queued = next; return true;
  }

  // ---- a round: the count, then the bars; or the beat played by the page to be heard
  async play(demo = false, beat = null) {
    const sound = this.hooks.sound; if (!sound) return;
    this.stop(false); this.teach = null; if (!demo && this.queued !== null) this.block(this.queued); this.queued = demo ? this.queued : null;
    const lesson = beat || this.lesson, bpm = beat ? beat.bpm[0] : this.now.bpm, score = beat ? compose(beat, { step: 'all' }) : demo && this.ex === 'echo' ? compose(lesson, { step: 'all', seed: this.now.seed }) : this.score; let R = roundOf(score, bpm);
    if (demo) { const bars = Math.min(R.bars, Math.max(DEMO_BARS, score.period || 0)), cut = xs => xs.filter(n => n.bar < bars); R = { ...R, bars, length: bars * R.barS, lead: 0, mine: cut([...R.mine, ...R.rest]).sort((a, b) => a.at - b.at), rest: [], clicks: [] }; }
    const heard = demo ? R.mine : R.rest.filter(n => this.o.rest || score.bars[n.bar].who === 'page');
    const clicks = R.clicks.filter(c => c.count || this.o.click || score.ex === 'dark').map(c => ({ at: c.at + R.lead, accent: c.accent }));
    const run = this.run = { kind: demo ? 'demo' : 'round', R, score, beat, lead: R.lead, hits: [], lag: this.s.lag || 0, wide: this.s.lag === null, live: null, release: sound.hold(), seq: null };
    run.seq = sound.sequence({ chunks: score.band ? this.band(lesson, R) : [], hits: this.drums(heard, R.lead, demo ? 1 : 0.85), clicks, length: R.lead + R.length }, { onEnd: () => { if (this.run === run) this.finish(); } });
    if (beat) this.editor.render(true); else { this.awake(true); this.result = null; this.render(); }
    const frame = () => { if (this.run !== run) return; if (beat) { const t = this.clock(); this.editor.mark(t === null || t < 0 ? null : t % R.barS / R.barS, Math.floor(Math.max(0, t || 0) / R.barS) % beat.bars.length); } else this.draw(); run.raf = requestAnimationFrame(frame); }; frame();
  }
  /** Strokes as sounds: loud and soft, and an open hi-hat that the next closed one shuts. */
  drums(notes, lead, gain) {
    const hats = notes.filter(n => n.p === 'hihat' || n.p === 'openhat' || n.p === 'pedal').map(n => n.at);
    return notes.map(n => { const v = VOICE[n.p], next = n.p === 'openhat' ? hats.find(t => t > n.at + 0.01) : undefined; return { at: n.at + lead, p: v.p, rate: v.rate || 1, gain: gain * (v.gain || 1) * LOUD[n.v], cut: next === undefined ? v.cut : Math.min(v.cut, next - n.at) }; });
  }
  /** The band's chords, one a bar: the lesson's progression, one chosen in Options, or the one on the Harmony page. */
  bandOf() {
    const [own, comp] = this.lesson.band || ['pop', 'halves'], o = this.o; if (o.band === 'harmony') { const bars = this.hooks.chart?.()?.bars; if (bars?.length) return { comp, length: bars.length, vo: bars.map(b => ({ notes: b.notes, bass: b.bass })) }; }
    const prog = PROGRESSIONS.major.find(p => p.id === o.band) || PROGRESSIONS.major.find(p => p.id === own), blues = prog.id === 'blues', tonic = o.key === '' ? (blues ? 9 : 0) : Number(o.key), chords = progressionChords(tonic, 'major', prog, blues || prog.id === 'iivi');
    return { comp, length: chords.length, chords };
  }
  band(lesson, R) {
    const b = this.bandOf(), list = Array.from({ length: R.bars }, (_, i) => i % b.length), vo = b.vo ? list.map(i => b.vo[i]) : voicings(list.map(i => b.chords[i]));
    if (meterOf(lesson).T !== 48) return vo.map((v, i) => ({ at: R.lead + i * R.barS, events: chordEvents(v, 0, R.barS * 0.9) }));
    return arrange({ slots: slotsOf(list.map(() => 4)), voicings: vo, comp: compOf(b.comp), bpm: R.bpm, swing: isThree(lesson) }).chunks.map(c => ({ ...c, at: c.at + R.lead }));
  }
  pause(ms, fn) { this.wait = { ms, t: setTimeout(() => { this.wait = null; if (this.shown) fn(); }, ms) }; }
  dropWait() { if (this.wait) { clearTimeout(this.wait.t); this.wait = null; this.awake(false); this.render(); } }
  stop(render = true) {
    const run = this.run; this.run = null; if (this.wait) { clearTimeout(this.wait.t); this.wait = null; }
    if (run) { run.seq?.stop(); run.release(); cancelAnimationFrame(run.raf); if (run.beat && this.editor.open) this.editor.render(false); }
    if (render) { this.awake(false); this.render(); }
  }
  /** The screen stays on while playing: nobody touches it with the sticks in the hands. */
  async awake(on) {
    this.lit = on;
    try { if (on && !this.lock) { const l = await navigator.wakeLock?.request('screen'); if (!l) return; if (this.lit && !this.lock) { this.lock = l; l.addEventListener?.('release', () => { if (this.lock === l) this.lock = null; }); } else l.release(); } else if (!on && this.lock) { const l = this.lock; this.lock = null; await l.release(); } } catch { /* the browser decides */ }
  }
  finish() {
    const run = this.run; this.run = null; run.release(); cancelAnimationFrame(run.raf);
    if (run.kind === 'demo') { if (run.beat) this.editor.render(false); else { this.awake(false); this.render(); } return; }
    const { R } = run, l = this.lesson, ex = this.ex, look = (guess, wide) => { const lag = findLag(R.mine, run.hits, guess, wide); return { lag, g: grade(R, run.hits, { lag }) }; };
    let best = look(run.wide ? 0 : run.lag, run.wide);
    // other headphones or another way out of the sound: the delay kept no longer explains what is played
    if (!run.wide && best.g.pct < 0.5 && run.hits.length > R.mine.length / 2) { const again = look(0, true); if (again.g.pct > best.g.pct + 0.2) best = again; }
    const g = best.g, was = this.now, today = dayOf(), pass = g.hits && g.pct >= PASS;
    if (run.src === 'kit' && g.ok >= 8 && g.pct >= 0.5) this.s.lag = Math.round(best.lag * 1000) / 1000;
    if (g.hits) this.s.days[today] = Math.round((this.s.days[today] || 0) + R.length + run.lead);
    const { state, say } = ex === 'parts' ? advance(l, was, g) : advanceEx(l, ex, was, g);
    if (ex === 'parts') { if (g.hits && (say === 'done' || (was.done && (was.step === 'band' || was.step === 'all')))) this.s.log[l.id] = record(this.s.log[l.id], g.pct, today); this.s.lessons[l.id] = state; } else this.s.exs[l.id][ex] = state;
    const over = this.daily && g.hits ? this.blockDone(pass) : false;
    this.result = { g, say, tip: advice(g), ex, bpm: R.bpm, over, end: over && !this.daily }; this.save();
    if (!this.o.auto || say === 'silent' || this.result.end || (say === 'done' && !this.daily)) this.awake(false);
    else if (over) this.pause(PAUSE_MS, () => { this.block(this.queued); this.result = null; this.pause(INTRO_MS, () => this.play()); this.render(); }); else this.pause(PAUSE_MS, () => this.play());
    this.render();
  }

  // ---- drawing
  /** A hand or a foot, in words; both change sides for a left-handed player. */
  limb(p) {
    const l = this.lesson, tom = p === 'tom1' || p === 'tom2' || p === 'floor'; let x = p === 'kick' ? 'right foot' : p === 'pedal' ? 'left foot' : l.bars?.[0].H || (tom && l.fill !== undefined) || p === 'tom1' || p === 'tom2' || (p === 'hihat' && BOTH.has(l.id)) || (p === 'snare' && !l.band) ? 'both hands' : p === 'snare' || p === 'rim' ? 'left hand' : 'right hand';
    if (this.o.lefty) x = x.replace(/right|left/, w => (w === 'left' ? 'right' : 'left')); return x;
  }
  render() {
    const l = this.lesson, ex = this.ex, s = this.now, run = this.run, o = this.o, x = exerciseOf(l, ex), editing = this.editor.open, score = run && !run.beat ? run.score : this.score;
    this.sc = score; this.idle = roundOf(score, s.bpm); this.asked = new Set(this.idle.mine.map(n => n.p)); const has = new Set([...this.idle.mine, ...this.idle.rest].map(n => n.p)); if (ex === 'solo') for (const p of ['crash', 'tom1', 'tom2', 'floor', 'snare', 'kick']) has.add(p);
    this.lanes = PIECES.filter(p => laneOf(p) === p && PIECES.some(q => laneOf(q) === p && has.has(q)));
    this.q('left').hidden = editing; this.q('edit').hidden = !editing;
    const name = this.q('name'); name.textContent = l.name; name.toggleAttribute('data-i18n-skip', !!l.own); this.q('tip').textContent = l.tip || x.tip; this.q('bpm').textContent = s.bpm; this.renderWhere();
    this.q('what').textContent = ex === 'parts' ? this.step.name : x.name; this.q('exname').textContent = x.name;
    for (const role of ['click', 'rest', 'auto', 'lefty']) this.q(role).checked = !!o[role]; for (const role of ['band', 'key']) this.q(role).value = o[role];
    this.q('copy').hidden = editing || !gridOf(l); this.q('copy').textContent = l.own ? 'Edit' : 'Change beat';
    this.q('view').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === o.view)));
    this.q('exs').hidden = exercisesOf(l).length < 2; this.q('exs').innerHTML = exercisesOf(l).map(e => `<button type="button" data-ex="${e.id}" aria-pressed="${e.id === ex}" title="${e.tip}">${e.name}</button>`).join('');
    if (ex === 'parts') {
      const steps = [...stepsOf(l)]; if (s.step === 'spot') steps.splice(-1, 0, this.step);
      this.q('steps').innerHTML = steps.map((t, i) => `<button type="button" data-step="${t.id}" class="${s.passed.includes(t.id) ? 'ok' : ''}" aria-pressed="${t.id === s.step}"><i data-i18n-skip>${s.passed.includes(t.id) ? '✓' : i + 1}</i><span>${t.name}</span></button>`).join('');
    } else this.q('steps').innerHTML = `<p>${x.tip}</p>${s.best ? `<b>${`Best: ${s.best} bpm`}</b>` : ''}`;
    this.q('pads').innerHTML = this.lanes.map(p => {
      const ps = PIECES.filter(q => laneOf(q) === p && has.has(q)), list = ps.length ? ps : [p]; if (list.length > 1) list.sort((a, b) => (a === p ? -1 : b === p ? 1 : 0));
      return `<div>${list.map(q => { const mine = this.asked.has(q) || ex === 'solo'; return `<button type="button" data-piece="${q}" class="${mine ? '' : 'off'}" style="--c:${COLOR[q]}" title="Key: ${KEYNAME[q]}"><b>${NAME[q]}</b>${list.length > 1 ? '' : `<small>${!mine ? 'not yet' : q === 'pedal' ? 'closes the hi-hat' : this.limb(q)}</small>`}</button>`; }).join('')}</div>`; }).join('');
    const go = this.q('go'), on = run?.kind === 'round' || !!this.wait; go.textContent = on ? 'Stop' : 'Start'; go.classList.toggle('stop', on);
    this.q('hear').textContent = run?.kind === 'demo' ? 'Stop' : 'Listen'; this.q('teachgo').setAttribute('aria-pressed', String(!!this.teach));
    this.root.classList.toggle('editing', editing); this.root.classList.toggle('playing', !editing && (!!run || !!this.wait));   // while playing the tape takes the room of what is not used (rig.css)
    this.renderKit(); this.renderSay(); this.renderSide(); this.draw();
  }
  /** Where the lesson is: "3 of 10" of its subject, or the block of today's practice; and what the button beside it opens. */
  renderWhere() {
    const l = this.lesson, d = this.daily ? this.s.day : null, tk = TRACKS.find(x => x.id === trackOf(l.id)), n = tk ? tk.lessons.findIndex(x => x.id === l.id) + 1 : 0;
    this.q('where').innerHTML = d ? `<span>${d.plan[d.i].why}</span> · <span>${`block ${d.i + 1} of ${d.plan.length}`}</span>` : tk ? `<span>${tk.name}</span> · <span>${`lesson ${n} of ${tk.lessons.length}`}</span>` : '<span>My beats</span>';
    this.q('sidego').textContent = this.mode === 'today' ? "Today's blocks" : this.mode === 'beats' ? 'List' : 'All lessons';
  }
  renderKit() {
    const list = this.kit.list().filter(i => !NOT_DRUMS.test(i.name)), port = this.kit.port, sel = this.q('input');
    sel.replaceChildren(...list.map(i => new Option(i.name || i.id, i.id))); if (port) sel.value = port.id;
    this.q('inwrap').hidden = !port; this.q('connect').hidden = !!port; this.q('teachgo').hidden = !port; this.renderHeard();
    if (!this.run && !this.wait && !this.result) this.renderSay();
  }
  renderHeard() {
    const x = this.last, h = this.q('heard');
    h.innerHTML = PIECES.includes(x?.p) ? `<i style="background:${COLOR[x.p]}"></i><span>${NAME[x.p]}</span>` : '';
  }
  renderSay() {
    const box = this.q('say'), r = this.result; box.classList.toggle('waiting', !!this.wait); if (this.wait) box.style.setProperty('--pause', `${this.wait.ms}ms`);
    if (this.teach) {
      box.innerHTML = `<div><strong>Hit ${TEACH[this.teach.i][1]}</strong><p>One stroke. If your kit does not have it, skip it.</p></div><span class="dracts"><button type="button" class="btn ghost small" data-act="skip">Skip</button><button type="button" class="btn ghost small" data-act="end">Close</button>${Object.keys(this.s.map).length ? '<button type="button" class="btn ghost small" data-act="forget">Forget my pads</button>' : ''}</span>`;
      return;
    }
    if (this.run?.kind === 'demo') { box.innerHTML = '<div><strong>Listen and count</strong><p>Follow the strokes on the tape and count along.</p></div>'; return; }
    if (this.run) { box.innerHTML = `<div><strong>After the count, in you go</strong><p>${this.sc.band ? 'No click now: you keep the time for the band.' : DOING[this.ex]}</p></div>`; return; }
    const l = this.lesson, block = this.daily ? this.s.day.plan[this.s.day.i] : null, hint = this.kit.port ? 'Four strokes on the snare start the round.' : 'Plug the kit into the USB and connect it; without a kit, tap the pads beside the tape.';
    if (!r) {
      box.innerHTML = this.wait && block ? `<div><strong>${block.why}</strong><p>${l.tip}</p></div>`
        : `<div><strong>${this.sc.band ? 'With the band' : hint}</strong><p>${l.tip || exerciseOf(l, this.ex).tip}</p></div>`;
      return;
    }
    const { g, say, tip } = r, s = this.now, next = nextLesson(l.id), pct = g.hits ? `<b class="drpct ${g.pct >= PASS ? 'ok' : ''}" data-i18n-skip>${Math.round(g.pct * 100)}<small>%</small></b>` : '';
    if (r.end) { const d = this.s.day, min = Math.round((this.s.days[dayOf()] || 0) / 60); box.innerHTML = `${pct}<div><strong>Today's practice is done!</strong><p>${`${d.res.filter(Boolean).length} of ${d.plan.length} blocks came out, ${min} min today.`}</p></div>`; return; }
    const head = { silent: 'I heard nothing', done: 'Lesson learned!', again: 'Almost', slower: 'A little slower', spot: 'Only the hard spot', top: 'That was your speed' }[say] || 'It came out!';
    const then = { silent: 'Hit a pad and see its name light up beside the tape.', done: 'It comes back tomorrow, so it stays with you.', again: 'Once more, at the same tempo.', slower: `Now at ${s.bpm} bpm. Slow and right first.`, spot: `Just these two beats, at ${s.bpm} bpm.`,
      faster: `Now at ${s.bpm} bpm.`, back: `The whole beat again, at ${s.bpm} bpm.`, new: 'That is the tempo of the lesson: once more, or try another exercise.', top: `You got to ${s.best} bpm. Again from ${s.bpm}.` }[say];
    const to = r.over ? this.s.day.plan[this.queued] : null, goes = to ? `<p><span>Next:</span> <b>${to.why}</b> · <span>${lessonOf(to.lesson).name}</span></p>` : say === 'step' ? `<p><span>Next:</span> <b>${this.step.name}</b></p>` : `<p>${then}</p>`;
    box.innerHTML = `${pct}<div><strong>${head}</strong>${goes}${this.tipHtml(tip, r)}</div>${say === 'done' && next && !this.daily ? `<span class="dracts"><button type="button" class="btn primary small" data-act="next" data-lesson="${next.id}">Next lesson</button></span>` : ''}`;
  }
  tipHtml(t, r) {
    if (r.ex === 'solo' && r.g.hits && !r.g.free.length) return '<p class="drtip">The free bars were silent: play anything in them.</p>';
    if (!t || t.id === 'silent') return '';
    const at = tick => { const w = placeOf(tick, this.sc.step?.id === 'spot' ? undefined : this.sc.meter); return w.on ? `on beat ${w.on}` : w.between ? `between ${w.between[0]} and ${w.between[1]}` : w.after ? `just after beat ${w.after}` : `just before beat ${w.before}`; };
    const text = { wrong: () => `It was ${THE[t.want]} and you hit ${THE[t.got] || 'another pad'}: ${t.times} times.`, spot: () => `Where it trips: ${THE[t.p]} (${this.limb(t.p)}), ${at(t.t)}. ${t.bad} of ${t.n} got away.`, extra: () => `${t.times} strokes too many: play only what comes to the line.`,
      rush: () => `You sped up: ${t.ms} ms ahead by the end. Lean on the click.`, drag: () => `You slowed down: ${t.ms} ms behind by the end. Lean on the click.`, flat: () => 'Loud and soft came out nearly the same: lower the stick for the soft ones.', open: () => `The hi-hat stayed closed ${t.times} of ${t.n} times: let the left foot up.`,
      limb: () => (t.ms > 0 ? `Notice: ${THE[t.p]} comes ${t.ms} ms after the rest.` : `Notice: ${THE[t.p]} comes ${-t.ms} ms before the rest.`) }[t.id]();
    return `<p class="drtip">${esc(text)}</p>`;
  }

  // ---- the right side: the tracks, a track's lessons, today's practice or the player's own beats
  side(e) {
    const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
    if (d.track) { this.track = d.track; this.page = 0; this.renderSide(); } else if ('back' in d) { this.track = null; this.closeEditor(false); this.render(); } else if (d.lesson) { this.openPop(null); this.choose(() => this.goTo(d.lesson)); } else if ('day' in d) this.hooks.go?.('learn/today'); else if ('fresh' in d) { this.openPop(null); this.openEditor(); }
    else if (d.page) { this.page += Number(d.page); this.renderSide(); } else if ('leave' in d) this.hooks.go?.('learn/drums'); else if (d.block) { this.stop(false); this.result = null; this.daily = true; this.openPop(null); this.block(Number(d.block)); }
    else if ('surprise' in d) { const x = surprise(this.s, Math.random); this.openPop(null); this.choose(() => { this.goTo(x.lesson, x.ex); this.track = null; }); }
  }
  renderSide() {
    const today = dayOf(), s = this.s, box = this.q('side'), min = Math.round((s.days[today] || 0) / 60), row = streak(s.days, today), done = ls => ls.filter(l => s.lessons[l.id]?.done).length, t = this.track;
    const top = (name, more = '') => `<div class="drback"><button type="button" data-back aria-label="All tracks" title="All tracks">‹</button><b>${name}</b>${more}</div>`;
    if (t === 'day' && this.daily) {
      const d = s.day; box.innerHTML = `${top("Today's practice")}<div class="drlist day">${d.plan.map((b, i) => `<button type="button" data-block="${i}" class="${d.res[i] ? 'ok' : ''}" aria-pressed="${i === d.i}"><i data-i18n-skip>${d.res[i] ? '✓' : i + 1}</i><span><b>${b.why}</b><small>${lessonOf(b.lesson).name}</small></span></button>`).join('')}</div><button type="button" class="btn ghost small" data-leave>Leave today's practice</button>`; return;
    }
    if (t === 'mine') {
      const pages = Math.max(1, Math.ceil(s.mine.length / PAGE)); this.page = Math.max(0, Math.min(pages - 1, this.page)); const list = s.mine.slice(this.page * PAGE, (this.page + 1) * PAGE);
      box.innerHTML = `${top('My beats')}<div class="drlist">${list.map(l => this.lessonButton(l, '♪')).join('') || '<p>Write a beat on the grid and practise it like any lesson. You can also start from a lesson: "Change beat".</p>'}</div>
        ${pages > 1 ? `<div class="drpages"><button type="button" data-page="-1" ${this.page ? '' : 'disabled'} aria-label="Previous">‹</button><span data-i18n-skip>${this.page + 1} / ${pages}</span><button type="button" data-page="1" ${this.page < pages - 1 ? '' : 'disabled'} aria-label="Next">›</button></div>` : ''}<button type="button" class="btn primary small" data-fresh>New beat</button>`; return;
    }
    const tk = TRACKS.find(x => x.id === t); if (tk) { box.innerHTML = `${top(tk.name, `<small data-i18n-skip>${done(tk.lessons)}/${tk.lessons.length}</small>`)}<div class="drlist">${tk.lessons.map((l, i) => this.lessonButton(l, i + 1)).join('')}</div>`; return; }
    const cur = trackOf(this.lesson.id), d = s.day?.d === today && s.daily !== today && (s.day.i || s.day.rounds) ? s.day : null;
    box.innerHTML = `<div class="drtoday"><b>${LESSONS.length} lessons</b><span>${`${done(LESSONS)} learned`}</span>${min ? `<span>${min} min today</span>` : ''}${row > 1 ? `<span>${row} days in a row</span>` : ''}</div>
      <button type="button" class="drday" data-day><b>Today's practice</b><small>${s.daily === today ? 'Done today' : d ? `Go on: block ${d.i + 1} of ${d.plan.length}` : '10 to 15 minutes, chosen for you'}</small></button>
      <div class="drtracks">${TRACKS.map(x => `<button type="button" data-track="${x.id}" class="${x.id === cur ? 'cur' : ''}" style="--far:${Math.round(done(x.lessons) / x.lessons.length * 100)}%"><span>${x.name}</span><small data-i18n-skip>${done(x.lessons)}/${x.lessons.length}</small></button>`).join('')}
        <button type="button" data-track="mine" class="own${cur === 'mine' ? ' cur' : ''}"><span>My beats</span><small data-i18n-skip>${s.mine.length || '+'}</small></button><button type="button" data-surprise class="own"><span>Surprise me</span><small data-i18n-skip>?</small></button></div>`;
  }
  lessonButton(l, n) {
    const s = this.s.lessons[l.id], due = this.s.log[l.id] && stateOf(this.s.log[l.id], dayOf()) === 'due', far = !s ? 0 : s.done ? 1 : (s.passed.length + (s.step === 'all' || s.step === 'spot' ? Math.max(0, (Math.max(s.bpm, s.back || 0) - l.bpm[0]) / (l.bpm[1] - l.bpm[0])) : 0)) / stepsOf(l).length;
    return `<button type="button" data-lesson="${l.id}" class="${s?.done ? 'ok' : ''}${due ? ' due' : ''}" aria-pressed="${l.id === this.s.lesson}" style="--far:${Math.round(Math.min(1, far) * 100)}%"><i data-i18n-skip>${s?.done ? '✓' : n}</i><span${l.own ? ' data-i18n-skip' : ''}>${esc(l.name)}</span>${due ? '<small>today</small>' : l.own ? '' : `<em class="drlevel">${dots(l.level)}</em>`}</button>`;
  }

  /** The strokes: on the tape they come to the line; on the bar the line goes through them. Drawn at the size it has. */
  draw() {
    const cv = this.q('tape'), stage = this.q('stage'), w = cv.clientWidth, h = stage.clientHeight; if (!w || !h || !cv.getContext || !this.lanes) return;
    const k = Math.min(2, globalThis.devicePixelRatio || 1); if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
    const c = cv.getContext('2d'), run = this.run, lanes = this.lanes, lh = (h - HEAD) / lanes.length; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h);
    const R = run?.R || this.idle, { n: per, u } = R.meter, barS = R.barS, uS = u * R.tickS, tick = this.clock(), now = run ? (tick ?? -run.lead) : 0, score = R.score;
    const bar = this.o.view === 'bar', page = Math.max(0, Math.min(R.bars - 1, Math.floor(now / barS))), left = 26, beatW = bar ? (w - left - 14) / (per * u / TPB) : Math.max(64, Math.min(170, w / 6.5)), nowX = Math.max(44, w * 0.16), uW = beatW * u / TPB;
    const X = bar ? t => left + (t - page * barS) / R.beatS * beatW : t => nowX + (t - now) / R.beatS * beatW, y = p => HEAD + lh * (lanes.indexOf(laneOf(p)) + 0.5);
    const seen = t => { const x = X(t); return x > -30 && x < w + 30; };
    // lanes, bars and counts, with the numbers above
    const nowMs = performance.now(); lanes.forEach((p, i) => { c.fillStyle = i % 2 ? '#ffffff05' : '#ffffff0b'; c.fillRect(0, HEAD + i * lh, w, lh); const age = nowMs - (this.flash[p] || -1e9); if (age < 160) { c.globalAlpha = 0.28 * (1 - age / 160); c.fillStyle = COLOR[p]; c.fillRect(0, HEAD + i * lh, w, lh); c.globalAlpha = 1; } });
    if (!R.tight) {
      const every = [...R.mine, ...R.rest]; R.third = every.some(n => n.t % 3); R.half = every.some(n => n.t % u); R.tight = 1; const last = {};   // the closest two strokes of one lane, in beats
      for (const n of [...every].sort((a, b) => a.at - b.at)) { const p = laneOf(n.p), d = (n.at - (last[p] ?? -9)) / R.beatS; if (d > 0.01) R.tight = Math.min(R.tight, d); last[p] = n.at; }
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    // bars that are not simply the player's: heard, free, or without the click
    if (run?.kind !== 'demo') score.bars.forEach((b, i) => {
      if (i >= R.bars || (bar && i !== page) || (b.who === 'you' && (score.ex !== 'echo') && (score.ex !== 'dark' || b.click))) return; const x = X(i * barS), x2 = X((i + 1) * barS); if (x2 < 0 || x > w) return;
      c.fillStyle = b.who === 'page' ? '#ffcf3f14' : b.who === 'free' ? '#3cf0b41c' : score.ex === 'echo' ? '#3fc7ff14' : '#ffffff10'; c.fillRect(x, HEAD, x2 - x, h);
      c.font = `800 ${Math.max(13, Math.min(22, (lh - 2 * Math.min(lh * 0.36, 21)) * 0.75))}px ${this.font()}`; c.fillStyle = '#ffffffb0'; c.fillText(tr(b.who === 'page' ? 'Listen' : b.who === 'free' ? 'Yours' : score.ex === 'echo' ? 'Your turn' : 'No click'), Math.min(Math.max((x + x2) / 2, 60), w - 60), HEAD + lh * (lanes.length > 1 ? 1 : 0.24));   // between two lanes, where no stroke is drawn
    });
    const lead = run?.lead ? Math.round(run.lead / uS) : 0, from = bar ? page * per : Math.max(-lead, Math.floor(now / uS - nowX / uW) - 1), to = bar ? (page + 1) * per : Math.min(R.bars * per, Math.ceil(now / uS + (w - nowX) / uW) + 1);
    const part = score.step?.from;   // the hard spot keeps the numbers its two beats have in the bar
    for (let b = from; b <= to; b++) {
      const x = X(b * uS), n = part === undefined || b < 0 ? ((b % per) + per) % per + 1 : part + b % 2 + 1, one = part === undefined ? n === 1 : b % 2 === 0; c.fillStyle = one ? '#ffffff55' : '#ffffff1c'; c.fillRect(x - (one ? 1 : 0.5), HEAD - 4, one ? 2 : 1, h); if (b === to) break;
      c.font = `800 ${one ? 17 : 15}px ${this.font()}`; c.fillStyle = b < 0 ? '#ffffff80' : one ? '#ffcf3f' : '#ffffffd0'; c.fillText(String(n), x, HEAD / 2 - 1);
      if (R.half && u === TPB) { c.fillStyle = '#ffffff55'; for (const f of R.third ? [1 / 3, 2 / 3] : [0.5]) { c.beginPath(); c.arc(x + f * beatW, HEAD / 2, 2, 0, 7); c.fill(); } }
    }
    // the strokes, answered as they are played
    if (run?.kind === 'round' && now > 0 && (!run.live || nowMs - run.liveAt > 90)) { run.live = grade(R, run.hits, { lag: run.lag, upTo: now - run.lag }); run.liveAt = nowMs; }
    const live = run?.live?.notes, rad = Math.max(6, Math.min(lh * 0.36, 21, R.tight * beatW * 0.44)), demo = run?.kind === 'demo';
    for (const n of R.rest) if (n.show && seen(n.at)) this.stroke(c, X(n.at), y(n.p), rad * 0.62, n, 'rest', this.o.rest ? 0.42 : 0.16);
    for (const n of R.mine) if (seen(n.at)) {
      const a = live?.[n.i]; if (!n.show && !demo && !a?.state) continue;
      const x = X(n.at), hot = demo && now >= n.at - 0.02 && now < n.at + 0.12; this.stroke(c, x, y(n.p), hot ? rad * 1.25 : rad, n, a?.state || 'next', 1);
      if (a?.err !== null && a?.err !== undefined) { c.fillStyle = '#fff'; c.fillRect(x + a.err / R.beatS * beatW - 1.5, y(n.p) - rad - 5, 3, rad * 2 + 10); }   // where it was hit
    }
    for (const f of run?.live?.free || []) if (seen(f.at) && lanes.includes(laneOf(f.p))) this.stroke(c, X(f.at), y(f.p), rad * 0.8, { p: f.p, v: 'x' }, 'next', 0.9);
    if (run) { const x = bar ? X(now) : nowX; if (!bar || now >= 0) { c.fillStyle = '#fff'; c.fillRect(x - 1.5, HEAD - 6, 3, h); c.beginPath(); c.moveTo(x - 7, HEAD - 12); c.lineTo(x + 7, HEAD - 12); c.lineTo(x, HEAD - 2); c.fill(); } } else if (!bar) { c.fillStyle = '#ffffff66'; c.fillRect(nowX - 1.5, HEAD - 6, 3, h); }
    if (run?.kind === 'round' && now < 0 && lead) { const n = Math.floor(now / uS + lead) % per + 1; c.font = `900 ${Math.min(150, h * 0.62)}px ${this.font()}`; c.fillStyle = '#ffffffd8'; c.fillText(String(n), w * 0.55, HEAD + (h - HEAD) / 2); }
  }
  font() { return (this.face ||= getComputedStyle(this.root).getPropertyValue('--head').trim() || 'sans-serif'); }
  /** One stroke: a cross for the cymbals and the hi-hat, as on a drum score (with a ring when it is open), a cross in a ring
   *  for the rim and a disc for the drums, with the hand in it. Loud ones are bigger, under a >; soft ones small. */
  stroke(c, x, y, size, n, state, alpha) {
    const p = n.p, loud = n.v === 'X', r = size * (loud ? 1.08 : n.v === 'g' ? 0.62 : 1), cross = CROSS.includes(p), bad = state === 'miss' || state === 'wrong', ok = state === 'on' || state === 'early' || state === 'late', col = ok ? '#3cf0b4' : state === 'far' ? '#ff9a3c' : bad ? '#ff4d57' : COLOR[p];
    c.globalAlpha = alpha; c.lineWidth = Math.max(n.v === 'g' ? 2 : 3, r * 0.3); c.lineCap = 'round'; c.strokeStyle = col; c.fillStyle = col;
    const x4 = d => { c.beginPath(); c.moveTo(x - d, y - d); c.lineTo(x + d, y + d); c.moveTo(x + d, y - d); c.lineTo(x - d, y + d); if (bad) { c.globalAlpha = alpha * 0.75; c.lineWidth = Math.max(2, r * 0.16); } c.stroke(); };
    if (cross) { x4(r * (p === 'openhat' ? 0.42 : p === 'pedal' ? 0.5 : 0.68)); if (p === 'openhat') { c.lineWidth = Math.max(2, r * 0.18); c.beginPath(); c.arc(x, y, r * 0.92, 0, 7); c.stroke(); } } else if (p === 'rim') { x4(r * 0.4); c.lineWidth = Math.max(2, r * 0.18); c.beginPath(); c.arc(x, y, r * 0.86, 0, 7); c.stroke(); } else {
      c.beginPath(); c.arc(x, y, r * 0.88, 0, 7);
      if (bad) { c.lineWidth = Math.max(2, r * 0.16); c.setLineDash([4, 3]); c.stroke(); c.setLineDash([]); } else c.fill();
    }
    if (loud && state !== 'rest') { const top = y - r - 3; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 4.5, top - 4); c.lineTo(x + 4.5, top - 0.5); c.lineTo(x - 4.5, top + 3); c.stroke(); }
    if (n.hand && r >= 8) { const hand = (n.hand === 'R') !== !!this.o.lefty ? 'Right (hand)' : 'Left (hand)'; c.font = `900 ${Math.max(12, Math.round(r * 1.05))}px ${this.font()}`; c.fillStyle = bad ? '#ffffffc0' : '#0b1320'; c.fillText(tr(hand).charAt(0), x, y + 0.5); }
    c.globalAlpha = 1;
  }
}
/** The small windows, each with the button that opens it. */
const POPS = { ex: 'exgo', side: 'sidego', opts: 'optgo' };
/** The difficulty, 1 to 5, as dots. */
const dots = n => Array.from({ length: 5 }, (_, i) => `<u class="${i < n ? 'on' : ''}"></u>`).join('');
