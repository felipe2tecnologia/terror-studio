// Frost web: connection, navigation, live editor, AMP models, cabinets, presets, firmware.
// Device protocols live in pedal.js / store.js / live.js / firmware.js; this file is the page glue.
import { MidiPedal, PedalFiles, checkRecord, recordLabel, DeviceLock } from './pedal.js?v=1.14.0';
import { Store, PRESETS, parsePresetFile, recordCrc, assetName } from './store.js?v=1.14.0';
import { convertIr, readWav, irWav } from './ir.js?v=1.14.0';
import { LiveView, loadCatalog, formatValue } from './live.js?v=1.14.0';
import { effectColor } from './color.js?v=1.14.0';
import { niceName, gearKind } from './gear.js?v=1.14.0';
import { initFirmware, isBusy } from './firmware.js?v=1.14.0';
import { SetlistView } from './setlist_view.js?v=1.14.0';
import { simulatedPedal } from './sim.js?v=1.14.0';
import { DemoStore, readPresetRecord } from './demo_store.js?v=1.14.0';
import { storedValuesToHuman } from './stored_units.js?v=1.14.0';
import { fileKind, matchingSlots, useLibraryFile } from './model_library.js?v=1.14.0';
import { startI18n, keepName } from './i18n.js?v=1.14.0';
import { startSkins } from './skin.js?v=1.14.0';
import { StockView } from './stock_view.js?v=1.14.0';
import { ControllerView } from './controller_view.js?v=1.14.0';
import { LooperView } from './looper_view.js?v=1.14.0';
import { HarmonyView } from './harmony_view.js?v=1.14.0';
import { StudyView } from './study_view.js?v=1.14.0';
import { Sound } from './sound.js?v=1.14.0';
import { detectFrost } from './onboarding.js?v=1.14.0';
import { startDiagnostics, openDiagnostic } from './diagnostic.js?v=1.14.0';
import { CommunityView } from './community_view.js?v=1.14.0';
import { startWelcome } from './welcome.js?v=1.14.0';
import { StartView } from './start_view.js?v=1.14.0';
import { Tone3000View } from './tone3000_view.js?v=1.14.0';
import { clientId as tone3000Key } from './tone3000.js?v=1.14.0';
import { SpectrumView } from './spectrum.js?v=1.14.0';
import { keepOffline, offlinePanel } from './offline.js?v=1.14.0';
import { Frame } from './frame.js?v=1.14.0';
import { LESSONS, CARDS, placeOf, hasLesson } from './places.js?v=1.14.0';
import { LearnView } from './learn_view.js?v=1.14.0';
import { KitInput, pickKit } from './kit_input.js?v=1.14.0';
import { SoundCheck } from './audio_speed.js?v=1.14.0';
import { onAndroid } from './guitar_input.js?v=1.14.0';

export const VERSION = '1.14.0';
const $ = id => document.getElementById(id);
const pad2 = i => String(i).padStart(2, '0');
const state = {
  mode: 'off',        // off | connecting | frost | demo
  checking: false, detectedFrost: false,
  op: null,           // a running device operation ('firmware', 'Writing MODEL 03', ...): blocks conflicting ones
  pedal: null, files: null, store: null, models: {}, cabs: {}, presets: {},
  record: null, nam: null, worker: null, cab: null, dirty: false, train: null,
  compare: null,      // while comparing with the saved preset: { index, snap (the edited chain), hist (its undo history) }
};
$('version').textContent = VERSION;
startDiagnostics();
startI18n();
startSkins();

// ---------- feedback: status, toasts, banner, dialog ----------
function status(kind, text) { $('status').dataset.kind = kind; $('status-text').textContent = text; }
function showStatus() {
  studioDevice();
  dispatchEvent(new Event('frost:status'));   // pages that follow the connection (the Controller's light picker, the lights at the top)
  if (state.op) return status('busy', state.op === 'firmware' ? 'Installing firmware…' : state.op + '…');
  if (state.mode === 'connecting') return status('busy', 'Connecting…');
  if (state.mode === 'frost') return status('ok', 'Connected · Terror Studio');
  if (state.mode === 'demo') return status('demo', 'Demo · simulated pedal');
  if (state.detectedFrost) return status('ok', 'Frost detected · ready to connect');
  status($('status').dataset.kind === 'error' ? 'error' : 'off', $('status').dataset.kind === 'error' ? $('status-text').textContent : 'Not connected');
}
function toast(text, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = text; t.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
  $('toasts').appendChild(t); setTimeout(() => t.remove(), kind === 'bad' ? 7000 : 4200);
}
function notice(text, { firmware = false, title = 'Something went wrong' } = {}) {
  $('notice-text').textContent = text || ''; $('notice').hidden = !text;
  $('notice-title').textContent = title;
  $('notice').className = 'banner ' + (firmware ? 'warn' : 'bad');
  $('notice-firmware').hidden = !text || !firmware;
}
$('notice-close').onclick = () => notice('');
/** Promise<bool> (or the typed text when `input` is given, or the chosen numbers
 * when `selects` [{label, options: [[value, text]], value}] is given; null on cancel). */
function ask(title, text, ok = 'OK', { danger = false, input = null, selects = null } = {}) {
  const d = $('confirm');
  $('confirm-title').textContent = title; $('confirm-text').textContent = text;
  $('confirm-ok').textContent = ok; $('confirm-ok').className = 'btn ' + (danger ? 'danger' : 'primary');
  $('confirm-input-label').hidden = !input;
  $('confirm-input').setCustomValidity('');
  if (input) { $('confirm-input-name').textContent = input.label; $('confirm-input').value = input.value; $('confirm-input').maxLength = input.maxLength ?? 16; }
  const box = $('confirm-selects'); box.textContent = ''; box.hidden = !selects;
  const picks = (selects || []).map(s => {
    const label = document.createElement('label'), name = document.createElement('span'), sel = document.createElement('select');
    name.className = 'inputlabel'; name.textContent = s.label;
    for (const [v, t] of s.options) sel.add(new Option(t, v));
    sel.value = String(s.value); label.append(name, sel); box.append(label); return sel;
  });
  d.returnValue = '';
  // Resolved from the buttons themselves (the dialog's close event alone proved unreliable),
  // with Escape (cancel) and a close from elsewhere as fallbacks; settles exactly once.
  return new Promise(resolve => {
    let settled = false;
    const finish = yes => {
      if (settled) return;
      if (yes && input?.validate) {
        const error = input.validate($('confirm-input').value);
        $('confirm-input').setCustomValidity(error || '');
        if (error) { $('confirm-input').reportValidity(); return; }
      }
      settled = true;
      d.onclose = d.oncancel = $('confirm-ok').onclick = $('confirm-cancel').onclick = null;
      const value = input ? (yes ? $('confirm-input').value : null) : selects ? (yes ? picks.map(p => Number(p.value)) : null) : yes;
      if (d.open) d.close(yes ? 'ok' : 'cancel');
      resolve(value);
    };
    $('confirm-ok').onclick = e => { e.preventDefault(); finish(true); };
    $('confirm-cancel').onclick = e => { e.preventDefault(); finish(false); };
    d.oncancel = () => finish(false);
    $('confirm-input').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } };   // Enter renames
    $('confirm-input').oninput = () => $('confirm-input').setCustomValidity('');
    d.onclose = () => finish(d.returnValue === 'ok');
    if (!d.open) d.showModal();
    (input ? $('confirm-input') : picks[0] || $('confirm-ok')).focus();
  });
}

