// Tetapan Prisma 7: memberitahu Prisma di mana fail schema.prisma
// dan sambungan pangkalan data (DATABASE_URL dari .env) untuk migrate/generate.

import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
