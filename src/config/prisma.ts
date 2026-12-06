// Sambungan ke pangkalan data MySQL/MariaDB (WampServer, port 3308).
// Satu PrismaClient dikongsi oleh semua route supaya sambungan tidak dibuka berulang kali.
import { PrismaClient } from "../generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

// Adapter MariaDB: maklumat host, port dan nama pangkalan data lakoh_sport.
const adapter = new PrismaMariaDb({
  host: "localhost",
  port: 3308,
  user: "root",
  password: "",
  database: "lakoh_sport",
});

// Klien Prisma yang digunakan untuk semua query (prisma.product, prisma.order, ...).
const prisma = new PrismaClient({
  adapter,
});

export default prisma;