import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { parseEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';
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
import { withTx } from '../src/core/db/tx.js';
import type { RootDatabase, Tx } from '../src/core/db/tx.js';
import { createLogger } from '../src/core/logger/logger.js';
import {
  articlesSeedFileSchema,
  cheatsheetItemsSeedFileSchema,
  collocationsSeedFileSchema,
  consultingCasesSeedFileSchema,
  landingPagesSeedFileSchema,
  lawsSeedFileSchema,
  lecturesSeedFileSchema,
  legalTermsSeedFileSchema,
  questionsSeedFileSchema,
  scenarioSetsSeedFileSchema,
  shopItemsSeedFileSchema,
  tickerSeedFileSchema,
  topicsSeedFileSchema,
  type ArticleSeed,
  type CheatsheetItemSeed,
  type CollocationSeed,
  type ConsultingCaseSeed,
  type LandingPageSeed,
  type LawSeed,
  type LectureSeed,
  type LegalTermSeed,
  type QuestionSeed,
  type ScenarioSetSeed,
  type ShopItemSeed,
  type TickerLineSeed,
  type TopicSeed,
} from './schemas.js';

const SEED_UUID_NAMESPACE = '7c6e1c2a-3f4b-4a8e-9b1c-2d3e4f5a6b7c';
const QUESTION_BATCH_SIZE = 250;

export type SeedBundle = {
  topics: TopicSeed[];
  scenarioSets: ScenarioSetSeed[];
  questions: QuestionSeed[];
  lectures: LectureSeed[];
  articles: ArticleSeed[];
  cheatsheetItems: CheatsheetItemSeed[];
  laws: LawSeed[];
  legalTerms: LegalTermSeed[];
  collocations: CollocationSeed[];
  consultingCases: ConsultingCaseSeed[];
  shopItems: ShopItemSeed[];
  ticker: TickerLineSeed[];
  landingPages: LandingPageSeed[];
};

export type EntitySeedStats = {
  total: number;
  inserted: number;
  updated: number;
  unchanged: number;
};

export type SeedContentResult = {
  entities: Record<string, EntitySeedStats>;
  totalChanges: number;
};

export type SeedContentOptions = {
  contentDir?: string | undefined;
};

function defaultContentDir(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'content');
}

