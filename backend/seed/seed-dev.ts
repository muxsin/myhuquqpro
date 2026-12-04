import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { and, eq, isNull } from 'drizzle-orm';
import { hashPassword } from '../src/core/auth/password.js';
import { DEFAULT_LOCALE } from '../src/core/config/constants.js';
import { parseEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';
import { users } from '../src/core/db/schema/accounts.js';
import { proEvents } from '../src/core/db/schema/pro.js';
import { withTx } from '../src/core/db/tx.js';
import type { RootDatabase } from '../src/core/db/tx.js';
import { createLogger } from '../src/core/logger/logger.js';
import { seedOwner } from './seed-owner.js';
import type { SeedOwnerResult } from './seed-owner.js';

const DEV_ACCOUNT_PASSWORD = 'DevPassword123!';
const DEV_PRO_DURATION_DAYS = 365;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const DEV_REGULAR_USER_EMAIL = 'user@example.uz';
export const DEV_PRO_USER_EMAIL = 'pro@example.uz';

export type SeedDevOptions = {
  nodeEnv?: string | undefined;
  ownerEmail?: string | undefined;
  ownerPassword?: string | undefined;
  now?: (() => Date) | undefined;
};

export type DevAccountSummary = {
  id: string;
  email: string;
  status: 'inserted' | 'updated' | 'unchanged';
};

export type SeedDevResult = {
  ownerResult: SeedOwnerResult | null;
  accounts: readonly DevAccountSummary[];
};

export async function seedDev(
  db: RootDatabase,
  options: SeedDevOptions = {},
): Promise<SeedDevResult> {
  const nodeEnv = options.nodeEnv ?? process.env['NODE_ENV'];
  if (nodeEnv === 'production') {
    throw new Error('seed:dev cannot run in production');
  }

  let ownerResult: SeedOwnerResult | null = null;
  if (options.ownerEmail !== undefined || options.ownerPassword !== undefined) {
    ownerResult = await seedOwner(db, {
      ownerEmail: options.ownerEmail,
      ownerPassword: options.ownerPassword,
    });
  }

  const currentTime = (options.now ?? (() => new Date()))();
  const proUntilTarget = new Date(currentTime.getTime() + DEV_PRO_DURATION_DAYS * MS_PER_DAY);

  const accounts = await withTx(db, async (tx) => {
    const summaries: DevAccountSummary[] = [];

    const devSpecs: readonly {
      email: string;
      name: string;
      grantPro: boolean;
    }[] = [
      { email: DEV_REGULAR_USER_EMAIL, name: 'Dev User', grantPro: false },
      { email: DEV_PRO_USER_EMAIL, name: 'Dev Pro User', grantPro: true },
    ];

    for (const spec of devSpecs) {
      const [existing] = await tx
        .select({
          id: users.id,
          proUntil: users.proUntil,
        })
        .from(users)
        .where(and(eq(users.email, spec.email), isNull(users.deletedAt)));

      if (!existing) {
        const passwordHash = await hashPassword(DEV_ACCOUNT_PASSWORD);
        const [created] = await tx
          .insert(users)
          .values({
            email: spec.email,
            name: spec.name,
            passwordHash,
            role: 'user',
            isOwner: false,
            locale: DEFAULT_LOCALE,
            proUntil: spec.grantPro ? proUntilTarget : null,
          })
          .returning({ id: users.id });

        if (!created) {
          throw new Error(`Failed to create dev user ${spec.email}`);
        }

        if (spec.grantPro) {
          await tx.insert(proEvents).values({
            userId: created.id,
            source: 'admin',
            days: DEV_PRO_DURATION_DAYS,
            proUntilAfter: proUntilTarget,
          });
        }

        summaries.push({ id: created.id, email: spec.email, status: 'inserted' });
        continue;
      }

      if (spec.grantPro && (!existing.proUntil || existing.proUntil <= currentTime)) {
        await tx
          .update(users)
          .set({ proUntil: proUntilTarget })
          .where(and(eq(users.id, existing.id), isNull(users.deletedAt)));

        await tx.insert(proEvents).values({
          userId: existing.id,
          source: 'admin',
          days: DEV_PRO_DURATION_DAYS,
          proUntilAfter: proUntilTarget,
        });

        summaries.push({ id: existing.id, email: spec.email, status: 'updated' });
        continue;
      }

      summaries.push({ id: existing.id, email: spec.email, status: 'unchanged' });
    }

    return summaries;
  });

  return { ownerResult, accounts };
}

async function runCli(): Promise<void> {
  const env = parseEnv(process.env);
  if (env.NODE_ENV === 'production') {
    throw new Error('seed:dev cannot run in production');
  }
  const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
  const dbHandle = createDb({ url: env.DATABASE_URL, logger });

  try {
    const result = await seedDev(dbHandle.db, {
      nodeEnv: env.NODE_ENV,
      ownerEmail: env.OWNER_EMAIL,
      ownerPassword: env.OWNER_PASSWORD,
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    await dbHandle.close();
  }
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  runCli().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`seed:dev failed: ${message}\n`);
    process.exitCode = 1;
  });
}
