import { z } from 'zod';
import {
  ACCESS_TOKEN_TTL_MINUTES_DEFAULT,
  DEFAULT_APP_URL,
  DEV_JWT_ACCESS_SECRET,
  JWT_SECRET_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  REFRESH_TOKEN_TTL_DAYS_DEFAULT,
  REVALIDATE_SECRET_MIN_LENGTH,
  SMTP_DEFAULT_PORT,
} from './constants.js';

const emptyToUndefined = (value: unknown): unknown => (value === '' ? undefined : value);

const optionalUrl = (protocol: RegExp) =>
  z.preprocess(emptyToUndefined, z.url({ protocol }).optional());

const optionalTrimmedString = (min = 1) =>
  z.preprocess(emptyToUndefined, z.string().trim().min(min).optional());

const optionalBoolean = z.preprocess(
  emptyToUndefined,
  z
    .enum(['true', 'false', '1', '0'])
    .transform((value) => value === 'true' || value === '1')
    .optional(),
);

const envShape = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  API_HOST: z.string().trim().min(1).default('127.0.0.1'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: optionalUrl(/^rediss?$/),
  TRUST_PROXY: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(10).optional()),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(100_000).default(120),
  JWT_ACCESS_SECRET: optionalTrimmedString(JWT_SECRET_MIN_LENGTH),
  ACCESS_TOKEN_TTL_MINUTES: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(1_440).default(ACCESS_TOKEN_TTL_MINUTES_DEFAULT),
  ),
  REFRESH_TOKEN_TTL_DAYS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(365).default(REFRESH_TOKEN_TTL_DAYS_DEFAULT),
  ),
  COOKIE_SECURE: optionalBoolean,
  GOOGLE_CLIENT_ID: optionalTrimmedString(),
  SMTP_HOST: optionalTrimmedString(),
  SMTP_PORT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(65_535).default(SMTP_DEFAULT_PORT),
  ),
  SMTP_USER: optionalTrimmedString(),
  SMTP_PASSWORD: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  MAIL_FROM: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .min(3)
      .refine((value) => !/[\r\n]/.test(value) && value.includes('@'), 'Invalid email sender')
      .optional(),
  ),
  APP_URL: optionalUrl(/^https?$/),
  REVALIDATE_URL: optionalUrl(/^https?$/),
  REVALIDATE_SECRET: optionalTrimmedString(REVALIDATE_SECRET_MIN_LENGTH),
  OWNER_EMAIL: z.preprocess(emptyToUndefined, z.email().optional()),
  OWNER_PASSWORD: z.preprocess(
    emptyToUndefined,
    z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH).optional(),
  ),
});

const envSchema = envShape
  .superRefine(
    (env, ctx) => {
      if (env.NODE_ENV === 'production') {
        if (env.TRUST_PROXY === undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['TRUST_PROXY'],
            message: 'Required in production',
          });
        }
        if (
          env.JWT_ACCESS_SECRET === undefined ||
          env.JWT_ACCESS_SECRET === DEV_JWT_ACCESS_SECRET
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['JWT_ACCESS_SECRET'],
            message: 'Required in production',
          });
        }
        if (env.APP_URL === undefined) {
          ctx.addIssue({ code: 'custom', path: ['APP_URL'], message: 'Required in production' });
        }
      }
      if (env.SMTP_HOST !== undefined && env.MAIL_FROM === undefined) {
        ctx.addIssue({ code: 'custom', path: ['MAIL_FROM'], message: 'Required with SMTP_HOST' });
      }
      if (env.SMTP_USER !== undefined && env.SMTP_PASSWORD === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['SMTP_PASSWORD'],
          message: 'Required with SMTP_USER',
        });
      }
      if (env.SMTP_PASSWORD !== undefined && env.SMTP_USER === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['SMTP_USER'],
          message: 'Required with SMTP_PASSWORD',
        });
      }
      if (env.REVALIDATE_URL !== undefined && env.REVALIDATE_SECRET === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['REVALIDATE_SECRET'],
          message: 'Required with REVALIDATE_URL',
        });
      }
      if (env.REVALIDATE_SECRET !== undefined && env.REVALIDATE_URL === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['REVALIDATE_URL'],
          message: 'Required with REVALIDATE_SECRET',
        });
      }
    },
    { when: () => true },
  )
  .transform((env) => ({
    ...env,
    TRUST_PROXY: env.TRUST_PROXY ?? 0,
    JWT_ACCESS_SECRET: env.JWT_ACCESS_SECRET ?? DEV_JWT_ACCESS_SECRET,
    COOKIE_SECURE: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
    APP_URL: (env.APP_URL ?? DEFAULT_APP_URL).replace(/\/+$/, ''),
  }));

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  readonly variables: readonly string[];

  constructor(variables: readonly string[]) {
    super(`Invalid environment variables: ${variables.join(', ')}`);
    this.name = 'EnvError';
    this.variables = variables;
  }
}

export function parseEnv(source: Readonly<Record<string, string | undefined>>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const names = new Set(result.error.issues.map((issue) => String(issue.path[0] ?? 'unknown')));
  throw new EnvError([...names].sort());
}
