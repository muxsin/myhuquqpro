export {
  getConsulting,
  getConsultingServer,
  getLaws,
  getLawsServer,
  type GetConsultingOptions,
  type GetConsultingServerOptions,
  type GetLawsOptions,
  type GetLawsServerOptions,
} from './api/law-api';
export { consultingKeys, lawKeys } from './model/query-keys';
export {
  ConsultingCaseSchema,
  ConsultingResponseSchema,
  LawItemSchema,
  LawsResponseSchema,
  type ConsultingCase,
  type ConsultingResponse,
  type LawItem,
  type LawsResponse,
} from './model/schemas';
export { useConsulting, type UseConsultingOptions } from './model/use-consulting';
export { useLaws, type UseLawsOptions } from './model/use-laws';
