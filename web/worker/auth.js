// Founder sign-in: personal passcodes (PBKDF2-SHA256 hashes), a signed 30-day session cookie,
// and rate limiting. Temporary passcodes come from the FOUNDER_INIT secret and must be changed on first sign-in.

const COOKIE = 'adt_s';
const MAX_AGE = 30 * 24 * 3600;
const ITER = 10000; // passcodes are long; this keeps each check inside the Workers CPU budget
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

async function pbkdf2(pass, salt, iter = ITER) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}
export async function hashPasscode(pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64u(salt)}$${b64u(await pbkdf2(pass, salt))}`;
}
async function verifyPasscode(pass, stored) {
  const [kind, iter, salt, hash] = String(stored || '').split('$');
  if (kind !== 'pbkdf2' || !salt || !hash) return false;
  const got = await pbkdf2(pass, unb64u(salt), Number(iter));
  const want = unb64u(hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

async function hmac(env, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
async function makeCookie(env, email, secure) {
  const payload = b64u(enc.encode(JSON.stringify({ e: email, x: Math.floor(Date.now() / 1000) + MAX_AGE })));
  return `${COOKIE}=${payload}.${await hmac(env, payload)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure ? '; Secure' : ''}`;
}
const clearCookie = (secure) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;

/** Email from a valid session cookie, or null. */
export async function sessionEmail(request, env) {
  if (!env.SESSION_SECRET) return null;
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return null;
  const [payload, sig] = m[1].split('.');
  if (!payload || !sig || (await hmac(env, payload)) !== sig) return null;
  try {
    const { e, x } = JSON.parse(new TextDecoder().decode(unb64u(payload)));
    return x > Date.now() / 1000 ? String(e).toLowerCase() : null;
  } catch { return null; }
}

const allowed = (env) => String(env.FOUNDER_EMAILS || '').toLowerCase().split(',').map((e) => e.trim()).filter(Boolean);
function initHashes(env) { try { return JSON.parse(env.FOUNDER_INIT || '{}'); } catch { return {}; } }
async function storedHash(env, email) {
  const row = await env.DB.prepare('SELECT hash FROM founder_auth WHERE email = ?1').bind(email).first();
  return row ? { hash: row.hash, temporary: false } : { hash: initHashes(env)[email], temporary: true };
}

async function limited(env, key) {
  const now = Math.floor(Date.now() / 1000), win = 15 * 60;
  const row = await env.DB.prepare('SELECT count, window_start FROM login_attempts WHERE key = ?1').bind(key).first();
  if (row && now - row.window_start < win && row.count >= 5) return true;
  if (!row || now - row.window_start >= win) await env.DB.prepare('INSERT OR REPLACE INTO login_attempts (key, count, window_start) VALUES (?1, 1, ?2)').bind(key, now).run();
  else await env.DB.prepare('UPDATE login_attempts SET count = count + 1 WHERE key = ?1').bind(key).run();
  return false;
}

/** Public routes: /api/founders/login and /api/founders/logout. Returns a Response, or null for any other path. */
export async function authRoutes(request, env, path) {
  const secure = new URL(request.url).protocol === 'https:';
  if (path === '/logout' && request.method === 'POST') return json({ ok: true }, 200, { 'set-cookie': clearCookie(secure) });
  if (path !== '/login' || request.method !== 'POST') return null;
  if (!env.SESSION_SECRET) return json({ ok: false, error: 'Sign-in is not set up yet.' }, 503);
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const pass = String(body.passcode || '');
  const ipKey = b64u(await crypto.subtle.digest('SHA-256', enc.encode(`${email}|${request.headers.get('cf-connecting-ip') || ''}`))).slice(0, 24);
  if (await limited(env, ipKey)) return json({ ok: false, error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  const fail = json({ ok: false, error: 'That email and passcode don’t match.' }, 401);
  if (!allowed(env).includes(email) || !pass) return fail;
  const { hash, temporary } = await storedHash(env, email);
  if (!hash || !(await verifyPasscode(pass, hash))) return fail;
  await env.DB.prepare('DELETE FROM login_attempts WHERE key = ?1').bind(ipKey).run();
  return json({ ok: true, mustChange: temporary }, 200, { 'set-cookie': await makeCookie(env, email, secure) });
}

/** A signed-in founder changes their passcode (required after a temporary one). */
export async function changePasscode(env, email, body) {
  const next = String(body.next || '');
  if (next.length < 12) return json({ ok: false, error: 'Use at least 12 characters.' }, 400);
  const { hash } = await storedHash(env, email);
  if (!hash || !(await verifyPasscode(String(body.current || ''), hash))) return json({ ok: false, error: 'Your current passcode isn’t right.' }, 401);
  await env.DB.prepare('INSERT OR REPLACE INTO founder_auth (email, hash, updated_at) VALUES (?1, ?2, ?3)').bind(email, await hashPasscode(next), new Date().toISOString()).run();
  return json({ ok: true });
}

export async function mustChange(env, email) {
  const row = await env.DB.prepare('SELECT 1 FROM founder_auth WHERE email = ?1').bind(email).first();
  return !row;
}
