// What stays around every page of the full site (Home hides it: start.css): the menu with the places, the instrument (chosen once, for Learn and Compose), the
// Loop button and what is connected. app.js says where the page is and passes on what the buttons do; the places and the
// lessons are in places.js, the look in frame.css.
import { PLACES, INSTRUMENTS, LESSONS } from './places.js?v=1.14.0';

const KEY = 'terror.inst';
const $ = id => document.getElementById(id);
const PAGES = { controller: 'Pedalboard buttons', firmware: 'Firmware', about: 'About & credits' };   // the pages inside Devices
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (el, text) => { if (el && el.dataset.en !== text) { el.dataset.en = text; el.textContent = text; } };   // written only when it changes: some of this is painted many times a second

/** The way back from a lesson to where it was opened, with its name; any page can put it in its own bar. */
export const lessonBack = id => (LESSONS[id] ? `<button type="button" class="btn lessonback" data-leave-lesson title="Back"><span aria-hidden="true">‹</span> <span>${LESSONS[id].name}</span></button>` : '');

export class Frame {
  /** hooks: inst(id) the instrument was changed, loop() the Loop button, leave() the way back of a lesson. */
  constructor(hooks) {
    this.hooks = hooks;
    let was = read(KEY); if (!INSTRUMENTS.some(([id]) => id === was)) { try { was = JSON.parse(read('frost.harmony') || '{}').inst; } catch { was = ''; } }
    this.inst = INSTRUMENTS.some(([id]) => id === was) ? was : 'guitar'; this.neck = this.inst === 'drums' ? this.lastNeck() : this.inst;
    $('rail').innerHTML = PLACES.map(p => `<a href="#${p.home}" data-place="${p.id}"><svg viewBox="0 0 24 24" aria-hidden="true">${p.icon}</svg><span>${p.name}</span></a>`).join('');
    $('inst').innerHTML = INSTRUMENTS.map(([id, name]) => `<button type="button" data-inst="${id}">${name}</button>`).join('');
    $('inst').onclick = e => { const b = e.target.closest('[data-inst]'); if (b) this.setInst(b.dataset.inst); };
    $('top-loop').onclick = () => hooks.loop();
    document.addEventListener('click', e => { if (e.target.closest?.('[data-leave-lesson]')) hooks.leave(); });
  }
  lastNeck() { try { const i = JSON.parse(read('frost.harmony') || '{}').inst; return ['guitar', 'bass', 'keys'].includes(i) ? i : 'guitar'; } catch { return 'guitar'; } }
  setInst(id, tell = true) {
    if (id === this.inst && (id === this.neck || id === 'drums')) return;
    this.inst = id; if (id !== 'drums') this.neck = id;
    try { localStorage.setItem(KEY, id); } catch { /* private mode */ }
    this.paintInst(); if (tell) this.hooks.inst(id);
  }
  paintInst() {
    const compose = this.at?.place === 'compose', on = compose ? this.neck : this.inst;
    for (const b of $('inst').querySelectorAll('button')) { b.hidden = compose && b.dataset.inst === 'drums'; b.setAttribute('aria-pressed', String(b.dataset.inst === on)); }
  }
  /** Where the page is now (places.js, placeOf). */
  page(at) {
    this.at = at; const place = PLACES.find(p => p.id === at.place), inside = at.place === 'devices' && at.view !== 'devices';
    document.documentElement.dataset.place = at.place;
    for (const a of document.querySelectorAll('[data-place]')) { if (a.dataset.place === at.place) a.setAttribute('aria-current', 'page'); else a.removeAttribute?.('aria-current'); }
    put($('place-name'), inside ? PAGES[at.view] : place.name);
    $('place-back').hidden = !inside; $('tones').hidden = at.place !== 'tones'; $('inst').hidden = !['learn', 'compose'].includes(at.place);
    this.paintInst();
  }
  /** The Loop button: { on, chord, bpm }. */
  loop({ on, chord = '', bpm = 0 }) {
    const b = $('top-loop'), now = [chord, bpm ? Math.round(bpm) : ''].filter(Boolean).join(' · ');
    if (b.dataset.on !== String(!!on)) { b.dataset.on = String(!!on); b.setAttribute('aria-pressed', String(!!on)); b.querySelector('b').textContent = on ? '■' : '▶'; put(b.querySelector('[data-role="word"]'), on ? 'Stop' : 'Loop'); }
    put(b.querySelector('[data-role="now"]'), now);
  }
  /** What is connected: { gp5, sound, drums, pedal }, each true or false, on the lights at the top and on the cards. */
  devices(on) {
    for (const [k, v] of Object.entries(on)) for (const e of document.querySelectorAll(`[data-dev="${k}"]`)) if (e.dataset.on !== String(!!v)) e.dataset.on = String(!!v);
  }
  say(id, text) { put($(id), text); }
}
