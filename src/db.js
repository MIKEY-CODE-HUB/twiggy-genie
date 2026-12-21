import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";

const connectionString = z
  .url({ protocol: /^postgres(ql)?$/ })
  .parse(process.env.DATABASE_URL);
export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
