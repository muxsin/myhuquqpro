import { expect, test, type ConsoleMessage } from '@playwright/test';

const OWNER_SITE_URL = 'https://www.muxsinjon.uz';
const DEV_FRAME_URL = 'https://www.muxsinjon.uz/dev';

type DevLocaleCase = {
  locale: 'uz' | 'ru' | 'en';
  path: string;
  homePath: string;
  barLabel: string;
  role: string;
  openNewTab: string;
  loadingLabel: string;
  mobileNavLabel: string;
  helpLabel: string;
  tickerLabel: string;
  developedBy: string;
};

const DEV_LOCALE_CASES: readonly DevLocaleCase[] = [
  {
    locale: 'uz',
    path: '/dev',
    homePath: '/',
    barLabel: 'Loyiha egasi maʼlumoti',
    role: 'Loyiha egasi va dasturchi',
    openNewTab: 'Yangi oynada ochish',
    loadingLabel: 'Sahifa yuklanmoqda',
    mobileNavLabel: 'Mobil navigatsiya',
    helpLabel: 'Huquqiy yordam',
    tickerLabel: 'Yangiliklar tasmasi',
    developedBy: 'Muxsinjon tomonidan ishlab chiqilgan',
  },
  {
    locale: 'ru',
    path: '/ru/dev',
    homePath: '/ru',
    barLabel: 'Информация о владельце',
    role: 'Владелец и разработчик',
    openNewTab: 'Открыть в новой вкладке',
    loadingLabel: 'Страница загружается',
    mobileNavLabel: 'Мобильная навигация',
    helpLabel: 'Юридическая помощь',
    tickerLabel: 'Лента новостей',
    developedBy: 'Разработано Muxsinjon',
  },
  {
    locale: 'en',
    path: '/en/dev',
    homePath: '/en',
    barLabel: 'Owner information',
    role: 'Owner and software engineer',
    openNewTab: 'Open in a new tab',
    loadingLabel: 'Loading page',
    mobileNavLabel: 'Mobile navigation',
    helpLabel: 'Legal help',
    tickerLabel: 'News ticker',
    developedBy: 'Developed by Muxsinjon',
  },
];

function isOurOrigin(rawUrl: string): boolean {
  try {
    const { hostname } = new URL(rawUrl);
    return hostname === '127.0.0.1' || hostname === 'localhost';
  } catch {
    return false;
  }
}

function isExpectedGuestAuthPath(rawUrl: string): boolean {
  try {
    const { pathname } = new URL(rawUrl);
    return pathname === '/api/auth/me' || pathname === '/api/auth/refresh';
  } catch {
    return false;
  }
}

function isExpectedGuestSession401(message: ConsoleMessage): boolean {
  return message.text().includes('401') && isExpectedGuestAuthPath(message.location().url);
}

function isBlockedDevFrameUrl(rawUrl: string): boolean {
  return rawUrl.startsWith(OWNER_SITE_URL);
}

function extractFrameSrcDirective(cspHeader: string | undefined): string {
  if (!cspHeader) {
    return '';
  }
  const directive = cspHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('frame-src '));
  return directive ?? '';
}

