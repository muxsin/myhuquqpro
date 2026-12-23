import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const CANONICAL_ORIGIN = 'https://myhuquqpro.uz';
const TELEGRAM_URL = 'https://t.me/Nodirbek_Jalilov';

const ALL_CATEGORY_KEYS = [
  'milliy-sertifikat',
  'konstitutsiya',
  'davlat-va-huquq-nazariyasi',
  'fuqarolik-huquqi',
  'oila-huquqi',
  'mehnat-huquqi',
  'mamuriy-huquq',
  'jinoyat-huquqi',
  'ekologiya-huquqi',
  'xalqaro-huquq',
  'huquqiy-maslahat',
] as const;

type CategoryKey = (typeof ALL_CATEGORY_KEYS)[number];

type ApiArticleCard = {
  id: string;
  legacyId: string | null;
  slug: string;
  category: CategoryKey;
  relatedTopicId: string | null;
  title: string;
  summary: string;
  authorName: string;
  publishedAt: string | null;
  updatedAt: string;
  readingMinutes: number;
  contentLocale: 'uz' | 'ru' | 'en';
};

type ApiArticleTocItem = {
  id: string;
  text: string;
  level: 2 | 3 | 4;
};

type ApiArticleDetailResponse = {
  article: ApiArticleCard & {
    html: string;
    toc: ApiArticleTocItem[];
  };
  related: ApiArticleCard[];
};

type LocaleCase = {
  locale: 'uz' | 'ru' | 'en';
  listPath: string;
  articlePrefix: string;
  listTitle: string;
  filterLabel: string;
  allCategory: string;
  paidServiceAction: string;
  tocTitle: string;
  copyLink: string;
  linkCopied: string;
  topicPracticeBtn: string;
  readingMinutesSuffix: string;
};

const LOCALE_CASES: readonly LocaleCase[] = [
  {
    locale: 'uz',
    listPath: '/maqolalar',
    articlePrefix: '/maqolalar',
    listTitle: 'Maqolalar',
    filterLabel: 'Boʻlim boʻyicha saralash',
    allCategory: 'Barchasi',
    paidServiceAction: 'Telegramda yozish',
    tocTitle: 'Mundarija',
    copyLink: 'Havolani nusxalash',
    linkCopied: 'Havola nusxalandi',
    topicPracticeBtn: 'Mavzu boʻyicha test',
    readingMinutesSuffix: 'daqiqa',
  },
  {
    locale: 'ru',
    listPath: '/ru/maqolalar',
    articlePrefix: '/ru/maqolalar',
    listTitle: 'Статьи',
    filterLabel: 'Фильтр по рубрикам',
    allCategory: 'Все',
    paidServiceAction: 'Написать в Telegram',
    tocTitle: 'Содержание',
    copyLink: 'Скопировать ссылку',
    linkCopied: 'Ссылка скопирована',
    topicPracticeBtn: 'Тест по теме',
    readingMinutesSuffix: 'мин',
  },
  {
    locale: 'en',
    listPath: '/en/maqolalar',
    articlePrefix: '/en/maqolalar',
    listTitle: 'Articles',
    filterLabel: 'Filter by category',
    allCategory: 'All',
    paidServiceAction: 'Message on Telegram',
    tocTitle: 'Contents',
    copyLink: 'Copy link',
    linkCopied: 'Link copied',
    topicPracticeBtn: 'Topic practice',
    readingMinutesSuffix: 'min',
  },
];

const UZ_CATEGORY_LABELS: Readonly<Record<CategoryKey, string>> = {
  'milliy-sertifikat': 'Milliy sertifikat',
  konstitutsiya: 'Konstitutsiya',
  'davlat-va-huquq-nazariyasi': 'Davlat va huquq nazariyasi',
  'fuqarolik-huquqi': 'Fuqarolik huquqi',
  'oila-huquqi': 'Oila huquqi',
  'mehnat-huquqi': 'Mehnat huquqi',
  'mamuriy-huquq': 'Maʼmuriy huquq',
  'jinoyat-huquqi': 'Jinoyat huquqi',
  'ekologiya-huquqi': 'Ekologiya huquqi',
  'xalqaro-huquq': 'Xalqaro huquq',
  'huquqiy-maslahat': 'Huquqiy maslahat',
};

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

