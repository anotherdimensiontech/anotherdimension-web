# ANOTHER DIMENSION

Website, founders' dashboard and agents for **ANOTHER DIMENSION TECH LLP** (www.anotherdimension.tech).

- `docs/`: the ADT Guruji OS brain and the live tracker (source of truth for agents).
- `web/`: the public website. Vite + React + Three.js, served by a Cloudflare Worker with a D1 database for the access form. Free tier only.

## Website: run locally
```bash
cd web
npm install
npm run dev            # site only, http://localhost:5173
npx vite build && npx wrangler d1 migrations apply adt --local && npx wrangler dev   # site + form API
```

## Deploy (Cloudflare free tier)
1. `npx wrangler d1 create adt` and paste the `database_id` into `web/wrangler.jsonc`.
2. `npx wrangler d1 migrations apply adt --remote`
3. `npx vite build && npx wrangler deploy`
4. Optional: `npx wrangler secret put TURNSTILE_SECRET` (and set `VITE_TURNSTILE_SITE_KEY` at build time).

Never commit credentials. Secrets live in Cloudflare and the founders' private vault only.
