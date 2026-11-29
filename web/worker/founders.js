// Founders' dashboard: identity (Cloudflare Access) + JSON API over D1.
// Fails closed: without a verified founder identity, nothing is served.

import { report } from './analytics.js';
import { sessionEmail, changePasscode, mustChange } from './auth.js';

const NAMES = {
  'nonidh@anotherdimension.tech': 'Nonidh',
  'manpreet@anotherdimension.tech': 'Manpreet',
  'vaibhavmittal.catalyst13@gmail.com': 'Vaibhav',
};
const ITEM_STATUSES = ['Not Started', 'In Progress', 'Completed', 'Blocked'];
const INQUIRY_STATUSES = ['new', 'contacted', 'invited', 'declined', 'closed'];

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

// ---------- Identity ----------
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
let jwks = { keys: null, at: 0 };

async function accessEmail(request, env) {
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  const header = JSON.parse(new TextDecoder().decode(b64url(h)));
  const payload = JSON.parse(new TextDecoder().decode(b64url(p)));
  if (!jwks.keys || Date.now() - jwks.at > 3600_000) {
    const res = await fetch(`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`);
    jwks = { keys: (await res.json()).keys, at: Date.now() };
  }
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!ok || !aud.includes(env.ACCESS_AUD) || payload.exp * 1000 < Date.now() || payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) return null;
  return String(payload.email || '').toLowerCase();
}

export async function founderEmail(request, env) {
  const url = new URL(request.url);
  let email = await accessEmail(request, env).catch(() => null);
  // Local development only: never honoured on a real hostname.
  if (!email) email = await sessionEmail(request, env);
  if (!email && env.DEV_FOUNDER_EMAIL && ['localhost', '127.0.0.1'].includes(url.hostname)) email = env.DEV_FOUNDER_EMAIL.toLowerCase();
  const allowed = String(env.FOUNDER_EMAILS || '').toLowerCase().split(',').map((e) => e.trim()).filter(Boolean);
  return email && allowed.includes(email) ? email : null;
}

