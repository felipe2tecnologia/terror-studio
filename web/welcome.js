// First visit: a welcome that says what Terror Studio, Frost and OpenGP5 are, and a guided tour (tour.js) that walks
// through every page of the site, opening each one, down to how to install and update the firmware. The tour opens
// again from Tutorial in the menu. Nothing here touches the pedal.
import { Tour } from './tour.js?v=1.14.0';

const SEEN = 'terror.welcome';
const $ = s => document.querySelector(s);
const shown = s => { const e = $(s); return e && !e.hidden && e.getClientRects().length ? e : null; };

/** The steps of the site tour; go(view) opens a page as the menu does. */
export function siteSteps(go) {
  const page = (view, sel, title, text) => ({ enter: () => go(view), target: () => shown(sel), title, text });
  return [
    { target: () => null, title: 'A tour of Terror Studio',
      text: 'In a few steps you see every page and what it is for. Use Next and Back (or the arrow keys) and close it at any time with ✕ or Esc. The tour never changes anything on your pedal.' },
    page('start', '.smpcards', 'Home',
      'Five things to do, one step at a time: improvise, drums, looper, compose and tones. Full site opens everything else, and Home in the menu brings you back here.'),
    { enter: () => go('learn'), target: () => shown('.rail'), title: 'The full site',
      text: 'Home is the simple page. Learn has the lessons, Play is the looper, Compose makes the chords, Tones is your pedal, and Devices is where everything is connected and set up.' },
    page('learn', '#learn', 'Learn',
      'Choose the instrument at the top: the cards are its lessons. Each one takes the whole screen, and the button with the arrow brings you back here.'),
    page('looper', '#looper .lpstage', 'Play',
      'Loop with the GP-5 as your audio interface: four tracks in sync, sections A, B and C, drums, the chords of your progression and the tempo at the side. Everything else (count-in, audio, export, saved sessions) is in Options.'),
    page('harmony', '#harmony .hmstrip', 'Compose',
      'Choose the key and build a progression, with the chords that follow well and the reason. Then practise over it in Learn or play it on the looper with one button.'),
    { target: () => $('#top-loop'), title: 'The loop on every page',
      text: 'This button starts and stops the loop wherever you are, with the chord of the bar and the tempo.' },
    { enter: () => go('devices'), target: () => shown('#view-devices [data-dev="gp5"]'), title: 'Connect the GP-5',
      text: 'Plug the GP-5 into the computer with a USB data cable and choose Connect GP-5 (Chrome, Edge or Opera on a computer). The light beside it says what is connected. With the original Valeton firmware, install Terror Studio first: the Firmware page shows how.' },
    { enter: () => go('devices'), target: () => shown('.dtiles'), title: 'Of the site and the pedal',
      text: 'The footswitches of the pedalboard, the firmware, the language, the look, the diagnostic and this tutorial are here.' },
    { enter: () => go('live'), target: () => shown('#live-panel') || shown('#live-empty'), title: 'Editor',
      text: 'The effects chain of the preset playing on the pedal, in nine slots. Click a block to change its effect and knobs live: the pedal follows at once. When the sound is right, save it as a preset. Without a pedal, Try the demo shows how it works.' },
    page('models', '#view-models .heading', 'NAMs & IRs',
      'Amp models and cabinets stored on the pedal. Drop a NAM capture to turn it into an amp model, or a .wav impulse response to make a cabinet, then choose it in the Editor. Each one can be renamed, downloaded or shared with the community.'),
    page('presets', '#view-presets .lib', 'Presets',
      'The sounds saved on the pedal: load, reorder, rename, download or share them. Back up everything to one file here before big changes, such as a firmware update.'),
    page('setlists', '#view-setlists .heading', 'Songs and setlist',
      'Build songs from saved presets, arrange your set and play it with one footswitch. Drafts stay in this browser until you save them to the pedal.'),
    page('controller', '#view-controller .ctlstage', 'Footswitch controller',
      'Set up an M-VAVE Chocolate Plus: three actions per footswitch (press, double press, hold for 2 s), B+C together to switch between Effects and Loop, and the colours of the GP-5 light. This page has its own step-by-step tutorial.'),
    page('community', '#view-community .heading', 'Community',
      "Loops, presets, amp models and cabinets shared by other players, with the name of who made them. Choose a nickname (no account), share yours, or record over someone's loop: your take becomes a reply. Every loop has a link that plays in any browser."),
    page('firmware', '#view-firmware .banner', 'Firmware: before installing or updating',
      "Back up your sounds first: on the Presets page with Terror Studio already on the pedal, or in Valeton's own editor if it still has the original firmware. Close any other editor that uses the pedal."),
    page('firmware', '#view-firmware .grid2 > .panel', 'Install or update in one click',
      'When this copy of the site carries the Terror Studio firmware, this button installs it or updates it to the newest version: confirm, wait about 90 seconds and the pedal restarts by itself. Keep it plugged in and powered the whole time.'),
    page('firmware', '#fw-drop', 'Or update from a file',
      'Got a newer .bin from a Terror Studio or Frost release? Drop it here: the page checks what it is and tells you before anything is installed. Valeton\'s official firmware also goes here, to go back to stock.'),
    page('firmware', '#view-firmware .help', 'If an install stops halfway',
      'It can always be repeated: unplug the pedal, hold the footswitch and the PARA knob, plug it back in (update mode) and install again. The factory loader is never overwritten.'),
    { enter: () => go('devices'), target: () => shown('#site-tour'), title: 'That is it',
      text: 'The site updates itself: reloading the page brings the newest version, and new firmware arrives on the Firmware page. Credits and licences are on About & credits. To see this tour again, choose Tutorial here. Have fun playing!' },
  ];
}

