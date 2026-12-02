# Receipts

An open site where anyone can pose a political question or claim and attach sourced facts. Evidence is scored by
source quality, never by volume, and the site never issues verdicts. Show me the receipts.

- Design: [docs/design-plan.md](docs/design-plan.md)
- Task list: [docs/tasks.md](docs/tasks.md)
- Spreadsheet prototype: [prototype/](prototype/)

## Stack

SvelteKit (TypeScript) · Postgres · Drizzle ORM · Docker · Caddy on a Hetzner VPS

## Run it locally

Needs Node 22.17+ (`nvm use` picks it up from `.nvmrc`) and Docker.

```sh
npm install
cp .env.example .env
docker compose up -d      # start Postgres
npm run dev               # http://localhost:5173
```

The home page should say "Database connected" with the server time.

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run check` | Type-check the project |
| `npm run build` | Production build into `build/` |
| `npm run db:generate` | Turn changes in `src/lib/server/db/schema.ts` into a SQL migration in `drizzle/` |
| `npm run db:migrate` | Apply pending migrations to the database |
| `npm run db:studio` | Browse the database in a web UI |

## Project layout

```
src/
  lib/server/db/   database connection and table schema (server only)
  routes/          pages and API endpoints (file-based routing)
drizzle/           generated SQL migrations (committed)
docs/              design plan and task list
prototype/         the spreadsheet that tested the scoring idea
```

## Licenses

Code: AGPL-3.0 (`LICENSE`). Contributed content: CC BY-SA 4.0 (`CONTENT_LICENSE.md`).
