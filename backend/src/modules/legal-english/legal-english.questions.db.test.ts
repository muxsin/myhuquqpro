import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { insertTopic } from '../../../tests/helpers/db-fixtures.js';
import { useTestDb } from '../../../tests/setup/db.js';
import { LEGAL_EN_TOPIC_ID } from '../../core/config/constants.js';
import { legalTerms, questions } from '../../core/db/schema/content.js';
import type { LegalTerm } from '../../core/db/schema/content.js';
import { withTx } from '../../core/db/tx.js';
import { syncLegalEnglishQuestions } from './legal-english.questions.js';

const t = useTestDb();

const SAMPLE_TERMS: readonly LegalTerm[] = [
  {
    id: 'contract',
    en: 'Contract',
    translation: { uz: 'Shartnoma' },
    category: 'Civil',
    example: 'The parties signed a contract.',
    position: 1,
  },
  {
    id: 'liability',
    en: 'Liability',
    translation: { uz: 'Javobgarlik' },
    category: 'Civil',
    example: null,
    position: 2,
  },
  {
    id: 'damages',
    en: 'Damages',
    translation: { uz: 'Zarar qoplamasi' },
    category: 'Civil',
    example: 'The court awarded damages.',
    position: 3,
  },
  {
    id: 'tort',
    en: 'Tort',
    translation: { uz: 'Delikt' },
    category: 'Civil',
    example: null,
    position: 4,
  },
  {
    id: 'verdict',
    en: 'Verdict',
    translation: { uz: 'Hukm' },
    category: 'Criminal',
    example: 'The verdict was guilty.',
    position: 5,
  },
  {
    id: 'bail',
    en: 'Bail',
    translation: { uz: 'Garov' },
    category: 'Criminal',
    example: null,
    position: 6,
  },
];

async function seedFixtureTerms(terms: readonly LegalTerm[] = SAMPLE_TERMS): Promise<void> {
  await insertTopic(t.db, { id: LEGAL_EN_TOPIC_ID, sort: 12 });
  await t.db.insert(legalTerms).values([...terms]);
}

