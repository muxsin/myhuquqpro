export type LegacyRedirectRule = Readonly<{
  source: string;
  destination: string;
}>;

export type LegacyNextRedirect = {
  source: string;
  destination: string;
  statusCode: 301;
};

export const LEGACY_MAQOLA_REDIRECTS: readonly LegacyRedirectRule[] = [];

export function buildLegacyRedirects(
  entries: readonly LegacyRedirectRule[] = LEGACY_MAQOLA_REDIRECTS,
): LegacyNextRedirect[] {
  return entries.map((entry) => {
    if (!entry.source.startsWith('/')) {
      throw new Error(`Legacy redirect source must start with "/": ${entry.source}`);
    }
    if (entry.destination !== '/maqolalar' && !entry.destination.startsWith('/maqolalar/')) {
      throw new Error(
        `Legacy redirect destination must stay under "/maqolalar": ${entry.destination}`,
      );
    }
    return {
      source: entry.source,
      destination: entry.destination,
      statusCode: 301,
    };
  });
}
