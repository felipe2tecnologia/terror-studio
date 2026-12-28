// Study page: practice for the player, in four tabs. Timing (the drum kit over MIDI or the guitar against a click),
// Drums (learning to play, one beat after another), Ear (intervals, chords, degrees, notes played back) and the circle of fifths (theory and how to use it). Each tab is
// built the first time it is shown; leaving the page or the tab stops what it was playing or listening to.
import { TimingView } from './timing_view.js?v=1.14.0';
import { DrumsView } from './drums_view.js?v=1.14.0';
import { EarView } from './ear_view.js?v=1.14.0';
import { CircleView } from './circle_view.js?v=1.14.0';

const KEY = 'frost.study.tab';
const TABS = [['timing', 'Timing'], ['drums', 'Drums'], ['ear', 'Ear'], ['circle', 'Circle of fifths']];
const VIEWS = { timing: TimingView, drums: DrumsView, ear: EarView, circle: CircleView };

export class StudyView {
  /** hooks: sound, toast(text, kind), tempo(), loop(chart), chart() (the Harmony page's bars), openHarmony(tonic, field). */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.views = {}; this.visible = false;
    let tab = 'timing'; try { tab = localStorage.getItem(KEY) || 'timing'; } catch { /* private mode */ }
    this.tab = VIEWS[tab] ? tab : 'timing';
    root.innerHTML = `<div class="sttabs hmseg" role="tablist" aria-label="Study">${TABS.map(([v, t]) => `<button type="button" role="tab" data-tab="${v}">${t}</button>`).join('')}</div>`
      + TABS.map(([v]) => `<div class="stpane st-${v}" data-pane="${v}" hidden></div>`).join('');
    root.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => this.open(b.dataset.tab); });
    this.paint();
  }
  open(tab) {
    if (!VIEWS[tab] || tab === this.tab) return;
    this.views[this.tab]?.setShown?.(false); this.views[this.tab]?.hidden?.();
    this.tab = tab; try { localStorage.setItem(KEY, tab); } catch { /* private mode */ }
    this.paint();
  }
  paint() {
    this.root.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === this.tab)));
    this.root.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== this.tab; });
    if (!this.visible) return;
    if (!this.views[this.tab]) this.views[this.tab] = new VIEWS[this.tab](this.root.querySelector(`[data-pane="${this.tab}"]`), this.hooks);
    this.views[this.tab].setShown?.(true);
  }
  /** The page is shown or left (app.js). */
  shown(on) {
    if (on === this.visible) return;
    this.visible = on;
    if (on) this.paint();
    else { const v = this.views[this.tab]; v?.setShown?.(false); v?.hidden?.(); this.hooks.sound?.stopAll(); }
  }
}
