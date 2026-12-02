import 'dotenv/config';
import { z } from 'zod';

const DEFAULT_DEV_JWT_SECRET = 'hestia-local-dev-secret-key-2026';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3333),
    HOST: z.string().default('0.0.0.0'),
    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgresql://hestia:hestia@localhost:5432/hestia?schema=public'),
    JWT_SECRET: z.string().min(16).default(DEFAULT_DEV_JWT_SECRET),
    CORS_ORIGIN: z.string().default('*'),
    RESEND_API_KEY: z.string().trim().min(1).optional(),
    EMAIL_FROM: z.string().trim().min(1).default('Hestia <onboarding@resend.dev>'),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && data.JWT_SECRET === DEFAULT_DEV_JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET de desenvolvimento não pode ser usado em produção.',
      });
    }
  });

export const env = EnvSchema.parse(process.env);
