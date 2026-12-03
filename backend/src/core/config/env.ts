import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown => (value === '' ? undefined : value);

const optionalUrl = (protocol: RegExp) =>
  z.preprocess(emptyToUndefined, z.url({ protocol }).optional());

const envShape = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  API_HOST: z.string().trim().min(1).default('127.0.0.1'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: optionalUrl(/^rediss?$/),
  TRUST_PROXY: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(10).optional()),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(100_000).default(120),
});

const envSchema = envShape
  .superRefine(
    (env, ctx) => {
      if (env.NODE_ENV === 'production' && env.TRUST_PROXY === undefined) {
        ctx.addIssue({ code: 'custom', path: ['TRUST_PROXY'], message: 'Required in production' });
      }
    },
    { when: () => true },
  )
  .transform((env) => ({ ...env, TRUST_PROXY: env.TRUST_PROXY ?? 0 }));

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
