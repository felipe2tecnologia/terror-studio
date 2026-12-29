// The places of the site, and what is in each: Home (five things to do, one at a time: start.js), then the full site, which is
// Learn, Play, Compose, Tones and Devices. Every page keeps the address
// it had (#looper, #harmony, #models/amps …); the lessons of Learn have their own (#learn/regions). No DOM here.
import { libraryRoute } from './model_library.js?v=1.14.0';
import { taskOf } from './start.js?v=1.14.0';

export const INSTRUMENTS = [['guitar', 'Guitar'], ['bass', 'Bass'], ['keys', 'Keys'], ['drums', 'Drums']];
/** The places in the menu: the address each one opens, its pages, and the pages chosen at the top of it. */
export const PLACES = [
  { id: 'start', name: 'Home', home: 'start', views: ['start'],
    icon: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-6h4v6"/>' },
  { id: 'learn', name: 'Learn', home: 'learn', views: ['learn', 'study'],
    icon: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M7 9.5V15c3 2.6 7 2.6 10 0V9.5"/><path d="M21 7v6"/>' },
  { id: 'play', name: 'Play', home: 'looper', views: ['looper'],
    icon: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/>' },
  { id: 'compose', name: 'Compose', home: 'harmony', views: ['harmony'],
    icon: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>' },
  { id: 'tones', name: 'Tones', home: 'live', views: ['live', 'models', 'presets', 'setlists', 'community'],
    icon: '<path d="M6 4v16M12 4v16M18 4v16"/><g class="knob"><circle cx="6" cy="9" r="2.4"/><circle cx="12" cy="15" r="2.4"/><circle cx="18" cy="8" r="2.4"/></g>' },
  { id: 'devices', name: 'Devices', home: 'devices', views: ['devices', 'controller', 'firmware', 'about'],
    icon: '<path d="M9 3v5M15 3v5"/><path d="M6 8h12v4a6 6 0 0 1-12 0z"/><path d="M12 18v3"/>' },
];

/** The lessons: the page that has each one, and how that page opens it (its tab). */
export const LESSONS = {
  regions: { name: 'Regions of the neck', view: 'harmony', pic: 'reg' },
  improv: { name: 'What to play over the chord', view: 'harmony', pic: 'cor' },
  phrases: { name: 'Phrases', view: 'harmony', pic: 'fra' },
  training: { name: 'Progression training', view: 'harmony', pic: 'tre' },
  inversions: { name: 'Chords and inversions', view: 'harmony', pic: 'tec' },
  scales: { name: 'Scales and arpeggios', view: 'harmony', pic: 'tec' },
  timing: { name: 'Timing', view: 'study', tab: 'timing', pic: 'pre' },
  ear: { name: 'Ear', view: 'study', tab: 'ear', pic: 'ouv' },
  circle: { name: 'Circle of fifths', view: 'study', tab: 'circle', pic: 'cir' },
  today: { name: "Today's practice", view: 'study', tab: 'drums', pic: 'bat' },
  drums: { name: 'Lessons', view: 'study', tab: 'drums', pic: 'tre' },
  beats: { name: 'My beats', view: 'study', tab: 'drums', pic: 'bat' },
};
const EAR = ['ear', 'Intervals, chords and notes over the chord.'], CIRCLE = ['circle', 'Keys, signatures and how the chords connect.'];
const TRAIN = ['training', 'Four languages, from one chord to the whole cycle.'];
/** The cards of each instrument, in the order they are shown: [lesson, what it is]. A card without a lesson is not there yet. */
export const CARDS = {
  guitar: [['regions', 'One region at a time: scale, arpeggio and ways out.'], ['improv', 'Function, scales and arpeggios, with the reason.'], ['phrases', 'Melodies with rhythm, score and tablature.'], TRAIN,
    ['timing', 'Playing on the click, in milliseconds.'], EAR, CIRCLE],
  bass: [['regions', 'The same study, on the four strings.'], ['improv', "Scales and arpeggios on the bass's neck."], ['phrases', 'Melodies with rhythm, score and tablature.'], TRAIN, EAR, CIRCLE],
  keys: [['inversions', 'Where each hand goes and which inversion moves least.'], ['scales', "Each chord's notes on the keys."], ['improv', 'Function, scales and arpeggios, with the reason.'], ['phrases', 'Melodies with rhythm and score.'], TRAIN, EAR, CIRCLE,
    ['', 'The site does not hear the keyboard yet. It comes when you have yours.', 'Lessons with the MIDI keyboard', 'tec']],
  drums: [['today', '10 to 15 minutes, chosen for you.'], ['drums', '145 lessons in 14 subjects.'], ['beats', 'Write your own and practise it like a lesson.'], ['timing', 'Early or late, piece by piece.']],
};
export const hasLesson = (inst, id) => (CARDS[inst] || []).some(c => c[0] && c[0] === id);

/** An address -> { view, place, lesson, kind }: the page it opens, the place it belongs to, the lesson (or null) and the
 *  library's side; on Home also task, the one opened (or null). No address is Home; one nobody knows opens the Editor; the
 *  old Study page is the cards. */
export function placeOf(route) {
  const [first, id] = String(route || 'start').split('/');
  if (first === 'start') return { view: 'start', place: 'start', lesson: null, kind: null, task: taskOf(id)?.id || null };
  if (first === 'learn' || first === 'study') { const l = first === 'learn' && LESSONS[id]; return { view: l ? l.view : 'learn', place: 'learn', lesson: l ? id : null, kind: null }; }
  const lib = libraryRoute(route), place = PLACES.find(p => p.views.includes(lib.view));
  return place ? { view: lib.view, place: place.id, lesson: null, kind: lib.kind } : { view: 'live', place: 'tones', lesson: null, kind: null };
}
/** How many columns the cards take, so that no cell is empty: the first card takes two when their number is odd. */
export const cardGrid = n => (n <= 4 ? { cols: 2, wide: false } : n <= 6 ? { cols: 3, wide: n === 5 } : { cols: 4, wide: n % 2 === 1 });
