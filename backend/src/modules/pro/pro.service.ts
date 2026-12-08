import { z } from 'zod';
import { MS_PER_DAY, PRO_COIN_DAYS, PRO_COIN_PRICE } from '../../core/config/constants.js';
import { withTx } from '../../core/db/tx.js';
import type { Executor, RootDatabase, Tx } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { isProActive } from '../../core/pro/is-pro-active.js';
import { generateProCode, getProCodeHint, hashProCode, normalizeProCode } from './pro-code.js';
import {
  debitUserCoinsAndSetPro,
  findAndLockProCodeByHash,
  hasProPurchaseLedgerEntry,
  hasUserRedeemedCode,
  incrementProCodeUses,
  insertProCode,
  insertProEvent,
  insertProPurchaseLedger,
  lockActiveUserForProUpdate,
  updateUserProUntil,
} from './pro.repository.js';
import { createProCodeInputSchema } from './pro.schema.js';
import type {
  BuyProWithCoinsResponse,
  CreateProCodeInput,
  CreatedProCode,
  RedeemProResponse,
} from './pro.schema.js';

export { isProActive, isProActive as isActive };
export type { ProSubject } from '../../core/pro/is-pro-active.js';

export const PRO_CODE_INVALID_MESSAGE = 'Invalid or expired PRO code';

const uuidSchema = z.uuid();

export type ProServiceDeps = {
  db: RootDatabase;
  now?: (() => Date) | undefined;
  onBeforeCommit?: ((tx: Tx) => Promise<void>) | undefined;
};

export type ProService = {
  createCode(input?: CreateProCodeInput, executor?: Executor): Promise<CreatedProCode>;
  redeem(userId: string, rawCode: string): Promise<RedeemProResponse>;
  buyWithCoins(userId: string, requestId: string): Promise<BuyProWithCoinsResponse>;
};

export function extendProUntil(currentProUntil: Date | null, days: number, now: Date): Date {
  const baseMs =
    currentProUntil !== null && currentProUntil.getTime() > now.getTime()
      ? currentProUntil.getTime()
      : now.getTime();
  return new Date(baseMs + days * MS_PER_DAY);
}

export function createProService({ db, now, onBeforeCommit }: ProServiceDeps): ProService {
  const currentNow = now ?? (() => new Date());

  return {
    async createCode(input: CreateProCodeInput = {}, executor: Executor = db) {
      const parsed = createProCodeInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Invalid PRO code options',
          parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        );
      }

      const { durationDays, maxUses } = parsed.data;
      const expiresAt = parsed.data.expiresAt ?? null;
      const trimmedNote = parsed.data.note?.trim() ?? '';
      const note = trimmedNote.length > 0 ? trimmedNote : null;
      const createdBy = parsed.data.createdBy ?? null;

      const code = generateProCode();
      const row = await insertProCode(executor, {
        codeHash: hashProCode(code),
        codeHint: getProCodeHint(code),
        durationDays,
        maxUses,
        expiresAt,
        note,
        createdBy,
      });

      return {
        id: row.id,
        code,
        codeHint: row.codeHint,
        durationDays: row.durationDays,
        maxUses: row.maxUses,
        expiresAt: row.expiresAt,
        note: row.note,
        createdBy: row.createdBy,
        createdAt: row.createdAt,
      };
    },

    async redeem(userId: string, rawCode: string) {
      const normalized = normalizeProCode(rawCode);
      if (normalized.length === 0) {
        throw new AppError('PRO_CODE_INVALID', PRO_CODE_INVALID_MESSAGE);
      }

      const codeHash = hashProCode(normalized);

      return withTx(db, async (tx) => {
        const nowTime = currentNow();
        const proCode = await findAndLockProCodeByHash(tx, codeHash);
        if (!proCode) {
          throw new AppError('PRO_CODE_INVALID', PRO_CODE_INVALID_MESSAGE);
        }
        if (proCode.revokedAt !== null) {
          throw new AppError('PRO_CODE_INVALID', PRO_CODE_INVALID_MESSAGE);
        }
        if (proCode.expiresAt !== null && proCode.expiresAt.getTime() <= nowTime.getTime()) {
          throw new AppError('PRO_CODE_INVALID', PRO_CODE_INVALID_MESSAGE);
        }

        if (await hasUserRedeemedCode(tx, proCode.id, userId)) {
          throw new AppError('PRO_CODE_ALREADY_USED', 'You have already used this PRO code');
        }
        if (proCode.usesCount >= proCode.maxUses) {
          throw new AppError('PRO_CODE_INVALID', PRO_CODE_INVALID_MESSAGE);
        }

        const user = await lockActiveUserForProUpdate(tx, userId);
        if (!user) {
          throw new AppError('UNAUTHORIZED', 'Authentication required');
        }

        const nextProUntil = extendProUntil(user.proUntil, proCode.durationDays, nowTime);
        const incremented = await incrementProCodeUses(tx, proCode.id);
        if (!incremented) {
          throw new AppError('PRO_CODE_INVALID', PRO_CODE_INVALID_MESSAGE);
        }

        await updateUserProUntil(tx, user.id, nextProUntil);
        await insertProEvent(tx, {
          userId: user.id,
          source: 'code',
          codeId: proCode.id,
          days: proCode.durationDays,
          proUntilAfter: nextProUntil,
          createdBy: user.id,
        });

        if (onBeforeCommit) {
          await onBeforeCommit(tx);
        }

        return {
          proUntil: nextProUntil.toISOString(),
          days: proCode.durationDays,
        };
      });
    },

    async buyWithCoins(userId: string, requestId: string) {
      if (!uuidSchema.safeParse(requestId).success) {
        throw new AppError('VALIDATION_ERROR', 'Invalid requestId');
      }

      return withTx(db, async (tx) => {
        const nowTime = currentNow();
        const user = await lockActiveUserForProUpdate(tx, userId);
        if (!user) {
          throw new AppError('UNAUTHORIZED', 'Authentication required');
        }

        if (await hasProPurchaseLedgerEntry(tx, user.id, requestId)) {
          return {
            proUntil: user.proUntil ? user.proUntil.toISOString() : null,
            coins: user.coins,
            days: PRO_COIN_DAYS,
          };
        }

        if (user.coins < PRO_COIN_PRICE) {
          throw new AppError('NOT_ENOUGH_COINS', 'Not enough coins to buy PRO');
        }

        const nextProUntil = extendProUntil(user.proUntil, PRO_COIN_DAYS, nowTime);
        await insertProPurchaseLedger(tx, {
          userId: user.id,
          coinsDelta: -PRO_COIN_PRICE,
          requestId,
        });

        const updatedUser = await debitUserCoinsAndSetPro(tx, {
          userId: user.id,
          price: PRO_COIN_PRICE,
          proUntil: nextProUntil,
        });
        if (!updatedUser) {
          throw new AppError('NOT_ENOUGH_COINS', 'Not enough coins to buy PRO');
        }

        await insertProEvent(tx, {
          userId: user.id,
          source: 'coins',
          codeId: null,
          days: PRO_COIN_DAYS,
          proUntilAfter: nextProUntil,
          createdBy: user.id,
        });

        if (onBeforeCommit) {
          await onBeforeCommit(tx);
        }

        return {
          proUntil: nextProUntil.toISOString(),
          coins: updatedUser.coins,
          days: PRO_COIN_DAYS,
        };
      });
    },
  };
}
