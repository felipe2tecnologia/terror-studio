// The electronic drum kit over MIDI (a USB kit such as the TDX-18, which shows up as "DDRUM"): asking for MIDI, finding
// the kit among the inputs and passing on each stroke. The GP-5 and the foot controller are MIDI inputs too: never the kit.
export const NOT_DRUMS = /GP-5|Open FW|OpenGP5|Chocolate|M-VAVE|FootCtrl/i, DRUMS = /DDRUM|TDX|drum|Tama|Mapex|Alesis|Roland|Yamaha|EFNOTE/i;

/** The kit among MIDI inputs: the one chosen before, one with a drum kit's name, else any that is not a pedal of ours. */
export const pickKit = (list, chosen) => list.find(i => i.id === chosen) || list.find(i => DRUMS.test(i.name) && !NOT_DRUMS.test(i.name)) || list.find(i => !NOT_DRUMS.test(i.name)) || null;

export class KitInput {
  /** onHit(note, velocity, stamp (ms, the page's clock)); onChange() when a kit is plugged in or out. */
  constructor({ onHit, onChange }) {
    this.onChange = onChange; this.access = null; this.port = null; this.on = false; this.chosen = '';
    this.heard = e => { const [st, note, vel] = e.data || []; if ((st & 0xf0) === 0x90 && vel) onHit(note, vel, e.timeStamp); };
  }
  /** -> 'ok', 'later' (not allowed yet; ask false: the browser would have to ask), 'denied' or 'none' (no MIDI here). */
  async connect(ask = true) {
    if (!this.access) {
      if (!navigator.requestMIDIAccess) return 'none';
      if (!ask) try { const p = await navigator.permissions?.query({ name: 'midi' }); if (p?.state !== 'granted') return 'later'; } catch { return 'later'; }
      try { this.access = await navigator.requestMIDIAccess(); } catch { return 'denied'; }
      this.access.addEventListener('statechange', () => { this.attach(); this.onChange?.(); });
    }
    this.attach(); return 'ok';
  }
  list() { return this.access ? [...this.access.inputs.values()].filter(i => i.state !== 'disconnected') : []; }
  use(id) { this.chosen = id; this.attach(); }
  /** Heard only while the page that uses it is shown. */
  listen(on) { this.on = on; this.attach(); }
  attach() {
    const port = this.on ? pickKit(this.list(), this.chosen) : null; if (port === this.port) return;
    this.port?.removeEventListener('midimessage', this.heard); this.port = port; port?.addEventListener('midimessage', this.heard);
  }
}
