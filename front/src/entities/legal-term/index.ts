export {
  getLegalEnglish,
  getLegalEnglishServer,
  type GetLegalEnglishOptions,
  type GetLegalEnglishServerOptions,
} from './api/legal-english-api';
export { legalTermKeys } from './model/query-keys';
export {
  CollocationSchema,
  LegalEnglishResponseSchema,
  LegalTermSchema,
  type Collocation,
  type LegalEnglishResponse,
  type LegalTerm,
} from './model/schemas';
export { useLegalEnglish, type UseLegalEnglishOptions } from './model/use-legal-english';
