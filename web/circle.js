// The circle of fifths for the Study page: the twelve major keys clockwise a fifth apart (C at the top), their
// relative minors inside, the key signature of each, and what the circle shows about a key: its chords (a slice of
// three neighbours), its secondary dominants, its neighbour keys (one note apart) and its signature.
// Plain functions, no DOM: tests/js/study.mjs checks them.
import { scaleOf, chordOf, keyName } from './harmony.js?v=1.14.0';

const mod = (n, m) => ((n % m) + m) % m;
/** The names shown on the circle, position 0 (top) to 11 clockwise; the enharmonic twin where both are used. */
export const OUTER = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
export const OUTER_ALT = { 5: 'Cb', 6: 'Gb', 7: 'C#' };
export const INNER = ['Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm'];
export const INNER_ALT = { 5: 'Abm', 6: 'Ebm', 7: 'A#m' };
export const SHARPS = ['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#'];
export const FLATS = ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb'];

/** The major key's tonic (pitch class) at a position, and the position of a major tonic. */
export const pcOf = pos => mod(pos * 7, 12);
export const posOf = pc => mod(pc * 7, 12);
/** The relative minor's tonic of the major key at `pos` (A for C). */
export const minorPc = pos => mod(pcOf(pos) + 9, 12);

/** Sharps or flats of the key at a position: { sharps, flats, notes } (position 6 is both: 6 sharps or 6 flats). */
export function signature(pos) {
  pos = mod(pos, 12);
  const sharps = pos <= 6 ? pos : 0, flats = pos >= 6 ? 12 - pos : 0;
  return { sharps, flats, notes: sharps ? SHARPS.slice(0, sharps) : FLATS.slice(0, flats) };
}
/** "1#", "3b", "0", "6# / 6b": the signature as written on the inner ring. */
export function signatureLabel(pos) {
  const s = signature(pos);
  return s.sharps && s.flats ? `${s.sharps}# / ${s.flats}b` : s.sharps ? `${s.sharps}#` : s.flats ? `${s.flats}b` : '0';
}

/**
 * The chords of a key on the circle: [{ ring: 'outer' | 'inner', pos, label, d }]. Major (the key at pos): I in the
 * middle, IV left, V right, the minors IIm, VIm, IIIm under them and VII° five steps clockwise. Minor (the relative
 * minor at pos): Im, IVm, Vm inside, bIII, bVI, bVII outside, II° five steps clockwise.
 */
export function slice(pos, field = 'major') {
  const p = k => mod(pos + k, 12);
  return field === 'major'
    ? [{ ring: 'outer', pos: p(0), label: 'I', d: 0 }, { ring: 'outer', pos: p(-1), label: 'IV', d: 3 }, { ring: 'outer', pos: p(1), label: 'V', d: 4 },
      { ring: 'inner', pos: p(-1), label: 'IIm', d: 1 }, { ring: 'inner', pos: p(0), label: 'VIm', d: 5 }, { ring: 'inner', pos: p(1), label: 'IIIm', d: 2 },
      { ring: 'outer', pos: p(5), label: 'VII°', d: 6, dim: true }]
    : [{ ring: 'inner', pos: p(0), label: 'Im', d: 0 }, { ring: 'inner', pos: p(-1), label: 'IVm', d: 3 }, { ring: 'inner', pos: p(1), label: 'Vm', d: 4 },
      { ring: 'outer', pos: p(0), label: 'bIII', d: 2 }, { ring: 'outer', pos: p(-1), label: 'bVI', d: 5 }, { ring: 'outer', pos: p(1), label: 'bVII', d: 6 },
      { ring: 'outer', pos: p(5), label: 'II°', d: 1, dim: true }];
}

/**
 * Secondary dominants of a major key (or of the relative major of a minor key): for each chord of the key that can be
 * resolved to (II, III, IV, V, VI), the dominant 7 a fifth above it, one step clockwise from its root on the circle.
 * [{ pos (of the dominant's root on the outer ring), label ('V/V'), name ('D7'), target ('G'), to: { ring, pos } }].
 */
export function dominants(pos) {
  const major = mod(pos, 12);                        // a minor key on the inner ring shares its relative major's chords
  const s = slice(major, 'major').filter(x => !x.dim && x.label !== 'I');
  const tonic = pcOf(major), notes = scaleOf(tonic, 'major');
  return s.map(x => {
    const root = notes[x.d], dpos = mod(posOf(root.pc) + 1, 12), dname = `${keyName(pcOf(dpos), 'major')}7`;
    return { pos: dpos, label: `V/${x.label.replace('m', '')}`, name: dname, target: `${root.name}${x.ring === 'inner' ? 'm' : ''}`, to: { ring: x.ring, pos: x.pos } };
  });
}

/** Moving to a neighbour: clockwise the 4th of the key goes up a half step (F to F# from C to G); counterclockwise its
 *  7th comes down a half step (B to Bb from C to F). { pos, name, from, to } for each side. */
export function neighbours(pos) {
  const notes = scaleOf(pcOf(pos), 'major'), up = scaleOf(pcOf(pos + 1), 'major'), down = scaleOf(pcOf(pos - 1), 'major');
  return {
    sharp: { pos: mod(pos + 1, 12), name: keyName(pcOf(pos + 1), 'major'), from: notes[3].name, to: up[6].name },
    flat: { pos: mod(pos - 1, 12), name: keyName(pcOf(pos - 1), 'major'), from: notes[6].name, to: down[3].name },
  };
}

/** The key at a position, as the Harmony page names it: { tonic, field, name, notes (spelled scale) }. */
export function keyAt(pos, field = 'major') {
  const tonic = field === 'major' ? pcOf(pos) : minorPc(pos);
  return { tonic, field, name: keyName(tonic, field) + (field === 'minor' ? 'm' : ''), notes: scaleOf(tonic, field) };
}

// Progressions the circle explains, as degrees of the key (one chord a bar).
export const CIRCLE_PROGS = {
  major: [
    { id: 'cadence', name: 'I–IV–V–I', bars: [{ d: 0 }, { d: 3 }, { d: 4 }, { d: 0 }], tetrad: false },
    { id: 'turn', name: 'VIm–IIm–V–I', bars: [{ d: 5 }, { d: 1 }, { d: 4 }, { d: 0 }], tetrad: true },
    { id: 'circle', name: 'Around the circle', bars: [0, 3, 6, 2, 5, 1, 4, 0].map(d => ({ d })), tetrad: true },
  ],
  minor: [
    { id: 'cadence', name: 'Im–IVm–V–Im', bars: [{ d: 0 }, { d: 3 }, { d: 4, q: '7' }, { d: 0 }], tetrad: false },
    { id: 'turn', name: 'IIm7(b5)–V7–Im', bars: [{ d: 1 }, { d: 4, q: '7' }, { d: 0 }, { d: 0 }], tetrad: true },
    { id: 'circle', name: 'Around the circle', bars: [0, 3, 6, 2, 5, 1, { d: 4, q: '7' }, 0].map(d => (typeof d === 'number' ? { d } : d)), tetrad: true },
  ],
};
/** The chords of one of those progressions in the key. */
export function circleChords(tonic, field, prog) { return prog.bars.map(spec => chordOf(tonic, field, spec, prog.tetrad)); }
