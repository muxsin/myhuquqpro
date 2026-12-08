import { describe, expect, it } from 'vitest';
import { computeReadingMinutes, renderArticleMarkdown } from './articles.markdown.js';

describe('computeReadingMinutes', () => {
  it('returns 1 minute for empty or short markdown', () => {
    expect(computeReadingMinutes('')).toBe(1);
    expect(computeReadingMinutes('   \n\n  ')).toBe(1);
    expect(computeReadingMinutes('## Sarlavha\n\nQisqa matn.')).toBe(1);
  });

  it('computes 10 minutes for a 1200-word body at 120 wpm', () => {
    const body = Array.from({ length: 1200 }, (_, i) => `huquq${i}`).join(' ');
    expect(computeReadingMinutes(body)).toBe(10);
  });

  it('rounds up partial minutes', () => {
    const body = Array.from({ length: 121 }, () => 'qonun').join(' ');
    expect(computeReadingMinutes(body)).toBe(2);
  });

  it('handles 50,000 unmatched link brackets in linear time without ReDoS', () => {
    const start = performance.now();
    expect(computeReadingMinutes('['.repeat(50_000))).toBe(1);
    expect(computeReadingMinutes('[a]('.repeat(12_500))).toBe(1);
    expect(computeReadingMinutes('[a]( '.repeat(10_000))).toBe(Math.ceil(10_000 / 120));
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe('renderArticleMarkdown', () => {
  it('renders allowlisted tags, demotes h1 to h2, and clamps h5/h6 to h4', () => {
    const md = [
      '# Birinchi sarlavha',
      '',
      '## Ikkinchi sarlavha',
      '',
      '### Uchinchi sarlavha',
      '',
      '#### Tortinchi sarlavha',
      '',
      '##### Beshinchi sarlavha',
      '',
      '###### Oltinchi sarlavha',
      '',
      'Oddiy **qalin** va *kursiv* hamda `kod` matn.',
      '',
      '> Iqtibos matni',
      '',
      '- Bir',
      '- Ikki',
      '',
      '1. Uch',
      '2. Tort',
      '',
      '```ts',
      'const a = 1;',
      '```',
      '',
      '---',
      '',
      '| Modda | Mazmun |',
      '| --- | --- |',
      '| 1 | Qoida |',
      '',
      'Qator  \nyangi qator',
    ].join('\n');

    const { html, toc } = renderArticleMarkdown(md);

    expect(html).not.toContain('<h1');
    expect(html).not.toContain('<h5');
    expect(html).not.toContain('<h6');
    for (const tag of [
      '<p>',
      '<h2 ',
      '<h3 ',
      '<h4 ',
      '<ul>',
      '<ol>',
      '<li>',
      '<blockquote>',
      '<strong>',
      '<em>',
      '<code>',
      '<pre>',
      '<hr',
      '<table>',
      '<thead>',
      '<tbody>',
      '<tr>',
      '<th>',
      '<td>',
      '<br',
    ]) {
      expect(html).toContain(tag);
    }

    expect(toc).toEqual([
      { id: 'birinchi-sarlavha', text: 'Birinchi sarlavha', level: 2 },
      { id: 'ikkinchi-sarlavha', text: 'Ikkinchi sarlavha', level: 2 },
      { id: 'uchinchi-sarlavha', text: 'Uchinchi sarlavha', level: 3 },
      { id: 'tortinchi-sarlavha', text: 'Tortinchi sarlavha', level: 4 },
      { id: 'beshinchi-sarlavha', text: 'Beshinchi sarlavha', level: 4 },
      { id: 'oltinchi-sarlavha', text: 'Oltinchi sarlavha', level: 4 },
    ]);
  });

  it('generates deterministic unique slug ids for duplicates, Cyrillic, and Uzbek apostrophes', () => {
    const md = [
      '## Oʻzbekiston Respublikasi **Konstitutsiyasi**',
      '',
      "## Ma'muriy va g‘oya taʼlimi",
      '',
      '### Конституция ва қонун',
      '',
      '## Takror',
      '',
      '### Takror',
      '',
      '#### Takror',
    ].join('\n');

    const { html, toc } = renderArticleMarkdown(md);

    expect(toc).toEqual([
      {
        id: 'ozbekiston-respublikasi-konstitutsiyasi',
        text: 'Oʻzbekiston Respublikasi Konstitutsiyasi',
        level: 2,
      },
      {
        id: 'mamuriy-va-goya-talimi',
        text: "Ma'muriy va g‘oya taʼlimi",
        level: 2,
      },
      {
        id: 'konstitutsiya-va-qonun',
        text: 'Конституция ва қонун',
        level: 3,
      },
      { id: 'takror', text: 'Takror', level: 2 },
      { id: 'takror-2', text: 'Takror', level: 3 },
      { id: 'takror-3', text: 'Takror', level: 4 },
    ]);
    expect(html).toContain('id="ozbekiston-respublikasi-konstitutsiyasi"');
    expect(html).toContain('id="takror-3"');
  });

  it('guards against DOM-clobbering heading ids', () => {
    const md = [
      '## constructor',
      '',
      '## location',
      '',
      '## window',
      '',
      '## document',
      '',
      '## __proto__',
    ].join('\n');

    const { toc } = renderArticleMarkdown(md);

    expect(toc.map((item) => item.id)).toEqual([
      'section-constructor',
      'section-location',
      'section-window',
      'section-document',
      'section-proto',
    ]);
  });

  it('allows http, https, and mailto links with forced rel attribute', () => {
    const md = [
      '[Sayt](https://myhuquqpro.uz/testlar)',
      '[HTTP](http://lex.uz)',
      '[Pochta](mailto:info@myhuquqpro.uz)',
    ].join(' ');

    const { html } = renderArticleMarkdown(md);

    expect(html).toContain(
      '<a href="https://myhuquqpro.uz/testlar" rel="noopener noreferrer nofollow">Sayt</a>',
    );
    expect(html).toContain('<a href="http://lex.uz" rel="noopener noreferrer nofollow">HTTP</a>');
    expect(html).toContain(
      '<a href="mailto:info@myhuquqpro.uz" rel="noopener noreferrer nofollow">Pochta</a>',
    );
  });

  it('neutralizes XSS payloads, raw HTML, and disallowed URI schemes', () => {
    const md = [
      '<script>alert(1)</script>',
      '',
      '<img src="x" onerror="alert(1)">',
      '',
      '<iframe src="https://evil.com"></iframe>',
      '',
      '<svg onload="alert(1)"></svg>',
      '',
      '<div onclick="alert(1)">raw</div>',
      '',
      '![image](https://evil.com/a.png)',
      '',
      '[js](javascript:alert(1))',
      '',
      '[data](data:text/html,<script>alert(1)</script>)',
      '',
      '[data-img](data:image/png;base64,iVBORw0KGgo=)',
      '',
      '[vbs](vbscript:msgbox(1))',
      '',
      '[proto-rel](//evil.com/phish)',
    ].join('\n');

    const { html } = renderArticleMarkdown(md);

    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/<iframe/i);
    expect(html).not.toMatch(/<svg/i);
    expect(html).not.toMatch(/<div/i);
    expect(html).not.toMatch(/href\s*=\s*["']\s*javascript:/i);
    expect(html).not.toMatch(/href\s*=\s*["']\s*data:/i);
    expect(html).not.toMatch(/href\s*=\s*["']\s*vbscript:/i);
    expect(html).not.toMatch(/href\s*=\s*["']\s*\/\//i);
    expect(html).not.toMatch(/<[^>]+on\w+\s*=/i);
  });
});
