// Study page, "Circle of fifths": the wheel of the twelve keys (majors outside, relative minors inside, the signature
// in the inner ring). A click picks a key; four ways to look at it light the wheel: the chords of the key (a slice of
// three neighbours), its secondary dominants (arrows to the chord each one resolves to), its neighbour keys (one note
// apart) and its key signature. Beside it: the key itself (its chords heard on a click, progressions that walk the
// circle heard once or sent to the Looper, the key opened on the Harmony page), the theory in short, and what to do
// with it on the instrument. The facts come from circle.js.
import { OUTER, OUTER_ALT, INNER, INNER_ALT, SHARPS, FLATS, slice, dominants, neighbours, signature, signatureLabel, keyAt, posOf, CIRCLE_PROGS, circleChords } from './circle.js?v=1.14.0';
import { DEGREE_COLORS, fieldChords } from './harmony.js?v=1.14.0';
import { voicing, voicings, chordEvents } from './keys.js?v=1.14.0';

const KEY = 'frost.study.circle';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mod = (n, m) => ((n % m) + m) % m;
const LENSES = [['chords', 'Chords of the key'], ['dominants', 'Dominants'], ['neighbours', 'Neighbours'], ['signature', 'Signature']];
const TABS = [['key', 'This key'], ['theory', 'Theory'], ['use', 'Use it']];
export const THEORY = [
  ['Fifths around a clock', 'Clockwise, each key is a perfect fifth above the one before: C, G, D, A… Counterclockwise, a fourth above: C, F, Bb… Twelve steps bring you back to C, each key once.'],
  ['One sharp or flat at a time', 'Each step clockwise adds a sharp, each step counterclockwise adds a flat. The new sharp is the 7th of the new key (F# in G); the new flat is its 4th (Bb in F).'],
  ['Neighbours share six notes', 'Keys side by side differ by one note only. That is why music moves easily to a neighbour key and sounds far away when it jumps across the circle.'],
  ['A relative minor inside', 'Each major key has a minor with the same notes, written inside it: Am for C, Em for G. Same notes, another home: the minor starts on the 6th degree.'],
  ['The chords of a key are a slice', 'A key, its two neighbours and the three minors under them are its six chords: I in the middle, IV on the left, V on the right, IIm, VIm and IIIm below. The diminished VII° sits five steps clockwise.'],
  ['Dominants point home', 'A chord tends to resolve to its counterclockwise neighbour: G7 to C, D7 to G, E7 to A. Chains of these moves (VIm–IIm–V–I) are the strongest progressions of tonal music.'],
];
// What to do with it: [title, text, lens to show or progression to hear].
export const USES = [
  ['Find the chords of a song\'s key', 'Pick the key: the lit slice gives its six chords and the diminished. A chord outside the slice is borrowed from the minor or is a secondary dominant.', { lens: 'chords' }],
  ['Transpose and use the capo', 'To move a song up a fifth, turn every chord one step clockwise: C G Am F becomes G D Em C. The degrees stay the same, so the song is the same.', { lens: 'chords' }],
  ['Write strong progressions', 'Walk counterclockwise: VIm–IIm–V–I, or the whole way round. Each chord pulls to the next. Hear it, then loop it and improvise over it.', { prog: 'circle' }],
  ['Secondary dominants', 'Turn the chord a step clockwise from a target into a 7 chord and it leads there: E7 to Am, A7 to Dm, D7 to G. The Dominants view marks them for the key.', { lens: 'dominants' }],
  ['Change key smoothly', 'A neighbour key is the easiest to move to: one note changes. Go through its V7 (D7 to go from C to G) and the ear follows.', { lens: 'neighbours' }],
  ['Read a key signature', 'Count the sharps clockwise from C, the flats counterclockwise. Sharps come in the order F C G D A E B; flats in the reverse, B E A D G C F.', { lens: 'signature' }],
  ['Your pentatonic in a major key', 'The minor pentatonic of the relative minor fits the major key: Em pentatonic over G, Am over C. For the major pentatonic of a root, play your minor box three frets lower (A major = F#m pentatonic).', { lens: 'chords' }],
  ['The guitar\'s tuning', 'From E to A, A to D and D to G the strings go one step counterclockwise each: a fourth up. G to B is a major third, B to E a fourth again. That is why shapes repeat across the strings.', { lens: 'neighbours' }],
  ['Borrowed chords', 'The parallel minor is three steps counterclockwise: C major has no sharps, C minor three flats. Its chords bVII, bVI and IVm give rock and ballads their colour.', { lens: 'chords' }],
];

