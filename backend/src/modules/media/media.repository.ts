import { asc, desc, eq, isNull } from 'drizzle-orm';
import { lectures, topics, videos } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';
import type { LectureGroupDto } from './media.schema.js';

export type VideoRow = {
  id: string;
  title: I18nText;
  topicId: string | null;
  topicName: I18nText | null;
  youtubeId: string;
  position: number;
  createdAt: Date;
};

export async function topicExistsById(executor: Executor, topicId: string): Promise<boolean> {
  const [row] = await executor
    .select({ id: topics.id })
    .from(topics)
    .where(eq(topics.id, topicId))
    .limit(1);
  return row !== undefined;
}

export async function findActiveVideos(executor: Executor): Promise<VideoRow[]> {
  return executor
    .select({
      id: videos.id,
      title: videos.title,
      topicId: videos.topicId,
      topicName: topics.name,
      youtubeId: videos.youtubeId,
      position: videos.position,
      createdAt: videos.createdAt,
    })
    .from(videos)
    .leftJoin(topics, eq(videos.topicId, topics.id))
    .where(isNull(videos.deletedAt))
    .orderBy(asc(videos.position), desc(videos.createdAt), asc(videos.id));
}

export async function findAllLecturesGroupedByTopic(
  executor: Executor,
): Promise<LectureGroupDto[]> {
  const rows = await executor
    .select({
      topicId: topics.id,
      topicName: topics.name,
      sort: topics.sort,
      lectureId: lectures.id,
      position: lectures.position,
      heading: lectures.heading,
      body: lectures.body,
    })
    .from(topics)
    .leftJoin(lectures, eq(lectures.topicId, topics.id))
    .orderBy(asc(topics.sort), asc(topics.id), asc(lectures.position), asc(lectures.id));

  const groups = new Map<string, LectureGroupDto>();
  for (const row of rows) {
    let group = groups.get(row.topicId);
    if (!group) {
      group = {
        topicId: row.topicId,
        topicName: row.topicName,
        sort: row.sort,
        paragraphs: [],
      };
      groups.set(row.topicId, group);
    }

    if (
      row.lectureId !== null &&
      row.position !== null &&
      row.heading !== null &&
      row.body !== null
    ) {
      group.paragraphs.push({
        position: row.position,
        heading: row.heading,
        body: row.body,
      });
    }
  }

  return [...groups.values()];
}
