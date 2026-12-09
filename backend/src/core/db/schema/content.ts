import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  i18nOptions,
  i18nText,
  id,
  softDelete,
  timestamps,
  timestamptz,
  updatedAt,
} from '../types.js';
import { users } from './accounts.js';

export const questionType = pgEnum('question_type', ['mcq', 'open']);
export const questionBank = pgEnum('question_bank', [
  'practice',
  'cert_y1',
  'cert_y2',
  'cert_open',
  'legal_en',
]);
export const articleStatus = pgEnum('article_status', ['draft', 'published']);

export const topics = pgTable('topics', {
  id: text().primaryKey(),
  sort: integer().notNull(),
  icon: text().notNull(),
  name: i18nText().notNull(),
  description: i18nText().notNull(),
});

export const scenarioSets = pgTable(
  'scenario_sets',
  {
    id: text().primaryKey(),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'restrict' }),
  },
  (t) => [index('scenario_sets_topic_id_idx').on(t.topicId)],
);

export const questions = pgTable(
  'questions',
  {
    id: text().primaryKey(),
    topicId: text('topic_id').references(() => topics.id, { onDelete: 'restrict' }),
    type: questionType().notNull(),
    bank: questionBank().notNull(),
    scenarioSetId: text('scenario_set_id').references(() => scenarioSets.id, {
      onDelete: 'set null',
    }),
    scenarioText: i18nText('scenario_text'),
    text: i18nText().notNull(),
    options: i18nOptions(),
    correctIndex: smallint('correct_index'),
    acceptedAnswers: text('accepted_answers').array(),
    displayAnswer: i18nText('display_answer'),
    explanation: i18nText(),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps(),
    ...softDelete(),
  },
  (t) => [
    index('questions_topic_id_idx').on(t.topicId),
    index('questions_topic_bank_idx')
      .on(t.topicId, t.bank)
      .where(sql`${t.isActive}`),
    index('questions_active_bank_type_id_idx')
      .on(t.bank, t.type, t.id)
      .where(sql`${t.isActive} = true and ${t.deletedAt} is null`),
    index('questions_active_topic_bank_id_idx')
      .on(t.topicId, t.bank, t.id, t.type)
      .where(sql`${t.isActive} = true and ${t.deletedAt} is null`),
    index('questions_active_y2_scenario_idx')
      .on(t.scenarioSetId, t.id)
      .where(sql`${t.bank} = 'cert_y2' and ${t.isActive} = true and ${t.deletedAt} is null`),
    index('questions_scenario_set_id_idx').on(t.scenarioSetId),
  ],
);

export const lectures = pgTable(
  'lectures',
  {
    id: id(),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    position: integer().notNull(),
    heading: i18nText().notNull(),
    body: i18nText().notNull(),
  },
  (t) => [index('lectures_topic_position_idx').on(t.topicId, t.position)],
);

export const cheatsheetItems = pgTable('cheatsheet_items', {
  id: id(),
  position: integer().notNull(),
  topic: i18nText().notNull(),
  metric: i18nText().notNull(),
  rule: i18nText().notNull(),
});

export const laws = pgTable('laws', {
  id: id(),
  position: integer().notNull(),
  number: text().notNull(),
  title: i18nText().notNull(),
  url: text().notNull(),
});

export const legalTerms = pgTable('legal_terms', {
  id: text().primaryKey(),
  en: text().notNull(),
  translation: i18nText().notNull(),
  category: text().notNull(),
  example: text(),
  position: integer().notNull(),
});

export const collocations = pgTable('collocations', {
  id: id(),
  position: integer().notNull(),
  phrase: text().notNull(),
  meaning: i18nText().notNull(),
});

export const consultingCases = pgTable('consulting_cases', {
  id: id(),
  position: integer().notNull(),
  badge: i18nText().notNull(),
  title: i18nText().notNull(),
  solution: i18nText().notNull(),
});

