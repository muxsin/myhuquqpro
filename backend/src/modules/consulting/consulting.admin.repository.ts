import { asc, eq } from 'drizzle-orm';
import type { OrderedRepository } from '../../core/admin/ordered-content.js';
import { consultingCases, laws } from '../../core/db/schema/content.js';
import type {
  CreateCaseInput,
  CreateLawInput,
  UpdateCaseInput,
  UpdateLawInput,
} from './consulting.admin.schema.js';
import type { ConsultingCaseRow, LawRow } from './consulting.repository.js';

const caseColumns = {
  id: consultingCases.id,
  position: consultingCases.position,
  badge: consultingCases.badge,
  title: consultingCases.title,
  solution: consultingCases.solution,
};

const lawColumns = {
  id: laws.id,
  position: laws.position,
  number: laws.number,
  title: laws.title,
  url: laws.url,
};

export const adminCasesRepository: OrderedRepository<
  ConsultingCaseRow,
  CreateCaseInput,
  UpdateCaseInput
> = {
  list: (executor) =>
    executor
      .select(caseColumns)
      .from(consultingCases)
      .orderBy(asc(consultingCases.position), asc(consultingCases.id)),

  async findById(executor, id) {
    const [row] = await executor
      .select(caseColumns)
      .from(consultingCases)
      .where(eq(consultingCases.id, id));
    return row;
  },

  async insert(tx, input, position) {
    const [row] = await tx
      .insert(consultingCases)
      .values({ ...input, position })
      .returning(caseColumns);
    if (!row) throw new Error('Failed to insert consulting case');
    return row;
  },

  async update(tx, id, patch) {
    const [row] = await tx
      .update(consultingCases)
      .set(patch)
      .where(eq(consultingCases.id, id))
      .returning(caseColumns);
    return row;
  },

  async remove(tx, id) {
    await tx.delete(consultingCases).where(eq(consultingCases.id, id));
  },

  async setPosition(tx, id, position) {
    await tx.update(consultingCases).set({ position }).where(eq(consultingCases.id, id));
  },
};

export const adminLawsRepository: OrderedRepository<LawRow, CreateLawInput, UpdateLawInput> = {
  list: (executor) =>
    executor.select(lawColumns).from(laws).orderBy(asc(laws.position), asc(laws.id)),

  async findById(executor, id) {
    const [row] = await executor.select(lawColumns).from(laws).where(eq(laws.id, id));
    return row;
  },

  async insert(tx, input, position) {
    const [row] = await tx
      .insert(laws)
      .values({ ...input, position })
      .returning(lawColumns);
    if (!row) throw new Error('Failed to insert law');
    return row;
  },

  async update(tx, id, patch) {
    const [row] = await tx.update(laws).set(patch).where(eq(laws.id, id)).returning(lawColumns);
    return row;
  },

  async remove(tx, id) {
    await tx.delete(laws).where(eq(laws.id, id));
  },

  async setPosition(tx, id, position) {
    await tx.update(laws).set({ position }).where(eq(laws.id, id));
  },
};
