// Interface languages: the language menu and lang/ folder, then the Portuguese table: it translates interface
// text, keeps values in place, and never touches the pedal's own words or the names a user stores.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root = new URL('../../web/', import.meta.url);
const app = await fs.readFile(new URL('app.js', root), 'utf8');
const version = app.match(/export const VERSION = '([^']+)'/)[1];
const { makeTranslator, translate, keepName, languages, holesOf } = await import(new URL(`i18n.js?v=${version}`, root));
const { LANGUAGES } = await import(new URL(`lang/index.js?v=${version}`, root));

// The language menu: English first and needing no file; every other language is one file in lang/ that loads.
assert.equal(LANGUAGES[0].code, 'en');assert.equal(LANGUAGES[0].load, undefined);
assert.deepEqual(languages().map(l => l.code), LANGUAGES.map(l => l.code));
assert.equal(new Set(LANGUAGES.map(l => l.code)).size, LANGUAGES.length);
const TABLES = {};
for (const { code, name, load } of LANGUAGES.slice(1)) {
  assert.ok(name && typeof load === 'function', code);
  const table = (await load()).default;
  assert.ok(table && table.text && table.patterns, `lang/${code}.js exports { text, patterns } as default`);
  TABLES[code] = table;
}
// Any file in lang/ besides index.js is offered in the menu.
for (const file of await fs.readdir(new URL('lang/', root))) if (/\.js$/.test(file) && file !== 'index.js') assert.ok(TABLES[file.replace(/\.js$/, '')], `${file} is not listed in lang/index.js`);
const PT = TABLES['pt-BR'];
const pt = makeTranslator(PT);

// A name the user chose is marked so it is never translated; interface text is unmarked again.
const shown = { dataset: {} };
assert.equal(keepName(shown), shown);assert.equal(shown.dataset.i18nSkip, '');
keepName(shown, false);assert.equal('i18nSkip' in shown.dataset, false);

// Before a language is chosen, nothing is translated.
assert.equal(translate('Connect GP-5'), null);

// Every pattern's translation uses each value it captures, and no value it does not capture (in every language).
for (const [code, table] of Object.entries(TABLES)) for (const [en, out] of Object.entries(table.patterns)) {
  const holes = holesOf(en).length;
  assert.equal(en.replace(/\{(text)?\}/g, '').includes('{'), false, `${code}: only {} and {text} are holes: ${en}`);
  const used = [...out.matchAll(/\{(\d+)\}/g)].map(m => +m[1]);
  assert.ok(holes > 0, `pattern without {}: ${en}`);
  assert.deepEqual([...new Set(used)].sort(), [...Array(holes).keys()], `${code}: ${en} -> ${out}`);
}
for (const [code, table] of Object.entries(TABLES)) for (const [en, out] of Object.entries(table.text)) assert.ok(out.trim(), `${code}: empty translation for ${en}`);

// Exact text, with the spaces around it kept and the spaces inside normalized as the browser shows them.
assert.equal(pt('Connect GP-5'), 'Conectar GP-5');
assert.equal(pt('  Not connected\n'), '  Desconectado\n');
assert.equal(pt('Select a block\n   to edit it.'), 'Selecione um bloco para editar.');

// Values stay in place; a value that is itself interface text is translated too.
assert.equal(pt('Preset 05 loaded.'), 'Preset 05 carregado.');
assert.equal(pt('20 of 60 used'), '20 de 60 usados');
assert.equal(pt('Waiting for "Saving a preset" to finish.'), 'Esperando "Salvando um preset" terminar.');
assert.equal(pt('Preset 07 downloaded with 2 AMP models and 1 cabinet.'), 'Preset 07 baixado com 2 modelos de AMP e 1 gabinete.');
assert.equal(pt('STUDIO / ABOUT & CREDITS'), 'ESTÚDIO / SOBRE E CRÉDITOS');
assert.equal(pt('Slot 3 · Empty · Pedal busy'), 'Bloco 3 · Vazio · Pedal ocupado');
assert.equal(pt('"MY CLEAN" is now preset 04.'), '"MY CLEAN" agora é o preset 04.');
// The most specific pattern wins, whatever the order of the table ("Block {}" also matches this sentence).
assert.equal(pt('Block 1 becomes empty. Like every live edit, this is not saved until you save a preset on the pedal.'),
  'O bloco 1 fica vazio. Como toda edição ao vivo, isso não é salvo até você salvar um preset no pedal.');
assert.equal(pt('Remove MODEL 03?'), 'Remover o MODEL 03?');
assert.equal(pt('Song library · 96 / 3964 song bytes. Connect the pedal to read or save.'), 'Biblioteca de músicas · 96 / 3964 bytes de músicas. Conecte o pedal para ler ou salvar.');

