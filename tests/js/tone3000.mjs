// TONE3000 client (web/tone3000.js): PKCE, the Select flow's URL and popup callback, tokens and their refresh,
// which tones and models the GP-5 can load, and the names given to downloaded files. No network: fetch is simulated.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root = new URL('../../web/', import.meta.url);
const app = await fs.readFile(new URL('app.js', root), 'utf8');
const version = app.match(/export const VERSION = '([^']+)'/)[1];

// A small browser: storage, location, window events and a popup.
const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() }; };
globalThis.localStorage = store(); globalThis.sessionStorage = store();
globalThis.location = { origin: 'http://localhost:8095', pathname: '/index.html', href: 'http://localhost:8095/index.html' };
const events = new EventTarget();
globalThis.addEventListener = (t, f) => events.addEventListener(t, f);
globalThis.removeEventListener = (t, f) => events.removeEventListener(t, f);
Object.assign(globalThis, { screenX: 0, screenY: 0, outerWidth: 1600, outerHeight: 900 });
const T = await import(new URL(`tone3000.js?v=${version}`, root));

// PKCE: the RFC 7636 example (appendix B).
assert.equal(await T.challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');

// The popup comes back to a small page next to the studio's page.
assert.equal(T.redirectUri({ origin: 'http://localhost:8095', pathname: '/' }), 'http://localhost:8095/t3k-callback.html');
assert.equal(T.redirectUri({ origin: 'https://freelender.github.io', pathname: '/frost-gp5/' }), 'https://freelender.github.io/frost-gp5/t3k-callback.html');
assert.equal(T.redirectUri({ origin: 'https://x.io', pathname: '/a/index.html' }), 'https://x.io/a/t3k-callback.html');

// The Select flow is scoped to what the GP-5 loads: NAM A2 amps, amps with cab and pedals; or IRs.
const url = new URL(T.authorizeUrl({ client: 't3k_pub_x', redirect: 'http://localhost:8095/t3k-callback.html', challenge: 'C', state: 'S', kind: 'amps' }));
assert.equal(url.origin + url.pathname, 'https://www.tone3000.com/api/v1/oauth/authorize');
const p = Object.fromEntries(url.searchParams);
assert.deepEqual({ ...p }, { client_id: 't3k_pub_x', redirect_uri: 'http://localhost:8095/t3k-callback.html', response_type: 'code', code_challenge: 'C', code_challenge_method: 'S256', state: 'S', prompt: 'select_tone', menubar: 'true', preview: 'true', format: 'nam', architecture: '2', gears: 'amp_amp-cab_pedal' });
const ir = Object.fromEntries(new URL(T.authorizeUrl({ client: 'k', redirect: 'r', challenge: 'c', state: 's', kind: 'cabs' })).searchParams);
assert.equal(ir.format, 'ir'); assert.equal(ir.architecture, undefined); assert.equal(ir.gears, undefined);

// Connecting the account only (the studio then browses natively): no prompt, no catalog filters.
const conn = Object.fromEntries(new URL(T.authorizeUrl({ client: 'k', redirect: 'r', challenge: 'c', state: 's', kind: 'amps', connect: true })).searchParams);
assert.deepEqual(Object.keys(conn).sort(), ['client_id', 'code_challenge', 'code_challenge_method', 'redirect_uri', 'response_type', 'state']);

// The site ships only the publishable key, never a secret one (t3k_cs_…).
assert.match(T.CLIENT_ID, /^(t3k_pub_[\w-]+)?$/, 'only a publishable key belongs in the site');
assert.equal(T.clientId(), T.CLIENT_ID);
localStorage.setItem('frost.t3k.key', 't3k_pub_test');
assert.equal(T.clientId(), 't3k_pub_test');
// A blocked popup is reported, not ignored.
await assert.rejects(T.selectTone('amps', { open: () => null }), e => e.code === 'popup_blocked');

// The whole Select flow: popup opened at once, pointed at TONE3000, callback relayed, code exchanged for tokens.
const calls = [];
globalThis.fetch = async (u, init = {}) => {
  const href = String(u), body = init.body ? Object.fromEntries(new URLSearchParams(String(init.body))) : null;
  calls.push({ href, body, auth: init.headers?.Authorization });
  const ok = (data, status = 200) => ({ ok: status < 400, status, json: async () => data, blob: async () => new Blob([JSON.stringify(data)]) });
  if (href.endsWith('/api/v1/oauth/token')) {
    if (body.grant_type === 'authorization_code') return ok({ access_token: 'A1', refresh_token: 'R1', expires_in: 3600 });
    if (body.grant_type === 'refresh_token') return body.refresh_token === 'R1' ? ok({ access_token: 'A2', expires_in: 3600 }) : ok({ error: 'invalid_grant' }, 400);
  }
  if (href.includes('/api/v1/tones/42')) return ok({ id: 42, title: 'Plexi 1968', format: 'nam', gear: 'amp', a2_models_count: 2, user: { username: 'ampguy', display_name: null } });
  if (href.includes('/api/v1/models?')) return ok({ data: [{ id: 1, name: 'Gain 3', architecture_version: '2', model_url: 'https://www.tone3000.com/api/v1/models/1/download?x=1' }, { id: 2, name: 'Gain 7', architecture_version: '1', model_url: 'https://www.tone3000.com/m/2' }] });
  if (href.includes('/api/v1/tones/favorited')) return ok({ data: [{ format: 'nam', a2_models_count: 1 }, { format: 'nam', a2_models_count: 0 }, { format: 'ir' }, { format: 'aida-x' }] });
  if (href.includes('/api/v1/models/1/download')) return init.headers?.Authorization ? ok({ nam: true }) : ok({}, 401);
  return ok({}, 404);
};
const popup = { closed: false, location: {}, close() { this.closed = true; } };
const flow = T.selectTone('amps', { open: (u, name, features) => { assert.equal(u, 'about:blank'); assert.match(features, /popup=yes/); return popup; } });
await new Promise(r => setTimeout(r, 20));
const authorize = new URL(popup.location.href), pkce = JSON.parse(sessionStorage.getItem('frost.t3k.pkce'));
assert.equal(authorize.searchParams.get('state'), pkce.state);
assert.equal(authorize.searchParams.get('code_challenge'), await T.challengeOf(pkce.verifier));
// A message from another origin or with another state is not trusted.
const relay = (data, origin = location.origin) => { const e = new Event('message'); e.data = data; e.origin = origin; events.dispatchEvent(e); };
relay({ type: 't3k_callback', code: 'C', state: pkce.state, tone_id: '42' }, 'https://evil.example');
relay({ type: 't3k_callback', code: 'C', state: pkce.state, tone_id: '42' });
const picked = await flow;
assert.deepEqual(picked, { toneId: '42', canceled: false });
assert.equal(popup.closed, true);
const exchange = calls.find(c => c.body?.grant_type === 'authorization_code');
assert.deepEqual(exchange.body, { grant_type: 'authorization_code', code: 'C', code_verifier: pkce.verifier, redirect_uri: 'http://localhost:8095/t3k-callback.html', client_id: 't3k_pub_test' });
assert.equal(T.connected(), true); assert.equal(T.tokens().access_token, 'A1');

// A wrong state is refused.
const p2 = { closed: false, location: {}, close() { this.closed = true; } };
const bad = T.selectTone('amps', { open: () => p2 }); await new Promise(r => setTimeout(r, 20));
relay({ type: 't3k_callback', code: 'C', state: 'other', tone_id: '42' });
await assert.rejects(bad, e => e.code === 'state_mismatch');
// Closing the TONE3000 window without choosing ends the wait.
const p3 = { closed: false, location: {}, close() {} };
const closed = T.selectTone('cabs', { open: () => p3 }); await new Promise(r => setTimeout(r, 20)); p3.closed = true;
assert.deepEqual(await closed, { canceled: true, closed: true });

// Embedded in the studio: the catalog loads in the page's frame, no window is opened, and the same callback answers.
const frame = { src: '' };
const embedded = T.selectTone('cabs', { frame, open: () => assert.fail('no window when embedded') });
await new Promise(r => setTimeout(r, 20));
assert.match(frame.src, /^https:\/\/www\.tone3000\.com\/api\/v1\/oauth\/authorize\?.*format=ir/);
relay({ type: 't3k_callback', code: 'C2', state: JSON.parse(sessionStorage.getItem('frost.t3k.pkce')).state, tone_id: '77' });
assert.deepEqual(await embedded, { toneId: '77', canceled: false });
// Closing the panel (the abort signal) ends the wait without a result.
const ctl = new AbortController(), stopped = T.selectTone('amps', { frame: { src: '' }, signal: ctl.signal });
ctl.abort();
assert.deepEqual(await stopped, { canceled: true, closed: true });

// API calls carry the Bearer token; the tone and only its A2 models; downloads named after tone and model.
const tone = await T.getTone(42);
assert.match(calls.at(-1).href, /\/api\/v1\/tones\/42\?architecture=2$/); assert.equal(calls.at(-1).auth, 'Bearer A1');
const models = await T.compatibleModels(tone);
assert.deepEqual(models.map(m => m.name), ['Gain 3']);
assert.match(calls.at(-1).href, /tone_id=42/); assert.match(calls.at(-1).href, /architecture=2/);
const file = await T.download(models[0], tone);
assert.equal(file.name, 'Plexi 1968 Gain 3.nam'); assert.equal(calls.at(-1).href, 'https://www.tone3000.com/api/v1/models/1/download?x=1');
// Only tones the GP-5 can use appear in the lists.
assert.equal((await T.library('favorited', 'amps')).length, 1);
assert.equal((await T.library('favorited', 'cabs')).length, 1);
await T.library('trending', 'amps', 'amp-cab').catch(() => {});
assert.match(calls.at(-1).href, /\/api\/v1\/tones\/trending\?gear=amp-cab$/);

// An access token near its expiry is refreshed first (the refresh token is kept when none comes back).
localStorage.setItem('frost.t3k.tokens', JSON.stringify({ ...T.tokens(), expires_at: Date.now() + 10000 }));
await T.getTone(42);
assert.equal(calls.at(-1).auth, 'Bearer A2'); assert.equal(T.tokens().refresh_token, 'R1');
// A refused refresh ends the session.
localStorage.setItem('frost.t3k.tokens', JSON.stringify({ access_token: 'X', refresh_token: 'BAD', expires_at: 0 }));
await assert.rejects(T.getTone(42), e => e.code === 'not_connected');
assert.equal(T.connected(), false);

// Names for the pedal: 15 printable ASCII characters, accents removed.
assert.equal(T.pedalName({ title: 'Plexi 1968' }, { name: 'Gain 3' }, true), 'PLEXI 1968 GAIN');
assert.equal(T.pedalName({ title: 'Ação Crunch' }, { name: 'x' }, false), 'ACAO CRUNCH');
assert.equal(T.pedalName({ title: '' }, { name: '' }, false), 'TONE3000');
assert.equal(T.creatorName({ username: 'ampguy', display_name: null }), '@ampguy');
assert.equal(T.creatorName({ username: 'x', display_name: 'Amp Guy' }), 'Amp Guy');
assert.equal(T.fits({ format: 'nam', a2_models_count: 0 }, 'amps'), false);
assert.equal(T.fits({ format: 'ir' }, 'cabs'), true);

console.log('TONE3000: PKCE, Select flow and callback, tokens and refresh, compatible tones and models, downloads and names checked');
