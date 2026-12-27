import { z } from "zod";

const isProduction = process.env.NODE_ENV === "production";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_ACCESS_SECRET:
    isProduction ? z.string().min(1) : z.string().min(1).optional(),
  JWT_REFRESH_SECRET:
    isProduction ? z.string().min(1) : z.string().min(1).optional(),
  CLIENT_ORIGIN: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

let env: Env;

export function validateEnv() {
  const parsed = envSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
    CLIENT_ORIGIN: process.env.CLIENT_ORIGIN,
  });

  if (!parsed.success) {
    console.error("Invalid environment variables:", parsed.error.issues);
    process.exit(1);
  }

  env = parsed.data;
}

export function getEnv() {
  if (!env) {
    throw new Error("Env not validated. Call validateEnv() first.");
  }
  return env;
}