// A name inside a sentence stays as written, even when it is also interface text ("Language" is "Idioma"):
// a preset, model or cabinet called "Language" keeps that name in every message, list and dialog.
assert.equal(pt('Language'), 'Idioma');
assert.equal(pt('"Language" is deleted from the pedal. This cannot be undone unless you have a backup.'), '"Language" é apagado do pedal. Não dá para desfazer, a não ser que você tenha um backup.');
assert.equal(pt('01 · Language (replace)'), '01 · Language (substituir)');
assert.equal(pt('The current sound is saved on the pedal as "Editor".'), 'O som atual é salvo no pedal como "Editor".');
assert.equal(pt('The current sound is saved on the pedal as "Editor", replacing "Language".'), 'O som atual é salvo no pedal como "Editor", substituindo "Language".');
assert.equal(pt('"Presets" is now preset 04.'), '"Presets" agora é o preset 04.');
assert.equal(pt('MODEL 05 — replaces Language'), 'MODEL 05 — substitui Language');
assert.equal(pt('No preset matches "Language".'), 'Nenhum preset corresponde a "Language".');
assert.equal(pt('23 of 23 presets match · click to load'), '23 de 23 presets encontrados · clique para carregar');
// When two patterns match, the reading the table explains best wins, not just the longer fixed text.
const two = makeTranslator({ text: { 'Reading a preset': 'Lendo um preset', 'the preset could not be read': 'não foi possível ler o preset' },
  patterns: { '{text} failed: {text}': '{0} falhou: {1}', '{text} could not be read': 'Não foi possível ler {0}' } });
assert.equal(two('Reading a preset failed: the preset could not be read'), 'Lendo um preset falhou: não foi possível ler o preset');
assert.equal(two('MODEL 03 could not be read'), 'Não foi possível ler MODEL 03');
assert.equal(pt('Downloading a preset failed: the preset could not be read'), 'Baixando um preset falhou: não foi possível ler o preset');
// Every pattern, in every language: a name in any {} hole comes out exactly as written. Each {text} hole
// gets the page's own wording, which is translated.
for (const [code, table] of Object.entries(TABLES)) {
  const tr = makeTranslator(table), name = 'Language', mine = tr(name);
  for (const en of Object.keys(table.patterns)) {
    const sample = en.replace(/\{(text)?\}/g, (_, t) => t ? 'Saving a preset' : name);
    const out = tr(sample) ?? sample;
    assert.equal(out.split(name).length - 1 >= holesOf(en).filter(h => h === 'value').length && !out.includes(mine), true, `${code}: "${sample}" -> "${out}"`);
  }
}

// Text without letters, unknown text and the pedal's own words stay as they are.
for (const keep of ['42', '→', 'Something brand new', 'PRESETS', 'SAVE', 'PRESETS → SAVE', 'DSP LIMIT', 'CHAIN TOO BIG', 'REMOVE AN EFFECT', 'GLOBAL SETTINGS']) assert.equal(pt(keep), null, keep);

// Effect, knob and category names, and the factory preset names, are never translated.
const catalog = JSON.parse(await fs.readFile(new URL('effects.json', root), 'utf8'));
const names = new Set(catalog.categories);
for (const e of Object.values(catalog.effects)) { names.add(e.name); names.add(e.short); for (const p of e.params || []) names.add(p.name); }
const factory = JSON.parse(await fs.readFile(new URL('../../presets/factory.json', import.meta.url), 'utf8'));
JSON.stringify(factory, (k, v) => { if (k === 'name' && typeof v === 'string') names.add(v); return v; });
for (const name of names) if (typeof name === 'string') assert.equal(pt(name), null, `"${name}" belongs to the pedal or the user`);

// The installer log shows one line per element; every line of a refused DSP erase reads in Portuguese.
const flasher = await import(new URL('flasher/gp5flash.js', root));
for (const line of ['The pedal is running the stock firmware; asking it to restart into update mode.',
  'dsp (0x63): erasing, then 49992 bytes in 2632 packets',
  'The pedal stopped acknowledging at the erase of the dsp section (error code 01).',
  'Nothing was written: unplug the pedal and plug it back in, and it runs its current firmware. The pedal refused the erase. ' +
  'If this happens every time, Valeton\'s own updater included, the pedal most likely has the known GP-5 DSP updater fault. ' +
  'It can be fixed with a USB debug adapter: see "DSP updater fault" in the Installation Guide.',
  ...flasher.RECOVERY.split('\n')]) assert.notEqual(pt(line), null, `installer line left in English: ${line}`);
assert.equal(pt('The pedal stopped acknowledging at the erase of the dsp section (error code 01).'),
  'O pedal parou de confirmar no apagamento da seção dsp (código de erro 01).');

console.log(`Version ${version}: ${Object.keys(PT.text).length} texts and ${Object.keys(PT.patterns).length} patterns checked; ${names.size} pedal and preset names left untouched`);
