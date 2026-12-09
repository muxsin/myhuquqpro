import { writeAudit } from '../../core/audit/write-audit.js';
import { DEFAULT_TICKER_LINES, LANDING_SLUGS } from '../../core/config/site.js';
import type { LandingSlug } from '../../core/config/site.js';
import { withTx } from '../../core/db/tx.js';
import type { RootDatabase } from '../../core/db/tx.js';
import { AppError } from '../../core/http/app-error.js';
import type { Logger } from '../../core/logger/logger.js';
import type { Revalidator } from '../../core/revalidate/revalidate.js';
import { revalidationTags } from '../../core/revalidate/tags.js';
import type { RevalidateEntity } from '../../core/revalidate/tags.js';
import type { UpdateLandingInput } from './landing.schema.js';
import {
  findLandingPage,
  findLandingPages,
  findTickerSetting,
  updateLandingPage,
  upsertTickerSetting,
} from './site.repository.js';
import type { LandingRow } from './site.repository.js';
import { storedTickerSchema } from './ticker.schema.js';
import type { TickerDto, TickerLineDto } from './ticker.schema.js';

export type SiteActor = { actorId: string; ip: string | null };

export type SiteAdminServiceDeps = {
  db: RootDatabase;
  logger: Logger;
  revalidator?: Revalidator | undefined;
};

export type SiteAdminService = {
  listLanding: () => Promise<LandingRow[]>;
  updateLanding: (slug: string, patch: UpdateLandingInput, actor: SiteActor) => Promise<LandingRow>;
  getTicker: () => Promise<TickerDto>;
  putTicker: (lines: TickerLineDto[], actor: SiteActor) => Promise<TickerDto>;
  resetTicker: (actor: SiteActor) => Promise<TickerDto>;
};

function defaultTicker(): TickerDto {
  return { lines: DEFAULT_TICKER_LINES.map((line) => ({ text: { ...line.text }, url: line.url })) };
}

function normalizeTicker(raw: unknown): TickerDto {
  const parsed = storedTickerSchema.safeParse(raw);
  if (!parsed.success || parsed.data.lines.length === 0) return defaultTicker();
  return {
    lines: parsed.data.lines.map((line) => ({ text: line.text, url: line.url ?? null })),
  };
}

function isLandingSlug(slug: string): slug is LandingSlug {
  return (LANDING_SLUGS as readonly string[]).includes(slug);
}

export function createSiteAdminService({
  db,
  logger,
  revalidator,
}: SiteAdminServiceDeps): SiteAdminService {
  async function revalidate(entity: RevalidateEntity, slug?: string): Promise<void> {
    if (!revalidator) return;
    const tags = revalidationTags(entity, { slug });
    try {
      await revalidator.revalidateTags(tags);
    } catch (error) {
      logger.error({ err: error, tags }, 'front cache revalidation failed');
    }
  }

  async function writeTicker(
    ticker: TickerDto,
    action: 'ticker.update' | 'ticker.reset',
    actor: SiteActor,
  ): Promise<TickerDto> {
    await withTx(db, async (tx) => {
      const before = normalizeTicker(await findTickerSetting(tx));
      await upsertTickerSetting(tx, ticker, actor.actorId);
      await writeAudit(tx, {
        actorId: actor.actorId,
        action,
        entity: 'ticker',
        entityId: 'ticker',
        before,
        after: ticker,
        ip: actor.ip,
      });
    });
    await revalidate('ticker');
    return ticker;
  }

  return {
    async listLanding() {
      const rows = await findLandingPages(db);
      return rows.sort(
        (a, b) =>
          LANDING_SLUGS.indexOf(a.slug as LandingSlug) -
          LANDING_SLUGS.indexOf(b.slug as LandingSlug),
      );
    },

    async updateLanding(slug, patch, actor) {
      if (!isLandingSlug(slug)) throw new AppError('NOT_FOUND', 'Landing page not found');
      const row = await withTx(db, async (tx) => {
        const before = await findLandingPage(tx, slug);
        if (!before) throw new AppError('NOT_FOUND', 'Landing page not found');
        const updated = await updateLandingPage(tx, slug, patch);
        if (!updated) throw new AppError('NOT_FOUND', 'Landing page not found');
        await writeAudit(tx, {
          actorId: actor.actorId,
          action: 'landing.update',
          entity: 'landing',
          entityId: slug,
          before,
          after: updated,
          ip: actor.ip,
        });
        return updated;
      });
      await revalidate('landing', slug);
      return row;
    },

    async getTicker() {
      return normalizeTicker(await findTickerSetting(db));
    },

    putTicker: (lines, actor) => writeTicker({ lines }, 'ticker.update', actor),

    resetTicker: (actor) => writeTicker(defaultTicker(), 'ticker.reset', actor),
  };
}
