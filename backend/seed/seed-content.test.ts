import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ARTICLE_CATEGORY_KEYS,
  ARTICLE_DEFAULT_AUTHOR,
  ARTICLE_SLUG_MAX,
} from '../src/core/config/articles.js';
import { computeReadingMinutes } from '../src/modules/articles/articles.markdown.js';
import { loadAndValidateSeedContent } from './seed-content.js';

const REAL_CONTENT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'content');
const HTML_TAG_RE = /<[a-zA-Z!/]/;
const SCRIPT_TAG_RE = /<script/i;
const LEGACY_PRO_CODE_RE = /\b(?:HUQUQ2026|PRO2026|SERTIFIKAT)\b/;

const tempDirs: string[] = [];

function makeTempContentCopy(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mhp-seed-unit-'));
  tempDirs.push(dir);
  fs.cpSync(REAL_CONTENT_DIR, dir, { recursive: true });
  return dir;
}

function mutateJsonFile<T>(dir: string, fileName: string, transform: (data: T) => T): void {
  const filePath = path.join(dir, fileName);
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  const updated = transform(parsed);
  fs.writeFileSync(filePath, JSON.stringify(updated, null, 2), 'utf8');
}

function collectAllStrings(
  value: unknown,
  pathPrefix: string,
  out: { path: string; text: string }[],
): void {
  if (typeof value === 'string') {
    out.push({ path: pathPrefix, text: value });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectAllStrings(item, `${pathPrefix}[${index}]`, out);
    });
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      collectAllStrings(entry, `${pathPrefix}.${key}`, out);
    }
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('loadAndValidateSeedContent', () => {
  it('loads real seed content with exact entity and bank counts', () => {
    const bundle = loadAndValidateSeedContent();

    expect(bundle.topics).toHaveLength(12);
    expect(bundle.scenarioSets).toHaveLength(4);
    expect(bundle.questions).toHaveLength(876);
    expect(bundle.lectures).toHaveLength(72);
    expect(bundle.articles).toHaveLength(3);
    expect(bundle.cheatsheetItems).toHaveLength(12);
    expect(bundle.laws).toHaveLength(40);
    expect(bundle.legalTerms).toHaveLength(50);
    expect(bundle.collocations).toHaveLength(6);
    expect(bundle.consultingCases).toHaveLength(4);
    expect(bundle.shopItems).toHaveLength(15);
    expect(bundle.ticker).toHaveLength(4);
    expect(bundle.landingPages).toHaveLength(6);

    const bankCounts = new Map<string, number>();
    for (const question of bundle.questions) {
      bankCounts.set(question.bank, (bankCounts.get(question.bank) ?? 0) + 1);
    }
    expect(bankCounts.get('practice')).toBe(800);
    expect(bankCounts.get('cert_y1')).toBe(44);
    expect(bankCounts.get('cert_y2')).toBe(12);
    expect(bankCounts.get('cert_open')).toBe(20);

    const lecturesPerTopic = new Map<string, number>();
    for (const lecture of bundle.lectures) {
      lecturesPerTopic.set(lecture.topicId, (lecturesPerTopic.get(lecture.topicId) ?? 0) + 1);
    }
    expect(lecturesPerTopic.size).toBe(12);
    for (const topic of bundle.topics) {
      expect(lecturesPerTopic.get(topic.id)).toBe(6);
    }
  });

  it('ensures MCQ, open, and cert_y2 question invariants hold across all 876 questions', () => {
    const bundle = loadAndValidateSeedContent();
    const scenarioIds = new Set(bundle.scenarioSets.map((s) => s.id));

    for (const question of bundle.questions) {
      if (question.type === 'mcq') {
        expect(question.options).toHaveLength(4);
        expect(question.correctIndex).toBeTypeOf('number');
        expect(question.correctIndex).toBeGreaterThanOrEqual(0);
        expect(question.correctIndex).toBeLessThanOrEqual(3);
        expect(question.acceptedAnswers).toBeNull();
        expect(question.displayAnswer).toBeNull();
      } else {
        expect(question.options).toBeNull();
        expect(question.correctIndex).toBeNull();
        expect(Array.isArray(question.acceptedAnswers)).toBe(true);
        expect(question.acceptedAnswers!.length).toBeGreaterThan(0);
        for (const answer of question.acceptedAnswers!) {
          expect(answer.trim().length).toBeGreaterThan(0);
        }
      }

      if (question.bank === 'cert_y2') {
        expect(question.scenarioSetId).not.toBeNull();
        expect(scenarioIds.has(question.scenarioSetId!)).toBe(true);
        expect(question.scenarioText).not.toBeNull();
        expect(question.scenarioText!.uz.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('contains no HTML tags or script fragments in any string across all 13 datasets', () => {
    const bundle = loadAndValidateSeedContent();
    const allStrings: { path: string; text: string }[] = [];
    collectAllStrings(bundle, 'bundle', allStrings);

    expect(allStrings.length).toBeGreaterThan(0);
    const offending = allStrings.filter(
      ({ text }) => HTML_TAG_RE.test(text) || SCRIPT_TAG_RE.test(text),
    );
    expect(offending).toEqual([]);
  });

  it('contains no legacy demo PRO codes in any string across all 13 datasets', () => {
    const bundle = loadAndValidateSeedContent();
    const allStrings: { path: string; text: string }[] = [];
    collectAllStrings(bundle, 'bundle', allStrings);

    const offending = allStrings.filter(({ text }) => LEGACY_PRO_CODE_RE.test(text));
    expect(offending).toEqual([]);
  });

  it('validates normalized article seed invariants', () => {
    const bundle = loadAndValidateSeedContent();
    const categorySet = new Set<string>(ARTICLE_CATEGORY_KEYS);

    for (const article of bundle.articles) {
      expect(categorySet.has(article.category)).toBe(true);
      expect(article.slug.length).toBeLessThanOrEqual(ARTICLE_SLUG_MAX);
      expect(article.status).toBe('published');
      expect(article.authorName).toBe(ARTICLE_DEFAULT_AUTHOR);
      expect(article.readingMinutes).toBe(computeReadingMinutes(article.body.uz));
    }

    const art1 = bundle.articles.find((article) => article.legacyId === 'art1');
    expect(art1).toBeDefined();
    const art1Text = [art1!.title.uz, art1!.summary.uz, art1!.body.uz].join('\n');
    expect(art1Text).toContain('40 ta');
    expect(art1Text).not.toContain('35 ta');
  });

  it('rejects seed data containing an HTML tag or <script in text', () => {
    const htmlDir = makeTempContentCopy();
    mutateJsonFile<{ name: { uz: string } }[]>(htmlDir, 'topics.json', (rows) => {
      rows[0]!.name.uz = '<b>Konstitutsiya</b>';
      return rows;
    });
    expect(() => loadAndValidateSeedContent(htmlDir)).toThrow();

    const scriptDir = makeTempContentCopy();
    mutateJsonFile<{ text: { uz: string } }[]>(scriptDir, 'questions.json', (rows) => {
      rows[0]!.text.uz = '<script>alert(1)</script>';
      return rows;
    });
    expect(() => loadAndValidateSeedContent(scriptDir)).toThrow();
  });

  it('rejects an MCQ question with wrong options count', () => {
    const dir = makeTempContentCopy();
    mutateJsonFile<{ type: string; options: { uz: string }[] | null }[]>(
      dir,
      'questions.json',
      (rows) => {
        const mcq = rows.find((row) => row.type === 'mcq');
        expect(mcq).toBeDefined();
        mcq!.options = mcq!.options!.slice(0, 3);
        return rows;
      },
    );

    expect(() => loadAndValidateSeedContent(dir)).toThrow();
  });

  it('rejects seed data with a dangling topicId foreign key', () => {
    const dir = makeTempContentCopy();
    mutateJsonFile<{ topicId: string }[]>(dir, 'questions.json', (rows) => {
      rows[0]!.topicId = 'unknown_topic_id';
      return rows;
    });

    expect(() => loadAndValidateSeedContent(dir)).toThrow(/unknown topicId/);
  });
});
