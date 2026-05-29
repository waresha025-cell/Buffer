# Buffer Multi-Scheduler

Combines several Buffer free accounts (e.g. 7 of them) into one unified scheduler.
Each account contributes 3 channels and 1 personal API token; this app routes each
scheduled post to the correct token automatically.

> ⚠️ Using multiple free accounts to bypass paid limits may violate Buffer's
> Terms of Service. Use at your own risk and keep usage modest.

## Architecture

```
UI / Cron  →  Fastify API  →  Channel→Token map  →  Buffer GraphQL
                                                    (one of N tokens)
```

- **Node.js + Fastify** — HTTP layer
- **Postgres + Prisma** — accounts, channels, scheduled posts
- **AES-256-GCM** — encrypts each Buffer access token at rest
- **graphql-request** — lightweight GraphQL client
- **node-cron** — retry worker for failed posts

See [project structure](#project-structure) below.

## Quick Start

```bash
# 1. Deps
npm install

# 2. Local Postgres
docker compose up -d

# 3. Env
cp .env.example .env
# generate a 32-byte key for TOKEN_ENCRYPTION_KEY:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 4. DB
npm run db:generate
npm run db:migrate

# 5. Run
npm run dev          # API + dashboard
npm run worker       # retry cron (separate terminal)
```

Then open **http://localhost:3000** in your browser, enter your `ADMIN_API_KEY`
to unlock the dashboard, and manage everything from there.

## Dashboard

A zero-build (vanilla HTML/CSS/JS) dashboard is served by the API itself at `/`:

- **Accounts** — add a Buffer account (label + org id + token) and sync its channels
- **Channels** — see every connected channel across all accounts
- **Compose** — write a post, pick a channel, choose a time, and schedule it
- **Queue** — one unified view of pending / sent / failed posts

The admin key is entered once in the login screen and kept in `localStorage`;
it is sent as the `x-admin-key` header on every API call. The static assets
(`/`, `/app.js`, `/styles.css`) are the only routes exempt from the key gate.

> Prefer the API directly? The `curl` examples below still work.

## Adding your 7 Buffer accounts

For each account:

1. Buffer Settings → Developers → generate a Personal Access Token
2. Note the organization id (visible via `currentUser` in their GraphQL playground)
3. Register it:
   ```bash
   curl -X POST http://localhost:3000/accounts \
     -H "x-admin-key: $ADMIN_API_KEY" \
     -H "content-type: application/json" \
     -d '{"label":"acct-1","accessToken":"<TOKEN>","organizationId":"<ORG_ID>"}'
   ```
4. Sync channels:
   ```bash
   curl -X POST http://localhost:3000/channels/sync/1 \
     -H "x-admin-key: $ADMIN_API_KEY"
   ```

After all 7 accounts: `GET /channels` returns up to 21 channels.

## Scheduling a post

```bash
curl -X POST http://localhost:3000/schedule \
  -H "x-admin-key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "channelId": 5,
    "content": "Hello from my multi-account scheduler",
    "dueAt": "2026-06-01T10:00:00Z"
  }'
```

The router picks the correct token based on `channelId` and forwards to Buffer.

## Project Structure

```
src/
├── server.js                 Fastify entrypoint
├── config/env.js             Env validation (zod)
├── lib/
│   ├── prisma.js             DB client
│   ├── crypto.js             Token encryption
│   └── bufferClient.js       Per-token GraphQL client
├── graphql/
│   ├── queries.js
│   └── mutations.js
├── services/
│   ├── accountService.js     Add/list accounts
│   ├── channelService.js     Sync channels from Buffer
│   ├── schedulerService.js   CORE: route post → token → Buffer
│   └── rateLimit.js          Per-token budget tracking
├── routes/
│   ├── accounts.js
│   ├── channels.js
│   ├── schedule.js
│   └── queue.js
└── workers/
    └── retryWorker.js        Cron: retry failed posts

public/                       Zero-build dashboard (served at /)
├── index.html
├── styles.css
└── app.js
```

## Status

Functional end to end:
- **Dashboard** — add accounts, sync channels, compose & schedule, unified queue view
- **Rate limiting** — per-account 15-min / 24h sliding windows with automatic resets (`rateLimit.js`)
- **Retry worker** — re-sends failed posts in place with exponential backoff (5m → 6h cap),
  up to 5 attempts, then marks them `cancelled` (`workers/retryWorker.js`)

Still worth hardening before public exposure:
- No real auth (single admin API key only) — fine for personal use, add OAuth/sessions for multi-user
- Rate-limit numbers are conservative guesses; tune `LIMITS` in `rateLimit.js` to what you observe
