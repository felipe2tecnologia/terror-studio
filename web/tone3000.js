// TONE3000 client (https://www.tone3000.com/api): the TONE3000 catalog of NAM captures and IRs inside the studio.
// The user picks a tone in TONE3000's own Select flow (OAuth 2.0 + PKCE, in a popup so the pedal stays connected), the
// app reads that tone and its models, and the chosen file goes straight into the NAMs & IRs import. Only what a free,
// open-source app may use: the prompt flows and the bounded lists (favorited, downloaded, created, trending, latest).
// No secret is involved: CLIENT_ID is the publishable key (t3k_pub_…), made to ship in client code.

/** The publishable key from tone3000.com → Settings → API Keys. Empty: the integration explains it is not set up.
 *  localStorage 'frost.t3k.key' overrides it, to try a key before it is committed. */
export const CLIENT_ID = '';
export const API = 'https://www.tone3000.com';
const TOKENS = 'frost.t3k.tokens', PKCE = 'frost.t3k.pkce', CHANNEL = 'frost_t3k';

export function clientId() {
  let own = ''; try { own = localStorage.getItem('frost.t3k.key') || ''; } catch { /* private mode */ }
  return (own || CLIENT_ID).trim();
}
/** Where TONE3000 sends the popup back: a tiny page next to this one that relays the result and closes. Loopback
 *  addresses (localhost) are always accepted; the published site's address is registered on the key. */
export const redirectUri = (loc = location) => new URL('t3k-callback.html', loc.origin + loc.pathname.replace(/[^/]*$/, '')).href;

export class T3kError extends Error {
  constructor(code, status = 0) { super(code); this.code = code; this.status = status; }
}

// ---- PKCE (RFC 7636, S256) ----
export const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function challengeOf(verifier) {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}
const random = n => b64url(crypto.getRandomValues(new Uint8Array(n)));

/** The authorize URL of the Select flow, scoped to what the GP-5 can load. kind: 'amps' (NAM A2 amps, amps with
 *  cab, pedals) or 'cabs' (IRs). */
export function authorizeUrl({ client, redirect, challenge, state, kind, preview = true, connect = false }) {
  const u = new URL('/api/v1/oauth/authorize', API), p = u.searchParams;
  p.set('client_id', client); p.set('redirect_uri', redirect); p.set('response_type', 'code');
  p.set('code_challenge', challenge); p.set('code_challenge_method', 'S256'); p.set('state', state);
  if (connect) return u.href;                                   // only connect the account: the studio browses natively
  p.set('prompt', 'select_tone'); p.set('menubar', 'true');
  if (preview) p.set('preview', 'true');
  if (kind === 'cabs') p.set('format', 'ir');
  else { p.set('format', 'nam'); p.set('architecture', '2'); p.set('gears', 'amp_amp-cab_pedal'); }
  return u.href;
}

// ---- tokens ----
const read = (store, key) => { try { return JSON.parse(store.getItem(key) || 'null'); } catch { return null; } };
export const tokens = () => read(localStorage, TOKENS);
const keep = t => { try { localStorage.setItem(TOKENS, JSON.stringify(t)); } catch { /* private mode: this tab only */ } };
export function disconnect() { try { localStorage.removeItem(TOKENS); } catch { /* nothing kept */ } }
export const connected = () => !!tokens();
const fromResponse = d => ({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + (Number(d.expires_in) || 3600) * 1000 });

async function tokenCall(body) {
  const res = await fetch(new URL('/api/v1/oauth/token', API), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new T3kError(data.error || 'token_failed', res.status);
  return fromResponse(data);
}

// ---- the Select flow: embedded in the page (an iframe the view provides), or in a popup ----
/** frame: an <iframe> already on the page, where TONE3000's catalog opens inside the studio. Without it, a popup is
 *  opened synchronously (inside the click, so it is never blocked). signal (AbortSignal) ends the wait.
 *  Resolves with { toneId, canceled } once the user picks or closes; rejects with T3kError. */
export function selectTone(kind, { frame = null, signal = null, connect = false, open = (url, name, features) => window.open(url, name, features) } = {}) {
  const client = clientId();
  if (!client) return Promise.reject(new T3kError('not_configured'));
  let popup = null;
  if (!frame) {
    const w = 520, h = 760, left = Math.round(screenX + (outerWidth - w) / 2), top = Math.round(screenY + (outerHeight - h) / 2);
    popup = open('about:blank', 't3k_select', `popup=yes,width=${w},height=${h},left=${left},top=${top}`);
    if (!popup) return Promise.reject(new T3kError('popup_blocked'));
  }
  return new Promise((resolve, reject) => {
    const verifier = random(32), state = random(16), redirect = redirectUri();
    try { sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state, redirect })); } catch { /* kept in memory below */ }
    let done = false;
    const bc = 'BroadcastChannel' in globalThis ? new BroadcastChannel(CHANNEL) : null;
    const finish = () => { done = true; removeEventListener('message', onMessage); bc?.close(); clearInterval(watch); signal?.removeEventListener('abort', onAbort); };
    const onAbort = () => { if (done) return; finish(); try { popup?.close(); } catch { /* gone */ } resolve({ canceled: true, closed: true }); };
    signal?.addEventListener('abort', onAbort);
    const onMessage = async e => {
      const m = e.data;
      if (done || m?.type !== 't3k_callback' || (e.origin && e.origin !== location.origin)) return;
      finish();
      try { if (popup && !popup.closed) popup.close(); } catch { /* already gone */ }
      if (m.state !== state) return reject(new T3kError('state_mismatch'));
      if (m.canceled && !m.code) return resolve({ canceled: true });
      if (m.error) return reject(new T3kError(m.error));
      if (!m.code) return reject(new T3kError('missing_code'));
      try {
        keep(await tokenCall({ grant_type: 'authorization_code', code: m.code, code_verifier: verifier, redirect_uri: redirect, client_id: client }));
        resolve({ toneId: m.tone_id || null, canceled: !!m.canceled || !m.tone_id });
      } catch (err) { reject(err); }
    };
    addEventListener('message', onMessage);
    if (bc) bc.onmessage = onMessage;
    const watch = popup ? setInterval(() => { if (!done && popup.closed) { finish(); resolve({ canceled: true, closed: true }); } }, 600) : null;
    challengeOf(verifier).then(challenge => {
      if (done) return;
      const url = authorizeUrl({ client, redirect, challenge, state, kind, connect });
      try { if (frame) frame.src = url; else popup.location.href = url; }
      catch { finish(); reject(new T3kError('popup_blocked')); }
    });
  });
}

