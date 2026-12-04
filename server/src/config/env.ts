import "dotenv/config";
import { z } from "zod";
import { parseOrigins } from "./origins.js";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Interface to bind. 0.0.0.0 listens on localhost AND the LAN. */
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().default(4000),
  /** Comma-separated browser origins allowed by CORS and Socket.IO (loopback + LAN). */
  CLIENT_ORIGIN: z
    .string()
    .default("http://localhost:5173,http://127.0.0.1:5173")
    .transform(parseOrigins)
    .refine((origins) => origins.length > 0, "CLIENT_ORIGIN must contain at least one origin"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().default("12h"),
  DAILY_RATE_EGP: z.coerce.number().int().positive().default(10),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const env = parsed.data;