// ---------- navigation ----------
let libraryKind = 'amps';
let community = null;   // the Community page reads its list the first time it is shown
let hideSpectrum = null;   // leaving the Editor closes the spectrum's audio
let study = null, harmony = null, start = null;   // the pages that play or hear something: it stops when they are left
let here = placeOf(''), before = '';   // where the page is (places.js) and the address it came from
const frame = new Frame({
  inst: inst => { if (here.lesson && !hasLesson(inst, here.lesson)) go('learn'); else enterPlace(); },
  loop: () => loopButton(),
  leave: () => { if (['learn', 'harmony'].includes(before)) history.back(); else go('learn'); },
});
const learn = new LearnView($('learn'));
function show(route, focus = false) {
  const at = placeOf(route), view = at.view;
  if (view !== 'live' && state.compare) {   // leaving the Editor: the page goes back to the edits
    if (state.op || isBusy()) {   // endCompare can't run now: stay on the Editor rather than leave the board inert on the saved version
      if (location.hash !== '#live') history.replaceState(null, '', '#live');
      toast(`Wait until ${state.op ? `"${state.op}"` : 'the running operation'} finishes, then leave the Editor: your edits are still being compared.`, 'bad');
      return;
    }
    endCompare(true);
  }
  if (at.kind) libraryKind = at.kind;
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== 'view-' + view;
  for (const a of document.querySelectorAll('[data-view]')) { const on = a.dataset.view === view; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  for (const kind of ['amps', 'cabs']) {
    $('models-' + kind).hidden = libraryKind !== kind;
    $('models-tab-' + kind).setAttribute('aria-pressed', libraryKind === kind);
  }
  here = at;
  if (at.lesson && !hasLesson(frame.inst, at.lesson)) frame.setInst(Object.keys(CARDS).find(i => hasLesson(i, at.lesson)), false);   // a link to a lesson of another instrument
  frame.page(at); enterPlace();
  if (view === 'community') community?.shown();
  if (view !== 'live') hideSpectrum?.();
  if (focus) $('content').focus({ preventScroll: true });
}
/** The page shown takes the instrument and the lesson; the ones left stop. */
function enterPlace() {
  if (here.view === 'learn') learn.render(frame.inst);
  if (here.view === 'harmony') harmony?.enter(here.lesson || 'compose', frame.neck); else harmony?.leave();
  study?.enter(here.view === 'study' ? here.lesson : null, frame.inst);
  if (here.view === 'start') start?.enter(here.task); else start?.leave();
  if (here.view === 'looper' && study) looper.render();   // (the first page is shown before the looper is made)
}
const go = view => { if (location.hash !== '#' + view) location.hash = view; else show(view); };
addEventListener('hashchange', e => { before = String(e.oldURL || '').split('#')[1] || ''; show(location.hash.slice(1), true); scrollTo({ top: 0 }); });
show(location.hash.slice(1));

// ---------- connection ----------
const live = new LiveView($('chain-strip'), $('inspector'), {
  models: () => state.models,
  cabs: () => state.cabs,
  addFile: (kind, slot) => openImport(kind, slot),
  ...(tone3000Key() ? { findOnline: (kind, slot) => { importTargets[kind] = captureImportTarget(kind, slot); tone3000.open(kind); } } : {}),
  state: t => { $('live-state').textContent = t; },
  edited: () => { if (state.partial) clearPartial(); if (!state.dirty) { state.dirty = true; renderDirty(); } },
  refused: t => toast(t, 'bad'),
  limit: kind => limitPopup(kind),
  changed: () => { if (!state.op) refreshCurrent(); },   // the chain changed (maybe a preset switched on the pedal)
  confirm: (title, text) => ask(title, text, 'Remove', { danger: true }),
  lost: () => lost(),
  // Terror dual AMP: GLOBAL SETTINGS -> OUTPUT MODE (byte 6 of glb-0: 0 mono, 1 stereo), null if unknown.
  outMode: async () => {
    if (state.mode !== 'frost' || !state.store) return null;
    let group = null;
    const ok = await exclusive('Reading the output mode', async () => { group = await state.store.readGroup('glb', 0); }, async () => {});
    return ok && group ? group[6] : null;
  },
});
live.addEventListener('history', () => renderEditTools());
// Layout comparison with the stock chain: hidden until switched on (?demo=stock switches it on).
new StockView({ panel: $('stock-panel'), button: $('stock-compare'), live, toast, force: new URLSearchParams(location.search).get('demo') === 'stock' });
function renderDirty() {
  const p = $('edit-state'), shown = state.mode === 'frost' || state.mode === 'demo', cmp = !!state.compare;
  p.hidden = !shown || cmp;
  p.className = 'presetstate ' + (state.dirty ? 'dirty' : 'clean');
  p.textContent = state.dirty ? 'Unsaved changes' : 'No unsaved changes';
  $('compare-banner').hidden = !(shown && cmp);
  $('demo-badge').hidden = state.mode !== 'demo';
  $('preset-dirty').hidden = !(shown && state.dirty);
  $('view-live').classList.toggle('comparing', cmp);
  renderEditTools();
}
/** Undo, Redo, Compare, Discard and the save buttons: what each can do right now. */
function renderEditTools() {
  const op = state.op || isBusy(), idle = live.attached && !op, cmp = !!state.compare, cur = state.current;
  const saved = cur != null && cur < PRESETS && !!state.presets[cur], store = !!state.store;
  $('undo-edit').disabled = !idle || cmp || !live.canUndo;
  $('redo-edit').disabled = !idle || cmp || !live.canRedo;
  $('discard-edits').disabled = !idle || !store || !state.dirty || !saved;
  $('compare-saved').setAttribute('aria-pressed', cmp);
  $('compare-saved').disabled = !idle || !store || !(cmp || (state.dirty && saved));
  $('save-preset').disabled = !idle || !store || cmp || !saved || !!state.partial;
  $('save-preset').textContent = saved ? `Save to slot ${pad2(cur + 1)}` : 'Save to slot';
  $('save-as-go').disabled = !idle || !store || cmp;
  $('save-as-toggle').disabled = !store || cmp;
  if (cmp || !store || op) saveAsOpen(false);
  $('save-why').textContent = !store || !live.attached ? '' : op ? `Waiting for "${state.op || 'firmware'}" to finish.` : cmp ? '' : state.partial ? 'Quick save is off until you reload the preset or edit again.' : !saved ? 'No saved preset is playing. Use Save as…' : '';
}
function setLivePanel() {
  const on = live.attached;
  $('live-empty').hidden = on; $('live-panel').hidden = !on;
  renderDirty();
}
const setlists = new SetlistView($('setlist-editor'), {
  confirm: (title, text, ok, opts) => ask(title, text, ok, opts), exclusive, error: message => notice(message), saved: () => toast('Songs and setlist saved. On the pedal: GLOBAL SETTINGS → DISPLAY → HOME SCREEN → SETLIST.', 'ok'),
  removed: () => toast('Setlist removed from the pedal.', 'ok'),
  download: (text, name) => save(new TextEncoder().encode(text), name),
});
// The looper and the footswitch controller work together: B+C on the controller switch the looper's Loop mode.
let controller = null;
// ---------- spectrum: in place of the pedals, the knobs still in view ----------
const spectrum = new SpectrumView($('spectrum'));
function setSpectrum(on) {
  $('live-panel').classList.toggle('spshow', on); $('spectrum-toggle').setAttribute('aria-pressed', String(on));
  spectrum.shown(on);
  if (on) { spectrum.fit(); spectrum.start(); } else spectrum.stop();
}
// The selected block's knobs, for the EQ curve over the spectrum: a drag turns them as a hand would (they redraw and
// send to the pedal through the Editor's own queue).
spectrum.setEq({
  read: () => {
    const s = live.selected, t = live.chainState?.types?.[s];
    if (s == null || t == null) return null;
    const values = []; $('inspector').querySelectorAll('[data-p]').forEach(inp => { values[Number(inp.dataset.p)] = Number(inp.value); });
    return { slot: s, type: t, values };
  },
  set: (s, p, v) => {
    const inp = live.selected === s && $('inspector').querySelector(`[data-p="${p}"]`); if (!inp) return;
    inp.value = v; inp.dispatchEvent(new Event(inp.tagName === 'SELECT' ? 'change' : 'input'));
  },
});
$('spectrum-toggle').onclick = () => setSpectrum(!$('live-panel').classList.contains('spshow'));
hideSpectrum = () => { if ($('live-panel').classList.contains('spshow')) setSpectrum(false); };

const looper = new LooperView($('looper'), {
  midiOut: () => controller?.gp5() || null,
  toast: (text, kind) => toast(text, kind),
  findController: async () => { await controller?.find(); looper.render(); },
  controllerReady: () => !!controller?.records,
  feet: () => controller?.feet() || null,
  share: (blob, meta) => { go('community'); community.startPublish(blob, meta); },
  chart: now => harmony?.follow(now),   // the bar of a progression from Compose
  shown: () => paintTop(),
  progressions: () => harmony?.progressions(), playProgression: id => harmony?.playProgression(id),
});
// The site's own instrument (chords, notes, clicks): on the Looper's audio when it is on, so it reaches the GP-5.
const sound = new Sound({ looper: () => (looper.ctx ? { ctx: looper.ctx, stream: looper.stream } : null) });
harmony = new HarmonyView($('harmony'), { loop: chart => looper.loopChart(chart), loopStatus: () => looper.chartStatus(), loopStop: () => looper.stopLoop(),
  loopResume: () => looper.resumeLoop(), loopChanged: (was, chart) => looper.chartChanged(was, chart), sound, tempo: () => looper.tempo?.bpm, toast: (text, kind) => toast(text, kind),
  go: route => go(route), shown: () => paintTop() });
if (onAndroid()) new SoundCheck($('sound-check'), $('sound-dialog'), { ctx: () => looper.ctx || sound.own, tune: by => looper.tune(by), play: events => sound.play(events), toast: (text, kind) => toast(text, kind) });
study = new StudyView($('study'), {
  sound, toast: (text, kind) => toast(text, kind), tempo: () => looper.tempo?.bpm, loop: chart => looper.loopChart(chart), chart: () => (harmony.bars().length ? harmony.chart() : null),
  openHarmony: (tonic, field) => { harmony.setKey(tonic, field); go('harmony'); }, go: route => go(route),
});
controller = new ControllerView($('controller'), {
  loop: { mode: () => looper.mode, running: () => looper.running, toggle: () => looper.toggleMode(), press: sw => looper.press(sw), release: sw => looper.release(sw), foot: (sw, down) => looper.foot(sw, down) },
  presets: () => state.presets,
  chain: () => live.chainState,
  gp5Out: () => state.mode === 'frost' ? state.pedal?.out : null,
  toast: (text, kind) => toast(text, kind),
  ask: (title, text, ok) => ask(title, text, ok),
  changed: () => { looper.render(); paintDevices(); },   // one connection: found or lost here, every page shows it at once
  // The GP-5 footswitch light, as GLOBAL SETTINGS -> DISPLAY stores it (bytes 24/25 of glb-0: choice + 1, 0 = default).
  ledColours: async () => {
    if (state.mode !== 'frost' || !state.store) return null;
    let group = null;
    const ok = await exclusive('Reading the footswitch light', async () => { group = await state.store.readGroup('glb', 0); }, async () => {});
    return ok ? { on: group?.[24] ? group[24] - 1 : 0, off: group?.[25] ? group[25] - 1 : 0 } : null;
  },
});
// The first page: the band and the drums on the site's sound, the Looper's engine and the presets of the pedal, one task at a time.
start = new StartView($('start'), {
  sound, go: route => go(route), ask: (title, text, ok) => ask(title, text, ok),
  looper: {
    view: () => ({ state: looper.state, on: !!looper.ctx, asleep: !!looper.asleep, tempo: looper.tempo }), now: () => looper.loopNow(), stop: () => looper.stopLoop(), send: m => looper.send(m),
    wake: () => { if (looper.asleep || !looper.ctx) looper.toggleAudio(); }, bpm: v => { looper.tempo.bpm = v; looper.saveTempo(); },
  },
  tones: {
    view: () => ({ on: !!state.store && ['frost', 'demo'].includes(state.mode), connecting: state.mode === 'connecting', busy: !!state.op, current: state.current ?? -1, list: Object.keys(state.presets).map(Number).filter(i => i < PRESETS).sort((a, b) => a - b).map(i => ({ i, name: state.presets[i]?.name || '' })) }),
    load: i => loadPreset(i), connect: () => connect(),
  },
});
// ---------- the top of the page: the Loop button and what is connected ----------
/** Playing: it stops. Stopped: what is on the Looper plays again (the same progression, or the recorded tracks); with
 *  nothing there, the progression of Compose goes to it. */
function loopButton() {
  const now = looper.loopNow();
  if (now.on) return looper.stopLoop();
  const st = looper.chartStatus();
  if (st && st.id === harmony.loopId()) return looper.resumeLoop();
  if (now.recorded) return looper.playAll();
  if (!harmony.bars().length) { toast('Choose a progression first.'); return go('harmony'); }
  looper.loopChart(harmony.chart());
}
function paintTop() {
  if (!harmony) return;
  start?.paint(); const now = looper.loopNow(); frame.loop({ on: now.on, chord: now.chord || harmony.loopChord(), bpm: now.bpm }); paintDevices();
}
const kit = new KitInput({ onHit() { /* only to know that it is there */ }, onChange: () => paintDevices() });
function paintDevices() {
  if (!controller) return;
  const audio = looper.audioNow(), drums = pickKit(kit.list(), ''), pedal = controllerNow();
  frame.devices({ gp5: state.mode === 'frost' || state.mode === 'demo', sound: audio.on, drums: !!drums, pedal: !!pedal });
  frame.say('audio-state', audio.on ? (audio.asleep ? 'Ready: touch the page to start' : `On · ${audio.name}`) : 'Off: it starts with the loop');
  frame.say('audio-go', audio.on ? 'Turn off' : 'Turn on');
  frame.say('kit-state', drums ? `Connected · ${drums.name}` : kit.access ? 'Plug the kit in by USB' : 'Not connected');
  frame.say('pedal-state', pedal ? `Connected · ${pedal}` : 'Not connected');
  $('kit-go').hidden = !!drums; $('pedal-go').hidden = !!pedal;
}
const controllerNow = () => (controller.records ? 'Chocolate' : '');
$('audio-go').onclick = () => looper.toggleAudio();
$('kit-go').onclick = async () => {
  const r = await kit.connect(true); paintDevices();
  if (r === 'none') toast('This browser has no MIDI. Use Chrome or Edge on a computer.', 'bad');
  else if (r === 'denied') toast('The browser did not allow MIDI. Allow it in the address bar and try again.', 'bad');
  else if (!pickKit(kit.list(), '')) toast('No drum kit was found. Plug it in by USB and switch it on.', 'bad');
};
$('pedal-go').onclick = async () => { await controller.find(); looper.render(); paintDevices(); };
kit.connect(false).then(() => paintDevices()).catch(() => {});
enterPlace(); paintTop(); paintDevices();
// "Send a diagnostic" (Devices, About page, Controller page): the pedal, the controller and the looper as the page knows them.
const diagnosticHooks = {
  pedal: () => state.mode === 'frost' ? state.pedal : null, mode: () => state.mode,
  controller: () => controller?.diagnostic?.() ?? null,
  looper: () => ({ mode: looper.mode, running: looper.running, drums: !!looper.state?.drumMode, audio: !!looper.ctx }),
};
keepOffline({ toast, note: offlinePanel($('offline-panel')) });
for (const id of ['diag-open', 'diag-open-controller', 'diag-devices']) { const b = $(id); if (b) b.onclick = () => openDiagnostic(diagnosticHooks, toast); }
// The Community page: a loop opens in the Looper to be recorded over; a preset, amp model or cabinet goes through the
// same import as a file chosen on the Presets or NAMs & IRs page.
community = new CommunityView($('community'), {
  toast: (text, kind) => toast(text, kind),
  ask: (title, text, ok, opts) => ask(title, text, ok, opts),
  jam: (item, url) => { go('looper'); looper.loadJam(item, url); },
  pedalItems: () => pedalItems(),
  use: (kind, file) => {
    if (kind === 'preset') {
      if (!state.store) { toast('Connect the GP-5 to import this preset.', 'bad'); return; }
      go('presets'); importPresetFile(file);
    } else { go('models'); takeLibraryFile(file); }
  },
});
if (!$('view-community').hidden) community.shown();
// TONE3000: a capture or IR chosen there arrives here as a file, with its creator and license kept beside it.
const tone3000 = new Tone3000View({ toast: (text, kind) => toast(text, kind), take: (kind, file, credit, name) => takeFromTone3000(kind, file, credit, name) });
// The TONE3000 entries appear once the site has its TONE3000 key (tone3000.js), so nobody meets a dead end.
for (const [id, kind] of [['amp-t3k', 'amps'], ['amp-t3k-more', 'amps'], ['cab-t3k', 'cabs'], ['cab-t3k-more', 'cabs']]) {
  $(id).onclick = () => tone3000.open(kind);
  (id.endsWith('-more') ? $(id).parentElement : $(id)).hidden = !tone3000Key();
}
startWelcome(go);   // first visit: what Terror Studio, Frost and OpenGP5 are, and the tour of the site
const gp5Lock = new DeviceLock('terror-studio-gp5');
let byHand = false;   // disconnected with the button: it stays so until Connect GP-5 is pressed
async function connect() {
  if (state.checking || state.mode === 'connecting') return;
  if (state.op || isBusy()) { toast('Wait until the running operation finishes.', 'bad'); return; }
  byHand = false; disconnect(); notice(''); state.mode = 'connecting'; showStatus(); updateButtons();
  try {
    const pedal = await MidiPedal.connect(), files = new PedalFiles(p => pedal.ask(p));
    const who = await files.who();
    if (!who || who.firmware !== 'frost') {
      pedal.close(); state.mode = 'off';
      status('error', who ? 'Frost not installed' : 'Frost not detected');
      notice(who
        ? 'This pedal is not running Frost. Open Firmware to install it, then return here to connect the editor. Nothing is installed until you confirm.'
        : 'The pedal did not answer the Frost editor. Still using Valeton stock firmware? Open Firmware to install Frost first. If Frost is already installed, check power and USB, close other pedal editors, then reconnect.',
        { firmware: true, title: who ? 'Install Terror Studio to use the editor' : 'Need help connecting?' });
      if (who) go('firmware');
      return;
    }
    pedal.onlost = () => lost();
    gp5Lock.hold();
    Object.assign(state, { pedal, files, store: who.storage >= 2 ? new Store(files, who.storage) : null, mode: 'frost', dirty: false });
    showStatus(); toast('Connected to the GP-5.', 'ok');
    if (state.store) await state.store.migrate();
    if (!(await live.attach(p => pedal.ask(p)))) notice('This Frost version has no live editing yet (needs 31y18 or later). Install the latest Frost from the Firmware page.');
    setLivePanel();
    await refreshAll();
  } catch (e) {
    disconnect(); status('error', 'Connection failed'); notice(e.message || String(e));
  } finally { if (state.mode === 'connecting') state.mode = 'off'; showStatus(); updateButtons(); }
}
function disconnect() {
  live.detach(); if (state.pedal) state.pedal.close();
  gp5Lock.free();
  for (const kind of ['amps', 'cabs']) {
    delete importTargets[kind]; delete uploadedTargets[kind]; $(libraryPrefix(kind) + '-result').hidden = true;
  }
  state.compare = null; live.locked = false;
  Object.assign(state, { pedal: null, files: null, store: null, mode: 'off', detectedFrost: false, models: {}, cabs: {}, presets: {}, dirty: false });
  setlists.attach(null, {}); setLivePanel(); renderLists(); updateButtons();
}
function lost() {
  if (state.mode !== 'frost' || state.op === 'firmware') return;
  const wasBusy = state.op; disconnect(); status('error', 'Pedal disconnected'); showStatus();
  notice(wasBusy ? `The pedal stopped answering during "${wasBusy}". The transfer did not finish: reconnect and try again.` : 'The pedal stopped answering (unplugged or switched off). Connect it again to continue.');
}
async function demo(open = true) {
  if (state.op || isBusy()) return;
  disconnect(); notice('');
  const catalog = await loadCatalog(), store = new DemoStore(catalog), sim = simulatedPedal(catalog, store);
  state.mode = 'demo'; state.store = store;   // presets in memory only (demo_store.js): the preset header, list and Save work, nothing reaches a pedal
  await live.attach(q => sim.ask(q));
  await refreshAll();
  setLivePanel(); renderLists(); showStatus(); updateButtons(); if (open) go('live');
  toast('Demo: a simulated pedal. Presets stay in this page only; nothing is sent to a real GP-5.');
}
$('connect').onclick = connect;
$('disconnect').onclick = () => { if (state.op || isBusy()) { toast('Wait until the running operation finishes.', 'bad'); return; } byHand = true; disconnect(); showStatus(); };
addEventListener('frost:status', () => { paintDevices(); start?.paint(); });
document.querySelector('[data-connect]').onclick = connect;
$('demo').onclick = () => demo();

/** Run a device operation exclusively: other writes, connect and firmware installs wait for it. */
/** refresh: what to read back afterwards (default everything; preset work reads only the presets). */
async function exclusive(what, fn, refresh = refreshAll) {
  if (state.op || isBusy()) { toast('Another operation is running. Wait until it finishes.', 'bad'); return false; }
  state.op = what; const settling = live.pause(true); showStatus(); updateButtons();
  await Promise.resolve(settling).catch(() => {});
  try { await fn(); return true; }
  catch (e) { notice(`${what} failed: ${e.message || e}`); toast(`${what} failed.`, 'bad'); return false; }
  finally { state.op = null; live.pause(false); showStatus(); if (state.store) await refresh(); updateButtons(); }
}

initFirmware({
  blocked: () => state.op ? `Wait until "${state.op}" finishes before installing firmware.` : null,
  confirm: (title, text, ok) => ask(title, text, ok),
  before: async () => { disconnect(); state.op = 'firmware'; showStatus(); updateButtons(); },
  after: async mode => { if (mode) setTimeout(connect, 2500); },
  done: (ok, text) => { state.op = null; showStatus(); updateButtons(); toast(text, ok ? 'ok' : 'bad'); },
});

async function refreshAll() {
  if (!state.store) { renderLists(); return; }
  try {
    const { models } = await state.store.amps(); state.models = models;
    state.cabs = await state.store.irs();
    state.presets = await state.store.presets();
    try { state.current = (await live.live?.presetStatus())?.current; } catch { state.current = null; }
    await attachSetlists();
  } catch (e) { notice('Could not read the pedal: ' + (e.message || e)); }
  renderLists();
}
/** The setlist editor reads the pedal's storage: never in the demo (it only learns the preset names). */
const attachSetlists = () => setlists.attach(state.mode === 'demo' ? null : state.store, state.presets);
const hardware = () => state.mode === 'frost' && !!state.store;
function renderLists() { renderAmps(); renderCabs(); renderPresets(); fillSlots(); fillPresetSlots(); renderPresetNav(); }
// beta.12: preset work reads back only the presets (the AMP and cabinet groups are
// most of the storage and took seconds to read after every move).
async function refreshPresets() {
  if (!state.store) { renderLists(); return; }
  try {
    state.presets = await state.store.presets();
    await readCurrent();
    await attachSetlists();
  } catch (e) { notice('Could not read the pedal: ' + (e.message || e)); }
  renderPresets(); fillPresetSlots(); renderPresetNav();
}
async function readCurrent() { try { state.current = (await live.live?.presetStatus())?.current; } catch { state.current = null; } }
async function refreshCurrent() {
  const was = state.current; await readCurrent();
  if (state.compare && state.current != null && state.compare.index !== state.current) { dropCompare(); updateButtons(); }   // the pedal moved to another preset: the comparison is over
  if (was != null && state.current != null && state.current !== was) { dropCompare(); state.dirty = false; clearPartial(); live.clearHistory?.(); renderDirty(); }   // another preset is playing: the old edits are not its edits
  if (state.current !== was) { renderPresets(); fillPresetSlots(); renderPresetNav(); }
}
/** The pedal's own refusal popup, mirrored (slot_editor.h popup: CHAIN TOO BIG / DSP LIMIT). */
let limitTimer = null;
function limitPopup(kind) {
  const p = $('limit-popup');
  $('limit-title').textContent = kind === 1 ? 'CHAIN TOO BIG' : 'DSP LIMIT';
  $('limit-text').textContent = kind === 1 ? "These effects do not fit together in the pedal's effect memory. Remove an effect or choose a smaller one."
    : 'Together these effects would overload the audio processor. Remove an effect or choose a lighter one. The block stays as it was.';
  p.hidden = false; clearTimeout(limitTimer); limitTimer = setTimeout(() => { p.hidden = true; }, 4000);
}
$('limit-close').onclick = () => { clearTimeout(limitTimer); $('limit-popup').hidden = true; };

// ---------- shared list rendering ----------
const offlineText = () => state.mode === 'demo' ? 'The demo has no AMP models or cabinets. Connect a pedal running Frost to see them.' : 'Connect a pedal running Frost to see what is on it.';
function list(ul, rows, empty) {
  ul.textContent = '';
  if (!rows.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = empty; ul.appendChild(li); return; }
  for (const { tag, name, sub, buttons, current, own } of rows) {   // own: the name is one the user chose
    const li = document.createElement('li'); if (current) { li.className = 'current'; li.setAttribute('aria-current', 'true'); }
    const icon = document.createElement('div'); icon.className = 'libicon'; icon.textContent = tag;
    const info = document.createElement('div'); info.className = 'info';
    const b = keepName(document.createElement('b'), own); b.textContent = name; const s = document.createElement('small'); s.textContent = sub;
    info.append(b, s);
    const btns = document.createElement('div'); btns.className = 'btns';
    for (const [label, cls, fn, aria, off] of buttons) {
      const btn = document.createElement('button'); btn.className = 'btn small ' + (cls || 'ghost'); btn.textContent = label;
      if (off) btn.dataset.off = '1';   // permanently unavailable here (e.g. ↑ on the first row): keeps the column layout
      btn.disabled = !!state.op || !!off;
      if (aria) btn.setAttribute('aria-label', aria);
      btn.onclick = fn; btns.appendChild(btn);
    }
    li.append(icon, info, btns); ul.appendChild(li);
  }
}

// ---------- AMP models ----------
const libraryPrefix = kind => kind === 'amps' ? 'amp' : 'cab';
const importTargets = {}, uploadedTargets = {};
for (const kind of ['amps', 'cabs']) {
  const prefix = libraryPrefix(kind);
  $('models-tab-' + kind).onclick = () => go('models/' + kind);
  $(prefix + '-add').onclick = () => openImport(kind);
  $(prefix + '-close').onclick = () => {
    $(prefix + '-import').hidden = true; $(prefix + '-add').setAttribute('aria-expanded', 'false'); $(prefix + '-add').focus();
  };
  $(prefix + '-search').oninput = () => kind === 'amps' ? renderAmps() : renderCabs();
}
for (const button of document.querySelectorAll('[data-editor]')) button.onclick = () => go('live');
function captureImportTarget(kind, slot = live.selected) {
  return live.attached && live.chainState?.types[slot] === (kind === 'amps' ? 33 : 3) ? { session: live.live, slot } : null;
}
function openImport(kind, slot) {
  importTargets[kind] = captureImportTarget(kind, slot);
  go('models/' + kind);
  const prefix = libraryPrefix(kind);
  $(prefix + '-import').hidden = false; $(prefix + '-add').setAttribute('aria-expanded', 'true');
  $(prefix + '-file').focus();
}
const CREDITS = 'terror.t3k.credits', pendingCredit = {};
let fromTone3000 = false;
const credits = () => { try { return JSON.parse(localStorage.getItem(CREDITS) || '{}'); } catch { return {}; } };
/** The TONE3000 credit of a stored model or cabinet, while it still carries the name it was written with. */
function creditOf(kind, number, label) { const c = credits()[`${kind}:${number}`]; return c && c.label === label ? c : null; }
function showCredit(kind) {
  const prefix = libraryPrefix(kind), c = pendingCredit[kind];
  let p = $(prefix + '-credit');
  if (!p) { p = document.createElement('p'); p.id = prefix + '-credit'; p.className = 't3kcredit'; $(prefix + '-info').before(p); }
  p.hidden = !c; if (!c) return;
  const a = document.createElement('a'); a.href = c.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = c.title; a.dataset.i18nSkip = '';
  const who = document.createElement('span'); who.textContent = c.creator; who.dataset.i18nSkip = '';
  const logo = document.createElement('img'); logo.src = 't3k.svg'; logo.alt = 'TONE3000'; logo.className = 't3klogo';
  const lic = document.createElement('span'); lic.textContent = c.license || '';
  p.replaceChildren(logo, a, document.createTextNode(' · '), who, ...(c.license ? [document.createTextNode(' · '), lic] : []));
}
async function takeFromTone3000(kind, file, credit, name) {
  await trainLoaded;
  pendingCredit[kind] = credit; fromTone3000 = true;
  try { await takeLibraryFile(file); } finally { fromTone3000 = false; }
  const prefix = libraryPrefix(kind);
  $(prefix + '-name').value = name;
  if (kind === 'cabs') { if (cabSource) processCab(); }
  showCredit(kind);
  // Without training audio, wait for it (the first time): converting at once left no moment to choose input.wav.
  if (kind === 'amps' && state.nam && !state.worker && !state.train) { state.trainFirst = true; renderTrain(); toast(`"${credit.title}" came from TONE3000. Choose input.wav to convert it, or Convert to use the built-in test audio.`); }
  else if (kind === 'amps' && state.nam && !state.worker) { $('amp-convert').click(); toast(`"${credit.title}" came from TONE3000. Converting it for the GP-5…`, 'ok'); }
  else if (kind === 'cabs' && state.cab) toast(`"${credit.title}" came from TONE3000. Ready to write to the pedal.`, 'ok');
  (state.trainFirst ? $('amp-training') : $(prefix + '-import')).scrollIntoView({ block: 'nearest' });
}
function uploaded(kind, number, label) {
  if (pendingCredit[kind]) {
    const all = credits(); all[`${kind}:${number}`] = { ...pendingCredit[kind], label };
    try { localStorage.setItem(CREDITS, JSON.stringify(all)); } catch { /* private mode */ }
    delete pendingCredit[kind]; showCredit(kind);
  }
  const prefix = libraryPrefix(kind), target = importTargets[kind] || captureImportTarget(kind);
  uploadedTargets[kind] = { target, number };
  $(prefix + '-result').hidden = false;
  $(prefix + '-result-name').textContent = `${label} · ${kind === 'amps' ? 'MODEL' : 'CAB'} ${pad2(number)} is ready`;
  $(prefix + '-use').hidden = !target;
  $(prefix + '-use').onclick = () => useUploaded(kind);
  $(prefix + '-import').hidden = true; $(prefix + '-add').setAttribute('aria-expanded', 'false');
  $(prefix + '-result').scrollIntoView({ block: 'nearest' });
}
async function useUploaded(kind) {
  const { target, number } = uploadedTargets[kind] || {};
  if (state.op || isBusy()) { toast('Wait for the current operation to finish.', 'bad'); return; }
  try { await useLibraryFile(live, target, kind, number); go('live'); }
  catch (e) { toast(e.message || 'Could not select that file. Try again in the Editor.', 'bad'); }
}
async function takeLibraryFile(file) {
  $('view-models').classList.remove('over');
  if (state.op || isBusy()) { toast('Wait for the current operation to finish.', 'bad'); return; }
  try {
    const kind = fileKind(file.name);
    if ($('view-models').hidden || libraryKind !== kind || $(libraryPrefix(kind) + '-import').hidden) openImport(kind);
    await (kind === 'amps' ? takeAmpFile(file) : takeCabFile(file));
  } catch (e) { toast(e.message || 'Could not read that file.', 'bad'); }
}
dropZone($('view-models'), $('model-file'), takeLibraryFile);
$('model-import').onclick = () => $('model-file').click();
/** A file-name-safe lower-case slug, e.g. "Plexi Crunch!" -> "plexi-crunch". */
const slug = (name, none) => (name || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || none;
/** Read one stored AMP model or cabinet from the pedal and save it as a file. */
function downloadStored(what, read, bytes, file) {
  return exclusive(`Downloading ${what}`, async () => {
    const r = await read(); if (!r) throw new Error(`${what} could not be read`);
    save(bytes(r), file(recordLabel(r))); toast(`${what} downloaded.`, 'ok');
  }, async () => {});
}
/** Read one stored AMP model or cabinet and open it on the Community page, ready to publish. */
function shareStored(what, read, bytes, file) {
  return exclusive(`Reading ${what}`, async () => {
    const r = await read(); if (!r) throw new Error(`${what} could not be read`);
    const label = recordLabel(r); shareFile(new File([bytes(r)], file(label)), label);
  }, async () => {});
}
/** A file from the pedal goes to the Community page's publish form, with its name as the title. */
function shareFile(file, title) { go('community'); community.startPublishFile(file, title); }
/** Share a preset as it is saved on the pedal (the same file Download makes). */
function sharePreset(i) {
  return exclusive('Reading a preset', async () => {
    const p = await state.store.presetFile(i);
    shareFile(new File([JSON.stringify(p, null, 1)], `frost-preset-${pad2(i + 1)}-${slug(p.name, 'preset')}.frostpreset`), p.name);
  }, async () => {});
}
const shareModel = i => shareStored(`MODEL ${pad2(i)}`, () => state.store.ampGet(i), r => r, l => `model-${pad2(i)}-${slug(l, 'amp')}.fcm`);
const shareCab = i => shareStored(`CAB ${pad2(i + 1)}`, () => state.store.irGet(i), irWav, l => `cab-${pad2(i + 1)}-${slug(l, 'cab')}.wav`);
/** What the Community page offers to share straight from the pedal: [group, [[label, share(), own name]]]. */
function pedalItems() {
  if (!state.store) return [];
  const keys = o => Object.keys(o).map(Number).sort((a, b) => a - b);
  return [
    ['Presets', keys(state.presets).map(i => [`${pad2(i + 1)} · ${state.presets[i].name || '(no name)'}`, () => sharePreset(i), !!state.presets[i].name])],
    ['MODELs', keys(state.models).map(i => [`MODEL ${pad2(i)} · ${state.models[i].label || '(no name)'}`, () => shareModel(i), !!state.models[i].label])],
    ['CABs', keys(state.cabs).map(i => [`CAB ${pad2(i + 1)} · ${state.cabs[i].label}`, () => shareCab(i), true])],
  ].filter(([, items]) => items.length);
}
async function renameStored(kind, index) {
  const store = state.store, entry = (kind === 'amp' ? state.models : state.cabs)[index];
  if (!store || !entry || state.op || isBusy()) return;
  const what = `${kind === 'amp' ? 'MODEL' : 'CAB'} ${pad2(index + (kind === 'ir' ? 1 : 0))}`;
  const name = await ask(`Rename ${what}`, 'Change the name stored on the pedal. The slot number and sound stay the same.', 'Save', {
    input: { label: 'Name (up to 15 characters)', value: entry.label || '', maxLength: 15,
      validate: value => { try { assetName(value); return ''; } catch (e) { return e.message; } } },
  });
  if (name == null || assetName(name) === entry.label) return;
  if (state.store !== store) { toast('The pedal connection changed. Reopen Rename to try again.', 'bad'); return; }
  if (await exclusive(`Renaming ${what}`, () => kind === 'amp' ? store.ampRename(index, name, entry.crc) : store.irRename(index, name, entry.crc)))
    toast(`${what} renamed to "${assetName(name)}".`, 'ok');
}
function renderAmps() {
  const all = Object.keys(state.models), idx = matchingSlots(state.models, $('amp-search').value);
  list($('amp-list'), idx.map(i => ({ tag: pad2(i), name: state.models[i].label || '(no name)', own: !!state.models[i].label, sub: `MODEL ${pad2(i)}` + (creditOf('amps', i, state.models[i].label) ? ` · ${creditOf('amps', i, state.models[i].label).creator} via TONE3000` : ''), buttons: [
    ['Rename', 'ghost', () => renameStored('amp', i), `Rename MODEL ${pad2(i)}`],
    ['Download', 'ghost', () => downloadStored(`MODEL ${pad2(i)}`, () => state.store.ampGet(i), r => r, l => `model-${pad2(i)}-${slug(l, 'amp')}.fcm`), `Download MODEL ${pad2(i)} as an .fcm file`],
    ['Share', 'ghost', () => shareModel(i), `Share MODEL ${pad2(i)} with the community`],
    ['Remove', 'danger', async () => {
    if (await ask(`Remove MODEL ${pad2(i)}?`, `"${state.models[i].label}" is deleted from the pedal. An AMP block set to it plays the default model.`, 'Remove', { danger: true }))
      if (await exclusive(`Removing MODEL ${pad2(i)}`, () => state.store.ampRemove(i))) toast(`MODEL ${pad2(i)} removed.`, 'ok');
  }, `Remove MODEL ${pad2(i)}`]] })), hardware() ? (all.length ? 'No matching models.' : 'No amp models yet. Choose Add model to import one.') : offlineText());
  $('amps-summary').textContent = hardware() ? `${all.length} of 63 used · MODEL 00 is the built-in amp` : state.mode === 'demo' ? 'Not in the demo' : 'Not connected';
}
function fillSlots() {
  const fill = (sel, n, first, used, fmt) => {
    const keep = sel.value; sel.textContent = '';
    for (let i = first; i < n; i++) sel.add(new Option(`${fmt(i)}${used[i] ? ' — replaces ' + used[i].label : ' — free'}`, i));
    const free = [...Array(n).keys()].find(i => i >= first && !used[i]);
    sel.value = keep && sel.querySelector(`option[value="${keep}"]`) ? keep : (free ?? first);
  };
  fill($('amp-slot'), 64, 1, state.models, pad2);
  fill($('cab-slot'), state.store?.irSlots ?? 63, 0, state.cabs, i => pad2(i + 1));
}
function dropZone(zone, input, take) {
  for (const ev of ['dragenter', 'dragover']) zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('over'); });
  for (const ev of ['dragleave', 'drop']) zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('over'); });
  zone.addEventListener('drop', e => { e.stopPropagation(); const f = e.dataTransfer.files[0]; if (f) take(f); });
  input.onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) take(f); };
}
async function takeAmpFile(f) {
  if (!fromTone3000) { delete pendingCredit.amps; showCredit('amps'); }
  if (state.worker) { toast('A conversion is running. Cancel it first.', 'bad'); return; }
  state.record = null; state.nam = null; state.converted = false; $('amp-quality').hidden = true; $('amp-progress').hidden = true;
  state.trainFirst = false; renderTrain();
  $('amp-dropname').textContent = f.name;
  const info = $('amp-info'); info.hidden = false;
  try {
    if (/\.fcm$/i.test(f.name)) {
      const r = new Uint8Array(await f.arrayBuffer()); checkRecord(r);
      state.record = r; $('amp-name').value = recordLabel(r); info.textContent = `${f.name}: ready-made AMP model, ready to write.`;
    } else if (/\.nam$/i.test(f.name)) {
      const json = JSON.parse(await f.text()), { loadNam } = await import('./converter/nam.js'), { info: m, sampleRate } = loadNam(json);
      state.nam = json; $('amp-name').value = f.name.replace(/\.nam$/i, '').slice(0, 15).toUpperCase();
      info.textContent = `${f.name}: NAM A2 capture, ${m.layers} layers, ${sampleRate / 1000} kHz. Press Convert.`;
    } else throw new Error(`${f.name} is not a .nam or .fcm file.`);
  } catch (e) {
    info.textContent = e instanceof SyntaxError ? `${f.name} is not a readable NAM file.` : e.message || 'Not a readable NAM file.';
    toast('That file cannot be used.', 'bad');
  }
  updateButtons();
}
dropZone($('amp-drop'), $('amp-file'), takeLibraryFile);
$('amp-name').oninput = () => { $('amp-name').value = $('amp-name').value.replace(/[^\x20-\x7e]/g, ''); };
$('amp-convert').onclick = () => {
  if (!state.nam || state.worker) return;
  if (state.trainFirst) { state.trainFirst = false; renderTrain(); }
  const name = ($('amp-name').value || 'AMP').slice(0, 15), workers = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  const w = new Worker(new URL('./convert_worker.js?v=1.14.0', import.meta.url), { type: 'module' }); state.worker = w;
  const t0 = performance.now(), prog = (s, v) => { $('amp-progress').hidden = false; $('amp-bar').style.width = `${Math.round(100 * v)}%`; $('amp-stage').textContent = `${s} · ${Math.round((performance.now() - t0) / 1000)} s`; };
  const stop = () => { state.worker = null; w.terminate(); updateButtons(); };
  prog('Starting', 0);
  w.onmessage = e => {
    const m = e.data;
    if (m.type === 'info' && m.info?.input) {
      const c = m.info.input;
      $('amp-info').textContent += c.applied ? ` Input level matched to the GP-5 (capture calibrated at +${c.captureDbu} dBu: ${c.db >= 0 ? '+' : ''}${c.db.toFixed(1)} dB).` : ' The capture has no input calibration, so it is used at its own level.';
    } else if (m.type === 'progress') prog(m.stage === 'teacher' ? 'Rendering the capture' : 'Fitting the model', m.stage === 'teacher' ? 0.35 * m.value : m.stage === 'baseline' ? 0.37 : 0.4 + 0.52 * m.value);
    else if (m.type === 'done') {
      state.record = new Uint8Array(m.record); state.converted = true; prog('Done', 1); stop();
      $('amp-quality').hidden = false; $('amp-quality').textContent = `Difference from the capture: ${m.quality.mel_db.toFixed(2)} dB (lower is closer; 1.5–3 dB sounds very similar).`;
      toast('Conversion finished. Write it to the pedal when ready.', 'ok');
    } else if (m.type === 'error') { notice('Conversion failed: ' + m.text); $('amp-progress').hidden = true; stop(); }
  };
  w.onerror = e => { notice('Conversion failed: ' + (e.message || 'worker error')); $('amp-progress').hidden = true; stop(); };
  const t = state.train, trainAudio = t ? { x: Float32Array.from(t.x), rate: t.rate } : null;
  w.postMessage({ nam: state.nam, name, workers, trainAudio }, trainAudio ? [trainAudio.x.buffer] : []); updateButtons();
};
// Training audio: the user's own copy of NAM's official input.wav (not redistributable, so not bundled).
function renderTrain() {
  const t = state.train, s = $('train-state');
  s.textContent = t ? `${t.name} · ${Math.round(t.x.length / t.rate)} s at ${t.rate / 1000} kHz` : 'Not chosen · built-in test audio is used';
  s.className = 'trainstate' + (t ? ' ok' : ''); $('train-clear').hidden = !t;
  $('train-pick').firstChild.textContent = t ? 'Change' : 'Choose input.wav';
  // A capture from TONE3000 waiting for training audio: say so in the box, and convert once it is chosen.
  const waiting = !!state.trainFirst && !t, box = $('amp-training');
  box.classList.toggle('ask', waiting);
  let p = $('train-ask');
  if (!p && waiting) { p = document.createElement('p'); p.id = 'train-ask'; p.className = 'trainask'; p.textContent = 'Choose input.wav first: the conversion starts as soon as it is chosen. Without it, choose Convert to use the built-in test audio.'; box.querySelector('.traintop').after(p); }
  if (p) p.hidden = !waiting;
}
// The chosen training audio stays in this browser (IndexedDB), so it is asked for only once, not on every visit.
const TRAIN_DB = 'terror.train', TRAIN_KEY = 'audio';
const trainDb = () => new Promise((ok, no) => { const r = indexedDB.open(TRAIN_DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('train'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function keepTrain(t) {
  try {
    const db = await trainDb();
    await new Promise((ok, no) => { const tx = db.transaction('train', 'readwrite'), s = tx.objectStore('train'); if (t) s.put(t, TRAIN_KEY); else s.delete(TRAIN_KEY); tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); });
    db.close();
  } catch { /* private window or no room: kept for this visit only */ }
}
const trainLoaded = (async () => {
  try {
    const db = await trainDb();
    const t = await new Promise((ok, no) => { const r = db.transaction('train').objectStore('train').get(TRAIN_KEY); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    db.close();
    if (t?.x?.length && t.rate && !state.train) { state.train = { name: t.name, rate: t.rate, x: t.x }; renderTrain(); }
  } catch { /* no stored training audio */ }
})();
$('train-file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const { rate, x } = readWav(new Uint8Array(await f.arrayBuffer()), 600, 'Training audio');
    if (x.length < rate * 20) throw new Error('Training audio should be at least 20 seconds long.');
    state.train = { name: f.name, rate, x: Float32Array.from(x) }; keepTrain(state.train);
    if (!/input.*\.wav$/i.test(f.name)) toast('Using your own training audio. The official NAM input.wav is recommended.');
    else toast('Training audio set: conversions now use input.wav.', 'ok');
  } catch (err) { toast(`${f.name}: ${err.message}`, 'bad'); }
  renderTrain();
  if (state.train && state.trainFirst && state.nam && !state.worker && !state.record) $('amp-convert').click();   // the TONE3000 capture that was waiting
};
$('train-clear').onclick = () => { state.train = null; keepTrain(null); renderTrain(); };
$('amp-cancel').onclick = () => { if (state.worker) { state.worker.terminate(); state.worker = null; $('amp-progress').hidden = true; toast('Conversion cancelled.'); updateButtons(); } };
$('amp-download').onclick = () => {
  if (!state.record) return; const label = recordLabel(state.record);
  save(state.record, `${slug(label, 'amp')}.fcm`); toast(`"${label}" saved as an .fcm file.`, 'ok');
};
$('amp-write').onclick = async () => {
  const i = Number($('amp-slot').value), old = state.models[i], label = recordLabel(state.record);
  if (!(await ask(`Write MODEL ${pad2(i)}?`, `"${label}" is written to the pedal as MODEL ${pad2(i)}${old ? `, replacing "${old.label}"` : ''}.`, 'Write'))) return;
  const ok = await exclusive(`Writing MODEL ${pad2(i)}`, () => state.store.ampPut(i, state.record));
  if (ok) { state.record = null; state.nam = null; state.converted = false; $('amp-info').textContent = `Written as MODEL ${pad2(i)}.`; $('amp-quality').hidden = true; $('amp-progress').hidden = true; $('amp-dropname').textContent = 'Drop a .nam or .fcm file'; toast(`"${label}" is now MODEL ${pad2(i)}.`, 'ok'); uploaded('amps', i, label); }
  updateButtons();
};

// ---------- cabinets ----------
function renderCabs() {
  live.refreshCabNames();   // the cabinets' IR selectors on the board list the cabinets just read
  const all = Object.keys(state.cabs), idx = matchingSlots(state.cabs, $('cab-search').value, 1);
  list($('cab-list'), idx.map(i => ({ tag: pad2(i + 1), name: state.cabs[i].label, own: true, sub: `CAB ${pad2(i + 1)}` + (creditOf('cabs', i + 1, state.cabs[i].label) ? ` · ${creditOf('cabs', i + 1, state.cabs[i].label).creator} via TONE3000` : ''), buttons: [
    ['Rename', 'ghost', () => renameStored('ir', i), `Rename CAB ${pad2(i + 1)}`],
    ['Download', 'ghost', () => downloadStored(`CAB ${pad2(i + 1)}`, () => state.store.irGet(i), irWav, l => `cab-${pad2(i + 1)}-${slug(l, 'cab')}.wav`), `Download CAB ${pad2(i + 1)} as a .wav file`],
    ['Share', 'ghost', () => shareCab(i), `Share CAB ${pad2(i + 1)} with the community`],
    ['Remove', 'danger', async () => {
    if (await ask(`Remove CAB ${pad2(i + 1)}?`, `"${state.cabs[i].label}" is deleted from the pedal. IR blocks set to it play the built-in cabinet until it is filled again.`, 'Remove', { danger: true }))
      if (await exclusive(`Removing CAB ${pad2(i + 1)}`, () => state.store.irRemove(i))) toast(`CAB ${pad2(i + 1)} removed.`, 'ok');
  }, `Remove CAB ${pad2(i + 1)}`]] })), hardware() ? (all.length ? 'No matching cabinets.' : 'No cabinets yet. Choose Add cabinet to import one.') : offlineText());
  $('cabs-summary').textContent = hardware() ? `${all.length} of ${state.store.irSlots ?? 63} used · CAB 00 is the built-in cabinet` : state.mode === 'demo' ? 'Not in the demo' : 'Not connected';
}
let cabSource = null;
function processCab() {
  try { state.cab = convertIr(cabSource, $('cab-name').value || 'CAB'); const i = state.cab.info; $('cab-info').textContent = `${i.sourceRate} Hz → 44.1 kHz, 512 taps. Ready to write.`; }
  catch (e) { state.cab = null; $('cab-info').textContent = e.message; }
  $('cab-info').hidden = false; updateButtons();
}
async function takeCabFile(f) {
  if (!fromTone3000) { delete pendingCredit.cabs; showCredit('cabs'); }
  $('cab-dropname').textContent = f.name;
  cabSource = new Uint8Array(await f.arrayBuffer()); $('cab-name').value = f.name.replace(/\.wav$/i, '').slice(0, 15).toUpperCase(); processCab();
  if (!state.cab) toast('That file is not a usable impulse response.', 'bad');
}
dropZone($('cab-drop'), $('cab-file'), takeLibraryFile);
$('cab-name').onchange = () => { if (cabSource) processCab(); };
$('cab-write').onclick = async () => {
  if(!await live.live?.hasCabControl()){notice('Update the pedal to the IR-control firmware (31z5 or later) before writing level-calibrated cabinets.');return;}
  const i = Number($('cab-slot').value), old = state.cabs[i], label = recordLabel(state.cab.record);
  if (!(await ask(`Write CAB ${pad2(i + 1)}?`, `"${label}" is written to the pedal as CAB ${pad2(i + 1)}${old ? `, replacing "${old.label}"` : ''}.`, 'Write'))) return;
  const ok = await exclusive(`Writing CAB ${pad2(i + 1)}`, () => state.store.irPut(i, state.cab.record));
  if (ok) { state.cab = null; cabSource = null; $('cab-info').textContent = `Written as CAB ${pad2(i + 1)}.`; $('cab-dropname').textContent = 'Drop a .wav impulse response'; toast(`"${label}" is now CAB ${pad2(i + 1)}.`, 'ok'); uploaded('cabs', i + 1, label); }
  updateButtons();
};

// ---------- presets ----------
/** Load preset i (0..59) on the pedal; asks first when live edits would be lost. */
async function loadPreset(i, { force = false } = {}) {
  if (!force && state.dirty && !await ask(`Load preset ${pad2(i + 1)}?`, 'Unsaved live edits will be replaced.', 'Load')) return false;
  const ok = await exclusive('Loading preset', async () => {
    dropCompare();   // another preset (or a discard) ends a comparison: the edits it kept are gone
    clearPartial();
    try { await live.live.loadPreset(i); } finally { await live.ackRefusals(); }   // its own error says why; no second popup
    state.dirty = false; renderDirty();
    const c = await live.live.chain(); if (c) await live.renderOwned(c);
  }, refreshCurrent);
  if (ok) toast(force ? `Edits discarded. Preset ${pad2(i + 1)} reloaded.` : `Preset ${pad2(i + 1)} loaded.`, 'ok');
  return ok;
}
/** The preset the pedal is really on right now (null when it does not answer). */
async function pedalCurrent() { try { return (await live.live?.presetStatus())?.current ?? null; } catch { return null; } }
/** The pedal moved to another preset (footswitch) while the page still showed the old one: nothing here belongs to it any more. */
function pedalSwitched(now) {
  dropCompare(); state.dirty = false; clearPartial(); live.clearHistory?.(); renderDirty(); updateButtons();
  toast(`The pedal switched to ${now != null ? 'preset ' + pad2(now + 1) : 'another preset'}. Your edits to the previous preset are no longer shown here, and nothing was written.`, 'bad');
}
/** A comparison or restore that did not fully reach the pedal: a persistent warning, and no quick save until a reload or a new edit. */
function setPartial() {
  state.partial = true;
  let b = $('partial-banner');
  if (!b) {
    b = document.createElement('span'); b.id = 'partial-banner'; b.className = 'comparebanner'; b.style.borderColor = 'var(--red, #d9534f)'; b.setAttribute('role', 'alert');
    const ref = $('compare-banner'); ref.parentNode.insertBefore(b, ref);
  }
  b.textContent = 'Your edits could only be partly restored on the pedal. Quick save is off: reload the preset (Discard) or make a new edit to continue.';
  b.hidden = false; updateButtons();
}
function clearPartial() { state.partial = false; const b = $('partial-banner'); if (b) b.hidden = true; }
$('discard-edits').onclick = async () => {
  const i = state.current; if (!state.dirty || i == null || !state.presets[i]) return;
  const now = await pedalCurrent();
  if (now !== i) { if (now != null) { pedalSwitched(now); await refreshCurrent(); } else toast('Could not confirm which preset the pedal is on. Nothing was changed.', 'bad'); return; }
  if (await ask(`Discard your changes to ${pad2(i + 1)} ${state.presets[i].name}?`, 'The saved version is loaded back onto the pedal.', 'Discard', { danger: true })) loadPreset(i, { force: true });
};
$('undo-edit').onclick = () => live.undo();
$('redo-edit').onclick = () => live.redo();

// ---------- compare with the saved preset (A/B) ----------
// Compare plays the saved version of the current preset and keeps the edited chain in memory; pressing it again
// writes that chain back to the pedal block by block. Nothing is saved either way.
const wait = ms => new Promise(r => setTimeout(r, ms));
function dropCompare() { if (!state.compare) return; state.compare = null; live.locked = false; }
/** The chain the pedal plays now: block order and every block's type, switch, parameters and cabinet. */
async function readChain() {
  const c = await live.live.chain(); if (!c) throw new Error('The pedal did not answer.');
  const slots = [];
  for (let s = 0; s < c.types.length; s++) {
    const d = await live.live.slot(s); if (!d) throw new Error('A block could not be read from the pedal.');
    const cab = d.type === 3 ? await live.live.cab(s) : null;
    slots.push({ type: d.type, enabled: d.enabled, values: [...d.values], cab: cab ? cab.number : null });
  }
  return { order: [...c.order], slots };
}
/** Put a readChain() snapshot back: per block the effect, then its parameters (and cabinet), then its switch; the order last. Returns how many steps the pedal refused. */
async function restoreChain(snap) {
  let failed = 0;
  for (let s = 0; s < snap.slots.length; s++) {
    const want = snap.slots[s]; let now = await live.live.slot(s);
    if (!now) { failed++; continue; }
    if (now.type !== want.type) { if (!await live.live.setType(s, want.type)) { failed++; continue; } now = await live.live.slot(s); if (!now) { failed++; continue; } }
    if (want.type === 255) continue;
    for (let p = 0; p < want.values.length; p++) if (now.values[p] !== want.values[p] && !await live.live.setParam(s, p, want.values[p])) failed++;
    if (want.cab != null) { const cab = await live.live.cab(s); if (cab && cab.number !== want.cab && !await live.live.setCab(s, want.cab)) failed++; }
    if (now.enabled !== want.enabled && !await live.live.setEnabled(s, want.enabled)) failed++;
  }
  const c = await live.live.chain();
  if (c && c.order.join() !== snap.order.join() && !await live.live.setOrder(snap.order)) failed++;
  return failed;
}
async function toggleCompare() {
  if (state.op || isBusy() || !live.attached) return;
  if (state.compare) { endCompare(true); return; }
  const i = state.current;
  if (!state.dirty || i == null || !state.presets[i]) return;
  for (let k = 0; k < 20 && (live.busy || live.pending.size); k++) await wait(50);   // let the last knob turn reach the pedal first
  const hist = live.hist;
  let switched = false;
  if (await exclusive('Loading the saved version', async () => {
    const now = await pedalCurrent(); if (now !== i) { switched = true; if (now != null) pedalSwitched(now); else toast('Could not confirm which preset the pedal is on. Nothing was changed.', 'bad'); return; }
    const snap = await readChain();
    state.compare = { index: i, snap, hist };
    try { try { await live.live.loadPreset(i); } finally { await live.ackRefusals(); } }
    catch (e) {   // the recall may have half happened: put the edits back before dropping the comparison
      let f = 0; try { f = await restoreChain(snap); if (f) f = await restoreChain(snap); } catch { f = 1; }
      dropCompare(); live.hist = hist; if (f) setPartial();
      throw e;
    }
    live.locked = true;
    const c = await live.live.chain(); if (c) await live.renderOwned(c);
  }, refreshCurrent) && !switched) toast('Playing the saved version. Press Compare to go back to your edits.', 'ok');
}
/** Leave the comparison: restore = true writes the edited chain back to the pedal (dirty stays true). */
async function endCompare(restore) {
  const cmp = state.compare; if (!cmp) return true;
  if (!restore) { dropCompare(); return true; }
  if (state.op || isBusy()) return false;
  let failed = 0, switched = false;
  const ok = await exclusive('Returning to your edits', async () => {
    const now = await pedalCurrent(); if (now !== cmp.index) { switched = true; if (now != null) pedalSwitched(now); else toast('Could not confirm which preset the pedal is on. Your edits are kept: press Compare again.', 'bad'); return; }   // no answer is not a switch: keep the edits
    try { failed = await restoreChain(cmp.snap); if (failed) failed = await restoreChain(cmp.snap); }   // refused steps get a second go
    catch (e) { dropCompare(); live.hist = cmp.hist; setPartial(); throw e; }
    dropCompare();
    live.hist = cmp.hist;   // the undo history the comparison's recall cleared
    if (failed) setPartial();
    const c = await live.live.chain(); if (c) await live.renderOwned(c);
    live.emitHistory();
  }, refreshCurrent);
  if (ok && !switched) toast(failed ? `Back to your edits, but the pedal refused ${failed} step${failed > 1 ? 's' : ''}.` : 'Back to your edits.', failed ? 'bad' : 'ok');
  return ok;
}
$('compare-saved').onclick = toggleCompare;
/** Previous/next stored preset from the current one, wrapping like the pedal's PRESET home screen. */
function presetStep(dir) {
  const used = Object.keys(state.presets).map(Number).sort((a, b) => a - b);
  if (!used.length) return null;
  const from = state.current != null && state.current < PRESETS ? state.current : dir > 0 ? -1 : PRESETS;
  return dir > 0 ? (used.find(i => i > from) ?? used[0]) : ([...used].reverse().find(i => i < from) ?? used[used.length - 1]);
}
function renderPresetNav() {
  start?.paint();
  const nav = $('preset-nav'), on = !!state.store && live.attached, cur = state.current, p = cur != null ? state.presets[cur] : null;
  nav.hidden = !on; if (!on) { renderDirty(); studioTitle(); return; }
  const known = cur != null && cur < PRESETS;
  keepName($('preset-nav-name'), !!(known && p?.name));
  $('preset-nav-num').hidden = !known; $('preset-nav-num').textContent = known ? pad2(cur + 1) : '';
  $('preset-nav-name').textContent = known ? (p ? p.name || '(no name)' : 'empty') : 'No preset';
  const none = !Object.keys(state.presets).length || !!state.op;
  $('preset-prev').disabled = $('preset-next').disabled = none;
  $('preset-nav-open').disabled = !!state.op;
  $('preset-share').disabled = !!state.op || cur == null || !p;
  if (!pick.el.hidden) { if (state.op) pickOpen(false); else pickRender(); }
  renderDirty(); studioTitle();
}
// Preset picker: the live editor's preset name opens a searchable list; one click loads.
const pick = { el: $('preset-pick'), list: $('preset-pick-list'), search: $('preset-pick-search'), active: -1, rows: [] };
function pickRender() {
  const q = pick.search.value.trim().toLowerCase(), all = Object.keys(state.presets).map(Number).sort((a, b) => a - b);
  pick.rows = all.filter(i => !q || (state.presets[i].name || '').toLowerCase().includes(q) || pad2(i + 1).includes(q) || String(i + 1) === q);
  if (!pick.rows.includes(pick.rows[pick.active])) pick.active = Math.max(0, pick.rows.indexOf(state.current));
  pick.list.textContent = '';
  pick.rows.forEach((i, k) => {
    const li = document.createElement('li'); li.role = 'option'; li.id = `pick-${i}`; li.dataset.i = i;
    li.className = (i === state.current ? 'current' : '') + (k === pick.active ? ' active' : '');
    li.setAttribute('aria-selected', i === state.current);
    const n = document.createElement('span'); n.className = 'picknum'; n.textContent = pad2(i + 1);
    const t = document.createElement('span'); t.className = 'pickname'; keepName(t, !!state.presets[i].name); t.textContent = state.presets[i].name || '(no name)';
    li.append(n, t);
    if (i === state.current) { const m = document.createElement('span'); m.className = 'pickmark'; m.textContent = 'playing'; li.append(m); }
    li.onclick = () => pickChoose(i);
    pick.list.appendChild(li);
  });
  if (!pick.rows.length) { const li = document.createElement('li'); li.className = 'pickempty'; li.textContent = all.length ? 'No preset matches.' : 'No presets saved yet.'; pick.list.appendChild(li); }
  $('preset-pick-count').textContent = `${pick.rows.length} of ${all.length} presets${q ? ' match' : ''} · click to load`;
  const a = pick.rows[pick.active]; pick.search.setAttribute('aria-activedescendant', a != null ? `pick-${a}` : '');
  pick.list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}
function pickOpen(on) {
  if (on && (state.op || !state.store)) return;
  pick.el.hidden = !on; $('preset-nav-open').setAttribute('aria-expanded', on);
  if (on) { pick.search.value = ''; pick.active = -1; pickRender(); pick.search.focus(); }
}
function pickChoose(i) { pickOpen(false); $('preset-nav-open').focus(); if (i !== state.current) loadPreset(i); }
$('preset-nav-open').onclick = () => pickOpen(pick.el.hidden);
pick.search.oninput = () => { pick.active = 0; pickRender(); };
pick.search.onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (pick.rows.length) { pick.active = (pick.active + (e.key === 'ArrowDown' ? 1 : -1) + pick.rows.length) % pick.rows.length; pickRender(); } }
  else if (e.key === 'Enter') { e.preventDefault(); const i = pick.rows[pick.active]; if (i != null) pickChoose(i); }
  else if (e.key === 'Escape') { e.preventDefault(); pickOpen(false); $('preset-nav-open').focus(); }
};
document.addEventListener('pointerdown', e => { if (!pick.el.hidden && !$('preset-nav').contains(e.target)) pickOpen(false); });
$('preset-prev').onclick = () => { const i = presetStep(-1); if (i != null) loadPreset(i); };
$('preset-next').onclick = () => { const i = presetStep(1); if (i != null) loadPreset(i); };
$('preset-share').onclick = () => { if (state.current != null && state.presets[state.current]) sharePreset(state.current); };
/* ---------- Presets: the Library (table of all slots, detail of the selected one) ---------- */
const lib = { sel: null, checked: new Set(), filter: 'all', recs: new Map(), seen: null, token: 0, catalog: null, reading: null };
loadCatalog().then(c => { lib.catalog = c; renderPresets(); }).catch(() => {});
const CAT_CODE = ['DRV', 'DST', 'DLY', 'RVB', 'MOD', 'DYN', 'UTL', 'AMP', 'PIT'];
const SVG = {
  pencil: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 16.5l.8-3.6L13.6 3.6a1.6 1.6 0 012.3 0l.5.5a1.6 1.6 0 010 2.3L7.1 15.7z"/><path d="M12 5.2l2.8 2.8"/></svg>',
  trash: '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10M8.5 9v4.5M11.5 9v4.5"/></svg>',
};
const hx = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/** The chain of preset i as the table and the detail show it, or null when its record is not read yet. */
function libChain(i) {
  const d = lib.recs.get(i), cat = lib.catalog; if (!d || !cat) return null;
  const blocks = d.order.map(slot => {
    const type = d.types[slot], eff = type === 255 ? null : cat.effects[type] || null, on = !!d.enabled[slot];
    const p = eff?.params?.[0], v = d.values[slot]?.[0];
    return { type, eff, on, color: eff ? effectColor(cat, eff.category) : null, param: p && v != null ? `${niceName(p.name)} ${formatValue(p, v)}` : '', code: !eff ? '' : type === 3 ? 'CAB' : type === 33 ? 'NAM' : CAT_CODE[eff.category] || '', v };
  });
  const amp = blocks.find(b => b.eff && gearKind(b.type, b.eff) === 'amp'), nam = blocks.find(b => b.type === 33);
  let ampName = amp ? niceName(amp.eff.name) : '';
  if (!ampName && nam) { const n = Math.round(nam.v || 0), m = n >= 1 ? state.models[n] : null; ampName = m?.label || 'NAM capture'; }
  return { blocks, amp: ampName };
}
/** A pedal record keeps DSP-unit floats (cabinet VOL 100 is 2.0): show the knob values the pedal screen shows. The demo's are human already. */
function libHuman(d, stored) { if (stored) d.values = d.values.map((v, k) => d.types[k] === 255 ? v : storedValuesToHuman(d.types[k], v)); return d; }
/** Read preset i's record (cached). The demo is in memory; on a pedal only the selected row is read, one presetGet. */
async function libRead(i) {
  if (lib.recs.has(i) || !state.store || !state.presets[i]) return;
  if (state.mode !== 'demo' && (state.op || isBusy())) return;
  const read = async () => { try { lib.recs.set(i, libHuman(readPresetRecord(await state.store.presetGet(i), { floats: state.mode !== 'demo' }), state.mode !== 'demo')); } catch { lib.recs.set(i, null); } };
  if (state.mode === 'demo') { await read(); return; }
  const p = lib.reading = exclusive('Reading a preset', read, async () => {});   // a load waits for it (libLoad) instead of being refused
  try { await p; } finally { if (lib.reading === p) lib.reading = null; }
}
/** Load preset i from the Library: after the selected row's read, which holds the pedal for a moment. */
async function libLoad(i) { await lib.reading; return loadPreset(i); }
function libSeen() { if (lib.seen !== state.presets) { lib.seen = state.presets; lib.recs.clear(); } }
function libSwapCache(a, b) { const x = lib.recs.get(a), y = lib.recs.get(b); lib.recs.delete(a); lib.recs.delete(b); if (y) lib.recs.set(a, y); if (x) lib.recs.set(b, x); }
const libShown = () => {
  const q = ($('preset-search').value || '').trim().toLowerCase(), out = [];
  for (let i = 0; i < PRESETS; i++) {
    const p = state.presets[i];
    if (lib.filter === 'used' && !p || lib.filter === 'empty' && p) continue;
    if (q) { const amp = (libChain(i)?.amp || '').toLowerCase(); if (!p || !((p.name || '').toLowerCase().includes(q) || amp.includes(q) || pad2(i + 1).includes(q) || String(i + 1) === q)) continue; }
    out.push(i);
  }
  return out;
};
function libChainEl(i) {
  const c = libChain(i), box = hx('span', 'libchain'); box.setAttribute('aria-hidden', 'true');
  for (let k = 0; k < (c?.blocks.length || state.store?.slots || 6); k++) {
    const b = c?.blocks[k], q = hx('i', 'sq' + (!state.presets[i] ? ' empty' : !b ? ' unknown' : !b.eff ? ' empty' : b.on ? '' : ' off'));
    if (b?.eff) { q.style.setProperty('--sq', b.color); q.title = `${niceName(b.eff.name)}${b.on ? '' : ' (bypassed)'}`; }
    box.append(q);
  }
  return box;
}
function libRow(i) {
  const p = state.presets[i], tr = hx('tr', 'librow' + (p ? '' : ' isempty')); tr.dataset.i = i; tr.tabIndex = 0; tr.setAttribute('aria-label', `Preset ${pad2(i + 1)} ${p ? p.name : 'empty'}`);
  const ck = hx('td', 'c-check'), lab = hx('label', 'libcheck'), inp = hx('input'); inp.type = 'checkbox'; inp.setAttribute('aria-label', `Select preset ${pad2(i + 1)}`); inp.tabIndex = -1;
  lab.append(inp, hx('i')); ck.append(lab);
  const nm = keepName(hx('td', 'c-name', p ? p.name || '(no name)' : 'Empty'), !!p?.name);
  const amp = hx('td', 'c-amp'), a = libChain(i)?.amp;
  if (a) amp.append(hx('i', 'ampdot'), hx('span', 'ampname', a));
  if (i === state.current && p) amp.append(hx('span', 'libactive', 'Active'));
  const ch = hx('td', 'c-chain'); ch.append(libChainEl(i));
  tr.append(ck, hx('td', 'c-slot', pad2(i + 1)), nm, ch, amp);
  return tr;
}
function libPaintSel() {
  for (const tr of $('preset-list').children) {
    const i = Number(tr.dataset.i), on = lib.checked.has(i);
    tr.classList.toggle('sel', i === lib.sel); tr.classList.toggle('checked', on);
    const c = tr.querySelector('input'); if (c) c.checked = on;
    tr.setAttribute('aria-selected', i === lib.sel);
  }
  const n = lib.checked.size, shown = libShown();
  $('lib-bar').hidden = !n; $('lib-selcount').textContent = `${n} selected`;
  $('lib-move').hidden = n !== 1;
  $('lib-all').checked = n > 0 && shown.every(i => lib.checked.has(i)); $('lib-all').indeterminate = n > 0 && !$('lib-all').checked;
  for (const id of ['lib-export', 'lib-move', 'lib-clear']) $(id).disabled = !!state.op || !state.store;
  $('lib-export').hidden = $('lib-clear').hidden = ![...lib.checked].some(i => state.presets[i]);
}
async function exportPresets(idx) {
  const s = state.store, done = [];
  await exclusive('Downloading a preset', async () => {
    for (const i of idx) {
      const p = await s.presetFile(i);
      save(new TextEncoder().encode(JSON.stringify(p, null, 1)), `frost-preset-${pad2(i + 1)}-${slug(p.name, 'preset')}.frostpreset`); done.push(i);
      if (idx.length > 1) await new Promise(r => setTimeout(r, 250));   // browsers drop downloads started in the same instant
    }
  }, async () => {});
  if (done.length) toast(done.length === 1 ? `Preset ${pad2(done[0] + 1)} exported.` : `${done.length} presets exported.`, 'ok');
}
async function renameAt(i) {
  const n = await ask(`Rename preset ${pad2(i + 1)}`, '', 'Rename', { input: { label: 'Name (up to 16 characters)', value: state.presets[i].name } });
  if (n != null && n.trim()) if (await exclusive('Renaming a preset', () => state.store.presetRename(i, n.slice(0, 16)), refreshPresets)) toast('Preset renamed.', 'ok');
}
async function clearPresets(idx) {
  idx = idx.filter(i => state.presets[i]); if (!idx.length) return;
  const one = idx.length === 1, name = state.presets[idx[0]].name;
  if (!(await ask(one ? `Delete preset ${pad2(idx[0] + 1)}?` : `Delete ${idx.length} presets?`, (one ? `"${name}" is deleted from the pedal.` : `${idx.map(i => pad2(i + 1)).join(', ')} are deleted from the pedal.`) + ' This cannot be undone unless you have a backup. Song parts that use a deleted preset number will play nothing.', 'Delete', { danger: true }))) return;
  if (await exclusive('Deleting a preset', async () => { for (const i of idx) await state.store.presetDelete(i); }, refreshPresets)) { toast(one ? 'Preset deleted.' : `${idx.length} presets deleted.`, 'ok'); lib.checked.clear(); }
}
const slotOptions = skip => [...Array(PRESETS).keys()].filter(k => k !== skip).map(k => [k, `${pad2(k + 1)} · ${state.presets[k] ? state.presets[k].name + ' (replace)' : 'empty'}`]);
async function moveTo(i) {
  const free = [...Array(PRESETS).keys()].find(k => !state.presets[k] && k !== i) ?? (i === 0 ? 1 : 0);
  const pick = await ask(`Move preset ${pad2(i + 1)}`, `"${state.presets[i].name}" goes to the slot you choose; a preset already there takes its place. Song parts that use these numbers play the other preset.`, 'Move', { selects: [{ label: 'To slot', options: slotOptions(i), value: free }] });
  if (pick && pick[0] !== i) { const j = pick[0]; if (await swapPresets(i, j)) { lib.sel = j; lib.checked = new Set([j]); renderPresets(); } }
}
async function duplicateTo(i) {
  const free = [...Array(PRESETS).keys()].find(k => !state.presets[k]);
  if (free === undefined) { toast('Every slot is used. Delete a preset first.', 'bad'); return; }
  const pick = await ask(`Duplicate preset ${pad2(i + 1)}`, `A copy of "${state.presets[i].name}" is written to the slot you choose.`, 'Duplicate', { selects: [{ label: 'To slot', options: slotOptions(i), value: free }] });
  if (!pick) return; const j = pick[0];
  if (state.presets[j] && !(await ask(`Replace preset ${pad2(j + 1)}?`, `"${state.presets[j].name}" is overwritten with the copy.`, 'Replace', { danger: true }))) return;
  if (await exclusive('Duplicating a preset', async () => { const r = await state.store.presetGet(i); if (!r) throw new Error('the preset could not be read'); await state.store.presetPut(j, r); }, refreshPresets)) { lib.sel = j; renderPresets(); toast(`Copied to preset ${pad2(j + 1)}.`, 'ok'); }
}
async function openInEditor(i) { if (i === state.current || await libLoad(i)) go('live'); }
function libDetail() {
  const box = $('lib-detail'), i = lib.sel; box.textContent = '';
  const p = i != null ? state.presets[i] : null;
  if (!state.store) { box.append(hx('p', 'libnone', offlineText())); return; }
  if (i == null) { box.append(hx('p', 'libnone', 'Select a preset to see its chain.')); return; }
  const head = hx('div', 'libdhead');
  head.append(keepName(hx('h2', 'libdname', p ? p.name || '(no name)' : 'Empty preset slot'), !!p?.name));   // Terror: not "Empty slot", which the Editor uses for a chain block
  if (p) { const pen = hx('button', 'libicon'); pen.type = 'button'; pen.innerHTML = SVG.pencil; pen.title = 'Rename'; pen.setAttribute('aria-label', `Rename preset ${pad2(i + 1)}`); pen.disabled = !!state.op; pen.onclick = () => renameAt(i); head.append(pen); }
  box.append(head, hx('div', 'libdsub', `Slot ${i + 1} on GP-5${p ? (i === state.current ? ' · playing now' : '') : ' · empty'}`));
  const acts = hx('div', 'libacts');
  if (!p) {
    box.append(hx('p', 'libnone', 'Nothing is stored in this slot. Import a preset file here, or save a sound to it from the Editor.'));
    const b = hx('button', 'btn primary', 'Import preset here'); b.type = 'button'; b.disabled = !!state.op || $('import-file').disabled; b.onclick = () => { $('import-slot').value = String(i); $('import-file').click(); };
    acts.append(b); box.append(acts); return;
  }
  box.append(hx('h3', 'libdsec', 'Chain'));
  const ul = hx('ul', 'libdchain'), c = libChain(i);
  if (!c) ul.append(hx('li', 'libnone', lib.recs.has(i) ? 'The chain could not be read.' : 'Reading the chain…'));
  else for (const b of c.blocks) {
    if (!b.eff) continue;
    const li = hx('li', b.on ? '' : 'off'), sw = hx('i', 'sw'); sw.style.setProperty('--sq', b.color);
    li.append(sw, hx('span', 'code', b.code), hx('span', 'fx', niceName(b.eff.name)), hx('span', 'val', b.param), hx('i', 'led' + (b.on ? ' on' : ''))); ul.append(li);
  }
  box.append(ul);
  const open = hx('button', 'btn primary', 'Open in Editor'); open.type = 'button'; open.disabled = !!state.op; open.onclick = () => openInEditor(i); acts.append(open);
  const row = hx('div', 'libacts2'); acts.append(row);
  const sub = (txt, fn, label, cls = 'ghost') => { const b = hx('button', 'btn ' + cls, txt); b.type = 'button'; b.disabled = !!state.op; if (label) b.setAttribute('aria-label', label); b.onclick = fn; row.append(b); return b; };
  const moved = j => ok => { if (ok) { lib.sel = j; lib.checked = new Set(); renderPresets(); } };
  sub('Export', () => exportPresets([i]), `Export preset ${pad2(i + 1)}`);
  sub('Share', () => sharePreset(i), `Share preset ${pad2(i + 1)} with the community`);   // Terror: Community
  sub('Duplicate to…', () => duplicateTo(i));
  const up = sub('↑', () => swapPresets(i, i - 1).then(moved(i - 1)), `Move preset ${pad2(i + 1)} up`, 'ghost narrow'); up.disabled ||= i === 0;
  const dn = sub('↓', () => swapPresets(i, i + 1).then(moved(i + 1)), `Move preset ${pad2(i + 1)} down`, 'ghost narrow'); dn.disabled ||= i === PRESETS - 1;
  const del = sub('', () => clearPresets([i]), `Delete preset ${pad2(i + 1)}`, 'danger narrow'); del.innerHTML = SVG.trash;
  box.append(acts);
}
function libSelect(i) {
  lib.sel = i; libPaintSel(); libDetail();
  if (i != null && state.presets[i] && !lib.recs.has(i)) libRead(i).then(() => { if (state.presets[i] && lib.recs.has(i)) { libRefreshRow(i); if (lib.sel === i) libDetail(); } });
}
function libRefreshRow(i) { const tr = $('preset-list').querySelector(`tr[data-i="${i}"]`); if (tr) { tr.replaceWith(libRow(i)); libPaintSel(); } }
$('preset-search').oninput = () => renderPresets();
for (const b of document.querySelectorAll('.libseg button')) b.onclick = () => { lib.filter = b.dataset.f; renderPresets(); };
{
  const tb = $('preset-list'), toggle = i => { if (lib.checked.has(i)) lib.checked.delete(i); else lib.checked.add(i); };
  tb.onclick = e => {
    const tr = e.target.closest?.('tr[data-i]'); if (!tr) return; const i = Number(tr.dataset.i);
    if (e.target.closest('.libcheck')) toggle(i);
    libSelect(i); libPaintSel();
  };
  tb.ondblclick = e => { const tr = e.target.closest?.('tr[data-i]'); if (!tr || e.target.closest('.libcheck')) return; const i = Number(tr.dataset.i); if (state.presets[i]) libLoad(i); };
  tb.onkeydown = e => {
    const tr = e.target.closest?.('tr[data-i]'); if (!tr) return; const i = Number(tr.dataset.i), rows = [...tb.children], at = rows.indexOf(tr);
    if (e.key === 'Enter') { e.preventDefault(); if (state.presets[i]) libLoad(i); }
    else if (e.key === ' ') { e.preventDefault(); toggle(i); libSelect(i); libPaintSel(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = rows[at + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { n.focus(); libSelect(Number(n.dataset.i)); } }
    else if (e.key === 'F2' && state.presets[i]) { e.preventDefault(); renameAt(i); }
    else if (e.key === 'Delete' && state.presets[i] && !state.op) { e.preventDefault(); clearPresets(lib.checked.size ? [...lib.checked] : [i]); }
  };
}
$('lib-all').onchange = () => { const on = $('lib-all').checked; for (const i of libShown()) { if (on) lib.checked.add(i); else lib.checked.delete(i); } libPaintSel(); };
$('lib-export').onclick = () => exportPresets([...lib.checked].filter(i => state.presets[i]).sort((a, b) => a - b));
$('lib-clear').onclick = () => clearPresets([...lib.checked].sort((a, b) => a - b));
$('lib-move').onclick = () => { const i = [...lib.checked][0]; if (i != null && state.presets[i]) moveTo(i); };
$('backup-card').onclick = () => { if (!$('backup').disabled) $('backup').click(); };
function libHead() {
  let when = null; try { when = localStorage.getItem('frost.lastBackup'); } catch {}
  const d = when ? new Date(when) : null, last = $('lib-last');
  last.hidden = !d || isNaN(d);
  if (!last.hidden) { last.textContent = ''; last.append('Last backup ', hx('b', '', d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }))); }
  $('lib-count').textContent = state.store ? `${Object.keys(state.presets).length} of ${PRESETS} slots used` : '';
}
/** Swap presets i and j (either may be empty; a move to an empty slot is a swap with it). The list changes at once, the pedal follows. */
function swapPresets(i, j) {
  const s = state.store, a = state.presets[i], b = state.presets[j];
  return exclusive('Moving a preset', async () => {
    if (b) state.presets[i] = b; else delete state.presets[i];
    if (a) state.presets[j] = a; else delete state.presets[j];
    libSwapCache(i, j); renderPresets();
    await s.presetSwap(i, j);
  }, refreshPresets);
}
function renderPresets() {
  libSeen();
  const s = state.store, used = Object.keys(state.presets).length, idx = s ? libShown() : [], tb = $('preset-list'), q = ($('preset-search').value || '').trim();
  if (!s) lib.sel = null;
  for (const i of [...lib.checked]) if (!state.presets[i]) lib.checked.delete(i);
  if (s && (lib.sel == null || lib.sel >= PRESETS)) lib.sel = state.current != null && state.presets[state.current] ? state.current : Object.keys(state.presets).map(Number).sort((a, b) => a - b)[0] ?? null;
  tb.textContent = '';
  if (!idx.length) {
    const tr = hx('tr', 'libempty'), td = hx('td', '', !s ? offlineText() : q ? `No preset matches "${q}".` : !used ? 'No presets yet. Save one from the Editor or on the pedal: PRESETS → SAVE.' : 'Nothing to show.');
    td.colSpan = 5; tr.append(td); tb.append(tr);
  } else for (const i of idx) tb.append(libRow(i));
  $('presets-summary').textContent = s ? `${used} used, ${PRESETS - used} empty` : 'Not connected';
  for (const b of document.querySelectorAll('.libseg button')) b.setAttribute('aria-pressed', b.dataset.f === lib.filter);
  $('preset-search').disabled = !s;
  libHead(); libPaintSel(); libDetail();
  if (!s) return;
  const want = state.mode === 'demo' ? Object.keys(state.presets).map(Number) : lib.sel != null && state.presets[lib.sel] ? [lib.sel] : [];
  for (const i of want) if (!lib.recs.has(i)) libRead(i).then(() => { if (state.store && lib.recs.get(i)) { libRefreshRow(i); if (i === lib.sel) libDetail(); } });
}
function fillPresetSlots() {
  for (const id of ['save-slot', 'import-slot']) {
    const sel = $(id), keep = sel.value; sel.textContent = '';
    for (let i = 0; i < PRESETS; i++) sel.add(new Option(`${pad2(i + 1)} · ${state.presets[i] ? state.presets[i].name + ' (replace)' : 'empty'}`, i));
    const current = state.current ?? null, free = [...Array(PRESETS).keys()].find(i => !state.presets[i]);
    sel.value = keep !== '' && sel.querySelector(`option[value="${keep}"]`) ? keep : String(id === 'save-slot' && current != null && current < PRESETS ? current : (free ?? 0));
  }
  const i = Number($('save-slot').value);
  if (!$('save-name').dataset.edited) $('save-name').value = state.presets[i]?.name || `PRESET ${pad2(i + 1)}`;
}
$('save-slot').onchange = () => { delete $('save-name').dataset.edited; fillPresetSlots(); };
$('save-name').oninput = () => { $('save-name').value = $('save-name').value.replace(/[^\x20-\x7e]/g, ''); $('save-name').dataset.edited = '1'; };
async function savePresetTo(i, name, confirm = true, verify = false) {
  const old = state.presets[i], shown = name.replace(/[^ -~]/g, '?');
  if (confirm && !(await ask(`Save as preset ${pad2(i + 1)}?`, `The current sound is saved ${state.mode === 'demo' ? 'in the demo (this page only)' : 'on the pedal'} as "${shown}"${old ? `, replacing "${old.name}"` : ''}.`, 'Save'))) return false;
  let aborted = false;
  const ok = await exclusive('Saving a preset', async () => {
    if (verify) {   // the quick save is unconfirmed: make sure the pedal is still on the slot the page shows
      const now = await pedalCurrent();
      if (now !== i) { aborted = true; if (now != null) pedalSwitched(now); else toast('Could not confirm which preset the pedal is on. Nothing was saved.', 'bad'); return; }
    }
    await live.live.savePreset(i, name); state.dirty = false; clearPartial(); renderDirty(); delete $('save-name').dataset.edited;
  }, refreshPresets);
  if (ok && !aborted) toast(verify ? `Saved to ${pad2(i + 1)} ${shown}.` : `Saved as preset ${pad2(i + 1)}.`, 'ok');
  return ok && !aborted;
}
/** Save to slot NN: the current preset goes back to its own slot, under its own name. */
$('save-preset').onclick = () => {
  const i = state.current;
  if ($('save-preset').disabled || state.partial || i == null || !state.presets[i]) return;
  const name = (state.presets[i].name || `PRESET ${pad2(i + 1)}`).slice(0, 16);
  // a stored name the pedal protocol cannot carry back (non-ASCII) would silently become "?": ask first
  savePresetTo(i, name, /[^ -~]/.test(name), true);
};
/** Save as...: another slot and/or name (asks before it replaces anything). */
function saveAsOpen(on) {
  const box = $('save-as'); if (box.hidden === !on) return;
  box.hidden = !on; $('save-as-toggle').setAttribute('aria-expanded', on);
  if (!on) return;
  const free = [...Array(PRESETS).keys()].find(k => !state.presets[k]);
  if (free !== undefined) { $('save-slot').value = String(free); delete $('save-name').dataset.edited; }
  fillPresetSlots(); $('save-name').focus(); $('save-name').select();
}
$('save-as-toggle').onclick = () => saveAsOpen($('save-as').hidden);
$('save-as-go').onclick = async () => {
  const i = Number($('save-slot').value), name = ($('save-name').value.trim() || `PRESET ${pad2(i + 1)}`).slice(0, 16);
  if (await savePresetTo(i, name)) saveAsOpen(false);
};
$('savebox').addEventListener('keydown', e => { if (e.key === 'Escape' && !$('save-as').hidden) { e.stopPropagation(); saveAsOpen(false); $('save-as-toggle').focus(); } });
document.addEventListener('pointerdown', e => { if (!$('save-as').hidden && !$('savebox').contains(e.target)) saveAsOpen(false); });
// Ctrl+S saves to the current slot; Ctrl+[ and Ctrl+] step to the previous and next preset (not while typing).
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || $('view-live').hidden || !live.attached || document.querySelector('dialog[open]')) return;
  const bracket = e.key === '[' || e.code === 'BracketLeft' ? -1 : e.key === ']' || e.code === 'BracketRight' ? 1 : 0;
  if (e.key.toLowerCase() === 's' && !e.shiftKey) {
    e.preventDefault(); if (e.repeat) return;
    if (!$('save-as').hidden) { if (!$('save-as-go').disabled) $('save-as-go').click(); }   // the Save as panel is open: Ctrl+S means that save (it asks first)
    else if (state.dirty && !state.partial && !$('save-preset').disabled) $('save-preset').click();
  }
  else if (bracket && !e.shiftKey && !e.target.closest?.('input, select, textarea, [contenteditable="true"]')) {
    e.preventDefault();
    if (e.repeat || state.op || !state.store) return;
    const i = presetStep(bracket); if (i != null) loadPreset(i);
  }
});
/* AMP models and cabinets included in a preset file: where each goes by default
 * (the number already holding the identical file, else its own number when
 * empty, else the first empty number, else its own number, replacing) and the
 * choices offered. `stored` is state.models (MODEL n at n) or state.cabs (CAB n
 * at n-1). */
