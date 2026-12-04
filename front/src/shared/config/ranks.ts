import {
  Award,
  Briefcase,
  Gavel,
  GraduationCap,
  Landmark,
  NotebookPen,
  Scale,
  ScrollText,
  Search,
  Shield,
  ShieldCheck,
  Stamp,
  type LucideIcon,
} from 'lucide-react';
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

export const RANK_ICON_KEYS = [
  'graduation-cap',
  'notebook-pen',
  'scale',
  'briefcase',
  'stamp',
  'shield',
  'search',
  'shield-check',
  'gavel',
  'landmark',
  'scroll-text',
  'award',
] as const;

export type RankIconKey = (typeof RANK_ICON_KEYS)[number];

export const RANK_ICON_MAP: Readonly<Record<RankIconKey, LucideIcon>> = {
  'graduation-cap': GraduationCap,
  'notebook-pen': NotebookPen,
  scale: Scale,
  briefcase: Briefcase,
  stamp: Stamp,
  shield: Shield,
  search: Search,
  'shield-check': ShieldCheck,
  gavel: Gavel,
  landmark: Landmark,
  'scroll-text': ScrollText,
  award: Award,
};

export function getRankIcon(iconKey: string): LucideIcon {
  if (Object.hasOwn(RANK_ICON_MAP, iconKey)) {
    return RANK_ICON_MAP[iconKey as RankIconKey];
  }
  return GraduationCap;
}
