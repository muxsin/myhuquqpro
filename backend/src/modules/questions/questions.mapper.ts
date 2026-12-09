import { QUESTION_READ_ONLY_BANK } from '../../core/config/questions.js';
import type { QuestionRow, QuestionValues } from './questions.repository.js';
import type { AdminQuestionDto, CreateQuestionBody, QuestionItem } from './questions.schema.js';

export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, nested: unknown) => {
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      return Object.fromEntries(
        Object.entries(nested as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)),
      );
    }
    return nested;
  });
}

export function rowToComparable(row: QuestionRow) {
  return {
    id: row.id,
    topicId: row.topicId,
    type: row.type,
    bank: row.bank,
    scenarioSetId: row.scenarioSetId,
    scenarioText: row.scenarioText,
    text: row.text,
    options: row.options,
    correctIndex: row.correctIndex,
    acceptedAnswers: row.acceptedAnswers,
    displayAnswer: row.displayAnswer,
    explanation: row.explanation,
    isActive: row.isActive,
  };
}

export function toDto(row: QuestionRow): AdminQuestionDto {
  return {
    ...rowToComparable(row),
    readOnly: row.bank === QUESTION_READ_ONLY_BANK,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function itemToValues(item: QuestionItem | CreateQuestionBody): QuestionValues {
  return {
    topicId: item.topicId,
    type: item.type,
    bank: item.bank,
    scenarioSetId: item.scenarioSetId,
    scenarioText: item.scenarioText,
    text: item.text,
    options: item.options,
    correctIndex: item.correctIndex,
    acceptedAnswers: item.acceptedAnswers,
    displayAnswer: item.displayAnswer,
    explanation: item.explanation,
    isActive: item.isActive,
  };
}
