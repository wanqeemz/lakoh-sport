# Lakoh Sport

An online store and booking system for Lakoh Sport: custom jersey ordering with a 3D designer, facility booking, Stripe payments and an office dashboard for staff.

This repository holds both parts of the system:

| Folder | What it is | Stack | Runs on |
|---|---|---|---|
| [lakoh-sport-frontend/](lakoh-sport-frontend/) | Customer storefront, 3D jersey designer, office dashboard (PWA) | Next.js 16, React, Tailwind CSS | http://localhost:3000 |
| [lakoh-sport-backend/](lakoh-sport-backend/) | REST API, database, payments, email, scheduled jobs | Express, TypeScript, Prisma, MySQL | http://localhost:5000 |

## Running it locally

You need Node.js and a MySQL 8 server.

1. Backend
   ```bash
   cd lakoh-sport-backend
   npm install
   # create .env with DATABASE_URL, then add the keys from .env.*.example
   npx prisma migrate deploy
   npm run dev
   ```
2. Frontend, in a second terminal
   ```bash
   cd lakoh-sport-frontend
   npm install
   cp .env.example .env.local   # point it at the backend URL
   npm run dev
   ```

Open http://localhost:3000.

Stripe runs in test mode, so no real money is charged.

## Deployment

Every push to `main` (including merged pull requests) deploys to the live server through
[.github/workflows/deploy.yml](.github/workflows/deploy.yml):

1. The code is copied to `/srv/apps/haqim` on the server (`.env` files, the database and uploads are left alone).
2. [scripts/deploy.sh](scripts/deploy.sh) rebuilds and restarts the containers in [docker-compose.yml](docker-compose.yml):
   `lakoh-web` (store, port 8401), `lakoh-api` (API, port 8402, runs new migrations on start) and `lakoh-mysql`.
3. Caddy serves `https://lakohsport.shop`: `/api/*` and `/uploads/*` go to the API, everything else to the store.

A daily backup (database + uploads, last 14 days) runs on the server at 3am from cron: [scripts/backup.sh](scripts/backup.sh), stored in `/srv/backups/lakoh` and copied to Google Drive (`lakoh-backups`).

The workflow needs the repository secrets `SSH_PRIVATE_KEY` and `SSH_KNOWN_HOSTS`. It can also be run by hand from the Actions tab.
