import { asc } from 'drizzle-orm';
import { cheatsheetItems } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type CheatsheetItemRow = {
  id: string;
  position: number;
  topic: I18nText;
  metric: I18nText;
  rule: I18nText;
};

export async function findAllCheatsheetItems(executor: Executor): Promise<CheatsheetItemRow[]> {
  return executor
    .select({
      id: cheatsheetItems.id,
      position: cheatsheetItems.position,
      topic: cheatsheetItems.topic,
      metric: cheatsheetItems.metric,
      rule: cheatsheetItems.rule,
    })
    .from(cheatsheetItems)
    .orderBy(asc(cheatsheetItems.position), asc(cheatsheetItems.id));
}
