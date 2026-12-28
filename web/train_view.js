// "Training", the Harmony page's window to learn to improvise over the progression shown: a language (jazz, blues, rock
// and pop, modal), one idea of it at a time, and four rungs to climb with it, from one chord alone to the whole
// progression getting shorter (train.js). The band goes round (piano, bass and the drums of the language) and the neck
// shows only the notes of the idea over the chord sounding, the ones to land on ringed. With the guitar heard from the
// GP-5 each round is judged (4 of 5 right passes) and, when asked, the next rung starts by itself, so the hands stay on
// the guitar; without it you say if it came out. What passed comes back on another day, and only then it is kept.
// The page (harmony_view.js, the host) keeps the key, the progression and the sound.
import { FIELDS, PROGRESSIONS } from './harmony.js?v=1.14.0';
import { voicings } from './keys.js?v=1.14.0';
import { compOf, arrange, TPB } from './rhythm.js?v=1.14.0';
import { BEATS } from './looper_view.js?v=1.14.0';
import { hearGuitar } from './guitar.js?v=1.14.0';
import { neckSvg } from './improv_view.js?v=1.14.0';
import { settle, onResize } from './fit.js?v=1.14.0';
import { LANGS, langOf, IDEAS, MORE_BEATS, ideasFor, isForm, stepsOf, round, spansOf, drumHits, hearNote, score, ideaLine, record, stateOf, dueIn, cleanLog, dayOf, PASS } from './train.js?v=1.14.0';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LOG_KEY = 'frost.harmony.train', MINE = 'mine', BPM = [40, 200], BAND = 0.55;
const STATE = { new: 'Not tried yet', tried: 'Not there yet', today: 'It came out: confirm it on another day', due: 'To be played again today', kept: 'Kept' };
const RUNGS = { 1: 'One chord', 2: 'The change', 3: 'All of it, one chord to play', 4: 'All of it, shorter and shorter' };
const readLog = () => { try { return cleanLog(JSON.parse(localStorage.getItem(LOG_KEY) || '{}')); } catch { return {}; } };

