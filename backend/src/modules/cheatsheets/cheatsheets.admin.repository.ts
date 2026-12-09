import { asc, eq } from 'drizzle-orm';
import type { OrderedRepository } from '../../core/admin/ordered-content.js';
import { cheatsheetItems } from '../../core/db/schema/content.js';
import type { CheatsheetItemRow } from './cheatsheets.repository.js';
import type { CreateCheatsheetInput, UpdateCheatsheetInput } from './cheatsheets.admin.schema.js';

const columns = {
  id: cheatsheetItems.id,
  position: cheatsheetItems.position,
  topic: cheatsheetItems.topic,
  metric: cheatsheetItems.metric,
  rule: cheatsheetItems.rule,
};

export const adminCheatsheetRepository: OrderedRepository<
  CheatsheetItemRow,
  CreateCheatsheetInput,
  UpdateCheatsheetInput
> = {
  list: (executor) =>
    executor
      .select(columns)
      .from(cheatsheetItems)
      .orderBy(asc(cheatsheetItems.position), asc(cheatsheetItems.id)),

  async findById(executor, id) {
    const [row] = await executor
      .select(columns)
      .from(cheatsheetItems)
      .where(eq(cheatsheetItems.id, id));
    return row;
  },

  async insert(tx, input, position) {
    const [row] = await tx
      .insert(cheatsheetItems)
      .values({ ...input, position })
      .returning(columns);
    if (!row) throw new Error('Failed to insert cheatsheet item');
    return row;
  },

  async update(tx, id, patch) {
    const [row] = await tx
      .update(cheatsheetItems)
      .set(patch)
      .where(eq(cheatsheetItems.id, id))
      .returning(columns);
    return row;
  },

  async remove(tx, id) {
    await tx.delete(cheatsheetItems).where(eq(cheatsheetItems.id, id));
  },

  async setPosition(tx, id, position) {
    await tx.update(cheatsheetItems).set({ position }).where(eq(cheatsheetItems.id, id));
  },
};
