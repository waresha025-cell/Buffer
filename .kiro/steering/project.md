---
inclusion: always
---

# Buffer Multi-Scheduler — Project Conventions

## Purpose

Combine several Buffer free accounts (currently 7) into one unified scheduler.
Each account = 3 channels + 1 personal access token. The app routes every post
to the correct token based on the target channel.

## Tech Stack (locked-in)

- Node.js >= 20, ES modules (`"type": "module"`)
- Fastify for HTTP
- Prisma + Postgres
- `graphql-request` for Buffer's GraphQL API (`https://graphql.buffer.com/`)
- `zod` for env + request validation
- `node-cron` for retry/cleanup jobs
- AES-256-GCM (node:crypto) for token encryption at rest

## Directory Conventions

- `src/routes/`     — thin Fastify handlers, no business logic
- `src/services/`   — all business logic, DB writes, GraphQL calls
- `src/lib/`        — pure helpers (clients, crypto)
- `src/graphql/`    — GraphQL query/mutation strings only
- `src/config/`     — env loaders
- `src/workers/`    — long-running / cron processes

## Coding Rules

1. **Never log raw access tokens.** Always reference accounts by `label` or `id`.
2. **Tokens are encrypted at rest.** Plain text only exists in memory while a
   GraphQL call is being made.
3. **Routes call services, services call lib.** Don't import `lib/*` from routes.
4. **GraphQL requests go through `bufferClient(token)`** — never instantiate
   GraphQLClient elsewhere.
5. **Rate-limit budgets are per-token.** Always go through `services/rateLimit.js`.
6. **Schema migrations:** modify `prisma/schema.prisma` then `npm run db:migrate`.

## Buffer API Notes

- Buffer no longer accepts new OAuth app registrations; we use **Personal Access
  Tokens** generated in each account's Settings → Developers.
- Free plan limits per account: 3 channels, ~30 pending scheduled posts.
- Rate limits apply per client/token over rolling 15-minute, 24-hour, and 30-day
  windows. Conservative defaults are in `services/rateLimit.js` until verified.

## ToS / Risk Acknowledgment

Using multiple free accounts to extend free-tier limits is a grey area in
Buffer's ToS. Keep traffic modest; if scaling matters, migrate to a paid account.
