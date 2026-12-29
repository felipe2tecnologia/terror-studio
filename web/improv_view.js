// "What to play over the chord", a lesson of Learn drawn over the Harmony page's own rows: for the chord shown, what it does in the key and why,
// every scale and arpeggio that fits over it from the safest to the most tense, and its inversions. Each idea is drawn
// on the neck (or the keyboard) with what each note becomes over the chord, explained, and heard over the chord or over
// the whole progression. It follows the bar while the Looper plays, so you can play along looking only at it.
// The theory is in improv.js; the page (harmony_view.js, the host) keeps the chord, the bars and the sound.
import { scalesFor, arpeggiosFor, inversionsOf, functionOf, scaleLine, LEVEL_NAMES } from './improv.js?v=1.14.0';
import { arpeggioLine } from './melody.js?v=1.14.0';
import { shapes, nearestShape, vary, chordOf, TUNING, BASS_TUNING } from './harmony.js?v=1.14.0';
import { voicing, chordEvents } from './keys.js?v=1.14.0';
import { pianoSvg } from './piano.js?v=1.14.0';
import { degreeName } from './melody.js?v=1.14.0';
import { neckWidth, keysHeight, settle, onResize } from './fit.js?v=1.14.0';
import { lessonBack } from './frame.js?v=1.14.0';

const mod = (n, m) => ((n % m) + m) % m;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const FRETS = 15, MARKS = [3, 5, 7, 9, 12, 15], STRONG = ['rest', 'chord', 'guide'];
const move = st => (st === 0 ? '=' : `${st < 0 ? '↓' : '↑'}${{ 1: '½', 2: '1', 3: '1½', 4: '2', 5: '2½', 6: '3' }[Math.abs(st)]}`);

/**
 * Notes over a chord on the guitar's neck, the bass's or the keyboard (o: the page's choices): the notes of the chord big,
 * the others small, each in the colour of what it does over the chord. notes: [{ pc, name, iv, kind }]. first: the pitch
 * class ringed (a root); strong: Set of 'string.fret', the only places drawn whole (a shape), the rest faint; only: the
 * keys marked on the keyboard (MIDI); aims: Set of pitch classes to land on, big and ringed, with the others small;
 * ahead: [{ pc, name }], where the next chord's notes to land on are, as dashed rings.
 */
export function neckSvg(o, base, notes, { box = null, first = null, strong = null, only = null, aims = null, ahead = [] } = {}) {
  const text = n => (o.show === 'name' ? n.name : degreeName(n.iv)), bass = o.inst === 'bass', tuning = bass ? BASS_TUNING : TUNING, L = tuning.length - 1, kinds = new Map(notes.map(n => [n.pc, n]));
  if (o.inst === 'keys') {
    const as = { rest: 'root', chord: 'chord', guide: 'chord', color: 'tension', pull: 'tension', avoid: 'scale' }, marks = new Map();
    for (const m of only || Array.from({ length: 36 }, (_, i) => 48 + i)) { const n = kinds.get(mod(m, 12)); if (n) marks.set(m, { role: aims ? (aims.has(n.pc) ? 'root' : 'scale') : as[n.kind], label: text(n) }); }
    const { svg, W, H } = pianoSvg({ from: 36, to: 83, marks, W: 1000, H: keysHeight(box) });
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(`${base.name} on the keyboard`)}" style="--c:${base.color}">${svg}</svg>`;
  }
  const OPEN = 46, TOP = 18, GAP = bass ? 50 : 34, H = TOP + L * GAP + 40, W = neckWidth(box, H), fw = (W - OPEN - 8) / FRETS;
  const X = x => (o.lefty ? W - x : x), cx = f => X(f ? OPEN + (f - 0.5) * fw : OPEN / 2), cy = s => TOP + (L - s) * GAP, p = [];
  p.push(`<rect x="${Math.min(X(OPEN), X(W - 8))}" y="${TOP - 12}" width="${W - OPEN - 8}" height="${L * GAP + 24}" rx="6" class="hmwood"/>`);
  for (let f = 1; f <= FRETS; f++) p.push(`<line x1="${X(OPEN + f * fw)}" x2="${X(OPEN + f * fw)}" y1="${TOP - 12}" y2="${TOP + L * GAP + 12}" class="hmfret"/><text x="${cx(f)}" y="${H - 6}" class="hmfretno${MARKS.includes(f) ? ' mark' : ''}">${f}</text>`);
  p.push(`<line x1="${X(OPEN)}" x2="${X(OPEN)}" y1="${TOP - 12}" y2="${TOP + L * GAP + 12}" class="hmnut"/>`);
  for (let s = 0; s <= L; s++) p.push(`<line x1="${X(4)}" x2="${X(W - 8)}" y1="${cy(s)}" y2="${cy(s)}" class="hmstring" style="stroke-width:${(bass ? 4.2 - s * 0.6 : 2.6 - s * 0.32).toFixed(2)}"/>`);
  tuning.forEach((open, s) => { for (let f = 0; f <= FRETS; f++) {
    const pc = mod(open + f, 12), n = kinds.get(pc), to = ahead.find(a => a.pc === pc);
    if (to) p.push(`<g class="hmdot phr next${n ? ' over' : ''}"><circle cx="${cx(f)}" cy="${cy(s)}" r="${n ? 18.5 : 12}"/>${n ? '' : `<text x="${cx(f)}" y="${cy(s)}">${esc(to.name)}</text>`}</g>`);
    if (!n) continue;
    if (strong && !strong.has(`${s}.${f}`)) { p.push(`<g class="hmdot ghost chord"><circle cx="${cx(f)}" cy="${cy(s)}" r="8"/></g>`); continue; }
    const big = aims ? aims.has(pc) : STRONG.includes(n.kind) || !!strong;
    p.push(`<g class="hmdot feel ${n.kind}${pc === first ? ' arproot' : ''}${aims ? (big ? ' aim' : ' rest2') : ''}"><circle cx="${cx(f)}" cy="${cy(s)}" r="${big ? 15 : 12}"/><text x="${cx(f)}" y="${cy(s)}"${big ? '' : ' style="font-size:11.5px"'}>${esc(text(n))}</text></g>`);
  } });
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(`${base.name} on the neck`)}" style="--c:${base.color}">${p.join('')}</svg>`;
}

