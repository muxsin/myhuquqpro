import { z } from 'zod';
import {
  PRO_CODE_DEFAULT_DAYS,
  PRO_CODE_DEFAULT_MAX_USES,
  PRO_CODE_MAX_DAYS,
  PRO_CODE_MAX_USES,
} from '../../core/config/constants.js';

export const redeemProBodySchema = z.object({
  code: z.string().max(64),
});

export type RedeemProBody = z.infer<typeof redeemProBodySchema>;

export const redeemProResponseSchema = z.object({
  proUntil: z.string(),
  days: z.number().int().positive(),
});

export type RedeemProResponse = z.infer<typeof redeemProResponseSchema>;

export const buyProWithCoinsBodySchema = z.object({
  requestId: z.uuid(),
});

export type BuyProWithCoinsBody = z.infer<typeof buyProWithCoinsBodySchema>;

export const buyProWithCoinsResponseSchema = z.object({
  proUntil: z.string().nullable(),
  coins: z.number().int().nonnegative(),
  days: z.number().int().positive(),
});

export type BuyProWithCoinsResponse = z.infer<typeof buyProWithCoinsResponseSchema>;

export const createProCodeInputSchema = z.object({
  durationDays: z.number().int().min(1).max(PRO_CODE_MAX_DAYS).default(PRO_CODE_DEFAULT_DAYS),
  maxUses: z.number().int().min(1).max(PRO_CODE_MAX_USES).default(PRO_CODE_DEFAULT_MAX_USES),
  expiresAt: z.date().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  createdBy: z.uuid().nullable().optional(),
});

export type CreateProCodeInput = z.input<typeof createProCodeInputSchema>;

export type CreatedProCode = {
  id: string;
  code: string;
  codeHint: string;
  durationDays: number;
  maxUses: number;
  expiresAt: Date | null;
  note: string | null;
  createdBy: string | null;
  createdAt: Date;
};
