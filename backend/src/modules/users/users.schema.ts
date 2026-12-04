import { z } from 'zod';
import { APP_LOCALES } from '../../core/config/constants.js';
import { sessionUserSchema, toSessionUser } from '../auth/auth.schema.js';
import type { SessionUser } from '../auth/auth.schema.js';

export { sessionUserSchema, toSessionUser };
export type { SessionUser };

export const updateMeBodySchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  locale: z.enum(APP_LOCALES).optional(),
});

export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;
