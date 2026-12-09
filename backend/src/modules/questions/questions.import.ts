import {
  QUESTION_IMPORT_ERRORS_MAX,
  QUESTION_READ_ONLY_BANK,
} from '../../core/config/questions.js';
import type { Executor } from '../../core/db/tx.js';
import { canonical, itemToValues, rowToComparable } from './questions.mapper.js';
import {
  findExistingScenarioSetIds,
  findExistingTopicIds,
  findQuestionsByIdsIncludingDeleted,
} from './questions.repository.js';
import type { QuestionValues } from './questions.repository.js';
import { questionItemSchema } from './questions.schema.js';
import type { ImportError, ImportQuestionsResponse, QuestionItem } from './questions.schema.js';

export type ImportPlan = {
  creates: (QuestionValues & { id: string })[];
  updates: (QuestionValues & { id: string })[];
  unchanged: number;
  errors: ImportError[];
};

function parseItems(rawItems: readonly unknown[]): {
  valid: { index: number; item: QuestionItem }[];
  errors: ImportError[];
} {
  const errors: ImportError[] = [];
  const valid: { index: number; item: QuestionItem }[] = [];
  const firstIndexById = new Map<string, number>();

  rawItems.forEach((raw, index) => {
    const parsed = questionItemSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({ index, path: issue.path.join('.'), message: issue.message });
      }
      return;
    }
    const firstIndex = firstIndexById.get(parsed.data.id);
    if (firstIndex !== undefined) {
      errors.push({
        index,
        path: 'id',
        message: `Duplicate id, first used at index ${firstIndex}`,
      });
      return;
    }
    firstIndexById.set(parsed.data.id, index);
    valid.push({ index, item: parsed.data });
  });
  return { valid, errors };
}

export async function planImport(
  executor: Executor,
  rawItems: readonly unknown[],
): Promise<ImportPlan> {
  const { valid, errors } = parseItems(rawItems);

  const [topicIds, scenarioIds, existingRows] = await Promise.all([
    findExistingTopicIds(executor, [...new Set(valid.map(({ item }) => item.topicId))]),
    findExistingScenarioSetIds(executor, [
      ...new Set(
        valid.flatMap(({ item }) => (item.scenarioSetId === null ? [] : [item.scenarioSetId])),
      ),
    ]),
    findQuestionsByIdsIncludingDeleted(
      executor,
      valid.map(({ item }) => item.id),
    ),
  ]);
  const existingById = new Map(existingRows.map((row) => [row.id, row]));

  const creates: ImportPlan['creates'] = [];
  const updates: ImportPlan['updates'] = [];
  let unchanged = 0;

  for (const { index, item } of valid) {
    let rejected = false;
    if (!topicIds.has(item.topicId)) {
      errors.push({ index, path: 'topicId', message: 'Topic does not exist' });
      rejected = true;
    }
    if (item.scenarioSetId !== null && !scenarioIds.has(item.scenarioSetId)) {
      errors.push({ index, path: 'scenarioSetId', message: 'Scenario set does not exist' });
      rejected = true;
    }
    const existing = existingById.get(item.id);
    if (existing?.deletedAt) {
      errors.push({ index, path: 'id', message: 'Id belongs to a deleted question' });
      rejected = true;
    } else if (existing?.bank === QUESTION_READ_ONLY_BANK) {
      errors.push({ index, path: 'id', message: 'Id belongs to a read-only bank' });
      rejected = true;
    }
    if (rejected) continue;

    const values = { id: item.id, ...itemToValues(item) };
    if (!existing) {
      creates.push(values);
    } else if (canonical(rowToComparable(existing)) === canonical(item)) {
      unchanged += 1;
    } else {
      updates.push(values);
    }
  }

  errors.sort((a, b) => a.index - b.index || a.path.localeCompare(b.path));
  return { creates, updates, unchanged, errors };
}

export function summarizePlan(plan: ImportPlan, applied: boolean): ImportQuestionsResponse {
  return {
    create: plan.creates.length,
    update: plan.updates.length,
    unchanged: plan.unchanged,
    errors: plan.errors.slice(0, QUESTION_IMPORT_ERRORS_MAX),
    applied,
  };
}
