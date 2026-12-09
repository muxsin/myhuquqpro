import { asc, eq, isNull, and, sql } from 'drizzle-orm';
import { topics, videos } from '../../core/db/schema/content.js';
import type { Executor, Tx } from '../../core/db/tx.js';
import type { OrderedRepository } from '../../core/admin/ordered-content.js';
import type { I18nText } from '../../core/db/types.js';
import type { CreateVideoInput, UpdateVideoInput } from './media.admin.schema.js';

export type AdminVideoRow = {
  id: string;
  title: I18nText;
  topicId: string | null;
  youtubeId: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
};

const columns = {
  id: videos.id,
  title: videos.title,
  topicId: videos.topicId,
  youtubeId: videos.youtubeId,
  position: videos.position,
  createdAt: videos.createdAt,
  updatedAt: videos.updatedAt,
};

export async function topicExists(executor: Executor, topicId: string): Promise<boolean> {
  const [row] = await executor.select({ id: topics.id }).from(topics).where(eq(topics.id, topicId));
  return row !== undefined;
}

export const adminVideosRepository: OrderedRepository<
  AdminVideoRow,
  CreateVideoInput,
  UpdateVideoInput
> = {
  list: (executor) =>
    executor
      .select(columns)
      .from(videos)
      .where(isNull(videos.deletedAt))
      .orderBy(asc(videos.position), asc(videos.id)),

  async findById(executor, id) {
    const [row] = await executor
      .select(columns)
      .from(videos)
      .where(and(eq(videos.id, id), isNull(videos.deletedAt)));
    return row;
  },

  async insert(tx: Tx, input, position) {
    const [row] = await tx
      .insert(videos)
      .values({ ...input, position })
      .returning(columns);
    if (!row) throw new Error('Failed to insert video');
    return row;
  },

  async update(tx, id, patch) {
    const [row] = await tx
      .update(videos)
      .set(patch)
      .where(and(eq(videos.id, id), isNull(videos.deletedAt)))
      .returning(columns);
    return row;
  },

  async remove(tx, id) {
    await tx
      .update(videos)
      .set({ deletedAt: sql`now()` })
      .where(and(eq(videos.id, id), isNull(videos.deletedAt)));
  },

  async setPosition(tx, id, position) {
    await tx.update(videos).set({ position }).where(eq(videos.id, id));
  },
};
