// The lessons of Learn that are practice for the player: Timing (the drum kit over MIDI or the guitar against a click),
// the drum lessons (today's practice, one beat after another, the player's own beats), Ear (intervals, chords, degrees,
// notes played back) and the circle of fifths (theory and how to use it). Each one takes the whole page, is built the first
// time it is opened, and when it is left what it was playing or listening to stops. The cards are in learn_view.js.
import { TimingView } from './timing_view.js?v=1.14.0';
import { DrumsView } from './drums_view.js?v=1.14.0';
import { EarView } from './ear_view.js?v=1.14.0';
import { CircleView } from './circle_view.js?v=1.14.0';
import { LESSONS } from './places.js?v=1.14.0';
import { lessonBack } from './frame.js?v=1.14.0';

const VIEWS = { timing: TimingView, drums: DrumsView, ear: EarView, circle: CircleView };

export class StudyView {
  /** hooks: sound, toast(text, kind), tempo(), loop(chart), chart() (the Harmony page's bars), openHarmony(tonic, field), go(route). */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.views = {}; this.lesson = null;
    root.innerHTML = Object.keys(VIEWS).map(v => `<div class="stpane st-${v}" data-pane="${v}" hidden></div>`).join('');
  }
  /** The lesson to show for the instrument chosen at the top of the site; null when the page is left (app.js). */
  enter(lesson, inst) {
    const was = this.lesson, tab = lesson ? LESSONS[lesson].tab : null, old = was ? LESSONS[was].tab : null; this.lesson = lesson;
    if (old && old !== tab) { const v = this.views[old]; v.setShown?.(false); v.hidden?.(); if (!tab) this.hooks.sound?.stopAll(); }
    if (!tab) return;
    const pane = v => this.root.querySelector(`[data-pane="${v}"]`);
    for (const v of Object.keys(VIEWS)) pane(v).hidden = v !== tab;
    const view = this.views[tab] ||= new VIEWS[tab](pane(tab), this.hooks);
    if (was !== lesson) pane(tab).querySelector('[data-role="back"]').innerHTML = lessonBack(lesson);
    view.enter?.(lesson, inst, was !== lesson);
    if (old !== tab) view.setShown?.(true);
  }
}
