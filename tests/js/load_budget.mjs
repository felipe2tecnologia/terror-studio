// The website's DSP estimate (web/load_budget.js) equals the pedal's (engine/load_budget.h, engine/metadata.h).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../web/load_budget.js';
const src = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const h = src('engine/load_budget.h'), meta = src('engine/metadata.h');
const define = name => Number(h.match(new RegExp(`#define ${name} (\\d+)u`))[1]);
const table = name => h.match(new RegExp(`${name}\\[[^\\]]*\\][^=]*=\\{([^}]*)\\}`))[1].split(',').map(x => x.trim()).filter(Boolean).map(Number);
assert.deepEqual(L.COST, table('frost_load_cost'), 'cost per effect type');
assert.deepEqual(L.RV6_MODE, table('frost_load_rv6_mode'), 'SPACE by MODE');
assert.deepEqual(L.FCM_QUALITY, table('frost_load_fcm_quality'), 'NAM by QUALITY');
assert.equal(L.BASE, define('FROST_LOAD_BASE_CYCLES')); assert.equal(L.BUDGET, define('FROST_LOAD_BUDGET_DEFAULT'));
assert.equal(L.STEREO, define('FROST_LOAD_STEREO_CYCLES')); assert.equal(L.NAM_PAIR, define('FROST_LOAD_NAM_PAIR_CYCLES'));
const names = meta.match(/enum\s*\{([\s\S]*?)\}/)[1].split(',').map(x => x.trim().split('=')[0].trim()).filter(Boolean);
const id = n => names.indexOf(n);
assert.equal(L.COST.length, id('FROST_EFFECTS'));
assert.equal(L.NAM, id('FROST_FCM')); assert.equal(L.RV6, id('FROST_RV6'));
for (let t = 0; t < L.COST.length; t++) assert.equal(L.isHead(t), (t >= id('FROST_DELUXE') && t <= id('FROST_5150')) || t === id('FROST_SL100'), `head ${t}`);
// The cases measured on the pedal (2026-11-29): two NAM take one light effect, not a delay; one NAM keeps its room.
const E = 255, chain = (...t) => [...t, ...Array(9 - t.length).fill(E)];
for (const light of [1, 57, 27, 29]) assert.ok(L.fits(chain(light, 33, 33)), `two NAM + ${light}`);
for (const heavy of [5, 17, 60, 19, 8]) assert.ok(!L.fits(chain(33, 33, heavy)), `two NAM + ${heavy}`);
assert.ok(!L.fits(chain(1, 33, 33, 57)));
assert.ok(L.fits(chain(1, 33, 5, 19)));
assert.ok(L.fits(chain(45, 47, 5, 19)));
assert.equal(L.estimate(chain(19), [2]), L.BASE + L.RV6_MODE[2]);
assert.equal(L.estimate(chain(33), [1]), L.BASE + L.FCM_QUALITY[1]);   // NAM LITE
assert.equal(L.modeParam(33), 6); assert.equal(L.modeParam(19), 3); assert.equal(L.modeParam(17), -1);
console.log('DSP estimate: the website adds it up as the pedal does (costs, SPACE modes, pair and NAM margins).');
