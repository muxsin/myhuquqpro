import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

const E2E_API_ORIGIN = 'http://127.0.0.1:4000';
const APP_ORIGIN = 'http://localhost:3000';
const OWNER_EMAIL = process.env['OWNER_EMAIL'] ?? 'e2e-owner@example.com';
const OWNER_PASSWORD = process.env['OWNER_PASSWORD'] ?? 'E2eOwnerPass123!';
const REGULAR_EMAIL = 'user@example.uz';
const PRO_EMAIL = 'pro@example.uz';
const DEV_PASSWORD = 'DevPassword123!';

type LocaleHomeCase = {
  locale: 'uz' | 'ru' | 'en';
  path: string;
  title: string;
  demoButton: string;
  examButton: string;
  topicsValue: string;
  topicGridTitle: string;
  searchTitle: string;
  dtmTitle: string;
  sectionsTitle: string;
  faqTitle: string;
  leaderboardTitle: string;
  leaderboardEmpty: string;
  materialsTitle: string;
  articlesTitle: string;
  devHref: string;
};

const LOCALE_CASES: readonly LocaleHomeCase[] = [
  {
    locale: 'uz',
    path: '/',
    title: 'Huquqshunoslik milliy sertifikatiga tayyorlaning',
    demoButton: 'Darajamni aniqlash',
    examButton: 'Milliy sertifikat imtihoni',
    topicsValue: '12 ta mavzu',
    topicGridTitle: 'Huquq mavzulari',
    searchTitle: 'Sayt boʻyicha qidiruv',
    dtmTitle: 'DTM ball kalkulyatori',
    sectionsTitle: 'Platforma boʻlimlari',
    faqTitle: 'Koʻp soʻraladigan savollar',
    leaderboardTitle: 'Respublika reytingi',
    leaderboardEmpty: 'Reytingda hali natijalar yoʻq.',
    materialsTitle: 'Tayyorlov materiallari',
    articlesTitle: 'Soʻnggi maqolalar',
    devHref: '/dev',
  },
  {
    locale: 'ru',
    path: '/ru',
    title: 'Подготовьтесь к национальному сертификату по праву',
    demoButton: 'Узнать мой уровень',
    examButton: 'Экзамен на сертификат',
    topicsValue: '12 тем',
    topicGridTitle: 'Темы права',
    searchTitle: 'Поиск по сайту',
    dtmTitle: 'Калькулятор баллов ДТМ',
    sectionsTitle: 'Разделы платформы',
    faqTitle: 'Частые вопросы',
    leaderboardTitle: 'Рейтинг республики',
    leaderboardEmpty: 'В рейтинге пока нет результатов.',
    materialsTitle: 'Материалы для подготовки',
    articlesTitle: 'Новые статьи',
    devHref: '/ru/dev',
  },
  {
    locale: 'en',
    path: '/en',
    title: 'Prepare for the national certificate in law',
    demoButton: 'Check my level',
    examButton: 'Certificate exam',
    topicsValue: '12 topics',
    topicGridTitle: 'Law topics',
    searchTitle: 'Search site',
    dtmTitle: 'DTM score calculator',
    sectionsTitle: 'Platform sections',
    faqTitle: 'Frequently asked questions',
    leaderboardTitle: 'Leaderboard',
    leaderboardEmpty: 'No results on the leaderboard yet.',
    materialsTitle: 'Study materials',
    articlesTitle: 'Latest articles',
    devHref: '/en/dev',
  },
];

type ApiTopic = {
  id: string;
  sort: number;
  name: { uz: string; ru?: string; en?: string };
};