function getViewportWidth(page: Page): number {
  const size = page.viewportSize();
  if (!size) {
    throw new Error('Viewport size is not set');
  }
  return size.width;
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

test.describe('Articles list and reader flows', () => {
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

  test('renders 3 seeded articles, 12 filter chips, Telegram link, persists ?kategoriya=, and shows empty state', async ({
    page,
    request,
  }) => {
    const apiRes = await request.get(`${E2E_API_ORIGIN}/api/articles?size=50&locale=uz`);
    expect(apiRes.status()).toBe(200);
    const { items } = (await apiRes.json()) as { items: ApiArticleCard[] };
    expect(items).toHaveLength(3);

    const populatedCategory = items[0]!.category;
    const expectedMatchingCount = items.filter(
      (item) => item.category === populatedCategory,
    ).length;
    const emptyCategory = ALL_CATEGORY_KEYS.find(
      (key) => !items.some((item) => item.category === key),
    );
    expect(emptyCategory).toBeDefined();

    await page.goto('/maqolalar', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1, name: 'Maqolalar' })).toBeVisible();
    await auditLayout(page);

    for (const article of items) {
      await expect(page.getByRole('heading', { name: article.title })).toBeVisible();
    }

    const filterGroup = page.getByRole('group', { name: 'Boʻlim boʻyicha saralash' });
    await expect(filterGroup.getByRole('button')).toHaveCount(12);
    const allChip = filterGroup.getByRole('button', { name: 'Barchasi', exact: true });
    await expect(allChip).toHaveAttribute('aria-pressed', 'true');

    for (const key of ALL_CATEGORY_KEYS) {
      await expect(
        filterGroup.getByRole('button', { name: UZ_CATEGORY_LABELS[key], exact: true }),
      ).toBeVisible();
    }

    const telegramLink = page.locator(`main a[href="${TELEGRAM_URL}"]`);
    await expect(telegramLink).toBeVisible();
    await expect(telegramLink).toHaveText('Telegramda yozish');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Maqolangizni saytda joylang' }),
    ).toBeVisible();

    await expect(
      page.locator('main').getByRole('button', {
        name: /yaratish|qoʻshish|yozish|create/i,
      }),
    ).toHaveCount(0);
    await expect(
      page.locator('main').getByRole('link', {
        name: /maqola yaratish|maqola qoʻshish|create article/i,
      }),
    ).toHaveCount(0);

    const populatedChip = filterGroup.getByRole('button', {
      name: UZ_CATEGORY_LABELS[populatedCategory],
      exact: true,
    });
    await populatedChip.click();
    await expect(page).toHaveURL(new RegExp(`/maqolalar\\?kategoriya=${populatedCategory}$`));
    await expect(populatedChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('main article, main a[href^="/maqolalar/"]')).toHaveCount(
      expectedMatchingCount,
    );

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(new RegExp(`/maqolalar\\?kategoriya=${populatedCategory}$`));
    await expect(populatedChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('main a[href^="/maqolalar/"]')).toHaveCount(expectedMatchingCount);

    const emptyChip = filterGroup.getByRole('button', {
      name: UZ_CATEGORY_LABELS[emptyCategory!],
      exact: true,
    });
    await emptyChip.dblclick();
    await expect(page).toHaveURL(new RegExp(`/maqolalar\\?kategoriya=${emptyCategory}$`));
    await expect(emptyChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Bu boʻlimda hozircha maqolalar yoʻq.')).toBeVisible();

    const resetLink = page.locator('main').getByRole('link', { name: 'Barcha maqolalar' });
    await expect(resetLink).toBeVisible();
    await resetLink.click();
    await expect(page).toHaveURL(/\/maqolalar$/);
    await expect(allChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('main a[href^="/maqolalar/"]')).toHaveCount(3);

    await page.goto('/maqolalar?kategoriya=not-a-valid-category', { waitUntil: 'networkidle' });
    await expect(allChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('main a[href^="/maqolalar/"]')).toHaveCount(3);
  });

  test('renders article reader, SEO meta, JSON-LD, responsive TOC, copy-link, and starts guest practice attempt', async ({
    page,
    context,
    request,
  }) => {
    const width = getViewportWidth(page);

    const listRes = await request.get(`${E2E_API_ORIGIN}/api/articles?size=50&locale=uz`);
    expect(listRes.status()).toBe(200);
    const { items } = (await listRes.json()) as { items: ApiArticleCard[] };
    expect(items.length).toBeGreaterThan(0);

    let chosenDetail: ApiArticleDetailResponse | null = null;
    for (const item of items) {
      const detailRes = await request.get(`${E2E_API_ORIGIN}/api/articles/${item.slug}?locale=uz`);
      expect(detailRes.status()).toBe(200);
      const detail = (await detailRes.json()) as ApiArticleDetailResponse;
      if (detail.article.toc.length > 0) {
        chosenDetail = detail;
        break;
      }
      chosenDetail ??= detail;
    }

    expect(chosenDetail).not.toBeNull();
    const { article } = chosenDetail!;

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`/maqolalar/${article.slug}`, { waitUntil: 'networkidle' });
    await auditLayout(page);

    await expect(page.getByRole('heading', { level: 1, name: article.title })).toBeVisible();

    const articleEl = page.locator('main article');
    await expect(articleEl).toBeVisible();
    await expect(articleEl).toContainText(article.authorName);
    await expect(articleEl.locator('time')).toHaveText(/^\d{2}\.\d{2}\.\d{4}$/);
    await expect(articleEl).toContainText(`${article.readingMinutes} daqiqa`);

    const articleBox = await articleEl.boundingBox();
    expect(articleBox).not.toBeNull();
    expect(articleBox!.width).toBeLessThanOrEqual(720.5);

    await expect(page.locator('main')).not.toContainText('8600');
    await expect(
      page.locator('main').getByRole('button', { name: /html|yuklash|download/i }),
    ).toHaveCount(0);
    await expect(
      page.locator('main').getByRole('link', { name: /html|yuklash|download/i }),
    ).toHaveCount(0);

    const tocNav = page.getByRole('navigation', { name: 'Mundarija' });
    if (article.toc.length > 0) {
      if (width >= 1024) {
        await expect(tocNav).toBeVisible();
        await expect(tocNav.getByRole('link', { name: article.toc[0]!.text })).toBeVisible();
      } else {
        await expect(tocNav).toBeHidden();
      }
    }

    const seoAudit = await page.evaluate(() => {
      const getMeta = (name: string) =>
        document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? null;

      const jsonLdTexts = [...document.querySelectorAll('script[type="application/ld+json"]')].map(
        (el) => el.textContent ?? '',
      );

      return {
        citationTitle: getMeta('citation_title'),
        citationAuthor: getMeta('citation_author'),
        citationPublicationDate: getMeta('citation_publication_date'),
        citationJournalTitle: getMeta('citation_journal_title'),
        citationLanguage: getMeta('citation_language'),
        jsonLdTexts,
      };
    });

    expect(seoAudit.citationTitle).toBe(article.title);
    expect(seoAudit.citationAuthor).toBe(article.authorName);
    expect(seoAudit.citationPublicationDate).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
    expect(seoAudit.citationJournalTitle).toBe('MyHuquqPro.uz');
    expect(seoAudit.citationLanguage).toBe(article.contentLocale);

    expect(seoAudit.jsonLdTexts.length).toBeGreaterThanOrEqual(1);
    const parsedGraphs = seoAudit.jsonLdTexts.flatMap((raw) => {
      const parsed = JSON.parse(raw) as {
        '@type'?: string;
        '@graph'?: Array<Record<string, unknown>>;
      };
      return Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
    });
    const scholarlyArticle = parsedGraphs.find((node) => node['@type'] === 'ScholarlyArticle');
    const breadcrumbList = parsedGraphs.find((node) => node['@type'] === 'BreadcrumbList');
    expect(scholarlyArticle).toBeDefined();
    expect(scholarlyArticle?.['headline']).toBe(article.title);
    expect(breadcrumbList).toBeDefined();
    expect(Array.isArray(breadcrumbList?.['itemListElement'])).toBe(true);
    expect((breadcrumbList?.['itemListElement'] as unknown[]).length).toBe(3);

    const copyButton = page.getByRole('button', { name: 'Havolani nusxalash' });
    await expect(copyButton).toBeVisible();
    await copyButton.click();
    await expect(page.getByRole('button', { name: 'Havola nusxalandi' })).toBeVisible();

    const copiedText = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedText).toBe(`${CANONICAL_ORIGIN}/maqolalar/${article.slug}`);

    const materials = page.getByRole('region', { name: 'Tayyorlov materiallari' });
    await expect(materials.getByRole('heading', { level: 3 })).toHaveCount(3);
    await materials.getByRole('button', { name: 'Buyurtma berish' }).first().click();
    const orderDialog = page.getByRole('dialog');
    await expect(orderDialog).toBeVisible();
    await orderDialog.getByRole('button', { name: 'Yopish' }).first().click();
    await expect(orderDialog).toBeHidden();

    const practiceButton = page.getByRole('button', { name: 'Mavzu boʻyicha test' });
    await expect(practiceButton).toBeVisible();

    const [attemptResponse] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/attempts') && res.request().method() === 'POST',
      ),
      practiceButton.click(),
    ]);
    expect(attemptResponse.status()).toBe(201);
    await expect(page).toHaveURL(/\/test\/[^/?#]+$/);
    await expect(page.getByRole('button', { name: 'Testni yakunlash' })).toBeVisible();

    await page.goBack({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(new RegExp(`/maqolalar/${article.slug}$`));
    await expect(page.getByRole('heading', { level: 1, name: article.title })).toBeVisible();
  });

  test('returns 404 for an unknown article slug', async ({ page }) => {
    allowIntentional404Path = '/maqolalar/nonexistent-slug';
    const response = await page.goto('/maqolalar/nonexistent-slug', { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Sahifa topilmadi' })).toBeVisible();
  });

  for (const localeCase of LOCALE_CASES) {
    test(`renders list and reader cleanly in ${localeCase.locale} with light theme and zero overflow`, async ({
      page,
      request,
    }) => {
      const width = getViewportWidth(page);
      const apiRes = await request.get(
        `${E2E_API_ORIGIN}/api/articles?size=50&locale=${localeCase.locale}`,
      );
      expect(apiRes.status()).toBe(200);
      const { items } = (await apiRes.json()) as { items: ApiArticleCard[] };
      expect(items).toHaveLength(3);

      await page.goto(localeCase.listPath, { waitUntil: 'networkidle' });
      await expect(page.locator('html')).toHaveAttribute('lang', localeCase.locale);
      await expect(
        page.getByRole('heading', { level: 1, name: localeCase.listTitle }),
      ).toBeVisible();

      const filterGroup = page.getByRole('group', { name: localeCase.filterLabel });
      await expect(filterGroup.getByRole('button')).toHaveCount(12);
      await expect(
        filterGroup.getByRole('button', { name: localeCase.allCategory, exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator(`main a[href="${TELEGRAM_URL}"]`)).toHaveText(
        localeCase.paidServiceAction,
      );
      await auditLayout(page);

      const firstSlug = items[0]!.slug;
      await page.goto(`${localeCase.articlePrefix}/${firstSlug}`, { waitUntil: 'networkidle' });
      await expect(page.locator('html')).toHaveAttribute('lang', localeCase.locale);
      await expect(page.locator('main article')).toContainText(localeCase.readingMinutesSuffix);
      await expect(page.locator('main')).not.toContainText('8600');
      await expect(page.getByRole('button', { name: localeCase.copyLink })).toBeVisible();
      await expect(page.getByRole('button', { name: localeCase.topicPracticeBtn })).toBeVisible();

      const tocNav = page.getByRole('navigation', { name: localeCase.tocTitle });
      if ((await tocNav.count()) > 0) {
        if (width >= 1024) {
          await expect(tocNav).toBeVisible();
        } else {
          await expect(tocNav).toBeHidden();
        }
      }

      await auditLayout(page);
    });
  }
});