export class TrainView {
  constructor(host) {
    this.host = host; this.open = false; this.play = null; this.sel = 0; this.said = null; this.log = readLog(); this.html = {};
    const was = host.o.train && typeof host.o.train === 'object' ? host.o.train : {}, obj = v => (v && typeof v === 'object' ? v : {});
    this.t = host.o.train = { lang: langOf(was.lang).id, idea: { ...obj(was.idea) }, step: typeof was.step === 'string' ? was.step : '', bpm: { ...obj(was.bpm) }, drums: { ...obj(was.drums) }, ear: was.ear !== false, go: was.go !== false };
    const box = this.box = document.createElement('div');
    box.className = 'lpmodal trnmodal'; box.hidden = true;
    box.innerHTML = `<div class="lpdialog trn" role="dialog" aria-modal="true" aria-label="Training">
      <div class="lpdhead">
        <select data-set="prog" aria-label="Progression"></select>
        <select data-set="key" aria-label="Key" data-i18n-skip></select>
        <div class="hmseg" role="group" aria-label="Language" data-part="langs"></div>
        <span class="ctlgap"></span>
        <span data-part="due"></span>
        <button type="button" class="btn ghost small" data-do="labels" title="What each dot says: the interval over the chord or the note"><span data-part="labels"></span></button>
        <button type="button" class="btn ghost small lpicon" data-do="close" title="Close (Esc)" aria-label="Close">✕</button>
      </div>
      <div class="trnideas" role="group" aria-label="Ideas" data-part="ideas"></div>
      <div class="trnsteps" data-part="steps"></div>
      <div class="trnsay" data-part="say" aria-live="polite"></div>
      <div class="hmstrip trnstrip" data-part="strip"></div>
      <div class="trnover" data-part="over"></div>
      <div class="hmneck impneck" data-part="neck" data-i18n-skip></div>
      <div class="lpdfoot trnfoot">
        <button type="button" class="btn primary" data-do="train"><span data-part="train"></span></button>
        <button type="button" class="btn ghost small" data-do="hear" title="An example of the idea over this rung, once round"><span data-part="hear"></span></button>
        <span class="trntempo"><span class="ctllabel">Tempo</span><button type="button" class="hmtool" data-do="slower" aria-label="Slower" title="5 bpm slower">−</button><b data-part="bpm" data-i18n-skip></b><button type="button" class="hmtool" data-do="faster" aria-label="Faster" title="5 bpm faster">+</button></span>
        <label class="trndrums"><span class="ctllabel">Drums</span><select data-set="drums"><option value="">No drums</option>${[...Object.keys(MORE_BEATS), ...Object.keys(BEATS)].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label>
        <label class="lpcheck" title="The GP-5 by USB, one note at a time: the notes and the time are checked. Without it, you say if it came out."><input type="checkbox" data-set="ear"> Hear the guitar</label>
        <label class="lpcheck" title="When a round ends another one starts: the next rung if 4 of 5 came out, the same one if not"><input type="checkbox" data-set="go"> Go on by itself</label>
        <span class="ctlgap"></span>
        <span data-part="end"></span>
      </div></div>`;
    host.root.append(box); onResize(this.part('neck'), () => this.render());
    box.onpointerdown = e => { if (e.target === box) this.close(); };
    box.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) this.click(b.dataset); };
    box.onchange = e => this.change(e.target);
    document.addEventListener('keydown', e => { if (this.open && e.key === 'Escape') this.close(); });
  }
  part(name) { return this.box.querySelector(`[data-part="${name}"]`); }
  /** A part drawn again only when it changes, the focus staying on the same button. */
  put(name, html) {
    if (this.html[name] === html) return; this.html[name] = html;
    const el = this.part(name), held = el.contains(document.activeElement) ? document.activeElement : null, key = held && Object.entries(held.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('');
    el.innerHTML = html; if (key) el.querySelector(key)?.focus();
  }
  show() {
    this.host.stopListen(true); this.host.stopPractice(true);
    this.open = true; this.box.hidden = false; this.said = null; this.host.render(); this.box.querySelector('[data-do="train"]').focus();
  }
  close() { this.stop(true); this.open = false; this.box.hidden = true; this.host.root.querySelector('[data-role="train"]')?.focus(); }
  // ---- what is being trained
  key() { const o = this.host.o; return { tonic: o.tonic, field: o.field }; }
  /** Which progression, for what is remembered: the same in every key. */
  progId(field = this.host.o.field) {
    const h = this.host, id = h.o.prog[field]; if (id !== MINE) return PROGRESSIONS[field].some(p => p.id === id) ? id : PROGRESSIONS[field][0].id;
    return `${MINE}:${h.o.seq[field].map(x => `${x.d}${x.q || ''}${x.from ? `/${x.from}` : ''}:${x.beats || 4}`).join(',')}`;
  }
  taskOf(idea, step) { const o = this.host.o; return [`${o.field}${o.tetrad ? 4 : 3}`, this.progId(), this.t.lang, idea, step].join('|'); }
  now() {
    const bars = this.host.bars(), lang = langOf(this.t.lang), key = this.key(); if (!bars.length) return null;
    const ideas = ideasFor(lang.id, bars), idea = ideas.find(i => i.id === this.t.idea[lang.id]) || ideas[0], steps = stepsOf(bars, lang.id, idea.id), step = steps.find(s => s.id === this.t.step) || steps[0];
    return { bars, lang, key, ideas, idea, steps, step, bpm: this.bpm(lang), day: dayOf() };
  }
  bpm(lang) { const b = Number(this.t.bpm[lang.id]); return b >= BPM[0] && b <= BPM[1] ? b : lang.bpm; }
  beat(lang) { const n = this.t.drums[lang.id] ?? lang.beat; return { name: MORE_BEATS[n] || BEATS[n] ? n : '', beat: MORE_BEATS[n] || BEATS[n] || null }; }
  /** The first rung of an idea that has not come out yet (its first one when all have). */
  firstOpen(idea) { const N = this.now(), steps = stepsOf(N.bars, N.lang.id, idea); return (steps.find(s => ['new', 'tried'].includes(stateOf(this.log[this.taskOf(idea, s.id)], N.day))) || steps[0]).id; }
  /** What is to be played again today and can be opened now: a sequence of My sequence only while it is the one there. */
  due() {
    const h = this.host;
    return dueIn(this.log, dayOf()).filter(k => {
      const [f, prog, lang, idea] = k.split('|'), field = f.slice(0, 5);
      if (!FIELDS[field] || !LANGS.some(l => l.id === lang) || !IDEAS[idea]) return false;
      return prog.startsWith(MINE) ? h.o.prog[field] === MINE && prog === this.progId(field) : PROGRESSIONS[field].some(p => p.id === prog);
    });
  }
  // ---- choices
  click(d) {
    const h = this.host, t = this.t;
    if (d.do === 'close') return this.close();
    if (d.do === 'labels') { h.o.show = h.o.show === 'name' ? 'iv' : 'name'; h.save(); return h.render(); }
    if (d.do === 'train' || d.do === 'hear') { const on = this.play?.kind === d.do; this.stop(); return on ? undefined : this.start(d.do); }
    if (d.do === 'slower' || d.do === 'faster') { const N = this.now(), lang = langOf(t.lang), b = this.bpm(lang) + (d.do === 'faster' ? 5 : -5), again = this.play?.kind; t.bpm[lang.id] = Math.max(BPM[0], Math.min(BPM[1], b)); this.stop(true); h.save(); this.render(); return again && N ? this.start(again) : undefined; }
    if (d.do === 'yes' || d.do === 'no') return this.told(d.do === 'yes');
    if (d.do === 'next') return this.advance();
    if (d.do === 'due') return this.review();
    if (d.slot !== undefined) { if (this.play) return; this.sel = Number(d.slot); this.render(); const s = this.R?.slots[this.sel], N = this.now(); if (s && N) h.hear(N.bars[s.i].chord); return; }
    this.stop(true); this.said = null; this.sel = 0;
    if (d.lang) { t.lang = d.lang; const N = this.now(); if (N) t.step = this.firstOpen(N.idea.id); }
    else if (d.idea) { t.idea[t.lang] = d.idea; t.step = this.firstOpen(d.idea); }
    else if (d.step) t.step = d.step;
    h.save(); this.render();
  }
  change(el) {
    const h = this.host, o = h.o, t = this.t, what = el.dataset.set; if (!what) return;
    if (what === 'ear' || what === 'go') { t[what] = el.checked; h.save(); this.render(); return; }
    this.stop(true); this.said = null;
    if (what === 'drums') { t.drums[t.lang] = el.value; h.save(); this.render(); return; }
    if (what === 'key') o.tonic = Number(el.value);
    else if (what === 'prog') { const [field, id] = el.value.split('.'); o.field = field; o.prog = { ...o.prog, [field]: id }; }
    this.sel = 0; h.pick = h.bars().length ? { from: 'bar', i: 0 } : { from: 'field', i: 0 };
    if (what === 'prog') { const N = this.now(); if (N) t.step = this.firstOpen(N.idea.id); }
    h.changed();
  }
  /** Opens the rung that has waited longest to be played again. */
  review() {
    const k = this.due()[0]; if (!k) return;
    const h = this.host, [f, prog, lang, idea, step] = k.split('|'), field = f.slice(0, 5);
    this.said = null; this.sel = 0; h.o.field = field; h.o.tetrad = f.slice(5) !== '3'; if (!prog.startsWith(MINE)) h.o.prog = { ...h.o.prog, [field]: prog };
    Object.assign(this.t, { lang, step }); this.t.idea[lang] = idea; h.pick = { from: 'bar', i: 0 }; h.changed();
    // a rung the progression no longer has: forgotten, so it does not ask again
    const N = this.now(); if (N && (N.idea.id !== idea || N.step.id !== step)) { delete this.log[k]; this.keepLog(); this.render(); }
  }
  /** What comes after a rung: { idea, step }, the next idea's first rung after the last one, or null at the very end. */
  after(N) {
    const s = N.steps[N.steps.indexOf(N.step) + 1]; if (s) return { idea: N.idea, step: s };
    const i = N.ideas[N.ideas.indexOf(N.idea) + 1]; return i ? { idea: i, step: stepsOf(N.bars, N.lang.id, i.id)[0] } : null;
  }
  advance(play = false) {
    const N = this.now(), to = N && this.after(N); if (!to) return;
    this.stop(true); this.said = null; this.sel = 0; this.t.idea[N.lang.id] = to.idea.id; this.t.step = to.step.id; this.host.save(); this.render();
    if (play) this.start('train');
  }
  keepLog() { try { localStorage.setItem(LOG_KEY, JSON.stringify(cleanLog(this.log))); } catch { /* private mode */ } }
  mark(N, pct) { const k = this.taskOf(N.idea.id, N.step.id), was = stateOf(this.log[k], N.day); this.log[k] = record(this.log[k], pct, N.day); this.keepLog(); return { was, now: stateOf(this.log[k], N.day) }; }
  /** Without the guitar heard: you say if it came out. */
  told(yes) {
    const N = this.now(); if (!N) return; const said = { pass: yes, ...this.mark(N, yes ? 1 : 0), told: true };
    if (yes && this.play && this.t.go && this.after(N)) this.advance(true);
    this.said = said; this.render();
  }
  // ---- sound
  /** The band over a round, after a bar of clicks, with `melody` over it. */
  music(N, R, melody) {
    const bpm = N.bpm * N.step.tempo, beatS = 60 / bpm, count = 4 * beatS, vo = voicings(N.step.plan.map(p => N.bars[p.i].chord)), n = vo.length;
    const m = arrange({ slots: R.slots.map((s, i) => ({ i, start: s.start, beats: s.beats })), voicings: R.slots.map((_, i) => vo[i % n]), comp: compOf(N.lang.comp), melody, bpm, swing: N.lang.swing });
    return { beatS, count, length: count + m.length, chunks: m.chunks.map(c => ({ at: c.at + count, events: c.events.map(e => ({ ...e, gain: (e.gain ?? 1) * BAND })) })),
      marks: spansOf(R).map((x, i) => ({ at: count + x.at / TPB * beatS, i })), hits: drumHits(this.beat(N.lang).beat, R.bars, beatS).map(h => ({ ...h, at: h.at + count })),
      clicks: [0, 1, 2, 3].map(i => ({ at: i * beatS, accent: i === 0 })) };
  }
  /** kind: 'train' (the round, the guitar heard when asked) or 'hear' (the example, once round). */
  async start(kind) {
    const h = this.host, sound = h.hooks.sound, N = this.now(); if (!sound || !N) return;
    this.stop(true); h.stopListen(true); h.stopPractice(true); if (h.hooks.loopStatus?.()?.playing) h.hooks.loopStop?.();
    sound.stopAll(); this.said = null;
    const R = round(N.step, N.bars, N.key, N.idea.id, kind === 'hear' ? { laps: 1 } : {}), spans = spansOf(R), music = this.music(N, R, kind === 'hear' || N.idea.id === 'call' ? ideaLine(R, N.idea.id) : []);
    const P = this.play = { kind, R, spans, at: -1, was: [], ear: null, run: null }, tickMs = music.beatS * 1000 / TPB; this.render();
    if (kind === 'train' && this.t.ear) {
      const heard = (midi, at) => {
        if (this.play !== P || !P.run?.ctx) return;
        const tick = ((at - P.run.t0 - music.count) * 1000) / tickMs, before = JSON.stringify(P.was);
        if (tick > -TPB / 2 && hearNote(R, P.was, midi, tick, tickMs) >= 0 && JSON.stringify(P.was) !== before) this.render();
      };
      let ear = null;
      try { ear = await hearGuitar(sound, heard, { holdMs: 0.4 * music.beatS * 1000 }); } catch (e) { h.hooks.toast?.(`The guitar could not be heard: ${e.message || e}. The band plays and you say if it came out.`, 'bad'); }
      if (this.play !== P) { ear?.close(); return; }                 // stopped, or another one started, while it opened
      P.ear = ear;
    }
    P.run = sound.sequence(music, {
      onMark: i => { if (this.play !== P) return; if (!h.root.isConnected || h.root.offsetParent === null) { this.close(); return; } P.at = i; this.render(); },   // (the page was left)
      onEnd: () => { if (this.play === P) this.ended(N, P); } });
    this.render();
  }
  stop(quiet = false) {
    const P = this.play; if (!P) return;
    this.play = null; P.run?.stop(); P.ear?.close(); if (!quiet) this.render();
  }
  /** The round went to its end: judged when the guitar was heard, and on to the next one when asked. */
  ended(N, P) {
    this.play = null; P.ear?.close();
    if (P.kind === 'hear') { this.render(); return; }
    const S = P.ear ? score(P.R, P.was) : null;
    if (!S || !S.heard) { this.said = { ask: true, silent: !!S }; this.render(); if (this.t.go && !S) this.start('train').then(() => { if (this.play) { this.said = { ask: true }; this.render(); } }); return; }
    const pass = S.pct >= PASS - 1e-9; this.said = { pass, S, ...this.mark(N, S.pct) }; this.render();
    if (!this.t.go || !this.open) return;
    if (pass && this.after(N)) { const said = this.said; this.advance(true); this.said = { ...said, moved: true }; this.render(); }
    else { const said = this.said; this.start('train').then(() => { if (this.play) { this.said = said; this.render(); } }); }
  }
  // ---- drawing
  stepName(s, N) {
    if (s.rung === 3) return `<span data-i18n-skip>${esc(s.chords[0])}</span>`;
    if (s.rung < 3) return `<span data-i18n-skip>${s.chords.map(esc).join(' → ')}</span>`;
    if (s.id[0] === 't') return `<span data-i18n-skip>${Math.round(N.bpm * s.tempo)} bpm</span>`;
    return s.plain ? `<span>${s.times === 0.5 ? 'Half a bar' : s.times === 1 ? '1 bar' : `${s.times} bars`}</span>` : `<span data-i18n-skip>×${s.times === 0.5 ? '½' : s.times}</span>`;
  }
  /** What to do on the rung, in a sentence. */
  todo(N) {
    const { step: s, idea } = N, [a, b] = s.chords;
    if (s.rung === 1) return `Only ${a}, going round. Find the notes of the idea in one region of the neck, then make short phrases with them.`;
    if (s.rung === 2) return `${a} and ${b}, back and forth. Listen for the moment it changes and be ready for the first note of ${b}.`;
    if (s.rung === 3) return `Everything plays, but you only play over ${a}. On the others, listen and prepare.`;
    if (idea.check === 'turn') return 'The same exchange over every chord of the progression.';
    return isForm(N.bars) ? 'The idea over every chord, without stopping. It gets faster each time.' : 'The idea over every chord, without stopping. Each time the chords last less.';
  }
  render() {
    if (!this.open) return;
    const h = this.host, o = h.o, t = this.t, N = this.now(), P = this.play; this.box.classList.toggle('playing', !!P);   // tablets: the neck takes the ideas' room while a round plays
    const seqs = f => (o.seq[f].length ? [[`${f}.${MINE}`, 'My sequence']] : []);
    // the progression and the key
    const prog = this.box.querySelector('[data-set="prog"]'), key = this.box.querySelector('[data-set="key"]'), groups = ['major', 'minor'].map(f => [f, [...seqs(f), ...PROGRESSIONS[f].map(p => [`${f}.${p.id}`, p.name])]]), sig = JSON.stringify(groups);
    if (prog.dataset.sig !== sig) { prog.dataset.sig = sig; prog.innerHTML = groups.map(([f, list]) => `<optgroup label="${f === 'major' ? 'Major' : 'Minor'}">${list.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</optgroup>`).join(''); }
    const mine = h.mine(); prog.value = mine ? `${o.field}.${MINE}` : `${o.field}.${h.prog().id}`;
    if (key.dataset.field !== o.field) { key.dataset.field = o.field; key.replaceChildren(...FIELDS[o.field].names.map((n, pc) => new Option(n + (o.field === 'minor' ? 'm' : ''), String(pc)))); }
    key.value = String(o.tonic);
    const lang = langOf(t.lang), due = this.due().length, sound = !!h.hooks.sound;
    this.put('langs', LANGS.map(l => `<button type="button" data-lang="${l.id}" aria-pressed="${l === lang}" title="${esc(l.text)}">${l.name}</button>`).join(''));
    this.put('due', due ? `<button type="button" class="btn ghost small trndue" data-do="due" title="What came out on another day, to be played again today: only what comes out again is kept">${esc(`Play again today: ${due}`)}</button>` : '');
    this.put('labels', o.show === 'name' ? 'Intervals' : 'Notes');
    this.put('train', P?.kind === 'train' ? '■ Stop' : '▶ Train'); this.put('hear', P?.kind === 'hear' ? 'Stop' : '▶ Hear an example');
    this.box.querySelector('[data-do="train"]').disabled = this.box.querySelector('[data-do="hear"]').disabled = !sound || !N;
    this.box.querySelector('[data-set="drums"]').value = this.beat(lang).name; this.box.querySelector('[data-set="ear"]').checked = t.ear; this.box.querySelector('[data-set="go"]').checked = t.go;
    this.put('bpm', String(Math.round(this.bpm(lang) * (N?.step.tempo || 1))));
    if (!N) { for (const p of ['ideas', 'steps', 'strip', 'over', 'neck', 'end']) this.put(p, ''); this.put('say', '<p>Choose a progression, or build My sequence on the page first.</p>'); return; }
    // the ideas, in order, and how much of each came out
    const st = (idea, s) => stateOf(this.log[this.taskOf(idea, s.id)], N.day), done = s => ['today', 'due', 'kept'].includes(s);
    this.box.style.setProperty('--ideas', N.ideas.length);
    this.put('ideas', N.ideas.map((i, k) => {
      const all = stepsOf(N.bars, lang.id, i.id).map(s => st(i.id, s)), pc = f => Math.round(100 * all.filter(f).length / all.length);
      return `<button type="button" data-idea="${i.id}" aria-pressed="${i === N.idea}" title="${esc(i.text)}"><small data-i18n-skip>${k + 1}</small><span>${esc(i.name)}</span><i class="trnbar" aria-hidden="true"><i class="now" style="width:${pc(done)}%"></i><i class="kept" style="width:${pc(s => s === 'kept')}%"></i></i></button>`;
    }).join(''));
    // the rungs
    const head = r => (r === 4 && isForm(N.bars) ? 'All of it, faster and faster' : RUNGS[r]);
    this.put('steps', [1, 2, 3, 4].map(r => {
      const list = N.steps.filter(s => s.rung === r);
      return `<section class="${r === N.step.rung ? 'on' : ''}"><h3><b data-i18n-skip>${r}</b> <span>${head(r)}</span></h3><div>${list.map(s => { const x = st(N.idea.id, s); return `<button type="button" data-step="${esc(s.id)}" class="${x}" aria-pressed="${s === N.step}" title="${STATE[x]}"><i aria-hidden="true"></i>${this.stepName(s, N)}</button>`; }).join('') || `<em>${N.idea.solo === false ? 'This idea already leaves bars out' : 'It needs two chords'}</em>`}</div></section>`;
    }).join(''));
    // the round: this lap's chords and, under each one, its bars (yours full, the others hollow) with what was heard
    const R = P?.R || this.R0(N); this.R = R; const per = N.step.plan.length, spans = P?.spans || spansOf(R), span = P && P.at >= 0 ? spans[P.at] : null;
    if (this.sel >= per) this.sel = 0;
    const k = span ? span.k : P ? 0 : this.sel, lap = Math.floor(k / per) * per, cur = R.slots[k], check = new Map(R.checks.map((c, i) => [`${c.slot}.${c.bar}.${c.at}`, i]));
    const el = this.part('strip'), wide = per > 12; el.style.gridTemplateColumns = wide ? `repeat(${Math.ceil(per / 2)}, minmax(0, 1fr))` : R.slots.slice(0, per).map(s => `minmax(0, ${s.beats}fr)`).join(' ');
    this.put('strip', R.slots.slice(lap, lap + per).map((s, j) => {
      const id = lap + j, dots = spans.filter(x => x.k === id).map(x => {
        const c = check.get(`${id}.${x.bar}.${x.at}`), kind = c === undefined ? 'off' : R.checks[c].kind === 'rest' ? 'rest' : 'mine', r = c === undefined ? '' : P?.was[c]?.r || '';
        return `<i class="${kind} ${r}${span === x ? ' now' : ''}"></i>`;
      }).join('');
      return `<button type="button" class="hmbarbtn${id === k ? (P && span ? ' now' : ' sel') : ''}${s.ask ? '' : ' off'}" style="--c:${s.chord.color}" data-slot="${j}"><b data-i18n-skip>${esc(N.bars[s.i].chord.name)}</b><span class="trndots" aria-hidden="true">${dots}</span></button>`;
    }).join(''));
    // the notes over the chord sounding, and where the next chord's landing is
    const land = N.idea.check === 'land', few = land && cur.aim.length < cur.notes.length, next = R.slots.find((s, i) => i > k && cur.next && s.chord.name === cur.next.name) || R.slots.find(s => cur.next && s.chord.name === cur.next.name);
    const ahead = land && next && next.aim.length <= 2 ? next.aim : [], ti = cur.title;
    this.put('over', `<span class="hmnow" style="--c:${cur.chord.color}" data-i18n-skip>${esc(cur.chord.name)}</span> ${ti.chord === cur.chord.name ? '' : `<span>${ti.chord ? `<b data-i18n-skip>${esc(ti.chord)}</b>` : `<b data-i18n-skip>${esc(ti.root)}</b> <b>${esc(ti.name)}</b>`}</span>`} ${few || !land ? `<span class="trnkey"><span>Notes</span> <b data-i18n-skip>${cur.notes.map(n => esc(n.name)).join(' ')}</b></span>` : ''}
      ${land ? `<span class="trnkey"><i class="aim"></i><span>Land on</span> <b data-i18n-skip>${cur.aim.map(n => esc(n.name)).join(' ')}</b></span>` : ''}${ahead.length ? `<span class="trnkey"><i class="ahead"></i><span>then, over</span> <b data-i18n-skip>${esc(cur.next.name)}: ${ahead.map(n => esc(n.name)).join(' ')}</b></span>` : ''}`);
    this.put('neck', neckSvg(o, cur.chord, cur.notes, { box: this.part('neck'), first: ti.root ? cur.notes.find(n => n.name === ti.root)?.pc ?? null : cur.notes.some(n => n.pc === cur.chord.root.pc) ? cur.chord.root.pc : null, aims: few ? new Set(cur.aim.map(n => n.pc)) : null, ahead }));
    this.part('neck').classList.toggle('keys', o.inst === 'keys'); this.part('neck').classList.toggle('off', !!span && !this.mine(P, span));
    this.say(N, P, span, cur); settle(this.part('neck'), () => this.render());
  }
  /** The round of a rung drawn before it plays (kept while nothing changes). */
  R0(N) {
    const sig = [N.key.tonic, N.key.field, this.progId(), this.host.o.tetrad, N.lang.id, N.idea.id, N.step.id, N.bars.map(b => b.base.name)].join('|');
    if (this.r0?.sig !== sig) this.r0 = { sig, R: round(N.step, N.bars, N.key, N.idea.id) };
    return this.r0.R;
  }
  /** Is this bar yours to play? */
  mine(P, span) { const c = P.R.checks.find(x => x.at === span.at); return !!c && (P.kind === 'hear' ? true : c.kind !== 'rest'); }
  /** Beside the reason of the idea: what to do on this rung, whose turn it is while it plays, or how the round went. */
  say(N, P, span, cur) {
    const s = this.said, to = this.after(N);
    let now = '', end = '';
    if (P && !span) now = '<b class="trnturn">Get ready…</b>';
    else if (P) {
      const yours = this.mine(P, span), later = P.spans.slice(P.spans.indexOf(span) + 1).find(x => this.mine(P, x) !== yours || P.R.slots[x.k].chord.name !== cur.chord.name), left = later ? later.bar - span.bar : 0;
      now = `<b class="trnturn ${yours ? 'yours' : ''}">${P.kind === 'hear' ? 'Just listen' : yours ? 'Your turn' : N.idea.id === 'space' ? 'Silence' : 'Just listen'}</b>`
        + (later ? ` <span>${left > 1 ? esc(`in ${left} bars`) : 'next bar'}</span>: <b data-i18n-skip>${esc(P.R.slots[later.k].chord.name)}</b>${P.kind !== 'hear' && this.mine(P, later) !== yours ? ` <span>${yours ? '(listen)' : '(your turn)'}</span>` : ''}` : '');
    }
    const res = [];
    if (s?.S) {
      const { S } = s; res.push(`<b class="${s.pass ? 'good' : 'bad'}">${esc(S.few ? 'Too little was played to judge' : `${S.right} of ${S.of} came out`)}</b>`);
      if (N.idea.check === 'land' || s.moved) { if (Number.isFinite(S.mean) && S.onTime) res.push(`<span>${esc(`${S.onTime} on time`)}</span>`); }
      if (S.all) res.push(`<span>${esc(`${Math.round(100 * S.hit / S.all)}% of the notes inside the idea`)}</span>`);
      if (!s.pass && !S.few) res.push('<span>Try it 10 bpm slower, or go back one rung.</span>');
    }
    if (s?.told) res.push(s.pass ? '<b class="good">Noted.</b>' : '<b class="bad">Again, a little slower.</b>');
    if (s && s.was !== undefined && s.pass) res.push(`<span>${s.now === 'kept' ? (s.was === 'due' ? 'It came out again on another day: kept.' : 'Already kept.') : 'Tomorrow, play it again without warming up: only then it counts.'}</span>`);
    if (s?.ask) { res.push(`<span>${s.silent ? 'The guitar was not heard. ' : ''}Did it come out 4 times out of 5?</span>`); end = '<button type="button" class="btn small" data-do="yes">It came out</button> <button type="button" class="btn ghost small" data-do="no">Not yet</button>'; }
    else if (!P && s?.pass && to) end = '<button type="button" class="btn primary small" data-do="next">Next rung →</button>';
    this.put('end', end);
    this.put('say', `<section><h3>${esc(N.idea.name)}</h3><p>${esc(N.idea.text)}</p></section><section class="${P ? 'live' : ''}">${P ? `<div class="trnnow">${now}</div>` : ''}${res.length ? `<div class="trnres">${res.join(' ')}</div>` : P ? `<p>${esc(this.todo(N))}</p>` : `<h3>On this rung</h3><p>${esc(this.todo(N))}</p>`}</section>`);
  }
}
