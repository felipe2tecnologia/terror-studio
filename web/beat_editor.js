// The grid where the player writes a beat of their own (Study page, "Drums"): one row a piece, one column a sixteenth or
// a triplet, one to four bars. A tap goes through what the piece can do: normal, loud, open or on the rim, soft, nothing.
import { SLOWEST, FASTEST, UP } from './groove.js?v=1.14.0';

/** The rows: [letter in a lesson, name, what a tap goes through]. o and i are the hi-hat's open stroke and the snare's rim. */
const ROWS = [['c', 'Crash', 'xX'], ['r', 'Ride', 'xXg'], ['h', 'Hi-hat', 'xXog'], ['t', 'First tom', 'xXg'], ['m', 'Second tom', 'xXg'], ['f', 'Floor tom', 'xXg'], ['s', 'Snare', 'xXig'], ['k', 'Kick', 'xXg'], ['p', 'Left foot', 'x']];
const OWN = { o: 'h', i: 's' }, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MOST = 4, empty = n => Object.fromEntries(ROWS.map(([r]) => [r, new Array(n).fill('.')]));

/** A lesson's bars as grids, all in one division; null when they do not fit one (another meter, two divisions at once). */
export function gridOf(lesson) {
  if (!lesson.bars || lesson.meter || lesson.bars.length > MOST) return null;
  const rows = lesson.bars.flatMap(b => Object.entries(b).filter(([k]) => k !== 'H').map(([, v]) => v.length)), n = Math.max(...rows); if (rows.some(x => x !== n)) return null;
  return lesson.bars.map(b => { const g = empty(n); for (const [k, v] of Object.entries(b)) if (k !== 'H') [...v].forEach((c, i) => { if (c !== '.') g[OWN[k] || k][i] = OWN[k] ? k : c; }); return g; });
}
/** The grids as a lesson's bars. */
export const barsFrom = grids => grids.map(g => {
  const out = {}; for (const [r, , ways] of ROWS) { out[r] = g[r].map(c => (ways.includes(c) && !OWN[c] ? c : '.')).join(''); for (const k of 'oi') if (OWN[k] === r) out[k] = g[r].map(c => (c === k ? 'x' : '.')).join(''); }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => /[^.]/.test(v)));
});

