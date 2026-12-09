import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, type ConsoleMessage, type Frame, type Page } from '@playwright/test';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const CANONICAL_ORIGIN = 'https://myhuquqpro.uz';

const LANDING_SLUGS = [
  'huquq-milliy-sertifikat',
  'aliment-undirish-tartibi',
  'mehnat-tatili-va-mehnat-huquqi',
  'advokat-va-yuridik-maslahat',
  'qonun-va-konstitutsiya-testlari',
  'huquqiy-maqolalar-va-tahlil',
] as const;

const LEGACY_ART2_SLUG =
  '2023-yilgi-konstitutsiyada-abituriyent-bilishi-shart-bolgan-5-ta-asosiy-yangilik';

const VERIFICATION_FILE_PATH = '/google257f225617b7ee27.html';

const STATIC_ASSET_PATHS = [
  '/manifest.webmanifest',
  '/favicon.ico',
  '/favicon-48x48.png',
  '/favicon-192x192.png',
  '/apple-touch-icon.png',
  '/logo.png',
] as const;

const REQUIRED_ROBOTS_DISALLOWS = [
  '/admin',
  '/api/',
  '/profil',
  '/test/',
  '/natija',
  '/duel',
  '/ru/admin',
  '/ru/profil',
  '/ru/test/',
  '/ru/natija',
  '/ru/duel',
  '/en/admin',
  '/en/profil',
  '/en/test/',
  '/en/natija',
  '/en/duel',
] as const;

type ApiArticleCard = {
  slug: string;
};

type ParsedHeadMetadata = {
  canonicals: string[];
  hreflangs: Array<{ hreflang: string; href: string }>;
  ogLocale: string | null;
  twitterCard: string | null;
  description: string | null;
  title: string;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isExpectedGuestAuthPath(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname;
    return pathname === '/api/auth/me' || pathname === '/api/auth/refresh';
  } catch {
    return false;
  }
}

function isExpectedGuestSession401(message: ConsoleMessage): boolean {
  return message.text().includes('401') && isExpectedGuestAuthPath(message.location().url);
}

