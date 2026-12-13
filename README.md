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
