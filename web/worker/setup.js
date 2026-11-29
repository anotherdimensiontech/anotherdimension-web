// The site prepares its own database on first use: tables from /migrations, then the tracker seed.
// Every statement is idempotent (CREATE ... IF NOT EXISTS, INSERT OR IGNORE), so running twice is harmless.
import m1 from '../migrations/0001_inquiries.sql';
import m2 from '../migrations/0002_dashboard.sql';
import m3 from '../migrations/0003_analytics.sql';
import seed from '../migrations/0004_seed_tracker.sql';
import m5 from '../migrations/0005_founder_auth.sql';

const statements = (sql) => sql
  .split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
  .split(/;\s*\n/).map((s) => s.trim().replace(/;$/, '')).filter(Boolean);

let ready = null;

async function run(env) {
  const have = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('inquiries', 'items', 'events', 'agents', 'founder_auth')`).all();
  if (have.results.length < 5) {
    const all = [m1, m2, m3, m5].flatMap(statements);
    await env.DB.batch(all.map((s) => env.DB.prepare(s)));
  }
  const n = await env.DB.prepare('SELECT COUNT(*) n FROM items').first();
  if (!n.n) {
    const rows = statements(seed);
    for (let i = 0; i < rows.length; i += 40) await env.DB.batch(rows.slice(i, i + 40).map((s) => env.DB.prepare(s)));
  }
}

export function ensureDb(env) {
  ready ||= run(env).catch((err) => { ready = null; throw err; });
  return ready;
}
