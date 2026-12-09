export const LEGACY_ARTICLE_SLUGS: Readonly<Record<string, string>> = {
  art1: 'huquqshunoslik-milliy-sertifikatiga-tayyorlanish-boyicha-amaliy-reja',
  art2: '2023-yilgi-konstitutsiyada-abituriyent-bilishi-shart-bolgan-5-ta-asosiy-yangilik',
  art3: 'yangi-mehnat-kodeksi-tatil-muddati-ish-vaqti-va-ishga-qabul-qilish-yoshi',
};

export function resolveLegacyHashTarget(hash: string): string | null {
  const trimmed = hash.trim();
  if (!trimmed.startsWith('#')) {
    return null;
  }

  const body = trimmed.slice(1);
  if (body.startsWith('maqola=')) {
    const id = body.slice('maqola='.length).trim();
    if (Object.prototype.hasOwnProperty.call(LEGACY_ARTICLE_SLUGS, id)) {
      const slug = LEGACY_ARTICLE_SLUGS[id];
      if (slug) {
        return `/maqolalar/${slug}`;
      }
    }
    return '/maqolalar';
  }

  if (body === 'duel' || body.startsWith('duel=')) {
    return '/duel?legacy=1';
  }

  return null;
}
