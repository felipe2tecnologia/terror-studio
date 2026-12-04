# Cabinet IR

The cabinet block provides direct FIR and partitioned FFT kernels. The playable
pedal profile sends its convolution work to the controller through the IR link;
the DSP retains cutoff filters, levels, fades and link validation. See
[Build Firmware](../../docs/Build%20Firmware.md) for the current target profile
and [User Guide](../../docs/User%20Guide.md) for cabinet controls and storage.

LOW CUT and HIGH CUT are two Butterworth state-variable filters. The engine
uses the requested cutoff once its float smoothing recurrence stops advancing.
This makes the active/off boundaries reachable without changing the glide or
its stored state: a value just below 20000 Hz must not keep HIGH CUT active
after the user selects off. Filter history clears when that filter is off.

The DSP link snapshots USB playback before starting another exchange and reads
IR sums only from a completed frame. Its sequential unaligned-payload reader
uses aligned word loads and carries adjacent bytes across words. Payloads are
followed by a frame word, including TAG after USB, so the final aligned read
remains in the RX buffer at every supported slave offset. The frame format,
two-block IR latency and fallback/fade behavior are unchanged.

Host tests cover cutoff slopes, live boundary edits, all payload offsets,
USB snapshots, two IR streams, loss/recovery and coefficient changes. These
are correctness checks; emulator instruction counts and physical pedal timing
are separate evidence.