type SearchApiResponse = {
  questions: Array<{ id: string; topicId: string; title: string; link: string }>;
  cheatsheet: Array<{ id: string; title: string; rule: string; link: string }>;
  laws: Array<{ id: string; number: string; title: string; link: string }>;
  articles: Array<{ id: string; slug: string; title: string; summary: string; link: string }>;
  terms: Array<{ id: string; title: string; translation: string; category: string; link: string }>;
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

test.describe('Home and site chrome', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];
  let failedRequests: string[] = [];
  let weatherRequests: string[] = [];
  let allowSearch500 = false;

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];
    failedRequests = [];
    weatherRequests = [];
    allowSearch500 = false;

    page.on('request', (request) => {
      if (request.url().includes('api.open-meteo.com')) {
        weatherRequests.push(request.url());
      }
    });

    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      if (isExpectedGuestSession401(message)) return;
      if (
        allowSearch500 &&
        message.text().includes('500') &&
        message.location().url.includes('/api/search')
      ) {
        return;
      }
      consoleErrors.push(`${message.text()} (${message.location().url})`);
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    page.on('response', (response) => {
      const status = response.status();
      if (status < 400) return;
      if (status === 401 && isExpectedGuestAuthPath(response.url())) return;
      if (allowSearch500 && status === 500 && new URL(response.url()).pathname === '/api/search')
        return;
      failedRequests.push(`${status} ${response.url()}`);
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
    expect(failedRequests, 'Expected zero unexpected failed network requests').toEqual([]);
    expect(weatherRequests, 'Expected zero requests to api.open-meteo.com').toEqual([]);
  });

  for (const item of LOCALE_CASES) {
    test(`renders home sections and footer cleanly in ${item.locale}`, async ({ page }) => {
      await page.goto(item.path, { waitUntil: 'networkidle' });

      await expect(page.locator('html')).toHaveAttribute('lang', item.locale);
      await expect(page.getByRole('heading', { level: 1, name: item.title })).toBeInViewport();
      await expect(page.getByRole('table')).toBeVisible();
      await expect(page.getByRole('button', { name: item.demoButton })).toBeInViewport();
      await expect(page.getByRole('button', { name: item.examButton })).toBeVisible();
      await expect(page.getByText(item.topicsValue)).toBeVisible();
      await expect(
        page.getByRole('heading', { level: 2, name: item.topicGridTitle }),
      ).toBeVisible();
      await expect(page.getByText(item.searchTitle, { exact: true })).toBeVisible();
      await expect(page.getByText(item.dtmTitle, { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: item.sectionsTitle })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: item.faqTitle })).toBeVisible();
      await expect(
        page.getByText(item.leaderboardTitle).or(page.getByText(item.leaderboardEmpty)),
      ).toBeVisible();

      await auditLayout(page);

      if (getViewportWidth(page) >= 768) {
        const fontSize = (element: Element) => parseFloat(getComputedStyle(element).fontSize);
        expect(await page.getByRole('heading', { level: 1 }).evaluate(fontSize)).toBeGreaterThan(
          await page.getByRole('heading', { level: 2 }).first().evaluate(fontSize),
        );
      }

      const bodyText = await page.evaluate(() => document.body.innerText);
      expect(bodyText).not.toMatch(/HUQUQ2026|PRO2026|\bSERTIFIKAT\b/);
      expect(bodyText).not.toMatch(/Ekspertlar/i);
      const materials = page.getByRole('region', { name: item.materialsTitle });
      await expect(materials.getByRole('heading', { level: 3 })).toHaveCount(4);
      const articles = page.getByRole('region', { name: item.articlesTitle });
      await expect(articles.locator('article, a[href*="/maqolalar/"]')).toHaveCount(3);
      await expect(articles.locator('a[href="https://t.me/Nodirbek_Jalilov"]')).toBeVisible();

      const sectionTitles = await page.getByRole('heading', { level: 2 }).allTextContents();
      const order = [item.materialsTitle, item.topicGridTitle, item.articlesTitle].map((title) =>
        sectionTitles.indexOf(title),
      );
      expect(order[0]).toBeGreaterThanOrEqual(0);
      expect([...order].sort((left, right) => left - right)).toEqual(order);

      expect(await page.locator('time').count()).toBe(await articles.locator('time').count());

      const footer = page.getByRole('contentinfo');
      await expect(
        footer.locator('a[href="https://instagram.com/lex_line24"]').first(),
      ).toBeVisible();
      await expect(footer.locator(`a[href="${item.devHref}"]`)).toBeVisible();
      await expect(footer.getByRole('button').first()).toBeVisible();
    });
  }

  test('home hero: exam opens ProLock without promo codes, level check creates a 30 minute demo', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const timerSelect = page.getByRole('combobox', { name: 'Vaqt chegarasi' });
    await expect(timerSelect).toHaveText('30 daqiqa');

    await page.getByRole('button', { name: 'Milliy sertifikat imtihoni', exact: true }).click();
    const proDialog = page.getByRole('dialog');
    await expect(proDialog).toBeVisible();
    await expect(proDialog.getByText('PRO obuna')).toBeVisible();
    await expect(proDialog.getByText('PRO imkoniyatlari')).toBeVisible();
    const dialogText = await proDialog.innerText();
    expect(dialogText).not.toMatch(/HUQUQ2026|PRO2026|\bSERTIFIKAT\b/);

    await proDialog.getByRole('button', { name: 'Yopish' }).first().click();
    await expect(proDialog).toBeHidden();

    const attemptRequestPromise = page.waitForRequest(
      (req) => req.method() === 'POST' && new URL(req.url()).pathname === '/api/attempts',
    );
    const attemptResponsePromise = page.waitForResponse(
      (res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/attempts',
    );

    await page.getByRole('button', { name: 'Darajamni aniqlash' }).click();

    const attemptReq = await attemptRequestPromise;
    expect(attemptReq.postDataJSON()).toEqual({ kind: 'demo', timerMinutes: 30 });

    const attemptRes = await attemptResponsePromise;
    expect(attemptRes.status()).toBe(201);
    const created = (await attemptRes.json()) as { id: string };
    await expect(page).toHaveURL(new RegExp(`/test/${created.id}$`));
  });

  test('quick stats hides personal stats for guests and topic grid renders 12 topic cards', async ({
    page,
    request,
  }) => {
    const topicsRes = await request.get(`${E2E_API_ORIGIN}/api/topics`);
    expect(topicsRes.status()).toBe(200);
    const { topics } = (await topicsRes.json()) as { topics: ApiTopic[] };
    expect(topics).toHaveLength(12);

    await page.goto('/', { waitUntil: 'networkidle' });

    const quickStats = page.getByRole('region', { name: 'Tezkor koʻrsatkichlar' });
    await expect(quickStats.getByText('12 ta mavzu')).toBeVisible();
    await expect(
      quickStats.getByText('Natijalaringiz va reytingni saqlash uchun tizimga kiring.'),
    ).toBeVisible();
    await expect(quickStats.getByText('Urinishlar', { exact: true })).toHaveCount(0);
    await expect(quickStats.getByText('Eng yaxshi natija', { exact: true })).toHaveCount(0);
    await expect(quickStats.getByText('Obuna', { exact: true })).toHaveCount(0);

    await expect(page.getByRole('button', { name: 'Mashq' })).toHaveCount(12);
    await expect(page.getByRole('link', { name: 'Batafsil' })).toHaveCount(12);
    for (const topic of topics) {
      await expect(page.getByText(topic.name.uz, { exact: true }).first()).toBeVisible();
    }
  });

  test('global search: typing "mehnat" and loading /?q=mehnat renders grouped hits with working links', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const searchbox = page.getByRole('searchbox', { name: 'Sayt boʻyicha qidirish' });
    const searchResponsePromise = page.waitForResponse(
      (res) => new URL(res.url()).pathname === '/api/search' && res.status() === 200,
    );
    await searchbox.fill('mehnat');

    const searchResponse = await searchResponsePromise;
    const payload = (await searchResponse.json()) as SearchApiResponse;
    expect(payload.questions.length).toBeLessThanOrEqual(5);
    expect(payload.cheatsheet.length).toBeLessThanOrEqual(4);
    expect(payload.laws.length).toBeLessThanOrEqual(4);
    expect(payload.articles.length).toBeLessThanOrEqual(3);
    expect(payload.terms.length).toBeLessThanOrEqual(4);

    const totalHits =
      payload.questions.length +
      payload.cheatsheet.length +
      payload.laws.length +
      payload.articles.length +
      payload.terms.length;
    expect(totalHits).toBeGreaterThan(0);

    for (const q of payload.questions) {
      const keys = Object.keys(q);
      expect(keys).not.toContain('correctIndex');
      expect(keys).not.toContain('options');
      expect(keys).not.toContain('explanation');
      expect(keys).not.toContain('acceptedAnswers');
    }

    const searchSection = page
      .getByText('Sayt boʻyicha qidiruv', { exact: true })
      .locator('..')
      .locator('..');

    if (payload.questions.length > 0) {
      await expect(
        searchSection.getByRole('heading', { level: 3, name: 'Savollar' }),
      ).toBeVisible();
    }
    if (payload.cheatsheet.length > 0) {
      await expect(
        searchSection.getByRole('heading', { level: 3, name: 'Shpargalka' }),
      ).toBeVisible();
    }
    if (payload.laws.length > 0) {
      await expect(
        searchSection.getByRole('heading', { level: 3, name: 'Qonunlar' }),
      ).toBeVisible();
    }
    if (payload.articles.length > 0) {
      await expect(
        searchSection.getByRole('heading', { level: 3, name: 'Maqolalar' }),
      ).toBeVisible();
    }
    if (payload.terms.length > 0) {
      await expect(
        searchSection.getByRole('heading', { level: 3, name: 'Legal English' }),
      ).toBeVisible();
    }

    const queryUrlSearchPromise = page.waitForResponse(
      (res) => new URL(res.url()).pathname === '/api/search' && res.status() === 200,
    );
    await page.goto('/?q=mehnat', { waitUntil: 'networkidle' });
    await queryUrlSearchPromise;

    await expect(page.getByRole('searchbox', { name: 'Sayt boʻyicha qidirish' })).toHaveValue(
      'mehnat',
    );

    const firstHit =
      payload.questions[0] ??
      payload.cheatsheet[0] ??
      payload.laws[0] ??
      payload.articles[0] ??
      payload.terms[0];
    expect(firstHit).toBeDefined();

    const hitLink = page.locator(`a[href="${firstHit!.link}"]`).first();
    await expect(hitLink).toBeVisible();
    await hitLink.click();
    await expect(page).toHaveURL(new RegExp(firstHit!.link.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('dtm calculator calculates (A+, 63, 33) -> 189.0 and clamps (C, 70, -5) -> 114.0', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const gradeSelect = page.getByRole('combobox', {
      name: 'Huquqshunoslik (milliy sertifikat darajasi)',
    });
    const secondInput = page.getByLabel('Ikkinchi fan bali');
    const mandatoryInput = page.getByLabel('Majburiy fanlar (3 ta fan jami)');

    await expect(gradeSelect).toHaveText('A+ (93)');
    await secondInput.fill('63');
    await mandatoryInput.fill('33');
    await expect(page.getByText('189.0', { exact: false }).first()).toBeVisible();

    await gradeSelect.click();
    await page.getByRole('option', { name: 'C (51)' }).click();
    await secondInput.fill('70');
    await mandatoryInput.fill('-5');
    await expect(page.getByText('114.0', { exact: false }).first()).toBeVisible();
  });

  test('leaderboard shows real state on / and EmptyState when /api/leaderboard returns empty', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(
      page.getByText('Respublika reytingi').or(page.getByText('Reytingda hali natijalar yoʻq.')),
    ).toBeVisible();

    await page.route('**/api/leaderboard*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], myPlace: null }),
      });
    });

    await page.goto('/testlar', { waitUntil: 'networkidle' });
    await expect(page.getByText('Reytingda hali natijalar yoʻq.')).toBeVisible();
    await expect(page.getByText('Birinchi testingizni yeching.')).toBeVisible();
    await expect(page.getByText('Respublika reytingi')).toHaveCount(0);
  });

  test('faq renders 4 expandable items and FAQPage JSON-LD with 4 Question entries', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const faqHeading = page.getByRole('heading', { level: 2, name: 'Koʻp soʻraladigan savollar' });
    const faqSection = faqHeading.locator('..');
    const details = faqSection.locator('details');
    await expect(details).toHaveCount(4);

    await details.first().locator('summary').click();
    await expect(details.first()).toHaveAttribute('open', '');
    await expect(details.first().locator('p')).toBeVisible();

    const jsonLdScripts = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const parsedDocs = jsonLdScripts.map(
      (raw) =>
        JSON.parse(raw) as {
          '@type'?: string;
          mainEntity?: Array<{
            '@type'?: string;
            name?: string;
            acceptedAnswer?: { '@type'?: string; text?: string };
          }>;
        },
    );
    const faqDoc = parsedDocs.find((doc) => doc['@type'] === 'FAQPage');
    expect(faqDoc).toBeDefined();
    expect(faqDoc?.mainEntity).toHaveLength(4);
    for (const entry of faqDoc!.mainEntity!) {
      expect(entry['@type']).toBe('Question');
      expect(entry.name?.trim().length).toBeGreaterThan(0);
      expect(entry.acceptedAnswer?.['@type']).toBe('Answer');
      expect(entry.acceptedAnswer?.text?.trim().length).toBeGreaterThan(0);
    }
  });

  test('ticker renders, pauses via button, and disables animation under reduced motion', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const region = page.getByRole('region', { name: 'Yangiliklar tasmasi' });
    await expect(region).toBeVisible();
    await expect(region.locator('img')).toHaveCount(0);
    await expect(region.locator('a[href^="javascript:"]')).toHaveCount(0);

    const track = region.locator('.ticker-track');
    await expect(track).toHaveAttribute('data-paused', 'false');

    await region.getByRole('button', { name: 'Tasmani toʻxtatish' }).click();
    await expect(track).toHaveAttribute('data-paused', 'true');

    await region.getByRole('button', { name: 'Tasmani davom ettirish' }).click();
    await expect(track).toHaveAttribute('data-paused', 'false');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reducedStyles = await page.evaluate(() => {
      const trackEl = document.querySelector('.ticker-track');
      const dupEl = document.querySelector('.ticker-duplicate');
      return {
        animationName: trackEl ? getComputedStyle(trackEl).animationName : null,
        duplicateDisplay: dupEl ? getComputedStyle(dupEl).display : null,
      };
    });
    expect(reducedStyles.animationName).toBe('none');
    expect(reducedStyles.duplicateDisplay).toBe('none');
  });

  test('help button links to Telegram, avoids MobileTabBar at 390, and hides on /admin and /dev', async ({
    page,
  }) => {
    const width = getViewportWidth(page);
    await page.goto('/', { waitUntil: 'networkidle' });

    const helpLink = page.getByRole('link', { name: 'Huquqiy yordam' });
    await expect(helpLink).toBeVisible();
    await expect(helpLink).toHaveAttribute('href', 'https://t.me/Nodirbek_Jalilov');

    if (width < 768) {
      const helpBox = await helpLink.boundingBox();
      const tabBarBox = await page
        .getByRole('navigation', { name: 'Mobil navigatsiya' })
        .boundingBox();
      expect(helpBox).not.toBeNull();
      expect(tabBarBox).not.toBeNull();
      expect(helpBox!.y + helpBox!.height).toBeLessThanOrEqual(tabBarBox!.y);
    }

    const loginRes = await page.request.post('/api/auth/login', {
      headers: { Origin: APP_ORIGIN },
      data: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);

    await page.goto('/admin', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/admin\/users/);
    await expect(page.getByRole('link', { name: 'Huquqiy yordam' })).toHaveCount(0);

    await page.route('https://www.muxsinjon.uz/dev', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><body>ok</body></html>',
      }),
    );
    await page.goto('/dev', { waitUntil: 'networkidle' });
    await expect(page.getByRole('link', { name: 'Huquqiy yordam' })).toHaveCount(0);
  });

  test('server HTML shows the hero heading and level check without JavaScript', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: test.info().project.use.viewport ?? null,
    });
    const page = await context.newPage();
    await page.goto(APP_ORIGIN);

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Huquqshunoslik milliy sertifikatiga tayyorlaning',
      }),
    ).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Darajamni aniqlash' })).toBeInViewport();

    await context.close();
  });

  test('footer copies donate card number to clipboard', async ({ page }) => {
    await page.addInitScript(() => {
      const copied: string[] = [];
      Object.defineProperty(window, '__e2eCopied', {
        configurable: true,
        value: copied,
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            copied.push(text);
          },
        },
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    const footer = page.getByRole('contentinfo');
    await footer.getByRole('button', { name: 'Kartani nusxalash' }).click();
    await expect(footer.getByRole('button', { name: 'Nusxalandi' })).toBeVisible();

    const copied = await page.evaluate(
      () => (window as unknown as { __e2eCopied: string[] }).__e2eCopied,
    );
    expect(copied).toEqual(['8600 3329 8588 3945']);
  });

  test('signed-in regular and PRO states: header chips, quick stats, ProLock, and PRO exam start', async ({
    page,
  }) => {
    const width = getViewportWidth(page);

    const userLogin = await page.request.post('/api/auth/login', {
      headers: { Origin: APP_ORIGIN },
      data: { email: REGULAR_EMAIL, password: DEV_PASSWORD },
    });
    expect(userLogin.status()).toBe(200);

    await page.goto('/', { waitUntil: 'networkidle' });

    const quickStats = page.getByRole('region', { name: 'Tezkor koʻrsatkichlar' });
    await expect(quickStats.getByText('Urinishlar', { exact: true })).toBeVisible();
    await expect(quickStats.getByText('Eng yaxshi natija', { exact: true })).toBeVisible();
    await expect(quickStats.getByRole('link', { name: 'Bepul' })).toBeVisible();

    if (width >= 1024) {
      await expect(page.locator('header').getByRole('link', { name: 'Bepul' })).toBeVisible();
    }

    await page.getByRole('button', { name: 'Milliy sertifikat imtihoni', exact: true }).click();
    await expect(page.getByRole('dialog').getByText('PRO obuna')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Yopish' }).first().click();

    await page.request.post('/api/auth/logout', { headers: { Origin: APP_ORIGIN } });
    const proLogin = await page.request.post('/api/auth/login', {
      headers: { Origin: APP_ORIGIN },
      data: { email: PRO_EMAIL, password: DEV_PASSWORD },
    });
    expect(proLogin.status()).toBe(200);

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(quickStats.getByRole('link', { name: 'PRO', exact: true })).toBeVisible();
    if (width >= 1024) {
      await expect(
        page.locator('header').getByRole('link', { name: 'PRO', exact: true }),
      ).toBeVisible();
    }

    await page.getByRole('link', { name: 'Milliy sertifikat imtihoni', exact: true }).click();
    await expect(page).toHaveURL(/\/imtihon$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('double-clicking demo start sends only one attempt request', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    let attemptPosts = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/attempts') {
        attemptPosts += 1;
      }
    });

    await page.getByRole('button', { name: 'Darajamni aniqlash' }).dblclick();
    await expect(page).toHaveURL(/\/test\/[0-9a-f-]+$/);
    expect(attemptPosts).toBe(1);
  });

  test('global search handles empty hits, literal wildcards, and error retry recovery', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const searchbox = page.getByRole('searchbox', { name: 'Sayt boʻyicha qidirish' });

    const wildcardResPromise = page.waitForResponse(
      (res) => new URL(res.url()).pathname === '/api/search' && res.status() === 200,
    );
    await searchbox.fill('%_%_');
    await wildcardResPromise;
    await expect(page.getByText('Hech narsa topilmadi')).toBeVisible();

    allowSearch500 = true;
    let shouldFailSearch = true;
    await page.route('**/api/search*', async (route) => {
      if (shouldFailSearch) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Failed' } }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: 'Mehnat', exact: true }).click();
    await expect(page.getByText('Qidirib boʻlmadi')).toBeVisible({ timeout: 10_000 });

    shouldFailSearch = false;
    await page.getByRole('button', { name: 'Qayta urinish' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Savollar' })).toBeVisible();
  });
});
