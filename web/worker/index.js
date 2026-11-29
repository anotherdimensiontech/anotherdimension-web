// anotherdimension.tech Worker: serves the static site and handles the access form.
import { founderEmail, foundersApi } from './founders.js';
import { authRoutes } from './auth.js';
import { collect } from './analytics.js';
import { ensureDb } from './setup.js';
// Free-tier only: Workers, static assets, D1, Turnstile. Optional Telegram ping (free).

const MAX_BODY = 8 * 1024;
const LIMITS = {
  name: 120, email: 160, phone: 20, city: 80, instagram: 60, referral: 120,
  company: 120, enquiry: 80, eventDate: 10, scale: 60, message: 2000,
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

function clean(data) {
  const out = {};
  for (const [k, max] of Object.entries(LIMITS)) {
    const v = typeof data[k] === 'string' ? data[k].trim() : '';
    out[k] = v ? v.slice(0, max) : null;
  }
  return out;
}

async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true; // not configured yet
  if (!token) return false;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const out = await res.json().catch(() => ({}));
  return out.success === true;
}

async function notify(env, kind, city) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  // No personal details leave Cloudflare: the founders read the full entry in the dashboard.
  const text = `New ${kind === 'guestlist' ? 'guestlist request' : 'business enquiry'}${city ? ` from ${city}` : ''}. Open the ADT dashboard to review.`;
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }),
  }).catch(() => {});
}

async function handleInquiry(request, env, ctx) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return json({ ok: false, error: 'That message is too long.' }, 413);

  let data;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ ok: false, error: 'That message is too long.' }, 413);
    data = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: 'We couldn’t read that request.' }, 400);
  }

  // Honeypot: pretend success so bots learn nothing.
  if (data.website) return json({ ok: true });

  const kind = data.kind === 'business' ? 'business' : 'guestlist';
  const f = clean(data);
  if (!f.name || !f.email || !EMAIL_RE.test(f.email)) return json({ ok: false, error: 'Please add your name and a valid email.' }, 400);
  if (data.consent !== 'yes') return json({ ok: false, error: 'Please tick the consent box.' }, 400);

  let birthYear = null;
  if (kind === 'guestlist') {
    if (!f.phone || !f.city) return json({ ok: false, error: 'Please add your mobile number and city.' }, 400);
    birthYear = Number(data.birthYear);
    const now = new Date().getUTCFullYear();
    if (!Number.isInteger(birthYear) || birthYear < now - 100 || birthYear > now) {
      return json({ ok: false, error: 'Please add your year of birth as four digits.' }, 400);
    }
  } else if (!f.message) {
    return json({ ok: false, error: 'Please tell us a little about your enquiry.' }, 400);
  }

  const ip = request.headers.get('cf-connecting-ip');
  if (!(await verifyTurnstile(env, data.turnstile, ip))) {
    return json({ ok: false, error: 'The security check didn’t pass. Please try again.' }, 403);
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO inquiries (id, created_at, kind, name, email, phone, city, instagram, birth_year, referral,
       company, enquiry, event_date, scale, message, consent_at, country)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)`
  ).bind(
    crypto.randomUUID(), now, kind, f.name, f.email.toLowerCase(), f.phone, f.city, f.instagram, birthYear,
    f.referral, f.company, f.enquiry, f.eventDate, f.scale, f.message, now, request.cf?.country ?? null,
  ).run();

  ctx.waitUntil(notify(env, kind, f.city));
  return json({ ok: true });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // One canonical address: anotherdimension.tech -> www.anotherdimension.tech
    if (url.hostname === 'anotherdimension.tech') { url.hostname = 'www.anotherdimension.tech'; return Response.redirect(url.toString(), 301); }
    if (url.pathname.startsWith('/api/')) await ensureDb(env);
    if (url.pathname === '/api/collect') {
      try { return await collect(request, env); } catch (err) { console.error('collect failed', err); return new Response(null, { status: 204 }); }
    }
    if (url.pathname === '/api/inquiry') {
      try {
        return await handleInquiry(request, env, ctx);
      } catch (err) {
        console.error('inquiry failed', err);
        return json({ ok: false, error: 'Something went wrong on our side.' }, 500);
      }
    }
    // Founders' area. The pages hold no data (they show a sign-in screen); every API call needs a signed-in founder.
    if (url.pathname === '/founders' || url.pathname.startsWith('/founders/') || url.pathname.startsWith('/api/founders/')) {
      if (url.pathname.startsWith('/api/founders/')) {
        const sub = url.pathname.replace(/^\/api\/founders/, '');
        const pub = await authRoutes(request, env, sub);
        if (pub) return pub;
        const email = await founderEmail(request, env);
        if (!email) return json({ ok: false, error: 'Please sign in.' }, 401);
        try {
          return await foundersApi(request, env, email);
        } catch (err) {
          console.error('founders api failed', err);
          return json({ ok: false, error: 'Something went wrong.' }, 500);
        }
      }
      const res = await env.ASSETS.fetch(request);
      const out = new Response(res.body, res);
      out.headers.set('cache-control', 'no-store');
      out.headers.set('x-robots-tag', 'noindex, nofollow');
      return out;
    }
    if (url.pathname.startsWith('/api/')) return json({ ok: false, error: 'Not found.' }, 404);
    return env.ASSETS.fetch(request);
  },
};
