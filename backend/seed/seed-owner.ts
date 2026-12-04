import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { writeAudit } from '../src/core/audit/write-audit.js';
import { hashPassword, verifyPassword } from '../src/core/auth/password.js';
import { revokeAllUserSessions } from '../src/core/auth/refresh.js';
import { DEFAULT_LOCALE, SEEDED_ADMIN_EMAIL } from '../src/core/config/constants.js';
import { parseEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';
import { passwordResets, users } from '../src/core/db/schema/accounts.js';
import { withTx } from '../src/core/db/tx.js';
import type { RootDatabase } from '../src/core/db/tx.js';
import { createLogger } from '../src/core/logger/logger.js';

const DEFAULT_OWNER_NAME = 'Owner';
const emailSchema = z.string().trim().pipe(z.email());

export type SeedOwnerOptions = {
  ownerEmail?: string | undefined;
  ownerPassword?: string | undefined;
  ownerName?: string | undefined;
};

export type SeedOwnerResult = {
  owner: {
    id: string;
    email: string;
    status: 'inserted' | 'updated' | 'unchanged';
  };
  adminPromotion: {
    email: string;
    id: string | null;
    status: 'promoted' | 'unchanged' | 'not_found';
  };
};

function validateOwnerCredentials(options: SeedOwnerOptions): {
  ownerEmail: string;
  ownerPassword: string;
  ownerName: string;
} {
  const rawEmail = options.ownerEmail;
  const rawPassword = options.ownerPassword;
  const missing: string[] = [];
  if (!rawEmail || rawEmail.trim().length === 0) {
    missing.push('OWNER_EMAIL');
  }
  if (!rawPassword || rawPassword.length === 0) {
    missing.push('OWNER_PASSWORD');
  }
  if (missing.length > 0 || !rawEmail || !rawPassword) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }

  const parsedEmail = emailSchema.safeParse(rawEmail);
  if (!parsedEmail.success) {
    throw new Error('Invalid environment variable: OWNER_EMAIL');
  }

  const ownerName = options.ownerName?.trim();
  return {
    ownerEmail: parsedEmail.data.toLowerCase(),
    ownerPassword: rawPassword,
    ownerName: ownerName && ownerName.length >= 2 ? ownerName : DEFAULT_OWNER_NAME,
  };
}

export async function seedOwner(
  db: RootDatabase,
  options: SeedOwnerOptions,
): Promise<SeedOwnerResult> {
  const { ownerEmail, ownerPassword, ownerName } = validateOwnerCredentials(options);

  return withTx(db, async (tx) => {
    const [existingOwner] = await tx
      .select({
        id: users.id,
        email: users.email,
        passwordHash: users.passwordHash,
        role: users.role,
        isOwner: users.isOwner,
        blockedAt: users.blockedAt,
      })
      .from(users)
      .where(and(eq(users.email, ownerEmail), isNull(users.deletedAt)));

    let ownerId: string;
    let ownerStatus: SeedOwnerResult['owner']['status'];

    if (!existingOwner) {
      const passwordHash = await hashPassword(ownerPassword);
      const [created] = await tx
        .insert(users)
        .values({
          email: ownerEmail,
          name: ownerName,
          passwordHash,
          role: 'admin',
          isOwner: true,
          locale: DEFAULT_LOCALE,
        })
        .returning({ id: users.id });

      if (!created) {
        throw new Error('Failed to create owner account');
      }

      await writeAudit(tx, {
        actorId: created.id,
        action: 'user.role_change',
        entity: 'user',
        entityId: created.id,
        before: null,
        after: { role: 'admin', isOwner: true },
      });

      ownerId = created.id;
      ownerStatus = 'inserted';
    } else {
      ownerId = existingOwner.id;
      const passwordMatches =
        existingOwner.passwordHash !== null &&
        (await verifyPassword(existingOwner.passwordHash, ownerPassword));
      const needsRoleUpdate =
        existingOwner.role !== 'admin' ||
        !existingOwner.isOwner ||
        existingOwner.blockedAt !== null;

      if (!passwordMatches || needsRoleUpdate) {
        const updates: {
          passwordHash?: string;
          role: 'admin';
          isOwner: boolean;
          blockedAt: null;
        } = {
          role: 'admin',
          isOwner: true,
          blockedAt: null,
        };
        if (!passwordMatches) {
          const now = new Date();
          updates.passwordHash = await hashPassword(ownerPassword);
          await revokeAllUserSessions(tx, existingOwner.id, now);
          await tx
            .update(passwordResets)
            .set({ usedAt: now })
            .where(and(eq(passwordResets.userId, existingOwner.id), isNull(passwordResets.usedAt)));
        }

        await tx
          .update(users)
          .set(updates)
          .where(and(eq(users.id, existingOwner.id), isNull(users.deletedAt)));

        if (existingOwner.role !== 'admin' || !existingOwner.isOwner) {
          await writeAudit(tx, {
            actorId: existingOwner.id,
            action: 'user.role_change',
            entity: 'user',
            entityId: existingOwner.id,
            before: { role: existingOwner.role, isOwner: existingOwner.isOwner },
            after: { role: 'admin', isOwner: true },
          });
        }
        ownerStatus = 'updated';
      } else {
        ownerStatus = 'unchanged';
      }
    }

    const [adminCandidate] = await tx
      .select({
        id: users.id,
        role: users.role,
      })
      .from(users)
      .where(
        and(
          eq(users.email, SEEDED_ADMIN_EMAIL),
          isNotNull(users.googleSub),
          isNull(users.blockedAt),
          isNull(users.deletedAt),
        ),
      );

    let adminPromotion: SeedOwnerResult['adminPromotion'];

    if (!adminCandidate) {
      adminPromotion = { email: SEEDED_ADMIN_EMAIL, id: null, status: 'not_found' };
    } else if (adminCandidate.role === 'admin') {
      adminPromotion = { email: SEEDED_ADMIN_EMAIL, id: adminCandidate.id, status: 'unchanged' };
    } else {
      const [promoted] = await tx
        .update(users)
        .set({ role: 'admin' })
        .where(
          and(
            eq(users.id, adminCandidate.id),
            isNotNull(users.googleSub),
            isNull(users.blockedAt),
            isNull(users.deletedAt),
          ),
        )
        .returning({ id: users.id });

      if (!promoted) {
        adminPromotion = { email: SEEDED_ADMIN_EMAIL, id: null, status: 'not_found' };
      } else {
        await writeAudit(tx, {
          actorId: ownerId,
          action: 'user.role_change',
          entity: 'user',
          entityId: adminCandidate.id,
          before: { role: adminCandidate.role },
          after: { role: 'admin' },
        });

        adminPromotion = { email: SEEDED_ADMIN_EMAIL, id: adminCandidate.id, status: 'promoted' };
      }
    }

    return {
      owner: {
        id: ownerId,
        email: ownerEmail,
        status: ownerStatus,
      },
      adminPromotion,
    };
  });
}

async function runCli(): Promise<void> {
  const env = parseEnv(process.env);
  const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
  const dbHandle = createDb({ url: env.DATABASE_URL, logger });

  try {
    const result = await seedOwner(dbHandle.db, {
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
    process.stderr.write(`seed:owner failed: ${message}\n`);
    process.exitCode = 1;
  });
}
