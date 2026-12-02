import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://hestia:hestia@localhost:5432/hestia?schema=public'),
  JWT_SECRET: z.string().min(16).default('hestia-local-dev-secret-key-2026'),
  CORS_ORIGIN: z.string().default('*'),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  EMAIL_FROM: z.string().trim().min(1).default('Hestia <onboarding@resend.dev>'),
});

export const env = EnvSchema.parse(process.env);
