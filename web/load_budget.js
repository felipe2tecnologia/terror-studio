// The DSP load estimate as the pedal adds it up before it accepts a chain (engine/load_budget.h; tests/js/load_budget.mjs
// keeps the two equal). The editor shows the room left and greys out the effects the pedal would refuse (DSP LIMIT),
// so a block that does not fit is never tried.
export const BASE = 20000, BUDGET = 250000, STEREO = 2100, NAM_PAIR = 38300, DEADLINE = 278494;
// Cycles per 64-sample block of each effect type (frost_load_cost), and SPACE by its MODE (frost_load_rv6_mode).
export const COST = [
  3700, 8200, 6200, 23900, 10800, 23100, 22600, 22500, 70200, 33300, 40600, 37900,
  27300, 56700, 40400, 43600, 41700, 32000, 55000, 63500, 65600, 18300, 24000, 28800,
  29900, 41900, 33500, 12200, 145500, 12200, 22200, 38600, 35800, 88700, 57400, 32400,
  28300, 12800, 12100, 21700, 15200, 29600, 52700, 42200, 45800, 53800, 55900, 53100,
  54500, 81700, 81700, 81700, 32900, 13100, 9700, 18700, 36100, 8800, 16200, 29700,
  40100, 81000,
  31500, 45900, 43800, 50600,   // 62..65 YELLOW MEGA SAW BLAST (Frost #18)
  25300,                        // 66 BASS (measured on the pedal by aLeX, Frost #21)
  95000,                        // 67 EPITCH (ENVPITCH): an estimate (POG's upper head) until measured on the pedal
];
export const RV6_MODE = [61400, 63500, 81600, 97000, 106200];
export const NAM = 33, RV6 = 19, EMPTY = 255;
/** A native amp head (engine/stereo.h frost_type_is_head): FROST_DELUXE..FROST_5150 and FROST_SL100. */
export const isHead = t => (t >= 45 && t <= 51) || t === 61;
/** types[6] (255 = empty), modes[6]: SPACE's MODE per block (undefined: its usual cost). */
export function estimate(types, modes = []) {
  let sum = BASE, amps = 0, nams = 0;
  types.forEach((t, i) => {
    if (!(t >= 0 && t < COST.length)) return;
    sum += t === RV6 && modes[i] >= 0 && modes[i] < 5 ? RV6_MODE[modes[i]] : COST[t];
    amps += t === NAM || isHead(t); nams += t === NAM;
  });
  if (amps >= 2) sum += STEREO;
  if (nams >= 2) sum += NAM_PAIR;
  return sum;
}
export const fits = (types, modes) => estimate(types, modes) <= BUDGET;
/** The types with effect t in block s (the chain the pedal would check if t were loaded there). */
export const withType = (types, s, t) => types.map((x, i) => (i === s ? t : x));