describe('syncLegalEnglishQuestions (postgres)', () => {
  it('inserts questions on first sync and is idempotent with preserved updated_at on replay', async () => {
    await seedFixtureTerms();

    const first = await syncLegalEnglishQuestions(t.db);
    expect(first).toEqual({ total: 6, inserted: 6, updated: 0, unchanged: 0 });

    const rowsAfterFirst = await t.db
      .select()
      .from(questions)
      .where(eq(questions.bank, 'legal_en'));
    expect(rowsAfterFirst).toHaveLength(6);
    for (const row of rowsAfterFirst) {
      expect(row.id.startsWith('le_')).toBe(true);
      expect(row.topicId).toBe(LEGAL_EN_TOPIC_ID);
      expect(row.type).toBe('mcq');
      expect(row.isActive).toBe(true);
      expect(row.deletedAt).toBeNull();
      expect(row.options).toHaveLength(4);
      expect(row.correctIndex).toBeGreaterThanOrEqual(0);
      expect(row.correctIndex).toBeLessThanOrEqual(3);
    }

    const timestampsBefore = new Map(
      rowsAfterFirst.map((row) => [row.id, row.updatedAt.getTime()]),
    );

    const second = await syncLegalEnglishQuestions(t.db);
    expect(second).toEqual({ total: 6, inserted: 0, updated: 0, unchanged: 6 });

    const rowsAfterSecond = await t.db
      .select()
      .from(questions)
      .where(eq(questions.bank, 'legal_en'));
    const timestampsAfter = new Map(
      rowsAfterSecond.map((row) => [row.id, row.updatedAt.getTime()]),
    );
    expect(timestampsAfter).toEqual(timestampsBefore);
  });

  it('updates only changed questions, resets deletedAt and reactivates on conflict', async () => {
    await seedFixtureTerms();
    await syncLegalEnglishQuestions(t.db);

    const past = new Date(Date.now() - 5_000);
    await t.db.update(questions).set({ updatedAt: past }).where(eq(questions.bank, 'legal_en'));

    const beforeRows = await t.db.select().from(questions).where(eq(questions.bank, 'legal_en'));
    const beforeTimestamps = new Map(beforeRows.map((row) => [row.id, row.updatedAt.getTime()]));

    await t.db
      .update(legalTerms)
      .set({ example: 'Updated contract example.' })
      .where(eq(legalTerms.id, 'contract'));

    await t.db
      .update(questions)
      .set({ deletedAt: new Date() })
      .where(eq(questions.id, 'le_verdict'));

    await t.db.update(questions).set({ isActive: false }).where(eq(questions.id, 'le_bail'));

    const stats = await syncLegalEnglishQuestions(t.db);
    expect(stats).toEqual({ total: 6, inserted: 0, updated: 3, unchanged: 3 });

    const afterRows = await t.db.select().from(questions).where(eq(questions.bank, 'legal_en'));
    const byId = new Map(afterRows.map((row) => [row.id, row]));

    expect(byId.get('le_contract')!.explanation?.uz).toBe(
      'Contract — Shartnoma. Updated contract example.',
    );
    expect(byId.get('le_verdict')!.deletedAt).toBeNull();
    expect(byId.get('le_bail')!.isActive).toBe(true);

    expect(byId.get('le_contract')!.updatedAt.getTime()).toBeGreaterThan(
      beforeTimestamps.get('le_contract')!,
    );
    expect(byId.get('le_verdict')!.updatedAt.getTime()).toBeGreaterThan(
      beforeTimestamps.get('le_verdict')!,
    );
    expect(byId.get('le_bail')!.updatedAt.getTime()).toBeGreaterThan(
      beforeTimestamps.get('le_bail')!,
    );
    expect(byId.get('le_tort')!.updatedAt.getTime()).toBe(beforeTimestamps.get('le_tort'));
  });

  it('deactivates questions of deleted terms without touching other banks or re-touching inactive rows', async () => {
    await seedFixtureTerms();
    await t.db.insert(questions).values({
      id: 'q_practice_keep',
      topicId: LEGAL_EN_TOPIC_ID,
      type: 'mcq',
      bank: 'practice',
      scenarioSetId: null,
      scenarioText: null,
      text: { uz: 'Oddiy savol' },
      options: [{ uz: 'A' }, { uz: 'B' }, { uz: 'C' }, { uz: 'D' }],
      correctIndex: 0,
      acceptedAnswers: null,
      displayAnswer: null,
      explanation: null,
      isActive: true,
    });

    await syncLegalEnglishQuestions(t.db);
    const past = new Date(Date.now() - 5_000);
    await t.db.update(questions).set({ updatedAt: past }).where(eq(questions.id, 'le_bail'));
    const [beforeRemoved] = await t.db.select().from(questions).where(eq(questions.id, 'le_bail'));

    await t.db.delete(legalTerms).where(eq(legalTerms.id, 'bail'));
    const statsAfterDelete = await syncLegalEnglishQuestions(t.db);
    expect(statsAfterDelete.total).toBe(5);
    expect(statsAfterDelete.inserted).toBe(0);

    const [deactivated] = await t.db.select().from(questions).where(eq(questions.id, 'le_bail'));
    expect(deactivated!.isActive).toBe(false);
    expect(deactivated!.updatedAt.getTime()).toBeGreaterThan(beforeRemoved!.updatedAt.getTime());

    const [practiceRow] = await t.db
      .select()
      .from(questions)
      .where(eq(questions.id, 'q_practice_keep'));
    expect(practiceRow!.isActive).toBe(true);

    const deactivatedUpdatedAt = deactivated!.updatedAt.getTime();
    const statsReplay = await syncLegalEnglishQuestions(t.db);
    expect(statsReplay).toEqual({ total: 5, inserted: 0, updated: 0, unchanged: 5 });

    const [deactivatedAfterReplay] = await t.db
      .select()
      .from(questions)
      .where(eq(questions.id, 'le_bail'));
    expect(deactivatedAfterReplay!.isActive).toBe(false);
    expect(deactivatedAfterReplay!.updatedAt.getTime()).toBe(deactivatedUpdatedAt);

    await t.db.delete(legalTerms);
    const statsEmpty = await syncLegalEnglishQuestions(t.db);
    expect(statsEmpty).toEqual({ total: 0, inserted: 0, updated: 0, unchanged: 0 });
    const activeLegalEn = await t.db.select().from(questions).where(eq(questions.bank, 'legal_en'));
    expect(activeLegalEn.every((row) => !row.isActive)).toBe(true);
  });

  it('rolls back transactional writes when sync fails due to insufficient terms', async () => {
    await insertTopic(t.db, { id: LEGAL_EN_TOPIC_ID, sort: 12 });

    await expect(
      withTx(t.db, async (tx) => {
        await tx.insert(legalTerms).values(SAMPLE_TERMS.slice(0, 3));
        await syncLegalEnglishQuestions(tx);
      }),
    ).rejects.toThrow(/Insufficient distinct legal terms/);

    expect(await t.db.select().from(legalTerms)).toHaveLength(0);
    expect(await t.db.select().from(questions)).toHaveLength(0);
  });
});
