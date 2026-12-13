// Sambungan ke pangkalan data MySQL/MariaDB, dibaca dari DATABASE_URL dalam .env
// (local: WampServer, port 3308; live: container lakoh-mysql).
// Satu PrismaClient dikongsi oleh semua route supaya sambungan tidak dibuka berulang kali.
import { PrismaClient } from "../generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

// DATABASE_URL, e.g. mysql://user:password@host:3306/lakoh_sport
// Without it, the local WampServer default is used.
const url = new URL(process.env.DATABASE_URL || "mysql://root@localhost:3308/lakoh_sport");

const adapter = new PrismaMariaDb({
  host: url.hostname,
  port: Number(url.port) || 3306,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: decodeURIComponent(url.pathname.slice(1)),
  // MySQL 8 users (caching_sha2_password) need this on connections without TLS.
  allowPublicKeyRetrieval: true,
});

// Klien Prisma yang digunakan untuk semua query (prisma.product, prisma.order, ...).
const prisma = new PrismaClient({
  adapter,
});

export default prisma;