test.describe('Dev page', () => {
  let consoleErrors: string[] = [];
  let pageErrors: string[] = [];
  let failedRequests: string[] = [];
  let allowBlockedDevFrame = false;

  test.beforeEach(({ page }) => {
    consoleErrors = [];
    pageErrors = [];
    failedRequests = [];
    allowBlockedDevFrame = false;

    page.on('console', (message) => {
      if (message.type() !== 'error') {
        return;
      }
      if (isExpectedGuestSession401(message)) {
        return;
      }
      if (allowBlockedDevFrame && isBlockedDevFrameUrl(message.location().url)) {
        return;
      }
      consoleErrors.push(`${message.text()} (${message.location().url})`);
    });

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    page.on('response', (response) => {
      const status = response.status();
      if (status >= 500) {
        failedRequests.push(`${status} ${response.url()}`);
        return;
      }
      if (
        status >= 400 &&
        isOurOrigin(response.url()) &&
        !(status === 401 && isExpectedGuestAuthPath(response.url()))
      ) {
        failedRequests.push(`${status} ${response.url()}`);
      }
    });

    page.on('requestfailed', (request) => {
      if (allowBlockedDevFrame && isBlockedDevFrameUrl(request.url())) {
        return;
      }
      if (isOurOrigin(request.url()) || !allowBlockedDevFrame) {
        failedRequests.push(`FAILED ${request.url()}`);
      }
    });
  });

  test.afterEach(() => {
    expect(consoleErrors, 'Expected zero console errors').toEqual([]);
    expect(pageErrors, 'Expected zero page errors').toEqual([]);
    expect(failedRequests, 'Expected zero failed requests').toEqual([]);
  });

  test('renders owner bar, full-viewport frame, and zero public shell across uz, ru, en', async ({
    page,
  }) => {
    await page.route(DEV_FRAME_URL, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><body>ok</body></html>',
      });
    });

    for (const item of DEV_LOCALE_CASES) {
      await page.goto(item.path, { waitUntil: 'networkidle' });

      await expect(page.locator('html')).toHaveAttribute('lang', item.locale);

      const header = page.getByRole('banner', { name: item.barLabel });
      await expect(header).toBeVisible();
      const headerBox = await header.boundingBox();
      if (!headerBox) {
        throw new Error('Expected owner bar bounding box');
      }
      expect(Math.abs(headerBox.height - 48)).toBeLessThanOrEqual(1);

      const heading = header.getByRole('heading', {
        level: 1,
        name: `Muxsinjon · ${item.role}`,
      });
      await expect(heading).toBeVisible();

      const headingMetrics = await heading.evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect(headingMetrics.scrollWidth).toBeLessThanOrEqual(headingMetrics.clientWidth);

      const ownerName = heading.getByText('Muxsinjon', { exact: true });
      await expect(ownerName).toBeVisible();
      const ownerNameBox = await ownerName.boundingBox();
      if (!ownerNameBox) {
        throw new Error('Expected owner name bounding box');
      }
      const viewportSize = page.viewportSize();
      if (!viewportSize) {
        throw new Error('Expected viewport size');
      }
      expect(ownerNameBox.width).toBeGreaterThan(0);
      expect(ownerNameBox.height).toBeGreaterThan(0);
      expect(ownerNameBox.x).toBeGreaterThanOrEqual(0);
      expect(ownerNameBox.x + ownerNameBox.width).toBeLessThanOrEqual(viewportSize.width);
      expect(ownerNameBox.x).toBeGreaterThanOrEqual(headerBox.x);
      expect(ownerNameBox.x + ownerNameBox.width).toBeLessThanOrEqual(
        headerBox.x + headerBox.width,
      );
      expect(ownerNameBox.y).toBeGreaterThanOrEqual(headerBox.y);
      expect(ownerNameBox.y + ownerNameBox.height).toBeLessThanOrEqual(
        headerBox.y + headerBox.height,
      );
      const ownerNameMetrics = await ownerName.evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect(ownerNameMetrics.scrollWidth).toBeLessThanOrEqual(ownerNameMetrics.clientWidth);

      const ownerSiteLink = header.getByRole('link', { name: 'muxsinjon.uz' });
      await expect(ownerSiteLink).toBeVisible();
      await expect(ownerSiteLink).toHaveAttribute('href', OWNER_SITE_URL);
      await expect(ownerSiteLink).toHaveAttribute('target', '_blank');

      const openNewTabLink = header.getByRole('link', { name: item.openNewTab });
      await expect(openNewTabLink).toBeVisible();
      await expect(openNewTabLink).toHaveAttribute('href', DEV_FRAME_URL);
      await expect(openNewTabLink).toHaveAttribute('target', '_blank');

      await expect(page.getByRole('contentinfo')).toHaveCount(0);
      await expect(page.getByRole('navigation', { name: item.mobileNavLabel })).toHaveCount(0);
      await expect(page.getByRole('link', { name: item.helpLabel })).toHaveCount(0);
      await expect(page.getByRole('region', { name: item.tickerLabel })).toHaveCount(0);

      await expect(page.getByRole('status', { name: item.loadingLabel })).toBeHidden();

      const iframe = page.locator('iframe[title="Muxsinjon"]');
      await expect(iframe).toBeVisible();
      const frameBox = await iframe.boundingBox();
      if (!frameBox) {
        throw new Error('Expected iframe bounding box');
      }

      const layoutAudit = await page.evaluate(async () => {
        await document.fonts.ready;
        const bodyStyle = getComputedStyle(document.body);
        const loadedFamilies = [...document.fonts]
          .filter((font) => font.status === 'loaded')
          .map((font) => font.family);

        return {
          innerHeight: window.innerHeight,
          innerWidth: window.innerWidth,
          scrollHeight: document.documentElement.scrollHeight,
          scrollWidth: document.documentElement.scrollWidth,
          bodyBg: bodyStyle.backgroundColor,
          hasDarkClass:
            document.documentElement.classList.contains('dark') ||
            document.body.classList.contains('dark'),
          hasGeologica: loadedFamilies.some((family) => family.includes('Geologica')),
        };
      });

      expect(Math.abs(frameBox.y + frameBox.height - layoutAudit.innerHeight)).toBeLessThanOrEqual(
        1,
      );
      expect(Math.abs(frameBox.width - layoutAudit.innerWidth)).toBeLessThanOrEqual(1);
      expect(layoutAudit.scrollHeight).toBeLessThanOrEqual(layoutAudit.innerHeight);
      expect(layoutAudit.scrollWidth).toBeLessThanOrEqual(layoutAudit.innerWidth);
      expect(layoutAudit.hasDarkClass).toBe(false);
      expect(layoutAudit.hasGeologica).toBe(true);
      expect(layoutAudit.bodyBg).toBe('rgb(247, 251, 248)');
    }
  });

  test('shows loading skeleton then fallback card when frame request is blocked', async ({
    page,
  }) => {
    allowBlockedDevFrame = true;
    await page.route(`${OWNER_SITE_URL}/**`, () => {});

    try {
      await page.goto('/dev', { waitUntil: 'domcontentloaded' });

      await expect(page.getByRole('status', { name: 'Sahifa yuklanmoqda' })).toBeVisible();

      const main = page.getByRole('main');
      await expect(main.getByText('Sahifa yuklanmadi')).toBeVisible({ timeout: 11_000 });

      const fallbackLink = main.getByRole('link', { name: 'Yangi oynada ochish' });
      await expect(fallbackLink).toBeVisible();
      await expect(fallbackLink).toHaveAttribute('href', DEV_FRAME_URL);
      await expect(fallbackLink).toHaveAttribute('target', '_blank');
      await expect(page.locator('iframe[title="Muxsinjon"]')).toHaveCount(0);
    } finally {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  });

  test('includes muxsinjon.uz without wildcard in frame-src CSP header', async ({ request }) => {
    const [homeResponse, devResponse] = await Promise.all([request.get('/'), request.get('/dev')]);

    expect(homeResponse.status()).toBe(200);
    expect(devResponse.status()).toBe(200);

    const homeFrameSrc = extractFrameSrcDirective(
      homeResponse.headers()['content-security-policy'],
    );
    const devFrameSrc = extractFrameSrcDirective(devResponse.headers()['content-security-policy']);

    expect(homeFrameSrc).toContain(OWNER_SITE_URL);
    expect(devFrameSrc).toContain(OWNER_SITE_URL);
    expect(homeFrameSrc).not.toContain('*');
    expect(devFrameSrc).not.toContain('*');
    expect(devFrameSrc).toBe(homeFrameSrc);
  });

  test('links footer credit to localized /dev route and navigates cleanly', async ({ page }) => {
    await page.route(DEV_FRAME_URL, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><body>ok</body></html>',
      });
    });

    for (const item of DEV_LOCALE_CASES) {
      await page.goto(item.homePath, { waitUntil: 'networkidle' });
      const creditLink = page
        .getByRole('contentinfo')
        .getByRole('link', { name: item.developedBy });
      await expect(creditLink).toBeVisible();
      await expect(creditLink).toHaveAttribute('href', item.path);
    }

    await page.goto('/', { waitUntil: 'networkidle' });
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Muxsinjon tomonidan ishlab chiqilgan' })
      .click();

    await expect(page).toHaveURL(/\/dev$/);
    await expect(page.getByRole('banner', { name: 'Loyiha egasi maʼlumoti' })).toBeVisible();
  });
});
