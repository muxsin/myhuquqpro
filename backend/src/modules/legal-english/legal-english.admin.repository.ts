import { asc, eq } from 'drizzle-orm';
import type { OrderedRepository } from '../../core/admin/ordered-content.js';
import { collocations, legalTerms } from '../../core/db/schema/content.js';
import { slugifyTerm } from './legal-english.admin.schema.js';
import type {
  CreateCollocationInput,
  CreateTermInput,
  UpdateCollocationInput,
  UpdateTermInput,
} from './legal-english.admin.schema.js';
import type { CollocationRow, LegalTermRow } from './legal-english.repository.js';

const termColumns = {
  id: legalTerms.id,
  en: legalTerms.en,
  translation: legalTerms.translation,
  category: legalTerms.category,
  example: legalTerms.example,
  position: legalTerms.position,
};

const collocationColumns = {
  id: collocations.id,
  position: collocations.position,
  phrase: collocations.phrase,
  meaning: collocations.meaning,
};

export const adminTermsRepository: OrderedRepository<
  LegalTermRow,
  CreateTermInput,
  UpdateTermInput
> = {
  list: (executor) =>
    executor
      .select(termColumns)
      .from(legalTerms)
      .orderBy(asc(legalTerms.position), asc(legalTerms.id)),

  async findById(executor, id) {
    const [row] = await executor.select(termColumns).from(legalTerms).where(eq(legalTerms.id, id));
    return row;
  },

  async insert(tx, input, position) {
    const [row] = await tx
      .insert(legalTerms)
      .values({ ...input, id: slugifyTerm(input.en), position })
      .returning(termColumns);
    if (!row) throw new Error('Failed to insert legal term');
    return row;
  },

  async update(tx, id, patch) {
    const [row] = await tx
      .update(legalTerms)
      .set(patch)
      .where(eq(legalTerms.id, id))
      .returning(termColumns);
    return row;
  },

  async remove(tx, id) {
    await tx.delete(legalTerms).where(eq(legalTerms.id, id));
  },

  async setPosition(tx, id, position) {
    await tx.update(legalTerms).set({ position }).where(eq(legalTerms.id, id));
  },
};

export const adminCollocationsRepository: OrderedRepository<
  CollocationRow,
  CreateCollocationInput,
  UpdateCollocationInput
> = {
  list: (executor) =>
    executor
      .select(collocationColumns)
      .from(collocations)
      .orderBy(asc(collocations.position), asc(collocations.id)),

  async findById(executor, id) {
    const [row] = await executor
      .select(collocationColumns)
      .from(collocations)
      .where(eq(collocations.id, id));
    return row;
  },

  async insert(tx, input, position) {
    const [row] = await tx
      .insert(collocations)
      .values({ ...input, position })
      .returning(collocationColumns);
    if (!row) throw new Error('Failed to insert collocation');
    return row;
  },

  async update(tx, id, patch) {
    const [row] = await tx
      .update(collocations)
      .set(patch)
      .where(eq(collocations.id, id))
      .returning(collocationColumns);
    return row;
  },

  async remove(tx, id) {
    await tx.delete(collocations).where(eq(collocations.id, id));
  },

  async setPosition(tx, id, position) {
    await tx.update(collocations).set({ position }).where(eq(collocations.id, id));
  },
};
