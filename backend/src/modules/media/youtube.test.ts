import { describe, expect, it } from 'vitest';
import { parseYoutubeId } from './youtube.js';

const VALID_ID = 'dQw4w9WgXcQ';
const VALID_ID_SYMBOLS = 'aB_9-0zZ_1Q';

describe('parseYoutubeId', () => {
  it('extracts ID from standard watch URL', () => {
    expect(parseYoutubeId(`https://www.youtube.com/watch?v=${VALID_ID}`)).toBe(VALID_ID);
  });

  it('extracts ID from watch URL with extra query params', () => {
    expect(parseYoutubeId(`https://youtube.com/watch?list=PL123&v=${VALID_ID_SYMBOLS}&t=42s`)).toBe(
      VALID_ID_SYMBOLS,
    );
  });

  it('extracts ID from mobile watch URL', () => {
    expect(parseYoutubeId(`https://m.youtube.com/watch?v=${VALID_ID}`)).toBe(VALID_ID);
  });

  it('extracts ID from embed URL', () => {
    expect(parseYoutubeId(`https://www.youtube.com/embed/${VALID_ID}`)).toBe(VALID_ID);
  });

  it('extracts ID from youtube-nocookie embed URL', () => {
    expect(
      parseYoutubeId(`https://www.youtube-nocookie.com/embed/${VALID_ID}?autoplay=1&rel=0`),
    ).toBe(VALID_ID);
  });

  it('extracts ID from apex youtube-nocookie embed URL over http', () => {
    expect(parseYoutubeId(`http://youtube-nocookie.com/embed/${VALID_ID}`)).toBe(VALID_ID);
  });

  it('extracts ID from shorts URL', () => {
    expect(parseYoutubeId(`https://www.youtube.com/shorts/${VALID_ID}`)).toBe(VALID_ID);
  });

  it('extracts ID from youtu.be short URL', () => {
    expect(parseYoutubeId(`https://youtu.be/${VALID_ID}`)).toBe(VALID_ID);
  });

  it('extracts ID from youtu.be URL with query params', () => {
    expect(parseYoutubeId(`https://www.youtu.be/${VALID_ID}?si=abc123&t=10`)).toBe(VALID_ID);
  });

  it('rejects spoofed host such as youtube.com.evil.com', () => {
    expect(parseYoutubeId(`https://youtube.com.evil.com/watch?v=${VALID_ID}`)).toBeNull();
  });

  it('rejects non-http(s) protocols such as javascript:', () => {
    expect(parseYoutubeId('javascript:alert(1)')).toBeNull();
    expect(parseYoutubeId(`ftp://youtube.com/watch?v=${VALID_ID}`)).toBeNull();
  });

  it('rejects wrong length or invalid character IDs', () => {
    expect(parseYoutubeId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(parseYoutubeId('https://www.youtube.com/watch?v=toolong12345')).toBeNull();
    expect(parseYoutubeId('https://youtu.be/bad!char123')).toBeNull();
  });

  it('rejects missing v parameter on watch URL', () => {
    expect(parseYoutubeId('https://www.youtube.com/watch?list=PL123')).toBeNull();
    expect(parseYoutubeId('https://www.youtube.com/watch?v=')).toBeNull();
  });

  it('rejects URLs containing username or password credentials', () => {
    const withCreds = new URL(`https://www.youtube.com/watch?v=${VALID_ID}`);
    withCreds.username = 'alice';
    withCreds.password = 'example';
    expect(parseYoutubeId(withCreds.toString())).toBeNull();

    const withUser = new URL(`https://youtu.be/${VALID_ID}`);
    withUser.username = 'alice';
    expect(parseYoutubeId(withUser.toString())).toBeNull();
  });

  it('rejects extra path segments and unsupported paths', () => {
    expect(parseYoutubeId(`https://youtu.be/${VALID_ID}/extra`)).toBeNull();
    expect(parseYoutubeId(`https://www.youtube.com/embed/${VALID_ID}/extra`)).toBeNull();
    expect(parseYoutubeId(`https://www.youtube.com/shorts/${VALID_ID}/extra`)).toBeNull();
    expect(parseYoutubeId(`https://www.youtube.com/watch/extra?v=${VALID_ID}`)).toBeNull();
    expect(parseYoutubeId(`https://www.youtube.com/live/${VALID_ID}`)).toBeNull();
  });

  it('rejects non-standard ports, duplicate v params, and invalid strings', () => {
    expect(parseYoutubeId(`https://www.youtube.com:8443/watch?v=${VALID_ID}`)).toBeNull();
    expect(parseYoutubeId(`https://www.youtube.com/watch?v=${VALID_ID}&v=other123456`)).toBeNull();
    expect(parseYoutubeId('')).toBeNull();
    expect(parseYoutubeId('not-a-url')).toBeNull();
  });
});