export const articles = pgTable(
  'articles',
  {
    id: id(),
    legacyId: text('legacy_id').unique(),
    slug: text().notNull(),
    category: text().notNull(),
    relatedTopicId: text('related_topic_id').references(() => topics.id, {
      onDelete: 'set null',
    }),
    title: i18nText().notNull(),
    summary: i18nText().notNull(),
    body: i18nText().notNull(),
    authorName: text('author_name').notNull(),
    status: articleStatus().notNull().default('draft'),
    publishedAt: timestamptz('published_at'),
    readingMinutes: integer('reading_minutes').notNull().default(1),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
    ...softDelete(),
  },
  (t) => [
    uniqueIndex('articles_slug_key')
      .on(t.slug)
      .where(sql`${t.deletedAt} is null`),
    index('articles_status_published_at_idx').on(t.status, t.publishedAt.desc()),
    index('articles_published_order_idx')
      .on(t.publishedAt.desc(), t.id.desc())
      .where(sql`${t.status} = 'published' and ${t.deletedAt} is null`),
    index('articles_published_category_order_idx')
      .on(t.category, t.publishedAt.desc(), t.id.desc())
      .where(sql`${t.status} = 'published' and ${t.deletedAt} is null`),
    index('articles_related_topic_id_idx').on(t.relatedTopicId),
    index('articles_created_by_idx').on(t.createdBy),
  ],
);

export const videos = pgTable(
  'videos',
  {
    id: id(),
    title: i18nText().notNull(),
    topicId: text('topic_id').references(() => topics.id, { onDelete: 'set null' }),
    youtubeId: text('youtube_id').notNull(),
    position: integer().notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
    ...softDelete(),
  },
  (t) => [
    index('videos_topic_id_idx').on(t.topicId),
    index('videos_created_by_idx').on(t.createdBy),
    index('videos_position_idx').on(t.position),
  ],
);

export const landingPages = pgTable('landing_pages', {
  slug: text().primaryKey(),
  title: i18nText().notNull(),
  description: i18nText().notNull(),
  keywords: i18nText().notNull(),
  pill: i18nText().notNull(),
  h1: i18nText().notNull(),
  lead: i18nText().notNull(),
  blocks: jsonb().$type<unknown>().notNull(),
  updatedAt: updatedAt(),
});

export const shopItems = pgTable(
  'shop_items',
  {
    id: text().primaryKey(),
    category: text().notNull(),
    title: i18nText().notNull(),
    description: i18nText().notNull(),
    priceUzs: integer('price_uzs').notNull(),
    position: integer().notNull(),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [index('shop_items_category_position_idx').on(t.category, t.position)],
);

export const siteSettings = pgTable(
  'site_settings',
  {
    key: text().primaryKey(),
    value: jsonb().$type<unknown>().notNull(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  (t) => [index('site_settings_updated_by_idx').on(t.updatedBy)],
);

export type Topic = typeof topics.$inferSelect;
export type NewTopic = typeof topics.$inferInsert;
export type ScenarioSet = typeof scenarioSets.$inferSelect;
export type NewScenarioSet = typeof scenarioSets.$inferInsert;
export type Question = typeof questions.$inferSelect;
export type NewQuestion = typeof questions.$inferInsert;
export type Lecture = typeof lectures.$inferSelect;
export type NewLecture = typeof lectures.$inferInsert;
export type CheatsheetItem = typeof cheatsheetItems.$inferSelect;
export type NewCheatsheetItem = typeof cheatsheetItems.$inferInsert;
export type Law = typeof laws.$inferSelect;
export type NewLaw = typeof laws.$inferInsert;
export type LegalTerm = typeof legalTerms.$inferSelect;
export type NewLegalTerm = typeof legalTerms.$inferInsert;
export type Collocation = typeof collocations.$inferSelect;
export type NewCollocation = typeof collocations.$inferInsert;
export type ConsultingCase = typeof consultingCases.$inferSelect;
export type NewConsultingCase = typeof consultingCases.$inferInsert;
export type Article = typeof articles.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;
export type Video = typeof videos.$inferSelect;
export type NewVideo = typeof videos.$inferInsert;
export type LandingPage = typeof landingPages.$inferSelect;
export type NewLandingPage = typeof landingPages.$inferInsert;
export type ShopItem = typeof shopItems.$inferSelect;
export type NewShopItem = typeof shopItems.$inferInsert;
export type SiteSetting = typeof siteSettings.$inferSelect;
export type NewSiteSetting = typeof siteSettings.$inferInsert;
