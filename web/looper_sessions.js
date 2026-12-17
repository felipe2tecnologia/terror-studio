// Looper sessions: many saved sessions in this browser, each with a name, and a session as a file to keep or carry.
//
// In the browser (IndexedDB, store 'looper' of the 'terror-studio' database) the list is kept under 'index' and each
// session under 'sess:<id>'. The single session the page saved before there was a list stays where it was ('ultima')
// and shows in the list as one more entry: nothing of it is rewritten or lost.
//
// The file (.terrorloop): the text TERRORLOOP1 and a line break, the length of a JSON header (4 bytes, little-endian),
// the header (the session with each channel of audio replaced by its place in the data), padding to 4 bytes and the
// audio as 32-bit floats, as the looper keeps it (nothing is lost or rounded).
export const LEGACY = 'ultima', INDEX = 'index', EXT = '.terrorloop';
const MAGIC = 'TERRORLOOP1\n', SECTION_NAMES = ['A', 'B', 'C'];
const keyOf = id => (id === LEGACY ? LEGACY : `sess:${id}`);

/** What the list shows of a session: each used section with its bars (with a tempo), seconds and tracks; the total of
 *  tracks and seconds of audio, and the size in bytes. */
export function summarize(session) {
  const rate = session?.rate || 44100, bar = session?.bpm ? 60 / session.bpm * rate * (session.beats || 4) : 0;
  let tracks = 0, bytes = 0;
  const sections = (session?.sections || []).map((s, i) => {
    const n = (s.tracks || []).filter(Boolean);
    tracks += n.length; for (const t of n) for (const c of t.mix || []) bytes += c.length * 4;
    return s.len ? { name: SECTION_NAMES[i] || String(i + 1), bars: bar ? Math.max(1, Math.round(s.len / bar)) : 0, seconds: Math.round(s.len / rate * 10) / 10, tracks: n.length } : null;
  }).filter(Boolean);
  return { sections, tracks, bytes, bpm: session?.bpm || 0 };
}

/** The session as a file (ArrayBuffer). meta: { name, at } kept in the header. */
export function encodeSession(session, meta = {}) {
  const chunks = []; let at = 0;
  const place = arr => { const f = arr instanceof Float32Array ? arr : Float32Array.from(arr); chunks.push(f); const p = { o: at, n: f.length }; at += f.length; return p; };
  const head = { meta, session: { ...session, sections: session.sections.map(s => ({ ...s, tracks: (s.tracks || []).map(t => (t ? { ...t, mix: t.mix.map(place) } : null)) })) } };
  const json = new TextEncoder().encode(JSON.stringify(head)), top = MAGIC.length + 4 + json.length, pad = (4 - (top % 4)) % 4;
  const buf = new ArrayBuffer(top + pad + at * 4), bytes = new Uint8Array(buf);
  for (let i = 0; i < MAGIC.length; i++) bytes[i] = MAGIC.charCodeAt(i);
  new DataView(buf).setUint32(MAGIC.length, json.length, true); bytes.set(json, MAGIC.length + 4);
  const audio = new Float32Array(buf, top + pad); let o = 0; for (const c of chunks) { audio.set(c, o); o += c.length; }
  return buf;
}

/** A file back to { meta, session }; throws when it is not a looper session. */
export function decodeSession(buf) {
  const bytes = new Uint8Array(buf);
  if (bytes.length < MAGIC.length + 4 || String.fromCharCode(...bytes.subarray(0, MAGIC.length)) !== MAGIC) throw new Error('This file is not a looper session.');
  const n = new DataView(buf).getUint32(MAGIC.length, true), top = MAGIC.length + 4 + n, pad = (4 - (top % 4)) % 4;
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(MAGIC.length + 4, top))), count = (buf.byteLength - top - pad) / 4;
  if (!head?.session?.sections || !Number.isInteger(count)) throw new Error('This file is not a looper session.');
  const audio = new Float32Array(buf, top + pad, count);
  const take = p => { if (!(p && p.o >= 0 && p.n >= 0 && p.o + p.n <= count)) throw new Error('This session file is incomplete.'); return audio.slice(p.o, p.o + p.n); };
  head.session.sections = head.session.sections.map(s => ({ ...s, tracks: (s.tracks || []).map(t => (t ? { ...t, mix: t.mix.map(take) } : null)) }));
  return { meta: head.meta || {}, session: head.session };
}

/** The saved sessions, newest first; the one saved before the list is added to it the first time. kv: { get, put, del }
 *  (async, the page's IndexedDB). */
export async function listSessions(kv) {
  let list = (await kv.get(INDEX).catch(() => null)) || [];
  if (!list.some(x => x.id === LEGACY)) {
    const old = await kv.get(LEGACY).catch(() => null);
    if (old) { list = [...list, { id: LEGACY, name: '', at: 0, summary: summarize(old) }]; await kv.put(INDEX, list); }
  }
  return [...list].sort((a, b) => (b.at || 0) - (a.at || 0));
}
/** Saves under a new id, or over `id`. Returns the list entry. */
export async function saveSession(kv, { name, session, id = null, now = Date.now() }) {
  const list = await listSessions(kv);
  const key = id || `${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const entry = { id: key, name: String(name || '').trim().slice(0, 60), at: now, summary: summarize(session) };
  await kv.put(keyOf(key), session);
  await kv.put(INDEX, [...list.filter(x => x.id !== key), entry]);
  return entry;
}
export async function loadSession(kv, id) { return kv.get(keyOf(id)); }
export async function deleteSession(kv, id) {
  const list = await listSessions(kv);
  await kv.del(keyOf(id)); await kv.put(INDEX, list.filter(x => x.id !== id));
}
/** The entry with this name (case and spaces ignored), if any. */
export function named(list, name) { const n = String(name || '').trim().toLowerCase(); return n ? list.find(x => (x.name || '').trim().toLowerCase() === n) : null; }
