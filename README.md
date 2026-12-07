# 🚜 African Farming Tycoon

A fast, juicy farming & business tycoon game set in Ghana 🇬🇭 — till, plant, harvest, trade,
raise livestock and build an agricultural empire.

Built with Next.js 16 (App Router) + React 19 + Canvas 2D. Everything runs in the browser.

## No backend, no database

The game is fully client-side and simulated in the browser. There is **no API layer and no
database**, so there is no `DATABASE_URL` to configure and nothing to provision:

- game state is simulated locally by `src/game/engine.ts`
- progress autosaves to `localStorage` (`aft_autosave`)
- named saves live in `localStorage` (`aft_saves`)
- the Hall of Fame leaderboard lives in `localStorage` (`aft_highscores`)
- the last player name lives in `localStorage` (`aft_name`)

Clearing site data resets all progress.

## Getting started

```bash
npm install
npm run dev     # http://localhost:3000
```

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | OpenNext build → `.open-next/worker.js` (what Cloudflare deploys) |
| `npm run build:next` | Plain `next build` only (fast local check) |
| `npm run preview` | Build and preview in the Workers runtime (workerd) |
| `npm run deploy` | Build and deploy to Cloudflare Workers |
| `npm run start` | Serve a plain Next production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## Deploying to Cloudflare Workers

The repo commits its Cloudflare config, so Workers Builds needs no dashboard changes
(build command `bun run build`, deploy command `npx wrangler deploy`):

- `wrangler.jsonc` — Worker name `africa-farming-tycoon`, entry `.open-next/worker.js`,
  static assets bound as `ASSETS`
- `open-next.config.ts` — default Cloudflare adapter config, no incremental/tag cache
- `public/_headers` — immutable caching for `/_next/static/*`

Two deliberate omissions matter:

1. **No `WORKER_SELF_REFERENCE` service binding.** OpenNext's auto-generated config adds a
   self-referencing service binding derived from `package.json`'s `name`. If that differs from
   the Worker name — or on a Worker's very first deploy, when the Worker does not exist yet —
   the upload is rejected with error `10143`
   (`Service binding 'WORKER_SELF_REFERENCE' references Worker '…' which was not found`).
   Nothing here needs it: the app is fully static, so there is no ISR revalidation.
2. **No committed Cloudflare config used to be the other trap** — without `wrangler.jsonc`,
   `wrangler deploy` re-runs `opennextjs-cloudflare migrate` on every build, which is what
   generated that mismatched binding.

If you ever rename the Worker in the Cloudflare dashboard, update `name` in `wrangler.jsonc`
to match.

## Controls

`WASD` / arrows move · `E` / `Space` work · `H` sleep · `Q` sell · `B` shop · `M` market ·
`L` animals · `1`/`2`/`3` speed · `Esc`/`P` pause. On mobile: joystick to move, ⚡ to work,
tap a plot to walk there.
