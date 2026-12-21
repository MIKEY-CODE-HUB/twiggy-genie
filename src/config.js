import "dotenv/config";
import { z } from "zod";

export const config = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    TRAVEL_KMPH: z.coerce.number().min(1).max(200).default(25),
    JWT_SECRET: z
      .string()
      .regex(/^[0-9a-f]{64}$/i, "Generate a secret with openssl rand -hex 32"),
  })
  .parse(process.env);
