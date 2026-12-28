// Study page, "Ear": the page plays, you answer. Intervals, chords and degrees are answered with a click (after the
// answer, a click on another choice plays it from the same note, to compare); "Play it back" is answered on the guitar:
// the notes you play come in from the GP-5 by USB and are read like the tuner reads them. The notes heard show on a
// keyboard after each answer. Right answers, the streak and each day's tally are kept in this browser.
// Space plays the question again and Enter goes to the next one. The questions come from ear.js.
import { EXERCISES, INTERVALS, LEVELS, question, alternative, check, checkEcho, answerName, overFeel, NoteFollower } from './ear.js?v=1.14.0';
import { FIELDS } from './harmony.js?v=1.14.0';
import { pianoSvg } from './piano.js?v=1.14.0';
import { midiName } from './keys.js?v=1.14.0';
import { detectPitch, noteOf } from './tuner.js?v=1.14.0';

const KEY = 'frost.study.ear', LOG = 'frost.study.ear.log';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NAMES = { intervals: 'Intervals', chords: 'Chords', degrees: 'Degrees', over: 'Note over a chord', echo: 'Play it back' };
const PROMPT = { intervals: 'Which interval?', chords: 'Which chord?', degrees: 'The cadence sets the key. Which degree is the last chord?', over: 'A chord, then a note over it. Which note of the chord\'s scale is it?', echo: 'The cadence sets the key. Play the notes back on the guitar.' };
const TIPS = {
  intervals: 'Sing the two notes. Each interval has a melody that starts with it: the second note of the song tells you.',
  chords: 'Major sounds open and bright, minor darker, diminished tense and small, augmented floating. A 7 wants to move on; a 7M rests.',
  degrees: 'Feel the distance from home: the I rests, the V pulls home, the IV moves away, the minors (IIm, IIIm, VIm) are softer colours of the same key.',
  over: 'Hear how much the note wants to move: the 1 rests, the 5 is open, the 3 is sweet, the 7 leans on, the 9, 11 and 13 colour the chord.',
  echo: 'Sing the note first, then find it on the neck starting from the key\'s root. Any octave counts.',
};
const DIRS = [['up', 'Up'], ['down', 'Down'], ['together', 'Together'], ['mixed', 'Mixed']];
const today = () => new Date().toISOString().slice(0, 10);
const readLog = () => { try { const x = JSON.parse(localStorage.getItem(LOG) || '{}'); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };

export class EarView {
  /** hooks: sound (web/sound.js), toast(text, kind). */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.q0 = null; this.picked = null; this.heard = []; this.mic = null; this.session = { right: 0, total: 0, streak: 0 };
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* private mode */ }
    this.o = { ex: 'intervals', level: { intervals: 1, chords: 1, degrees: 1, over: 1, echo: 1 }, dir: 'up', key: -1, best: 0, ...saved };
    this.o.level = { intervals: 1, chords: 1, degrees: 1, over: 1, echo: 1, ...(this.o.level || {}) };
    if (!EXERCISES.includes(this.o.ex)) this.o.ex = 'intervals';
    this.build(); this.render();
    document.addEventListener('keydown', e => {
      if (!this.shown || e.target.closest?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ' ') { e.preventDefault(); this.play(); } else if (e.key === 'Enter') { e.preventDefault(); this.next(); }
    });
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.o)); } catch { /* private mode */ } }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  build() {
    this.root.innerHTML = `
      <div class="tmbar">
        <span class="stback" data-role="back"></span>
        <div class="hmseg" role="group" aria-label="Exercise" data-role="ex">${EXERCISES.map(x => `<button type="button" data-v="${x}">${NAMES[x]}</button>`).join('')}</div>
        <div class="hmseg" role="group" aria-label="Level" data-role="level"><span class="ersegl">Level</span>${[1, 2, 3].map(n => `<button type="button" data-v="${n}">${n}</button>`).join('')}</div>
        <div class="hmseg" role="group" aria-label="Direction" data-role="dir">${DIRS.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div>
        <label class="hmkey" data-role="keywrap"><span class="ctllabel">Key</span><select data-role="key"></select></label>
        <span class="ctlgap"></span>
        <span class="erscore" data-role="score"></span>
      </div>
      <div class="ermain">
        <div class="erleft">
          <p class="erprompt" data-role="prompt"></p>
          <div class="eracts"><button type="button" class="btn primary small" data-role="play">▶ <span>Play</span></button><button type="button" class="btn ghost small" data-role="next">Next question</button><button type="button" class="btn ghost small" data-role="reveal" hidden>Show the answer</button></div>
          <div class="erchoices" data-role="choices"></div>
          <div class="erfeed" data-role="feed" aria-live="polite"></div>
        </div>
        <div class="erright">
          <div class="erkeys" data-role="keys" data-i18n-skip></div>
          <p class="ertip" data-role="tip"></p>
          <div class="erlog" data-role="log"></div>
        </div>
      </div>`;
    const keySel = this.q('key');
    keySel.replaceChildren(new Option('Any', '-1'), ...FIELDS.major.names.map((n, pc) => { const x = new Option(n, String(pc)); x.dataset.i18nSkip = ''; return x; }));
    keySel.onchange = () => { this.o.key = Number(keySel.value); this.save(); this.fresh(); };
    this.q('ex').querySelectorAll('button').forEach(b => { b.onclick = () => { this.o.ex = b.dataset.v; this.save(); this.fresh(); }; });
    this.q('level').querySelectorAll('button').forEach(b => { b.onclick = () => { this.o.level = { ...this.o.level, [this.o.ex]: Number(b.dataset.v) }; this.save(); this.fresh(); }; });
    this.q('dir').querySelectorAll('button').forEach(b => { b.onclick = () => { this.o.dir = b.dataset.v; this.save(); this.fresh(); }; });
    this.q('play').onclick = () => this.play();
    this.q('next').onclick = () => this.next();
    this.q('reveal').onclick = () => this.answerEcho(false, true);
    this.q('keys').onclick = e => { const k = e.target.closest?.('[data-midi]'); if (k) this.hooks.sound?.play([{ at: 0, midi: Number(k.dataset.midi), dur: 0.6, kind: 'keys' }]).catch(() => {}); };
  }
  /** A new question for the exercise and level chosen, not played yet (Play, or Space). */
  fresh() { this.stopMic(); this.q0 = null; this.picked = null; this.heard = []; this.render(); }
  next() {
    const o = this.o;
    this.q0 = question(o.ex, o.level[o.ex], { dir: o.dir, tonic: o.key >= 0 ? o.key : null });
    this.picked = null; this.heard = []; this.render(); this.play();
    if (o.ex === 'echo') this.startMic(); else this.stopMic();
  }
  play(events) {
    if (!this.q0) { this.next(); return; }
    const sound = this.hooks.sound; if (!sound) return;
    sound.stopAll(); sound.play(events || this.q0.events).catch(e => this.hooks.toast?.(e.message || String(e), 'bad'));
  }
  choose(a) {
    const q = this.q0; if (!q) return;
    if (this.picked !== null) { this.play(alternative(q, a).events); return; }   // answered: hear another choice to compare
    this.picked = a; this.score(check(q, a)); this.render();
  }
  score(ok) {
    const s = this.session; s.total++; if (ok) { s.right++; s.streak++; } else s.streak = 0;
    if (s.streak > (this.o.best || 0)) { this.o.best = s.streak; this.save(); }
    const log = readLog(), d = today(), day = log[d] || {}, t = day[this.o.ex] || [0, 0];
    day[this.o.ex] = [t[0] + (ok ? 1 : 0), t[1] + 1]; log[d] = day;
    for (const k of Object.keys(log).sort().slice(0, -60)) delete log[k];   // two months are enough
    try { localStorage.setItem(LOG, JSON.stringify(log)); } catch { /* private mode */ }
  }
  // ---- Play it back: the guitar heard as the tuner hears it, note by note
  async startMic() {
    if (this.mic || this.micStarting) return;
    this.micStarting = true;
    try {
      const inp = await this.hooks.sound.input(), an = inp.ctx.createAnalyser(), sink = inp.ctx.createGain();
      an.fftSize = 2048; sink.gain.value = 0; inp.source.connect(an); an.connect(sink); sink.connect(inp.ctx.destination);
      const buf = new Float32Array(an.fftSize), follow = new NoteFollower(3);
      this.mic = { inp, an, sink, timer: setInterval(() => {
        an.getFloatTimeDomainData(buf);
        const hz = detectPitch(buf, inp.ctx.sampleRate), n = hz ? noteOf(hz) : null;
        const m = follow.push(n && n.midi >= 38 && n.midi <= 90 ? n.midi : null);
        if (m !== null && this.q0?.kind === 'echo' && this.picked === null) { this.heard.push(m); this.answerEcho(); }
      }, 40) };
      if (!this.shown || this.o.ex !== 'echo') this.stopMic();
    } catch (e) { this.hooks.toast?.(`The guitar could not be heard: ${e.message || e}`, 'bad'); } finally { this.micStarting = false; this.render(); }
  }
  stopMic() {
    const m = this.mic; if (!m) return;
    this.mic = null; clearInterval(m.timer);
    try { m.inp.source.disconnect(); m.an.disconnect(); m.sink.disconnect(); } catch { /* gone */ }
    m.inp.close();
  }
  answerEcho(_, gaveUp = false) {
    const q = this.q0; if (!q || this.picked !== null) return;
    const r = gaveUp ? { done: true, ok: false } : checkEcho(q, this.heard);
    if (r.done) { this.picked = r.ok ? 'ok' : 'wrong'; this.score(r.ok); }
    this.render();
  }
  setShown(on) { this.shown = on; if (!on) { this.stopMic(); this.hooks.sound?.stopAll(); } else if (this.o.ex === 'echo' && this.q0) this.startMic(); }

  render() {
    const o = this.o, q = this.q0, ex = o.ex, lv = o.level[ex], answered = this.picked !== null;
    const press = (role, v) => this.q(role).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
    press('ex', ex); press('level', lv); press('dir', o.dir);
    this.q('dir').hidden = ex !== 'intervals'; this.q('keywrap').hidden = ex !== 'degrees' && ex !== 'echo'; this.q('key').value = String(o.key);
    const s = this.session;
    this.q('score').innerHTML = `<span>Right</span> <b data-i18n-skip>${s.right}/${s.total}</b> · <span>Streak</span> <b data-i18n-skip>${s.streak}</b> · <span>Best</span> <b data-i18n-skip>${o.best || 0}</b>`;
    this.q('prompt').textContent = q ? PROMPT[ex] : 'Press Play (or Space) for a question.';
    this.q('next').hidden = !q; this.q('reveal').hidden = !(q && ex === 'echo' && !answered);
    // The choices: before the answer, what can be answered; after it, right one green, a wrong pick red, each one playable.
    const choices = ex === 'echo' ? [] : (q ? q.choices : LEVELS[ex][lv - 1]);
    const name = c => (ex === 'intervals' ? INTERVALS[c - 1].name : ex === 'chords' ? answerName({ kind: 'chords' }, c) : ex === 'over' ? (q && answered ? answerName(q, c) : c) : q ? q.labels[c] : ['I', 'IIm', 'IIIm', 'IV', 'V', 'VIm', 'VII°'][c]);
    const box = this.q('choices');
    box.innerHTML = choices.map(c => {
      const cls = ['erchoice', answered && c === q.answer ? 'right' : '', answered && c === this.picked && c !== q.answer ? 'wrong' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-c="${esc(c)}"${q ? '' : ' disabled'}${ex === 'degrees' || ex === 'over' ? ' data-i18n-skip' : ''}>${esc(name(c))}</button>`;
    }).join('') + (ex === 'echo' && q ? `<div class="erheard"><span>Heard</span> ${q.answer.map((_, i) => { const m = this.heard[i]; const ok = m !== undefined && ((m % 12) + 12) % 12 === q.answer[i]; return `<b class="${m === undefined ? '' : ok ? 'right' : 'wrong'}" data-i18n-skip>${m === undefined ? '·' : esc(midiName(m).replace(/-?\d+$/, ''))}</b>`; }).join('')}${this.mic ? '' : ' <small>Waiting for the guitar…</small>'}</div>` : '');
    box.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => this.choose(ex === 'chords' || ex === 'over' ? b.dataset.c : Number(b.dataset.c)); });
    // Feedback and the notes on the keyboard.
    const feed = this.q('feed');
    if (q && answered) {
      const ok = ex === 'echo' ? this.picked === 'ok' : check(q, this.picked);
      const right = ex === 'echo' ? q.names.join(' ') : name(q.answer), song = ex === 'intervals' ? INTERVALS[q.answer - 1].song : '';
      feed.className = `erfeed ${ok ? 'ok' : 'bad'}`;
      feed.innerHTML = `<b>${ok ? 'Right!' : 'Not this time.'}</b> <span>It was</span> <b${ex !== 'intervals' && ex !== 'chords' ? ' data-i18n-skip' : ''}>${esc(right)}</b>${song ? ` <small><span>like the start of</span> <i>${esc(song)}</i></small>` : ''}${ex === 'over' ? ` <small>${esc(overFeel(q))}</small>` : ''}${ex !== 'echo' ? ' <small>Click another choice to hear it.</small>' : ''}`;
    } else { feed.className = 'erfeed'; feed.textContent = ''; }
    const marks = new Map();
    if (q && answered) q.notes.forEach((m, i) => marks.set(m, { role: i === 0 ? 'root' : 'chord', label: midiName(m).replace(/-?\d+$/, '') }));
    const { svg, W, H } = pianoSvg({ from: 48, to: 83, marks, W: 700, H: 150 });
    this.q('keys').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="--c:#3fc7ff">${svg}</svg>`;
    this.q('tip').textContent = TIPS[ex];
    const log = readLog(), days = Object.keys(log).sort().slice(-5).reverse();
    this.q('log').innerHTML = `<table class="tmstats erdays"><thead><tr><th>Day</th>${EXERCISES.map(x => `<th>${NAMES[x]}</th>`).join('')}</tr></thead><tbody>`
      + (days.length ? days.map(d => `<tr><th data-i18n-skip>${d.slice(8, 10)}/${d.slice(5, 7)}</th>${EXERCISES.map(x => { const t = log[d][x]; return `<td data-i18n-skip>${t ? `${t[0]}/${t[1]}` : '–'}</td>`; }).join('')}</tr>`).join('') : `<tr><td colspan="${EXERCISES.length + 1}" class="tmnone">Your answers of each day show here.</td></tr>`) + '</tbody></table>';
  }
}
