import { z } from 'zod';
import { EnvError } from './env.js';

const emptyToUndefined = (value: unknown): unknown => (value === '' ? undefined : value);

const optionalPostgresUrl = z.preprocess(
  emptyToUndefined,
  z.url({ protocol: /^postgres(ql)?$/ }).optional(),
);

const migrateEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: optionalPostgresUrl,
    MIGRATION_DATABASE_URL: optionalPostgresUrl,
  })
  .transform((env, ctx) => {
    const url =
      env.NODE_ENV === 'production'
        ? env.MIGRATION_DATABASE_URL
        : (env.MIGRATION_DATABASE_URL ?? env.DATABASE_URL);
    if (url === undefined) {
      const message =
        env.NODE_ENV === 'production'
          ? 'Required in production'
          : 'MIGRATION_DATABASE_URL or DATABASE_URL is required';
      ctx.addIssue({ code: 'custom', path: ['MIGRATION_DATABASE_URL'], message });
      return z.NEVER;
    }
    return { NODE_ENV: env.NODE_ENV, LOG_LEVEL: env.LOG_LEVEL, url };
  });

export type MigrateEnv = z.infer<typeof migrateEnvSchema>;

export function parseMigrateEnv(source: Readonly<Record<string, string | undefined>>): MigrateEnv {
  const result = migrateEnvSchema.safeParse(source);
  if (result.success) return result.data;
  const names = new Set(result.error.issues.map((issue) => String(issue.path[0] ?? 'unknown')));
  throw new EnvError([...names].sort());
}
