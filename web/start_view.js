// The first page of the site, drawn: five things to do and, inside each one, one step at a time with a single instruction
// at the top, the drawing in the middle and few buttons below. The band and the drums are the site's own sound (sound.js),
// so Improvise, Drums and Compose need neither the GP-5 nor the microphone; Looper is the Play page's own engine and Tones
// the presets of the pedal. Everything else is in the full site, one touch away. The music itself is in start.js.
import { TASKS, taskOf, PROGS, MOST, SLOW, FAST, cleanStart, progression, degrees, palette, pentaOf, boxes, target, order, lapsFor, GROOVES, PARTS, grooveSteps, gridOf, partOf, cellAt, ball, pageOf } from './start.js?v=1.14.0';
import { BEATS } from './looper_view.js?v=1.14.0';
import { arrange, compOf } from './rhythm.js?v=1.14.0';
import { voicings, chordEvents } from './keys.js?v=1.14.0';
import { drumHits } from './train.js?v=1.14.0';
import { keyName } from './harmony.js?v=1.14.0';

const KEY = 'terror.start', BAND = 0.55, STRINGS = ['E', 'A', 'D', 'G', 'B', 'E'];
const FUNC = { T: 'Tonic', S: 'Subdominant', D: 'Dominant' }, FIELD = { major: 'Major', minor: 'Minor' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const own = s => `<span data-i18n-skip>${esc(s)}</span>`;        // names of notes and chords, and what the user named: never translated
const put = (el, text) => { if (el && el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; } };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

const STEPS = 4;
/** What the looper's button says, state by state: the instruction, the line under it, the button. {n}: a number of the state. */
export const BALL = {
  off: ['Start with the audio', 'The looper records the sound of the GP-5 through the USB cable.', 'Turn the audio on'],
  asleep: ['Audio ready', 'Touch the button to start the sound.', 'Start'],
  empty: ['Record the base', b => (b.n ? `Count-in of ${b.n} clicks: come in on beat 1.` : 'The recording starts as soon as you press.'), 'Record'],
  count: ['Count-in', 'The recording starts on beat 1.', b => String(b.n)],
  base: ['Recording the base', b => (b.n ? `The loop closes by itself after ${b.n} bars.` : 'Close the loop at the end of the last bar.'), 'Close the loop'],
  arm: ['Waiting for the bar', 'The layer starts on the next bar.', 'Cancel'],
  layer: ['Recording a layer', 'The new layer comes in together with the base.', 'Close the layer'],
  play: ['Loop playing', 'Improvise over it or record one more layer.', 'Overdub'],
  stop: ['Loop stopped', 'Play it again, or clear it to record another one.', 'Play'],
};

export class StartView {
  /**
   * hooks: sound (sound.js), go(route), ask(title, text, ok), looper { view: () => { state, on, asleep, tempo }, wake(), send(m),
   * bpm(v), now() (looper_view.js loopNow), stop() }, tones { view: () => { on, busy, connecting, current, list [{ i, name }] }, load(i), connect() }.
   */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.s = cleanStart(read()); this.on = false; this.task = null; this.step = 0; this.page = 0;
    this.run = null; this.bar = -1; this.look = 0;               // the bar playing (-1: stopped) and the one to start from
    root.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && !b.disabled) this.press(b); });
    this.box = document.createElement('dialog'); this.box.className = 'smpdlg'; document.body.append(this.box);
    this.box.addEventListener('click', e => { if (e.target === this.box) return this.box.close(); const b = e.target.closest?.('button'); if (b) this.press(b); });
  }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private mode */ } }
  // ---- coming and going
  enter(task) {
    if (this.on && task === this.task) return this.paint();
    this.leave(); this.on = true; this.task = task; this.step = 0; this.look = 0; this.render();
  }
  leave() { this.halt(); this.on = false; if (this.box.open) this.box.close(); }
  /** The progression on the page: the one chosen to improvise over, or the one being made in Compose. */
  music() { return progression(this.s, this.task === 'compose' ? 'mine' : this.s.prog); }
  // ---- sound
  halt() { const r = this.run; this.run = null; this.bar = -1; clearTimeout(this.later); if (r) { r.seq?.stop(); cancelAnimationFrame(r.frame); } }
  /** The band (or the drums of this step) from bar `from`, going round for about ten minutes. */
  play(from = 0) {
    const { sound, looper } = this.hooks, bpm = this.s.bpm, beatS = 60 / bpm; if (!sound) return;
    this.halt(); if (looper.now().on) looper.stop(); sound.stopAll();
    const R = this.run = { seq: null, frame: 0 }, onEnd = () => { if (this.run === R) { this.halt(); this.render(); } };
    if (this.task === 'drums') {
      const bars = lapsFor(1, bpm), beat = BEATS[this.s.groove], cells = gridOf(beat).cells, swing = beat.swing || 0.5;
      R.seq = sound.sequence({ chunks: [], length: bars * 4 * beatS, hits: drumHits(partOf(beat, PARTS[this.step]), bars, beatS) }, { onEnd });
      const follow = () => {
        if (this.run !== R) return; R.frame = requestAnimationFrame(follow);
        const c = R.seq.ctx, t = c ? c.currentTime - R.seq.t0 - (c.outputLatency || 0) : -1; this.cell(t < 0 ? -1 : cellAt(t / beatS % 4, cells, swing));
      };
      follow();
    } else {
      const { prog, chords } = this.music(), n = chords.length; if (!n) { this.run = null; return; }
      const vo = voicings(chords), turn = order(n, from % n, 1), laps = lapsFor(n, bpm);
      const m = arrange({ slots: turn.map((_, i) => ({ i, start: 4 * i, beats: 4 })), voicings: turn.map(i => vo[i]), comp: compOf(prog.comp), bpm });
      const chunks = [], marks = [];                               // every lap is the same music, so each bar is only rendered once
      for (let l = 0; l < laps; l++) {
        for (const c of m.chunks) chunks.push({ at: c.at + l * m.length, events: c.events.map(e => ({ ...e, gain: (e.gain ?? 1) * BAND })) });
        turn.forEach((i, k) => marks.push({ at: l * m.length + k * 4 * beatS, i }));
      }
      R.seq = sound.sequence({ chunks, marks, length: laps * m.length, hits: drumHits(BEATS[prog.beat], n * laps, beatS) },
        { onMark: i => { if (this.run === R) { this.bar = i; this.paint(); } }, onEnd });
    }
    this.playing();
  }
  /** The same thing goes on after something changed: from the bar it was on. */
  again(from = Math.max(0, this.bar)) { if (this.run) this.play(from); }
  toggle() { if (this.run) { this.halt(); this.playing(); this.paint(); } else this.play(this.look); }
  playing() { const b = this.q('play'); if (!b) return; b.setAttribute('aria-pressed', String(!!this.run)); put(b.querySelector('b'), this.run ? '■' : '▶'); put(b.querySelector('span'), this.run ? 'Stop' : 'Play'); }
  cell(at) { if (this.at === at) return; this.at = at; for (const e of this.root.querySelectorAll('.smpcell')) e.classList.toggle('now', +e.dataset.cell === at && !e.classList.contains('off')); }
  // ---- what is pressed
  press(b) {
    const d = b.dataset, s = this.s, was = d.do;
    if (d.look) { this.look = +d.look; if (this.run) this.play(this.look); else this.paint(); return; }
    if (d.prog) { s.prog = d.prog; this.look = 0; return this.chosen(); }
    if (d.key) { if (this.task === 'compose' || s.prog === 'mine') s.mine.tonic = +d.key; else s.keys[s.prog] = +d.key; return this.chosen(); }
    if (d.field) { s.mine.field = d.field; this.save(); this.keys(); return this.changed(); }
    if (d.groove) { s.groove = d.groove; return this.chosen(); }
    if (d.add) { const i = +d.add; s.mine.bars.push(i); this.save(); const on = !!this.run; this.changed(); if (!on) this.hear(palette(s.mine)[i]); return; }
    if (d.load) return void this.hooks.tones.load(+d.load);
    const act = {
      play: () => this.toggle(), slower: () => this.speed(-5), faster: () => this.speed(5), back: () => this.move(-1), next: () => this.move(1),
      prog: () => this.progs(), groove: () => this.grooves(), key: () => this.keys(), close: () => this.box.close(),
      last: () => { s.mine.bars.pop(); if (!s.mine.bars.length) this.halt(); if (s.mine.bars.length < 2 && s.prog === 'mine') s.prog = 'pop'; this.look = 0; this.save(); this.changed(); },
      over: () => { s.prog = 'mine'; this.save(); this.hooks.go('start/improvise'); },
      ball: () => this.ball(), halt: () => this.hooks.looper.stop(), undo: () => this.hooks.looper.send({ cmd: 'undo' }),
      clear: async () => { if (await this.hooks.ask('Clear the loop?', 'The base and every layer over it are erased.', 'Clear')) this.hooks.looper.send({ cmd: 'clearAll' }); },
      connect: () => this.hooks.tones.connect(), before: () => { this.page--; this.paint(); }, after: () => { this.page++; this.paint(); },
    }[was];
    act?.();
  }
  /** Something was chosen in the dialog. */
  chosen() { this.box.close(); this.save(); const on = !!this.run; if (on) this.halt(); this.render(); if (on) this.play(this.look); }
  changed() { this.render(); if (this.run) this.again(Math.min(Math.max(0, this.bar), this.s.mine.bars.length - 1)); }
  move(by) {
    const to = this.step + by, last = this.task === 'drums' ? PARTS.length : STEPS; if (to >= last) return this.hooks.go('start');
    this.step = Math.max(0, to); this.render(); if (this.run && this.task === 'drums') this.play();      // the band goes on: only what is shown over it changes
  }
  speed(by) {
    if (this.task === 'looper') { const v = this.hooks.looper.view(); this.hooks.looper.bpm(Math.max(SLOW, Math.min(FAST, Math.round(v.tempo.bpm) + by))); return this.paint(); }
    this.s.bpm = Math.max(SLOW, Math.min(FAST, this.s.bpm + by)); this.save(); put(this.q('bpm'), String(this.s.bpm));
    if (this.run) { clearTimeout(this.later); this.later = setTimeout(() => this.again(), 300); }
  }
  hear(chord) { const { sound } = this.hooks; sound?.stopAll(); sound?.play(chordEvents(voicings([chord])[0], 0, 1.2, BAND)); }
  ball() { const v = this.hooks.looper.view(), b = ball(v.state, v); if (b.cmd === 'audio') this.hooks.looper.wake(); else this.hooks.looper.send({ cmd: b.cmd }); }
  // ---- the dialogs
  open(html) { this.box.innerHTML = html; if (!this.box.open) this.box.showModal(); }
  tonics(field, tonic) { return `<div class="smpkeys" role="group" aria-label="Key">${Array.from({ length: 12 }, (_, k) => `<button type="button" data-key="${k}" aria-pressed="${k === tonic}" data-i18n-skip>${keyName(k, field)}${field === 'minor' ? 'm' : ''}</button>`).join('')}</div>`; }
  progs() {
    const now = this.music(), list = [...PROGS.map(p => p.id), ...(this.s.mine.bars.length > 1 ? ['mine'] : [])].map(id => progression(this.s, id));
    this.open(`<h2>Progression</h2><div class="smplist">${list.map(p => `<button type="button" data-prog="${p.prog.id}" aria-pressed="${p.prog.id === now.prog.id}"><b>${p.prog.name}</b><small data-i18n-skip>${esc(degrees(p.chords))} · ${esc(p.key)}</small></button>`).join('')}</div>
      <h2>Key</h2>${this.tonics(now.field, now.tonic)}<button type="button" class="smpclose" data-do="close">Close</button>`);
  }
  keys() {
    const m = this.s.mine;
    this.open(`<h2>Key</h2><div class="smpfields">${Object.entries(FIELD).map(([id, name]) => `<button type="button" data-field="${id}" aria-pressed="${id === m.field}">${name}</button>`).join('')}</div>${this.tonics(m.field, m.tonic)}<button type="button" class="smpclose" data-do="close">Close</button>`);
  }
  grooves() {
    this.open(`<h2>Groove</h2><div class="smplist">${GROOVES.map(g => `<button type="button" data-groove="${g.id}" aria-pressed="${g.id === this.s.groove}"><b>${g.id}</b><small>${esc(g.kick)}</small></button>`).join('')}</div><button type="button" class="smpclose" data-do="close">Close</button>`);
  }
  // ---- drawing
  head() {
    const t = taskOf(this.task);
    return `<header class="smphead">${t ? `<a class="smphome" href="#start"><span aria-hidden="true">‹</span> <span>Home</span></a><h1>${t.name}</h1>` : '<img src="terror_logo.svg" alt="" width="72" height="36"><h1 data-i18n-skip>Terror Studio</h1>'}
      <span class="smppush"></span><button type="button" class="smpstop" data-role="loop" data-do="halt" hidden><b aria-hidden="true">■</b> <span>Stop the loop</span></button><a class="smpfull" href="#${t ? t.full : 'learn'}">Full site</a></header>`;
  }
  say(n, title, text) { return `<div class="smpsay">${n ? `<b class="smpn" aria-hidden="true">${n}</b>` : ''}<h2><span data-role="title">${title}</span><small data-role="text">${text}</small></h2></div>`; }
  band(more, right) {
    return `<div class="smpfoot"><button type="button" class="smpgo" data-role="play" data-do="play"><b aria-hidden="true">▶</b> <span>Play</span></button>${this.tempo(this.s.bpm)}${more}<span class="smpside">${right}</span></div>`;
  }
  tempo(bpm) { return `<div class="smpbpm" role="group" aria-label="Tempo" data-role="tempo"><button type="button" data-do="slower" aria-label="Slower">−</button><b><span data-role="bpm" data-i18n-skip>${bpm}</span> <span>BPM</span></b><button type="button" data-do="faster" aria-label="Faster">+</button></div>`; }
  steps(next) { return `${this.step ? '<button type="button" data-do="back"><span aria-hidden="true">‹</span> <span>Back</span></button>' : ''}<button type="button" class="smpnext" data-do="next">${next ? `<span>${next}</span> <span aria-hidden="true">›</span>` : '<span>Finish</span>'}</button>`; }
  strip(chords, extra = () => '') {
    const n = chords.length;
    return `<div class="smpstrip${n > 8 ? ' many' : n > 4 ? ' some' : ''}">${chords.map((c, i) => `<button type="button" class="smpchord" data-look="${i}"><b data-i18n-skip>${esc(c.name)}</b><small data-i18n-skip>${esc(c.label)}</small>${extra(c)}</button>`).join('')}</div>`;
  }
  render() {
    if (!this.on) return;
    const f = document.activeElement, was = f && this.root.contains(f) ? f.dataset.do : ''; this.at = null;
    this.root.className = `smp smp-${this.task || 'home'}`; this.root.innerHTML = this.head() + (this[this.task || 'home'])();
    this.playing(); this.paint(); if (was) this.root.querySelector(`[data-do="${was}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }
  home() {
    return `<h2 class="smpask">Where do you want to start?</h2><nav class="smpcards" aria-label="Home">${TASKS.map(t => `<a class="smpcard" href="#start/${t.id}"><svg viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg><b>${t.name}</b><span>${t.text}</span></a>`).join('')}</nav>`;
  }
  improvise() {
    const M = this.music(), pent = pentaOf(M), [one, two] = boxes(pent), k = this.step, long = M.chords.length > 8, deg = degrees(M.chords), key = keyName(M.tonic, M.field);
    const say = [
      ['Listen to the progression', M.prog.blues ? `${deg} in ${key}, 4/4 time. Notice where each chord comes in.` : `${deg} in ${key} ${M.field}, 4/4 time. Notice where each chord comes in.`],
      [`${pent.name} pentatonic, 1st box`, `Fret ${one.lo}. Improvise with it over every chord of the progression.`],
      ['Resolve on the target note', 'On beat 1 of each chord, land on its 3rd. If the 3rd is not in the pentatonic, land on the root of the chord.'],
      [`${pent.name} pentatonic, 2nd box`, `Fret ${two.lo}. The same scale in the next region, with the same target notes.`],
    ][k];
    const goal = c => { const t = target(c, pent); return `<em>${own(t.name)}${long ? '' : ` <i aria-hidden="true">·</i> <span>${t.as}</span>`}</em>`; };
    return this.say(k + 1, ...say) + this.strip(M.chords, k >= 2 ? goal : undefined) + '<div class="smpstage smpneck" data-role="neck"></div>'
      + `<div class="smplegend">${[['tonic', 'tonic of the scale'], ['', 'pentatonic'], ...(k >= 2 ? [['goal', 'target note of the chord']] : [])].map(([c, t]) => `<span><i class="${c}"></i> <span>${t}</span></span>`).join('')}</div>`
      + this.band(`<button type="button" data-do="prog"><span>Progression</span>: <span>${M.prog.name}</span></button>`, this.steps(['Pentatonic', 'Target note', '2nd box'][k]));
  }
  /** Five frets of the neck, high E on top, with one box of the pentatonic. goal: the pitch class to land on. */
  neck(pent, box, goal, dim) {
    const W = 1000, H = 330, X = 70, w = (W - X - 40) / 5, x = f => X + (f - box.lo + 0.5) * w, y = s => 32 + (5 - s) * 50, name = new Map(pent.notes.map(n => [n.pc, n.name])), out = [];
    for (let f = 0; f <= 5; f++) out.push(`<line class="fret" x1="${X + f * w}" x2="${X + f * w}" y1="32" y2="282"/>`);
    STRINGS.forEach((n, s) => out.push(`<line class="string" x1="${X}" x2="${W - 40}" y1="${y(s)}" y2="${y(s)}" stroke-width="${4.5 - s * 0.6}"/><text class="side" x="36" y="${y(s)}" data-i18n-skip>${n}</text>`));
    for (let f = box.lo; f < box.lo + 5; f++) out.push(`<text class="side" x="${x(f)}" y="313">fret ${f}</text>`);
    for (const n of box.notes) out.push(`<g class="smpnote${dim ? ' dim' : n.pc === goal ? ' goal' : n.pc === pent.home ? ' tonic' : ''}"><circle cx="${x(n.fret)}" cy="${y(n.string)}" r="22"/><text x="${x(n.fret)}" y="${y(n.string)}" data-i18n-skip>${name.get(n.pc)}</text></g>`);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(pent.name)} pentatonic, frets ${box.lo} to ${box.lo + 4}">${out.join('')}</svg>`;
  }
  drums() {
    const g = GROOVES.find(x => x.id === this.s.groove), { cells, rows } = gridOf(BEATS[g.id]), k = this.step, on = PARTS[k], per = cells / 4;
    const count = i => (i % per === 0 ? own(i / per + 1) : i % per === per / 2 ? '<span>and</span>' : '<span aria-hidden="true">·</span>');
    return this.say(k + 1, ...grooveSteps(g)[k]) + `<div class="smpstage smpgrid c${cells}" style="--n:${cells}"><span></span>${Array.from({ length: cells }, (_, i) => `<b class="smpcount">${count(i)}</b>`).join('')}`
      + [[2, 'Hi-hat'], [1, 'Snare'], [0, 'Kick']].map(([r, name]) => { const off = on.includes(r) ? '' : ' off'; return `<b class="smprow${off}">${name}</b>${rows[r].map((hit, i) => `<i class="smpcell${hit && !off ? ' hit' : ''}${off}" data-cell="${i}"></i>`).join('')}`; }).join('') + '</div>'
      + this.band(`<button type="button" data-do="groove"><span>Groove</span>: <span>${g.id}</span></button>`, this.steps(['Kick', 'Snare'][k]));
  }
  looper() {
    return this.say(1, '', '') + `<div class="smpstage smpround"><button type="button" class="smpball" data-role="ball" data-do="ball"><span data-role="word"></span><small data-role="bar" hidden><span>Bar</span> <span data-role="barno" data-i18n-skip></span></small></button></div>
      <div class="smpfoot"><button type="button" data-role="halt" data-do="halt"><b aria-hidden="true">■</b> <span>Stop</span></button><button type="button" data-role="undo" data-do="undo">Undo the layer</button><button type="button" data-role="clear" data-do="clear">Clear</button><span class="smppush"></span>${this.tempo(100)}</div>`;
  }
  compose() {
    const M = this.music(), n = M.chords.length, full = n >= MOST;
    return this.say(1, `Chords of the key of ${keyName(M.tonic, M.field)} ${M.field}`, 'Touch the chords to build the progression, one per bar.')
      + (n ? this.strip(M.chords) : `<div class="smpstrip"><div class="smpchord empty"><b>Progression</b><small>up to ${MOST} bars</small></div></div>`)
      + `<div class="smpstage smppal">${palette(this.s.mine).map(c => `<button type="button" data-add="${c.d}"${full ? ' disabled' : ''}><b data-i18n-skip>${esc(c.name)}</b><small data-i18n-skip>${esc(c.label)}</small><small>${FUNC[c.func[0]]}</small></button>`).join('')}</div>`
      + this.band(`<button type="button" data-do="key"><span>Key</span>: ${own(M.key)}</button><button type="button" data-do="last"${n ? '' : ' disabled'}>Remove the last one</button>`, `<button type="button" class="smpnext" data-do="over"${n > 1 ? '' : ' disabled'}><span>Improvise over it</span> <span aria-hidden="true">›</span></button>`).replace('data-do="play"', `data-do="play"${n ? '' : ' disabled'}`);
  }
  tones() { return this.say(0, 'GP-5 presets', '') + '<div class="smpstage smptones" data-role="tones"></div><div class="smpfoot" data-role="pages"></div>'; }
  // ---- what changes while the page is open: only these pieces are written, so a finger on a button never loses it
  paint() {
    if (!this.on) return;
    const loop = this.q('loop'); if (loop) loop.hidden = this.task === 'looper' || !this.hooks.looper.now().on;
    if (this.task === 'improvise' || this.task === 'compose') for (const e of this.root.querySelectorAll('[data-look]')) { e.classList.toggle('on', +e.dataset.look === this.bar); e.classList.toggle('look', !this.run && +e.dataset.look === this.look); }
    if (this.task === 'improvise') {
      const M = this.music(), pent = pentaOf(M), box = boxes(pent)[this.step === 3 ? 1 : 0], goal = this.step >= 2 ? target(M.chords[this.bar < 0 ? this.look : this.bar], pent).pc : -1, sig = [pent.name, box.lo, goal, this.step === 0].join(), at = this.q('neck');
      if (at.dataset.sig !== sig) { at.dataset.sig = sig; at.innerHTML = this.neck(pent, box, goal, this.step === 0); }
    }
    if (this.task === 'looper') this.paintLooper(); if (this.task === 'tones') this.paintTones();
  }
  paintLooper() {
    const v = this.hooks.looper.view(), b = ball(v.state, v), [title, text, word] = BALL[b.at].map(x => (typeof x === 'function' ? x(b) : x)), s = v.state, first = ['off', 'asleep', 'empty', 'count', 'base'].includes(b.at);
    const bar = b.at === 'base' ? (s.recBar ? String(s.recBar) : '') : b.at === 'play' || b.at === 'layer' ? (s.playBar ? `${s.playBar}/${s.loopBars}` : '') : '';
    put(this.q('title'), title); put(this.q('text'), text); put(this.q('word'), word); put(this.root.querySelector('.smpn'), first ? '1' : '2');
    this.q('ball').dataset.at = b.at; this.q('bar').hidden = !bar; put(this.q('barno'), bar);
    this.q('halt').disabled = !b.runs; this.q('undo').disabled = !b.undo; this.q('clear').disabled = !b.clear;
    this.q('tempo').hidden = !['off', 'empty'].includes(b.at); put(this.q('bpm'), String(Math.round(v.tempo.bpm)));
  }
  paintTones() {
    const v = this.hooks.tones.view(), { pages, at, items } = pageOf(v.list, this.page), sig = JSON.stringify([v.on, v.busy, v.connecting, v.current, at, pages, items]), box = this.q('tones'); this.page = at;
    if (box.dataset.sig === sig) return; box.dataset.sig = sig;
    put(this.q('text'), v.on ? (v.list.length ? 'Touch a preset to load it on the pedal.' : 'No preset saved on the pedal yet.') : 'Connect the GP-5 by USB to see the presets saved on it.');
    box.classList.toggle('off', !v.on);
    box.innerHTML = v.on ? items.map(p => `<button type="button" data-load="${p.i}" aria-pressed="${p.i === v.current}"${v.busy ? ' disabled' : ''}><small data-i18n-skip>${String(p.i + 1).padStart(2, '0')}</small>${p.name ? `<b data-i18n-skip>${esc(p.name)}</b>` : '<b>(no name)</b>'}</button>`).join('')
      : `<button type="button" class="smpgo" data-do="connect"${v.connecting ? ' disabled' : ''}>${v.connecting ? 'Connecting…' : 'Connect GP-5'}</button><p><span>Still on the original Valeton firmware?</span> <a href="#firmware">Install Terror Studio</a></p>`;
    this.q('pages').innerHTML = pages > 1 ? `<span class="smppush"></span><button type="button" data-do="before" aria-label="Previous page"${at ? '' : ' disabled'}>‹</button><b data-i18n-skip>${at + 1}/${pages}</b><button type="button" data-do="after" aria-label="Next page"${at < pages - 1 ? '' : ' disabled'}>›</button>` : '';
  }
}
