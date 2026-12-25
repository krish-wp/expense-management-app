import { z } from "zod";

const envSchema = z.object({
  JWT_ACCESS_SECRET: z.string().min(1),
  JWT_REFRESH_SECRET: z.string().min(1),
  CLIENT_ORIGIN: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

let env: Env;

export function validateEnv() {
  env = envSchema.parse({
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
    CLIENT_ORIGIN: process.env.CLIENT_ORIGIN,
  });
}

export function getEnv() {
  if (!env) {
    throw new Error("Env not validated. Call validateEnv() first.");
  }
  return env;
}
