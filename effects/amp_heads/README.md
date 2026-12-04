# Algorithmic amp heads

Seven original Frost behavioral models with local preamp, tone, power-stage
and supply histories. No NAM/capture files or cabinet processing. Add the
separate IR block after the head. See [controls, intended voices, evidence
and limits](../../docs/User%20Guide.md).

Deluxe, Twin, AC30 Top Boost, JC-120 clean, JCM800 2203 crunch,
Dual Rectifier Modern lead and EVH 5150III 6L6 lead are the starting voices.
These are compact approximations inspired by the named amps, not measured
matches, circuit solvers, manufacturer implementations or endorsements.

Controls: GAIN, BASS, MID, TREBLE, BRIGHT/CUT/PRESENCE, MASTER, LEVEL.
Each instance uses 120 bytes, the whole unchanged 120-byte state union.
All seven types share one relocatable module and need no external workspace.

CHIME CUT uses a bounded high-band blend: CUT 0 leaves the presence path
unchanged, CUT 100 selects its low-pass output. The midpoint retains the
previous default blend. Host transfer sweeps check that further CUT does not
bring treble back through an inverted high-band contribution.

The biased preamp clip is factored around its input, retaining weak signals
without subtracting almost equal float values. The curve and biased clipping
rails are unchanged; each voice caches the bias coefficient at reset.

UK-800, CALI and BROWN retain their two downsampling poles and add two zeros
at the oversampled Nyquist frequency. The symmetric low-pass numerator is
evaluated as a biquad using the same two history floats. Relative to the old
filter this adds less than 0.2 dB attenuation through 4 kHz, about 1.1 dB at
10 kHz, and half an output sample of delay. It reduces fold-back without
raising the 2x processing rate. The clean voices retain their existing filter.
No extra per-slot state, workspace or parameters are introduced. Sound and
real pedal load still require qualification of each candidate build.
