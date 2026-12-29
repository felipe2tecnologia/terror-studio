# Frost website source

The user-facing guide is [Website Guide](../docs/Website%20Guide.md).
Serve this directory over localhost or HTTPS; opening index.html as a file
does not provide a supported Web MIDI connection.

| Files | Responsibility |
|---|---|
| index.html, style.css | Page structure and approved Frost appearance |
| app.js | Navigation, connection state and serialized transfers |
| model_library.js | Combined model/IR routing, file detection, search and explicit block selection |
| live.js | Six-slot live chain, effect inspector and preset recall/status |
| pedal.js, store.js | USB-MIDI transport and packed pedal storage |
| setlist.js, setlist_view.js | Song library, performance order and browser drafts |
| ir.js | WAV cabinet import and conversion |
| convert_worker.js, converter/ | Browser-local capture conversion |
| firmware.js, flasher/ | Image recognition and USB firmware installation |
| sw.js, offline.js, app.webmanifest | The published site kept on the device, to open without internet; tools/prepare_pages.mjs writes the list of files |
| fit.js | The neck and the keyboard drawn to fill their box, whatever the screen |
| start.js, start_view.js, start.css | Home: five things to do, one step at a time; the progressions, the boxes, the notes to land on and the grooves; the screen |
| places.js | The places of the menu, which page belongs to each, the lessons and the cards of each instrument |
| frame.js, frame.css | What stays around every page: the menu, the instrument, the Loop button, the lights of what is connected; the layout of the pages |
| learn_view.js | The cards of Learn |
| study_view.js | The lessons that are not on the neck: Timing, Drums, Ear, Circle of fifths |
| regions.js, regions_view.js | The neck in regions, a lesson of Learn: the boxes of the pentatonic, what fits inside them, the ways between them and the steps of the study; the screen |
| audio_speed.js | The speed at which the device really plays the sound, measured against its own clock, and the correction of the notes (Android only) |
| groove_lessons.js, groove.js, drums_view.js, beat_editor.js | The drum lessons: the beats by tracks; the exercises, the grading, what comes next and today's practice; the screen; the grid for beats of one's own |
| kit_input.js | The electronic drum kit over MIDI |
| guitar_input.js | Which audio input is the guitar, on a computer and on Android |
| sim.js | Demo pedal; no real device writes |
| effects.json | Generated effect/control catalog |

After changing effect metadata, regenerate effects.json with
`python tools/export_effects.py` from the repository root. After changing
shared JavaScript, keep entry/import cache versions aligned. Browser tests
under tests/js/ check the storage, conversion and flasher behavior.

Documentation images in assets/docs/ are optimized browser screenshots of the
current source. Populated examples use a local documentation fixture with
synthetic names; the normal demo still has no storage. Keep original captures,
fixtures and image-processing tools outside Frost, and update screenshot
captions when a workflow changes. Never use private captures or pedal data.

No firmware, capture or cabinet file is bundled in this directory. The
firmware manifest's file field stays empty for separate beta delivery. The
uploader recognizes registered release hashes after package validation;
custom source builds can have different hashes and identification strings.

The GitHub Pages workflow is manual. Publishing this directory does not
publish the rest of the repository, build output or private assets.
