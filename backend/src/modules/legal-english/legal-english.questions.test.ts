import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { LegalTerm } from '../../core/db/schema/content.js';
import { i18nOptionsSchema, i18nTextSchema } from '../../core/db/types.js';
import { buildLegalEnglishQuestions } from './legal-english.questions.js';

function makeTerm(overrides: Partial<LegalTerm> & Pick<LegalTerm, 'id'>): LegalTerm {
  return {
    en: overrides.id.toUpperCase(),
    translation: { uz: `Tarjima ${overrides.id}` },
    category: 'Civil',
    example: null,
    position: 1,
    ...overrides,
  };
}

function sha256Index(termId: string): number {
  return createHash('sha256').update(termId, 'utf8').digest().readUInt8(0) % 4;
}

function sha256PairHex(termId: string, candidateId: string): string {
  return createHash('sha256').update(`${termId}:${candidateId}`, 'utf8').digest('hex');
}

describe('buildLegalEnglishQuestions', () => {
  it('returns an empty array when given no terms', () => {
    expect(buildLegalEnglishQuestions([])).toEqual([]);
  });

  it('builds one MCQ per term with exact schema fields, i18n text, and explanation variants', () => {
    const terms: LegalTerm[] = [
      makeTerm({
        id: 'contract',
        en: 'Contract',
        translation: { uz: 'Shartnoma', ru: 'Договор', en: 'Agreement' },
        category: 'Civil',
        example: 'The parties signed a contract.',
        position: 1,
      }),
      makeTerm({
        id: 'plaintiff',
        en: 'Plaintiff',
        translation: { uz: 'Daʼvogar' },
        category: 'Procedure',
        example: null,
        position: 2,
      }),
      makeTerm({
        id: 'defendant',
        en: 'Defendant',
        translation: { uz: 'Javobgar' },
        category: 'Procedure',
        example: '   ',
        position: 3,
      }),
      makeTerm({
        id: 'verdict',
        en: 'Verdict',
        translation: { uz: 'Hukm' },
        category: 'Criminal',
        example: 'The jury reached a verdict.',
        position: 4,
      }),
    ];

    const built = buildLegalEnglishQuestions(terms);
    expect(built).toHaveLength(4);

    const byId = new Map(built.map((q) => [q.id, q]));
    const qContract = byId.get('le_contract')!;
    expect(qContract).toMatchObject({
      id: 'le_contract',
      topicId: 'xalqaro',
      type: 'mcq',
      bank: 'legal_en',
      scenarioSetId: null,
      scenarioText: null,
      acceptedAnswers: null,
      displayAnswer: null,
      isActive: true,
      text: {
        uz: '"Contract" yuridik atamasining oʻzbekcha maʼnosi nima?',
        ru: 'Что означает юридический термин "Contract"?',
        en: 'What does the legal term "Contract" mean in Uzbek?',
      },
      explanation: {
        uz: 'Contract — Shartnoma. The parties signed a contract.',
      },
    });
    expect(qContract.correctIndex).toBe(sha256Index('contract'));
    expect(qContract.options[qContract.correctIndex]).toEqual({
      uz: 'Shartnoma',
      ru: 'Договор',
      en: 'Agreement',
    });

    const qPlaintiff = byId.get('le_plaintiff')!;
    expect(qPlaintiff.explanation).toEqual({ uz: 'Plaintiff — Daʼvogar.' });

    const qDefendant = byId.get('le_defendant')!;
    expect(qDefendant.explanation).toEqual({ uz: 'Defendant — Javobgar.' });

    for (const q of built) {
      expect(() => i18nTextSchema.parse(q.text)).not.toThrow();
      expect(() => i18nOptionsSchema.parse(q.options)).not.toThrow();
      expect(() => i18nTextSchema.parse(q.explanation)).not.toThrow();
      const normalized = q.options.map((o) => o.uz.trim().toLowerCase());
      expect(new Set(normalized).size).toBe(4);
    }
  });

  it('prefers same-category distractors first, then other categories sorted by SHA-256(termId:candidateId)', () => {
    const target = makeTerm({
      id: 'target',
      translation: { uz: 'Maqsad' },
      category: 'Contract',
    });
    const sameCat = [
      makeTerm({ id: 'same-a', translation: { uz: 'Birinchi' }, category: 'Contract' }),
      makeTerm({ id: 'same-b', translation: { uz: 'Ikkinchi' }, category: 'Contract' }),
      makeTerm({ id: 'same-c', translation: { uz: 'Uchinchi' }, category: 'Contract' }),
      makeTerm({ id: 'same-d', translation: { uz: 'Toʻrtinchi' }, category: 'Contract' }),
    ];
    const otherCat = [
      makeTerm({ id: 'other-1', translation: { uz: 'Boshqa 1' }, category: 'Criminal' }),
      makeTerm({ id: 'other-2', translation: { uz: 'Boshqa 2' }, category: 'Criminal' }),
    ];

    const allSame = buildLegalEnglishQuestions([target, ...sameCat, ...otherCat]);
    const targetQ = allSame.find((q) => q.id === 'le_target')!;
    const expectedSameSorted = [...sameCat]
      .sort((a, b) => (sha256PairHex('target', a.id) < sha256PairHex('target', b.id) ? -1 : 1))
      .slice(0, 3)
      .map((t) => t.translation.uz);

    const actualDistractors = targetQ.options
      .filter((_, idx) => idx !== targetQ.correctIndex)
      .map((o) => o.uz);
    expect(actualDistractors).toEqual(expectedSameSorted);

    const singleSame = [sameCat[0]!];
    const mixed = buildLegalEnglishQuestions([target, ...singleSame, ...otherCat]);
    const mixedQ = mixed.find((q) => q.id === 'le_target')!;
    const expectedMixedOrder = [
      sameCat[0]!.translation.uz,
      ...[...otherCat]
        .sort((a, b) => (sha256PairHex('target', a.id) < sha256PairHex('target', b.id) ? -1 : 1))
        .map((t) => t.translation.uz),
    ];
    expect(mixedQ.options.filter((_, idx) => idx !== mixedQ.correctIndex).map((o) => o.uz)).toEqual(
      expectedMixedOrder,
    );
  });

  it('excludes identical normalized uz translations and deduplicates distractor uz texts', () => {
    const terms: LegalTerm[] = [
      makeTerm({ id: 't1', translation: { uz: 'Shartnoma' }, category: 'Civil' }),
      makeTerm({ id: 't2', translation: { uz: '  shartnoma  ' }, category: 'Civil' }),
      makeTerm({ id: 't3', translation: { uz: 'Kelishuv' }, category: 'Civil' }),
      makeTerm({ id: 't4', translation: { uz: 'kelishuv ' }, category: 'Civil' }),
      makeTerm({ id: 't5', translation: { uz: 'Majburiyat' }, category: 'Civil' }),
      makeTerm({ id: 't6', translation: { uz: 'Kafolat' }, category: 'Business' }),
    ];

    const built = buildLegalEnglishQuestions(terms);
    const q1 = built.find((q) => q.id === 'le_t1')!;
    expect(q1.options[q1.correctIndex]?.uz).toBe('Shartnoma');
    const normalizedOptions = q1.options.map((o) => o.uz.trim().toLowerCase());
    expect(new Set(normalizedOptions).size).toBe(4);
    expect(normalizedOptions).toContain('kelishuv');
    expect(normalizedOptions).toContain('majburiyat');
    expect(normalizedOptions).toContain('kafolat');
  });

  it('produces identical question definitions regardless of input term order', () => {
    const terms: LegalTerm[] = [
      makeTerm({ id: 'alpha', translation: { uz: 'Alfa' }, category: 'Civil', position: 1 }),
      makeTerm({ id: 'beta', translation: { uz: 'Beta' }, category: 'Civil', position: 2 }),
      makeTerm({ id: 'gamma', translation: { uz: 'Gamma' }, category: 'Criminal', position: 3 }),
      makeTerm({ id: 'delta', translation: { uz: 'Delta' }, category: 'Criminal', position: 4 }),
      makeTerm({ id: 'epsilon', translation: { uz: 'Epsilon' }, category: 'Labor', position: 5 }),
    ];

    const first = buildLegalEnglishQuestions(terms);
    const reversed = buildLegalEnglishQuestions([...terms].reverse());

    const byIdFirst = new Map(first.map((q) => [q.id, q]));
    const byIdReversed = new Map(reversed.map((q) => [q.id, q]));
    expect([...byIdFirst.keys()].sort()).toEqual([...byIdReversed.keys()].sort());
    for (const [id, q] of byIdFirst) {
      expect(byIdReversed.get(id)).toEqual(q);
    }
  });

  it('throws when fewer than 4 distinct normalized uz translations are available', () => {
    const threeTerms = [
      makeTerm({ id: 'a', translation: { uz: 'Bir' } }),
      makeTerm({ id: 'b', translation: { uz: 'Ikki' } }),
      makeTerm({ id: 'c', translation: { uz: 'Uch' } }),
    ];
    expect(() => buildLegalEnglishQuestions(threeTerms)).toThrow(
      /Insufficient distinct legal terms/,
    );

    const duplicateTranslations = [
      makeTerm({ id: 'a', translation: { uz: 'Bir' } }),
      makeTerm({ id: 'b', translation: { uz: 'bir ' } }),
      makeTerm({ id: 'c', translation: { uz: 'Ikki' } }),
      makeTerm({ id: 'd', translation: { uz: 'Uch' } }),
    ];
    expect(() => buildLegalEnglishQuestions(duplicateTranslations)).toThrow(
      /Insufficient distinct legal terms/,
    );
  });
});