export function deniedPage() {
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Founders only</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#f2f4fa;font:16px/1.6 Inter,system-ui,sans-serif;text-align:center;padding:16px">
<div><p style="letter-spacing:.2em;font-size:12px;color:#9aa3b8">ANOTHER DIMENSION · ADT OS</p><h1 style="font-weight:300;font-size:40px;margin:10px 0">Founders only</h1>
<p style="color:#9aa3b8">Sign in with your founder email through Cloudflare Access.</p><p><a style="color:#8fd3ff" href="/">Back to the website</a></p></div></body>`,
    { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );
}

// ---------- API ----------
const today = () => new Date().toISOString().slice(0, 10);

async function log(env, actor, itemId, field, oldV, newV, note = null) {
  await env.DB.prepare('INSERT INTO changelog (at, actor, item_id, field, old_value, new_value, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind(new Date().toISOString(), actor, itemId, field, oldV == null ? null : String(oldV), newV == null ? null : String(newV), note).run();
}

async function updateItem(env, actor, id, body) {
  const item = await env.DB.prepare('SELECT * FROM items WHERE id = ?1').bind(id).first();
  if (!item) return json({ ok: false, error: 'No such item.' }, 404);
  const changes = {};
  if (body.status !== undefined) {
    if (!ITEM_STATUSES.includes(body.status)) return json({ ok: false, error: 'Unknown status.' }, 400);
    changes.status = body.status;
  }
  if (body.notes !== undefined) changes.notes = String(body.notes).slice(0, 4000) || null;
  if (body.actual_cost !== undefined) {
    const n = body.actual_cost === '' || body.actual_cost === null ? null : Number(body.actual_cost);
    if (n !== null && (!Number.isFinite(n) || n < 0)) return json({ ok: false, error: 'Actual cost must be a number.' }, 400);
    changes.actual_cost = n;
  }
  const fields = Object.keys(changes).filter((k) => (item[k] ?? null) !== changes[k]);
  if (!fields.length) return json({ ok: true, item });
  const now = new Date().toISOString();
  const sets = fields.map((f, i) => `${f} = ?${i + 1}`).join(', ');
  await env.DB.prepare(`UPDATE items SET ${sets}, updated_at = ?${fields.length + 1}, updated_by = ?${fields.length + 2} WHERE id = ?${fields.length + 3}`)
    .bind(...fields.map((f) => changes[f]), now, actor, id).run();
  for (const f of fields) await log(env, actor, id, f, item[f], changes[f]);
  return json({ ok: true, item: await env.DB.prepare('SELECT * FROM items WHERE id = ?1').bind(id).first() });
}

export async function foundersApi(request, env, email) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/founders/, '') || '/';
  const m = request.method;
  const body = m === 'PATCH' || m === 'POST' ? await request.json().catch(() => ({})) : null;
  const all = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;

  if (m === 'GET' && path === '/me') {
    return json({ email, name: NAMES[email] || email, vault: env.VAULT_URL || null, team: env.ACCESS_TEAM_DOMAIN || null, mustChange: env.FOUNDER_INIT ? await mustChange(env, email) : false });
  }
  if (m === 'POST' && path === '/passcode') {
    return changePasscode(env, email, body || {});
  }

  if (m === 'GET' && path === '/overview') {
    const d = today();
    const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    const [byWs, overdue, dueSoon, recent, inq, appr] = await Promise.all([
      all('SELECT workstream, status, COUNT(*) n FROM items GROUP BY workstream, status'),
      all(`SELECT id, title, owner, target, target_date, status FROM items WHERE status != 'Completed' AND target_date < ?1 ORDER BY target_date`, d),
      all(`SELECT id, title, owner, target, target_date, status FROM items WHERE status != 'Completed' AND target_date >= ?1 AND target_date <= ?2 ORDER BY target_date`, d, soon),
      all('SELECT * FROM changelog ORDER BY id DESC LIMIT 8'),
      all(`SELECT kind, COUNT(*) n FROM inquiries WHERE status = 'new' GROUP BY kind`),
      all(`SELECT COUNT(*) n FROM approvals WHERE status = 'pending'`),
    ]);
    return json({ today: d, byWs, overdue, dueSoon, recent, newInquiries: inq, pendingApprovals: appr[0]?.n || 0 });
  }

  if (m === 'GET' && path === '/items') {
    return json({ items: await all('SELECT * FROM items ORDER BY workstream, id') });
  }
  const itemMatch = path.match(/^\/items\/([A-Z]+-\d+)$/);
  if (m === 'PATCH' && itemMatch) return updateItem(env, email, itemMatch[1], body || {});

  if (m === 'GET' && path === '/inquiries') {
    return json({ inquiries: await all('SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 500') });
  }
  const inqMatch = path.match(/^\/inquiries\/([0-9a-f-]{36})$/);
  if (m === 'PATCH' && inqMatch) {
    const row = await env.DB.prepare('SELECT * FROM inquiries WHERE id = ?1').bind(inqMatch[1]).first();
    if (!row) return json({ ok: false, error: 'Not found.' }, 404);
    const status = body.status ?? row.status;
    if (!INQUIRY_STATUSES.includes(status)) return json({ ok: false, error: 'Unknown status.' }, 400);
    const notes = body.notes !== undefined ? String(body.notes).slice(0, 4000) : row.notes;
    const owner = body.owner !== undefined ? String(body.owner).slice(0, 60) : row.owner;
    await env.DB.prepare('UPDATE inquiries SET status = ?1, notes = ?2, owner = ?3 WHERE id = ?4').bind(status, notes, owner, row.id).run();
    if (status !== row.status) await log(env, email, null, 'inquiry.status', row.status, status, `${row.kind} · ${row.name}`);
    return json({ ok: true });
  }

  if (m === 'GET' && path === '/agents') {
    const d = today();
    const [agents, counts] = await Promise.all([
      all('SELECT * FROM agents'),
      all(`SELECT agent, COUNT(*) total, SUM(status = 'Completed') done, SUM(status != 'Completed' AND target_date < ?1) overdue FROM items GROUP BY agent`, d),
    ]);
    return json({ agents, counts });
  }

  if (m === 'GET' && path === '/approvals') {
    return json({ approvals: await all('SELECT * FROM approvals ORDER BY created_at DESC LIMIT 200') });
  }
  const apMatch = path.match(/^\/approvals\/([\w-]+)$/);
  if (m === 'POST' && apMatch) {
    const ap = await env.DB.prepare('SELECT * FROM approvals WHERE id = ?1').bind(apMatch[1]).first();
    if (!ap || ap.status !== 'pending') return json({ ok: false, error: 'Nothing to decide.' }, 404);
    const decision = body.decision === 'approved' ? 'approved' : 'rejected';
    await env.DB.prepare('UPDATE approvals SET status = ?1, decided_by = ?2, decided_at = ?3 WHERE id = ?4')
      .bind(decision, email, new Date().toISOString(), ap.id).run();
    await log(env, email, ap.item_id, 'approval', 'pending', decision, `${ap.agent}: ${ap.summary}`);
    if (decision === 'approved' && ap.item_id) {
      let p = {};
      try { p = JSON.parse(ap.proposal); } catch { /* free-text proposal */ }
      if (p.field && ['status', 'notes', 'actual_cost'].includes(p.field)) await updateItem(env, `${ap.agent} (approved by ${NAMES[email] || email})`, ap.item_id, { [p.field]: p.value });
    }
    return json({ ok: true });
  }

  if (m === 'GET' && path === '/analytics') return json(await report(env, url.searchParams.get('days')));

  if (m === 'GET' && path === '/changelog') {
    return json({ changelog: await all('SELECT * FROM changelog ORDER BY id DESC LIMIT 300') });
  }

  return json({ ok: false, error: 'Not found.' }, 404);
}
