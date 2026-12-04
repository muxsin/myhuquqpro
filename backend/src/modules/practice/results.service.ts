import { ATTEMPT_GRADES } from '../../core/attempts/policy.js';
import type { AttemptGrade } from '../../core/attempts/policy.js';
import { RESULTS_PAGE_SIZE } from '../../core/config/constants.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import { findFinishedResultsPage } from './results.repository.js';
import type { FinishedAttemptRow } from './results.repository.js';
import { resultsCursorPayloadSchema } from './results.schema.js';
import type { ResultItem, ResultsCursorPayload, ResultsResponse } from './results.schema.js';

export type ResultsServiceDeps = {
  db: RootDatabase;
  pageSize?: number | undefined;
};

export type ResultsService = {
  list: (userId: string, cursor?: string) => Promise<ResultsResponse>;
};

export function encodeResultsCursor(payload: ResultsCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeResultsCursor(raw: string): ResultsCursorPayload {
  try {
    const decoded = Buffer.from(raw, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(decoded);
    const result = resultsCursorPayloadSchema.safeParse(parsed);
    if (!result.success) {
      throw new AppError('VALIDATION_ERROR', 'Invalid cursor');
    }
    return result.data;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('VALIDATION_ERROR', 'Invalid cursor');
  }
}

function parseGrade(grade: string | null): AttemptGrade | null {
  if (grade === null) return null;
  return (ATTEMPT_GRADES as readonly string[]).includes(grade) ? (grade as AttemptGrade) : null;
}

function toResultItem(row: FinishedAttemptRow): ResultItem {
  const finishedAt = row.finishedAt ?? new Date(row.cursorFinishedAt);
  return {
    id: row.id,
    kind: row.kind,
    topicId: row.topicId,
    topicName: row.topicName,
    questionCount: row.questionCount,
    correctCount: row.correctCount,
    percent: row.percent,
    grade: parseGrade(row.grade),
    coinsAwarded: row.coinsAwarded,
    xpAwarded: row.xpAwarded,
    startedAt: row.startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
  };
}

export function createResultsService({
  db,
  pageSize = RESULTS_PAGE_SIZE,
}: ResultsServiceDeps): ResultsService {
  return {
    async list(userId, rawCursor) {
      const cursor = rawCursor !== undefined ? decodeResultsCursor(rawCursor) : null;
      const rows = await findFinishedResultsPage(db, {
        userId,
        cursor,
        limit: pageSize,
      });

      const hasMore = rows.length > pageSize;
      const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
      const lastRow = pageRows.at(-1);

      const nextCursor =
        hasMore && lastRow
          ? encodeResultsCursor({ finishedAt: lastRow.cursorFinishedAt, id: lastRow.id })
          : null;

      return {
        items: pageRows.map(toResultItem),
        nextCursor,
      };
    },
  };
}
