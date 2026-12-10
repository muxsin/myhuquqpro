import { z } from 'zod';

export const RANK_KEYS = [
  'talaba',
  'stajyor',
  'huquqshunos',
  'yuriskonsult',
  'notarius',
  'advokat',
  'tergovchi',
  'prokuror',
  'sudya',
  'oliy_sud_sudyasi',
  'konstitutsiyaviy_sud_sudyasi',
  'huquq_akademigi',
] as const;

export type RankKey = (typeof RANK_KEYS)[number];

export const RankInfoSchema = z.object({
  key: z.enum(RANK_KEYS),
  label: z.string().min(1),
  icon: z.string().min(1),
  minXp: z.number().int().nonnegative(),
  nextMinXp: z.number().int().positive().nullable(),
  nextLabel: z.string().min(1).nullable(),
});

export type RankInfo = z.infer<typeof RankInfoSchema>;