export class ImprovView {
  constructor(host) {
    this.host = host; this.open = false;
    const box = this.box = document.createElement('div');
    box.className = 'hmpage'; box.hidden = true;
    box.innerHTML = '<div class="imp" role="region" aria-label="What to play over this chord"></div>';
    host.root.append(box);
    box.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) this.click(b.dataset); };
    document.addEventListener('keydown', e => {
      if (!this.open || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { if (!this.host.pop) box.querySelector('[data-leave-lesson]')?.click(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); this.go(e.key === 'ArrowLeft' ? -1 : 1); }
    });
  }
  /** The lesson is opened or left (the host's enter and leave). */
  shown(on) {
    if (on === this.open) return; this.open = on; this.box.hidden = !on;
    if (!on && this.host.playback?.imp) this.host.stopListen(true);
  }
  click(d) {
    const h = this.host;
    if (d.do === 'prev' || d.do === 'next') this.go(d.do === 'prev' ? -1 : 1);
    else if (d.do === 'hear') { h.stopListen(true); this.hear(); this.render(); }
    else if (d.do === 'all') this.playAll();
    else if (d.do === 'labels') { h.o.show = h.o.show === 'name' ? 'iv' : 'name'; h.save(); h.render(); }
    else if (d.kind) { h.o.imp = { k: d.kind, id: d.id }; h.stopListen(true); h.save(); h.render(); this.hear(); }
  }
  /** The chord before or after: a bar of the progression, or a chord of the key. */
  go(dir) {
    const h = this.host, bars = h.pick.from === 'bar' ? h.bars().length : 0, n = bars || 7;
    h.stopListen(true); h.pick = { from: bars ? 'bar' : 'field', i: mod(h.pick.i + dir, n) }; if (!bars) h.fieldVar = ''; h.render();
  }
  /** Everything about the chord shown, and the idea chosen (or, when this chord has not got it, its own scale). */
  now() {
    const h = this.host, cur = h.current, base = cur.base, next = h.nextChord(cur), o = h.o, want = o.imp || {};
    const list = { scale: scalesFor(base, { next, field: o.field }), arp: arpeggiosFor(base), inv: inversionsOf(base, next) };
    const k = list[want.k] ? want.k : 'scale', on = list[k].find(x => x.id === want.id) || (k === 'scale' ? list.scale.find(x => x.id === 'mode') : list[k][0]);
    return { h, cur, base, next, list, k, on, fn: functionOf(base, o.tonic, o.field) };
  }
  render() {
    if (!this.open || !this.host.current) return;
    const N = this.now(), { h, base, next, list, k, on, fn } = N, o = h.o, bars = h.bars(), inBars = h.pick.from === 'bar' && bars.length;
    const held = document.activeElement?.closest?.('.imp button'), key = held && (held.dataset.do ? `[data-do="${held.dataset.do}"]` : `[data-kind="${held.dataset.kind}"][data-id="${held.dataset.id}"]`);
    const playing = !!h.playback?.imp, sound = h.hooks.sound ? '' : ' disabled';
    const row = (kind, x, name, small, extra = '') => `<button type="button" class="improw lv${x.lv}" data-kind="${kind}" data-id="${x.id}" aria-pressed="${k === kind && x === on}" title="${esc(x.text)}"><i aria-hidden="true"></i>${name}${extra}<small data-i18n-skip>${esc(small)}</small></button>`;
    const title = k === 'scale' ? `<b data-i18n-skip>${esc(on.root)}</b> <b>${esc(on.name)}</b>` : `<b data-i18n-skip>${esc(k === 'inv' ? on.chord.name : on.name)}</b>`;
    const facts = k === 'scale' ? `<span><span>Notes</span> <b data-i18n-skip>${on.notes.map(n => esc(n.name)).join(' ')}</b></span><span><span>Formula</span> <b data-i18n-skip>${esc(on.own)}</b></span>`
      : k === 'arp' ? `<span><span>Notes</span> <b data-i18n-skip>${on.notes.map(n => esc(n.name)).join(' ')}</b></span>${on.id === 'own' ? '' : `<span><span>sounds like</span> <b data-i18n-skip>${esc(on.sound)}</b></span>`}`
      : on.move ? `<span><span>The bass into the next chord</span> <b data-i18n-skip>${esc(on.bass.name)} → ${esc(on.move.to.name)} ${move(on.move.st)}</b></span>${on.smooth ? '<span class="impstar">★ <span>the bass moves by step</span></span>' : ''}` : '';
    this.box.firstChild.innerHTML = `
      <div class="hmtop">
        ${lessonBack('improv')}
        <button type="button" class="hmtool" data-do="prev" aria-label="Previous chord" title="Previous chord (←)">‹</button>
        <span class="hmnow" style="--c:${base.color}" data-i18n-skip>${esc(base.name)}</span>
        <button type="button" class="hmtool" data-do="next" aria-label="Next chord" title="Next chord (→)">›</button>
        <span class="impwhere"><b data-i18n-skip>${esc(base.label)}</b> <span>${inBars ? esc(`Bar ${h.pick.i + 1} of ${bars.length}`) : 'Chord of the key'}</span>${next ? ` · <span>next</span> <b data-i18n-skip>${esc(next.name)}</b>` : ''}</span>
        <span class="ctlgap"></span>
        <button type="button" class="btn hmpick" data-pop="prog" aria-haspopup="true" title="Progressions and saved sequences"><b>Progression</b> <i aria-hidden="true">▾</i></button>
        <button type="button" class="btn" data-do="labels" title="What each dot says: the interval over the chord or the note">${o.show === 'name' ? 'Intervals' : 'Notes'}</button>
        <button type="button" class="btn" data-do="hear" title="The idea chosen, over this chord"${sound}>▶ Over the chord</button>
        <button type="button" class="btn primary" data-do="all" aria-pressed="${playing}" title="The same idea over every chord of the progression, once, at the Looper's tempo"${inBars ? sound : ' disabled'}>${playing ? 'Stop' : '▶ Over the progression'}</button>
      </div>
      <div class="hmneck impneck${o.inst === 'keys' ? ' keys' : ''}">${this.neck(N)}</div>
      <div class="impwhy"><div class="imptitle"><i class="implv lv${on.lv}">${LEVEL_NAMES[on.lv]}</i> ${title}${k === 'inv' ? '' : ` <span>over</span> <b data-i18n-skip>${esc(base.name)}</b>`}${facts ? `<span class="impfacts">${facts}</span>` : ''}</div><p>${esc(on.text)}</p></div>
      <div class="impcols">
        <section><h3>Function</h3>
          <div class="impfn ${fn.func}"><b>${esc(fn.title)}</b><p>${esc(fn.text)}</p></div>
          <h3>Inversions</h3>${list.inv.map(x => row('inv', x, `<b data-i18n-skip>${esc(x.chord.name)}</b>`, x.move ? `${x.bass.name}→${x.move.to.name} ${move(x.move.st)}` : x.bass.name, x.smooth ? '<em aria-hidden="true">★</em>' : '')).join('')}</section>
        <section><h3>Scales</h3>${list.scale.map(x => row('scale', x, `<b data-i18n-skip>${esc(x.root)}</b><span>${esc(x.name)}</span>`, x.own, x.id === 'mode' ? '<em>of the key</em>' : '')).join('')}</section>
        <section><h3>Arpeggios</h3>${list.arp.map(x => row('arp', x, `<b data-i18n-skip>${esc(x.name)}</b>`, x.id === 'own' ? x.notes.map(n => n.iv).join(' ') : `= ${x.sound}`, x.id === 'own' ? '<em>the chord</em>' : '')).join('')}
          <p class="impkey">${[1, 2, 3].map(l => `<i class="implv lv${l}">${LEVEL_NAMES[l]}</i>`).join(' ')}</p></section>
      </div>`;
    const box = this.box.querySelector('.impneck'), draw = () => { box.innerHTML = this.neck(N, box); };   // drawn again for the box it got
    draw(); settle(box, draw); onResize(box, draw);
    if (key) this.box.querySelector(key)?.focus();
  }
  /** The idea on the neck, the idea's own root ringed; an inversion as a shape, with the chord's notes faint around it. */
  neck({ h, cur, base, k, on }, box = null) {
    const o = h.o; if (k !== 'inv') return neckSvg(o, base, on.notes, { box, first: on.notes[0].pc });
    const v = voicing(on.chord.tones.map(t => t.pc), on.bass.pc); let shape = null;
    if (o.inst !== 'bass') { const all = shapes(on.chord); shape = all[nearestShape(all, cur.list?.[cur.k]?.frets)] || null; }
    return neckSvg(o, base, arpeggiosFor(base)[0].notes, { box, first: on.bass.pc, only: [v.bass, ...v.notes], strong: shape && new Set(shape.notes.map(n => `${n.string}.${n.fret}`)) });
  }
  /** The idea chosen, over the chord: the chord, then the scale or the arpeggio going up; an inversion is played as it is
   *  and then as an arpeggio from its bass, into the next chord when there is one. */
  hear() {
    const { h, base, next, k, on } = this.now(), sound = h.hooks.sound; if (!sound) return;
    const say = (c, at, dur, gain) => chordEvents(voicing(c.tones.map(t => t.pc), (c.bass || c.root).pc), at, dur, gain);
    const up = (pcs, at, each) => { const root = 60 + mod(pcs[0], 12), m = [...pcs.map(x => root + mod(x - pcs[0], 12)).sort((a, b) => a - b), root + 12]; return m.map((midi, i) => ({ at: at + i * each, midi, dur: i === m.length - 1 ? 1 : each * 1.2, kind: 'lead' })); };
    sound.stopAll();
    let ev;
    if (k === 'inv') { const pcs = on.chord.tones.map(t => t.pc), line = up([on.bass.pc, ...pcs.filter(x => x !== on.bass.pc)], 1.1, 0.24); ev = [...say(on.chord, 0, 2.4, 0.7), ...line, ...(next ? say(next, 2.7, 1.4, 0.7) : [])]; }
    else ev = [...say(base, 0, 3.4, 0.5), ...up(on.notes.map(n => n.pc), 0.5, k === 'scale' ? 0.22 : 0.26)];
    sound.play(ev).catch(() => {});
  }
  /** The same idea over every chord of the progression, with the comping chosen on the page. */
  playAll() {
    const h = this.host, { k, on } = this.now(), field = h.o.field;
    if (h.playback) { h.stopListen(); return; }
    if (k === 'inv') { h.playOver('imp', () => [], c => vary(c, on.id === '/0' ? '' : on.id)); return; }
    h.playOver('imp', (bases, beats) => (k === 'scale' ? scaleLine(bases, beats, on.id, field)
      : arpeggioLine(bases, beats, on.id, c => { const l = arpeggiosFor(c); return l.find(a => a.id === on.id) || l[0]; })));
  }
}
