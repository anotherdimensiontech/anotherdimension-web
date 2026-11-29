// Cookieless analytics: collect endpoint + the founders' analytics report.

const TYPES = new Set(['view', 'enter', 'chapter', 'sound', 'click', 'form']);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|pingdom|monitor/i;
const clip = (v, n) => (typeof v === 'string' && v ? v.slice(0, n) : null);

function device(ua) {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return 'Tablet';
  if (/mobi|iphone|android/i.test(ua)) return 'Mobile';
  return 'Desktop';
}
function browser(ua) {
  if (/edg\//i.test(ua)) return 'Edge';
  if (/opr\/|opera/i.test(ua)) return 'Opera';
  if (/samsungbrowser/i.test(ua)) return 'Samsung Internet';
  if (/firefox|fxios/i.test(ua)) return 'Firefox';
  if (/chrome|crios/i.test(ua)) return 'Chrome';
  if (/safari/i.test(ua)) return 'Safari';
  return 'Other';
}
function os(ua) {
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/android/i.test(ua)) return 'Android';
  if (/windows/i.test(ua)) return 'Windows';
  if (/mac os/i.test(ua)) return 'macOS';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Other';
}
async function visitorHash(day, ip, ua, salt) {
  const data = new TextEncoder().encode(`${day}|${ip}|${ua}|${salt}`);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...h.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function collect(request, env) {
  const ok = new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  if (request.method !== 'POST') return ok;
  const ua = request.headers.get('user-agent') || '';
  if (BOT.test(ua)) return ok;
  const raw = await request.text();
  if (raw.length > 2048) return ok;
  let d;
  try { d = JSON.parse(raw); } catch { return ok; }
  if (!TYPES.has(d.type)) return ok;

  const now = new Date(), day = now.toISOString().slice(0, 10);
  let ref = null;
  try {
    const h = d.ref ? new URL(d.ref).hostname.replace(/^www\./, '') : null;
    ref = h && !h.endsWith('anotherdimension.tech') ? h : null;
  } catch { /* not a URL */ }
  const vid = await visitorHash(day, request.headers.get('cf-connecting-ip') || '', ua, env.ANALYTICS_SALT || 'adt-default-salt');
  await env.DB.prepare(
    `INSERT INTO events (at, day, vid, sid, type, path, value, ref, utm_source, utm_medium, utm_campaign, country, device, browser, os, lang)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`
  ).bind(
    now.toISOString(), day, vid, clip(d.sid, 40), d.type, clip(d.path, 120), clip(String(d.value ?? ''), 80), ref,
    clip(d.utm_source, 60), clip(d.utm_medium, 60), clip(d.utm_campaign, 80),
    request.cf?.country ?? null, device(ua), browser(ua), os(ua), clip(d.lang, 12),
  ).run();
  return ok;
}

export async function report(env, days) {
  const n = Math.min(365, Math.max(1, Number(days) || 30));
  const since = new Date(Date.now() - (n - 1) * 864e5).toISOString().slice(0, 10);
  const live = new Date(Date.now() - 30 * 60e3).toISOString();
  const all = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
  const one = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).first()) || {};

  const [tot, daily, funnel, refs, utm, countries, devices, browsers, now, recent] = await Promise.all([
    one(`SELECT
        SUM(type = 'view') views,
        COUNT(DISTINCT vid) visitors,
        COUNT(DISTINCT sid) sessions,
        COUNT(DISTINCT CASE WHEN type = 'enter' THEN sid END) entered,
        COUNT(DISTINCT CASE WHEN type = 'enter' AND value = 'sound' THEN sid END) withSound,
        SUM(type = 'form') forms,
        SUM(type = 'click') clicks
      FROM events WHERE day >= ?1`, since),
    all(`SELECT day, SUM(type = 'view') views, COUNT(DISTINCT vid) visitors FROM events WHERE day >= ?1 GROUP BY day ORDER BY day`, since),
    all(`SELECT value chapter, COUNT(DISTINCT sid) sessions FROM events WHERE day >= ?1 AND type = 'chapter' GROUP BY value`, since),
    all(`SELECT COALESCE(ref, 'Direct') name, COUNT(DISTINCT sid) n FROM events WHERE day >= ?1 AND type = 'view' GROUP BY 1 ORDER BY n DESC LIMIT 8`, since),
    all(`SELECT COALESCE(utm_source, '—') || ' / ' || COALESCE(utm_campaign, '—') name, COUNT(DISTINCT sid) n FROM events WHERE day >= ?1 AND type = 'view' AND utm_source IS NOT NULL GROUP BY 1 ORDER BY n DESC LIMIT 8`, since),
    all(`SELECT COALESCE(country, '??') name, COUNT(DISTINCT sid) n FROM events WHERE day >= ?1 AND type = 'view' GROUP BY 1 ORDER BY n DESC LIMIT 10`, since),
    all(`SELECT device name, COUNT(DISTINCT sid) n FROM events WHERE day >= ?1 AND type = 'view' GROUP BY 1 ORDER BY n DESC`, since),
    all(`SELECT browser name, COUNT(DISTINCT sid) n FROM events WHERE day >= ?1 AND type = 'view' GROUP BY 1 ORDER BY n DESC LIMIT 6`, since),
    one(`SELECT COUNT(DISTINCT sid) n FROM events WHERE at >= ?1`, live),
    all(`SELECT at, type, value, country, device FROM events ORDER BY id DESC LIMIT 14`),
  ]);
  return { days: n, since, totals: tot, daily, funnel, refs, utm, countries, devices, browsers, live: now.n || 0, recent };
}