// ---- the API, with a refresh before expiry and one retry on 401 ----
let refreshing = null;
async function accessToken(force = false) {
  const t = tokens();
  if (!t) throw new T3kError('not_connected');
  if (!force && Date.now() < t.expires_at - 60000) return t.access_token;
  refreshing ??= tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: clientId() })
    .then(n => { keep({ ...n, refresh_token: n.refresh_token || t.refresh_token }); return n; })
    .catch(err => { if (err.status === 400 || err.status === 401) disconnect(); throw err.status === 400 || err.status === 401 ? new T3kError('not_connected') : err; })
    .finally(() => { refreshing = null; });
  return (await refreshing).access_token;
}
export async function call(path, init = {}) {
  const go = token => fetch(new URL(path, API), { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  let res = await go(await accessToken());
  if (res.status === 401) res = await go(await accessToken(true));
  if (res.status === 429) throw new T3kError('rate_limited', 429);
  if (!res.ok) throw new T3kError('request_failed', res.status);
  return res;
}
const json = async path => (await call(path)).json();

export const getTone = id => json(`/api/v1/tones/${encodeURIComponent(id)}?architecture=2`);
/** The tone's models the GP-5 can load: A2 NAM captures, or IRs. */
export async function compatibleModels(tone) {
  const qs = new URLSearchParams({ tone_id: String(tone.id), page_size: '100' });
  if (tone.format === 'nam') qs.set('architecture', '2');
  const page = await json(`/api/v1/models?${qs}`);
  return (page.data || []).filter(m => tone.format === 'ir' || String(m.architecture_version) === '2');
}
/** Bounded lists allowed to free integrations, keeping only tones the GP-5 can load. */
/** Connect the TONE3000 account once (a small window; quick when already signed in there). The studio then browses
 *  natively with the bounded lists. Resolves { connected }. */
export const connectAccount = opts => selectTone('amps', { ...opts, connect: true }).then(r => ({ connected: connected(), canceled: r.canceled && !connected() }));
export async function library(which, kind, gear = '') {
  const path = which === 'trending' ? `/api/v1/tones/trending${gear ? '?gear=' + encodeURIComponent(gear) : ''}` : which === 'latest' ? '/api/v1/tones/latest' : `/api/v1/tones/${which}?page_size=25`;
  const d = await json(path);
  return (d.data || []).filter(t => fits(t, kind));
}
/** A tone the GP-5 can use for this kind: IR tones for cabinets, tones with A2 NAM models for amp models. */
export const fits = (tone, kind) => kind === 'cabs' ? tone?.format === 'ir' : tone?.format === 'nam' && (tone.a2_models_count ?? 0) > 0;
/** Download a model file (Bearer auth) as a File, named after the tone and the model. */
export async function download(model, tone) {
  const res = await call(new URL(model.model_url).pathname + new URL(model.model_url).search);
  const ext = tone.format === 'ir' ? '.wav' : '.nam';
  return new File([await res.blob()], fileName(tone, model) + ext);
}
export const fileName = (tone, model) => [tone.title, model.name].filter(Boolean).join(' ').replace(/[^\w .()+-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'tone3000';
/** A name for the pedal (15 printable ASCII characters): the tone's title, plus the model's when the tone has several. */
export function pedalName(tone, model, several) {
  const ascii = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '').trim();
  const t = ascii(tone.title), m = ascii(model.name);
  const both = several && m && m.toLowerCase() !== t.toLowerCase() ? `${t} ${m}` : t || m;
  return both.toUpperCase().slice(0, 15).trim() || 'TONE3000';
}

export const GEAR = { amp: 'Amp head', 'amp-cab': 'Amp + Cab', 'full-rig': 'Amp + Cab', pedal: 'Pedal', outboard: 'Outboard', cab: 'Cabinet', space: 'Space', experimental: 'Experimental', ir: 'Impulse response' };
export const FORMAT = { nam: 'NAM', ir: 'IR', 'aida-x': 'AIDA-X', 'aa-snapshot': 'Snapshot', proteus: 'Proteus' };
export const LICENSE = { t3k: 'TONE3000 license', 'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA', 'cc-by-nc': 'CC BY-NC', 'cc-by-nc-sa': 'CC BY-NC-SA', 'cc-by-nd': 'CC BY-ND', 'cc-by-nc-nd': 'CC BY-NC-ND', cco: 'CC0', cc0: 'CC0' };
/** The creator's name as TONE3000 shows it: the display name for verified creators, else @username. */
export const creatorName = u => u?.display_name || (u?.username ? '@' + u.username : 'TONE3000');