async function auditLayout(page: Page) {
  const audit = await page.evaluate(async () => {
    await document.fonts.ready;
    const bodyStyle = getComputedStyle(document.body);
    const loadedFamilies = [...document.fonts]
      .filter((font) => font.status === 'loaded')
      .map((font) => font.family);

    return {
      bodyBg: bodyStyle.backgroundColor,
      bodyColor: bodyStyle.color,
      hasDarkClass:
        document.documentElement.classList.contains('dark') ||
        document.body.classList.contains('dark'),
      hasGeologica: loadedFamilies.some((family) => family.includes('Geologica')),
      hasOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

  expect(audit.hasDarkClass).toBe(false);
  expect(audit.bodyBg).toBe('rgb(247, 251, 248)');
  expect(audit.bodyColor).toBe('rgb(16, 32, 63)');
  expect(audit.hasGeologica).toBe(true);
  expect(audit.hasOverflow).toBe(false);
}

async function parseHtmlHeadMetadata(page: Page, html: string): Promise<ParsedHeadMetadata> {
  return page.evaluate((markup) => {
    const doc = new DOMParser().parseFromString(markup, 'text/html');
    const canonicals = [...doc.querySelectorAll('link[rel="canonical"]')].map(
      (el) => el.getAttribute('href') ?? '',
    );
    const hreflangs = [...doc.querySelectorAll('link[rel="alternate"][hreflang]')].map((el) => ({
      hreflang: el.getAttribute('hreflang') ?? '',
      href: el.getAttribute('href') ?? '',
    }));

    return {
      canonicals,
      hreflangs,
      ogLocale: doc.querySelector('meta[property="og:locale"]')?.getAttribute('content') ?? null,
      twitterCard: doc.querySelector('meta[name="twitter:card"]')?.getAttribute('content') ?? null,
      description: doc.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
      title: doc.querySelector('title')?.textContent?.trim() ?? '',
    };
  }, html);
}

async function extractJsonLdNodes(page: Page): Promise<Array<Record<string, unknown>>> {
  const rawScripts = await page.evaluate(() =>
    [...document.querySelectorAll('script[type="application/ld+json"]')].map(
      (el) => el.textContent ?? '',
    ),
  );

  return rawScripts.flatMap((raw) => {
    const parsed = JSON.parse(raw) as {
      '@type'?: string;
      '@graph'?: Array<Record<string, unknown>>;
    };
    return Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
  });
}

function extractSitemapLocs(xml: string): string[] {
  const locs: string[] = [];
  const pattern = /<loc>([^<]+)<\/loc>/gi;
  let match = pattern.exec(xml);
  while (match !== null) {
    const value = match[1]?.trim();
    if (value) {
      locs.push(value);
    }
    match = pattern.exec(xml);
  }
  return locs;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function resolveTitleBucket(pathname: string): 'landing' | 'ru' | 'en' | 'uz' {
  if (pathname.endsWith('.html')) {
    return 'landing';
  }
  if (pathname === '/ru' || pathname.startsWith('/ru/')) {
    return 'ru';
  }
  if (pathname === '/en' || pathname.startsWith('/en/')) {
    return 'en';
  }
  return 'uz';
}

function isDisallowedSitemapPathname(pathname: string): boolean {
  const stripped = pathname.replace(/^\/(?:ru|en)(?=\/|$)/, '') || '/';
  return (
    stripped === '/admin' ||
    stripped.startsWith('/admin/') ||
    stripped === '/api' ||
    stripped.startsWith('/api/') ||
    stripped === '/profil' ||
    stripped.startsWith('/profil/') ||
    stripped.startsWith('/test/') ||
    stripped === '/natija' ||
    stripped.startsWith('/natija/') ||
    stripped === '/duel' ||
    stripped.startsWith('/duel/') ||
    stripped === '/landing' ||
    stripped.startsWith('/landing/')
  );
}

test.describe('SEO metadata, legacy URLs, sitemaps, and hash redirects', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];
  let failedRequests: string[] = [];
  let serverErrors: string[] = [];
  let allowIntentional404Path: string | null = null;

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];
    failedRequests = [];
    serverErrors = [];
    allowIntentional404Path = null;

    page.on('console', (message) => {
      if (message.type() === 'error') {
        if (isExpectedGuestSession401(message)) {
          return;
        }
        if (
          allowIntentional404Path &&
          message.text().includes('404') &&
          message.location().url.includes(allowIntentional404Path)
        ) {
          return;
        }
        consoleErrors.push(`${message.text()} (${message.location().url})`);
      }
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    page.on('response', (response) => {
      const status = response.status();
      if (status >= 500) {
        serverErrors.push(`${status} ${response.url()}`);
      }
      if (status >= 400) {
        if (status === 401 && isExpectedGuestAuthPath(response.url())) {
          return;
        }
        if (
          allowIntentional404Path &&
          status === 404 &&
          new URL(response.url()).pathname.endsWith(allowIntentional404Path)
        ) {
          return;
        }
        failedRequests.push(`${status} ${response.url()}`);
      }
    });

    page.on('requestfailed', (request) => {
      const errorText = request.failure()?.errorText ?? '';
      if (
        errorText === 'net::ERR_ABORTED' &&
        (request.url().includes('_rsc=') || request.url().includes('/api/attempts/active'))
      ) {
        return;
      }
      failedRequests.push(`FAILED ${request.url()} (${errorText})`);
    });
  });

  test.afterEach(() => {
    expect(consoleErrors, 'Expected zero unexpected console errors').toEqual([]);
    expect(pageErrors, 'Expected zero page errors').toEqual([]);
    expect(serverErrors, 'Expected zero 5xx responses').toEqual([]);
    expect(failedRequests, 'Expected zero unexpected failed network requests').toEqual([]);
  });

  test('all 6 legacy .html landing pages return 200 without redirect, emit canonical and hreflang tags, and render links and JSON-LD', async ({
    page,
    request,
  }) => {
    for (const slug of LANDING_SLUGS) {
      const htmlPath = `/${slug}.html`;
      const expectedCanonical = `${CANONICAL_ORIGIN}${htmlPath}`;

      const res = await request.get(htmlPath, { maxRedirects: 0 });
      expect(res.status()).toBe(200);
      expect(res.headers()['location']).toBeUndefined();

      const head = await parseHtmlHeadMetadata(page, await res.text());
      expect(head.canonicals).toEqual([expectedCanonical]);
      expect(head.hreflangs).toHaveLength(2);
      expect(head.hreflangs.map((item) => item.hreflang).sort()).toEqual(['uz', 'x-default']);
      for (const link of head.hreflangs) {
        expect(link.href).toBe(expectedCanonical);
      }

      await page.goto(htmlPath, { waitUntil: 'networkidle' });
      await auditLayout(page);

      const main = page.locator('main');
      const h1 = main.locator('h1');
      await expect(h1).toBeVisible();
      expect((await h1.innerText()).trim().length).toBeGreaterThan(0);

      const h2s = main.getByRole('heading', { level: 2 });
      expect(await h2s.count()).toBeGreaterThanOrEqual(2);
      await expect(h2s.first()).toBeVisible();
      await expect(
        main.getByRole('heading', { level: 2, name: 'Boshqa yoʻnalishlar' }),
      ).toBeVisible();

      await expect(main.locator('a[href="/testlar"]')).toBeVisible();
      await expect(main.locator('a[href="/maqolalar"]')).toBeVisible();
      await expect(main.locator('a[href="/maslahat"]')).toBeVisible();

      for (const otherSlug of LANDING_SLUGS) {
        if (otherSlug !== slug) {
          await expect(main.locator(`a[href="/${otherSlug}.html"]`)).toBeVisible();
        }
      }

      const jsonLdNodes = await extractJsonLdNodes(page);
      expect(jsonLdNodes.find((node) => node['@type'] === 'BreadcrumbList')).toBeDefined();
      if (slug === 'advokat-va-yuridik-maslahat') {
        expect(jsonLdNodes.find((node) => node['@type'] === 'LegalService')).toBeDefined();
      } else {
        expect(jsonLdNodes.find((node) => node['@type'] === 'WebPage')).toBeDefined();
      }
    }
  });

  test('unknown .html path returns 404', async ({ page, request }) => {
    const httpRes = await request.get('/foo.html', { maxRedirects: 0 });
    expect(httpRes.status()).toBe(404);

    allowIntentional404Path = '/foo.html';
    const navRes = await page.goto('/foo.html', { waitUntil: 'networkidle' });
    expect(navRes?.status()).toBe(404);
  });

  test('verification file is served at 200 without redirect and is byte-identical to public copy', async ({
    request,
  }) => {
    const res = await request.get(VERIFICATION_FILE_PATH, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(res.headers()['location']).toBeUndefined();

    const actualBuffer = await res.body();
    const expectedBuffer = await readFile(
      fileURLToPath(new URL(`../public${VERIFICATION_FILE_PATH}`, import.meta.url)),
    );
    expect(Buffer.compare(actualBuffer, expectedBuffer)).toBe(0);
  });

  test('manifest and static icon/logo files return 200', async ({ request }) => {
    for (const assetPath of STATIC_ASSET_PATHS) {
      const res = await request.get(assetPath, { maxRedirects: 0 });
      expect(res.status(), `Expected 200 for ${assetPath}`).toBe(200);
      const body = await res.body();
      expect(body.byteLength).toBeGreaterThan(0);

      if (assetPath === '/manifest.webmanifest') {
        const manifest = JSON.parse(body.toString('utf8')) as {
          short_name?: string;
          start_url?: string;
          display?: string;
        };
        expect(manifest.short_name).toBe('MyHuquqPro');
        expect(manifest.start_url).toBe('/');
        expect(manifest.display).toBe('standalone');
      }
    }
  });

  test('robots.txt disallows private routes in all locales, allows /testlar, and points to sitemap.xml', async ({
    request,
  }) => {
    const res = await request.get('/robots.txt', { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    const txt = await res.text();

    for (const disallowedPath of REQUIRED_ROBOTS_DISALLOWS) {
      expect(txt).toMatch(new RegExp(`^Disallow:\\s*${escapeRegExp(disallowedPath)}\\s*$`, 'im'));
    }

    expect(txt).not.toMatch(/^Disallow:\s*(?:\/(?:ru|en))?\/testlar\b/im);
    expect(txt.trimEnd().endsWith(`Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`)).toBe(true);
  });

  test('sitemap.xml is valid XML containing all landing pages and published articles without disallowed paths', async ({
    request,
  }) => {
    const [sitemapRes, articlesRes] = await Promise.all([
      request.get('/sitemap.xml', { maxRedirects: 0 }),
      request.get(`${E2E_API_ORIGIN}/api/articles?size=50&locale=uz`),
    ]);

    expect(sitemapRes.status()).toBe(200);
    expect(articlesRes.status()).toBe(200);

    const xml = await sitemapRes.text();
    expect(xml).toContain('<?xml');
    expect(xml).toContain('<urlset');
    expect(xml).toContain('</urlset>');

    const locs = extractSitemapLocs(xml);
    expect(locs.length).toBeGreaterThan(0);

    for (const slug of LANDING_SLUGS) {
      expect(locs).toContain(`${CANONICAL_ORIGIN}/${slug}.html`);
    }

    const { items } = (await articlesRes.json()) as { items: ApiArticleCard[] };
    expect(items.length).toBeGreaterThan(0);
    for (const article of items) {
      expect(locs).toContain(`${CANONICAL_ORIGIN}/maqolalar/${article.slug}`);
    }

    for (const loc of locs) {
      const pathname = new URL(loc).pathname;
      expect(
        isDisallowedSitemapPathname(pathname),
        `Disallowed path found in sitemap: ${loc}`,
      ).toBe(false);
    }
  });

  test('crawls every URL in /sitemap.xml and validates SEO metadata and unique titles', async ({
    page,
    request,
  }) => {
    if (test.info().project.name !== 'desktop') {
      return;
    }

    const sitemapRes = await request.get('/sitemap.xml', { maxRedirects: 0 });
    expect(sitemapRes.status()).toBe(200);
    const locs = extractSitemapLocs(await sitemapRes.text());
    expect(locs.length).toBeGreaterThan(0);

    const seenTitlesByBucket = new Map<string, Map<string, string>>();

    for (const loc of locs) {
      const url = new URL(loc);
      const urlPath = `${url.pathname}${url.search}`;
      const res = await request.get(urlPath, { maxRedirects: 0 });
      expect(res.status(), `Expected 200 for ${urlPath}`).toBe(200);

      const meta = await parseHtmlHeadMetadata(page, await res.text());
      expect(meta.canonicals, `Canonical count for ${urlPath}`).toHaveLength(1);
      expect(stripTrailingSlash(meta.canonicals[0]!), `Canonical URL for ${urlPath}`).toBe(
        stripTrailingSlash(loc),
      );

      const expectedHreflangs = url.pathname.endsWith('.html') ? 2 : 4;
      expect(meta.hreflangs, `Hreflang count for ${urlPath}`).toHaveLength(expectedHreflangs);

      expect(meta.ogLocale, `og:locale for ${urlPath}`).toBeTruthy();
      expect(meta.twitterCard, `twitter:card for ${urlPath}`).toBe('summary');
      expect(meta.description, `Missing meta description for ${urlPath}`).not.toBeNull();

      const descLength = meta.description!.length;
      expect(
        descLength,
        `Description length (${descLength}) out of 50-160 range for ${urlPath}: ${meta.description}`,
      ).toBeGreaterThanOrEqual(50);
      expect(
        descLength,
        `Description length (${descLength}) out of 50-160 range for ${urlPath}: ${meta.description}`,
      ).toBeLessThanOrEqual(160);

      expect(meta.title.length, `Empty title for ${urlPath}`).toBeGreaterThan(0);
      const bucket = resolveTitleBucket(url.pathname);
      let seenTitles = seenTitlesByBucket.get(bucket);
      if (!seenTitles) {
        seenTitles = new Map<string, string>();
        seenTitlesByBucket.set(bucket, seenTitles);
      }
      expect(
        seenTitles.has(meta.title),
        `Duplicate title "${meta.title}" in "${bucket}" bucket on ${urlPath} (first seen on ${seenTitles.get(meta.title)})`,
      ).toBe(false);
      seenTitles.set(meta.title, urlPath);
    }
  });

  test('renders expected JSON-LD graphs on home, consulting, and tests pages and keeps GA4 off without env id', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await auditLayout(page);

    await expect(page.locator('script[src*="googletagmanager.com/gtag/js"]')).toHaveCount(0);
    const hasGtag = await page.evaluate(
      () => typeof (window as unknown as { gtag?: unknown }).gtag !== 'undefined',
    );
    expect(hasGtag).toBe(false);

    const homeNodes = await extractJsonLdNodes(page);
    const websiteNode = homeNodes.find((node) => node['@type'] === 'WebSite');
    expect(websiteNode).toBeDefined();
    const potentialAction = websiteNode?.['potentialAction'] as Record<string, unknown> | undefined;
    expect(potentialAction?.['@type']).toBe('SearchAction');
    expect(homeNodes.find((node) => node['@type'] === 'EducationalOrganization')).toBeDefined();
    expect(homeNodes.find((node) => node['@type'] === 'FAQPage')).toBeDefined();

    await page.goto('/maslahat', { waitUntil: 'networkidle' });
    await auditLayout(page);
    const consultingNodes = await extractJsonLdNodes(page);
    expect(consultingNodes.find((node) => node['@type'] === 'LegalService')).toBeDefined();
    expect(consultingNodes.find((node) => node['@type'] === 'BreadcrumbList')).toBeDefined();

    await page.goto('/testlar', { waitUntil: 'networkidle' });
    await auditLayout(page);
    const testsNodes = await extractJsonLdNodes(page);
    expect(testsNodes.find((node) => node['@type'] === 'BreadcrumbList')).toBeDefined();
  });

  test('redirects legacy #maqola and #duel hash links', async ({ page }) => {
    let pathRedirects = 0;
    let lastPathname: string | null = null;
    const onFrameNavigated = (frame: Frame) => {
      if (frame !== page.mainFrame()) {
        return;
      }
      const nextPathname = new URL(frame.url()).pathname;
      if (lastPathname === null) {
        lastPathname = nextPathname;
        return;
      }
      if (nextPathname !== lastPathname) {
        lastPathname = nextPathname;
        pathRedirects += 1;
      }
    };

    page.on('framenavigated', onFrameNavigated);
    await page.goto('/#maqola=art2', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(new RegExp(`/maqolalar/${LEGACY_ART2_SLUG}$`));
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    page.off('framenavigated', onFrameNavigated);
    expect(pathRedirects).toBeLessThanOrEqual(1);

    await page.goto('/#maqola=unknown', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/maqolalar$/);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { level: 1, name: 'Maqolalar' })).toBeVisible();

    await page.goto('/#duel=abc', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/duel\?legacy=1$/);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Eski havolalar muddati tugagan')).toBeVisible();
    await expect(
      page.getByText('Yangi duel yaratib, yangi havolani raqibingizga yuboring.'),
    ).toBeVisible();
  });
});
