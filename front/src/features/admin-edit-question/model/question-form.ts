import {
  QUESTION_ACCEPTED_ANSWERS_MAX,
  QUESTION_ACCEPTED_ANSWER_MAX,
  QUESTION_DISPLAY_ANSWER_MAX,
  QUESTION_EXPLANATION_MAX,
  QUESTION_ID_RE,
  QUESTION_OPTIONS_COUNT,
  QUESTION_OPTION_MAX,
  QUESTION_SCENARIO_SET_ID_MAX,
  QUESTION_SCENARIO_TEXT_MAX,
  QUESTION_TEXT_MAX,
  type AdminQuestion,
  type AdminQuestionCreateInput,
  type QuestionType,
  type WritableQuestionBank,
} from '@/entities/admin-question';
import {
  emptyLocaleDraft,
  exceedsLocaleDraft,
  isLocaleDraftEmpty,
  toI18nInput,
  toLocaleDraft,
  type I18nInput,
  type LocaleDraft,
} from '@/shared/lib';

const RESERVED_ID_PREFIX = 'le_';

export type QuestionDraft = {
  id: string;
  topicId: string;
  bank: WritableQuestionBank;
  type: QuestionType;
  scenarioSetId: string;
  scenarioText: LocaleDraft;
  text: LocaleDraft;
  options: LocaleDraft[];
  correctIndex: number;
  acceptedAnswers: string;
  displayAnswer: LocaleDraft;
  explanation: LocaleDraft;
  isActive: boolean;
};

export type QuestionFormErrorKey =
  | 'id'
  | 'topicId'
  | 'text'
  | 'options'
  | 'acceptedAnswers'
  | 'displayAnswer'
  | 'explanation'
  | 'scenarioSetId'
  | 'scenarioText';

export type QuestionFormErrors = Partial<Record<QuestionFormErrorKey, true>>;

export function emptyQuestionDraft(topicId: string): QuestionDraft {
  return {
    id: '',
    topicId,
    bank: 'practice',
    type: 'mcq',
    scenarioSetId: '',
    scenarioText: emptyLocaleDraft(),
    text: emptyLocaleDraft(),
    options: Array.from({ length: QUESTION_OPTIONS_COUNT }, emptyLocaleDraft),
    correctIndex: 0,
    acceptedAnswers: '',
    displayAnswer: emptyLocaleDraft(),
    explanation: emptyLocaleDraft(),
    isActive: true,
  };
}

export function questionToDraft(question: AdminQuestion): QuestionDraft {
  const bank = question.bank === 'legal_en' ? 'practice' : question.bank;
  return {
    id: question.id,
    topicId: question.topicId ?? '',
    bank,
    type: question.type,
    scenarioSetId: question.scenarioSetId ?? '',
    scenarioText: toLocaleDraft(question.scenarioText),
    text: toLocaleDraft(question.text),
    options: Array.from({ length: QUESTION_OPTIONS_COUNT }, (_, index) =>
      toLocaleDraft(question.options?.[index]),
    ),
    correctIndex: question.correctIndex ?? 0,
    acceptedAnswers: (question.acceptedAnswers ?? []).join('\n'),
    displayAnswer: toLocaleDraft(question.displayAnswer),
    explanation: toLocaleDraft(question.explanation),
    isActive: question.isActive,
  };
}

export type QuestionFormResult =
  { ok: true; value: AdminQuestionCreateInput } | { ok: false; errors: QuestionFormErrors };

function invalidRequired(draft: LocaleDraft, max: number): boolean {
  return draft.uz.trim() === '' || exceedsLocaleDraft(draft, max);
}

function optionalI18n(
  draft: LocaleDraft,
  max: number,
): { value: I18nInput | null; invalid: boolean } {
  if (isLocaleDraftEmpty(draft)) return { value: null, invalid: false };
  return { value: toI18nInput(draft), invalid: invalidRequired(draft, max) };
}

export function parseAcceptedAnswers(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

export function buildQuestionInput(draft: QuestionDraft, isNew: boolean): QuestionFormResult {
  const errors: QuestionFormErrors = {};
  const id = draft.id.trim();
  const isMcq = draft.type === 'mcq';
  const needsScenario = draft.bank === 'cert_y2';

  if (isNew && id !== '' && (!QUESTION_ID_RE.test(id) || id.startsWith(RESERVED_ID_PREFIX))) {
    errors.id = true;
  }
  if (draft.topicId === '') errors.topicId = true;
  if (invalidRequired(draft.text, QUESTION_TEXT_MAX)) errors.text = true;

  if (isMcq && draft.options.some((option) => invalidRequired(option, QUESTION_OPTION_MAX))) {
    errors.options = true;
  }

  const accepted = parseAcceptedAnswers(draft.acceptedAnswers);
  if (
    !isMcq &&
    (accepted.length < 1 ||
      accepted.length > QUESTION_ACCEPTED_ANSWERS_MAX ||
      accepted.some((answer) => answer.length > QUESTION_ACCEPTED_ANSWER_MAX))
  ) {
    errors.acceptedAnswers = true;
  }

  const display = optionalI18n(draft.displayAnswer, QUESTION_DISPLAY_ANSWER_MAX);
  if (!isMcq && display.invalid) errors.displayAnswer = true;

  const explanation = optionalI18n(draft.explanation, QUESTION_EXPLANATION_MAX);
  if (explanation.invalid) errors.explanation = true;

  const scenarioSetId = draft.scenarioSetId.trim();
  if (needsScenario) {
    if (scenarioSetId === '' || scenarioSetId.length > QUESTION_SCENARIO_SET_ID_MAX) {
      errors.scenarioSetId = true;
    }
    if (invalidRequired(draft.scenarioText, QUESTION_SCENARIO_TEXT_MAX)) {
      errors.scenarioText = true;
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      ...(isNew && id !== '' ? { id } : {}),
      topicId: draft.topicId,
      bank: draft.bank,
      type: draft.type,
      scenarioSetId: needsScenario ? scenarioSetId : null,
      scenarioText: needsScenario ? toI18nInput(draft.scenarioText) : null,
      text: toI18nInput(draft.text),
      options: isMcq ? draft.options.map(toI18nInput) : null,
      correctIndex: isMcq ? draft.correctIndex : null,
      acceptedAnswers: isMcq ? null : accepted,
      displayAnswer: isMcq ? null : display.value,
      explanation: explanation.value,
      isActive: draft.isActive,
    },
  };
}