export class BeatEditor {
  /** hooks: save(beat), listen(beat), remove(id), close(). beat: { id, name, bpm: [from, to], bars }. */
  constructor(root, hooks) { this.root = root; this.hooks = hooks; this.b = null; root.onclick = e => this.click(e); root.addEventListener('input', e => { if (e.target.dataset.role === 'bname') this.b.name = e.target.value; }); }
  get open() { return !!this.b; }
  /** Starts from a lesson (a copy, or the player's own beat to change) or from an empty bar. */
  start(lesson = null) {
    const own = !!lesson?.own, grids = lesson && gridOf(lesson);
    this.b = { id: own ? lesson.id : `my${Date.now()}`, old: own, name: own ? lesson.name : '', bpm: lesson?.bpm[0] || 70, grids: grids || [empty(16)], k: 0, sure: false }; this.render();
  }
  close() { this.b = null; this.root.replaceChildren(); }
  get beat() { const { id, name, bpm, grids } = this.b; return { id, name, own: true, level: 2, bpm: [bpm, Math.min(FASTEST, bpm + 30)], band: ['pop', 'halves'], bars: barsFrom(grids), tip: '' }; }
  click(e) {
    const t = e.target.closest('button'), b = this.b; if (!t || !b) return;
    if (t.dataset.cell) {
      const [r, i] = t.dataset.cell.split('-'), ways = `${ROWS.find(x => x[0] === r)[2]}.`, g = b.grids[b.k][r]; g[i] = ways[(ways.indexOf(g[i]) + 1) % ways.length]; t.dataset.v = g[i]; return;
    }
    if (t.dataset.bar) { b.k = Number(t.dataset.bar); return this.render(); }
    const act = t.dataset.act; if (act !== 'remove' && b.sure) { b.sure = false; this.render(); }
    ({ add: () => { b.grids.push(structuredClone(b.grids[b.k])); b.k = b.grids.length - 1; this.render(); }, cut: () => { b.grids.splice(b.k, 1); b.k = Math.max(0, b.k - 1); this.render(); },
      wipe: () => { b.grids[b.k] = empty(b.grids[0].k.length); this.render(); }, div: () => { this.divide(Number(t.dataset.n)); this.render(); },
      slower: () => { b.bpm = Math.max(SLOWEST, b.bpm - UP); this.render(); }, faster: () => { b.bpm = Math.min(FASTEST - 20, b.bpm + UP); this.render(); },
      listen: () => this.hooks.listen(this.beat), save: () => this.hooks.save(this.beat), close: () => this.hooks.close(), remove: () => { if (b.sure) this.hooks.remove(b.id); else { b.sure = true; this.render(); } } })[act]?.();
  }
  /** Sixteenths or triplets: what is on the beats stays, the rest has no place in the other. */
  divide(n) { const b = this.b, was = b.grids[0].k.length; if (was !== n) b.grids = b.grids.map(g => Object.fromEntries(Object.entries(g).map(([r, row]) => [r, Array.from({ length: n }, (_, i) => (i % (n / 4) ? '.' : row[i * was / n]))]))); }
  /** The column being heard (0 to 1 of the bar), or null; and the bar it is in. */
  mark(at, bar) { const m = this.root.querySelector('.bemark'); if (!m) return; if (at !== null && bar !== this.b.k) { this.b.k = bar; this.render(true); } const l = this.root.querySelector('.bemark'); l.hidden = at === null; if (at !== null) l.style.setProperty('--at', String(at)); }
  render(playing = this.playing) {
    this.playing = playing; const b = this.b, g = b.grids[b.k], n = g.k.length, per = n / 4, count = per === 4 ? ['', 'e', '&', 'a'] : ['', '·', '·'];
    this.root.innerHTML = `
      <div class="behead"><input type="text" data-role="bname" maxlength="40" placeholder="Name of your beat" value="${esc(b.name)}" aria-label="Name of your beat">
        <div class="hmseg" role="group" aria-label="Division"><button type="button" data-act="div" data-n="16" aria-pressed="${n === 16}" title="Four parts in each beat">Straight</button><button type="button" data-act="div" data-n="12" aria-pressed="${n === 12}" title="Three parts in each beat, as in blues and jazz">Triplets</button></div>
        <div class="hmseg bebars" role="group" aria-label="Bars">${b.grids.map((_, k) => `<button type="button" data-bar="${k}" aria-pressed="${k === b.k}" data-i18n-skip>${k + 1}</button>`).join('')}${b.grids.length < MOST ? '<button type="button" data-act="add" title="One more bar, a copy of this one" aria-label="One more bar">+</button>' : ''}</div>
        <span class="ctlgap"></span><button type="button" class="btn ghost small" data-act="wipe">Clear</button>${b.grids.length > 1 ? '<button type="button" class="btn ghost small" data-act="cut">Remove the bar</button>' : ''}</div>
      <div class="begrid" style="--n:${n}"><span></span>${Array.from({ length: n }, (_, i) => `<i class="${i % per ? '' : 'on'}" data-i18n-skip>${i % per ? count[i % per] : i / per + 1}</i>`).join('')}
        ${ROWS.map(([r, name]) => `<b class="be-${r}">${name}</b>${g[r].map((v, i) => `<button type="button" class="be-${r}${i % per ? '' : ' on'}" data-cell="${r}-${i}" data-v="${v}" aria-label="${name}" title="${name}"></button>`).join('')}`).join('')}
        <div class="bemark" hidden></div></div>
      <div class="befoot"><p>Tap a square again for loud, soft and none. On the hi-hat there is also the open stroke; on the snare, the rim.</p>
        <div class="drbpm"><button type="button" class="btn ghost" data-act="slower" aria-label="Slower">−</button><span><b>${b.bpm}</b><small>BPM</small></span><button type="button" class="btn ghost" data-act="faster" aria-label="Faster">+</button></div>
        ${b.old ? `<button type="button" class="btn ghost bedel${b.sure ? ' sure' : ''}" data-act="remove">${b.sure ? 'Delete for good?' : 'Delete'}</button>` : ''}<button type="button" class="btn ghost" data-act="close">Close</button><button type="button" class="btn ghost" data-act="listen">${playing ? 'Stop' : 'Listen'}</button><button type="button" class="btn primary" data-act="save">Save</button></div>`;
  }
}
