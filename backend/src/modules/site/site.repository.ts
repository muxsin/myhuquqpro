import { eq, inArray, sql } from 'drizzle-orm';
import { TICKER_SETTING_KEY } from '../../core/config/admin-content.js';
import { LANDING_SLUGS } from '../../core/config/site.js';
import { landingPages, siteSettings } from '../../core/db/schema/content.js';
import type { Executor, Tx } from '../../core/db/tx.js';
import type { I18nText } from '../../core/db/types.js';
import type { UpdateLandingInput } from './landing.schema.js';

export type LandingRow = {
  slug: string;
  title: I18nText;
  description: I18nText;
  keywords: I18nText;
  pill: I18nText;
  h1: I18nText;
  lead: I18nText;
  blocks: unknown;
  updatedAt: Date;
};

const landingColumns = {
  slug: landingPages.slug,
  title: landingPages.title,
  description: landingPages.description,
  keywords: landingPages.keywords,
  pill: landingPages.pill,
  h1: landingPages.h1,
  lead: landingPages.lead,
  blocks: landingPages.blocks,
  updatedAt: landingPages.updatedAt,
};

export function findLandingPages(executor: Executor): Promise<LandingRow[]> {
  return executor
    .select(landingColumns)
    .from(landingPages)
    .where(inArray(landingPages.slug, [...LANDING_SLUGS]));
}

export async function findLandingPage(
  executor: Executor,
  slug: string,
): Promise<LandingRow | undefined> {
  const [row] = await executor
    .select(landingColumns)
    .from(landingPages)
    .where(eq(landingPages.slug, slug));
  return row;
}

export async function updateLandingPage(
  tx: Tx,
  slug: string,
  patch: UpdateLandingInput,
): Promise<LandingRow | undefined> {
  const [row] = await tx
    .update(landingPages)
    .set(patch)
    .where(eq(landingPages.slug, slug))
    .returning(landingColumns);
  return row;
}

export async function findTickerSetting(executor: Executor): Promise<unknown> {
  const [row] = await executor
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(eq(siteSettings.key, TICKER_SETTING_KEY));
  return row?.value;
}

export async function upsertTickerSetting(
  tx: Tx,
  value: unknown,
  updatedBy: string,
): Promise<void> {
  await tx
    .insert(siteSettings)
    .values({ key: TICKER_SETTING_KEY, value, updatedBy })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: { value, updatedBy, updatedAt: sql`now()` },
    });
}
