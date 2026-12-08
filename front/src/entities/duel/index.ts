export {
  createDuel,
  getDuel,
  getMyDuels,
  joinDuel,
  type DuelRequestOptions,
  type GetMyDuelsOptions,
} from './api/duel-api';
export { formatDuration } from './lib/format-duration';
export { duelKeys } from './model/query-keys';
export {
  CreateDuelBodySchema,
  CreateDuelResponseSchema,
  DuelMeSchema,
  DuelModeSchema,
  DuelResultSchema,
  DuelSeatViewSchema,
  DuelStatusSchema,
  DuelViewResponseSchema,
  JoinDuelResponseSchema,
  MyDuelItemSchema,
  MyDuelsResponseSchema,
  type CreateDuelBody,
  type CreateDuelResponse,
  type DuelMe,
  type DuelMode,
  type DuelResult,
  type DuelSeatView,
  type DuelStatus,
  type DuelViewResponse,
  type JoinDuelResponse,
  type MyDuelItem,
  type MyDuelsResponse,
} from './model/schemas';
export { useDuel, type UseDuelOptions } from './model/use-duel';
export { useMyDuels, type UseMyDuelsOptions } from './model/use-my-duels';
export { DuelStatusBadge, type DuelStatusBadgeProps } from './ui/duel-status-badge';
