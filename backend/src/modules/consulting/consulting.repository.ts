import { asc } from 'drizzle-orm';
import { consultingCases, laws } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type ConsultingCaseRow = {
  id: string;
  position: number;
  badge: I18nText;
  title: I18nText;
  solution: I18nText;
};

export type LawRow = {
  id: string;
  position: number;
  number: string;
  title: I18nText;
  url: string;
};

export async function findAllConsultingCases(executor: Executor): Promise<ConsultingCaseRow[]> {
  return executor
    .select({
      id: consultingCases.id,
      position: consultingCases.position,
      badge: consultingCases.badge,
      title: consultingCases.title,
      solution: consultingCases.solution,
    })
    .from(consultingCases)
    .orderBy(asc(consultingCases.position), asc(consultingCases.id));
}

export async function findAllLaws(executor: Executor): Promise<LawRow[]> {
  return executor
    .select({
      id: laws.id,
      position: laws.position,
      number: laws.number,
      title: laws.title,
      url: laws.url,
    })
    .from(laws)
    .orderBy(asc(laws.position), asc(laws.id));
}
