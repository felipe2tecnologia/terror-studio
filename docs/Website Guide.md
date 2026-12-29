<p align="center"><img src="../assets/branding/frost_logo.webp" alt="GP-5 Frost" width="340"></p>

# Website Guide

[Frost Studio](https://freelender.github.io/frost-gp5/) is the companion editor
for the GP-5. It manages the pedal through USB-MIDI. The pedal can play its
saved presets and setlist without a browser connected.

Screenshots show the current local website source. The Editor and library
images use a documentation demo with synthetic preset, model and cabinet
names; these sample stored files are not part of **Try the demo**. No private
captures or pedal data are shown.
The **Frost detected** screenshot uses a documentation-only identity fixture;
it illustrates the returning-user screen, not a physical detection test.

## Connect or try the demo

**Still using Valeton stock firmware?** The welcome panel starts with
**Install Frost first**, its main blue button. The header also offers
**Install Frost**. Both open **Firmware**. Back up stock presets with
Valeton's editor, close it, then install from that page. **Connect GP-5**
connects the live editor after Frost is installed; it is not required before
installation. The installer still asks you to confirm before writing.

If you have already allowed MIDI/SysEx access, the page checks the connected
pedal for a Frost identity reply when opened, brought back into focus, or when
the pedal is plugged in or switched on. When Frost answers, the editor connects
by itself, as if you had clicked **Connect GP-5**. Only one tab of the site
connects by itself: if another open tab already has the pedal, this one shows
**Frost detected on your GP-5** and leaves the connection to you. It does not
prompt for permission on arrival, and a missing reply keeps the installation
guidance without claiming stock was detected.

1. Use desktop Chrome or Edge. Power the pedal and connect a USB data cable.
2. Close other editors and tabs connected to the GP-5.
3. Open Frost Studio, click **Already installed? Connect GP-5** below the
   installation section (or **Connect GP-5** in the header) and allow MIDI/SysEx access.
4. Wait until the connection status shows the pedal is connected.

If the pedal does not answer the Frost editor, the connection notice offers
**Open Firmware**, alongside reconnect guidance for pedals already running
Frost. A missing reply alone does not confirm that the pedal runs stock firmware.

The status bar distinguishes disconnected, connecting, connected, busy, demo
and error states. During file transfers, wait for the operation to finish
before editing or starting another transfer. If USB disconnects, reconnect
and read the pedal again. Hard reload with Ctrl+Shift+R after a website update.

**Try the demo** opens a simulated live editor without writing a real pedal.
It is useful for exploring the interface, not for judging the sound or testing
real hardware compatibility. Use the connection control to disconnect when
finished. Listen through the GP-5's normal audio output; this editor is not a
USB audio recorder. The release firmware includes USB audio and BLE MIDI,
as described in the [build guide](Build%20Firmware.md);
recording and playback use a computer audio application. BLE MIDI does not
stream phone audio.

<p align="center"><img src="../assets/docs/website-connect.webp" alt="Frost Studio welcome screen with Install Frost first as the main blue button and Already installed? Connect GP-5 below" width="760"><br><sub>First visit: install Frost first; connecting an existing Frost pedal is the secondary action</sub></p>

<p align="center"><img src="../assets/docs/website-frost-detected.webp" alt="Frost detected on your GP-5, with Connect GP-5 as the main blue button and no install prompt" width="760"><br><sub>Frost confirmed: Connect GP-5 becomes the main action (simulated identity for documentation)</sub></p>

## Home: one thing at a time

The site opens on **Home**, with five things to do. Each one is a page of its own with a single instruction on top, the
drawing in the middle and few buttons below. **‹ Home** goes back, and **Full site** opens the page of the full site about
the same thing.

- **Improvise**, in four steps: listen to the progression; the first box of the pentatonic; land on the target note of each
  chord (its 3rd or, when the pentatonic does not have it, its root); the second box. The band goes round for about ten
  minutes and the bar playing lights up. Touch a chord to start from it. **Progression** offers Pop, a 12-bar blues, Rock,
  II–V–I and the one you made in Compose, in any key.
- **Drums**, in three steps: the hi-hat, then the kick, then the snare, on a grid that follows the sound. **Groove** changes
  the beat.
- **Looper**: one round button records the base, closes the loop and records each layer over it; **Stop**, **Undo the
  layer** and **Clear** are below. It is the same looper as in Play, on the track selected there.
- **Compose**: the seven chords of the key, with degree and function; touch them to build up to eight bars, hear them, and
  take them to Improvise.
- **Tones**: the presets saved on the GP-5; touch one to load it.

Improvise, Drums and Compose need neither the GP-5 nor the microphone. Looper and Tones need the pedal on the USB cable.

## Find your way around

The menu of the full site has six places, on the left or, on a phone and on an upright tablet, at the bottom:

- **Home**: the page above.
- **Learn**: the lessons of the instrument chosen at the top, one card each. A card opens its lesson over the whole
  screen, and the button with the arrow and the lesson's name goes back to the cards.
  - Guitar and bass: Regions of the neck, What to play over the chord, Phrases, Progression training, Ear, Circle of
    fifths; the guitar also has Timing.
  - Keys: Chords and inversions, Scales and arpeggios, What to play over the chord, Phrases, Progression training, Ear,
    Circle of fifths.
  - Drums: Today's practice, Lessons, My beats, Timing.
- **Play**: the [looper](#looper).
- **Compose**: the chords, the progressions and the saved sequences ([Harmony](#harmony) below).
- **Tones**: **Editor**, **NAMs & IRs**, **Presets**, **Setlists** and **Community**, chosen at the top. NAMs & IRs
  combines captures and cabinets in one library; its **Amp models / Cabinet IRs** switch chooses which list to manage.
- **Devices**: one card for each thing that connects (the GP-5, the sound, the drum kit, the pedalboard), with its state and
  its button; below them the pedalboard's footswitches, Firmware, the language, the look, the diagnostic report, the tour
  and About.

At the top of every page:

- the **instrument** (Guitar, Bass, Keys, Drums), in Learn and Compose. It is chosen once and holds for both;
- **▶ Loop** starts the progression of Compose with drums, or the loops you recorded, and **■ Stop** stops them; beside it,
  the chord of the bar and the tempo;
- four lights say whether the GP-5, the sound, the drum kit and the pedalboard are connected; a click opens Devices.

Addresses of before (`#harmony`, `#looper`, `#study`, `#presets`…) still open their pages.

The **Language** tile in Devices chooses the interface language:
English, the default, or Brazilian Portuguese. It starts in your browser's
language when the site has it, and your choice is remembered in this browser.
Effect and knob names, the pedal's menu words and the names you store (songs,
presets, models, cabinets) stay as the pedal shows them. Each language is one
file in `web/lang/`; [its README](../web/lang/README.md) shows how to add one.

The **Look** tile beside it changes the look of the Editor's drawn gear and
panels: **Frost** (the default), **Vintage**, **Noir**, **Color** or **Color Dark**. It only changes the
website, never the pedal.

In every skin each block keeps its category colour, the same as on the pedal's
screen: orange overdrive, red distortion, green delay, purple reverb, cyan
modulation, yellow dynamics and EQ, silver utility and cabinet, gold amp and
capture, lime pitch. Stompboxes are painted in it; amp and capture heads and
the cabinet show it on their piping and nameplate, and the tag above each block
carries it too.

## Editor

<p align="center"><img src="../assets/docs/website-live-editor.webp" alt="Editor: preset arrows at top left, six-block chain, compact named NAM selector and Replace effect at right" width="760"><br><sub>Editor: preset selector, named NAM model and effect controls (documentation demo)</sub></p>

The preset selector is the main control at the top left of the Editor, above
the signal chain. Its **◀ ▶** arrows load the previous or next
stored preset; between them is the preset now playing. Click its name to open
a list of every stored preset with a search box (name or number); one click
loads a preset, and ↑/↓, Enter and Esc work from the keyboard. Like **Load**,
the arrows and the list ask first when you have unsaved changes from this page.

The chain strip shows the pedal's blocks (nine; six with older firmware) in input-to-output order. Click a block
to select it; the inspector below shows its controls. Left/right keyboard
arrows also move the selection between blocks.

To change the order, **drag a block** onto another position. The other blocks
keep their order and every block keeps its settings. On a touch screen or with
the keyboard, use the inspector's **◀ ▶** buttons or **Alt + ←/→**. Reordering
needs Frost 32p or later; like every live edit it is not saved until you save
a preset.

### Choose and edit an effect

1. Select a block.
   Its right-aligned **Replace effect** button opens the Effects library;
   an empty slot shows **Add Effect** instead.
2. In the **Effects library** on the right, search or pick a category, then
   click an effect to load it into the selected block. You can also **drag an
   effect** from the library onto any block.
3. A newly chosen effect starts off. Use its switch to enable it.
4. Turn its knobs: drag up or down, or scroll on a knob (hold Shift for fine
   steps); double-click a knob for its default; the arrow keys also work on a
   focused knob. Labelled choices are drop-downs. Changes play immediately.
5. Use **Remove** to clear the block after confirming.

Knob drags keep their controls in place while values are sent. Rapid turns
send the latest value, and brief pedal write refusals retry automatically.
Saving or loading waits for queued knob values to finish. A persistent
refusal is reported so you can retry after the pedal's operation ends.

The pedal can refuse an unsupported combination, such as a second amp or a
resource configuration it cannot accept; the previous block then remains.
When it refuses an effect because the chain would overload the audio processor,
the page shows the same **DSP LIMIT** popup as the pedal's screen (or **CHAIN
TOO BIG** when the effects do not fit its effect memory). Remove an effect or
choose a lighter one. The popup explains why the selected effect cannot be added.
Six visible slots do not guarantee that every heavy chain fits the DSP budget.
See the [Effects list](Effects%20list.md) for every effect and its controls,
and the [User Guide](User%20Guide.md) for pedal-side position changes.

### Capture model selector

The **NAM FCM CAPTURE** block has a **MODEL** dropdown showing each position's
number and stored model name in a compact selector above its knobs.
MODEL 00 is the built-in default; empty positions
are marked **Empty — default fallback**. Choosing a model changes the live
sound immediately. Save the preset to keep the selection.
Choose **Add a model…** at the end of the dropdown to open the library's
import form for this block.

### Cabinet selector

An IR block has an additional **CAB** selector. CAB 00 is built in; 01–42
(01–63 with six-slot firmware) refer to imported cabinets. The status explains whether the cabinet is loading,
missing or globally bypassed. An empty/missing custom cabinet uses the built-in
fallback. Uploading a cabinet does not select it automatically.
Choose **Add a cabinet…** in the CAB dropdown to import one for this block.

### Save your live sound

Live edits change the current sound but are **not stored in a preset**.
Use **Undo / Redo** (Ctrl+Z / Ctrl+Shift+Z) for edits made on this page.
These controls pause during device operations, including saving and storage
transfers. Effect replacement waits until the pedal finishes rebuilding the
block and confirms the requested type before further settings are written.

**Compare** temporarily plays the saved preset; press it again to return to
your edits. **Discard** reloads the saved preset after confirmation.

To keep edits from the website (Frost 32p or later), **Save to slot NN**
(Ctrl+S) saves directly to the current slot under its existing name. For a
different destination or name, choose **Save as…**, select a preset number,
enter a name (up to 16 characters), and confirm the save. The pedal saves the
sound exactly as its own PRESETS → SAVE does.

On the pedal: press PARA on a selected block, open **PRESETS**, choose the
destination number, then **SAVE**. Saving to an occupied number replaces it.

Changing presets or switching off before saving discards live edits. A backup
contains stored data, not unsaved live settings.

## NAMs & IRs

<p align="center"><img src="../assets/docs/website-nams-irs.webp" alt="NAMs and IRs library with Amp models selected, search, Add model and Rename, Download and Remove buttons" width="760"><br><sub>Amp models: search stored names or numbers, add a file, or manage an existing model (documentation demo)</sub></p>

The library starts with your stored files and a search by name or number.
Click **Add model** or **Add cabinet** to open an import form; **Close** hides
the form and keeps its draft. You can also choose **Import file…** or drop a
file on the page: `.nam` and `.fcm` open Amp models, and `.wav` opens Cabinet
IRs. Training audio is chosen separately inside the NAM conversion form.
Older links to the separate AMP models and Cabinet IRs pages still open the
matching library view.

### Rename a stored model or cabinet

1. Choose **Amp models** or **Cabinet IRs**, then find the stored file by name
   or number.
2. Click that row's **Rename**. The window starts with the current name.
3. Enter a name of up to 15 characters: letters, numbers, spaces and standard
   punctuation. A blank name cannot be saved; outside spaces are trimmed.
4. Choose **Save** to write the name to the pedal, or **Cancel** / Esc to keep
   the old name. Enter also saves. Saving an unchanged name does not rewrite it.

The model/cabinet stays at the same number with the same audio data, so
presets keep referencing it. Names in the Editor and library refresh after
saving. Storage writes can briefly interrupt audio.

<p align="center"><img src="../assets/docs/website-rename.webp" alt="Rename MODEL 01 dialog prefilled with CLEAN CAPTURE, with Cancel and Save buttons" width="580"><br><sub>Rename starts with the stored name; Save writes it and Cancel leaves it unchanged</sub></p>

### Use an uploaded file

After writing, **Open Editor** returns to your sound. If you started from a
NAM or IR block, **Use in this block** selects the uploaded file in that block.
It does not turn the block on or save the preset. Save the preset when ready.

### AMP models

This page converts supported **NAM A2 WaveNet** captures to Frost FCM models
and writes ready-made `.fcm` files. Unsupported architectures/layouts are
rejected. The resulting sound is an approximation of the capture; Frost does
not run native NAM on the pedal.

#### Convert a capture

1. Open **NAMs & IRs → Amp models → Add model**, then drop a supported
   `.nam` into the model box or choose it from your computer.
2. Set a name (up to 15 characters) and destination **MODEL** number.
3. Optionally choose the recommended training `input.wav` described by the
   page. **Clear** removes that optional audio selection.
4. Click **Convert** and wait for the progress display. Conversion can take
   several minutes. Keep the tab open; **Cancel** stops conversion.
5. Review the completion message. Optionally click **Download .fcm** (shown
   only after a conversion finishes) to keep the converted model as a file;
   it can be written to any Frost pedal later without converting again.
   Then click **Write to pedal** and confirm the destination. Wait for the
   transfer to finish.
6. Choose **Use in this block** when offered, or select the matching MODEL in
   the Editor's or pedal's **NAM** block. Save the preset.

Conversion runs in browser workers; the selected capture is not uploaded to a
conversion server. A ready-made `.fcm` does not need NAM conversion: select
it, choose its destination and write it when the page enables that action.

MODEL 00 provides the built-in/default behavior; user model positions are
01–63. The **On the pedal** list shows stored models. **Download** saves a
stored model as an `.fcm` file, for example to move it to another pedal or
keep it before replacing it. **Remove** deletes the selected file after
confirmation. Presets reference numbers: replacing or
removing a model affects every preset using that number. A missing model
uses the default rather than restoring the deleted capture.

### Cabinet IRs

<p align="center"><img src="../assets/docs/website-cabinet-library.webp" alt="NAMs and IRs library with Cabinet IRs selected, named cabinet slots, Add cabinet and Rename actions" width="760"><br><sub>Cabinet IRs uses the same search, import and management layout (documentation demo)</sub></p>

1. Open **NAMs & IRs → Cabinet IRs → Add cabinet**, then drop a cabinet
   `.wav` into the import box.
2. Read the parsed-file information, enter a name (up to 15 characters) and
   choose **CAB 01–42** (01–63 with six-slot firmware).
3. Click **Write to pedal**, confirm any replacement and wait.
4. Choose **Use in this block** when offered, or select an IR block in the
   Editor and choose that CAB number. Enable
   the block and save the preset on the pedal.

The importer accepts supported WAV sample formats/rates and mono/stereo
input, converts to mono 44.1 kHz and prepares a 512-tap cabinet response.
This is for short cabinet responses, not preserving long room/reverb tails.
CAB 00 remains built in and is not a writable user position.

The stored list offers **Rename**, **Download** and **Remove**. **Download** saves the
cabinet as it is stored on the pedal: a mono 44.1 kHz, 32-bit float `.wav`
of 512 samples. Importing that file again gives the same cabinet; it is not
the original, longer WAV. Replacing a CAB changes every preset
referencing it; deleting it leaves those references with built-in fallback.
If a cabinet seems bypassed, check the block switch and the pedal's Global
**CAB OVERRIDE** setting.

## Presets

The list shows saved pedal presets, not a separate browser preset bank. Type
in the search box above it to show only the presets whose name or number
matches. The preset now playing is marked "playing now".

- **Load:** play that saved preset. Unsaved live edits are replaced; the page
  asks first when it knows you edited from this page. It waits for recall to
  finish and refreshes the chain. Close the tuner and finish file transfers
  first. Edits made only on the pedal
  cannot be detected reliably by the page's unsaved-edit indicator.
- **Rename:** enter the new name (up to 16 characters) and confirm.
- **Up/down:** swap a preset with the number above or below it. The list
  changes at once; the pedal follows in about a second.
- **Delete:** remove that stored preset after confirmation.
- **Download:** save that preset as a `.frostpreset` file, for sharing or
  keeping single sounds. The file also contains the AMP models (NAM) and
  cabinet IRs the preset plays, so it is complete on another pedal.

A preset file holds the chain, order and every setting, plus a copy of each
user AMP model and cabinet it uses (as stored on the pedal: the converted
model and the prepared 512-tap cabinet, not the original `.nam` or `.wav`).
The built-in MODEL 00 and CAB 00 are not included.

To **import** a preset file, choose the destination in **Import into**, then
**Import preset** and the file. Importing to a used number replaces that preset
after confirmation. When the file contains AMP models or cabinets, the same
window asks where to store each one, with a list of MODEL 01–63 or CAB 01–42 that
shows what each number holds now:

- **already here:** this number holds the identical file. It is not written
  again; the preset simply uses it. This is chosen automatically when found.
- **empty:** the file is written there. Its original number is suggested if
  empty, otherwise the first empty number.
- **replace:** the stored file is overwritten. Every preset that uses that
  number changes sound, so choose this only on purpose.

The preset is renumbered to play the files from the numbers you chose. The
files are written first and the preset last; if a file cannot be written, the
preset is not imported. Two files of the same kind cannot share a number.

Preset files from older website versions contain no AMP models or cabinets.
They import as before: the preset uses whatever this pedal has at its MODEL
and CAB numbers, or the built-in cabinet and default model when those numbers
are empty. The import window lists such numbers. A preset with three or more
IR blocks keeps its cabinet choice only for the first two, as on the pedal.

Song parts reference preset numbers. Reordering, replacing or deleting a
preset changes what those parts play. Check your setlist after reorganizing.
To save live edits, use **Save to pedal** in the Live editor, or the on-pedal
controls described in the [User Guide](User%20Guide.md). MIDI controllers can also recall patches and
control every effect: see [MIDI commands](Midi%20Command.md).

### Back up everything

Click **Back up everything** and keep the downloaded `.frostbackup` file.
It contains stored presets, AMP models, IRs, global settings and songs/setlist.
Use a dated backup before firmware updates or large reorganizations.

### Restore backup

Choose **Restore backup**, select a Frost backup and read the confirmation.
Restore replaces pedal data with the backup's contents; back up the current
state first. Wait for completion and restart after restoring global preferences.
A Frost backup is neither a firmware image nor a Valeton preset backup.

## Songs & setlist

There are two separate things: a **song library** of named parts and a
**performance order** that arranges songs on the pedal.

1. Save the presets your parts will use.
2. Open **Setlists**. To preserve an existing pedal library, start with
   **Read from pedal**. Confirm only if you want to replace the browser draft.
3. Click **New song**, enter its name and name its first part.
4. Choose a saved preset number for each part. **Add part** creates another
   part; the up/down controls reorder parts and **Remove** removes one.
5. Click **Add to setlist**. A library song alone is not in performance order.
6. Name the setlist. Use its up/down controls to arrange the performance order.
   **Remove** here removes an order entry, while **Delete song** removes the
   library song and its entries. A song can appear in the order more than once.
7. In the **Setlist** panel click **Save setlist to pedal**, confirm and wait
   for the display to refresh.
8. On the pedal choose GLOBAL SETTINGS → **DISPLAY → HOME SCREEN → SETLIST**, then **BACK** to save.

**Remove setlist from pedal** (in the Setlist panel) deletes the songs and
setlist stored on the pedal after confirmation; its Setlist home screen then
shows NO SETLIST. Presets and global settings are kept, and the browser draft
stays so you can save it again.

**Export songs** saves the browser library/order as JSON. **Import songs**
replaces the browser draft after validation/confirmation; it does not write
the pedal until you choose Save setlist to pedal. Drafts also persist in this browser's
local storage. Other browsers/computers have separate drafts.

Limits: up to 64 library songs, 16 parts per song and 64 performance entries,
subject to the shared byte limit shown on the page. Use the usage indicator
and validation message when a large library does not fit. There is one active
setlist on the pedal; exported JSON files can keep alternatives.

## Looper

**Looper** loops with the GP-5 as your USB audio interface: the pedal's USB input
brings your finished tone (after Frost's effects) and the pedal mixes what the page
plays into its outputs, so loops keep your sound and you play over them through
the same amp. Choose **Start audio** with the GP-5 on USB (Chrome, Edge or Opera)
and pick the GP-5 for input and output, in **Options → Audio**.

It is the place **Play**. The four tracks are cards: a click chooses one, and the chosen card has its buttons (Record, Play,
Undo, Redo, Mute, Solo, Reverse, Half speed, Clear, volume and filter); the others have one button, to play or stop. At the
side are the **Drums** (▶ and the beat), the **Chords** (▶ and the progression) and the **Tempo** (− + and TAP); at the
bottom, what each footswitch does now, and **Edit and mix**. **Options** has the rest: the tuner, the controller, clearing
the section, and the tabs Tempo, Drums (the grid), Audio and Footswitches.

Once started, the audio starts again by itself whenever you open the site, with
the same input and output, or as soon as the GP-5 is plugged in; **Stop audio**
turns that off. Chrome lets the sound out only after a first click on the page,
so until then the page says **Audio ready**: click anywhere. The Chocolate Plus
connects by itself in the same way, once you have chosen **Find controller** (in Devices) one
time and let the site use MIDI. It is one connection: Pedalboard buttons and Play
both show it, and plugging it back in reconnects it.

- Four tracks in sync, with unlimited undo and redo per track, click-free joins
  and correction of the USB delay (adjust it under Timing correction).
- Count-in, tap tempo and a metronome. While the drums or the metronome play,
  the first loop is snapped to whole bars; without them it closes on the press.
  Closing a recording plays it, and A again overdubs. New tracks start on the
  next bar (or the loop's start) and can be 1, 2, 4 or 8 times the loop.
- Per track: reverse, half speed, a filter, mute, decay while overdubbing and a
  fade when stopping.
- **Sections A, B and C** (verse, chorus, bridge), switched at the end of the loop.
- A **drum machine**: nine pieces of a recorded acoustic kit (free CC0 sounds,
  credited in `web/drums/CREDITS.md`) on a 16-step grid per bar, ready beats
  (including blues and shuffle with adjustable swing). If the kit cannot load,
  synthesized drums play instead. The page's output has a limiter, so the drums
  and loops never clip. In **drum mode** the footswitches play the pieces and
  record the pattern.
- **Chords of the progression**: a progression from Compose or
  the circle of fifths plays its chords with the drums, on a piano and a bass
  made by the page (in the comping chosen in Compose, beats 1 and 3
  when none was; the root in the bass), so you
  can practise over a band. Turn it off, or set **Chord volume**, in the drums
  panel. The chords are saved with the section.
- **Edit and mix** (under the tracks) opens the section's editor: each track as a
  waveform over a ruler of bars, with the drums (and the chords, when the section
  has them) under them. On the left of each lane is its mixer: **M** (mute),
  **S** (solo: only what is soloed is heard, drums and chords included), the
  volume in dB (from silence to +6 dB) and, on the tracks, the pan (double-click
  centres it); a meter shows the level.
  - **Cut the first bar** and **Cut the last bar** take that bar out of every
    track, the drums and the chords at once, for a loop recorded with a bar too
    many.
  - To keep any other part, drag across the waveforms (or drag the edges of the
    part chosen); **Snap to** sets the steps: bars, beats or free (10 ms).
    **Apply to every track** keeps it. A track two, four or eight loops long
    loses the same part of each loop, and the cut joins with a fade of about
    2 ms, so it does not click.
  - **Move the start** (◀ ▶) moves where the loop starts, by the step chosen,
    without cutting anything: for a phrase whose 1 did not fall on the drums'
    1. A yellow mark shows the new start until you apply it.
  - The loop keeps playing while you edit. **Undo the edit** brings the section
    back as it was, until something new is recorded on it.
- Export the mix or the tracks as WAV.
- **Saved sessions**: **Save the session…** gives what is in the looper a name
  and keeps it in this browser, with the other sessions saved; saving with a
  name in the list asks once and then replaces it. The list shows each session's
  date, its sections with their bars, its tracks and its size, newest first,
  six to a page. **Open** replaces what is in the looper (it asks first when
  something is recorded), **↓** downloads it as a `.terrorloop` file, to keep a
  copy or open it on another computer with **Open a file**, and **✕** deletes it
  (it asks first). The session saved before there was a list shows in it as
  **Saved before**, untouched. Each track's volume, pan and solo are saved with
  it.

With the M-VAVE Chocolate Plus set up in Devices → Pedalboard buttons, **B+C** pressed
together switch between Effects mode (presses go to the GP-5) and Loop mode (they
play the looper; loops keep running in Effects mode). Give B+C an action on the
that page first: that makes B and C report themselves as a pair. While the
looper's audio is on, B+C only switch the mode and the GP-5 does not run that
action; a B or C press on its own reaches the GP-5 0.1 s later than usual. With
the audio off, B+C run their action on the GP-5. The GP-5 shows the looper on its
footswitch light and screen (CC 42 to 44 on channel 16, see
[MIDI commands](Midi%20Command.md)).

The three buttons at the top of Play choose the mode too:

- **Effects**: the footswitches do what Pedalboard buttons set; loops keep
  playing.
- **Loop**: the footswitches play the looper.
- **Drums**: A, B and C play the drums of the set shown, D changes the set and
  holding D goes back to Loop mode. Holding **D** in Loop mode enters it too.

Below them the page draws the controller, with what a press, a double press and
a 2-second hold of each footswitch do in the mode shown, as the looper stands
now: A says Record, Overdub or Play for the selected track, and D taps the tempo
until there is a loop. In Loop and Drums mode, clicking a footswitch there plays
it like the real one (hold the mouse button 2 seconds for a hold).

**Tuner** shows the note of the guitar that comes in from the GP-5 over USB,
with how many cents it is off, so you can tune while looping without looking
down at the pedal. It starts the audio if it is off and reads notes down to
about 40 Hz (A1 on a 7-string in drop A, F#1 on an 8-string).

## Harmony

**Compose** is this page. Choose a **key** (the button at the top left) and a **field**: **Major**,
or **Minor** (the natural minor). It shows the seven chords of the key, as
**Triads** or **Tetrads**, in Brazilian chord notation (C7M, Dm7, Bm7(b5), B°).
Each chord has its degree (I7M, IIm7, bVII7), its function (tonic,
subdominant or dominant) and its scale as a mode (Ionian, Dorian, Phrygian,
Lydian, Mixolydian, Aeolian, Locrian; the V7 of a minor key, Phrygian dominant).
The bars of a progression show the mode too. Each degree keeps one colour in
every key, so the I is always gold and the V always red.

The button under the key, with the name of the progression, has the ready ones, the comping and the saved sequences:

- Major: Pop, Pop from the VIm, Rock classic, II–V–I, Rock with borrowed
  chords, and a 12-bar blues.
- Minor: Andalusian cadence, Epic, Aeolian vamp, Minor cadence, Minor II–V–I,
  and a minor blues.

The chosen progression is shown bar by bar. Click a chord or a bar and the
neck below shows that chord, from the open strings to fret 15, in one of three
views:

- **Shapes**: the ways to play the chord, each with the root (in an
  inversion, the note chosen for the bass) on the 6th, 5th or 4th string as
  the lowest note, every note of the chord, a hand span of four
  frets and at most four fingers (a barre counts as one). The chosen shape is
  in strong colour over the hand's area, with × on a muted string; the others
  are faint. Click a faint one, or use the arrows by **Shape** under the neck,
  to choose it. The name says the frets from the low E: x32010 is the open C.
- **Scale**: the arpeggio in strong colour, with a white ring on the root, and
  the rest of its scale in faint colour. The scale is the chord's mode in the
  key: Dorian for the IIm7, Mixolydian for the V7. A blues dominant takes
  Mixolydian, and the V7 of a minor key takes the harmonic minor from the V.
- **Rhythm**: the progression written as a rhythm chart, in 4/4: the chord
  symbols over the bars and, in slashes on the staff, when each chord is played
  in the comping chosen (below), with rests, ties and a repeat sign at the end.
  Four bars a line, two lines when there is room; a longer progression turns
  the page as it plays. Click a bar to select its chord.

**Intervals** or **Notes** chooses what each dot says. **Left-handed** puts the
nut on the right. The line under the neck spells the chord and its arpeggio,
its shape and its scale (the mode).

**Instrument** draws the chord on another instrument:

- **Guitar**: the neck above.
- **Bass**: a four-string bass (E A D G) to fret 15. Shapes shows the chord's
  arpeggio; Scale adds the rest of its scale.
- **Keys**: a piano keyboard of four octaves. Shapes shows the chord as the
  Looper plays it, the bass note for the left hand and the chord in close
  position for the right, each chord moving as little as it can from the one
  before; Scale lights the chord's scale in every octave. Click a key to hear it.

**♪ Sound** plays each chord you click, on a piano with a bass under it.
**Comping**, beside Listen, chooses the rhythm the chords are played in, and
the line under the neck in the Rhythm view says what each one is:

- **Beats 1 and 3** (the default): the chord on 1 and, softer, on 3;
- **Whole bar**: one chord held all bar;
- **Quarters** and **Eighths**: a chord on every beat, or two a beat;
- **3-3-2**: beat 1, the "and" of 2 and beat 4;
- **Anticipation**: the next chord comes on the "and" of 4, half a beat early,
  and is held over the bar line;
- **Charleston**: beat 1 and the "and" of 2, then silence;
- **Reggae**: short chords on 2 and 4, the bass on 1;
- **Bossa nova**: a two-bar pattern off the beat over a bass on 1 and 3;
- **Shuffle**: eighths played long-short.

A chord change in the middle of a pattern always gets a chord on it.
**Listen**, at the bottom left, plays the progression once at the Looper's tempo in
that comping, lighting each bar as it sounds (in the Rhythm view a line moves
over the chart); press it again to stop. The sound goes out through the GP-5
when the Looper's audio is on, otherwise through the output chosen on the
looper (or the computer's own).

### What comes next, and My sequence

**+**, at the end of the progression, adds the chord that usually comes next (a ready progression becomes My sequence with
it). Under the progression are three tabs: **Next chords**, **Embellish** and **Inversions** (the last two are described
below; the melody and the regions are lessons, in Learn). In **Next chords**, **After**
lists the chords that usually follow the one shown, each with the reason: the V resolves home, the IIm prepares the V, the
VIm is the deceptive cadence, and so on. The classic moves have a star and a
solid outline. Click one to build **My sequence**:

- from a chord of the key or a bar of a ready progression, it starts a new
  sequence with that chord, in the shape you chose, and the one you clicked;
- in My sequence, it goes in after the selected bar.

The new chord is selected, so the neck shows its shapes and **After** shows
what can follow it, and so on. Each new chord takes the shape the hand reaches
with least movement from the bar before; choose another and the bars after it
follow. While My sequence is selected, a click on a chord of the key also puts
it after the selected bar. **½ 1 2** sets how long the selected chord lasts:
half a bar (2 beats), one bar or two bars. Two half-bar chords share a bar;
the bar is drawn narrower or wider and marked ½ or ×2. When the chords do not
fill whole bars, the last one lasts to the bar line (marked 1½ or 2½). The buttons on the right
save it, undo, remove the selected bar and clear the sequence. It holds up to
16 chords, is kept in this browser, one for major and one for minor, and moves
with the key.

My sequence is a working copy: starting a new one from a chord of the key or a
ready progression replaces it. To keep one, press **Save** and give it a name
(empty, it takes the chords' names). **Saved sequences**, in the window of the progressions, lists the
saved ones, newest first, each with its key and chords; the one My sequence is
now is outlined. Click one to open it in My sequence, in its key and with its
chords as triads or tetrads (↶ brings back the sequence it replaced). Saving
with a name that exists asks to **Replace** it, so after opening a saved
sequence and changing it, Save updates it. ✕ asks **Delete?** and a second
click deletes it. Up to 100 are kept, in this browser only, apart from My
sequence: clearing or replacing My sequence leaves them as they are.
**Study this sequence** opens it in Learn, in the regions of the neck. **Play on the looper** puts the progression on the Looper. It starts the audio if it is
off and sets the loop length to the progression's bars (4 or 12, or the
length of My sequence). The drums play a beat that suits it, such as a shuffle
for the blues or a bossa for the II–V–I; My sequence takes Pop in major and
Rock in minor, and the chords play with them in the comping chosen (see Chords
of the progression, under Looper); a bar with two chords shows both, as
"Am · F". Where the progression goes:

- the section shown, if nothing is recorded there;
- if something is, the first empty section, which starts at the end of the
  loop that is playing.

While it plays, the bar's chord lights up in Compose and in the lessons, and the neck
follows it, bar by bar. The next bar is outlined with a dashed line. Play
shows the chord and the next one beside the step. In Loop mode, press A to
record over it: after the count-in, the first recording closes by itself at the
end of the progression. Clearing the section takes the chords away with it.

Change the key, a chord or the comping while it plays and the Looper follows, so
what you hear is always what the page shows; another progression starts from its
bar 1. If you recorded over the chords, they stay as they were and a message says
so: stop the Looper and press **Play on the looper** to hear the new ones.

While the Looper plays the progression, the button says **■ Stop the looper**: it
stops the drums, the chords and the loops. Stopped, it says **▶ Play it again**:
the progression plays from bar 1 with whatever you recorded over it (it is not
placed again, so nothing is lost).

### Embellish and Inversions

**Embellish** lists the colours the chord shown can take in the key, each with
the notes it adds:

- added notes: (add9), 6 and 6(9) on a major or minor chord, and the tetrad
  (7M, 7, m7, m7(b5)) when the triads are shown;
- tensions on the tetrad: 7M(9), 7M(#11), 7(9), 7(13), 7(9,13), m7(9), m7(11),
  m7(9,11), m7(b5)(11), m7(b5)(b13);
- suspended chords, without the 3rd: sus2, sus4 and 7sus4.

The tensions are the 9th, 11th and 13th of the chord's mode in the key, so they
always fit the key. A tension a half step above a note of the chord clashes
with it and is left out; it is shown after **Avoid** (point at it for the
reason), such as the F over C7M. On a dominant only a clash with the 3rd or
the 7th counts, so the V7 of a minor key takes 7(b9), 7(b13) and 7(b9,b13);
the I7 and IV7 of a blues take 7(#9) as well. A chord shows only what its own mode allows: Am7 in C has no 6,
because its 13th is F, a half step above its 5th.

**Inversions** puts the 3rd, the 5th or (in a tetrad) the 7th in the bass:
C/E, C/G, C7M/B. The degree shows it the same way: I/3, I/5, I7M/7.

**As in the key** takes the chord back to the plain one. Click a colour or an
inversion:

- on a chord of the key, the neck shows it;
- in My sequence, it changes the selected bar, with the shape nearest the one
  before;
- on a bar of a ready progression, the progression becomes My sequence with
  that bar changed.

On the neck, the added notes are white dots with a ring in the degree's colour,
in **Shapes** and in the arpeggio of **Scale**.

### What to play over it

**What to play over the chord**, a lesson in Learn (and the button beside the chord's name under the neck), tells about
the chord shown:

- **Function**: tonic, subdominant or dominant, and which notes make it so (over G7
  in C: B and F are a tritone, B goes up to C and F goes down to E). Borrowed chords,
  secondary dominants and the I7 and IV7 of the blues have their own reason.
- **Scales**: every one that fits over the chord, each with its formula and the
  reason. The list looks at the next chord too: a dominant that resolves gets the
  altered scale, one that stays gets the Lydian dominant.
- **Arpeggios**: the chord's own and the ones of other chords, with what the two
  make together (C#m7(b5) over A7 = A7(9)).
- **Inversions**: what each one is for and where its bass goes in the next chord;
  a ★ marks the bass that moves by step.

The dot says how far an idea goes: **Safe** (nothing clashes), **Colour** (a note to
pass through, or one that changes the mood) and **Tension** (made to resolve). Click
an idea to hear it over the chord and see it on the neck, the bass or the keyboard,
each note in the colours of Melody and the idea's own root with a white ring.
**▶ Over the progression** plays the same idea over every chord, once; an idea a
chord does not have becomes that chord's own scale, or its own arpeggio. ‹ and › (or
the arrow keys) change the chord, and while the Looper plays the window follows the
bar. Esc closes it.

### Training

**Progression training**, in Learn, teaches improvising over the progression shown, any of
them or My sequence, one idea at a time:

- **Language**: Jazz (the chords rule: 3rd and 7th, arpeggios, approach notes,
  tensions), Blues (the phrase rules: pentatonic, blue notes, call and response),
  Rock and pop (the melody rules: pentatonic of the key, resting on the chord's note,
  motifs) or Modal (the colour rules: the note of the mode, space, motifs). Each one
  has its own ideas, in order, and its own drums.
- **Rungs**: one chord alone, then each change back and forth, then the whole
  progression with only one chord to play, then all of it with the chords lasting less
  each time. In a form (8 bars or more, like the 12-bar blues) the time is part of the
  music, so it gets faster instead.
- **▶ Train** plays piano, bass and drums, and the neck shows only the idea's notes,
  the ones to land on ringed. **▶ Hear an example** plays one over the same rung.

With **Hear the guitar** on (the GP-5 by USB, one note at a time) each round is
judged: 4 of 5 passes. Without it, the page asks if it came out. **Go on by itself**
starts the next rung when a round passes, and the same one when it does not.

What came out comes back on another day (after 1, 3, 7, 21 and 60 days): the yellow
button **Play again today** opens it. Only what comes out again on another day is kept
(green). The record is saved in this browser only.

The order of the ideas inside each language is tradition and this site's own choice, and
so are the 4 of 5 and the number of days. What studies with musicians do support is
coming back to a passage on another day.

### Melody

**Melody** is the theory for playing over the chords.

- **The notes of the scale and what each one feels like** over the chord shown.
  Each note is a button, with its degree; click it to hear the chord and then that
  note over it. The colours are the same on the neck:
  - **rests**: the root, where a phrase ends;
  - **chord**: the 3rd (major or minor, sweet) and the 5th (stable, open);
  - **leans on**: the 7th, a guide note that wants to move to the next chord;
  - **colour**: the 9th, 11th and 13th that fit, the phrase floats;
  - **pulls**: the b9 and b13 of a dominant, dark, they fall into the next chord;
  - **clashes**: a note a half step above a chord note; pass through it, do not
    stop on it.

  This order, from rest to tension, is the one listeners give in probe-tone
  tests (Krumhansl and Kessler, 1982). The mode's **colour note** (the 6th of
  Dorian, the b6 of Aeolian, the #4 of Lydian, the b7 of Mixolydian) has a white
  ring, and the line under the neck names the mode, its colour note and what it
  sounds like.
- **Guide notes**: the 3rd and the 7th of the chord and the nearest note of the
  next chord each one moves to (the same note, or a half step or a step away).
  In a II–V–I the 7th of the IIm falls a half step onto the 3rd of the V, then the
  7th of the V onto the 3rd of the I: played on each beat 1, they make the
  changes heard without the chords.
- **Arpeggios**: the arpeggios of *other* chords that can be played over the chord
  shown. Choose one to hear it over the chord and see it on the neck, each note
  named by what it becomes over the chord (3, 2, 6…) and in the colour of what it
  feels like; the arpeggio's own root has a white ring, and the chord's root is
  faint when the arpeggio leaves it out. The line under the neck says what the two
  make together: C#m7(b5) over A7 sounds like A7(9), the blues classic.
  - In green, the ones inside the chord's scale: from the 3rd (the chord without
    its root, plus the 9), from the 5th, from the 6th and others, by chord.
  - In dashed orange, **Outside the scale**, for tension: over a dominant, the
    minor on the same root (the blue note), the diminished from the 3rd and the
    tritone substitute.
  - **▶ Arpeggio** plays the same idea over every chord of the progression, in
    eighths, in the comping chosen. An idea a chord does not have becomes that
    chord's first one.
- **Feel**, **Arpeggios**, **Phrase** or **Sheet music** on the neck. Phrase shows a line over
  the progression: a 3rd or 7th on beat 1 (the one nearest the line), chord and
  scale notes on the way, and at the end of the chord an approach (a half step
  below or above, or a scale step) into the next chord's note, shown as a dashed
  ring. The numbers say the order. **New phrase** draws another one; **▶ Phrase**
  plays it over the chords, in the comping chosen, at the Looper's tempo, the
  bar lit as it sounds.
- **Rhythm** chooses how the phrase moves, from easy to hard:
  - **Quarters**: one note a beat;
  - **Eighths**: two notes a beat, chord notes on the beats and passing notes
    on the "and"s;
  - **Quarters and eighths**: the two mixed;
  - **Syncopation**: notes on the "and", held over the beat; the next chord's
    note often comes half a beat early (an anticipation), tied over the bar line;
  - **Swing**: eighths played long-short and a triplet now and then (written as
    straight eighths);
  - **Rests and long notes**: fewer notes, rests to breathe.

  The note on beat 1 is always a chord note, and the approach always comes just
  before the change.
- **Sheet music** writes the phrase out: a treble staff in the key (written an
  octave above the sound, as guitar music is), the time signature, the chord
  symbols, notes with their figures, rests, ties, beams and triplets, and the
  tablature under it with the fret on each string. Four bars a line; it turns
  the page with the music, and a line follows the beat while it plays. Click a
  bar to select its chord.
- **Practise**: choose **Root**, **3rd** or **7th** and press **Practise**. The
  progression goes round four times (twice if it is long); play that note over
  each chord, on its beat 1, on the guitar through the GP-5, one note at a time.
  The page hears both the note and when it starts, with the calibration of the
  Timing lesson. It says the note to play, rings it on the neck and marks
  each chord: green for the right note within 70 ms of the beat, blue when it
  came early and orange when late (point at it for the milliseconds), red when it heard only
  other notes, grey when it heard nothing. At the end it tells how many notes
  were right, how many on time, and how early or late they came on average.

### Regions

On the neck of every lesson the notes of a scale are its degrees, 1 to 7, so the same note has the same number everywhere.
In the name of a chord they are the 9 (2), the 11 (4) and the 13 (6).

**Regions of the neck**, in Learn, shows one region of the neck at a time: a box of the pentatonic, two notes a string,
under one hand. **‹** and **›**, or a click on the neck, change the region. When the chord changes (the Looper, **Listen**
or a click on a bar) the hand stays: the region nearest to the same frets is shown, with that chord's notes.

- **Pentatonic of the chord** or **Of the key**: each chord with its own, or the same one over all of them (the minor one
  over a blues).
- **Scale** and **Arpeggio** add, inside the same region, any of the scales and arpeggios that fit over the chord. The
  pentatonic stays in the chord's colour, the added notes are dark with a white edge, the arpeggio is ringed. A note may
  be one fret outside the region: the hand stretches for it. A faint note is one the scale chosen leaves out.
- The arrows show where to slide into the next region: along one string, into a note of the chord when there is one.
  **Way up** and **Way down** play it over the chord, each note lit as it sounds.
- **Study**, five steps: only the pentatonic; the chord inside it; the whole scale; two regions; the progression with the
  Looper, where the dashed rings are the next chord's 3rd.
- **Listen to me** hears the guitar (GP-5 by USB, one note at a time): the note lights up, the line below says whether it
  is of the chord, of the scale or outside, and the step counts what is still to be played. A step done is marked for that
  drawing, in this browser. The same note is on several places of the neck, so the page cannot tell in which region it was
  played.

## Practice

These lessons are cards in **Learn**.

### Timing

Play with a click and see, hit by hit, how many milliseconds early or late you
are.

- **What you play** follows the instrument at the top. With **Drums** it reads an electronic drum kit plugged in
  by USB. Choose **Connect the drums** once and let the site use MIDI; the kit
  is found by its name (such as DDRUM or TDX), or choose it under **Drum kit**.
  Each pad is told apart: kick, snare, hi-hat, toms, cymbals and other pads,
  and the last pad hit is named, so you know the kit is heard. With **Guitar**
  it listens to the guitar through the GP-5's USB input (the Looper's
  audio, or the input chosen in Play → Options) and finds the start of each
  note. Use a clean or palm-muted sound: distortion hides the attack. Raise
  **Sensitivity** if notes are missed.
- **BPM**, **Subdivision** (quarters, eighths, triplets or sixteenths) and
  **Bars** (4 to 32) set the exercise. Each hit counts against the nearest
  note of the subdivision.
- **Click**: **Always**, or **2 on, 2 off**: two bars with the click and two
  without, to keep the time yourself. The hits without the click count too.
- **Calibrate** once for each source: 8 bars of quarters at 90 bpm, playing
  exactly with the click. The page takes the middle of your errors as the
  delay of the computer and of the kit or the audio, and takes it off every
  hit from then on.

Before you start, the line beside the beat lights says how many notes the
exercise has (8 bars of eighths: 64 notes, 8 per bar). The **track** under it
shows them on a tape that moves under a white "now" line, two bars ahead: a
mark for each note, taller on the beat and gold on beat 1, with the beat's
number under it; the count-in bar shows its four clicks, and in 2 on, 2 off the
bars without the click are outlined in yellow. Play each note as its mark
reaches the line. A hit puts a dot where it fell and colours its note green
(on time), blue (early) or orange (late); a note let pass is outlined in red
(missed). During the run the line says the bar and the note you are on, and
at the end the track shows the whole run at once, with how many notes you
played.

**Start** plays one bar of count-in and then the exercise. The big number is
the last hit, in milliseconds, with **On time** (within 10 ms), **Early** or
**Late**. Below it each piece has a lane from −60 to +60 ms, with a dot per hit
and a bar at its average. **Results** shows, per piece and in total:

- **Hits**;
- **Tendency**: the average error. Minus is early (rushing), plus is late
  (dragging);
- **Spread**: how much the hits vary around it. Under 10 ms is very good;
- **±10 ms**: the share of hits within 10 ms;
- **Score**: from 0 to 100.

**History** keeps the score and tempo of the last 100 runs, in this browser.

### Drums

Learn to play, one beat after another: 145 lessons in 14 tracks. It works on
the computer and on an Android tablet with the kit's USB cable in it.

- **The kit**: choose **Connect the drums** once and let the site use MIDI.
  **My pads** asks for each pad in turn (kick, snare, rim, hi-hat closed, open
  and pedal, three toms, crash and ride) and learns which is which; use it if a
  pad lights the wrong name, and **Skip** what your kit does not have. Without a
  kit, tap the names beside the tape, or use the keys F (hi-hat), G (open), J
  (snare), H (rim), space (kick), A (left foot), K, L and M (toms), D (crash)
  and S (ride).
- **The tracks**, in **All lessons**: first beats, hands, feet, coordination, rock,
  pop and ballads, funk and groove, blues and shuffle, jazz, Brazil, reggae and
  dance, odd meters, fills, and reading. Open one to see its lessons; the dots
  say how hard each is. **Surprise** picks a lesson and an exercise within your
  reach.
- **Today's practice** puts 10 to 15 minutes in a row for you: warm-up, what is
  due again, coordination or reading, a new beat, a fill, a challenge and the
  band. It goes from one block to the next by itself, changes every day, and
  goes on from where you stopped if you come back on the same day.
- **The tape** has a lane for each piece, with the hand or foot that plays it.
  Hit each stroke as it reaches the white line. It turns green when right,
  orange when too far from its time and red when missed or hit on another pad;
  a white mark shows where you hit. Big strokes are loud and small ones soft, a
  circle around the hi-hat's cross is the open hi-hat, and R and L are the
  hands. **Bar** shows the bar standing still, with the line going through it.

Each beat is practised in several ways, in the row under its name:

- **By parts** takes the beat apart: the hand that keeps the time, then with the
  snare, then with the kick, then **All together** and **With the band** (piano
  and bass, no click). The page plays the pieces that are not yours yet.
- **Variations**: the hi-hat or the kick changes every two bars.
- **With fills**: three bars of the beat and a fill, another one each time.
- **Speed**: four bars, faster each time it comes out; it keeps your record.
- **Click goes away**: two bars with the click, two without.
- **By heart**: the strokes disappear after two bars.
- **Hear and repeat**: the page plays a bar and you play it back.
- **Your own fill**: one bar in four is empty and yours; it is not graded, only
  whether you are back on 1.

A lesson shows the exercises that suit it, so a hand exercise has fewer.

- **A round** is one bar of count and about 8 bars (12 in the blues lessons).
  Four strokes on the snare start it, and with **Rounds in a row** the next one
  starts by itself after five seconds, so the sticks stay in your hands. It
  stops when nothing is played. **Listen** plays the beat for you first.
- **The grade** weighs every piece the same, and the weakest one more. 80%
  passes. The tempo then goes up, until the lesson's own. Below that you play
  it again, then slower, or only the two beats where it trips (**Hard spot**).
- **What went wrong** is said in one line: the piece and its place in the bar, a
  pad hit instead of another, strokes too many, speeding up or slowing down, a
  foot that comes after the hands, a hi-hat that stayed closed, or loud and
  soft strokes that came out alike.
- **Options**: the click, **Play the rest for me**, **Rounds in a row**,
  **Left-handed**, and the band: the lesson's own, another progression, or the
  one that is in Compose, and its key.
- **My beats**: write a beat on a grid of one to four bars, in sixteenths or
  triplets, listen to it, save it and practise it as any lesson. **Change beat**
  starts from a lesson, when it fits the grid.
- The delay of the kit and of the device is found while you play and taken off:
  nothing to calibrate.
- A lesson learned asks to be played again on later days, further apart each
  time. Everything is kept in this browser.

### Ear

Five exercises, each with three levels:

- **Intervals**: two notes, going **Up**, **Down**, **Together** or **Mixed**.
  Level 1 has the major third, the fifth and the octave; level 3 has all
  twelve. The answer names a song that starts with the interval.
- **Chords**: major and minor; then diminished and augmented; then the
  tetrads 7M, 7, m7 and m7(b5).
- **Degrees**: a I–IV–V–I cadence sets the key, then one chord of the key:
  which degree is it?
- **Note over a chord**: a chord, then one note of its scale over it: which one
  is it? Level 1 has the 1, 3 and 5 over a major or minor triad; level 2 adds
  the 7 and the 9 over 7M and m7; level 3 adds the 11 and the 13 and the
  dominant 7. The answer says what the note feels like over the chord.
- **Play it back**: the cadence, then one to three notes of the key; play them
  back on the guitar through the GP-5 (any octave counts). The page shows the
  notes it hears.

**Key** fixes the key of the cadences, or **Any** changes it each time.
**Play** (or Space) plays the question again, **Next question** (or Enter)
moves on and **Show the answer** gives up. After an answer, click the other
choices to hear them, and the keyboard shows the notes. The score counts the
right answers, the streak and the best streak; the table shows each day's
answers for 60 days.

### Circle of fifths

The twelve major keys around a clock, the relative minors inside and the key
signature at the edge. Click a key, major or minor, to choose it. **Look at**
chooses what the circle shows:

- **Chords of the key**: the lit slice, the six chords of the key (and the
  diminished, five steps clockwise);
- **Dominants**: arrows from each secondary dominant to the chord it resolves
  to (V/V, V/IIm…);
- **Neighbours**: the keys one step each way, and the one note that changes;
- **Signature**: the sharps clockwise, the flats counterclockwise, in order.

Three tabs explain it:

- **This key**: its signature, notes and relative key, its seven chords (click
  to hear one), and three progressions to hear (▶) or loop on the Looper (↻)
  with drums, piano and bass: I–IV–V–I, VIm–IIm–V–I and a walk around the
  circle (in minor: Im–IVm–V–Im, IIm7(b5)–V7–Im and the minor walk). **Open in
  Harmony** opens the key in Compose.
- **Theory**: why the circle works, in six short points.
- **Use it**: nine uses, such as finding a song's chords, transposing,
  secondary dominants, changing key and the pentatonic of the relative minor.
  Each has **Show on the circle**, and some a progression to hear or loop.

## Firmware

Use this page to select a local `.bin`, review its identity/sections and
confirm installation. A bundled Install Frost button is available only when
that site copy includes a firmware download. The installer also accepts the
correct official Valeton image you supply for restoring stock firmware.

<p align="center"><img src="../assets/docs/website-firmware.webp" alt="Firmware page explaining that stock-firmware users can install directly without connecting the editor first" width="760"><br><sub>Install from stock firmware here; this local source copy has no bundled firmware, so it shows the file-based installation path</sub></p>

Follow the [Installation Guide](Installation%20Guide.MD) for backups,
installation, verification and recovery. Keep power/USB connected until the
operation finishes; the progress log reports section writes and restart.

## About

The About page describes Frost, credits the project it builds on and provides
the Ko-fi support link (ko-fi.com/freelender). It does not change pedal data.

### Without internet, and on a tablet

Open the published site once with internet and it is saved on the device: from then on it opens without internet, for
example on a tablet with the GP-5 when the power is out. About shows **Saved on this device** when it is ready. Only the
Community, TONE3000 and the firmware install need internet. A new version is downloaded in the background and opens the
next time you load the page.

**Install on this device**, on the same page (or *Install app* / *Add to home screen* in the browser's menu), puts the
site on the home screen, where it opens in the whole screen.

On a tablet every page fits the screen, lying down or upright. **Only the bars and the neck**, in the Options of a lesson
with a neck, draws it as large as the screen lets it. In Progression training the ideas and rungs step aside while a round plays.

Progressions, training and Looper sessions are saved on each device: a tablet does not show the ones made on the
computer. A Looper session can be taken across as a file (**Save the session…**, then **↓**).

**♪ Tune the sound**, in the Sound card of Devices, on Android only, is for a device that plays the page's sound at the wrong speed, so the
chords come out lower than the screen says. While the page plays, it compares the clock of the sound with the clock of the
device; at the speed of a 44.1 kHz output fed at 48 kHz (91.9%, about one and a half half steps low), or the opposite, it
corrects the notes by itself after some ten seconds, says so and remembers it. The button shows what was measured, plays an
A to compare with the open 5th string and lets you add half steps by ear (**Automatic** undoes that). Only the notes the
page makes are corrected: the tempo, the drums and what you recorded keep the speed of the device.

On Android use Chrome. It lists the GP-5 as a USB input, without its name, and the site takes that one. The site has not
been tried with a GP-5 on an Android device yet. An iPad cannot connect: its browsers have no Web MIDI.

### Diagnostic report

When something does not work as expected, choose **Send a diagnostic** on the
About page (Devices and Pedalboard buttons link to it too). The website reads what it can:
its own version and your browser, the pedal's firmware, status and chain, the
last MIDI messages the pedal received (also from a controller on its USB HOST
port, and what came before the website connected), the controller's setup and
the page's errors. Say what happened and choose **Send**: the report goes to the
Terror Studio server and the page gives you a code (R-XXXXXX) to pass on with
your message. Nothing is sent before you choose Send, and the report holds no
personal data beyond your browser version. Keep the pedal on between the problem and the
report: it keeps the MIDI messages in memory until it is switched off.

## Quick troubleshooting

| Symptom | Action |
|---|---|
| Connect fails | Check desktop browser, data cable, MIDI/SysEx permission and competing editors |
| Controls disabled | Connect the pedal and wait for any current transfer |
| Edits disappear | Use Editor → Save to pedal, or PRESETS → destination → SAVE on the pedal |
| Model conversion rejected | Check that the capture is a supported NAM A2 layout |
| Uploaded cabinet not heard | Select its CAB in IR, enable the block, disable CAB OVERRIDE |
| NO SETLIST on the pedal | Add songs to performance order and Save to pedal |
| Unexpected cached behavior | Hard reload and reconnect |

Storage writes can briefly interrupt sound. Prepare files and settings before
performance; preset/part recall is the performance workflow.

MODEL and CAB storage writes, including renames, retry temporarily refused
flash erase/program requests up to eight attempts with short delays.
Data is read back before committing the new
file. If an upload still reports `program failed at 0x...` or `erase failed`,
keep the full error and firmware version for a bug report. During replacement,
the previous stored copy is retained until the new data and header are verified.


## Publish and deploy this editor

The maintainer's release and GitHub Pages steps are in
[Build Firmware → Publish the initial preview and deploy GitHub Pages](Build%20Firmware.md#10-publish-the-initial-preview-and-deploy-github-pages).
The manual Pages workflow can bundle the single verified release image by
its GitHub tag, enabling **Install Frost**. Selecting a local `.bin` remains
available. Website deployment does not update a connected pedal.
