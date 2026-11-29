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

## Deploy (Cloudflare Workers Builds, free tier)
Every push to `main` deploys automatically. Cloudflare project settings:
- Root directory: `web`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

The Worker creates its own database tables and loads the tracker on first use (`worker/setup.js`).
Secrets live only in Cloudflare (Workers → anotherdimension-web → Settings → Variables and Secrets):
`SESSION_SECRET`, `FOUNDER_INIT` (hashes of temporary founder passcodes), `ANALYTICS_SALT`.

Never commit credentials. Secrets live in Cloudflare and the founders' private vault only.
