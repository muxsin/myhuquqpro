import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  articles,
  cheatsheetItems,
  collocations,
  consultingCases,
  landingPages,
  laws,
  lectures,
  legalTerms,
  questions,
  scenarioSets,
  shopItems,
  siteSettings,
  topics,
} from '../src/core/db/schema/content.js';
import type { Database } from '../src/core/db/client.js';
import { useTestDb } from '../tests/setup/db.js';
import { seedContent } from './seed-content.js';

const REAL_CONTENT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'content');
const EXPECTED_TOTAL_ROWS = 1101;

const TABLE_EXPECTATIONS: readonly { name: string; table: PgTable; count: number }[] = [
  { name: 'topics', table: topics, count: 12 },
  { name: 'scenario_sets', table: scenarioSets, count: 4 },
  { name: 'questions', table: questions, count: 876 },
  { name: 'lectures', table: lectures, count: 72 },
  { name: 'articles', table: articles, count: 3 },
  { name: 'cheatsheet_items', table: cheatsheetItems, count: 12 },
  { name: 'laws', table: laws, count: 40 },
  { name: 'legal_terms', table: legalTerms, count: 50 },
  { name: 'collocations', table: collocations, count: 6 },
  { name: 'consulting_cases', table: consultingCases, count: 4 },
  { name: 'shop_items', table: shopItems, count: 15 },
  { name: 'landing_pages', table: landingPages, count: 6 },
  { name: 'site_settings', table: siteSettings, count: 1 },
];

const t = useTestDb();
const tempDirs: string[] = [];

function makeTempContentCopy(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mhp-seed-db-'));
  tempDirs.push(dir);
  fs.cpSync(REAL_CONTENT_DIR, dir, { recursive: true });
  return dir;
}

async function countRows(db: Database, table: PgTable): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(table);
  return row!.count;
}

async function snapshotUpdatedAt(db: Database): Promise<{
  questions: Map<string, number>;
  articles: Map<string, number>;
  landingPages: Map<string, number>;
  siteSettings: Map<string, number>;
}> {
  const questionRows = await db
    .select({ id: questions.id, updatedAt: questions.updatedAt })
    .from(questions);
  const articleRows = await db
    .select({ id: articles.id, updatedAt: articles.updatedAt })
    .from(articles);
  const landingRows = await db
    .select({ slug: landingPages.slug, updatedAt: landingPages.updatedAt })
    .from(landingPages);
  const settingRows = await db
    .select({ key: siteSettings.key, updatedAt: siteSettings.updatedAt })
    .from(siteSettings);

  return {
    questions: new Map(questionRows.map((r) => [r.id, r.updatedAt.getTime()])),
    articles: new Map(articleRows.map((r) => [r.id, r.updatedAt.getTime()])),
    landingPages: new Map(landingRows.map((r) => [r.slug, r.updatedAt.getTime()])),
    siteSettings: new Map(settingRows.map((r) => [r.key, r.updatedAt.getTime()])),
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('seedContent (postgres)', () => {
  it('inserts all 1,101 rows across all 13 tables and stores 4 ticker lines', async () => {
    const result = await seedContent(t.db);

    expect(result.totalChanges).toBe(EXPECTED_TOTAL_ROWS);
    for (const entry of TABLE_EXPECTATIONS) {
      const stats = result.entities[entry.name];
      expect(stats).toEqual({
        total: entry.count,
        inserted: entry.count,
        updated: 0,
        unchanged: 0,
      });
      expect(await countRows(t.db, entry.table)).toBe(entry.count);
    }

    const [tickerRow] = await t.db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, 'ticker'));
    expect(tickerRow).toBeDefined();
    const tickerValue = tickerRow!.value as { lines: unknown[] };
    expect(Array.isArray(tickerValue.lines)).toBe(true);
    expect(tickerValue.lines).toHaveLength(4);
  });

  it('is idempotent on a second consecutive run and preserves updated_at timestamps', async () => {
    const first = await seedContent(t.db);
    expect(first.totalChanges).toBe(EXPECTED_TOTAL_ROWS);

    const beforeTimestamps = await snapshotUpdatedAt(t.db);

    const second = await seedContent(t.db);
    expect(second.totalChanges).toBe(0);
    for (const entry of TABLE_EXPECTATIONS) {
      expect(second.entities[entry.name]).toEqual({
        total: entry.count,
        inserted: 0,
        updated: 0,
        unchanged: entry.count,
      });
    }

    const afterTimestamps = await snapshotUpdatedAt(t.db);
    expect(afterTimestamps.questions).toEqual(beforeTimestamps.questions);
    expect(afterTimestamps.articles).toEqual(beforeTimestamps.articles);
    expect(afterTimestamps.landingPages).toEqual(beforeTimestamps.landingPages);
    expect(afterTimestamps.siteSettings).toEqual(beforeTimestamps.siteSettings);
  });

  it('reports updated=1 and totalChanges=1 when one seeded field changes', async () => {
    const tempDir = makeTempContentCopy();
    await seedContent(t.db, { contentDir: tempDir });

    const topicsPath = path.join(tempDir, 'topics.json');
    const topicRows = JSON.parse(fs.readFileSync(topicsPath, 'utf8')) as {
      id: string;
      name: { uz: string };
    }[];
    const targetTopicId = topicRows[0]!.id;
    const updatedName = `${topicRows[0]!.name.uz} (yangilangan)`;
    topicRows[0]!.name.uz = updatedName;
    fs.writeFileSync(topicsPath, JSON.stringify(topicRows, null, 2), 'utf8');

    const rerun = await seedContent(t.db, { contentDir: tempDir });
    expect(rerun.totalChanges).toBe(1);
    expect(rerun.entities['topics']).toEqual({
      total: 12,
      inserted: 0,
      updated: 1,
      unchanged: 11,
    });
    for (const entry of TABLE_EXPECTATIONS) {
      if (entry.name === 'topics') continue;
      expect(rerun.entities[entry.name]).toEqual({
        total: entry.count,
        inserted: 0,
        updated: 0,
        unchanged: entry.count,
      });
    }

    const [updatedRow] = await t.db.select().from(topics).where(eq(topics.id, targetTopicId));
    expect(updatedRow?.name.uz).toBe(updatedName);
  });

  it('throws before writing any rows when seed data is invalid', async () => {
    const tempDir = makeTempContentCopy();
    const questionsPath = path.join(tempDir, 'questions.json');
    const questionRows = JSON.parse(fs.readFileSync(questionsPath, 'utf8')) as {
      topicId: string;
    }[];
    questionRows[0]!.topicId = 'missing_topic_fk';
    fs.writeFileSync(questionsPath, JSON.stringify(questionRows, null, 2), 'utf8');

    await expect(seedContent(t.db, { contentDir: tempDir })).rejects.toThrow(/unknown topicId/);

    for (const entry of TABLE_EXPECTATIONS) {
      expect(await countRows(t.db, entry.table)).toBe(0);
    }
  });
});
