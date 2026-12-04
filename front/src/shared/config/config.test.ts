import { describe, expect, it } from 'vitest';
import { CONTACTS, ROUTES, SITE_NAME } from './index';

describe('shared config', () => {
  it('defines routes, contacts, and site name', () => {
    expect(SITE_NAME).toBe('MyHuquqPro');
    expect(ROUTES.home).toBe('/');
    expect(ROUTES.topicDetail('konstitutsiya')).toBe('/testlar/konstitutsiya');
    expect(ROUTES.articleDetail('huquq')).toBe('/maqolalar/huquq');
    expect(CONTACTS.telegramHandle).toBe('@Nodirbek_Jalilov');
    expect(CONTACTS.telegramUrl).toBe('https://t.me/Nodirbek_Jalilov');
    expect(CONTACTS.email).toBe('jnbek93@gmail.com');
  });
});
