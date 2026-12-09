import { describe, expect, it } from 'vitest';
import { CONTACTS, OFFICIAL_SOURCES, ROUTES, SITE_NAME } from './index';

describe('shared config', () => {
  it('defines routes, contacts, official sources, and site name', () => {
    expect(SITE_NAME).toBe('MyHuquqPro');
    expect(ROUTES.home).toBe('/');
    expect(ROUTES.topicDetail('konstitutsiya')).toBe('/testlar/konstitutsiya');
    expect(ROUTES.articleDetail('huquq')).toBe('/maqolalar/huquq');
    expect(CONTACTS.telegramHandle).toBe('@Nodirbek_Jalilov');
    expect(CONTACTS.telegramUrl).toBe('https://t.me/Nodirbek_Jalilov');
    expect(CONTACTS.instagramHandle).toMatch(/^@[a-z0-9_]+$/);
    expect(CONTACTS.instagramUrl).toBe(
      `https://instagram.com/${CONTACTS.instagramHandle.slice(1)}`,
    );
    expect(CONTACTS.emailHref).toBe(`mailto:${CONTACTS.email}`);
    expect(CONTACTS.cardNumber).toMatch(/^\d{4} \d{4} \d{4} \d{4}$/);
    expect(OFFICIAL_SOURCES.map((source) => source.label)).toEqual([
      'Lex.uz',
      'Huquqiyportal.uz',
      'Regulation.gov.uz',
      'My.gov.uz',
      'Telegram',
      'Instagram',
    ]);
    expect(OFFICIAL_SOURCES.find((source) => source.label === 'Telegram')?.url).toBe(
      CONTACTS.telegramUrl,
    );
    expect(OFFICIAL_SOURCES.find((source) => source.label === 'Instagram')?.url).toBe(
      CONTACTS.instagramUrl,
    );
  });
});