let tour = null;
export function startSiteTour(go) {
  tour?.close();
  tour = new Tour(siteSteps(go), { onclose: () => { tour = null; } });
  tour.start();
}

function welcomeDialog(go) {
  const d = document.createElement('dialog');
  d.className = 'welcome'; d.setAttribute('aria-labelledby', 'welcome-title');
  d.innerHTML = `
    <div class="welcomehead"><img src="terror_logo.svg" alt="" width="96" height="48"><div>
      <h2 id="welcome-title">Welcome to Terror Studio</h2>
      <p>A free studio for the Valeton GP-5, right in the browser: edit sounds live, loop with a drum machine, play with a footswitch controller and share with other players.</p></div></div>
    <div class="welcomegrid">
      <article><h3>Terror Studio</h3><p>This site and its firmware, by felipe2tecnologia: the looper with drum machine, the M-VAVE Chocolate Plus footswitch controller, the GP-5 light colours, the community and the Portuguese interface. Built on Frost, and it keeps receiving Frost's updates.</p></article>
      <article><h3>Frost</h3><p>The custom firmware for the GP-5 by aLeX (freelender): a nine-slot effects chain with amp models made from NAM captures, cabinet IRs, presets, tuner and drop tune, and the editor this site grew from.</p></article>
      <article><h3>OpenGP5</h3><p>The open platform Frost runs on, with the GP-5's audio link and the web installer this site uses to put firmware on the pedal.</p></article>
    </div>
    <p class="welcomenote">Free and open source (MIT). Not made by Valeton. Nothing is installed on your pedal unless you confirm it on the Firmware page.</p>
    <div class="welcomeactions"><button class="btn ghost" type="button" data-act="skip">Skip</button><button class="btn primary" type="button" data-act="start">Let's start</button></div>`;
  const done = start => { try { localStorage.setItem(SEEN, '1'); } catch { /* private mode */ } d.close(); d.remove(); if (start) startSiteTour(go); };
  d.querySelector('[data-act="skip"]').onclick = () => done(false);
  d.querySelector('[data-act="start"]').onclick = () => done(true);
  d.addEventListener('cancel', () => { try { localStorage.setItem(SEEN, '1'); } catch { /* private mode */ } });
  return d;
}

/** The welcome on the first visit, and Tutorial in the menu. */
export function startWelcome(go) {
  const link = $('#site-tour');
  if (link) link.onclick = e => { e.preventDefault(); startSiteTour(go); };
  let seen = false; try { seen = !!localStorage.getItem(SEEN); } catch { seen = true; }
  if (seen) return;
  const d = welcomeDialog(go); document.body.append(d); d.showModal();
  d.querySelector('[data-act="start"]').focus();
}
