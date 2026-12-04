// Harmony page: the chords of a key, one colour per degree; ready progressions; and a guitar neck with the chosen
// chord's arpeggio in strong colour over its scale in faint colour. "Loop it" puts the progression on the Looper
// (drums and a loop as long as the progression) and, while it plays, the bar's chord lights up here and on the
// neck, bar by bar, so you can play over it with the footswitches. The theory is in harmony.js.
import { FIELDS, fieldChords, PROGRESSIONS, progressionChords, progressionLabel, neck } from './harmony.js?v=1.14.0';

const KEY = 'frost.harmony';
const FRETS = 15, MARKS = [3, 5, 7, 9, 15];
const FUNC = { T: 'Tonic', S: 'Subdominant', D: 'Dominant' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class HarmonyView {
  /** hooks: loop(chart) sends a progression to the Looper; openLooper() shows the Looper page. */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.now = null;
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* private mode */ }
    this.o = { tonic: 0, field: 'major', tetrad: true, show: 'iv', lefty: false, prog: { major: 'pop', minor: 'andalusian' }, ...saved };
    this.pick = { from: 'bar', i: 0 };
    this.build(); this.render();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.o)); } catch { /* private mode */ } }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  build() {
    this.root.innerHTML = `
      <div class="hmbar">
        <label class="hmkey"><span class="ctllabel">Key</span><select data-role="tonic" data-i18n-skip></select></label>
        <div class="hmseg" role="group" aria-label="Field" data-role="field"><button type="button" data-v="major">Major</button><button type="button" data-v="minor">Minor</button></div>
        <div class="hmseg" role="group" aria-label="Chords" data-role="size"><button type="button" data-v="3">Triads</button><button type="button" data-v="4">Tetrads</button></div>
        <span class="ctlgap"></span>
        <div class="hmseg" role="group" aria-label="On the neck" data-role="show"><button type="button" data-v="iv">Intervals</button><button type="button" data-v="name">Notes</button></div>
        <label class="lpcheck hmlefty"><input type="checkbox" data-role="lefty"> Left-handed</label>
      </div>
      <div class="hmfield" role="group" aria-label="Chords of the key" data-role="chords"></div>
      <div class="hmprog">
        <div class="hmprogs" role="group" aria-label="Progressions" data-role="progs"></div>
        <div class="hmstrip" data-role="strip"></div>
        <button class="btn primary small hmloop" type="button" data-role="loop" title="Drums and a loop as long as the progression, on the Looper. While it plays, the bar's chord lights up here and on the neck.">Loop it</button>
      </div>
      <div class="hmneck" data-role="neck" data-i18n-skip></div>
      <div class="hmguide" data-role="guide"></div>`;
    const tonic = this.q('tonic');
    tonic.onchange = () => { this.o.tonic = Number(tonic.value); this.changed(); };
    const seg = (role, key, parse) => this.q(role).querySelectorAll('button').forEach(b => { b.onclick = () => { this.o[key] = parse(b.dataset.v); this.changed(); }; });
    seg('field', 'field', v => v); seg('size', 'tetrad', v => v === '4'); seg('show', 'show', v => v);
    this.q('lefty').onchange = e => { this.o.lefty = e.target.checked; this.changed(); };
    this.q('loop').onclick = () => this.hooks.loop?.(this.chart());
  }
  changed() { this.save(); this.render(); }
  prog() { const list = PROGRESSIONS[this.o.field]; return list.find(p => p.id === this.o.prog[this.o.field]) || list[0]; }
  /** What the Looper gets: the bars' chord names and colours, the drum beat and an id to know it again. */
  chart() {
    const p = this.prog(), chords = progressionChords(this.o.tonic, this.o.field, p, this.o.tetrad);
    return { id: this.chartId(), beat: p.beat, bars: chords.map(c => ({ name: c.name, color: c.color })) };
  }
  chartId() { return `${this.o.tonic}.${this.o.field}.${this.prog().id}.${this.o.tetrad ? 4 : 3}`; }
  /** The Looper's bar: { chart, bar (from 1), of, section } while one of our progressions plays, or null. */
  follow(now) {
    const was = this.now; this.now = now;
    if (now && now.chart.id === this.chartId() && (!was || was.bar !== now.bar || was.chart.id !== now.chart.id)) this.pick = { from: 'bar', i: now.bar - 1 };
    this.render();
  }
  render() {
    const o = this.o, f = o.field, suffix = f === 'minor' ? 'm' : '';
    const tonic = this.q('tonic');
    if (tonic.dataset.field !== f) { tonic.replaceChildren(...FIELDS[f].names.map((n, pc) => new Option(n + suffix, String(pc)))); tonic.dataset.field = f; }
    tonic.value = String(o.tonic);
    const press = (role, v) => this.q(role).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    press('field', f); press('size', o.tetrad ? '4' : '3'); press('show', o.show);
    this.q('lefty').checked = !!o.lefty;

    const field = fieldChords(o.tonic, f, o.tetrad), p = this.prog(), bars = progressionChords(o.tonic, f, p, o.tetrad);
    const playing = this.now && this.now.chart.id === this.chartId() ? this.now : null;
    if (this.pick.from === 'bar' && this.pick.i >= bars.length) this.pick = { from: 'bar', i: 0 };
    const chord = this.pick.from === 'field' ? field[this.pick.i] : bars[this.pick.i];

    // The seven chords of the key.
    this.q('chords').innerHTML = field.map((c, i) => `
      <button type="button" class="hmchordbtn${this.pick.from === 'field' && this.pick.i === i ? ' sel' : ''}" style="--c:${c.color}" data-i="${i}" aria-pressed="${this.pick.from === 'field' && this.pick.i === i}">
        <span class="hmdeg" data-i18n-skip>${esc(c.label)}</span><b data-i18n-skip>${esc(c.name)}</b><small>${FUNC[c.func[0]]}</small>
      </button>`).join('');
    this.q('chords').querySelectorAll('button').forEach(b => { b.onclick = () => { this.pick = { from: 'field', i: Number(b.dataset.i) }; this.render(); }; });

    // The progressions of the field and the chosen one bar by bar.
    this.q('progs').innerHTML = PROGRESSIONS[f].map(x => `<button type="button" class="hmprogbtn" data-id="${x.id}" aria-pressed="${x.id === p.id}">${esc(x.name)}</button>`).join('');
    this.q('progs').querySelectorAll('button').forEach(b => { b.onclick = () => { o.prog = { ...o.prog, [f]: b.dataset.id }; this.pick = { from: 'bar', i: 0 }; this.changed(); }; });
    const strip = this.q('strip');
    strip.style.setProperty('--n', bars.length);
    strip.innerHTML = bars.map((c, i) => {
      const cls = ['hmbarbtn', this.pick.from === 'bar' && this.pick.i === i ? 'sel' : '', playing?.bar === i + 1 ? 'now' : '', playing && playing.bar % bars.length === i ? 'next' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" style="--c:${c.color}" data-i="${i}" aria-label="Bar ${i + 1}"><b data-i18n-skip>${esc(c.name)}</b><small data-i18n-skip>${esc(c.label)}</small></button>`;
    }).join('');
    strip.querySelectorAll('button').forEach(b => { b.onclick = () => { this.pick = { from: 'bar', i: Number(b.dataset.i) }; this.render(); }; });
    strip.title = progressionLabel(bars);

    this.renderNeck(chord);

    // The chord shown: its arpeggio, its scale and, while the Looper plays it, the bar.
    const facts = `
      <span class="hmnow" style="--c:${chord.color}" data-i18n-skip>${esc(chord.name)}</span>
      <span class="hmfact"><span>Degree</span> <b data-i18n-skip>${esc(chord.label)}</b></span>
      <span class="hmfact"><span>Arpeggio</span> <b data-i18n-skip>${chord.tones.map(n => esc(n.name)).join(' ')}</b></span>
      <span class="hmfact"><span>Scale</span> <b data-i18n-skip>${esc(chord.root.name)}</b> <span>${esc(chord.scale.mode)}</span> <b class="hmnotes" data-i18n-skip>${chord.scale.notes.map(n => esc(n.name)).join(' ')}</b></span>
      <span class="ctlgap"></span>`;
    const live = playing ? `<span class="hmlive"><span>${esc(`Bar ${playing.bar} of ${playing.of}`)}</span> · <span>next</span> <b data-i18n-skip>${esc(bars[playing.bar % bars.length].name)}</b></span>`
      : this.now ? '<span class="hmlive dim">The Looper is playing the progression you sent before.</span>'
      : '<span class="hmhint">Loop it, then play over it: the neck follows the bar.</span>';
    this.q('guide').innerHTML = facts + live;
  }
  /** Frets 0 to 15, high E on top, the nut on the left (on the right for a left-handed player). */
  renderNeck(chord) {
    const W = 1000, OPEN = 46, TOP = 20, GAP = 36, fw = (W - OPEN - 8) / FRETS, H = TOP + 5 * GAP + 44;
    const X = x => this.o.lefty ? W - x : x, cx = f => X(f ? OPEN + (f - 0.5) * fw : OPEN / 2), y = s => TOP + (5 - s) * GAP;
    const mid = TOP + 2.5 * GAP, parts = [];
    parts.push(`<rect x="${Math.min(X(OPEN), X(W - 8))}" y="${TOP - 12}" width="${W - OPEN - 8}" height="${5 * GAP + 24}" rx="6" class="hmwood"/>`);
    for (const m of MARKS) parts.push(`<circle cx="${cx(m)}" cy="${mid}" r="7" class="hminlay"/>`);
    parts.push(`<circle cx="${cx(12)}" cy="${mid - GAP}" r="7" class="hminlay"/><circle cx="${cx(12)}" cy="${mid + GAP}" r="7" class="hminlay"/>`);
    for (let f = 1; f <= FRETS; f++) parts.push(`<line x1="${X(OPEN + f * fw)}" x2="${X(OPEN + f * fw)}" y1="${TOP - 12}" y2="${TOP + 5 * GAP + 12}" class="hmfret"/>`);
    parts.push(`<line x1="${X(OPEN)}" x2="${X(OPEN)}" y1="${TOP - 12}" y2="${TOP + 5 * GAP + 12}" class="hmnut"/>`);
    for (let s = 0; s < 6; s++) parts.push(`<line x1="${X(4)}" x2="${X(W - 8)}" y1="${y(s)}" y2="${y(s)}" class="hmstring" style="stroke-width:${(2.6 - s * 0.32).toFixed(2)}"/>`);
    for (let f = 1; f <= FRETS; f++) parts.push(`<text x="${cx(f)}" y="${H - 8}" class="hmfretno${MARKS.includes(f) || f === 12 ? ' mark' : ''}">${f}</text>`);
    for (const p of neck(chord, FRETS)) {
      const r = p.role === 'scale' ? 13 : 16, text = this.o.show === 'name' ? p.name : p.iv;
      parts.push(`<g class="hmdot ${p.role}"><circle cx="${cx(p.fret)}" cy="${y(p.string)}" r="${r}"/><text x="${cx(p.fret)}" y="${y(p.string)}">${esc(text)}</text></g>`);
    }
    this.q('neck').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(`${chord.name} on the neck`)}" style="--c:${chord.color}">${parts.join('')}</svg>`;
  }
}
