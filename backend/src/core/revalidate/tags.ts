export const REVALIDATE_ENTITIES = [
  'article',
  'video',
  'lecture',
  'cheatsheet',
  'laws',
  'legalTerm',
  'collocation',
  'case',
  'topic',
  'landing',
  'shop',
  'ticker',
] as const;

export type RevalidateEntity = (typeof REVALIDATE_ENTITIES)[number];

export type RevalidateTagOptions = {
  slug?: string | undefined;
  previousSlug?: string | undefined;
};

function unique(tags: readonly string[]): string[] {
  return [...new Set(tags)];
}

export function revalidationTags(
  entity: RevalidateEntity,
  { slug, previousSlug }: RevalidateTagOptions = {},
): string[] {
  switch (entity) {
    case 'article':
      return unique([
        'articles',
        ...(slug ? [`article:${slug}`] : []),
        ...(previousSlug ? [`article:${previousSlug}`] : []),
        'sitemap',
      ]);
    case 'video':
      return ['videos'];
    case 'lecture':
      return ['lectures'];
    case 'cheatsheet':
      return ['cheatsheet'];
    case 'laws':
      return ['laws'];
    case 'legalTerm':
    case 'collocation':
      return ['legal-english'];
    case 'case':
      return ['consulting'];
    case 'topic':
      return ['topics'];
    case 'landing':
      return unique([...(slug ? [`landing:${slug}`] : []), 'sitemap']);
    case 'shop':
      return ['shop'];
    case 'ticker':
      return ['ticker'];
  }
}