// Geometry of the wheel (viewBox 640): outer ring the majors, middle ring the minors, inner ring the signatures.
const C = 320, R = { o2: 314, o1: 234, i1: 166, s1: 122 };
const pt = (r, a) => [C + r * Math.sin(a), C - r * Math.cos(a)];
const ang = pos => pos * Math.PI / 6;
const f1 = n => n.toFixed(1);
function sector(r1, r2, pos) {
  const a0 = ang(pos) - Math.PI / 12, a1 = ang(pos) + Math.PI / 12, [x0, y0] = pt(r2, a0), [x1, y1] = pt(r2, a1), [x2, y2] = pt(r1, a1), [x3, y3] = pt(r1, a0);
  return `M${f1(x0)} ${f1(y0)}A${r2} ${r2} 0 0 1 ${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}A${r1} ${r1} 0 0 0 ${f1(x3)} ${f1(y3)}Z`;
}

export class CircleView {
  /** hooks: sound (web/sound.js), tempo() the Looper's bpm, loop(chart) to the Looper, openHarmony(tonic, field). */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.run = null; this.lit = null;
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* private mode */ }
    this.o = { pos: 0, field: 'major', lens: 'chords', tab: 'key', open: 0, ...saved };
    if (!(this.o.pos >= 0 && this.o.pos < 12)) this.o.pos = 0;
    this.build(); this.render();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.o)); } catch { /* private mode */ } }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  build() {
    this.root.innerHTML = `
      <div class="cfleft">
        <span class="stback" data-role="back"></span>
        <div class="hmseg cflens" role="group" aria-label="Look at" data-role="lens">${LENSES.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div>
        <div class="cfwheel" role="group" aria-label="Circle of fifths" data-role="wheel"></div>
      </div>
      <div class="cfside">
        <div class="hmseg cftabs" role="group" aria-label="About the circle" data-role="tabs">${TABS.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div>
        <div class="cfbody" data-role="body"></div>
      </div>`;
    this.q('lens').querySelectorAll('button').forEach(b => { b.onclick = () => { this.o.lens = b.dataset.v; this.changed(); }; });
    this.q('tabs').querySelectorAll('button').forEach(b => { b.onclick = () => { this.o.tab = b.dataset.v; this.changed(); }; });
    this.q('wheel').onclick = e => {
      const s = e.target.closest?.('[data-pos]'); if (!s) return;
      this.stop(); this.o.pos = Number(s.dataset.pos); this.o.field = s.dataset.ring === 'inner' ? 'minor' : 'major'; this.changed();
    };
  }
  changed() { this.save(); this.render(); }
  key() { return keyAt(this.o.pos, this.o.field); }
  /** Where a chord sits on the wheel: majors and dominants outside, minors inside, a diminished at its root outside. */
  placeOf(chord) {
    const pc = chord.root.pc, minor = ['m', 'm7', 'm(7M)'].includes(chord.quality);
    return minor ? { ring: 'inner', pos: posOf(mod(pc + 3, 12)) } : { ring: 'outer', pos: posOf(pc) };
  }
  // ---- sound
  hearChord(chord) {
    if (!this.hooks.sound) return;
    this.stop(); this.hooks.sound.stopAll();
    this.hooks.sound.play(chordEvents(voicing(chord.tones.map(t => t.pc), chord.root.pc), 0, 1.3)).catch(() => {});
    this.lit = this.placeOf(chord); this.renderWheel();
    clearTimeout(this.litTimer); this.litTimer = setTimeout(() => { this.lit = null; this.renderWheel(); }, 1400);
  }
  progChords(id) { const k = this.key(), p = CIRCLE_PROGS[k.field].find(x => x.id === id); return p ? circleChords(k.tonic, k.field, p) : []; }
  listen(id) {
    const sound = this.hooks.sound; if (!sound) return;
    if (this.run?.id === id) { this.stop(); return; }
    this.stop(); sound.stopAll();
    const chords = this.progChords(id);
    const run = sound.progression(voicings(chords), { bpm: this.hooks.tempo?.() || 100,
      onBar: i => { if (this.run === run) { this.lit = this.placeOf(chords[i]); this.render(); } },
      onEnd: () => { if (this.run === run) { this.run = null; this.lit = null; this.render(); } } });
    run.id = id; this.run = run; this.render();
  }
  stop() { if (!this.run) return; const r = this.run; this.run = null; this.lit = null; r.stop(); this.render(); }
  loop(id) {
    const k = this.key(), p = CIRCLE_PROGS[k.field].find(x => x.id === id), chords = this.progChords(id), vo = voicings(chords);
    this.hooks.loop?.({ id: `circle.${k.tonic}.${k.field}.${id}`, beat: k.field === 'major' ? 'Pop' : 'Rock', bars: chords.map((c, i) => ({ name: c.name, color: c.color, notes: vo[i].notes, bass: vo[i].bass })), name: p?.name });
  }
  /** Leaving the page: nothing keeps playing. */
  hidden() { this.stop(); }

  render() {
    const o = this.o;
    for (const [role, v] of [['lens', o.lens], ['tabs', o.tab]]) this.q(role).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    this.renderWheel(); this.renderBody();
  }
  renderWheel() {
    const o = this.o, k = this.key(), parts = [], over = [], marks = new Map(), lens = o.lens;
    const put = (ring, pos, m) => marks.set(`${ring}.${pos}`, { ...(marks.get(`${ring}.${pos}`) || {}), ...m });
    // The key's slice is always there (faint under the other views), with each chord in its degree's colour.
    for (const x of slice(o.pos, o.field)) put(x.ring, x.pos, { color: DEGREE_COLORS[x.d], label: x.label, on: lens === 'chords' ? 2 : 1 });
    put(o.field === 'major' ? 'outer' : 'inner', o.pos, { sel: true });
    if (lens === 'dominants') {
      const doms = dominants(o.pos);
      for (const d of doms) {
        put('outer', d.pos, { dom: d.label });
        const r1 = R.o1 + 18, r2 = d.to.ring === 'outer' ? R.o1 + 26 : R.i1 + 18, [x0, y0] = pt(r1, ang(d.pos)), [x1, y1] = pt(r2, ang(d.to.pos));
        over.push(`<path class="cfarrow" d="M${f1(x0)} ${f1(y0)}Q${C} ${C} ${f1(x1)} ${f1(y1)}" marker-end="url(#cfhead)"/>`);
      }
    }
    if (lens === 'neighbours') {
      const n = neighbours(o.pos);
      put('outer', n.sharp.pos, { nb: `+${n.sharp.to}` }); put('outer', n.flat.pos, { nb: `+${n.flat.to}` });
      put('inner', o.pos, { rel: true });
    }
    const sig = signature(o.pos);
    if (lens === 'signature') {
      const steps = sig.sharps ? Array.from({ length: sig.sharps + 1 }, (_, i) => i) : Array.from({ length: sig.flats + 1 }, (_, i) => mod(-i, 12));
      steps.forEach((p, i) => put('sig', p, { path: i + 1 }));
    }
    if (this.lit) put(this.lit.ring, this.lit.pos, { lit: true });
    const ring = (name, r1, r2, names, alt, lr) => {
      for (let p = 0; p < 12; p++) {
        const m = marks.get(`${name}.${p}`) || {}, cls = ['cfsec', name, m.on === 2 ? 'on' : m.on ? 'faint' : '', m.sel ? 'sel' : '', m.dom ? 'dom' : '', m.nb ? 'nb' : '', m.rel ? 'rel' : '', m.path ? 'path' : '', m.lit ? 'lit' : ''].filter(Boolean).join(' ');
        const [tx, ty] = pt(lr, ang(p)), style = m.color ? ` style="--c:${m.color}"` : '';
        parts.push(`<g class="${cls}"${style} data-pos="${p}" data-ring="${name === 'sig' ? 'outer' : name}"><path d="${sector(r1, r2, p)}"/>`);
        const sub = m.dom || m.nb || (m.on && m.label) || '';
        const main = names ? names[p] : signatureLabel(p);
        parts.push(`<text class="cfname" x="${f1(tx)}" y="${f1(ty - (sub ? 8 : 0))}">${esc(main)}</text>`);
        if (names && alt[p] && !sub) parts.push(`<text class="cfalt" x="${f1(tx)}" y="${f1(ty + 16)}">${esc(alt[p])}</text>`);
        if (sub) parts.push(`<text class="cfsub" x="${f1(tx)}" y="${f1(ty + 13)}">${esc(sub)}</text>`);
        parts.push('</g>');
      }
    };
    ring('outer', R.o1, R.o2, OUTER, OUTER_ALT, (R.o1 + R.o2) / 2);
    ring('inner', R.i1, R.o1, INNER, INNER_ALT, (R.i1 + R.o1) / 2);
    ring('sig', R.s1, R.i1, null, {}, (R.s1 + R.i1) / 2);
    // The centre: the key, and its sharps or flats (the order of all of them in the Signature view).
    const order = sig.sharps ? SHARPS : FLATS, n = sig.sharps || sig.flats;
    const centre = lens === 'signature'
      ? `<text class="cfcorder" x="${C}" y="${C + 34}">${order.map((x, i) => `<tspan class="${i < n ? 'in' : ''}">${esc(x)}</tspan>`).join(' ')}</text>`
      : `<text class="cfcsig" x="${C}" y="${C + 34}">${esc(sig.notes.join(' ') || '♮')}</text>`;
    const html = `<svg viewBox="0 0 640 640" data-i18n-skip>
      <defs><marker id="cfhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="cfheadfill"/></marker></defs>
      ${parts.join('')}<circle class="cfcentre" cx="${C}" cy="${C}" r="${R.s1 - 4}"/>
      <text class="cfckey" x="${C}" y="${C - 6}">${esc(k.name)}</text>${centre}${over.join('')}</svg>`;
    const wheel = this.q('wheel');
    if (this.wheelHtml !== html) { this.wheelHtml = html; wheel.innerHTML = html; }
  }
  renderBody() {
    const o = this.o, k = this.key(), body = this.q('body');
    if (o.tab === 'theory') {
      body.innerHTML = `<ol class="cftheory">${THEORY.map(([t, x]) => `<li><b>${esc(t)}</b> <span>${esc(x)}</span></li>`).join('')}</ol>`;
      return;
    }
    if (o.tab === 'use') {
      body.innerHTML = `<div class="cfuses">${USES.map(([t, x, act], i) => `
        <div class="cfuse${o.open === i ? ' open' : ''}"><button type="button" class="cfusehead" data-open="${i}" aria-expanded="${o.open === i}"><span>${esc(t)}</span><i aria-hidden="true">${o.open === i ? '−' : '+'}</i></button>
        ${o.open === i ? `<p>${esc(x)}</p><div class="cfuseacts">${act.lens ? `<button type="button" class="btn ghost small" data-lens="${act.lens}">Show on the circle</button>` : ''}${act.prog ? `<button type="button" class="btn ghost small" data-listen="${act.prog}">${this.run?.id === act.prog ? 'Stop' : 'Listen'}</button><button type="button" class="btn primary small" data-loop="${act.prog}">Loop it</button>` : ''}</div>` : ''}</div>`).join('')}</div>`;
      body.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => { const i = Number(b.dataset.open); o.open = o.open === i ? -1 : i; const act = USES[i][2]; if (o.open === i && act.lens) o.lens = act.lens; this.changed(); }; });
      body.querySelectorAll('[data-lens]').forEach(b => { b.onclick = () => { o.lens = b.dataset.lens; this.changed(); }; });
      this.wire(body);
      return;
    }
    // This key: its notes, signature, relative, neighbours, chords (heard on a click) and progressions.
    const sig = signature(o.pos), rel = keyAt(o.pos, o.field === 'major' ? 'minor' : 'major'), n = neighbours(o.pos);
    const chords = fieldChords(k.tonic, k.field, false), progs = CIRCLE_PROGS[k.field];
    const sigText = sig.sharps && sig.flats ? `${sig.sharps}# (${SHARPS.slice(0, 6).join(' ')}) / ${sig.flats}b` : sig.sharps ? `${sig.sharps}#: ${sig.notes.join(' ')}` : sig.flats ? `${sig.flats}b: ${sig.notes.join(' ')}` : '0';
    const lensNote = {
      chords: `<span>The lit slice: the chords of the key. Click one below to hear it.</span>`,
      dominants: `<span>Each arrow: a dominant 7 and the chord it resolves to.</span> <span class="cfdoms" data-i18n-skip>${dominants(o.pos).map(d => `<b>${esc(d.name)}</b>→${esc(d.target)} <small>${esc(d.label)}</small>`).join(' · ')}</span>`,
      neighbours: `<span>Clockwise</span> <b data-i18n-skip>${esc(n.sharp.name)}</b>: <b data-i18n-skip>${esc(n.sharp.from)} → ${esc(n.sharp.to)}</b>. <span>Counterclockwise</span> <b data-i18n-skip>${esc(n.flat.name)}</b>: <b data-i18n-skip>${esc(n.flat.from)} → ${esc(n.flat.to)}</b>.`,
      signature: `<span>Sharps clockwise, flats counterclockwise, one more at each step.</span>`,
    }[o.lens];
    body.innerHTML = `
      <div class="cfkeyhead"><b class="cfkeyname" data-i18n-skip>${esc(k.name)}</b> <span>${o.field === 'major' ? 'Major' : 'Minor'}</span></div>
      <dl class="cffacts">
        <dt>Signature</dt><dd data-i18n-skip>${esc(sigText)}</dd>
        <dt>Notes</dt><dd data-i18n-skip>${k.notes.map(x => esc(x.name)).join(' ')}</dd>
        <dt>${o.field === 'major' ? 'Relative minor' : 'Relative major'}</dt><dd data-i18n-skip>${esc(rel.name)}</dd>
      </dl>
      <div class="cfchords">${chords.map(c => `<button type="button" class="hmchordbtn cfchord" style="--c:${c.color}" data-chord="${c.d}"><span class="hmdeg" data-i18n-skip>${esc(c.label)}</span><b data-i18n-skip>${esc(c.name)}</b></button>`).join('')}</div>
      <p class="cfnote">${lensNote}</p>
      <div class="cfprogs">${progs.map(p => `<div class="cfprog"><button type="button" class="btn ghost small" data-listen="${p.id}" aria-pressed="${this.run?.id === p.id}">${this.run?.id === p.id ? '■' : '▶'} <span>${esc(p.name)}</span></button><button type="button" class="hmtool" data-loop="${p.id}" title="Drums, piano and bass on the Looper: play over it">↻</button></div>`).join('')}</div>
      <div class="cfacts"><button type="button" class="btn primary small" data-role="harmony">Open in Compose</button></div>`;
    body.querySelectorAll('[data-chord]').forEach(b => { b.onclick = () => this.hearChord(chords[Number(b.dataset.chord)]); });
    this.q('harmony').onclick = () => { this.stop(); this.hooks.openHarmony?.(k.tonic, k.field); };
    this.wire(body);
  }
  wire(body) {
    body.querySelectorAll('[data-listen]').forEach(b => { b.onclick = () => this.listen(b.dataset.listen); });
    body.querySelectorAll('[data-loop]').forEach(b => { b.onclick = () => { this.stop(); this.loop(b.dataset.loop); }; });
  }
}
