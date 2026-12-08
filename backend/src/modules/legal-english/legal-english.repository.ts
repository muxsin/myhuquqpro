import { asc } from 'drizzle-orm';
import { collocations, legalTerms } from '../../core/db/schema/content.js';
import type { Executor } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';

export type LegalTermRow = {
  id: string;
  en: string;
  translation: I18nText;
  category: string;
  example: string | null;
  position: number;
};

export type CollocationRow = {
  id: string;
  position: number;
  phrase: string;
  meaning: I18nText;
};

export async function findAllLegalTerms(executor: Executor): Promise<LegalTermRow[]> {
  return executor
    .select({
      id: legalTerms.id,
      en: legalTerms.en,
      translation: legalTerms.translation,
      category: legalTerms.category,
      example: legalTerms.example,
      position: legalTerms.position,
    })
    .from(legalTerms)
    .orderBy(asc(legalTerms.position), asc(legalTerms.id));
}

export async function findAllCollocations(executor: Executor): Promise<CollocationRow[]> {
  return executor
    .select({
      id: collocations.id,
      position: collocations.position,
      phrase: collocations.phrase,
      meaning: collocations.meaning,
    })
    .from(collocations)
    .orderBy(asc(collocations.position), asc(collocations.id));
}