// MODEL 1..63; CAB 1..63, or 1..42 on nine-slot pedals.
const numbers = a => [...Array(a.kind === 'CAB' && state.store ? state.store.irSlots : 63).keys()].map(k => k + 1);
const sameFile = (a, s) => !!s && s.crc === a.crc && s.label === a.name;
function importTarget(a) {
  const at = n => a.stored[a.at(n)];
  const list = numbers(a);
  return list.find(n => sameFile(a, at(n))) ?? (!at(a.number) && list.includes(a.number) ? a.number : list.find(n => !at(n)) ?? list[list.length - 1]);
}
function importOptions(a) {
  return numbers(a).map(n => {
    const s = a.stored[a.at(n)], what = !s ? 'empty' : sameFile(a, s) ? `${s.label} (already here)` : `${s.label || '(no name)'} (replace)`;
    return [n, `${a.kind} ${pad2(n)} · ${what}`];
  });
}
$('import-file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; importPresetFile(f); };
/** Import a .frostpreset file (chosen here or shared on the Community page) into the preset number chosen on this page. */
async function importPresetFile(f) {
  if (!f || !state.store) return;
  let file;
  try { file = parsePresetFile(await f.text()); } catch (err) { toast(`${f.name}: ${err.message}`, 'bad'); return; }
  const i = Number($('import-slot').value), old = state.presets[i], name = file.name;
  const items = [...file.models.map(a => ({ ...a, kind: 'MODEL', stored: state.models, at: n => n, crc: recordCrc(a.record) })),
                 ...file.cabs.map(a => ({ ...a, kind: 'CAB', stored: state.cabs, at: n => n - 1, crc: recordCrc(a.record) }))];
  const missing = [...file.used.models.filter(n => !file.models.some(a => a.number === n)).map(n => `MODEL ${pad2(n)}`),
                   ...file.used.cabs.filter(n => !file.cabs.some(a => a.number === n)).map(n => `CAB ${pad2(n)}`)];
  let text = old ? `This replaces "${old.name}" on the pedal.` : 'The preset is written to the pedal.';
  if (items.length) text += `\nChoose where to store the ${items.length > 1 ? 'files' : 'file'} that came with it. Replacing a used number changes every preset that uses it.`;
  if (missing.length) text += `\nNot included in the file: ${missing.join(', ')}. The preset plays whatever this pedal has at ${missing.length > 1 ? 'those numbers' : 'that number'}.`;
  const selects = items.map(a => ({ label: `${a.kind === 'MODEL' ? 'AMP model' : 'Cabinet'} "${a.name}" (was ${a.kind} ${pad2(a.number)})`, options: importOptions(a), value: importTarget(a) }));
  let picked;
  for (;;) {
    const replacing = items.some((a, k) => { const s = a.stored[a.at(selects[k].value)]; return s && !sameFile(a, s); });
    picked = await ask(`Import "${name}" as preset ${pad2(i + 1)}?`, text, 'Import', { danger: !!old || replacing, selects: items.length ? selects : null });
    if (!picked) return;
    if (picked === true) { picked = []; break; }
    picked.forEach((v, k) => { selects[k].value = v; });
    const clash = items.find((a, k) => items.some((b, m) => m !== k && b.kind === a.kind && picked[m] === picked[k]));
    if (!clash) break;
    toast(`Two files cannot share ${clash.kind} ${pad2(picked[items.indexOf(clash)])}. Choose different numbers.`, 'bad');
  }
  const models = {}, cabs = {};
  items.forEach((a, k) => { (a.kind === 'MODEL' ? models : cabs)[a.number] = { to: picked[k], write: !sameFile(a, a.stored[a.at(picked[k])]) }; });
  const placed = items.map((a, k) => `${a.kind} ${pad2(picked[k])}`);
  if (await exclusive('Importing a preset', () => state.store.presetImport(i, file, models, cabs), items.length ? refreshAll : refreshPresets))
    toast(`"${name}" is now preset ${pad2(i + 1)}${placed.length ? ' (' + placed.join(', ') + ')' : ''}.`, 'ok');
}
function save(bytes, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
$('backup').onclick = () => exclusive('Backing up', async () => {
  $('backup-state').textContent = 'Reading everything from the pedal…';
  try { save(new TextEncoder().encode(await state.store.backup()), `frost-${new Date().toISOString().slice(0, 10)}.frostbackup`); $('backup-state').textContent = 'Backup saved to your downloads.'; try { localStorage.setItem('frost.lastBackup', new Date().toISOString()); } catch {} libHead(); toast('Backup saved.', 'ok'); }
  catch (e) { $('backup-state').textContent = 'Backup failed: ' + (e.message || e); throw e; }
});
$('restore-file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !state.store) return;
  if (!(await ask(`Restore "${f.name}"?`, 'This replaces all presets, AMP models, cabinets and any included settings/setlist on the pedal with the ones in the backup.', 'Restore', { danger: true }))) return;
  await exclusive('Restoring a backup', async () => {
    try { await state.store.restore(await f.text(), t => { $('backup-state').textContent = t; }); $('backup-state').textContent = 'Restored.'; toast('Backup restored.', 'ok'); }
    catch (err) { $('backup-state').textContent = 'Restore failed: ' + (err.message || err); throw err; }
  });
};

// ---------- enable/disable with reasons ----------
async function detectInstalledFrost() {
  const idle = () => state.mode === 'off' && !state.op && !isBusy();
  if (byHand || state.checking || !idle()) return;
  state.checking = true; updateButtons();
  try {
    const found = await detectFrost(navigator, idle);
    if (idle()) state.detectedFrost = found;
  } finally { state.checking = false; showStatus(); updateButtons(); }
  // The GP-5 connects by itself: a pedal that answers as Frost is connected without a click, unless another tab of the
  // site has it. detectFrost asks for nothing: before the site may use MIDI (the first Connect GP-5), it finds nothing.
  if (state.detectedFrost && idle() && !(await gp5Lock.taken()) && idle()) connect();
}
/** The GP-5 plugged in or switched on with the page open: checked and connected (a moment later, once it has started). */
async function watchGp5() {
  if (!navigator.requestMIDIAccess || !navigator.permissions) return;
  try {
    const p = await navigator.permissions.query({ name: 'midi', sysex: true });
    if (p.state !== 'granted') { p.onchange = () => { if (p.state === 'granted') watchGp5(); }; return; }
    const access = await navigator.requestMIDIAccess({ sysex: true });
    // A port that opens or closes also says "connected": only one that was not there before is a plug-in.
    const isGp5 = port => port.type === 'input' && /GP-5/.test(port.name || '');
    const seen = new Set([...access.inputs.values()].filter(x => x.state === 'connected' && isGp5(x)).map(x => x.id));
    let timer = null;
    access.addEventListener('statechange', ({ port }) => {
      if (!isGp5(port)) return;
      if (port.state !== 'connected') { seen.delete(port.id); return; }
      if (seen.has(port.id)) return;
      seen.add(port.id); byHand = false; clearTimeout(timer); timer = setTimeout(() => detectInstalledFrost(), 1500);
    });
  } catch { /* no permission API: Connect GP-5, as before */ }
}
function updateButtons() {
  const on = !!state.store, hw = hardware(), op = state.op || (isBusy() ? 'firmware' : null), conv = !!state.worker;
  const offline = state.mode === 'demo' ? 'The demo cannot write. Connect a pedal running Frost.' : 'Connect a pedal running Frost to write.';
  const why = (id, text) => { $(id).textContent = text || ''; };
  const returning = state.detectedFrost || state.mode === 'frost';
  $('connect').disabled = !!op || state.checking || state.mode === 'connecting';
  $('connect').textContent = state.mode === 'frost' ? 'Reconnect' : 'Connect GP-5';
  $('connect').className = 'btn ' + (returning ? 'primary' : 'ghost');
  $('disconnect').hidden = !['frost', 'demo'].includes(state.mode);
  $('install-start').hidden = returning || state.mode === 'demo';
  $('onboarding-title').textContent = returning ? 'Frost detected on your GP-5' : 'Start by installing Terror Studio';
  $('onboarding-install').hidden = $('onboarding-install-note').hidden = returning;
  $('onboarding-intro').hidden = returning;
  $('onboarding-existing').classList.toggle('onboarding-existing', !returning);
  const welcomeConnect = document.querySelector('[data-connect]');
  welcomeConnect.disabled = $('connect').disabled;
  welcomeConnect.textContent = returning ? 'Connect GP-5' : 'Already installed? Connect GP-5';
  welcomeConnect.className = 'btn ' + (returning ? 'primary' : 'ghost');
  $('demo').disabled = !!op || state.checking;
  $('amp-convert').disabled = !state.nam || conv || !!state.record; $('amp-cancel').hidden = !conv;
  $('amp-download').hidden = !(state.converted && state.record) || conv;
  $('amp-convert').hidden = !state.nam;
  $('amp-training').hidden = !state.nam;
  $('amp-conversion-note').hidden = !state.nam;
  $('model-file').disabled = !!op || conv;
  $('model-import').disabled = !!op || conv;
  for (const prefix of ['amp', 'cab']) {
    $(prefix + '-import').inert = !!op;
    $(prefix + '-use').disabled = !!op;
  }
  $('train-file').disabled = conv; $('train-pick').classList.toggle('disabled', conv); $('train-clear').disabled = conv;
  $('amp-write').disabled = !hw || !state.record || conv || !!op;
  why('amp-why', !state.record ? '' : !hw ? offline : op ? `Waiting for "${op}" to finish.` : '');
  $('cab-write').disabled = !hw || !state.cab || !!op;
  why('cab-why', !state.cab ? '' : !hw ? offline : op ? `Waiting for "${op}" to finish.` : '');
  $('backup').disabled = !hw || !!op;
  $('save-slot').disabled = $('save-name').disabled = !on || !!state.compare;
  $('import-label').classList.toggle('disabled', !hw || !!op); $('import-file').disabled = !hw || !!op;
  $('restore-label').classList.toggle('disabled', !hw || !!op);
  $('restore-file').disabled = !hw || !!op;
  $('live-panel').inert = !!op;
  $('chain-strip').inert = $('inspector').inert = !!state.compare;   // playing the saved version: nothing to edit
  $('setlist-editor').inert = !!op;
  for (const b of document.querySelectorAll('.library .btn')) b.disabled = !!op || b.dataset.off === '1';
  renderPresetNav();
}
renderLists(); setLivePanel(); updateButtons();
if (new URLSearchParams(location.search).has('demo')) demo(false);
else { detectInstalledFrost(); watchGp5(); }
addEventListener('focus', () => detectInstalledFrost());

// ---------- Color skins: title bar, heading title and status bar wiring ----------
const isColorSkin = () => document.documentElement.dataset.skin === 'color';   // the Color skins' title bar
/** The big "NN Name" line of the editor heading (Color skins), copied from the preset switcher. */
function studioTitle() {
  const n = $('preset-nav-num'), m = $('preset-nav-name');
  $('studio-title-num').textContent = n.hidden ? '' : n.textContent;
  $('studio-title-name').textContent = m.textContent;
}
/** The device text of the status bar (Color skins). */
function studioDevice() {
  $('studio-device').textContent = state.mode === 'demo' ? 'Simulated GP-5' : state.mode === 'frost' ? 'GP-5 · Frost' : 'No pedal connected';
}
/** In the Color skins the preset switcher lives in the title bar; every other skin keeps it in the editor heading. */
function placePresetNav() {
  const nav = $('preset-nav'), slot = $('studio-preset-slot'), home = document.querySelector('#view-live .headingbuttons');
  if (isColorSkin()) { if (nav.parentElement !== slot) slot.append(nav); }
  else if (nav.parentElement !== home) home.prepend(nav);
}
/** Color skins title bar: the preset name takes the room left between the switcher's start and the right-hand buttons
 *  (a 24px gap kept), so the name is cut only when the window really is too narrow. */
function fitPresetNav() {
  const nav = $('preset-nav'), right = $('studio-search');
  if (!isColorSkin() || !right || nav.hidden) { nav.style.removeProperty('--namew'); return; }
  const name = $('preset-nav-open'), rest = nav.getBoundingClientRect().width - name.getBoundingClientRect().width;
  const room = right.getBoundingClientRect().left - 24 - nav.getBoundingClientRect().left - rest;
  nav.style.setProperty('--namew', `${Math.max(96, Math.min(300, Math.floor(room)))}px`);
}
new MutationObserver(() => { placePresetNav(); fitPresetNav(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-skin'] });
addEventListener('resize', fitPresetNav);
if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(fitPresetNav); const tr = document.querySelector('.top'); if (tr) ro.observe(tr); }
placePresetNav(); studioTitle(); studioDevice(); fitPresetNav();
$('studio-search').onclick = () => {
  const nav = $('preset-nav');
  if (nav.hidden) return toast('Connect a pedal or open the demo to search presets.');
  if ($('view-live').hidden) { history.replaceState(null, '', '#live'); show('live'); }   // search lives on the Editor
  if (pick.el.hidden) $('preset-nav-open').click(); else pick.search.focus();
};
// Ctrl+K opens the preset list (Color skins), not while typing.
document.addEventListener('keydown', e => {
  if (!isColorSkin() || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
  if (e.target.closest?.('input, select, textarea, [contenteditable="true"]') || document.querySelector('dialog[open]')) return;
  e.preventDefault(); $('studio-search').click();
});
