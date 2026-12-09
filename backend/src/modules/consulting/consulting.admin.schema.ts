import { z } from 'zod';
import {
  boundedI18n,
  boundedText,
  httpsUrlSchema,
  nonEmptyPatch,
} from '../../core/admin/content-schema.js';
import { ADMIN_LONG_TEXT_MAX, ADMIN_SHORT_TEXT_MAX } from '../../core/config/admin-content.js';

const caseShape = {
  badge: boundedI18n(ADMIN_SHORT_TEXT_MAX),
  title: boundedI18n(ADMIN_SHORT_TEXT_MAX),
  solution: boundedI18n(ADMIN_LONG_TEXT_MAX),
};

export const createCaseBodySchema = z.object(caseShape).strict();
export type CreateCaseInput = z.output<typeof createCaseBodySchema>;

export const updateCaseBodySchema = nonEmptyPatch(z.object(caseShape).partial().strict());
export type UpdateCaseInput = z.output<typeof updateCaseBodySchema>;

const lawShape = {
  number: boundedText(ADMIN_SHORT_TEXT_MAX),
  title: boundedI18n(ADMIN_SHORT_TEXT_MAX),
  url: httpsUrlSchema,
};

export const createLawBodySchema = z.object(lawShape).strict();
export type CreateLawInput = z.output<typeof createLawBodySchema>;

export const updateLawBodySchema = nonEmptyPatch(z.object(lawShape).partial().strict());
export type UpdateLawInput = z.output<typeof updateLawBodySchema>;
