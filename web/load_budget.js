// The DSP load estimate as the pedal adds it up before it accepts a chain (engine/load_budget.h; tests/js/load_budget.mjs
// keeps the two equal). The editor shows the room left and greys out the effects the pedal would refuse (DSP LIMIT),
// so a block that does not fit is never tried. Frost 0.2.0: nine blocks, a lower budget and a table that tracks the
// measured load; NAM costs by its QUALITY (2X or LITE) and SPACE by its MODE.
export const BASE = 19000, BUDGET = 230000, STEREO = 2100, NAM_PAIR = 38300, DEADLINE = 278494;
// Cycles per 64-sample block of each effect type (frost_load_cost), SPACE by its MODE (frost_load_rv6_mode) and NAM by
// its QUALITY (frost_load_fcm_quality).
export const COST = [
  3700, 8200, 6200, 23900, 10800, 23100, 17100, 22500, 66900, 22300, 41200, 39300,
  27300, 38800, 42200, 37200, 35600, 20100, 43900, 42300, 68700, 18300, 29000, 28800,
  29900, 41900, 33500, 12200, 145500, 12200, 22200, 28600, 17400, 78000, 57400, 32400,
  28300, 12800, 12100, 21700, 15200, 29600, 28200, 42200, 45800, 39200, 37800, 37800,
  37600, 56500, 56500, 56500, 32900, 13100, 9700, 18700, 36100, 7900, 16200, 29700,
  28300, 81000,
  31500, 37700, 32200, 43900,   // 62..65 YELLOW MEGA SAW BLAST
  25300,                        // 66 BASS
  13200,                        // 67 WAH (Frost 0.2.0)
  95000,                        // 68 EPITCH (ENVPITCH, 67 before WAH): an estimate until measured on the pedal
];
export const RV6_MODE = [40800, 42300, 53200, 68300, 91800];
export const FCM_QUALITY = [78000, 39700];
export const NAM = 33, RV6 = 19, EMPTY = 255;
/** The parameter whose value changes a block's cost (frost_load_mode_param): SPACE MODE (3), NAM QUALITY (6). */
export const modeParam = t => (t === RV6 ? 3 : t === NAM ? 6 : -1);
/** A native amp head (engine/stereo.h frost_type_is_head): FROST_DELUXE..FROST_5150 and FROST_SL100. */
export const isHead = t => (t >= 45 && t <= 51) || t === 61;
/** types (255 = empty), modes: SPACE's MODE / NAM's QUALITY per block (undefined: the table's usual cost). */
export function estimate(types, modes = []) {
  let sum = BASE, amps = 0, nams = 0;
  types.forEach((t, i) => {
    if (!(t >= 0 && t < COST.length)) return;
    const m = modes[i];
    sum += t === RV6 && m >= 0 && m < 5 ? RV6_MODE[m] : t === NAM && m >= 0 && m < 2 ? FCM_QUALITY[m] : COST[t];
    amps += t === NAM || isHead(t); nams += t === NAM;
  });
  if (amps >= 2) sum += STEREO;
  if (nams >= 2) sum += NAM_PAIR;
  return sum;
}
export const fits = (types, modes) => estimate(types, modes) <= BUDGET;
/** The types with effect t in block s (the chain the pedal would check if t were loaded there). */
export const withType = (types, s, t) => types.map((x, i) => (i === s ? t : x));
