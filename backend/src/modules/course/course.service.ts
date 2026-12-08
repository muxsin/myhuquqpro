import { invalidateCache, readJsonCache, writeJsonCache } from '../../core/cache/json-cache.js';
import type { RedisHandle } from '../../core/cache/redis.js';
import {
  CACHE_OP_TIMEOUT_MS,
  COURSE_S2_PASS_PERCENT,
  COURSE_S3_PASS_PERCENT,
  LECTURES_CACHE_PREFIX,
  LECTURES_CACHE_TTL_SECONDS,
} from '../../core/config/constants.js';
import type { CourseProgress } from '../../core/db/schema/activity.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import {
  findCertificateByUserAndTopic,
  findCertificateCodesByUser,
} from './certificates.repository.js';
import {
  findAllTopicsOrdered,
  findCourseProgressByUser,
  findCourseProgressByUserAndTopic,
  findLecturesByTopicId,
  findTopicById,
  upsertCourseRead,
} from './course.repository.js';
import { cachedTopicLecturesSchema } from './course.schema.js';
import type {
  CourseListResponse,
  CourseProgressView,
  CourseStagesView,
  CourseWorkspaceResponse,
  MarkCourseReadResponse,
} from './course.schema.js';

export type CourseServiceDeps = {
  db: RootDatabase;
  redis: RedisHandle | null;
  logger: Logger;
  now?: (() => Date) | undefined;
  cacheTimeoutMs?: number | undefined;
};

export type CourseService = {
  listCourse: (userId: string | null) => Promise<CourseListResponse>;
  getWorkspace: (topicId: string, userId: string | null) => Promise<CourseWorkspaceResponse>;
  markRead: (userId: string, topicId: string) => Promise<MarkCourseReadResponse>;
  invalidateLecturesCache: (topicId: string) => Promise<void>;
};

export function lecturesCacheKey(topicId: string): string {
  return `${LECTURES_CACHE_PREFIX}${topicId}`;
}

function emptyProgress(): CourseProgressView {
  return {
    readAt: null,
    s2Best: null,
    s2PassedAt: null,
    s3Best: null,
    s3PassedAt: null,
  };
}

function toProgressView(row: CourseProgress | undefined): CourseProgressView {
  if (!row) return emptyProgress();
  return {
    readAt: row.readAt ? row.readAt.toISOString() : null,
    s2Best: row.s2Best,
    s2PassedAt: row.s2PassedAt ? row.s2PassedAt.toISOString() : null,
    s3Best: row.s3Best,
    s3PassedAt: row.s3PassedAt ? row.s3PassedAt.toISOString() : null,
  };
}

function toStagesView(progress: CourseProgressView): CourseStagesView {
  const s1Read = progress.readAt !== null;
  const s2Passed = progress.s2Best !== null && progress.s2Best >= COURSE_S2_PASS_PERCENT;
  const s3Passed = progress.s3Best !== null && progress.s3Best >= COURSE_S3_PASS_PERCENT;
  return {
    s1Read,
    s2Unlocked: s1Read,
    s2Passed,
    s3Unlocked: s2Passed,
    s3Passed,
  };
}

export function createCourseService({
  db,
  redis,
  logger,
  now: getNow = () => new Date(),
  cacheTimeoutMs = CACHE_OP_TIMEOUT_MS,
}: CourseServiceDeps): CourseService {
  return {
    async listCourse(userId) {
      const topicRows = await findAllTopicsOrdered(db);
      if (userId === null) {
        return {
          topics: topicRows.map((topic) => ({
            ...topic,
            progress: emptyProgress(),
            certificateCode: null,
          })),
        };
      }

      const [progressRows, certRows] = await Promise.all([
        findCourseProgressByUser(db, userId),
        findCertificateCodesByUser(db, userId),
      ]);
      const progressByTopic = new Map(progressRows.map((row) => [row.topicId, row]));
      const certByTopic = new Map(certRows.map((row) => [row.topicId, row.publicCode]));

      return {
        topics: topicRows.map((topic) => ({
          ...topic,
          progress: toProgressView(progressByTopic.get(topic.id)),
          certificateCode: certByTopic.get(topic.id) ?? null,
        })),
      };
    },

    async getWorkspace(topicId, userId) {
      const key = lecturesCacheKey(topicId);
      let publicContent = await readJsonCache({
        redis,
        logger,
        key,
        schema: cachedTopicLecturesSchema,
        timeoutMs: cacheTimeoutMs,
      });

      if (!publicContent) {
        const topic = await findTopicById(db, topicId);
        if (!topic) {
          throw new AppError('NOT_FOUND', 'Topic not found');
        }
        const lectureRows = await findLecturesByTopicId(db, topic.id);
        publicContent = {
          topic,
          lectures: lectureRows,
        };
        await writeJsonCache({
          redis,
          logger,
          key,
          value: publicContent,
          ttlSeconds: LECTURES_CACHE_TTL_SECONDS,
          timeoutMs: cacheTimeoutMs,
        });
      }

      let progress = emptyProgress();
      let certificateCode: string | null = null;
      if (userId !== null) {
        const [progressRow, certRow] = await Promise.all([
          findCourseProgressByUserAndTopic(db, userId, publicContent.topic.id),
          findCertificateByUserAndTopic(db, userId, publicContent.topic.id),
        ]);
        progress = toProgressView(progressRow);
        certificateCode = certRow?.publicCode ?? null;
      }

      return {
        topic: publicContent.topic,
        lectures: publicContent.lectures,
        progress,
        stages: toStagesView(progress),
        certificateCode,
      };
    },

    async markRead(userId, topicId) {
      const topic = await findTopicById(db, topicId);
      if (!topic) {
        throw new AppError('NOT_FOUND', 'Topic not found');
      }
      const updated = await upsertCourseRead(db, userId, topic.id, getNow());
      return { progress: toProgressView(updated) };
    },

    async invalidateLecturesCache(topicId) {
      await invalidateCache({
        redis,
        logger,
        key: lecturesCacheKey(topicId),
        timeoutMs: cacheTimeoutMs,
      });
    },
  };
}
