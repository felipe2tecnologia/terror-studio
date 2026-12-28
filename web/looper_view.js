// Looper page: a live looper that runs in this browser, with the GP-5 as its audio interface. The pedal's USB input
// brings the finished guitar sound (after Frost's effects) and the pedal mixes what the page plays into its outputs, so
// loops keep your tone and you play over them through the same amp. The footswitch controller switches between two
// modes with B+C pressed together: Effects (the presses go to the GP-5 as set on the Controller page) and Loop (they
// play the looper); holding D in Loop mode enters drum mode, where A, B and C play drums. Loops keep running in Effects
// mode, so you can change presets and come back to overdub. Sections (A, B, C), a drum machine, track effects, WAV
// export, a section editor and mixer (cut a bar or any part of every track, move the start, volume, pan, mute and solo)
// and saved sessions (each with a name, kept in this browser or as a file: looper_sessions.js) complete it. The GP-5 shows the looper on its light and screen (CC 42-44 on channel 16).
// A loop from the Community page opens on track 1 to be recorded over, and the mix is shared back as a reply.
import { TRACKS, FOOT_MAP, DRUM_MAP, PIECES, DRUM_PAGES, footMapNow } from './looper_engine.js?v=1.14.0';
import { detectPitch, noteOf } from './tuner.js?v=1.14.0';
import { LEGACY, EXT, encodeSession, decodeSession, listSessions, saveSession, loadSession, deleteSession, named } from './looper_sessions.js?v=1.14.0';
import { GP5, guitarInput, onAndroid } from './guitar_input.js?v=1.14.0';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const STATE_LABEL = { empty: 'Empty', count: 'Count-in', arm: 'Waiting for the bar', rec: 'Recording', dub: 'Overdubbing', play: 'Playing', stop: 'Stopped' };
const LED_STATE = { count: 5, arm: 5, rec: 2, dub: 3, play: 4 };
const TEMPO_KEY = 'frost.looper.tempo';
const TEMPO_DEFAULT = { bpm: 100, beats: 4, countBars: 1, quantize: true, metro: false, clickGain: 0.3, qstart: true, decay: 1, fadeStop: false, fixedBars: 0, recGain: 12, chords: true, chordGain: 0.6 };   // recGain in dB
const OFFSET_KEY = 'frost.looper.offset';
// The audio, once started on this page, starts again by itself on the next visit ('on'); Stop audio turns that off.
const AUDIO_KEY = 'frost.looper.audio', DEVICE_KEY = 'frost.looper.devices';
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const RING = 2 * Math.PI * 42;
// The section editor and mixer: a colour per track; volume sliders in dB (the left end is silence).
const TRACK_COLORS = ['#ff5a6e', '#3cc7ff', '#39e07a', '#ffb020'], DB_MIN = -40;
const dbOf = g => (g > 0 ? Math.max(DB_MIN, 20 * Math.log10(g)) : DB_MIN);
const gainOf = db => (db <= DB_MIN ? 0 : 10 ** (db / 20));
const dbText = g => { if (!(g > 0.01)) return '−∞'; const d = 20 * Math.log10(g); return `${d > 0.05 ? '+' : d < -0.05 ? '−' : ''}${Math.abs(d).toFixed(1)} dB`; };
const panText = p => (Math.abs(p) < 0.02 ? '•' : p < 0 ? `◀ ${Math.round(-p * 100)}` : `${Math.round(p * 100)} ▶`);
const SS_PAGE = 6;
const SECTION_NAMES = ['A', 'B', 'C'];
// Ready beats, one bar of 16 steps; the rows follow PIECES (kick, snare, hi-hat, open hat, clap, crash, toms, rim).
// A beat with `swing` plays its "and"s late (0.66: the triplet feel of a shuffle or a blues).
export const BEATS = {
  'Blues shuffle': { swing: 0.66, rows: ['x.......x.......', '....x.......x...', 'x.x.x.x.x.x.x.x.'] },
  'Slow blues': { swing: 0.66, rows: ['x.....x.x.....x.', '....x.......x...', 'x.x.x.x.x.x.x.x.', '', '', '', '', '', '..............x.'] },
  Rock: ['x.......x.......', '....x.......x...', 'x.x.x.x.x.x.x.x.'],
  Pop: ['x.....x.x.......', '....x.......x...', 'x.x.x.x.x.x.x.x.', '', '....x.......x...'],
  Funk: ['x..x..x...x..x..', '....x..x.x..x...', 'xxxxxxxxxxxxxxxx'],
  Shuffle: { swing: 0.66, rows: ['x.....x.x.....x.', '....x.......x...', 'x.x.x.x.x.x.x.x.'] },
  Disco: ['x...x...x...x...', '....x.......x...', 'x.x.x.x.x.x.x.x.', '..x...x...x...x.'],
  Metal: ['xxxxxxxxxxxxxxxx', '....x.......x...', 'x...x...x...x...', '', '', 'x...............'],
  Reggae: ['........x.......', '', 'x.x.x.x.x.x.x.x.', '', '', '', '', '', '........x.......'],
  Bossa: ['x..x..x.x..x..x.', '', 'xxxxxxxxxxxxxxxx', '', '', '', '', '', 'x..x...x..x..x..'],
};
export const KIT = ['kick', 'snare', 'hihat', 'openhat', 'clap', 'crash', 'lowtom', 'hightom', 'rim'];   // web/drums, PIECES order
const DB = 'terror-studio', STORE = 'looper';
function idb() { return new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function idbPut(key, value) { const db = await idb(); return new Promise((ok, no) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(value, key); tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); }); }
async function idbDel(key) { const db = await idb(); return new Promise((ok, no) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); }); }
async function idbGet(key) { const db = await idb(); return new Promise((ok, no) => { const r = db.transaction(STORE).objectStore(STORE).get(key); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
/** 16-bit stereo WAV from channels of float samples. `note`: text kept in a chunk of its own after the audio (players
 *  skip it), so the black box is one file. */
function wav(chs, rate, note = '') {
  const n = chs[0].length, extra = note ? new TextEncoder().encode(note) : null, pad = extra ? extra.length + (extra.length & 1) : 0;
  const data = new DataView(new ArrayBuffer(44 + n * 4 + (extra ? 8 + pad : 0))), w = (o, s) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); data.setUint32(4, 36 + n * 4 + (extra ? 8 + pad : 0), true); w(8, 'WAVEfmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 2, true);
  data.setUint32(24, rate, true); data.setUint32(28, rate * 4, true); data.setUint16(32, 4, true); data.setUint16(34, 16, true); w(36, 'data'); data.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) data.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, chs[Math.min(c, chs.length - 1)][i])) * 32767, true);
  if (extra) { const o = 44 + n * 4; w(o, 'json'); data.setUint32(o + 4, extra.length, true); new Uint8Array(data.buffer, o + 8, extra.length).set(extra); }
  return new Blob([data.buffer], { type: 'audio/wav' });
}
// The black box (looper_engine.js): on when the page is opened with ?diag=1.
const DIAG = new URLSearchParams(globalThis.location?.search || '').has('diag');
const KV = { get: k => idbGet(k), put: (k, v) => idbPut(k, v), del: k => idbDel(k) };
const pad2 = n => String(n).padStart(2, '0');
const when = at => { const d = new Date(at); return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
function download(blob, name) { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }

export class LooperView {
  /** hooks: midiOut() -> MIDIOutput of the GP-5 or null, toast(text, kind), findController(), controllerReady(),
   *  share(blob, meta) opens the Community page to publish the mix. */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.mode = 'effects';
    this.ctx = null; this.node = null; this.stream = null; this.state = null; this.ledSent = -1; this.lat = null; this.screenAt = 0; this.screenSent = '';
    this.offset = Number(localStorage.getItem(OFFSET_KEY) || 0) || 0;
    try { this.tempo = { ...TEMPO_DEFAULT, ...JSON.parse(localStorage.getItem(TEMPO_KEY) || '{}') }; } catch { this.tempo = { ...TEMPO_DEFAULT }; }
    this.taps = []; this.gridPage = 0; this.waiting = {}; this.jam = null; this.jamWanted = null;
    this.chart = null; this.chartWanted = null; this.chartKey = '';   // a progression from the Harmony page
    this.build(); this.render();
    setInterval(() => { this.keepLight(); if (!this.ctx) this.renderFeet(); }, 1000);   // with the audio off nothing else redraws it
    this.autoAudio(); navigator.mediaDevices?.addEventListener?.('devicechange', () => this.autoAudio());   // the GP-5 plugged in later
  }
  /** The audio comes back by itself: started once here, it starts again when the site opens (or when the GP-5 is plugged
   *  in), with the input and output chosen last time, while the browser keeps the microphone permission. It never asks
   *  for the permission on its own, and with the GP-5 unplugged it waits instead of taking the computer's microphone. */
  async autoAudio() {
    if (this.ctx || this.autoStarting || store.get(AUDIO_KEY) !== 'on' || !navigator.mediaDevices?.enumerateDevices) return;
    this.autoStarting = true;
    try {
      const p = await navigator.permissions?.query({ name: 'microphone' }).catch(() => null);
      if (p && p.state !== 'granted') return;
      const saved = this.savedDevices(), all = await navigator.mediaDevices.enumerateDevices();
      if (!guitarInput(all) && !all.some(d => d.kind === 'audioinput' && d.deviceId && d.deviceId === saved.in && !(onAndroid() && d.deviceId === 'default'))) return;
      if (!this.ctx) await this.startAudio(true);
    } catch { /* the Start audio button stays */ } finally { this.autoStarting = false; }
  }
  savedDevices() { try { return JSON.parse(store.get(DEVICE_KEY) || '{}') || {}; } catch { return {}; } }
  /** Chrome starts sound only after a click or a key on the page: an audio started by itself waits for the first one. */
  wake() { if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {}); }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  build() {
    this.root.innerHTML = `
      <div class="lpbar">
        <div class="lpmodes" role="group" aria-label="Looper mode" data-role="modes">
          <button type="button" data-set="effects" title="The footswitches go to the GP-5, as set in Pedalboard buttons. Loops keep playing.">Effects</button>
          <button type="button" data-set="loop" title="The footswitches play the looper.">Loop</button>
          <button type="button" data-set="drums" title="A, B and C play drums; D changes the drums.">Drums</button>
        </div>
        <div class="lpsections" role="group" aria-label="Sections" data-role="sections"></div>
        <div class="lpmaster"><span data-role="length">—</span><span class="lpchord" data-role="chord" hidden><b data-role="chordnow" data-i18n-skip></b><small><span>next</span> <b data-role="chordnext" data-i18n-skip></b></small></span><span class="lpcount" data-role="count" aria-live="assertive"></span><div class="lpbeat"><div data-role="pos"></div></div></div>
        <span class="lpjam" data-role="jam" hidden></span>
        <button class="btn lpicon" type="button" data-all data-cmd="playAll" title="Play all" aria-label="Play all">▶</button>
        <button class="btn lpicon" type="button" data-all data-cmd="stopAll" title="Stop all" aria-label="Stop all">■</button>
        <button class="btn primary" type="button" data-role="audio">Start audio</button>
        <button class="btn" type="button" data-role="optgo" aria-haspopup="true" aria-expanded="false">Options</button>
      </div>
      <div class="lpstage">
        <div class="lptuner" data-role="tunerbox" hidden aria-live="polite">
          <div class="lptnote"><span data-role="tnote">—</span><small data-role="toct"></small></div>
          <div class="lptmeter" aria-hidden="true"><span class="lptmark"></span><span class="lptneedle" data-role="tneedle"></span></div>
          <div class="lptinfo"><span data-role="tcents"></span><span data-role="thz">Play a string</span></div>
          <button class="btn ghost small" type="button" data-role="tclose">Close the tuner</button>
        </div>
        <div class="lptracks" data-role="tracks"></div>
        <span class="lpstatus" data-role="status" role="status"></span>
      </div>
      <div class="lpquick">
        <div class="lpmini"><b>Drums</b><button class="btn lpicon" type="button" data-role="qdrum" title="Play drums" aria-label="Play drums">▶</button><select data-role="qbeat" aria-label="Beat"><option value="">Choose a beat</option></select></div>
        <div class="lpmini"><b>Chords</b><button class="btn lpicon" type="button" data-role="qchord" title="Play the chords" aria-label="Play the chords">▶</button><select data-role="qprog" aria-label="Progression"></select></div>
        <div class="lpmini"><b>Tempo</b><div class="lpstepper"><button class="btn lpicon" type="button" data-role="qslow" aria-label="Slower">−</button><output data-role="qbpm" data-i18n-skip></output><button class="btn lpicon" type="button" data-role="qfast" aria-label="Faster">+</button></div><button class="btn" type="button" data-role="qtap">TAP</button></div>
      </div>
      <div class="lpbottom">
        <div class="lpfeet2" role="group" aria-label="What each footswitch does now" data-role="feet"></div>
        <button class="btn lpedit" type="button" data-role="editOpen" title="Cut the section's loop, move where it starts, and mix its tracks: volume, pan, mute and solo">Edit and mix</button>
      </div>
      <div class="lpside" data-role="side" role="dialog" aria-label="Options" hidden>
        <div class="lpsidebar">
          <button class="btn" type="button" data-role="tuner" aria-pressed="false" title="The note of the guitar that comes in from the GP-5 by USB, on this screen">Tuner</button>
          <button class="btn" type="button" data-role="find">Find controller</button>
          <button class="btn" type="button" data-all data-cmd="clearAll">Clear the section</button>
          <button class="btn" type="button" data-role="stopAudio">Stop audio</button>
          <button class="btn" type="button" data-role="diag" hidden title="Saves the last 2 minutes in Downloads: the guitar that came in, what the computer played and every press, to measure what went wrong">Black box</button>
        </div>
        <div class="lptabs" role="tablist" aria-label="Looper settings">
          <button type="button" role="tab" data-tab="tempo">Tempo</button><button type="button" role="tab" data-tab="drums">Drums</button><button type="button" role="tab" data-tab="audio">Audio</button><button type="button" role="tab" data-tab="feet">Footswitches</button>
        </div>
        <fieldset class="ctlpanel lptempo" data-panel="tempo"><legend>Tempo and count-in</legend>
          <div class="lptemporow">
            <label><span class="ctllabel">BPM</span><input type="number" min="40" max="240" step="1" data-role="bpm"></label>
            <button class="btn ghost small" type="button" data-role="tap">TAP</button>
            <label><span class="ctllabel">Time signature</span><select data-role="beats"><option value="4">4/4</option><option value="3">3/4</option><option value="6">6/8</option><option value="5">5/4</option><option value="7">7/8</option></select></label>
            <label><span class="ctllabel">Count-in</span><select data-role="countBars"><option value="0">Off</option><option value="1">1 bar</option><option value="2">2 bars</option></select></label>
            <label><span class="ctllabel">Loop length</span><select data-role="fixedBars"><option value="0">Free (A closes it)</option><option value="4">4 bars</option><option value="8">8 bars</option><option value="12">12 bars (blues)</option><option value="16">16 bars</option></select></label>
          </div>
          <label class="lpcheck"><input type="checkbox" data-role="quantize"> Round the first loop to whole bars (with drums or metronome)</label>
          <label class="lpcheck"><input type="checkbox" data-role="qstart"> Start new tracks on the next bar</label>
          <label class="lpcheck"><input type="checkbox" data-role="metro"> Metronome while recording and looping</label>
          <label class="lpcheck"><input type="checkbox" data-role="fadeStop"> Stop tracks with a fade</label>
          <label><span class="ctllabel">Click volume</span><input type="range" min="0" max="1" step="0.05" data-role="clickGain"></label>
          <label><span class="ctllabel">Overdub decay (older layers fade each turn)</span><input type="range" min="0.5" max="1" step="0.05" data-role="decay"></label>
          <p class="ctlnote">Clicks and drums are heard only in the GP-5 outputs: they are never recorded. Before the first loop, D taps the tempo. A new track can be 1, 2, 4 or 8 loops long: close it when you finish.</p>
        </fieldset>
        <fieldset class="ctlpanel lpdrums" data-panel="drums"><legend>Drum machine</legend>
          <div class="lptemporow">
            <button class="btn primary small" type="button" data-role="drumPlay">Play drums</button>
            <button class="btn ghost small" type="button" data-role="drumMode">Drum mode</button>
            <label><span class="ctllabel">Beat</span><select data-role="beat"><option value="">Choose…</option></select></label>
            <label><span class="ctllabel">Bars</span><select data-role="drumBars"><option value="1">1</option><option value="2">2</option><option value="4">4</option></select></label>
            <button class="btn ghost small" type="button" data-role="drumClear">Clear</button>
          </div>
          <div class="lptwo"><label><span class="ctllabel">Drum volume</span><input type="range" min="0" max="1" step="0.05" data-role="drumVol"></label>
          <label><span class="ctllabel">Swing</span><input type="range" min="0.5" max="0.75" step="0.01" value="0.5" data-role="drumSwing" title="Straight on the left; the triplet shuffle of a blues at two thirds"></label></div>
          <div class="lptwo lpchordset"><label class="lpcheck" title="A progression from Compose plays its chords (piano and bass) with the drums"><input type="checkbox" data-role="chords"> Chords of the progression</label>
          <label><span class="ctllabel">Chord volume</span><input type="range" min="0" max="1" step="0.05" data-role="chordGain"></label></div>
          <div class="lpgrid" data-role="grid"></div>
          <p class="ctlnote lpgridpages" data-role="gridPages" hidden></p>
          <p class="ctlnote" data-role="drumLong" hidden></p>
          <p class="ctlnote" data-role="drumNote"></p>
        </fieldset>
        <fieldset class="ctlpanel lpaudio" data-panel="audio"><legend>Audio</legend>
          <label><span class="ctllabel">GP-5 input (guitar)</span><select data-role="in"></select></label>
          <label><span class="ctllabel">GP-5 output (loops)</span><select data-role="out"></select></label>
          <div class="lptwo"><label title="The GP-5 sends the guitar to the computer about 20 dB under full scale, before its VOL knob. +12 dB brings the loops to the level of the drums. It changes what you record from now on."><span class="ctllabel">Recording level</span><span class="lpoffset"><input type="range" min="0" max="24" step="1" data-role="recGain"><output data-role="recGainv"></output></span></label>
          <label><span class="ctllabel">Timing correction</span><span class="lpoffset"><input type="range" min="-40" max="40" step="1" data-role="offset"><output data-role="offsetv"></output></span></label></div>
          <p class="ctlnote" data-role="latency"></p>
          <div class="lptemporow">
            <button class="btn primary small" type="button" data-role="shareMix" title="Publish the mix of this section on the Community page, where others can hear it and record over it">Share the mix with the community</button>
          </div>
          <div class="lptemporow">
            <button class="btn ghost small" type="button" data-role="exportMix">Export the mix (WAV)</button>
            <button class="btn ghost small" type="button" data-role="exportTracks">Export the tracks (WAV)</button>
          </div>
          <div class="lptemporow">
            <button class="btn ghost small" type="button" data-role="save">Save the session…</button>
            <button class="btn ghost small" type="button" data-role="open">Saved sessions</button>
          </div>
          <p class="ctlnote">Keep DIRECT MONITORING on (GLOBAL SETTINGS → AUDIO) so the guitar is heard while loops play. If overdubs land late, move the correction to the right. Sessions are saved in this browser, each with its name.</p>
        </fieldset>
        <fieldset class="ctlpanel lpfeet" data-panel="feet"><legend>Footswitches</legend><div data-role="map"></div>
          <p class="ctlnote">B+C pressed together switch between Effects and Loop. In Effects mode the footswitches do what Pedalboard buttons set; loops keep playing. In Loop mode, hold D for drum mode.</p>
        </fieldset>
      </div>
      <div class="lpmodal" data-role="edModal" hidden>
        <div class="lpdialog lped" role="dialog" aria-modal="true" aria-labelledby="lped-title">
          <div class="lpdhead">
            <h2 id="lped-title"><span>Section</span> <b data-role="edSec" data-i18n-skip>A</b></h2>
            <span class="lpdinfo" data-role="edInfo"></span>
            <span class="ctlgap"></span>
            <span class="ctllabel lpsnaplabel">Snap to</span>
            <div class="hmseg lpsnap" role="group" aria-label="Snap to" data-role="edSnap"><button type="button" data-v="bar">Bars</button><button type="button" data-v="beat">Beats</button><button type="button" data-v="free">Free</button></div>
            <button class="btn ghost small lpicon" type="button" data-cmd="playAll" title="Play all" aria-label="Play all">▶</button>
            <button class="btn ghost small lpicon" type="button" data-cmd="stopAll" title="Stop all" aria-label="Stop all">■</button>
            <button class="btn ghost small lpicon" type="button" data-role="edClose" title="Close (Esc)" aria-label="Close">✕</button>
          </div>
          <div class="lpedbody" data-role="edBody"></div>
          <div class="lpdfoot">
            <button class="btn ghost small" type="button" data-role="edCutFirst">Cut the first bar</button>
            <button class="btn ghost small" type="button" data-role="edCutLast">Cut the last bar</button>
            <span class="lpedmove"><span class="ctllabel">Move the start</span><button class="btn ghost small lpicon" type="button" data-role="edEarlier" title="Start earlier" aria-label="Start earlier">◀</button><button class="btn ghost small lpicon" type="button" data-role="edLater" title="Start later" aria-label="Start later">▶</button></span>
            <span class="lpedsel" data-role="edSel" role="status"></span>
            <span class="ctlgap"></span>
            <button class="btn ghost small" type="button" data-role="edUndo">Undo the edit</button>
            <button class="btn primary small" type="button" data-role="edApply">Apply to every track</button>
          </div>
        </div>
      </div>
      <div class="lpmodal" data-role="ssModal" hidden>
        <div class="lpdialog lpss" role="dialog" aria-modal="true" aria-labelledby="lpss-title">
          <div class="lpdhead">
            <h2 id="lpss-title">Saved sessions</h2>
            <span class="ctlgap"></span>
            <button class="btn ghost small" type="button" data-role="ssFile">Open a file</button>
            <input type="file" accept="${EXT}" data-role="ssFileIn" hidden>
            <button class="btn ghost small lpicon" type="button" data-role="ssClose" title="Close (Esc)" aria-label="Close">✕</button>
          </div>
          <form class="lpssform" data-role="ssForm">
            <label><span class="ctllabel">Save what is in the looper now as</span><input type="text" maxlength="60" data-role="ssName" placeholder="Tuesday rehearsal" autocomplete="off"></label>
            <button class="btn primary small" type="submit" data-role="ssSave">Save</button>
            <span class="lpssmsg" data-role="ssMsg" role="status"></span>
          </form>
          <ul class="lpsslist" data-role="ssList"></ul>
          <div class="lpsspages" data-role="ssPages"></div>
          <p class="ctlnote">Each session is kept in this browser. Download it to keep a copy as a file, or to open it on another computer.</p>
        </div>
      </div>`;
    SECTION_NAMES.forEach((name, i) => { const b = el('button', 'lpsection', name); b.type = 'button'; b.dataset.section = i; b.title = `Section ${name}`; b.setAttribute('aria-label', `Section ${name}`); b.onclick = () => this.send({ cmd: 'section', i }); this.q('sections').append(b); });
    const tracks = this.q('tracks');
    for (let i = 0; i < TRACKS; i++) {
      const t = el('div', 'lptrack'); t.dataset.track = i;
      t.innerHTML = `<svg viewBox="0 0 100 100" class="lpring" aria-hidden="true"><circle cx="50" cy="50" r="42" class="lpringbg"/><circle cx="50" cy="50" r="42" class="lpringfg" data-ring/><text x="50" y="47" class="lpnum">${i + 1}</text><text x="50" y="64" class="lplayers" data-layers></text></svg>
        <div class="lptstate" data-tstate></div><div class="lpmeter"><div data-meter></div></div>
        <button class="btn lpquickbtn" type="button" data-quick></button>
        <div class="lptools">
          <button class="btn lprec" type="button" data-cmd="record">● Record</button>
          <button class="btn lpplay" type="button" data-play></button>
          <button class="btn" type="button" data-cmd="undo">Undo</button>
          <button class="btn" type="button" data-cmd="redo">Redo</button>
          <button class="btn" type="button" data-cmd="mute">Mute</button>
          <button class="btn" type="button" data-cmd="solo">Solo</button>
          <button class="btn" type="button" data-cmd="reverse">Reverse</button>
          <button class="btn" type="button" data-cmd="half" title="Half speed (an octave down)">Half speed</button>
          <button class="btn" type="button" data-cmd="clear">Clear</button>
          <label class="lpslide"><span>Volume</span><input type="range" min="${DB_MIN}" max="6" step="0.5" value="0" data-vol aria-label="Volume"></label>
          <label class="lpslide"><span>Filter</span><input type="range" min="0" max="1" step="0.02" value="1" data-cut title="Filter (left: darker)" aria-label="Filter (left: darker)"></label>
        </div>`;
      t.onclick = e => {
        if (e.target.closest('.lpslide')) return;
        const b = e.target.closest('[data-cmd], [data-play], [data-quick]'), st = this.state?.tracks[i]?.state || 'empty';
        const cmd = !b ? '' : b.dataset.cmd || (st === 'empty' ? '' : st === 'stop' ? 'play' : 'stop');   // the one button of the others: it stops or plays the track
        if (!b || b.dataset.quick === undefined || !cmd) this.send({ cmd: 'select', track: i });
        if (cmd) this.send({ cmd, track: i });
      };
      t.querySelector('[data-vol]').oninput = e => this.mixInput(i, 'vol', Number(e.target.value));
      t.querySelector('[data-cut]').oninput = e => this.send({ cmd: 'cut', track: i, v: Number(e.target.value) });
      tracks.append(t);
    }
    this.root.querySelectorAll('[data-all]').forEach(b => { b.onclick = () => this.send({ cmd: b.dataset.cmd }); });
    const table = (title, rows) => {
      const map = el('table', 'lpmap'), cap = el('caption', '', title), head = el('tr');
      map.append(cap); for (const h of ['', 'Press', 'Double press', 'Hold 2 s']) head.append(el('th', '', h)); map.append(head);
      rows.forEach((row, i) => { const tr = el('tr'); tr.append(el('th', '', 'ABCD'[i])); for (const c of row) tr.append(el('td', '', c || '—')); map.append(tr); });
      return map;
    };
    this.q('map').append(table('Loop mode', FOOT_MAP), table('Drum mode', DRUM_MAP));
    const beat = this.q('beat'), quick = this.q('qbeat'); for (const name of Object.keys(BEATS)) { beat.add(new Option(name, name)); quick.add(new Option(name, name)); }
    beat.onchange = quick.onchange = e => {
      const name = e.target.value; if (!name) return;
      const b = BEATS[name], rows = Array.isArray(b) ? b : b.rows, swing = Array.isArray(b) ? 0.5 : b.swing;
      this.beatName = name; this.send({ cmd: 'drumPreset', rows, swing }); this.send({ cmd: 'drumStart' }); beat.value = ''; quick.value = name;
    };
    this.q('qdrum').onclick = () => { if (this.ctx) this.q('drumPlay').onclick(); else this.startAudio(); };
    // The chords: the progression of Compose, or another ready one of its key; they play with the drums.
    this.q('qprog').onchange = e => { this.tempo.chords = true; this.saveTempo(); this.hooks.playProgression?.(e.target.value); };
    this.q('qchord').onclick = () => { const on = this.chordsOn(); this.tempo.chords = !on; this.saveTempo(); if (!on && !this.chartStatus()?.playing) { if (this.chart && this.chartStatus()) this.resumeLoop(); else this.hooks.playProgression?.(); } this.render(); };
    const speed = by => { this.tempo.bpm = Math.max(40, Math.min(240, this.tempo.bpm + by)); this.saveTempo(); };
    this.q('qslow').onclick = () => speed(-2); this.q('qfast').onclick = () => speed(2); this.q('qtap').onclick = () => this.tapTempo();
    this.q('optgo').onclick = () => this.openSide(this.q('side').hidden);
    document.addEventListener('pointerdown', e => { if (!this.q('side').hidden && !e.target.closest?.('.lpside, [data-role="optgo"], .lpmodal, dialog')) this.openSide(false); });
    this.q('drumSwing').oninput = e => this.send({ cmd: 'drumSwing', v: Number(e.target.value) });
    this.q('drumPlay').onclick = () => this.send({ cmd: this.state?.drum.play ? 'drumStop' : 'drumStart' });
    this.q('drumMode').onclick = () => this.send({ cmd: 'drumMode' });
    this.q('drumClear').onclick = () => this.send({ cmd: 'drumClear' });
    this.q('drumBars').onchange = e => this.send({ cmd: 'drumBars', v: Number(e.target.value) });
    this.q('drumVol').oninput = e => this.send({ cmd: 'drumVol', v: Number(e.target.value) });
    this.q('exportMix').onclick = () => this.exportAudio(true);
    this.q('exportTracks').onclick = () => this.exportAudio(false);
    this.q('shareMix').onclick = () => this.shareMix();
    this.q('save').onclick = () => this.openSessions(true);
    this.q('open').onclick = () => this.openSessions(false);
    this.buildEditor(); this.buildSessions();
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!this.q('edModal').hidden) this.closeEditor(); else if (!this.q('ssModal').hidden) this.closeSessions(); else if (!this.q('side').hidden) { this.openSide(false); this.q('optgo').focus(); } } });
    this.q('modes').querySelectorAll('[data-set]').forEach(b => { b.onclick = () => this.choose(b.dataset.set); });
    // The controller drawn on the page: what each footswitch does in the mode shown, lit while pressed. In Loop and
    // drum mode a click plays it like a footswitch (hold the mouse 2 s for a hold).
    const feet = this.q('feet');
    ['A', 'B', 'C', 'D', 'B+C'].forEach((name, sw) => {
      const card = el(sw === 4 ? 'span' : 'div', 'lpfs' + (sw === 4 ? ' lpfspair' : '')); card.dataset.sw = sw;
      const knob = el(sw === 4 ? 'span' : 'button', 'lpfsbtn', name);
      if (sw < 4) {
        knob.type = 'button';
        const up = () => { if (this.down === sw) { this.down = null; this.foot(sw, false); if (this.mode === 'loop') this.release(sw); } };
        knob.onpointerdown = e => { if (this.mode !== 'loop') return; e.preventDefault(); knob.setPointerCapture?.(e.pointerId); this.down = sw; this.foot(sw, true); this.press(sw); };
        knob.onpointerup = up; knob.onpointercancel = up; knob.onlostpointercapture = up;
      }
      card.append(knob);
      (sw === 4 ? ['Together'] : ['Press', '2x', 'hold']).forEach((g, k) => {
        const r = el('span', 'lpfsrow' + (k === 0 ? ' lpfsmain' : '')); r.append(el('b', '', g), el('span', '', '—')); r.lastChild.dataset.do = k; card.append(r);
      });
      if (sw === 4) this.q('modes').after(card); else feet.append(card);   // B+C sits beside the modes it switches
    });
    this.q('find').onclick = () => this.hooks.findController?.();
    this.q('diag').hidden = !DIAG; this.q('diag').onclick = () => this.saveDiag();
    this.q('tuner').onclick = () => { this.openSide(false); this.toggleTuner(); }; this.q('tclose').onclick = () => this.toggleTuner(false);
    // Started by itself and waiting for a click: this click starts the sound (Stop audio comes after).
    this.q('audio').onclick = this.q('stopAudio').onclick = () => this.toggleAudio();
    for (const type of ['click', 'keydown']) document.addEventListener(type, () => this.wake());
    const off = this.q('offset'); off.value = this.offset;
    off.oninput = () => { this.offset = Number(off.value); localStorage.setItem(OFFSET_KEY, String(this.offset)); this.sendLatency(); this.render(); };
    this.q('in').onchange = this.q('out').onchange = () => { store.set(DEVICE_KEY, JSON.stringify({ in: this.q('in').value, out: this.q('out').value })); if (this.ctx) this.startAudio(); };
    const tempoField = (role, read) => { const f = this.q(role); f.onchange = () => { this.tempo[role] = read(f); this.saveTempo(); }; };
    tempoField('bpm', f => Math.max(40, Math.min(240, Math.round(Number(f.value) || 100))));
    tempoField('beats', f => Number(f.value)); tempoField('countBars', f => Number(f.value));
    for (const role of ['quantize', 'metro', 'qstart', 'fadeStop', 'chords']) tempoField(role, f => f.checked);
    tempoField('chordGain', f => Number(f.value)); this.q('chordGain').oninput = this.q('chordGain').onchange;
    tempoField('clickGain', f => Number(f.value)); tempoField('decay', f => Number(f.value));
    this.q('clickGain').oninput = this.q('clickGain').onchange; this.q('decay').oninput = this.q('decay').onchange;
    tempoField('fixedBars', f => Number(f.value));
    tempoField('recGain', f => Number(f.value));
    this.q('recGain').oninput = () => { this.q('recGainv').textContent = `+${this.q('recGain').value} dB`; this.q('recGain').onchange(); };
    this.q('tap').onclick = () => this.tapTempo();
    this.tab = localStorage.getItem('frost.looper.tab') || 'tempo';
    this.root.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { this.tab = b.dataset.tab; try { localStorage.setItem('frost.looper.tab', this.tab); } catch { /* private */ } this.showTab(); }; });
    this.showTab(); this.showTempo();
  }

  /** The options (tempo, drums, audio, footswitches) come over the page from the side. */
  openSide(on) { this.q('side').hidden = !on; this.q('optgo').setAttribute('aria-expanded', String(on)); if (on) this.renderGrid(); }
  chordsOn() { return !!this.tempo.chords && !!this.chartStatus()?.playing; }
  /** The three small cards beside the tracks: drums, chords and tempo. */
  renderQuick() {
    const d = this.state?.drum, on = !!d?.play, chords = this.chordsOn(), t = this.tempo;
    const set = (role, playing, what) => { const b = this.q(role), was = String(playing); if (b.dataset.on === was) return; b.dataset.on = was; b.textContent = playing ? '■' : '▶'; b.title = playing ? `Stop ${what}` : `Play ${what}`; b.setAttribute('aria-label', b.title); };
    set('qdrum', on, 'drums'); set('qchord', chords, 'the chords');
    const beat = this.q('qbeat'), prog = this.q('qprog'), out = this.q('qbpm'), bpm = String(Math.round(t.bpm)); if (document.activeElement !== beat) beat.value = this.beatName || '';
    beat.disabled = !this.ctx; if (out.textContent !== bpm) out.textContent = bpm;
    const list = this.hooks.progressions?.() || { now: '', items: [] }, sig = JSON.stringify(list);
    if (prog.dataset.sig !== sig && document.activeElement !== prog) { prog.dataset.sig = sig; prog.replaceChildren(...list.items.map(x => new Option(x.name, x.id))); prog.value = list.now; }
  }
  /** The side panel shows one of its parts at a time, so the page fits the window. */
  showTab() {
    this.root.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === this.tab)));
    this.root.querySelectorAll('[data-panel]').forEach(p => p.classList.toggle('lpshown', p.dataset.panel === this.tab));
  }
  // ---- tempo: kept in this browser and sent to the engine
  showTempo() {
    const t = this.tempo;
    this.q('bpm').value = t.bpm; this.q('beats').value = String(t.beats); this.q('countBars').value = String(t.countBars);
    for (const role of ['quantize', 'metro', 'qstart', 'fadeStop', 'chords']) this.q(role).checked = !!t[role];
    this.q('chordGain').value = t.chordGain;
    this.q('clickGain').value = t.clickGain; this.q('decay').value = t.decay;
    const fixed = this.q('fixedBars'), bars = String(t.fixedBars || 0);   // a sequence from the Harmony page can have any length
    if (![...fixed.options].some(x => x.value === bars)) fixed.add(new Option(`${bars} bars`, bars));
    fixed.value = bars;
    this.q('recGain').value = t.recGain; this.q('recGainv').textContent = `+${t.recGain} dB`;
  }
  /** The guide, in places the page already has (the tracks fit the window with no height to spare): the step and how
   *  far it is on the loop label over the tracks, the next press on the status line at the top. */
  renderGuide() {
    const s = this.state, sel = s?.sel ?? 0, k = s?.tracks?.[sel], st = k?.state || 'empty', t = this.tempo, bars = t.fixedBars || 0, shown = this.shown();
    const recorded = !!s?.tracks?.some(x => x.layers || ['count', 'rec', 'dub', 'arm'].includes(x.state));
    const clicks = (t.countBars || 0) * (t.beats || 4);
    let step, hint, kind = '';
    if (!this.ctx) { step = 'Step 1: start the audio'; hint = 'Plug the GP-5 in by USB and choose Start audio, at the top.'; }
    else if (this.asleep) { step = 'Audio ready'; hint = 'Click anywhere on the page to start the sound.'; }
    else if (s?.count) { step = `Count-in: ${s.count.of - s.count.beat + 1}`; hint = 'Get ready: the recording starts on the next 1.'; kind = 'rec'; }
    else if (st === 'rec' && s?.fixedBars && s.recBar) { step = `Recording: bar ${s.recBar} of ${s.fixedBars}`; kind = 'rec'; hint = 'It closes by itself at the end of the last bar and starts playing.'; }
    else if (st === 'rec' && s?.grid && s.recBar) { step = `Recording: bar ${s.recBar}`; kind = 'rec'; hint = 'Press A on the 1 after your last bar: the loop closes and plays.'; }
    // No bar heard (no drums, no metronome): the loop closes on the press, so its length is what counts.
    else if (st === 'rec' && (s?.recording || !s?.len)) { step = `Recording: ${s.recording.toFixed(1)} s`; kind = 'rec'; hint = 'Press A where your phrase ends: the loop closes right there and plays.'; }
    else if (st === 'arm') { step = 'Waiting for the bar'; hint = 'It starts recording on the next bar.'; kind = 'rec'; }
    else if (st === 'rec') { step = 'Recording a new track'; hint = 'Press A to close it: it becomes 1, 2, 4 or 8 loops long.'; kind = 'rec'; }
    else if (st === 'dub') { step = 'Recording over the loop'; hint = 'Press A to stop recording; the loop keeps playing.'; kind = 'rec'; }
    else if (!recorded) {
      if (shown !== 'loop') { step = 'Step 2: choose Loop mode'; hint = 'Press B+C together, or choose Loop at the top.'; }
      else {
        step = 'Step 3: press A to record'; kind = 'go';
        hint = clicks ? (bars ? `After ${clicks} clicks it records ${bars} bars and closes by itself.` : `After ${clicks} clicks it records. At the end, press A again.`)
          : (bars ? `It records ${bars} bars from the press and closes by itself.` : 'It records from the press. At the end, press A again.');
      }
    }
    else if (st === 'play') { step = s?.playBar ? `Playing: bar ${s.playBar} of ${s.loopBars}` : 'Playing'; hint = s?.drum?.play ? 'Press A to record over it.' : 'Press A to record over it. The drums are at the side.'; }
    else if (st === 'stop') { step = 'Stopped'; hint = 'Press A to play it again.'; }
    else { step = `Track ${sel + 1} is empty`; hint = 'Press A to record a new track over the loop.'; }
    const put = (role, text) => { const e = this.q(role); if (e.dataset.en !== text) { e.dataset.en = text; e.textContent = text; } };
    put('length', step); put('status', this.warn || hint); this.q('length').dataset.kind = kind;
  }
  saveTempo() { try { localStorage.setItem(TEMPO_KEY, JSON.stringify(this.tempo)); } catch { /* private mode */ } this.showTempo(); this.send({ cmd: 'tempo', ...this.tempo }); }
  tapTempo() {
    const now = performance.now(); if (this.taps.length && now - this.taps[this.taps.length - 1] > 2000) this.taps = [];
    this.taps.push(now); if (this.taps.length > 5) this.taps.shift();
    if (this.taps.length > 1) { this.tempo.bpm = Math.max(40, Math.min(240, Math.round(60000 * (this.taps.length - 1) / (now - this.taps[0])))); this.saveTempo(); }
  }

  // ---- modes: Effects (the GP-5 gets the presses), Loop (the looper gets them) and drum mode (Loop with A, B and C
  // playing drums). Each one is a choice of its own: before, one button switched Loop and Effects while drum mode
  // stayed on underneath, so after a hold of D it went DRUMS -> EFFECTS -> DRUMS and Loop was out of reach.
  /** The audio is on: B+C on the controller then switch Loop mode instead of reaching the GP-5 (PairGate, chocolate.js). */
  get running() { return !!this.node; }
  shown() { return this.mode !== 'loop' ? 'effects' : this.state?.drumMode ? 'drums' : 'loop'; }
  toggleMode() { this.choose(this.mode === 'loop' ? 'effects' : 'loop'); }        // B+C on the controller
  choose(m) {
    if (m === 'drums' && !this.node) { this.hooks.toast?.('Start the audio first: the drums play in the looper.', 'bad'); return; }
    if (this.node && !!this.state?.drumMode !== (m === 'drums')) { this.quietDrum = true; this.send({ cmd: 'drumSet', on: m === 'drums' }); }
    this.mode = m === 'effects' ? 'effects' : 'loop';
    if (this.state) this.state = { ...this.state, drumMode: m === 'drums' };       // shown at once; the engine confirms
    this.render(); this.keepLight(true);
    this.hooks.toast?.(m === 'loop' ? 'Loop mode: the footswitches play the looper.' : m === 'drums' ? 'Drum mode: A, B and C play drums; D changes the set, hold D to leave.'
      : 'Effects mode: the footswitches go to the GP-5. Loops keep playing.');
  }
  /** A footswitch of the controller pressed or released (from the Controller page or a click here): lights it. */
  foot(sw, down) { this.lit = this.lit || [false, false, false, false]; this.lit[sw] = down; this.renderFeet(); }
  // ms and ct: when the page sent it (the black box measures how late a press reaches the audio clock).
  press(sw) {
    if (!this.node) { this.hooks.toast?.('Turn the sound on first, in Play or in Devices.', 'bad'); return; }
    if (this.asleep) { this.hooks.toast?.('Click anywhere on the page once: the browser starts the sound only after a click.', 'bad'); return; }
    this.send({ cmd: 'press', sw, ms: performance.now(), ct: this.ctx?.currentTime });
  }
  release(sw) { this.send({ cmd: 'release', sw, ms: performance.now(), ct: this.ctx?.currentTime }); }
  /** The black box (?diag=1): one WAV in Downloads with the last 2 minutes, left the guitar that came in (raw), right
   *  what the page played (loops, drums, clicks), and in a chunk of its own the JSON of every command and state change. */
  saveDiag() {
    this.ask({ cmd: 'diag' }, 'diag', d => {
      if (!d) { this.hooks.toast?.('The black box is off: open the page with ?diag=1 and start the audio.', 'bad'); return; }
      const ctx = this.ctx, track = this.stream?.getAudioTracks()[0], { in: inp, out, ...rest } = d;
      const info = { ...rest, saved: new Date().toISOString(), ua: navigator.userAgent, tempo: this.tempo, offset: this.offset, lat: this.lat,
        ctx: ctx && { rate: ctx.sampleRate, base: ctx.baseLatency, output: ctx.outputLatency, time: ctx.currentTime, stamp: ctx.getOutputTimestamp?.(), now: performance.now() },
        input: track?.getSettings?.(), inLabel: this.q('in').selectedOptions[0]?.textContent, outLabel: this.q('out').selectedOptions[0]?.textContent,
        channels: 'left: the guitar from the GP-5 (raw, before the recording level); right: what the page played. Sample 0 is engine frame `from`.' };
      const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-');
      download(wav([inp, out], d.rate, JSON.stringify(info)), `terror-caixa-preta-${stamp}.wav`);
      this.hooks.toast?.('Black box saved in Downloads.', 'ok');
    });
  }

  // ---- audio: the GP-5 USB input in, the GP-5 USB output out, nothing monitored here (the pedal already plays the guitar)
  async devices() {
    const all = await navigator.mediaDevices.enumerateDevices(), saved = this.savedDevices();
    const fill = (sel, kind, chosen) => {
      const list = all.filter(d => d.kind === kind), keep = sel.value || chosen;   // the choice made last visit
      sel.replaceChildren(...list.map(d => new Option(d.label || d.deviceId, d.deviceId)));
      sel.value = keep && list.some(d => d.deviceId === keep) ? keep : ((kind === 'audioinput' ? guitarInput(list) : list.find(d => GP5.test(d.label)))?.deviceId || list[0]?.deviceId || '');
    };
    fill(this.q('in'), 'audioinput', saved.in); fill(this.q('out'), 'audiooutput', saved.out);
  }
  /** auto: started by the page itself (autoAudio): quiet on failure, and without a click yet the sound waits for one. */
  async startAudio(auto = false) {
    try {
      await this.stopAudio(true);
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) throw new Error('This browser cannot run the looper. Use Chrome or Edge on a computer.');
      const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 };
      if (!this.q('in').value) { const s = await navigator.mediaDevices.getUserMedia({ audio: raw }); s.getTracks().forEach(t => t.stop()); await this.devices(); }
      const inId = this.q('in').value, outId = this.q('out').value === 'default' ? '' : this.q('out').value;
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { ...raw, deviceId: inId ? { exact: inId } : undefined } });
      let ctx;
      try { ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 44100, sinkId: outId || '' }); }
      catch { ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 44100 }); if (outId && ctx.setSinkId) await ctx.setSinkId(outId); }
      await ctx.audioWorklet.addModule(new URL('./looper_worklet.js?v=1.14.0', import.meta.url));
      const node = new AudioWorkletNode(ctx, 'frost-looper', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
      await this.loadKit(ctx, node);   // before the first state, so a progression sent now starts on the recorded drums
      node.port.onmessage = ({ data }) => this.receive(data);
      ctx.createMediaStreamSource(this.stream).connect(node); node.connect(ctx.destination);
      // Without a click on the page yet, Chrome keeps the context suspended and resume() waits for that click.
      if (auto && !navigator.userActivation?.hasBeenActive) ctx.resume().catch(() => {}); else await ctx.resume();
      ctx.onstatechange = () => { const sleeping = this.ctx === ctx && ctx.state === 'suspended'; if (sleeping !== !!this.asleep) { this.asleep = sleeping; this.render(); } };
      this.asleep = ctx.state === 'suspended';
      this.ctx = ctx; this.node = node;
      if (!auto && store.get(AUDIO_KEY) !== 'on') { store.set(AUDIO_KEY, 'on'); this.hooks.toast?.('Audio on. From now on it starts by itself when you open the site.', 'ok'); }
      if (DIAG) this.send({ cmd: 'diagStart', seconds: 120 });
      const inLabel = this.q('in').selectedOptions[0]?.textContent || '', outLabel = this.q('out').selectedOptions[0]?.textContent || '';
      this.warn = onAndroid() ? (/usb/i.test(inLabel) ? '' : 'Choose the USB input: it is the GP-5.')
        : GP5.test(inLabel) && GP5.test(outLabel) ? '' : 'Choose the GP-5 for both input and output.';
      this.send({ cmd: 'tempo', ...this.tempo }); this.tune();
      this.sendLatency(); setTimeout(() => this.sendLatency(), 1000);   // Chrome reports the output latency once it runs
      this.render();
      if (this.jamWanted) this.applyJam();
    } catch (e) { this.chartWanted = null; await this.stopAudio(true); if (!auto) this.hooks.toast?.(e.message || String(e), 'bad'); this.render(); }
  }
  /** The acoustic kit (web/drums, CC0, see CREDITS.md), decoded at the context's rate and handed to the engine. If a
   *  file cannot be read, the synthesized drums play. */
  async loadKit(ctx, node) {
    try {
      const pieces = await Promise.all(KIT.map(async name => {
        const r = await fetch(new URL(`./drums/${name}.flac`, import.meta.url));
        if (!r.ok) throw new Error(`${name}: ${r.status}`);
        return (await ctx.decodeAudioData(await r.arrayBuffer())).getChannelData(0).slice();
      }));
      node.port.postMessage({ cmd: 'kit', pieces }, pieces.map(p => p.buffer));
    } catch (e) { console.warn('Looper: the recorded drums did not load, the synthesized ones play.', e); }
  }
  receive(data) {
    if (data.state) {
      this.state = data.state;
      if (this.jam && data.state.sections && !data.state.sections.some(x => x.used)) this.jam = null;   // cleared: no longer a reply
      if (this.chart) {
        // The worklet sends a state after every command: first the section emptied by placeChart (until then the
        // states show the loop that was there), then its drums; once they play, a section emptied again takes the
        // chords with it.
        const c = this.chart, used = data.state.sections?.[c.section]?.used;
        if (c.fresh) { if (!used) c.fresh = false; } else if (used) c.live = true; else if (c.live) this.chart = null;
      }
      if (this.chartWanted) this.placeChart();
      if (data.state.bpm && data.state.bpm !== this.tempo.bpm) { this.tempo.bpm = data.state.bpm; try { localStorage.setItem(TEMPO_KEY, JSON.stringify(this.tempo)); } catch { /* private */ } this.showTempo(); }
      this.render(); this.keepLight(); this.sendScreen();
    }
    if (data.event === 'tuner') this.pedal([3, 86, 0, 0]);
    if (data.event === 'drum') {
      if (this.quietDrum) this.quietDrum = false;                                  // chosen on the page: already said
      else this.hooks.toast?.(this.state?.drumMode ? 'Drum mode: A, B and C play drums; D changes the set, hold D to leave.' : 'Back to Loop mode.');
    }
    for (const key of Object.keys(this.waiting)) if (key in data) { const f = this.waiting[key]; delete this.waiting[key]; f(data[key]); }
  }
  /** A command whose answer comes back as data[key]. */
  ask(m, key, then) { if (!this.node) { this.hooks.toast?.('Turn the sound on first, in Play or in Devices.', 'bad'); return; } this.waiting[key] = then; this.send(m); }
  /** The tracks of the section summed (muted ones left out), as long as the longest one; null when nothing is recorded. */
  static mixOf(x) {
    const tracks = x.tracks.filter(t => t && !t.muted);
    if (!tracks.length) return null;
    const size = Math.max(...tracks.map(t => t.mix[0].length)), out = [new Float32Array(size), new Float32Array(size)];
    for (const t of tracks) for (let c = 0; c < 2; c++) { const src = t.mix[Math.min(c, t.mix.length - 1)]; for (let j = 0; j < size; j++) out[c][j] += src[j % src.length]; }
    return out;
  }
  exportAudio(mix) {
    this.ask({ cmd: 'export' }, 'exported', x => {
      const tracks = x.tracks.map((t, i) => t && { ...t, i }).filter(Boolean), stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      if (!tracks.length) { this.hooks.toast?.('Nothing recorded in this section yet.', 'bad'); return; }
      const name = `terror-loop-${SECTION_NAMES[this.state?.section ?? 0]}-${stamp}`;
      if (!mix) { for (const t of tracks) download(wav(t.mix, x.rate), `${name}-track${t.i + 1}.wav`); return; }
      const out = LooperView.mixOf(x);
      if (!out) { this.hooks.toast?.('Every track of this section is muted.', 'bad'); return; }
      download(wav(out, x.rate), `${name}-mix.wav`);
    });
  }
  // ---- the community: share the mix, and open someone's loop to record over it
  shareMix() {
    this.ask({ cmd: 'export' }, 'exported', x => {
      const out = LooperView.mixOf(x);
      if (!out) { this.hooks.toast?.('Nothing recorded in this section yet.', 'bad'); return; }
      const bpm = this.state?.bpm || this.tempo.bpm, beats = this.tempo.beats, bar = bpm ? 60 / bpm * x.rate * beats : 0, j = this.jam;
      this.hooks.share?.(wav(out, x.rate), { bpm, beats, bars: bar ? Math.max(1, Math.round(out[0].length / bar)) : null, seconds: Math.round(out[0].length / x.rate * 10) / 10,
        replyTo: j?.id, replyTitle: j?.title, replyNick: j?.nick, title: j ? `Re: ${j.title}`.slice(0, 60) : '' });
    });
  }
  /** A loop from the Community page: it replaces this section's tracks, on track 1, with its tempo, and plays. */
  /** A progression from the Harmony page ({ id, beat, bars: [{ name, color }] }): drums and a loop as long as the
   *  progression, on the section shown if nothing is recorded there (else on the first empty one), and the chord of
   *  each bar on the guide. Without the audio it starts it (the click on the Harmony page counts). */
  loopChart(chart) {
    this.chartWanted = { ...chart, section: -1 };
    if (!this.ctx) this.startAudio(); else this.placeChart();
  }
  placeChart() {
    const s = this.state, c = this.chartWanted;
    if (!s || !this.node || !c) return;                  // the audio is starting: the first state places it
    const busy = s.tracks.some(k => k.layers || ['count', 'arm', 'rec', 'dub'].includes(k.state));
    const target = busy ? s.sections.findIndex((x, i) => !x.used && i !== s.section) : s.section;
    if (target < 0) { this.chartWanted = null; this.hooks.toast?.('Every section has a recording: clear one to loop the progression.', 'bad'); return; }
    if (target !== s.section) {                          // a loop plays here: the change waits for the end of it
      if (c.section !== target) { c.section = target; this.send({ cmd: 'section', i: target }); if (s.tracks.some(k => k.state === 'play')) this.hooks.toast?.(`The progression starts on section ${SECTION_NAMES[target]} at the end of this loop.`); }
      return;
    }
    this.chartWanted = null;
    this.tempo.fixedBars = c.bars.length; this.saveTempo();   // the first recording closes itself at the end of the progression
    const b = BEATS[c.beat] || BEATS.Pop, rows = Array.isArray(b) ? b : b.rows, swing = Array.isArray(b) ? 0.5 : b.swing;
    // On an empty section: the drums' loop takes the progression's bars first, then the beat fills all of them.
    this.send({ cmd: 'clearAll' }); this.send({ cmd: 'drumStart' }); this.send({ cmd: 'drumPreset', rows, swing });
    // The chords of each bar (piano and bass), when the progression brings them: they play with the drums.
    // (with the comping chosen there: when each chord is struck, and where a chord changes on beat 3)
    this.sendChords(c.bars); this.beatName = BEATS[c.beat] ? c.beat : 'Pop';
    this.chart = { id: c.id, beat: c.beat, bars: c.bars, section: target, fresh: true, live: false };
    this.hooks.toast?.(`${c.bars.length} bars with drums on section ${SECTION_NAMES[target]}. In Loop mode, press A to record over them.`, 'ok');
    this.render();
  }
  sendChords(bars) {
    if (bars.some(b => Array.isArray(b.notes))) this.send({ cmd: 'chords', bars: bars.map(b => ({ notes: b.notes || [], bass: b.bass ?? null, ...(b.mid ? { mid: b.mid } : {}), ...(b.hits ? { hits: b.hits, bassHits: b.bassHits || [] } : {}) })) });
  }
  /** The Harmony page now shows `chart` where it showed the progression `was` (its id): another key, chord or comping.
   *  If `was` is what plays here, the sound follows, so the page never shows one key while another is heard: the same
   *  bars and beat change only their chords, where they are; otherwise it starts again from bar 1. What was recorded
   *  over the old chords would clash with new ones, so there they stay and a message says so. Stopped, the chords change
   *  too: the Looper's own page can start them again. */
  chartChanged(was, chart) {
    if (this.chartWanted?.id === was) { this.chartWanted = { ...chart, section: this.chartWanted.section }; return; }
    const c = this.chart, s = this.state;
    const st = this.chartStatus(), on = !!st?.playing; if (c?.id !== was || !st || s.section !== c.section) return;
    if (s.tracks.some(k => k.layers || ['count', 'arm', 'rec', 'dub'].includes(k.state))) {
      if (on) this.hooks.toast?.('The Looper goes on with the chords from before, because you recorded over them. Stop it, then press Loop it to hear these.', 'bad'); return;
    }
    if (c.beat !== chart.beat || c.bars.length !== chart.bars.length) { if (on) this.loopChart(chart); return; }
    this.sendChords(chart.bars); this.chart = { ...c, id: chart.id, bars: chart.bars }; this.render();
  }
  /** The progression from the Harmony page on the Looper: { id, playing } (playing: its section is heard now), or
   *  null when there is none or the audio is off. The Harmony page's button stops and starts it with this. */
  chartStatus() {
    const c = this.chart, s = this.state;
    if (!c || !s || !this.ctx) return null;
    const here = s.section === c.section || s.next === c.section;
    return { id: c.id, playing: here && !!(s.count || s.drum?.play || s.tracks.some(k => ['play', 'rec', 'dub', 'arm'].includes(k.state))) };
  }
  // ---- what the frame around every page shows and does (frame.js): the Loop button and the sound
  /** { on: something plays, chord: the one of the bar (or the first of the progression there), bpm, recorded: a track has a take }. */
  loopNow() {
    const s = this.ctx ? this.state : null, c = this.chartNow(), chart = s && s.section === this.chart?.section ? this.chart : null;
    return { on: !!(s && (s.count || s.drum?.play || s.tracks.some(k => ['play', 'rec', 'dub', 'arm'].includes(k.state)))), chord: c?.now?.name || chart?.bars[0]?.name || '',
      bpm: s?.bpm || this.tempo.bpm, recorded: !!s?.tracks.some(k => k.layers) };
  }
  playAll() { this.send({ cmd: 'playAll' }); }
  audioNow() { const o = this.q('out')?.selectedOptions?.[0]; return { on: !!this.ctx, asleep: !!this.asleep, name: (o?.textContent || '').replace(/ *\([^)]*\)$/, '') || 'GP-5' }; }
  toggleAudio() { return this.asleep ? this.wake() : this.ctx ? (store.set(AUDIO_KEY, 'off'), this.stopAudio()) : this.startAudio(); }
  /** Stops everything on the Looper (loops, drums and so the chords), from the Harmony page. */
  stopLoop() { this.send({ cmd: 'stopAll' }); }
  /** The progression plays again from its bar 1, with whatever was recorded over it. */
  resumeLoop() {
    const c = this.chart; if (!c || !this.node) return;
    if (this.state?.section !== c.section) this.send({ cmd: 'section', i: c.section });
    this.send({ cmd: 'playAll' });
  }
  /** The bar of the progression playing now: { chart, bar (from 1), of, section, now, next }, or null. */
  chartNow() {
    const c = this.chart, s = this.state;
    if (!c || c.fresh || !s || !this.ctx || s.section !== c.section) return null;
    const heard = s.count || s.drum?.play || s.tracks.some(k => ['play', 'rec', 'dub'].includes(k.state));
    const n = c.bars.length, bar = !heard ? 0 : s.count ? 1 : s.recBar ? (s.recBar - 1) % n + 1 : s.playBar ? (s.playBar - 1) % n + 1 : 0;
    return bar ? { chart: c, bar, of: n, section: c.section, now: c.bars[bar - 1], next: c.bars[bar % n] } : null;
  }
  loadJam(it, url) {
    this.jamWanted = { it, url };
    if (!this.ctx) { this.hooks.toast?.(`Start the audio to open "${it.title}".`); this.render(); return; }
    this.applyJam();
  }
  async applyJam() {
    const { it, url } = this.jamWanted; this.jamWanted = null;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('The loop could not be downloaded. Try again.');
      const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
      const tracks = Array.from({ length: TRACKS }, () => null); tracks[0] = { mix: [L, R], mult: 1 };
      const empty = { len: 0, tracks: [] };
      const session = { rate: this.ctx.sampleRate, bpm: it.bpm || 0, beats: it.beats || this.tempo.beats, cur: 0, sections: [{ len: L.length, drum: { bars: 1 }, tracks }, empty, empty] };
      this.ask({ cmd: 'restore', session }, 'restored', ok => {
        if (!ok) { this.hooks.toast?.('This loop could not be opened.', 'bad'); return; }
        this.jam = { id: it.id, title: it.title, nick: it.nick };
        if (it.bpm) this.tempo.bpm = it.bpm;
        if (it.beats) this.tempo.beats = it.beats;
        this.saveTempo(); this.send({ cmd: 'play', track: 0 });
        this.hooks.toast?.(`"${it.title}" is on track 1. Record your part on another track, then share it from the Audio tab.`, 'ok');
        this.render();
      });
    } catch (e) { this.hooks.toast?.(e.message || 'This loop could not be opened.', 'bad'); }
  }
  async stopAudio(quiet) {
    this.toggleTuner(false);
    const ctx = this.ctx; this.ctx = null; this.node = null; this.state = null; this.asleep = false; this.chart = null;
    if (!quiet) this.chartWanted = null;                 // quiet: startAudio clearing the old audio, a progression may be waiting for it
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    if (ctx) try { await ctx.close(); } catch { /* closed */ }
    if (!quiet) { this.keepLight(true); this.render(); }
  }
  // ---- tuner: the GP-5's USB input analysed here (web/tuner.js), shown over the tracks
  async toggleTuner(on = !this.tuner) {
    if (!on) {
      if (this.tuner) { clearInterval(this.tuner.timer); try { this.tuner.src.disconnect(); this.tuner.sink.disconnect(); } catch { /* closed */ } this.tuner = null; }
      this.q('tunerbox').hidden = true; this.q('tuner').setAttribute('aria-pressed', 'false'); return;
    }
    if (this.tuner || this.tunerStarting) return;
    // A second click while the audio starts must not start it again and build a second tuner whose timer never stops.
    if (!this.ctx) { this.tunerStarting = true; try { await this.startAudio(); } finally { this.tunerStarting = false; } }
    if (this.tuner) return;
    if (!this.ctx || !this.stream) return;                          // the audio did not start: startAudio said why
    const ctx = this.ctx, src = ctx.createMediaStreamSource(this.stream), an = ctx.createAnalyser(), sink = ctx.createGain();
    an.fftSize = 4096; sink.gain.value = 0; src.connect(an); an.connect(sink); sink.connect(ctx.destination);   // pulled, silent
    const buf = new Float32Array(an.fftSize), recent = [];
    this.tuner = { src, sink, last: 0, timer: setInterval(() => {
      an.getFloatTimeDomainData(buf);
      const hz = detectPitch(buf, ctx.sampleRate), now = performance.now();
      if (hz) { recent.push(hz); if (recent.length > 5) recent.shift(); this.tuner.last = now; }
      else if (now - this.tuner.last > 600) recent.length = 0;
      this.showTuner(recent.length ? [...recent].sort((a, b) => a - b)[recent.length >> 1] : null);
    }, 50) };
    this.q('tunerbox').hidden = false; this.q('tuner').setAttribute('aria-pressed', 'true'); this.showTuner(null);
  }
  showTuner(hz) {
    const box = this.q('tunerbox'), n = hz ? noteOf(hz) : null, ok = n && Math.abs(n.cents) < 3;
    const c = !n ? '' : ok ? '#3cf0b4' : Math.abs(n.cents) < 15 ? '#ffb020' : '#ff3b5c';
    box.classList.toggle('ok', !!ok); box.style.setProperty('--tc', c || '#8fa5c0');
    this.q('tnote').textContent = n ? n.name : '—'; this.q('toct').textContent = n ? String(n.octave) : '';
    this.q('tneedle').style.left = `${50 + (n ? Math.max(-50, Math.min(50, n.cents)) : 0)}%`;
    const cents = this.q('tcents'), en = !n ? '' : ok ? 'In tune' : `${n.cents > 0 ? '+' : '−'}${Math.abs(n.cents).toFixed(0)} cents`;
    if (cents.dataset.en !== en) { cents.dataset.en = en; cents.textContent = en; }
    const hzText = this.q('thz'), he = n ? `${hz.toFixed(1)} Hz` : 'Play a string';
    if (hzText.dataset.en !== he) { hzText.dataset.en = he; hzText.textContent = he; }
  }
  sendLatency() {
    if (!this.ctx || !this.node) return;
    const rate = this.ctx.sampleRate, setting = this.stream?.getAudioTracks()[0]?.getSettings?.().latency;
    const outS = (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0);
    const inS = (typeof setting === 'number' ? setting : 0.01) + (this.ctx.baseLatency || 0) + this.offset / 1000;
    this.lat = { in: inS * 1000, out: outS * 1000 };
    this.send({ cmd: 'latency', in: inS * rate, out: outS * rate }); this.render();
  }
  send(m) { this.node?.port.postMessage(m); }
  /** Half steps added to the chords, for a device that plays the sound at another speed (audio_speed.js). */
  tune(by = this.tuneBy || 0) { this.tuneBy = by; if (by || this.tuned) this.send({ cmd: 'tune', v: by }); this.tuned = !!by; }

  // ---- the GP-5: its light and screen show the looper in Loop mode; a footswitch action can be run on it (the tuner)
  ledValue() {
    if (this.mode !== 'loop') return 0;
    if (this.state?.drumMode) return 6;
    const has = st => this.state?.tracks.some(k => k.state === st);
    return has('count') || has('arm') ? LED_STATE.count : has('rec') ? LED_STATE.rec : has('dub') ? LED_STATE.dub : has('play') || this.state?.drum.play ? LED_STATE.play : 1;
  }
  keepLight(force) {
    const out = this.hooks.midiOut?.(); if (!out) return;
    const v = this.ledValue();
    if (v === 0 && this.ledSent === 0 && !force) return;            // Effects mode: said once, the pedal shows its own light
    try { out.send([0xbf, 42, v]); this.ledSent = v; } catch { /* the pedal went away */ }
  }
  /** Loop position, track and section for the pedal's screen, about 8 times a second while Loop mode is on. */
  sendScreen() {
    if (this.mode !== 'loop' || !this.state) return;
    const now = performance.now(); if (now - this.screenAt < 120) return;
    const out = this.hooks.midiOut?.(); if (!out) return;
    const s = this.state, k = s.tracks[s.sel ?? 0], pos = Math.round(127 * (k && k.state !== 'empty' ? k.pos : s.pos || 0)), info = (s.sel ?? 0) + 4 * (s.section || 0);
    const key = `${pos},${info},${this.ledValue()}`; if (key === this.screenSent) return;
    this.screenAt = now; this.screenSent = key;
    try { out.send([0xbf, 42, this.ledValue()]); out.send([0xbf, 43, pos]); out.send([0xbf, 44, info]); this.ledSent = this.ledValue(); } catch { /* gone */ }
  }
  /** Run one action on the GP-5 as a footswitch the pedal does not have (n = 15) would: kind, a, b, c as on channel 16. */
  pedal(action) {
    const out = this.hooks.midiOut?.(); if (!out) return;
    const def = [...action, 0, 0, 0, 0, 0, 0, 0, 0];
    try { def.forEach((v, i) => out.send([0xbf, 16 + i, v])); out.send([0xbf, 28, 15]); out.send([0xbf, 29, 15]); } catch { /* gone */ }
  }

  // ---- the section editor and mixer: the section's tracks as waveforms over a ruler of bars, with each track's
  // volume, pan, mute and solo (and the drums' and chords'); a part chosen with the mouse (snapped to the bar, the
  // beat or free) is kept on every track at once, and the start can move by a bar, a beat or 10 ms. Nothing changes
  // until Apply (or a Cut button); Undo the edit brings back the section as it was, until something new is recorded.
  buildEditor() {
    this.ed = { open: false, from: 0, to: 0, shift: 0, len: 0, snap: '', peaks: null, sig: '', drumSig: '', asked: 0 };
    const lanes = [0, 1, 2, 3].slice(0, TRACKS).map(i => ({ key: String(i), kind: 'track' })).concat([{ key: 'drums', kind: 'drums' }, { key: 'chords', kind: 'chords' }]);
    const color = l => (l.kind === 'track' ? TRACK_COLORS[+l.key] : l.kind === 'drums' ? '#c9d3df' : '#b18cff');
    const body = this.q('edBody');
    body.innerHTML = '<div class="lpedcorner"></div><div class="lpedruler" data-role="edRuler" data-i18n-skip></div>' + lanes.map(l => `
      <div class="lpedlh" data-lane="${l.key}" style="--c:${color(l)}">
        <span class="lpedname"><i aria-hidden="true"></i>${l.kind === 'track' ? `<span>Track</span> <b data-i18n-skip>${+l.key + 1}</b>` : l.kind === 'drums' ? '<span>Drums</span>' : '<span>Chords</span>'}</span>
        <span class="lpedbtns"><button type="button" class="lpms" data-act="mute" aria-pressed="false" title="Mute">M</button>${l.kind !== 'chords' ? '<button type="button" class="lpms" data-act="solo" aria-pressed="false" title="Solo: only what is soloed is heard">S</button>' : ''}</span>
        <span class="lpedvol"><input type="range" min="${DB_MIN}" max="${l.kind === 'track' ? 6 : 0}" step="0.5" data-act="vol" aria-label="Volume" title="Volume"><output data-i18n-skip data-out="vol"></output></span>
        ${l.kind === 'track' ? '<span class="lpedpan"><input type="range" min="-1" max="1" step="0.05" data-act="pan" aria-label="Pan" title="Pan: left or right (double-click: centre)"><output data-i18n-skip data-out="pan"></output></span>' : ''}
        <span class="lpedmeter" aria-hidden="true"><span></span></span>
      </div>
      <div class="lpedlane" data-lane="${l.key}" style="--c:${color(l)}">${l.kind === 'chords' ? '<div class="lpedchords" data-role="edChords" data-i18n-skip></div>' : '<canvas></canvas>'}${l.kind === 'track' ? '<span class="lpedempty">Empty</span>' : ''}</div>`).join('')
      + '<div class="lpedover" data-role="edOver"><div class="lpedout l"></div><div class="lpedout r"></div><div class="lpedkeep"><span class="lpedgrip a" data-grip="from" title="Drag: where the loop starts"></span><span class="lpedgrip b" data-grip="to" title="Drag: where the loop ends"></span></div><div class="lpedflag" hidden><span>1</span></div><div class="lpedplay"></div></div>';
    body.addEventListener('input', e => { const x = e.target.closest('input[data-act]'), lane = x?.closest('[data-lane]')?.dataset.lane; if (x && lane != null) this.mixInput(lane, x.dataset.act, Number(x.value)); });
    body.addEventListener('dblclick', e => { const x = e.target.closest('input[data-act="pan"]'), lane = x?.closest('[data-lane]')?.dataset.lane; if (x && lane != null) { x.value = '0'; this.mixInput(lane, 'pan', 0); } });
    body.addEventListener('click', e => { const x = e.target.closest('button[data-act]'), lane = x?.closest('[data-lane]')?.dataset.lane; if (x && lane != null) this.mixToggle(lane, x.dataset.act); });
    this.q('edOver').onpointerdown = e => this.edPointer(e);
    this.q('editOpen').onclick = () => this.openEditor();
    this.q('edClose').onclick = () => this.closeEditor();
    this.q('edModal').onpointerdown = e => { if (e.target === this.q('edModal')) this.closeEditor(); };
    this.q('edModal').querySelectorAll('[data-cmd]').forEach(b => { b.onclick = () => this.send({ cmd: b.dataset.cmd }); });
    this.q('edSnap').querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { this.ed.snap = b.dataset.v; this.renderEditor(); }; });
    this.q('edCutFirst').onclick = () => this.edCut(true);
    this.q('edCutLast').onclick = () => this.edCut(false);
    this.q('edEarlier').onclick = () => this.edMove(-1);
    this.q('edLater').onclick = () => this.edMove(1);
    this.q('edApply').onclick = () => this.edEdit({ from: this.ed.from, to: this.ed.to, shift: this.ed.shift });
    this.q('edUndo').onclick = () => this.ask({ cmd: 'undoEdit' }, 'unedited', ok => {
      if (!ok) return;
      const u = this.ed.chartUndo; if (u && u.chart === this.chart) u.chart.bars = u.bars;
      this.ed.chartUndo = null; this.ed.sig = ''; this.hooks.toast?.('The section is back as it was.', 'ok');
    });
    if (globalThis.ResizeObserver) new ResizeObserver(() => { if (this.ed.open) this.drawLanes(); }).observe(body);
  }
  openEditor() {
    if (!this.node) { this.hooks.toast?.('Turn the sound on first, in Play or in Devices.', 'bad'); return; }
    if (!this.state?.lenFrames) { this.hooks.toast?.('Record a loop (or play the drums) in this section first.', 'bad'); return; }
    this.closeSessions();
    Object.assign(this.ed, { open: true, sig: '', drumSig: '', len: 0, peaks: null });
    this.q('edModal').hidden = false; this.renderEditor(); this.q('edClose').focus();
  }
  closeEditor() { if (!this.ed?.open) return; this.ed.open = false; this.q('edModal').hidden = true; this.q('editOpen').focus(); }
  /** The lane's sliders and buttons: a track by number, 'drums' or 'chords'. */
  mixInput(lane, act, v) {
    if (lane === 'drums') { if (act === 'vol') this.send({ cmd: 'drumVol', v: Math.min(1, gainOf(v)) }); return; }
    if (lane === 'chords') { if (act === 'vol') { this.tempo.chordGain = Math.min(1, gainOf(v)); this.saveTempo(); } return; }
    this.send({ cmd: act === 'pan' ? 'pan' : 'vol', track: Number(lane), v: act === 'pan' ? v : gainOf(v) });
  }
  mixToggle(lane, act) {
    if (lane === 'drums') { this.send({ cmd: act === 'solo' ? 'drumSolo' : 'drumMute' }); return; }
    if (lane === 'chords') { if (act === 'mute') { this.tempo.chords = !this.tempo.chords; this.saveTempo(); } return; }
    this.send({ cmd: act === 'solo' ? 'solo' : 'mute', track: Number(lane) });
  }
  /** Frames of one step of the snap: a bar, a beat or 10 ms. */
  edUnit() {
    const s = this.state, bar = s?.barFrames || 0, rate = s?.rate || 44100;
    return this.ed.snap === 'bar' && bar ? bar : this.ed.snap === 'beat' && bar ? bar / (s.beats || 4) : Math.round(rate * 0.01);
  }
  edSnapTo(f) {
    const L = this.ed.len, u = this.edUnit(), x = Math.max(0, Math.min(L, f));
    return L - x < u / 2 ? L : Math.max(0, Math.min(L, Math.round(Math.round(x / u) * u)));
  }
  edBusy() { return !!this.state?.tracks?.some(k => ['count', 'arm', 'rec', 'dub'].includes(k.state)); }
  /** Choosing the part to keep: drag across the waveforms, or drag one of its two edges. */
  edPointer(e) {
    const L = this.ed.len; if (!L || this.edBusy()) return;
    const over = this.q('edOver'), rect = over.getBoundingClientRect(), at = ev => (ev.clientX - rect.left) / rect.width * L;
    const grip = e.target.closest('[data-grip]')?.dataset.grip, start = this.edSnapTo(at(e)), min = Math.max(this.edUnit(), (this.state?.rate || 44100) / 4);
    e.preventDefault(); over.setPointerCapture?.(e.pointerId); this.ed.shift = 0;
    const move = ev => {
      const f = this.edSnapTo(at(ev));
      if (grip === 'from') this.ed.from = Math.min(f, this.ed.to - min);
      else if (grip === 'to') this.ed.to = Math.max(f, this.ed.from + min);
      else { this.ed.from = Math.min(start, f); this.ed.to = Math.max(start, f); }
      this.ed.from = Math.max(0, this.ed.from); this.ed.to = Math.min(L, this.ed.to);
      this.renderEditor();
    };
    const up = () => {
      over.onpointermove = over.onpointerup = over.onpointercancel = null;
      if (this.ed.to - this.ed.from < min) { this.ed.from = 0; this.ed.to = L; }   // a click: the whole loop again
      this.renderEditor();
    };
    if (!grip) { this.ed.from = start; this.ed.to = start; }
    over.onpointermove = move; over.onpointerup = up; over.onpointercancel = up;
  }
  edMove(dir) {
    const L = this.ed.len; if (!L) return;
    this.ed.from = 0; this.ed.to = L;
    this.ed.shift = Math.max(-(L - 1), Math.min(L - 1, this.ed.shift + dir * this.edUnit()));
    if (Math.abs(this.ed.shift) >= L - 1 || Math.abs(this.ed.shift) < 1) this.ed.shift = 0;
    this.renderEditor();
  }
  edCut(first) {
    const s = this.state, B = s?.barFrames, L = s?.lenFrames;
    if (!B || !L || L < B * 1.5) return;
    const rest = L % B, lastStart = rest > B * 0.02 ? L - rest : L - B;
    this.edEdit(first ? { from: B, to: L, shift: 0 } : { from: 0, to: Math.round(lastStart), shift: 0 }, first ? 'The first bar is out of every track.' : 'The last bar is out of every track.');
  }
  edEdit(m, said) {
    const s = this.state, chart = this.chart && !this.chart.fresh && this.chart.section === s?.section ? this.chart : null, before = chart?.bars;
    if (this.edBusy()) { this.hooks.toast?.('Wait for the recording to end to edit.', 'bad'); return; }
    this.ask({ cmd: 'edit', ...m }, 'edited', ok => {
      if (!ok) { this.hooks.toast?.('Nothing to change there.', 'bad'); return; }
      // The chords' names follow the bars the engine kept (the same rule: from the bar the cut starts on).
      this.ed.chartUndo = null;
      if (chart && s.barFrames && before?.length && !m.shift) {
        const fromBars = Math.round(m.from / s.barFrames), n = Math.max(1, Math.round((m.to - m.from) / s.barFrames));
        chart.bars = Array.from({ length: n }, (_, b) => before[(b + fromBars) % before.length]); this.ed.chartUndo = { chart, bars: before };
      }
      this.ed.sig = ''; this.ed.len = 0;
      this.hooks.toast?.(said || 'Done. Undo the edit brings it back.', 'ok');
    });
  }
  /** An amount of the loop in words: bars, beats or seconds. */
  edAmount(frames) {
    const s = this.state, bar = s?.barFrames || 0, beat = bar / (s?.beats || 4), n = Math.abs(frames);
    if (bar && n % bar === 0) return n / bar === 1 ? '1 bar' : `${n / bar} bars`;
    if (bar && Math.abs(n / beat - Math.round(n / beat)) < 1e-6) return Math.round(n / beat) === 1 ? '1 beat' : `${Math.round(n / beat)} beats`;
    return `${(n / (s?.rate || 44100)).toFixed(2)} s`;
  }
  renderEditor() {
    const E = this.ed; if (!E?.open) return;
    const s = this.state;
    if (!s || !this.node) { this.closeEditor(); return; }
    const L = s.lenFrames || 0, rate = s.rate || 44100, bar = s.barFrames || 0, busy = this.edBusy();
    if (L !== E.len) { E.len = L; E.from = 0; E.to = L; E.shift = 0; }
    if (!E.snap || (!bar && E.snap !== 'free')) E.snap = bar ? 'bar' : 'free';
    const put = (x, text) => { if (x && x.dataset.en !== text) { x.dataset.en = text; x.textContent = text; } };
    this.q('edSec').textContent = SECTION_NAMES[s.section] || 'A';
    put(this.q('edInfo'), !L ? 'Nothing recorded in this section' : bar ? `${s.loopBars} bars · ${s.bpm} bpm · ${(L / rate).toFixed(1)} s` : `${(L / rate).toFixed(1)} s · no tempo`);
    this.q('edSnap').querySelectorAll('[data-v]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.v === E.snap)); b.disabled = b.dataset.v !== 'free' && !bar; });
    // The waveforms are asked again when the recordings change (not while one is running).
    const sig = `${s.section}|${L}|${s.tracks.map(k => `${k.layers}x${k.mult}`).join(',')}`;
    if (sig !== E.sig && !busy && performance.now() - E.asked > 250) {
      E.sig = sig; E.asked = performance.now();
      this.ask({ cmd: 'peaks', n: 900 }, 'peaks', p => { E.peaks = p; this.drawLanes(); });
    }
    const dsig = `${s.drum.pat}|${s.drum.loopSteps}|${L}`; if (dsig !== E.drumSig) { E.drumSig = dsig; this.drawLanes(); }
    // The lanes: the chords' only when the section has them.
    const chordsOn = s.chords > 0, body = this.q('edBody');
    body.querySelectorAll('[data-lane="chords"]').forEach(x => { x.hidden = !chordsOn; });
    body.style.gridTemplateRows = `22px repeat(${TRACKS + 1 + (chordsOn ? 1 : 0)}, minmax(0, 1fr))`;
    s.tracks.forEach((k, i) => {
      const head = body.querySelector(`.lpedlh[data-lane="${i}"]`), lane = body.querySelector(`.lpedlane[data-lane="${i}"]`);
      this.mixRow(head, { muted: k.muted, solo: k.solo, vol: k.vol ?? 1, pan: k.pan ?? 0, peak: k.peak, out: s.solo && !k.solo, empty: !k.layers });
      lane.classList.toggle('empty', !k.layers); lane.classList.toggle('quiet', k.muted || (s.solo && !k.solo));
    });
    const d = s.drum;
    this.mixRow(body.querySelector('.lpedlh[data-lane="drums"]'), { muted: d.muted, solo: d.solo, vol: d.vol, peak: d.peak, out: s.solo && !d.solo, empty: !d.pat.includes('1') });
    body.querySelector('.lpedlane[data-lane="drums"]').classList.toggle('quiet', d.muted || (s.solo && !d.solo));
    if (chordsOn) {
      this.mixRow(body.querySelector('.lpedlh[data-lane="chords"]'), { muted: !this.tempo.chords, vol: this.tempo.chordGain ?? 0.6, out: s.solo, peak: 0 });
      const c = this.chart && this.chart.section === s.section ? this.chart.bars : null, n = Math.max(1, s.loopBars || 1), box = this.q('edChords');
      const names = Array.from({ length: n }, (_, b) => (c ? c[b % c.length]?.name || '' : '♪')), key = names.join('|');
      if (box.dataset.key !== key) { box.dataset.key = key; box.replaceChildren(...names.map(x => el('span', '', x))); box.style.setProperty('--n', n); }
    }
    // The ruler: bar numbers (or seconds without a tempo).
    const ruler = this.q('edRuler'), rkey = `${L}|${bar}`;
    if (ruler.dataset.key !== rkey) {
      ruler.dataset.key = rkey;
      const marks = bar ? Array.from({ length: Math.max(1, Math.round(L / bar)) }, (_, b) => ({ at: b * bar / L, t: String(b + 1) }))
        : Array.from({ length: Math.max(1, Math.ceil(L / rate)) }, (_, j) => ({ at: j * rate / L, t: `${j} s` }));
      ruler.replaceChildren(...marks.map(m => { const x = el('span', '', m.t); x.style.left = `${(m.at * 100).toFixed(3)}%`; return x; }));
    }
    // The part kept, the new start and what is playing now.
    const over = this.q('edOver'), pc = v => `${(L ? v / L * 100 : 0).toFixed(3)}%`;
    over.classList.toggle('busy', busy);
    over.querySelector('.lpedout.l').style.width = pc(E.from);
    over.querySelector('.lpedout.r').style.left = pc(E.to);
    const keep = over.querySelector('.lpedkeep'); keep.style.left = pc(E.from); keep.style.width = pc(E.to - E.from);
    const flag = over.querySelector('.lpedflag'); flag.hidden = !E.shift; if (E.shift) flag.style.left = pc(((E.shift % L) + L) % L);
    const head = over.querySelector('.lpedplay'); head.style.left = `${((s.pos || 0) * 100).toFixed(2)}%`;
    head.hidden = !s.tracks.some(k => k.state === 'play' || k.state === 'dub') && !d.play;
    // What Apply will do, and which buttons can act now.
    const whole = E.from === 0 && E.to === L;
    let text;
    if (busy) text = 'Wait for the recording to end to edit.';
    else if (E.shift) text = E.shift > 0 ? `The loop will start ${this.edAmount(E.shift)} later` : `The loop will start ${this.edAmount(E.shift)} earlier`;
    else if (whole) text = bar ? 'Drag across the waveforms to choose the part to keep, or cut a bar.' : 'Drag across the waveforms to choose the part to keep.';
    else if (bar && E.from % bar === 0 && (E.to % bar === 0 || E.to === L)) text = `Keeping bars ${E.from / bar + 1}–${Math.ceil(E.to / bar - 1e-9)} of ${s.loopBars}`;
    else text = `Keeping ${(E.from / rate).toFixed(2)}–${(E.to / rate).toFixed(2)} s of ${(L / rate).toFixed(2)} s`;
    put(this.q('edSel'), text);
    const canBars = !!bar && L >= bar * 1.5 && !busy;
    this.q('edCutFirst').disabled = !canBars; this.q('edCutLast').disabled = !canBars;
    this.q('edEarlier').disabled = this.q('edLater').disabled = busy || !L;
    this.q('edApply').disabled = busy || (whole && !E.shift);
    this.q('edUndo').disabled = busy || !s.canUndoEdit;
  }
  /** One lane's mixer: mute, solo, volume (dB), pan and the level meter. */
  mixRow(head, { muted, solo, vol, pan, peak, out, empty }) {
    if (!head) return;
    head.classList.toggle('out', !!out); head.classList.toggle('empty', !!empty);
    const m = head.querySelector('[data-act="mute"]'), so = head.querySelector('[data-act="solo"]');
    m?.setAttribute('aria-pressed', String(!!muted)); so?.setAttribute('aria-pressed', String(!!solo));
    const v = head.querySelector('input[data-act="vol"]'); if (v && document.activeElement !== v) v.value = String(dbOf(vol));
    const vo = head.querySelector('[data-out="vol"]'); if (vo) vo.textContent = dbText(vol);
    const p = head.querySelector('input[data-act="pan"]'); if (p && document.activeElement !== p) p.value = String(pan ?? 0);
    const po = head.querySelector('[data-out="pan"]'); if (po) po.textContent = panText(pan ?? 0);
    const meter = head.querySelector('.lpedmeter > span'); if (meter) meter.style.width = `${Math.min(100, (peak || 0) * 100).toFixed(0)}%`;
  }
  /** The waveforms (and the drums' hits) on the lanes' canvases, with a line on every bar and a fainter one on every beat. */
  drawLanes() {
    const E = this.ed, p = E?.peaks, s = this.state; if (!E?.open || !s) return;
    const body = this.q('edBody'), dpr = globalThis.devicePixelRatio || 1;
    const prep = cv => {
      const w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const g = cv.getContext('2d'); g.clearRect(0, 0, w, h);
      const L = s.lenFrames || p?.len || 0, bar = s.barFrames || p?.bar || 0, beats = s.beats || 4;
      if (L && bar) for (let f = 0, j = 0; f < L - 1; f += bar / beats, j++) { const x = Math.round(f / L * w) + 0.5; g.fillStyle = j % beats ? '#ffffff0d' : '#ffffff26'; g.fillRect(x, 0, 1, h); }
      return { g, w, h };
    };
    for (let i = 0; i < TRACKS; i++) {
      const cv = body.querySelector(`.lpedlane[data-lane="${i}"] canvas`); if (!cv) continue;
      const { g, w, h } = prep(cv), t = p && p.len === s.lenFrames ? p.tracks?.[i] : null; if (!t) continue;
      let top = 0.02; for (let j = 0; j < t.hi.length; j++) top = Math.max(top, t.hi[j], -t.lo[j]);
      const mid = h / 2, k = (h / 2 - 2 * dpr) / top;
      g.fillStyle = TRACK_COLORS[i];
      for (let x = 0; x < w; x++) {
        const b = Math.min(t.hi.length - 1, Math.floor(x / w * t.hi.length)), y1 = mid - t.hi[b] * k, y2 = mid - t.lo[b] * k;
        g.fillRect(x, Math.min(y1, mid - 0.5 * dpr), 1, Math.max(dpr, y2 - y1));
      }
      if (t.mult > 1) { g.fillStyle = '#ffffffb0'; g.font = `${11 * dpr}px sans-serif`; g.fillText(`×${t.mult}`, 4 * dpr, 12 * dpr); }
    }
    const dcv = body.querySelector('.lpedlane[data-lane="drums"] canvas');
    if (dcv) {
      const { g, w, h } = prep(dcv), d = s.drum, rows = d.pat ? d.pat.split('|') : [], steps = d.steps || 16, loop = d.loopSteps || steps;
      const band = [0.78, 0.5, 0.22, 0.22, 0.5, 0.12, 0.62, 0.62, 0.5], size = [0.3, 0.26, 0.12, 0.14, 0.24, 0.2, 0.2, 0.2, 0.16];
      rows.forEach((row, piece) => {
        g.fillStyle = piece === 0 ? '#ffffffd0' : piece === 1 || piece === 4 ? '#c9d3dfd0' : '#c9d3df80';
        for (let j = 0; j < loop; j++) if (row[j % steps] === '1') { const x = j / loop * w, hh = size[piece] * h; g.fillRect(Math.round(x), band[piece] * h - hh / 2, Math.max(2 * dpr, w / loop * 0.45), hh); }
      });
    }
  }

  // ---- saved sessions: a list in this browser, each with its name, and a session as a file
  buildSessions() {
    this.ss = { list: [], page: 0, arm: null, id: null, name: '' };
    this.q('ssClose').onclick = () => this.closeSessions();
    this.q('ssModal').onpointerdown = e => { if (e.target === this.q('ssModal')) this.closeSessions(); };
    this.q('ssForm').onsubmit = e => { e.preventDefault(); this.saveNamed(this.q('ssName').value); };
    this.q('ssName').oninput = () => { this.ss.arm = null; this.ssMsg(''); };
    this.q('ssFile').onclick = () => this.q('ssFileIn').click();
    this.q('ssFileIn').onchange = e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) this.openFile(f); };
    this.q('ssList').onclick = e => { const b = e.target.closest('button[data-ss]'); if (b) this.sessionAction(b.dataset.ss, b.closest('[data-id]').dataset.id); };
    this.q('ssPages').onclick = e => { const b = e.target.closest('button[data-page]'); if (b) { this.ss.page += Number(b.dataset.page); this.renderSessions(); } };
  }
  async openSessions(focusName) {
    this.closeEditor();
    this.q('ssModal').hidden = false; this.ss.arm = null; this.ssMsg('');
    const name = this.q('ssName'); if (!name.value) name.value = this.ss.name || '';
    await this.refreshSessions();
    (focusName ? name : this.q('ssClose')).focus();
  }
  closeSessions() { if (this.q('ssModal').hidden) return; this.q('ssModal').hidden = true; this.q('save').focus(); }
  async refreshSessions() {
    try { this.ss.list = await listSessions(KV); } catch { this.ss.list = []; this.ssMsg('This browser does not keep sessions (private window?).', 'bad'); }
    this.renderSessions();
  }
  ssMsg(text, kind = '') { const m = this.q('ssMsg'); if (m.dataset.en !== text) { m.dataset.en = text; m.textContent = text; } m.dataset.kind = kind; }
  /** Save: a new name makes a new session; a name in the list asks once and then replaces that session. */
  saveNamed(raw) {
    const name = String(raw || '').trim() || when(Date.now()), same = named(this.ss.list, name);
    if (same && !(this.ss.arm?.act === 'replace' && this.ss.arm.id === same.id)) { this.ss.arm = { act: 'replace', id: same.id }; this.ssMsg(`"${name}" is already saved. Save again to replace it.`, 'warn'); return; }
    this.ask({ cmd: 'save' }, 'session', async session => {
      if (!session.sections.some(x => x.len)) { this.ssMsg('Nothing recorded yet to save.', 'bad'); return; }
      try {
        const entry = await saveSession(KV, { name, session, id: same?.id || null });
        this.ss.id = entry.id; this.ss.name = name; this.ss.arm = null; this.ss.page = 0;
        this.q('ssName').value = name; this.ssMsg(`Saved "${name}".`, 'ok'); await this.refreshSessions();
      } catch { this.ssMsg('The browser refused to save (full or private window).', 'bad'); }
    });
  }
  async sessionAction(act, id) {
    const it = this.ss.list.find(x => x.id === id); if (!it) return;
    const label = it.name || 'Saved before';
    if (act === 'open') {
      const used = this.state?.sections?.some(x => x.used);
      if (used && !(this.ss.arm?.act === 'open' && this.ss.arm.id === id)) { this.ss.arm = { act: 'open', id }; this.renderSessions(); return; }
      const session = await loadSession(KV, id).catch(() => null);
      if (!session) { this.ssMsg('This session could not be read.', 'bad'); return; }
      this.ask({ cmd: 'restore', session }, 'restored', ok => {
        if (!ok) { this.ssMsg('This session was recorded at another sample rate.', 'bad'); return; }
        this.ss.id = id; this.ss.name = it.name; this.ss.arm = null; this.chart = null; this.jam = null;
        this.q('ssName').value = it.name || ''; this.closeSessions();
        this.hooks.toast?.(`Opened "${label}".`, 'ok'); this.render();
      });
      return;
    }
    if (act === 'download') {
      const session = await loadSession(KV, id).catch(() => null); if (!session) { this.ssMsg('This session could not be read.', 'bad'); return; }
      const slug = (it.name || 'sessao').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'sessao';
      download(new Blob([encodeSession(session, { name: it.name, at: it.at })], { type: 'application/octet-stream' }), `terror-${slug}${EXT}`);
      return;
    }
    if (act === 'delete') {
      if (!(this.ss.arm?.act === 'delete' && this.ss.arm.id === id)) { this.ss.arm = { act: 'delete', id }; this.renderSessions(); return; }
      await deleteSession(KV, id).catch(() => {});
      if (this.ss.id === id) this.ss.id = null;
      this.ss.arm = null; this.ssMsg(`Deleted "${label}".`, 'ok'); await this.refreshSessions();
    }
  }
  async openFile(file) {
    try {
      const { meta, session } = decodeSession(await file.arrayBuffer()), name = meta.name || file.name.replace(/\.[^.]+$/, '');
      this.ask({ cmd: 'restore', session }, 'restored', ok => {
        if (!ok) { this.ssMsg('This session was recorded at another sample rate.', 'bad'); return; }
        this.ss.id = null; this.ss.name = name; this.chart = null; this.jam = null; this.q('ssName').value = name;
        this.ssMsg(`Opened "${name}". Save it to keep it in this browser.`, 'ok'); this.render();
      });
    } catch (e) { this.ssMsg(e.message || 'This file is not a looper session.', 'bad'); }
  }
  renderSessions() {
    const list = this.ss.list, pages = Math.max(1, Math.ceil(list.length / SS_PAGE));
    this.ss.page = Math.max(0, Math.min(pages - 1, this.ss.page));
    const shown = list.slice(this.ss.page * SS_PAGE, (this.ss.page + 1) * SS_PAGE), ul = this.q('ssList');
    const skip = (tag, text, cls = '') => { const x = el(tag, cls, text); x.setAttribute('data-i18n-skip', ''); return x; };
    if (!list.length) ul.replaceChildren(el('li', 'lpssempty', 'No session saved yet. Give this one a name and save it.'));
    else ul.replaceChildren(...shown.map(it => {
      const li = el('li', 'lpssrow' + (it.id === this.ss.id ? ' cur' : '')); li.dataset.id = it.id;
      const info = el('div', 'lpssinfo'), title = it.name ? skip('b', it.name) : el('b', '', 'Saved before'), meta = el('small');
      meta.append(it.at ? skip('span', when(it.at)) : el('span', '', 'date unknown'));
      for (const sec of it.summary?.sections || []) {
        meta.append(' · ', skip('b', sec.name));
        if (sec.bars) meta.append(skip('span', ` ${sec.bars} `), el('span', '', sec.bars === 1 ? 'bar' : 'bars'));
        else meta.append(skip('span', ` ${sec.seconds} s`));
      }
      const tr = it.summary?.tracks || 0, mb = (it.summary?.bytes || 0) / 1048576;
      meta.append(skip('span', ` · ${tr} `), el('span', '', tr === 1 ? 'track' : 'tracks'), skip('span', ` · ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`));
      info.append(title, meta);
      const arm = this.ss.arm?.id === it.id ? this.ss.arm.act : '';
      const btn = (act, text, cls, aria) => { const b = el('button', `btn small ${cls}`, text); b.type = 'button'; b.dataset.ss = act; if (aria) { b.setAttribute('aria-label', aria); b.title = aria; } return b; };
      const acts = el('div', 'lpssacts');
      acts.append(btn('open', arm === 'open' ? 'Replace what is in the looper?' : 'Open', arm === 'open' ? 'primary' : 'ghost'),
        btn('download', '↓', 'ghost lpicon', 'Download as a file'),
        arm === 'delete' ? btn('delete', 'Delete?', 'danger') : btn('delete', '✕', 'ghost lpicon', 'Delete'));
      li.append(info, acts); return li;
    }));
    const pg = this.q('ssPages'); pg.replaceChildren();
    if (pages > 1) {
      const b = (d, t, off) => { const x = el('button', 'btn ghost small lpicon', t); x.type = 'button'; x.dataset.page = d; x.disabled = off; x.setAttribute('aria-label', d < 0 ? 'Previous page' : 'Next page'); return x; };
      pg.append(b(-1, '◀', this.ss.page === 0), skip('span', `${this.ss.page + 1} / ${pages}`), b(1, '▶', this.ss.page >= pages - 1));
    }
  }

  // ---- drawing
  /** The controller on the page: Press / Double press / Hold 2 s of each footswitch in the mode shown, as the looper
   * stands now (A says Record, Overdub or Play for the selected track; D taps the tempo until there is a loop). */
  renderFeet() {
    const feet = this.q('feet'); if (!feet?.children.length) return;
    const s = this.state, shown = this.shown();
    let map, pair, note = '';
    if (shown === 'drums') {
      const page = s?.drumPage ?? 0, set = DRUM_PAGES[page] || [];
      map = DRUM_MAP.map((row, i) => i < 3 ? [PIECES[set[i]], '—', '—'] : row.map(x => x || '—'));   // A–C: the drums of the set shown
      pair = 'Effects mode'; note = 'Click a footswitch here to try it; hold the mouse 2 s for a hold.';
    } else if (shown === 'loop') {
      map = footMapNow(s);                                          // looper_engine.js, next to FOOT_MAP
      pair = 'Effects mode'; note = this.node ? 'Click a footswitch here to try it; hold the mouse 2 s for a hold.' : 'Start the audio to play the looper.';
    } else {
      const set = this.hooks.feet?.();
      map = set ? set.map(r => r.map(x => x || '—')) : [0, 1, 2, 3].map(() => ['—', '—', '—']);
      pair = 'Loop mode'; note = set ? 'As set in Pedalboard buttons.' : 'Find the controller to see what each footswitch does here.';
    }
    // Only when the English changes: the page's translator rewrites these texts, so comparing with them would set them again every frame.
    const put = (x, text) => { if (x && x.dataset.en !== text) { x.dataset.en = text; x.textContent = text; } };
    if (feet.dataset.note !== note) { feet.dataset.note = note; feet.title = note; }
    const lit = this.lit || [];
    this.root.querySelectorAll('.lpfs').forEach(card => {
      const sw = Number(card.dataset.sw), rows = sw === 4 ? [pair] : map[sw];
      card.querySelectorAll('[data-do]').forEach(x => put(x, rows[Number(x.dataset.do)] || '—'));
      card.classList.toggle('lit', sw === 4 ? !!(lit[1] && lit[2]) : !!lit[sw]);
      const b = card.querySelector('button.lpfsbtn');
      if (b && b.dataset.mode !== this.mode) { b.dataset.mode = this.mode; b.setAttribute('aria-disabled', String(this.mode !== 'loop')); b.title = this.mode === 'loop' ? 'Click: press. Hold the mouse 2 s: hold.' : 'In Effects mode the footswitches go to the GP-5.'; }
    });
  }
  renderGrid() {
    const d = this.state?.drum, grid = this.q('grid'), rows = d ? d.pat.split('|') : PIECES.map(() => '0'.repeat(16)), steps = d?.steps || 16;
    const pages = Math.ceil(steps / 32);
    if (d?.play && d.step >= 0) this.gridPage = Math.floor(d.step / 32);   // the grid follows the bars playing
    if (this.gridPage >= pages) this.gridPage = 0;
    const from = this.gridPage * 32, to = Math.min(steps, from + 32), shown = to - from, set = DRUM_PAGES[this.state?.drumPage ?? 0] || [];
    if (grid.dataset.shape !== `${shown}`) {
      grid.replaceChildren(); grid.dataset.shape = `${shown}`; grid.style.setProperty('--steps', shown);
      PIECES.forEach((name, p) => {
        grid.append(el('span', 'lpgname', name));
        for (let j = 0; j < shown; j++) { const b = el('button', 'lpstep'); b.type = 'button'; b.dataset.p = p; b.dataset.j = j; b.onclick = () => this.send({ cmd: 'drumToggle', p, s: this.gridPage * 32 + j }); grid.append(b); }
      });
    }
    grid.querySelectorAll('.lpgname').forEach((n, p) => n.classList.toggle('inset', this.state?.drumMode && set.includes(p)));
    grid.querySelectorAll('.lpstep').forEach(b => {
      const p = +b.dataset.p, j = +b.dataset.j + from;
      b.classList.toggle('on', rows[p]?.[j] === '1'); b.classList.toggle('now', d?.step === j); b.classList.toggle('beat', j % 4 === 0);
      b.setAttribute('aria-label', `${PIECES[p]} ${j + 1}`); b.setAttribute('aria-pressed', String(rows[p]?.[j] === '1'));
    });
    // Which bars are on the grid (two at a time, following the music; no buttons to choose).
    const pg = this.q('gridPages'), first = from / 16 + 1, last = to / 16, pageText = pages < 2 ? ''
      : first === last ? `Grid: bar ${first} of ${steps / 16} (it follows the music)` : `Grid: bars ${first}–${last} of ${steps / 16} (it follows the music)`;
    if (pg.dataset.en !== pageText) { pg.dataset.en = pageText; pg.textContent = pageText; pg.hidden = !pageText; }
    const loopBars = (d?.loopSteps || 0) / 16, gridBars = steps / 16, long = this.q('drumLong'), longText = loopBars > gridBars
      ? `The loop has ${loopBars} bars: the ${gridBars} on the grid play ${loopBars / gridBars} times.` : '';
    if (long.dataset.en !== longText) { long.dataset.en = longText; long.textContent = longText; long.hidden = !longText; }
    this.q('drumPlay').textContent = d?.play ? 'Stop drums' : 'Play drums';
    this.q('drumMode').classList.toggle('primary', !!this.state?.drumMode); this.q('drumMode').classList.toggle('ghost', !this.state?.drumMode);
    if (d && document.activeElement !== this.q('drumVol')) this.q('drumVol').value = d.vol;
    if (d && document.activeElement !== this.q('drumSwing')) this.q('drumSwing').value = d.swing;
    if (d) this.q('drumBars').value = String(d.bars);
    this.q('drumNote').textContent = this.state?.drumMode ? `Drum mode: A ${PIECES[set[0]]}, B ${PIECES[set[1]]}, C ${PIECES[set[2]]}. D changes the set; hold D to leave.`
      : 'Click the steps, or choose a beat. In Loop mode, hold D for drum mode: A, B and C play drums and write them on the grid.';
  }
  render() {
    const s = this.state, shown = this.shown();
    this.q('modes').querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.set === shown)));
    this.root.classList.toggle('lploop', shown === 'loop'); this.root.classList.toggle('lpdrums', shown === 'drums');
    this.renderFeet();
    const on = !!this.ctx && !this.asleep; this.q('audio').hidden = on; this.q('stopAudio').hidden = !this.ctx;
    const ready = this.hooks.controllerReady?.();
    this.q('find').hidden = !!ready;
    const jam = this.q('jam'), j = this.jamWanted?.it || this.jam;
    jam.hidden = !j;
    if (j) jam.textContent = this.jamWanted ? `Start the audio to open "${j.title}" by ${j.nick}` : `Recording over "${j.title}" by ${j.nick}`;
    this.q('offsetv').textContent = `${this.offset > 0 ? '+' : ''}${this.offset} ms`;
    this.q('latency').textContent = this.lat ? `Measured delay: in ${this.lat.in.toFixed(1)} ms, out ${this.lat.out.toFixed(1)} ms.` : '';
    const c = this.q('count'); c.textContent = s?.count ? String(s.count.of - s.count.beat + 1) : ''; c.hidden = !s?.count;
    this.q('pos').style.width = `${((s?.pos || 0) * 100).toFixed(1)}%`;
    const now = this.chartNow(), chip = this.q('chord'), key = now ? `${now.chart.id}.${now.section}.${now.bar}` : '';
    chip.hidden = !now;
    if (now) { chip.style.setProperty('--c', now.now.color); this.q('chordnow').textContent = now.now.name; this.q('chordnext').textContent = now.next.name; }
    if (key !== this.chartKey) { this.chartKey = key; this.hooks.chart?.(now); }   // the Harmony page follows the bar
    this.root.querySelectorAll('.lpsection').forEach((b, i) => {
      b.setAttribute('aria-pressed', String((s?.section ?? 0) === i)); b.classList.toggle('next', s?.next === i); b.classList.toggle('used', !!s?.sections?.[i]?.used); b.disabled = !this.ctx;
    });
    this.root.querySelectorAll('.lptrack').forEach((t, i) => {
      const k = s?.tracks[i] || { state: 'empty', layers: 0, redo: 0, muted: false, reversed: false, half: false, cut: 1, mult: 1, peak: 0, pos: 0 };
      t.dataset.state = k.state; t.classList.toggle('sel', (s?.sel ?? 0) === i); t.classList.toggle('muted', k.muted); t.classList.toggle('rev', k.reversed); t.classList.toggle('half', k.half);
      const ring = t.querySelector('[data-ring]'), on = k.state !== 'empty' && s?.len;
      ring.style.strokeDasharray = `${RING}`; ring.style.strokeDashoffset = `${on ? RING * (1 - (k.pos || 0)) : RING}`;
      t.querySelector('[data-layers]').textContent = k.layers ? `${k.layers} ${k.layers === 1 ? 'layer' : 'layers'}${k.mult > 1 ? ` · ×${k.mult}` : ''}` : '';
      t.querySelector('[data-tstate]').textContent = STATE_LABEL[k.state] + (k.muted ? ' · muted' : '') + (k.solo ? ' · solo' : '') + (k.reversed ? ' · reverse' : '') + (k.half ? ' · ½' : '');
      t.querySelector('[data-meter]').style.width = `${Math.min(100, k.peak * 100).toFixed(0)}%`;
      const cut = t.querySelector('[data-cut]'), vol = t.querySelector('[data-vol]'); if (document.activeElement !== cut) cut.value = k.cut;
      if (document.activeElement !== vol) vol.value = dbOf(k.vol ?? 1);
      const word = k.state === 'empty' ? 'Choose' : k.state === 'stop' ? '▶ Play' : '■ Stop';
      for (const b of t.querySelectorAll('[data-quick], [data-play]')) { const w = b.dataset.play !== undefined && k.state === 'empty' ? '▶ Play' : word; if (b.dataset.en !== w) { b.dataset.en = w; b.textContent = w; } }
      t.querySelectorAll('[data-cmd], [data-cut], [data-vol], [data-play]').forEach(b => { b.disabled = !this.ctx; }); if (k.state === 'empty') t.querySelector('[data-play]').disabled = true;
      t.classList.toggle('soloed', !!k.solo); t.classList.toggle('soloout', !!(s?.solo && !k.solo && k.layers));
    });
    this.q('editOpen').disabled = !this.ctx;
    this.root.querySelectorAll('[data-all], .lpdrums button, .lpdrums select, .lpaudio button').forEach(b => { b.disabled = !this.ctx; });
    this.renderGrid(); this.renderQuick(); this.renderGuide(); this.renderEditor(); this.hooks.shown?.();
  }
}