function deterministicUuidV5(name: string): string {
  const nsBytes = Buffer.from(SEED_UUID_NAMESPACE.replace(/-/g, ''), 'hex');
  const nameBytes = Buffer.from(name, 'utf8');
  const digest = createHash('sha1').update(nsBytes).update(nameBytes).digest();
  const bytes = Uint8Array.from(digest.subarray(0, 16));
  const b6 = bytes[6] ?? 0;
  const b8 = bytes[8] ?? 0;
  bytes[6] = (b6 & 0x0f) | 0x50;
  bytes[8] = (b8 & 0x3f) | 0x80;
  const hex = Buffer.from(bytes).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function loadJsonFile<T>(contentDir: string, fileName: string, schema: z.ZodType<T>): T {
  const filePath = path.join(contentDir, fileName);
  const rawText = fs.readFileSync(filePath, 'utf8');
  const parsed: unknown = JSON.parse(rawText);
  return schema.parse(parsed);
}

function assertUnique<T>(
  items: readonly T[],
  keyFn: (item: T) => string,
  label: string,
): Set<string> {
  const seen = new Set<string>();
  for (const item of items) {
    const key = keyFn(item);
    if (seen.has(key)) {
      throw new Error(`Duplicate ${label}: ${key}`);
    }
    seen.add(key);
  }
  return seen;
}

export function loadAndValidateSeedContent(contentDir = defaultContentDir()): SeedBundle {
  const bundle: SeedBundle = {
    topics: loadJsonFile(contentDir, 'topics.json', topicsSeedFileSchema),
    scenarioSets: loadJsonFile(contentDir, 'scenario-sets.json', scenarioSetsSeedFileSchema),
    questions: loadJsonFile(contentDir, 'questions.json', questionsSeedFileSchema),
    lectures: loadJsonFile(contentDir, 'lectures.json', lecturesSeedFileSchema),
    articles: loadJsonFile(contentDir, 'articles.json', articlesSeedFileSchema),
    cheatsheetItems: loadJsonFile(
      contentDir,
      'cheatsheet-items.json',
      cheatsheetItemsSeedFileSchema,
    ),
    laws: loadJsonFile(contentDir, 'laws.json', lawsSeedFileSchema),
    legalTerms: loadJsonFile(contentDir, 'legal-terms.json', legalTermsSeedFileSchema),
    collocations: loadJsonFile(contentDir, 'collocations.json', collocationsSeedFileSchema),
    consultingCases: loadJsonFile(
      contentDir,
      'consulting-cases.json',
      consultingCasesSeedFileSchema,
    ),
    shopItems: loadJsonFile(contentDir, 'shop-items.json', shopItemsSeedFileSchema),
    ticker: loadJsonFile(contentDir, 'ticker.json', tickerSeedFileSchema),
    landingPages: loadJsonFile(contentDir, 'landing-pages.json', landingPagesSeedFileSchema),
  };

  const topicIds = assertUnique(bundle.topics, (t) => t.id, 'topic.id');
  const scenarioSetIds = assertUnique(bundle.scenarioSets, (s) => s.id, 'scenarioSet.id');
  assertUnique(bundle.questions, (q) => q.id, 'question.id');
  assertUnique(bundle.lectures, (l) => `${l.topicId}:${l.position}`, 'lecture.(topicId,position)');
  assertUnique(bundle.articles, (a) => a.legacyId, 'article.legacyId');
  assertUnique(bundle.articles, (a) => a.slug, 'article.slug');
  assertUnique(bundle.cheatsheetItems, (c) => String(c.position), 'cheatsheetItem.position');
  assertUnique(bundle.laws, (l) => String(l.position), 'law.position');
  assertUnique(bundle.legalTerms, (t) => t.id, 'legalTerm.id');
  assertUnique(bundle.legalTerms, (t) => String(t.position), 'legalTerm.position');
  assertUnique(bundle.collocations, (c) => String(c.position), 'collocation.position');
  assertUnique(bundle.consultingCases, (c) => String(c.position), 'consultingCase.position');
  assertUnique(bundle.shopItems, (s) => s.id, 'shopItem.id');
  assertUnique(bundle.shopItems, (s) => String(s.position), 'shopItem.position');
  assertUnique(bundle.landingPages, (p) => p.slug, 'landingPage.slug');

  for (const s of bundle.scenarioSets) {
    if (!topicIds.has(s.topicId)) {
      throw new Error(`ScenarioSet ${s.id} references unknown topicId: ${s.topicId}`);
    }
  }
  for (const q of bundle.questions) {
    if (!topicIds.has(q.topicId)) {
      throw new Error(`Question ${q.id} references unknown topicId: ${q.topicId}`);
    }
    if (q.scenarioSetId !== null && !scenarioSetIds.has(q.scenarioSetId)) {
      throw new Error(`Question ${q.id} references unknown scenarioSetId: ${q.scenarioSetId}`);
    }
  }
  for (const l of bundle.lectures) {
    if (!topicIds.has(l.topicId)) {
      throw new Error(
        `Lecture ${l.topicId}:${l.position} references unknown topicId: ${l.topicId}`,
      );
    }
  }
  for (const a of bundle.articles) {
    if (!topicIds.has(a.relatedTopicId)) {
      throw new Error(
        `Article ${a.legacyId} references unknown relatedTopicId: ${a.relatedTopicId}`,
      );
    }
  }

  return bundle;
}

function summarizeReturned(
  total: number,
  returned: readonly { inserted: boolean }[],
): EntitySeedStats {
  const inserted = returned.filter((r) => r.inserted).length;
  const updated = returned.length - inserted;
  const unchanged = total - returned.length;
  return { total, inserted, updated, unchanged };
}

function excluded(colName: string): SQL {
  return sql.raw(`excluded."${colName}"`);
}

function distinctFromAny(pairs: readonly [SQL, string][]): SQL {
  const clauses = pairs.map(([col, name]) => sql`(${col} IS DISTINCT FROM ${excluded(name)})`);
  return sql.join(clauses, sql` OR `);
}

async function upsertTopics(tx: Tx, rows: readonly TopicSeed[]): Promise<EntitySeedStats> {
  const returned = await tx
    .insert(topics)
    .values([...rows])
    .onConflictDoUpdate({
      target: topics.id,
      set: {
        sort: excluded('sort'),
        icon: excluded('icon'),
        name: excluded('name'),
        description: excluded('description'),
      },
      setWhere: distinctFromAny([
        [sql`${topics.sort}`, 'sort'],
        [sql`${topics.icon}`, 'icon'],
        [sql`${topics.name}`, 'name'],
        [sql`${topics.description}`, 'description'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertScenarioSets(
  tx: Tx,
  rows: readonly ScenarioSetSeed[],
): Promise<EntitySeedStats> {
  const returned = await tx
    .insert(scenarioSets)
    .values([...rows])
    .onConflictDoUpdate({
      target: scenarioSets.id,
      set: {
        topicId: excluded('topic_id'),
      },
      setWhere: distinctFromAny([[sql`${scenarioSets.topicId}`, 'topic_id']]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertQuestions(tx: Tx, rows: readonly QuestionSeed[]): Promise<EntitySeedStats> {
  const returnedAll: { inserted: boolean }[] = [];
  for (let i = 0; i < rows.length; i += QUESTION_BATCH_SIZE) {
    const batch = rows.slice(i, i + QUESTION_BATCH_SIZE);
    const returned = await tx
      .insert(questions)
      .values(batch)
      .onConflictDoUpdate({
        target: questions.id,
        set: {
          topicId: excluded('topic_id'),
          type: excluded('type'),
          bank: excluded('bank'),
          scenarioSetId: excluded('scenario_set_id'),
          scenarioText: excluded('scenario_text'),
          text: excluded('text'),
          options: excluded('options'),
          correctIndex: excluded('correct_index'),
          acceptedAnswers: excluded('accepted_answers'),
          displayAnswer: excluded('display_answer'),
          explanation: excluded('explanation'),
          isActive: excluded('is_active'),
          updatedAt: sql`now()`,
        },
        setWhere: distinctFromAny([
          [sql`${questions.topicId}`, 'topic_id'],
          [sql`${questions.type}`, 'type'],
          [sql`${questions.bank}`, 'bank'],
          [sql`${questions.scenarioSetId}`, 'scenario_set_id'],
          [sql`${questions.scenarioText}`, 'scenario_text'],
          [sql`${questions.text}`, 'text'],
          [sql`${questions.options}`, 'options'],
          [sql`${questions.correctIndex}`, 'correct_index'],
          [sql`${questions.acceptedAnswers}`, 'accepted_answers'],
          [sql`${questions.displayAnswer}`, 'display_answer'],
          [sql`${questions.explanation}`, 'explanation'],
          [sql`${questions.isActive}`, 'is_active'],
        ]),
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    returnedAll.push(...returned);
  }
  return summarizeReturned(rows.length, returnedAll);
}

async function upsertLectures(tx: Tx, rows: readonly LectureSeed[]): Promise<EntitySeedStats> {
  const values = rows.map((row) => ({
    id: deterministicUuidV5(`lecture:${row.topicId}:${row.position}`),
    topicId: row.topicId,
    position: row.position,
    heading: row.heading,
    body: row.body,
  }));
  const returned = await tx
    .insert(lectures)
    .values(values)
    .onConflictDoUpdate({
      target: lectures.id,
      set: {
        topicId: excluded('topic_id'),
        position: excluded('position'),
        heading: excluded('heading'),
        body: excluded('body'),
      },
      setWhere: distinctFromAny([
        [sql`${lectures.topicId}`, 'topic_id'],
        [sql`${lectures.position}`, 'position'],
        [sql`${lectures.heading}`, 'heading'],
        [sql`${lectures.body}`, 'body'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertArticles(tx: Tx, rows: readonly ArticleSeed[]): Promise<EntitySeedStats> {
  const values = rows.map((row) => ({
    legacyId: row.legacyId,
    slug: row.slug,
    category: row.category,
    relatedTopicId: row.relatedTopicId,
    title: row.title,
    summary: row.summary,
    body: row.body,
    authorName: row.authorName,
    status: row.status,
    publishedAt: new Date(row.publishedAt),
    readingMinutes: row.readingMinutes,
  }));
  const returned = await tx
    .insert(articles)
    .values(values)
    .onConflictDoUpdate({
      target: articles.legacyId,
      set: {
        slug: excluded('slug'),
        category: excluded('category'),
        relatedTopicId: excluded('related_topic_id'),
        title: excluded('title'),
        summary: excluded('summary'),
        body: excluded('body'),
        authorName: excluded('author_name'),
        status: excluded('status'),
        publishedAt: excluded('published_at'),
        readingMinutes: excluded('reading_minutes'),
        updatedAt: sql`now()`,
      },
      setWhere: distinctFromAny([
        [sql`${articles.slug}`, 'slug'],
        [sql`${articles.category}`, 'category'],
        [sql`${articles.relatedTopicId}`, 'related_topic_id'],
        [sql`${articles.title}`, 'title'],
        [sql`${articles.summary}`, 'summary'],
        [sql`${articles.body}`, 'body'],
        [sql`${articles.authorName}`, 'author_name'],
        [sql`${articles.status}`, 'status'],
        [sql`${articles.publishedAt}`, 'published_at'],
        [sql`${articles.readingMinutes}`, 'reading_minutes'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertCheatsheetItems(
  tx: Tx,
  rows: readonly CheatsheetItemSeed[],
): Promise<EntitySeedStats> {
  const values = rows.map((row) => ({
    id: deterministicUuidV5(`cheatsheet_item:${row.position}`),
    position: row.position,
    topic: row.topic,
    metric: row.metric,
    rule: row.rule,
  }));
  const returned = await tx
    .insert(cheatsheetItems)
    .values(values)
    .onConflictDoUpdate({
      target: cheatsheetItems.id,
      set: {
        position: excluded('position'),
        topic: excluded('topic'),
        metric: excluded('metric'),
        rule: excluded('rule'),
      },
      setWhere: distinctFromAny([
        [sql`${cheatsheetItems.position}`, 'position'],
        [sql`${cheatsheetItems.topic}`, 'topic'],
        [sql`${cheatsheetItems.metric}`, 'metric'],
        [sql`${cheatsheetItems.rule}`, 'rule'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertLaws(tx: Tx, rows: readonly LawSeed[]): Promise<EntitySeedStats> {
  const values = rows.map((row) => ({
    id: deterministicUuidV5(`law:${row.position}`),
    position: row.position,
    number: row.number,
    title: row.title,
    url: row.url,
  }));
  const returned = await tx
    .insert(laws)
    .values(values)
    .onConflictDoUpdate({
      target: laws.id,
      set: {
        position: excluded('position'),
        number: excluded('number'),
        title: excluded('title'),
        url: excluded('url'),
      },
      setWhere: distinctFromAny([
        [sql`${laws.position}`, 'position'],
        [sql`${laws.number}`, 'number'],
        [sql`${laws.title}`, 'title'],
        [sql`${laws.url}`, 'url'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertLegalTerms(tx: Tx, rows: readonly LegalTermSeed[]): Promise<EntitySeedStats> {
  const returned = await tx
    .insert(legalTerms)
    .values([...rows])
    .onConflictDoUpdate({
      target: legalTerms.id,
      set: {
        en: excluded('en'),
        translation: excluded('translation'),
        category: excluded('category'),
        example: excluded('example'),
        position: excluded('position'),
      },
      setWhere: distinctFromAny([
        [sql`${legalTerms.en}`, 'en'],
        [sql`${legalTerms.translation}`, 'translation'],
        [sql`${legalTerms.category}`, 'category'],
        [sql`${legalTerms.example}`, 'example'],
        [sql`${legalTerms.position}`, 'position'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertCollocations(
  tx: Tx,
  rows: readonly CollocationSeed[],
): Promise<EntitySeedStats> {
  const values = rows.map((row) => ({
    id: deterministicUuidV5(`collocation:${row.position}`),
    position: row.position,
    phrase: row.phrase,
    meaning: row.meaning,
  }));
  const returned = await tx
    .insert(collocations)
    .values(values)
    .onConflictDoUpdate({
      target: collocations.id,
      set: {
        position: excluded('position'),
        phrase: excluded('phrase'),
        meaning: excluded('meaning'),
      },
      setWhere: distinctFromAny([
        [sql`${collocations.position}`, 'position'],
        [sql`${collocations.phrase}`, 'phrase'],
        [sql`${collocations.meaning}`, 'meaning'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertConsultingCases(
  tx: Tx,
  rows: readonly ConsultingCaseSeed[],
): Promise<EntitySeedStats> {
  const values = rows.map((row) => ({
    id: deterministicUuidV5(`consulting_case:${row.position}`),
    position: row.position,
    badge: row.badge,
    title: row.title,
    solution: row.solution,
  }));
  const returned = await tx
    .insert(consultingCases)
    .values(values)
    .onConflictDoUpdate({
      target: consultingCases.id,
      set: {
        position: excluded('position'),
        badge: excluded('badge'),
        title: excluded('title'),
        solution: excluded('solution'),
      },
      setWhere: distinctFromAny([
        [sql`${consultingCases.position}`, 'position'],
        [sql`${consultingCases.badge}`, 'badge'],
        [sql`${consultingCases.title}`, 'title'],
        [sql`${consultingCases.solution}`, 'solution'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertShopItems(tx: Tx, rows: readonly ShopItemSeed[]): Promise<EntitySeedStats> {
  const returned = await tx
    .insert(shopItems)
    .values([...rows])
    .onConflictDoUpdate({
      target: shopItems.id,
      set: {
        category: excluded('category'),
        title: excluded('title'),
        description: excluded('description'),
        priceUzs: excluded('price_uzs'),
        position: excluded('position'),
        isActive: excluded('is_active'),
      },
      setWhere: distinctFromAny([
        [sql`${shopItems.category}`, 'category'],
        [sql`${shopItems.title}`, 'title'],
        [sql`${shopItems.description}`, 'description'],
        [sql`${shopItems.priceUzs}`, 'price_uzs'],
        [sql`${shopItems.position}`, 'position'],
        [sql`${shopItems.isActive}`, 'is_active'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertLandingPages(
  tx: Tx,
  rows: readonly LandingPageSeed[],
): Promise<EntitySeedStats> {
  const returned = await tx
    .insert(landingPages)
    .values([...rows])
    .onConflictDoUpdate({
      target: landingPages.slug,
      set: {
        title: excluded('title'),
        description: excluded('description'),
        keywords: excluded('keywords'),
        pill: excluded('pill'),
        h1: excluded('h1'),
        lead: excluded('lead'),
        blocks: excluded('blocks'),
        updatedAt: sql`now()`,
      },
      setWhere: distinctFromAny([
        [sql`${landingPages.title}`, 'title'],
        [sql`${landingPages.description}`, 'description'],
        [sql`${landingPages.keywords}`, 'keywords'],
        [sql`${landingPages.pill}`, 'pill'],
        [sql`${landingPages.h1}`, 'h1'],
        [sql`${landingPages.lead}`, 'lead'],
        [sql`${landingPages.blocks}`, 'blocks'],
      ]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(rows.length, returned);
}

async function upsertTickerSetting(
  tx: Tx,
  lines: readonly TickerLineSeed[],
): Promise<EntitySeedStats> {
  const returned = await tx
    .insert(siteSettings)
    .values({
      key: 'ticker',
      value: { lines },
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        value: excluded('value'),
        updatedAt: sql`now()`,
      },
      setWhere: distinctFromAny([[sql`${siteSettings.value}`, 'value']]),
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  return summarizeReturned(1, returned);
}

export async function seedContent(
  db: RootDatabase,
  options: SeedContentOptions = {},
): Promise<SeedContentResult> {
  const bundle = loadAndValidateSeedContent(options.contentDir);

  const entities: Record<string, EntitySeedStats> = {};
  entities['topics'] = await withTx(db, (tx) => upsertTopics(tx, bundle.topics));
  entities['scenario_sets'] = await withTx(db, (tx) => upsertScenarioSets(tx, bundle.scenarioSets));
  entities['questions'] = await withTx(db, (tx) => upsertQuestions(tx, bundle.questions));
  entities['lectures'] = await withTx(db, (tx) => upsertLectures(tx, bundle.lectures));
  entities['articles'] = await withTx(db, (tx) => upsertArticles(tx, bundle.articles));
  entities['cheatsheet_items'] = await withTx(db, (tx) =>
    upsertCheatsheetItems(tx, bundle.cheatsheetItems),
  );
  entities['laws'] = await withTx(db, (tx) => upsertLaws(tx, bundle.laws));
  entities['legal_terms'] = await withTx(db, (tx) => upsertLegalTerms(tx, bundle.legalTerms));
  entities['collocations'] = await withTx(db, (tx) => upsertCollocations(tx, bundle.collocations));
  entities['consulting_cases'] = await withTx(db, (tx) =>
    upsertConsultingCases(tx, bundle.consultingCases),
  );
  entities['shop_items'] = await withTx(db, (tx) => upsertShopItems(tx, bundle.shopItems));
  entities['landing_pages'] = await withTx(db, (tx) => upsertLandingPages(tx, bundle.landingPages));
  entities['site_settings'] = await withTx(db, (tx) => upsertTickerSetting(tx, bundle.ticker));

  const totalChanges = Object.values(entities).reduce(
    (sum, stats) => sum + stats.inserted + stats.updated,
    0,
  );

  return { entities, totalChanges };
}

async function runCli(): Promise<void> {
  const env = parseEnv(process.env);
  const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
  const dbHandle = createDb({ url: env.DATABASE_URL, logger });

  try {
    const result = await seedContent(dbHandle.db);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    await dbHandle.close();
  }
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  runCli().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`seed:content failed: ${message}\n`);
    process.exitCode = 1;
  });
}
