import { PrismaClient } from "../generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const adapter = new PrismaMariaDb({
  host: "localhost",
  port: 3308,
  user: "root",
  password: "",
  database: "lakoh_sport",
});

const prisma = new PrismaClient({
  adapter,
});

export default prisma;