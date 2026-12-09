export const QUESTION_BANKS = ['practice', 'cert_y1', 'cert_y2', 'cert_open', 'legal_en'] as const;
export type QuestionBankKey = (typeof QUESTION_BANKS)[number];
export const QUESTION_WRITABLE_BANKS = ['practice', 'cert_y1', 'cert_y2', 'cert_open'] as const;
export const QUESTION_READ_ONLY_BANK = 'legal_en';
export const QUESTION_TYPES = ['mcq', 'open'] as const;

export const QUESTION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const QUESTION_RESERVED_ID_PREFIX = 'le_';
export const QUESTION_GENERATED_ID_PREFIX = 'q_';
export const QUESTION_TOPIC_ID_RE = /^[a-z0-9_]{1,40}$/;
export const QUESTION_SCENARIO_SET_ID_MAX = 64;

export const QUESTION_TEXT_MAX = 5_000;
export const QUESTION_OPTION_MAX = 1_000;
export const QUESTION_EXPLANATION_MAX = 10_000;
export const QUESTION_SCENARIO_TEXT_MAX = 20_000;
export const QUESTION_ACCEPTED_ANSWER_MAX = 300;
export const QUESTION_ACCEPTED_ANSWERS_MAX = 20;
export const QUESTION_DISPLAY_ANSWER_MAX = 1_000;

export const QUESTION_ADMIN_PAGE_SIZE_DEFAULT = 20;
export const QUESTION_ADMIN_PAGE_SIZE_MAX = 50;
export const QUESTION_SEARCH_MIN = 2;
export const QUESTION_SEARCH_MAX = 120;

export const QUESTION_IMPORT_MAX_ITEMS = 2_000;
export const QUESTION_IMPORT_JSON_LIMIT = '5mb';
export const QUESTION_IMPORT_RATE_LIMIT = 5;
export const QUESTION_IMPORT_DRY_RUN_RATE_LIMIT = 30;
export const QUESTION_IMPORT_RATE_WINDOW_MS = 60 * 60_000;
export const QUESTION_IMPORT_BATCH_SIZE = 200;
export const QUESTION_IMPORT_ERRORS_MAX = 500;
export const QUESTION_EXPORT_FILENAME = 'questions-export.json';

export const TOPIC_ID_RE = /^[a-z0-9_]{1,40}$/;
export const TOPIC_ICON_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const TOPIC_ICON_MAX = 40;
export const TOPIC_SORT_MAX = 10_000;
export const TOPIC_NAME_MAX = 200;
export const TOPIC_DESCRIPTION_MAX = 1_000;

export const LECTURE_HEADING_MAX = 300;
export const LECTURE_BODY_MAX = 100_000;
export const LECTURE_PAGE_SIZE_DEFAULT = 20;
export const LECTURE_PAGE_SIZE_MAX = 50;
export const LECTURE_REORDER_MAX = 200;
