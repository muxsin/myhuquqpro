import { z } from 'zod';
import { boundedI18n, nonEmptyPatch } from '../../core/admin/content-schema.js';
import { ADMIN_LONG_TEXT_MAX, ADMIN_SHORT_TEXT_MAX } from '../../core/config/admin-content.js';

const shape = {
  topic: boundedI18n(ADMIN_SHORT_TEXT_MAX),
  metric: boundedI18n(ADMIN_SHORT_TEXT_MAX),
  rule: boundedI18n(ADMIN_LONG_TEXT_MAX),
};

export const createCheatsheetBodySchema = z.object(shape).strict();
export type CreateCheatsheetInput = z.output<typeof createCheatsheetBodySchema>;

export const updateCheatsheetBodySchema = nonEmptyPatch(z.object(shape).partial().strict());
export type UpdateCheatsheetInput = z.output<typeof updateCheatsheetBodySchema>;
